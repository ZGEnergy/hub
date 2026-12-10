# Team Self-Serve Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Invited teammates sign in to one shared fork Hub, create a personal organization, enroll
their own desktop and always-on Paseo daemons, and link MCP clients through the Paseo Agent Connector,
isolated from each other, from a published fork image.

**Architecture:** Isolation uses Hub's existing organization boundary: each person owns a personal
organization holding their machines. A team organization, where teammates are `member`, holds shared
integrations and shared always-on machines. Fork-only tables move to their own Drizzle migration
folder and tracking table, so upstream merges never reorder or skip a migration. Fork releases ship
as `ghcr.io/zgenergy/hub:<version>` prerelease images.

**Tech Stack:** TypeScript, TanStack Start, Drizzle ORM 0.45 (PostgreSQL and PGlite), better-auth,
`@modelcontextprotocol/server` 2.4, Vitest, Docker, GitHub Actions.

**Spec:** No separate spec. The requirements are the 2026-12-09 shipping assessment (blockers 1–5)
and Joe's answers: teammates self-serve after a one-time invitation (no email-domain sign-up); the
connector stays because hosted chat apps (ChatGPT, Dotty, claude.ai) must drive agents; the connector stays fork-only until an upstream-fit review
says otherwise; the blockers come first, then this plan.

## Global Constraints

- Starts from branch `ship-readiness`: fork main merged with upstream `getpaseo/hub` main (0.12.0+),
  connector moved to MCP SDK v2, and Task 1's split journal.
- Fork-only tables live in `src/paseo-connector/schema.ts` and migrate from `drizzle-fork/` under
  `drizzle.__fork_migrations`. `drizzle/` and `src/db/schema.ts` stay byte-identical to upstream.
- Migration journals: `when` strictly increases within each journal. Every fork migration is
  re-runnable (`IF NOT EXISTS`, or a `DO $$ ... EXCEPTION WHEN duplicate_object` guard).
- New behavior is off unless configured, and every consequential behavior is explicit
  (`AGENTS.md`, Product Vision).
- Any `.tsx` change follows `docs/design.md`; `src/typography-policy.test.ts` enforces it.
- Verification is the `MAINTAINERS.md` list: `typecheck`, `lint`, `format:check`, `npm test`,
  `db:check`, `build`, `docker:smoke`, `test:e2e:browser`, `test:e2e:hub:source`, plus
  `test:e2e:hub:connector` for connector changes.
- Outward-facing steps need Joe's explicit go-ahead at that step: pushing branches, opening PRs,
  pushing tags, changing GHCR package visibility, and contacting upstream.
- Paseo compatibility target: Paseo v0.20.3 (commit `8fab148489763598fcc7fbf32ec7c0b035861592`).

## Review Focus

1. A database whose connector tables came from earlier upstream-journal migrations upgrades with no
   error and no duplicate tables. Covered in Task 1 by
   `re-applies the fork journal over connector tables that already exist` (PostgreSQL and PGlite).
2. The image runs with `NODE_ENV=production` and sign-in still works over plain `http://127.0.0.1`.
   Settled by code reading in Task 2: Better Auth sets the cookie `secure` flag from the
   `PASEO_HUB_APP_URL` protocol, not from `NODE_ENV`
   (`node_modules/better-auth/dist/cookies/index.mjs:21`). The browser E2E harness already runs Hub
   with `NODE_ENV=production` (`src/e2e/harness/index.ts:1735`).
3. A teammate invited as `admin` instead of `member` can approve a CLI login for the team
   organization and drive every machine in it through the connector. Task 4's walk-through checks
   that a `member` is refused at `/cli-login` and sees no team machines in the connector picker.
4. A hosted client that loses its refresh token or caches an old registration must re-link, not
   fail silently. Covered in Task 5.

---

### Task 0: Verify `ship-readiness`

Done locally in the 2026-12-09 session.

