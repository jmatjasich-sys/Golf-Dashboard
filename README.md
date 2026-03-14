# Golf Dashboard

Local Electron app for tracking golf rounds, calculating USGA-style handicap, and measuring membership ROI.

## Run

Install dependencies and start the app:

```powershell
npm install
npm start
```

Run as a static website (PWA + API) from this folder:

```powershell
npm install
npm run web
```

Then open `http://localhost:4000` in your browser.

## Deploy to GitHub Pages

1. Push your repo to GitHub (e.g. `origin/main`).
2. Ensure `gh-pages` workflow file is in `.github/workflows/gh-pages.yml`.
3. On each push to `main`, GitHub Actions deploys the static site to `gh-pages` branch.
4. Configure GitHub Pages in repository settings:
   - Source: `gh-pages` branch
   - Folder: `/` (root)
5. Browse at `https://<your-username>.github.io/<your-repo-name>/`.

> Note: the remote API path (`/api/rounds`) is only available when running `npm run web` locally (server.js). On GitHub Pages, use local mode or configure a separate hosted backend and use the `remote` sync mode URL.

### Package for Windows

```powershell
npm run dist
```

### Remote sync mode

Run remote API server:

```powershell
npm install
npm run server
```

Then run app in remote mode (Web/PWA/Electron):

```powershell
npm start
```

Switch to `Remote` in the sync controls and set URL to `http://localhost:4000/api/rounds`.

Data is now synced with `remoteRounds.json` and shared across devices using the same endpoint.

Data remains local in `local` mode (Electron file or localStorage) for offline guard.

## Features

- Round CRUD (Add/Delete) with table
- USGA-style handicap calculator (latest 20 rounds, best 8)
- Deer Run membership ROI: value, net, progress, break-even
- Handicap trend chart
- Rounds-per-month chart
- Score distribution chart
- CSV export
- Round edit directly from history
- Course presets with auto-rating/slope fill
- iOS PWA installable (home screen) with service worker cache
- Pull-to-refresh mobile gesture
- Offline status indicator and cached fallback
- App version indicator in footer (v0.1.0)

## PWA update and cache guide

1. Open your PWA on mobile.
2. Tap **Update PWA** inside the app.
3. This triggers a service worker check and reload.
4. If version still seems old, clear browser/PWA data or uninstall/reinstall the PWA.
5. For pure dev refresh, open browser DevTools > Application > Service Workers > **Unregister** then refresh.

## Versioning

- Current app version (in code and UI): `0.1.0`
- Increment `APP_VERSION` in `renderer.js` for future releases.

