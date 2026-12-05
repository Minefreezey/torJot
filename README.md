# TorJot

TorJot is a mobile-first personal ledger in Thai baht. It records expenses and income, shows cash flow and category breakdowns, exports CSV, and provides a monthly expense board with draggable cards. Ticking a card records the payment in transaction history. See [SPEC.md](SPEC.md) for the full requirements.

## Test locally

Use Node.js 22.12 or later and run these commands from the repository root. In Windows PowerShell, use `npm.cmd` and `npx.cmd` if script execution blocks `npm` or `npx`.

### Frontend demo

Start here to try the screens and planner with sample data. Leave `.env.local` unset for this mode.

```sh
npm ci
npm run dev -- --port 5173 --strictPort
```

Open [TorJot at `127.0.0.1:5173`](http://127.0.0.1:5173/). The sample workspace starts on the previous calendar month. Changes stay in that browser. Use the browser's responsive design mode to try the planner on a narrow viewport.

### Full stack with Supabase

1. Run `npm ci` if you skipped the demo. Start Docker Desktop and wait for `docker info` to show a running server. If the demo server is running, stop it with `Ctrl+C`. From the repository root run `npx supabase start`. The first run downloads the service images and applies the checked-in database migration. The included Supabase configuration sets up invite-only Auth and the local email templates. [Supabase CLI setup](https://supabase.com/docs/guides/local-development/cli/getting-started)
2. Copy `.env.example` to `.env.local`. Set the URL and **Publishable** key from `npx supabase status`. If the CLI calls the browser key **anon**, use that value. The URL is normally `http://127.0.0.1:54321`. Keep the secret and service-role keys out of `.env.local`.

   ```dotenv
   VITE_SUPABASE_URL=http://127.0.0.1:54321
   VITE_SUPABASE_PUBLISHABLE_KEY=your-local-publishable-key
   ```

3. Run `npm run dev -- --port 5173 --strictPort` and open the app at `http://127.0.0.1:5173`. Use `127.0.0.1` consistently so the app and email callback share the same origin. The app should show **Sign in**.
4. Open local Supabase Studio, normally `http://127.0.0.1:54323`. Under **Authentication → Users**, send an invitation to a test address such as `torjot-test@example.com`. Open Mailpit, normally `http://127.0.0.1:54324`, and follow the invitation link. In TorJot, select **Accept invitation** and set a password of at least 12 characters. Mailpit also receives password reset messages. [Supabase invitations](https://supabase.com/docs/guides/auth/users#inviting-users) · [Local Auth testing](https://supabase.com/docs/guides/auth/testing-auth-flows)

If your local stack was already running, use `npx supabase migration up` to apply pending migrations and retain your test data. [Supabase migration commands](https://supabase.com/docs/reference/cli/introduction#supabase-migration-up)

#### Local test checklist

- Add a **930 THB Electricity** card, drag it to another folder and back, and reload to confirm the card and its position persist.
- Tick **Mark as paid** and confirm that exactly one matching expense appears in history. Confirm it defaults to today, then change the date in history. To test a different date before recording, use the pending card's **Change payment date** option.
- Move the paid card to another category and verify the linked expense changes category in **Transactions**. Delete the card directly from the board and verify the linked expense stays in history.
- Add an income entry, check the category, monthly, and yearly charts, and select a month in **Transactions**. Check its income, expenses, and net cash flow. Open **Export CSV** and select a date range that includes the electricity expense. The CSV should include it with the edited date.
- Confirm that transactions on the same date are grouped and that their daily totals follow the selected filters. In **Categories**, add an expense category, rename it, assign a card to it, then delete it with a same-type replacement. The card should remain in the planner under the replacement.
- Sign out and request a password reset. Complete it from Mailpit and sign in again. Invite a second test account and check that its planner and history are empty.

#### Preview the production build locally

With Supabase still running and `.env.local` filled in, run `npm run build`, then `npm run preview -- --port 4173 --strictPort`. Open `http://127.0.0.1:4173` and sign in with the local account you activated on port 5173. An unconfigured build displays a setup screen.

Stop Vite with `Ctrl+C` and stop Supabase with `npx supabase stop`. To deliberately start over, run `npx supabase db reset --local` while the stack is running. This erases the local test accounts and transactions and reapplies the migration. [Supabase local workflow](https://supabase.com/docs/guides/local-development/cli-workflows)

## Application and database

- Vite serves the JavaScript frontend. The frontend calculates summaries from paginated ledger data and builds the CSV in the browser.
- Supabase Auth provides invite-only email and password sign-in. Row Level Security restricts actual transactions and planned cards to their account owner.
- Postgres stores dates as calendar dates and amounts as integer satang. The `categories` table provides starters for each account's editable `ledger_categories`. Transactions and planned cards reference categories owned by the same account. The planner month is a field on each card, so an empty month needs no separate database row.
- The `record_planned_payment` database function creates an expense linked uniquely to its card. The `move_planned_expense` function updates a card's category and ordering together. The browser accesses these functions using the signed-in user's session.

## Deploy to Supabase and Netlify

### 1. Link the hosted Supabase project and apply migrations

In Supabase, create a project or open the existing TorJot project. In the dashboard URL `https://supabase.com/dashboard/project/YOUR_PROJECT_REF`, copy the 20 lowercase letters immediately after `/project/`. Confirm that the **Data API** is enabled and that `public` appears under **Exposed schemas**. The migrations grant access to the ledger tables and functions for signed-in users. [Find your project reference](https://supabase.com/docs/guides/local-development/database-migrations) · [Supabase API settings](https://supabase.com/docs/guides/api/securing-your-api)

Run these Supabase CLI v3 commands from the repository root. Paste your project's 20-letter reference after `--project-ref` in place of `YOUR_PROJECT_REF`. The commands below work in Windows Command Prompt.

```sh
npx supabase@3 login
npx supabase@3 link --project-ref YOUR_PROJECT_REF
npx supabase@3 migration list --remote
npx supabase@3 db push --dry-run --remote
```

If PowerShell blocks `npx`, replace the first word of each command with `npx.cmd`. The link command then starts with `npx.cmd supabase@3 link --project-ref`, followed by the same 20-letter reference.

Check that the target is the intended project and the dry run lists only the expected pending migrations. A fresh project should list `20261202000100`, `20261202000200`, and `20261203000100` in that order. If tables already exist and migration history is missing or differs, reconcile the schema and migration history before applying changes. [Supabase migration workflow](https://supabase.com/docs/guides/local-development/cli-workflows) · [CLI v3 target selection](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3)

```sh
npx supabase@3 db push --remote
npx supabase@3 migration list --remote
```

Confirm the push when prompted. The final list should show every checked-in version in both the local and remote columns.

### 2. Set up the Netlify production build

1. In Supabase, copy the **Project URL** from **Connect** and the **Publishable key** from **Settings → API Keys**. These values go into the browser bundle. Keep the database password, secret key, and service-role key in server-side administration. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
2. In Netlify, open the existing TorJot project or select **Add new project → Import an existing project → GitHub** and choose `Minefreezey/torJot`. Use `main` for the production branch and the repository root as the base directory. The checked-in [netlify.toml](netlify.toml) sets Node.js 22, `npm run build`, the `dist` publish directory, and the `/auth/*` rewrite. [Import a Netlify project](https://docs.netlify.com/manage/projects/add-new-project/) · [Netlify Vite deployment](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/)
3. In **Project configuration → Environment variables**, add both values for the **Production** deploy context. Include the **Builds** scope if scope selection is available. [Netlify environment variables](https://docs.netlify.com/build/environment-variables/get-started/)

   | Variable | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | The Supabase **Project URL**, such as `https://YOUR_PROJECT_REF.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | The same project's **Publishable key** |

4. From **Deploys**, trigger a production deploy after saving the variables. Verify that it is published from the intended `main` commit and copy the live HTTPS origin. Repeat the build and deploy whenever these variables change. If TorJot shows its setup screen, check both variables in the production build context and redeploy. [Manage Netlify deploys](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/) · [Vite build-time variables](https://vite.dev/guide/env-and-mode)

### 3. Configure invite-only Auth and email in hosted Supabase

1. Under **Authentication → Sign In / Providers**, keep email/password enabled and **Confirm Email** on. Disable **Allow new users to sign up** and **Allow anonymous sign-ins**. Set the minimum password length to **12**. [Supabase Auth settings](https://supabase.com/docs/guides/auth/general-configuration)
2. Under **Authentication → URL Configuration**, set **Site URL** to the live HTTPS origin without a trailing slash, such as `https://YOUR_SITE.netlify.app`. Add the exact origin plus `/auth/confirm` under **Redirect URLs**. If you test recovery against this hosted project from local Vite, also allow the exact local callback you use, such as `http://127.0.0.1:5173/auth/confirm`. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
3. Under **Authentication → Emails**, paste the full HTML from `invite.html` into **Invite user** and from `recovery.html` into **Reset password**. Use the subjects `You're invited to TorJot` and `Reset your TorJot password`. The invite opens the configured Site URL. Recovery opens the origin where the user requested it. Keep the templates' URL fragments so TorJot can consume the token when the user selects the confirmation button. [Invitation HTML](supabase/templates/invite.html) · [Recovery HTML](supabase/templates/recovery.html) · [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
4. Configure custom SMTP in Supabase with the provider's host, port, credentials, and verified sender. Supabase's built-in sender is limited to the project team's addresses. If the provider rewrites authentication links through click tracking, disable it for these emails. [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp)

### 4. Verify the published deployment

- Open the live HTTPS home page in a private window and check that **Sign in** appears. Open `/auth/confirm` directly in a new tab and check that it loads the app. A direct HTTP request to the callback should return `200` with HTML. [Netlify rewrites](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/)
- In **Supabase Authentication → Users**, invite a test mailbox you control. Open the delivered link, select **Accept invitation**, set a password, then sign out and sign in again. Request a reset from the published site and complete the full flow with the recovery email. If ordinary users are outside the project team, use a test mailbox outside the team to verify SMTP delivery.
- Check that the sign-in screen offers no public registration. On the same Auth project, call `signUp` with a fresh test address you control. Supabase should reject it and the address should stay absent from **Authentication → Users**. [Supabase `signUp` reference](https://supabase.com/docs/reference/javascript/auth-signup)
- With the first test account, create and reload a planner card, mark it paid, and verify that exactly one matching expense appears in **Transactions** and in the date-filtered CSV. Move the paid card and check that the expense category follows it. Delete the card and check that the transaction remains. Sign in as a second invited account and verify its ledger has none of the first account's transactions, cards, or custom categories.
