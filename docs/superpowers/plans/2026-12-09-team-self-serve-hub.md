# Team Self-Serve Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Teammates sign themselves up on one shared fork Hub, create a personal organization, enroll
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
and Joe's answers: teammates self-serve; the connector stays fork-only until an upstream-fit review
says otherwise; the blockers come first, then this plan.

## Global Constraints

- Starts from branch `ship-readiness`: fork main merged with upstream `getpaseo/hub` main (0.12.0+),
  connector moved to MCP SDK v2, connector tables recreated as re-runnable migration
  `drizzle/0055_paseo_agent_connector.sql`, and the test
  `orders journal timestamps so an upgraded database never skips a migration`.
- Never deploy a build whose `drizzle/` journal contains `0055_paseo_agent_connector`. Applying it
  raises the database's newest-applied timestamp to 2026-12-09, after which upstream migrations
  generated earlier but merged later are skipped there for good. Task 1 removes it before anything
  merges.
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

1. Email-domain allowlist inputs `Joe@ZGEnergy.COM`, `joe@zgenergy.com`, `x@sub.zgenergy.com` and
   `x@evil-zgenergy.com`: matching is case-insensitive and exact on the domain, and subdomains are
   refused unless listed. Covered in Task 3.
2. A Google or GitHub sign-in that creates a new account obeys the allowlist exactly like a password
   sign-up. Covered in Task 3.
3. An allowlist set without email verification (no `RESEND_API_KEY`) would admit anyone who types a
   listed domain, so Hub refuses to start. Covered in Task 3.
4. A database that already applied `0055_paseo_agent_connector` upgrades to the split-journal layout
   with no error and no duplicate tables. Covered in Task 1.
5. The image runs with `NODE_ENV=production` and sign-in still works over plain `http://127.0.0.1`
   (cookie `secure` flags must not lock out the smoke test). Covered in Task 2.

---

### Task 0: Verify `ship-readiness`

Done locally in the 2026-12-09 session.

- [x] **Step 1:** Recorded on 2026-12-09 at `ec2f993`: `typecheck`, `lint`, `format:check`,
      `db:check` and `build` clean; `npm test` 206 files and 2,009 tests passed (34 skipped);
      `test:e2e:hub:connector` 9/9 and `test:e2e:hub:source` 10/10 against source-built Paseo v0.20.3
      with a real Claude Code agent. The source suite needs CI's environment: `@openai/codex@0.144.0`
      on `PATH` and an empty `CODEX_HOME`. With a personal codex login, codex lists that account's
      models, which omit `gpt-5.5`, and the bundle-install test fails. `docker:smoke` passed and `test:e2e:browser` passed 114/114.
- [ ] **Step 2:** Do not push or deploy yet. Task 1 lands on this same branch first.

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

- Produces: `FORK_MIGRATIONS_FOLDER` and `FORK_MIGRATIONS_TABLE = "__fork_migrations"`, exported
  beside the existing `MIGRATIONS_FOLDER`.

- [ ] **Step 1:** Extend the ordering test to check both journals, named
      `orders each journal's timestamps so an upgraded database never skips a migration`.
- [ ] **Step 2:** In `migrations.integration.test.ts`, add
      `upgrades a database that already applied 0055_paseo_agent_connector`: apply the current journal
      (through `0055`), then migrate with the split layout. Assert that migration succeeds, that each
      connector and OAuth table exists once, and that `drizzle.__fork_migrations` holds one row.
      Run it with `npx vitest run src/db/migrations.integration.test.ts`. Expected: FAIL, because
      `__fork_migrations` doesn't exist yet.
- [ ] **Step 3:** Move the tables and add the second config. Generate with
      `npx drizzle-kit generate --config drizzle.fork.config.ts --name paseo_agent_connector`. Make
      the SQL re-runnable using the same guards as today's `0055`. Remove `0055` from `drizzle/`.
- [ ] **Step 4:** Wire both runners to apply the two folders in order, and update `drizzleMigrations`
      in the historical-shape assertion to 55.
- [ ] **Step 5:** Run `npm run db:check`, `npm test`, and
      `npx vitest run src/db/migrations.integration.test.ts`. Expected: PASS.
- [ ] **Step 6:** Commit:
      `refactor(db): apply fork-only tables from their own migration journal`.
