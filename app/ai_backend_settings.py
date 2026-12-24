"""Shared AI provider configuration; credentials never appear in dashboard state."""
import hashlib,importlib.util,json,os,re,tomllib,uuid
from pathlib import Path
from urllib.parse import urlsplit

DEFAULT_MODEL='gpt-6.2-sol'

def shared_root(root):
 root=Path(root);path=root/'assistant_backend.json'
 return path.resolve().parent if path.exists() else root

def _read(path,default):
 try:return json.loads(Path(path).read_text(encoding='utf-8-sig'))
 except (OSError,ValueError):return default

def secret_path(root):return shared_root(root).parent/'runtime/openai_credentials.json'

def secret(root):
 value=_read(secret_path(root),{})
 return value if isinstance(value,dict) else {}

API_DEFAULTS={'openai':{'model':DEFAULT_MODEL,'web_search':True},'deepseek':{'model':'deepseek-flash','web_search':False}}
OLLAMA_DEFAULTS={'base_url':'http://192.168.0.31:11434','model':'gemma4:12b'}

def api_provider(backend):return 'deepseek' if backend=='deepseek' else 'openai'

def credential_name(backend):return 'deepseek_api_key' if api_provider(backend)=='deepseek' else 'api_key'

def credentials(root,backend=None):
 backend=backend or config(root)['backend'];provider=api_provider(backend)
 return secret(root).get(credential_name(provider)) or os.environ.get('DEEPSEEK_API_KEY' if provider=='deepseek' else 'OPENAI_API_KEY','')

def config(root,backend=None):
 value=_read(shared_root(root)/'assistant_backend.json',{});backend=backend or value.get('backend','codex')
 if backend=='ollama':
  options=value.get('ollama',{});return {'backend':'ollama','base_url':options.get('base_url',OLLAMA_DEFAULTS['base_url']),'model':options.get('model',OLLAMA_DEFAULTS['model']),'web_search':False}
 provider=api_provider(backend);options=value.get(provider,{})
 return {'backend':backend,'model':options.get('model',API_DEFAULTS[provider]['model']),'web_search':options.get('web_search',API_DEFAULTS[provider]['web_search']) if provider=='openai' else False}

def check_path(root,backend):return shared_root(root).parent/('runtime/ollama_connection_check.json' if backend=='ollama' else 'runtime/'+api_provider(backend)+'_connection_check.json')

def connection_check(root,options,key=None,connection=None):
 check=_read(check_path(root,options['backend']),{})
 fingerprint=_fingerprint([options.get('base_url'),options['model'],connection or {}]) if options['backend']=='ollama' else _fingerprint([options['model'],key,connection])
 if check.get('fingerprint')!=fingerprint:return {'ok':False,'stale':bool(check),'checked_at':check.get('checked_at')}
 return check


def mcp_connection(root,secrets=None):
 value=secret(root) if secrets is None else secrets
 if value.get('mcp_url'):
  headers={'Authorization':'Bearer '+value['mcp_token']} if value.get('mcp_token') else {}
  return {'url':value['mcp_url'],'headers':headers,'source':'panel'}
 path=Path.home()/'.codex/config.toml'
 try:item=tomllib.loads(path.read_text(encoding='utf-8')).get('mcp_servers',{}).get('home-assistant',{})
 except (OSError,ValueError):item={}
 if not item.get('url') or item.get('enabled') is False:raise ValueError('Uzupełnij adres serwera MCP Home Assistanta.')
 headers=dict(item.get('http_headers',{}))
 for name,variable in item.get('env_http_headers',{}).items():
  if os.environ.get(variable):headers[name]=os.environ[variable]
 if item.get('bearer_token_env_var'):
  token=os.environ.get(item['bearer_token_env_var'])
  if token:headers['Authorization']='Bearer '+token
 return {'url':item['url'],'headers':headers,'source':'existing_configuration'}

def optional_mcp_connection(root,secrets=None):
 if _read(Path(root)/'voice_device.json',{}).get('standalone') is True:return None
 try:return mcp_connection(root,secrets)
 except ValueError:return None

