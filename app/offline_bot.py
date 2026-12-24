"""Experimental local S3 listener. Does not proxy requests to Google.

This removes the PC's S3 upstream only. Cast output can still cause the Mini to
contact Google, so this stage must not be called full device isolation.
"""
import argparse
import json
import logging
import os
from pathlib import Path
import socket
import ssl
import threading
import time
from egress_policy import EgressPolicy
from s3_offline import run_offline_s3, load_control_config
from privacy import housekeeping,log_handler,settings

ROOT = Path(__file__).parent
SOURCE = ROOT/'assets'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8443)
    parser.add_argument('--seconds', type=int, default=180,
                        help='0 = no time limit; otherwise 30..600 seconds')
    parser.add_argument('--playback', choices=['reference', 'native'], default='native')
    parser.add_argument('--stop-file', type=Path)
    parser.add_argument('--local-connectivity', action='store_true')
    parser.add_argument('--http-probe-port', type=int, default=80)
    parser.add_argument('--observe-bootstrap', action='store_true')
    parser.add_argument('--capture-registration',action='store_true')
    args = parser.parse_args()
    from network_environment import legacy_enabled
    if not legacy_enabled(ROOT):return
    if args.capture_registration and not args.observe_bootstrap:
        parser.error('--capture-registration requires explicit bootstrap diagnostics')
    if args.seconds != 0 and not 30 <= args.seconds <= 600:
        parser.error('--seconds must be 0 or between 30 and 600')
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(threadName)s %(message)s',
                        handlers=[log_handler(ROOT,'assistant.log')])
    # Installed before constructing Whisper/Cast or resolving any external name.
    backend_file=ROOT/'assistant_backend.json'
    ai_backend=json.loads(backend_file.read_text(encoding='utf-8-sig')).get('backend','deepseek') if backend_file.exists() else 'deepseek'
    if ai_backend not in ('codex','deepseek','openai','ollama'):
        raise ValueError('Unknown AI backend')
    # The separate Codex process owns its OpenAI/MCP/web connections. The Mini
    # transport process itself needs LAN only when using this backend.
    from network_environment import load as load_network
    network=load_network(ROOT,require_legacy=True)
    policy = EgressPolicy(lan=network['subnet'],api_host={'codex':'localhost','openai':'api.openai.com','deepseek':'api.deepseek.com','ollama':'localhost'}[ai_backend],extra_api_hosts=() if ai_backend=='ollama' else ('api.openai.com','api.deepseek.com'))
    policy.install()
    header = (SOURCE / 'mic_flac_header.bin').read_bytes()
    if args.playback == 'native':
        from native_engine import Engine
        engine = Engine()
        callback = engine.question
    else:
        from cast_offline_reference_sender import reference_callback
        engine = None
        callback = reference_callback
    control_config = load_control_config() if args.playback == 'native' else None
    continuation_callback = engine.continuation if args.playback == 'native' else None
    bootstrap_replay = None
    registration_capture = None
    if args.observe_bootstrap:
        from bootstrap_replay import BootstrapReplay
        public_baseconfig_path = ROOT / 'public_baseconfig.body.bin'
        bootstrap_replay = BootstrapReplay(ROOT / 'bootstrap_replies',
            baseconfig_path=public_baseconfig_path if public_baseconfig_path.exists() else None,
            registration_directory=ROOT if (ROOT/'registration_response.metadata.json').exists() else None,
            device_baseconfig_directory=ROOT if (ROOT/'device_baseconfig.metadata.json').exists() else None,
            cast_assets_directory=ROOT/'cast_receiver_cache' if (ROOT/'cast_receiver_cache/manifest.json').exists() else None)
        if args.capture_registration:
            from registration_capture_client import RegistrationCapture
            registration_capture=RegistrationCapture(ROOT)
    stop = threading.Event()
    housekeeping(ROOT,stop)
    http_probe = None
    if args.local_connectivity:
        from connectivity_probe import start_http_probe
        http_probe = start_http_probe(bind_host=network['local_ip'],port=args.http_probe_port,allowed_peers=('127.0.0.1',network['mini_ip']))
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(str(SOURCE / 'certs/leaf_chain_new3.pem'), str(SOURCE / 'certs/leaf_googleapis.key.pem'))
    context.set_alpn_protocols(['h2'])
    connectivity_context = None
    if args.local_connectivity:
        connectivity_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        connectivity_context.load_cert_chain(str(ROOT / 'local_probe_chain.pem'),
                                            str(SOURCE / 'certs/leaf_googleapis.key.pem'))
        connectivity_context.set_alpn_protocols(['h2', 'http/1.1'])
    bootstrap_contexts = {}
    if args.observe_bootstrap:
        for bootstrap_host in ('www.googleapis.com', 'homeplatformmesh-pa.googleapis.com',
                               'lycraservice-pa.googleapis.com', 'gcm-http.googleapis.com', 'play.googleapis.com',
                               'android.clients.google.com', 'clients3.google.com', 'tools.google.com', 'www.gstatic.com'):
            bootstrap_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            bootstrap_chain = ROOT / ('bootstrap_' + bootstrap_host.replace('.', '_') + '_chain.pem')
            bootstrap_context.load_cert_chain(str(bootstrap_chain),
                                             str(SOURCE / 'certs/leaf_googleapis.key.pem'))
            bootstrap_context.set_alpn_protocols(['h2', 'http/1.1'])
            bootstrap_contexts[bootstrap_host] = bootstrap_context
    names = threading.local()
    def sni(sock, name, ctx):
        names.host = name
        if name == 'connectivitycheck.gstatic.com' and connectivity_context is not None:
            sock.context = connectivity_context
        elif name in bootstrap_contexts:
            sock.context = bootstrap_contexts[name]
    context.sni_callback = sni
    def handle(conn, peer):
        names.host = '(no ClientHello)'
        mini = None
        try:
            logging.info('[local-s3] TCP accepted peer=%s', peer)
            conn.settimeout(6)
            mini = context.wrap_socket(conn, server_side=True)
            if names.host == 'connectivitycheck.gstatic.com' and args.local_connectivity:
                from connectivity_probe import serve_connectivity
                serve_connectivity(mini)
                return
            if args.observe_bootstrap and names.host in (
                    'www.googleapis.com', 'homeplatformmesh-pa.googleapis.com',
                    'lycraservice-pa.googleapis.com', 'gcm-http.googleapis.com', 'play.googleapis.com',
                    'android.clients.google.com', 'clients3.google.com', 'tools.google.com', 'www.gstatic.com'):
                from bootstrap_service import serve_bootstrap_service
                serve_bootstrap_service(mini, names.host, ROOT / 'bootstrap_debug',
                                        bootstrap_replay, stop_event=stop,capture=registration_capture)
                return
            if names.host != 'assistant-s3-pa.googleapis.com':
                mini.close()
                logging.info('[local-s3] rejected unsupported host=%s; no fallback proxy', names.host)
                return
            logging.info('[local-s3] TLS accepted host=%s; no upstream', names.host)
            run_offline_s3(mini, callback, header, capture_limit=8,speech_stop=True,
                           idle_timeout=0 if not args.seconds else 120, stop_event=stop,
                           control_config=control_config, control_idle_timeout=3,
                           control_max_duration=5 if continuation_callback else 0.5,
                           on_continuation=continuation_callback,
                           debug_dir=ROOT / 's3_control_debug' if control_config and settings(ROOT)['diagnostic_capture'] else None)
        except Exception:
            logging.exception('[local-s3] connection failed peer=%s host=%s', peer, names.host)
        finally:
            if mini is not None:
                mini.close()
            conn.close()
    listener = socket.socket()
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        listener.bind(('0.0.0.0', args.port))
        listener.listen(10)
        listener.settimeout(1)
        ready = {'pid': os.getpid(), 'port': args.port, 'mode': args.playback,
                 'expires': time.time()+args.seconds if args.seconds else None,
                 'pc_google_upstream': False, 'mini_wan_blocked': False, 'runtime_microphone_verified': False,
                 'followup_control_enabled': control_config is not None}
        ready['local_connectivity_enabled'] = args.local_connectivity
        ready['http_probe_port'] = http_probe.server_address[1] if http_probe else None
        ready['continuation_enabled'] = continuation_callback is not None
        ready['continuation_window_seconds'] = 5 if continuation_callback else 0
        ready['bootstrap_observer_enabled'] = args.observe_bootstrap
        ready['local_gcm_registration_emulation'] = args.observe_bootstrap
        ready['bootstrap_replay_enabled'] = bootstrap_replay is not None
        ready['registration_capture_enabled']=args.capture_registration
        ready['registration_replay_enabled']=bool(args.observe_bootstrap and
            (ROOT/'registration_response.metadata.json').exists())
        ready['public_baseconfig_enabled'] = bool(args.observe_bootstrap and
                                                  public_baseconfig_path.exists())
        (ROOT / 'offline_ready.json').write_text(json.dumps(ready), encoding='utf-8')
        from mini_timers import start as start_timers
        try:start_timers(ROOT)
        except Exception as error:logging.warning('[timer] startup unavailable error_type=%s',type(error).__name__)
        logging.info('READY experimental server-only S3 port=%s playback=%s lifetime=%s; Mini WAN isolation not established', args.port, args.playback, args.seconds)
        until = time.monotonic() + args.seconds if args.seconds else None
        while (until is None or time.monotonic() < until) and not (args.stop_file and args.stop_file.exists()):
            try:
                conn, peer = listener.accept()
            except socket.timeout:
                continue
            from network_environment import load as load_network
            if peer[0] not in ('127.0.0.1', load_network(ROOT).get('mini_ip')):
                conn.close()
                continue
            threading.Thread(target=handle, args=(conn, peer), daemon=True).start()
    finally:
        stop.set()
        from mini_timers import close as close_timers
        close_timers()
        listener.close()
        if http_probe is not None:
            http_probe.close()
        if args.playback == 'cast' and engine:
            engine.speaker.close()
        elif engine:
            engine.close()
        logging.info('Experimental S3 listener stopped')


if __name__ == '__main__':
    main()
