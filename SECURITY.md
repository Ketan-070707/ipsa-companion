# Security and privacy

IPSA Companion handles sensitive student records. Use a private OS and browser account, enable disk encryption and keep exported backups in protected storage. Browser data and JSON exports are not separately encrypted by the app. A user, extension or script with access to your browser profile or web origin may read them. Do not share a hosting origin with unrelated apps.

The local HTTP server listens on 127.0.0.1 only. Do not expose it through port forwarding, a public tunnel or a LAN interface. Use a dedicated HTTPS origin for static mobile hosting. The app contains no school login workflow or analytics. It serves static files and keeps private data out of the service worker cache. External links open third-party sites when selected.

Noor access is off by default. Tokens are session-only. Treat them like passwords, revoke them after use and clear the clipboard. The local API trusts the local machine and enforces a bearer token, per-resource permissions and expiry. It cannot protect against a malicious administrator. Ollama is optional. Only use locally installed models that you trust, avoid putting private data in questions and disable model-server cloud access if needed.

Use only trusted imports and backups. Never open an unknown attachment simply because its extension was accepted. Erasing a workspace does not erase existing downloads, device backups or OS alerts. Consult [installation](docs/installation.md) for removal.

## Reporting

Use GitHub private vulnerability reporting if available, or contact the maintainer privately through their profile. Provide reproduction steps with synthetic data. Never attach transcripts, tokens, private URLs or identifiable screenshots to a public issue.
