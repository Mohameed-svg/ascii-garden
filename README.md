# ASCII Garden

**Focus a little. Grow something beautiful.**

ASCII Garden is a browser-based focus garden. Focus sessions and completed tasks earn growth points for one of three trees. The app saves the garden, session and task history, and onboarding state in the current browser with LocalStorage.

This beta has no accounts or backend, sends no analytics to third parties, and has no external runtime dependencies or cross-device synchronization. LocalStorage is specific to the browser and device and can be cleared by browser settings.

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
| `tasks.js` | Task reward rules, validation, completion protection, and additive profile task migration. |
| `insights.js` | Pure, local calculations for focus history, activity patterns, comparisons, task rewards, and tree summaries. |
| `focus-sounds.js` | Optional Web Audio ambience player with original, procedural sound loops and separate sound preferences. |
| `tests/insights.test.js` | Automated analytics checks using simulated session records. |
| `tests/tasks.test.js` | Automated task, reward, archive, and profile preservation checks using simulated data. |
| `tests/focus-sounds.test.js` | Audio runtime lifecycle checks using a simulated Web Audio context. |
| `preview-ancient-oak.html` | Standalone gallery of the five Ancient Oak binary growth stages. |
| `favicon.svg` | Small terminal-inspired browser icon. |
| `sitemap.xml` | Canonical homepage URL for search crawlers. |
| `robots.txt` | Allows crawling and advertises the sitemap. |
| `google*.html` | Existing Google Search Console ownership verification file; keep its exact name and content. |
| `.gitignore` | Excludes local secrets, machine settings, and temporary files from Git. |

## Run locally

Serve the project root over HTTP with Python 3:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. The optional art gallery is at <http://localhost:8000/preview-ancient-oak.html>.

## Test

Run the automated Insights calculations and check JavaScript syntax:

```sh
node --test tests/insights.test.js
node --test tests/tasks.test.js
node --test tests/focus-sounds.test.js
node --check insights.js
node --check tasks.js
node --check main.js
node --check focus-sounds.js
```

With the HTTP server running, manually check these flows in a browser:

1. Visit `/` and confirm the page, styles, binary tree, and onboarding appear.
2. Advance, go back, or skip the tutorial; reload and confirm it does not reappear after completion.
3. Use Garden, Focus, Tasks, Library, and Insights navigation; select each tree and confirm the main artwork changes.
4. Start a focus session, pause it, wait, resume it, and finish it. Confirm paused time is excluded and the session summary appears.
5. Reload and confirm tree progress, statistics, and history remain in this browser.
6. Start a session and reload while it is active; confirm the timer restores from timestamps.
7. Add a Quick Task, edit it, then complete it. Confirm its tree gains 2 points exactly once and the completed task remains in the Completed filter.
8. Archive a completed task, reload, and confirm its reward stays in the tree totals and Insights while the task remains hidden from the active list.
9. Open `/main.html` and confirm it redirects to the canonical application.

The analytics and task tests use Node.js's built-in test runner and never read or modify browser LocalStorage. Browser interface checks remain manual.

## Focus Sounds

Focus Sounds offers Lo-fi Garden, Rainy Window, and Forest Ambience. The sound loops are generated locally with the Web Audio API; the beta does not download or embed music or ambience files. Playback starts only after the user presses Play. Volume, selected environment, and the audio preference are stored separately from garden progress, and a page reload never resumes audio automatically.

## Insights

The Insights section calculates time-range totals, session counts, daily or monthly focus charts, activity shares, time patterns, period comparisons, and a weekly report from completed sessions saved in this browser. Active and paused sessions are not included. Cumulative tree cards use the existing per-tree totals and are kept separate from history-based totals, so the same focus time is not added twice. No analytics data is sent to a remote service.

## Tasks and rewards

Tasks are stored in the existing `ascii-garden.profile.v1` LocalStorage profile as task records. Quick, Standard, and Complex tasks award 2, 5, and 10 points on completion. A reward is recorded on the task and applied to its saved tree once; archiving hides a completed task from the list without removing the record. Profile data version 3 adds the `tasks` array while preserving the existing version 2 trees, focus totals, sessions, and onboarding data.

Insights keeps focus time and focus points separate from task completions and task points. Total tree growth is displayed as a cumulative total from the saved per-tree balances; task rewards never increase focus time or completed focus-session counts.

## Publish on Netlify

This is a static site with no build step. Publish the project root, the directory containing `index.html`:

- **Build command:** leave blank
- **Publish directory:** `.`
- **Entry point:** `index.html`

Keep the project files at the published root so the relative CSS, JavaScript, favicon, sitemap, robots file, and existing Search Console verification file resolve correctly. `main.html` redirects older links to the site root.

## Search engine discovery

The canonical public URL is <https://ascii-garden.netlify.app/>. `index.html` declares this canonical URL and matching Open Graph URL. `sitemap.xml` contains only that public homepage; it deliberately omits the legacy redirect, the Ancient Oak art preview, and internal assets. `robots.txt` allows crawling and advertises the sitemap.

To submit the site to Google Search Console:

1. Add the URL-prefix property `https://ascii-garden.netlify.app/`.
2. Choose HTML file verification. The project root already contains the verification file; keep its exact filename and contents at the published root, deploy it, and then complete verification in Search Console.
3. Open the Sitemaps report for that property and submit `sitemap.xml`.
4. Use URL Inspection to check the homepage after deployment. Sitemap submission helps discovery but does not guarantee crawling or indexing.

Google documentation: [verify site ownership](https://support.google.com/webmasters/answer/9008080) and [submit a sitemap](https://support.google.com/webmasters/answer/7451001).

Before publishing, make sure the files being committed do not include a local `.env`, credentials, or private browser data. The current application data is stored only in each visitor’s browser and is not sent to the site.
