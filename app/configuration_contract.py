"""One readback contract for the dashboard and active voice workers."""
import hashlib,json,os,threading,time
from pathlib import Path
RUNTIME_FILES=('configuration_transaction.py','device_test_worker.py','device_manager.py','device_agent_bridge.py','device_agent_process.py','device_agent_protocol.py','connection_admission.py','legacy_h2_headers.py','bootstrap_service.py','device_bootstrap_profile.py','speaker_transport_profiles.py','mini_timers.py','native_timer_probe.py','device_agent_environment.py','speaker_music_binding.py','speaker_ha_binding.py','music_intents.py','local_music.py','voice_agent_budget.py','stt_once.py','native_engine.py','openai_api_backend.py','ollama_backend.py','ai_backend_settings.py','egress_policy.py','privacy.py','agent_context.py','agent_preferences.py','configuration_contract.py','codex_backend.py','codex_session.py','piper_worker.py','speech_preferences.py','ha_local_assist.py','s3_offline.py','network_environment.py','device_resources.py')

RUNTIME_FILES+=('streaming_voice_activity.py','speech_endpoint.py','native_s3_speaker.py','native_s3_streaming.py','speaker_arbitration.py','arbitration_gate.py','speaker_echo.py','utterance_claim.py','acoustic_utterance.py')
RUNTIME_FILES+=('probe_forwarder.py','transport_lifecycle.py','orphan_connection_recovery.py','speech_pipeline.py')
RUNTIME_FILES+=('connectivity_probe.py','provisioning_control.py','local_rooms.py','installation_wizard.py','speaker_retirement.py')
RUNTIME_FILES+=('local_voice_commands.py','local_command_catalog.py','assistant_presentation.py','assistant_instruction_catalog.py','conversation_end.py','api_provider_errors.py',)
RUNTIME_FILES+=('ha_catalog_sync.py','speech_system_messages.py','ha_entity_catalog.py','timer_language_commands.py','timer_vocabulary.py','ha_intent_vocabulary.py','speech_languages.py','speech_models.py','voice_catalog.py','piper_catalog.json')

def build_id(root):
 digest=hashlib.sha256()
 for name in RUNTIME_FILES:
  path=Path(root)/name
  if path.exists():digest.update(name.encode());digest.update(path.read_bytes())
 files=[('voice_agent/'+path.name,path) for path in (Path(__file__).resolve().parent/'voice_agent').glob('AGENTS.*.md')]
 files.extend(('voice_agent/'+path.name,path) for path in (Path(__file__).resolve().parent/'voice_agent').glob('instructions.*.json'))
 for directory in ('assets/music_intents','assets/local_commands','assets/speech_compat','assets/ha_intents','assets/speech_messages'):
  files.extend((directory+'/'+path.name,path) for path in (Path(root)/directory).glob('*.json'))
 for name,path in sorted(files):digest.update(name.encode());digest.update(path.read_bytes())
 return digest.hexdigest()

def describe(root):
 from panel_data import get_settings
 from agent_context import effective,shared_source,instruction_editor,load as load_context
 value=get_settings(root);context=effective(root)
 from local_voice_commands import profile
 from speech_preferences import load as load_speech
 raw_speech=load_speech(root)
 value['voice_commands']=profile(raw_speech)
 value['instruction_editor']=instruction_editor(root)
 value['context_source']=shared_source(root)
 value['context']=load_context(root);value['automatic_context']=context['current_voice_device']
 value['system_instructions']=context['system_instructions']
 raw=json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
 value['revision']=hashlib.sha256(raw).hexdigest()
 return value

def _path(root):return Path(root).parent/'runtime/configuration_status.json'

def runtime_status(root,revision,expected_build):
 from panel_data import read_json
 report=read_json(_path(root),{})
 if not report or report.get('stopped') or not 0<=time.time()-report.get('updated',0)<15:return {'state':'unconfirmed','message':'Brak aktualnego potwierdzenia procesu. Uruchom lub przeładuj obsługę głośnika.'}
 try:
  if os.name=='nt':
   import ctypes
   kernel=ctypes.windll.kernel32;kernel.OpenProcess.restype=ctypes.c_void_p
   handle=kernel.OpenProcess(0x1000,False,report['pid'])
   if not handle:raise OSError('Process unavailable')
   try:
    code=ctypes.c_ulong()
    if not kernel.GetExitCodeProcess(ctypes.c_void_p(handle),ctypes.byref(code)) or code.value!=259:raise OSError('Process closed')
   finally:kernel.CloseHandle(ctypes.c_void_p(handle))
  else:os.kill(report['pid'],0)
 except (OSError,KeyError,TypeError):return {'state':'unconfirmed','message':'Proces potwierdzający konfigurację nie działa.'}
 if report.get('error_type'):return {'state':'error','message':'Proces nie odczytał konfiguracji. Sprawdź diagnostykę.'}
 if report.get('build')!=expected_build:return {'state':'restart_required','message':'Proces korzysta ze starszej wersji programu. Przeładuj obsługę głośnika.'}
 ready=report.get('loaded_revision')==revision
 return {'state':'ready' if ready else 'pending','message':'Proces potwierdził odczyt. Ustawienia obowiązują przy kolejnych operacjach.' if ready else 'Zapisano. Oczekiwanie na odczyt przez proces.',
         'loaded_revision':report.get('loaded_revision'),'last_used_revision':report.get('last_used_revision'),
         'last_used_at':report.get('last_used_at'),'updated':report['updated']}

class Observer:
 def __init__(self,root):
  self.root=Path(root);self.build=build_id(root);self.stop=threading.Event();self.lock=threading.Lock();self.used_revision=None;self.used_at=None
  self.observe();self.thread=threading.Thread(target=self._run,name='configuration-observer',daemon=True);self.thread.start()
 def observe(self,used=False):
  from panel_data import atomic_json
  with self.lock:
   report={'pid':os.getpid(),'build':self.build,'updated':time.time()}
   try:
    revision=describe(self.root)['revision'];report['loaded_revision']=revision
    if used:self.used_revision=revision;self.used_at=time.time()
   except Exception as error:report['error_type']=type(error).__name__
   report.update(last_used_revision=self.used_revision,last_used_at=self.used_at)
   atomic_json(_path(self.root),report)
 def _run(self):
  while not self.stop.wait(3):
   try:self.observe()
   except OSError:pass
 def close(self):
  from panel_data import read_json,atomic_json
  self.stop.set();self.thread.join(timeout=4)
  with self.lock:
   report=read_json(_path(self.root),{})
   if report.get('pid')==os.getpid():report.update(stopped=True,updated=time.time());atomic_json(_path(self.root),report)
