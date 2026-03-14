# Contributing to ClawHive

Thanks for your interest in contributing! Here's how to get started.

## Development Setup

```bash
# Prerequisites
rustup update stable
cargo install tauri-cli
node --version   # must be >= 22
npm install -g pnpm

# ADB must be available in PATH
adb version

# Install dependencies
pnpm install

# Run in dev mode
cargo tauri dev

# Run tests
cargo test        # Rust tests
pnpm test         # React tests
```

## Coding Conventions

See [CLAUDE.md](CLAUDE.md) for detailed coding standards. Key points:

- **Rust:** doc comments on public functions, `thiserror` for errors, no `unwrap()` in library code, mockable traits for ADB/SSH
- **React:** strict TypeScript (no `any`), `data-testid` on interactive elements, Tailwind only (no inline styles), tests alongside components
- **Git:** conventional commits (`feat:`, `fix:`, `test:`, `chore:`), branch naming (`feat/`, `fix/`, `test/`)

## Pull Request Process

1. Fork the repo and create a branch from `master`
2. Make your changes with tests
3. Ensure `cargo test` and `pnpm test` both pass
4. Submit a PR with a clear description of what and why

## Reporting Bugs

Use the [Bug Report template](https://github.com/Mushegh/ClawHive/issues/new?template=bug_report.md) and include:
- OS and version
- ClawHive version
- Steps to reproduce
- Expected vs actual behavior

## Suggesting Features

Use the [Feature Request template](https://github.com/Mushegh/ClawHive/issues/new?template=feature_request.md).

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). Please be respectful.
