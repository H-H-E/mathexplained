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

Activate the team's AI Gateway account before making a live draft. Vercel's current free-credit activation requires the owner to add a valid payment method in the Vercel dashboard; the site never collects that information. The default planning model (`google/gemini-2.5-flash-lite`) and drafting/review model (`openai/gpt-5-mini`) were verified as free-credit eligible on 2026-11-28. Recheck the official model provider tables when changing them. A model appearing in the public catalog can still be excluded from free credits.

The readiness indicator verifies application configuration and credential presence. It does not claim successful account verification, available credit or a completed model request. Failed account/authentication/model-access requests pause automatic retries. After correcting the account, manually resume an eligible saved job; if its attempt limit was exhausted, use Draft a new version. Existing reservations and audit history remain intact. See [Gateway activation](https://vercel.com/docs/ai-gateway/getting-started) and [Gateway error causes](https://vercel.com/docs/ai-gateway/faq#why-did-my-ai-gateway-request-fail).

The browser author session does not persist the administrator key in localStorage. For another browser, use the owner credential through the sign-in form. If the credential is stored as an unrevealable Vercel Secret and is no longer available, replace ADMIN_TOKEN with a new secure value and redeploy; existing author sessions are invalidated.

## GitHub publication

Enable repository Actions permissions that allow the publishing workflow to create branches and pull requests. The workflow uses GitHub OIDC to claim only administrator-approved drafts. It validates their exact content, creates a reviewable PR and never merges it. No long-lived GitHub write credential is exposed to the application.

`MATH_SITE_URL` is an optional repository variable when using a different production domain. The worker runs every10 minutes, can be dispatched manually and also confirms relevant main pushes. GitHub schedules can be delayed. Successful PR merge starts Vercel deployment; later confirmation checks both GitHub merge state and permanent HTML before reporting publication.

## Reproduce and verify

Run `npm ci`, `npm run build`, `npm run start`, then `BASE_URL=https://your-domain node --import tsx scripts/verify-production.ts` against the actual deployed origin. Do not mark deployment success from a build log alone. A failed runtime generation call is not fixed by claiming a preview succeeded; inspect the saved job state and precise configuration/readiness result.
