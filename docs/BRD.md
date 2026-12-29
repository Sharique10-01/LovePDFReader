# LovePDFReader: Business Requirements Document (BRD)

| Field | Value |
|---|---|
| Version | 1.27 |
| Status | Approved for build |
| Last updated | 2026-12-26 |

> **How this document is used:** every change request is first added, removed or modified here (and logged in the Change Log at the bottom), and only then implemented. If the code and this document disagree, this document wins until it is updated.

---

## 1. Vision

A PDF reader that makes reading a PDF feel like studying a real book: you highlight with colored markers, stick notes on pages, write chapter summaries, and all of it is organized into a personal notebook you can jump back from. It works on laptop, tablet and phone, remembers where you stopped, and can set the mood with colored lighting themes and soothing background sounds.

## 2. Users and roles

| Role | Description |
|---|---|
| **Master (Admin)** | One account. Creates, disables and deletes users, resets passwords, sets each user's upload limit. Also a reader. |
| **Reader** | Created by the Admin only. Logs in, uploads their own PDFs, reads and annotates. |

- **BR-1.1** Public self sign-up is disabled. Only the Admin can create accounts.
- **BR-1.2** Each user can see and change **only their own** PDFs, highlights, notes, summaries and progress (enforced at the database level).
- **BR-1.3** The Admin **cannot** read other users' PDFs or notes. The Admin sees only account information and storage usage.
- **BR-1.4** Login with email and password. "Forgot password" is handled by the Admin resetting it.

## 3. Platforms

- **BR-2.1** One responsive web app for laptop, tablet and phone.
- **BR-2.2** Installable on devices as a PWA (Progressive Web App).
- **BR-2.3** Hosted online. Data syncs across all of a user's devices.
- **BR-2.4 Phone and tablet polish (Stage 6A):** every screen (sign-in, library, reader with each panel, summary editor, Notebook page, account, admin) is checked on a small phone (360 × 640), a large phone (390 × 844), a tablet upright (768 × 1024), a tablet sideways (1024 × 768 and 1180 × 820) and a laptop. On each:
  - nothing runs off the side or needs sideways scrolling;
  - buttons are big enough to tap (about 40 px or more on touch screens; a mouse can keep the smaller sizes);
  - panels shown as bottom sheets on phones fit the screen and stay clear of the notch and the home bar;
  - the on-screen keyboard does not hide the field being typed in: bottom sheets and the highlight bar move up above it;
  - turning the device keeps the reading position, and a tablet held sideways starts in double page (BR-4.3).
  - the reader toolbar fits on one line without overlapping: the buttons always keep their full size and the book title gives way (shortened with "…"). On a tablet held upright (narrower than 900 px), Full window moves into the Lighting panel, as on phones (BR-4.18). (Fixed in Stage 6A: on tablets and some laptop widths the buttons slid over the page number.)
- **BR-2.5 Installable app (Stage 6B):** the app can be added to the home screen or desktop and opens in its own window, without the browser bar:
  - an app name, icons (including a maskable icon and an Apple touch icon), theme colour, and it opens to the library;
  - the app's own files are kept on the device, so it starts quickly and opens without internet. Books, notes and sign-in still need the internet; offline, the app says "You're offline" instead of showing a blank page. A signed-in user opening the app offline goes straight to the app rather than waiting on the network (fixed in Stage 6C: it showed "Loading…" for about 8 seconds), and the account details load once the connection is back;
  - when a new version is deployed, the app shows "A new version is ready" with a **Reload** button, rather than reloading by itself in the middle of reading;
  - the Account page has an **Install app** option: on Chrome and Edge it uses the browser's install prompt; on iPhone and iPad, which have no prompt, it shows how (Share, then Add to Home Screen). Once installed, it says so instead;
  - only the app's own files are kept on the device; books, notes and account data are never stored by the offline cache (NFR-2). The browser checks for a new version each time the app opens.
- **BR-2.6 Final deploy (Stage 6C):** production checks before version 1.0:
  - Vercel settings and Supabase sign-in settings (site URL, redirect URLs) point to the live address, and every database migration has been run;
  - basic security headers (no framing by other sites, no content-type guessing, a strict referrer policy, and no camera, microphone or location access);
  - the PDF viewer code loads only when a book is opened or uploaded, so the library loads faster (the first download roughly halves);
  - a final check of the live site on a phone and a laptop;
  - the steps are kept as a release checklist in the README, and the Account page shows the app's version (1.0.0), so you can see which version a device is running after an update.

