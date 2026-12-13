# Troubleshooting

For the normal setup sequence, use the [first-run guide](first-run.md). Expand **Details and diagnostics** on the speaker card for technical state; follow the single current instruction above it.

| Symptom | Check or next action |
| --- | --- |
| No speakers found | Same L2 subnet; mDNS/UDP 5353; guest/client isolation; correct server interface; speaker paired and controllable in Google Home. Discovery itself does not require HA. |
| Google Home pairing fails while Spoofoogle runs | Use the wizard's pause action and wait for interception to stop. Check other Spoofoogle servers and router Internet restrictions before pairing. |
| A second speaker fails after configuring the first | The original scan may be over five minutes old. Preparation attempts fresh discovery for an unprepared device; if it still fails, scan again and select the current identity. Restarting the whole wizard is unnecessary. |
| No OAuth request after a restart | Start the download window before restarting, wait for the speaker to start and ask a question during the countdown. Check Google Home availability, LAN reachability, current IP and preparation diagnostics. Use an updated build that supports the device-specific baseconfig response. |
| The OAuth countdown expired | Repeat preparation/download for that speaker. A later question does not reopen capture. A power restart is sufficient; do not factory-reset just for this error. |
| TLS files ready but device data missing | These are separate checks. Preparation automatically handles shared TLS; use the permitted one-time download for the speaker's own missing bootstrap/OAuth data. |
| Speaker answered but preparation still waits | Check whether it is waiting for OAuth or for your audible-response confirmation. Voice delivery and OAuth capture are separate. If awaiting confirmation, accept only an actually audible, correct answer. |
| A configured speaker waits for a voice connection after reboot | A saved test is historical. Ask a new question and check current transport readiness; a running process alone is not proof of an active voice connection. |
| Google says it cannot reach the Internet | Check the device's bootstrap/preparation state and current transport logs. Repeat its guided preparation when required. Do not treat an Internet bypass as proof that the local voice path works. |
| S3 rejects the CA | Firmware may reject the compatibility chain. Check the clock, chain audit and exact device test. A clean file audit cannot override firmware trust. |
| Auxiliary play/www Google API TLS rejection, but speech works | Inspect diagnostics; auxiliary failures do not establish failure of the main voice path. Do not replace working S3 certificates for this reason alone. |
| No HA rooms / MCP check fails | HA can be skipped for standalone conversations/timers and local rooms. For HA, save the full MCP URL with its secret path where applicable, check required custom tools, then refresh rooms. The HA dashboard URL is not the MCP endpoint. |
| Speaker cannot bind to HA | Add Google Cast in HA and check the Cast UUID/device/area assignment. Stop this speaker before changing HA mode or writing its HA room. Local names are not identity matching rules. |
| An old duplicate remains after a factory reset | Scan again and select the new UUID. Stop/remove the inactive old profile in Spoofoogle. Removal does not delete the Google Home/HA device, and OAuth is not copied to the replacement. |
| Model download fails or a model is missing | Check disk space and DNS/HTTPS access to Hugging Face. Download the chosen model in Speech and rooms before saving the selection. Stop an active download before moving incomplete files. A clean source export contains no weights. |
| Wrong response language | Save response language and a matching Piper voice; recognition and UI languages are separate. Check speaker overrides, custom context and end phrases. |
| HA action times out | Check MCP connectivity and entity exposure to Assist for the local route. A timeout does not prove that the action failed; check the device state before repeating an actuator command. |
| Two speakers answer / farther speaker wins | Test one turn at a time; compare sanitized arbitration times and device identities. Firmware gain and acoustics affect selection. A permanent room priority merely shifts the problem. |
| Timer cancellation unconfirmed | Speak near the timer's owning speaker. Native cancellation requires its active voice session. Remote cross-speaker cancellation is not available. |
| No transcript in the panel | Fresh installs save transcripts for 6 hours; upgrades preserve older choices. Check transcript saving, expiry and retention in Settings. An expired/deleted transcript cannot be recovered by enabling storage later. |
| API activity says No API credit | Open the provider billing page. OpenAI `credit_balance_exhausted`/DeepSeek 402 differ from temporary request limits. A model-list/access check does not verify credit. |
| Codex model is missing from Responses | Choose provider and model together in AI Assistant → Connections. Responses contains effort/style. |
| Delete API key is disabled | There is no file-saved key for that provider, or it comes from the server environment. Deleting a saved key does not change the selected backend. |
| No daily Codex quota or token data | Displayed durations come from the CLI, commonly five hours/week. Daily token activity is optional; account totals include other sessions. |
| English UI shows a Polish spoken timer example | Check the recognition-language label. PL Whisper uses PL phrases independently of UI language; custom commands are user data. |
| Firmware version is unknown | Run a new scan with the device reachable on LAN. Metadata is best-effort/read-only; this is not a firmware installer. |
| A long page seems to refresh | Normal polling preserves forms, focus, selection and expanded details. Report the exact page/section and reproduction if those reset. |
| Shared voice settings are rejected | Check each speaker override: the Piper voice must match its response language. Conflicts are rejected before saving; fix the conflicting override or keep a matching shared choice. |
| A settings save was interrupted | Initialization recovers an unfinished settings transaction from its private backup. Keep runtime/settings_transaction.json and settings_backups private; do not delete pending recovery data to bypass a failure. |
| A push to main does not appear in Updates | The updater installs published versioned GitHub Releases, not branch commits. The release needs the verified archive, metadata and checksums; see the update guide. |
| New data is retained after a failed release | Rollback restores the prior live configuration and keeps new/replaced objects in the update backup's rollback-new-data directory. Use quarantine.json to identify original paths; inspect compatibility before restoring them manually. |

