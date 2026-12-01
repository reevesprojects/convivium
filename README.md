# Convivium

A comparative translation studio for classical and world literature.

Inspired by [Bibliothekai](https://bibliothekai.ktema.org/) ([GitHub](https://github.com/davidmreed/bibliothekai)), **Convivium** is a zero-build digital humanities platform designed for deep philological analysis and side-by-side comparison of **86 landmark works** across **1,100+ historical and modern translations**—spanning Ancient Greek, Latin, Biblical Hebrew, Sanskrit, Akkadian, Classical Chinese, Classical Persian, and medieval-to-modern European languages.

---

## Key Features

- **60-Second "Find My Translation" Matchmaker (`🎯`)**: A guided blind taste test per work (with optional Verse/Prose & Era filters and Web Speech audio playback) that scores your preferences across 4–5 passages and reveals your #1 and #2 best-fit translations with plain-English reasoning and direct borrow/buy/free links.
- **Book-Page Continuous Preview ("Page Feel" Mode)**: Switch alongside Parallel and Interlinear to read two chosen translations side-by-side as naturally typeset book spreads (with drop caps, continuous prose paragraphs or stanza breaks, reading-feel pacing stats, and **🔊 Listen** audio previews).
- **Edition Buyer's Guide & Famous Cruxes**: Every work's overview plots all translations across 4 style axes (*Modernity*, *Rhythm*, *Fidelity*, *Concision*), awards **"Best For…"** badges (*Best First-Time Read*, *Best for Study*, *Best Read Aloud*, *Best Free Edition*), and spotlights **Famous Cruxes** (e.g., *polytropos*, *mēnis*, *hwæt*, *carpe diem*).
- **Personal Reading List & Cross-Work Taste Profile (`📖 My List`)**: Pick your chosen edition on any work (*Want to Read* / *Reading* / *Finished*) and let Convivium build your cross-work taste fingerprint to recommend matching translators across all 86 works.
- **Shareable Comparison & Verdict Cards (`🃏`)**: Select 2–4 translations on any passage, optionally mark your chosen pick, and export a formatted Reddit/Discord Markdown snippet, direct studio link, or PNG comparison card via HTML5 Canvas.
- **Parallel Text Studio**: Compare multiple translations alongside the original source text with synchronized row highlighting, sticky source column (`📌 Pin Original`), chronological column sorting (`⏳ Sort by Year`), column reordering, and shareable URL state (`?section=...&editions=...&segment=...`).
- **Interlinear / Stacked Mode**: Toggle seamlessly between multi-column parallel columns and an interleaved verse-by-verse comparative card layout without losing active translators, passage section, or selected verse.
- **Active-Column & Baseline Lexical Diff**: Visualize shared lexical stems vs. distinct translator vocabulary across *active* columns—or pin any translation (or the literal gloss) as a **Baseline** to inspect divergences and word-count compression.
- **Meter & Scansion Engine**: Inspect line-level metrical scansions where annotated and reference metrical schemas (Dactylic Hexameter, Phalaecian Hendecasyllabics, Elegiac Couplets, Iambic Trimeter, Sapphic Stanzas, Greater Asclepiadean, Terza Rima, Alexandrines, Old English Alliterative Verse, and Iambic Pentameter).
- **Dockable Scholarly Commentary Drawer**: Click or press `Enter` on any verse to inspect manuscript variants (*apparatus criticus*), Logeion/LSJ lexicon breakdowns, commentary notes, Prev/Next verse stepping, citation link copying, and auto-saved personal study notes—with side-by-side docking on wide desktop displays.
- **Translation Arena (`⚔️`)**: Blind pairwise matchups between anonymous translations with persistent ELO leaderboards per work and one-click deep links back into the Parallel Studio.
- **Custom Text & Column Studio**: Align brand-new texts locally, edit saved custom works, or **inject your own translation column directly onto any of the 86 built-in works** for classroom workshops and translation seminars.
- **Diacritic-Insensitive Multi-Corpus Search**: Press `Ctrl+K` or `/` to search polytonic Greek, Latin, Hebrew, translations, authors, translators, and your own study notes with accent-insensitive highlighting and keyboard navigation (`↑`/`↓`/`Enter`).
- **Fast Lazy-Loaded Shards & Offline PWA**: Boots instantaneously from a compact catalog manifest while lazy-loading language shards on demand, with a Service Worker + Web App Manifest for offline reading and JSON/Markdown note backup.

---

## Corpus Overview (86 Landmark Works Across 5 Language Shards)

| Corpus Shard | Languages Covered | Representative Works |
| :--- | :--- | :--- |
| **Greek (`greek.js`)** | Ancient, Epic, Aeolic, Attic & Koine Greek | Homer (*Odyssey*, *Iliad*), Hesiod (*Works and Days*, *Theogony*), Sappho (*Fr. 31*), Aeschylus (*Agamemnon*), Sophocles (*Oedipus Rex*, *Antigone*), Euripides (*Medea*, *Bacchae*), Herodotus, Thucydides, Plato (*Republic*, *Symposium*, *Apology*), Aristotle (*Politics*, *Poetics*, *Nicomachean Ethics*), Epictetus, Marcus Aurelius, *Gospel of John* |
| **Latin (`latin.js`)** | Classical & Late Antique Latin | Virgil (*Aeneid*, *Georgics*, *Eclogues* — Lee, Fairclough Loeb, Ferry, Day Lewis, Slavitt, Kline, Mackail), Lucretius, Catullus, Cicero (*In Catilinam I*, *De Amicitia*), Horace (*Odes*), Ovid (*Metamorphoses*), Seneca (*De Brevitate Vitae*), Tacitus, Juvenal, Boethius, Augustine (*Confessions*) |
| **Near Eastern & Asian (`nearEastern.js`)** | Biblical Hebrew, Akkadian, Sanskrit, Classical Chinese, Persian | *Epic of Gilgamesh*, *Genesis*, *Book of Job*, *Psalms*, *Bhagavad Gita*, Kalidasa (*Shakuntala*), Laozi (*Tao Te Ching*), Sun Tzu (*The Art of War*), Omar Khayyam (*Rubaiyat*) |
| **Medieval & Renaissance (`medievalRenaissance.js`)** | Old/Middle/Early Modern English, Italian, Old/Renaissance French, Spanish, Portuguese, Scholastic Latin | *Beowulf*, *Sir Gawain*, Chaucer (*Canterbury Tales*), *Song of Roland*, Marie de France, Villon, Montaigne, Dante (*Inferno*, *Purgatorio*, *Paradiso*), Petrarch, Boccaccio, Machiavelli (*The Prince*), Aquinas, Camões (*Os Lusíadas*), Cervantes (*Don Quixote*), Shakespeare, Milton |
| **Modern Classics (`modern.js`)** | French, German, Russian, Italian, Spanish, Norwegian | Molière (*Tartuffe*), Voltaire (*Candide*), Baudelaire (*Les Fleurs du mal*), Rimbaud, Proust, Goethe (*Faust*), Rilke, Kafka, Pushkin (*Eugene Onegin*), Dostoevsky, Tolstoy, Chekhov, Leopardi, Ibsen (*A Doll's House*) |

---

## Getting Started

### Prerequisites

- Any modern web browser supporting ES Modules and CSS Custom Properties.
- Zero build tools, bundlers, or external runtime dependencies required.

### Running Locally

```bash
git clone <repository-url>
cd convivium

# Serve with Python:
python -m http.server 8000

# Or with Node:
npx serve .
```

Then open `http://localhost:8000` in your browser.

---

## Keyboard Shortcuts

- `Ctrl + K` or `/` : Open Global Corpus & Verse Search (`↑` / `↓` / `Enter` to navigate results)
- `↑` / `↓` (in Parallel Studio) : Step through verses with live commentary synchronization
- `Enter` / `Space` (on focused verse or lexicon word) : Open Commentary Drawer or Lexicon Popover
- `Escape` : Close active modal, popover, or commentary drawer

---

## Project Structure

```
convivium/
├── index.html                    # Main application shell
├── manifest.webmanifest          # Installable PWA manifest
├── sw.js                         # Offline stale-while-revalidate Service Worker
├── css/
│   ├── main.css                  # Design tokens, themes, RTL & accessibility rules
│   ├── components.css            # Cards, pills, collections, modals, dockable drawer, toasts
│   └── comparison.css            # Parallel studio grid, sticky source, interlinear, diff, Arena
├── js/
│   ├── app.js                    # Router, view lifecycle cleanup, Bookmarks & Notes view
│   ├── data/
│   │   ├── catalogManifest.js    # Compact 86-work metadata manifest for fast startup
│   │   ├── texts.js              # Full corpus barrel export
│   │   ├── texts/                # On-demand language shards (greek, latin, nearEastern, medievalRenaissance, modern)
│   │   ├── authors.js            # Author biographies, eras, and genres
│   │   ├── translators.js        # Curated & dynamically synthesized 1,100+ translator profiles
│   │   └── isbns.js              # Verified ISBN-13 reference registry
│   ├── services/
│   │   ├── corpusLoader.js       # Dynamic shard loader & custom translation column merger
│   │   ├── studioHelpers.js      # URL state sync, section deep-linking, lexicon word popovers
│   │   ├── storage.js            # LocalStorage persistence, custom columns, JSON/Markdown backup
│   │   ├── search.js             # Diacritic-insensitive corpus & personal-note search + highlighter
│   │   ├── diff.js               # Active-column & baseline lexical stem variance engine
│   │   ├── scansion.js           # Classical & vernacular meter reference & scansion formatter
│   │   ├── externalLinks.js      # Perseus, Sefaria, Gutenberg, Standard Ebooks, WorldCat links
│   │   └── utils.js              # HTML escaping, century-aware date parser, RTL/lang metadata, toasts
│   └── components/
│       ├── catalogView.js        # Collections, timeline slider, language filter, paginated translators
│       ├── parallelView.js       # Multi-column studio, chronological sort, baseline diff, sticky source
│       ├── interlinearView.js    # Stacked verse comparison with full studio feature parity
│       ├── detailView.js         # Work, Author, and Translator detail profiles
│       ├── commentaryDrawer.js   # Slide-out / dockable apparatus, lexicon, & personal notes panel
│       ├── arenaView.js          # Blind pairwise translation battles & ELO leaderboard
│       ├── searchModal.js        # Debounced global search modal with keyboard navigation
│       ├── settingsModal.js      # Themes, typography, layout preferences, & JSON/Markdown backup
│       └── importModal.js        # Custom text alignment, editing, & built-in work column injector
├── LICENSE                       # BSD 3-Clause License
└── README.md                     # Documentation
```

---

## License

BSD 3-Clause License — Copyright (c) 2026, Benjamin Reeves. See [LICENSE](LICENSE) for full text.
