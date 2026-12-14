<p align="center">
  <img src="docs/icon.png" width="128" alt="BeSide icon">
</p>

<h1 align="center">BeSide</h1>

<p align="center">
  A slide-over side panel for macOS: Telegram, quick notes with live math, clipboard history, clinical calculators, your calendar and AI chat, always one hover or hotkey away.
</p>

<p align="center">
  <a href="https://github.com/NoviceUrsa/BeSide/releases/latest"><b>⬇ Download for Mac (Apple silicon)</b></a>
  &nbsp;·&nbsp; <a href="#install">Install</a>
  &nbsp;·&nbsp; <a href="#features">Features</a>
</p>

![BeSide features](docs/images/feature-grid.png)

## Screenshots

![Notes, Clipboard, Calculators and Calendar & to-do modes](docs/images/screenshots.png)

<sub>The screenshots use made-up demo data from <code>docs/demo/</code>.</sub>

---

## Features

### The panel
- **Slides in from the screen edge.** Push the pointer to the left or right edge, or press a global hotkey. It slides away when you move off it.
- **Frosted glass** with a hairline border, and three animation speeds: instant, fast or smooth.
- **Adjustable** width, height, vertical position, and side of the screen (left or right).
- **Pin on top** keeps the panel open over other windows until you unpin it.
- **Tab bar options:** top or side rail, shown only on hover, or a borderless mode with no glass frame.
- **Six modes:** Telegram, Notes, Clipboard, Calculators, Calendar and AI chat. Switch with the tab bar or **⌘1–⌘6**.
  - **Choose the switch keys** in Settings › Switch with: ⌘, ⌥, ⌃, ⌃⌥ or ⇧⌘ plus a number, or off. The tab-bar hints follow your choice.
  - **Turn any mode off** in Settings › Modes (or the menu bar › Modes). It disappears from the tab bar, its hotkey stops, and the numbers follow the modes that are left. At least one mode stays on.
- Runs from the menu bar (no Dock icon). Optional **Open at login**.

### ⌘1 · Telegram
- Telegram Web in the panel, signed in once and kept across launches.
- Desktop notifications and an unread count.

### ⌘2 · Notes (Sidenotes / Antinote-style)
- A board of notes with folders, pins, colours, folding, drag-to-reorder and swipe actions.
- **Live math in the margin:** arithmetic, percentages (`20% of 1,500`), variables (`rent = 25,000`), `sum` / `avg` / `count`, functions (`sqrt`, `cbrt`, `gcd`, `lcm`, …), unit conversion (`5 km to mi`) and currency conversion with daily exchange rates.
  - Shorthand such as `BP 120/80` is treated as text, not division.
- Markdown, checklists and inline **timers** (`timer 25m` → ▶ 25:00).
- **Slots:** nine always-there scratch notes (the planets in the footer). ⌘T switches between your stack of notes and the slots; ⌥-number opens a slot (⌘-number when modes switch with ⌥). ⇧⌘T shows a note and a slot in **split view**.
- **`::` commands** with autocomplete. Type one on its own line and press ↵:
  - on the text above: `::sort`, `::unique`, `::upper`, `::title`, `::number`, `::bullets`, `::checklist`, `::cleardone`, `::json`, `::slug`, `::base64`, `::sum`, `::avg`, `::count` and more;
  - inserts: `::date`, `::time`, `::now`, `::uuid`, `::dice`, `::coin`;
  - **calculators inline**, in SI units: `::cca 1.95 26` → `Ca 1.95 (cCa 2.23) Alb 26`, `::ag 140 100 20`, `::fwd 160 60 older-woman`.
- **Editing:** ⌥↑/↓ moves lines, ⇧⌥↑/↓ duplicates them, Tab indents every selected line, and numbered lists renumber themselves. ⌘B bold, ⌘I italic, ⌘U `++underline++`, ⇧⌘X strikethrough, ⇧⌘H cycles heading level.
- **Lock** a note behind Touch ID or your password (⇧⌘L), make it **read-only** (⇧⌘R), **archive** it (⇧⌘A), or **print / save as PDF** (⇧⌘P, saved to Downloads).
  - Locking hides the note inside BeSide; the note is not encrypted on disk.
