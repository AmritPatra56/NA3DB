# NA3DB

**A search engine for the 3D structures of DNA and RNA.** Live at **[a.na3db.org](https://a.na3db.org)**.

Every entry is a real molecule whose structure was measured in a lab and
published. NA3DB puts 21,553 of them behind one search box, so you can:

- **find** them by id, molecule, author, organism, ion, ligand or a piece of sequence
- **paste** a list of PDB ids and get just those
- **narrow** them by how they were measured and what shape they take
- **see** every base pair three ways: as a sequence with brackets (1D), as a
  secondary structure drawing (2D) and as a model in space (3D), with 1D and 2D
  linked so a base you point at lights up in both
- **read** any one in full, compare chains with the same sequence, and **download** the data

**21,553 structures · 671 million atoms · 18,486 with a 2D drawing · 96 NtC classes**

Where the data comes from:

| what | from |
| --- | --- |
| the entries: molecules, authors, ligands, atoms | the [Protein Data Bank](https://www.rcsb.org/) |
| the backbone shape (NtC, CANA, confal) | [DNATCO](https://dnatco.datmos.org/) |
| the base pairs and their NAPASCO scores | NApair |
| the 2D drawings | [R2DT](https://github.com/r2dt-bio/R2DT), drawn from NApair's pairs |
| the 3D view | [Moorhen](https://moorhen.org/), in the reader's browser |

**Now:** the full archive Kuba annotated is loaded: 21,553 structures, live since 13 December 2026.

## Contents

**Using the website**

1. [Search in one minute](#1-search-in-one-minute)
2. [Step by step](#2-step-by-step)
3. [The structure page](#3-the-structure-page)
4. [Reading the pictures](#4-reading-the-pictures): 1D, 2D, 3D, the linked view, arcs, the sequence map, the conformation colours
5. [The words on the screen](#5-the-words-on-the-screen)
6. [Getting the data out](#6-getting-the-data-out)

**Running your own copy**

7. [Set it up in five commands](#7-set-it-up-in-five-commands)
8. [Day to day](#8-day-to-day): run, test, load the real data, change the schema
9. [Shipping to a.na3db.org](#9-shipping-to-ana3dborg): updates, the server, the full load, backups

**How it works inside**

10. [Where everything lives](#10-where-everything-lives)
11. [Adding a filter or a column](#11-adding-a-filter-or-a-column)
12. [The search box](#12-the-search-box)
13. [API reference](#13-api-reference)
14. [Speed](#14-speed)
15. [Not done yet](#15-not-done-yet)

---

# Using the website

## 1. Search in one minute

Type one thing in the box. It looks in the id, title, authors, molecule
names, source organisms and modified nucleotides all at once.

| you type | you get |
| --- | --- |
| `119D` | the structure with that PDB id, listed first |
| `tRNA` | 2,206 structures of transfer RNA |
| `ribozyme` | 262 structures of RNA that acts as an enzyme |
| `Z-DNA` | 102 structures of left-handed DNA |
| `Escherichia coli` | 2,733 structures from *E. coli* |
| `Leonard` | 33 structures by authors of that name |
| `PSU` | 1,208 structures containing pseudouridine |

The **Ligand** box in the filters finds what is bound: `SAM` gives 131
structures, `MG` gives 7,275 with a magnesium ion.

Two more ways in:

- **A list of ids.** Press `Paste a list of IDs` under the box, paste or drop
  a `.txt` or `.csv` file (up to 1,000 ids, any separators). Each id turns
  green if NA3DB has it and red if not, before you search.
- **A piece of sequence.** In `Filters`, under **Sequence search**, type at
  least 4 letters of one RNA or DNA chain, like `GGAUCC`. U and T count the
  same, and `N` is any base, `R` is A or G, `Y` is C or U, so `GNRA` finds
  every GNRA loop. Each result shows where it matched.

Good to know:

- **Capitals never matter.**
- **Punctuation is optional:** `zdna` finds `Z-DNA`.
- **It finds text inside words:** `tRNA` also finds `tRNApro`.
- **Quotes ask for an exact phrase:** `"yeast tRNA"`.
- **A typo is not corrected silently:** `ribozime` finds nothing and offers
  `ribozyme (262)` as a link.

Below the box on the front page, five **Browse** cards ask simple questions,
so you can build a search without typing. Each row has a count and a `Yes`
button:

| question | rows |
| --- | --- |
| What is it made of? | DNA, RNA, Protein |
| Where is it from? | Eukaryotes, Bacteria, Archaea, Viruses, Chemically synthesised, and the top organisms of each |
| How was it solved? | X-ray, Electron microscopy, NMR, each split by resolution |
| Is it modified? | Modified nucleotides, Chemically modified nucleic acid analogs (PNA, LNA...) |
| What is bound to it? | Ions, Ligands, Water |

**Ions or ligands?** A bound molecule with no carbon is an ion (`MG`, `ZN`,
`SO4`, `CL`); one with carbon is a ligand (`GOL`, `ATP`, `SAM`). Water is
on its own.

No login and no tracking. Nothing is loaded from another site until you open
the 3D view.

## 2. Step by step

Works the same on a laptop and a phone.

1. **Search.** Type in the box. The number under it tells you how many
   structures match before you press `Search`.
2. **Narrow it down.** Press `Filters`: method, polymer type, organism,
   ligand, confal score and more. The button at the bottom says how many you
   will get (`Show 50 results`), so you never land on an empty page.
   `Contains | Excludes` next to the box turns the whole search round.
3. **See what is on.** Each filter in use is a chip above the results, like
   `Experimental method: X-ray ×`. Press `×` to drop it.
4. **Pick a view** at the top: `Grid` (small tiles), `Cards` (the facts, the
   default) or `Lines` (one row each). Change the order with `Sort`. The empty
   frame on each card and tile is kept for a picture of the 3D structure.
   `Best match` is the default order: whole-word and whole-phrase matches first.
5. **Open a structure.** Press anywhere on a card, tile or line. The arc picture
   of its base pairs, with a full-screen view, is on the structure page. See [The structure page](#3-the-structure-page).
6. **Share it.** Copy the address. Your search, filters, order, page and view
   are all in the link, so whoever opens it sees exactly what you saw.

## 3. The structure page

`/structure/1B23` holds everything about one entry, in coloured groups.

| group | section | what is there |
| --- | --- | --- |
| Views | Views | the base pairs as 1D, 2D or 3D, and the Linked view. See [Reading the pictures](#4-reading-the-pictures) |
| Overview | Overview | title, method, date, resolution, authors, sizes |
| Composition | Molecules | each polymer, its chains and sequence, a copy button and a `FASTA` download |
| | Sources | where each molecule came from: Natural, Expressed or Synthetic |
| | Modified nucleotides | each code, its name, chain and positions |
| | Ions and ligands | each ion and small molecule, linked to its RCSB page |
| Structure | Base pairs | the arc picture, counts by kind, the pair families, bases that pair with more than one other (`3 bases: A9 A13 A22`), each pair's NAPASCO score, a `CSV` download |
| | Conformation | confal score and percentile, and every NtC step grouped by shape, each colour named |
| | Sequence map | sequence, backbone shape and every base pair on one ruler |
| | Same sequence | every other chain in NA3DB with exactly this sequence, and a side-by-side comparison |
| References | Citation | the primary paper, with DOI and PubMed links, and `Save reference` (RIS or BibTeX) |
| | Links and downloads | RCSB, FASTA, base pairs as CSV, the report, the entry as JSON |

- **The sidebar** lists the sections and marks the one you are reading. On a
  phone it becomes a row of chips under the top bar.
- **Every section has its own link**, like `/structure/1B23#base-pairs`, to put
  in a paper or an email.
- **An empty section stays in the list, greyed out.** "None recorded" is a
  fact about the entry too.
- **On each section's band**, `?` explains the terms and the chevron folds it.

## 4. Reading the pictures

### Views: 1D, 2D and 3D

The **Views** section at the top of a structure page shows the base pairs
three ways. Pick one and it opens below.

| view | what you see |
| --- | --- |
| **1D** | the sequence with every base pair in bracket rows (read it like the [Sequence map](#sequence-map) below). Point at a base to see what it pairs with. |
| **2D** | the secondary structure of one chain, drawn by R2DT from this entry's own NApair pairs. Where pairs cross, the main helices are drawn first and the crossing pairs as pseudoknots. Tick a pair group to show or hide it, zoom with `−` and `+`, drag to move. |
| **3D** | the model in Moorhen. It is downloaded from RCSB and its base pairs are found in your browser, so it only loads when you ask for it. |
| **Linked view** | 1D and 2D side by side. Point at or tap a base in one and it lights up, with its partners, in the other. |

- **Type or NAPASCO** above the views picks the colours: by pair type (the
  same colours as the arcs below), or by NAPASCO score in shades of red,
  grey meaning no score.
- **Enlarge views** gives them the whole page; `Back` or `Esc` returns.
- 3D will join the linked view later.
- Some entries have no 2D drawing, when R2DT cannot draw them (for example the
  DNA triplex `136D`). The page says so.

### Arc picture

The molecule is a straight line, 5′ on the left, 3′ on the right. Each base
pair is an arc joining its two bases.

| you see | it means |
| --- | --- |
| green arc | cWW Watson–Crick pair (A–U or A–T, G–C) |
| orange arc | cWW G–U wobble |
| purple arc | any other pair (Others) |
| nested arcs | a stem: bases pairing in a row |
| crossing arcs | a pseudoknot or a long-range contact |
| dark dot on the line | a modified nucleotide |
| gap in the line | a new strand, named under it |

Full screen adds every pair in a list, a chip per family (press `tWH` to see
only those), a plain-words line for the pair under your pointer, and zoom.
Close enough, the letters appear.

### Sequence map

One ruler, one column per nucleotide. From top to bottom:

1. **Bars:** the backbone shape (NtC step) to the next nucleotide. Colour is
   the shape, height is the confal score.
2. **seq:** the sequence. Lower case is a modified nucleotide.
3. **Bracket rows:** the base pairs, **one row per Leontis–Westhof family**.

```
seq   G C U G A c G U A A C A G C
WC    ( ( ( . . . . . . . . ) ) )     G–C and A–U
cWW   . . . ( . . . ) . . . . . .     other cis Watson–Crick, here a G·U wobble
tHS   . . . . ( . [ . . ) . ] . .     [ ] crosses ( )
tHS   . . . . . . . . . ( . . . )     A10's second tHS pair, so a second row
```

How to read it:

- **The row name** is c or t (cis or trans), then the edge of the left
  nucleotide, then the edge of the right one: **W** Watson–Crick,
  **H** Hoogsteen, **S** sugar. So `tHS` is a trans pair, Hoogsteen edge on
  the left, sugar edge on the right.
- **Order of rows:** `WC` first (canonical G–C and A–U), then `cWW` (other cis
  Watson–Crick pairs, such as G·U), then the other families. A family with no
  pairs in the entry gets no row.
- **`(` and its matching `)`** are the two nucleotides of one pair.
- **A pair that crosses another** in the same row takes `[ ]`, then `{ }`, then `< >`.
- **A nucleotide pairs once per row.** A second pair of the same family goes
  to an extra row of that name at the bottom, its name in italics.
- **A dot** means no pair of that kind. In the downloaded text, `&` separates strands.

The page has the same guide under **How to read the map**, with a picture.

### Conformation colours

Every step between two neighbouring nucleotides gets an NtC class (like
`AA00`), and every NtC class belongs to one of 15 shape groups (CANA). The
colours are DNATCO's, as https://dnatco.datmos.org draws them, so a figure
means the same here as there (`public/cana.js`).

- **Colour is the conformer class:** yellow A-form, pale blue B-form, deep
  blue BII, cyan minor B, green Z-form, magenta intercalated, red opened,
  orange syn, light grey no class.
- **Two halves** mark a transition, read 5′ to 3′ (`A-B` is A then B).
- **An empty box** is a step with no class.

The Conformation section lists the steps by family, each colour with its
name, and the full key is under **How the colours work**. Class meanings follow
[Černý et al. 2020](https://doi.org/10.1093/nar/gkaa383).

### Same sequence

Every chain in NA3DB with exactly this sequence, letter for letter (plain A,
C, G, T or U only). Pick any two to compare their base pairs, the backbone
shape of each step and the chemistry of each nucleotide, position by
position. A nucleotide one of them does not model is never counted as a
difference.

## 5. The words on the screen

| word | what it means |
| --- | --- |
| **PDB id** | The four-character name a structure was published under, like `1B23`. Permanent and citable. |
| **Resolution** | How much detail was measured, in ångström. **Lower is better**: 1.5 Å shows single atoms, 3.5 Å little more than the shape. |
| **Experimental method** | How the shape was measured: X-ray diffraction, NMR or electron microscopy. |
| **Polymer type** | What the entry is made of: `DNA`, `RNA`, `DNA/RNA`, or one of those with a protein, such as `Protein/RNA`. |
| **Modified nucleotide** | A building block that is not one of the usual bases, nearly always a chemical change to one. `PSU` (pseudouridine) is the most common. |
| **Ion** | A bound molecule with no carbon in it: a metal like `MG` (magnesium, needed for RNA to fold), or a small inorganic one like `SO4`. |
| **Ligand** | A bound molecule with carbon in it: a cofactor (`SAM`), a drug, or something from the crystal like glycerol (`GOL`). Water is counted on its own. |
| **Nucleic acid analog** | A chemically changed backbone or sugar, not only a changed base: PNA, LNA, phosphorothioate, mirror-image L-RNA and others. |
| **Base pair** | Two bases held together by hydrogen bonds. |
| **NApair** | The program that finds and names every base pair in a structure. All pairs on NA3DB come from it. |
| **NAPASCO** | A score from 0 to 100 for how well a pair matches known, well-made pairs. Each pair is rated *preferred*, *of concern*, or *not applicable* when it has no score. |
| **R2DT** | The program that draws the 2D secondary structure from the pairs. |
| **Leontis–Westhof family** | How two bases pair: which edge of each touches (**W**atson–Crick, **H**oogsteen, **S**ugar) and whether it is **c**is or **t**rans. `cWW` is the classic pair. Twelve families in all. |
| **NtC class** | The shape of one step between two neighbouring nucleotides, one of 96, such as `AA00`. From DNATCO. |
| **CANA class** | A group of similar NtC classes, one of 15, such as `AAA` (A-form). Each has its own colour. |
| **Confal score** | 0 to 100, how closely the steps match known shapes. High means usual geometry; low means unusual, a real finding or a modelling problem. |
| **FASTA** | The standard text format for sequences. Any sequence tool reads it. |

## 6. Getting the data out

| what | where |
| --- | --- |
| sequences | `FASTA` button, for one molecule or the whole entry |
| base pairs | `CSV` button in Base pairs |
| sequence map | `Download notation` in Sequence map |
| a reference | `Save reference` in Citations: RIS (EndNote, Zotero, Mendeley) or BibTeX |
| a list of results | the Report icon: pick your fields, then `Download CSV` for one table (Structures, Molecules, Ligands) or `Download all (ZIP)`, which adds the base pairs as dot-bracket |
| anything, by script | the [API](#13-api-reference) |

From Python:

```python
import pandas as pd
pairs = pd.read_csv("https://a.na3db.org/api/entries/119D/base_pairs?format=csv")
```

---

# Running your own copy

## 7. Set it up in five commands

You need **Node 24+** and **PostgreSQL 16+**. Everything else comes from npm
(Express and `pg`, and React and Vite for the pages).

This gives a working copy with 120 sample entries. No structure files needed.

```bash
# 1. PostgreSQL, one role, two databases it owns
sudo apt install -y postgresql postgresql-client
sudo -u postgres psql -c "CREATE ROLE na3db LOGIN PASSWORD 'pick_a_password'"
sudo -u postgres psql -c "CREATE DATABASE na3db      OWNER na3db"
sudo -u postgres psql -c "CREATE DATABASE na3db_test OWNER na3db"

# 2. Config: put your password in .env as DB_PASSWORD,
#    then in .env.test set DB_NAME=na3db_test
cp .env.example .env
cp .env .env.test

# 3. Build the tables in both
npm install
node --env-file-if-exists=.env      db/migrate.mjs
node --env-file-if-exists=.env.test db/migrate.mjs

# 4. Load the sample data into both
psql -h localhost -U na3db -d na3db      -f db/seed.sql
psql -h localhost -U na3db -d na3db_test -f db/seed.sql

# 5. Build the pages, test, then run
(cd client && npm install && npm run build)
npm test
(cd client && npm test)
npm run dev
```

Open <http://localhost:4000>. You should see **Entries (120)**.

This gets you everything but the 3D view, which needs 114 MB of viewer files
that are not in git and a folder of annotated CIF files to read: both are in
[The 3D viewer](#the-3d-viewer). Until then the 3D tab says the viewer is not
installed; the rest of the site does not depend on it.

**If something goes wrong:**

| you see | fix |
| --- | --- |
| the 3D tab says the viewer is not installed | `public/moorhen` is empty: see [The 3D viewer](#the-3d-viewer) |
| 3D loads but the pane stays blank over plain HTTP | cross-origin isolation needs HTTPS or localhost |
| `npm test` says `no password supplied` | `.env.test` is missing or has no `DB_PASSWORD` |
| `permission denied for schema public` | the role does not own the database (step 1) |
| the server stops with `client/dist/index.html` missing | build the pages first: `cd client && npm run build` |
| a blank page | `DB_NAME` in `.env` must be `na3db`, not `na3db_test` |
| filters work but the search box finds nothing | the search index is stale: `psql -d na3db -c "REFRESH MATERIALIZED VIEW doc"` |

`.env` and `.env.test` hold the password, so git ignores them. Only
`.env.example` is committed.

### Why two databases

```
na3db        the website    npm run dev / npm start   reads .env       the real data
na3db_test   the tests      npm test                  reads .env.test  the 120 sample entries, never changed
```

Every number the tests expect is counted from those 120 entries. Point the
tests at the real data and most of them fail, because they would be
measuring something else. The two files differ in one line, `DB_NAME`.

### A read-only account for the website

The website only ever reads. On the server it logs in as `na3db_web`, an
account that can read every table and change nothing, so a bug or an attack
through a page cannot alter or delete data. The loader and `db/migrate.mjs`
keep using the owner account.

```bash
# once per database, as a superuser (creating a role needs one)
sudo -u postgres psql -d na3db < db/web_role.sql
sudo -u postgres psql -d na3db -c '\password na3db_web'
```

Then set `DB_USER=na3db_web` and its `DB_PASSWORD` for the website only.
Tables added by later migrations are readable without running it again.
`db/web_role.test.js` checks the account reads everything and writes nothing;
it runs when `.env.test` also has `WEB_DB_USER` and `WEB_DB_PASSWORD`, and is
skipped otherwise.

## 8. Day to day

**Run.** `npm run dev` restarts the server on every change; `npm start` runs
it once. Port 4000 by default, or `PORT=5000 npm run dev`. A value set in the
shell wins over `.env`.

**Work on the pages.** Express serves the built pages from `client/dist`, so
after a change in `client/` either rebuild (`cd client && npm run build`) or
run Vite beside the server for live reload:

```bash
npm run dev                  # Express on :4000
cd client && npm run dev     # Vite on :5173, forwards /api and the files to :4000
```

Open <http://localhost:5173>. `API_TARGET=http://localhost:4001 npm run dev`
points Vite at another server.

**Test.** Against real code, no mocks of the database:

```bash
npm test                     # server: about 770 tests on na3db_test
cd client && npm test        # pages: about 270 Vitest tests, no database
cd client && npm run lint    # ESLint
npm run e2e                  # the site in a real browser (Playwright), desktop and phone
deploy/check.sh              # all of the above plus the loader tests, in order; stops at the first failure
```

**Run `deploy/check.sh` before every merge and every deploy.**

| file | checks |
| --- | --- |
| `search.test.js` | filtering, paging, ordering, validation, indexes |
| `server.test.js` | every route, status codes, formats, private files stay private |
| `contents.test.js` | what each section of the structure page shows, the NtC grouping |
| `equivalence.test.js` | 150+ filter combinations, checked against an older independent implementation |
| `errors.test.js` | 503 vs 500, HTML vs JSON, nothing leaks |
| `arcs.test.js`, `assembly.test.js` | the arc picture and biological assemblies |
| `seqmap.test.js`, `sameseq.test.js` | the sequence map and the chain comparison |
| `suggest.test.js`, `taxonomy.test.js` | "Did you mean", suggestions, organism names |
| `report.test.js`, `zip.test.js` | the report tables and the ZIP |
| `layout2d.test.js`, `pick.test.js` | the 2D layouts and picking a pair |
| `db/napair_rules.test.js` | the NApair data rules |
| `theme.test.js`, `arrow.test.js` | both dark-theme blocks agree, one arrow everywhere |
| `client/test/` | the React helpers, hooks and pages |
| `e2e/` | whole pages in a real browser: landing, search, structure, downloads, errors |

**Load the real data.** The structures come from CIF files that are not in
this repository: one `{id}_annotated.cif` per entry, holding the structure,
its DNATCO conformers and its NApair base pairs together (older `{id}.cif`
files work too). Load the NApair curated reference set first, once: every
base pair is checked against it.

```bash
python3 db/load_napair_curated.py --file ndb-bp-ext-curated.cif            # first, once
python3 db/load_cif.py --backup backups --cif /path/to/1b23_annotated.cif  # one file first, prints a check
python3 db/load_cif.py --backup backups --cif-dir /path/to/cif_files       # all of them
python3 db/load_cif.py --backup backups --reload --cif /path/to/6wlo_annotated.cif   # redo one finished file
```

Anything a file could not give (a table skipped, an entry kept out, an entry
with no atoms or no pairs) is listed in `load-report-<date>.tsv`, or the file
named with `--report`. A clean run writes no report.

It writes to `na3db` only, never `na3db_test`. **It dumps the database into
the `--backup` folder before it changes anything**, and does not start if the
dump fails; to undo a whole load, restore that dump. `--no-backup` skips it,
for scratch databases only.

**The site stays usable while it runs.** Each structure is saved in one go,
together with its "finished" mark: visitors see a structure complete or not
at all, and with `--reload` they keep seeing the old version until the new
one is in. A run that stops leaves no half structure; run it again and
finished files are skipped. Use `--reload` to redo a finished file on purpose;
running it plain would add its rows twice. `db/test_load_safety.py` checks
all of this against the test database
(`python3 -m unittest db/test_load_safety.py`).

Then check the pairs against the data rules:

```bash
node --env-file=.env db/check_napair.mjs                               # lists what breaks
```

NApair pairs kept in separate `*_napair.cif` files (the older way) load with
`load_napair.py`, after the curated set:

```bash
python3 db/load_napair.py --dir /path/to/napair_files                  # all of them
python3 db/load_napair.py --dir /path/to/napair_files --only 1A4D,5J8B # just these
python3 db/load_napair.py --dir /path/to/napair_files --reload         # replace ones already loaded
```

**Then the 2D drawings.** R2DT draws them from the pairs already loaded, so
this comes after the pairs. The group drawings start from the single-chain
drawings in the database, so load those before making the groups. Making them
is slow; loading them is quick.

```bash
python3 db/make_layouts_2d.py --cifs /path/to/cif_files --out layouts --jobs 8   # 1. one RNA chain at a time
python3 db/load_layouts_2d.py --dir layouts                                      # 2. into the database
python3 db/make_group_layouts_2d.py --out layouts --jobs 8                       # 3. strands that pair together, like duplexes
python3 db/load_layouts_2d.py --dir layouts                                      # 4. into the database again
```

A stopped run can be started again: drawings already made are kept, and so are
the chains that could not be drawn (written in `layouts/log.tsv` and
`layouts/log_groups.tsv`), so they are not tried again. `--retry` tries those
again. A layout file the database refuses is listed, and the others still load.

So the full order for new data is: the curated set, `load_cif.py`, the 2D
scripts in the order above, then the files below.

**Draw the pictures.** Every structure gets one picture, drawn the same way by
`db/render_thumbnails.py` and served from `public/assets/thumbs/<ID>.png`: the
nucleic acid as a cartoon, RNA blue and DNA orange with the strands a shade
apart, stood upright on its longest axis, and any protein behind it as a pale
ghost. It needs PyMOL, which is not a dependency of the website and is
installed on its own:

```bash
python3 -m venv .pmvenv && .pmvenv/bin/pip install pymol-open-source numpy
.pmvenv/bin/python db/render_thumbnails.py \
    --cif-dir /path/to/dnatco_files --out public/assets/thumbs
```

About one second for a duplex and up to a minute for a ribosome, so the whole
set takes a few hours. **If a run stops, run it again:** a structure whose
picture is already there is skipped. `--force` redraws it anyway, `--cif one.cif`
does a single file, `--limit 20` does enough to look at.

An entry with no picture yet shows the empty slot it showed before, so the set
can be filled in while the site is running. What the picture shows, and the
three rules that keep the set comparable, are in the file's own opening
comment.

After a load that brings new entries, refresh the files built from the data:

```bash
node --env-file=.env db/fetch_taxonomy.mjs     # taxonomy.json: organism names from NCBI
node --env-file=.env db/fetch_citations.mjs    # caches papers from RCSB, Crossref, PubMed
node --env-file=.env db/build_citations.mjs    # citations.json: one checked reference per entry
```

**Change the schema.** Add the next numbered file to `db/migrations/`, like
`029_what_it_does.sql`, then run:

```bash
node --env-file-if-exists=.env db/migrate.mjs
```

It applies only what has not run yet, each in a transaction. **Never edit a
migration that has already run**: the databases will not see the edit. Add a
new one instead.

## 9. Shipping to a.na3db.org

1. Run `deploy/check.sh` on the laptop. Everything must pass.
2. Commit on the feature branch, fast-forward `main` to it, push both.
3. On the server, run:

   ```bash
   /opt/na3db/main/app/deploy/update.sh
   ```

   It pulls `main`, builds a new image (the React pages are built inside it),
   restarts the app and checks `/api/health`. The database is not touched. If
   the new version does not answer, it prints the two commands that bring the
   previous one back.
4. The build pushes part of the database out of RAM, so read it back in
   (about 30 min; the site works meanwhile, first visits are slower):

   ```bash
   podman exec -i na3db-main-db psql -U na3db -d na3db -X -f - < /opt/na3db/main/app/db/prewarm.sql
   ```

| file | what it does |
| --- | --- |
| `deploy/update.sh` | the update above |
| `deploy/build_viewer_assets.sh` | builds the 3D viewer's 114 MB into `public/moorhen`, before an update |
| `deploy/backup.sh` | a database dump into `/data/backups`, every Sunday night and after each data load, keeping the newest 4 |
| `deploy/pull_copy.sh` | run on the laptop: a copy of what only the server has |
| `deploy/restore_drill.sh` | run on the laptop: proves a dump restores, and how fast |
| `deploy/na3db.org.nginx` | the web server in front of the app |
| `Containerfile` | how the app image is built: the pages first, then the server |

The site answers only at `a.na3db.org` (since Dec 2026, for security). `na3db.org`,
`www.na3db.org` and the bare IP address show an empty page, with no redirect,
so the main name does not lead to the database. `deploy/na3db.org.nginx` is the
live `/etc/nginx/sites-available/na3db.org`; `update.sh` never changes it. After
editing it, copy it over the live file and run `nginx -t && systemctl reload nginx`.
The server is still reached as `root@na3db.org` for ssh.

Passwords live only on the server, never in git.

### What runs on the server

| what | where |
| --- | --- |
| the website | container `na3db-main-app`, in the pod `na3db-main`, on `127.0.0.1:4100` behind nginx |
| the live database | container `na3db-main-db`, same pod: the full archive, files in `/data/na3db/pgdata` (141 GB) |
| the old database | container `na3db-old-db`, stopped, volume `na3db_main_pgdata`: the 1,489 structures that were live before 13 December 2026. **Keep it**: it is the way back |
| passwords | `/opt/na3db/main/env/` (`app.env`, `db.env`, `load.env`), readable by root only |
| backups | `/data/backups/` (weekly), and `/data/backups/pre-full-load/`, the old database's last dump, kept outside the weekly rotation |
| Kuba's annotated files | `/data/cif_files` (21,553 files, 113 GB) |
| what the full load left | `/data/na3db/`: load reports, logs, 2D drawings (`layouts/`) |

The live database runs with more memory than the old one:

```bash
podman run -d --name na3db-main-db --pod na3db-main --restart=always --shm-size=1g \
    --env-file /opt/na3db/main/env/db.env \
    -v /data/na3db/pgdata:/var/lib/postgresql/data -v /opt/na3db/main/dump:/dump:ro \
    docker.io/library/postgres:16 -c shared_buffers=4GB -c effective_cache_size=24GB \
    -c work_mem=32MB -c maintenance_work_mem=2GB -c max_connections=50
```

That is also the command to make the container again if it is ever removed;
the data stays in `/data/na3db/pgdata`.

**Going back to the old database**, about a minute without the site:

```bash
podman stop na3db-main-db && podman rm na3db-main-db
podman run -d --name na3db-main-db --pod na3db-main --restart=always \
    --env-file /opt/na3db/main/env/db.env \
    -v na3db_main_pgdata:/var/lib/postgresql/data -v /opt/na3db/main/dump:/dump:ro \
    docker.io/library/postgres:16 -c shared_buffers=2GB -c effective_cache_size=12GB \
    -c work_mem=32MB -c maintenance_work_mem=1GB -c max_connections=50
podman restart na3db-main-app
```

To come back to the full archive, run the same two first lines, then the
`podman run` above it, then `podman restart na3db-main-app`.

### How the full archive was loaded

Done once, 10 to 13 December 2026, on the server. It took about two days.
The site kept running on the old database meanwhile.

1. A new, empty database in its own container (`na3db-full-db`, on
   `127.0.0.1:5433`), and every migration in it.
2. The NApair curated set, then `load_cif.py` over `/data/cif_files`, 12
   loaders at once.
3. The 2D drawings, 24 to 32 jobs at once, in the order of section 8.
4. `ANALYZE`, then the checks in `db/after_load_checks.sql`, and the pages
   compared with the old site.
5. The switch: the new data took the place of the old database inside the
   site's pod, so the app's settings did not change.

What came out:

- **All 21,553 files loaded.** 20 entries first failed because NApair pairs a
  free nucleotide there (a nucleotide on its own, not in a chain, so it has
  no residue number). They now load as written (migration 025).
- **18,486 structures have a 2D drawing.** For the others R2DT could not
  draw any chain; the reason for each chain is in `layouts/log.tsv` and
  `layouts/log_groups.tsv`.
- **The 1,489 we had before** were not loaded again: Kuba's files have the
  same DNATCO and NApair versions. The 11 of them that are not in Kuba's set
  are no longer on the site.

The commands, for a load of the same size (run inside `tmux`, so a dropped
ssh connection does not stop it):

```bash
cd /data/na3db && git -C /opt/na3db/main/app pull --ff-only
P=/opt/na3db/main/venv/bin/python; A=/opt/na3db/main/app/db; E=/opt/na3db/main/env/load.env

podman run --rm --network host --env-file $E -v $A:/app/db:ro -w /app \
    localhost/na3db_main_app:latest node db/migrate.mjs                      # tables
$P $A/load_napair_curated.py --file input/ndb-bp-ext-curated.cif --env $E    # curated set
$P $A/load_cif.py --env-file $E --backup backups --cif-dir /data/cif_files 2>&1 | tee -a cif.log
$P $A/make_layouts_2d.py --env-file $E --cifs /data/cif_files --out layouts --jobs 24 2>&1 | tee -a 2d.log
$P $A/load_layouts_2d.py --env-file $E --dir layouts
$P $A/make_group_layouts_2d.py --env-file $E --out layouts --jobs 24 2>&1 | tee -a 2d.log
$P $A/load_layouts_2d.py --env-file $E --dir layouts
podman run --rm --network host --env-file $E -v $A:/app/db:ro -w /app \
    localhost/na3db_main_app:latest node db/fill_card_numbers.mjs \
    | podman exec -i na3db-full-db psql -U na3db -d na3db -X -1 -q           # search card numbers
podman exec -i na3db-full-db psql -U na3db -d na3db -X -P pager=off -f - < $A/after_load_checks.sql
```

`load.env` points at `127.0.0.1:5433`, the load's own database. That
container is gone now, so the next load needs one again (see
[Not done yet](#15-not-done-yet)).

Every step can be stopped with Ctrl+C and run again: finished entries and
drawings are skipped. `--cifs` must be the real folder, not a folder of
links, because R2DT runs in a container that sees only that folder.

### Backups

`deploy/backup.sh` dumps the live database into `/data/backups` every Sunday
at 03:00 (`/etc/cron.d/na3db-backup`) and keeps the newest 4. Run it by hand
after every data load too. On the full archive a dump takes about 3 hours.
The server now holds the only full copy of the data, so Michal's backup
should copy `/data/backups` off the server (asked Dec 2026).

The server also holds a few things that are nowhere else: the password
files, the 3D viewer build and the live nginx file. About once a week, on the
laptop:

```bash
deploy/pull_copy.sh                                   # into ~/na3db-server-copies/<date>/
deploy/restore_drill.sh ~/na3db-server-copies/<date>/na3db.dump
```

`pull_copy.sh` only reads on the server. Each copy is one dated folder that
only you can read, because it holds passwords; the last 4 are kept, and a copy
that fails half way is removed. `restore_drill.sh` loads the dump into a new,
empty database, says how long it took, compares every table's row count with
the laptop's `na3db`, and removes the database again (`--keep` leaves it).

### The 3D viewer

The **3D** view is our own viewer, drawn in the page itself: the Moorhen pane
of the NAPAIR browser (`napair_browser`, github.com/kubasvoboda4/NAPAIR_web),
mounted as React components rather than framed. It reads this site's own
`*_annotated.cif` files, so it downloads nothing from RCSB and the base pairs,
NtC steps and sugar puckers it draws are the ones already in the file.

Its runtime files are 114 MB and are not in this repository
(`public/moorhen/`, gitignored):

| part | size | where it comes from |
| --- | --- | --- |
| `MoorhenAssets/` | 73 MB | copied out of `node_modules` by napair_browser's `postinstall` |
| `curated/` | 33 MB | committed in napair_browser's git |
| `napair.js`, `.wasm`, `.data`, `napair-worker.js` | 8.6 MB | **em++ compiling NAPAIR_C**, which needs emsdk and a native gemmi build |

**On the laptop**, with napair_browser built beside this repo:

```bash
bash scripts/sync-viewer-assets.sh            # rsyncs ../napair_browser/dist into public/moorhen
bash scripts/sync-viewer-assets.sh /other/dist   # or from a build somewhere else
```

**On the server**, once, and again whenever napair_browser changes:

```bash
/opt/na3db/main/app/deploy/build_viewer_assets.sh
```

It pulls napair_browser, builds it in a throwaway Node container (the server
keeps no Node of its own) and syncs the result into `public/moorhen`, which
`deploy/update.sh` then copies into the image. `update.sh` stops with a
message rather than shipping an image whose 3D view is missing.

The wasm is the one piece it cannot build: `napair.js`, `.wasm` and `.data`
are gitignored in napair_browser because they are derived from NAPAIR_C, and
compiling them on the server would mean emsdk, a NAPAIR_C checkout and a
native gemmi build. They are 8.6 MB, so they are copied up instead, once, and
again after any `npm run wasm`:

```bash
scp public/moorhen/napair.{js,wasm,data} public/moorhen/napair-worker.js \
    root@na3db.org:/opt/na3db/main/napair-wasm/
```

The **3D** view is our own viewer, drawn in the page itself: the Moorhen pane
of the NAPAIR browser (`napair_browser`, github.com/kubasvoboda4/NAPAIR_web),
mounted as React components rather than framed. It reads this site's own
`*_annotated.cif` files, so it downloads nothing from RCSB and the base pairs,
NtC steps and sugar puckers it draws are the ones already in the file.

Its runtime files are 114 MB and are not in this repository
(`public/moorhen/`, gitignored):

| part | size | where it comes from |
| --- | --- | --- |
| `MoorhenAssets/` | 73 MB | copied out of `node_modules` by napair_browser's `postinstall` |
| `curated/` | 33 MB | committed in napair_browser's git |
| `napair.js`, `.wasm`, `.data`, `napair-worker.js` | 8.6 MB | **em++ compiling NAPAIR_C**, which needs emsdk and a native gemmi build |

**On the laptop**, with napair_browser built beside this repo:

```bash
bash scripts/sync-viewer-assets.sh            # rsyncs ../napair_browser/dist into public/moorhen
bash scripts/sync-viewer-assets.sh /other/dist   # or from a build somewhere else
```

**On the server**, once, and again whenever napair_browser changes:

```bash
/opt/na3db/main/app/deploy/build_viewer_assets.sh
```

It pulls napair_browser, builds it in a throwaway Node container (the server
keeps no Node of its own) and syncs the result into `public/moorhen`, which
`deploy/update.sh` then copies into the image. `update.sh` stops with a
message rather than shipping an image whose 3D view is missing.

The wasm is the one piece it cannot build: `napair.js`, `.wasm` and `.data`
are gitignored in napair_browser because they are derived from NAPAIR_C, and
compiling them on the server would mean emsdk, a NAPAIR_C checkout and a
native gemmi build. They are 8.6 MB, so they are copied up instead, once, and
again after any `npm run wasm`:

```bash
scp public/moorhen/napair.{js,wasm,data} public/moorhen/napair-worker.js \
    root@na3db.org:/opt/na3db/main/napair-wasm/
```

**The CIF files.** `CIF_DIR` names the directory of `{id}_annotated.cif`
files the viewer reads (`{id}.cif` and `.gz` work too, either case). On the
server they are `/data/cif_files`, outside the image, so `app.env` needs

```
CIF_DIR=/data/cif_files
```

and `update.sh` mounts that path read-only when it exists. Without `CIF_DIR`
the route is off and the viewer falls back to downloading from RCSB.

- **Found once, at boot.** With no `public/moorhen`, the 3D view says the
  viewer is not installed. Install it and restart.
- **Every page is cross-origin isolated** (`Cross-Origin-Opener-Policy:
  same-origin`, `Cross-Origin-Embedder-Policy: require-corp`). Moorhen needs
  `SharedArrayBuffer`, which only an isolated page gets, and React moves to a
  structure without a new page load. So **an image, script or font from
  another site cannot be added** unless it sends CORP or CORS headers.
- **Only over HTTPS or on localhost.** Cross-origin isolation needs a secure
  context, so a test server reached by plain HTTP at an IP address shows the
  pages but no 3D.
- **Modified nucleotides** (PSU, 1MA, 5MC, 7MG, H2U and the rest) have no
  dictionary in Moorhen's monomer library, and the CSP stops it fetching them
  from GitHub, so tRNA-like entries draw without those residues. Shipping
  them in `MoorhenAssets/monomers/<first letter>/<CODE>.cif` is the fix, not
  done yet.
- **It starts when the structure page opens**, and reads the file itself; the
  WebAssembly runs only when a reader asks for something the file does not
  already answer.

### The thumbnails

The card and tile pictures are 21,588 PNGs, 2 GB, rendered by PyMOL
(`db/render_thumbnails.py`). They are in
no git: on the server they are rendered into `/data/na3db/thumbs` and
`update.sh` mounts that at `public/assets/thumbs` when it exists. A server
without them shows the empty frames.

---

# How it works inside

## 10. Where everything lives

**The server decides, the browser draws.** What counts as a match, the order,
the page size and every formatted value are worked out on the server; React
only shows what `/api` sends. Every page address returns the same
`client/dist/index.html`, and React Router picks the page.

**Server**, at the root:

| file | job |
| --- | --- |
| `server.js` | every route. The only file that knows about HTTP. |
| `filters.js` | every filter, column and sort, as data. The one file a new field goes in. |
| `search.js` | turns filters into SQL, runs it, pages the results |
| `detail.js` | turns one entry into what the pages show: rows, arcs, the sequence map, the NtC groups |
| `suggest.js` | "Did you mean" and the suggestions under the search box |
| `taxonomy.js` | which organisms a typed name means (`mouse` is *Mus musculus*), from `taxonomy.json` |
| `sameseq.js` | compares two chains with the same sequence |
| `seq_match.js` | where a sequence search matched, for the result cards |
| `napair_rows.js` | puts made-up NApair pairs into the test database, for tests only |
| `cite.js` | the citation as RIS and BibTeX |
| `gate.js` | lets only a few heavy requests run at once; the rest wait their turn, so a busy moment slows the site instead of breaking it |
| `csp.js` | the browser may run only the scripts we wrote |
| `client_error.js` | a page that breaks in a reader's browser is logged on the server |
| `help_texts.js` | the wording of every `?` note. Edit text here. |
| `db.js` | the only file that opens a database connection |
| `citations.json`, `taxonomy.json` | built from the data by the scripts in `db/` (section 8) |
| `entries.json`, `search.reference.mjs` | the old 120-entry data and the old search, kept only so the tests can check the SQL agrees |

**Database**, in `db/`:

| file | job |
| --- | --- |
| `migrations/*.sql` | the schema, one file per change, applied in number order (001 to 034) |
| `migrate.mjs` | applies what has not run yet. Safe to run twice. |
| `load_cif.py` | reads the CIF files (structure, DNATCO, NApair pairs) into the tables |
| `load_napair.py`, `load_napair_curated.py` | read NApair's base pairs and its curated reference set |
| `napair_rules.sql`, `check_napair.mjs` | rules the NApair data must follow, and the script that checks them |
| `make_layouts_2d.py`, `make_group_layouts_2d.py`, `load_layouts_2d.py` | make the 2D drawings with R2DT and load them |
| `r2dt/` | turns NApair's pairs into the input R2DT reads |
| `render_thumbnails.py` | draws one standard picture per structure into `public/assets/thumbs` |
| `review_analogs.mjs` | lists residue codes that may be new nucleic acid analogs, about twice a year |
| `build_parents.py` | the parent base of modified nucleotides the files do not name (UY1 is U), from NAKB, as a migration. Run after a load brings new codes; they show as N until then |
| `fixtures/`, `load_test_fixtures.py` | made-up NApair entries for the test database |
| `backfill_assemblies.py` | fills the assembly tables for entries loaded before migration 016 |
| `refill_refinement.py` | prints SQL that puts back every refine and reflns row of the given entries, for entries loaded before migration 033 |
| `fill_card_numbers.mjs` | prints SQL that stores the five pair numbers of each search card (migration 034); run after a load, with `--all` after NApair pairs are reloaded |
| `fetch_taxonomy.mjs`, `fetch_citations.mjs`, `build_citations.mjs` | build `taxonomy.json` and `citations.json` |
| `seed.sql` | the 120 sample entries, for development and tests. Made by `make_seed.mjs`. |

**Pages**, in `client/` (React 19, built by Vite into `client/dist`):

| file | job |
| --- | --- |
| `index.html` | the one page: sets the saved theme before it paints, then loads the app |
| `src/routes.jsx` | which page draws which address: `/`, `/search`, `/report`, `/structure/:id` |
| `src/components/` | the pages and their parts, one component per file |
| `src/hooks/` | state and effects: fetching (`useApi`), folds, the reading position, the 3D choice |
| `src/*.js` | plain helpers with no React in them, tested in `client/test/` |

**Static files**, in `public/`, served as they are:

| file | job |
| --- | --- |
| `style.css` | every visual decision, both themes |
| `assets/` | fonts, icons, the favicon |
| `cana.js` | the 15 CANA colours and names, shared by the server and the pages |
| `pages.js` | every page address, shared by the server and the pages |

**The 3D viewer**: its React source is in `client/src/viewer/`, its 114 MB of
runtime files in `public/moorhen/`, gitignored and installed by section 9.
Served at `/moorhen`; the structures it reads come from `/cif/:id.cif`.

## 11. Adding a filter or a column

One object in `filters.js`. Nothing else changes: the form grows an input,
the search understands it, the API lists it.

A filter:

```js
{
    key:   "journal",              // its name in the URL
    label: "Journal",              // what the reader sees
    group: "Demographics",         // which box it sits in
    kind:  "text",                 // text, number, range or pills
    where: `AND EXISTS (SELECT 1 FROM citation c
                        WHERE c.entry_id = e.id AND c.journal_abbrev ILIKE ?)`
}
```

A column:

```js
{
    key:    "journal_name",
    label:  "Journal",
    group:  "Citation",
    scope:  "detail",              // entry = fetched with every result, detail = one entry only
    show:   ["page", "card"],      // where it appears; [] = nowhere, absent = page only
    select: `(SELECT c.journal_abbrev FROM citation c
              WHERE c.entry_id = e.id AND c.id = 'primary')`
}
```

**The SQL never reaches the browser.** The API sends only fields picked by
name, and a test fails if `where`, `clause` or `select` ever leaks.

Values never enter the SQL as text: every one is a numbered parameter, so
typing `' OR '1'='1` just searches for that string.

## 12. The search box

All searchable text sits in one materialized view, `doc`, one row per entry,
with trigram indexes. That took the box from 28 ms to 7 ms.

- **Every word must match**, in any order. Quotes keep a phrase whole.
- **Best match** ranks a whole phrase and whole words above parts of words,
  so `TAR` lists HIV TAR before "target".
- **Each field is kept apart by a newline**, so `rna hall` cannot match a title
  ending in RNA plus an author named Hall.
- **Only punctuation is dropped, never spaces.** Dropping spaces turned
  `ATP-dependent RNA` into a false hit for `tRNA`.
- **The id and molecule names stay literal**, because punctuation means
  something there (`11,19-DIMETHYL` must not match `119D`).
- **Names are read as the PDB stores them:** `Jiri Sponer` also finds
  `Sponer, J.`, and the page says so.
- **Organisms by any name:** `mouse`, `E. coli` and `human` find their taxa
  and every strain under them (`taxonomy.js`).
- **Nothing found** offers up to three close spellings that do find
  something, each with its count (`suggest.js`). Nothing is changed silently.

`doc` is a copy, so it must be rebuilt after loading data. `seed.sql` and
`load_cif.py` both do it; if it is ever stale, `npm test` fails and prints the
command.

## 13. API reference

All JSON unless noted. Filters go in the query string, the same as on the website.

**Searching**

| endpoint | returns |
| --- | --- |
| `GET /api/health` | `{"ok":true,"database":"up"}`, or `503` |
| `GET /api/stats` | `{"total":21553,"updated":...}` |
| `GET /api/fields` | every filter, column and sort the API understands (never the SQL) |
| `GET /api/count` | how many entries a search finds |
| `GET /api/ids?ids=1B23,9ZZZ` | which ids of a pasted list NA3DB does not have: `{"not_found":["9ZZZ"]}` |
| `GET /api/entries` | one page of results. Takes `page`, `sort`, `per_page`, `match`. A search that finds nothing adds `suggestions` |
| `GET /api/pill_counts` | how many entries each pill option finds |
| `GET /api/browse` | the front page's Browse cards with their counts |
| `GET /api/box_suggestions?q=` | names to offer under the search box as you type |
| `GET /api/ligands`, `/api/nonstandard_residues`, `/api/source_organisms`, `/api/expression_hosts` | what each filter box can suggest, with counts |
| `GET /api/help` | the `?` notes |

**One entry**

| endpoint | returns |
| --- | --- |
| `GET /api/entries/:id` | the entry and its display rows, or `404` |
| `GET /api/entries/:id/molecules` | the Molecules, Modified nucleotides and Ions and ligands tables |
| `GET /api/entries/:id/pairs` | the Base pairs section and its arc picture. `?assembly=` picks a view |
| `GET /api/entries/:id/base_pairs` | every base pair of the first model. `?format=csv` for a file |
| `GET /api/entries/:id/arcs` | the arc layout, for the full-screen viewer |
| `GET /api/entries/:id/sequence_map` | the sequence map. `?format=text` for the dot-bracket file |
| `GET /api/entries/:id/layout_2d` | the 2D drawing: where each nucleotide sits, per chain |
| `GET /api/entries/:id/same_sequence` | the chains sharing a sequence with this entry |
| `GET /api/same_sequence/compare?a=&b=` | two chains compared, each given as `ENTRY:CHAIN` |
| `GET /structure/:id/fasta` | FASTA of every molecule. `?only=na` for nucleic acids only |
| `GET /structure/:id/fasta/:entity` | FASTA of one molecule |
| `GET /structure/:id/citation?format=ris` | the primary citation, `ris` or `bib` |
| `POST /api/client_error` | used by the pages themselves, to log a page that broke |

**The report**, same filters as a search

| endpoint | returns |
| --- | --- |
| `GET /api/export` | every matching structure, up to 5,000 |
| `GET /api/export/molecules` | their molecules. `?proteins=1` adds proteins |
| `GET /api/export/ligands` | their ligands. `?water=1` adds water |
| `GET /api/export/dbn` | their base pairs as dot-bracket |

Filter parameters:

| parameter | matches |
| --- | --- |
| `q` | the one search box |
| `entry_id`, `author_name`, `entity_name`, `source_organism`, `nonstandard_residue`, `expression_host` | contains, any case. `entry_id` also takes a list: `1B23,119D,1FUF` |
| `assigned_ntc` | the start of an NtC class, any case: `bb00` finds BB00, `AA` the AA family |
| `ligand` | the exact code (`SAM`, `MG`), or 3+ letters of the name |
| `na_sequence` | a piece of one RNA or DNA chain, 4+ letters; U = T, IUPAC codes work (`GNRA`) |
| `taxonomy_id` | exact number |
| `confal_min`, `confal_max`, `resolution_min`, `resolution_max` | a range |
| `experimental_method`, `polymer_type`, `monomer_flag`, `source_kind`, `modification`, `analog`, `has_ion`, `has_ligand`, `has_water`, `synthetic` | one of, comma-separated |
| `not_<key>` | the opposite of that one filter |
| `match` | `contains` (default) or `excludes`, which flips the whole search |

Examples:

```
/api/entries?q=tRNA
/api/entries?polymer_type=RNA&page=2
/api/entries/1B23
/api/entries?ligand=SAM
/api/entries/119D/base_pairs?format=csv
/structure/119D/fasta?only=na
```

Searching for a list and finding nothing is a `200` with no results. Asking
for one entry that does not exist is a `404`. A question that makes no sense
(an impossible range) is a `400`. The database being down is a `503`; a bug
here is a `500`. Error messages never show the host, port or query.

## 14. Speed

On the full archive (21,553 structures), measured on the live site:

| | first visit | after that |
| --- | --- | --- |
| a typical structure page | 0.65 s (9 in 10 under 1.5 s) | under 0.3 s |
| a big ribosome (`4V9F`) | about 10 s | 0.1 s |
| a search for `ribosome` | about 7 s | 0.2 s |
| a report download, up to 5,000 structures | 2 to 9 s (14 December 2026) | |

**Why the first visit is slow: the disk.** The database is 141 GB, 105 GB
of it atom coordinates. The part the pages read is about 36 GB, and the
server has 58 GB of memory, shared with everything else on it. What is not in
memory is read from a slow disk (about 70 reads a second). A faster disk (SSD)
and more memory would fix it; both were asked for in December 2026.

**What helps meanwhile:**

- **Prewarm** reads the page tables into memory, about 30 minutes. Run it
  after every update and after a restart of the database (section 9).
- **Indexes start with the entry**, so one structure's rows sit together on
  the disk, and the atom count is stored at load, not counted per visit
  (migration 026).
- **Downloads get a minute** instead of the 15 s a page gets, and nginx waits
  130 s on `/api/export`. The biggest ones can still fail; a ZIP made ahead of
  time is planned.
- **Only a few heavy requests run at once** (`gate.js`): the rest wait their
  turn, so a busy moment slows the site instead of breaking it.

## 15. Not done yet

- **First visits and big downloads are slow**, until the server gets a faster
  disk and more memory (section 14).
- **The next load needs its own database again.** `load.env` points at the
  load database on `127.0.0.1:5433`, which was removed after the switch.
- **A failed big download says 500**, not 503 ("busy, try again").
- **3D is not in the linked view yet.** 1D and 2D are linked; linking 3D
  needs work on the viewer side.
- **Some entries have no 2D drawing**, where R2DT cannot draw them.
- **Two structures have no confal score** (`2JJA`, `363D`). DNATCO gave none. Expected.
- **Modified nucleotides are missing from the 3D view**, for want of their
  dictionaries in the monomer library (section 9).
- **Questions for Kuba:** free nucleotides are written `?` where `.` is
  usual; `1BJ6` and `9FVD` have no NAPASCO_global though their pairs are
  scored; `8UYJ` has a model 20 in NApair but atoms only in models 1 to 19
  and 30.
- **Some molecule names miss a space** (`DNA-directedRNA polymerase`), as in
  the source data.
- **The 3D view fetches its own coordinates.** The viewer downloads the entry
  from RCSB and annotates it in WebAssembly, so it ignores the 105 GB of
  atoms in our own database. A precalculated library served from here would
  save both the download and the compute.
- **The 3D viewer is light only**, so it stays white inside a dark page.
- **The card pictures are empty frames**, kept for a snapshot of the 3D structure.

