# Privacy Policy

**Last updated:** March 2026

## Summary

ClawHive is a desktop application that runs entirely on your local machine. It does not collect, transmit, or store any personal data on external servers.

## Data We Collect

**None.** ClawHive does not send telemetry, analytics, crash reports, or any other data to our servers or third parties.

## Data Stored Locally

ClawHive stores the following data on your computer:

- **Settings** (theme preference, update channel) — stored as a JSON file in your OS app data directory
- **Device records** (serial numbers, model names, connection info) — stored locally for fleet management
- **SSH keys** — generated locally for secure communication with your phones; private keys never leave your machine

## Network Connections

ClawHive makes the following network connections:

- **ADB over USB** — communicates with connected Android phones via USB
- **ADB over WiFi** — optionally connects to phones on your local network
- **SSH** — connects to phones for remote management (local network only)
- **GitHub Releases** — checks for app updates on startup (can be disabled)

No data is sent to Antigraviti or any third party.

## API Keys

If you provide API keys for AI services (e.g., OpenClaw), they are:

- Passed directly to your phones via SSH
- Never stored in plaintext on the host machine
- Never transmitted to our servers

## Your Rights

Since we don't collect any data, there is nothing to delete or export. All your data lives on your machine and your phones.

## Changes

If this policy changes, we will update this file and note the change in the release notes.

## Contact

Questions? Open an issue at https://github.com/Mushegh/ClawHive/issues
