<p align="center">
  <img src="docs/icon.png" width="128" alt="BeSide icon">
</p>

<h1 align="center">BeSide</h1>

<p align="center">
  A slide-over side panel for macOS: Telegram, quick notes with live math, clipboard history, clinical calculators, your calendar and to-dos, drug references, and a search of what's inside your files, always one hover or hotkey away.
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
- **Seven modes:** Telegram, Notes, Clipboard, Calculators, Calendar & to-dos, Med References and Files. Switch with the tab bar or **⌘1–⌘7**.
  - **Choose the switch keys** in Settings › Switch with: ⌘, ⌥, ⌃, ⌃⌥ or ⇧⌘ plus a number, or off. The tab-bar hints follow your choice.
  - **Turn any mode off** in Settings › Modes (or the menu bar › Modes). It disappears from the tab bar, its hotkey stops, and the numbers follow the modes that are left. At least one mode stays on.
- Runs from the menu bar (no Dock icon). Optional **Open at login**.

### ⌘1 · Telegram
- Telegram Web in the panel, signed in once and kept across launches.
- **Notifications** for new messages, grouped by chat; click one to open that chat. Telegram keeps running in the background while the panel is hidden, and if a message raises the unread count without a notification (for example a chat muted in Telegram), BeSide shows a short “N unread messages” alert instead.
  - Settings › Notify: turn Telegram notifications off, or turn off **Show message text** so banners say only “New message” (no chat names or patient details on screen).
- An unread count in the menu bar.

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
107 built-in clinical calculators, plus a searchable index of all 884 MDCalc calculators. Search finds both: built-in ones open in BeSide's own sheet; the others open the MDCalc page inside the panel (‹ BeSide takes you back). Values are in SI units by default; each input can switch units and converts the value already typed, and one SI/US switch changes them all.
- New built-ins include **vancomycin AUC dosing** (empiric, from one level, or from two levels by Sawchuk–Zaske; Buelga, Adane, Roberts or Masich population models chosen by weight, BMI and critical illness, as ClinCalc does) and the **AHA PREVENT** 10- and 30-year total CVD, ASCVD and heart-failure risk (base model; it reproduces the worked example in Khan 2024).
  - Vancomycin is not a Bayesian fit; it is not for dialysis, CRRT, unstable renal function, children, cystic fibrosis or burns.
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
| Endocrine & rheumatology | Burch–Wartofsky · Steroid conversion · SLEDAI-2K · HOMA-IR · eAG · DAS28 (ESR/CRP) · CDAI & SDAI · ASDAS-CRP · EULAR/ACR 2019 SLE · ACR/EULAR 2010 RA |
| Renal (new) | eGFR with cystatin C (CKD-EPI 2021) · KDIGO AKI stage · Sodium deficit · Bicarbonate deficit · Urine anion gap · TTKG · Urine protein:creatinine |
| Cardio & VTE (new) | AHA PREVENT · LDL-C (Sampson & Friedewald) · RCRI · CHA₂DS₂-VA · ORBIT · Geneva (simplified) · PESI · sPESI · Khorana · Duke treadmill · H₂FPEF |
| Lungs, ICU & infection (new) | Light's criteria · PSI/PORT · SMART-COP · ROX · SpO₂/FiO₂ · NEWS2 · BODE · Centor/McIsaac · MASCC · Pitt bacteremia · Parkland |
| GI & liver (new) | FIB-4 · APRI · NAFLD fibrosis score · Lille · Rockall · AIMS65 · Ranson · ALBI · R factor |
| Haematology (new) | Mentzer · Iron deficit (Ganzoni) · Platelet CCI · HScore |
| Neuro & psych (new) | NIHSS · ICH score · ABCD² · CIWA-Ar · PHQ-9 · GAD-7 · AUDIT-C · 4AT |
| Drugs & general | Vancomycin · MME (CDC 2022) · Charlson · Braden · BMI, BSA & body weights · Maintenance fluids · SI ⇄ conventional units |

> **Clinical disclaimer:** the calculators support clinical judgement; they don't replace it. Check inputs, units and results against the primary source and your institution's protocols before acting on them.