## 4. Library and PDFs

- **BR-3.1** Users upload PDFs to their own private library.
- **BR-3.2** Only PDFs with selectable text are supported in v1. Scanned or image PDFs open but cannot be highlighted (no OCR in v1).
- **BR-3.3** The library shows title, cover thumbnail (page 1), progress %, and last opened date. Most recently opened PDFs come first.
- **BR-3.4** Users can rename and delete their PDFs. Deleting a PDF deletes its annotations.
- **BR-3.5** Each user has an upload storage limit set by the Admin (default: 200 MB).
- **BR-3.6** Max file size per PDF: 50 MB.

## 5. Reading experience

### 5.1 Page modes
- **BR-4.1** Single page mode.
- **BR-4.2** Double page (book spread) mode, laid out like a printed book: page 1 (cover) alone, then 2–3, 4–5, and so on.
- **BR-4.3** On phones, single page mode only. On tablets, double page is the default in landscape. The device's default applies until the user taps **Single** or **Double** on that device; changing a theme or a sound does not count as choosing a page mode. (Fixed in Stage 6A: before, any preference change locked the page mode to Single.)
- **BR-4.4** Zoom in, zoom out, fit width, fit page.
- **BR-4.5** Navigation: next/previous page, go to page number, table of contents (from the PDF outline when present), swipe on touch devices, arrow keys on laptop.
- **BR-4.5a** Floating **Previous** (bottom-left) and **Next** (bottom-right) buttons stay on screen over the page at all times, so the reader never has to scroll back up to turn the page. Moving to a new page starts it at the top.
- **BR-4.5b Phones and tablets turn pages by swiping (v1.27):** on phones and on touch-screen tablets the floating Previous/Next buttons are not shown; swiping left or right turns the page (BR-4.5). Laptops, including touch-screen laptops used with a mouse, keep the buttons.
  - Without the buttons, the space kept under the page for them goes too, so the page uses the whole reading area. A page shorter than the screen sits in the middle of it rather than at the top.
  - Swiping also works when the page is zoomed wider than the screen: once scrolled to the page's left or right edge, a further swipe that way turns the page. The new page starts at its top-left.
  - The first time a book is opened on a touch screen, a short hint says "Swipe left or right to turn the page".

### 5.2 Continue reading and Pause
- **BR-4.6** The current page and position are saved automatically while reading and synced to the account.
- **BR-4.7** Opening a PDF on any device resumes at the last saved position.
- **BR-4.8** A **Pause** button ends the reading session, saves the position immediately, and records reading time.
- **BR-4.9** Reading sessions (start, end, duration, pages) are stored per user and PDF for future stats.

### 5.2a Full window (Stage R2)

- *A page-turn animation was tried in v1.19 and removed in v1.20; pages change instantly.*
- **BR-4.18 Full window:** a **Full window** button in the reader toolbar (and the F key) hides the toolbar, the progress bar and the phone page bar so only the book shows, using the browser's full screen where it can. The page turners stay, faded until used. A small "Exit full window" button appears when the mouse moves or the screen is tapped near the top, and Esc also exits. Panels close on entering. On phones the Full window button is in the Lighting panel (View), to keep the toolbar uncrowded.

### 5.3 Lighting and color themes
- **BR-4.10** Themes are colored, not only black and white. Presets:
  - **Paper / Sepia**: warm cream page
  - **Warm Night Light**: amber tint, reduced blue light
  - **Study Focus**: soft blue-green tint
  - **Midnight**: dark background, readable warm-toned text
  - **Gradient moods** (e.g. Dusk, Forest, Ocean): colored gradient around the page with a matching page tint
- **BR-4.11** Custom theme: the user picks page tint, background (solid or gradient), and brightness.
- **BR-4.12** Text must stay sharp and readable in every theme.
- **BR-4.13** The chosen theme is remembered per user (and optionally per PDF).

