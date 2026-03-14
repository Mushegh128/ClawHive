# ClawHive — Testing patterns

## What this skill covers

How to write tests at every level: unit, integration, E2E. What to mock, what not to mock, how to set up Android emulator for E2E.

## Guiding principles

1. Test behavior, not implementation — test what a function does, not how it does it
2. If you can't test it easily, the code is too tightly coupled — fix the code, not the test
3. Unit tests must run without any external dependencies (no ADB, no SSH, no internet)
4. Integration tests may use local mock servers but not real phones
5. E2E tests use Android AVD emulator — never require a physical device in CI

---

## Unit tests (Rust)

### File layout
```
src-tauri/src/adb/
├── mod.rs
├── detect.rs
└── tests.rs    ← unit tests live here
```

### Pattern: test parsers exhaustively

```rust
// src-tauri/src/adb/tests.rs
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_adb_devices_empty_output() {
        let output = "List of devices attached\n\n";
        assert_eq!(parse_adb_devices(output), vec![]);
    }

    #[test]
    fn parse_adb_devices_single_online_device() {
        let output = "List of devices attached\nemulator-5554\tdevice product:sdk model:Pixel_4\n";
        let devices = parse_adb_devices(output);
        assert_eq!(devices.len(), 1);
        assert_eq!(devices[0].serial, "emulator-5554");
        assert_eq!(devices[0].state, DeviceStatus::Online);
    }

    #[test]
    fn parse_adb_devices_offline_device() {
        let output = "List of devices attached\nR3CN10ABCDE\toffline\n";
        let devices = parse_adb_devices(output);
        assert_eq!(devices[0].state, DeviceStatus::Offline);
    }

    #[test]
    fn parse_adb_devices_unauthorized_device() {
        let output = "List of devices attached\nXYZA1234\tunauthorized\n";
        let devices = parse_adb_devices(output);
        assert_eq!(devices[0].state, DeviceStatus::Unauthorized);
    }

    #[test]
    fn parse_adb_devices_multiple_devices() {
        let output = "List of devices attached\nemulator-5554\tdevice\nemulator-5556\tdevice\n";
        assert_eq!(parse_adb_devices(output).len(), 2);
    }
}
```

### Pattern: test state machine transitions

```rust
#[test]
fn device_transitions_from_connected_to_adb_enabled() {
    let mut device = Device::new("emulator-5554".into());
    assert_eq!(device.state, DeviceState::Connected);

    device.on_adb_confirmed();
    assert_eq!(device.state, DeviceState::AdbEnabled);
}

#[test]
fn device_transitions_to_error_preserves_message() {
    let mut device = Device::new("emulator-5554".into());
    device.on_error("install script failed with exit code 1".into());
    match device.state {
        DeviceState::Error(msg) => assert!(msg.contains("exit code 1")),
        other => panic!("Expected Error state, got {:?}", other),
    }
}

#[test]
fn any_state_transitions_to_offline_on_disconnect() {
    let states = vec![
        DeviceState::Connected,
        DeviceState::AdbEnabled,
        DeviceState::Ready,
        DeviceState::Error("oops".into()),
    ];
    for state in states {
        let mut device = Device { state, ..Device::new("test".into()) };
        device.on_disconnected();
        assert_eq!(device.state, DeviceState::Offline);
    }
}
```

---

## Integration tests (Rust)

### Mock ADB server

Build a simple TCP server that replies to ADB protocol messages.

```rust
// tests/integration/mock_adb.rs
pub struct MockAdbServer {
    devices: Vec<RawDevice>,
}

impl MockAdbServer {
    pub async fn start(devices: Vec<RawDevice>) -> (Self, u16) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        // spawn task handling ADB protocol
        (Self { devices }, port)
    }
}

#[tokio::test]
async fn fleet_manager_discovers_mock_device() {
    let (_, port) = MockAdbServer::start(vec![
        RawDevice { serial: "test-001".into(), state: DeviceStatus::Online }
    ]).await;

    let adb = RealAdbClient::with_port(port); // connects to mock
    let manager = FleetManager::new(Arc::new(adb));
    manager.poll().await.unwrap();

    assert_eq!(manager.devices().len(), 1);
    assert_eq!(manager.devices()[0].serial, "test-001");
}
```

### Full install flow test

