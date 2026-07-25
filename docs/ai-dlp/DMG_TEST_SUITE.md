# ShieldAI DMG Installer - Comprehensive Test Suite

## Overview
This test suite validates the complete DMG installation lifecycle for ShieldAI applications (ShieldAdmin, ShieldEmployee) from mounting to runtime, including security, permissions, and failure scenarios.

---

## Test Matrix

| Test ID | Phase | Scenario | Expected Result | Priority |
|---------|-------|----------|-----------------|----------|
| **MOUNT-001** | Mounting | DMG checksum verification fails (corrupted download) | macOS shows "The file is damaged and can’t be opened" error; app never mounts | P0 |
| **MOUNT-002** | Mounting | EULA acceptance flow displayed correctly | EULA text visible with "Agree" and "Disagree" buttons; "Disagree" aborts mount | P1 |
| **MOUNT-003** | Mounting | EULA rejected by user | DMG automatically ejects; no Applications folder shortcut appears | P1 |
| **MOUNT-004** | Mounting | DMG successfully opens with spctl quaranantine attribute intact | Finder window shows app + Applications folder alias; volume is read-only | P2 |
| **MOUNT-005** | Drag-to-Install | User drags app to Applications folder while DMG is open | Copy progress bar appears; app copies successfully to /Applications | P0 |
| **MOUNT-006** | Drag-to-Install | User drags app to non-writable location (e.g., System folder) | macOS prevents move with "You can’t copy items here" alert | P1 |
| **MOUNT-007** | Drag-to-Install | User attempts to run app directly from mounted DMG | App launches but warns about "unidentified developer" or fails due to translocation | P0 |
| **MOUNT-008** | Drag-to-Install | User drags only partial bundle (missing internal resources) | App appears in Applications but fails to launch with missing resource errors | P2 |
| **MOUNT-009** | Translocation | App launched directly from DMG (without copy) | macOS translocates app to random sandbox path ~/Library/Containers/...; app may fail to access sidecar binary at relative path | P0 |
| **MOUNT-010** | Translocation | App launched from Applications folder after drag-copy | No translocation; app runs from /Applications with full filesystem access per entitlements | P0 |
| **MOUNT-011** | Translocation | App uses externalBin (shield-backend) relative path | Sidecar binary path resolves correctly when in /Applications but fails when translocated | P0 |
| **SEC-001** | Gatekeeper | App not signed (unsigned build) | macOS Gatekeeper blocks with "ShieldAI can’t be opened because Apple cannot check it for malicious software" | P0 |
| **SEC-002** | Gatekeeper | App signed but not notarized | Gatekeeper shows "ShieldAI is from an unidentified developer" with "Show Details" → "Open Anyway" option | P1 |
| **SEC-003** | Gatekeeper | App signed + notarized successfully (valid) | Gatekeeper passes transparently; app opens without warnings | P0 |
| **SEC-004** | Gatekeeper | Notarization ticket expired or invalid | Gatekeeper fails with "The app is damaged and can’t be opened" even if signature appears valid | P1 |
| **SEC-005** | Gatekeeper | Apple Silicon Mac running Intel-only (x86_64) app via Rosetta 2 | App launches but triggers Rosetta 2 installation prompt if not present; performance penalty | P2 |
| **SEC-006** | Gatekeeper | Universal binary (arm64 + x86_64) on Apple Silicon | Native arm64 execution; Rosetta not required | P1 |
| **SEC-007** | Entitlements | App requests Camera permission (NSCameraUsageDescription) | System prompt appears; "Allow" grants camera access, "Deny" returns empty stream/error | P1 |
| **SEC-008** | Entitlements | App requests Microphone permission (NSMicrophoneUsageDescription) | System prompt appears; "Deny" causes audio capture failures | P1 |
| **SEC-009** | Entitlements | App requests Full Disk Access (AppleEvent/Scripting) | System prompt appears (if declared); "Deny" blocks file system operations outside container | P2 |
| **SEC-010** | Entitlements | App denies Camera after user selects "Deny" | App handles gracefully: shows placeholder UI or error message; no crash | P1 |
| **SEC-011** | Entitlements | User revokes permission post-install in System Settings → Privacy & Security | App detects change via Tauri events; updates UI/behavior accordingly | P2 |
| **UNHAPPY-001** | Network | First launch with slow/unstable network (timeout during API call) | App shows loading indicator + retry button; no infinite spinner; handles timeout gracefully | P1 |
| **UNHAPPY-002** | Network | First launch offline (no connectivity) | App shows "offline mode" message or cached data; does not crash | P1 |
| **UNHAPPY-003** | Disk Space | Disk full during first-run extraction (models, caches) | Extraction fails; app displays "insufficient disk space" error with guidance | P0 |
| **UNHAPPY-004** | Disk Space | Disk 95% full at runtime | App monitors disk space; warns user before critical operations (model downloads) | P2 |
| **UNHAPPY-005** | Power/Session | Mac sleeps during model download/resume | Download pauses; app resumes on wake OR fails cleanly with resumable error | P1 |
| **UNHAPPY-006** | Power/Session | User logs out (fast user switching) mid-operation | App receives termination signal; saves state; no data corruption | P1 |
| **UNHAPPY-007** | Power/Session | App forced quit (Activity Monitor / kill -9) | Sidecar process terminates; no zombie processes; next launch recovers gracefully | P2 |
| **UNHAPPY-008** | Sidecar | shield-backend binary missing from app bundle (deleted/corrupted) | App detects missing sidecar; shows error with reinstall instructions | P0 |
| **UNHAPPY-009** | Sidecar | shield-backend has wrong architecture (e.g., x86_64 on Apple Silicon without Rosetta) | App fails to spawn sidecar; displays architecture mismatch error | P1 |
| **UNHAPPY-010** | Sidecar | Sidecar crashes (SIGSEGV, OOM) | Tauri command fails; frontend catches error; sidecar restarts if configured | P1 |
| **FIRSTRUN-001** | First Run | Fresh install, no configuration | App shows onboarding flow; prompts for API keys/endpoint | P1 |
| **FIRSTRUN-002** | First Run | App config already exists (reinstall) | App detects existing config; offers to preserve or reset | P2 |
| **FIRSTRUN-003** | First Run | Multiple user accounts on same Mac | Each user gets isolated config; no cross-contamination | P2 |
| **UPDATE-001** | Updates | New DMG released; user installs over existing app | New version replaces old; config and data preserved (unless incompatible) | P1 |
| **UPDATE-002** | Updates | Major version incompatible (schema migration) | App shows migration wizard or blocks launch until manual upgrade | P2 |
| **PERF-001** | Performance | First launch cold start (no cache) | App loads within 3s on Apple Silicon M1/M2; shows splash screen | P2 |
| **PERF-002** | Performance | DMG size exceeds 500MB | DMG still mounts quickly (<5s); copying to Applications shows accurate progress | P2 |

