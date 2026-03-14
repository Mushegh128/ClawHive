# ClawHive — Claude Code Instructions

## What this project is

A desktop application (Tauri + Rust + React) that:
1. Detects old Android phones connected via USB
2. Automatically installs Linux (via openclaw-termux / proot) and OpenClaw AI agent on them
3. Manages all phones as a unified fleet from one UI
4. Supports two user modes: Simple (one-click) and Pro (full control)

## Tech stack

| Layer | Technology |
|---|---|
| Desktop shell | Tauri v2 |
| Backend logic | Rust |
| Frontend | React 18 + TypeScript + Tailwind CSS |
| Database | SQLite via sqlx |
| SSH client | russh crate |
| ADB/fastboot | spawn native binaries via std::process::Command |
| Testing (Rust) | cargo test + mockall |
| Testing (React) | Vitest + React Testing Library |
| E2E | Tauri Webdriver + Android AVD emulator |
| CI | GitHub Actions |

## Project structure

```
clawhive/
├── CLAUDE.md                  ← you are here
├── PLAN.md                    ← full development plan
├── src-tauri/
│   ├── Cargo.toml
│   └── src/
│       ├── main.rs
│       ├── adb/               ← ADB detection and commands
│       │   ├── mod.rs
│       │   ├── detect.rs      ← list connected devices
│       │   ├── commands.rs    ← run adb shell commands
│       │   └── tests.rs
│       ├── ssh/               ← SSH connection to phones
│       │   ├── mod.rs
│       │   ├── client.rs
│       │   ├── executor.rs    ← run commands over SSH
│       │   └── tests.rs
│       ├── fleet/             ← device state management
│       │   ├── mod.rs
│       │   ├── device.rs      ← Device struct and state machine
│       │   ├── manager.rs     ← FleetManager (add/remove/monitor)
│       │   └── tests.rs
│       ├── installer/         ← openclaw-termux installation flow
│       │   ├── mod.rs
│       │   ├── steps.rs       ← installation state machine
│       │   └── tests.rs
│       └── ipc/               ← Tauri commands exposed to frontend
│           ├── mod.rs
│           └── commands.rs
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── features/
│   │   ├── simple/            ← Simple mode (wizard)
│   │   │   ├── Wizard.tsx
│   │   │   ├── steps/
│   │   │   └── Wizard.test.tsx
│   │   ├── fleet/             ← Fleet mode (all devices)
│   │   │   ├── FleetDashboard.tsx
│   │   │   ├── DeviceCard.tsx
│   │   │   └── FleetDashboard.test.tsx
│   │   └── pro/               ← Pro mode (advanced)
│   │       ├── ProPanel.tsx
│   │       ├── SshConsole.tsx
│   │       └── ProPanel.test.tsx
│   ├── components/            ← shared UI components
│   ├── hooks/                 ← shared React hooks
│   └── lib/                   ← shared utilities
├── tests/
│   ├── integration/           ← mock ADB/SSH server tests
│   └── e2e/                   ← Tauri Webdriver tests
└── .github/
    └── workflows/
        ├── ci.yml             ← on every push: lint + unit + integration
        └── release.yml        ← on main: E2E + build binaries + release
```

## Coding conventions

### Rust
- Every public function must have a doc comment (`///`)
- Every module must have at least basic unit tests in `tests.rs`
- Use `thiserror` for error types, never `unwrap()` in library code
- ADB and SSH calls must be mockable via traits (use `mockall`)
- Return `Result<T, AppError>` everywhere, never panic in business logic

### React / TypeScript
- Strict TypeScript — no `any` types
- Every component has a matching `.test.tsx` file
- Use `data-testid` attributes on interactive elements for E2E tests
- No inline styles — use Tailwind classes only
- Feature folders are self-contained: component + tests + types in same folder

### Git
- Branch naming: `feat/`, `fix/`, `test/`, `chore/`
- Every branch must pass CI before merge
- Commit messages: conventional commits format (`feat: add ADB device detection`)

## Key data types

```rust
// Device state machine
pub enum DeviceState {
    Connected,           // USB plugged, ADB visible
    Unauthorized,        // ADB visible but user hasn't accepted USB debugging prompt
    AdbEnabled,          // ADB debugging confirmed on
    Installing,          // openclaw-termux setup running
    Ready,               // OpenClaw gateway running
    Error(String),       // something went wrong
    Offline,             // was known, now disconnected
}

pub struct Device {
    pub serial: String,          // ADB serial (e.g. "emulator-5554")
    pub model: String,           // e.g. "Xiaomi Redmi Note 8"
    pub android_version: u8,
    pub arch: String,            // e.g. "arm64-v8a" (arm64 required)
    pub state: DeviceState,
    pub ip: Option<String>,      // set after SSH is available
    pub openclaw_port: u16,      // default 18789
    pub battery_percent: Option<u8>,
    pub is_charging: Option<bool>,
    pub temperature_c: Option<f32>,
}
```

## Environment setup

```bash
# Prerequisites
rustup update stable
cargo install tauri-cli
node --version   # must be >= 22
npm install -g pnpm

# ADB must be available in PATH
adb version      # test this

# Install deps
pnpm install

# Run in dev mode
cargo tauri dev

# Run all tests
cargo test
pnpm test

# Build release
cargo tauri build
```

## Testing strategy

### What to mock
- `AdbClient` trait — mock for unit tests, real binary for integration
- `SshExecutor` trait — mock for unit tests, mock server for integration
- Never mock `FleetManager` itself — test it with mocked dependencies

### Test naming convention
```rust
#[test]
fn test_parse_adb_devices_returns_empty_for_no_devices() { ... }
fn test_parse_adb_devices_parses_single_device() { ... }
fn test_device_state_transitions_from_connected_to_adb_enabled() { ... }
```

```typescript
it('shows wizard step 1 on first render', () => { ... })
it('calls onComplete when API key is submitted', () => { ... })
```

### Running specific test suites
```bash
cargo test adb::          # only ADB tests
cargo test fleet::        # only fleet tests
pnpm test Wizard          # only Wizard component tests
pnpm test:e2e             # full E2E (requires Android AVD running)
```

## Common tasks for Claude Code

### Add a new ADB command
1. Add method to `AdbClient` trait in `adb/mod.rs`
2. Implement in `adb/commands.rs`
3. Add mock impl in `adb/tests.rs`
4. Add unit test
5. Expose as Tauri command in `ipc/commands.rs` if needed by frontend

### Add a new UI feature
1. Create folder under `src/features/your-feature/`
2. Create `YourFeature.tsx` + `YourFeature.test.tsx`
3. Add `data-testid` to all interactive elements
4. Register route in `App.tsx`
5. Write tests before or alongside the component (not after)

### Debug ADB issues
```bash
adb devices -l            # check what ADB sees
adb logcat | grep openclaw  # check phone-side logs
adb shell pm list packages | grep termux  # check if Termux installed
```
