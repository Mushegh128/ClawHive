# ClawHive — Detailed Development Plan

## Goal

Build a desktop application that turns old Android phones into an OpenClaw AI server cluster. Anyone can use it — non-technical users get a one-click wizard, power users get full fleet control and clustering.

## Minimum phone requirements

| Spec | Minimum |
|---|---|
| Android version | 7.0 (Nougat) or higher |
| Architecture | ARM64 (aarch64) |
| RAM | 2 GB |
| Free storage | 2 GB |
| USB | Must support ADB debugging |

## Architecture overview

```
[User: Simple mode]          [User: Pro mode]
         ↓                           ↓
    ┌─────────────────────────────────────┐
    │     PC App (Tauri + Rust + React)   │
    │  ┌──────────┐ ┌───────┐ ┌────────┐ │
    │  │  Wizard  │ │ Fleet │ │  Pro   │ │
    │  └──────────┘ └───────┘ └────────┘ │
    │         ADB layer (USB)             │
    └────────┬──────────┬────────┬───────┘
             ↓          ↓        ↓
         [Phone 1]  [Phone 2] [Phone N]
         OpenClaw   OpenClaw  OpenClaw
         (master)  (worker)  (worker)
              ↕ A2A protocol ↕
```

---

## Phase 0 — Project bootstrap

**Duration:** 3–5 days
**Goal:** Working skeleton, CI running, everyone can build locally

### Tasks

- [ ] Init Tauri v2 project: `cargo create-tauri-app clawhive`
- [ ] Add React + TypeScript frontend
- [ ] Configure Tailwind CSS
- [ ] Set up ESLint + Prettier + Clippy
- [ ] Set up git hooks (pre-commit: lint + format)
- [ ] Configure Vitest for frontend tests
- [ ] Configure `cargo test` baseline
- [ ] Create GitHub Actions CI workflow (`ci.yml`)
  - Trigger: every push and PR
  - Steps: lint → unit tests → integration tests → build check
- [ ] Create GitHub Actions release workflow (`release.yml`)
  - Trigger: push to `main`
  - Steps: all CI steps → E2E → build binaries → GitHub Release
- [ ] Add ADB binary bundling (ship adb/fastboot with the app)
- [ ] Write basic smoke test (app launches, window opens)

### Done when
- `cargo tauri dev` starts without errors
- `cargo test` passes
- `pnpm test` passes
- GitHub Actions CI is green on a test push

---

## Phase 1 — ADB core

**Duration:** 1–2 weeks  
**Goal:** Detect phones, run basic commands, state machine working

### Tasks

#### 1.1 ADB detection
- [ ] Define `AdbClient` trait (mockable interface)
- [ ] Implement `RealAdbClient` — spawns `adb` binary
- [ ] Parse `adb devices -l` output into `Vec<Device>`
- [ ] Watch for USB hotplug events (poll every 2s)
- [ ] Expose `list_devices` as Tauri IPC command
- [ ] Unit tests: parse various `adb devices` outputs (empty, one device, multiple, offline)

#### 1.2 Device info
- [ ] `adb shell getprop ro.product.model` → device model
- [ ] `adb shell getprop ro.build.version.release` → Android version
- [ ] `adb shell wm size` → screen resolution (for display)
- [ ] Unit tests for each getprop parser

#### 1.3 Device state machine
- [ ] Implement `DeviceState` enum: `Connected → AdbEnabled → Installing → Ready → Error → Offline`
- [ ] `FleetManager` struct: holds `HashMap<serial, Device>`, drives state transitions
- [ ] State transition rules:
  - `Connected` → check if ADB debugging is on → `AdbEnabled`
  - `AdbEnabled` → check if Termux/OpenClaw installed → skip to `Ready` OR go to `Installing`
  - `Installing` → watch install progress → `Ready` or `Error`
  - Any state → USB removed → `Offline`
- [ ] Unit tests: every valid state transition
- [ ] Integration test: mock ADB returning fake device, FleetManager reaches `AdbEnabled`

