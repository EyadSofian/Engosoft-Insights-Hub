# Qodo sign-in and LinkedIn Ads

The Insights tile in Qodo uses a top-level form handoff. Qodo checks the current
Engosoft user and their existing Insights app access; the token is audience-scoped
and sent only to the configured Insights server, never in a URL.

Railway configuration:

- Qodo: `INSIGHTS_SSO_SECRET` (dedicated, not the general workspace signing key).
- Insights: `ENGOSOFT_SSO_SECRET` (same dedicated value),
  `ENGOSOFT_HUB_ORIGIN` (the Qodo origin), `DASHBOARD_READ_AUTH=qodo`.
- Insights LinkedIn: `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_VAULT_KEY` (32 random
  bytes, base64url), and the existing `DATABASE_URL`.

Deploy both applications and check the form handoff before enabling
`DASHBOARD_READ_AUTH=qodo`. Verify that an anonymous document redirects to Qodo,
anonymous reporting APIs return 401, and liveness and signed ingestion still
work. Existing MCP and webhooks retain their own authentication. Its separate
Profit & Loss guard remains in force. An Insights session expires after 30
minutes and renews through Qodo; a Qodo logout/revocation prevents renewal, not
immediate invalidation of a cookie Insights already issued.

Marketing → **LinkedIn Ads** shows only the selected date range for the Engosoft
LinkedIn ad account. LinkedIn's account currency is displayed without conversion.
Only existing Qodo admins can authorize or reauthorize the integration. The
grant requests read-only ads and reporting scopes. Verify the account and
reporting API before storing a token. OAuth tokens are encrypted with AES-GCM
before storage in `insights_linkedin_ads_auth`; analytics are read live and not
persisted. If LinkedIn does not grant a refresh token, the report will request
reauthorization when access is no longer valid. The public diagnostic callback
still cannot save any tokens unless the request came from the signed connect
flow and the administrator's workspace session is present.

For a disconnected LinkedIn integration, have the LinkedIn account manager
revoke the grant and arrange deletion of its encrypted credential row. Rotating
the vault key also makes existing ciphertext unreadable and requires a new grant.
If a rollout issue occurs, restore the handoff configuration before reopening
the app; never expose LinkedIn reporting on a public route.
