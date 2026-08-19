# Security Policy

## Supported Versions

We actively provide security updates for the latest major version of `vite-plugin-copilot-dev-mcp`.

| Version | Supported          |
| ------- | ------------------ |
| 2.x     | :white_check_mark: |
| 1.x     | :x:                |

## Reporting a Vulnerability

If you discover a security vulnerability within this project, please do NOT create a public issue.

Please send an email to the maintainer at `2594817591@qq.com` with:
- A description of the vulnerability
- Steps or a minimal reproduction repository to reproduce the issue
- Potential impact and affected versions

We will acknowledge receipt within 48 hours and work on a fix promptly.

## Privacy & Sensitive Data Protection

`vite-plugin-copilot-dev-mcp` is designed with security and privacy in mind:
- **Header Masking**: Sensitive authentication headers (`Authorization`, `Cookie`, `Set-Cookie`, `X-Api-Key`, `Token`) are automatically redacted (`[REDACTED]`) before being transmitted to the MCP Server.
- **Body Sanitization**: JSON request/response payloads with sensitive keys (`password`, `secret`, `token`, `credential`, `apiKey`) are sanitized before being exposed to AI LLMs.