### 5.4 Ambient sounds (optional, off by default)
- **BR-4.14** Background sounds: Rain, Fireplace, Café, Forest, Ocean, Night crickets, Soft piano.
- **BR-4.15** Mix several sounds with individual volume sliders.
- **BR-4.16** Mood presets by reading type, e.g. *Novel – Cozy*, *Study – Focus*, *Fantasy – Mystic*.
- **BR-4.17** Sound choices are remembered per user. Only free, royalty-free (CC0 or Pixabay licence) audio is used.
- **BR-4.19 How the sounds are made:** every sound is generated in the browser (Web Audio), so there are no audio files to host or license and it works offline. Any sound can later be replaced by a CC0 recording without changing the panel.
- **BR-4.20 Sounds panel (Stage 5A):** a **Sounds** button in the reader toolbar opens a panel listing the seven sounds. Each has an on/off switch and its own volume slider; there is a master volume and a **Stop all** button. Nothing plays until the user turns a sound on (BR-4.14 "off by default"); browsers require that first tap anyway. Sounds fade in and out (about 1 s) rather than starting or stopping abruptly. The toolbar button shows when something is playing.
- **BR-4.21 When sounds stop:** sounds fade out on **Pause** and resume when reading continues; they stop when leaving the reader, and quieten while the browser tab is hidden. The mix (which sounds are on, each volume, master volume) is saved in the user's preferences and restored next time, but restored sounds wait for a tap ("Resume sounds") rather than starting on their own.
- **BR-4.22 Mood presets (Stage 5B):** preset cards at the top of the Sounds panel, each setting a sound mix and a matching lighting theme in one tap:
  - **Novel – Cozy:** Fireplace + soft Rain, *Warm Night Light*
  - **Study – Focus:** Rain + Café murmur, *Study Focus*
  - **Fantasy – Mystic:** Forest + Night crickets + Soft piano, *Dusk*
  - **Seaside:** Ocean + a little wind (a quiet Forest, which carries the wind), *Ocean*
  Tapping the active preset again turns its sounds off (the theme stays). Changing any sound's switch or slider afterwards shows the mix as "Custom" (the master volume does not). Choosing a preset replaces the sounds that were on. Presets are remembered like any other mix; a remembered preset waits for Play like any remembered mix (BR-4.21).

## 6. Highlighters

- **BR-5.1** Four highlighter colors, each mapped to a notebook section:

| Color | Section |
|---|---|
| 🔴 Red | **Critical** |
| 🟡 Yellow | **Do Not Forget** |
| 🟢 Green | **Something New** |
| 🔵 Blue | **Remember This** |

- **BR-5.2** Select text, then pick a color to highlight. Works with mouse and touch.
- **BR-5.3** Each highlight stores: text, color/section, page number, chapter (if known), position on the page, created date, and an optional comment.
- **BR-5.4** Highlights stay correctly positioned at any zoom, page mode, theme or device.
- **BR-5.5** Users can change a highlight's color (moving it to another section), add or edit its comment, or delete it.
- **BR-5.6** After text is selected, a small bar appears just above the selection with the 4 colours (each labelled with its section) and Copy. On phones the bar sits at the bottom of the screen so it never fights the phone's own selection menu. A highlight is saved immediately; there is no Save step.
- **BR-5.7** Tapping an existing highlight opens the same bar with its colour ticked, plus Comment and Delete. Highlights are drawn under the text as soft colour bands, so text stays readable and selectable in every lighting theme. **Only a highlight with a comment** shows a small **pushpin** (like 📌), in the highlight's own colour, at the end of its first line; highlights without a comment are just the colour band. Tapping the pin opens the highlight and its comment. In the Notebook, the same pin marks entries that have a comment.
- **BR-5.7a** The bar for a tapped highlight also shows what was saved: the section's colour and name, the page, the **highlighted text** (long passages scroll), and the **comment** with its pin if there is one (tap the comment to edit it).
- **BR-5.8** Highlights save to the account, so they appear on every device. If saving fails, the user sees a message and the highlight is removed rather than silently lost later.

## 7. Sticky notes

- **BR-6.1** Three sticky note colors, each mapped to a notebook section:

| Color | Section |
|---|---|
| 🟠 Orange | **Critical** |
| 🟢 Green | **New & Important** |
| 🟡 Yellow | **Do Not Forget** |

