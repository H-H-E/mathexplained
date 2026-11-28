# Deployment and owner operations

The application targets Node24 on Vercel and is linked to `H-H-E/mathexplained`. The canonical production domain is `https://mathexplained.vercel.app` when verified. Feature branches produce previews; reviewed main changes produce production deployments.

## Environment

Configure production values in the Vercel project, never source control:

| Variable | Purpose |
|---|---|
| ADMIN_TOKEN | Random owner credential, at least32 characters. Sign-in exchanges it for an HttpOnly, SameSite session cookie. Rotate in Vercel if needed. |
| GENERATION_ENABLED | Set true only after storage, authentication and spending controls are configured. |
| BLOB_STORE_ID | Private store connected to this project. OIDC supplies runtime authorization; no Blob token is required. |
| NEXT_PUBLIC_SITE_URL | Verified canonical HTTPS origin. |
| GENERATION_DAILY_BUDGET_USD | Shared daily reservation ceiling. Initial configuration1 USD. |
| GENERATION_JOB_BUDGET_USD | Per-job reservation ceiling. Initial configuration0.25 USD. |
| GENERATION_REQUESTS_PER_HOUR | Shared hourly limit. Initial configuration8. |
| GENERATION_MAX_CONCURRENCY | Initial configuration1. |
| PUBLISHING_WORKFLOW_ENABLED | True after the reviewed publishing workflow is on main. |

Gateway model variables and optional API-key authentication are documented in `generation-pipeline.md`. Vercel OIDC is preferred for deployed requests. The public site does not receive paid-generation credentials.

The browser author session does not persist the administrator key in localStorage. For another browser, use the owner credential through the sign-in form. If the credential is stored as an unrevealable Vercel Secret and is no longer available, replace ADMIN_TOKEN with a new secure value and redeploy; existing author sessions are invalidated.

## GitHub publication

Enable repository Actions permissions that allow the publishing workflow to create branches and pull requests. The workflow uses GitHub OIDC to claim only administrator-approved drafts. It validates their exact content, creates a reviewable PR and never merges it. No long-lived GitHub write credential is exposed to the application.

`MATH_SITE_URL` is an optional repository variable when using a different production domain. The worker runs every10 minutes, can be dispatched manually and also confirms relevant main pushes. GitHub schedules can be delayed. Successful PR merge starts Vercel deployment; later confirmation checks both GitHub merge state and permanent HTML before reporting publication.

## Reproduce and verify

Run `npm ci`, `npm run build`, `npm run start`, then `BASE_URL=https://your-domain node --import tsx scripts/verify-production.ts` against the actual deployed origin. Do not mark deployment success from a build log alone. A failed runtime generation call is not fixed by claiming a preview succeeded; inspect the saved job state and precise configuration/readiness result.