#### 1.4 Frontend: device list
- [ ] `DeviceCard` component — shows serial, model, state badge
- [ ] `useDevices` hook — polls Tauri IPC every 2s
- [ ] State badge colors: gray=Connected, yellow=Installing, green=Ready, red=Error
- [ ] Component tests: renders correctly for each state
- [ ] E2E smoke: connect Android AVD emulator, device appears in list

### Done when
- Plug in Android phone → it appears in the app within 3 seconds
- State machine correctly identifies whether OpenClaw is already installed

---

## Phase 2 — Installer

**Duration:** 1–2 weeks  
**Goal:** One click installs everything on a blank Android phone

### Tasks

#### 2.1 Installation flow (Rust)
- [ ] Define `InstallStep` enum:
  - `CheckAdb` → `EnableDeveloperMode` (manual) → `DownloadTermux` → `InstallTermux` → `SetupProot` → `InstallNode` → `InstallOpenClaw` → `RunOnboarding` → `Done`
- [ ] `Installer` struct: drives steps, reports progress via Tauri events
- [ ] Download `openclaw-termux` install script from GitHub
- [ ] Push script to phone via `adb push`
- [ ] Execute via `adb shell sh /sdcard/openclawx-install.sh`
- [ ] Stream stdout/stderr back to frontend via Tauri events
- [ ] Unit tests: each step in isolation with mocked ADB
- [ ] Integration test: full install flow with mock ADB server

#### 2.2 API key onboarding
- [ ] After install: SSH into phone, run `openclaw onboard --non-interactive`
- [ ] Pass API key as env variable
- [ ] Verify gateway is running: `curl http://localhost:18789/health`
- [ ] Save device record to SQLite: serial, model, api_key_hash, install_date

#### 2.5 Installation recovery
- [ ] Save install progress to SQLite after each step
- [ ] On re-connect after interrupted install: resume from last successful step
- [ ] `adb shell` check script: detect partial install state (Termux present but OpenClaw not)
- [ ] Retry button resumes from failure point, not from scratch
- [ ] Timeout per step (5 min) — if stuck, mark as Error with actionable message

#### 2.3 Frontend: wizard (Simple mode)
- [ ] `Wizard` component with 3 steps:
  - Step 1: "Connect your phone" — shows ADB enable instructions with screenshots
  - Step 2: "Enter your AI API key" — input field, link to get key
  - Step 3: "Installing..." — progress bar, live log output, done state
- [ ] `data-testid` on all inputs and buttons
- [ ] Component tests for each step
- [ ] E2E test: full wizard flow with Android AVD

#### 2.4 Error handling
- [ ] ADB not found → show download link
- [ ] Phone not in developer mode → show step-by-step guide
- [ ] Install script fails → show error + retry button
- [ ] API key invalid → show error with link to dashboard

### Done when
- Fresh Android phone: connect, follow wizard, OpenClaw running in under 5 minutes
- If something fails, user gets a clear message and knows what to do

---

## Phase 3 — Fleet mode

**Duration:** 1–2 weeks  
**Goal:** Manage multiple phones from one screen

### Tasks

#### 3.1 Fleet dashboard (Rust)
- [ ] `FleetMonitor`: polls all devices every 5s
  - SSH: `systemctl --user status openclaw` or check process
  - SSH: `free -m` → RAM usage
  - SSH: `top -bn1` → CPU usage
- [ ] Persist fleet state to SQLite
- [ ] Batch operations: start/stop/restart all via parallel SSH
- [ ] Tauri events: push updates to frontend in real time

#### 3.2 Fleet dashboard (Frontend)
- [ ] `FleetDashboard` component — grid of `DeviceCard`
- [ ] Each card shows: model, status, CPU%, RAM%, OpenClaw version
- [ ] "Select all" + batch action buttons (restart, stop, update)
- [ ] Live log drawer: click device → see tail of OpenClaw logs
- [ ] Component tests: renders N cards, batch select works
- [ ] Integration test: 3 mock devices, all show correct stats

