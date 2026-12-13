"""Bounded initial TLS handshake metadata; no raw payload retention or TLS policy changes."""
import math,re,time
from tls_diagnostic_evidence import public_google_host
from speaker_transport_profiles import BOOTSTRAP_HOSTS
CONTEXT_HOSTS=frozenset(BOOTSTRAP_HOSTS+('assistant-s3-pa.googleapis.com','connectivitycheck.gstatic.com'))

MAX_HELLO=65536
MAX_SAMPLES=16
TLS_REASONS=frozenset(('TLSV1_ALERT_UNKNOWN_CA','TLSV1_ALERT_BAD_CERTIFICATE','CERTIFICATE_VERIFY_FAILED','UNEXPECTED_EOF_WHILE_READING','SSLV3_ALERT_BAD_CERTIFICATE','WRONG_VERSION_NUMBER','TLSV1_ALERT_PROTOCOL_VERSION','UNSUPPORTED_PROTOCOL','NO_SHARED_CIPHER','SSLV3_ALERT_CERTIFICATE_UNKNOWN','SSLV3_ALERT_CERTIFICATE_EXPIRED','SSLV3_ALERT_HANDSHAKE_FAILURE','TLSV1_ALERT_INTERNAL_ERROR'))
HEX=re.compile(r'^0x[0-9a-f]{4}$')
VERSIONS={'TLSv1':769,'TLSv1_1':770,'TLSv1.1':770,'TLSv1_2':771,'TLSv1.2':771,'TLSv1_3':772,'TLSv1.3':772}

class InvalidHello(ValueError):pass
class Reader:
 def __init__(self,data):self.data=memoryview(data);self.pos=0
 def take(self,size):
  if size<0 or self.pos+size>len(self.data):raise InvalidHello()
  value=self.data[self.pos:self.pos+size];self.pos+=size;return value
 def integer(self,size):return int.from_bytes(self.take(size),'big')
 def vector(self,width):return self.take(self.integer(width))
 def done(self):return self.pos==len(self.data)

def _ids(data,limit):
 if len(data)%2:raise InvalidHello()
 return [f'0x{int.from_bytes(data[i:i+2],"big"):04x}' for i in range(0,min(len(data),limit*2),2)]

def parse_client_hello(data):
 if not isinstance(data,(bytes,bytearray,memoryview)):return {'status':'malformed'}
 if len(data)>MAX_HELLO:return {'status':'oversized'}
 try:
  packet=Reader(data)
  if packet.integer(1)!=1:return {'status':'not_client_hello'}
  length=packet.integer(3)
  if length!=len(data)-4:raise InvalidHello()
  legacy=packet.integer(2);packet.take(32)
  session=packet.vector(1)
  if len(session)>32:raise InvalidHello()
  cipher_bytes=packet.vector(2)
  if not cipher_bytes:raise InvalidHello()
  ciphers=_ids(cipher_bytes,128)
  if not len(packet.vector(1)):raise InvalidHello()
  values={'status':'captured','sni':None,'sni_present':False,'legacy_version':f'0x{legacy:04x}','offered_versions':[f'0x{legacy:04x}'],'supported_versions_present':False,'cipher_suites':ciphers,'cipher_suites_truncated':len(cipher_bytes)>256,'alpn':[],'alpn_present':False,'alpn_truncated':False,'signature_algorithms':[],'supported_groups':[],'encrypted_client_hello_present':False,'pre_shared_key_present':False}
  if packet.done():return values
  extensions=Reader(packet.vector(2))
  if not packet.done():raise InvalidHello()
  seen=set()
  while not extensions.done():
   kind=extensions.integer(2);body=Reader(extensions.vector(2))
   if kind in seen:raise InvalidHello()
   seen.add(kind)
   if len(seen)>256:raise InvalidHello()
   if kind==0:
    names=Reader(body.vector(2));found=False
    while not names.done():
     name_type=names.integer(1);name=names.vector(2)
     if name_type==0:
      if found or not len(name):raise InvalidHello()
      found=True;values['sni_present']=True
      try:host=bytes(name).decode('ascii')
      except UnicodeError:host=None
      values['sni']=public_google_host(host) or 'redacted'
    if not body.done():raise InvalidHello()
   elif kind==16:
    protocols=Reader(body.vector(2));count=0
    while not protocols.done():
     value=protocols.vector(1)
     if not len(value):raise InvalidHello()
     count+=1
     if count<=16:
      protocol=bytes(value);values['alpn'].append('h2' if protocol==b'h2' else 'http/1.1' if protocol==b'http/1.1' else 'other')
    if not body.done() or count==0:raise InvalidHello()
    values.update(alpn_present=True,alpn_truncated=count>16)
   elif kind==43:
    versions=body.vector(1)
    if not len(versions) or not body.done():raise InvalidHello()
    values.update(offered_versions=_ids(versions,128),supported_versions_present=True)
   elif kind in (10,13):
    ids=body.vector(2)
    if not body.done():raise InvalidHello()
    values['supported_groups' if kind==10 else 'signature_algorithms']=_ids(ids,64)
   elif kind==65037:values['encrypted_client_hello_present']=True
   elif kind==41:values['pre_shared_key_present']=True
  return values
 except (InvalidHello,ValueError,TypeError,OverflowError):return {'status':'malformed'}

