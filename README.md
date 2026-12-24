# family-ledger

Personal project to help track family expenses.

A small web app that runs on your own computer. Log expenses in EUR and see totals by category, subcategory, person or month for any date range.

## Run

Needs Node 22.18 or newer, and pnpm.

```sh
pnpm install
cp config.example.json config.json   # "copy" in the Windows Command Prompt; then edit the family members
pnpm start                           # http://localhost:3000
```

Restart after changing `config.json`. Removing a family member from it leaves existing expenses untouched.

Click **Edit categories** in the app to add, rename or delete categories and subcategories. Renaming also updates the expenses that use the name. Deleting leaves them untouched. A new ledger starts with a basic list of categories.

There is no login. The app only accepts connections from the computer it runs on.

## Data

Everything is in one SQLite file. By default that is `data/ledger.db` in this folder. To keep it elsewhere, such as in a folder that is backed up to the cloud, add its full path to `config.json`:

```json
{
  "database": "C:/Users/you/OneDrive/Ledger/ledger.db",
  "members": ["Ann", "Bob"]
}
```

- Use forward slashes, on Windows too. A single backslash has a special meaning in JSON.
- The folder must already exist. The file is created on the first start.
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
