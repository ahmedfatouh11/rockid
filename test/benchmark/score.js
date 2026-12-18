/* Labelled-photo benchmark scoring: manifest validation, top-1/top-3/family,
   per-type and specimen-grouped results, before/after comparison.
   Pure functions, unit-tested in test/eng.test.js with synthetic predictions.
   See README.md for the manifest format and how to drop in pilot photos. */
'use strict';

function validateManifest(manifest, knownTypes) {
  const errors = [], warnings = [];
  if (!manifest || typeof manifest !== 'object') return { errors: ['manifest is not an object'], warnings };
  if (manifest.version !== 1) errors.push('manifest.version must be 1');
  if (!Array.isArray(manifest.items) || !manifest.items.length) errors.push('manifest.items must be a non-empty array');
  const seen = new Set();
  (manifest.items || []).forEach((it, i) => {
    const at = 'items[' + i + ']' + (it && it.id ? ' (' + it.id + ')' : '');
    if (!it || typeof it !== 'object') { errors.push(at + ': not an object'); return; }
    if (!it.id) errors.push(at + ': missing id');
    else if (seen.has(it.id)) errors.push(at + ': duplicate id');
    else seen.add(it.id);
    if (!it.file) errors.push(at + ': missing file');
    if (!it.type) errors.push(at + ': missing type (the verified label)');
    else if (knownTypes && !knownTypes.has(it.type)) errors.push(at + ': type "' + it.type + '" is not an identified type in props.json');
    if (!it.specimen) warnings.push(at + ': no specimen group — grouped-split leakage cannot be checked');
    if (!it.verifiedBy) warnings.push(at + ': no verifiedBy — who confirmed this label?');
    if (!it.licence) warnings.push(at + ': no licence/consent recorded for this photo');
  });
  return { errors, warnings };
}

/* predictions: {run:{...}, results:[{id, ranked:[type,...], outcome, ms}]}
   outcome: 'answer' | 'decline' | 'error' (ranked may still carry candidates) */
function scoreRun(manifest, predictions, familyOfType) {
  const byId = {};
  (predictions.results || []).forEach(r => { byId[r.id] = r; });
  let n = 0, top1 = 0, top3 = 0, fam1 = 0, fam3 = 0, declined = 0, errors = 0, missing = 0;
  const perType = {}, confusion = {}, specimens = {};
  for (const it of manifest.items) {
    const r = byId[it.id];
    n++;
    const pt = perType[it.type] = perType[it.type] || { n: 0, top1: 0, top3: 0 };
    pt.n++;
    const sp = specimens[it.specimen || it.id] = specimens[it.specimen || it.id] || { n: 0, top1: 0 };
    sp.n++;
    if (!r) { missing++; continue; }
    if (r.outcome === 'error') { errors++; continue; }
    const ranked = (r.ranked || []).filter(Boolean);
    if (r.outcome === 'decline' || !ranked.length) declined++;
    const fam = familyOfType ? familyOfType(it.type) : null;
    if (ranked[0] === it.type) { top1++; pt.top1++; sp.top1++; }
    else if (ranked[0]) {
      const k = it.type + ' -> ' + ranked[0];
      confusion[k] = (confusion[k] || 0) + 1;
    }
    if (ranked.slice(0, 3).includes(it.type)) { top3++; pt.top3++; }
    if (fam && ranked[0] && familyOfType(ranked[0]) === fam) fam1++;
    if (fam && ranked.slice(0, 3).some(t => familyOfType(t) === fam)) fam3++;
  }
  const spList = Object.values(specimens);
  const specimenTop1 = spList.length
    ? spList.reduce((a, s) => a + s.top1 / s.n, 0) / spList.length : 0;
  const pct = x => n ? +(100 * x / n).toFixed(1) : 0;
  return {
    n, specimens: spList.length, missing, errors, declined,
    top1: { count: top1, pct: pct(top1) },
    top3: { count: top3, pct: pct(top3) },
    familyTop1: { count: fam1, pct: pct(fam1) },
    familyTop3: { count: fam3, pct: pct(fam3) },
    specimenTop1Pct: +(100 * specimenTop1).toFixed(1),
    perType, confusion
  };
}

function compareRuns(before, after) {
  const d = (a, b) => +(b - a).toFixed(1);
  return {
    n: { before: before.n, after: after.n },
    top1Pct: { before: before.top1.pct, after: after.top1.pct, delta: d(before.top1.pct, after.top1.pct) },
    top3Pct: { before: before.top3.pct, after: after.top3.pct, delta: d(before.top3.pct, after.top3.pct) },
    familyTop1Pct: { before: before.familyTop1.pct, after: after.familyTop1.pct, delta: d(before.familyTop1.pct, after.familyTop1.pct) },
    specimenTop1Pct: { before: before.specimenTop1Pct, after: after.specimenTop1Pct, delta: d(before.specimenTop1Pct, after.specimenTop1Pct) },
    declined: { before: before.declined, after: after.declined, delta: after.declined - before.declined }
  };
}

function formatScore(label, s) {
  const lines = [
    label + ': n=' + s.n + ' photos, ' + s.specimens + ' specimens' +
      (s.missing ? ', ' + s.missing + ' missing predictions' : '') +
      (s.errors ? ', ' + s.errors + ' errors' : ''),
    '  top-1 ' + s.top1.count + '/' + s.n + ' (' + s.top1.pct + '%)' +
      '  top-3 ' + s.top3.count + '/' + s.n + ' (' + s.top3.pct + '%)' +
      '  family top-1 ' + s.familyTop1.pct + '%  family top-3 ' + s.familyTop3.pct + '%',
    '  specimen-grouped top-1 ' + s.specimenTop1Pct + '%  declined ' + s.declined
  ];
  const conf = Object.entries(s.confusion).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (conf.length) lines.push('  top confusions: ' + conf.map(([k, v]) => k + ' x' + v).join('; '));
  return lines.join('\n');
}

module.exports = { validateManifest, scoreRun, compareRuns, formatScore };
