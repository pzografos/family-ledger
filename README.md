# family-ledger

Personal project to help track family expenses.

A small web app that runs on your own computer. Log expenses in EUR and see totals by category, subcategory, person or month for any date range.

## Run

Needs Node 22.18 or newer, and pnpm.

```sh
pnpm install
pnpm start   # http://localhost:3000
```

The first time, the app asks you to create a user. Click **Edit users** to add the rest of the family, rename or delete users, and change passwords. The "Paid by" list shows these users. Renaming a user also updates the expenses they paid. Deleting one leaves them untouched.

Click **Edit categories** in the app to add, rename or delete categories and subcategories. Renaming also updates the expenses that use the name. Deleting leaves them untouched. A new ledger starts with a basic list of categories.

The login is basic: every user can see and change everything, including other users' passwords. The app only accepts connections from the computer it runs on. Restarting it logs everyone out.

## Data

Everything is in one SQLite file. By default that is `data/ledger.db` in this folder. To keep it elsewhere, such as in a folder that is backed up to the cloud, create a `config.json` in this folder with its full path:

```json
{
  "database": "C:/Users/you/OneDrive/Ledger/ledger.db"
}
```

- Use forward slashes, on Windows too. A single backslash has a special meaning in JSON.
- The folder must already exist. The file is created on the first start.
- Restart the app after changing `config.json`.
- The app prints the path it uses when it starts.
- To move existing data, stop the app, move the file, then change the path.
- In a synced folder, keep the file available offline, and only run the app on one computer at a time. Otherwise the sync can create conflicting copies.

Neither the data nor `config.json` is committed to git.

The environment variables `LEDGER_DB` (full path) and `PORT` override the database path and the port.

## Develop

```sh
pnpm dev         # http://localhost:5173, reloads on changes
pnpm test
pnpm typecheck
```