## OAuth timing and device configuration

The speaker can start before its OAuth request arrives. Preparation handles its device-specific baseconfig and OAuth through the bounded helper. If no request arrives, distinguish missing local connectivity, a helper/upstream error and the absence of an OAuth request. These are configuration/download checks, separate from issuing TLS certificates.

Use the current five-minute window, not a previous attempt's timer. The countdown stops early when the required data is saved; complete the voice test and audible-response confirmation afterwards. If capture repeatedly fails despite LAN reachability, include the sanitized preparation phase, generation and timing in a bug report. Do not share the OAuth response.

## Service checks and reporting

```bash
systemctl status mini-panel mini-device-manager
journalctl -u mini-device-manager -u mini-panel -n 100 --no-pager
.venv/bin/python -m pip check
```

Logs may contain local addresses and device identity. Review and redact before sharing; do not attach runtime/, credentials, bootstrap/OAuth files, transcripts, recordings or packet captures to a public issue. Include OS/Python, Gen1/Gen2, firmware if known, exact steps and whether the speaker actually answered. Automated tests are not proof of compatibility with an untested device/firmware.

### API billing and request limits

**No API credit** means the provider explicitly reported exhausted credit (OpenAI `credit_balance_exhausted`, DeepSeek HTTP 402). **Spending limit** and **API credit / quota** identify billing restrictions; **Request limit** means a temporary request-rate limit. Check provider billing or wait as indicated. These errors appear in activity/diagnostics and AI connection status, with a matching spoken reply. The latest provider error clears after a successful voice API response or a key change; a model-access check does not verify credit. Earlier activity without a saved error code remains a generic API error. After an HA action was dispatched, an unconfirmed-action warning takes priority; check the device before repeating. Logs retain only allowlisted categories/status/codes, never the raw provider message.

### Timer sound test

Gen1/Gen2 use native timers. Their create/stop commands are sent inside a voice conversation, so selecting a speaker does not enable an out-of-session panel sound test. The Timers page shows a five-second spoken test using that speaker’s configured command phrases and seconds unit. Wake the selected speaker, say the shown command, wait for the ring and use the shown stop phrase. The old three-second panel test belongs to the legacy local/Cast timer transport and is not offered for native speakers.

## Rechecking a prepared speaker

Checking an active speaker keeps its existing worker and requires a newly submitted response, followed by audible confirmation. After handling was paused, a speaker may not reconnect S3 immediately and may say “Something went wrong”. The panel then shows **Restore the voice connection**, a power-cycle hint and a bounded countdown. Follow it while the check is active; a successful earlier OAuth download is retained. The final error distinguishes no voice connection, no question audio and no submitted response. Auxiliary endpoint HTTP/TLS failures alone are not proof that the voice route failed. During first preparation, the device-specific baseconfig and OAuth may both be downloaded through the bounded PC-side helper while the speaker’s WAN block remains in place.

