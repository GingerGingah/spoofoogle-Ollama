# Spoofoogle

> ⚠️ Firmware compatibility: Spoofoogle currently works only with **3.78.540761**. Firmware **3.79.564706 is not supported**. A fix is under investigation.

[![License: MIT](https://img.shields.io/github/license/bskrobek/spoofoogle?style=flat-square)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/bskrobek/spoofoogle?include_prereleases&style=flat-square&label=release)](https://github.com/bskrobek/spoofoogle/releases)
[![Tests](https://img.shields.io/github/actions/workflow/status/bskrobek/spoofoogle/tests.yml?branch=main&style=flat-square&label=tests)](https://github.com/bskrobek/spoofoogle/actions/workflows/tests.yml?query=branch%3Amain)
[![GitHub stars](https://img.shields.io/github/stars/bskrobek/spoofoogle?style=flat-square)](https://github.com/bskrobek/spoofoogle/stargazers)
[![Status: experimental alpha](https://img.shields.io/badge/status-experimental%20alpha-orange?style=flat-square)](https://github.com/bskrobek/spoofoogle/releases)

[Release notes · 0.8.0-alpha.5](docs/en/releases/0.8.0-alpha.5.md)

[Polski](README.pl.md) · [First-run wizard](docs/en/first-run.md) · [Installation](docs/en/installation.md) · [Configuration](docs/en/configuration.md) · [Updates](docs/en/updates.md) · [Troubleshooting](docs/en/troubleshooting.md)

> **Under active development · experimental alpha.** Features, installation and configuration may change. Bugs and incomplete flows are possible, and compatibility with every speaker or firmware version is not guaranteed. Test your own setup before relying on it for everyday use. Bug reports and contributions are welcome.

A local voice assistant bridge for Google Home Mini (Gen1) and Nest Mini (Gen2), using the speaker's built-in **'Hey Google' wake word**, local Whisper speech recognition, local Piper speech synthesis and optional Home Assistant control. Replies use the **native voice connection**, with follow-up questions without repeating the wake word while the continuation listening window is open. Each speaker keeps its own conversation and room assignment.

**Native timers use the speaker's own timer protocol and built-in alert, rather than a Cast sound.** Cast handles music/media playback and speaker discovery; voice replies and native timer alerts do not use Cast TTS. This works with the original firmware, without installing a replacement wake-word detector.

**Firmware and TLS compatibility.** Compatibility depends on the speaker firmware. This project uses a TLS compatibility mechanism containing a known revoked intermediate certificate. Generating valid files does not establish that a speaker will accept them. Complete the guided voice test for each device. This is not a replacement firmware or an officially supported Google integration.

<p align="center"><img src="docs/assets/spoofoogle-logo.png" alt="Spoofoogle voice assistant" width="720"></p>

If Spoofoogle is useful to you, you can support its development:

[![Buy me a coffee](https://img.shields.io/badge/Buy_me_a_coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/bskrobek)

## A look inside

[![Spoofoogle dashboard: overview, speakers and speech settings](docs/assets/ui-collage-en.png)](docs/assets/ui-overview-en.png)

Actual dashboard with **synthetic demonstration data**. Screenshots are illustrative; setup cards may differ as the application evolves. Device names, activity and timings are examples, not benchmarks or a hardware compatibility claim. Individual views: [Overview](docs/assets/ui-overview-en.png) · [Speakers](docs/assets/ui-speakers-en.png) · [Speech and rooms](docs/assets/ui-speech-en.png).

## How it works

[![How Spoofoogle works - open full-size diagram](docs/assets/how-it-works-en.svg)](docs/assets/how-it-works-en.svg)

Speech recognition and synthesis run locally. Cloud AI can use Codex CLI, OpenAI API or DeepSeek API; Codex CLI is the installation default. Native timer operations use the speaker's own timer protocol. The diagram shows the main path, not every transport step; replies do not use Cast TTS.

The dashed boundary contains your Linux host and local network; cloud AI is outside it. The web dashboard handles configuration and diagnostics. The selected AI client accesses compatible Home Assistant tools over MCP; HA is optional for conversations and native timers.

## What you need

- Speakers already set up in the **Google Home app** and connected to your Wi-Fi. Complete the initial pairing in Google Home first; Spoofoogle does not replace that setup.
- After Google Home setup and successful Spoofoogle preparation and voice testing, you can block the **speaker's Internet access** on your router. Keep local communication with the Spoofoogle server and Home Assistant, including discovery, allowed. The Linux server still needs Internet access for cloud AI and downloads. If preparation needs to be repeated, router rules must allow its guided, temporary configuration download.
- A dedicated or always-on Linux host: Ubuntu 24.04+ or Debian 13, Python 3.12+, systemd, and a private IPv4 LAN.
- The host and speakers on the same local network, with mDNS and direct communication allowed. Guest/client isolation and routed VLANs require separate network work.
- Optional, for HA home control and HA room binding: Home Assistant with the speakers discovered by Google Cast, plus a compatible HA MCP server exposing `ha_search`, `ha_get_state`, `ha_call_service`, `ha_get_device`, `ha_list_floors_areas`, `ha_set_device`, `ha_set_area_or_floor` and `ha_get_skill_guide`. The built-in HA MCP integration alone is not equivalent to this tool interface.
- Codex CLI with your own supported ChatGPT sign-in (the default backend; installed automatically when missing). OpenAI API and DeepSeek API are optional backends with separate billing.
- Internet access for dependencies, model downloads, AI and the explicitly requested one-time device configuration download. Speech recognition and synthesis run locally. This is not a fully offline assistant.

For initial testing, use an x86-64 CPU. RAM usage depends on the selected Whisper/Piper models and the number of simultaneous voice requests; the number of registered speakers alone does not determine memory requirements. ARM64 depends on available upstream wheels and CPU performance.

## Install

Get the source on your Linux host:

```bash
git clone https://github.com/bskrobek/spoofoogle.git
cd spoofoogle
bash install.sh
```

Run as your normal Linux user, from a directory they own. Alternatively, download and extract the source archive, enter its directory, and run `bash install.sh`.

Choose a response language and Whisper model, set a dashboard password, then open `http://SERVER_LAN_IP:8088`. Select **EN** or **PL** at login. The [first-run wizard](docs/en/first-run.md) opens automatically:

1. Confirm Google Home pairing, with local interception paused when needed.
2. Connect AI, then scan and select speakers.
3. Connect HA and select rooms directly, or skip it and use optional local rooms.
4. Prepare each speaker, follow the restart/download steps, then confirm an audible response.

The device download window lasts **up to 5 minutes**. After restart, say “Hey Google” and ask a question during the countdown. One-time download permission is checked by default and can be unchecked; shared TLS preparation is automatic.


You can run the wizard again or edit the same settings in the normal dashboard tabs. No personal configuration, credentials or model weights are included.

For German speech, for example:

```bash
bash install.sh --speech-language de --whisper-model base
```

[Detailed installation, unattended options and removal](docs/en/installation.md).

With HA rooms available, choose one directly for each speaker; local rooms stay in an optional expandable section. Without HA, with an empty/unavailable HA list, or with an unmapped local assignment, local rooms remain available. Saving an HA room also updates the device assignment in HA after verified readback. Rechecking an active speaker keeps its voice worker running; after a pause, missing voice connections receive specific recovery guidance and a bounded countdown.

## AI backends and account status

Choose the provider **and model together in AI Assistant → Connections**. This selection is shared by the whole house; each speaker keeps its own conversation. **Responses** holds speaker-specific effort and reply style.

| Backend | Configuration | Balance and limits |
| --- | --- | --- |
| **Codex CLI**, default | Sign in with your own supported ChatGPT account; select from the CLI model list | Actual quota windows/reset times, plus daily and last-seven-day token activity when supported |
| **OpenAI API** | Save an OpenAI API key and choose an available model | OpenAI billing link; no balance read with a standard project key |
| **DeepSeek API** | Save a separate DeepSeek key and choose an available model; initially `deepseek-flash` | On-demand account balance and currency |

Provider/model settings and API keys are retained separately. **Delete API key** removes only that locally saved key and does not switch backends; the button is disabled without a saved key. HA MCP is optional for all three backends and is configured independently in Connections.

**Connected** means Codex sign-in or a successful API access check, not an audible response or available credit. Billing errors, request limits and rejected keys have specific messages in activity, diagnostics, connection status and spoken replies. Balance/limit reads are cached for 60 seconds; Codex figures cover the whole account, not just Spoofoogle. [Configuration and account details](docs/en/configuration.md).

The installer keeps an existing Codex CLI or installs a pinned official package after SHA-256 verification. API backends are opt-in (`--ai-backend openai` / `--ai-backend deepseek`) and billed separately from ChatGPT. Their automated adapter tests do not establish end-to-end voice compatibility with a physical speaker. Test your own account, model and device; no credentials are bundled.

## Languages and models

The complete dashboard supports English and Polish, independently of speech. The curated speech catalog offers Polish, English, German, French, Spanish, Italian and Dutch. Recognition can use a fixed language or automatic detection. Whisper models: `tiny`, `base`, `small`, `medium`; Piper voices can be downloaded and previewed in the browser. Downloading a model does not switch the speaker to it; save the selection after download completes.

Local commands follow **Whisper recognition language** and load a matching JSON catalog when available, otherwise English (`auto` always uses EN). This release includes PL, EN, DE, FR, ES, IT and NL catalogs for timers, conversation endings and HA synchronization. Your saved edits stay separate and survive catalog updates. In **Speech and rooms → Local voice commands**, the fields already contain the current phrases, time units and number words. Edit, remove or add lines and save; **Restore defaults** fills the selected language’s preset again. Each recognition language keeps its own saved profile, with shared settings or per-speaker overrides.

The dashboard is PL/EN; local timer, conversation-ending and HA sync commands are PL/EN/DE/FR/ES/IT/NL. Music commands have separate PL/EN/DE/FR/ES/IT/NL catalogs. Recognition language (Whisper) and response language (Piper) are independent. See [built-in examples and customization](docs/en/voice-commands.md#built-in-examples).

Customize timer creation/cancellation, ringing-stop, conversation-ending and HA device-sync phrases. Timer templates accept `{duration}` and optional `{name}`; time-unit and number-word lists are editable too. Older custom conversation-ending settings are migrated into the current command profiles without discarding user edits. [Examples and command settings](docs/en/voice-commands.md).

Language availability does not mean every command has been tested on hardware in every language. Basic timer grammar has automated coverage; HA interpretation depends on your HA configuration. Local command handling and AI availability have different failure modes; see [configuration](docs/en/configuration.md).

For French, save **Whisper recognition language: FR**, **Assistant response language: FR**, and a downloaded French Piper voice (for example `fr_FR-siwis-medium`) in **Speech and rooms → Voice**. Leave music language on **Follow Whisper recognition language**, or select FR explicitly. Shared settings apply to speakers without overrides; check individual overrides separately. Custom instructions, household facts, aliases and names are preserved as written, not automatically translated.

Factory spoken messages are stored in [the system message catalog](app/assets/speech_messages/system.json), with 18 message IDs and seven translations each. API-error messages and retry vocabulary are separate JSON catalogs in the same directory. The runtime selects the response language and inserts values such as timer counts or speaker names; these factory files stay separate from private user configuration.

## Assistant preferences and instructions

Set the assistant's name and grammatical form in **AI Assistant → Context**, and Celsius/Fahrenheit, 12/24-hour time and server/IANA timezone in **Responses**. Shared settings and speaker overrides reach Codex CLI, OpenAI and DeepSeek through the same context. The name affects replies; the built-in **Hey Google** wake phrase stays the same, and the selected Piper model determines the voice.

Base instructions are visible in Context. Unlock to edit, Save to apply, or restore the factory text as a draft before saving. Each response language keeps its own custom version in user configuration. Factory base instructions, assistant preferences and API policy have PL/EN/DE/FR/ES/IT/NL catalogs selected by response language. A genuinely missing catalog falls back to EN. Household facts remain separate from base instructions and automatic device/time data. [Detailed settings](docs/en/configuration.md).

## Dashboard and timers

AI connections/models are shared; response settings and speech/command profiles support speaker defaults or overrides. **Speech and rooms** separates Voice, Commands and Rooms. Firmware/build labels are read-only metadata from the last network scan. Background updates preserve edits and reading position; the dashboard uses a dark theme.

Native timers belong to their speaker. In **Timers**, select a device and follow the five-second **voice** sound test using its saved phrases. Panel creation and the old three-second Cast test are not offered for native speakers; cross-speaker native cancellation is not implemented. An unconfirmed HA action or timer cancellation is never presented as confirmed. [Timer and API troubleshooting](docs/en/troubleshooting.md).

The panel language does not change Whisper or custom commands: an EN dashboard with PL recognition intentionally shows Polish spoken examples, with a recognition-language label.

## Updates

Check and install versioned GitHub Releases in **Updates**, with a local backup and automatic recovery after a failed startup. Configuration, credentials, models and speaker profiles are preserved. Existing installations need one-time updater registration. [Update guide](docs/en/updates.md).

Release publication runs tests against the exact tagged commit and verifies uploaded assets in a draft before making them public. See the update guide for the maintainer workflow.

Only published, versioned Releases appear in the updater; a push to main does not create an update. Conflicting shared/speaker settings are rejected before saving, and failed settings writes can restore their previous values. Failed-release recovery retains newly created or replaced data privately, outside the restored live configuration.

Backups contain private data and stay on the installation. Use the update guide for setup, recovery and release publishing; test the first published update on a separate installation.

## Safety and privacy

New installations enable panel transcripts with **6-hour retention**; disable saving or change retention in **Settings**. Audio recording is off by default. Existing privacy choices are preserved on installer reruns.

Only use devices and a network you own or administer. The local transport needs scoped network capabilities; the worker does not run as root. Do not expose port 8088 to the Internet. Device OAuth, AI and MCP credentials stay in ignored local files; never publish an installation directory. See [SECURITY.md](SECURITY.md) and [privacy](docs/en/privacy.md).

## Development

Use task branches from `develop`, pull requests for integration and a reviewed release PR into `main` before tagging. Panel updates use published Releases, never arbitrary branch commits. See [the branch and release flow](docs/en/development.md#branch-and-release-flow).

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r linux/requirements.txt
.venv/bin/python tools/run_tests.py
npm ci
npm run check:i18n
npm run test:ui:unit
.venv/bin/python tools/check_backend_i18n.py
.venv/bin/python tools/check_docs.py
# Generate synthetic fixtures, then run browser checks:
.venv/bin/python tools/make_ui_fixture.py --output runtime/ui-test-fixtures.json
npm run test:ui
node tools/ui_onboarding_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_commands_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_deepseek_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_instructions_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_updates_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_room_ha_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_room_selection_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_setup_recovery_smoke.cjs runtime/ui-test-fixtures.json
node tools/ui_i18n_audit.cjs runtime/ui-test-fixtures.json
```

The Python runner creates a disposable source copy and blocks external networking and service mutations. Browser tests use synthetic data. Chromium must be installed separately for Playwright. [Development and clean exports](docs/en/development.md).

Original code: [MIT](LICENSE). Dependencies and voices retain their own licenses; see [third-party notices](THIRD_PARTY_NOTICES.md). No affiliation with Google.

The public protocol fixture removes historical session/logging context and uses synthetic identifiers. Fresh-install guided preparation and native voice replies have been exercised with Gen1 and Gen2 using Codex CLI. This is scoped hardware evidence, not a guarantee for other firmware, networks or either API backend. Complete a voice test on each of your devices.

Start with the [First-run wizard](docs/en/first-run.md).

## Speaker diagnostics

After a preparation attempt ends, use **Download diagnostic report** on the speaker card. The bounded JSON report includes stages and error codes, excludes credentials and conversation text, and is never uploaded automatically. [Report details](docs/en/troubleshooting.md#speaker-preparation-report).

The download button appears after an attempt succeeds, fails, is cancelled or is interrupted. It is hidden before the first attempt and while preparation is in progress.

Reports also include configured certificate-chain fingerprints and bounded ClientHello/TLS alert observations. After updating, retry the guided preparation/check to collect new negotiation evidence, then attach the downloaded report to your issue. EOF alone is not proof of certificate rejection. No separate diagnostic script is required.

An ongoing OAuth/TLS preparation investigation is tracked in [issue #12](https://github.com/bskrobek/spoofoogle/issues/12). The diagnostic additions support that investigation; successful pairing on the affected firmware has not yet been confirmed.
