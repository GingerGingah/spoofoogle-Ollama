import datetime,json,os,random,ssl,tempfile,time,unittest
from pathlib import Path
from unittest.mock import patch
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
import tls_client_hello as diag
from tls_diagnostic_evidence import startup_context,report as tls_report

HOST='assistant-s3-pa.googleapis.com'
def vector(data,width=2):return len(data).to_bytes(width,'big')+data
def extension(kind,data):return kind.to_bytes(2,'big')+vector(data)
def hello(host=HOST,alpn=(b'h2',b'http/1.1'),extensions=None):
 extra=extension(0,vector(b'\x00'+vector(host.encode()))) if host is not None else b''
 if alpn is not None:extra+=extension(16,vector(b''.join(vector(v,1) for v in alpn)))
 extra+=extension(43,vector(b'\x03\x04\x03\x03',1))+extension(13,vector(b'\x08\x04\x04\x03'))+extension(10,vector(b'\x00\x1d\x00\x17'))
 extra+=extension(35,b'private-ticket-value')+extension(41,b'private-psk-identity')+extension(12345,b'private extension content')
 if extensions is not None:extra=extensions
 payload=b'\x03\x03'+b'private-random-value'.ljust(32,b'x')+vector(b'private-session-id',1)+vector(b'\x13\x01\x13\x02\xc0\x2f')+b'\x01\x00'+vector(extra)
 return b'\x01'+vector(payload,3)