---

## Test Execution Notes

### Prerequisites
- macOS 13+ (Ventura, Sonoma, Sequoia)
- Test on both Apple Silicon (M1/M2/M3) and Intel Macs
- Clean test environment or VM for isolation
- `spctl` and `codesign` CLI tools available

### Manual Test Flow
1. Download DMG from release page
2. Verify SHA256 checksum matches release manifest
3. Double-click DMG → verify mounting, EULA (if present), and Finder layout
4. Drag ShieldAI variant to /Applications
5. Launch from Applications folder (NOT DMG)
6. Grant/deny permissions as prompted
7. Perform functional validation (connect to backend, scan files, etc.)

### Automated Test Coverage
This matrix covers unit, integration, system, and acceptance testing across:
- **Installation reliability** (MOUNT-*)
- **Security compliance** (SEC-*)
- **Failure resilience** (UNHAPPY-*)
- **Upgrade safety** (UPDATE-*)
- **Performance thresholds** (PERF-*)

---

## Priority Definitions

| Priority | Meaning | Execution |
|----------|---------|-----------|
| P0 | Critical - must pass for release | Automated CI gate + manual verification |
| P1 | High - important for quality | Automated integration tests + manual spot-checks |
| P2 | Medium - nice to have | Manual exploratory testing per release |