#### 3.3 Notifications
- [ ] System notification when device goes offline unexpectedly
- [ ] System notification when install completes
- [ ] System notification when OpenClaw crashes and auto-restarts

#### 3.4 Auto-restart
- [ ] `Termux:Boot` setup during install → OpenClaw starts on phone reboot
- [ ] If gateway crashes → SSH restart command, notify user

#### 3.5 Phone health monitoring
- [ ] SSH: `cat /sys/class/power_supply/battery/capacity` → battery level
- [ ] SSH: `cat /sys/class/power_supply/battery/status` → charging/discharging
- [ ] Warning if battery < 20% and not charging
- [ ] SSH: `cat /sys/class/thermal/thermal_zone0/temp` → temperature
- [ ] Warning if temperature > 45°C (throttling risk)
- [ ] Display battery/temperature in DeviceCard

#### 3.6 OpenClaw update mechanism
- [ ] Check installed OpenClaw version vs latest on GitHub
- [ ] "Update available" badge on DeviceCard
- [ ] One-click update: SSH → `npm update -g openclaw` → restart gateway
- [ ] Batch update: update all phones in fleet
- [ ] Rollback: if new version crashes within 60s, revert to previous

### Done when
- 3 phones connected → all visible, CPU/RAM/battery updating live
- One phone disconnects → notification appears within 10 seconds
- Restart all button → all gateways restart within 30 seconds
- Battery warning appears when phone is unplugged

---

## Phase 4 — Pro mode

**Duration:** 2 weeks  
**Goal:** Full control for technical users, A2A clustering

### Tasks

#### 4.0 Network setup (prerequisite for A2A)
- [ ] After install, enable ADB over WiFi: `adb tcpip 5555` → `adb connect <phone-ip>:5555`
- [ ] Detect phone IP: `adb shell ip route` → parse gateway and phone IP
- [ ] Verify phones are on same subnet (required for A2A)
- [ ] If not on same network: guide user to connect phones to same WiFi
- [ ] Port forwarding setup: forward OpenClaw port from phone to PC if needed
- [ ] Store connection method per device: USB-only, WiFi, or both

#### 4.1 A2A clustering
- [ ] Install `openclaw-a2a-gateway` plugin on all phones via SSH
- [ ] Configure master/worker roles in openclaw.json
- [ ] Auto-discover phone IPs on shared network (mDNS or broadcast scan)
- [ ] Generate and distribute A2A auth tokens (Ed25519 keypair per node)
- [ ] UI: topology map showing which phones are connected via A2A
- [ ] Health check: verify A2A mesh is fully connected, warn on partitions

#### 4.2 SSH console
- [ ] In-app terminal emulator (use `xterm.js` in React)
- [ ] Connect to any phone with one click
- [ ] Support multiple tabs (one per phone)

#### 4.3 Config editor
- [ ] Fetch `~/.openclaw/openclaw.json` via SSH
- [ ] Show in Monaco editor (JSON with schema validation)
- [ ] Save button → push back via SSH, restart gateway
- [ ] Warn if editing master vs worker config

#### 4.4 Import/export
- [ ] Export fleet config (all device settings, API keys encrypted)
- [ ] Import on new PC → re-connects to same phones automatically

### Done when
- A2A plugin installed, phones discover each other
- SSH console opens in <1 second
- Config edit + save + restart works end to end

---

## Phase 5 — Polish and release

**Duration:** 1 week  
**Goal:** Ready for real users

### Tasks

- [ ] App icon and branding
- [ ] Auto-update: check GitHub releases on startup
- [ ] Onboarding screen on first launch
- [ ] Settings: language, theme, update channel
- [ ] Telemetry opt-in (anonymous crash reports only)
- [ ] Privacy policy + terms
- [ ] README with screenshots
- [ ] GitHub release with signed binaries for Windows, Mac, Linux
- [ ] Simple landing page with download button

---

## Testing strategy

### Test pyramid

