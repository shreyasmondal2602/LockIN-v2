# LockIN 2.1 · Cyberpunk Focus Studio

A local college prototype with HTML, CSS and JavaScript on the frontend, a Python backend, CSV records, and a Manifest V3 extension for website blocking.

Open **START_HERE.html** for the beginner setup guide. No third-party Python packages are required. Python 3.10 or newer and a current desktop Chrome or Edge browser are needed.


## Cyberpunk 2.1 update

- Matte black surfaces with bright cyan, pink, violet and lime accents. The Apple-style system font stack and bundled Inter are retained.
- **Live cycle** smoothly changes accent colours over an 18-second cycle. Choose **Tokyo pink**, **Ion blue** or **Voltage lime** to keep a palette. Your choice is saved in this browser.
- Colours also respond to context: cyan/blue during focus, mint on Summary, lime on Credits and violet while the mentor is open.
- More visible scene entrances, moving light layers, animated headline colours, photo movement, graph drawing, orbit rings and click ripples. Motion settles during focus. **Motion: Reduced** stops decorative motion; the operating system's reduced-motion setting is respected.
- A **Credits & milestones** page adds a balance, progress tiers, four activity milestones and daily credit history. Credits are the existing Focus Points, not a second currency: one credit per completed planned minute, capped at 120 per account day. Early-ended sessions earn none. Credits have no cash value.
- **Your next moves** shows today's goal/session progress. Quick-start controls prepare a 15-, 25- or 45-minute session.

### Update an existing v2 installation

Finish any active session and close the Python terminal. Extract the new ZIP separately, then copy its **web** folder and **server.py** into your existing **LockIN_v2** folder, replacing those files. Keep your existing **data** folder. Start the server again and refresh the browser with **Ctrl + Shift + R**. The companion extension is unchanged in this update.

Open the freshly downloaded preview to see the new design. A preview file you downloaded earlier does not update itself.

## New in this version

This release continues the original HTML/CSS/JavaScript, Python and CSV project. The extension logic is retained.

- Black interface, cyan and pink rain photography from your reference, soft neon details, and clean typography. Apple devices use their system font; Inter is bundled for other systems. No font download is needed at runtime.
- Animated screen changes, a dedicated focus scene, an interactive mentor orb, sliding day panels and a completion reflection. Use the sparkle/moon control to reduce motion; the operating system's reduced-motion preference is also respected.
- Calendar goals with dates, planned minutes, editing, completion checkmarks and deletion. Starting from a goal links the session to it.
- A cumulative line graph compares completed focus minutes with daily planned minutes, for the current week or month. Select a point with the mouse or keyboard to open that day. Future target points are plans, not predictions. Completing a task checkmark does not invent study minutes.
- A Summary page shows completed and early-ended sessions, recorded block-page visits, and the linked goal.
- A mentor uses the selected mood, goals, completed sessions and self-reported check-ins. It uses built-in guidance, not a connected generative AI service. No API key or paid service is required.
- A local-time greeting and daily original motivational note. The note selection changes daily from a finite set of 217 combinations.

## Try the design immediately

Open `PREVIEW.html` in Chrome or Edge. This is a self-contained interactive preview with explicitly labelled sample data. Try adding a calendar goal, starting it, selecting **Finish preview session**, opening Summary, and checking in with the mentor.

The preview never calls the Python server or extension, never blocks websites, and never changes your real project data. Preview changes use a separate browser-local storage key. **Reset preview** restores the sample records. A separate `LockIN_v2_Preview.html` download contains the same preview.

## Keep your v1 accounts and history

1. Finish any active session in v1, then close its Python terminal.
2. Extract this release into its own `LockIN_v2` folder.
3. Copy the whole `data` folder from your old `LockIN` folder into `LockIN_v2`. Keep the old copy as a backup.
4. Start `START_WINDOWS.bat` from the new folder. Existing accounts, passwords, sites and history are compatible. The new `goals.csv` is created automatically. Old sessions have no linked goal.
5. Use only one LockIN server and one companion extension at a time. Remove the old unpacked extension after its session has ended, then load `LockIN_v2/extension`. Reload the portal.

For a fresh installation, follow `START_HERE.html`. You can create a new local account without copying any old data.

## Start on Windows

