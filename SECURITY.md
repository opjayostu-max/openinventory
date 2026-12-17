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

Open a [private security advisory](https://github.com/opjayostu-max/openinventory/security/advisories/new) on GitHub.

We aim to acknowledge reports within **48 hours** and release a fix within **7 days** for critical issues.

## Security practices

- **No secrets in git** — API keys are injected at build / deploy time via environment variables
- **XSS prevention** — user and third-party text goes into the DOM with `textContent`. Where HTML strings are built (Studio inspectors, Remix), every user-controlled value goes through an `esc()` helper first
- **Server-side request safety** — `/api/download` accepts only public `https` URLs on port 443, re-checks every redirect, resolves DNS at connect time and refuses private, loopback, link-local and metadata addresses, caps size (25 MB) and time (15 s), and only passes through audio, video and raster-image types (no SVG or HTML). Responses carry `nosniff` and `Content-Security-Policy: sandbox`
- **Same-origin APIs** — `/api/*` sends no CORS headers; only our own pages can call them
- **Input validation** — email format and password length checked on the client; Supabase enforces server-side constraints
- **Rate limiting** — client-side throttle on sign-in (5/15 min), sign-up (3/60 min), password reset (3/60 min)
- **User enumeration prevention** — password reset always returns the same message regardless of whether the email exists
- **Error sanitisation** — Supabase error messages are mapped to safe, non-revealing strings before display
- **CSP on every page** — scripts only from `self` (no third-party script hosts; the Supabase client is served from `assets/js/supabase.js`), plus `vercel.json` headers for `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` and HSTS
- **Supabase RLS** — Row-Level Security must be enabled on every table so users can only access their own data
- **Session management** — Supabase auto-refreshes tokens; the session is kept in localStorage under Supabase's default `sb-<project>-auth-token` key, shared by index.html and sounds.html
- **Password hashing** — handled by Supabase (bcrypt); we never see or store raw passwords