- [x] **Step 1:** Recorded on 2026-12-09 at `ec2f993`: `typecheck`, `lint`, `format:check`,
      `db:check` and `build` clean; `npm test` 206 files and 2,009 tests passed (34 skipped);
      `test:e2e:hub:connector` 9/9 and `test:e2e:hub:source` 10/10 against source-built Paseo v0.20.3
      with a real Claude Code agent. The source suite needs CI's environment: `@openai/codex@0.144.0`
      on `PATH` and an empty `CODEX_HOME`. With a personal codex login, codex lists that account's
      models, which omit `gpt-5.5`, and the bundle-install test fails. `docker:smoke` passed and `test:e2e:browser` passed 114/114.
- [x] **Step 2:** Task 1 landed on this branch before any push.

### Task 1: Give fork-only tables their own migration journal

Upstream migrations are timestamped when a developer generates them, not when they merge. An upstream
migration generated before the fork's latest migration but merged after it is skipped on every fork
database. A separate journal and tracking table remove that ordering problem.

**Files:**

- Create: `src/paseo-connector/schema.ts` (connector and OAuth-provider tables moved out of
  `src/db/schema.ts`: `connectorConnections`, `connectorConsentFlows`, `connectorOperations`,
  `connectorAgents`, `oauthClients`, `oauthRefreshTokens`, `oauthAccessTokens`, `oauthConsents`,
  `jwks`)
- Create: `drizzle.fork.config.ts` (`schema: "./src/paseo-connector/schema.ts"`, `out: "./drizzle-fork"`)
- Create: `drizzle-fork/0000_paseo_agent_connector.sql` (generated, then made re-runnable)
- Delete: `drizzle/0055_paseo_agent_connector.sql`, `drizzle/meta/0055_snapshot.json`, and the
  `0055` journal entry
- Modify: `src/db/runtime/internal/postgres.ts:85` and `src/db/runtime/internal/embedded.ts:120-145`
  so both apply `drizzle/` with table `__drizzle_migrations`, then `drizzle-fork/` with table
  `__fork_migrations` (schema `drizzle`)
- Modify: `scripts/check-drizzle.sh` (check and generate both configs), `Dockerfile` and
  `package.json` `files` (ship `drizzle-fork/`), and every import of the moved tables
- Test: `src/db/migrations.test.ts`, `src/db/migrations.integration.test.ts`

**Interfaces:**

- Produces: `MIGRATION_JOURNALS` in `src/db/runtime/internal/migration-journals.ts`: upstream's
  `drizzle/` with table `__drizzle_migrations`, then `drizzle-fork/` with table `__fork_migrations`.

- [x] **Steps 1–6 (2026-12-09, commit `f17ea3f`):** The ordering test runs for both journals. New
      tests: `applies the fork's tables from their own migration journal` and
      `re-applies the fork journal over connector tables that already exist` (PostgreSQL), plus the
      same re-apply test on embedded storage. All failed first because `__fork_migrations` didn't
      exist. The generated fork migration matches the removed `0055` statement for statement and
      is re-runnable. `db:check` covers both configs. The Dockerfile and the npm `files` list ship
      `drizzle-fork/`.
