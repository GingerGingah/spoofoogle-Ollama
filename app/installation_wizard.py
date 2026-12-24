"""Durable, validated first-run wizard. Credentials remain in their own stores."""
import contextlib,hashlib,json,os,threading,time
from pathlib import Path
from panel_data import atomic_json,read_json
STEPS=('google_home','ai','discovery','ha','speakers','finish')
_LOCK=threading.RLock()

def _path(root):return Path(root).parent/'runtime/installation_wizard.json'
def _load(root):
 value=read_json(_path(root),None)
 if isinstance(value,dict) and value.get('step') in STEPS:return value
 return {'version':1,'step':'google_home','completed':False,'selected':[],'ha_choice':'pending','google_home_confirmed':False,'created':0,'updated':0}

def _revision(value):return hashlib.sha256(json.dumps(value,sort_keys=True).encode()).hexdigest()

def ai_ready(root,ai=None,codex=None):
 if ai is None:
  from ai_backend_settings import public_state
  ai=public_state(root)
 if ai.get('backend')=='ollama':return ai.get('connection_check',{}).get('ok') is True
 if ai.get('backend') in ('openai','deepseek'):return ai.get('api_key_configured') is True and ai.get('connection_check',{}).get('ok') is True
 if codex is None:
  from codex_auth import manager
  codex=manager(root).status()
 return codex.get('authenticated') is True and codex.get('method')=='chatgpt'

def _confirmed(root,key):
 from device_onboarding import profile_path,transport_verified
 from speaker_setup import status as setup_status
 profile=read_json(profile_path(root,key),{})
 if not profile:return False
 from device_onboarding import discovery_identity_conflict
 if discovery_identity_conflict(profile,root):return False
 setup=setup_status(root,key,profile)
 return setup.get('phase')=='ready' and setup.get('confirmed_at',0)>0 and setup.get('confirmed_at',0)>=_load(root).get('created',0) and setup.get('configuration_ready') is True and transport_verified(profile,root)

def status(root,ai=None,codex=None,services=None):
 value=_load(root)
 from provisioning_control import status as pause_status
 return {**value,'revision':_revision(value),'required':not value['completed'],'ai_ready':ai_ready(root,ai,codex),'confirmed_speakers':[key for key in value['selected'] if _confirmed(root,key)],'provisioning':pause_status(root,services)}

@contextlib.contextmanager
def _locked(root):
 with _LOCK:
  path=_path(root).with_suffix('.lock');path.parent.mkdir(parents=True,exist_ok=True)
  with path.open('a') as lock:
   if os.name!='nt':
    import fcntl;fcntl.flock(lock,fcntl.LOCK_EX)
   try:yield
   finally:
    if os.name!='nt':fcntl.flock(lock,fcntl.LOCK_UN)

def command(root,data):
 if not isinstance(data,dict) or set(data)-{'action','expected_revision','confirmed','selected','ha_choice','target_step'}:raise ValueError('Nieprawidłowe żądanie kreatora instalacji.')
 with _locked(root):
  value=_load(root)
  if data.get('expected_revision')!=_revision(value):raise ValueError('Etap kreatora zmienił się. Odśwież panel.')
  action=data.get('action');step=value['step']
  if value.get('completed') and action in ('back','next','goto'):raise ValueError('Konfiguracja jest zakończona. Uruchom kreator ponownie, aby zmienić etapy.')
  if not value.get('created'):value['created']=time.time()
  if action=='restart':value.update(step='google_home',completed=False,selected=[],ha_choice='pending',google_home_confirmed=False,created=time.time())
  elif action=='pause':
   from provisioning_control import pause
   pause(root)
  elif action=='resume':
   from provisioning_control import resume
   resume(root)
  elif action=='goto':
   target=data.get('target_step')
   if target not in STEPS or STEPS.index(target)>=STEPS.index(step):raise ValueError('Możesz wrócić tylko do wcześniejszego etapu. Dalej przejdziesz po sprawdzeniu wymagań.')
   value['step']=target
  elif action=='back':value['step']=STEPS[max(0,STEPS.index(step)-1)];value['completed']=False
  elif action=='next':
   if step=='ha':
    from local_room_ha import status as mapping_status
    if mapping_status(root)['busy']:raise ValueError('Trwa stosowanie mapowania HA. Poczekaj na zakończenie.')
   if step=='google_home':
    from provisioning_control import status as pause_status,resume
    if data.get('confirmed') is not True:raise ValueError('Potwierdź zakończenie konfiguracji głośników w Google Home.')
    if not pause_status(root)['safe_for_google_home']:raise ValueError('Najpierw wstrzymaj obsługę i poczekaj na zakończenie przechwytywania ruchu.')
    resume(root,restore=False);value['google_home_confirmed']=True
   elif step=='ai':
    if not ai_ready(root):raise ValueError('Najpierw połącz i sprawdź wybrany backend AI.')
   elif step=='discovery':
    from device_onboarding import key_for
    scan=read_json(Path(root)/'panel_devices.json',{})
    if not 0<=time.time()-scan.get('scanned_at',0)<=300:raise ValueError('Odśwież skanowanie przed wyborem głośników.')
    available={key_for(d['id']) for d in scan.get('devices',[]) if d.get('id')}
    selected=data.get('selected')
    if not isinstance(selected,list) or not selected or len(selected)>64 or any(not isinstance(key,str) or key not in available for key in selected) or len(set(selected))!=len(selected):raise ValueError('Wybierz co najmniej jeden głośnik z aktualnego skanowania.')
    value['selected']=selected
   elif step=='ha':
    choice=data.get('ha_choice')
    if choice not in ('skip','connect'):raise ValueError('Wybierz połączenie z HA albo pomiń ten krok.')
    if choice=='connect':
     from mcp_settings import check
     if not check(root)['ok']:raise ValueError('Najpierw skonfiguruj i sprawdź połączenie z Home Assistant.')
    value['ha_choice']=choice
   elif step=='speakers':
    if not value['selected'] or any(not _confirmed(root,key) for key in value['selected']):raise ValueError('Przygotuj wszystkie wybrane głośniki i potwierdź słyszalną odpowiedź każdego z nich.')
   elif step=='finish':raise ValueError('Użyj przycisku zakończenia kreatora.')
   value['step']=STEPS[STEPS.index(step)+1]
  elif action=='finish':
   if step!='finish' or not value['selected'] or any(not _confirmed(root,key) for key in value['selected']):raise ValueError('Zakończenie wymaga potwierdzonych testów wszystkich wybranych głośników.')
   value['completed']=True;value['finished']=time.time()
  else:raise ValueError('Nieznana czynność kreatora instalacji.')
  value['updated']=time.time();atomic_json(_path(root),value)
 return status(root)