- **BR-6.2** A sticky note is placed by tapping a point on the page. It shows a **pin** at that point.
- **BR-6.3** Each note has a **header** (title) and a **body**.
- **BR-6.4** After it is saved, the note **folds** into a small colored tab near the pin.
- **BR-6.5** When a note is open, a **leader line** connects it to the exact point it refers to.
- **BR-6.6** Users can unfold, edit, move, recolor and delete notes.
- **BR-6.7 Placing a note (Stage 3A):** a **Note** button in the reader toolbar turns on note mode (the button stays highlighted and a hint says "Tap the page where the note belongs"). The next tap on a page places the pin there and opens an empty note; note mode then switches off. Esc or tapping the Note button again cancels.
- **BR-6.8 The open note:** a small card on the page, beside the pin (or below or above it when the page is too narrow), with the three colour buttons, a header field, a body field, and Save, Cancel and Delete. On phones the card fits within the page width. Saving with an empty header and body is not allowed. Cancelling a brand-new note removes it.
- **BR-6.9 Folded note:** a **dot pin** in the note's colour (a round head tilted up and to the right, its needle showing) **pierces the top-right corner** of a small coloured tab showing the start of the header; the needle's tip is on the exact point. Tapping the pin or the tab unfolds the note; a Fold button folds it again. Whether a note is folded is saved, so it looks the same on every device.
- **BR-6.10 Leader line:** while a note is open, its pin pierces the **top-right corner of the card**, and a thin line in the note's colour runs from the card to a small dot marking the exact point.
- **BR-6.11 Moving:** an open note is moved by dragging its top strip, and the point can be dragged to a new place: the pin of a folded note, or the point's dot of an open one (the tab, card and leader line follow). Both new places are saved and stay within the page. A short tap on the pin still opens a folded note.
- **BR-6.12** Notes save to the account. If saving a change fails, the user sees a message and the change is undone; if saving a new note fails, it stays open with what was typed so Save can be pressed again. Deleting shows "Note deleted" with Undo.

## 8. Notebook (study view)

- **BR-7.1** A notebook panel lists everything, grouped into sections:
  - Highlights: Critical, Do Not Forget, Something New, Remember This
  - Sticky notes: Critical, New & Important, Do Not Forget
  - Chapter summaries
- **BR-7.2** Each entry shows its header or text snippet and **page number**.
- **BR-7.3** Clicking a highlight jumps to its page and briefly flashes it.
- **BR-7.4** Clicking a sticky note opens the PDF at that page, unfolds the note and shows its leader line.
- **BR-7.5** Filter by PDF, section and chapter. Sort by page or by date.
- **BR-7.6** Search across all of a user's highlights, notes and summaries.
- **BR-7.7 Notebook panel in the reader (Stage 2B):** a Notebook button in the reader toolbar opens a panel (a bottom sheet on phones) with this book's highlights:
  - Filter chips: All, plus one per section with its count. "All" shows the four sections as groups, in the order Critical, Do Not Forget, Something New, Remember This.
  - Sort by page (default) or newest first.
  - Each entry shows the colour, the highlighted text (up to 3 lines), its comment if any, and "p. N · chapter".
  - Tapping an entry turns to that page, scrolls the highlight into view and flashes it (BR-7.3). On phones the sheet closes so the page can be seen.
  - With no highlights yet, the panel explains how to make one.
  - Only one side panel (Contents, Notebook, Lighting) is open at a time.
- **BR-7.8 Notebook page (Stage 2C):** a **Notebook** tab in the main navigation (top bar on computers, bottom tab bar on phones) opens all of the user's highlights from every book:
  - Filters: book (All books or one), section chips with counts, and chapter (once a book is chosen). Sort: by book and page, or newest first.
  - A search box matches highlight text and comments (not case-sensitive) as you type.
  - Entries are grouped by section, as in the reader panel, and also show the book's title.
  - Tapping an entry opens the book at that page and flashes the highlight (BR-7.3).
  - Friendly messages when there are no highlights yet, or nothing matches the filters.
  - Searching sticky notes and summaries joins this search when those features arrive (Phases 3 and 4).