- [x] **Step 7 (2026-12-09):** Full verification list green locally, then
      [PR #3](https://github.com/ZGEnergy/hub/pull/3) passed all 9 CI checks and was merged as
      `ea6116e`.

### Task 2: Publish a production fork image

**Files:**

- Modify: `Dockerfile` (runtime stage `ENV NODE_ENV=production`)
- Modify: `scripts/docker-smoke.sh` (after `wait_healthy "$container"`, assert
  `docker exec "$container" node -p process.env.NODE_ENV` prints `production`)
- Modify: `compose.yml` (`image: ghcr.io/zgenergy/hub:${PASEO_HUB_VERSION:?set PASEO_HUB_VERSION}`)
- Modify: `.env.example` (add `PASEO_HUB_VERSION=0.12.0-zge.1`,
  `PASEO_HUB_PASEO_CONNECTOR=enabled`, `PASEO_ORGANIZATION_CREATION=open`, and
  `PASEO_HUB_TRUSTED_CLIENT_IP_HEADER=` with a one-line comment each)
- Modify: `README.md` (a "This fork" section above Quick start covering the image, that
  `npx @getpaseo/hub` installs upstream without the connector, and a link to `docs/team-setup.md`)
- Modify: `package.json` and `package-lock.json` version `0.12.0-zge.1`; `CHANGELOG.md` section
  `## 0.12.0-zge.1 - <date>`

- [x] **Steps 1–4 (2026-12-09, commit `5623acb` on branch `fork-image`):** The smoke assertion failed
      first with "the image does not run with NODE_ENV=production", then passed once the runtime
      stage set it. The sign-in assertion was dropped (see Review Focus 2).
      `docker compose config` with `.env` copied from `.env.example` resolves
      `ghcr.io/zgenergy/hub:0.12.0-zge.1`, and without `PASEO_HUB_VERSION` it refuses with "set
      PASEO_HUB_VERSION in .env". `scripts/release-metadata.mjs v0.12.0-zge.1` yields `prerelease=true`
      and the single tag `ghcr.io/zgenergy/hub:0.12.0-zge.1`. `release:check` passed. The README
      link to `docs/team-setup.md` waits for Task 4.
- [x] **Step 4b (2026-12-09):** [PR #4](https://github.com/ZGEnergy/hub/pull/4) passed all 9 CI
      checks and was merged as `d62b7dc`.
- [x] **Step 5 (2026-12-09):** Tag `v0.12.0-zge.1` was pushed on `d62b7dc`. The Release workflow
      (run `48447697808`) succeeded and created the
      [GitHub prerelease](https://github.com/ZGEnergy/hub/releases/tag/v0.12.0-zge.1). Joe chose a
      public image.
- [ ] **Step 6 (Joe, in GitHub):** Make the `hub` container package public: ZGEnergy packages →
      `hub` → Package settings → Change visibility. Then confirm an anonymous pull works:
      `docker logout ghcr.io; docker pull ghcr.io/zgenergy/hub:0.12.0-zge.1`. On 2026-12-09 an
      anonymous manifest request returned HTTP 403, meaning the package is still private.

### Task 3: Email-domain sign-up (dropped)

Dropped on 2026-12-09: Joe chose invitation-only accounts. The operator invites each teammate once,
as `member`; everything after that is self-serve.

### Task 4: Team setup guide, checked on a real Hub

**Files:**

- Create: `docs/team-setup.md`
- Create: `docs/qa/team-setup/2026-12-checklist.md` (the walk-through record)

The guide has four sections:

- **Operator:** env values `PASEO_REGISTRATION_MODE=invite_only` (the default),
  `PASEO_ORGANIZATION_CREATION=open`,
  `PASEO_HUB_PASEO_CONNECTOR=enabled`, and `PASEO_HUB_TRUSTED_CLIENT_IP_HEADER`. Invite teammates to
  the team organization as `member`, never `admin`: an admin can approve a CLI login for the team
  organization and can drive every machine in it through the connector.
- **Teammate:** sign up; create a personal organization from the sidebar switcher (New
  organization); with that organization active, run `paseo hub login <origin>`, then
  `paseo hub connect <origin>`; confirm `hub.execute` with `paseo hub status`; link an MCP client at
  `<origin>/mcp/paseo`; review links at `/oauth/connections`.
- **Shared always-on machines:** an owner or admin enrolls them in the team organization, where
  triggers use them and only admins can link them through the connector.
- **Offboarding and known gaps:** removing a member leaves their personal organization, account and
  machines untouched, and the operator console can't revoke them. Integrations connect to one
  organization each, so team GitHub, Slack, Linear and Discord events can't run on personal machines.
  A trigger's model must be in the target machine's own provider catalog, which depends on that
  machine's CLI version and login. On 2026-12-09, codex 0.174 with a personal login listed `gpt-6.x`
  models but not `gpt-5.5`.

- [x] **Steps 1–3 (2026-12-09):** `docs/team-setup.md` written and walked through on a local
      production build with an admin, two invited members and three daemons. Results are in
      `docs/qa/team-setup/2026-12-checklist.md`. Members were refused at `/cli-login` from the team
      organization, and each connector picker listed only that person's machines. One correction
      came from the walk: `paseo hub connect` grants no permission by default. The guide now uses
      `paseo hub connect <origin> --permission hub.execute` and documents
      `paseo hub permissions grant hub.execute`. The README links the guide.

### Task 5: Verify hosted MCP clients against the connector

Needs a public HTTPS origin running the Task 2 image.

Already observed on 2026-12-09, against the deployed pre-merge build: claude.ai is linked through the
connector. `get_connection` returned machine `lightning-7f51dedf` (online), directory
`/home/joe/code/zge-workspace`, all three scopes, and a link created on 2026-11-10. So claude.ai
links, and its access has renewed through refresh for a month past the one-hour token lifetime.
After deploying the Task 2 image (MCP SDK v2), check first that this existing link still answers.

- [ ] **Step 1:** Link claude.ai (web) and Claude Code. Record whether each one links, lists the tools,
      runs `start_agent` and `get_agent`, survives an access-token expiry (more than one hour) through
      refresh, and gets `invalid_token` after revocation at `/oauth/connections`. Link one of them while
      signed out, using Continue with Google (or GitHub). Expected: the provider returns the browser to
      `/oauth/connect` with its signed query, and machine selection follows.
- [ ] **Step 2:** Repeat the refresh and revocation checks for ChatGPT; its earlier report covered
      neither.
- [ ] **Step 3:** Record the results under Evidence in `docs/paseo-connector.md`, replacing "not
      verified" lines with what was observed. If Claude Code is refused with `invalid_redirect` on a
      `localhost` callback, write the exact request into a follow-up issue in this repo. Do not
      change redirect matching in this task.
- [ ] **Step 4:** Commit: `docs(connector): record hosted client verification`.

### Task 6: Decide whether the connector fits upstream

**Files:** Create `docs/superpowers/specs/<date>-connector-upstream-fit.md`.

- [ ] **Step 1:** For each Product Vision commitment in upstream's `AGENTS.md` (explicit building
      blocks, no silent permission broadening, provider pass-through, operator control, explicit and
      optional defaults) and each rule in `docs/design.md`, cite the connector code that meets or breaks
      it. Note that an OAuth-capable MCP surface and `/oauth/*` screens are a new product surface
      upstream hasn't asked for.
- [ ] **Step 2:** End with a recommendation: keep it fork-only, open an upstream discussion, or offer a
      smaller seam (for example, a plugin point for extra MCP routes) that lets the connector live
      outside Hub.
- [ ] **Step 3 (Joe's go-ahead):** Contact upstream only if Joe chooses to.

### Task 7: Document the fork sync procedure

**Files:** Modify `MAINTAINERS.md` (new section "Sync the fork with upstream").

- [ ] **Step 1:** Document the procedure: 1. `git merge upstream/main` on a branch from `origin/main`. 2. Upstream's `drizzle/` always wins; fork tables live only in `drizzle-fork/` (Task 1). 3. Port fork code to upstream API changes, such as the MCP SDK v2 move in this sync. 4. Set `PASEO_E2E_COMMIT` to the current Paseo release commit. 5. Run the full verification list. 6. Record the conflict hotspots: `src/auth/server.ts`, `src/db/pg.ts`, `src/db/types.ts`,
      `src/db/memory.ts`, `src/index.ts`, `src/auth/account-entry.tsx`.
- [ ] **Step 2:** Commit: `docs: document fork sync procedure`.
