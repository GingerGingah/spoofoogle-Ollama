"""Unprivileged isolated STT/HA/Codex/Piper process over private stdio."""
import argparse,base64,ctypes,json,logging,os,sys,threading,queue
from pathlib import Path

def drop_network_capabilities():
 if sys.platform!='linux':return
 libc=ctypes.CDLL(None,use_errno=True)
 if libc.prctl(47,4,0,0,0)!=0:raise OSError(ctypes.get_errno(),'Cannot clear ambient capabilities')
 class Header(ctypes.Structure):_fields_=[('version',ctypes.c_uint32),('pid',ctypes.c_int)]
 class Data(ctypes.Structure):_fields_=[('effective',ctypes.c_uint32),('permitted',ctypes.c_uint32),('inheritable',ctypes.c_uint32)]
 header=Header(0x20080522,0);data=(Data*2)()
 if libc.capset(ctypes.byref(header),ctypes.byref(data))!=0:raise OSError(ctypes.get_errno(),'Cannot drop capabilities')

def run_requests(engine,input_stream,send):
 from device_agent_protocol import Output
 commands=queue.Queue(maxsize=4);events={};lock=threading.Lock();stopping=threading.Event()
 def read():
  try:
   for line in input_stream:
    if len(line)>12000000:raise ValueError('Oversized agent IPC request')
    request=json.loads(line)
    if request.get('type')=='close':break
    request_id=request.get('request_id')
    if type(request_id) is not int or request_id<1:raise ValueError('Invalid request identity')
    with lock:
     if request.get('type')=='cancel':
      event=events.get(request_id)
      if event is not None:event.set()
      continue
     if request.get('type')!='request' or request_id in events:raise ValueError('Invalid agent request')
     events[request_id]=threading.Event()
    commands.put_nowait(request)
  except Exception as error:send({'type':'error','request_id':None,'error_type':type(error).__name__})
  finally:
   stopping.set()
   with lock:
    for event in events.values():event.set()
   try:commands.put_nowait(None)
   except queue.Full:pass
 threading.Thread(target=read,name='device-agent-input',daemon=True).start()
 while not stopping.is_set():
  request=commands.get()
  if request is None:break
  request_id=request['request_id']
  try:
   with lock:event=events[request_id]
   raw=base64.b64decode(request['data'],validate=True)
   callback=engine.continuation if request.get('continuation') else engine.question
   output=Output(send,request_id,event);output.arbitration_context=request.get('arbitration_context')
   output.capture_seconds=request.get('capture_seconds');output.endpoint_diagnostics=request.get('endpoint_diagnostics',{})
   output.capture_ended_at=request.get('capture_ended_at')
   output.acoustic_context=request.get('acoustic_context')
   callback(raw,output,request['stream'],request['sequence'])
   send({'type':'complete','request_id':request_id})
  except Exception as error:send({'type':'error','request_id':request_id,'error_type':type(error).__name__})
  finally:
   with lock:events.pop(request_id,None)

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--app',required=True);args=parser.parse_args()
 drop_network_capabilities()
 root=Path(args.app).resolve();sys.path.insert(0,str(root))
 from privacy import log_handler,housekeeping
 cleanup_stop=threading.Event();housekeeping(root,cleanup_stop)
 logging.basicConfig(level=logging.INFO,format='%(asctime)s %(threadName)s %(message)s',handlers=[log_handler(root,'assistant.log')])
 write_lock=threading.Lock()
 def send(message):
  with write_lock:print(json.dumps(message),flush=True)
 from egress_policy import EgressPolicy
 backend=json.loads((root/'assistant_backend.json').read_text()).get('backend','codex')
 from network_environment import load as load_network
 EgressPolicy(lan=load_network(root)['subnet'],api_host={'codex':'localhost','openai':'api.openai.com','deepseek':'api.deepseek.com','ollama':'localhost'}[backend],extra_api_hosts=() if ai_backend=='ollama' else ('api.openai.com','api.deepseek.com')).install()
 from native_engine import Engine
 engine=Engine()
 send({'type':'ready'})
 try:
  run_requests(engine,sys.stdin.buffer,send)
 finally:
  cleanup_stop.set()
  engine.close()
  from mini_timers import close
  close()
  from codex_session import close
  close()
if __name__=='__main__':main()