### ⌘5 · Calendar & to-dos (Things-style)
Your events and a to-do planner side by side.
- **Lists:** Inbox, Today (with a **This Evening** section and today's events on top), Upcoming, Anytime, Someday and Logbook, plus **projects** (with progress pies and headings), **areas** and **tags**.
- **To-dos** have notes, a checklist, tags, a start date, a **deadline** (shown as days left) and a **reminder** that arrives as a time-sensitive Mac notification. Completed items stay for a moment so you can undo, then move to the Logbook.
- **Type naturally:** `Call lab tomorrow 3pm #ward` sets the date, a 3 PM reminder and a tag; `Submit CF2 by friday` sets a deadline; `read NEJM someday` and `renew license tonight` file themselves.
- The **+** button adds a to-do to the current list (⌥-click for a project, heading or area). **Quick Find** (⌘F) searches lists, projects, tags and to-dos.
- **Keyboard navigation:** ↑/↓ move through everything in a list — events, to-dos, and the lists, projects and tags on the home screen (⌥↑/↓ or Home/End jump to the first or last; ↓ from Quick Find or the new-event field goes into the list, ↑ from the top goes back). ↵ opens a to-do, opens a list, or shows an event's actions. ⇧↑/↓ selects several to-dos; Space completes them. In Upcoming, ←/→ change the day, ⇧←/→ the week, Page Up/Down the month, T goes to today. Every menu works with ↑/↓, ↵, Esc, or the first letter of an item. Press **?** for the full list.
- Keys: ⌘N new, ⌘K complete, ⌘T today, ⌘E this evening, ⌘O someday, ⌘S when, ⇧⌘D deadline, ⇧⌘T tags, ⌘D duplicate, ⌘⌫ delete, ⌘↑/↓ reorder, 1–6 switch lists, ⇧⌘M Quick Move, ⇧⌘R repeat, ⌘A select all.
- **Repeating to-dos:** `Pay rent monthly`, `Rounds every weekday 7am`, `Water plants every 3 days after completion`. Completing one schedules the next; Upcoming shows the coming repeats.
- **Drag and drop:** reorder; drop on a day in Upcoming to reschedule; on a list in the top bar, a project, area or tag to move it; on This Evening; or into the second pane. Drag a heading to move it with its to-dos; archive a heading to send its to-dos to the Logbook.
- **Magic Plus:** click for a new to-do, or drag it to where the to-do should go (a row, a heading, a day, a list); in a project, drop it on the left edge for a new heading.
- **Jump Start:** hover a to-do and click the calendar button for Today, This Evening, a date (type “in four days”), a reminder, a repeat, or Someday.
- **Type Travel:** start typing anywhere to jump to a list, project, tag or to-do.
- **Multiple selection:** ⌘- or ⇧-click to select several, then complete, schedule, move, tag or delete them together.
- **Paste a bulleted list** into a checklist to make checklist items; paste several lines into a new to-do to make several to-dos.
- **Second pane** (the split button) shows another list below, so you can drag to-dos between them. **Slim mode** hides the list bar. **Trash** keeps deleted to-dos for 30 days. Notes show Markdown.
- Add to-dos from Shortcuts, Raycast or scripts: `open "beside://todo/add?title=Call%20lab%20tomorrow%203pm&tags=ward"`.
- To-dos stay on your Mac in BeSide's own data; they aren't added to Apple Reminders.

**Events:**
- Shows the calendars on your Mac, including iCloud, Google and Exchange accounts added in System Settings › Internet Accounts.
- Upcoming has a month grid with coloured dots, and a two-week agenda that mixes events, to-dos and deadlines.
  - Ongoing events are marked **Now**; past events are dimmed.
  - Zoom, Meet, Teams and Webex links get a **Join** button.
- **Notifications:** an alert before each timed event in the calendars shown in BeSide (at the start time, or 5, 10, 15, 30 or 60 minutes before; set in Settings › Events), with **Join** for video calls and **Remind me in 5 min**. Declined, cancelled and all-day events are skipped. An optional **Day agenda** (Settings › Day agenda) arrives each morning with the day's events, to-dos, overdue items and deadlines. Click a notification to open that day in Upcoming. These are separate from Calendar.app's own alerts.
- **Quick add in plain words**, with a live preview before you press ↵. For example:
  - `Clinic tomorrow 1-5pm @ OPD`
  - `Grand rounds next mon 8am for 2h`
  - `Batch lunch dec 20 at noon`
  - `Duty 20 december` (no time: an all-day event)
- Click an event to open it in Calendar, join the call, copy its details, add it to a note, or delete it.
- Choose which calendars to show, which one new events go to, and the default alert.
- In Upcoming: **T** today, **← →** previous/next day.

### ⌘6 · Med References
One search across three sources, with a CrCl box and an RRT switch (HD, PD, CRRT, HDF) that highlight the dose row that applies.
- **Renal dosing** from your own copy of *The Renal Drug Handbook* (PDF): click **Import PDF…** and BeSide reads it on your Mac into a searchable index of its ~900 monographs (normal dose, GFR bands, RRT, pharmacokinetics, interactions, administration). The book isn't bundled with BeSide and isn't uploaded anywhere. Copy the applicable row for the chart.
- **LiverTox** (NIDDK; copyright free): one download from NCBI (~200 MB, ~6 MB kept) gives likelihood scores (A–E), drug class, hepatotoxicity, mechanism and management for ~1,400 drugs and supplements, with a link to the full chapter.
- **Sanford Guide:** import your own PDF of the guide to search it offline. BeSide builds an index on your Mac (table numbers and names, the drugs on each page, and which page each word is on) and keeps no text from the guide. Results are grouped by table with page buttons; a page opens from your file inside the panel with the drug highlighted (Esc or ‹ BeSide to go back). Sideways (landscape) table pages are turned upright automatically; ↻ or ⌘R turns a page by hand, and ⌘+ / ⌘− / ⌘0 zoom. Each drug's page also lists the Sanford tables that mention it. Without the PDF, the Sanford button opens the official web edition inside the panel for you to sign in.

### ⌘7 · Files (Kepter-style)
Find files by what's inside them.
- Choose folders to watch (Desktop, Documents, Downloads or any other). BeSide reads each file where it sits: PDF text (and OCR for scanned pages), Word/RTF/text, Excel and PowerPoint text, words in images and screenshots (on-device text recognition), zip contents, and, if you turn it on, what's said in voice memos and videos (on-device speech recognition).
- Type what you'd say: `electric bill october`, `cbc result 2026`, `boarding pass`. Results are tiles with thumbnails and the matching line.
- Filters (images, screenshots, documents, videos, audio; one folder), sorting by date, amount, printed date or sender, automatic **stacks** (bills & receipts, lab results, tickets, certificates, screenshots, zips & installers) and your own stacks.
- Identical files collapse into one tile with a count; similar images are shown together. Dates found in a file can set a reminder that opens it.
- Right-click: open, rename, share, show in Finder, add to a stack, move to Trash. Drag a tile out to drop the real file into another app. Zips are listed and only unzipped when you click **Unzip**.
- New screenshots and downloads appear as they're saved. Files in iCloud that aren't downloaded stay searchable from what was read before, without downloading them. Disk images and installers are shown but not opened; code projects show as one tile; folders whose name ends in `.noindex` are skipped.
- The index is encrypted (AES-GCM, key in your Keychain) and lives in `~/Library/Application Support/BeSide/files/`. Nothing is moved, copied or uploaded.

### Raycast
The `raycast/` folder is a Raycast extension with four commands: **Search Calculators** (all built-in and MDCalc calculators; ↵ opens the BeSide panel straight to it), **Look Up Drug**, **Search Files by Content** and **Add To-Do**. To install it: `cd raycast && npm install && npm run build`, then import the folder in Raycast (Extensions › Import Extension), or run `npm run dev` once.

---

## Requirements
- A Mac with **Apple silicon** (M1 or later). Intel Macs are not supported.
- macOS 13 Ventura or later.

## Install

### Option 1: download the app
1. Download **BeSide-2.2.dmg** from the [latest release](https://github.com/NoviceUrsa/BeSide/releases/latest).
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
| ⌃⌥T / ⌃⌥N / ⌃⌥V / ⌃⌥C / ⌃⌥K | Open the panel in Telegram / Notes / Clipboard / Calculators / Calendar. Change or turn off each one from the menu bar. |
| ⌘1 – ⌘7 | Switch mode (the nth mode that's turned on). Change the modifier in Settings › Switch with. |
| ⌘, | Settings |
| ⌘W | Hide the panel |
| ⌘R | Reload the current mode |
| ⌘+ / ⌘− / ⌘0 | Zoom |
| ⌘T / ⇧⌘T | Notes: stack ⇄ slots / split view |
| ⌥⌘T / ⌥⌘P | Notes: next theme / pin note |
| ⇧⌘L / ⇧⌘R / ⇧⌘A / ⇧⌘P | Notes: lock / read-only / archive / print or PDF |
| ⌥1 – ⌥9 | Quick-paste a clipboard item, or open a Notes slot (⌘1–9 when modes switch with ⌥) |
| ⌘N / ⌘K / ⌘F | Calendar: new to-do / complete / Quick Find (or just start typing) |
| ↑ ↓ / ⇧↑ ⇧↓ / ↵ / Space | Calendar: move through events, to-dos and lists / select several / open / complete. Press ? for all shortcuts |
| ⌘S / ⇧⌘D / ⇧⌘T / ⌘D | Calendar: when / deadline / tags / duplicate |
| ← → / ⇧← ⇧→ / Page Up, Down / T | Upcoming: day / week / month / today |
| ⇧⌘M / ⇧⌘R | Calendar: Quick Move / repeat |
| ⌃⌥R / ⌃⌥F | Open the panel in Med References / Files |
| ⇧⌘↵ | Copy a calculator result with its breakdown |

## Data & privacy
BeSide keeps its own data on your Mac:

| What | Where |
|---|---|
| Notes, clipboard, calculator state, calendar choices, to-dos, attachments, backups | `~/Library/Application Support/BeSide/` |
| Renal dosing and LiverTox indexes (built on your Mac) | `~/Library/Application Support/BeSide/refs/` |
| Files index (encrypted) | `~/Library/Application Support/BeSide/files/` |
| Telegram Web, MDCalc and Sanford sessions | `~/Library/WebKit/com.beaburgonio.beside/` |
| Settings | `defaults read com.beaburgonio.beside` |

- **Calendar:** events are read from, and written to, macOS Calendar through Apple's EventKit. BeSide doesn't copy them anywhere; it only saves which calendars you hid and where new events go.
- **Files:** reading, text recognition and transcription all run on your Mac. macOS asks once for access to Desktop, Documents and Downloads, and for speech recognition if you turn transcription on. After an update, macOS may ask once to let BeSide read its index key from the Keychain; choose Always Allow.
- **Med References:** the Renal Drug Handbook and Sanford Guide indexes are made from your own PDFs and stay on your Mac; Sanford pages are shown from your file. LiverTox is downloaded from NCBI. MDCalc and Sanford web-edition pages load from their own sites.

The only network requests besides Telegram, and MDCalc or Sanford pages you open, are:
- exchange rates from open.er-api.com;
- link previews, if turned on. These are fetched from the copied link's own site; local and IP addresses are skipped;
- the LiverTox download from ftp.ncbi.nlm.nih.gov, when you ask for it.

## Project layout

| Path | What it is |
|---|---|
| `main.swift` | Native app: panel, edge-hover detection, hotkeys, menu-bar item, settings, clipboard watcher, OCR, `spn://` scheme and bridge, `beside://` URL scheme, reference viewer |
| `files.swift` | Files mode: folder watching, text extraction (PDF, OCR, speech), encrypted index, search |
| `refs.swift` | Med References: Renal Drug Handbook import, LiverTox download and index |
| `raycast/` | Raycast extension |
| `tools/` | `mdc_parse.py` (rebuilds `web/mdcalc.js` from mdcalc.com/all) and `prevent_coefs.py` (the PREVENT coefficient table) |
| `web/` | Notes, Clipboard, Calculators (`calc.js`) and Calendar (`cal.js`) UI, in vanilla JS/CSS |
| `make_icon.swift` | Draws the app icon |
| `build.sh` / `install.sh` / `release.sh` | Build, install, and package the release .dmg |
| `docs/` | README images. `docs/src/` holds their HTML sources, `docs/demo/` the demo data, and `render_html.swift` renders a page to PNG |
| `test_*.js` | Tests: notes math, calculators (including PREVENT and vancomycin worked examples), Calendar quick-add, to-dos and repeats, Med References parsing. Run with `for t in test_*.js; do node $t; done` |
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
- Inspired by [Slidepad](https://slidepad.app/), [Sidenotes](https://www.apptorium.com/sidenotes), [Antinote](https://antinote.io/), [Paste](https://pasteapp.io/), [Things](https://culturedcode.com/things/), [Kepter](https://kepter.app/) and [ClinCalc](https://clincalc.com/vancomycin/).
- Calculator index: [MDCalc](https://www.mdcalc.com/) (titles and links only). Liver injury data: [LiverTox](https://www.ncbi.nlm.nih.gov/books/NBK547852/), NIDDK. PREVENT: Khan SS et al., *Circulation* 2024, and the AHA [PREVENT calculator](https://professional.heart.org/en/guidelines-and-statements/prevent-calculator).
- Written from scratch; no code from those apps is used.