- **BR-7.9 Sticky notes in the Notebook (Stage 3B):** the reader's Notebook panel and the Notebook page also list sticky notes, in their own sections Critical, New & Important and Do Not Forget, after the highlight sections. Each entry shows the header, the body (up to 3 lines) and the page. Section chips, book and chapter filters, sorting and search (header and body) work for notes as for highlights. Tapping a note opens the book at that page, unfolds the note, scrolls it into view, flashes it and shows its leader line (BR-7.4). Highlight and note sections share names (e.g. Critical), so note chips and sections are marked as notes with a square swatch under a "Sticky notes" heading. A note records the chapter it was placed in, like a highlight.
- **BR-7.10 Summaries in the Notebook page (Stage 4B):** written summaries (not empty ones) appear in a **Summaries** section after the sticky notes, with their own chip and count.
  - Each entry shows the title, "Chapter" or "Concept", the first lines of the summary as plain text, the book, the page range and when it was last edited.
  - Search matches summary titles and text. The book filter applies; a chapter summary counts as being in its own chapter for the chapter filter, while concepts show only when no chapter is chosen. "By book and page" uses the first page (concepts last); "Newest first" uses the last edited date.
  - Tapping one opens the book with the Summaries panel showing that summary, at its first page if it has one.
  - The page header counts summaries too, e.g. "8 highlights, 3 notes and 2 summaries across 2 books".

## 9. Chapter summaries

- **BR-8.1** Users write their own summaries (no AI in v1).
- **BR-8.2** A summary can belong to a **chapter** or to a user-named **concept**.
- **BR-8.3** The chapter list is pre-filled from the PDF's table of contents when available. Users can add, rename and remove chapters or concepts.
- **BR-8.4** Each summary records its page range (optional) and last edited date.
- **BR-8.5** Basic text formatting: headings, bold, bullet lists.
- **BR-8.6 Summaries panel (Stage 4A):** a **Summaries** button in the reader toolbar opens a panel (a bottom sheet on phones), one at a time with the other panels:
  - Lists the book's chapters from its table of contents (top level), each marked "Not written" until it has a summary, plus the user's own concepts and any chapters they added. Books with no contents start with an empty list and an "Add" button.
  - "Add chapter or concept" asks for a name and the kind. Chapters and concepts can be renamed and removed (removing asks first). Removing a chapter that comes from the contents only clears its summary; it stays in the list as "Not written".
  - Tapping one opens its editor: title, optional page range (from–to, pre-filled for contents chapters), and the summary text with a small toolbar for **Heading**, **Bold** and **Bullet list**. The text is stored as simple Markdown and shown formatted when not editing.
  - Saves automatically a moment after typing stops, and when leaving the editor; shows "Saved" or "Couldn't save, retrying". Each summary shows when it was last edited.
  - The current chapter (where the reader is) is marked, and "Go to page" jumps to a summary's first page.

## 10. Export

- **BR-9.1** Export a PDF's notebook (highlights, notes, summaries) as Markdown and as a printable PDF revision sheet.
- **BR-9.2 Where (Stage 4C):** an **Export** button with two choices, "Markdown file" and "Revision sheet (print or save as PDF)":
  - on the Notebook page once a book is chosen (with All books it explains "Pick a book to export");
  - in the reader's Notebook panel, for the open book.
- **BR-9.3 What is exported:** the whole book's notebook, whatever the filters: the book title and export date; **summaries** (chapters in book order, then concepts, with page ranges and formatting); **highlights** by section (Critical, Do Not Forget, Something New, Remember This) in page order, each with its text, page, chapter and comment; **sticky notes** by section, each with header, body and page. Empty sections are left out.
- **BR-9.4 Markdown file:** downloads as "<book title> – notebook.md", readable in any notes app.
- **BR-9.5 Revision sheet:** opens a clean, print-ready page (A4, no app menus, colour markers that print) with a "Print or save as PDF" button that opens the browser's print dialog, and a Back button.

## 11. Admin panel

- **BR-10.1** Admin-only page: list users (email, name, role, status, storage used / limit, last login).
- **BR-10.2** Create user (email, name, temporary password).
- **BR-10.3** Reset a user's password, disable or enable, delete user (and all their data).
- **BR-10.4** Change a user's storage limit.

## 12. Non-functional requirements

- **NFR-1 Cost:** runs on free tiers (Supabase Free, Vercel Hobby) during v1.
- **NFR-2 Security:** private storage bucket; database row-level security on every table; admin actions run server-side; the service/secret key is never shipped to the browser or committed to git.
- **NFR-3 Performance:** open a 300-page PDF and show page 1 within ~3 s on broadband; render pages lazily.
- **NFR-4 Responsiveness:** usable from 360 px wide phones up to desktop.
- **NFR-5 Data safety:** annotations auto-save; no "save" button is needed.

