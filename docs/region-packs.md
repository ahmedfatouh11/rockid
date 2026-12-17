# Offline region packs — manifest format

A region pack lets a university, museum, or collection curator bundle a
curated entry/photo list for a region (a course area, a field-trip route, a
museum collection) that Lithos can import and browse offline. The shell
ships now (Modes → Offline region packs); real packs are curator-supplied
content, not invented data.

## Format (`lithos-region-pack`, version 1)

```json
{
  "format": "lithos-region-pack",
  "id": "egypt-eastern-desert",
  "name": "Eastern Desert — course pack",
  "version": 1,
  "source": "Curator / institution and reference (required for real packs)",
  "entries": ["granite", "quartz", "basalt"],
  "photos": []
}
```

- `id`: lowercase slug (`a-z0-9-`), stable across versions.
- `name`: human-readable, shown in the app.
- `version`: positive integer; importing a newer version of the same `id`
  replaces the older manifest on the device.
- `source`: who curated this and on what authority. Packs without a source
  are treated as drafts.
- `entries`: Lithos encyclopedia entry ids. Unknown ids are shown as
  missing, never silently mapped to a different type.
- `photos`: reserved for curator photo file names in a future bundle
  format; licences must travel with each photo, as in the main library.

## The priors rule (non-negotiable)

A pack may not smuggle in geological probabilities. The importer **rejects**
any `priors` field that lacks both a `source` and a `calibration` note, and
even a sourced prior is **never applied** (`priorsApplied: false`) until a
region-calibrated identification model exists and is measured. Region is
context for learning and browsing; it does not change identification
results. This mirrors the app's existing "region is a hint only" rule.

## Curation workflow (proposed)

1. Curator exports a manifest from the template in the app
   (Modes → Offline region packs → Download manifest template).
2. Entries are checked against the encyclopedia; the source line names the
   institution/course and a reference a student can verify.
3. Ahmed (or a delegated reviewer) approves packs offered for download;
   users can always import a manifest file directly on their device.
4. Pack updates bump `version`; the app keeps only the newest per `id`.

## Not in scope yet

- Downloadable photo bundles and their storage budget on low-end phones.
- Map tiles / offline basemaps (licensing and size need a separate call).
- Any identification weighting by region (see priors rule above).
