# Team setup

How a team shares one fork Hub. Each person connects their own laptop and always-on machines, and
links chat apps such as ChatGPT or claude.ai to them through the
[Paseo Agent Connector](paseo-connector.md), without being able to reach anyone else's machines.

## How isolation works

Hub isolates by organization. A daemon belongs to exactly one organization, and only that
organization's owners and admins can approve a CLI login for it, enroll machines into it, or link a
connector to its machines. Members can only view.

So every teammate gets two things:

- **A personal organization** that they own. Their own machines go here, and only they can reach them.
- **Membership in the team organization**, as `member`. That shows them the team's triggers and
  activity, but they can't enroll a machine there or drive the team's machines.

Shared always-on machines that run team triggers belong in the team organization. There, only the
team's owners and admins can link a connector to them.

## Operator: once per Hub

1. Deploy the fork image (`ghcr.io/zgenergy/hub`, see the [README](../README.md#run-with-docker-compose))
   with these values in `.env`:

   ```dotenv
   PASEO_HUB_APP_URL=https://hub.example.com
   PASEO_REGISTRATION_MODE=invite_only
   PASEO_ORGANIZATION_CREATION=open
   PASEO_HUB_PASEO_CONNECTOR=enabled
   # The client-IP header your proxy sets and callers cannot forge, e.g. fly-client-ip on Fly.
   PASEO_HUB_TRUSTED_CLIENT_IP_HEADER=
   ```

   `PASEO_ORGANIZATION_CREATION=open` lets invited teammates create their personal organization.
   With `invite_only`, nobody can sign up without an invitation.

2. Sign in with the bootstrap account and replace its temporary password. The bootstrap
   organization is the team organization.

## Admin: once per teammate

1. In the team organization, open **Settings → Team** and invite the teammate's email as
   **Member**. Never invite as Admin: an admin can enroll machines into the team organization and
   link a connector to every machine in it.
2. Without email delivery (`RESEND_API_KEY`), copy the invitation link and send it yourself.
   Invitations expire after 48 hours.

## Teammate: self-serve

1. Open the invitation link and create your account. The email field is fixed to the invited
   address.
2. Create your personal organization: open the **Organization** switcher in the sidebar and choose
   **New organization**. You own it, and it becomes your active organization.
3. On each machine you want to connect, with your personal organization active in the browser:

   ```sh
   paseo hub login https://hub.example.com
   ```

   Approve the login in the browser. It applies to your active organization, so check the switcher
   first. From a team organization where you are a member, Hub refuses with "Switch to an
   organization where you are an owner or admin".

   ```sh
   paseo hub connect https://hub.example.com --permission hub.execute
   paseo hub status
   ```

   `status` should show `connected` and `hub.execute` under PERMISSIONS. `hub.execute` is your
   machine's consent for this Hub to run agents on it, and `connect` doesn't grant it by default.
   Without it the machine is listed but can't take triggers or connector links. To add it later,
   run `paseo hub permissions grant hub.execute`; `paseo hub permissions revoke hub.execute` takes
   it back.

4. Link a chat app: add `https://hub.example.com/mcp/paseo` as a custom MCP connector with OAuth,
   sign in to Hub when asked, then pick the machine and a working directory. The machine list shows
   only machines in organizations you own or administer, each named after its hostname with its
   organization beside it. Manage links at `/oauth/connections`.

## Shared always-on machines

An owner or admin of the team organization runs `paseo hub login` with the team organization
active, then `paseo hub connect <origin> --permission hub.execute` on the machine. Team triggers can dispatch to it, and team
owners and admins can link a connector to it.

## Offboarding

- Remove the person from the team organization under **Settings → Team**. That revokes their CLI
  logins for the team organization and their sessions there.
- Their personal organization, account and machines remain. They are theirs to remove; the
  operator console can view organizations but not revoke their daemons.
- Team-organization machines they enrolled as an admin stay active until an admin revokes them on
  the **Daemons** page.

## Known gaps

- Each GitHub installation, Slack workspace, Linear workspace and Discord server connects to one
  organization. Team integrations therefore can't dispatch to personal machines.
- A trigger's model has to be in the target machine's own provider catalog, which depends on that
  machine's provider CLI version and login.
- The connector's tools only reach agents started through the link, but the agents it starts can do
  whatever agents on that machine can. On a machine you also use yourself, they can see and steer your
  other agents once the daemon injects Paseo's agent tools, as Paseo 0.20.3 does by default.
  Connect chat apps through a separate daemon home with those tools off. See
  [What started agents can reach](paseo-connector.md#what-started-agents-can-reach).
