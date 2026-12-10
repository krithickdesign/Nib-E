# Changelog

## 0.7.2

**New**
- Nibby reads a book while the system's Open or Save as window is open (desktop and browser): it holds an open book, its eyes follow the lines and a page turns now and then. It puts the book away when the window closes (or after 10 minutes, if the window never says it closed).
- After an update (Microsoft Store, installer or a new version of the website), a small note at the top says “Nib-E was updated to 0.7.2” with a **What's new** button. It shows once and closes by itself after 20 seconds. Not shown on a first install (the tour plays then). The last version seen is remembered on the device only.

## 0.7.1

**Changed**
- Toolbox → Nibby: an on/off switch at the top (it replaces “Show Nibby” in the settings) and an **About Nibby** button with a short explanation: moods, ink drops, shop, unlocks, the quick menu and privacy.
- Click Nibby for a boop: it squishes, closes its eyes happily and says “Boop!” (every pet).
- Double-click Nibby for a quick menu around it: Shop, Progress, Mood and drops (with time to the next drop), Settings. Shop, progress and mood open in a small card beside Nibby; Settings opens Toolbox → Nibby. The Toolbox no longer opens by itself. Esc or a click elsewhere closes it; Enter on Nibby opens it from the keyboard.
- About names the developer, [Krithick Ravi](https://www.krithick.com), and the people who helped, linked to their GitHub profiles: [tiagoanoliveira](https://github.com/tiagoanoliveira). The desktop app opens these links in your browser (only these addresses).
- What's new thanks contributors with a link.

## 0.7.0

**New**
- Find (Ctrl+F): a search box in the tool bar at the bottom searches the PDF's own text on every page. All matches are highlighted, the current one stronger; Enter / Shift+Enter (or F3) jump between them, Esc closes. Text selected with the Select tool becomes the search. Scans need Text recognition first (the box says so).
- Toolbox search: a box at the top of the Toolbox filters the tools by name, description and common words (“split”, “password”, “merge”, “dark mode”), in English and in the interface language. Enter opens the first match.
- Split PDF (Page manager → Split into files): every N pages, after given pages (“3, 7”) or as page ranges (“1-4, 5-9”). Each part is its own PDF with your changes; all parts are saved in one ZIP file. A preview line shows the parts before saving.
- Focus timer in the tool bar: 25 / 5 or 50 / 10 minutes, a ring with the time left, keeps counting while you work in other windows. Works on its own.
- Nibby, an optional desk pet (off by default; a one-time card or Toolbox → Nibby turns it on):
  - Sits on the page area (drag to move, corner to resize, hidden in full page mode unless chosen). Moods follow activity inside Nib-E: active, typing, drawing, reading, side by side (another window in front), idle after 2 minutes, asleep after 5, waking, focus and break with the timer, celebrating after saving, worried on errors, and tool cameos (sunglasses while redacting, scissors while cropping or splitting, a magnifier during text recognition).
  - Ink drops: one per 5 minutes of work (only with a file open; not while idle, asleep or on a break), +1 for the first visit of the day, at most 30 a day; +3 per finished timer session when Nibby joins in; 20 as a welcome gift. A quick look at another app (2 minutes) still counts, and so does the whole timer session.
  - Shop: four snacks (each eaten for a minute with its own animation; the ink bottle is Nibby's own), ten accessories, six places to live (floating, cushion, book stack, plant pot, gaming chair, little house). Cat unlocks with a 3-day streak, Dog with 10 focus sessions, the Quill with the first signed PDF, the Star badge after 100 pages, the Graduation cap with 120 drops or a 5-day streak; the Santa hat can be bought in December (date from the device clock) and stays yours.
  - Mood goes down one point per hour, never below “a bit grumpy”; nothing can be lost. Optional daily card with yesterday's minutes, pages and drops. Save code to move Nibby to another device.
  - Privacy: Nibby notes only that a key, click, scroll or page turn happened, as a time in memory; never which key, what text or which file, nothing from other apps. Counters and today's totals stay on the device; nothing is counted while it is off. Settings → Forget everything removes it.

**Fixed**
- Protected PDFs (often only “owner” restrictions, no password to open): saving with fillable form fields, or signing with a certificate, failed with a pdf-lib error about encryption. Nib-E now saves such a copy without the protection and says so (Toolbox → Password lock adds it again). Splitting a protected file says the same.
- Desktop app: files opened while Nib-E was busy (several at once from Explorer, or during a save) were dropped; they now open one after another. The listener for files is in place before the start-up files are read.
- The Save menu could pop up after it was closed again when the earlier-version check finished late.

**Changed**
- Full page also with F11; in the desktop app it fills the whole screen. Esc first closes open menus and pop-ups.
- A button at the end of the tool bar hides it; a small “Tools” button brings it back.
- Desktop app: the logo opens a PDF in a new tab (instead of a second window).
- Desktop app: one bar at the top instead of two. The system title bar is gone; minimize, maximize and close sit at the right end of Nib-E's bar (Windows and Linux), and the bar moves the window (drag, double-click to maximize). macOS keeps its own red, yellow and green buttons, drawn over the bar. Close still asks about unsaved changes.
- New users start with the interface at 125 % (was 150 %); existing settings are kept.
- The desktop open queue, the Save menu fix, F11, the hide button, Esc, 125 % and the logo come from pull request #1 by [tiagoanoliveira](https://github.com/tiagoanoliveira), rebuilt and credited (README → Thanks).

## 0.6.3

**New**
- Crop pages (Page manager → Crop): drag over the part of the page to keep, for this page, the selected pages or all pages. Other pages get the same area at the same spot as seen on screen (pages of other sizes or turned differently included). Nothing is deleted: saving sets the page's crop box, so the rest is hidden and not printed. "Show full pages again" and Undo bring the full pages back. Header, footer and watermark sit on the visible part.
- Redaction: "Same area on all pages" places each new mark on every page at the same spot (headers, footers, logos). Off by default and off again for every file.
- Microsoft Store edition: asks once for a Store rating after a few minutes of use, from the second start on ("Later" asks again after a week, "Don't ask again" never). Help → Rate Nib-E stays.

**Fixed**
- Form answers ran sideways on turned pages (landscape pages saved turned, or pages turned in Nib-E) while the labels were upright. When a page's printed text runs sideways and its form boxes have no rotation of their own, Nib-E gives them the direction of the text around them when the file opens, so answers read like the labels, also in other apps after saving. Answers already in such a file are drawn again the same way. Signed and encrypted files are not changed.
- Editing text on a turned page: the typing box now turns with the text instead of showing a narrow upright box.
- Nib-E opens with the Select tool (it started with the Pen, so people drew on their PDF by accident). Opening a file switches back to Select; Study mode still starts with the Pen.
- After applying redaction Nib-E stays on the same page, zoom and position (it jumped to page 1).
- Full page mode: the bottom tool bar hides and comes back when the pointer reaches the bottom edge (or after a tap there).
- Number boxes (comb fields): the first digit looked cut off when every box was full.

**Changed**
- Redaction and certificate signing show a "Beta" note: check the saved copy before you share it.

## 0.6.2

**New**
- Select and copy the PDF's own text: with the Select tool, drag across text (it turns blue), then Ctrl+C or the Copy button. Double-click picks a word, triple-click a line, Ctrl+A the whole page. Works on scanned pages after Text recognition.
- Page layout button next to the zoom: one page → two pages → two pages with a title page.
- Rename changes the file itself: the name at the top renames the file on disk in the desktop app (never replaces another file), and in Chrome / Edge where the browser allows it. Otherwise the new name is used at the next Save as, and Nib-E says so.
- Form fields:
  - Clicking a field with the Text, Select or Hand tool (or Checkmark) fills the field. Before, the Text tool put loose text on top of it.
  - Fields have a faint tint with every tool, so a form is recognisable; drawing tools still draw over them.
  - Comb fields (one character per box): typing happens in the boxes.
  - Dropdowns show a ▼; list boxes show their rows to click, several where the field allows it.
  - Multi-line fields get a multi-line box (Enter adds a line).
  - Tab goes to the next field.
  - Reset buttons work (a standard form action, after a confirm).
  - Forms without default font settings get Helvetica on save, so other apps (Edge, Acrobat) draw the answers correctly.

**Changed**
- Message after Text recognition explains how to select the text.

## 0.6.1

**Microsoft Store**
- Icons in every size Windows asks for (up to 256 px): PDF files in File Explorer get their own large icon (a page with the Nib-E badge) instead of a small app icon in the middle of the tile; sharper taskbar, Start and Alt+Tab icons. Made by `scripts/msix/make-icons.py`.
- The Store package declares all six languages, so the Store lists them.

## 0.6.0

**New**
- Edit existing text (Content editor → Edit existing text): click a line of the PDF's own text and type. Saving removes the old characters (same technique as redaction) and writes the new line in the PDF's own font when it has every character, else in the closest included font; size, colour, bold/italic and alignment are read from the line. Line-level; on screen the closest font is shown.
- Digital signatures (Toolbox → Protect → Digital signatures): checks every signature in a PDF offline (document hash, signature value, certificate chain inside the file; RSA, RSA-PSS and ECDSA; CMS/PAdES and timestamps) and shows Intact / Changed after / Not valid. Trust lists and revocation are not checked (needs the internet) and the panel says so.
- Certificate signing with your own .p12/.pfx (RSA): visible box (bottom right, bottom left, top right) or invisible, reason and place, SHA-256 detached CMS. Saves a signed copy; signatures already in the file stop being valid in that copy (warned). Tested with pdfsig and pyHanko.
- Text recognition (OCR, Tesseract, English and German): adds an invisible text layer to scanned pages, also on rotated pages. Runs on the device; the recognition files ship with the desktop app and are served from the website's own folder for the web app.
- Print check (Toolbox → Convert): fonts not embedded, image resolution at printed size, image colour spaces, trim and bleed boxes, transparency, page sizes.
- Two-page view and two pages with a title page; zoom slider with Fit width / Fit page (click the zoom number). Page Down / Page Up, arrow keys and page-turn pedals turn pages.
- Six bundled font families (Inter, Noto Sans, Roboto Condensed, Source Serif, Playfair Display, Caveat) with full Unicode, embedded when saving. Hover over the font or size menu and turn the mouse wheel to change it (Settings → Typing).
- Copy, cut, paste and duplicate added items (Ctrl+C / X / V / D, duplicate button); text alignment left / centre / right.
- Attachments panel (open attached PDFs, save other files after a warning); PDF portfolios open the panel automatically.
- Interface languages: German, Spanish, French, Portuguese (Brazil), Italian (Settings → Language; follows the system by default). Some messages are still English.
- Rate Nib-E in the help menu (Microsoft Store edition).
- Flathub files (`flatpak/`), Store listing texts for Spanish, French, Portuguese and Italian.

**Changed**
- Settings, Image to PDF and Study mode work before a PDF is open; other tools are greyed out with "Open a PDF to use this".
- "Signature" in Form filling is now "Handwritten signature", with a pointer to Digital signatures.
- Clear messages for Adobe XFA forms, PDF portfolios, DRM/certificate-protected and damaged files.
- Web app security rules allow loading files from the app's own site (for Text recognition); other websites stay blocked.
- Desktop: the PDF engine is a separate file next to the page, so the app starts faster.
- fflate 0.8.3 (fixes a possible endless loop on damaged ZIP files).

**Fixed**
- Linux: the AppImage could crash at start (core dump) or take very long on some graphics drivers. Nib-E now starts WebKitGTK without the DMA-BUF renderer, and after a crashed start it switches to software drawing by itself (also forced with `NIB_SAFE_GRAPHICS=1`). The release build now starts the Linux app once on a virtual screen and stops if it crashes.

## 0.5.1

**Microsoft Store**
- Store edition: built with each release (once the Store identity is set up). It has no "Get the latest version" link, because the Store installs updates; Settings and About say "Microsoft Store edition".
- Store package fixes: no wide-tile requirement (310×310 tile removed), artifact contains the unpacked files and `test-local.ps1` to try the Store edition on your own PC before uploading.
- Store listing texts (English, German), age-rating answers and runFullTrust explanation in `store/STORE-LISTING.md`; five 1920×1080 screenshots in `store/screenshots/` (made by `scripts/screenshots.py` from the real app with made-up files).
- Website: "Get Nib-E from the Microsoft Store" becomes the main Windows button once the GitHub variable `MS_STORE_ID` is set; the GitHub installer moves below it. Release notes link the Store too.
- Privacy page: Microsoft Store section and publisher note.

**Changed**
- Toolbox is a plain list grouped into Write, Pages, Protect, Convert, Study and App, with one-colour icons instead of coloured tiles.
- Tool names: Content editor, Form filling & signature, Form builder, Annotations, Stamp library, PDF redaction, Page manager, File merger, Size reducer, Password lock, Image export, Image to PDF, Safety report. Planned tools: Text recognition, Office conversion, Version diff, Measuring tool, Certificate signing.
- Study note backups are `.nibe` files (`.nib` is an Apple developer file type). Older `.nib` backups still open.
- "Beta" removed from the app, the website headings and release titles. Version numbers are plain (0.5.1).
- Published as "Axiomate Technologies" (placeholder name, one command to change: `npm run publisher:set -- "Name"`). Shown in About, the website footer, installer details and the legal page.
- Website pictures retaken with the new names.

**Fixed**
- Release workflow: the final "publish" step found no installers ("no assets to download") because the hidden draft release was looked up by its tag, which drafts don't have yet. Every step now uses the release id; the installers are built with `tauri build` and uploaded by the workflow itself (no third-party upload action), a missing upload stops the run with a clear message, and a failed run of the same version cleans up its old draft.
- Releases are published as "latest", so the website's download links (`/releases/latest`) work. GitHub leaves pre-releases out of that link.

## 0.5.0-beta

**Publishing**
- Website builds and publishes itself on every push (GitHub Actions); the built app is no longer stored in the repository.
- One-button releases: Actions → Release → enter a version → installers for Windows, macOS and Linux with SHA-256 fingerprints, published when all builds succeed. The version lives only in `package.json`.
- Microsoft Store package (MSIX) built with each release once the Store identity is set (see STORE.md).
- SECURITY.md (private security reports), legal notice and privacy page template (`docs/legal.html`).
- Download page: illustrated two-click guide for the Windows first-start warning.

**Changed**
- Tool names in Nib-E's own words (Toolbox, Fill in & sign, Make a fillable form, Black out (redact), Pages, Merge files…); "not affiliated" note in About and on the website.
- Warning next to "Turn redacted pages into images" while that option is being investigated.

**Fixed (safety)**
- A redacted page could be saved with a damaged picture (reported: the page showed garbage or nothing in other readers). Nib-E now checks every JPEG picture it writes (structure and decoding) during redaction and before every Save; a damaged result is never written, the original stays unchanged, and a clear message appears. A redaction picture that comes out damaged is encoded again, or stored as PNG. Files that were already damaged when opened can still be saved.

**New**
- **Nib-E**: new name, part of the Desk-E family (file names, app name, website). Saved data from 0.4 is kept.
- **Help menu** (top right): Help and tour, Keyboard shortcuts, What's new, Send feedback, Privacy and safe mode, About.
- **Send feedback**: choose Something broke / Confusing / Idea / General opinion, describe it, optionally add technical details (version, browser, system; never files). Opens the project's GitHub issue form filled in, or copies the text. Nib-E itself sends nothing.
- **Light / dark switch**: Settings → Appearance (Automatic, Light, Dark).
- **Logo opens the Nib-E home page** (the website landing page) in a new tab. The desktop app and the offline single file have no home page, so there it opens a new Nib-E window or tab.

- **Feedback and survey** go to the Google feedback form (Help → Send feedback copies your text and opens the form; Help → Take the survey). No account needed.

**Changed**
- Website: download warnings in a clearly visible box.
- Desktop app: closing one window no longer closes the others; dropped files open in the window they were dropped on.


## 0.4.0-beta

**New**
- **Desktop app** (Windows, macOS, Linux) built with Tauri. No network permission at all; files are read and written only when you pick them (Open/Save window, drag and drop, "Open with Nib"). Opens PDFs from the file manager, keeps one window, asks before closing unsaved work. Installers are built by GitHub Actions (`.github/workflows/desktop.yml`); they are unsigned, the download page explains the first-start warning.
- **Save menu** (arrow next to Save): Save, Save as, Export (PDF with my notes, flattened PDF, only my notes, pages as images, text), Print, Restore earlier version.
- **Save writes over the opened file** (desktop app, Chrome, Edge) instead of making a copy. The new version is checked before it replaces the old one, and the previous version is kept (one per file, can be turned off in Settings) and can be restored from the Save menu. Signed PDFs warn before saving over them.
- **Save window instead of Downloads**: Open and Save use the system windows where the browser has them. Firefox and Safari still download; Nib explains how to choose a folder there.
- **Print** with page range, with or without your marks and note pages.
- **Study library**: in study mode your marks and notes are kept on this device as you write; the book file is not touched. Opening the same book again restores everything and jumps to the page where you stopped. "Continue studying" list on the start screen, notes backup (.nib) for other devices.
- **Write notes into the book** (study option): Save puts marks and note pages into the PDF itself, with Nib's editable copy inside, so the notes travel with the file and stay editable when reopened in Nib.
- **Crash recovery**: unsaved changes are copied to this device every few seconds and offered back after a crash or an accidental close.
- **Pen feel**: Precise, Balanced (default), Smooth. In the pen options and in Settings.
- **Phones**: tool bar across the bottom, all tools as a sheet, study mode as PDF/Notes tabs, 100 % interface size, 44 px touch targets, touch and hold to select a mark, two fingers scroll while the pen is on.
- **Network: none** for the web version too: the page's security rules (CSP) block every connection. Shown in Settings → Privacy.
- Settings → Version (Nib never checks for updates by itself; the desktop app has a "Get the latest version" button that opens the website in your browser).
- MIT licence.

**Changed**
- The pen smooths much less by default (it used to over-correct handwriting). Old strokes keep their look.
- The "Add my notes?" question when saving is gone: study notes are kept automatically, and Export → PDF with my notes adds them to a copy.
- The top bar adapts to the window width in every browser engine (it overflowed in Safari and the desktop app).
- Tablets start with the side panels closed.

**Fixed**
- Top bar buttons cut off on narrow windows with a big interface size in WebKit.


## 0.3.0-beta

**New**
- Tabs: several PDFs open at once (up to 8). Unsaved changes are kept per tab; closing asks to save. The browser also asks before closing with unsaved work.
- Rename a file by double-clicking its name in the top bar; Save uses that name.
- "Fill in this form?" card: detected boxes are shown only after you say yes (or later in Fill & Sign).
- Custom stamps: a drag-and-drop stamp designer (text, date, box, circle, line, logo) and PNG stamps, kept in the browser.
- Help tour (opens on first start, then under **?**): introduction, privacy, files, forms, drawing, study mode, redaction, tips.
- Settings: interface size 100–200 % (default 150 %), spelling on/off and language, forget saved data.
- Spelling check while typing; right-click shows suggestions.
- Notebook pages switch between lined, grid and blank.
- Tools button in the top bar shows or hides the tools panel.
- Landing page and app for GitHub Pages (`docs/`).

**Changed**
- Nib starts empty (the example worksheet is gone). Save, Study and Full page wait until a file is open.
- Interface is 50 % bigger by default.
- Study notes are no longer added to the saved PDF automatically: tick *Add my notes* when saving.
- Dropping several PDFs opens each in its own tab (hold Shift to add the pages to the open file instead).
- `Esc` while typing keeps the text (Undo removes it).

**Fixed**
- Full page showed a blank screen when only one file was open.
- Full page now works with study mode: PDF and notebook side by side, a *Notes* button to show or hide the notebook without leaving full page.
- Form detection now also runs on PDFs that already have some real form fields (fields already there are skipped). This was why later pages of some forms got no boxes.
- Empty decorative frames and a grey subtitle above a heading rule are no longer taken for fill-in places.
- Redacting several times no longer adds "(redacted)" to the name each time.
- Opening a new file no longer closes the current one.

## 0.2.0

Form-box detection, text tool, select tool, smoother pen, redaction, tools panel, comments, stamps, compress, protect, export images, study mode, full page.

## 0.1.0

First version: viewer with safe mode, page tools, pen, highlighter, signature, real form filling.
