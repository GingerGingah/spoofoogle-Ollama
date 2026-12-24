"""Whisper -> selected AI backend -> local SAPI -> native S3 audio, without Cast.

Only Engine construction loads the cached Whisper model; importing this module
does not instantiate a model, connect to a service or start playback.
"""
import json
import logging
import math
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import time
from contextlib import ExitStack

from speech_system_messages import message as system_message
from speech_languages import transcription_language,instruction
from faster_whisper import WhisperModel
from faster_whisper.vad import get_speech_timestamps, VadOptions
from audio_input import decode_flac, flac_headers
from s3_offline import GrpcReader, fields
from speech_pipeline import answer
from conversation_memory import ConversationMemory
from arbitration_gate import ArbitrationLost,recheck as recheck_arbitration
from utterance_claim import claim as claim_utterance
from acoustic_utterance import observe_native as observe_acoustic_native
from mini_timers import timer_dispatch_scope,DuplicateTimerCommand
from speaker_echo import AssistantEcho,match as match_speaker_echo,remember as remember_speaker_playback
from local_voice_commands import matches as command_matches
from cast_offline_reference_sender import canonical_frame
from privacy import metric,save_recording,temp_root
from speech_preferences import DEFAULT_PROMPT,load as load_speech_preferences
from voice_agent_budget import cancellation_scope,check_cancelled,VoiceTurnCancelled


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT/'assets'
# Vocabulary hints, never instructions or a transcript of a real conversation.
STT_CONTEXT = DEFAULT_PROMPT


