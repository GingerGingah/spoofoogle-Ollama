"""Local data minimization, bounded metrics, and scoped periodic cleanup."""
import json
import math
import logging
from logging.handlers import RotatingFileHandler
import os
from pathlib import Path
import shutil
import threading
import time

ROOT=Path(__file__).resolve().parent
_lock=threading.Lock()
_transcript_local=threading.local()
TRANSCRIPT_ENTRIES=2000
TRANSCRIPT_BYTES=8*1024*1024


def project_root(root=ROOT):
    root=Path(root).resolve()
    return root.parent if root.name=='app' else root


def settings(root=ROOT):
    path=Path(root)/'privacy.json'
    configured=json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else {}
    return {'save_recordings':configured.get('save_recordings') is True,
            'diagnostic_capture':configured.get('diagnostic_capture') is True,
            'save_transcripts':configured.get('save_transcripts') is True,
            'transcript_until':float(configured.get('transcript_until',0)),
            'transcript_retention_minutes':max(1,min(43200,int(configured.get('transcript_retention_minutes',360)))),
            'recording_retention_minutes':max(1,min(60,int(configured.get('recording_retention_minutes',15))))}


def temp_root(root=ROOT):
    path=project_root(root)/'runtime'/'tmp'
    path.mkdir(parents=True,exist_ok=True)
    return path


def log_handler(root,filename):
    directory=project_root(root)/'logs'
    directory.mkdir(parents=True,exist_ok=True)
    return RotatingFileHandler(directory/filename,maxBytes=2_000_000,backupCount=2,encoding='utf-8')


def metric(root,kind,report):
    allowed={'local_ha':('route','response_type','error_code','elapsed_seconds','target_count',
        'input_word_count','office_word_seen','light_word_seen'),
        'native':('stream','sequence','started','transport','delivery','playback_confirmed',
        'times_seconds','tts_voice','continuation','audio_bytes','captured_bytes','flac_streams','audio_seconds',
        'speech_regions','voiced_seconds','history_messages','error_type','terminal_submitted',
        'elapsed_seconds','processing_keepalive_pings','quiet_end_reason',
        'arbitration_winner','arbitration_reason','capture_seconds','transcript_saved_at','transcript_expires_at',
        'native_timer_operation','native_timer_delivery','stt_rejected','stt_uncertain','stt_min_logprob','stt_max_no_speech_prob','stt_retry_used','stt_retry_accepted','packet_count','compared_packet_count',
        'identical_packet_extras','adjacent_identical_packets','stt_segments','speech_delivery_mode','endpoint','streamed_audio'),
        'stt_diagnostic':('stream','sequence','comparison','seconds','full_audio_seconds','cropped_audio_seconds',
            'full_segments','comparison_segments','nonquiet_pcm_blocks','identical_nonquiet_pcm_extras'),
        'codex':('backend','transport','elapsed_seconds','answer_chars','tools','fresh_ha_read',
                 'ha_read_seconds','success','error_code','http_status','provider_error_code','action_unconfirmed','model','api_requests','tool_calls','mcp_seconds','input_tokens','output_tokens','cached_input_tokens')}
    allowed['ollama']=('model','elapsed_seconds','success','action_unconfirmed','api_requests','tool_calls','mcp_seconds','tools')
    if kind not in allowed: raise ValueError('Unknown metric category')
    safe={key:report[key] for key in allowed[kind] if key in report}
    if kind=='codex':
        from api_provider_errors import CODES,PROVIDER_CODES
        if not isinstance(safe.get('error_code'),str) or safe['error_code'] not in CODES:safe.pop('error_code',None)
        if not isinstance(safe.get('provider_error_code'),str) or safe['provider_error_code'] not in PROVIDER_CODES:safe.pop('provider_error_code',None)
        if type(safe.get('http_status')) is not int or not 100<=safe['http_status']<=599:safe.pop('http_status',None)
        if type(safe.get('action_unconfirmed')) is not bool:safe.pop('action_unconfirmed',None)
    if kind=='native':
        for field,names in {'endpoint':('vad_calls','vad_samples_processed','vad_window_samples','background_endpoint_seconds','background_reference_rms'),
                'streamed_audio':('duration','pages','audio_messages','first_audio_submission_seconds')}.items():
            value=safe.get(field)
            if isinstance(value,dict):
                safe[field]={name:value[name] for name in names if name in value and
                    (value[name] is None or type(value[name]) in (int,float) and math.isfinite(value[name]) and value[name]>=0)}
                if field=='endpoint' and type(value.get('sample_limit_reached')) is bool:safe[field]['sample_limit_reached']=value['sample_limit_reached']
            else:safe.pop(field,None)
        if safe.get('speech_delivery_mode') not in ('buffered','streamed'):safe.pop('speech_delivery_mode',None)
        last=getattr(_transcript_local,'last',None)
        if last and last[0]==str(Path(root).resolve()) and report.get('started',float('inf'))<=last[1]<=time.time():
            safe['transcript_saved_at']=last[1]
            safe['transcript_expires_at']=last[1]+last[2]
    safe['recorded_utc_seconds']=time.time()
    directory=project_root(root)/'logs'
    directory.mkdir(parents=True,exist_ok=True)
    path=directory/(kind+'_turns.jsonl')
    with _lock:
        if path.exists() and path.stat().st_size>2_000_000:
            for index in (2,1):
                source=path if index==1 else Path(str(path)+'.1')
                if source.exists(): os.replace(source,Path(str(path)+'.'+str(index)))
        with path.open('a',encoding='utf-8') as output:
            output.write(json.dumps(safe,ensure_ascii=True)+'\n')
        if kind=='native' and (safe.get('delivery')=='submitted' and safe.get('terminal_submitted') is True or safe.get('error_type')):
            from panel_data import atomic_json
            try:atomic_json(project_root(root)/'runtime/voice_delivery.json',{'started':safe.get('started'),'at':safe['recorded_utc_seconds'],'submitted':safe.get('delivery')=='submitted' and safe.get('terminal_submitted') is True and not safe.get('error_type'),'playback_confirmed':False})
            except OSError:logging.warning('[voice-health] delivery metadata unavailable')


