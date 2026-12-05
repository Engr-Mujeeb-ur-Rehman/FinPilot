# D-11 — Multi-User Authentication and Administrator Panel

- **Decision:** Add email/password authentication (PBKDF2-HMAC-SHA256 + revocable HS256 JWT sessions in `auth_sessions`) and role-based access control (`user` and `admin`) with a dedicated Admin Panel.
- **Owner/reviewers:** Project owner (approved scope expansion beyond D-06)
- **Date:** 2026-12-04
- **Reason:** Support personal account sign-up/sign-in, per-user preference and portfolio isolation, session revocation, and administrative oversight of accounts and platform metrics.
- **Consequences:**
  - Personal routes (`/api/v1/preferences`, `/api/v1/portfolios`) now require a valid `Bearer` access token and isolate rows by `user_id`.
  - Admin routes (`/api/v1/admin/stats`, `/api/v1/admin/users`) require `role = 'admin'` and enforce self-lockout / last-admin protections.
  - Startup migrations safely upgrade legacy single-user SQLite databases and guarantee an active administrator account (`FINPILOT_ADMIN_EMAIL` / `FINPILOT_ADMIN_PASSWORD`, defaulting to local demo credentials when unset).