1. Extract the entire ZIP. Do not run files inside the compressed ZIP.
2. Install Python from https://www.python.org/downloads/ if needed.
3. Double-click `START_WINDOWS.bat`. Keep its terminal window open.
4. Open http://127.0.0.1:5000 in Chrome or Edge.
5. Open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose **Load unpacked**, and select the project's `extension` folder.
6. Reload the portal in that same browser profile, create an account, and check that it says **Extension ready**.
7. From your initials menu, open **Website lists**, add a distracting domain. Start with `example.com` for a demonstration.
8. Start a one-minute session, then open that domain in another tab. LockIN should show its block page.

You can also start with `py -3 server.py` on Windows or `python3 server.py` on macOS/Linux. Port 5000 is intentionally fixed because the extension bridge trusts that local address. Run one server instance at a time.

## What works

- Separate accounts, salted PBKDF2 password hashes, HttpOnly sign-in cookies, origin checks and CSRF tokens.
- User-owned website lists and study sessions stored in CSV.
- Domain and subdomain blocking inside the browser profile running the extension. Already-open matching website tabs are redirected when the session starts or its rules change.
- Essential domain exceptions take priority over distracting domain rules.
- Flexible mode: change the lists while studying, or unlock one blocked domain for two minutes from the block page.
- Strict mode: no temporary unlock and no mid-session list edits. Users can deliberately end a session early; it is recorded as incomplete.
- A timer based on a stored deadline, so reloading the portal does not reset it. The extension keeps its rules and end time when the portal closes.
- Extension alarms remove expired restrictions and restore them after browser restarts when the session is still active. Sleeping devices may process alarms late, when they wake up.
- Distraction check-ins with optional self-reported recovery time and notes. Insights begin after three check-ins. Suggested actions use simple rules, not an AI model.
- A record of block-page visits and Flexible-mode unlocks, synchronized when the signed-in portal is available.
- An opt-in display-name leaderboard for accounts sharing this server, with one point per completed planned minute and a maximum of 120 points per day. Incomplete sessions earn no points.
- Recurring study reminders while the portal is open. Optional desktop notifications require browser permission; they are not guaranteed after a computer sleeps.

## Scope and limits for your presentation

This is a **local web portal plus browser extension**, not an Android app. It cannot enumerate or block installed phone apps, inspect private messages, or observe a WhatsApp-to-Instagram phone activity chain. Check-in reasons and recovery estimates are supplied by the user. The records are not psychological diagnoses or proof of attention.

Blocking applies to selected website navigation in the browser profile where the extension is enabled. It does not cover other browsers, other profiles, incognito windows, installed desktop/mobile apps, or every embedded request. Disabling or removing the extension bypasses it. It is a voluntary focus tool, not tamper-proof device management.

If the portal is closed, attempts and unlocks queue in the extension and sync later. The queue normally holds up to 3,000 events before asking the user to sync. Signing in as the matching account is required to import its records. If a session ends early from the popup, its cancellation syncs next time the matching account opens the portal. A temporarily shown score can therefore change when cancellation data arrives.

Every laptop's independently started server has its own CSV files and its own leaderboard. This package does not provide an online global leaderboard, shared multi-laptop hosting, password recovery, email verification, or phone push notifications.

Python's standard-library HTTP server is used to keep first setup dependency-free. It binds to `127.0.0.1` and is for local demonstration. Public deployment needs a production web framework/server, HTTPS, durable storage and a matching extension connection design. Do not publish this local server directly. Flask was considered during planning; it is not a dependency of this version.

## Where the files go

| File or folder | Purpose |
| --- | --- |
| `server.py` | Local HTTP API, account checks, CSV reads/writes, scoring |
| `web/index.html` | Portal entry page and extension setup dialog |
| `web/styles.css` | Responsive page design |
| `web/cyberpunk.css` | Cyberpunk palettes, animation and credits layouts |
| `web/app.js` | Forms, navigation, timer display, insights and extension bridge |
| `extension/manifest.json` | Browser extension identity and permissions |
| `extension/background.js` | Blocking rules, temporary unlocks, alarms, event queue |
| `extension/bridge.js` | Messages between the local portal and extension |
| `extension/blocked.html` | The page shown when a website is restricted |
| `extension/popup.html` | Toolbar popup with session status and early end |
| `data/` | CSV files created on first run; not served to the browser |
| `tests/` | Backend checks and extension logic checks |