- Deleted notes go to **The Void** for 7, 30 or 90 days (or forever) before they're removed, so you can restore them.
- Search opens the first hit with ↵ (⇧↵ brings it to the front), with filters for the stack, slots and archived notes.
- **15 themes**, cycled with ⌥⌘T, with a glass-opacity slider. ⌥⌘P pins a note.
- **OCR:** turn a screenshot or copied image into text.
- Export a note to a file or to Apple Notes.
- Daily backups, keeping 30 days.

### ⌘3 · Clipboard (Paste-style)
- Clipboard history as cards with colour-coded headers for text, links, images, files and colours.
  - Image thumbnails and link previews.
- **Pinboards** and **snippets**, with placeholders `{date}`, `{time}`, `{datetime}` and `{clipboard}`.
- **⌥1–9 quick paste**, keyboard grid navigation, search, and paste as plain text.
- Skips password managers and concealed clipboard items by default. You can add your own apps to ignore.
- Configurable history size.

### ⌘4 · Calculators
46 clinical calculators. Values are in SI units by default; each input can switch units and converts the value already typed, and one SI/US switch changes them all.
- **Home:** your last result, pinned calculators as cards, recently used, and category chips.
- **Each calculator** is a single sheet: questions with tap-to-answer choices, number fields with ‹ › steppers (or ↑/↓), then the result as a sentence with a ruler gauge that marks where the value sits against the reference range or score tiers.
- Each result shows a component breakdown.
- **Copy as a chart line**, e.g. `Ca 1.95 (cCa 2.23) Alb 26`, `Crea 150 (eGFR 32)`, or a full ABG line with its interpretation.
  - ⇧⌘↵ copies the result together with its breakdown.
- Add a result straight into a note.
- Pinned and recent calculators sit on the home screen.

| Area | Calculators |
|---|---|
| Electrolytes & renal | Corrected calcium · Anion gap & delta ratio · Serum osmolality & osmolal gap · Sodium correction for hyperglycaemia · Free water deficit · Adrogué–Madias · FENa / FEUrea · eGFR (CKD-EPI 2021) · Cockcroft–Gault |
| Acid–base & respiratory | ABG interpretation · Winter's formula · A–a gradient & P/F ratio |
| VTE & cardiology | Wells PE · Wells DVT · PERC · CHA₂DS₂-VASc · HAS-BLED · HEART · TIMI (UA/NSTEMI) · QTc · Padua |
| Haemodynamics & critical care | MAP & shock index · IVC collapsibility / distensibility · Vasopressor & inotrope dosing (mcg/kg/min, mcg/min, U/min) · qSOFA · SIRS · SOFA · GCS |
| Infection | CURB-65 |
| GI & liver | Child–Pugh · MELD-Na & MELD 3.0 · Maddrey DF · Glasgow–Blatchford · BISAP · SAAG |
| Haematology | PLASMIC · 4Ts (HIT) · ANC · Reticulocyte production index · ISTH overt DIC |
| Endocrine & rheumatology | Burch–Wartofsky · Steroid conversion · SLEDAI-2K |
| General | BMI, BSA & body weights · Maintenance fluids · SI ⇄ conventional units |

> **Clinical disclaimer:** the calculators support clinical judgement; they don't replace it. Check inputs, units and results against the primary source and your institution's protocols before acting on them.

