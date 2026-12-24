# family-ledger

Personal project to help track family expenses.

A small web app that runs on your own computer. Log expenses in EUR and see totals by category, person or month for any date range.

## Run

Needs Node 22.18 or newer, and pnpm.

```sh
pnpm install
cp config.example.json config.json   # then edit the categories and family members
pnpm start                           # http://localhost:3000
```

Restart after changing `config.json`. Removing a name from it leaves existing expenses untouched.

There is no login. The app only accepts connections from the computer it runs on.

## Data

Everything is in one SQLite file, `data/ledger.db`. To back it up, stop the app and copy the file. Neither the data nor `config.json` is committed to git.

Set `PORT` or `LEDGER_DB` to change the port or the database path.

## Develop

```sh
pnpm dev         # http://localhost:5173, reloads on changes
pnpm test
pnpm typecheck
```