- [ ] **Step 7 (Joe's go-ahead):** Push `ship-readiness` and open a PR against `ZGEnergy/hub` main.
      CI must pass, including the E2E jobs pinned to `PASEO_E2E_COMMIT`. Then merge.

### Task 2: Publish a production fork image

**Files:**

- Modify: `Dockerfile` (runtime stage `ENV NODE_ENV=production`)
- Modify: `scripts/docker-smoke.sh` (after `wait_healthy "$container"`, assert
  `docker exec "$container" node -p process.env.NODE_ENV` prints `production`, and that a password
  sign-in to the bootstrap account over `http://127.0.0.1:$port` returns a session cookie)
- Modify: `compose.yml` (`image: ghcr.io/zgenergy/hub:${PASEO_HUB_VERSION:?set PASEO_HUB_VERSION}`)
- Modify: `.env.example` (add `PASEO_HUB_VERSION=0.12.0-zge.1`,
  `PASEO_HUB_PASEO_CONNECTOR=enabled`, `PASEO_ORGANIZATION_CREATION=open`, and
  `PASEO_HUB_TRUSTED_CLIENT_IP_HEADER=` with a one-line comment each)
- Modify: `README.md` (a "This fork" section above Quick start covering the image, that
  `npx @getpaseo/hub` installs upstream without the connector, and a link to `docs/team-setup.md`)
- Modify: `package.json` and `package-lock.json` version `0.12.0-zge.1`; `CHANGELOG.md` section
  `## 0.12.0-zge.1 - <date>`

- [ ] **Step 1:** Add the smoke assertions and run `npm run docker:smoke`. Expected: FAIL on
      `NODE_ENV`.
- [ ] **Step 2:** Set `ENV NODE_ENV=production` and rerun. Expected: PASS, sign-in assertion
      included. If sign-in fails over plain HTTP, stop and report; do not loosen the cookie settings.
- [ ] **Step 3:** Update compose, `.env.example`, README, version and changelog. Run
      `npm run release:check`. Expected: PASS.
- [ ] **Step 4:** Commit: `chore(release): ship fork image 0.12.0-zge.1`.
- [ ] **Step 5 (Joe's go-ahead):** Push tag `v0.12.0-zge.1`. The Release workflow publishes
      `ghcr.io/zgenergy/hub:0.12.0-zge.1`; a prerelease doesn't move `latest`. Then choose:
      make the GHCR package public, or document `docker login ghcr.io` for teammates.

### Task 3: Restrict open self-registration to company email domains

Under `invite_only`, every teammate needs an invitation. This lets `open` registration admit only
listed domains, so teammates can sign up without one.

**Files:**

- Modify: `src/auth/instance-policy.ts` (`InstanceAuthPolicy.registrationEmailDomains: readonly string[]`;
  `readInstanceAuthPolicy` parses `PASEO_REGISTRATION_EMAIL_DOMAINS` as comma-separated, trimmed,
  lowercased bare domains, and throws `PASEO_REGISTRATION_EMAIL_DOMAINS must list bare domains such as example.com`
  for anything containing `@`, `/` or whitespace; the default is `[]`)
- Modify: `src/auth/registration-admission.ts` (in `open` mode, admit only when the list is empty
  or `emailDomain(email)` is in it; invitations keep admitting under `invite_only` unchanged)
- Modify: `src/index.ts` (refuse to start with
  `PASEO_REGISTRATION_EMAIL_DOMAINS needs RESEND_API_KEY so new accounts verify their address` when the
  list is non-empty and no account mailer is configured)
- Create: `src/auth/instance-policy.test.ts`
- Test: `src/auth/registration-admission.integration.test.ts`
- Modify: `.env.example`, `README.md` (one paragraph each)

**Interfaces:**

- Produces: `emailDomain(email: string): string` (lowercased part after the last `@`), exported
  from `src/auth/registration-admission.ts`.

- [ ] **Step 1:** Write `instance-policy.test.ts`:
      `parses PASEO_REGISTRATION_EMAIL_DOMAINS into lowercased domains` (`" ZGEnergy.com, example.org "`
      → `["zgenergy.com", "example.org"]`); `rejects an address in PASEO_REGISTRATION_EMAIL_DOMAINS`
      (`"joe@zgenergy.com"` throws the message above); and `defaults to no domain restriction` (`[]`).
- [ ] **Step 2:** Extend `registration-admission.integration.test.ts`:
      `admits only listed domains in open mode` (`Joe@ZGEnergy.COM` admitted; `x@sub.zgenergy.com` and
      `x@evil-zgenergy.com` refused); `still admits an invited address outside the list under invite_only`;
      and `refuses an unlisted domain arriving through social sign-in`, which drives the same admission
      path that `server.ts` uses for provider sign-ups.
- [ ] **Step 3:** Run both files. Expected: FAIL (the property doesn't exist yet).
- [ ] **Step 4:** Implement the parsing, the admission check, and the startup refusal.
- [ ] **Step 5:** Run both files plus `npm run typecheck`. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(auth): limit open registration to listed email domains`.

### Task 4: Team setup guide, checked on a real Hub

**Files:**

- Create: `docs/team-setup.md`
- Create: `docs/qa/team-setup/2026-12-checklist.md` (the walk-through record)

The guide has four sections:

- **Operator:** env values `PASEO_REGISTRATION_MODE=open` with `PASEO_REGISTRATION_EMAIL_DOMAINS`
  and `RESEND_*`, or `invite_only`; plus `PASEO_ORGANIZATION_CREATION=open`,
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

- [ ] **Step 1:** Write the guide.
- [ ] **Step 2:** Walk through it on a local Hub (`npm run dev` with a throwaway
      `PASEO_HUB_DATA_DIR`) with two accounts and two daemons (`--home` per daemon). Record each step
      as pass or fail in the checklist, including: account B's connector machine picker doesn't show
      account A's machine; a `member` of the team organization sees the switch-organization message on
      `/cli-login`.
- [ ] **Step 3:** Fix the guide wherever the walk-through disagreed. Commit:
      `docs: add team self-serve setup guide`.

### Task 5: Verify hosted MCP clients against the connector

Needs a public HTTPS origin running the Task 2 image.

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