def transcript_diagnostic(root,text=None,details=None,now=None):
    """Opt-in, expiring text diagnostics; no audio, replies or arbitrary metadata."""
    now=time.time() if now is None else now
    policy=settings(root)
    path=project_root(root)/'logs'/'transcript_diagnostics.jsonl'
    active=policy['save_transcripts'] and (policy['transcript_until'] == 0 or now<policy['transcript_until'])
    with _lock:
        pending=path.with_suffix('.pending')
        if pending.exists(): pending.unlink()
        if not active:
            if path.exists(): path.unlink()
            return
        rows=[]
        if path.exists():
            with path.open('rb') as source:
                source.seek(0,2);size=source.tell();start=max(0,size-TRANSCRIPT_BYTES);source.seek(start)
                raw=source.read(TRANSCRIPT_BYTES)
            if start:raw=raw.partition(b'\n')[2]
            for line in raw.decode('utf-8',errors='replace').splitlines():
                try:
                    row=json.loads(line)
                    age=now-float(row['recorded_utc_seconds'])
                    if 0<=age<policy['transcript_retention_minutes']*60: rows.append(row)
                except (ValueError,KeyError,TypeError): pass
        if isinstance(text,str) and text.strip():
            row={'recorded_utc_seconds':now,'transcript':text[:2000]}
            for key in ('route','response_type','error_code','elapsed_seconds'):
                value=(details or {}).get(key)
                if key=='route' and value not in ('handled','handled_error','fallback','error','conversation_end','stt_rejected','stt_uncertain','stt_first','stt_retry','stt_retry_rejected','stop_full','stop_comparison'): continue
                if key=='response_type' and value not in ('action_done','query_answer','error',None): continue
                if key=='error_code' and value not in ('no_intent_match','no_valid_targets','failed_to_handle','unknown','other',None): continue
                if key=='elapsed_seconds' and not isinstance(value,(int,float)): continue
                row[key]=value
            rows.append(row)
        rows=rows[-TRANSCRIPT_ENTRIES:]
        encoded=[json.dumps(row,ensure_ascii=True)+'\n' for row in rows]
        size=sum(len(line.encode('utf-8')) for line in encoded)
        while encoded and size>TRANSCRIPT_BYTES: size-=len(encoded.pop(0).encode('utf-8'))
        if not encoded:
            if path.exists(): path.unlink()
            return
        path.parent.mkdir(parents=True,exist_ok=True)
        # Atomic replacement keeps cleanup and readers from seeing partial JSON.
        pending=path.with_suffix('.pending')
        try:
            pending.write_text(''.join(encoded),encoding='utf-8')
            os.replace(pending,path)
            if isinstance(text,str) and text.strip():
                _transcript_local.last=(str(Path(root).resolve()),now,policy['transcript_retention_minutes']*60)
        finally:
            if pending.exists(): pending.unlink()


