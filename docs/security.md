# Security baseline

- Helmet provides baseline HTTP security headers.
- CORS is restricted to the configured client origin.
- JSON request bodies are limited to 1 MB.
- Environment configuration is validated at startup; secrets are not committed.
- MongoDB connection failures prevent API startup.
- Unexpected API errors return generic messages; diagnostic details remain server-side.

## Before production
Implement authenticated identity, tenant-scoped authorization, RBAC, request rate limits, redacted structured logs, request correlation, secret rotation, TLS, backup/restore validation, security tests and incident response. Workforce location and customer data are sensitive: define purpose limitation, consent/notice, retention, access controls and audit requirements before adding location tracking. M1 is a foundation, not a production dispatch system or legal compliance certification.