```rust
#[tokio::test]
async fn full_install_flow_reaches_ready_state() {
    let mut mock_adb = MockAdbClient::new();
    let mut mock_ssh = MockSshExecutor::new();

    // ADB responses
    mock_adb.expect_shell()
        .with(eq("test-001"), eq("pm list packages com.termux"))
        .returning(|_, _| Ok("".into())); // not installed

    mock_adb.expect_push()
        .returning(|_, _, _| Ok(()));

    mock_adb.expect_shell()
        .with(eq("test-001"), contains("openclawx-install"))
        .returning(|_, _| Ok("Done".into()));

    // SSH responses after install
    mock_ssh.expect_exec()
        .with(eq("curl http://localhost:18789/health"))
        .returning(|_| Ok(SshOutput { stdout: "ok".into(), exit_code: 0, stderr: String::new() }));

    let installer = Installer::new(Arc::new(mock_adb), Arc::new(mock_ssh));
    let final_state = installer.run("test-001", "sk-ant-xxxxx").await.unwrap();

    assert_eq!(final_state, DeviceState::Ready);
}
```

---

## E2E tests

### Setup Android AVD

```bash
# In CI (or local setup):
# Install Android SDK
sdkmanager "platform-tools" "emulator" "system-images;android-30;google_apis;x86_64"
avdmanager create avd -n test-phone -k "system-images;android-30;google_apis;x86_64"

# Start emulator (headless in CI)
emulator -avd test-phone -no-window -no-audio &
adb wait-for-device
```

### Tauri E2E test

```typescript
// tests/e2e/wizard.spec.ts
// Using @tauri-apps/webdriver for Tauri v2 E2E testing
import { remote } from 'webdriverio'

describe('Simple mode wizard', () => {
  let driver: WebdriverIO.Browser

  beforeAll(async () => {
    driver = await remote({
      capabilities: {
        'tauri:options': {
          application: '../src-tauri/target/release/clawhive',
        },
      },
    })
  })

  afterAll(async () => {
    await driver.deleteSession()
  })

  it('shows connected device after AVD starts', async () => {
    // AVD should already be running from CI setup
    await driver.waitUntil(
      () => driver.$('[data-testid^="device-card-"]').isDisplayed(),
      { timeout: 10000, timeoutMsg: 'Device card never appeared' }
    )
  })

  it('completes wizard for connected AVD', async () => {
    await driver.$('[data-testid="btn-setup"]').click()
    await driver.$('[data-testid="api-key-input"]').setValue('sk-ant-test-key')
    await driver.$('[data-testid="btn-start-install"]').click()

    await driver.waitUntil(
      () => driver.$('[data-testid="device-state-badge"]').getText().then(t => t === 'Ready'),
      { timeout: 300000, timeoutMsg: 'Install never completed' }
    )
  })
})
```

---

## CI configuration

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable
        with:
          components: clippy, rustfmt

      - name: Install Node
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Install pnpm
        run: npm install -g pnpm

      - name: Install system dependencies (Linux)
        if: runner.os == 'Linux'
        run: |
          sudo apt-get update
          sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf

      - name: Install deps
        run: pnpm install

      - name: Rust lint
        run: cargo clippy --all -- -D warnings

      - name: Rust format check
        run: cargo fmt --check

      - name: Rust unit tests
        run: cargo test

      - name: Frontend lint
        run: pnpm lint

      - name: Frontend type check
        run: pnpm tsc --noEmit

      - name: Frontend tests
        run: pnpm test --run

      - name: Build check (debug)
        run: cargo tauri build --debug

  coverage:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
      - name: Install cargo-llvm-cov
        run: cargo install cargo-llvm-cov
      - name: Rust coverage
        run: cargo llvm-cov --lcov --output-path rust-lcov.info
      - name: Frontend coverage
        run: pnpm test --run --coverage
      # Target: 70% line coverage for Rust, 80% for React components

# .github/workflows/release.yml
name: Release

on:
  push:
    branches: [main]

jobs:
  release:
    strategy:
      matrix:
        os: [ubuntu-latest, windows-latest, macos-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - name: Install Rust
        uses: dtolnay/rust-toolchain@stable

      - name: Install Node
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Install pnpm
        run: npm install -g pnpm

      - name: Install system dependencies (Linux)
        if: runner.os == 'Linux'
        run: |
          sudo apt-get update
          sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf

      - name: Install deps
        run: pnpm install

      - name: Run tests
        run: |
          cargo test
          pnpm test --run

      - name: Build release binary
        run: cargo tauri build

      - name: Upload to GitHub Release
        uses: softprops/action-gh-release@v2
        if: startsWith(github.ref, 'refs/tags/')
        with:
          files: |
            src-tauri/target/release/bundle/**/*.deb
            src-tauri/target/release/bundle/**/*.AppImage
            src-tauri/target/release/bundle/**/*.dmg
            src-tauri/target/release/bundle/**/*.msi
            src-tauri/target/release/bundle/**/*.exe
```