def parse_server_hello(data):
 try:
  if not isinstance(data,(bytes,bytearray,memoryview)) or len(data)>MAX_HELLO:raise InvalidHello()
  packet=Reader(data)
  if packet.integer(1)!=2 or packet.integer(3)!=len(data)-4:raise InvalidHello()
  version=packet.integer(2);server_random=packet.take(32);packet.vector(1);cipher=packet.integer(2);packet.integer(1)
  if not packet.done():
   extensions=Reader(packet.vector(2))
   if not packet.done():raise InvalidHello()
   while not extensions.done():
    kind=extensions.integer(2);body=extensions.vector(2)
    if kind==43:
     if len(body)!=2:raise InvalidHello()
     version=int.from_bytes(body,'big')
  return {'selected_version':f'0x{version:04x}','selected_cipher':f'0x{cipher:04x}','hello_retry_request':server_random==bytes.fromhex('cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c')}
 except (InvalidHello,ValueError,TypeError,OverflowError):return {}

class HandshakeObserver:
 def __init__(self,context_host=None):self.context_host=context_host if isinstance(context_host,str) and context_host in CONTEXT_HOSTS else None;self.active=True;self.hello={'status':'not_observed'};self.server_hello=False;self.hello_retry=False;self.selected={};self.peer_alerts=[];self.server_alerts=[]
 def message(self,direction,content_type,msg_type,data):
  if not self.active:return
  if direction=='read' and content_type==22 and msg_type==1:self.hello=parse_client_hello(data)
  elif direction=='write' and content_type==22 and msg_type==2:
   self.selected=parse_server_hello(data)
   if self.selected.get('hello_retry_request'):self.hello_retry=True
   else:self.server_hello=True
  elif content_type==21 and direction in ('read','write') and len(data)==2:
   alerts=self.peer_alerts if direction=='read' else self.server_alerts
   if len(alerts)<4:alerts.append({'level':int(data[0]),'description':int(data[1])})
 def finish(self,outcome,reason=None):
  self.active=False
  return safe_sample({'server_context_host':self.context_host,'client_hello':self.hello,'server_hello_sent':self.server_hello,'hello_retry_request_sent':self.hello_retry,'selected':self.selected,'peer_alerts':self.peer_alerts,'server_alerts':self.server_alerts,'outcome':outcome,'error_reason':reason})

def selected_context(conn,host):
 try:
  observer=getattr(conn,'_spoofoogle_tls_observer',None)
  if observer is not None:observer.context_host=host if isinstance(host,str) and host in CONTEXT_HOSTS else None
 except Exception:pass