```
     [ E2E ]          few, slow, full scenarios
    /         \
[ Integration ]       moderate, mock servers
/               \
[  Unit tests  ]      many, fast, isolated logic
```

### Unit tests — run in <30 seconds

**Rust (cargo test):**
- ADB output parsers
- Device state machine transitions
- SSH command formatting
- Install step logic
- SQLite queries

**React (Vitest):**
- Each component renders in each state
- Hooks return correct data shapes
- Error boundaries display correctly

### Integration tests — run in <3 minutes

- Mock ADB server (TCP server simulating ADB protocol)
- Mock SSH server (`russh` test server)
- Full install flow: mock device → goes through all states → `Ready`
- Fleet monitor: 3 mock devices → updates propagate to frontend

### E2E tests — run before release only

- Android Virtual Device (AVD) via `avdmanager`
- Full wizard: connect AVD → install → OpenClaw gateway responds
- Fleet: 2 AVDs → both appear → batch restart works
- Tauri Webdriver for UI interactions

### CI runs on every push

```yaml
# .github/workflows/ci.yml
jobs:
  test:
    steps:
      - cargo clippy --all -- -D warnings
      - cargo fmt --check
      - cargo test
      - pnpm lint
      - pnpm test
      - pnpm build (type check)
      - cargo tauri build --debug (smoke check)
```

---

## Decisions (resolved open questions)

1. **ADB binary distribution:** Bundle `adb` + `fastboot` with the app. Android Platform Tools are Apache 2.0 licensed — redistribution is allowed. Better UX outweighs the ~5 MB size cost. Fallback: detect system `adb` in PATH if bundled version fails.

2. **API key storage:** Use OS keychain via `keyring` crate (Windows Credential Manager, macOS Keychain, Linux Secret Service). SQLite stores only a key reference hash, never the raw key. For phones: key is passed as env variable during onboarding, stored in openclaw.json on the phone (encrypted at rest by OpenClaw).

3. **openclaw-termux compatibility:** Minimum Android 7.0. Tested target matrix: Android 9, 10, 11, 12, 13. The install script must detect architecture (arm64 required) and Android version, and fail early with a clear message if unsupported.

4. **Windows ADB driver:** Bundle Google USB Driver with the installer. Detect missing driver: if `adb devices` returns empty but USB device is visible via WMI, prompt user to install driver. Link to manufacturer-specific drivers as fallback.

5. **Distribution signing:** Phase 5 blocker. Budget for Apple Developer ($99/yr) and Windows code signing certificate (~$200-400/yr). Use `tauri-plugin-updater` for auto-updates via GitHub Releases (unsigned builds work for beta).

## Remaining open questions

1. **Phone screen management:** Should the app turn off the screen to save battery, or keep it on for debugging? Likely: offer a toggle, default to screen-off (`adb shell settings put system screen_off_timeout 1000`).

2. **Data migration:** If SQLite schema changes between app versions, how to migrate? Consider `sqlx` migrations or `refinery` crate.

---

## Milestones

| Milestone | Phases | Deliverable |
|---|---|---|
| M1 — Proof of concept | 0 + 1 | App detects phone, shows in list |
| M2 — Alpha | + 2 | Full install wizard works |
| M3 — Beta | + 3 | Fleet dashboard, multi-phone |
| M4 — Pro beta | + 4 | A2A cluster, SSH console |
| M5 — Release | + 5 | Signed binaries, landing page |

---

## Security considerations

- **API keys:** Never stored in SQLite or logs. OS keychain only. Passed to phones via SSH env variable.
- **SSH keys:** Generated per-app-install (Ed25519). Private key in OS keychain. Public key pushed to phone during install.
- **A2A tokens:** Generated per-cluster. Distributed via SSH (never over plain HTTP).
- **SQLite:** No sensitive data in plaintext. Device records store key reference hashes only.
- **IPC:** All Tauri commands validate input. Serial numbers sanitized before passing to shell.
- **Logging:** Never log API keys, SSH keys, or passwords. Redact sensitive fields in debug output.
