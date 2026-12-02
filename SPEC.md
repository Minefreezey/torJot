# TorJot expense and income tracker

## Scope

TorJot is a mobile-first web application for planning monthly expenses, recording actual expenses and income, comparing spending and earnings over time, and exporting transaction records as CSV. This specification defines the first release.

## Confirmed release decisions

- Access is invite-only. Each account has one private ledger that the user can access from any device by signing in. Shared ledgers are outside the initial release.
- All transactions, reports, and CSV exports use Thai baht (THB).
- Each account starts with its own preset expense and income categories, including an `Other` option for each type. The account owner can manage these categories and add new ones.
- Netlify hosts the web app. Supabase Postgres stores transactions, and Supabase Auth manages sign-in.

## Assumptions

- The app owner manages email invitations in Supabase. Invited users set a password and can reset it by email. The first release does not include an invitation management screen in TorJot.
- Reading and saving transactions requires an internet connection. CSV export provides a portable copy. Offline entry, CSV import, and in-app restore are outside the initial release.
- Expenses and income use the same date → type → category → amount → note flow. The note is optional. The transaction date defaults to today in the device's local timezone, and the calendar accepts today and earlier dates. Calendar months and years use the recorded transaction date, so travel or timezone changes leave historical reports intact.
- Bank imports, automatic recurring entries, and spending limits are outside the initial release.
- CSV export includes all transactions by default. The export dialog accepts an inclusive From and To range. Either date can be left blank, and users can choose whether to apply the current type and category filters.
- Category names can be changed after creation. The income or expense type is set at creation. Names must be unique within an account and type, ignoring case. Renaming a category updates its name in historical views, planner folders, and future exports. Deleting a category in use requires moving its transactions and planned cards to a category of the same type.
- The Transactions tab opens to the current calendar month. Monthly and daily totals use the recorded transaction dates and the rows matching the current type and category filters. Each summary shows income, expenses, and net cash flow.

### Monthly planner assumptions

- Each account has one expense board per calendar month. The board opens to the current month and can be switched to past or future months. Cards stay in their assigned month. The first release has no automatic rollover or copying between months.
- Each expense category appears as a collapsible folder. A card belongs to one folder and represents one expected expense. Users can move and reorder pending cards.
- Each card has a required title and positive estimated amount in THB, plus an optional note and expected date. If supplied, the expected date falls within the selected month.
- The **Mark as paid** checkbox records one actual expense using the card's amount and category. The payment date defaults to today in the device's local timezone. The expected date is for planning. The user can choose a different payment date on the card before ticking it or edit the date in expense history afterward. The payment date can fall in a different month from the plan.
- A recorded card stays on its original board as a reference and contributes its estimate to the planned total. Actual charts, history, and CSV export use the linked expense and its actual transaction date. A separate planner export is outside the initial release.

## Business requirements

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| BR-01 | Record an expense or income entry. | The date appears first and defaults to today. Selecting a day in the calendar sets the date and closes it. The user then chooses Expense or Income, selects a category, enters a positive amount, and can add a note. Category options are visible when the form opens. Choosing a category collapses the list and focuses the amount field, selecting any existing amount and requesting the mobile decimal keypad. Pressing the selected category reopens the list. Switching between income and expense clears the previous selection. A successful save creates one entry. The app rejects missing required fields and amounts that are zero, negative, or more precise than the ledger currency allows. |
| BR-02 | Review and correct transaction history. | The user selects a calendar month and can filter by type and category. Transactions are grouped by recorded date, newest day first. Each day shows total income, expenses, and net cash flow for the displayed entries. The user can edit any field and delete an entry after confirmation. Edits and deletions are reflected in reports and subsequent exports. |
| BR-03 | Show totals for a selected period. | The dashboard shows total income, total expenses, and net cash flow for the selected period. The Transactions tab shows the same totals for the entries matching its selected month and filters. Net cash flow equals income minus expenses. The dashboard defaults to the current calendar month and lets the user select earlier months or years. An empty period shows zero totals and a clear empty state. |
| BR-04 | Compare totals across categories, months, and years. | A category chart compares categories for the selected period, with a way to switch between expense and income categories. A monthly chart compares income and expenses for each month of the selected year, including zero-activity months. A yearly chart compares income and expenses for each calendar year from the first recorded year through the current year, including any intervening years with zero activity. Chart values reconcile with the underlying transactions. |
| BR-05 | Export transactions as CSV. | The Export CSV dialog provides optional From and To date inputs and a shortcut to fill the selected month. Users can include the current type and category filters. Each exported transaction occupies one CSV record with a header row and the columns `date`, `type`, `amount`, `currency`, `category`, and `note`. Dates use `YYYY-MM-DD`. Amounts are positive decimal values with no thousands separators, and `type` identifies expense or income. The app indicates when there are no rows to export. |
| BR-06 | Accept an invitation and sign in to a private ledger. | The owner can invite a user by email. The recipient can accept the invitation, set a password, sign in, sign out, and request a password reset by email. Public registration is disabled in Supabase Auth. After signing in with the same account on another device, the user sees the same saved ledger. Signing out clears ledger data from the current view. |
| BR-07 | Create and review a monthly expense plan. | The user can select a month, open or collapse its category folders, and add, edit, or delete pending expense cards in a folder. Each folder shows its planned total and the board shows the total across folders. Totals update after a successful change and remain available for past months. |
| BR-08 | Organize planned expenses with drag and drop. | The user can drag a pending card within its folder to reorder it or drop it into another folder to change its category, including an empty folder. The new order and category persist after reload. Dropping outside a valid target leaves the card in its original position. |
| BR-09 | Tick a planned card to record a payment. | Ticking **Mark as paid** saves one linked expense directly to expense history in one action. The history entry uses the card's amount, category, and title plus any optional note. It uses today's date by default or the payment date chosen on the card. After saving, the card shows Paid and keeps its original estimate. The user can edit the payment date and other expense details in history. Deleting the linked expense returns the card to Pending. |
| BR-10 | Manage categories. | The user can create, list, rename, and delete income and expense categories. The app shows editable starter categories and prevents duplicate names within each type. Deleting a category requires confirmation. An in-use category is deleted only after all its ledger records move to a selected replacement of the same type. |

