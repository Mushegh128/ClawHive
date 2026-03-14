# Changelog

All notable changes to ClawHive will be documented in this file.

## [0.1.0] - 2026-03-14

### Added

- **ADB Core** — device detection, USB hotplug polling, device info parsing, state machine (Connected/AdbEnabled/Installing/Ready/Error/Offline)
- **Installer Wizard** — 10-step automated installation flow (ADB check, developer mode, Termux, proot, Node.js, OpenClaw), progress streaming, error recovery with resume
- **Fleet Dashboard** — real-time grid of all connected phones with CPU, RAM, battery, temperature monitoring; batch restart/stop operations
- **Phone Health Monitoring** — battery level/charging status, temperature with overheat warnings, CPU and RAM usage
- **OpenClaw Update Mechanism** — version checking against GitHub, one-click update, batch fleet update
- **WiFi ADB** — enable wireless ADB, subnet validation, dual connection support (USB + WiFi)
- **SSH Console** — in-app terminal emulator (xterm.js) with PTY support, connect to any phone with one click
- **Config Editor** — CodeMirror 6 JSON editor for OpenClaw config, SSH-based fetch/save with JSON validation
- **Fleet Import/Export** — export fleet configuration as JSON, import on new machine to restore setup
- **Pro Mode** — tabbed interface with Terminal, Config Editor, and Import/Export panels
- **Settings** — theme (Light/Dark/System), update channel (Stable/Beta), persistent JSON storage
- **Dark Mode** — full dark theme via Tailwind CSS class strategy, respects OS preference
- **First-Launch Onboarding** — 3-step welcome flow with mode selection (Simple/Pro)
- **Auto-Update Check** — checks GitHub Releases for newer versions on startup
