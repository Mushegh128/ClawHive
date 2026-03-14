# ClawHive

[![CI](https://github.com/Mushegh/ClawHive/actions/workflows/ci.yml/badge.svg)](https://github.com/Mushegh/ClawHive/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![GitHub Sponsors](https://img.shields.io/github/sponsors/Mushegh?label=Sponsor&logo=GitHub)](https://github.com/sponsors/Mushegh)

**Turn old Android phones into a powerful AI server cluster.**

You probably have an old Android phone sitting in a drawer doing nothing. What if it could run AI agents, serve API requests, and work together with other phones as a cluster — all managed from your PC?

ClawHive makes that possible. Plug in your phone via USB, click a button, and it automatically installs [OpenClaw](https://github.com/openclaw) — an open-source AI agent framework — directly on the device. No rooting. No flashing. No cloud fees.

<!-- screenshot placeholder -->
<!-- ![ClawHive Dashboard](docs/screenshots/dashboard.png) -->

## Why Old Phones?

Every year, **billions of smartphones** are discarded. Most of them still have powerful ARM processors, 2-8 GB of RAM, and WiFi/LTE radios — more than enough to run AI workloads. ClawHive gives these devices a second life:

- **Free hardware** — you already own it
- **Zero cloud costs** — everything runs locally on your own devices
- **Real compute power** — a 3-year-old phone has more CPU than a Raspberry Pi
- **Built-in battery** — survives power outages, works as a portable AI server
- **Scales with your drawer** — every old phone you find is another node in your cluster

## What Is OpenClaw?

[OpenClaw](https://github.com/openclaw) is an open-source AI agent framework that runs on ARM devices. It provides:

- A local AI gateway that serves API requests
- Agent-to-Agent (A2A) protocol for multi-device collaboration
- Compatible with major AI model providers
- Lightweight enough to run on a phone inside a Linux proot container

ClawHive is the **management layer** — it handles installation, monitoring, configuration, and clustering so you don't have to SSH into each phone manually.

## Features

- **One-Click Setup** — plug in a phone, follow the wizard, OpenClaw running in minutes
- **Fleet Dashboard** — see all phones at a glance with CPU, RAM, battery, temperature
- **Health Monitoring** — battery level, thermal warnings, auto-restart on crash
- **SSH Console** — open a terminal to any phone with one click
- **Config Editor** — edit OpenClaw JSON config with syntax highlighting and validation
- **Import/Export** — backup and restore your fleet configuration across machines
- **Dark Mode** — light, dark, or follow your system theme
- **Auto-Update** — get notified when a new version is available

## Phone Requirements

| Spec | Minimum |
|---|---|
| Android version | 7.0 (Nougat) or higher |
| Architecture | ARM64 (aarch64) |
| RAM | 2 GB |
| Free storage | 2 GB |
| USB | Must support ADB debugging |

Most phones from 2017 or later meet these requirements. Tested on Xiaomi, Samsung, Pixel, OnePlus, and Huawei devices.

**Host PC:** Windows 10+, macOS 12+, or Linux (x86_64)

## Quick Start

1. Download the latest release from [GitHub Releases](https://github.com/Mushegh/ClawHive/releases)
2. Install and launch ClawHive
3. Enable USB debugging on your phone ([guide](https://developer.android.com/studio/debug/dev-options))
4. Plug in your phone via USB
5. Follow the setup wizard — done in under 5 minutes

## How It Works

```
   Your PC                          Your Old Phones
+----------------------------------+
|  ClawHive (Tauri + Rust + React) |
|                                  |     +------------------+
|  [Wizard] [Fleet] [Pro Mode]     | USB |  Phone 1         |
|                                  |---->|  Termux + proot  |
|  ADB detection & management      |     |  OpenClaw agent  |
|  SSH for remote control           |     +------------------+
|  Health monitoring                |
|  Config management                |     +------------------+
|                                  | USB |  Phone 2         |
|                                  |---->|  Termux + proot  |
|                                  |     |  OpenClaw agent  |
+----------------------------------+     +------------------+
                                              ↕ A2A protocol
                                         (phones talk to
                                          each other)
```

## Development

```bash
# Prerequisites: Rust, Node.js 22+, pnpm, ADB in PATH
pnpm install
cargo tauri dev

# Run tests (87 Rust + 116 React = 203 total)
cargo test
pnpm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for full setup and coding conventions.

## Support the Project

ClawHive is free, open-source, and built by one developer. If you believe old phones deserve a second life as AI servers, consider [becoming a sponsor](https://github.com/sponsors/Mushegh).

**What sponsorship enables:**

- **Code signing** — Windows EV certificate + Apple notarization for trusted installs (~$600/yr)
- **Device test lab** — 10+ phones across brands to guarantee compatibility
- **A2A clustering** — the killer feature: phones collaborate as one virtual supernode
- **On-device AI inference** — run small LLMs directly on phone GPUs
- **Full-time development** — weekly releases, same-day bug fixes, active support

Every contribution — no matter how small — helps keep this project alive and growing.

Read the full **[Sponsor Pitch](SPONSORS.md)** to see the roadmap, funding tiers, and what your support enables.

[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-red?logo=GitHub)](https://github.com/sponsors/Mushegh)

## Roadmap

- [x] ADB device detection and state management
- [x] Automated OpenClaw installation wizard
- [x] Fleet dashboard with health monitoring
- [x] SSH console and config editor
- [x] Dark mode and settings
- [ ] A2A protocol clustering (phone-to-phone communication)
- [ ] Signed release binaries (Windows .msi, macOS .dmg, Linux .deb)
- [ ] Multi-language UI
- [ ] Android companion app for easier phone setup
- [ ] Cloud dashboard for remote fleet management

## License

[MIT](LICENSE) — Mushegh

## Privacy

ClawHive runs entirely on your local machine. No telemetry, no tracking, no data collection. Your phones, your data. See [PRIVACY.md](PRIVACY.md).
