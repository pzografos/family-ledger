# Family Ledger

A small desktop web app for logging one family's expenses. Setup and usage are in README.md.

Family members log in and record expenses with a category, subcategory, payer and payment method. A summary totals any date range by category, subcategory, person or month. Categories and users are edited on their own pages in the app.

Keep it really basic: log expenses, plus one or two flexible summaries. Refactor when a need shows up, not before.

## Commands

- `pnpm start`: build the client and run the app
- `pnpm dev`: run with reloading
- `pnpm test` and `pnpm typecheck`: run both before committing

## Data

- Amounts are whole euro cents everywhere except input and display. Convert with `src/shared/money.ts`.
- Categories, subcategories and user names are stored as text on each expense, not as references, so expenses survive any change to those lists.
- Categories and subcategories are edited in the app. Renaming one updates the expenses that use it; deleting one doesn't touch them.
- A subcategory is required when the category has any. Expenses logged before that may stay without one.
- Users are edited in the app and fill the "Paid by" list. Renaming and deleting them works as for categories.
- `config.json` is optional and only holds the database path.
- There are no migrations for existing tables; a database from before subcategories is refused at startup. A new table can be added with `CREATE TABLE IF NOT EXISTS`, as `users` is, so existing ledgers get it when opened. Before changing the schema, ask what should happen to existing expenses.
- The real database lives outside the project, in a folder backed up to the cloud. Never commit it or `config.json`. Tests must not touch it.
- A missing database folder is an error on purpose: creating it could hide a typo behind a new, empty ledger.

## Security

The login is deliberately basic: all users have the same rights, sessions are kept in memory, and there is no limit on login attempts. That is only safe because the server listens on 127.0.0.1 and rejects other host names. Don't loosen either without a stronger login.

Every `/api/` route needs a login, including new ones, through one hook in `src/server/app.ts`. The exceptions are `/api/session` and creating the first user. You can't delete yourself, so there is always someone who can log in.

Passwords are stored hashed, because the database is synced to the cloud.

## Environment

- The app is developed on Linux (WSL) but used on Windows, so code and scripts must work on both.
- Node runs the server's TypeScript directly. Relative imports need their `.ts` extension, and syntax that generates code, such as enums and parameter properties, isn't allowed.
- better-sqlite3 ships prebuilt binaries, so its build step is skipped on purpose in `package.json`.