## Non-business requirements

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| NBR-01 | Mobile-first and responsive layout | Transaction entry, history, charts, and export are usable at viewport widths from 320 to 1440 CSS pixels without page-level horizontal scrolling. Primary controls are touch-friendly, and the amount field requests a decimal keyboard on compatible phones. |
| NBR-02 | Accessible interactions and charts | The Transactions category filter uses a native dropdown. Other selection lists use visible single-choice controls with native radio semantics. Form controls have accessible labels, errors identify the affected fields, focus is visible, and the main flows work by keyboard. Charts distinguish series with labels as well as color and provide an accessible text or table view of the underlying values. |
| NBR-03 | Reliable persistence and exact totals | Supabase is the source of truth. The app confirms a change when Supabase confirms it, and keeps unsaved form input available when a write fails. Retrying a create after an interrupted response cannot create a duplicate entry. Monetary calculations use integer minor units or equivalent exact decimal arithmetic. Transaction dates are stored as calendar dates. |
| NBR-04 | Privacy and account isolation | Supabase Row Level Security limits reads, inserts, updates, and deletes of transactions and planner records to the authenticated owner. Verify that signed-out requests and requests from a second account cannot access or change those records, including linking a card to another account's expense. The browser uses the publishable key. Privileged credentials stay out of the browser bundle and repository. Analytics and application logs exclude transaction and planner values and notes. |
| NBR-05 | CSV compatibility | CSV uses UTF-8 and correctly escapes commas, double quotes, and line breaks. Free-text values that spreadsheet apps could interpret as formulas are exported as text. Test with a multiline note, non-Latin characters, and a note beginning with `=`. |
| NBR-06 | Browser coverage | Verify saving, editing, chart navigation, and CSV download in Safari on iOS, Chrome on Android, and at least one desktop browser. |
| NBR-07 | Reproducible deployment | Version the Netlify build configuration and Supabase schema migrations, including access policies. Serve the production site over HTTPS. Configure Supabase Auth with public registration disabled and the deployed invitation and recovery redirect URLs. Verify an invited user can activate an account and an uninvited visitor cannot register through the app or Auth API. Verify sign-in, password recovery, ledger persistence, and CSV download against the deployed build. |
| NBR-08 | Accessible touch and keyboard card movement | Cards have a touch-friendly drag handle, and the rest of the card permits normal page scrolling. The board identifies valid destinations during a drag. A **Move** action lets users choose a folder and position with taps or a keyboard. Verify both methods on iOS Safari and Android Chrome, with keyboard movement also verified on desktop. |
| NBR-09 | Consistent planner updates | A failed move leaves the last saved position intact and gives the user a way to retry. The expense and its link save together, and the card shows Paid only after confirmation. A repeated tick or retry after an interrupted request cannot create a second expense. If saving fails, the user sees an error and can retry. |

## Deployment design

- Deploy the frontend build to Netlify. Configure the Supabase project URL and publishable key as build variables. If the app uses client-side routes, configure a Netlify rewrite so that opening a route directly or refreshing it works. [Netlify build variables](https://docs.netlify.com/build/configure-builds/environment-variables/) · [Netlify SPA routing](https://docs.netlify.com/build/configure-builds/javascript-spas/)
- Use Supabase Auth and Postgres for the first release. The browser uses the Supabase Data API under database access policies, so the current scope can run without a separate application server. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys) · [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