def save_recording(root,turn_id,stream,audio,request):
    from stt_once import capture
    capture(root,audio)
    if not settings(root)['save_recordings']: return
    directory=project_root(root)/'runtime'/'recordings'
    directory.mkdir(parents=True,exist_ok=True)
    prefix=f'native_capture_{int(turn_id)}_{int(stream)}'
    (directory/(prefix+'.flac')).write_bytes(audio)
    (directory/(prefix+'.bin')).write_bytes(request)


def cleanup(root=ROOT,now=None):
    root=Path(root).resolve()
    project=project_root(root)
    now=time.time() if now is None else now
    policy=settings(root)
    try: transcript_diagnostic(root,now=now)
    except (OSError,ValueError,TypeError): pass
    removed=0
    def erase(path,base):
        nonlocal removed
        path,base=Path(path),Path(base).resolve()
        if path.is_symlink(): return
        resolved=path.resolve()
        if resolved==base or not resolved.is_relative_to(base): raise ValueError('Cleanup path escaped project scope')
        try:
            if resolved.is_dir(): shutil.rmtree(resolved)
            else: resolved.unlink()
            removed+=1
        except (PermissionError,FileNotFoundError): pass
    # Legacy captures are never needed by the self-contained runtime.
    for pattern in ('native_capture_*.flac','native_capture_*.bin','native_turn_*.json'):
        for path in root.glob(pattern): erase(path,root)
    recordings=project/'runtime'/'recordings'
    if recordings.exists():
        for path in recordings.iterdir():
            if not policy['save_recordings'] or now-path.stat().st_mtime>policy['recording_retention_minutes']*60:
                erase(path,recordings)
    temporary=temp_root(root)
    for path in temporary.iterdir():
        if now-path.stat().st_mtime>3600: erase(path,temporary)
    for name in ('bootstrap_debug','s3_control_debug'):
        directory=root/name
        if directory.exists():
            for path in directory.iterdir():
                if not policy['diagnostic_capture'] or now-path.stat().st_mtime>policy['recording_retention_minutes']*60:
                    erase(path,directory)
    logs=project/'logs'
    if logs.exists():
        for path in logs.iterdir():
            if path.is_file() and path.suffix in ('.1','.2') and now-path.stat().st_mtime>7*86400:
                erase(path,logs)
    return removed


def housekeeping(root,stop):
    cleanup(root)
    def run():
        while not stop.wait(600):
            try: cleanup(root)
            except Exception as error:
                logging.warning('[privacy] cleanup failed error_type=%s',type(error).__name__)
    threading.Thread(target=run,name='privacy-cleanup',daemon=True).start()