def _message_callback(conn,direction,version,content_type,msg_type,data):
 try:
  observer=getattr(conn,'_spoofoogle_tls_observer',None)
  if observer is not None:observer.message(direction,content_type,msg_type,data)
 except Exception:pass  # CPython delays callback exceptions into TLS I/O; never propagate diagnostics errors.

def install(context):
 try:
  if not hasattr(context,'_msg_callback') or context._msg_callback is not None:return False
  context._msg_callback=_message_callback;return True
 except Exception:return False

def _hex_values(value,limit):
 return [v for v in value[:limit] if isinstance(v,str) and HEX.fullmatch(v)] if isinstance(value,list) else []

def _alerts(value):
 return [{'level':v['level'],'description':v['description']} for v in value[:4] if isinstance(v,dict) and type(v.get('level')) is int and v['level'] in (1,2) and type(v.get('description')) is int and 0<=v['description']<=255] if isinstance(value,list) else []

def safe_sample(value):
 value=value if isinstance(value,dict) else {};hello=value.get('client_hello',{});hello=hello if isinstance(hello,dict) else {}
 status=hello.get('status');status=status if status in ('captured','malformed','oversized','not_observed','not_client_hello') else 'not_observed'
 clean={'status':status}
 if status=='captured':
  host=hello.get('sni');legacy=hello.get('legacy_version');alpn=hello.get('alpn',[]);alpn=alpn if isinstance(alpn,list) else []
  clean.update(sni=public_google_host(host) or ('redacted' if hello.get('sni_present') is True else None),sni_present=hello.get('sni_present') is True,legacy_version=legacy if isinstance(legacy,str) and HEX.fullmatch(legacy) else None,offered_versions=_hex_values(hello.get('offered_versions'),128),cipher_suites=_hex_values(hello.get('cipher_suites'),128),alpn=[v if v in ('h2','http/1.1') else 'other' for v in alpn[:16]],signature_algorithms=_hex_values(hello.get('signature_algorithms'),64),supported_groups=_hex_values(hello.get('supported_groups'),64))
  for field in ('supported_versions_present','cipher_suites_truncated','alpn_present','alpn_truncated','encrypted_client_hello_present','pre_shared_key_present'):clean[field]=hello.get(field) is True
 selected=value.get('selected',{});selected=selected if isinstance(selected,dict) else {}
 outcome=value.get('outcome');outcome=outcome if outcome in ('accepted','tls_error','timeout','transport_error','interrupted') else 'interrupted'
 return {'server_context_host':value.get('server_context_host') if isinstance(value.get('server_context_host'),str) and value['server_context_host'] in CONTEXT_HOSTS else None,'client_hello':clean,'server_hello_sent':value.get('server_hello_sent') is True,'hello_retry_request_sent':value.get('hello_retry_request_sent') is True,'selected':{key:selected.get(key) if isinstance(selected.get(key),str) and HEX.fullmatch(selected[key]) else None for key in ('selected_version','selected_cipher')},'peer_alerts':_alerts(value.get('peer_alerts')),'server_alerts':_alerts(value.get('server_alerts')),'outcome':outcome,'error_reason':value.get('error_reason') if isinstance(value.get('error_reason'),str) and value['error_reason'] in TLS_REASONS else None}

def _stamp(value,now):
 try:return float(value) if type(value) in (int,float) and math.isfinite(value) and 0<value<=now+60 else None
 except OverflowError:return None

def safe_samples(value,now):
 result=[]
 for row in value[-MAX_SAMPLES:] if isinstance(value,list) else []:
  if not isinstance(row,dict):continue
  first=_stamp(row.get('first_seen'),now);last=_stamp(row.get('last_seen'),now);count=row.get('count')
  if not first or not last or last<first or type(count) is not int or not 1<=count<=4294967295:continue
  result.append(safe_sample(row)|{'first_seen':first,'last_seen':last,'count':count})
 return result

def _grease_group_id(value):
 # RFC 8701: 0x0a0a, 0x1a1a, ..., 0xfafa. Input is already sanitized.
 number=int(value,16)
 return '0x0a0a' if number>>8==number&0xff and number&0x0f0f==0x0a0a else value

