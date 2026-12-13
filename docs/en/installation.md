# Installation

Use a normal, unprivileged user on Ubuntu 24.04+ or Debian 13. The project directory must belong to that user. Python 3.12+ is required; Debian 12's default Python does not satisfy this. Use a separate interpreter with `--python /absolute/path/python3.12` rather than replacing the system Python. Runtime installation does not need Node.js.

**Speaker setup:** first configure each speaker in the **Google Home app** and connect it to Wi-Fi. Spoofoogle does not replace initial Google Home pairing. Keep speakers and the server on the same local network.

After successful Spoofoogle preparation and voice testing, you can block the speaker's Internet access on your router. Allow local discovery and communication with Spoofoogle and Home Assistant. Do not isolate it from the LAN. The server still needs Internet for cloud AI and downloads. Repeating device preparation may require adjusting router rules for its guided temporary configuration download.

1. Extract the source into your chosen directory and inspect the plan:
   ```bash
   bash install.sh --dry-run --speech-language en --whisper-model base
   ```
2. Install:
   ```bash
   bash install.sh
   ```
   The script asks for speech language/model and a dashboard password. It uses sudo only for apt and installing systemd units. Python libraries and models live inside the project. Network detection generates configuration; ambiguous routes/interfaces must be resolved in Settings. It does not factory-reset or automatically enroll speakers.
3. Open `http://SERVER_LAN_IP:8088` from the trusted LAN. Choose EN/PL and sign in. Browser language is saved only in that browser.
4. Follow the automatically opened [first-run wizard](first-run.md): Google Home pairing → AI → scan/select speakers → optional HA and local rooms → prepare and confirm every speaker. Without HA, choose the standalone option for conversations and native timers.

Fresh installations enable **panel transcripts with 6-hour retention**; audio recordings stay off. Change these options under **Settings**. The installer preserves an existing privacy configuration, including disabled transcripts.

When the wizard requests a power restart, start the download window first, unplug the indicated speaker for 10 seconds, then reconnect it. Once it has started, say “Hey Google” and ask a question during the countdown. The device download window lasts **up to 5 minutes** and ends earlier on successful capture. The missing data is device bootstrap/OAuth configuration, separate from automatic TLS preparation. Confirm an audible response for each speaker; TLS files alone are not a successful test.

The default AI backend is Codex CLI. If no CLI is found, the installer downloads the pinned official package, verifies SHA-256, installs it under `~/.local/lib/mini-codex-VERSION` and creates `~/bin/codex`. An existing CLI is kept. Sign in through the panel after installation; authentication is not automated or copied. Home Assistant is optional: prepare the speaker without HA, or configure the shared connection in AI Assistant → Connections → Home Assistant connection.

OpenAI API and DeepSeek API are optional backends: `bash install.sh --ai-backend openai` or `bash install.sh --ai-backend deepseek`. Configure the selected provider’s own key/model in **AI Assistant → Connections** after installation. Codex CLI remains the default. Automated adapters are tested; a complete API voice success on a physical speaker still needs your own verification. Installer reruns preserve an existing backend selection; change it in the panel.

## Options

```bash
bash install.sh --speech-language pl --whisper-language pl --whisper-model small
bash install.sh --speech-language de --piper-voice de_DE-thorsten-medium
bash install.sh --ai-backend deepseek
bash install.sh --skip-system-deps --no-services
```

`--skip-system-deps` assumes prerequisites are already installed. `--no-services` prepares files without installing/enabling systemd services. `--skip-models` is for packaging/testing; voice service is not ready until models are downloaded. `--dry-run` performs no installation, writes, downloads or service changes. `--yes` suppresses speech questions; a first unattended install requires `SPOOFOOGLE_PANEL_PASSWORD` in the environment (at least 12 characters). Supply it through your own secret manager or hidden shell prompt, not a command containing the literal password.

Prerequisites installed by apt: python3-venv, python3-dev, build-essential, iproute2, nftables, libsndfile1, ffmpeg, polkitd and libpcap0.8t64. libpcap is required by Scapy to compile packet filters. A custom Python may also need its matching venv/dev packages.

Models are selected from a bounded public catalog. Piper downloads use a fixed repository revision, sizes and checksums, followed by a synthesis check. Whisper downloads resolve an explicit repository revision and are loaded locally before publication. Downloaded model provenance is saved beside the weights. Read the selected Piper model card before redistributing it.

Existing preferences and password are preserved on rerun. Change installed speech choices in the dashboard. For version upgrades, use [Updates](updates.md); rerunning the installer repairs/prepares the current source, not a factory reset. A clean source export is not a settings backup. Before manual code replacement, make a private backup, stop workers, retain configuration/models/runtime, then restart and repeat the voice test.

Explicit `--speech-language`, `--whisper-language` and `--whisper-model` values skip their corresponding questions. Omitted choices remain interactive unless `--yes` is used. A first installation still asks for its own dashboard password. Package installation waits up to 180 seconds for another apt/dpkg operation. If that still times out, let the other operation finish and rerun `bash install.sh` in the same project directory; do not delete dpkg lock files or repeat a destructive cleanup.

## Restarting and configuring again

Installed system services start with the host. After a reboot, sign in at the server's current LAN address and resume the wizard or dashboard; a configured speaker may wait for a new voice question. Reserve the host address in DHCP.

**Run setup again** restarts wizard progress, not the software installation: credentials, device OAuth data and local rooms are retained, and new voice confirmations are required. Use the normal AI, Speakers, Speech and rooms, and Settings tabs to edit the same saved configuration without the wizard.

Running `bash install.sh` again updates/prepares an existing directory and preserves its settings/password; it is not a factory reset. A genuinely fresh installation requires stopping the existing services, making a private backup and using a clean source directory. Verify unit paths before switching installations and avoid running two interceptors for the same speaker. Google Home pairing does not need to be removed merely to reinstall the dashboard.

A clean application directory does not clear a Linux user’s external Codex session or `~/.codex/config.toml` MCP settings. The installer intentionally reuses an existing CLI and does not sign it out. For a completely isolated first-run test, use a separate Linux account, or stop the services and privately back up/move that user’s `~/.codex` as well as the application before reinstalling. Moving it resets that user’s other Codex settings/history too. Never copy those backups into a repository or release.

## Service checks

```bash
systemctl status mini-panel mini-device-manager
journalctl -u mini-device-manager -n 100 --no-pager
```

Do not run the application as root or apply broad firewall flush commands. Each speaker receives scoped transport resources. Keep host and speakers on the same L2 LAN, allow mDNS, and reserve the server address in DHCP. Details: [troubleshooting](troubleshooting.md).

## Stop and remove

First disable speaker handling in the dashboard. Check `bash update.sh status`: do not uninstall during an active or unresolved update. Keep a private backup if the data is needed.

After verifying that the units belong to this installation, stop and disable its managed services:

```bash
sudo systemctl disable --now mini-device-manager.service mini-panel.service mini-update.service mini-update-recovery.service
```

Confirm that the speakers' interception rules have been removed. Remove only this installation's four verified unit files from `/etc/systemd/system/` and reload systemd with `sudo systemctl daemon-reload`. Legacy voice/network units need separate ownership checks and stopping when present. Remove `/etc/polkit-1/rules.d/49-mini-speakers.rules` only after verifying that it belongs to the installation's service user and is not needed by another installation.

Deleting the project directory also removes local device data, backups, updater environments and downloaded models. Keep any required private backup first. Do not remove an environment targeted by `.venv` while services are still running.