class ClientHelloParserTests(unittest.TestCase):
 def test_extracts_only_bounded_public_metadata(self):
  value=diag.parse_client_hello(hello());text=json.dumps(value)
  self.assertEqual(value['status'],'captured');self.assertEqual(value['sni'],HOST);self.assertEqual(value['offered_versions'],['0x0304','0x0303']);self.assertEqual(value['cipher_suites'],['0x1301','0x1302','0xc02f']);self.assertEqual(value['alpn'],['h2','http/1.1']);self.assertTrue(value['pre_shared_key_present'])
  for private in ('private-random','private-session','private-ticket','private-psk','private extension'):self.assertNotIn(private,text)
 def test_private_host_and_nonstandard_alpn_are_redacted(self):
  value=diag.parse_client_hello(hello(host='private-speaker.local',alpn=(b'private protocol secret',)))
  self.assertEqual(value['sni'],'redacted');self.assertEqual(value['alpn'],['other']);self.assertNotIn('private',json.dumps(value))
 def test_no_sni_and_no_alpn_are_not_invented(self):
  value=diag.parse_client_hello(hello(host=None,alpn=None));self.assertIsNone(value['sni']);self.assertFalse(value['sni_present']);self.assertFalse(value['alpn_present'])
 def test_legacy_version_is_separate_from_supported_versions(self):
  value=diag.parse_client_hello(hello(extensions=b''));self.assertEqual(value['offered_versions'],['0x0303']);self.assertFalse(value['supported_versions_present'])
 def test_malformed_and_oversized_input_never_exports_raw_content(self):
  for data in (b'',b'private',hello()[:-1],hello()+b'private',b'\x01\xff\xff\xff',b'x'*65537):
   value=diag.parse_client_hello(data);self.assertIn(value['status'],('malformed','oversized','not_client_hello'));self.assertNotIn('private',json.dumps(value))
 def test_duplicate_extensions_are_malformed(self):
  ext=extension(43,vector(b'\x03\x04',1));self.assertEqual(diag.parse_client_hello(hello(extensions=ext+ext))['status'],'malformed')
 def test_odd_cipher_or_supported_version_vectors_are_malformed(self):
  self.assertEqual(diag.parse_client_hello(hello(extensions=extension(43,vector(b'\x03',1))))['status'],'malformed')
 def test_encrypted_hello_is_flagged_without_exporting_its_payload(self):
  value=diag.parse_client_hello(hello(extensions=extension(65037,b'private encrypted hello')));self.assertTrue(value['encrypted_client_hello_present']);self.assertNotIn('private',json.dumps(value))
 def test_parser_handles_random_input_without_exceptions(self):
  rng=random.Random(7)
  for size in range(512):json.dumps(diag.parse_client_hello(rng.randbytes(size)),allow_nan=False)
 def test_runtime_samples_are_sanitized_again_before_export(self):
  sample={'client_hello':{'status':'captured','sni':'private-speaker.local','sni_present':True,'offered_versions':['private','0x0304'],'cipher_suites':['private','0x1301'],'alpn':['private'],'session_id':'private'},'outcome':'private','error_reason':'private','raw':'private','peer_alerts':[{'level':2,'description':48,'secret':'private'}]}
  value=diag.safe_sample(sample);self.assertNotIn('private',json.dumps(value));self.assertEqual(value['client_hello']['sni'],'redacted')
 def test_history_deduplicates_and_is_bounded(self):
  rows=[];now=time.time()
  for index in range(diag.MAX_SAMPLES+5):
   observer=diag.HandshakeObserver();observer.message('read',22,1,hello(host=f'host{index}.googleapis.com'));rows=diag.remember(rows,observer.finish('accepted'),now)
  self.assertEqual(len(rows),diag.MAX_SAMPLES)
  rows=diag.remember(rows,rows[-1],now);self.assertEqual(rows[-1]['count'],2)
 def test_grease_rotation_does_not_evict_other_services(self):
  now=time.time();rows=[]
  other={'client_hello':diag.parse_client_hello(hello(host='play.googleapis.com')),'outcome':'accepted'}
  rows=diag.remember(rows,other,now)
  for index in range(diag.MAX_SAMPLES*3):
   grease=f'0x{0x0a0a+0x1010*(index%16):04x}'
   client=diag.parse_client_hello(hello(host='connectivitycheck.gstatic.com'))
   for field in ('offered_versions','cipher_suites','signature_algorithms','supported_groups'):
    client[field].insert(0,grease)
   value={'client_hello':client,'outcome':'tls_error','error_reason':'SSLV3_ALERT_CERTIFICATE_UNKNOWN'}
   rows=diag.remember(rows,value,now+index+1)
  self.assertEqual(len(rows),2)
  self.assertEqual(rows[0]['client_hello']['sni'],'play.googleapis.com')
  self.assertEqual(rows[1]['count'],diag.MAX_SAMPLES*3)
  self.assertEqual(rows[1]['first_seen'],now+1)
  self.assertEqual(rows[1]['last_seen'],now+diag.MAX_SAMPLES*3)
  self.assertEqual(rows[1]['client_hello']['offered_versions'][0],'0xfafa')
  self.assertEqual(client['cipher_suites'][0],'0xfafa')
 def test_grease_grouping_preserves_real_differences(self):
  now=time.time();rows=[]
  base={'client_hello':diag.parse_client_hello(hello()),'outcome':'accepted'}
  base['client_hello']['cipher_suites'].insert(0,'0x1a1a')
  rows=diag.remember(rows,base,now)
  for cipher in ('0x2a2a','0x1a2a','0x2a1a','0x1303'):
   client=dict(base['client_hello']);client['cipher_suites']=[cipher]+client['cipher_suites'][1:]
   rows=diag.remember(rows,dict(base,client_hello=client),now)
  self.assertEqual(len(rows),4)
  self.assertEqual(rows[0]['count'],2)
  rows=diag.remember(rows,dict(base,outcome='tls_error',error_reason='SSLV3_ALERT_CERTIFICATE_UNKNOWN'),now)
  rows=diag.remember(rows,dict(base,server_context_host=HOST),now)
  self.assertEqual(len(rows),6)
 def test_no_raw_hello_is_retained_by_observer(self):
  observer=diag.HandshakeObserver();observer.message('read',22,1,hello());observer.finish('accepted');before=dict(observer.__dict__)
  observer.message('read',23,23,b'private conversation');observer.message('read',22,1,hello(host='private.example'))
  self.assertEqual(observer.__dict__,before);self.assertNotIn('private',repr(observer.__dict__))
 def test_callback_failure_cannot_escape_into_tls_io(self):
  class Connection:pass
  conn=Connection();conn._spoofoogle_tls_observer=diag.HandshakeObserver()
  with patch.object(conn._spoofoogle_tls_observer,'message',side_effect=RuntimeError('private exception')):diag._message_callback(conn,'read',771,22,1,hello())
 def test_callback_install_is_optional_and_preserves_existing_callback(self):
  class Missing:pass
  self.assertFalse(diag.install(Missing()))
  context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);callback=lambda *args:None;context._msg_callback=callback
  self.assertFalse(diag.install(context));self.assertIs(context._msg_callback,callback)
 def test_eof_does_not_claim_certificate_rejection(self):
  observer=diag.HandshakeObserver();observer.message('read',22,1,hello());value=diag.assessment(observer.finish('tls_error','UNEXPECTED_EOF_WHILE_READING'),{})
  self.assertEqual(value['category'],'eof_without_observed_peer_alert');self.assertFalse(value['firmware_trust_proven'])
 def test_server_alert_and_peer_alert_are_distinguished(self):
  for direction,code,expected in (('read',48,'peer_reported_unknown_ca'),('read',70,'peer_reported_protocol_version'),('write',70,'server_protocol_rejection')):
   observer=diag.HandshakeObserver();observer.message(direction,21,code,bytes((2,code)));self.assertEqual(diag.assessment(observer.finish('tls_error'),{})['category'],expected)
 def test_no_alpn_overlap_does_not_make_an_accepted_handshake_failed(self):
  observer=diag.HandshakeObserver();observer.message('read',22,1,hello(alpn=(b'http/1.1',)))
  value=diag.assessment(observer.finish('accepted'),{'alpn':['h2']});self.assertEqual(value['category'],'handshake_accepted');self.assertEqual(value['alpn_overlap'],'none')

class TLSMemoryBIOTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory();cls.directory=Path(cls.temp.name)
  key=rsa.generate_private_key(public_exponent=65537,key_size=2048);now=datetime.datetime.now(datetime.timezone.utc)
  name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'synthetic TLS test')])
  cert=x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(3).not_valid_before(now-datetime.timedelta(days=1)).not_valid_after(now+datetime.timedelta(days=1)).add_extension(x509.BasicConstraints(ca=True,path_length=None),critical=True).add_extension(x509.SubjectAlternativeName([x509.DNSName(HOST)]),critical=False).sign(key,hashes.SHA256())
  cls.cert=cls.directory/'cert.pem';cls.cert.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
  cls.key=cls.directory/'key.pem';cls.key.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
 @classmethod
 def tearDownClass(cls):cls.temp.cleanup()
 def contexts(self,trust=True,tls12=False,client_alpn=('h2',),server_alpn=('h2',)):
  server=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);server.load_cert_chain(self.cert,self.key);server.set_alpn_protocols(list(server_alpn));self.assertTrue(diag.install(server))
  client=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT);client.check_hostname=False
  if trust:client.load_verify_locations(cafile=str(self.cert))
  client.set_alpn_protocols(list(client_alpn))
  if tls12:server.maximum_version=client.maximum_version=ssl.TLSVersion.TLSv1_2
  return server,client
 def pump(self,server_ctx,client_ctx,chunk=65536,server_hostname=HOST):
  sin,sout,cin,cout=(ssl.MemoryBIO() for _ in range(4));server=server_ctx.wrap_bio(sin,sout,server_side=True);client=client_ctx.wrap_bio(cin,cout,server_side=False,server_hostname=server_hostname)
  observer=diag.HandshakeObserver(HOST);server._spoofoogle_tls_observer=observer
  done={'server':False,'client':False};errors={}
  for _ in range(1000):
   for name,conn in (('client',client),('server',server)):
    if done[name] or name in errors:continue
    try:conn.do_handshake();done[name]=True
    except ssl.SSLWantReadError:pass
    except ssl.SSLError as error:errors[name]=getattr(error,'reason',None)
   progressed=False
   for source,target in ((cout,sin),(sout,cin)):
    data=source.read()
    if data:
     progressed=True
     for offset in range(0,len(data),chunk):target.write(data[offset:offset+chunk])
   if all(done.values()) or ('server' in errors and not progressed):break
  return observer,done,errors,server,client
 def test_real_tls13_and_fragmented_tls12_hello_are_observed(self):
  for tls12,chunk in ((False,65536),(True,7)):
   contexts=self.contexts(tls12=tls12);observer,done,errors,server,client=self.pump(*contexts,chunk=chunk)
   self.assertEqual(errors,{});self.assertTrue(all(done.values()))
   sample=observer.finish('accepted');self.assertEqual(sample['client_hello']['status'],'captured');self.assertEqual(sample['client_hello']['sni'],HOST);self.assertTrue(sample['server_hello_sent']);self.assertIn(sample['selected']['selected_version'],('0x0303','0x0304'))
   startup=startup_context(self.directory,self.cert,HOST,contexts[0],('h2',));self.assertEqual(diag.assessment(sample,startup)['protocol_overlap'],'present');self.assertEqual(diag.assessment(sample,startup)['cipher_overlap'],'present')
 def test_actual_unknown_ca_alert_is_recorded_on_server(self):
  observer,done,errors,_,_=self.pump(*self.contexts(trust=False))
  self.assertIn('client',errors);self.assertIn('server',errors)
  sample=observer.finish('tls_error',errors['server']);self.assertEqual(diag.assessment(sample,{})['category'],'peer_reported_unknown_ca');self.assertIn(48,[v['description'] for v in sample['peer_alerts']])
 def test_actual_no_shared_cipher_is_classified_separately(self):
  server,client=self.contexts(tls12=True);server.set_ciphers('ECDHE-RSA-AES128-GCM-SHA256');client.set_ciphers('ECDHE-RSA-AES256-GCM-SHA384')
  observer,done,errors,_,_=self.pump(server,client);self.assertEqual(errors.get('server'),'NO_SHARED_CIPHER')
  self.assertEqual(diag.assessment(observer.finish('tls_error',errors['server']),{})['category'],'server_reported_no_shared_cipher')
 def test_actual_version_mismatch_is_not_reported_as_ca_failure(self):
  server,client=self.contexts();server.minimum_version=ssl.TLSVersion.TLSv1_3;client.maximum_version=ssl.TLSVersion.TLSv1_2
  observer,done,errors,_,_=self.pump(server,client);sample=observer.finish('tls_error',errors.get('server'))
  self.assertEqual(diag.assessment(sample,{})['category'],'server_protocol_rejection')
 def test_actual_alpn_mismatch_can_still_complete_tls(self):
  contexts=self.contexts(client_alpn=('http/1.1',));observer,done,errors,_,_=self.pump(*contexts)
  self.assertEqual(errors,{});self.assertTrue(all(done.values()));sample=observer.finish('accepted');value=diag.assessment(sample,{'alpn':['h2']});self.assertEqual(value['alpn_overlap'],'none');self.assertEqual(value['category'],'handshake_accepted')
 def test_real_eof_after_server_hello_remains_undetermined_trust(self):
  server_ctx,client_ctx=self.contexts();sin,sout,cin,cout=(ssl.MemoryBIO() for _ in range(4));server=server_ctx.wrap_bio(sin,sout,server_side=True);client=client_ctx.wrap_bio(cin,cout,server_side=False,server_hostname=HOST);observer=diag.HandshakeObserver();server._spoofoogle_tls_observer=observer
  with self.assertRaises(ssl.SSLWantReadError):client.do_handshake()
  sin.write(cout.read())
  with self.assertRaises(ssl.SSLWantReadError):server.do_handshake()
  sin.write_eof()
  with self.assertRaises(ssl.SSLError) as error:server.do_handshake()
  sample=observer.finish('tls_error',error.exception.reason);self.assertTrue(sample['server_hello_sent']);self.assertEqual(diag.assessment(sample,{})['category'],'eof_without_observed_peer_alert')

 def test_observer_exception_during_real_tls_does_not_break_handshake(self):
  contexts=self.contexts()
  with patch.object(diag.HandshakeObserver,'message',side_effect=RuntimeError('private callback exception')):
   observer,done,errors,_,_=self.pump(*contexts)
  self.assertEqual(errors,{});self.assertTrue(all(done.values()));self.assertEqual(observer.hello['status'],'not_observed')

 def test_hello_retry_request_is_not_mistaken_for_full_server_hello(self):
  server_ctx,client_ctx=self.contexts();server_ctx.set_ecdh_curve('prime256v1')
  sin,sout,cin,cout=(ssl.MemoryBIO() for _ in range(4));server=server_ctx.wrap_bio(sin,sout,server_side=True);client=client_ctx.wrap_bio(cin,cout,server_side=False,server_hostname=HOST);observer=diag.HandshakeObserver();server._spoofoogle_tls_observer=observer
  with self.assertRaises(ssl.SSLWantReadError):client.do_handshake()
  sin.write(cout.read())
  with self.assertRaises(ssl.SSLWantReadError):server.do_handshake()
  sample=observer.finish('interrupted');self.assertTrue(sample['hello_retry_request_sent']);self.assertFalse(sample['server_hello_sent'])

 def test_sni_context_switch_preserves_observer_and_records_selected_context(self):
  server,client=self.contexts(client_alpn=('http/1.1',),server_alpn=('h2',))
  target,_=self.contexts(server_alpn=('http/1.1',))
  def sni(conn,name,context):
   conn.context=target;diag.selected_context(conn,'clients3.google.com')
  server.set_servername_callback(sni)
  observer,done,errors,connection,_=self.pump(server,client,server_hostname='clients3.google.com')
  self.assertEqual(errors,{});self.assertTrue(all(done.values()));self.assertEqual(connection.selected_alpn_protocol(),'http/1.1');sample=observer.finish('accepted');self.assertEqual(sample['server_context_host'],'clients3.google.com');self.assertEqual(sample['client_hello']['sni'],'clients3.google.com')
