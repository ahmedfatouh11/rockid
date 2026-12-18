# RockID citation map - all 94 entries

Built 8 Dec 2026. `rockid-citations.json` holds all 94 entries: 52 tier-one minerals, 30 rocks, 12 tier-two minerals. This is the finished file.

## Numbers
- 202 sources: 69 Handbook of Mineralogy entries (PDFs downloaded and parsed) and 133 journal articles, book chapters and USGS reports.
- Every DOI resolves through doi.org. Authors, year, journal, volume, issue and pages come from the DOI record, never typed by hand.
- 10 entries rest on a single source with no Handbook entry behind them: basalt, coal, conglomerate, hornfels, limonite, opal, quartzite, rock_salt, siltstone, spinel. Everything else has two or more.

## The two rules, applied across the whole file
1. **Wide ranges narrowed: 26 claims.** The default is the Handbook value, alone, with the Handbook beside it. Gold specific gravity was 15.6-19.3 in the library; the file carries 19.3 (native gold, Handbook) and keeps the old range in `library_value`. Same for pyrite 5.018, arsenopyrite 6.07, galena 7.58, hematite hardness 5-6, ilmenite 4.72, goethite 4.28, ferberite 7.58 and the rest. No blended range survives without a source behind the extra span.
2. **Unsourced Egypt claims removed: 21 claims.** Each is marked `action: remove from the entry`, original wording preserved. The seven minerals with a real Egyptian source keep theirs: gold (Zoheir et al. 2008, Economic Geology), quartz (Akawy 2007), hematite (Baioumy et al. 2016, Aswan), apatite (El-Arafy 2021, Abu Tartur), beryl (Gems & Gemology 1993), turquoise (Serabit el-Khadim 2023), copper (Eastern Desert 2024).

## USGS series pass on the eight single-source rocks
Ran it. One rock gained a source that is genuinely about the rock: **phyllite**, from the Journal of Metamorphic Geology 2007 paper on cleavage formation in chlorite- and biotite-grade phyllites (pressure solution during crenulation).

The other seven stay at one source, and that is the honest result:
- **basalt, siltstone, conglomerate, quartzite, hornfels** - the USGS search returns topical papers and site appraisals, nothing describing the rock type. Rejected candidates included a Mauna Loa lava rheology study and a quartz-pebble-conglomerate gold deposit model.
- **rock salt** - the nearest USGS items are salt-deposit appraisals (Paradox Basin Open-File Report 73-114), which describe a site, not the rock.
- **coal** - USGS returns coal-resource assessments (Circular 1570), which support coal as a resource, not the rank-and-macerals claims in the entry.

Those entries say plainly that they rest on one source rather than borrowing support from an adjacent one.

## Findings that change entries
1. **Limonite is not a mineral species.** No Handbook entry. The defensible source (Clay Minerals Society 1985, Lone Star iron ores) describes it as goethite + kaolinite + quartz with minor lepidocrocite. The entry should lead with that.
2. **Opal is a mineraloid.** The only source stating it plainly is a 2023 Geobiology paper on non-crystalline silica. The entry gives opal a fixed hardness and specific gravity that no source supports for the mineraloid as a whole; those ranges belong to the varieties.
3. **Streak for gold, copper and graphite** has no Handbook line and is Wikipedia-backed.
4. **Ten entries rest on one source:** the seven rocks above plus limonite, opal and spinel.

## What each entry carries
- `sources`: key, type, authors, year, title, journal, volume, issue, pages, DOI, URL, `resolves`, `supports`, `support_basis` (`abstract`, `title`, or `full entry text` for Handbook).
- `claims`: claim, status, what the source states, which source backs it, plus `action` / `narrowed_to` / `library_value` where an edit is called for.
- `unsupported_claims`, `thin`, `builder_actions`: the same information as work items.
- Tier-two entries keep `existing_library_sources`, the Wikidata, Handbook and Wikipedia URLs the batch page already used.

## Deliberately not done
The second-source pass on the narrowed ranges was skipped on your instruction. The Handbook value with the Handbook beside it stands, and gold electrum is left as a corner case.