## 12a. Visual design ("Quiet Shelf", approved 2026-12-26)

Reference: the approved design preview (claude.ai artifact *LovePDFReader UI preview: clean and modern*).

- **DS-1 Style:** clean and modern. White surfaces on a cool light-grey background, generous spacing, rounded corners (8–16 px), soft shadows. No emoji in the interface; simple line icons.
- **DS-2 Colours:** background `#F7F7F8`, surface `#FFFFFF`, text `#18181B`, secondary text `#52525B` / `#71717A`, borders `#E4E4E7`, one accent **indigo `#4F46E5`** (hover `#4338CA`, soft `#EEF2FF`). The highlighter and sticky-note colours (BRD 6, 7) are used only for annotations.
- **DS-3 Type:** Inter for the interface; a book serif (Source Serif 4) for reading-related text such as page previews.
- **DS-4 Desktop navigation:** top bar with logo, tabs (Library, Notebook once Phase 2 ships, Admin for the admin), and an account menu with sign out.
- **DS-5 Phone navigation:** compact top bar plus a bottom tab bar (Library, Notebook once Phase 2 ships, Admin for the admin, Account).
- **DS-6 Sign in:** large fields, a show/hide password button, no auto-capitalisation on the email field.
- **DS-7 Library:** a "Continue reading" card for the most recently opened book that is not finished (cover, page, progress, when it was last read, Resume); a cover grid with thin progress bars; sort by Recent / Title / Progress (remembered on the device); Upload button; storage used. Rename and Delete sit in a per-book "more" menu instead of always-visible buttons. Uploads in progress show as a placeholder card. The chapter name on the card comes later, once chapter tracking exists.
- **DS-8 Reader:** clean toolbar (back, title and chapter, page box, Single/Double switch, Contents, Lighting, Pause); lighting panel with visual swatches; floating Prev/Next; progress strip. On phones the page **fits the screen width by default**, with round Prev/Next buttons and a bottom bar showing "Page X of Y · %".
- **DS-8a Reader details:** the toolbar shows the current chapter under the title (from the PDF's contents). Zoom controls sit in the toolbar on wide screens and move into the Lighting panel below 1150 px wide. On phones the Contents and Lighting panels open as bottom sheets over a dimmed backdrop (tap outside to close), tapping "Page X of Y" jumps to a page, and pages are clipped so the invisible text layer can never make a page look oversized. Space is kept under the pages so the floating Prev/Next never cover them.
- **DS-9 Touch:** every tap target is at least 44 px.

## 13. Out of scope for v1 (possible later)

- AI chapter summaries
- OCR for scanned PDFs
- Flashcard or revision mode from highlights
- Page-flip animation
- Sharing PDFs or notes between users
- Native app-store apps or a desktop .exe
- Reading stats dashboard (data is collected from v1, UI comes later)
- Reading books without internet (the app opens offline, but books and notes need a connection)

## 14. Technical architecture

| Layer | Choice |
|---|---|
| Frontend | React + TypeScript + Vite |
| PDF engine | PDF.js (pdfjs-dist) |
| Backend: auth, database, storage | Supabase (Postgres, Auth, Storage, Edge Functions) |
| Admin operations | Supabase Edge Function using the service key server-side |
| Hosting | Vercel (auto-deploy from GitHub) |
| Audio | Web Audio, sounds generated in the browser (BR-4.19) |
| PWA | vite-plugin-pwa |

**Known limits:** Supabase Free gives 500 MB database and 1 GB file storage, and pauses after about 7 days of inactivity (the first load after a pause is slow).

### 14.1 Data model

| Table | Purpose |
|---|---|
| `profiles` | One row per user: name, role (`admin` / `reader`), status, storage limit |
| `documents` | Uploaded PDFs: title, storage path, size, page count, fingerprint, cover thumbnail (small JPEG) |
| `reading_progress` | Last page and position per user and PDF |
| `reading_sessions` | Start, end, duration and pages per session |
| `highlights` | Color/section, text, page, position rectangles, comment |
| `sticky_notes` | Color/section, header, body, page, chapter, anchor point, note position, folded state |
| `chapter_summaries` | Chapter or concept, page range, summary text |
| `user_preferences` | Theme, custom theme, page mode, sounds |

Positions are stored in **PDF page coordinates** (normalized 0–1), so annotations stay accurate at any zoom or screen size.

## 15. Delivery phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Repo, app scaffold, Supabase setup, login, Admin creates users | ✅ Done |
| 1 | Library and upload, reader (single/double page), themes, resume and Pause, first deploy | ✅ Done |
| 1R | **UI redesign to the approved Quiet Shelf design (section 12a)**, in 3 stages, each verified before the next:<br>**Stage 1:** design foundation (colours, fonts, icons), new navigation (desktop top bar, phone tab bar), sign-in and admin restyle<br>**Stage 2:** library redesign (Continue reading card, cover grid, sort, phone layout)<br>**Stage 3:** reader redesign (toolbar, lighting panel, phone fit-to-width, bottom page bar) and fix of the oversized page on phones | ✅ Done |
| 2 | Highlighters and notebook with jump-to-highlight, in 3 stages:<br>**Stage 2A:** highlighting in the reader (select text, colour bar, highlights drawn on the page, tap one to recolour, comment or delete)<br>**Stage 2B:** Notebook panel in the reader (the book's highlights grouped by section, tap to jump and flash)<br>**Stage 2C:** Notebook page for all books (filter by book, section and chapter; sort by page or date; search highlight text and comments) | ✅ Done |
| 3 | Sticky notes, in 2 stages:<br>**Stage 3A:** sticky notes on the page (Note mode, pin, card with header and body, fold, leader line, move, recolour, delete)<br>**Stage 3B:** sticky notes in the Notebook panel and Notebook page, with search, and opening a note from the notebook | ✅ Done |
| 4 | Chapter summaries, search and export, in 3 stages:<br>**Stage 4A:** Summaries panel in the reader (chapters pre-filled from the contents, add concepts, write and format summaries, page range, last edited)<br>**Stage 4B:** summaries on the Notebook page and in its search (BR-7.6)<br>**Stage 4C:** export a book's notebook as Markdown and as a printable revision sheet (BR-9.1) | ✅ Done (pushed) |
| R2 | Reading extras: full window mode (BR-4.18) | ✅ Done (pushed) |
| 5 | Ambient sounds and mood presets, in 2 stages:<br>**Stage 5A:** sound engine and Sounds panel (seven generated sounds, per-sound and master volume, fades, stop on Pause and on leaving, mix remembered) (BR-4.19 to 4.21)<br>**Stage 5B:** mood presets that set sounds and theme together (BR-4.22) | ✅ Done (pushed) |
| 6 | Phone and tablet polish, PWA install, final deploy, in 3 stages:<br>**Stage 6A:** phone and tablet polish on every screen (BR-2.4)<br>**Stage 6B:** installable app: icons, offline start, update prompt, Install app option (BR-2.5)<br>**Stage 6C:** final deploy checks, security headers, lighter first load, version 1.0 (BR-2.6) | Stage 6A, 6B ✅ pushed · Stage 6C built, awaiting your check |

---

## Change Log

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-20 | Initial BRD from brainstorming sessions. |
| 1.1 | 2026-12-20 | Phase 0 done. Clarified double-page layout (cover alone, then pairs), library sort order, and that cover thumbnails are stored with each document. Phase 1 started. |
| 1.2 | 2026-12-20 | Added BR-4.5a: floating Previous/Next buttons at the bottom-left and bottom-right of the reading area. |
| 1.3 | 2026-12-26 | Approved the Quiet Shelf visual design (new section 12a). Added phase 1R, a 3-stage UI redesign; phone reader fits page width by default (DS-8). |
| 1.4 | 2026-12-26 | Redesign Stage 1 done. Stage 2 started; DS-7 detailed: per-book more menu for Rename/Delete, sort remembered per device, upload placeholder, chapter on the Continue card deferred. |
| 1.5 | 2026-12-26 | Stage 2 done. Stage 3 (reader redesign) built; added DS-8a with the reader details, including the phone oversized-page fix. |
| 1.6 | 2026-12-26 | Phase 1 and the redesign done and deployed. Phase 2 split into stages 2A–2C; added BR-5.6–5.8 (colour bar, editing a highlight, saving). |
| 1.7 | 2026-12-26 | Stage 2A done and pushed. Stage 2B started; added BR-7.7 (Notebook panel in the reader). |
| 1.8 | 2026-12-26 | BR-5.7: a commented highlight shows a pushpin in its own colour instead of a dot; tapping the pin opens it. |
| 1.9 | 2026-12-26 | BR-5.7: every highlight shows its pin, not only commented ones. |
| 1.10 | 2026-12-26 | BR-5.7 decided: the pin appears only on highlights that have a comment (replaces 1.9). |
| 1.11 | 2026-12-26 | Stage 2B done and pushed. Stage 2C started; added BR-7.8 (Notebook page for all books). |
| 1.12 | 2026-12-26 | Phase 2 done and pushed. Phase 3 split into stages 3A and 3B; added BR-6.7–6.12 (placing, editing, folding, leader line, moving and saving notes) and BR-7.9 (notes in the Notebook). |
| 1.13 | 2026-12-26 | Stage 3A done and pushed. Stage 3B started; BR-7.9 detailed (note sections marked as notes, flash on open); sticky notes gain a chapter (migration 0004). |
| 1.14 | 2026-12-26 | Phase 3 done and pushed. Sticky notes use a round dot pin, tilted so its needle shows, that can be dragged to a new point (BR-6.9, BR-6.11). Phase 4 split into stages 4A–4C; added BR-8.6 (Summaries panel). |
| 1.15 | 2026-12-26 | The note's pin pierces the top-right corner of its tab or card; an open note's point is shown by a small dot at the end of the leader line, which can be dragged (BR-6.9–6.11). |
| 1.16 | 2026-12-26 | Added BR-5.7a: tapping a highlight shows its text, colour, section and comment in the bar. Toolbar zoom moves into the Lighting panel below 1360 px wide to make room for the Summaries button. |
| 1.17 | 2026-12-26 | Stage 4A done and pushed. Stage 4B started; added BR-7.10 (summaries on the Notebook page and in its search). |
| 1.18 | 2026-12-26 | Stage 4B done and pushed. Stage 4C started; added BR-9.2–9.5 (export button, contents, Markdown file, printable revision sheet). |
| 1.19 | 2026-12-26 | Stage 4C built. Added stage R2 with BR-4.10 (page-flip animation in double-page mode, a plain paper sheet so it is smooth) and BR-4.11 (full window mode). |
| 1.20 | 2026-12-26 | Removed the page-turn animation (BR-4.10) at the user's request; Stage R2 is now full window mode only. |
| 1.21 | 2026-12-26 | Phase 4 and R2 pushed. Full window renumbered BR-4.18 (BR-4.10/4.11 are themes). Phase 5 planned in 2 stages: BR-4.19 (generated sounds), BR-4.20 (Sounds panel), BR-4.21 (when sounds stop, remembered mix), BR-4.22 (mood presets). |
| 1.22 | 2026-12-26 | Stage 5A pushed. Stage 5B started: BR-4.22 clarified (Seaside wind comes from a quiet Forest; a preset replaces the sounds that were on; master volume keeps the preset; a remembered preset waits for Play). |
| 1.23 | 2026-12-26 | Phase 5 pushed. Phase 6 planned in 3 stages: BR-2.4 (phone and tablet polish), BR-2.5 (installable app), BR-2.6 (final deploy). Offline reading of books added to out of scope. Audio in the architecture table corrected to Web Audio. |
| 1.24 | 2026-12-26 | Stage 6A findings: BR-4.3 page-mode default fixed (a theme or sound change no longer locks Single page); BR-2.4 detail on keyboard and touch tap sizes; reader toolbar overlap fixed (the buttons keep their size and the title gives way). |
| 1.25 | 2026-12-26 | Stage 6A pushed. Stage 6B started: BR-2.5 detail (Install app shows when already installed; the offline cache holds only the app's own files, never books, notes or account data; the app checks for a new version on each open). |
| 1.26 | 2026-12-26 | Stage 6B pushed. Stage 6C started: BR-2.6 detail (headers also block camera, microphone and location; the PDF engine also loads on upload; release checklist in the README; the Account page shows the version). BR-2.5: opening the app offline no longer waits about 8 s on "Loading…". |
| 1.27 | 2026-12-29 | Added BR-4.5b at the user's request: no Prev/Next buttons on phones and tablets (swipe instead), the page fills the reading area and sits in the middle, swiping works when zoomed in, and a one-time swipe hint. |
