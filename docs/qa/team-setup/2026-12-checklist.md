# Team setup walkthrough, 2026-12-09

A run of [docs/team-setup.md](../../team-setup.md) against a local Hub. Browser steps used Playwright
(Chromium) and machine steps used the real Paseo CLI.

## Setup

| Item    | Value                                                                                                                                                                                        |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hub     | `main` at `d62b7dc` (0.12.0-zge.1), production build (`node dist/index.js`), `NODE_ENV=production`, embedded storage                                                                         |
| Hub env | `PASEO_HUB_APP_URL=http://localhost:3901`, `PASEO_REGISTRATION_MODE=invite_only`, `PASEO_ORGANIZATION_CREATION=open`, `PASEO_HUB_PASEO_CONNECTOR=enabled`, bootstrap organization `ZGE Team` |
| Paseo   | CLI and daemon 0.20.2. Three daemons on one host, each with its own `PASEO_HOME` and listen port: A (teammate A), B (teammate B), C (shared team machine)                                    |
| People  | Bootstrap owner (admin), teammates A and B invited as Member. No email delivery, so invitations went by copied link                                                                          |

## Results

| #   | Step                                                                                                                                                | Result                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | Bootstrap sign-in forces a password change, then app setup and daemon handoff can be deferred                                                       | Pass                                                                                                           |
| 2   | Admin invites A and B as **Member** under Settings → Team and copies each link                                                                      | Pass                                                                                                           |
| 3   | Each invitation opens **Create account** with the email fixed to the invited address                                                                | Pass (A, B)                                                                                                    |
| 4   | After sign-up each teammate is in ZGE Team                                                                                                          | Pass (A, B)                                                                                                    |
| 5   | **Organization** switcher → **New organization** creates the personal organization and makes it active                                              | Pass (A, B)                                                                                                    |
| 6   | `paseo hub login` prints a `/cli-login?code=…` URL                                                                                                  | Pass (A, B, admin)                                                                                             |
| 7   | With ZGE Team active (member), the login page refuses with "Switch to an organization where you are an owner or admin" and offers no Approve button | Pass (A, B)                                                                                                    |
| 8   | With the personal organization active, **Approve CLI login** succeeds and the CLI exits 0                                                           | Pass (A, B)                                                                                                    |
| 9   | `paseo hub connect <origin>` with no flags connects, but PERMISSIONS is empty                                                                       | **Guide corrected.** `connect` grants no permission by default                                                 |
| 10  | `paseo hub permissions grant hub.execute` adds it; `status` shows `hub.execute`                                                                     | Pass (A)                                                                                                       |
| 11  | `paseo hub connect <origin> --permission hub.execute` connects with `hub.execute` in one step                                                       | Pass (B; C by admin in ZGE Team)                                                                               |
| 12  | Connector picker after DCR, PKCE, and `/api/auth/oauth2/authorize`, per person                                                                      | Pass: A sees only `lightning · A personal`, B only `lightning · B personal`, admin only `lightning · ZGE Team` |

Step 12 shows the isolation the guide promises. A teammate who is a member of the team organization
doesn't see its shared machine, no teammate sees another's machine, and the team owner doesn't see
personal machines. All three machines are named after the host (`lightning`), so the organization
shown beside each name is what tells them apart.

## Not walked

- Consent, the code exchange, and MCP tool calls after machine selection. The connector E2E suite
  covers these (`npm run test:e2e:hub:connector`, 9/9 on 2026-12-09).
- Offboarding (removing a member) and revoking a daemon on the Daemons page.
- Email delivery (`RESEND_*`) and Google or GitHub sign-in.