## Speaker preparation report

In **Speakers**, choose **Download diagnostic report** on the affected speaker. The JSON file contains application/firmware versions, preparation stages, bounded connection counters and error codes. S3 voice failures are distinguished from auxiliary service TLS failures. It does not contain raw logs, credentials, speaker/room names, network addresses or conversation text, and is not uploaded automatically. Review the file before attaching it to an issue. This is a read-only snapshot, not an active network test; older attempts may have no stage history.

Schema 2 adds the current attempt’s stage durations, stop reason, user confirmations and first-observed OAuth/S3/audio/response milestones. Counters are compared with the start of the attempt, so an active speaker’s earlier responses do not pass a new check. The report separates completed-attempt log evidence from current voice freshness. Missing timestamps mean “not measured”, not “no connection”. It includes allowlisted system/service/tool availability and local listener presence; listener presence does not establish process ownership. Service inspection is read-only and bounded; no configuration is changed. Summary messages are stored in separate PL/EN catalogs. History is limited to 160 events per speaker and can therefore be incomplete. It does not reconstruct events from before diagnostics was installed. New audio/S3 timestamps become available after the speaker worker is restarted normally; exporting a report never restarts it.

The download button appears after an attempt succeeds, fails, is cancelled or is interrupted. It is hidden before the first attempt and while preparation is in progress.

The TLS evidence extension includes SHA-256 fingerprints, validity dates and public-key/signature algorithms for the configured certificate chains. It does not read private keys or export certificate subject/SAN values. Public Google SNI names are retained rather than collapsed to other; LAN names and arbitrary domains are still excluded. Worker-start context snapshots describe chain files and configured TLS/ALPN/security levels, not a packet capture or firmware trust. Older workers have no startup snapshot. Current files are shown separately so changing a file is not mistaken for reloading a running context. The installation checks identify nftables as the firewall backend and show nft availability; iptables is not the transport backend. OpenSSL patch versions come from the actual OpenSSL version string.

Initial TLS handshake observations use the optional CPython/OpenSSL message callback. They do not consume additional socket bytes, add network probes or change TLS versions, ciphers or verification settings. The report retains at most 16 groups of sanitized ClientHello offers/outcomes over the worker lifetime: public Google SNI, version/cipher/signature/group IDs, known ALPN names, ServerHello selection, a separate HelloRetryRequest flag and numeric peer/server alerts. Random values, session IDs, session tickets, PSK identities/binders, key-share bytes and raw messages are discarded. Unknown ALPN is other and private SNI is redacted. Repeated equivalent observations are counted; rotating GREASE identifiers (RFC 8701) are normalized for grouping only, while each group retains the latest observed identifiers. Older distinct groups can still be dropped. A peer unknown-CA alert, a server protocol/cipher rejection, timeout and EOF have separate categories. EOF is never proof of certificate rejection; protocol/cipher/ALPN overlap does not guarantee success, and absent ALPN is not automatically a failure. Encrypted ClientHello presence is flagged; only outer metadata can be observed. Unsupported hooks/older workers are marked unmeasured. Restart handling normally or start a new preparation attempt after updating to collect these fields; downloading the report does not restart the worker.

### Collecting a report after an update

1. Install the published update through **Updates**. New negotiation fields require a worker started with the new code; an old report cannot gain them retroactively.
2. Retry **Prepare speaker** or **Check speaker preparation** and follow the panel instructions. Keep existing device configuration; use the guided restart when requested.
3. When the attempt succeeds, fails, is cancelled or is interrupted, choose **Download diagnostic report**. Review the JSON and attach it to the GitHub issue with what the speaker said.

The report records the context actually selected by SNI. If its configuration snapshot is missing, comparisons stay unknown rather than assuming the default context. These observations can identify explicit TLS alerts or negotiation mismatches; they do not guarantee a fix or expose the firmware’s internal trust decisions.

Cast firmware versions are retained in both dotted form and the observed YYYYMMDD_HHMM_RCnn form. Older reports may show null for the latter even when discovery obtained it. Known worker/helper exception types include command failures and missing executables; raw command lines and exception text remain excluded.
