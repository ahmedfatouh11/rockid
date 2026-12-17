# Encyclopedia / data audit — 2026-12-18 (branch muse/next-enc, base d206f5b)

Ahmed authorized expanding information and photos. Rules kept: authoritative
sources only, nothing fabricated, Arabic/English parity, unverified stays
flagged, counts before/after. Nothing published.

## Counts before → after

| Gap | Before | After | Note |
|---|---|---|---|
| Entries | 277 (76 minerals + 201 rocks) | 277 | unchanged |
| Species index | 6,328 | 6,328 | unchanged on purpose, see duplicates |
| Long entries without `src` | 22 | **0** | `build/add_long_sources.py` |
| Long entries with no refs at all | 2 (granofels, conglomerate) | **0** | BGS + Wikipedia, below |
| Short articles (no five-section long form) | 195 | 195 | 14 gained made/hand/tell sections AR+EN (below) |
| English long-form | 82/82 entries in `build/en_text.json` | 82/82 | conglomerate `where` filled AR+EN |
| EN pages dropping paragraph refs | 30 rock pages | **0** | generator bug, below |
| Species without formula | 601 | 601 | Wikidata has none for them today |
| Species without crystal system | 1,029 | **1,023** | +6 from Wikidata |
| Arabic species labels | 415/6,328 | **416/6,328** | +1 (halloysite), still flagged unverified |
| Rocks with a local photo | 200/201 | 200/201 | granofels: no licensed hand specimen found |
| Gallery (extra) photos | 190 across 105 entries | **254 across 143 entries** | +64 photos, 38 rocks2 entries, 13.6 MB |

## The 22 long entries without a source list

20 already carried paragraph-level `refs`; only the app's `src` line was
missing, so `src` was derived from those existing labels — no new claim.
URLs checked 2026-12-18: Wikipedia articles 200, DOIs resolve via doi.org,
USGS Mineral Commodity Summaries PDFs bot-block scripted fetches (403) and are
the same series already cited elsewhere in the data.

The two with no refs gained verified sources:
- **granofels** — British Geological Survey, Rock Classification Scheme,
  GRNFEL (metamorphic, lacks foliation/layering, granoblastic texture;
  BGS Research Report RR/99/02):
  https://webapps.bgs.ac.uk/bgsrcs/rcs_details.cfm?code=GRNFEL
- **conglomerate** — Wikipedia "Conglomerate (geology)" (the encyclopedic
  style already used for the other common rocks) + BGS RCS CONG. Its missing
  `where` section was filled in Arabic and English from that article.

Generator bug fixed: `build/enc_en.py` dropped paragraph-level `refs` whenever
a citations-audit entry existed, so 30 English rock pages listed fewer sources
than their Arabic twins and `psrc` marks pointed at unlisted refs.
`build/enc_from_data.py` now regenerates the English tree too (it was manual,
so EN pages silently went stale). Regenerated pages whose only diff was the
data-version stamp were reverted to avoid 559 files of churn; the next full
regeneration restamps them.

## Species index refresh (Wikidata, CC0)

`build/refresh_species_index.py` is a targeted, **fill-only** refresh of the
QIDs already in the file. It never adds/removes a species and never overwrites
an existing value. Result: +6 crystal systems, +1 Arabic label, +0 formulas.
601 species still have no formula on Wikidata; inventing one is not an option.

Why not overwrite: 14 formulas differ on Wikidata today. 13 are notation-only
(hydrate written `(H2O)2` instead of `.2H2O`); one is wrong there —
**martinite**: Wikidata gives `SrMn³⁺₂(Si₂O₇)(OH)₂(H₂O)`, while the
IMA/Mindat/Rruff formula is the one already in the index. A blind refresh
would have imported that error. Arabic labels remain community-entered
candidates, flagged in-file as not verified (415 → 416 is not verification).

### Duplicates: verified, not merged

The four empty duplicate records are duplicate Wikidata items for species
already present complete under another QID (checked 2026-12-18, including
sitelinks):

| Empty duplicate | Complete record |
|---|---|
| Greenwoodite Q110127768 | greenwoodite Q19841397 |
| Nixonite Q107750255 | nixonite Q66477033 |
| Wakefieldite- Q113484912 (enwiki: Wakefieldite-(La)) | wakefieldite-(La) Q2540870 |
| Wakefieldite- Q113518060 (enwiki: Wakefieldite-(Nd)) | wakefieldite-(Nd) Q19862048 |

