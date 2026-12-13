# Development and clean source exports

## Branch and release flow

`feature/*`, `fix/*` or `chore/*` → pull request into `develop` → reviewed release pull request into `main` → version tag → GitHub Release.

- `main` contains approved source. Do not develop or push changes directly there. Its newest commit is not automatically an updater release.
- `develop` integrates upcoming work. Branch each task from it and merge through a pull request after CI. Work in progress is not offered by the updater.
- For a release, wait for the intended feature PRs to merge, then branch `release/VERSION` from the current `develop`, run `tools/prepare_release.py --version VERSION`, review tests/privacy and open a PR into `main`. After approval and CI, merge it and tag that commit on `main`. Run the explicit release workflow from `main`. After release, advance `develop` to `main` by an ordinary fast-forward push only when `develop` is an ancestor of `main` and repository rules allow it. This retains version changes without extra synchronization merge commits. If branches diverged, review the differences; do not force-push or add empty merges automatically.
- An urgent fix can branch `fix/*` from `main`, enter `main` through a reviewed/tested PR and receive a new version/tag. Bring the fix back to `develop` too.
- Testing on a private Ubuntu installation is independent of merging or publishing. Do not commit installation data. Publishing branches, merges, tags or Releases requires the maintainer's explicit instruction.

Start a task with:

```bash
git fetch origin
git switch develop
git pull --ff-only origin develop
git switch -c feature/short-task-name
```

In GitHub **Settings → Rules → Rulesets**, protect `main`: require a pull request and successful `ubuntu (3.12)` and `ubuntu (3.13)` checks, require the branch to be up to date, and block force pushes/deletion. For a solo maintainer, a required external approval can block their own PR; require review by another person only when one is available. Apply protection to administrators/bypass permissions as appropriate. These are repository settings: adding this document or workflow does not enable them. Protect `develop` against force pushes/deletion and require CI there too.

