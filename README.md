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

## Configure Supabase and Netlify

1. Apply any pending [database migrations](supabase/migrations/) in order. The editable categories migration preserves existing transaction and planner assignments. In Supabase Auth, enable email/password, disable public registration and anonymous sign-ins, and set the minimum password length to 12. The project owner sends invitations from Supabase Auth.
2. Connect the repository to Netlify. The checked-in [netlify.toml](netlify.toml) sets the build command, output directory, and callback route. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Netlify's build environment. For local development against the same services, copy [.env.example](.env.example) to `.env.local` and fill in those two public client values. Privileged database and service credentials belong in Supabase administration. [Netlify Vite deployment](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/) · [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
3. Set the Supabase Auth Site URL to the deployed Netlify origin. Allow that origin's `/auth/confirm` URL. Add `http://127.0.0.1:5173/auth/confirm` while testing against the project locally. Install the [invitation template](supabase/templates/invite.html) and [recovery template](supabase/templates/recovery.html) in Supabase Auth. An explicit button in TorJot consumes the one-time token, so opening the page alone leaves it available for the recipient. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
4. Configure custom SMTP for invite and recovery emails to users outside the Supabase project team. Then verify invitation acceptance, sign-in, password reset, cross-account isolation, card payment, and CSV download against the deployed site. [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp)

`npm run build` creates the deployable `dist/` directory.