Removing them makes the honest count **6,324**, but every advertised 6,328
(landing, app strings, `counts`, QA tests) must change in the same commit —
some of those files are owned by other agents in this phase, so the merge is
documented here and locked by `test/data.test.js` instead of done silently.

## Granofels photo

No properly licensed hand-specimen photo found: Wikimedia Commons intitle
search for "granofels" returns 0 files (2026-12-18). The existing hot-linked
Smith College thin-section (CC BY-NC-SA 4.0, credited, labelled "thin section,
not a hand specimen", hosted at source) stays. It is not copied locally
because NC-SA is not a licence this project redistributes under, and a thin
section must not be presented as a hand specimen.

## Gallery photos (+64, 38 entries)

Ahmed also authorized more photos. The 171 rocks2 entries had a main photo but
no gallery; 38 high-value teaching rocks (obsidian, pumice, scoria, tuff,
dacite, trachyte, diabase, tonalite, monzonite, dunite, pyroxenite, arkose,
mudstone, phosphorite, banded iron formation, oolitic limestone, mylonite,
greenschist, blueschist, soapstone, carbonatite, anorthosite, bentonite,
diatomite, chalk, breccia, travertine, lignite, anthracite, bauxite, laterite,
migmatite, eclogite, skarn, kimberlite, flint, perlite, granulite) gained
1–2 extra verified photos each: 190 → 254 gallery photos, 105 → 143 entries
with a gallery, +13.6 MB total (900px q84 in `enc/` + 200px thumbs; lazy
loaded, not precached). Manifest: `build/gallery_manifest.json`; installer:
`build/add_gallery_photos.py` (re-checks the licence live before writing).

Verification per photo: Commons file page via MediaWiki API (CC0 / Public
domain / CC BY / CC BY-SA only), description confirms the identification, and
the image was visually checked. Rejected: thin sections (several GeoDIL
files), maps (ignimbrite), landscapes (laterite cliffs, kimberlite forest),
artefacts (greywacke heads), a town named Marl, mislabelled inclusions
(anorthosite-in-diabase, dolomite-on-mudstone). Polished, outcrop and
comparison shots carry a bilingual note (e.g. granite-vs-arkose, obsidian in
perlite, diamond in kimberlite) instead of posing as plain hand specimens.
Gallery rendering gained bilingual alt text, width/height, and note display.

Still no gallery: 133 rocks2 entries (mostly obscure reference rocks) and
granofels. Greywacke, marl and ignimbrite searches returned no verified
hand-specimen photo, so none was added.

## Short-entry expansion (14 entries × 3 sections × 2 languages)

`build/expand_short_entries.py` adds made / hand / tell sections, Arabic and
English, to obsidian, pumice, scoria, tuff, flint, chalk, kimberlite,
migmatite, eclogite, anthracite, bauxite, travertine, breccia and tillite.
Every paragraph paraphrases that entry's already-cited encyclopedic source
(Wikipedia article read 2026-12-18; chalk gained that ref, labelled
encyclopedic, alongside its USGS report). Look-alike separations are the
point: pumice vs scoria, breccia vs conglomerate, travertine vs tufa,
tillite vs river conglomerate, anthracite vs lignite, flint nodules in chalk.
Rocks2 entries with any sections: 42 → 44 (chalk, flint were sectionless);
section paragraphs added: 42 Arabic + 42 English. The remaining 181 short
entries still need sourced writing, not generation.

## Remaining unverified / gaps (honest counts)

- 195 short articles: every one has an Arabic + English lead and at least one
  recorded source (locked by test), but no five-section long form. Writing
  195 sourced long articles is expert-review work, not generation.
- 601 species without formulas, 5,912 without Arabic labels (416 present,
  unverified), 1,023 without crystal system, 9 without IMA status.
- 4 duplicate species records (above) pending a coordinated 6,328 → 6,324
  count change.
- Granofels local photo: none (above).
- USGS MCS PDF links could not be fetched by script (403 bot block); DOIs and
  Wikipedia links verified live.
