# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| `main`  | ✅ Yes    |

## ⚠️ Credential incident — November 2026

A Supabase anon public key was accidentally committed in commit `8810901`.
That key **has been revoked and rotated**. No service-role key or private key was ever committed.
The Supabase anon key is by design a public credential (all data access is controlled by Row-Level Security policies), but we rotated it immediately as a precaution.

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Email: security-openinv@proton.me *(replace with your actual contact)*
Or open a [private security advisory](https://github.com/opjayostu-max/openinventory/security/advisories/new).

We aim to acknowledge reports within **48 hours** and release a fix within **7 days** for critical issues.

## Security practices

- **No secrets in git** — API keys are injected at build / deploy time via environment variables
- **XSS prevention** — all user data written to the DOM via `textContent`, never `innerHTML`
- **Input validation** — email format and password length checked on the client; Supabase enforces server-side constraints
- **Rate limiting** — client-side throttle on sign-in (5/15 min), sign-up (3/60 min), password reset (3/60 min)
- **User enumeration prevention** — password reset always returns the same message regardless of whether the email exists
- **Error sanitisation** — Supabase error messages are mapped to safe, non-revealing strings before display
- **CSP meta tag** — restricts scripts to `self` and `cdn.jsdelivr.net`, blocks framing
- **Supabase RLS** — Row-Level Security must be enabled on every table so users can only access their own data
- **Session management** — Supabase auto-refreshes tokens; the session is kept in localStorage under Supabase's default `sb-<project>-auth-token` key, shared by index.html and sounds.html
- **Password hashing** — handled by Supabase (bcrypt); we never see or store raw passwords