def _fingerprint(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()

def cli_model(root):
 value=_read(shared_root(root)/'assistant_backend.json',{}).get('codex',{})
 if 'model' in value:return value['model']
 from agent_preferences import load
 return load(shared_root(root)).get('cli_model','')

def public_state(root):
 options=config(root);stored=secret(root)
 try:connection=mcp_connection(root);mcp_ready=True;source=connection['source']
 except ValueError:connection={};mcp_ready=False;source=None
 dependencies=all(importlib.util.find_spec(name) is not None for name in ('openai','mcp','httpx'))
 profiles={};environment_keys={}
 for provider in API_DEFAULTS:
  profile=config(root,provider);key=credentials(root,provider);environment_keys[provider]=key
  from api_provider_errors import last_error
  profiles[provider]={**profile,'last_error':last_error(root,provider),'api_key_saved':bool(stored.get(credential_name(provider))),'api_key_configured':bool(key),'api_key_source':'file' if stored.get(credential_name(provider)) else 'environment' if key else None,'connection_check':connection_check(root,profile,key,connection)}
 revision=_fingerprint({'config':options,'providers':{k:config(root,k) for k in API_DEFAULTS},'ollama':config(root,'ollama'),'secret':stored,'environment_keys':environment_keys,'connection':connection,'cli_model':cli_model(root)})
 active=({'api_key_configured':False,'api_key_source':None,'connection_check':connection_check(root,options,None,optional_mcp_connection(root))} if options['backend']=='ollama' else profiles[api_provider(options['backend'])])
 mcp_check=_read(shared_root(root).parent/'runtime/mcp_connection_check.json',{})
 if not mcp_ready or mcp_check.get('fingerprint')!=_fingerprint(connection):mcp_check={}
 mcp_check={k:mcp_check[k] for k in ('ok','checked_at') if k in mcp_check}
 return {**options,'ollama':config(root,'ollama'),'cli_model':cli_model(root),'providers':profiles,'mcp_connection_check':mcp_check,'revision':revision,'api_key_configured':active['api_key_configured'],'api_key_source':active['api_key_source'],
  'mcp_configured':mcp_ready,'mcp_source':source,'dependencies_ready':dependencies,'connection_check':active['connection_check']}


def _write(path,value,private=False):
 path=Path(path);path.parent.mkdir(parents=True,exist_ok=True);pending=path.with_name(path.name+'.pending-'+uuid.uuid4().hex)
 try:
  fd=os.open(str(pending),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
  with os.fdopen(fd,'w',encoding='utf-8') as output:json.dump(value,output,ensure_ascii=True,indent=2);output.write('\n')
  os.replace(pending,path)
  if private:os.chmod(path,0o600)
 finally:pending.unlink(missing_ok=True)

def save(root,data):
 from speaker_settings import config_lock
 if not isinstance(data,dict) or set(data)-{'expected_revision','backend','api_provider','cli_model','model','web_search','api_key','clear_api_key','mcp_url','mcp_token','base_url'}:raise ValueError('Nieprawidłowe ustawienia backendu AI.')
 expected=data.get('expected_revision')
 if not isinstance(expected,str):raise ValueError('Odśwież ustawienia AI przed zapisem.')
 for field in ('web_search','clear_api_key'):
  if field in data and type(data[field]) is not bool:raise ValueError('Nieprawidłowy przełącznik AI.')
 for field in ('api_key','mcp_url','mcp_token','base_url'):
  if field in data and (not isinstance(data[field],str) or len(data[field])>2048 or any(ord(c)<32 for c in data[field])):raise ValueError('Nieprawidłowy sekret lub adres MCP.')
 with config_lock(shared_root(root)):
  current=public_state(root)
  if current['revision']!=expected:raise ValueError('Ustawienia AI zmieniły się. Odśwież panel przed zapisem.')
  backend=data.get('backend',config(root)['backend'])
  if backend not in ('codex','openai','deepseek','ollama'):raise ValueError('Wybierz Codex CLI, OpenAI API, DeepSeek API lub Ollama.')
  if 'cli_model' in data:
   from agent_preferences import validate
   if backend!='codex':raise ValueError('Model Codex CLI dotyczy połączenia Codex CLI.')
   validate({'cli_model':data['cli_model']})
 if backend=='ollama':
  proposed=config(root,'ollama');proposed['backend']='ollama'
  if 'base_url' in data:proposed['base_url']=data['base_url']
  if 'model' in data:proposed['model']=data['model']
  from ollama_backend import validate_base_url,check_connection
  proposed['base_url']=validate_base_url(proposed['base_url'])
  if not isinstance(proposed['model'],str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}',proposed['model']):raise ValueError('Nieprawidłowa nazwa modelu Ollama.')
  checked=check_connection(root,options=proposed,connection=optional_mcp_connection(root,secret(root)))
  with config_lock(shared_root(root)):
   if public_state(root)['revision']!=expected:raise ValueError('Ustawienia AI zmieniły się podczas sprawdzania. Odśwież panel.')
   path=shared_root(root)/'assistant_backend.json';raw=_read(path,{})
   raw.update(backend='ollama');raw['ollama']={'base_url':proposed['base_url'],'model':proposed['model']}
   _write(path,raw);_write(check_path(root,'ollama'),checked)
  return public_state(root)
 with config_lock(shared_root(root)):
  provider=data.get('api_provider',api_provider(backend))
  if not isinstance(provider,str) or provider not in API_DEFAULTS or backend!='codex' and provider!=backend:raise ValueError('Nieprawidłowy dostawca API.')
  proposed={**config(root,provider),'backend':backend};stored=secret(root)
  for field in ('model','web_search'):
   if field in data:proposed[field]=data[field]
  if not isinstance(proposed['model'],str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}',proposed['model']):raise ValueError('Nieprawidłowa nazwa modelu API.')
  if provider=='deepseek':
   if not proposed['model'].startswith('deepseek-'):raise ValueError('Wybierz model DeepSeek z listy modeli tego dostawcy.')
   proposed['web_search']=False
  name=credential_name(provider)
  if data.get('clear_api_key'):stored.pop(name,None)
  if data.get('api_key'):
   if not data['api_key'].startswith('sk-') or len(data['api_key'])<20:raise ValueError('Nieprawidłowy format klucza API.')
   stored[name]=data['api_key']
  if data.get('mcp_url'):
   try:url=urlsplit(data['mcp_url'])
   except ValueError:raise ValueError('Nieprawidłowy adres MCP.') from None
   if url.scheme not in ('http','https') or not url.hostname or url.username or url.password or url.fragment:raise ValueError('Nieprawidłowy adres HTTP serwera MCP.')
   stored['mcp_url']=data['mcp_url'];stored['mcp_token']=data.get('mcp_token','')
  elif data.get('mcp_token'):
   if not stored.get('mcp_url'):raise ValueError('Podaj adres MCP razem z tokenem.')
   stored['mcp_token']=data['mcp_token']
  key=stored.get(name) or os.environ.get('DEEPSEEK_API_KEY' if provider=='deepseek' else 'OPENAI_API_KEY','');checked=None
 if backend in API_DEFAULTS:
  if not key:raise ValueError('Najpierw podaj klucz API wybranego dostawcy.')
  if not current['dependencies_ready']:raise ValueError('Zainstaluj biblioteki API i MCP na serwerze.')
  from openai_api_backend import check_connection
  checked=check_connection(root,options=proposed,key=key,connection=optional_mcp_connection(root,stored))
 with config_lock(shared_root(root)):
  if public_state(root)['revision']!=expected:raise ValueError('Ustawienia AI zmieniły się podczas sprawdzania. Odśwież panel.')
  path=shared_root(root)/'assistant_backend.json';raw=_read(path,{})
  raw.update(backend=backend);raw[provider]={k:proposed[k] for k in ('model','web_search')}
  if 'cli_model' in data:raw['codex']={**raw.get('codex',{}),'model':data['cli_model']}
  _write(secret_path(root),stored,private=True);_write(path,raw)
  if checked:_write(check_path(root,provider),checked)
 return public_state(root)


def check(root):
 options=config(root)
 if options['backend']=='ollama':
  from ollama_backend import check_connection
  result=check_connection(root,options=options)
 else:
  from openai_api_backend import check_connection
  result=check_connection(root)
 _write(check_path(root,options['backend']),result)
 return public_state(root)


def delete_key(root,data):
 from speaker_settings import config_lock
 if not isinstance(data,dict) or set(data)!={'provider','expected_revision'} or data.get('provider') not in ('openai','deepseek'):raise ValueError('Nieprawidłowe żądanie usunięcia klucza API.')
 with config_lock(shared_root(root)):
  if public_state(root)['revision']!=data['expected_revision']:raise ValueError('Ustawienia AI zmieniły się. Odśwież panel przed zapisem.')
  stored=secret(root);name=credential_name(data['provider'])
  if not stored.get(name):raise ValueError('Brak zapisanego klucza API do usunięcia.')
  stored.pop(name);_write(secret_path(root),stored,private=True)
  check_path(root,data['provider']).unlink(missing_ok=True)
 return public_state(root)
