# ASCII Garden

**Focus a little. Grow something beautiful.**

ASCII Garden is a browser-based focus garden. Focus sessions earn growth points for one of three trees, and the app saves the garden, session history, and onboarding state in the current browser with LocalStorage.

This beta has no accounts, backend, analytics, external runtime dependencies, or cross-device synchronization. LocalStorage is specific to the browser and device and can be cleared by browser settings.

## Technologies

- HTML5
- CSS3
- Vanilla JavaScript
- Browser LocalStorage

There is no package installation or build step.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Canonical application entry point for local and hosted use. |
| `main.html` | Compatibility redirect to `index.html` for existing links. |
| `style.css` | Application layout, visual styles, and responsive rules. |
| `main.js` | Binary tree art, tree library, timer, growth, onboarding, history, and LocalStorage. |
| `preview-ancient-oak.html` | Standalone gallery of the five Ancient Oak binary growth stages. |
| `favicon.svg` | Small terminal-inspired browser icon. |
| `.gitignore` | Excludes local secrets, machine settings, and temporary files from Git. |

## Run locally

Serve the project root over HTTP with Python 3:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. The optional art gallery is at <http://localhost:8000/preview-ancient-oak.html>.

## Test

Check JavaScript syntax:

```sh
node --check main.js
```

With the HTTP server running, manually check these flows in a browser:

1. Visit `/` and confirm the page, styles, binary tree, and onboarding appear.
2. Advance, go back, or skip the tutorial; reload and confirm it does not reappear after completion.
3. Use Garden, Focus, and Library navigation; select each tree and confirm the main artwork changes.
4. Start a focus session, pause it, wait, resume it, and finish it. Confirm paused time is excluded and the session summary appears.
5. Reload and confirm tree progress, statistics, and history remain in this browser.
6. Start a session and reload while it is active; confirm the timer restores from timestamps.
7. Open `/main.html` and confirm it redirects to the canonical application.

This repository does not include a test framework or automated browser suite.

## Publish on Cloudflare Pages

Connect the repository to Cloudflare Pages and use these build settings:

- **Framework preset:** None
- **Build command:** leave blank (there is no build step)
- **Build output directory:** `.` (the project root)
- **Root directory:** the directory containing `index.html`

Cloudflare Pages serves `index.html` from the root automatically. Do not set a functions directory or add backend bindings for this static beta. Deploy the files in this directory as-is; `main.html` remains available as a redirect for older links.

Before publishing, make sure the files being committed do not include a local `.env`, credentials, or private browser data. The current application data is stored only in each visitor’s browser and is not sent to the site.
