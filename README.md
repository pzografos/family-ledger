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

## Run as a Windows service

This starts the app with the computer, before anyone logs in, at http://localhost:3080.

1. Install Git and Node 22.18 or newer, for all users.
2. In PowerShell **as administrator**:

   ```powershell
   npm.cmd install -g pnpm
   git clone https://github.com/pzografos/family-ledger.git C:\FamilyLedger
   cd C:\FamilyLedger
   ```

   Keep the app outside `C:\Users`, where the service can't read it.
3. Create `config.json` with the database path, as described under [Data](#data). Give the database a folder of its own, because the service gets write access to that whole folder. In OneDrive, mark the folder **Always keep on this device**.
4. Build, install and start the service:

   ```powershell
   powershell -ExecutionPolicy Bypass -File windows\deploy.ps1
   ```

   The script downloads [WinSW](https://github.com/winsw/winsw), which runs the app as a service.

To update, run `git pull` and then step 4 again, as administrator. Also do this after changing the database path.

The service is called **Family Ledger** in the Windows Services app, where you can stop and start it. Its settings, including the port, are in `windows/family-ledger.xml`, and its logs are in `windows/logs`.

### Shortcuts for the family

When everyone shares one Windows user but has their own Chrome profile, give each person a desktop icon. In each profile:

1. Open http://localhost:3080.
2. In the ⋮ menu, choose **Cast, save and share → Install page as app**. The wording varies by Chrome version.
3. Name it after the person, such as "Ledger - Anna". If no icon appears on the desktop, open `chrome://apps`, right-click the app and choose **Create shortcuts**.

Each icon opens the app in its own window and in the right profile, with its own login.

To make a shortcut by hand, use this as its target:

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --profile-directory="Profile 1" --app=http://localhost:3080
```

The profile's folder name is the last part of **Profile Path** on `chrome://version`, such as `Default` or `Profile 1`.

### Remove the service

This keeps the data:

```powershell
Stop-Service family-ledger
windows\family-ledger.exe uninstall
```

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