def _group_key(sample):
 # Normalize only the comparison key; retain the latest observed IDs in the report.
 key={k:v for k,v in sample.items() if k not in ('first_seen','last_seen','count')}
 hello=dict(key['client_hello'])
 for field in ('offered_versions','cipher_suites','signature_algorithms','supported_groups'):
  if field in hello:hello[field]=[_grease_group_id(v) for v in hello[field]]
 key['client_hello']=hello
 return key

def remember(previous,value,now=None):
 now=time.time() if now is None else now;rows=safe_samples(previous,now);sample=safe_sample(value);key=_group_key(sample)
 for index,row in enumerate(rows):
  if _group_key(row)==key:
   rows.pop(index);rows.append(sample|{'first_seen':row['first_seen'],'last_seen':now,'count':min(4294967295,row['count']+1)});return rows
 return (rows+[sample|{'first_seen':now,'last_seen':now,'count':1}])[-MAX_SAMPLES:]

def assessment(sample,context):
 sample=safe_sample(sample);hello=sample['client_hello'];context=context if isinstance(context,dict) else {}
 peer={v['description'] for v in sample['peer_alerts']};server={v['description'] for v in sample['server_alerts']};reason=sample['error_reason']
 if sample['outcome']=='accepted':category='handshake_accepted'
 elif 48 in peer or reason=='TLSV1_ALERT_UNKNOWN_CA':category='peer_reported_unknown_ca'
 elif peer&{42,43,44,45,46} or reason in ('TLSV1_ALERT_BAD_CERTIFICATE','SSLV3_ALERT_BAD_CERTIFICATE','SSLV3_ALERT_CERTIFICATE_UNKNOWN','SSLV3_ALERT_CERTIFICATE_EXPIRED'):category='peer_reported_certificate_error'
 elif 70 in peer or reason=='TLSV1_ALERT_PROTOCOL_VERSION':category='peer_reported_protocol_version'
 elif 70 in server or reason=='UNSUPPORTED_PROTOCOL':category='server_protocol_rejection'
 elif reason=='NO_SHARED_CIPHER':category='server_reported_no_shared_cipher'
 elif reason=='UNEXPECTED_EOF_WHILE_READING':category='eof_without_observed_peer_alert' if not peer else 'eof_after_peer_alert'
 elif sample['outcome']=='timeout':category='handshake_timeout'
 else:category='undetermined'
 versions=hello.get('offered_versions',[]);offered={int(v,16) for v in versions if v in ('0x0301','0x0302','0x0303','0x0304')}
 minimum=VERSIONS.get(context.get('minimum_version'),769 if context.get('minimum_version')=='MINIMUM_SUPPORTED' else None)
 maximum=VERSIONS.get(context.get('maximum_version'),772 if context.get('maximum_version')=='MAXIMUM_SUPPORTED' else None)
 version_overlap=('present' if any(minimum<=v<=maximum for v in offered) else 'none') if offered and minimum and maximum else 'unknown'
 ciphers=_hex_values(context.get('cipher_suites'),128);client=hello.get('cipher_suites',[])
 cipher_overlap='present' if ciphers and client and set(ciphers)&set(client) else 'none' if ciphers and client and not hello.get('cipher_suites_truncated') else 'unknown'
 alpn=context.get('alpn',[]);alpn=alpn if isinstance(alpn,list) else []
 alpn_overlap='not_offered' if hello.get('status')=='captured' and not hello.get('alpn_present') else 'present' if set(hello.get('alpn',[]))&set(alpn) else 'none' if hello.get('alpn_present') and alpn and 'other' not in hello.get('alpn',[]) and not hello.get('alpn_truncated') else 'unknown'
 return {'category':category,'protocol_overlap':version_overlap,'cipher_overlap':cipher_overlap,'alpn_overlap':alpn_overlap,'firmware_trust_proven':False,'overlap_is_not_handshake_success_proof':True}
