#!/usr/bin/env bash
# Ubuntu 24.04+ / Debian 13. Run as the normal project owner.
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
python_bin=python3
system_deps=true
services=true
models=true
dry_run=false
configure_args=()
while (($#)); do
 case "$1" in
  --python) [[ $# -ge 2 ]] || { echo 'Missing --python value' >&2; exit 2; }; python_bin="$2"; shift 2 ;;
  --skip-system-deps) system_deps=false; shift ;;
  --no-services) services=false; shift ;;
  --skip-models) models=false; shift ;;
  --dry-run) dry_run=true; configure_args+=("$1"); shift ;;
  --yes) configure_args+=("$1"); shift ;;
  --ai-backend|--speech-language|--whisper-language|--whisper-model|--piper-voice)
   [[ $# -ge 2 ]] || { echo "Missing $1 value" >&2; exit 2; }; configure_args+=("$1" "$2"); shift 2 ;;
  --help|-h)
   echo 'bash install.sh [--speech-language en|pl|de|fr|es|it|nl] [--whisper-language auto|LANG]'
   echo ' [--ai-backend codex|openai|deepseek] (default: codex; API backends have separate billing)'
   echo ' [--whisper-model tiny|base|small|medium] [--piper-voice ID] [--python PATH]'
   echo ' [--yes] [--skip-system-deps] [--no-services] [--skip-models] [--dry-run]'
   echo 'Unattended first install: set SPOOFOOGLE_PANEL_PASSWORD in the environment.'
   echo 'Existing configuration is preserved. Models are downloaded only when absent.'
   exit 0 ;;
  *) echo "Unknown option: $1" >&2; exit 2 ;;
 esac
done
if $dry_run; then
 "$python_bin" linux/configure_install.py "${configure_args[@]}"
 printf 'System dependencies: %s; download models: %s; install services: %s\n' "$system_deps" "$models" "$services"
 exit 0
fi
if [[ $(id -u) -eq 0 ]]; then echo 'Run as your normal project owner, without sudo.' >&2; exit 1; fi
"$python_bin" -c 'import sys; sys.exit(0 if sys.version_info >= (3,12) else "Python 3.12+ required; use Ubuntu 24.04+ or Debian 13, or --python /path/to/python3.12")'
if $system_deps; then
 command -v apt-get >/dev/null || { echo 'Install prerequisites manually and pass --skip-system-deps.' >&2; exit 1; }
 sudo apt-get update
 sudo apt-get -o DPkg::Lock::Timeout=180 install -y python3-venv python3-dev build-essential iproute2 nftables libsndfile1 ffmpeg polkitd libpcap0.8t64
fi
"$python_bin" -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r linux/requirements.txt
.venv/bin/python -m pip check
.venv/bin/python linux/configure_install.py "${configure_args[@]}"
unset SPOOFOOGLE_PANEL_PASSWORD
ai_backend=$(.venv/bin/python -c "import json;print(json.load(open('app/assistant_backend.json'))['backend'])")
if [[ "$ai_backend" == codex ]]; then
 if PYTHONPATH=app .venv/bin/python -c 'from codex_backend import executable; print(executable())' >/dev/null 2>&1; then
  echo 'Keeping the existing Codex CLI installation.'
 else
  .venv/bin/python linux/install_codex.py
 fi
fi
if $models; then
 whisper_model=$(.venv/bin/python -c "import json;print(json.load(open('app/speech_preferences.json'))['whisper_model'])")
 piper_voice=$(.venv/bin/python -c "import json;print(json.load(open('app/speech_preferences.json'))['piper_voice'])")
 .venv/bin/python app/speech_models.py --root app --whisper "$whisper_model"
 .venv/bin/python app/speech_models.py --root app --piper "$piper_voice"
else
 echo 'Models skipped: voice processing will require installing the selected models.'
fi
.venv/bin/python linux/install_generic.py --prepare
if $services; then
 sudo .venv/bin/python linux/install_generic.py --component manager
fi
printf '\nOpen http://SERVER_LAN_IP:8088 on your trusted LAN. Choose PL/EN at login.\n'
printf 'Selected AI backend: %s\n' "$ai_backend"
if [[ "$ai_backend" == codex ]]; then
 echo 'Sign in with your own ChatGPT account in the panel. Home Assistant MCP is optional.'
else
 echo 'Configure the selected provider API key and model in AI Assistant -> Connections.'
 echo 'API usage is billed separately from ChatGPT. Home Assistant MCP is optional.'
fi
echo 'Then discover and prepare each speaker.'
echo 'Keep this panel on the LAN; do not forward its port to the Internet.'
