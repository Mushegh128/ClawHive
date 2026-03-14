# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in ClawHive, please report it responsibly:

1. **Do NOT** open a public issue
2. Email: [open an issue with the "security" label](https://github.com/Mushegh/ClawHive/issues/new) and mark it as confidential, or contact the maintainer directly
3. Include:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact
   - Suggested fix (if any)

We will respond within 48 hours and work with you to resolve the issue before any public disclosure.

## Scope

The following are in scope:

- Command injection via ADB serial numbers or shell commands
- SSH key management vulnerabilities
- API key exposure in logs, storage, or IPC
- IPC command input validation bypasses
- Any data that should be secret appearing in plaintext

## Out of Scope

- Vulnerabilities in Android OS or OpenClaw itself
- Physical access attacks (if someone has your USB cable, they have your phone)
- Social engineering