## CSV structure

| CSV | Main contents |
| --- | --- |
| `users.csv` | Account ID, display name, email, password hash, leaderboard choice, timezone offset |
| `sites.csv` | Account ID, website domain and category |
| `sessions.csv` | Account ID, study goal, mode, planned duration, timestamps, status, domain snapshots, optional goal ID |
| `goals.csv` | Account ID, date, title, planned minutes, task-completion flag and creation time |
| `events.csv` | Check-ins, blocked page visits, temporary unlocks and early-end events |
| `schedules.csv` | Account ID, study goal, local reminder time and repeat days |

Python serializes requests that change CSV records and uses temporary files with atomic replacement to reduce partial-write risk. This is designed for one server process and a small prototype. Stop the server before manually editing or backing up CSVs. CSV fields contain raw user-entered text; view them in a text editor, or import them as text in spreadsheet software.

The data folder is private project data. Share a clean copy of the source code, excluding `data`, when giving the project to another person. Accounts are local and email is not verified; you can use a test address during the demonstration. Use a separate demonstration password.

## What each teammate can demonstrate

**Presenter 1:** explain the problem, create a session, visit a blocked website, and show Flexible versus Strict mode.

**Presenter 2:** add a diary entry, explain the insight evidence, show session history and points, and describe the CSV/Python/frontend connection.

The supplied UML documents describe the original phone-app concept. For this web version, change `App` to `Website`, add `BrowserExtension`, and include `DistractionEvent`, `StudySchedule` and leaderboard/scoring behaviour. Mark device-wide app blocking and automatic phone-app sequences as future native-app work. In a revised UML diagram, generalization arrows point from FlexibleMode/StrictMode toward their parent FocusMode.

## Three-minute demonstration

1. Show a distracting entry `example.com` and an essential entry `docs.python.org`.
2. Start a one-minute Flexible session called `Revise C conditions`.
3. Visit `example.com` and show the LockIN block page. The essential website should remain usable.
4. Use the two-minute unlock (it expires sooner if the focus session ends). Return to the portal and show the logged activity.
5. Let the session finish. Show the completed session and its one Focus Point.
6. Start a second session in Strict mode. Show that temporary unlock and website-list edits are unavailable. End it early and show that it earned no points.
7. Add a few explicitly labelled demonstration check-ins. Explain that Distraction DNA summarizes those entries, without claiming they are observations of real phone usage.

## Tests

Validation for v2: all 14 backend integration checks passed, including goal ownership, date/duration validation, persistence, linked sessions, v1 session compatibility, and the original authentication/CSV/session checks. The extension service-worker harness passed. The code was syntax checked.

The interactive preview was exercised in a Chromium browser: page navigation, calendar creation/editing, linked session start, completion summary, goal completion, mentor moods, keyboard chart use and preview persistence. All nine page layouts were checked at 1440px and 390px widths, with no page overflow or JavaScript exceptions in those flows. Desktop and mobile screenshots were inspected.

The live Python portal was also checked in Chromium: account creation, actual CSV persistence after reload, escaped user text, website-list saving, the missing-extension guard, loaded fonts, and the content-security policy.

Native extension loading, browser redirects and browser restart behaviour still need the one-minute check on your Chrome/Edge installation. The extension logic harness uses mocked browser APIs. This release has not been tested on Windows or deployed publicly.

Run backend tests from the project folder:

```text
python -m unittest discover -s tests -p "test_*.py" -v
```

If Node.js is available, run the extension logic harness:

```text
node tests/extension_checks.cjs
```

This harness uses mocked browser APIs. Passing it does **not** prove native Chrome redirect behaviour. Complete the one-minute real-browser demonstration above before presenting. Node.js is only needed for this developer test, not for running LockIN.

## Technical references

- Chrome extension rules: https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest
- Extension alarm lifecycle: https://developer.chrome.com/docs/extensions/reference/api/alarms
- Python local HTTP server: https://docs.python.org/3/library/http.server.html

## Optional browser preview test

The normal portal needs only Python. Developers who already use Node.js can optionally install Playwright (`npm install --no-save playwright`, then `npx playwright install chromium`) and run `node tests/browser_preview.mjs` from this folder. This exercises the labelled preview and writes screenshots into a temporary directory. It does not test native extension blocking or use real accounts.