### ⌘5 · Calendar & to-dos (Things-style)
Your events and a to-do planner side by side.
- **Lists:** Inbox, Today (with a **This Evening** section and today's events on top), Upcoming, Anytime, Someday and Logbook, plus **projects** (with progress pies and headings), **areas** and **tags**.
- **To-dos** have notes, a checklist, tags, a start date, a **deadline** (shown as days left) and a **reminder** that arrives as a time-sensitive Mac notification. Completed items stay for a moment so you can undo, then move to the Logbook.
- **Type naturally:** `Call lab tomorrow 3pm #ward` sets the date, a 3 PM reminder and a tag; `Submit CF2 by friday` sets a deadline; `read NEJM someday` and `renew license tonight` file themselves.
- The **+** button adds a to-do to the current list (⌥-click for a project, heading or area). **Quick Find** (⌘F) searches lists, projects, tags and to-dos.
- Keys: ⌘N new, ⌘K complete, ⌘T today, ⌘E this evening, ⌘O someday, ⌘⌫ delete, ⌘↑/↓ reorder, ↑/↓ select, ↵ open, 1–6 switch lists.
- To-dos stay on your Mac in BeSide's own data; they aren't added to Apple Reminders.

**Events:**
- Shows the calendars on your Mac, including iCloud, Google and Exchange accounts added in System Settings › Internet Accounts.
- Upcoming has a month grid with coloured dots, and a two-week agenda that mixes events, to-dos and deadlines.
  - Ongoing events are marked **Now**; past events are dimmed.
  - Zoom, Meet, Teams and Webex links get a **Join** button.
- **Quick add in plain words**, with a live preview before you press ↵. For example:
  - `Clinic tomorrow 1-5pm @ OPD`
  - `Grand rounds next mon 8am for 2h`
  - `Batch lunch dec 20 at noon`
  - `Duty 20 december` (no time: an all-day event)
- Click an event to open it in Calendar, join the call, copy its details, add it to a note, or delete it.
- Choose which calendars to show, which one new events go to, and the default alert.
- In Upcoming: **T** today, **← →** previous/next day.

### ⌘6 · AI chat
- **Claude, ChatGPT, Gemini or Perplexity** in the panel, chosen in Settings › AI chat or the menu bar.
- It's the service's own website, so you sign in once with your existing account. There's no API key and no extra cost beyond your plan with that service.
- Links in answers open in your browser; sign-in pages stay in the panel.
- The page keeps working while the panel is hidden, so a long answer keeps generating.

---

## Requirements
- A Mac with **Apple silicon** (M1 or later). Intel Macs are not supported.
- macOS 13 Ventura or later.

## Install

### Option 1: download the app
1. Download **BeSide-2.0.dmg** from the [latest release](https://github.com/NoviceUrsa/BeSide/releases/latest).
2. Open the .dmg and drag **BeSide** into **Applications**.
3. Open BeSide from Applications. Look for its icon in the menu bar.

**If macOS says BeSide can't be opened:** BeSide isn't notarized by Apple yet, so macOS blocks the first launch of the downloaded copy. Either:
- open **System Settings › Privacy & Security**, scroll down, click **Open Anyway** next to the BeSide message, then confirm; or
- in Terminal, run:
  ```bash
  xattr -dr com.apple.quarantine /Applications/BeSide.app
  ```

You only need to do this once.

### Option 2: build from source
Needs the Xcode Command Line Tools, which provide `swiftc`, `iconutil` and `codesign`:
```bash
xcode-select --install
```

```bash
git clone https://github.com/NoviceUrsa/BeSide.git
cd BeSide
./install.sh
```

`install.sh` does the following:
1. Builds `build/BeSide.app` (ad-hoc signed).
2. Copies it to `~/Applications/BeSide.app`.
3. Launches it.

A copy you build yourself opens without the Gatekeeper warning. To build without installing, run `./build.sh`. To make the release .dmg, run `./release.sh`; it is written to `dist/`.

### First run
1. **Telegram:** press ⌘1 and sign in with the QR code or your phone number.
2. **Calendar:** open the Calendar tab and click **Allow calendar access**, then choose **Allow Full Access** in the macOS prompt.
3. **AI chat:** open the AI tab and sign in to the service.
   - If Google sign-in is refused inside the panel, use email sign-in instead. Google sometimes blocks sign-in from embedded browsers.
4. **Auto-paste (optional):** clicking a clipboard card pastes it into the app you were using. This needs Accessibility access.
   - BeSide offers an **Allow** button the first time you paste.
   - You can also turn it on in System Settings › Privacy & Security › Accessibility.
   - Without it, the card is only copied.

### Update
- **Downloaded app:** download the new .dmg and drag BeSide into Applications again. Choose **Replace** when asked.
- **Built from source:** run
  ```bash
  cd BeSide && git pull && ./install.sh
  ```

Either way, your notes, clipboard, settings and Telegram login are kept.

### Uninstall
```bash
pkill -x BeSide
rm -rf /Applications/BeSide.app ~/Applications/BeSide.app
# optional: remove data and settings
rm -rf ~/Library/Application\ Support/BeSide ~/Library/WebKit/com.beaburgonio.beside
defaults delete com.beaburgonio.beside
```

---

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| ⌃⌥T / ⌃⌥N / ⌃⌥V / ⌃⌥C / ⌃⌥K / ⌃⌥A | Open the panel in Telegram / Notes / Clipboard / Calculators / Calendar / AI chat. Change or turn off each one from the menu bar. |
| ⌘1 – ⌘6 | Switch mode (the nth mode that's turned on). Change the modifier in Settings › Switch with. |
| ⌘, | Settings |
| ⌘W | Hide the panel |
| ⌘R | Reload the current mode |
| ⌘+ / ⌘− / ⌘0 | Zoom |
| ⌘T / ⇧⌘T | Notes: stack ⇄ slots / split view |
| ⌥⌘T / ⌥⌘P | Notes: next theme / pin note |
| ⇧⌘L / ⇧⌘R / ⇧⌘A / ⇧⌘P | Notes: lock / read-only / archive / print or PDF |
| ⌥1 – ⌥9 | Quick-paste a clipboard item, or open a Notes slot (⌘1–9 when modes switch with ⌥) |
| ⌘N / ⌘K / ⌘F | Calendar: new to-do / complete / Quick Find |
| ⇧⌘↵ | Copy a calculator result with its breakdown |

## Data & privacy
BeSide keeps its own data on your Mac:

| What | Where |
|---|---|
| Notes, clipboard, calculator state, calendar choices, to-dos, attachments, backups | `~/Library/Application Support/BeSide/` |
| Telegram Web and AI chat sessions | `~/Library/WebKit/com.beaburgonio.beside/` |
| Settings | `defaults read com.beaburgonio.beside` |

- **Calendar:** events are read from, and written to, macOS Calendar through Apple's EventKit. BeSide doesn't copy them anywhere; it only saves which calendars you hid and where new events go.
- **AI chat:** what you type goes to the service you picked (Anthropic, OpenAI, Google or Perplexity), under that service's terms and your account settings. Don't enter identifiable patient information unless your institution allows that service.

The only network requests besides Telegram and the AI service are:
- exchange rates from open.er-api.com;
- link previews, if turned on. These are fetched from the copied link's own site; local and IP addresses are skipped.

## Project layout

| Path | What it is |
|---|---|
| `main.swift` | Native app: panel, edge-hover detection, hotkeys, menu-bar item, settings, clipboard watcher, OCR, `spn://` scheme and bridge |
| `web/` | Notes, Clipboard, Calculators (`calc.js`) and Calendar (`cal.js`) UI, in vanilla JS/CSS |
| `make_icon.swift` | Draws the app icon |
| `build.sh` / `install.sh` / `release.sh` | Build, install, and package the release .dmg |
| `docs/` | README images. `docs/src/` holds their HTML sources, `docs/demo/` the demo data, and `render_html.swift` renders a page to PNG |
| `test_math.js` / `test_calc.js` / `test_cal.js` / `test_todo.js` | Tests for the notes math engine, the calculators, the Calendar quick-add parser, and to-do parsing, list placement and inline calculator commands. Run with `for t in test_*.js; do node $t; done` |
| `shot.swift` | Offscreen screenshot harness for the web UI |

## Calculator references
- Inker LA, et al. New creatinine- and cystatin C–based equations to estimate GFR without race. *N Engl J Med.* 2021;385:1737–49.
- Cockcroft DW, Gault MH. Prediction of creatinine clearance from serum creatinine. *Nephron.* 1976;16:31–41.
- Adrogué HJ, Madias NE. Hyponatremia. *N Engl J Med.* 2000;342:1581–9.
- Wells PS, et al. Derivation of a simple clinical model to categorize patients' probability of pulmonary embolism. *Thromb Haemost.* 2000;83:416–20.
- Kline JA, et al. Clinical criteria to prevent unnecessary diagnostic testing in emergency department patients with suspected pulmonary embolism. *J Thromb Haemost.* 2004;2:1247–55.
- Lip GYH, et al. Refining clinical risk stratification for predicting stroke and thromboembolism in atrial fibrillation (CHA₂DS₂-VASc). *Chest.* 2010;137:263–72.
- Pisters R, et al. A novel user-friendly score (HAS-BLED) to assess 1-year risk of major bleeding in patients with atrial fibrillation. *Chest.* 2010;138:1093–100.
- Six AJ, et al. Chest pain in the emergency room: value of the HEART score. *Neth Heart J.* 2008;16:191–6.
- Antman EM, et al. The TIMI risk score for unstable angina/non-ST elevation MI. *JAMA.* 2000;284:835–42.
- Barbar S, et al. A risk assessment model for the identification of hospitalized medical patients at risk for venous thromboembolism: the Padua Prediction Score. *J Thromb Haemost.* 2010;8:2450–7.
- Singer M, et al. The Third International Consensus Definitions for Sepsis and Septic Shock (Sepsis-3). *JAMA.* 2016;315:801–10.
- Lim WS, et al. Defining community acquired pneumonia severity on presentation to hospital (CURB-65). *Thorax.* 2003;58:377–82.
- Kim WR, et al. MELD 3.0: the Model for End-Stage Liver Disease updated for the modern era. *Gastroenterology.* 2021;161:1887–95.
- Maddrey WC, et al. Corticosteroid therapy of alcoholic hepatitis. *Gastroenterology.* 1978;75:193–9.
- Blatchford O, et al. A risk score to predict need for treatment for upper-gastrointestinal haemorrhage. *Lancet.* 2000;356:1318–21.
- Wu BU, et al. The early prediction of mortality in acute pancreatitis: a large population-based study (BISAP). *Gut.* 2008;57:1698–703.
- Bendapudi PK, et al. Derivation and external validation of the PLASMIC score for rapid assessment of adults with thrombotic microangiopathies. *Lancet Haematol.* 2017;4:e157–64.
- Lo GK, et al. Evaluation of pretest clinical score (4 T's) for the diagnosis of heparin-induced thrombocytopenia. *J Thromb Haemost.* 2006;4:759–65.
- Taylor FB Jr, et al. Towards definition, clinical and laboratory criteria, and a scoring system for disseminated intravascular coagulation. *Thromb Haemost.* 2001;86:1327–30.
- Burch HB, Wartofsky L. Life-threatening thyrotoxicosis: thyroid storm. *Endocrinol Metab Clin North Am.* 1993;22:263–77.
- Gladman DD, et al. Systemic Lupus Erythematosus Disease Activity Index 2000. *J Rheumatol.* 2002;29:288–91.

## Credits
- Inspired by [Slidepad](https://slidepad.app/), [Sidenotes](https://www.apptorium.com/sidenotes), [Antinote](https://antinote.io/), [Paste](https://pasteapp.io/) and [Things](https://culturedcode.com/things/).
- Written from scratch; no code from those apps is used.