class Engine:
    def __init__(self):
        self.lock = threading.Lock()
        from speech_worker import SpeechWorker
        self.speech_worker=SpeechWorker()
        self.speech_worker.warm()
        from ha_local_assist import warm as warm_local_assist
        warm_local_assist(ROOT)
        backend_file=ROOT/'assistant_backend.json'
        if backend_file.exists() and json.loads(backend_file.read_text(encoding='utf-8-sig')).get('backend')=='codex':
            from codex_session import warm
            warm()
        self.header = (SOURCE / 'mic_flac_header.bin').read_bytes()
        self.whisper_model_name=load_speech_preferences(ROOT)['whisper_model']
        model_path=ROOT.parent/'models'/('whisper-'+self.whisper_model_name)
        self.model = WhisperModel(str(model_path), device='cpu', compute_type='int8',
                                  local_files_only=True, cpu_threads=max(1,min(4,os.cpu_count() or 1)))
        # Load inference kernels and the local VAD before accepting voice turns.
        import numpy as np
        silence=np.zeros(16000,dtype='float32')
        warm_segments,_=self.model.transcribe(silence,language=transcription_language(load_speech_preferences(ROOT)),beam_size=1,
            max_new_tokens=1,temperature=0,compression_ratio_threshold=None,
            log_prob_threshold=None,vad_filter=False)
        list(warm_segments)
        get_speech_timestamps(silence,sampling_rate=16000)
        self.memory = ConversationMemory(max_turns=4, idle_timeout=300)
        self._closed = False
        from configuration_contract import Observer
        self.configuration_observer=Observer(ROOT)

    def question(self, request_frame, output, stream, sequence):
        with cancellation_scope(getattr(output,'cancelled',None)):
            return self._process(request_frame, output, stream, sequence, continuation=False)

    def continuation(self, request_frame, output, stream, sequence):
        with cancellation_scope(getattr(output,'cancelled',None)):
            return self._process(request_frame, output, stream, sequence, continuation=True)

    def _process(self, request_frame, output, stream, sequence, *, continuation):
        # OfflineS3 owns flow control, worker lifetime and final error trailers.
        # Its adapter treats synthetic HEADERS as SUCCESS, so errors must raise
        # to let OfflineS3 enqueue its real grpc-status 13 trailer.
        with self.lock:
            check_cancelled()
            if self._closed:
                raise RuntimeError('Native engine has been closed')
            if getattr(self,'configuration_observer',None) is not None:self.configuration_observer.observe(used=True)
            turn_id = time.time_ns()
            timer_scope=ExitStack()
            started = time.monotonic()
            report = {
                'stream': stream, 'sequence': sequence, 'started': time.time(),
                'transport': 'native_s3', 'delivery': 'not_submitted',
                'playback_confirmed': False, 'times_seconds': {},
                'continuation': continuation,
            }
            capture = getattr(output, 'capture_seconds', None)
            if type(capture) in (int, float) and math.isfinite(capture) and capture >= 0:
                report['capture_seconds'] = round(capture, 3)
            endpoint=getattr(output,'endpoint_diagnostics',None)
            if isinstance(endpoint,dict):report['endpoint']=endpoint
            stage = started
            def checkpoint(name):
                nonlocal stage
                check_cancelled()
                now = time.monotonic()
                report['times_seconds'][name] = round(now - stage, 3)
                stage = now

            class OutputTracker:
                terminal_sent = False

                def sendall(self, frame):
                    output.sendall(frame)
                    if len(frame) >= 9 and frame[3] == 1:
                        self.terminal_sent = True

            tracked = OutputTracker()
            def end_quietly(reason):
                # Application-level done plus the adapter's successful trailer.
                tracked.sendall(canonical_frame(0, stream, b'\x00\x00\x00\x00\x02\x08\x01'))
                tracked.sendall(canonical_frame(1, stream, flags=5))
                report['delivery'] = 'quiet_end'
                report['quiet_end_reason'] = reason
                logging.info('[native-bot] quiet continuation end stream=%s reason=%s', stream, reason)
            def enforce_selection(stt_complete=False):
                result=recheck_arbitration(ROOT,getattr(output,'arbitration_context',None))
                if result.get('action')=='suppress':
                    if stt_complete:checkpoint('whisper')
                    report['arbitration_winner']=result.get('winner')
                    report['arbitration_reason']='late_decision_before_agent'
                    raise ArbitrationLost()
            try:
                enforce_selection()
                desired_model=load_speech_preferences(ROOT)['whisper_model']
                if desired_model!=getattr(self,'whisper_model_name','base'):
                    candidate_path=ROOT.parent/'models'/('whisper-'+desired_model)
                    candidate=WhisperModel(str(candidate_path),device='cpu',compute_type='int8',local_files_only=True,cpu_threads=max(1,min(4,os.cpu_count() or 1)))
                    self.model=candidate;self.whisper_model_name=desired_model
                if len(request_frame) < 9 or request_frame[3] != 0:
                    raise ValueError('Expected canonical DATA frame')
                if len(request_frame) != int.from_bytes(request_frame[:3], 'big') + 9:
                    raise ValueError('Incomplete canonical DATA frame')
                if int.from_bytes(request_frame[5:9], 'big') & 0x7fffffff != stream:
                    raise ValueError('Canonical DATA stream mismatch')
                reader = GrpcReader()
                chunks = []
                for raw, parsed in reader.feed(request_frame[9:]):
                    for number, wire, value in parsed:
                        if number == 293101 and wire == 2:
                            chunks.extend(v for n, w, v in fields(value)
                                          if n == 1 and w == 2 and v)
                if reader.pending:
                    raise ValueError('Incomplete captured gRPC message')
                if not chunks:
                    raise ValueError('No question audio in captured request')
                from stt_diagnostics import packet_counts,active as stt_diagnostics_active
                if stt_diagnostics_active(ROOT):report.update(packet_counts(chunks))
                raw_audio = b''.join(chunks)
                normalized = raw_audio if raw_audio.startswith(b'fLaC') else self.header + raw_audio
                save_recording(ROOT,turn_id,stream,normalized,request_frame)
                report.update(audio_bytes=len(raw_audio), captured_bytes=len(request_frame) - 9,
                              flac_streams=len(flac_headers(normalized)))
                pcm = decode_flac(chunks, self.header)
                report['audio_seconds'] = round(len(pcm) / 16000, 3)
                checkpoint('capture_decode')
                speech = get_speech_timestamps(pcm, vad_options=VadOptions(
                    threshold=0.5, min_speech_duration_ms=200,
                    min_silence_duration_ms=250, speech_pad_ms=200), sampling_rate=16000)
                report['speech_regions'] = len(speech)
                report['voiced_seconds'] = round(sum(
                    region['end'] - region['start'] for region in speech) / 16000, 3)
                checkpoint('local_vad')
                try:
                    capture_end=getattr(output,'capture_ended_at',None)
                    if type(capture_end) not in (int,float) or not math.isfinite(capture_end):capture_end=report['started']
                    observe_acoustic_native(ROOT,getattr(output,'acoustic_context',None),pcm,speech,capture_end,continuation)
                except Exception:logging.debug('[acoustic-observation] final VAD unavailable',exc_info=True)
                if not speech:
                    end_quietly('no speech')
                    return
                # VAD gates silence only. Preserve captured word boundaries for STT.
                # Capture is already bounded by transport; no tight VAD cropping.
                from native_s3_speaker import ProcessingHeartbeat
                # The Mini must receive processing feedback during STT too.
                # A short/noisy utterance can make Whisper take longer than AI.
                with ProcessingHeartbeat(tracked,stream) as heartbeat:
                    segments, _ = self.model.transcribe(pcm, language=transcription_language(load_speech_preferences(ROOT)), beam_size=load_speech_preferences(ROOT)['whisper_beam_size'],
                        temperature=0, max_new_tokens=128, condition_on_previous_text=False,
                        initial_prompt=load_speech_preferences(ROOT)['whisper_prompt'],
                        vad_filter=False)
                    segments = list(segments)
                    check_cancelled()
                    if stt_diagnostics_active(ROOT):
                        from stt_diagnostics import segment_summary
                        report['stt_segments']=segment_summary(segments)
                    unreliable = any((getattr(segment, 'no_speech_prob', 0) > 0.6 and
                        getattr(segment, 'avg_logprob', 0) < -1.0) or
                        getattr(segment, 'compression_ratio', 0) > 2.4 for segment in segments)
                    uncertain = not unreliable and any(
                        getattr(segment, 'avg_logprob', 0) < -1.0 for segment in segments)
                    report['stt_rejected'] = unreliable
                    report['stt_uncertain'] = uncertain
                    if segments:
                        report['stt_min_logprob'] = round(min(getattr(s,'avg_logprob',0) for s in segments),3)
                        report['stt_max_no_speech_prob'] = round(max(getattr(s,'no_speech_prob',0) for s in segments),3)
                    recognized_text = ' '.join(segment.text for segment in segments).strip()
                    enforce_selection(stt_complete=True)
                    capture_end=getattr(output,'capture_ended_at',None)
                    if type(capture_end) not in (int,float) or not math.isfinite(capture_end):capture_end=report['started']
                    audio_begin=capture_end-report['audio_seconds']
                    timer_scope.enter_context(timer_dispatch_scope(ROOT,turn_id,
                        audio_begin+speech[0]['start']/16000,audio_begin+speech[-1]['end']/16000))
                    def enforce_utterance(text):
                        check_cancelled()
                        result=claim_utterance(ROOT,str(turn_id),text,
                            audio_begin+speech[0]['start']/16000,
                            audio_begin+speech[-1]['end']/16000)
                        if result.get('action')=='suppress':
                            report['arbitration_winner']=result.get('winner')
                            report['arbitration_reason']=result.get('reason')
                            raise ArbitrationLost()
                    def reject_speaker_echo(text):
                        if continuation and not command_matches(ROOT,'conversation_end',text):
                            echo=match_speaker_echo(ROOT,text,continuation=True,
                                speech_start=audio_begin+speech[0]['start']/16000,
                                speech_end=audio_begin+speech[-1]['end']/16000)
                            if echo:
                                checkpoint('whisper')
                                report['speaker_echo']=echo
                                from privacy import transcript_diagnostic
                                try:transcript_diagnostic(ROOT,text,{'route':'speaker_echo'})
                                except (OSError,ValueError,TypeError):pass
                                raise AssistantEcho()

                    reject_speaker_echo(recognized_text)
                    if unreliable or uncertain:
                        from privacy import transcript_diagnostic
                        try: transcript_diagnostic(ROOT,recognized_text,{'route':'stt_rejected' if unreliable else 'stt_uncertain'})
                        except (OSError,ValueError,TypeError): pass
                    question = '' if unreliable or uncertain else recognized_text
                    if not unreliable:enforce_utterance(recognized_text)
                    checkpoint('whisper')
                    logging.info('[native-bot] recognized_chars=%s audio_seconds=%s',
                                 len(question), report['audio_seconds'])
                    history = self.memory.messages()
                    report['history_messages'] = len(history)
                    ending=command_matches(ROOT,'conversation_end',question)
                    from native_timer_probe import consume as consume_native_timer_probe, ProbeClaimed
                    native_probe=consume_native_timer_probe(question,ROOT) if not uncertain else None
                    if native_probe:
                        response=''
                    elif uncertain:
                        response = system_message(ROOT,'repeat_unclear')
                    elif not ending and question:
                        def retry_transcription():
                            nonlocal question,ending,native_probe
                            from privacy import transcript_diagnostic
                            first=question
                            retry_started=time.monotonic()
                            try:
                                retry_segments,_=self.model.transcribe(pcm,language=transcription_language(load_speech_preferences(ROOT)),beam_size=5,
                                    temperature=0,max_new_tokens=128,condition_on_previous_text=False,
                                    initial_prompt=load_speech_preferences(ROOT)['whisper_prompt'],vad_filter=False)
                                retry_segments=list(retry_segments)
                            except (RuntimeError,ValueError):
                                report['times_seconds']['whisper_retry']=round(time.monotonic()-retry_started,3)
                                report['stt_retry_used']=True
                                report['stt_retry_accepted']=False
                                logging.warning('[native-bot] retry transcription failed')
                                return None
                            duration=round(time.monotonic()-retry_started,3)
                            report['times_seconds']['whisper_retry']=duration
                            report['stt_retry_used']=True
                            candidate=' '.join(s.text for s in retry_segments).strip()
                            valid=bool(candidate) and all(getattr(s,'avg_logprob',0)>=-1.0 and
                                getattr(s,'compression_ratio',0)<=2.4 and
                                getattr(s,'no_speech_prob',0)<=0.6 for s in retry_segments)
                            report['stt_retry_accepted']=valid
                            try:
                                transcript_diagnostic(ROOT,first,{'route':'stt_first'})
                                transcript_diagnostic(ROOT,candidate,{'route':'stt_retry' if valid else 'stt_retry_rejected','elapsed_seconds':duration})
                            except (OSError,ValueError,TypeError):pass
                            if not valid:return None
                            enforce_selection()
                            reject_speaker_echo(candidate)
                            enforce_utterance(candidate)
                            native_probe=consume_native_timer_probe(candidate,ROOT)
                            if native_probe:raise ProbeClaimed()
                            question=candidate
                            ending=command_matches(ROOT,'conversation_end',question)
                            return candidate
                        try:
                            check_cancelled()
                            response = answer(question, history=history,retry_transcription=retry_transcription)
                        except ProbeClaimed:
                            response=''
                report['processing_keepalive_pings']=heartbeat.pings
                if native_probe:
                    message,timer_id=native_probe
                    report['native_timer_operation']='create' if b'timer.CREATE_TIMER' in message else 'remove'
                    report['native_timer_delivery']='prepared'
                    from native_timer_probe import confirmation as native_timer_confirmation
                    response=native_timer_confirmation(native_probe,ROOT)
                    ending=False
                    from privacy import transcript_diagnostic
                    transcript_diagnostic(ROOT,question,{'route':'handled','response_type':'action_done'})
                if ending:
                    from mini_timers import silence_for_stop
                    silence_for_stop(question,ROOT)
                    self.memory.clear()
                    from privacy import transcript_diagnostic
                    try:transcript_diagnostic(ROOT,question,{'route':'conversation_end'})
                    except (OSError,ValueError,TypeError):pass
                    from ha_local_assist import clear_context as clear_local_context
                    from codex_session import clear_context as clear_ai_context
                    clear_local_context();clear_ai_context()
                    if callable(getattr(output,'end_conversation',None)):output.end_conversation()
                    end_quietly('conversation end command')
                    from stt_diagnostics import schedule_stop_comparison
                    schedule_stop_comparison(self,ROOT,pcm,speech,question,segments,stream,sequence)
                    return
                # The heartbeat is stopped before sending a terminal quiet end.
                if not question and not uncertain:
                    end_quietly('no recognized speech')
                    return
                checkpoint('answer_dispatch')
                report['times_seconds']['answer_dispatch']=round(max(0,
                    report['times_seconds']['answer_dispatch']-report['times_seconds'].get('whisper_retry',0)),3)
                logging.info('[native-bot] answer_chars=%s', len(response))
                settings=load_speech_preferences(ROOT)
                worker=getattr(self,'speech_worker',None)
                if settings.get('speech_delivery_mode')=='streamed' and callable(getattr(worker,'chunks',None)) and not native_probe:
                    from native_s3_streaming import send_chunks
                    from speaker_echo import remember_duration
                    echo_origin=time.time();previous_duration=0.
                    def remember_stream(duration):
                        nonlocal previous_duration
                        until=max(echo_origin+duration,time.time()+duration-previous_duration)
                        previous_duration=duration
                        try:remember_duration(ROOT,response,until-echo_origin,now=echo_origin)
                        except Exception:logging.debug('[speaker-echo] streamed registration skipped',exc_info=True)
                    report['streamed_audio']=send_chunks(tracked,stream,worker.chunks(response),text=response,
                        processing_started=True,on_duration=remember_stream)
                    checkpoint('tts_stream_submission')
                    report['times_seconds']['tts']=report['times_seconds']['tts_stream_submission']
                    report['tts_voice']=getattr(worker,'voice_id',None)
                    if not tracked.terminal_sent:raise RuntimeError('Streamed audio has no terminal marker')
                    report['delivery']='submitted';report['speech_delivery_mode']='streamed'
                    if question:self.memory.add(question,response)
                    return
                report['speech_delivery_mode']='buffered'
                with tempfile.TemporaryDirectory(prefix='native-sapi-',dir=temp_root(ROOT)) as folder:
                    folder = Path(folder)
                    text_path, wav_path = folder / 'text.txt', folder / 'speech.wav'
                    text_path.write_text(response, encoding='utf-8')
                    if getattr(self,'speech_worker',None) is not None:
                        self.speech_worker.speak(text_path,wav_path)
                    else:
                        completed = subprocess.run([
                            'powershell', '-NoProfile', '-NonInteractive', '-File',
                            str(ROOT / 'speak.ps1'), '-TextFile', str(text_path),
                            '-OutputPath', str(wav_path), '-LeadInMs', '0'],
                            capture_output=True, timeout=30)
                        if completed.returncode:
                            raise RuntimeError('SAPI failed')
                    if not wav_path.is_file() or wav_path.stat().st_size <= 44:
                        raise RuntimeError('SAPI did not produce a nonempty WAV')
                    report['tts_voice']=getattr(getattr(self,'speech_worker',None),'voice_id',None)
                    checkpoint('sapi')
                    from native_s3_speaker import send_audio
                    timer_options={}
                    if native_probe:
                        timer_options['timer_operation']=native_probe[0]
                        if callable(getattr(output,'end_conversation',None)):output.end_conversation()
                    try:remember_speaker_playback(ROOT,response,wav_path)
                    except Exception:logging.debug('[speaker-echo] registration skipped',exc_info=True)
                    send_audio(tracked, stream, wav_path, text=response,processing_started=True,**timer_options)
                    if native_probe:
                        logging.info('[native-timer-probe] %s with spoken confirmation submitted id=%s; acceptance unconfirmed',
                            'CREATE_TIMER' if b'timer.CREATE_TIMER' in native_probe[0] else 'REMOVE_TIMER',native_probe[1][:8])
                    if not tracked.terminal_sent:
                        raise RuntimeError('Native S3 helper returned without terminal marker')
                    checkpoint('native_encoding_submission')
                report['delivery'] = 'submitted'
                if native_probe:
                    from native_timer_probe import submitted as timer_submitted
                    timer_submitted(native_probe,ROOT)
                    report['native_timer_delivery']='submitted'
                if question:
                    self.memory.add(question, response)
                # Submission into the H2 output queue does not confirm playback.
            except VoiceTurnCancelled:
                report['delivery']='cancelled'
                report['quiet_end_reason']='speaker stream cancelled'
            except ArbitrationLost:
                if callable(getattr(output,'end_conversation',None)):output.end_conversation()
                end_quietly('speaker arbitration lost')
            except DuplicateTimerCommand as error:
                report['arbitration_winner']=error.winner
                report['arbitration_reason']='duplicate_timer_command'
                if callable(getattr(output,'end_conversation',None)):output.end_conversation()
                end_quietly('duplicate timer command')
            except AssistantEcho:
                if callable(getattr(output,'end_conversation',None)):output.end_conversation()
                end_quietly('assistant playback echo')
            except Exception as error:
                report['error_type'] = type(error).__name__
                logging.error('[native-bot] failed stream=%s error_type=%s', stream,type(error).__name__)
                raise
            finally:
                timer_scope.close()
                report['terminal_submitted'] = tracked.terminal_sent
                report['elapsed_seconds'] = round(time.monotonic() - started, 3)
                metric(ROOT,'native',report)

    def close(self):
        """Release the model after active processing; no receiver teardown."""
        with self.lock:
            self._closed = True
            if getattr(self,'configuration_observer',None) is not None:self.configuration_observer.close()
            self.model = None
            if getattr(self,'speech_worker',None) is not None:
                self.speech_worker.close()
            from codex_session import close
            close()
            from openai_api_backend import close as close_api
            close_api()
            from ollama_backend import close as close_ollama
            close_ollama()