The release workflow rejects runs from branches other than `main` and tags whose commits are not in `origin/main` history. This does not replace GitHub branch protection. Test prereleases on a separate installation before promoting a new version; panel updates use published Releases, never arbitrary branch commits. See [release publishing](updates.md#release-compatibility-and-publishing).

Use Python 3.12+ and a project venv. Run `.venv/bin/python tools/run_tests.py`: it exports allowlisted source into a disposable directory, uses an isolated HOME and blocks external networking/raw sockets and service mutations. Never run discovery or transport tests directly against a live installation.

UI development requires Node 22+:

```bash
npm ci
npm run build:i18n
npm run check:i18n
npm run test:ui:unit
.venv/bin/python tools/check_backend_i18n.py
.venv/bin/python tools/check_docs.py
node node_modules/playwright-core/cli.js install chromium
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

UI text uses `uiT`, `uiH` and `uiText`. Translate static labels and owned backend messages in app/locales/ui.en.json; do not translate device names, rooms, transcripts, custom context or entity IDs. `uiH` translates a static HTML skeleton before interpolating escaped data. Regenerate the bundle after catalog changes. Keep recognition/response language separate from the UI locale.

The browser suite uses synthetic data and checks both locales, desktop/mobile, empty/discovered devices, blocked storage, stale speaker selection and unsaved form language switching. The onboarding journey separately exercises AI sign-in, discovery/selection, skipping HA, local rooms, per-device response confirmation, reload/resume and old-profile removal in PL/EN at desktop/mobile sizes. Changed setup instructions must stay consistent in app.js, onboarding.js, owned backend messages and the English translation catalog. Downloaded models are tested separately from unit tests. Do not equate mocked transports with hardware acceptance.

## API and translation regression checks

`ui_deepseek_smoke.cjs` exercises provider/model selection, separate keys, key deletion without backend switching, saved-account reads, native timer instructions and billing labels. `ui_i18n_audit.cjs` examines EN pages, expanded sections and wizard stages, and verifies that a PL voice example is explicitly labelled as Polish rather than translated into an unusable command. `check_backend_i18n.py` checks literal backend errors and status messages against the English catalog. These checks are included in the CI workflow; local workflow edits are not a GitHub publication.

Provider tests use mocked responses/local HTTP fixtures, including OpenAI HTTP 429 `credit_balance_exhausted`, DeepSeek HTTP 402, request limits, separate credentials and action-uncertainty precedence. Test no retries, action replay or provider fallback after dispatch. Only safe error categories/status/codes belong in metrics; never add raw SDK exception bodies or keys. Balance data is account-wide and cached in memory; last-error files are private runtime data.

AI backend/model state is shared; effort/style remain scoped. Verify legacy Codex model behavior until an explicit shared model save, and worker/session pickup on the next turn. Keep public_state and the UI consistent with deletion of an active API key: no implicit switch to Codex.

For a public release, export into a new directory:

```bash
.venv/bin/python tools/build_source.py --source . --output /tmp/Spoofoogle
.venv/bin/python tools/audit_release.py /tmp/Spoofoogle
```

The exporter allowlists source/docs/protocol fixtures and public CA certificates. It excludes configuration, secrets, recordings, model weights, dependencies and git history; it creates SOURCE_MANIFEST.json and a tar.gz archive. Run the audit on that export, not the live tree. A private `--denylist FILE` can check additional known personal identifiers without putting them into public source. The denylist stays outside the export. Inspect the final manifest and archive before uploading.

Before publishing, review LICENSE and third-party notices, configure GitHub private vulnerability reporting, and run source/browser checks. Public CI has no real HA account or speakers. Keep hardware model, firmware and test evidence distinct from automated results. Do not include an installation's diagnostic reports in a source release.

Versioned updater assets must use the tested draft-to-public workflow in [the update guide](updates.md). Prepare version files with `tools/prepare_release.py`; do not manually publish an incomplete release.

## Configuration and recovery regression coverage

The isolated suite covers shared/per-speaker inheritance, rejecting incompatible voice overrides before writing, restoring partially written configuration and failed readback, and restarting an interrupted settings transaction. A durably committed save must remain successful when journal cleanup or the optional audit log fails.

Updater tests include newly created user data, exact restoration of changed symlink targets, links replaced by files/directories, files replaced by directories, unsafe parent links and repeated rollback. Retain displaced data in private, separate objects; never follow retained symlinks or claim user files as source. Installer ownership checks must recognize the same project's panel/manager/updater/recovery units on a second run while rejecting other projects. Native timer tests cover cancelling all timers with an empty store and preserving native operations; voice timeouts must use the selected response language without replay.

Command JSON catalogs, instruction catalogs and optional HA context vocabularies are managed source; user overrides and migration/transaction journals are not. New factory files must be included in the source exporter, updater allowlist and worker build identity where relevant. `speech_pipeline.py` is an internal voice-routing module; start the application through its managed services/dashboard.

Local-command catalogs ship PL/EN/DE/FR/ES/IT/NL. `test_multilingual_local_commands.py` exercises natural number words, named compound durations, action routing, saveable vocabulary and existing overrides. `ui_commands_smoke.cjs` renders the real catalogs in both panel locales at desktop/mobile sizes. HA sync reply translations are separate in `app/assets/ha_intents/ha_sync.json` and follow Piper. Music keeps its own PL/EN/DE/FR/ES/IT/NL catalogs with EN fallback in automatic mode.

Room-selection unit tests and the synthetic browser journey cover direct HA assignment, empty/unavailable HA room lists, explicit local-room choices, standalone preparation without areas, preserved collapse state and aligned sibling forms. Setup tests cover scoped baseconfig/OAuth capture, endpoint validation before cached replies, non-disruptive active-speaker rechecks, new-response evidence, cancellation, bounded reconnect guidance and distinct connection/audio/response failures. Installer tests distinguish explicit options from missing interactive choices; apt waits up to 180 seconds for its package lock.

TLS diagnostic tests perform real MemoryBIO handshakes for TLS 1.2/1.3, SNI context switching, unknown CA, version/cipher rejection, ALPN mismatch, EOF and HelloRetryRequest. They also cover callback exception isolation, parser fuzzing, untrusted runtime fields, private handshake fields and maximum bounded report sizes. These run without LAN traffic or firmware modification. New modules are included by the source/updater allowlists and the agent source identity.

## Keeping the source manifest current

Every change to exported source, including README and other documentation, must include a refreshed `SOURCE_MANIFEST.json`. Run `python tools/prepare_release.py --version "$(cat VERSION)"`, then `python tools/check_source_manifest.py` before committing. This refreshes hashes without changing the version. CI checks the committed tree before exporting it, so rebuilding an export cannot hide a stale manifest (issue #21). Do not bypass installation/update integrity checks or edit the installed ownership record to work around a stale manifest.
