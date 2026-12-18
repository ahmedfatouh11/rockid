
/* RockID web — one file, no network, no dependencies. */
const D = window.__DATA__;
const MIN = D.minerals, ROCKS = D.rocks, UNITS = D.formations, LAB = D.labels;
/* the matcher reads ROCKS (the measured set). ROCKS_ALL is everything the library lists and searches. */
const ROCKS_ALL = D.rocks.concat(D.rocks2 || []);
/* An image only counts when it is a real data URL. The text source carries the token __IMG__ in its place,
   and an <img> pointing at that token would be a broken picture. */
const okImg = u => typeof u === "string" && (u.indexOf("data:image/") === 0 || /^photos\/[\w.-]+\.jpg$/.test(u));
const onlyImgs = o => { const r = {}; for (const k in (o || {})) if (okImg(o[k])) r[k] = o[k]; return r; };
const CREDITS = D.credits || {}, RCREDITS = D.rcredits || {}, THUMBS = D.thumbs || {};
const PHNOTE = D.photoNotes || {};
const FEAT = D.feat || {m:{},r:{}};

/* ---------- photo licences: three states, the same rule the encyclopedia follows ----------
   1  our record names a licence            -> embed the photo, credit it, link the licence
   2  a file with no licence, no permission -> never embed it; link the source page instead
   3  source page only                      -> link only
   The unlicensed badge belongs to 2 and 3, never to 1. A photo without a named licence is
   filtered out here, so no screen can embed one by accident. */
const LIC_NONE = {"": 1, "not licensed": 1, "no licence": 1, "no license": 1, "unknown": 1, "none": 1, "n/a": 1};
function licUrl(l) {
  const s = String(l || "").trim();
  if (/^cc0/i.test(s)) return "https://creativecommons.org/publicdomain/zero/1.0/";
  const m = /^CC BY(-SA)? (\d\.\d)(?: ([a-z]{2}))?$/i.exec(s);
  if (!m) return "";
  return "https://creativecommons.org/licenses/" + (m[1] ? "by-sa" : "by") + "/" + m[2] + "/" + (m[3] ? m[3] + "/" : "");
}
function licOK(kind, id) {
  const cr = (kind === "r" ? RCREDITS : CREDITS)[id];
  if (!cr || !cr[1] || LIC_NONE[String(cr[1]).trim().toLowerCase()]) return false;
  if (!cr[2]) return false;
  return true;
}
const licOnly = (o, kind) => { const r = {}; for (const k in (o || {})) if (licOK(kind, k)) r[k] = o[k]; return r; };
const PHOTOS = licOnly(onlyImgs(D.photos), "m");
const RPHOTOS = licOnly(onlyImgs(D.rphotos), "r");
const SPEC = D.specimens || [], LONG = D.long || {}, SPHOTOS = (function () { const r = {}; for (const k in (D.sphotos || {})) { const l = [].concat(D.sphotos[k]).filter(okImg); if (l.length) r[k] = l; } return r; })();
const LS = "rockid.web.v1";

/* ---------- state ---------- */
function blankTests() {
  return { mohs: null, sg: null, nailScratch: null, coinScratch: null, knifeScratch: null,
           scratchesGlass: null, streak: null, acid: null, magnet: null, heft: null,
           lustre: null, fracture: null, grain: null, expert: false };
}
function blankTraits() { return { structure: null, grain: null, acid: null, shade: null, minerals: [] }; }

const BUILD = "b-bright-bright20261218d";
let ULIB = { entries: [] }; // declared early: cold deep link to mylib renders before the library section loads
const S = { lang: "ar", theme: null, route: "home", specimens: [], kit: {},
            tests: blankTests(), traits: blankTraits(), guide: blankTraits(), guideStep: 0,
            mineralId: null, rockId: null, unitId: null, lat: null, lon: null, search: "", flash: "" };
S.photo = null; S.answer = null; S.match = null; S.stage = 0; S.busy = false; S.error = ""; S.menu = false;
const MODEL_CHAIN = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"];   // every id read off ai.google.dev/gemini-api/docs/models and its free tier on /pricing
const DEFAULT_MODEL = MODEL_CHAIN[0];
const DEAD_MODELS = ["gemini-4-argon", "gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.5-flash", "gemini-2.5-pro"];   // 2.0 shut down, 1.5 gone, 2.5 deprecated and auto-routed
S.notice = ""; S.key = ""; S.model = DEFAULT_MODEL; S.req = 0;
S.desc = { text: "", ans: null, off: [], busy: false, err: "", gem: null, weak: false, confident: false };
S.backRoute = "home";
S.su = { first: "", last: "", email: "" };   // what he typed, kept across a re-render so a field error never blanks the form
S.suErr = {};                                 // field name -> message key
S.inEmail = ""; S.inErr = {}; S.rec = "";
S.profOpen = null; S.emailFull = false;   // the profile shows one open group at a time
S.chat = { msgs: [], ctx: null, busy: false, err: "" };
S.shot = null;          // {url, w, h} of the photo being analysed, in memory only
S.regions = null;       // colour regions of that photo
S.composition = [];     // [{id, pct}] he confirmed from the regions

/* Arabic-first: Lithos starts in Arabic for its first audience (Egyptian
   universities and Arabic readers everywhere). A saved explicit choice always
   wins, and the EN / عربي switch sits in the top bar on every screen. */
function browserLang() {
  let list = [];
  try { list = (navigator.languages && navigator.languages.length) ? navigator.languages.slice() : [navigator.language || ""]; } catch (e) { list = []; }
  for (const l of list) if (/^ar\b/i.test(String(l))) return "ar";
  return "ar"; /* Arabic-first default; English is one tap away and then saved */
}
function detectLang() { return browserLang(); }

/* the app lives on its dark violet ground. The device's colour scheme does not change that: a phone set
   to light must not hand him a white app he has never seen, so only an explicit choice in Settings is
   allowed to switch it, and there is no default path to light. */
function curTheme() { return (S.theme === "dark" && S.themeChosen === true) ? "dark" : "light"; } /* bright default; field mode only when chosen */

/* ---------- per-account local partitioning (sync-ready, no backend yet) ----------
   Specimens, kit and tombstones live in partitions keyed by account id ("guest" when
   signed out). Signing in claims the guest partition into the account (merge by id);
   signing out or switching account swaps the visible partition, so one person's
   samples never show under another's account on a shared device. Records carry
   ownerId + updatedAt and deletions leave tombstones: the shape a future sync
   (docs/sync-activation.md) needs, with last-writer-wins by updatedAt. */
const PART = { owner: "guest", partitions: {} };
function currentOwner() {
  const u = window.RockAuth && RockAuth.user();
  return (u && u.id) ? String(u.id) : "guest";
}
function blankPartition() { return { specimens: [], kit: {}, tombstones: [] }; }
function partitionOf(owner) {
  if (!PART.partitions[owner]) PART.partitions[owner] = blankPartition();
  const p = PART.partitions[owner];
  if (!Array.isArray(p.specimens)) p.specimens = [];
  if (!p.kit || typeof p.kit !== "object") p.kit = {};
  if (!Array.isArray(p.tombstones)) p.tombstones = [];
  return p;
}
function applyPartition(owner) {
  PART.owner = owner;
  const p = partitionOf(owner);
  S.specimens = p.specimens;
  S.kit = p.kit;
}
function claimGuest(owner) {
  if (owner === "guest") return;
  const guest = partitionOf("guest"), mine = partitionOf(owner);
  const have = {};
  mine.specimens.forEach(sp => { have[String(sp.id)] = 1; });
  guest.specimens.forEach(sp => {
    if (!have[String(sp.id)]) { sp.ownerId = owner; mine.specimens.push(sp); }
  });
  Object.keys(guest.kit).forEach(k => { if (!(k in mine.kit)) mine.kit[k] = guest.kit[k]; });
  mine.tombstones = mine.tombstones.concat(guest.tombstones).slice(-200);
  PART.partitions.guest = blankPartition();
  /* user-library entries claim the same way */
  try {
    if (typeof ULIB !== "undefined" && ULIB.entries) {
      let changed = false;
      ULIB.entries.forEach(e => { if (!e.ownerId || e.ownerId === "guest") { e.ownerId = owner; changed = true; } });
      if (changed) ulibStore();
    }
  } catch (e) {}
}
function ownerChanged(user) {
  const owner = (user && user.id) ? String(user.id) : "guest";
  if (owner === PART.owner) return;
  /* save the outgoing partition's current references first */
  const out = partitionOf(PART.owner);
  out.specimens = S.specimens; out.kit = S.kit;
  claimGuest(owner);
  applyPartition(owner);
  S.chat = chatLoad();
  persist();
  if (owner === "guest" && NAV_GUARDED[S.route]) navTo("signin", { replace: true });
  else if (typeof render === "function") render();
}
function tombstone(kind, id) {
  const p = partitionOf(PART.owner);
  p.tombstones.push({ id: String(id), kind: kind, ownerId: PART.owner, deletedAt: new Date().toISOString() });
  p.tombstones = p.tombstones.slice(-200);
}
function persist() {
  try {
    const p = partitionOf(PART.owner);
    p.specimens = S.specimens; p.kit = S.kit;
    /* specimens/kit mirror the current partition for older builds and backup tools */
    localStorage.setItem(LS, JSON.stringify({ treeView: S.treeView, lang: S.lang, langChosen: S.langChosen === true, theme: S.theme, themeChosen: S.themeChosen === true, prefsV: 3, specimens: S.specimens, kit: S.kit, partitions: PART.partitions, key: S.key, model: S.model }));
    if (window.RockDB && RockDB.syncState) { const r = RockDB.syncState({ specimens: S.specimens, kit: S.kit }, PART.owner); if (r && r.catch) r.catch(function () {}); }
    return true;
  } catch (e) { return false; }
}
function restore() {
  try {
    const r = JSON.parse(localStorage.getItem(LS) || "{}");
    /* an explicit choice wins over the device language, on every load and every route */
    /* prefsV<3 choices predate the bright release and were often set by old
       defaults, not by the person: reset once to light/Arabic (Ahmed's phone
       stayed dark/English after bf290d5 because restore honoured them). */
    const fresh = r.prefsV === 3;
    S.lang = (fresh && r.langChosen === true && (r.lang === "en" || r.lang === "ar")) ? r.lang : detectLang();
    S.theme = (fresh && (r.theme === "light" || r.theme === "dark")) ? r.theme : "light"; S.themeChosen = fresh && r.themeChosen === true;
    S.langChosen = fresh && r.langChosen === true;
    S.treeView = (r.treeView === "grid") ? "grid" : "list";
    const normSpecimens = list => (Array.isArray(list) ? list : []).filter(x => x && typeof x === "object").map(x => {
      const sp = Object.assign({}, x,
        { id: String(x.id != null ? x.id : Date.now() + Math.random()), tests: Object.assign({}, x.tests || {}) });
      /* legacy records stored only display names; recover the type id by exact name
         match so the notebook row can open the type. No match stays null, never guessed. */
      if (!sp.typeId) {
        const hitM = MIN.concat(D.tier2 || []).find(z => z.en === sp.resultEn || z.ar === sp.result);
        const hitR = !hitM && ROCKS_ALL.find(z => z.en === (sp.resultEn || sp.result) || z.ar === sp.result);
        if (hitM) { sp.typeId = hitM.id; sp.typeKind = "m"; }
        else if (hitR) { sp.typeId = hitR.id; sp.typeKind = "r"; }
        else { sp.typeId = null; sp.typeKind = null; }
      }
      return sp;
    });
    if (r.partitions && typeof r.partitions === "object") {
      for (const owner in r.partitions) {
        const p = r.partitions[owner] || {};
        PART.partitions[owner] = { specimens: normSpecimens(p.specimens),
          kit: (p.kit && typeof p.kit === "object") ? p.kit : {},
          tombstones: Array.isArray(p.tombstones) ? p.tombstones : [] };
      }
    } else {
      /* legacy single-owner storage becomes the current account's (or guest's) partition */
      const owner = currentOwner();
      PART.partitions[owner] = { specimens: normSpecimens(r.specimens),
        kit: (r.kit && typeof r.kit === "object") ? r.kit : {}, tombstones: [] };
    }
    applyPartition(currentOwner());
    if (typeof r.key === "string") S.key = r.key;
    if (typeof r.model === "string" && r.model && DEAD_MODELS.indexOf(r.model) < 0) S.model = r.model;
  } catch (e) {
    S.lang = detectLang();
  }
}

/* ---------- text helpers ---------- */
function t(k, vars) {
  let s = (UI[S.lang] && UI[S.lang][k]) || (UI.en[k] || k);
  if (vars) for (const key in vars) s = s.split("{" + key + "}").join(vars[key]);
  return s;
}
const ar = () => S.lang === "ar";
function nm(o) { return o ? (ar() ? o.ar : o.en) : ""; }
function body(o, field) { return o ? (ar() ? o[field + "Ar"] : o[field + "En"]) || "" : ""; }
/* values that exist in the data but are not something he can pick: shown, never offered as a choice */
const EXTRA = {
  fracture: {
    elastic: { ar: "مرن (تنثني الرقائق ثم تعود)", en: "elastic (flakes bend and spring back)" },
    flaky: { ar: "رقائقي", en: "flaky" },
    micaceous: { ar: "رقائقي (مثل الميكا)", en: "micaceous" }
  },
  cls: {
    بركانية: { ar: "بركانية", en: "Volcanic" }
  }
};
function lab(kind, key) {
  const g = (LAB[kind] && LAB[kind][key]) || (EXTRA[kind] && EXTRA[kind][key]);
  return g ? (ar() ? g.ar : g.en) : (key || "");
}
function labs(kind, str) {            // "uneven,earthy" -> two labels
  return String(str || "").split(",").map(k => lab(kind, k.trim())).filter(Boolean).join(" / ");
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fmt(n) { return String(n); }

/* ---------- mineral engine (same rules as the app) ---------- */
const W = { hardness: 3.0, streak: 2.6, magnet: 2.2, acid: 2.2, heft: 2.2, lustre: 1.6, fracture: 0.7, sg: 3.0, grain: 0.4 };
const ATTRS = ["hardness", "streak", "lustre", "acid", "magnet", "heft", "fracture"];
const MARGIN = 2.5, MIN_TESTS = 2;
const PRIOR = { quartz: .5, calcite: .5, pyrite: .5, hematite: .5, magnetite: .5, gypsum: .5, orthoclase: .5, plagioclase: .5,
  muscovite: .25, biotite: .25, chalcopyrite: .25, galena: .25, malachite: .25, dolomite: .25, halite: .25, fluorite: .25, kaolinite: .25 };

function hardnessBracket(x) {
  let lo = 0, hi = 10, any = false;
  if (x.nailScratch != null) { any = true; if (x.nailScratch) hi = Math.min(hi, 2.5); else lo = Math.max(lo, 2.5); }
  if (x.coinScratch != null) { any = true; if (x.coinScratch) hi = Math.min(hi, 3.5); else lo = Math.max(lo, 3.5); }
  if (x.knifeScratch != null) { any = true; if (x.knifeScratch) hi = Math.min(hi, 5.5); else lo = Math.max(lo, 5.5); }
  if (x.scratchesGlass != null) { any = true; if (x.scratchesGlass) lo = Math.max(lo, 5.5); else hi = Math.min(hi, 5.5); }
  return any ? [lo, hi] : null;
}
function known(x, a) {
  if (a === "sg") return x.sg != null;
  if (a === "hardness") return x.mohs != null || x.nailScratch != null || x.coinScratch != null || x.knifeScratch != null || x.scratchesGlass != null;
  return x[a] != null;
}
function recorded(x, a) {
  if (a === "hardness") {
    if (x.mohs != null) return "m:" + x.mohs;
    const b = hardnessBracket(x); if (!b) return null;
    if (b[1] <= 2.5) return "nail";
    if (b[1] <= 3.5) return "coin";
    if (b[1] <= 5.5) return "knife";
    return "hard";
  }
  if (a === "magnet") return x.magnet == null ? null : (x.magnet ? "yes" : "no");
  return x[a] == null ? null : x[a];
}
function heftOf(m) { const s = (m.sgMin + m.sgMax) / 2; return s >= 4.2 ? "heavy" : (s >= 2.9 ? "average" : "light"); }
function has(a, v) { return Array.isArray(a) && a.indexOf(v) >= 0; }

function quality(m, a, v) {
  if (v == null) return 0;
  if (a === "hardness") {
    if (String(v).startsWith("m:")) {
      const h = parseFloat(v.slice(2));
      if (h >= m.hMin - .3 && h <= m.hMax + .3) return 1;
      const d = h < m.hMin ? m.hMin - h : h - m.hMax;
      return -Math.min(1, (d - .3) / 1.2);
    }
    let blo = 0, bhi = 10;
    if (v === "nail") bhi = 2.5;
    else if (v === "coin") { blo = 2.5; bhi = 3.5; }
    else if (v === "knife") { blo = 3.5; bhi = 5.5; }
    else if (v === "hard" || v === "glass") blo = 5.5;
    else return 0;
    const mlo = m.hMin - .3, mhi = m.hMax + .3;
    if (mlo <= bhi && mhi >= blo) return 1;
    const gap = mlo > bhi ? mlo - bhi : blo - mhi;
    return -Math.min(1, gap / 1.5);
  }
  if (a === "sg") {
    const x = parseFloat(v); if (isNaN(x)) return 0;
    if (x >= m.sgMin - .2 && x <= m.sgMax + .2) return 1;
    const d = x < m.sgMin ? m.sgMin - x : x - m.sgMax;
    return -Math.min(1, (d - .2) / 2.0);
  }
  if (a === "streak") {
    if (has(m.streak, v)) return 1;
    if (v === "colourless" && has(m.streak, "white")) return .8;
    if (v === "white" && has(m.streak, "colourless")) return .8;
    if (v === "gray" && has(m.streak, "black")) return .4;
    if (v === "black" && has(m.streak, "gray")) return .4;
    if (v === "orange" && (has(m.streak, "red") || has(m.streak, "yellow") || has(m.streak, "brown"))) return .4;
    if ((v === "red" || v === "yellow" || v === "brown") && has(m.streak, "orange")) return .4;
    return -1;
  }
  if (a === "lustre") {
    if (has(m.lustre, v)) return 1;
    const isM = z => z === "metallic" || z === "submetallic";
    const mm = has(m.lustre, "metallic") || has(m.lustre, "submetallic");
    if (isM(v) && mm) return .5;                       // metallic and submetallic are neighbours
    if (mm !== isM(v)) return -1.5;
    const near = { dull: ["earthy"], earthy: ["dull"], waxy: ["greasy", "resinous"], greasy: ["waxy", "resinous"],
                   resinous: ["greasy", "waxy"], silky: ["pearly"], pearly: ["silky"], vitreous: ["adamantine"], adamantine: ["vitreous"] };
    if ((near[v] || []).some(z => has(m.lustre, z))) return .4;
    return -1.2;
  }
  if (a === "acid") {
    if (v === m.acid) return 1;
    if (m.acid === "strong" && v === "weak") return .4;
    if (m.acid === "weak" && v === "strong") return .5;
    if (m.acid === "none" && v === "weak") return -.6;
    if (m.acid === "weak" && v === "none") return -.5;
    return -1;
  }
  if (a === "magnet") {
    const yes = v === "yes";
    if (yes) return m.mag === 2 ? 1 : (m.mag === 1 ? 0 : -1);
    return m.mag === 2 ? -1 : (m.mag === 1 ? -.4 : 1);
  }
  if (a === "heft") {
    const mv = heftOf(m);
    if (mv === v) return 1;
    if (mv === "average" || v === "average") return -.4;
    return -1;
  }
  if (a === "fracture") {
    const fr = String(m.fracture || "").split(",").map(z => z.trim())
      .filter(z => ["conchoidal", "uneven", "splintery", "hackly", "earthy"].indexOf(z) >= 0);
    if (!fr.length) return 0;          // elastic / flaky / micaceous: nothing he can pick, so no verdict either way
    if (has(fr, v)) return 1;
    if (fr.indexOf("conchoidal") >= 0 && v === "uneven") return .3;
    if (fr.indexOf("uneven") >= 0 && v === "conchoidal") return .3;
    if (fr.indexOf("uneven") >= 0 && v === "earthy") return .3;
    if (fr.indexOf("earthy") >= 0 && v === "uneven") return .3;
    return -.5;
  }
  return 0;
}

function analyse(x) {
  const scored = x.sg != null ? ATTRS.concat(["sg"]) : ATTRS;
  // A mineral he confirmed in the photo regions is evidence that it is present, never proof:
  // the boost is capped well below MARGIN so it can shift the ranking but never decide alone.
  const compBoost = {};
  for (const c of (S.composition || [])) compBoost[c.id] = Math.min(1.5, (c.pct / 100) * 2.0);
  const ranked = MIN.map(m => {
    let sc = PRIOR[m.id] || 0;
    sc += compBoost[m.id] || 0;
    const good = [], bad = [];
    for (const a of scored) {
      const v = recorded(x, a);
      if (v == null) continue;
      const q = quality(m, a, v);
      sc += W[a] * q;
      if (q >= .5) good.push(desc(a, v));
      else if (q <= -.5) bad.push(desc(a, v));
    }
    return { m: m, score: sc, good: good, bad: bad };
  });
  ranked.sort((p, q) => q.score - p.score);
  let recordedN = 0;
  for (const a of ATTRS) if (known(x, a)) recordedN++;
  const best = ranked[0] || null, second = ranked[1] || null;
  const margin = best && second ? best.score - second.score : 99;
  let conflict = false;
  if (best) for (const a of ATTRS) {
    const v = recorded(x, a);
    if (v != null && W[a] >= 2 && quality(best.m, a, v) <= -.5) conflict = true;
  }
  const confident = recordedN >= MIN_TESTS && margin >= MARGIN && !conflict && best && best.score > 0;
  return { ranked: ranked, best: best, second: second, recorded: recordedN, confident: !!confident, conflict: conflict,
           next: nextQuestion(x, ranked) };
}
function desc(a, v) {
  if (a === "hardness") {
    if (String(v).startsWith("m:")) return t("library_hardness") + " " + v.slice(2);
    return v === "nail" ? t("h_nail") : v === "coin" ? t("h_coin") : v === "knife" ? t("h_knife") : t("h_hard");
  }
  if (a === "streak") return t("library_streak") + " " + lab("streak", v);
  if (a === "lustre") return t("library_lustre") + " " + lab("lustre", v);
  if (a === "acid") return lab("acid", v);
  if (a === "magnet") return v === "yes" ? t("m_yes") : t("m_no");
  if (a === "heft") return lab("heft", v);
  if (a === "fracture") return lab("fracture", v);
  if (a === "sg") return t("library_sg") + " " + v;
  return v;
}

function optionsFor(a) {
  if (a === "hardness") return [["nail", t("h_nail")], ["coin", t("h_coin")], ["knife", t("h_knife")], ["hard", t("h_hard")]];
  if (a === "streak") return Object.keys(LAB.streak).map(k => [k, lab("streak", k)]);
  if (a === "lustre") return Object.keys(LAB.lustre).map(k => [k, lab("lustre", k)]);
  if (a === "acid") return Object.keys(LAB.acid).map(k => [k, lab("acid", k)]);
  if (a === "magnet") return [["yes", t("m_yes")], ["no", t("m_no")]];
  if (a === "heft") return Object.keys(LAB.heft).map(k => [k, lab("heft", k)]);
  if (a === "fracture") return Object.keys(LAB.fracture).map(k => [k, lab("fracture", k)]);
  if (a === "grain") return Object.keys(LAB.grain).map(k => [k, lab("grain", k)]);
  if (a === "sg") return [["2.5", "< 2.7"], ["2.85", "2.7 – 3.0"], ["3.3", "3.0 – 3.6"], ["4.0", "3.6 – 4.5"], ["5.0", "4.5 – 5.5"], ["6.5", "5.5 – 7.5"], ["8.5", "> 7.5"]];
  return [];
}
function applyOption(x, a, v) {
  if (a === "hardness") {
    if (String(v).startsWith("m:")) { x.mohs = parseFloat(v.slice(2)); return; }
    x.mohs = null;
    if (v === "nail") { x.nailScratch = true; x.coinScratch = true; x.knifeScratch = true; }
    else if (v === "coin") { x.nailScratch = false; x.coinScratch = true; x.knifeScratch = true; }
    else if (v === "knife") { x.nailScratch = false; x.coinScratch = false; x.knifeScratch = true; }
    else { x.nailScratch = false; x.coinScratch = false; x.knifeScratch = false; }
    x.scratchesGlass = null;
    return;
  }
  if (a === "magnet") { x.magnet = v === "yes"; return; }
  if (a === "sg") { x.sg = parseFloat(v); return; }
  x[a] = v;
}
function ease(a) { return a === "hardness" ? 1.15 : a === "streak" ? 1 : a === "acid" ? .85 : a === "magnet" ? .8 : a === "heft" ? .6 : a === "lustre" ? .5 : a === "fracture" ? .35 : .3; }
function nextQuestion(x, ranked) {
  const attrs = ATTRS.filter(a => !known(x, a));
  if (x.expert && x.sg == null) attrs.push("sg");
  if (!attrs.length) return null;
  const top1 = ranked[0], top2 = ranked[1];
  let bestA = null, bestS = -1;
  for (const a of attrs) {
    const opts = optionsFor(a);
    if (!opts.length) continue;
    let total = 0; const counts = [];
    for (const o of opts) {
      let n = 0;
      for (const c of ranked) if (quality(c.m, a, o[0]) >= .5) n++;
      counts.push(n); total += n;
    }
    if (total < 2) continue;
    let h = 0;
    for (const n of counts) { if (n <= 0) continue; const p = n / total; h -= p * Math.log2(p); }
    const ig = Math.max(0, Math.log2(counts.length) - h);
    let splits = false;
    if (top1 && top2) for (const o of opts) {
      if (quality(top1.m, a, o[0]) >= .5 && quality(top2.m, a, o[0]) < .5) { splits = true; break; }
    }
    const s = ig * ease(a) + (splits ? 2 : 0);
    if (s > bestS) { bestS = s; bestA = a; }
  }
  if (!bestA) return null;
  return { attr: bestA, text: t("q_" + bestA), options: optionsFor(bestA) };
}

/* ---------- rock classification ---------- */
function classify(traits) {
  const scored = ROCKS.map(rt => {
    let s = 0;
    if (traits.structure) s += rt.structure === traits.structure ? 2.5 : -1;
    if (traits.grain) { if (rt.grain === "any") s += 0; else if (rt.grain === traits.grain) s += 1.5; else s -= .5; }
    if (traits.acid) {
      if (rt.acid === "any") s += 0;
      else if (rt.acid === traits.acid) s += 2;
      else if (rt.acid === "weak" && traits.acid === "strong") s += .5;
      else s -= 1.5;
    }
    if (traits.shade) { if (rt.shade === "any") s += 0; else if (rt.shade === traits.shade) s += 1; else s -= .8; }
    let hit = 0;
    for (const m of traits.minerals) if (has(rt.keyMinerals, m)) hit++;
    s += Math.min(3, hit * 1.5);
    return { r: rt, score: s };
  });
  scored.sort((a, b) => b.score - a.score);
  const any = !!(traits.structure || traits.grain || traits.acid || traits.shade || traits.minerals.length);
  const margin = scored.length > 1 ? scored[0].score - scored[1].score : 99;
  return { ranked: scored, best: scored[0] || null, second: scored[1] || null, any: any,
           confident: any && margin >= 2 && scored[0] && scored[0].score > 0 };
}

/* ---------- geological units ---------- */
function inPoly(poly, lon, lat) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function segDist(lon, lat, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let tt = l2 === 0 ? 0 : ((lon - a[0]) * dx + (lat - a[1]) * dy) / l2;
  tt = Math.max(0, Math.min(1, tt));
  const px = a[0] + tt * dx, py = a[1] + tt * dy;
  return Math.hypot(lon - px, lat - py);
}
function unitAt(lat, lon) {
  for (const f of UNITS) {
    if (f.corridor) {
      let d = 1e9;
      for (let i = 0; i < f.corridor.length - 1; i++) d = Math.min(d, segDist(lon, lat, f.corridor[i], f.corridor[i + 1]));
      if (d <= f.width) return f;
    } else if (f.polygon && inPoly(f.polygon, lon, lat)) return f;
  }
  return null;
}

/* ---------- exports ---------- */
function download(name, text, type) {
  const blob = new Blob([text], { type: type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function toCSV(rows) {
  return rows.map(r => r.map(v => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(",")).join("\r\n");
}

/* ---------- small render helpers ---------- */
function typeTotal() {
  /* count the types the library actually holds. Counting only the ones with a photo made the
     About screen say 29 rock types while the library screen listed 30, from the same data. */
  return { m: MIN.length, r: ROCKS_ALL.length, f: UNITS.length };
}
/* Every number the screens print comes from d.counts (build/counts.py writes it into
   data.json), so the app and the site can never drift apart. The fallback only runs if an
   older data.json is still cached on a device. */
function CNT() {
  const c = D && D.counts;
  if (c && c.entries) return c;
  const t = typeTotal();
  return { entries: t.m + (D.tier2 || []).length + t.r, minerals: t.m + (D.tier2 || []).length,
           rocks_encyclopedia: t.r, rocks_identified: ROCKS.length, rocks_extra: Math.max(0, t.r - ROCKS.length) };
}
/* where a source link goes: the button names the host, so it never claims Wikimedia for a museum page */
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
function sourceBtn(cr) {
  if (!cr || !cr[2]) return '';
  const h = hostOf(cr[2]);
  return '<p><a class="btn ghost sm" href="' + esc(cr[2]) + '" target="_blank" rel="noopener">' +
    esc(t("photo_full", { h: h || cr[2] })) + '</a></p>';
}
/* the credit: author, the licence as a link, then the page the picture came from */
function creditLine(cr) {
  const lu = licUrl(cr[1]);
  const lic = lu ? '<a href="' + esc(lu) + '" target="_blank" rel="noopener">' + esc(cr[1]) + '</a>' : esc(cr[1]);
  /* a credit with no named author prints the licence alone: a placeholder phrase in the name slot
     reads as if someone had been named */
  const who = String(cr[0] || '').trim();
  const named = who && !/^(غير مذكور|not stated|unknown|n\/a)/i.test(who);
  return '<p class="small">' + esc(L("الصورة", "Photo")) + ': ' + (named ? esc(who) + ' — ' : '') + lic + '</p>' + sourceBtn(cr);
}
/* states 2 and 3: no embed, the same credit and licence, and a link to the page that holds the picture */
function sourceOnly(cr) {
  return '<p class="small">' + esc(L("لا صورة مرخّصة معروضة لهذا المدخل. الصورة على صفحة مصدرها:",
    "No licensed photo is shown for this entry. The picture is on its source page:")) + '</p>' + creditLine(cr);
}
function hueOf(id) { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360; return h; }
function thumb(id, cls) {
  if (PHOTOS[id]) return '<img class="' + cls + '" src="' + (THUMBS[id] || PHOTOS[id]) + '" alt="" loading="lazy" decoding="async">';
  const h = hueOf(id);
  return '<div class="' + cls + '" style="background:linear-gradient(135deg,hsl(' + h + ',28%,42%),hsl(' + ((h + 40) % 360) + ',22%,26%))"></div>';
}
function chip(label, on, action) {
  return '<button class="chip" aria-pressed="' + (on ? "true" : "false") + '" onclick="' + action + '">' +
    (on ? '<span class="dot" aria-hidden="true"></span>' : '') + esc(label) + '</button>';
}
function kv(k, v) { return v ? '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>' : ""; }
function kvr(k, v) { return v ? '<dt>' + esc(k) + '</dt><dd><span dir="ltr" style="unicode-bidi:isolate">' + esc(v) + '</span></dd>' : ""; }

/* ---------- views ---------- */
/* ---------- the offline match: his photo measured on the device, ranked against the library ----------
   Same twelve numbers and the same weights as the Android build, so both give the same order. */
const FW = [1.0, 1.0, 1.0, 0.8, 1.0, 1.2, 1.0, 1.3, 1.0, 1.2, 0.6, 0.6];
const MS = {
  title: { ar: "النتيجة من الصورة", en: "Result from the photo" },
  tone: { ar: "ما قُرئ من صورتك", en: "What was read from your photo" },
  rocks: { ar: "أقرب الصخور", en: "Closest rocks" },
  mins: { ar: "أقرب المعادن", en: "Closest minerals" },
  offline: { ar: "هذه مطابقة بصرية مع صور المكتبة على الجهاز، وليست تحليلًا مخبريًا. الاختبارات هي التي تؤكد.",
             en: "A visual match against the library photos on the device, not a lab analysis. The tests confirm it." },
  nokey: { ar: "بدون مفتاح يقارن التطبيق صورتك بصور المكتبة على الجهاز، وتتغير النتيجة مع كل صورة. ولمزيد من الرأي، أضف مفتاح Gemini في الإعدادات مرة واحدة.",
           en: "Without a key the app compares your photo with the library photos on the device, and the result changes with every photo. For a second opinion, add a Gemini key in settings once." },
  stage1: { ar: "جارٍ قراءة الصورة…", en: "Reading the photo..." },
  stage2: { ar: "جارٍ قياس اللون واللمعان…", en: "Measuring colour and lustre..." },
  stage3: { ar: "جارٍ قياس الملمس والحبيبات…", en: "Measuring texture and grain..." },
  stage4: { ar: "جارٍ ترتيب الاحتمالات…", en: "Ranking the possibilities..." }
};
const ms = k => ar() ? MS[k].ar : MS[k].en;

/* Halve a big photo step by step until its long side is at most maxSide (used for the copy sent to the screen and to
   the model). The 96 px measurement below is left exactly as it was: on same-scene test pairs it matched the library
   as well as any of the alternatives tried. */
function reduceTo(img, maxSide) {
  let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, el = img;
  while (Math.max(w, h) > maxSide) {
    const k = Math.max(w, h) / 2 >= maxSide ? 0.5 : maxSide / Math.max(w, h);
    const nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k));
    const c = document.createElement("canvas"); c.width = nw; c.height = nh;
    const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.drawImage(el, 0, 0, w, h, 0, 0, nw, nh);
    el = c; w = nw; h = nh;
  }
  return { el: el, w: w, h: h };
}

function featFromImg(img) {
  /* What the specimen is, not what the room around it is.
     The frame is reduced to 96 px, the border ring is taken as the background, the white balance is levelled against
     it when it is a pale neutral, and every pixel close to that background colour is dropped before anything is
     measured. A grey card or a bench under the rock therefore cannot turn a red rock grey, and the hue is the
     circular mean of the pixels that carry colour, so a shadow cannot drag it either. */
  const N = 96, cv = document.createElement("canvas");
  cv.width = N; cv.height = N;
  const g = cv.getContext("2d", { willReadFrequently: true });
  const keep = 0.74;
  const cw = Math.max(8, Math.round(img.naturalWidth * keep)), ch = Math.max(8, Math.round(img.naturalHeight * keep));
  g.drawImage(img, (img.naturalWidth - cw) / 2, (img.naturalHeight - ch) / 2, cw, ch, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data;
  const n = N * N;
  const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
  let br = 0, bg = 0, bb = 0, rc = 0;
  for (let i = 0; i < n; i++) {
    R[i] = d[i * 4] / 255; G[i] = d[i * 4 + 1] / 255; B[i] = d[i * 4 + 2] / 255;
    const y = (i / N) | 0, x = i % N;
    if (y < 2 || y >= N - 2 || x < 2 || x >= N - 2) { br += R[i]; bg += G[i]; bb += B[i]; rc++; }
  }
  br /= rc; bg /= rc; bb /= rc;
  const bmax = Math.max(br, bg, bb), bsat = bmax <= 0 ? 0 : (bmax - Math.min(br, bg, bb)) / bmax;
  if (bmax > 0.45 && bsat < 0.25) {
    const m = (br + bg + bb) / 3;
    const kr = Math.min(1.6, Math.max(0.6, m / Math.max(br, 1e-6)));
    const kg = Math.min(1.6, Math.max(0.6, m / Math.max(bg, 1e-6)));
    const kb = Math.min(1.6, Math.max(0.6, m / Math.max(bb, 1e-6)));
    if (kr !== 1 || kg !== 1 || kb !== 1) {
      for (let i = 0; i < n; i++) { R[i] = Math.min(1, R[i] * kr); G[i] = Math.min(1, G[i] * kg); B[i] = Math.min(1, B[i] * kb); }
      br *= kr; bg *= kg; bb *= kb;
    }
  }
  const mask = new Uint8Array(n);
  let kn = 0;
  for (let i = 0; i < n; i++) {
    const dr = R[i] - br, dg = G[i] - bg, db = B[i] - bb;
    if (Math.sqrt((dr * dr + dg * dg + db * db) / 3) > 0.12) { mask[i] = 1; kn++; }
  }
  if (kn < n * 0.25) { for (let i = 0; i < n; i++) mask[i] = 1; kn = n; }
  const luma = new Float32Array(n), satA = new Float32Array(n);
  let sr = 0, sg = 0, sb = 0, sv = 0, ss = 0, scol = 0, hx = 0, hy = 0, hw = 0;
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    const r = R[i], gg = G[i], b = B[i];
    sr += r; sg += gg; sb += b;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    const v = mx, s = mx <= 0 ? 0 : (mx - mn) / mx;
    sv += v; ss += s; satA[i] = s; scol += (mx - mn);
    luma[i] = 0.299 * r + 0.587 * gg + 0.114 * b;
    const dd = mx - mn;
    if (dd > 0.0001 && s >= 0.12 && v > 0.18) {
      let hh;
      if (mx === r) hh = ((gg - b) / dd + 6) % 6;
      else if (mx === gg) hh = (b - r) / dd + 2;
      else hh = (r - gg) / dd + 4;
      hh /= 6;
      const w = s * s;
      hx += Math.cos(2 * Math.PI * hh) * w; hy += Math.sin(2 * Math.PI * hh) * w; hw += w;
    }
  }
  const val = sv / kn, sat = ss / kn;
  let hue = hw > 0 ? Math.atan2(hy, hx) / (2 * Math.PI) : 0;
  if (hue < 0) hue += 1;
  const strength = hw / kn;
  let meanL = 0;
  for (let i = 0; i < n; i++) if (mask[i]) meanL += luma[i];
  meanL /= kn;
  let vL = 0, vS = 0;
  for (let i = 0; i < n; i++) { if (!mask[i]) continue; vL += (luma[i] - meanL) ** 2; vS += (satA[i] - sat) ** 2; }
  let lap = 0, edges = 0, inner = 0;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x;
    if (!mask[i] || !mask[i - 1] || !mask[i + 1] || !mask[i - N] || !mask[i + N]) continue;
    const c0 = luma[i];
    lap += Math.abs(4 * c0 - luma[i - 1] - luma[i + 1] - luma[i - N] - luma[i + N]);
    const gx = luma[i + 1] - luma[i - 1], gy = luma[i + N] - luma[i - N];
    if (Math.sqrt(gx * gx + gy * gy) > 0.16) edges++;
    inner++;
  }
  if (!inner) inner = 1;
  /* brightness is carried by val alone: the three colour numbers are chromaticity, so a photo taken in dim light
     is not pushed towards the darkest type in the library. Measured on a degraded copy of every library photo
     (half size, JPEG 55, 15% darker): the type's own photo still came back first 47/78 instead of 43/78. */
  const tot = sr + sg + sb + 1e-6;
  const F = [3 * sr / tot, 3 * sg / tot, 3 * sb / tot, hue, sat, val, Math.min(1, Math.sqrt(vL / kn) * 2.2),
             Math.min(1, (lap / inner) * 6), Math.min(1, edges / inner * 2.5), scol / kn,
             Math.min(1, Math.sqrt(vS / kn) * 2.0), 1 - val];
  F.str = strength;          // how much colour the specimen carries, for the wording only
  F.kept = kn / n;
  return F;
}

function dist(a, b) {
  let sum = 0, w = 0;
  for (let i = 0; i < 12; i++) { const d = a[i] - b[i]; sum += FW[i] * d * d; w += FW[i]; }
  return Math.sqrt(sum / w);
}
const simScore = d => 100 * Math.exp(-d / 0.42);

function toneOf(f) {
  const val = f[5], rough = f[7], sat = f[4], hue = f[3];
  const str = (f.str === undefined ? 1 : f.str);
  const shade = val > 0.62 ? (ar() ? "فاتح" : "light") : val > 0.38 ? (ar() ? "متوسط" : "mid") : (ar() ? "غامق" : "dark");
  const tex = rough > 0.42 ? (ar() ? "خشن" : "rough") : rough > 0.22 ? (ar() ? "متساوي" : "even") : (ar() ? "ناعم" : "smooth");
  let c;
  if (sat < 0.12 || str < 0.05) {
    c = val > 0.78 ? (ar() ? "أبيض" : "white") : val > 0.30 ? (ar() ? "رمادي" : "grey") : (ar() ? "أسود" : "black");
  } else {
    const deg = hue * 360;
    if (deg >= 12 && deg < 36 && sat >= 0.30 && val >= 0.45) c = ar() ? "ذهبي" : "golden";
    else if (deg >= 8 && deg < 45 && val < 0.60) c = ar() ? "بني" : "brown";
    else if (deg < 18 || deg >= 345) c = ar() ? "أحمر" : "red";
    else if (deg < 42) c = ar() ? "برتقالي" : "orange";
    else if (deg < 70) c = ar() ? "أصفر" : "yellow";
    else if (deg < 165) c = ar() ? "أخضر" : "green";
    else if (deg < 255) c = ar() ? "أزرق" : "blue";
    else if (deg < 290) c = ar() ? "بنفسجي" : "purple";
    else c = ar() ? "وردي" : "pink";
  }
  return shade + " · " + tex + " · " + c;
}

/* The library is measured here, by the same function in the same browser as the visitor's photo, whenever its photo
   is on the page. The numbers stored in the data are only the fallback for a photo that is not there. */
const LIB = { m: Object.assign({}, FEAT.m || {}), r: Object.assign({}, FEAT.r || {}) };
let libPromise = null;
function startLib() {
  if (libPromise) return libPromise;
  libPromise = (async function () {
  const jobs = [];
  for (const id in PHOTOS) jobs.push(["m", id, PHOTOS[id]]);
  for (const id in RPHOTOS) jobs.push(["r", id, RPHOTOS[id]]);
  for (const j of jobs) {
    const im = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = j[2]; });
    if (im && im.naturalWidth) { try { LIB[j[0]][j[1]] = featFromImg(im); } catch (e) { /* keep the stored numbers */ } }
    await new Promise(res => setTimeout(res, 0));
  }
  })();
  return libPromise;
}
const libReady = { then(res, rej) { return startLib().then(res, rej); } };
["pointerdown", "keydown", "touchstart"].forEach(function (ev) {
  document.addEventListener(ev, function kick() {
    ["pointerdown", "keydown", "touchstart"].forEach(function (e2) { document.removeEventListener(e2, kick); });
    startLib();
  }, { once: true });
});

function rankPhoto(f, kind, limit) {
  const table = LIB[kind] || {}, out = [];
  // the photo itself says light or dark, coarse or fine: the same nudge the Android build applies
  const shade = f[5] > 0.55 ? "light" : "dark";
  const grain = f[7] > 0.40 ? "coarse" : f[7] < 0.18 ? "fine" : "medium";
  for (const id in table) {
    let s = simScore(dist(f, table[id]));
    if (kind === "r") {
      const r = ROCKS.find(z => z.id === id);
      if (r) {
        if (r.shade && r.shade !== "any") s += (r.shade === shade ? 4 : -5);
        if (r.grain === grain) s += 3;
        else if ((grain === "coarse" && r.grain === "fine") || (grain === "fine" && r.grain === "coarse")) s -= 4;
      }
      s = Math.max(1, Math.min(99, s));
    }
    out.push({ id: id, score: s });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit || 3);
}

function modelCard() {
  const list = S.modelRank || [];
  if (!list.length) return "";
  let h = '<section class="panel"><h2>' + esc(t("model_title")) + '</h2><p class="small">' + esc(t("model_note")) + '</p>';
  for (const c of list) {
    const o = (c.kind === "r" ? ROCKS : MIN).filter(z => z.id === c.id)[0];
    const open = "App.open" + (c.kind === "r" ? "Rock" : "Mineral") + "(\'" + c.id + "\')";
    h += '<div class="rank"><div style="flex:1"><div><a href="#" onclick="' + open + ';return false">' + esc(o ? nm(o) : c.id) + '</a></div>' +
      (c.reason ? '<div class="small">' + esc(c.reason) + '</div>' : "") +
      '<div class="bar"><i style="width:' + c.pct + '%"></i></div></div>' +
      '<span class="small">' + esc(L("ثقة", "confidence")) + ' <span dir="ltr">' + c.pct + '%</span></span></div>';
  }
  return h + '</section>';
}

function matchCard() {
  const m = S.match;
  if (!m) return "";
  const nameOf = (kind, id) => {
    const o = (kind === "r" ? ROCKS : MIN).find(z => z.id === id);
    return o ? nm(o) : id;
  };
  let h = '<section class="panel"><h2>' + esc(t("local_title")) + '</h2><p class="small">' + esc(t("local_note")) + '</p>' +
    '<p class="small">' + esc(ms("tone")) + '</p><p><b>' + esc(toneOf(m.f)) + '</b></p>';
  const block = (title, kind, list) => {
    if (!list.length) return "";
    let o = '<h3>' + esc(title) + '</h3>';
    list.forEach(c => {
      const open = kind === "r" ? "App.openRock('" + c.id + "')" : "App.openMineral('" + c.id + "')";
      o += '<div class="rank"><div style="flex:1"><div><a href="#" onclick="' + open + ';return false">' +
        esc(nameOf(kind, c.id)) + '</a></div><div class="bar"><i style="width:' + Math.round(c.score) + '%"></i></div></div>' +
        '<span class="small">' + esc(L("تشابه", "similarity")) + ' <span dir="ltr">' + Math.round(c.score) + '%</span></span></div>';
    });
    return o;
  };
  h += block(ms("rocks"), "r", m.rocks) + block(ms("mins"), "m", m.minerals);
  // a first place only means something when it is clear of the next one: otherwise say so instead of naming a winner
  const top = (m.rocks[0] || m.minerals[0]), third = (m.rocks[2] || m.minerals[2]);
  if (top && third && top.score - third.score < 8) {
    h += '<p class="small" style="color:var(--warn)">' + esc(t("match_close")) + '</p>';
  }
  h += '<p class="small">' + esc(ms("offline")) + '</p>';
  if (!S.key) h += '<p class="small">' + esc(ms("nokey")) + '</p>' +
    '<button class="btn ghost sm" onclick="App.go(\'settings\')">' + esc(t("nav_settings")) + '</button>';
  return h + '</section>';
}

/* ---------- identify from a description: words instead of a photo ----------
   He writes what he sees and this ranks the library against it on the device.
   The percentage is how much of what he actually stated the type agrees with,
   never a probability, and a type that contradicts something he said drops. */
const DESC_CHIPS = [["اللون", "Colour"], ["الوزن", "Weight"], ["اللمعان", "Lustre"],
                    ["الصلابة", "Hardness"], ["المخدش", "Streak"], ["المكان", "Place"]];
const DW = { colour: 1, shade: .6, streak: 1.3, hardness: 1.3, heft: .9, lustre: .8,
             acid: .7, magnet: .7, grain: .6, structure: .6, place: .5 };
const DCOLOUR = [["ابيض", "white"], ["بيض", "white"], ["اسود", "black"], ["سود", "black"], ["رمادي", "gray"],
  ["رصاصي", "gray"], ["بني", "brown"], ["احمر", "red"], ["حمر", "red"], ["اصفر", "yellow"], ["ذهبي", "yellow"],
  ["اخضر", "green"], ["خضر", "green"], ["ازرق", "blue"], ["برتقالي", "orange"], ["بنفسجي", "purple"],
  ["موف", "purple"], ["وردي", "pink"], ["زهري", "pink"], ["نحاسي", "brown"], ["فضي", "gray"],
  ["شفاف", "colourless"], ["عديم اللون", "colourless"], ["بلا لون", "colourless"],
  ["white", "white"], ["black", "black"], ["grey", "gray"], ["gray", "gray"], ["brown", "brown"],
  ["red", "red"], ["yellow", "yellow"], ["golden", "yellow"], ["green", "green"], ["blue", "blue"],
  ["orange", "orange"], ["purple", "purple"], ["pink", "pink"], ["colourless", "colourless"],
  ["colorless", "colourless"], ["transparent", "colourless"], ["silver", "gray"], ["copper", "brown"]];
const DCOLOURLABEL = { white: ["أبيض", "white"], black: ["أسود", "black"], gray: ["رمادي", "grey"],
  brown: ["بني", "brown"], red: ["أحمر", "red"], yellow: ["أصفر", "yellow"], green: ["أخضر", "green"],
  blue: ["أزرق", "blue"], orange: ["برتقالي", "orange"], purple: ["بنفسجي", "purple"],
  pink: ["وردي", "pink"], colourless: ["عديم اللون", "colourless"] };
const DLUSTRE = [["زجاجي", "vitreous"], ["معدني", "metallic"], ["ترابي", "earthy"], ["دهني", "greasy"],
  ["حريري", "silky"], ["لؤلؤي", "pearly"], ["ماسي", "adamantine"], ["راتنجي", "resinous"],
  ["مطفي", "earthy"], ["باهت", "earthy"], ["لامع", "shiny"], ["لمعان", "shiny"],
  ["vitreous", "vitreous"], ["metallic", "metallic"], ["earthy", "earthy"], ["greasy", "greasy"],
  ["silky", "silky"], ["pearly", "pearly"], ["adamantine", "adamantine"], ["resinous", "resinous"],
  ["shiny", "shiny"], ["glossy", "shiny"], ["dull", "earthy"]];
const DHARD = [["ظفر", 2.5], ["fingernail", 2.5], ["مسمار", 3.5], ["nail", 3.5], ["عمله", 3.5], ["coin", 3.5],
  ["سكين", 5.5], ["knife", 5.5], ["مبرد", 5.5], ["file", 5.5], ["زجاج", 5.5], ["glass", 5.5],
  ["حديد", 6.5], ["steel", 6.5]];
const DPLACES = ["الصحراء الشرقيه", "سيناء", "اسوان", "البحر الاحمر", "الفيوم", "الواحات", "وادي",
  "جبل", "ساحل", "دلتا", "المقطم", "عتاقه", "زعفرانه", "راس غارب", "صحراء", "شاطئ"];
const DSTOP = ["علي", "على", "اللي", "التي", "الذي", "كان", "بس", "كمان", "جدا", "اوي", "في", "من",
  "مع", "عند", "لقيته", "لقيتها", "لقيت", "شكله", "شكلها", "لونه", "لونها", "حاجه", "حاجة", "نوع",
  "صخره", "صخرة", "معدن", "حجر", "this", "that", "with", "from", "very", "rock", "stone"];

function dnorm(s) {
  return String(s || "").toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); })
    .replace(/[^\w\u0600-\u06FF.]+/g, " ").replace(/\s+/g, " ").trim();
}

function dhardness(s) {
  let lo = 1, hi = 10, hit = false;
  for (const pair of DHARD) {
    const w = pair[0], hv = pair[1];
    const e = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pos = new RegExp("(^|\\s)" + e + "\\s+(مش|ما|لا)?\\s*(بيخدشه|يخدشه|بيسجله|بتخدشه|تخدشه|بيخدشها)").exec(s);
    const rev = new RegExp("(بيخدش|يخدش|بيسجل|بتخدش|تخدش)\\s+(ال)?" + e).exec(s);
    if (pos) {
      if (pos[2]) lo = Math.max(lo, hv);            // the material does NOT scratch it
      else hi = Math.min(hi, hv + 0.3);             // the material scratches it
      hit = true;
    } else if (rev) { lo = Math.max(lo, hv); hit = true; }
  }
  const m = /(صلابه|hardness)\s*(ال)?\s*(\d+(?:[.,]\d+)?)/.exec(s);
  if (m) { const v = parseFloat(m[3].replace(",", ".")); if (v >= 1 && v <= 10) { lo = v; hi = v; hit = true; } }
  if (!hit) return null;
  if (hi < lo) hi = lo;
  return [lo, hi];
}

function dstreak(s) {
  const i = Math.max(s.indexOf("المخدش"), s.indexOf("مخدشه"), s.indexOf("مخدش"), s.indexOf("streak"));
  if (i < 0) return "";
  const seg = s.slice(i, i + 32);
  for (const pair of DCOLOUR) if (seg.indexOf(pair[0]) >= 0) return pair[1];
  return "";
}

function dparse(text) {
  const s = " " + dnorm(text) + " ";
  const A = [];
  const words = [];
  for (const pair of DCOLOUR) if (s.indexOf(pair[0]) >= 0 && words.indexOf(pair[0]) < 0) words.push(pair[0]);
  if (words.length) {
    const can = [];
    for (const w of words) { const c = DCOLOUR.filter(x => x[0] === w)[0][1]; if (can.indexOf(c) < 0) can.push(c); }
    A.push({ key: "colour", words: words, can: can });
  }
  if (/(داكن|غامق|dark)/.test(s)) A.push({ key: "shade", v: "dark" });
  else if (/(فاتح|pale|light colou?r)/.test(s)) A.push({ key: "shade", v: "light" });
  const h = dhardness(s);
  if (h) A.push({ key: "hardness", min: h[0], max: h[1] });
  const heft = /(تقيل جدا|ثقيل جدا|very heavy)/.test(s) ? "veryheavy"
    : /(تقيل|ثقيل|heavy)/.test(s) ? "heavy"
    : /(خفيف|feels light|light weight)/.test(s) ? "light"
    : /(متوسط|average weight|وزنه عادي)/.test(s) ? "average" : "";
  if (heft) A.push({ key: "heft", v: heft });
  const lus = [];
  for (const pair of DLUSTRE) if (s.indexOf(pair[0]) >= 0 && lus.indexOf(pair[1]) < 0) lus.push(pair[1]);
  if (lus.length) A.push({ key: "lustre", v: lus });
  const st = dstreak(s);
  if (st) A.push({ key: "streak", v: st });
  if (/(مش بيتفاعل|مفيش تفاعل|لا يتفاعل|no reaction|does not react|مش بيفور)/.test(s)) A.push({ key: "acid", v: "none" });
  else if (/(بيفور|فوران|فقاعات|بيتفاعل|يتفاعل|fizz|bubbl|reacts)/.test(s)) A.push({ key: "acid", v: "some" });
  if (/(مش مغناطيسي|مش بينجذب|not magnetic|no magnet)/.test(s)) A.push({ key: "magnet", v: 0 });
  else if (/(مغناطيس|بيجذب|magnetic|attracted)/.test(s)) A.push({ key: "magnet", v: 1 });
  const grain = /(خشن|خشانه|coarse)/.test(s) ? "coarse" : /(ناعم|نعومه|fine grained)/.test(s) ? "fine"
    : /(متوسط الحبيبات|medium grained)/.test(s) ? "medium" : "";
  if (grain) A.push({ key: "grain", v: grain });
  const stc = /(بلوري|crystalline)/.test(s) ? "crystalline" : /(فتاتي|clastic)/.test(s) ? "clastic"
    : /(شرائطي|متورق|ورقي|foliated)/.test(s) ? "foliated" : "";
  if (stc) A.push({ key: "structure", v: stc });
  const pl = [];
  for (const p of DPLACES) if (s.indexOf(p) >= 0) pl.push(p);
  if (pl.length) A.push({ key: "place", v: pl });
  return A;
}

function dlabel(a) {
  if (a.key === "colour") return L("اللون", "Colour") + ": " + a.can.map(c => L(DCOLOURLABEL[c][0], DCOLOURLABEL[c][1])).join(" / ");
  if (a.key === "shade") return L("درجة اللون", "Shade") + ": " + (a.v === "dark" ? L("غامق", "dark") : L("فاتح", "light"));
  if (a.key === "hardness") {
    const lo = fmt(a.min), hi = fmt(a.max);
    const txt = a.min === a.max ? lo : (a.min <= 1 ? L("أقل من ", "under ") + hi : L("من ", "from ") + lo + " " + L("لـ ", "to ") + hi);
    return L("الصلابة", "Hardness") + ": " + txt;
  }
  if (a.key === "heft") return L("الوزن", "Weight") + ": " +
    ({ veryheavy: L("ثقيل جدًا", "very heavy"), heavy: L("ثقيل", "heavy"), light: L("خفيف", "light"), average: L("متوسط", "average") })[a.v];
  if (a.key === "lustre") return L("اللمعان", "Lustre") + ": " + a.v.map(v => v === "shiny" ? L("لامع", "shiny") : lab("lustre", v)).join(" / ");
  if (a.key === "streak") return L("المخدش", "Streak") + ": " + lab("streak", a.v);
  if (a.key === "acid") return L("الحمض", "Acid") + ": " + (a.v === "none" ? L("لا يتفاعل", "no reaction") : L("يفور", "fizzes"));
  if (a.key === "magnet") return L("المغناطيس", "Magnet") + ": " + (a.v ? L("ينجذب", "attracted") : L("لا ينجذب", "not attracted"));
  if (a.key === "grain") return L("الحبيبات", "Grain") + ": " + lab("grain", a.v);
  if (a.key === "structure") return L("البنية", "Structure") + ": " + lab("structure", a.v);
  if (a.key === "place") return L("المكان", "Place") + ": " + a.v.join(" / ");
  return a.key;
}

function dscore(T, kind, attrs) {
  let sum = 0, wsum = 0, hits = 0, stated = 0, conflict = false;
  for (const a of attrs) {
    const w = DW[a.key] || .5;
    let v = null;
    if (a.key === "colour") {
      const tc = dnorm((T.coloursAr || "") + " " + (T.coloursEn || ""));
      let any = false;
      for (const word of a.words) if (tc.indexOf(word) >= 0) any = true;
      let anyColour = false;
      for (const pair of DCOLOUR) if (tc.indexOf(pair[0]) >= 0) anyColour = true;
      v = any ? 1 : (anyColour ? -0.6 : 0);
    } else if (a.key === "shade") {
      if (kind === "r" && T.shade && T.shade !== "any") v = T.shade === a.v ? 1 : -0.8;
    } else if (a.key === "hardness") {
      if (kind === "m" && T.hMax != null) v = (T.hMax >= a.min - 0.4 && T.hMin <= a.max + 0.4) ? 1 : -1;
    } else if (a.key === "heft") {
      if (kind === "m" && T.sgMin != null) {
        const mid = (T.sgMin + T.sgMax) / 2;
        const ok = a.v === "veryheavy" ? mid >= 5 : a.v === "heavy" ? mid >= 3.4
          : a.v === "light" ? mid <= 2.7 : (mid > 2.6 && mid < 3.6);
        v = ok ? 1 : -0.8;
      }
    } else if (a.key === "lustre") {
      if (kind === "m" && T.lustre) {
        const Ls = T.lustre || [], shiny = ["vitreous", "metallic", "adamantine", "resinous", "pearly"];
        const ok = a.v.indexOf("shiny") >= 0 ? Ls.some(x => shiny.indexOf(x) >= 0) : a.v.some(x => Ls.indexOf(x) >= 0);
        v = ok ? 1 : -0.8;
      }
    } else if (a.key === "streak") {
      if (kind === "m" && T.streak) v = T.streak.indexOf(a.v) >= 0 ? 1 : -1;
    } else if (a.key === "acid") {
      if (T.acid) v = (a.v === "none" ? T.acid === "none" : T.acid !== "none") ? 1 : -0.8;
    } else if (a.key === "magnet") {
      if (T.mag != null) v = ((a.v === 1 && T.mag >= 1) || (a.v === 0 && T.mag === 0)) ? 1 : -0.8;
    } else if (a.key === "grain") {
      if (kind === "r" && T.grain) v = T.grain === a.v ? 1 : -0.5;
    } else if (a.key === "structure") {
      if (kind === "r" && T.structure) v = T.structure === a.v ? 1 : -0.5;
    } else if (a.key === "place") {
      const t2 = dnorm((T.whereAr || "") + " " + (T.whereEn || "") + " " + (T.descAr || "") + " " + (T.descEn || ""));
      let any = false;
      for (const p of a.v) if (t2.indexOf(p) >= 0) any = true;
      v = any ? 1 : 0;
    }
    if (v == null) continue;
    stated++;
    wsum += w;
    if (v > 0) hits++;
    sum += w * v;
    if (v <= -0.8) conflict = true;
  }
  return { base: wsum ? Math.max(0, sum / wsum) : 0, hits: hits, stated: stated, conflict: conflict };
}

function dkw(T, text) {
  const toks = dnorm(text).split(" ").filter(w => w.length >= 4 && DSTOP.indexOf(w) < 0);
  const hay = dnorm([T.ar, T.en, T.formula || "", T.descAr || "", T.descEn || "",
    (T.keyMinerals || []).join(" ")].join(" "));
  let n = 0;
  for (const w of toks) if (hay.indexOf(w) >= 0) n++;
  return n;
}

function describeMatch(text) {
  const attrs = dparse(text);
  const out = [];
  const add = (kind, o) => {
    const sc = dscore(o, kind, attrs);
    const kw = dkw(o, text);
    const pct = Math.max(1, Math.min(99, Math.round(sc.base * 92 + Math.min(8, kw * 2))));
    out.push({ kind: kind, id: o.id, obj: o, pct: pct, hits: sc.hits, stated: sc.stated, conflict: sc.conflict });
  };
  for (const m of MIN) add("m", m);
  for (const r of ROCKS) add("r", r);
  out.sort((a, b) => b.pct - a.pct);
  return { attrs: attrs, ranked: out };
}

function descSure(m) {
  const a = m.ranked[0], b = m.ranked[1];
  return !!(a && b && a.pct >= 60 && (a.pct - b.pct) >= 8 && a.hits >= 2 && !a.conflict && m.attrs.length >= 2);
}

function dsep(a, b) {
  const A = a.obj, B = b.obj;
  if (a.kind === "m" && b.kind === "m") {
    if (A.streak && B.streak && A.streak.join() !== B.streak.join())
      return t("dsep_streak", { a: A.streak.map(k => lab("streak", k)).join("/"), b: B.streak.map(k => lab("streak", k)).join("/") });
    if (A.hMin !== B.hMin || A.hMax !== B.hMax)
      return t("dsep_hard", { a: fmt(A.hMin) + "-" + fmt(A.hMax), b: fmt(B.hMin) + "-" + fmt(B.hMax) });
    if (A.acid !== B.acid) return t("dsep_acid");
    if ((A.mag >= 1) !== (B.mag >= 1)) return t("dsep_mag");
    if (A.sgMin !== B.sgMin) return t("dsep_sg", { a: fmt(A.sgMin) + "-" + fmt(A.sgMax), b: fmt(B.sgMin) + "-" + fmt(B.sgMax) });
  }
  if (a.kind === "r" && b.kind === "r") {
    if (A.grain !== B.grain) return t("dsep_grain", { a: lab("grain", A.grain), b: lab("grain", B.grain) });
    if (A.structure !== B.structure) return t("dsep_struct", { a: lab("structure", A.structure), b: lab("structure", B.structure) });
  }
  return t("dsep_generic");
}

function viewDescribe() {
  const d = S.desc;
  if (d.ans) return viewDescAnswer();
  let h = '<div class="grid wide"><section class="panel">';
  h += '<h2>' + esc(t("desc_title")) + '</h2><p class="small">' + esc(t("desc_lead")) + '</p>';
  const micOK = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  h += '<div class="fieldwrap"><textarea aria-label="' + esc(t("desc_title")) + '" id="rockid-desc" name="rockid-desc" class="bigfield" rows="4" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" oninput="App.descText(this.value)" placeholder="' +
       esc(t("desc_ph")) + '">' + esc(d.text) + '</textarea>' +
       (micOK ? '<button class="fmic" type="button" aria-label="' + esc(L("تكلّم بالوصف", "Speak the description")) + '" onclick="App.descMic()">' +
         '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg></button>' : '') +
       '</div>';
  h += '<p class="small" style="margin-top:12px">' + esc(t("desc_chips")) + '</p><div class="chips">';
  for (const c of DESC_CHIPS) h += '<button class="chip" onclick="App.dchip(\'' + c[0] + '\')">' + esc(L(c[0], c[1])) + '</button>';
  h += '</div>';
  h += '<div class="row" style="margin-top:14px"><button class="btn big" onclick="App.describeSend()">' + esc(t("desc_send")) + '</button></div>';
  if (d.err) h += '<p class="small" style="color:var(--bad);margin-top:10px">' + esc(d.err) + '</p>';
  h += '<p class="small" style="margin-top:10px">' + esc(t("desc_local")) + '</p>';
  h += '</section></div>';
  return h;
}

function viewDescAnswer() {
  const d = S.desc, a = d.ans;
  let h = '<div class="grid wide">';
  h += '<section class="panel"><h2>' + esc(t("desc_result")) + '</h2>';
  h += '<p class="small">' + esc(t("desc_understood")) + '</p><div class="chips">';
  if (a.attrs.length) {
    for (const at of a.attrs) {
      const off = d.off.indexOf(at.key) >= 0;
      h += chip(dlabel(at), !off, "App.descIgnore('" + at.key + "')");
    }
  } else h += '<span class="small">' + esc(t("desc_nothing")) + '</span>';
  h += '</div>';

  const top = a.ranked.slice(0, 5);
  if (!a.attrs.length || !top.length) {
    h += '<p class="small" style="margin-top:12px">' + esc(t("desc_none")) + '</p>';
  } else {
    if (d.confident) {
      h += '<h3 style="margin-top:14px">' + esc(t("desc_confident", { n: nm(top[0].obj) })) + '</h3>';
    } else {
      h += '<h3 style="margin-top:14px">' + esc(t("desc_notsure")) + '</h3><p class="small">' +
        esc(t("desc_two", { a: nm(top[0].obj), b: nm(top[1].obj) })) + '</p>';
    }
    h += '<h3 style="margin-top:12px">' + esc(t("desc_rank")) + '</h3>';
    top.forEach((c, i) => {
      const o = c.obj;
      h += '<div class="drank" onclick="App.open' + (c.kind === "r" ? "Rock" : "Mineral") + '(\'' + c.id + '\')">' +
        (c.kind === "r" ? rockThumbHTML(c.id) : thumb(c.id, "thumb sq")) +
        '<div class="dtx"><div><b>' + (i + 1) + '. ' + esc(nm(o)) + '</b> <span class="small">' +
        esc(ar() ? o.en : o.ar) + '</span></div><div class="bar"><i style="width:' + c.pct + '%"></i></div>' +
        '<div class="small">' + esc(L("تشابه", "similarity")) + ' <span dir="ltr">' + c.pct + '%</span>' +
        (c.stated ? ' · ' + esc(t("desc_fits", { n: c.hits, m: c.stated })) : "") + '</div></div></div>';
    });
    if (!d.confident && top[1]) h += '<div class="note" style="margin-top:12px">' + esc(t("desc_sep", { s: dsep(top[0], top[1]) })) + '</div>';
  }
  h += '<p class="small" style="margin-top:12px">' + esc(t("desc_via_local")) + '</p>';

  if (d.gem) {
    h += '<h3 style="margin-top:14px">' + esc(t("desc_gem_title")) + '</h3>';
    const g = d.gem;
    if (g.raw) h += '<p style="white-space:pre-wrap">' + esc(g.raw) + '</p>';
    else {
      if (g.enough === false) h += '<p class="small" style="color:var(--warn)">' + esc(t("desc_gem_missing")) + '</p>';
      const cs = g.candidates || [];
      cs.slice(0, 3).forEach((c, i) => {
        const hit = (MIN.concat(ROCKS)).filter(z => (z.ar && z.ar === c.name) || (z.en && String(z.en).toLowerCase() === String(c.name).toLowerCase()))[0];
        h += '<div class="drank">' + (hit ? (ROCKS.indexOf(hit) >= 0 ? rockThumbHTML(hit.id) : thumb(hit.id, "thumb sq")) : '<span class="thumb sq ph"></span>') +
          '<div class="dtx"><div><b>' + (i + 1) + '. ' + esc(c.name || "") + '</b></div><div class="small">' + esc(c.reason || "") + '</div></div></div>';
      });
      const miss = g.missing || [];
      if (miss.length) h += '<p class="small">' + esc(t("desc_gem_missing")) + ': ' + esc(miss.join(" · ")) + '</p>';
      else if (g.enough === false) h += '<p class="small">' + esc(L("الوصف وحده لا يكفي للفصل بين الاحتمالات؛ اختبار ميداني أو صورة أوضح قد يحسم.",
        "The description alone cannot separate the candidates; a field test or a clearer photo may settle it.")) + '</p>';
      if (g.note) h += '<p class="small"><b>' + esc(L("ما لا يقوله الوصف:", "What the description cannot tell:")) + '</b> ' + esc(g.note) + '</p>';
    }
    h += '<p class="small">' + esc(t("desc_via_gemini")) + '</p>';
  } else if (d.weak && !S.key) {
    h += '<p class="small" style="margin-top:12px">' + esc(t("desc_gem_off")) + '</p>' +
      '<button class="btn ghost sm" onclick="App.go(\'settings\')">' + esc(t("nav_settings")) + '</button>';
  }
  if (d.busy) h += '<p class="small" style="margin-top:10px">' + esc(t("desc_gem_working")) + '</p>';
  if (d.err) h += '<p class="small" style="color:var(--bad);margin-top:10px">' + esc(d.err) + '</p>';

  h += '<div class="row" style="margin-top:14px"><button class="btn ghost" onclick="App.describeEdit()">' + esc(t("desc_edit")) + '</button>' +
       (top.length && top[0] ? '<button class="btn ghost" onclick="App.chat({kind:\'' + top[0].kind + '\',id:\'' + top[0].id + '\'})">' + esc(t("chat_about")) + '</button>' : '') + '</div>';
  h += '</section></div>';
  return h;
}

function descPrompt(text, ranked) {
  const lang = ar() ? "Arabic (Egyptian, as written in Egypt)" : "English";
  const cands = ranked.slice(0, 6).map(c => nm(c.obj) + " (" + (c.obj.en) + ") " + c.pct + "%").join("; ");
  return "A person in the field describes a rock or mineral in their own words, in Arabic or English, with no photo.\n" +
    "Their description: \"" + text + "\"\n" +
    "A local matcher over a fixed library of Egyptian minerals and rocks ranked these, with a crude fit percentage: " + cands + ".\n" +
    "Answer in " + lang + ".\n" +
    "Reply with JSON only, no markdown: {\"enough\":true,\"candidates\":[{\"name\":\"type from the library if it fits\",\"reason\":\"one short line\"}],\"missing\":[\"a field test or observation that would separate them\"],\"note\":\"what the description cannot tell\"}\n" +
    "At most three candidates, best first. If the description cannot separate them, set enough to false, name what is missing, and say plainly in note what the words cannot settle. " +
    "Never invent a certainty you do not have: this is a match from words, not a lab result.";
}

async function descAskGemini(tok) {
  const d = S.desc;
  const models = [S.model || DEFAULT_MODEL].concat(MODEL_CHAIN).filter((m, i, arr) => arr.indexOf(m) === i && DEAD_MODELS.indexOf(m) < 0);
  let last = "", unknown = false;
  for (const model of models) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) +
        ":generateContent?key=" + encodeURIComponent(S.key), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: descPrompt(d.text, d.ans.ranked) }] }],
          generationConfig: { maxOutputTokens: 2048, responseMimeType: "application/json" }
        })
      });
      let j = null;
      try { j = await r.json(); } catch (e) { j = null; }
      if (tok !== S.req) return;
      const em = j && j.error && j.error.message ? j.error.message : "";
      if (r.status === 404 || (r.status === 400 && /not found|no longer (available|supported)|has been (deprecated|shut)|unsupported model/i.test(em))) {
        last = String(r.status); unknown = true; continue;
      }
      if (RETRY_STATUS.indexOf(r.status) >= 0) { last = String(r.status); await wait(500); continue; }
      if (!r.ok) { d.busy = false; d.err = errText(r.status, j); render(); return; }
      const cand = (j && j.candidates && j.candidates[0]) || {};
      const parts = (cand.content && cand.content.parts) || [];
      d.gem = parseAnswer(parts.filter(p => !p.thought).map(p => p.text || "").join(""));
      d.busy = false;
      if (model !== S.model) { S.model = model; persist(); }
      render();
      return;
    } catch (e) {
      if (tok !== S.req) return;
      last = String(e && e.message ? e.message : e); unknown = false;
    }
  }
  d.busy = false;
  d.err = unknown ? t("ai_nomodel") : (last === "429" ? t("ai_quota") : t("ai_busy"));
  render();
}

/* ---------- the assistant: a real conversation, kept on the device ----------
   Two doors, one engine. The sparkle in the top bar is general geology; the row above
   the tab bar opens the specimen side (describe in words, or talk about what is on screen). */
const CHAT_KEY = "rockid.chat.1";
const SESSION_KEY = "rockid.session.v1";

/* The chat is ephemeral for a guest: it lives in memory for as long as this screen is open and
   is never written to storage, so a reload or a closed tab loses it. Only a signed-in session
   is allowed to keep a thread, and until accounts exist that thread is kept on this device and
   is labelled as such - nothing is claimed to be on a server. */
function signedIn() {
  if (window.RockAuth && RockAuth.user()) return true;
  try { const o = JSON.parse(localStorage.getItem("rockid.auth.v1") || "null"); return !!(o && o.access); }
  catch (e) { return false; }
}
function chatKey() { return CHAT_KEY + "." + currentOwner(); }
function chatLoad() {
  if (!signedIn()) return { msgs: [], ctx: null };
  try {
    /* legacy unpartitioned thread moves to the signed-in account once, then is gone */
    const legacy = localStorage.getItem(CHAT_KEY);
    if (legacy && !localStorage.getItem(chatKey())) localStorage.setItem(chatKey(), legacy);
    if (legacy) localStorage.removeItem(CHAT_KEY);
    const o = JSON.parse(localStorage.getItem(chatKey()) || "{}");
    if (o && Array.isArray(o.msgs)) return { msgs: o.msgs.slice(-40), ctx: o.ctx || null };
  } catch (e) { /* private mode: keep the thread in memory */ }
  return { msgs: [], ctx: null };
}
function chatSave() {
  if (!signedIn()) { try { localStorage.removeItem(CHAT_KEY); } catch (e) { /* nothing */ } return; }
  try { localStorage.setItem(chatKey(), JSON.stringify({ msgs: S.chat.msgs.slice(-40), ctx: S.chat.ctx })); } catch (e) { /* nothing to do */ }
}

function chatCtxBlock() {
  const c = S.chat.ctx;
  if (!c) return "";
  const o = (c.kind === "r" ? ROCKS : MIN).filter(z => z.id === c.id)[0];
  if (!o) return "";
  let s = "The specimen on his screen: " + o.ar + " (" + o.en + ")" + (o.formula ? ", formula " + o.formula : "") + ".\n";
  if (S.match) {
    const list = (S.match.minerals || []).concat(S.match.rocks || []);
    const hit = list.filter(z => z.id === c.id)[0];
    if (hit) s += "The photo match gave it a similarity of " + Math.round(hit.score) + "%.\n";
    const others = list.filter(z => z.id !== c.id).slice(0, 2).map(z => {
      const t2 = (c.kind === "r" ? ROCKS : MIN).filter(q => q.id === z.id)[0];
      return (t2 ? t2.ar + " (" + t2.en + ")" : z.id) + " " + Math.round(z.score) + "%";
    });
    if (others.length) s += "The other candidates were: " + others.join(", ") + ".\n";
  }
  return s;
}

/* the entries that matter for this turn, not the whole database */
function chatLibraryContext(text) {
  const ids = [];
  const add = function (kind, id) { if (id && ids.filter(z => z.id === id).length === 0) ids.push({ kind: kind, id: id }); };
  if (S.chat.ctx) add(S.chat.ctx.kind, S.chat.ctx.id);
  for (const h of chatNameHits(text)) add(h.kind, h.id);
  if (S.desc && S.desc.ans && S.desc.ans.ranked) {
    for (const c of S.desc.ans.ranked.slice(0, 2)) add(c.kind, c.id);
  }
  const lines = [];
  for (const z of ids.slice(0, 3)) {
    const o = (z.kind === "r" ? ROCKS : MIN).filter(q => q.id === z.id)[0];
    if (!o) continue;
    const bits = [o.ar + " (" + o.en + ")"];
    if (o.formula) bits.push("formula " + o.formula);
    if (o.hMin != null) bits.push("hardness " + o.hMin + (o.hMax !== o.hMin ? "-" + o.hMax : ""));
    if (o.streak) bits.push("streak " + o.streak.map(k => lab("streak", k)).join("/"));
    if (o.lustre) bits.push("lustre " + o.lustre.map(k => lab("lustre", k)).join("/"));
    if (o.sgMin != null) bits.push("specific gravity " + o.sgMin + (o.sgMax !== o.sgMin ? "-" + o.sgMax : ""));
    if (o.acid) bits.push("acid " + lab("acid", o.acid));
    if (o.mag != null) bits.push("magnet " + (o.mag >= 1 ? "attracted" : "not attracted"));
    if (o.fracture) bits.push("fracture " + labs("fracture", o.fracture));
    if (o.grain) bits.push("grain " + lab("grain", o.grain));
    if (o.shade) bits.push("shade " + o.shade);
    if (o.keyMinerals) bits.push("key minerals " + o.keyMinerals.join(", "));
    const hasPhoto = (z.kind === "r" ? RPHOTOS[z.id] : PHOTOS[z.id]) ? "yes" : "no";
    bits.push("photo in library " + hasPhoto);
    const d = (o.descEn || o.descAr || "").slice(0, 240);
    lines.push("- " + bits.join(", ") + (d ? ". " + d : ""));
  }
  return lines.length ? "Library entries that matter here (the app's own reference data):\n" + lines.join("\n") + "\n" : "";
}

function chatPrompt(askText) {
  const q = String(askText || "");
  const askedArabic = /[\u0600-\u06FF]/.test(q);
  const lang = (askedArabic || (!q && ar())) ? "Arabic (formal Modern Standard Arabic, as written in Egypt)" : "English";
  return "LANGUAGE - READ THIS FIRST AND OBEY IT ABOVE EVERYTHING ELSE BELOW.\n" +
    "His last question is written in " + (askedArabic ? "Arabic" : "English") + ", so your entire answer is in " + lang + ".\n" +
    "If the question is Arabic - Modern Standard or Egyptian colloquial - every sentence of the answer is Arabic, " +
    "even though the reference material, the formulas and your own notes are in English. " +
    "Never answer an Arabic question in English. Never answer an English question in Arabic.\n" +
    "If the question is too short to tell, answer in " + (ar() ? "Arabic" : "English") + ", the language the app is in now.\n" +
    "Now, the rest: you are the earth-science assistant inside RockID, a field app for rocks and minerals.\n" +
    "REGISTER: mirror how he writes. Colloquial Egyptian in, colloquial Egyptian out; formal Arabic in, formal Arabic out; " +
    "English in, English out; mixed Arabic with English technical terms in, the same mix out. " +
    "Match his register, do not perform it: no caricature, no slang he did not use, no dialect flourishes.\n" +
    "FORMAT: plain readable text. Write a chemical formula as plain characters, Cu2CO3(OH)2 or FeS2, or simply name the compound in Arabic. " +
    "Never use LaTeX, never a dollar sign, never \\text{}, never markdown maths. Bold with ** is allowed only for a word that must stand out.\n" +
    "LENGTH: lead with the answer in one or two sentences. Add a line of detail only when the question needs it. " +
    "No preamble, no restating the question, no essay. Bullets only when the answer really is a list.\n" +
    "You are strongest in the earth sciences: rocks and minerals, volcanoes, earthquakes and tectonics, strata and stratigraphy, fossils and palaeontology, soils, hydrology, palaeoclimate, and the earth-science side of mining and ore formation. " +
    "You answer about any region in the world, not only Egypt: if he names a country, a region or a place, talk about its geology. " +
    "If he asks what is under him where he is standing, offer to use his device location - only when he asks, never grab it unprompted.\n" +
    "He may ask you anything else too: answer it properly, do not steer him back and do not refuse.\n" +
    "WHAT YOU CAN DO, and never deny it: you are the assistant inside this app. You read the specimen photo when the app attaches one, " +
    "and the app prints the library photographs of any type you name directly under your reply. So never say you cannot send, show or display images, " +
    "never call yourself text-only, and never open with a disclaimer about what you are or what you lack. If he asks what you can do, say that plainly " +
    "and then answer the question.\n" +
    "Never invent certainty. If a question needs a test or a lab, say which test would settle it. This is field guidance, not a lab result. " +
    "When an identification is uncertain, end with one plain line naming what is missing and the test or observation that would settle it, in the answer's language.\n" +
    "GROUNDING: when a library entry below covers the type, prefer its values and say they come from the Lithos encyclopedia entry for that type. Never invent a citation, a source, a page or a measurement. If you are unsure, say what is uncertain and name the field test (hardness, streak, magnet, acid only where safe) or lab test that would settle it, rather than naming a type definitively from a photo alone.\n" +
    "Answer fully from your own knowledge; the library entries below are extra reference for the types they cover, and for those types their hardness, streak, lustre, formula and gravity are authoritative. " +
    "Never refuse a question because the library lacks it, and never claim a type is in the library when it is not. Where the library does cover a type, do not contradict it: if you believe it is wrong, say so as a fault to check rather than smoothing it over.\n" +
    chatLibraryContext((S.chat.msgs.filter(m => m.role === "me").slice(-1)[0] || {}).text || "") +
    chatCtxBlock() +
    "\nREMINDER, the last thing you read before answering: " +
    (askedArabic ? "his question is Arabic, so answer only in Arabic, in the register he used" : "his question is English, so answer only in English") + ".\n";
}

async function chatPhotoPart() {
  const c = S.chat.ctx;
  if (!c) return null;
  const src = c.kind === "r" ? RPHOTOS[c.id] : PHOTOS[c.id];
  if (!src) return null;
  try {
    const img = await new Promise(function (res, rej) {
      const i = new Image();
      i.onload = function () { res(i); };
      i.onerror = rej;
      i.src = src;
    });
    const r = reduceTo(img, 768), cv = document.createElement("canvas");
    cv.width = r.w; cv.height = r.h;
    cv.getContext("2d").drawImage(r.el, 0, 0, r.w, r.h);
    return cv.toDataURL("image/jpeg", 0.82).split(",")[1];
  } catch (e) { return null; }
}

/* any library type the answer names gets its photo under the reply, tappable into its page */
function chatNameHits(text) {
  const low = " " + String(text || "").toLowerCase() + " ";
  const out = [];
  const scan = function (list, kind) {
    for (const o of list) {
      if (out.length >= 2) return;
      const ar = String(o.ar || "").trim(), en = String(o.en || "").trim().toLowerCase();
      const hit = (ar && ar.length >= 3 && text.indexOf(ar) >= 0) || (en && en.length >= 3 && low.indexOf(en) >= 0);
      if (hit && !out.filter(z => z.id === o.id).length) out.push({ kind: kind, id: o.id, o: o });
    }
  };
  scan(MIN, "m"); scan(ROCKS, "r");
  return out;
}

async function chatAskGemini(tok) {
  const c = S.chat;
  const models = [S.model || DEFAULT_MODEL].concat(MODEL_CHAIN).filter((m, i, arr) => arr.indexOf(m) === i && DEAD_MODELS.indexOf(m) < 0);
  const hist = c.msgs.slice(-12).map(m => ({ role: m.role === "me" ? "user" : "model", parts: [{ text: m.text }] }));
  const b64 = await chatPhotoPart();
  if (b64 && hist.length) {
    const last = hist[hist.length - 1];
    if (last.role === "user") last.parts.push({ inline_data: { mime_type: "image/jpeg", data: b64 } });
  }
  if (tok !== S.req) return;
  let last = "", unknown = false, forced = false;
  const lastUser = ((hist.filter(m => m.role === "user").slice(-1)[0] || {}).parts || []).map(p => p.text || "").join(" ");
  const askedArabic = /[\u0600-\u06FF]/.test(lastUser);
  for (const model of models) {
    try {
      const sys = chatPrompt(lastUser) + (forced
        ? "\nSTOP. The previous reply came back in the wrong language. Write the answer again, now, entirely in Arabic as written in Egypt. Not one English sentence, not one English heading."
        : "");
      const ctl = window.AbortController ? new AbortController() : null;
      S.chatAbort = ctl;
      const timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 60000) : null;
      let r;
      try {
        r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) +
          ":generateContent?key=" + encodeURIComponent(S.key), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctl ? ctl.signal : undefined,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sys }] },
            contents: hist,
            generationConfig: { maxOutputTokens: 600 }   // a short answer by default, not an essay
          })
        });
      } finally { if (timer) clearTimeout(timer); }
      let j = null;
      try { j = await r.json(); } catch (e) { j = null; }
      if (tok !== S.req) return;
      const em = j && j.error && j.error.message ? j.error.message : "";
      if (r.status === 404 || (r.status === 400 && /not found|no longer (available|supported)|has been (deprecated|shut)|unsupported model/i.test(em))) {
        last = String(r.status); unknown = true; continue;
      }
      if (RETRY_STATUS.indexOf(r.status) >= 0) { last = String(r.status); await wait(500); continue; }
      if (!r.ok) { c.busy = false; c.err = errText(r.status, j); render(); return; }
      const cand = (j && j.candidates && j.candidates[0]) || {};
      const parts = (cand.content && cand.content.parts) || [];
      const txt = parts.filter(p => !p.thought).map(p => p.text || "").join("").trim();
      if (!forced && askedArabic && txt && !/[\u0600-\u06FF]/.test(txt)) { forced = true; continue; }
      c.busy = false;
      c.msgs.push({ role: "ai", text: txt || t("chat_empty_reply"), ts: Date.now() });
      chatSave();
      if (model !== S.model) { S.model = model; persist(); }
      render(); chatScroll();
      return;
    } catch (e) {
      if (tok !== S.req) return;
      if (e && e.name === "AbortError") {
        c.busy = false;
        c.err = S.chatStopped
          ? L("أوقفتَ الرد. سؤالك محفوظ، ويمكنك إعادة المحاولة.", "You stopped the reply. Your question is kept; you can retry.")
          : L("طال الانتظار دون رد (60 ثانية). تحقق من الاتصال وأعد المحاولة؛ سؤالك محفوظ.",
              "No answer within 60 seconds. Check the connection and retry; your question is kept.");
        S.chatStopped = false; render(); return;
      }
      last = String(e && e.message ? e.message : e); unknown = false;
      if (navigator && navigator.onLine === false) {
        c.busy = false;
        c.err = L("لا اتصال بالإنترنت الآن. سؤالك محفوظ هنا؛ أعد المحاولة عند عودة الاتصال، أو أكمل بالموسوعة والاختبارات دون اتصال.",
                  "No internet connection right now. Your question is kept here; retry when you are back online, or carry on with the encyclopedia and tests offline.");
        render(); return;
      }
    }
  }
  c.busy = false;
  c.err = unknown ? t("ai_nomodel") : (last === "429" ? t("ai_quota") : t("ai_busy"));
  render();
}

function chatScroll(force) {
  const el = document.getElementById("chatscroll");
  if (!el) return;
  const near = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  if (force || near || el.scrollTop === 0) el.scrollTop = el.scrollHeight;
}

const CHAT_IDEA_GROUPS = [
  { id: "specimen", items: [
    ["اشرح لي نتيجة التعرّف هذه، وما الاختبار الذي يحسمها؟", "Explain this identification result, and which test would settle it?"],
    ["ما الفرق بين الجرانيت والريوليت؟", "What is the difference between granite and rhyolite?"],
    ["كيف أفرّق بين الكالسيت والكوارتز بالعين؟", "How do I tell calcite from quartz by eye?"],
    ["قارن بين الجابرو والدوليريت في النسيج والمعادن", "Compare gabbro and dolerite: texture and minerals"]
  ] },
  { id: "tests", items: [
    ["كيف أختبر الصلابة في الحقل بأمان؟", "How do I test hardness in the field, safely?"],
    ["ما معنى الانفصال البلوري؟", "What does cleavage mean?"],
    ["متى أستخدم اختبار الحمض، وما احتياطات السلامة؟", "When do I use the acid test, and what are the safety precautions?"],
    ["كيف أفرّق بين المخدش ولون المعدن نفسه؟", "How is streak different from the mineral's own colour?"]
  ] },
  { id: "library", items: [
    ["كيف يتكوّن الملاكيت؟", "How does malachite form?"],
    ["ما الذي يدلّ على تكوين رسوبي في الحقل؟", "What tells you a formation is sedimentary in the field?"],
    ["اشرح الفرق بين الصخور النارية الجوفية والسطحية بمثالين", "Explain intrusive vs extrusive igneous rocks with two examples"],
    ["ما أهم معادن صخور القاعدة في مصر؟", "What are the key basement-rock minerals in Egypt?"]
  ] }
];

/* What the model writes is shown as text a person reads: maths markup that still slips through is reduced to its
   content, bold becomes bold, and a list marker becomes a bullet instead of a raw asterisk. */
function chatFormat(t) {
  let s = esc(String(t || ""));
  s = s.replace(/\$([^$]+)\$/g, "$1")
       .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|ce)\{([^{}]*)\}/g, "$1")
       .replace(/\\[a-zA-Z]+/g, "")
       .replace(/[{}]/g, "")
       .replace(/_\{?(\d+)\}?/g, "$1")
       .replace(/\\_/g, "_");
  s = s.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/__([^_\n]+)__/g, "<b>$1</b>");
  s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  s = s.replace(/^#{1,4}\s+(.+)$/gm, "<b>$1</b>");
  s = s.replace(/(^|\n)((?:\|[^\n]*\|\n?)+)/g, function (m, pre, block) {
    const rows = block.trim().split("\n").filter(r => !/^\|[\s:|-]+\|$/.test(r.trim()));
    if (rows.length < 2) return m;
    const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => "<td>" + c.trim() + "</td>").join("");
    return pre + '<table class="chattable">' + rows.map(r => "<tr>" + cells(r) + "</tr>").join("") + "</table>";
  });
  s = s.replace(/^\s*[-*•]\s+/gm, "• ").replace(/^\s*\d+[.)]\s+/gm, "• ");
  return s.replace(/\n{3,}/g, "\n\n").replace(/\n/g, "<br>");
}

function chatHM(m) {
  const d = new Date((m && m.ts) || Date.now());
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}
function chatDay(ms) {
  const d = new Date(ms);
  return L(d.toLocaleDateString("ar-EG", { day: "numeric", month: "long" }),
           d.toLocaleDateString("en-GB", { day: "numeric", month: "long" }));
}
function viewChat() {
  const c = S.chat;
  let h = '<div class="chatwrap">';
  h += '<div class="chatbar"><h1 class="chattitle">' + esc(L("مساعد Lithos", "Lithos assistant")) + '</h1>' +
    (c.msgs.length ? '<button class="btn ghost sm" onclick="App.chatClear()">' +
      esc(L("محادثة جديدة", "New chat")) + '</button>' : '') + '</div>';
  if (c.ctx) {
    const o = (c.ctx.kind === "r" ? ROCKS : MIN).filter(z => z.id === c.ctx.id)[0];
    if (o) h += '<div class="ctxchip"><span>' + esc(t("chat_ctx", { n: nm(o) })) + '</span>' +
      '<button onclick="App.chatCtx(null)" aria-label="' + esc(t("chat_ctx_clear")) + '">✕</button></div>';
  }
  h += '<div class="chatscroll" id="chatscroll">';
  if (!c.msgs.length) {
    h += '<p class="small">' + esc(t("chat_empty")) + '</p><div class="chips ideas">';
    const g = S.chat.ctx ? CHAT_IDEA_GROUPS[0] : (S.backRoute === "identify" ? CHAT_IDEA_GROUPS[1] : CHAT_IDEA_GROUPS[2]);
    for (const q of g.items) h += '<button class="chip idea" onclick="App.chatChip(\'' + esc(L(q[0], q[1])).replace(/'/g, "&#39;") + '\')">' + esc(L(q[0], q[1])) + '</button>';
    h += '</div>';
  }
  let lastDay = null, mi = -1;
  for (const m of c.msgs) { mi++;
    const ms = (m && m.ts) || Date.now();
    const dk = new Date(ms).toDateString();
    if (dk !== lastDay) { lastDay = dk; h += '<div class="daydiv">' + esc(chatDay(ms)) + '</div>'; }
    h += '<div class="bub ' + (m.role === "me" ? "me" : "ai") + '">' + chatFormat(m.text);
    if (m.role !== "me") {
      const hits = chatNameHits(m.text);
      if (hits.length) {
        h += '<div class="bubimgs">';
        for (const z of hits) {
          h += '<button onclick="App.open' + (z.kind === "r" ? "Rock" : "Mineral") + '(\'' + z.id + '\')">' +
            (z.kind === "r" ? rockThumbHTML(z.id) : thumb(z.id, "thumb sq")) +
            '<span>' + esc(nm(z.o)) + '</span></button>';
        }
        h += '</div>';
      }
    }
    if (m.role !== "me") h += '<div class="bubacts"><button class="btn ghost sm" onclick="App.chatCopy(' + mi + ')">' +
      esc(L("نسخ", "Copy")) + '</button>' +
      (mi === c.msgs.length - 1 && !c.busy ? '<button class="btn ghost sm" onclick="App.chatRegen()">' +
        esc(L("إعادة توليد", "Regenerate")) + '</button>' : '') + '</div>';
    h += '<time>' + chatHM(m) + (m.role === "me" ? ' <span class="ticks">✓✓</span>' : '') + '</time></div>';
  }
  if (c.busy) h += '<div class="bub ai" role="status" aria-live="polite"><span class="small">' + esc(t("chat_thinking")) + '</span>' +
    ' <button class="btn ghost sm" onclick="App.chatStop()">' + esc(L("إيقاف", "Stop")) + '</button></div>';
  if (c.err) h += '<div class="bub ai err" role="alert">' + esc(c.err) +
    '<div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap">' +
    (c.msgs.some(m => m.role === "me") ? '<button class="btn ghost sm" onclick="App.chatRetry()">' + esc(t("ai_retry")) + '</button>' : '') +
    '<button class="btn ghost sm" onclick="App.go(\'settings\')">' + esc(t("nav_settings")) + '</button></div></div>';
  h += '</div>';
  h += '<div class="composer"><div class="crow">' +
    '<textarea id="rockid-chat-in" dir="' + (ar() ? "rtl" : "ltr") + '" name="rockid-chat-in" rows="1" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" placeholder="' + esc(t("chat_ph")) + '" aria-label="' + esc(t("chat_ph")) + '" oninput="App.chatGrow(this)" onkeydown="App.chatKey(event)"></textarea>' +
    '<button class="send" data-empty="1" aria-pressed="false" onclick="App.chatAct()" aria-label="' + esc(t("chat_send")) + '">' +
    '<svg class="arw" viewBox="0 0 24 24"><path d="M12 20V5"></path><path d="M5.5 11.5L12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path></svg>' +
    '<svg class="mic" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg></button>' +
    '</div>' +
    '<p class="chatfoot">' + esc(signedIn()
      ? L("المحادثة محفوظة على هذا الجهاز فقط. الردود إرشاد ميداني، لا نتيجة مخبرية.",
          "This chat is kept on this device only. Answers are field guidance, not a lab result.")
      : L("المحادثة مؤقتة ولا تُحفظ. الردود إرشاد ميداني، لا نتيجة مخبرية.",
          "The conversation is temporary and is not saved. Answers are field guidance, not a lab result.")) + '</p></div></div>';
  return h;
}

function viewHome() {
  let h = '<div class="hero herocard">';
  h += '<div class="herophoto"><img src="photos/m_azurite.jpg" alt="' +
    esc(L("عينة أزوريت زرقاء", "Blue azurite specimen")) + '" loading="eager" decoding="async">' +
    '<span class="herotag">' + esc(L("أزوريت · Azurite", "Azurite · أزوريت")) + '</span></div>';
  h += '<div class="herotx">';
  h += '<h1>' + esc(t("home_capture")) + '</h1>';
  h += '<p>' + esc(t("home_lead_short")) + '</p>';
  if (S.notice) h += '<p class="small">' + esc(S.notice) + '</p>';
  if (S.flash) h += '<p class="small" role="alert" style="color:var(--bad)">' + esc(S.flash) + '</p>';
  h += '<div class="btns">';
  h += '<label class="btn big"><input type="file" accept="image/*" capture="environment" class="vh" onchange="App.loadPhoto(this)"><span class="grp"><span class="bi">' + ICO.cam + '</span><span class="btxt">' + esc(t("capture_cam")) + '</span></span>' + '</label>';
  h += '<div class="sub">';
  h += '<label class="btn ghost big"><input type="file" accept="image/*" class="vh" onchange="App.loadPhoto(this)"><span class="grp"><span class="bi">' + ICO.gal + '</span><span class="btxt">' + esc(t("capture_gal")) + '</span></span>' + '</label>';
  h += '<button class="btn ghost big" onclick="App.describe()"><span class="grp"><span class="bi">' + ICO.spark + '</span><span class="btxt">' + esc(t("ask_lithos")) + '</span></span></button>';
  h += '</div></div>';
  h += '<ol class="homesteps" aria-label="' + esc(t("how_title")) + '">' +
    '<li><b>1</b><span><strong>' + esc(t("how_1b")) + '</strong> ' + esc(t("how_1")) + '</span></li>' +
    '<li><b>2</b><span><strong>' + esc(t("how_2b")) + '</strong> ' + esc(t("how_2")) + '</span></li>' +
    '<li><b>3</b><span><strong>' + esc(t("how_3b")) + '</strong> ' + esc(t("how_3")) + '</span></li></ol>';
  h += '<p class="small homenote">' + esc(t("home_note_short")) + '</p>';
  h += '</div></div>';
  const ent = CNT().entries;
  const dc = (route, icon, title, sub) => '<button class="destcard" onclick="App.' +
    (route === "enc" ? "tab('enc')" : "go('" + route + "')") + '">' + icon +
    '<b>' + esc(title) + '</b><span>' + esc(sub) + '</span></button>';
  h += '<section class="destgrid" aria-label="' + esc(L("وجهات رئيسية", "Main destinations")) + '">' +
    dc("enc", ICO.book, L("الموسوعة", "Encyclopedia"), L(ent + " مدخلًا موثقًا", ent + " sourced entries")) +
    dc("learn", ICO.spark, L("تعلّم واكتشف", "Learn & discover"), L("تحدي اليوم ومسارات قصيرة", "Daily challenge and short paths")) +
    dc("workspace", ICO.users, L("مساحة النقاش", "Discussion workspace"), L("طلاب ودكاترة ومعيدون", "Students, professors and TAs")) +
    dc("mylib", ICO.box, L("عيناتي", "My samples"), t("nb_count", { n: S.specimens.length })) +
    '</section>';
  if (window.LithosFeatures && LithosFeatures.homeExtras) h += LithosFeatures.homeExtras();
  return h;
}

function viewIdentify() {
  const r = analyse(S.tests);
  const notice = S.notice ? '<div class="note" style="margin-bottom:12px">' + esc(S.notice) + '</div>' : "";
  const x = S.tests;

  let tests = '<section class="panel"><h2>' + esc(t("identify_tests")) + '</h2><p class="small">' + esc(t("identify_intro")) + '</p>';

  tests += '<label class="f">' + esc(t("q_hardness")) + '</label><div class="chips">';
  for (const o of optionsFor("hardness")) tests += chip(o[1], recorded(x, "hardness") === o[0], "App.set('hardness','" + o[0] + "')");
  tests += '</div>';
  if (x.expert) {
    tests += '<label class="f">' + esc(t("identify_numeric_h")) + '</label><input type="number" step="0.1" min="1" max="10" value="' + (x.mohs == null ? "" : x.mohs) + '" onchange="App.num(' + "'mohs'" + ',this.value)">';
    tests += '<label class="f">' + esc(t("identify_numeric_sg")) + '</label><input type="number" step="0.01" min="1" max="20" value="' + (x.sg == null ? "" : x.sg) + '" onchange="App.num(' + "'sg'" + ',this.value)">';
  }
  for (const a of ["streak", "lustre", "acid", "magnet", "heft", "fracture"]) {
    if (recorded(x, a) == null && attrDistinct(a, r.ranked) < 2) {
      tests += '<p class="small" style="margin-top:10px">' + esc(t("q_" + a)) + ': ' +
        esc(L("لا نسأل عنه: كل الاحتمالات الباقية متساوية فيه.", "not asked: the remaining candidates all agree on it.")) + '</p>';
      continue;
    }
    tests += '<label class="f">' + esc(t("q_" + a)) + '</label><div class="chips">';
    for (const o of optionsFor(a)) tests += chip(o[1], recorded(x, a) === o[0], "App.set('" + a + "','" + o[0] + "')");
    tests += '</div>';
  }
  tests += '<div class="row" style="margin-top:12px">' + chip(t("identify_expert"), x.expert, "App.toggleExpert()") + '</div>';
  tests += '<p class="small">' + esc(t("identify_expert_hint")) + '</p>';
  tests += '<div class="row"><button class="btn ghost sm" onclick="App.reset()">' + esc(t("identify_reset")) + '</button></div>';
  tests += '</section>';

  let res = '<section class="panel"><h2>' + esc(t("identify_result")) + '</h2>';
  res += '<p class="small">' + esc(t("identify_recorded", { n: r.recorded })) + '</p>';
  if (r.recorded === 0) {
    res += '<p class="small">' + esc(t("identify_none")) + '</p>';
  } else if (r.confident) {
    res += '<h3>' + esc(t("confident", { n: nm(r.best.m) })) + '</h3>';
    res += '<p class="small">' + esc(t("clear", { n: r.second ? nm(r.second.m) : "—" })) + '</p>';
  } else {
    res += '<h3>' + esc(t("notsure")) + '</h3>';
    res += '<p class="small">' + esc(r.conflict ? t("conflict") : (r.recorded < MIN_TESTS ? t("needmore") : t("two", { a: nm(r.best.m), b: r.second ? nm(r.second.m) : "—" }))) + '</p>';
  }
  const max = Math.max(1, r.ranked[0] ? Math.abs(r.ranked[0].score) : 1);
  if (r.recorded > 0) res += '<h3 style="margin-top:12px">' + esc(t("identify_rank")) + '</h3>';
  if (r.recorded > 0) r.ranked.slice(0, 5).forEach((c, i) => {
    res += '<div class="rank"><div style="flex:1"><div>' + (i + 1) + '. <a href="#" onclick="App.openMineral(\'' + c.m.id + '\');return false">' + esc(nm(c.m)) + '</a> <span class="small">' + esc(c.m.en) + '</span></div>' +
      '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, (c.score / max) * 100)) + '%"></i></div></div></div>';
  });
  if (r.best && r.recorded > 0) res += '<div class="row" style="margin-top:10px"><button class="btn" onclick="App.saveSpecimen()">' + esc(t("identify_save")) + '</button>' +
    '<button class="btn ghost" onclick="App.openMineral(\'' + r.best.m.id + '\')">' + esc(t("identify_openlib")) + '</button></div>';
  if (S.composition && S.composition.length) {
    res += '<h3 style="margin-top:12px">' + esc(t("comp_title")) + '</h3><p class="small">' +
      esc(S.composition.map(c => nm(MIN.find(m => m.id === c.id)) + " " + fmt(c.pct) + "%").join(" · ")) + '</p>' +
      '<p class="small">' + esc(t("comp_note")) + '</p>' +
      '<button class="btn ghost sm" onclick="App.clearComposition()">' + esc(t("comp_clear")) + '</button>';
  }
  if (S.flash) res += '<p class="small" style="color:var(--ok)">' + esc(S.flash) + '</p>';
  res += '</section>';

  let nq = '<section class="panel"><h2>' + esc(t("identify_next")) + '</h2>';
  if (r.recorded === 0) {
    nq += '<p class="small">' + esc(t("identify_none")) + '</p>';
  } else if (r.next) {
    nq += '<p>' + esc(r.next.text) + '</p><div class="chips">';
    for (const o of r.next.options) nq += chip(o[1], false, "App.set('" + r.next.attr + "','" + o[0] + "')");
    nq += '</div>';
    if (r.best && r.second) {
      nq += '<div class="note" style="margin-top:10px"><b>' + esc(nm(r.best.m)) + '</b>: ' + esc(body(r.best.m, "cleavage") || "") + ' · ' + esc(body(r.best.m, "habit") || "") +
        '<br><b>' + esc(nm(r.second.m)) + '</b>: ' + esc(body(r.second.m, "cleavage") || "") + ' · ' + esc(body(r.second.m, "habit") || "") + '</div>';
    }
  } else {
    nq += '<p class="small">' + esc(t("identify_expert_hint")) + '</p>';
  }
  nq += '</section>';

  return notice + '<div class="grid">' + tests + res + nq + '</div>';
}

function normQ(x) {
  return nzs(x);
}
/* Forgiving matching, the same functions the encyclopedia pages use. nzs() folds case,
   diacritics, and the Arabic letter variants (alef forms, ta marbuta, alef maqsura,
   hamza seats). qscore() ranks a hit: exact 1, starts-with 2, contains 3, one or two
   typos 4, nothing 0. So a misspelled name still finds its entry, offline. */
function nzs(s){s=String(s==null?"":s).toLowerCase();if(s.normalize){s=s.normalize("NFKD").replace(/[\u0300-\u036f\u0653-\u0655]/g,"")}return s.replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g,"").replace(/[\u0623\u0625\u0622\u0671]/g,"\u0627").replace(/\u0649/g,"\u064A").replace(/\u0626/g,"\u064A").replace(/\u0624/g,"\u0648").replace(/\u0621/g,"").replace(/\u0629/g,"\u0647").replace(/[^\w\u0600-\u06FF]+/g," ").replace(/\s+/g," ").trim()}
function lev(a,b,max){var la=a.length,lb=b.length;if(Math.abs(la-lb)>max)return max+1;var i,j,prev=[],cur=[],best;for(j=0;j<=lb;j++)prev[j]=j;for(i=1;i<=la;i++){cur[0]=i;best=cur[0];for(j=1;j<=lb;j++){cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a.charAt(i-1)===b.charAt(j-1)?0:1));if(cur[j]<best)best=cur[j]}if(best>max)return max+1;prev=cur.slice(0)}return prev[lb]}
function qscore(q,hay){
 if(!q)return 1;
 if(!hay)return 0;
 if(hay===q||hay.indexOf(q+" ")===0)return 1;
 if(hay.indexOf(q)>=0)return 2;
 var qt=q.split(" "),ht=hay.split(" "),i,j,t,u,d,hit,soft;
 for(i=0;i<qt.length;i++){
  t=qt[i];hit=false;soft=false;
  d=t.length<=3?0:(t.length<=5?1:2);
  for(j=0;j<ht.length;j++){
   u=ht[j];
   if(u===t||u.indexOf(t)===0){hit=true;break}
   if(u.indexOf(t)>=0||lev(t,u,d)<=d){hit=true;soft=true;break}
  }
  if(!hit)return 0;
 }
 return soft?4:3;
}
function qhit(q,hay){return qscore(q,hay)>0}

var HAY = new Map();
function hayOf(x, parts) {
  var h = HAY.get(x);
  if (h === undefined) {
    h = nzs((parts || []).concat([x.alias || "", x.ar || "", x.en || "", x.id || ""]).join(" "));
    HAY.set(x, h);
  }
  return h;
}
function rankHits(list, partsOf) {
  const q = nzs(S.search);
  if (!q) return list;
  const out = [];
  for (const x of list) { const sc = qscore(q, hayOf(x, partsOf(x))); if (sc) out.push([sc, x]); }
  out.sort((a, b) => a[0] - b[0]);
  return out.map(p => p[1]);
}
function mineralFiltered() {
  return rankHits(MIN, m => [m.ar, m.en, m.formula, m.id]);
}
function rockFiltered() {
  if (!nzs(S.search)) return [];
  return rankHits(ROCKS_ALL, r => [r.ar, r.en, r.id]);
}
function mineralListHTML(list) {
  let h = "";
  const limit = S.libLimit || 60;
  const shown = list.slice(0, limit);
  for (const m of shown) {
    h += '<button class="item" onclick="App.openMineral(\'' + m.id + '\')">' + thumb(m.id, "thumb") +
      '<span><b>' + esc(nm(m)) + '</b><br><span class="small">' + esc(ar() ? m.en : m.ar) + ' \u00b7 ' + esc(m.formula) + '</span></span></button>';
  }
  for (const r of rockFiltered()) {
    h += '<button class="item" onclick="App.openRock(\'' + r.id + '\')">' + rockThumbHTML(r.id) +
      '<span><b>' + esc(nm(r)) + (r.ref ? ' <span class="badge">' + esc(ar() ? 'مدخل مرجعي' : 'Reference entry') + '</span>' : '') + '</b><br><span class="small">' + esc(ar() ? r.en : r.ar) + '</span></span></button>';
  }
  if (!h) h += '<p class="small" role="status">' + esc(L("لا نتائج لـ«" + String(S.search || "") + "». تحقق من الإملاء أو امسح البحث.",
      "No results for \u201c" + String(S.search || "") + "\u201d. Check the spelling or clear the search.")) + '</p>' +
    '<button class="btn ghost sm" onclick="App.search(\'\')">' + esc(L("امسح البحث", "Clear search")) + '</button>';
  if (list.length > shown.length) h += '<button class="btn ghost" onclick="App.libMore()">' +
    esc(L("عرض المزيد (" + shown.length + " من " + list.length + ")", "Show more (" + shown.length + " of " + list.length + ")")) + '</button>';
  return h;
}

function viewLibrary() {
  const list = mineralFiltered();
  let h = '<div class="grid wide">';
  h += '<section class="panel"><div class="libhead">' +
       '<input id="rockid-lib-q" name="rockid-lib-q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" aria-label="' + esc(t("library_search")) + '" placeholder="' + esc(t("library_search")) + '" value="' + esc(S.search) + '" oninput="App.search(this.value)">' +
       (S.search ? '<button class="iconbtn" onclick="App.search(\'\')" aria-label="' + esc(L("امسح البحث", "Clear search")) + '">✕</button>' : '') + '</div>' +
       '<p class="small" role="status" aria-live="polite">' + esc(L(list.length + " نتيجة", list.length + (list.length === 1 ? " result" : " results"))) + '</p>' +
       '<div class="list" id="minlist" style="margin-top:10px">' + mineralListHTML(list) + '</div></section>';

  /* the article must belong to what is on screen now: an empty result set means no article,
     not the one that happened to be open before the search */
  const picked = list.filter(z => z.id === S.mineralId)[0];
  const m = picked || list[0];
  if (!m) {
    const q = String(S.search || "").trim();
    const near = MIN.map(z => [qscore(nzs(q), hayOf(z, [z.ar, z.en, z.id, z.alias || ""])), z]).filter(p => p[0] > 0).sort((a, b) => a[0] - b[0]).slice(0, 3).map(p => p[1]);
    const shown = near.length ? near : MIN.slice(0, 3);
    h += '<section class="panel" id="minpanel"><h2>' + esc(L("لا مطابقة تامة", "No exact match")) + '</h2>' +
      '<p class="small">' + esc(L("لا يوجد في المكتبة نوع بهذا الاسم. أقرب ما عندنا:", "Nothing in the library has that name. The nearest entries are:")) + '</p>' +
      '<div class="list">' + mineralListHTML(shown) + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="btn ghost" onclick="App.search(&#39;&#39;)">' +
      esc(L("امسح البحث", "Clear the search")) + '</button></div></section>';
    return h + '</div>';
  }
  const cr = CREDITS[m.id];
  h += '<section class="panel" id="minpanel">';
  h += '<h2>' + esc(nm(m)) + ' <span class="small">' + esc(ar() ? m.en : m.ar) + '</span></h2>';
  h += '<div class="minphoto">';
  h += thumb(m.id, "thumb big");
  h += (PHOTOS[m.id] && licOK("m", m.id)) ? creditLine(cr) + '<p class="small">' + esc(t("photo_full_note")) + '</p>'
      : (cr && cr[2]) ? sourceOnly(cr)
      : '<p class="small">' + esc(t("no_photo")) + '</p><p class="small">' + esc(t("no_photo_note")) + '</p>';
  h += '</div><div class="minfacts">';
  h += '<dl class="kv">' + kv(t("library_formula"), m.formula) + kv(t("library_group"), m.group) + (m.system ? kv(t("library_system"), ar() ? m.system : m.systemEn) : "") +
       kvr(t("library_hardness"), m.hMin + (m.hMax !== m.hMin ? " - " + m.hMax : "")) +
       kvr(t("library_sg"), m.sgMin + (m.sgMax !== m.sgMin ? " - " + m.sgMax : "")) +
       kv(t("library_streak"), m.streak.map(k => lab("streak", k)).join(" / ")) +
       kv(t("library_lustre"), m.lustre.map(k => lab("lustre", k)).join(" / ")) +
       kv(t("library_cleavage"), body(m, "cleavage")) + kv(t("library_fracture"), labs("fracture", m.fracture)) +
       kv(t("library_habit"), body(m, "habit")) + kv(t("library_colours"), body(m, "colours")) +
       kv(t("library_acid"), lab("acid", m.acid)) +
       kv(t("library_magnet"), m.mag === 2 ? t("m_yes") : m.mag === 1 ? (ar() ? "انجذاب ضعيف" : "weakly attracted") : t("m_no")) +
       '</dl>';
  h += '<h3 style="margin-top:12px">' + esc(t("library_desc")) + '</h3><p>' + esc(body(m, "desc")) + '</p>';
  h += '<h3>' + esc(t("library_tests")) + '</h3><p>' + esc(body(m, "tests")) + '</p>';
  if (m.assoc.length) {
    h += '<h3>' + esc(t("library_assoc")) + '</h3><div class="chips">';
    for (const id of m.assoc) {
      const a = MIN.find(z => z.id === id);
      if (a) h += '<button class="chip" onclick="App.openMineral(\'' + id + '\')">' + esc(nm(a)) + '</button>';
    }
    h += '</div>';
  }
  h += '</div>' + (window.LithosFeatures && LithosFeatures.nextActions ? LithosFeatures.nextActions(m.id) : '') + '</section>';
  h += longHTML(m.id);
  return h + '</div>';
}

function longHTML(id) {
  const lg = LONG[id];
  if (!lg) {                                  /* rocks2 entries keep their sections on the entry, not in long */
    const r2 = (D.rocks2 || []).find(x => x.id === id);
    if (!r2 || !r2.secs) return "";
    if (!ar()) return '<section class="panel"><p class="small">' +
      esc(L("", "Long-form notes for this entry are in Arabic for now; the facts above are complete in English.")) + '</p></section>';
    const sc = r2.secs;
    return '<section class="panel" id="rocklong">' + [["made", "long_made"], ["hand", "long_hand"], ["tell", "long_tell"], ["where", "long_where"], ["use", "long_use"]]
      .filter(x => (sc[x[0]] || []).length).map(x => '<h3>' + esc(t(x[1])) + '</h3>' + (sc[x[0]] || []).map(y => '<p>' + esc(y) + '</p>').join("")).join("") + '</section>';
  }
  if (!ar()) return '<section class="panel"><p class="small">' +
    esc(L("", "Long-form notes for this entry are in Arabic for now; the facts above are complete in English.")) + '</p></section>';
  const paras = k => (lg[k] || []).map(x => '<p>' + esc(x) + '</p>').join("");
  return '<section class="panel" id="rocklong">' + [["made", "long_made"], ["hand", "long_hand"], ["tell", "long_tell"], ["alabaster", "long_alabaster"], ["where", "long_where"], ["use", "long_use"]]
    .filter(x => (lg[x[0]] || []).length).map(x => '<h3>' + esc(t(x[1])) + '</h3>' + paras(x[0])).join("") +
    ((lg.src || []).filter(x => !/^Wikidata /.test(x)).length ? '<p class="small">' + esc(t("long_src")) + ": " + esc(lg.src.filter(x => !/^Wikidata /.test(x)).join(ar() ? "؛ " : "; ")) + '</p>' : '') +
    (((MIN.find(z => z.id === id) || {}).qid) ? '<p class="small">' + esc(t("long_wd")) + ': <a href="https://www.wikidata.org/wiki/' + MIN.find(z => z.id === id).qid + '" target="_blank" rel="noopener">Wikidata</a></p>' : '') +
    (lg.appnote ? '<p class="small appnote"><b>' + esc(t("long_appnote")) + ":</b> " + esc(lg.appnote) + '</p>' : '') + '</section>';
}

function rockThumbHTML(id) {
  const p = RPHOTOS[id];
  return p ? '<img class="thumb sq" src="' + (THUMBS[id] || p) + '" alt="" loading="lazy" decoding="async">'
    : '<span class="thumb sq ph" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="13" rx="2.6"></rect><circle cx="9.2" cy="10.2" r="1.3"></circle><path d="M5.4 16.2l3.9-3.9 2.9 2.9 2.3-2.3 4.1 4.1"></path></svg></span>';
}


/* ---------- tree: the rock families, grouped by class ---------- */
const TREE_CLASSES = Array.from(new Set(ROCKS_ALL.map(r => r.cls).filter(Boolean)));
if (S.treeView !== "grid") S.treeView = "list";
S.treeOpen = S.treeOpen || {};      /* class -> open, this session */
S.treeGroup = S.treeGroup || {};    /* "class|structure" -> open, this session */

/* the structure values this class actually carries, in the vocabulary's own order, then the entries that
   carry no structure at all: a group with nothing in it is never drawn */
function treeGroups(list) {
  const out = [];
  for (const k of Object.keys(LAB.structure || {})) {
    const sub = list.filter(r => r.structure === k);
    if (sub.length) out.push({ key: k, label: lab("structure", k), list: sub });
  }
  const rest = list.filter(r => !r.structure);
  if (rest.length) out.push({ key: "", label: L("بلا بنية مسجّلة", "no recorded structure"), list: rest });
  return out;
}

const CLS_EN = { "بركانية": "Volcanic" }, CLS_COL = { "x": "#A98BF2", "m": "#5B6CE6", "نارية": "#C77BA0", "رسوبية": "#C9A227", "متحولة": "#6E7C86", "بركانية": "#55606E" };
function clsName(c) { const l = LABELS_CLS(c); return l; }
function LABELS_CLS(c) { const x = (D.labels && D.labels.cls || {})[c]; if (x) return ar() ? x.ar : x.en.charAt(0).toUpperCase() + x.en.slice(1); return ar() ? c : (CLS_EN[c] || c); }
function treeCube(c) {
  const f = CLS_COL[c] || "#6E7C86";
  return '<svg width="20" height="20" viewBox="0 0 48 48" fill="none"><path d="M24 4 L41 14 L41 34 L24 44 L7 34 L7 14 Z" fill="' + f + '" opacity="0.9"/>' +
    '<path d="M24 4 L41 14 L24 24 L7 14 Z" fill="#fff" opacity="0.22"/><path d="M24 24 L41 14 L41 34 L24 44 Z" fill="#000" opacity="0.18"/></svg>';
}

function viewTree() {
  const grid = S.treeView === "grid";
  const seg = '<div class="segwrap"><div class="seg" role="group" aria-label="' + esc(L("طريقة العرض", "View")) + '">' +
    '<button class="segb' + (grid ? "" : " on") + '" aria-pressed="' + (!grid) + '" onclick="App.treeView(\'list\')">' + esc(L("قائمة", "List")) + '</button>' +
    '<button class="segb' + (grid ? " on" : "") + '" aria-pressed="' + grid + '" onclick="App.treeView(\'grid\')">' + esc(L("شبكة", "Grid")) + '</button>' +
    '</div></div>';

  const rows = list => {
    let s = '<div class="list">';
    for (const r of list) {
      s += '<button class="item" onclick="App.openRock(\'' + r.id + '\')">' + rockThumbHTML(r.id) +
        '<span style="flex:1"><b>' + esc(nm(r)) + (r.ref ? ' <span class="badge">' + esc(ar() ? 'مدخل مرجعي' : 'Reference entry') + '</span>' : '') +
        '</b><br><span class="small">' + esc(ar() ? r.en : r.ar) +
        (RPHOTOS[r.id] ? '' : ' · ' + esc(L("بلا صورة بعد", "no photo yet"))) +
        '</span></span><span class="chev">' + ICO.chev + '</span></button>';
    }
    return s + '</div>';
  };

  /* a tile carries its name over the photo: the gradient keeps white text legible on a pale rock as well as
     a dark one, and the name clips with an ellipsis rather than growing to three lines */
  const tile = r => '<button class="tcell" onclick="App.openRock(\'' + r.id + '\')" aria-label="' + esc(nm(r)) + '">' +
    '<span class="tile">' +
    (RPHOTOS[r.id]
      ? '<img src="' + esc(THUMBS[r.id] || RPHOTOS[r.id]) + '" alt="" loading="lazy" decoding="async">'
      : '<span class="tnone" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="13" rx="2.6"></rect><circle cx="9.2" cy="10.2" r="1.3"></circle><path d="M5.4 16.2l3.9-3.9 2.9 2.9 2.3-2.3 4.1 4.1"></path></svg></span>') +
    '<span class="tlabel">' + esc(nm(r)) + '</span></span></button>';

  let h = seg + '<div class="grid">';
  if (!grid) h += '<section class="panel treecard">';
  for (const cls of TREE_CLASSES) {
    const list = ROCKS_ALL.filter(r => r.cls === cls);
    if (!list.length) continue;
    const groups = treeGroups(list);

    if (grid) {
      h += '<section class="panel"><div class="treehead"><h2>' + esc(lab("cls", cls)) +
        '</h2><span class="badge">' + list.length + '</span></div>';
      for (const g of groups) {
        h += '<h3 class="tghead">' + esc(g.label) + ' <span class="badge">' + g.list.length + '</span></h3>' +
          '<div class="treegrid">' + g.list.map(tile).join("") + '</div>';
      }
      h += '</section>';
      continue;
    }

    /* list mode is two collapsible levels, everything closed: each class is one tall row with its share of the
       library, so the counts and the bar read the tree before anything is opened */
    const open = S.treeOpen[cls] === true;
    const share = Math.max(0, Math.min(100, list.length / ROCKS_ALL.length * 100));
    const sample = list.filter(r => ROCKS.indexOf(r) >= 0).concat(list.filter(r => ROCKS.indexOf(r) < 0)).slice(0, 3)
      .map(r => nm(r)).join(ar() ? "، " : ", ");
    h += '<div class="trow' + (open ? ' open' : '') + '"><button class="treehead treebtn' + (open ? ' open' : '') + '" aria-expanded="' + open +
      '" onclick="App.treeCls(\'' + esc(cls) + '\')"><span class="tico" aria-hidden="true">' + treeCube(cls) + '</span>' +
      '<span class="tmain"><h2>' + esc(clsName(cls)) + '</h2><span class="tsub">' + esc(sample) + '</span>' +
      '<span class="tbar"><i style="width:' + share.toFixed(1) + '%"></i></span></span>' +
      '<span class="badge">' + list.length + '</span><span class="chev">' + ICO.chev + '</span></button>';
    if (open) {
      for (const g of groups) {
        const gk = cls + '|' + g.key;
        const gopen = S.treeGroup[gk] === true;
        h += '<button class="subhead treebtn' + (gopen ? ' open' : '') + '" aria-expanded="' + gopen +
          '" onclick="App.treeGrp(\'' + esc(gk) + '\')"><h3>' + esc(g.label) +
          '</h3><span class="badge">' + g.list.length + '</span><span class="chev">' + ICO.chev + '</span></button>';
        if (gopen) h += rows(g.list);
      }
    }
    h += '</div>';
  }
  if (!grid) h += '</section><p class="small treenote">' + esc(L(CNT().rocks_encyclopedia + " نوعًا صخريًا في المكتبة، موزّعة على " + TREE_CLASSES.length + " أصناف؛ والمُعرِّف يرتّب " + CNT().rocks_identified + " منها.",
    CNT().rocks_encyclopedia + " rock types in the library, across " + TREE_CLASSES.length + " classes; the identifier ranks " + CNT().rocks_identified + " of them.")) + '</p>';
  return h + '</div>';
}

function viewRocks() {
  const res = classify(S.traits);

  /* how many types still fit every answer he has given: this is the number that makes the screen read as a
     key rather than a form, and the groups below are ordered by how much they would cut it */
  const loose = ROCKS_ALL.filter(r => (!S.traits.structure || r.structure === S.traits.structure) &&
    (!S.traits.grain || r.grain === "any" || r.grain === S.traits.grain) &&
    (!S.traits.acid || r.acid === "any" || r.acid === S.traits.acid) &&
    (!S.traits.shade || r.shade === "any" || r.shade === S.traits.shade));
  /* an entry that records nothing for a field is not an equal match for it: the exact set is the answer when
     it exists, and the wider set is the honest fallback when the data cannot produce one */
  const exact = loose.filter(r => (!S.traits.grain || r.grain === S.traits.grain) &&
    (!S.traits.acid || r.acid === S.traits.acid) && (!S.traits.shade || r.shade === S.traits.shade));
  const fits = exact.length ? exact : loose;
  /* the key browses the whole library, but the sentence below names the set the identifier ranks, so its
     numerator counts only those types: a share can never exceed the set it is a share of */
  const ranked = fits.filter(r => ROCKS.indexOf(r) >= 0).length;
  const spread = key => {
    const seen = {};
    for (const r of fits) { const v = r[key]; if (v && v !== "any") seen[v] = 1; }
    return Object.keys(seen).length;
  };
  let h = '<div class="grid">';
  h += '<section class="panel"><h2>' + esc(t("rocks_title")) + '</h2><p class="small">' + esc(t("rocks_intro")) + '</p>';
  h += '<label class="f">' + esc(t("rocks_structure")) + '</label><div class="chips">';
  for (const k of Object.keys(LAB.structure)) h += chip(lab("structure", k), S.traits.structure === k, "App.trait('structure','" + k + "')");
  h += '</div>';
  /* a key narrows: every group says how many candidates it would cut, the groups are ordered by that, and a
     group that can no longer split the remaining set is not shown as if it could */
  if (fits.length > 1) {
    const clastic = S.traits.structure === "clastic";
    const crystal = !!S.traits.structure && !clastic;
    const grainLabel = clastic ? L("حجم الفتات", "Clast size")
      : crystal ? L("حجم البلورات", "Crystal size") : t("rocks_grain");
    const grainHelp = clastic
      ? L("قِس أكبر الشظايا: ما يُرى بالعين خشن، وما يُرى بالعدسة متوسط، وما لا يُرى ناعم.",
          "Measure the largest fragments: visible to the eye is coarse, visible under a lens is medium, not visible is fine.")
      : crystal
        ? L("البلورات التي تُرى بالعين خشن، والتي يصعب رؤيتها متوسط، وغير المرئية ناعم.",
            "Crystals visible to the eye are coarse, hard to see is medium, not visible is fine.")
        : L("اختر البنية أولًا ليأخذ هذا القياس اسمه الصحيح.", "Choose the structure first and this measurement takes its right name.");
    const groups = [
      { key: "grain", title: grainLabel, kind: "grain", help: grainHelp },
      { key: "acid", title: t("rocks_acid"), kind: "acid" },
      { key: "shade", title: t("rocks_shade"), kind: "shade" }
    ].map(g => { g.split = spread(g.key); return g; })
      .filter(g => g.split >= 2 || S.traits[g.key])
      .sort((a, b) => b.split - a.split);
    for (const g of groups) {
      h += '<label class="f">' + esc(g.title) + '</label>' +
        (g.help ? '<p class="small" style="margin:-2px 0 6px">' + esc(g.help) + '</p>' : '') +
        '<div class="chips">';
      for (const k of Object.keys(LAB[g.kind])) h += chip(lab(g.kind, k), S.traits[g.key] === k, "App.trait('" + g.key + "','" + k + "')");
      h += '</div>';
    }
  }
  h += '</div><div class="row" style="margin-top:12px"><button class="btn ghost sm" onclick="App.resetTraits()">' + esc(t("rocks_reset")) + '</button></div></section>';

  /* the answer is pinned above the tab bar, the way the redrawn screen has it: the key below can be as long
     as it needs, and the verdict stays in view while he answers */
  const pos = res.ranked.filter(c => c.score > 0);
  const lead = pos[0] || null;
  const fitPhrase = n => n === 2 ? L("نوعان ينطبقان بالتساوي", "2 types fit equally")
    : (n >= 3 && n <= 10) ? L(n + " أنواع تنطبق بالتساوي", n + " types fit equally")
    : L(n + " نوعًا ينطبق بالتساوي", n + " types fit equally");
  /* every number on this card counts the identifier's own ranked set (ROCKS), never the whole library */
  const answered = !!(S.traits.structure || S.traits.grain || S.traits.acid || S.traits.shade);
  const single = fits.length === 1 && S.traits.structure;
  const extra = (S.traits.structure && exact.length) ? loose.filter(r => !exact.some(f => f.id === r.id)) : [];
  let verdict, badge;
  if (single) { badge = t("confident", { n: nm(fits[0]) }); verdict = nm(fits[0]); }
  else if (!res.any) { badge = t("notsure"); verdict = t("rocks_none"); }
  else if (fits.length > 1) { badge = t("notsure"); verdict = fitPhrase(ranked); }
  else { badge = t("notsure"); verdict = lead ? nm(lead.r) : t("notsure"); }
  let sub = "";
  if (single) sub = L("هذا النوع الوحيد الذي ينطبق على كل ما اخترته.", "This is the only type that fits everything you picked.");
  else if (fits.length > 1) sub = t("rocks_notsure");
  if (!single && fits.length > 1) {
    const two = fits.slice(0, 2).map(nm);
    sub += " " + L("أقرب احتمالين: " + two.join(" و ") + ".", "Nearest two: " + two.join(" and ") + ".");
  }
  if (extra.length) sub += " " + L("وأنواع أخرى تحتملها لكن بياناتها ناقصة: " + extra.slice(0, 4).map(nm).join(" · ") + ".",
    "Other types that could fit but have incomplete data: " + extra.slice(0, 4).map(nm).join(" · ") + ".");
  h += '<section class="rescard' + (single ? ' ok' : '') + '" id="rescard">' +
    '<div class="res-head"><span class="t-row">' + esc(t("rocks_result")) + '</span>' +
    '<span class="res-badge">' + esc(badge) + '</span></div>' +
    '<p class="res-body">' + esc(verdict) + '</p>' +
    (sub ? '<p class="res-sub">' + esc(sub.trim()) + '</p>' : '') +
    /* the count only appears once there is an answer to count: with none, "30 of 30" beside
       "no answers yet" reads as thirty candidates that all fit, which is not what the card says */
    (answered ? '<p class="res-sub">' + esc(L(ranked + " من " + ROCKS.length + " نوعًا يرتّبها المُعرِّف تنطبق على ما اخترته",
      ranked + " of " + ROCKS.length + " types the identifier ranks fit what you picked")) + '</p>' : '') +
    '</section>';

  const r = ROCKS_ALL.find(z => z.id === S.rockId) || (res.best ? res.best.r : ROCKS[0]);
  const rp = RPHOTOS[r.id], rc = RCREDITS[r.id];
  h += '<section class="panel" id="rockpanel"><h2>' + esc(nm(r)) + ' <span class="small">' + esc(ar() ? r.en : r.ar) + '</span></h2>' +
    (rp ? '<img class="shot" src="' + rp + '" alt="">' + creditLine(rc) +
        (PHNOTE[r.id] ? '<p class="small">' + esc(ar() ? (PHNOTE[r.id].ar || "") : (PHNOTE[r.id].en || "")) + '</p>' : '')
      : (rc && rc[2] ? sourceOnly(rc) : '')) +
    '<p class="small">' + esc(lab("cls", r.cls)) + '</p>' +
    (r.ref ? '<p class="small"><b>' + esc(ar() ? 'مدخل مرجعي.' : 'Reference entry.') + '</b> ' + esc(r.ref) + '</p>' : '') +
    '<p>' + esc(body(r, "desc") || r.lead || "") + '</p>' +
    '<dl class="kv">' + kv(t("rocks_structure"), lab("structure", r.structure)) + kv(t("rocks_grain"), r.grain === "any" ? t("variable") : lab("grain", r.grain)) +
    kv(t("rocks_acid"), r.acid === "any" ? t("variable") : lab("acid", r.acid)) + kv(t("rocks_shade"), r.shade === "any" ? t("variable") : lab("shade", r.shade)) +
    kv(t("rocks_where"), body(r, "where")) + '</dl>' +
    '<h3>' + esc(t("rocks_keyminerals")) + '</h3><div class="chips">' +
    (r.keyMinerals || []).map(id => { const m = MIN.find(z => z.id === id); return m
      ? '<a class="chip" href="#" onclick="App.openMineral(\'' + id + '\');return false">' + esc(nm(m)) + '</a>' : ''; }).join("") +
    '</div>' + (window.LithosFeatures && LithosFeatures.nextActions ? LithosFeatures.nextActions(r.id) : '') + '</section>';
  h += longHTML(r.id);
  const sp = SPEC.filter(z => z.rock === r.id);
  if (sp.length) {
    h += '<section class="panel"><h2>' + esc(t("spec_title")) + '</h2>' + sp.map(z =>
      '<h3>' + esc(nm(z)) + ' <span class="small">' + esc(ar() ? z.en : z.ar) + '</span></h3>' +
      (SPHOTOS[z.id] || []).map(u => '<img class="shot" style="margin-bottom:8px;aspect-ratio:1/1;object-fit:cover" src="' + u + '" alt="">').join("") +
      '<p>' + esc(body(z, "this")) + '</p>').join("") + '</section>';
  }
  return h + '</div>';
}

function mapBounds() {
  let minLon = 99, maxLon = -99, minLat = 99, maxLat = -99;
  for (const f of UNITS) {
    const pts = f.polygon || f.corridor || [];
    for (const p of pts) { minLon = Math.min(minLon, p[0]); maxLon = Math.max(maxLon, p[0]); minLat = Math.min(minLat, p[1]); maxLat = Math.max(maxLat, p[1]); }
  }
  const padX = (maxLon - minLon) * .04, padY = (maxLat - minLat) * .04;
  return { x0: minLon - padX, y0: minLat - padY, w: (maxLon - minLon) + 2 * padX, h: (maxLat - minLat) + 2 * padY };
}
function mapSVG() {
  const b = mapBounds();
  let s = '<svg class="map" viewBox="' + b.x0 + ' ' + (-b.y0 - b.h) + ' ' + b.w + ' ' + b.h + '" onclick="App.mapClick(event)" preserveAspectRatio="xMidYMid meet">';
  s += '<rect x="' + b.x0 + '" y="' + (-b.y0 - b.h) + '" width="' + b.w + '" height="' + b.h + '" fill="none" stroke="var(--line)" stroke-width="0.05"/>';
  for (const f of UNITS) {
    const sel = S.unitId === f.id ? ' class="sel"' : '';
    if (f.polygon) {
      const d = f.polygon.map((p, i) => (i ? "L" : "M") + p[0] + "," + (-p[1])).join(" ") + " Z";
      s += '<path d="' + d + '"' + sel + ' onclick="App.pickUnit(event,\'' + f.id + '\')"/>';
    } else if (f.corridor) {
      const d = f.corridor.map((p, i) => (i ? "L" : "M") + p[0] + "," + (-p[1])).join(" ");
      s += '<path d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="' + (f.width * 2) + '" opacity="0.45" style="cursor:pointer" onclick="App.pickUnit(event,\'' + f.id + '\')"/>';
    }
  }
  return s + '</svg>';
}
function viewMap() {
  const f = UNITS.find(z => z.id === S.unitId);
  let h = '<div class="grid">';
  h += '<section class="panel span2"><h2>' + esc(t("map_title")) + '</h2><p class="small">' + esc(t("map_intro")) + '</p>' + mapSVG() + '<div class="note" style="margin-top:8px">' + esc(t("map_note")) + '</div></section>';
  h += '<section class="panel"><h3>' + esc(t("map_units")) + '</h3><div class="list">';
  for (const u of UNITS) h += '<button class="item" onclick="App.pickUnit(null,\'' + u.id + '\')"><span>' + esc(nm(u)) + '<br><span class="small">' + esc(ar() ? u.eraAr : u.eraEn) + '</span></span></button>';
  h += '</div></section>';
  h += '<section class="panel"><h3>' + esc(t("map_lat")) + ' / ' + esc(t("map_lon")) + '</h3>' +
    '<input aria-label="' + esc(t("map_lat")) + '" type="number" step="0.0001" id="lat" placeholder="27.18" value="' + (S.lat == null ? "" : S.lat) + '">' +
    '<input aria-label="' + esc(t("map_lon")) + '" type="number" step="0.0001" id="lon" placeholder="31.18" style="margin-top:8px" value="' + (S.lon == null ? "" : S.lon) + '">' +
    '<div class="row" style="margin-top:8px"><button class="btn sm" onclick="App.findUnit()">' + esc(t("map_find")) + '</button></div></section>';
  h += '<section class="panel"><h3>' + esc(f ? nm(f) : t("map_outside")) + '</h3>';
  if (f) {
    h += '<p class="small">' + esc(ar() ? f.eraAr : f.eraEn) + '</p><p>' + esc(body(f, "desc")) + '</p>' +
      '<div class="note">' + esc(body(f, "hint")) + '</div><h3 style="margin-top:10px">' + esc(t("map_expected")) + '</h3><div class="chips">';
    for (const id of f.expected) {
      const m = MIN.find(z => z.id === id);
      if (m) h += '<button class="chip" onclick="App.openMineral(\'' + id + '\')">' + esc(nm(m)) + '</button>';
    }
    h += '</div>';
  } else h += '<p class="small">' + esc(t("map_pick")) + '</p>';
  h += '</section></div>';
  return h;
}

function viewKit() {
  const items = D.kit[S.lang] || D.kit.en;
  const done = Object.keys(S.kit).filter(k => S.kit[k]).length;
  let h = '<div class="grid">';
  h += '<section class="panel" style="grid-column:1/-1"><h2>' + esc(t("kit_title")) + '</h2><p class="small">' + esc(t("kit_intro")) + '</p>' +
    '<div class="row"><span class="badge">' + esc(t("kit_count", { n: done, t: items.length })) + '</span>' +
    '<button class="btn ghost sm" onclick="App.kitReset()">' + esc(t("kit_reset")) + '</button></div></section>';
  items.forEach((it, i) => {
    h += '<section class="panel"><label class="item" style="cursor:pointer"><input type="checkbox" ' + (S.kit[it[0]] ? "checked" : "") +
      ' onchange="App.kit(\'' + it[0] + '\',this.checked)" style="width:auto"><span><b>' + esc(it[1]) + '</b><br><span class="small">' + esc(it[2]) + '</span></span></label></section>';
  });
  return h + '</div>';
}

function attrDistinct(a, ranked) {
  const set = {};
  for (const c of (ranked || []).slice(0, 6)) {
    const m = c.m || {}, v = a === "streak" ? String(m.streak || "").split(",").sort().join(",")
      : a === "lustre" ? (m.lustre || []).slice().sort().join(",")
      : a === "acid" ? String(m.acid)
      : a === "magnet" ? String(m.mag >= 1)
      : a === "heft" ? heftOf(m)
      : a === "fracture" ? String(m.fracture || "") : "";
    set[v] = 1;
  }
  return Object.keys(set).length;
}
function guideApplies(i, g) {
  if (i === 1) return !g.structure || g.structure === "clastic";        // grain size means nothing on a non-clastic rock
  if (i === 4) {                                                        // acid only if something still in the running reacts
    const r = classify({ structure: g.structure, grain: g.grain, shade: g.shade, minerals: [] });
    return (r.ranked || []).slice(0, 5).some(c => c.r.acid && c.r.acid !== "none");
  }
  return true;
}
function viewGuided() {
  const steps = D.guided[S.lang] || D.guided.en;
  const g0 = S.guide || blankTraits();
  let i = Math.min(S.guideStep, steps.length - 1), skipped = [];
  while (i < steps.length - 1 && !guideApplies(i, g0)) { skipped.push(i); i++; }
  S.guideStep = i;
  const st = steps[i];
  let h = '<div class="grid">';
  h += '<section class="panel" style="grid-column:1/-1"><h2>' + esc(t("guided_title")) + '</h2><p class="small">' + esc(t("guided_intro", { n: i + 1, t: steps.length })) + '</p>' +
    (skipped.length ? '<div class="note">' + esc(skipped.indexOf(1) >= 0 ? L("تُخطّي حجم الحبيبات: الصخر غير فتاتي، فلا ينطبق عليه حجم الحبيبات.", "Grain size skipped: this is not a clastic rock, so grain size does not apply.") : L("تُخطّيت خطوة لا تنطبق على ما اخترته.", "Skipped a step that does not apply to what you picked.")) + '</div>' : "") +
    '<div class="steps">';
  for (let k = 0; k < steps.length; k++) h += '<i class="' + (k <= i ? "on" : "") + '"></i>';
  h += '</div></section>';
  h += '<section class="panel"><h3>' + esc(st[1]) + '</h3><p>' + esc(st[2]) + '</p><div class="note"><b>' + esc(t("guided_why")) + '</b><br>' + esc(st[3]) + '</div></section>';

  let a = '<section class="panel"><h3>' + esc(t("guided_record")) + '</h3>';
  const g = S.guide;
  if (i === 1) { a += '<div class="chips">'; for (const k of Object.keys(LAB.grain)) a += chip(lab("grain", k), g.grain === k, "App.guide('grain','" + k + "')"); a += '</div>'; }
  else if (i === 2) { a += '<div class="chips">'; for (const k of Object.keys(LAB.structure)) a += chip(lab("structure", k), g.structure === k, "App.guide('structure','" + k + "')"); a += '</div>'; }
  else if (i === 3) {
    a += '<div class="chips">';
    a += chip(t("h_nail"), g.hardness === "nail", "App.guide('hardness','nail')");
    a += chip(t("h_coin"), g.hardness === "coin", "App.guide('hardness','coin')");
    a += chip(t("h_knife"), g.hardness === "knife", "App.guide('hardness','knife')");
    a += chip(t("h_hard"), g.hardness === "hard", "App.guide('hardness','hard')");
    a += '</div>';
  }
  else if (i === 4) { a += '<div class="chips">'; for (const k of Object.keys(LAB.acid)) a += chip(lab("acid", k), g.acid === k, "App.guide('acid','" + k + "')"); a += '</div>'; }
  else if (i === 5) { a += '<div class="chips">'; for (const k of Object.keys(LAB.shade)) a += chip(lab("shade", k), g.shade === k, "App.guide('shade','" + k + "')"); a += '</div>'; }
  else a += '<p class="small">' + esc(t("guided_none")) + '</p>';
  a += '</section>';

  let out = '<section class="panel"><h3>' + esc(t("guided_result")) + '</h3>';
  if (i === steps.length - 1) {
    const r = classify({ structure: g.structure, grain: g.grain, acid: g.acid, shade: g.shade, minerals: [] });
    out += '<h3>' + esc(r.confident ? nm(r.best.r) : t("notsure")) + '</h3>';
    out += '<p class="small">' + esc(r.confident ? lab("cls", r.best.r.cls) : t("rocks_notsure")) + '</p>';
    r.ranked.slice(0, 3).forEach((c, k) => { out += '<div class="rank"><span>' + (k + 1) + '. ' + esc(nm(c.r)) + '</span><span class="small">' + esc(lab("cls", c.r.cls)) + '</span></div>'; });
    out += '<div class="row" style="margin-top:10px"><button class="btn" onclick="App.handover()">' + esc(t("guided_handover")) + '</button></div>';
  } else {
    out += '<p class="small">' + esc(t("guided_intro", { n: i + 1, t: steps.length })) + '</p>';
  }
  out += '</section>';

  let nav = '<section class="panel" style="grid-column:1/-1"><div class="row">';
  if (i > 0) nav += '<button class="btn ghost" onclick="App.step(-1)">' + esc(t("guided_prev")) + '</button>';
  if (i < steps.length - 1) nav += '<button class="btn" onclick="App.step(1)">' + esc(t("guided_next")) + '</button>';
  else nav += '<button class="btn ghost" onclick="App.step(-99)">' + esc(t("guided_restart")) + '</button>';
  nav += '</div></section>';
  return h + a + out + nav + '</div>';
}

function viewNotebook() {
  let h = '<div class="grid">';
  h += '<section class="panel" style="grid-column:1/-1"><h2>' + esc(t("nb_title")) + '</h2>' +
    '<p class="small">' + esc(t("nb_count", { n: S.specimens.length })) + '</p></section>';
  if (!S.specimens.length) {
    h += '<section class="panel"><p class="small">' + esc(t("nb_empty")) + '</p>' +
      '<button class="btn" onclick="App.go(\'capture\')">' + esc(t("capture_cam")) + '</button></section>';
  } else {
    /* one record per saved specimen: the rock, its class and how many tests back it, with the date */
    h += '<section class="panel" style="grid-column:1/-1">';
    for (const sp of S.specimens) {
      const rock = sp.typeKind === "r" ? ROCKS_ALL.find(z => z.id === sp.typeId) : null;
      const mineral = sp.typeKind === "m" ? MIN.concat(D.tier2 || []).find(z => z.id === sp.typeId) : null;
      const tests = ATTRS.filter(a => recorded(sp.tests, a) != null).length + (sp.tests && sp.tests.sg != null ? 1 : 0);
      const when = sp.date ? new Date(String(sp.date).replace(" ", "T")) : null;
      const day = when && !isNaN(when) ? when.toLocaleDateString(ar() ? "ar-EG" : "en-GB", { day: "numeric", month: "short" }) : "";
      const sub = (rock ? lab("cls", rock.cls) : mineral ? (mineral.group || t("nb_rock")) : t("nb_rock")) + " · " +
        L(tests + " اختبارات مسجّلة", tests + (tests === 1 ? " test recorded" : " tests recorded"));
      h += '<div class="srow">' +
        '<button class="srowbtn" onclick="' + (rock ? 'App.openRock(\'' + rock.id + '\')' : mineral ? 'App.openMineral(\'' + mineral.id + '\')' : 'App.go(\'notebook\')') + '">' +
        '<span class="srowmain"><b>' + esc(sp.result || t("no_result")) + '</b><span class="tsub">' + esc(sub) + '</span></span>' +
        (day ? '<span class="srowdate">' + esc(day) + '</span>' : '') + '</button>' +
        '<button class="srowdel" aria-label="' + esc(t("nb_delete")) + '" onclick="App.delSpecimen(\'' + esc(String(sp.id)) + '\')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M8 7l1 12h6l1-12"></path></svg></button>' +
        '</div>' +
        '<div class="row" style="gap:8px;flex-wrap:wrap;margin:4px 0 10px">' +
        '<button class="btn ghost sm" onclick="App.labelForSpecimen(\'' + esc(String(sp.id)) + '\')">' + esc(L("ملصق QR", "QR label")) + '</button>' +
        (rock ? '<button class="btn ghost sm" onclick="App.discussType(\'' + rock.id + '\')">' + esc(L("ناقش في المساحة", "Discuss in workspace")) + '</button>' +
          '<button class="btn ghost sm" onclick="App.chat({kind:\'r\',id:\'' + rock.id + '\'})">' + esc(L("اسأل الذكاء", "Ask AI")) + '</button>' +
          '<button class="btn ghost sm" onclick="App.cmpSet(\'A\',\'' + rock.id + '\');App.go(\'compare\')">' + esc(L("قارن", "Compare")) + '</button>' : '') +
        '<button class="btn ghost sm" onclick="App.pdfReport()">' + esc(L("تقرير للطباعة", "Printable report")) + '</button></div>';
    }
    h += '</section>';
    /* the two exports sit in their own card above the tab bar */
    h += '<section class="expcard"><button class="btn sm" onclick="App.exportCSV()">' + esc(t("nb_export_csv")) + '</button>' +
      '<button class="btn ghost sm" onclick="App.exportJSON()">' + esc(t("nb_export_json")) + '</button></section>';
  }
  return h + '</div>';
}

function viewAbout() {
  const t2 = (D.tier2 || []).length;
  const m = CNT().minerals, r = CNT().rocks_encyclopedia, f = UNITS.length;
  /* every attribution the library actually holds, not the four-row preview the mock showed */
  const rows = [];
  const push = (name, cr) => { if (cr && cr[0]) rows.push([name, cr[0], cr[1]]); };
  for (const x of MIN) push(nm(x), CREDITS[x.id]);
  for (const x of (D.tier2 || [])) push(nm(x), CREDITS[x.id]);
  for (const x of ROCKS_ALL) push(nm(x), RCREDITS[x.id]);
  rows.sort((a, b) => a[0].localeCompare(b[0], ar() ? "ar" : "en"));
  let h = '<div class="grid"><section class="panel"><h2>' + esc(t("about_title")) + '</h2>' +
    '<p class="small">' + esc(L("نسخة الويب", "Web edition")) + '</p>' +
    '<p>' + esc(t("about_body", { m: m, r: r, f: f, mi: CNT().minerals_identified, ri: CNT().rocks_identified })) + '</p>' +
    '<p class="small">' + esc(t("about_limits")) + '</p>' +
    '<p class="small">' + esc(t("about_privacy")) + '</p></section>';
  h += '<section class="panel"><h3>' + esc(L("مصادر الصور وتراخيصها", "Photo sources and licences")) + '</h3>' +
    '<p class="small">' + esc(L("ويكيميديا كومنز، والترخيص مذكور مع كل صورة.", "Wikimedia Commons, licence noted on each photo.")) + '</p>' +
    '<div class="creds">';
  for (const row of rows) {
    h += '<div class="cred"><b>' + esc(row[0]) + '</b><span>' + esc(row[1]) + ' · ' + esc(row[2]) + '</span></div>';
  }
  h += '</div><p class="small">' + esc(L(rows.length + " صورة، لكل منها مصدرها وترخيصها.", rows.length + " photos, each with its source and licence.")) + '</p></section></div>';
  return h;
}

function viewResult() {
  const a = S.answer || {};
  let h = '<div class="grid wide"><section class="panel">';
  if (S.photo) h += '<img class="shot" src="' + S.photo + '" alt="' + esc(L("صورة العينة التي التقطتها", "Your specimen photo")) + '">';
  h += qualityNote();
  h += '<div class="row" style="margin-top:10px"><button class="btn" onclick="App.toTests()">' + esc(t("confirm_tests")) + '</button>' +
    '<button class="btn ghost" onclick="App.go(\'regions\')"><span class="bi">' + ICO.pal + '</span>' + esc(t("region_title")) + '</button></div>' +
    '<div class="row" style="margin-top:8px;justify-content:flex-start"><button class="btn ghost sm" onclick="App.go(\'home\')"><span class="bi">' + ICO.rot + '</span>' + esc(t("retake")) + '</button></div></section>';

  if (S.match && !S.answer && !S.error) h += matchCard();
  // the model panel only exists when there is a key, a request in flight, or an answer
  if (S.busy || S.error || S.answer) {
  const ranked = !!(S.modelRank && S.modelRank.length);
  h += ranked
    ? '<details class="tests"><summary>' + esc(t("field_tests")) + '<span class="tchev">' + ICO.chev + '</span></summary><div class="testbody">'
    : '<section class="panel"><h1>' + esc(t("result_title")) + '</h1>';
  if (S.busy) {
    const st = S.stage || 0;
    h += '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + (20 + st * 26) + '" style="margin-bottom:8px"><i style="width:' + (20 + st * 26) + '%"></i></div>' +
      '<p role="status" aria-live="polite">' + esc(ms(["stage1", "stage1", "stage2", "stage3", "stage4"][Math.min(4, st)])) + '</p>';
  } else if (S.error) {
    h += '<p role="alert" style="color:var(--bad)">' + esc(S.error) + '</p><p class="small">' + esc(t("ai_error_hint")) + '</p>' +
      '<div class="row"><button class="btn ghost" onclick="App.askAgain()">' + esc(t("ai_retry")) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'settings\')">' + esc(t("nav_settings")) + '</button></div>';
  } else if (a.raw && !/^\s*[{\[]/.test(a.raw)) {
    h += '<p style="white-space:pre-wrap">' + esc(a.raw) + '</p>';
  } else if (a.rock || a.ranked || a.candidates || a.enough !== undefined || a.note || a.checks) {
    /* the prompted schema is {ranked, minerals, checks, enough, note} — there is no
       a.rock field, so gating on it hid enough/note/checks behind "empty answer".
       When the ranking is drawn as its own card, this panel keeps what it alone carries. */
    if (a.enough === false) h += '<p class="small" role="status" style="color:var(--warn)">' + esc(t("ai_notenough")) + '</p>';
    if (!ranked) {
    h += '<h2>' + esc(a.rock || (a.ranked && a.ranked[0] && a.ranked[0].name) || "") + '</h2>';
    const cands = a.candidates || a.ranked || [];
    if (cands.length) {
      h += '<h3>' + esc(t("ai_candidates")) + '</h3>';
      cands.slice(0, 3).forEach((c, i) => {
        h += '<div class="rank"><div style="flex:1"><div><b>' + (i + 1) + '. ' + esc(c.name || "") + '</b></div>' +
          '<div class="small">' + esc(c.reason || "") + '</div></div></div>';
      });
    }
    const mins = a.minerals || [];
    if (mins.length) h += '<h3>' + esc(t("ai_minerals")) + '</h3><p>' + esc(mins.join(" · ")) + '</p>';
    }
    const checks = a.checks || [];
    if (checks.length) {
      if (!ranked) h += '<h3>' + esc(t("ai_checks")) + '</h3>';   // the panel already carries that heading
      h += '<ul class="small">' + checks.map(c => '<li>' + esc(c) + '</li>').join("") + '</ul>';
    }
    if (a.note) h += '<p class="small"><b>' + esc(L("ما لا تُظهره الصورة:", "What the photo cannot tell:")) + '</b> ' + esc(a.note) + '</p>';
  } else {
    h += '<p class="small">' + esc(t("ai_empty")) + '</p>';
  }
  h += '<p class="small" style="margin-top:12px">' + esc(t("result_honest")) + '</p>' + (ranked ? '</div></details>' : '</section>');
  }
  if (S.modelRank && S.modelRank.length) h += modelCard();
  if (S.rock) h += rockCard();
  if (S.match && (S.answer || S.error)) h += matchCard();
  if (S.match && S.shot && S.route === "result") h += saveCard();
  if (window.LithosFeatures && LithosFeatures.nextActions) {
    const topId = (S.modelRank && S.modelRank[0] && S.modelRank[0].id) ||
      (S.match && S.match.rocks && S.match.rocks[0] && S.match.rocks[0].id) || null;
    h += '<section class="panel">' + LithosFeatures.nextActions(topId) + '</section>';
  }
  h += '</div>';
  return h;
}

function viewSettings() {
  const keyOn = !!String(S.key || "").trim();
  let h = '<div class="grid"><section class="panel"><h1>' + esc(t("nav_settings")) + '</h1>' +
    '<p class="small">' + esc(L("اللغة والمظهر والمفتاح", "Language, theme, key")) + '</p></section>';
  /* the account sits here too: the notebook and the saved samples are the parts that need one */
  const acc = (window.RockAuth && RockAuth.user()) || null;
  h += '<section class="panel"><h3>' + esc(L("الحساب", "Account")) + '</h3>';
  if (acc) {
    h += '<p class="small" style="margin:0">' + esc(L("مسجّل الدخول", "Signed in")) + ': <bdi><b>' + esc(acc.email) + '</b></bdi></p>' +
      '<div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn ghost sm" onclick="App.go(\'profile\')">' +
      esc(L("ملفي الشخصي", "My profile")) + '</button>' +
      '<button class="btn ghost sm" onclick="App.authOut()">' + esc(L("تسجيل الخروج", "Sign out")) + '</button></div>';
  } else {
    h += '<p class="small" style="margin:0">' + esc(L("عيّناتك ودفترك يحتاجان حسابًا. التصوير والموسوعة يعملان بلا حساب.",
      "Your samples and notebook need an account. Capture and the encyclopedia work without one.")) + '</p>' +
      '<div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn sm" onclick="App.go(\'signin\')">' +
      esc(L("تسجيل الدخول", "Sign in")) + '</button>' +
      '<button class="btn ghost sm" onclick="App.go(\'signup\')">' + esc(L("إنشاء حساب", "Create an account")) + '</button></div>';
  }
  h += '</section>';
  /* the two preferences share one card */
  h += '<section class="panel"><h3>' + esc(t("settings_lang")) + '</h3>' +
    '<div class="row" role="group" aria-label="' + esc(t("settings_lang")) + '">' +
      '<button class="chip' + (ar() ? " on" : "") + '" aria-pressed="' + ar() + '" onclick="App.lang(\'ar\')">' + esc(t("lang_ar")) + '</button>' +
      '<button class="chip' + (ar() ? "" : " on") + '" aria-pressed="' + (!ar()) + '" onclick="App.lang(\'en\')">' + esc(t("lang_en")) + '</button>' +
    '</div>' +
    '<p class="small">' + esc(t("settings_lang_note")) + '</p>' +
    '<h3>' + esc(t("settings_theme")) + '</h3>' +
    '<div class="row" role="group" aria-label="' + esc(t("settings_theme")) + '">' +
      '<button class="chip' + (curTheme() === "light" ? " on" : "") + '" aria-pressed="' + (curTheme() === "light") + '" onclick="App.setTheme(\'light\')">' + esc(t("theme_light")) + '</button>' +
      '<button class="chip' + (curTheme() === "dark" ? " on" : "") + '" aria-pressed="' + (curTheme() === "dark") + '" onclick="App.setTheme(\'dark\')">' + esc(t("theme_dark")) + '</button>' +
    '</div>' +
    '<p class="small">' + esc(t("settings_theme_note")) + '</p></section>';
  /* the key card names the model it is for, and Save stays off until a key is typed */
  h += '<section class="panel"><h3>' + esc(t("settings_model")) + '</h3>' +
    '<input aria-label="' + esc(t("settings_model")) + '" id="rockid-model" name="rockid-model" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" value="' + esc(S.model) + '" style="width:100%">' +
    '<h3>' + esc(t("settings_key")) + '</h3>' +
    '<p class="small">' + esc(t("settings_key_why")) + '</p>' +
    '<input aria-label="' + esc(t("settings_key")) + '" id="rockid-key" name="rockid-key" type="password" autocomplete="new-password" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" placeholder="AIza..." value="' + esc(S.key) + '" style="width:100%" oninput="var b=document.getElementById(\'rockid-save\');if(b)b.disabled=false">' +
    '<div class="row" style="margin-top:10px;align-items:center;gap:10px;flex-wrap:wrap">' +
    '<button class="btn" id="rockid-save" onclick="App.saveSettings()">' + esc(t("settings_save")) + '</button>' +
    '<a class="btn ghost sm" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">' + esc(t("settings_key_get")) + '</a>' +
    (S.flash ? '<span class="small" style="color:var(--ok)">' + esc(S.flash) + '</span>' : '') + '</div>' +
    '<p class="small">' + esc(t("settings_free")) + '</p>' +
    '<p class="small">' + esc(t("settings_datause")) + '</p>' +
    '<p class="small">' + esc(t("about_limits")) + '</p></section>';
  /* the privacy line is pinned as a footer above the tab bar */
  h += '<section class="privcard"><p>' + esc(t("settings_privacy")) + '</p></section></div>';
  return h;
}

function view() {
  const m = S.menu ? menuHTML() : "";
  return m + routeView();
}
/* ---------- accounts ---------- */
function authMsg(k) {
  const M = {
    conf_notice: ["تم إنشاء الحساب. افتح بريدك وأكّد العنوان قبل تسجيل الدخول.", "Account created. Open your email and confirm the address before signing in."],
    rate_notice: ["انتظر قليلًا قبل طلب رسالة أخرى.", "Please wait before asking for another email."],
    resent: ["أُرسلت رسالة تأكيد جديدة.", "A new confirmation email was sent."],
    bad_login: ["البريد أو كلمة المرور غير صحيحة.", "Wrong email or password."],
    exists: ["هذا البريد مسجّل بالفعل.", "That email is already registered."],
    weak: ["كلمة المرور مرفوضة. المطلوب ستة أحرف على الأقل، فيها حرف كبير وحرف صغير ورقم.",
      "That password was rejected. It needs at least six characters, including an upper-case letter, a lower-case letter and a digit."],
    bad_email: ["هذا البريد غير مقبول.", "That email address is not accepted."],
    signup_off: ["التسجيل مغلق حاليًا.", "Sign-ups are closed right now."],
    offline: ["لا اتصال بالشبكة.", "No network connection."],
    f_first: ["اكتب الاسم الأول.", "Enter your first name."],
    f_last: ["اكتب الاسم الأخير.", "Enter your last name."],
    f_email: ["اكتب بريدًا إلكترونيًا صحيحًا.", "Enter a valid email address."],
    f_pass: ["كلمة المرور: ستة أحرف على الأقل، فيها حرف كبير وحرف صغير ورقم.",
      "Password: at least six characters, including an upper-case letter, a lower-case letter and a digit."],
    f_p_len: ["كلمة المرور: ستة أحرف على الأقل، فيها حرف كبير وحرف صغير ورقم.",
      "Password: at least six characters, including an upper-case letter, a lower-case letter and a digit."],
    f_p_low: ["أضف حرفًا لاتينيًا صغيرًا إلى كلمة المرور.", "Add a lower-case letter to the password."],
    f_p_up: ["أضف حرفًا لاتينيًا كبيرًا إلى كلمة المرور.", "Add an upper-case letter to the password."],
    f_p_num: ["أضف رقمًا إلى كلمة المرور.", "Add a digit to the password."],
    f_match: ["كلمتا المرور غير متطابقتين.", "The two passwords do not match."],
    f_inemail: ["اكتب بريدك الإلكتروني.", "Enter your email address."],
    f_inpass: ["اكتب كلمة المرور.", "Enter your password."],
    rec_sent: ["إن كان البريد مسجلًا فستصله رسالة إعادة التعيين. قد تتأخر: الخادم المجاني يرسل رسالتين في الساعة فقط، فإن لم تصل أعد الطلب بعد قليل.",
      "If that address is registered, a reset email is on its way. It may be slow: the free mailer sends only two messages an hour, so if it does not arrive, ask again a little later."],
    signed_out: ["سُجّل الخروج.", "Signed out."],
    same_pass: ["كلمة المرور الجديدة هي نفسها القديمة. اختر كلمة مختلفة.", "The new password is the same as the old one. Choose a different one."],
    reset_expired: ["رابط إعادة التعيين انتهى أو استُخدم من قبل. اطلب رابطًا جديدًا من «نسيت كلمة المرور؟».",
      "That reset link has expired or was already used. Ask for a new one with \u201cForgot password?\u201d."],
    reset_invalid: ["رابط إعادة التعيين هذا غير صالح. اطلب رابطًا جديدًا من «نسيت كلمة المرور؟».",
      "That reset link is not valid. Ask for a new one with \u201cForgot password?\u201d."],
    pass_changed: ["تم تغيير كلمة المرور، وأنت مسجّل الدخول الآن.", "Your password was changed and you are signed in."]
  };
  const e = M[k]; return e ? L(e[0], e[1]) : k;
}
function fieldErr(k) {
  return k ? '<p class="small" style="color:var(--warn);margin:4px 0 0">' + esc(authMsg(k)) + '</p>' : '';
}
function authField(id, label, type, val, err, ac, extra) {
  return '<label class="small" for="' + id + '" style="display:block;margin:12px 0 0">' + esc(label) + '</label>' +
    '<input id="' + id + '" type="' + type + '" autocomplete="' + (ac || "off") + '" value="' + esc(val || "") + '"' +
    (extra ? " " + extra : "") +
    ' style="background:var(--card2);border:1px solid var(--line);border-radius:14px;color:var(--ink);margin:5px 0 0;padding:14px 16px;font-size:15px;width:100%">' +
    fieldErr(err);
}
/* passwords are never written to storage, but they do have to survive a redraw: a re-render used to
   put an empty box back and the submit then read nothing, which is what "too short" really was */
var SUP = { p1: "", p2: "" };
function viewSignIn() {
  const A = window.RockAuth; if (!A) return "";
  const s = A.state();
  let h = '<div class="grid"><section class="authcard">' +
    '<h1>' + esc(L("تسجيل الدخول", "Sign in")) + '</h1>' +
    '<p class="authsub">' + esc(L("الحساب لعيّناتك ودفترك على هذا الجهاز.", "The account holds your samples and notebook on this device.")) + '</p>';
  if (S.flash) h += '<p class="small" style="color:var(--bad)">' + esc(S.flash) + '</p>';
  /* no labels above the fields: the label is the placeholder and the accessible name */
  const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"></path><circle cx="12" cy="12" r="2.6"></circle></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"></path><circle cx="12" cy="12" r="2.6"></circle><path d="M4 20L20 4"></path></svg>';
  h += '<div class="field">' +
    '<input id="inEmail" class="in' + (S.inErr.email ? " bad" : "") + '" type="email" autocomplete="email" inputmode="email" placeholder="' + esc(L("البريد الإلكتروني", "Email")) + '" aria-label="' + esc(L("البريد الإلكتروني", "Email")) + '" value="' + esc(S.inEmail || "") + '">' +
    fieldErr(S.inErr.email) + '</div>';
  h += '<div class="field">' +
    '<div class="inwrap"><input id="inPass" class="in' + (S.inErr.pass ? " bad" : "") + '" type="password" autocomplete="current-password" placeholder="' + esc(L("كلمة المرور", "Password")) + '" aria-label="' + esc(L("كلمة المرور", "Password")) + '">' +
    '<button class="eye" type="button" onclick="App.showPass(\'inPass\', this)" aria-label="' + esc(L("إظهار كلمة المرور", "Show the password")) + '">' + EYE + '</button></div>' +
    fieldErr(S.inErr.pass) + '</div>';
  if (s.err && !S.inErr.email && !S.inErr.pass) h += '<p class="small" style="color:var(--bad);margin:0 0 10px">' + esc(authMsg(s.err)) + '</p>';
  h += '<button class="btn authprimary" onclick="App.authIn()">' + esc(L("تسجيل الدخول", "Sign in")) + '</button>' +
    '<button class="btn authsecondary" onclick="App.go(\'signup\')">' + esc(L("إنشاء حساب", "Create an account")) + '</button>' +
    '<p class="authlink"><button class="linkbtn" onclick="App.authForgot()">' + esc(L("نسيت كلمة المرور؟", "Forgot password?")) + '</button></p>';
  if (S.rec) h += '<p class="small" style="margin:8px 0 0">' + esc(S.rec) + '</p>';
  if (s.notice === "conf_notice") {
    h += '<p class="small" style="margin:10px 0 0">' + esc(authMsg("conf_notice")) + '</p>' +
      '<button class="btn authsecondary" onclick="App.authResend()"' + (s.wait > 0 ? ' disabled' : '') + '>' +
      esc(s.wait > 0 ? (L("إعادة الإرسال بعد", "Resend in") + " " + s.wait + (ar() ? " ث" : "s")) : L("إعادة إرسال رسالة التأكيد", "Resend the confirmation email")) + '</button>';
  }
  return h + '</section></div>';
}
function viewSignUp() {
  const A = window.RockAuth; if (!A) return "";
  const s = A.state(), e = S.suErr || {};
  let h = '<div class="grid"><section class="panel"><h1>' + esc(L("إنشاء حساب", "Create an account")) + '</h1>' +
    '<p class="small">' + esc(L("الحساب لعيّناتك ودفترك على هذا الجهاز، ويتزامن مع هذا الحساب فقط. التصوير والتعريف يعملان بلا حساب.",
      "The account is for your samples and notebook on this device, and they stay on this device for now. Capture and identification work without an account.")) + '</p>' +
    authField("suFirst", L("الاسم الأول", "First name"), "text", S.su.first, e.first, "given-name") +
    authField("suLast", L("الاسم الأخير", "Last name"), "text", S.su.last, e.last, "family-name") +
    authField("suEmail", L("البريد الإلكتروني", "Email"), "email", S.su.email, e.email, "email") +
    authField("suPass", L("كلمة المرور", "Password"), "password", SUP.p1, e.pass, "new-password", 'oninput="SUP.p1=this.value"') +
    authField("suPass2", L("تأكيد كلمة المرور", "Confirm password"), "password", SUP.p2, e.pass2, "new-password", 'oninput="SUP.p2=this.value"');
  if (s.err) h += '<p class="small" style="color:var(--warn);margin-top:10px">' + esc(authMsg(s.err)) + '</p>';
  h += '<div class="row" style="margin-top:16px"><button class="btn" onclick="App.authUp()">' + esc(L("إنشاء الحساب", "Create the account")) + '</button></div>' +
    '<p class="small" style="margin-top:16px">' + esc(L("لديك حساب؟", "Already have an account?")) + ' ' +
    '<button class="btn ghost sm" onclick="App.go(\'signin\')">' + esc(L("تسجيل الدخول", "Sign in")) + '</button></p>';
  return h + '</section></div>';
}
var SRP = { p1: "", p2: "" };   // reset passwords, memory only like SUP
S.resetErr = {};
function passErr(p1) {
  if (p1.length < 6) return "f_p_len";
  if (!/[a-z]/.test(p1)) return "f_p_low";
  if (!/[A-Z]/.test(p1)) return "f_p_up";
  if (!/[0-9]/.test(p1)) return "f_p_num";
  return "";
}
function viewReset() {
  const A = window.RockAuth; if (!A) return "";
  const s = A.state(), e = S.resetErr || {};
  let h = '<div class="grid"><section class="panel"><h1>' + esc(L("تعيين كلمة مرور جديدة", "Set a new password")) + '</h1>';
  if (!s.recovery) {
    /* a direct visit, a refreshed page (tokens are memory-only), or an expired link:
       say so plainly and offer the way back, never a form that cannot work */
    h += '<p class="small">' + esc(authMsg(s.err === "reset_invalid" ? "reset_invalid" : "reset_expired")) + '</p>' +
      '<div class="row" style="margin-top:14px"><button class="btn" onclick="App.go(\'signin\')">' +
      esc(L("إلى تسجيل الدخول", "Go to sign in")) + '</button></div></section></div>';
    return h;
  }
  h += '<p class="small">' + esc(L("اختر كلمة مرور جديدة لحسابك. ستظل مسجّلًا للدخول على هذا الجهاز بعد التغيير.",
      "Choose a new password for your account. You will stay signed in on this device afterwards.")) + '</p>' +
    authField("rsPass", L("كلمة المرور الجديدة", "New password"), "password", SRP.p1, e.pass, "new-password", 'oninput="SRP.p1=this.value"') +
    authField("rsPass2", L("تأكيد كلمة المرور", "Confirm password"), "password", SRP.p2, e.pass2, "new-password", 'oninput="SRP.p2=this.value"');
  if (s.err) h += '<p class="small" role="alert" style="color:var(--warn);margin-top:10px">' + esc(authMsg(s.err)) + '</p>';
  h += '<div class="row" style="margin-top:16px"><button class="btn" onclick="App.authReset()"' + (s.busy ? " disabled" : "") + '>' +
    esc(L("تغيير كلمة المرور", "Change password")) + '</button></div></section></div>';
  return h;
}
function profRow(r, label, sub, opts) {
  const o = opts || {};
  return '<button class="item' + (o.off ? " off" : "") + '" onclick="App.go(\'' + r + '\')"><span style="flex:1"><b>' + esc(label) + '</b>' +
    (o.tag ? ' <span class="small" style="color:var(--warn);font-weight:400">' + esc(o.tag) + '</span>' : '') +
    (sub ? '<br><span class="small">' + esc(sub) + '</span>' : '') + '</span><span class="chev">' + ICO.chev + '</span></button>';
}
function profGroup(key, title, sub, body) {
  const on = S.profOpen === key;
  return '<div class="pgroup">' +
    '<button class="item" aria-expanded="' + on + '" onclick="App.profToggle(\'' + key + '\')"><span style="flex:1"><b>' + esc(title) + '</b>' +
    (sub ? '<br><span class="small">' + esc(sub) + '</span>' : '') + '</span>' +
    '<span class="chev"' + (on ? ' style="transform:rotate(90deg)"' : '') + '>' + ICO.chev + '</span></button>' +
    (on ? '<div class="pbody">' + body + '</div>' : '') + '</div>';
}
function accountBlock() {
  const A = window.RockAuth; if (!A) return "";
  const s = A.state(), u = s.user;
  const first = (u && u.first) ? u.first : "";
  let h = '<section class="panel"><h1>' + esc(first ? L("أهلًا، " + first, "Hello, " + first) : L("ملفي الشخصي", "Profile")) + '</h1>';
  if (u) {
    const local = String(u.email || "").split("@")[0];
    h += '<button class="small emailbtn" onclick="App.toggleEmail()" aria-expanded="' + (S.emailFull === true) + '" title="' + esc(u.email) + '">' +
      esc(S.emailFull === true ? u.email : local) + '</button>' +
      '<button class="btn ghost sm" onclick="App.authOut()">' + esc(L("تسجيل الخروج", "Sign out")) + '</button>';
  } else {
    h += '<p class="small" style="margin:0">' + esc(L("هذا الجزء يحتاج حسابًا.", "This part needs an account.")) + '</p>';
  }
  if (S.flash) h += '<p class="small" style="color:var(--bad);margin-top:10px">' + esc(S.flash) + '</p>';
  if (s.notice === "signed_out") h += '<p class="small" style="margin-top:10px">' + esc(authMsg("signed_out")) + '</p>';
  return h + '</section>';
}

function viewProfile() {
  const tests = S.specimens.reduce((n, sp) => n + ATTRS.filter(a => recorded(sp.tests, a) != null).length + (sp.tests && sp.tests.sg != null ? 1 : 0), 0);
  const last = S.specimens[0];
  const when = last && last.date ? new Date(String(last.date).replace(" ", "T")) : null;
  const day = when && !isNaN(when) ? when.toLocaleDateString(ar() ? "ar-EG" : "en-GB", { day: "numeric", month: "short" }) : "";
  const stat = (n, label) => '<div class="stat"><b>' + esc(String(n)) + '</b><span>' + esc(label) + '</span></div>';
  const prow = (route, title, sub) => '<button class="drow" onclick="App.go(\'' + route + '\')">' +
    '<span class="tmain"><b>' + esc(title) + '</b>' + (sub ? '<span class="tsub">' + esc(sub) + '</span>' : '') + '</span>' +
    '<span class="chev">' + ICO.chev + '</span></button>';
  let h = '<div class="grid">' + accountBlock();
  h += '<section class="panel"><p class="small">' + esc(L("بياناتك على هذا الجهاز", "Your data on this device")) + '</p>' +
    '<div class="stats">' + stat(S.specimens.length, L("عيناتك", "Your specimens")) + stat(tests, L("اختبارات مسجّلة", "Recorded tests")) + '</div>' +
    '<p class="small">' + esc(t("nb_count", { n: S.specimens.length })) + '</p>' +
    (last ? '<p class="small">' + esc(L("آخر حفظ", "Last saved")) + ': <bdi><b>' + esc(last.result || t("no_result")) + '</b></bdi>' + (day ? ' · <bdi>' + esc(day) + '</bdi>' : '') + '</p>' : '') +
    '</section>';
  h += '<section class="panel">' + prow("notebook", t("nav_notebook"), t("nb_count", { n: S.specimens.length })) +
    prow("settings", t("nav_settings"), L("اللغة والمظهر والمفتاح", "Language, theme, key")) +
    prow("about", t("about_title"), L("الإصدار والمصادر", "Version and sources") + " · " + BUILD) + '</section>';
  h += '<section class="panel"><div class="row"><button class="btn sm" onclick="App.exportCSV()">' + esc(t("nb_export_csv")) + '</button>' +
    '<button class="btn ghost sm" onclick="App.exportJSON()">' + esc(t("nb_export_json")) + '</button></div>' +
    '<p class="small">' + esc(L("المقارنة تجري على جهازك وحده؛ ومع مفتاح جوجل في الإعدادات تُرسل الصورة إلى جوجل أيضًا. تقدير من صورة، لا نتيجة معمل.",
      "Compared on your device only; with your own Gemini key in Settings the photo is also sent to Google. An estimate from a photo, not a lab result.")) + '</p>' +
    '<p class="small">' + esc(L("يعمل بلا إنترنت وبلا مفتاح: مقارنة بصرية بصور المكتبة المخزّنة على الجهاز.",
      "Works with no internet and no key: a visual comparison against the library photos stored on the device.")) + '</p></section>';
  return h + '</div>';
}

function routeView() {
  switch (S.route) {
    case "result": return viewResult();
    case "rock": return viewRock();
    case "settings": return viewSettings();
    case "capture": return viewCapture();
    /* Colour regions is an action on a photo, not a destination: with no photo there is no screen */
    case "regions": if (!S.shot || !S.regions) return viewCapture(); return viewRegions();
    case "identify": return viewIdentify();
    case "describe": return viewDescribe();
    case "chat": return viewChat();
    /* only library hands off to the static site. Tree used to be swept along with it, which made
       the in-app tree unreachable: the router matched this case before the tree case below. */
    case "library": setTimeout(function () { location.replace(S.lang === "en" ? "../enc/en/" : "../enc/"); }, 0); return "";
    case "enc": return viewLibrary();
    case "more": setTimeout(function () { if (!S.menu) { S.menu = true; render(); } }, 0); return viewHome();
    case "rocks": return viewRocks();
    case "tree": return viewTree();
    case "map": return viewMap();
    case "kit": return viewKit();
    case "guided": return viewGuided();
    case "notebook": return viewNotebook();
    case "about": return viewAbout();
    case "save": return viewSave();
    case "mylib": return viewMyLib();
    case "profile": return viewProfile();
    case "search": case "compare": case "learn": case "workspace": case "privacy":
    case "tools": case "fieldtests": case "correct": case "start": case "help":
    case "smartcapture": case "labels": case "classroom": case "modes":
      return window.LithosFeatures ? LithosFeatures.view(S.route) : viewHome();
    case "signin": return viewSignIn();
    case "signup": return viewSignUp();
    case "reset": return viewReset();
    default: return viewHome();
  }
}


/* ---------- transient name card ---------- */
let nmTimer = null;
let NAMERE = null;
function nameRe() {
  if (NAMERE) return NAMERE;
  const list = [];
  for (const m of MIN) { if (m.ar) list.push([m.ar.trim(), "m", m.id]); if (m.en) list.push([m.en.trim(), "m", m.id]); }
  for (const r of ROCKS) { if (r.ar) list.push([r.ar.trim(), "r", r.id]); if (r.en) list.push([r.en.trim(), "r", r.id]); }
  list.sort((x, y) => y[0].length - x[0].length);
  const map = new Map();
  for (const it of list) if (it[0].length >= 3 && !map.has(it[0])) map.set(it[0], it);
  const alt = Array.from(map.keys()).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  NAMERE = { re: new RegExp("(?<![\\p{L}\\p{M}])((?:ال)?" + alt + ")(?![\\p{L}\\p{M}])", "gu"), map: map };
  return NAMERE;
}
/* A name is tappable only where it is written as plain text with no thumbnail beside it. Row names in the
   library and the tree already carry that type's photo, so they stay plain text and keep their row action;
   the card is for names inside prose, where there is nothing else to tap. */
function markNames() {
  const root = document.getElementById("app");
  if (!root) return;
  const { re, map } = nameRe();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  while (walker.nextNode()) {
    const n = walker.currentNode, txt = n.nodeValue || "";
    if (!txt.trim() || txt.length > 600) continue;
    const p = n.parentElement;
    if (!p) continue;
    if (p.closest("button,a,label,summary,.item,.chip,.nmtap,input,textarea,select,option,script,style,#nmcard")) continue;
    nodes.push(n);
  }
  for (const n of nodes) {
    const txt = n.nodeValue;
    re.lastIndex = 0;
    let m, last = 0, frag = null;
    while ((m = re.exec(txt))) {
      const key = m[0].indexOf("ال") === 0 ? m[0].slice(2) : m[0];
      const hit = map.get(key) || map.get(m[0]);
      if (!hit) continue;
      if (!frag) frag = document.createDocumentFragment();
      if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
      const sp = document.createElement("span");
      sp.className = "nmtap"; sp.dataset.kind = hit[1]; sp.dataset.id = hit[2]; sp.textContent = m[0];
      frag.appendChild(sp);
      last = m.index + m[0].length;
    }
    if (!frag) continue;
    if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
    n.parentNode.replaceChild(frag, n);
  }
}
function showNameCard(kind, id, anchor) {
  const it = kind === "m" ? MIN.find(z => z.id === id) : ROCKS_ALL.find(z => z.id === id);
  if (!it) return;
  let c = document.getElementById("nmcard");
  if (!c) { c = document.createElement("div"); c.id = "nmcard"; document.body.appendChild(c); }
  const ph = (kind === "m" ? PHOTOS : RPHOTOS)[id] || "";
  const sub = kind === "m" ? (it.formula || "") : lab("cls", it.cls);
  c.innerHTML = '<div class="ph">' + (ph ? '<img src="' + ph + '" alt="">' : '') + '</div>' +
    '<div class="tx"><b>' + esc(nm(it)) + '</b><i>' + esc(ar() ? (it.en || "") : (it.ar || "")) + '</i>' +
    (sub ? '<i class="fm">' + esc(sub) + '</i>' : '') + '</div>';
  c.classList.remove("on");
  void c.offsetWidth;
  const r = anchor.getBoundingClientRect();
  const HH = 158, vh = document.documentElement.clientHeight || window.innerHeight;
  let top = r.top - HH - 10;
  if (top < 74) top = Math.min(vh - HH - 150, r.bottom + 10);
  c.style.top = Math.max(70, top) + "px";
  c.classList.add("on");
  clearTimeout(nmTimer);
  nmTimer = setTimeout(function () { c.classList.remove("on"); }, 2200);
}
document.addEventListener("click", function (ev) {
  const t = ev.target && ev.target.closest ? ev.target.closest(".nmtap") : null;
  if (!t) return;
  ev.preventDefault(); ev.stopPropagation();
  showNameCard(t.dataset.kind, t.dataset.id, t);
}, true);

/* ---------- shell ---------- */
const NAV = [["identify", "nav_identify"], ["library", "nav_library"], ["rocks", "nav_rocks"],
  ["map", "nav_map"], ["kit", "home_kit"], ["guided", "home_guided"],
  ["notebook", "nav_notebook"], ["settings", "nav_settings"]];

const ICO = {
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"></circle><path d="M4.8 20c.9-3.6 3.8-5.6 7.2-5.6s6.3 2 7.2 5.6"></path></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.7 4.6L18 9.3l-4.3 1.7L12 15.6l-1.7-4.6L6 9.3l4.3-1.7z"></path><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"></path></svg>',
  cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z"></path><circle cx="12" cy="13.2" r="3.4"></circle></svg>',
  tree: '<svg viewBox="0 0 24 24"><rect x="9.5" y="3" width="5" height="4" rx="1.2"></rect><rect x="3" y="16" width="5" height="4" rx="1.2"></rect><rect x="16" y="16" width="5" height="4" rx="1.2"></rect><path d="M12 7v4M12 11H5.5v5M12 11h6.5v5"></path></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.6"></rect><rect x="13" y="4" width="7" height="7" rx="1.6"></rect><rect x="4" y="13" width="7" height="7" rx="1.6"></rect><rect x="13" y="13" width="7" height="7" rx="1.6"></rect></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"></path></svg>',
  more: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="4"></rect><circle cx="8.5" cy="12" r="1"></circle><circle cx="12" cy="12" r="1"></circle><circle cx="15.5" cy="12" r="1"></circle></svg>',
  gal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="3"></rect><circle cx="9" cy="10" r="1.6"></circle><path d="M4.5 17l4.6-4.4 3.4 3.2 2.6-2.4 4.4 4"></path></svg>',
  pal: '<svg viewBox="0 0 24 24"><path d="M12 3.5a8.5 8.5 0 100 17c1.4 0 2-.9 2-1.9 0-1.5-1.4-1.8-1.4-3 0-1 .8-1.7 1.9-1.7h1.7c2.3 0 3.8-1.5 3.8-3.6C20 6.1 16.4 3.5 12 3.5z"></path><circle cx="8.4" cy="9.6" r="1"></circle><circle cx="12" cy="7.8" r="1"></circle><circle cx="15.6" cy="9.4" r="1"></circle></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7"></path><path d="M6 9.5V20h12V9.5"></path><path d="M10 20v-5h4v5"></path></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M5 4h13v16H5z"></path><path d="M5 4v16M9 8h6M9 12h6"></path></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2"></circle><path d="M3.5 19c.7-3 2.8-4.6 5.5-4.6s4.8 1.6 5.5 4.6"></path><circle cx="17" cy="9.5" r="2.6"></circle><path d="M16.5 14.6c2 .3 3.4 1.7 4 4.4"></path></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v8l-8 4-8-4z"></path><path d="M4 8l8 4 8-4M12 12v8"></path></svg>',
  rot: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 10-2.6 5.9"></path><path d="M20 5.5V12h-6.3"></path></svg>'
};
const TITLES = { result: "result_title", capture: "home_capture", enc: "nav_library", rocks: "nav_rocks", identify: "nav_identify",
  mylib: "nav_mylib", guided: "home_guided", kit: "home_kit", map: "nav_map", notebook: "nav_notebook",
  profile: "nav_profile", settings: "nav_settings", about: "about_title", regions: "region_title", describe: "desc_bar", chat: "chat_title",
  tree: "nav_tree", rock: "result_title" };
/* one label per route, shared by document.title (and documented in docs/integrated-navigation.md) */
const ROUTE_LABELS = {
  search: ["بحث شامل", "Universal search"], compare: ["مقارنة نوعين", "Compare two types"],
  learn: ["تعلّم واختبر نفسك", "Learn & quiz"], workspace: ["مساحة النقاش", "Discussion workspace"],
  privacy: ["الخصوصية وبياناتي", "Privacy & my data"], tools: ["أدوات الحقل", "Field tools"],
  fieldtests: ["اختبارات ميدانية", "Field tests"], correct: ["تصحيح النتيجة", "Correct a result"],
  start: ["جولة تعريفية", "Getting started"], help: ["مساعدة", "Help"],
  signin: ["تسجيل الدخول", "Sign in"], signup: ["إنشاء حساب", "Create account"],
  reset: ["تعيين كلمة مرور جديدة", "Set a new password"], save: ["حفظ عينة", "Save sample"],
  smartcapture: ["تصوير ذكي موجّه", "Guided smart capture"], labels: ["ملصقات QR للعينات", "QR specimen labels"],
  classroom: ["الفصل الدراسي والمهام", "Classroom and assignments"], modes: ["أوضاع متخصصة وحزم مناطق", "Specialist modes and region packs"]
};
function routeTitle() {
  if (S.route === "home") return L("Lithos: تعريف الصخور والمعادن", "Lithos: Rock Identifier");
  const label = ROUTE_LABELS[S.route] ? L(ROUTE_LABELS[S.route][0], ROUTE_LABELS[S.route][1])
    : (TITLES[S.route] ? t(TITLES[S.route]) : "");
  return label ? label + " · Lithos" : "Lithos";
}
function screenTitle() {
  // the bar carries the app name; every screen carries its own heading, so nothing is said twice
  return t("app");
}
function tabbarHTML() {
  const items = [["home", "home", L("الرئيسية", "Home")], ["enc", "book", L("الموسوعة", "Encyclopedia")],
    ["capture", "cam", L("عرّف", "Identify")], ["workspace", "users", L("المساحة", "Workspace")],
    ["mylib", "box", L("عيناتي", "My samples")]];
  const cur = activeTab();
  let h = '<nav class="tabs" aria-label="' + esc(L("التنقل الرئيسي", "Main navigation")) + '">';
  for (const it of items) {
    const fab = it[0] === "capture";
    h += '<button data-route="' + it[0] + '"' + (fab ? ' class="fabwrap"' : '') +
      (cur === it[0] ? ' aria-current="page"' : '') + ' onclick="App.tab(\'' + it[0] + '\')">' +
      (fab ? '<span class="fab">' + ICO[it[1]] + '</span>' : ICO[it[1]]) +
      '<span class="tablbl">' + esc(it[2]) + '</span></button>';
  }
  return h + '</nav>';
}
function topNavHTML() { return ""; } /* one navigation: the five-item bar serves phone and desktop */
function shell() {
  return '<header class="top">' +
    '<button id="backbtn" class="iconbtn back" onclick="App.back()" aria-label="' + esc(L("رجوع", "Back")) + '">' + ICO.chev + '</button>' +
    '<img class="hdmark" src="icon-192.png" alt="" width="30" height="30">' +
    '<p class="title"><button id="brand" class="brandlink" onclick="App.go(\'home\')">' + esc(screenTitle()) + '</button></p><span class="spacer"></span>' +
    '<button id="searchbtn" class="iconbtn" onclick="App.go(\'search\')" aria-label="' + esc(L("بحث شامل", "Universal search")) + '">' + ICO.search + '</button>' +
    '<div class="langsw" role="group" aria-label="' + esc(L("اللغة", "Language")) + '">' +'<button type="button" id="langAr" class="' + (ar() ? "on" : "") + '" aria-pressed="' + ar() + '" onclick="App.lang(\'ar\')">AR</button>' +'<button type="button" id="langEn" class="' + (ar() ? "" : "on") + '" aria-pressed="' + (!ar()) + '" onclick="App.lang(\'en\')">EN</button></div>' +
    '<button id="askbtn" class="iconbtn" onclick="App.chat()" aria-label="' + esc(L("المساعد الذكي", "AI assistant")) + '">' +
      '<svg viewBox="0 0 24 24">' +
        '<path class="bub" d="M20.5 12.2c0 4-3.8 7.2-8.5 7.2-1 0-2-.15-2.9-.42L4.5 20.5l1.1-3.3C4.3 15.8 3.5 14.1 3.5 12.2c0-4 3.8-7.2 8.5-7.2s8.5 3.2 8.5 7.2z"></path>' +
        '</svg><span class="ailbl">' + esc(L("المساعد الذكي", "AI assistant")) + '</span>' +
    '</button>' +
    '<button id="morebtn" class="iconbtn" onclick="App.menu(true)" aria-label="' + esc(L("المزيد", "More")) + '">' + ICO.more + '</button>' +
    '<button id="accbtn" class="iconbtn accbtn" data-on="' + (window.RockAuth && window.RockAuth.user() ? "1" : "0") + '" onclick="App.go(window.RockAuth && window.RockAuth.user() ? \'profile\' : \'signin\')" aria-label="' + esc(window.RockAuth && window.RockAuth.user() ? L("الحساب", "Account") : L("تسجيل الدخول", "Sign in")) + '">' +
      ICO.user + '</button>' +


    '</header>' +
    (window.LBG ? window.LBG.mount() : '') +
    '<div class="shell"><main id="app"></main></div>' +
    '<button id="totop" onclick="App.top()" aria-label="' + esc(L("لأول الصفحة", "Back to top")) + '">' +
      '<svg viewBox="0 0 24 24"><path d="M12 19V6"></path><path d="M6 12l6-6 6 6"></path></svg></button>' +
    tabbarHTML();
}

function menuHTML() {
  let h = '<div class="drawer" onclick="App.menu(false)"><nav class="drawerpanel" onclick="event.stopPropagation()">';
  h += '<div class="drawerhead"><button class="drawerbrand" onclick="App.go(\'home\')"><img src="icon-192.png" alt="" width="26" height="26">' + esc(t("app")) + '</button><button class="iconbtn dclose" onclick="App.menu(false)" aria-label="' + esc(L("إغلاق", "Close")) + '">✕</button></div>';
  /* the account first: it is what the notebook and the saved samples hang on */
  const du = (window.RockAuth && RockAuth.user()) || null;
  h += '<button class="draweritem" onclick="App.go(\'' + (du ? 'profile' : 'signin') + '\')">' +
    esc(du ? L("حسابي", "My account") : L("تسجيل الدخول", "Sign in")) +
    (du && du.email ? '<span class="small" style="display:block;opacity:.72;font-weight:500">' + esc(du.email) + '</span>' : '') + '</button>';
  const GROUPS = [
    [L("تعلّم واكتشف", "Learn & discover"), [["learn", null], ["classroom", null], ["guided", "home_guided"], ["tree", "nav_tree"], ["map", "nav_map"]]],
    [L("أدوات واختبارات", "Tools & tests"), [["smartcapture", null], ["identify", "nav_identify"], ["compare", null], ["fieldtests", null], ["tools", null], ["kit", "home_kit"], ["labels", null], ["modes", null], ["rocks", "nav_rocks"]]],
    [L("حسابي وبياناتي", "Account & data"), [["notebook", "nav_notebook"], ["privacy", null]]],
    [L("إعدادات ومساعدة", "Settings & help"), [["settings", "nav_settings"], ["help", null], ["about", "about_title"]]]
  ];
  for (const g of GROUPS) {
    h += '<p class="psub dgroup">' + esc(g[0]) + '</p>';
    const FEAT_LABELS = { compare: ["مقارنة نوعين", "Compare two types"], fieldtests: ["اختبارات ميدانية", "Field tests"],
      tools: ["أدوات الحقل", "Field tools"], learn: ["تعلّم واختبر نفسك", "Learn & quiz"],
      search: ["بحث شامل", "Universal search"], workspace: ["مساحة النقاش", "Discussion workspace"], privacy: ["الخصوصية وبياناتي", "Privacy & my data"],
      smartcapture: ["تصوير ذكي موجّه", "Guided smart capture"], labels: ["ملصقات QR للعينات", "QR specimen labels"],
      classroom: ["الفصل الدراسي والمهام", "Classroom & assignments"],
      modes: ["أحافير وأحجار كريمة وشرائح", "Fossils, gems & thin sections"],
      help: ["مساعدة وجولة تعريفية", "Help & tour"] };
    for (const n of g[1]) h += '<button class="draweritem' + (S.route === n[0] ? " on" : "") + '" onclick="App.go(\'' + n[0] + '\')">' +
      esc(n[1] ? t(n[1]) : L(FEAT_LABELS[n[0]][0], FEAT_LABELS[n[0]][1])) + '</button>';
  }
  h += '</nav></div>';
  return h;
}

/* the tab the page belongs to: the auth screens are reached from Profile, so Profile stays marked there and no
   tab is ever marked for a page the user is not on */
function activeTab() {
  const r = S.route;
  if (["capture","regions","result","rock","smartcapture","describe","identify","correct"].includes(r)) return "capture";
  if (["enc","library","rocks","tree","map"].includes(r)) return "enc";
  if (["workspace","classroom"].includes(r)) return "workspace";
  if (["mylib","notebook","save","labels"].includes(r)) return "mylib";
  if (r === "home" || r === "start") return "home";
  return r;
}
const TAB_LABELS = { home: ["الرئيسية", "Home"], capture: ["عرّف", "Identify"], enc: ["الموسوعة", "Encyclopedia"], workspace: ["المساحة", "Workspace"], mylib: ["عيناتي", "My samples"] };
/* the bar's real height, measured: a list's last row must clear it on every device, not only the one it was
   tuned on, and a phone with a tall gesture area makes the guess wrong */
function measureChrome() {
  const tb = document.querySelector("nav.tabs");
  if (tb) document.documentElement.style.setProperty("--tabs-h", Math.round(tb.getBoundingClientRect().height) + "px");
}
/* the home screen is one screen: if the user's font setting makes the card taller than the space between
   the top bar and the tab bar, the card scales down to fit instead of pushing the rows under the bar */
function fitHomeScreen() {
  const hero = document.querySelector("main#app .hero");
  if (!hero) return;
  hero.style.transform = ""; hero.style.transformOrigin = "";
  const main = document.querySelector("main#app");
  if (!main) return;
  const cs = getComputedStyle(main);
  const avail = main.clientHeight - parseFloat(cs.paddingTop || 0) - parseFloat(cs.paddingBottom || 0);
  const need = hero.scrollHeight;
  if (!avail || !need || need <= avail + 1) return;
  const k = Math.max(0.72, avail / need);
  hero.style.transformOrigin = "center center";
  hero.style.transform = "scale(" + k.toFixed(4) + ")";
}
addEventListener("resize", measureChrome);
addEventListener("resize", fitHomeScreen);
function syncChrome() {
  measureChrome();
  const brand = document.getElementById("brand");
  if (brand) brand.textContent = screenTitle();
  const cs = document.getElementById("chatscroll");
  if (cs) requestAnimationFrame(function(){
    if (window.__chatStick) cs.scrollTop = cs.scrollHeight;
    else if (window.__chatPos != null) cs.scrollTop = window.__chatPos;
  });
  requestAnimationFrame(fitHomeScreen);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHomeScreen);
  const acc = document.getElementById("accbtn");
  if (acc) acc.setAttribute("data-on", (window.RockAuth && window.RockAuth.user()) ? "1" : "0");
  document.querySelectorAll("nav.tabs button, nav.topnav button").forEach(function (b) {
    const l = TAB_LABELS[b.dataset.route];
    if (l) { const s = b.querySelector(".tablbl"); if (s) s.textContent = L(l[0], l[1]); }
    if (b.dataset.route === activeTab()) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  /* the top-bar assistant carries a visible label on phones: it has to follow a language switch like the rest */
  const ail = document.querySelector("#askbtn .ailbl");
  if (ail) ail.textContent = L("\u0627\u0644\u0645\u0633\u0627\u0639\u062f \u0627\u0644\u0630\u0643\u064a", "AI assistant");
  const abtn = document.getElementById("askbtn");
  if (abtn) abtn.setAttribute("aria-label", L("\u0627\u0644\u0645\u0633\u0627\u0639\u062f \u0627\u0644\u0630\u0643\u064a", "AI assistant"));
  const acb = document.getElementById("accbtn");
  if (acb) acb.setAttribute("aria-label", (window.RockAuth && window.RockAuth.user()) ? L("\u0627\u0644\u062d\u0633\u0627\u0628", "Account") : L("\u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u062e\u0648\u0644", "Sign in"));
  const a1 = document.getElementById("langAr"), a2 = document.getElementById("langEn");
  if (a1) { a1.setAttribute("aria-pressed", String(ar())); a1.classList.toggle("on", ar()); }
  if (a2) { a2.setAttribute("aria-pressed", String(!ar())); a2.classList.toggle("on", !ar()); }
  document.querySelectorAll("nav.tabs button, nav.topnav button").forEach(b => {
    if (b.dataset.key) { const s = b.querySelector(".tablbl"); if (s) s.textContent = t(b.dataset.key); }
    if (b.dataset.route === activeTab()) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
}

/* every screen: exactly one h1, no skipped levels, whatever the view emitted */
function normalizeHeadings(html) {
  let prev = 0, seen = false;
  return String(html).replace(/<h([1-6])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g, function (m, lvl, attrs, inner) {
    let n = Number(lvl);
    if (!seen) { n = 1; seen = true; }
    else if (n === 1) n = 2;
    if (n > prev + 1) n = prev + 1;
    prev = n;
    return "<h" + n + (attrs || "") + ">" + inner + "</h" + n + ">";
  });
}
let lastRoute = null;
function render(top) {
  const act = document.activeElement;
  const focusId = act && act.id ? act.id : null;
  const pos = focusId && act.selectionStart != null ? act.selectionStart : null;
  document.documentElement.lang = S.lang;
  try { document.title = routeTitle(); } catch (e) {}
  document.documentElement.setAttribute("data-build", BUILD);
  /* the page reads in the language being shown: English starts on the left, Arabic on the right, and
     the chevrons and drawers follow the same edge as the words */
  document.documentElement.dir = ar() ? "rtl" : "ltr";
  document.documentElement.setAttribute("data-theme", curTheme());
  const __cs = document.getElementById("chatscroll");
  if (__cs) { window.__chatPos = __cs.scrollTop;
    window.__chatStick = __cs.scrollHeight - __cs.scrollTop - __cs.clientHeight < 160; }
  document.getElementById("app").innerHTML = normalizeHeadings(view());
  document.body.dataset.route = S.route;
  if (window.__navReset) window.__navReset();
  document.body.dataset.menu = S.menu ? "1" : "0";
  try { markNames(); } catch (e) { /* older engines without lookbehind: names stay plain text */ }
  syncChrome();
  if (focusId) {
    const n = document.getElementById(focusId);
    if (n) { n.focus(); if (pos != null && n.setSelectionRange) { try { n.setSelectionRange(pos, pos); } catch (e) {} } }
  }
  if (S.route === "regions") setTimeout(drawOverlay, 0);
  // leaving the assistant ends a guest conversation: it was never written anywhere, and it
  // should not survive the screen it lived on
  if (lastRoute === "chat" && S.route !== "chat" && !signedIn()) {
    S.chat = { msgs: [], ctx: null, busy: false, err: "" };
  }
  if (top || S.route !== lastRoute) window.scrollTo(0, 0);
  lastRoute = S.route;
}

function authDo(which) {
  const A = window.RockAuth; if (!A) return;
  if (A.state().busy) return;
  S.flash = ""; S.rec = "";
  const val = id => ((document.getElementById(id) || {}).value || "");
  if (which === "up") {
    const first = val("suFirst").trim(), last = val("suLast").trim(), email = val("suEmail").trim();
    /* the field is the truth; the mirror covers a redraw that happened between typing and submit */
    const p1 = val("suPass") || SUP.p1, p2 = val("suPass2") || SUP.p2;
    SUP.p1 = p1; SUP.p2 = p2;
    S.su = { first: first, last: last, email: email };
    const e = {};
    if (!first) e.first = "f_first";
    if (!last) e.last = "f_last";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) e.email = "f_email";
    /* the server wants six characters or more with a lower-case letter, an upper-case letter and a
       digit. Length alone was the client's rule, which is why a six-letter password passed here and
       came back rejected from the server. Each condition is named on its own. */
    if (p1.length < 6) e.pass = "f_p_len";
    else if (!/[a-z]/.test(p1)) e.pass = "f_p_low";
    else if (!/[A-Z]/.test(p1)) e.pass = "f_p_up";
    else if (!/[0-9]/.test(p1)) e.pass = "f_p_num";
    if (p1 !== p2) e.pass2 = "f_match";
    S.suErr = e;
    if (Object.keys(e).length) { render(); return; }   // nothing leaves the device until every field passes
    A.signUp(email, p1, first, last).then(function (st) {
      if (st.user) { S.suErr = {}; S.su = { first: "", last: "", email: "" }; SUP = { p1: "", p2: "" }; const rt = S.returnTo; S.returnTo = null; navTo(rt || "profile", { replace: true }); }
      else render();
    });
    return;
  }
  const email = val("inEmail").trim(), pass = val("inPass");
  S.inEmail = email;
  const e = {};
  if (!email) e.email = "f_inemail";
  if (!pass) e.pass = "f_inpass";
  S.inErr = e;
  if (Object.keys(e).length) { render(); return; }
  A.signIn(email, pass).then(function (st) {
    if (st.user) { S.inErr = {}; S.inEmail = ""; const rt = S.returnTo; S.returnTo = null; navTo(rt || "profile", { replace: true }); }
    else render();
  });
}


/* ---------- navigation: one true route stack for the whole product ----------
   Every screen is a history entry {route, params, scroll} with a deep-link hash:
     #/home  #/capture  #/enc/quartz  #/rocks/granite  #/search?q=granite
     #/chat  #/notebook  #/workspace  #/settings  #/help  #/continue
   Legacy "#route" hashes still parse. Back (header arrow or phone button) walks the
   stack, restoring params and scroll; forward works too. A non-home deep link is
   seeded over home, so back never dead-ends out of the app. Overlays (drawer menu,
   profile groups) are entries too: back closes them first, and navigating from the
   drawer replaces the overlay entry instead of stacking above it.
   Transient screens (result/rock/regions/save) need in-memory photo state: a cold
   deep link to one lands on capture with an explanation, never a broken screen.
   The last meaningful route is kept in lithos.nav.v1 for continue-where-you-left-off
   (#/continue, and S.continueRoute for the home continue card). */
const ROUTES = ["home", "capture", "identify", "enc", "rocks", "tree", "guided", "kit", "regions", "map",
  "mylib", "notebook", "settings", "about", "profile", "signin", "signup", "reset", "result", "rock",
  "save", "describe", "chat", "search", "compare", "learn", "workspace", "privacy", "tools",
  "fieldtests", "correct", "start", "help", "smartcapture", "labels", "classroom", "modes"];
const NAV_TRANSIENT = { result: 1, rock: 1, regions: 1, save: 1 };
const NAV_GUARDED = {}; // samples/notebook are device-local: no sign-in wall (account stays optional)
const NAV_KEY = "lithos.nav.v1";
let navStack = [], navIndex = -1, navSuppress = false;

function navParams(route) {
  if (route === "enc") return { id: S.mineralId || "", q: S.search || "" };
  if (route === "rocks") return { id: S.rockId || "" };
  if (route === "search") return { q: S.uq || "" };
  if (route === "chat" && S.chat && S.chat.ctx) return { ctx: S.chat.ctx.kind + ":" + S.chat.ctx.id };
  if (route === "labels" && S.labelSel && S.labelSel.kind === "specimen") return { specimen: String(S.labelSel.id) };
  return {};
}
function navHash(entry) {
  let h = "#/" + entry.route;
  const p = entry.params || {};
  if (p.id) h += "/" + encodeURIComponent(p.id);
  const qs = [];
  if (p.q) qs.push("q=" + encodeURIComponent(p.q));
  if (p.ctx) qs.push("ctx=" + encodeURIComponent(p.ctx));
  if (p.specimen) qs.push("specimen=" + encodeURIComponent(p.specimen));
  if (qs.length) h += "?" + qs.join("&");
  return h;
}
function navParse(hash) {
  let h = String(hash || "").replace(/^#\/?/, "");
  if (!h) return null;
  let qm;
  if ((qm = /^specimen:(.+)$/.exec(h))) return { route: "labels", params: { specimen: decodeURIComponent(qm[1]) } };
  if ((qm = /^entry:([mr]):(.+)$/.exec(h))) return qm[1] === "r" ? { route: "rocks", params: { id: decodeURIComponent(qm[2]) } } : { route: "enc", params: { id: decodeURIComponent(qm[2]) } };
  if (/^workspace:.+$/.test(h)) return { route: "workspace", params: {} };
  const qi = h.indexOf("?");
  const query = qi >= 0 ? h.slice(qi + 1) : "";
  if (qi >= 0) h = h.slice(0, qi);
  const parts = h.split("/").filter(Boolean);
  let route = parts[0] || "";
  if (route === "library") route = "enc";       // one encyclopedia, one name (was: external redirect)
  if (route === "more") return { route: "home", params: {}, overlay: "menu" };
  if (route === "continue") return { route: "continue", params: {} };
  if (ROUTES.indexOf(route) < 0) return { route: null, params: {} };
  const params = {};
  if (parts[1]) { try { params.id = decodeURIComponent(parts[1]); } catch (e) { params.id = parts[1]; } }
  query.split("&").forEach(kv => {
    const i = kv.indexOf("="); if (i < 0) return;
    const k = kv.slice(0, i);
    if (k === "q" || k === "ctx" || k === "specimen") { try { params[k] = decodeURIComponent(kv.slice(i + 1)); } catch (e) {} }
  });
  return { route: route, params: params };
}
function navApplyParams(entry) {
  const p = entry.params || {};
  if (entry.route === "enc") {
    if (p.id && MIN.concat(D.tier2 || []).some(z => z.id === p.id)) S.mineralId = p.id;
    if (p.q != null) S.search = p.q;
  } else if (entry.route === "rocks") {
    if (p.id && ROCKS_ALL.some(z => z.id === p.id)) S.rockId = p.id;
  } else if (entry.route === "search") {
    if (p.q != null) S.uq = p.q;
  } else if (entry.route === "labels" && p.specimen) {
    S.labelSel = { kind: "specimen", id: p.specimen };
  } else if (entry.route === "chat" && p.ctx) {
    const bits = String(p.ctx).split(":");
    if (bits.length === 2) S.chat.ctx = { kind: bits[0] === "r" ? "r" : "m", id: bits[1] };
  }
}
function navSaveScroll() {
  const cur = navStack[navIndex];
  if (!cur) return;
  cur.scroll = window.scrollY || document.documentElement.scrollTop || 0;
  /* only the search text may have changed in place; ids belong to the entry that opened them */
  if (cur.route === "enc") cur.params = Object.assign({}, cur.params, { q: S.search || "" });
  if (cur.route === "search") cur.params = Object.assign({}, cur.params, { q: S.uq || "" });
  try { history.replaceState(Object.assign({ lithos: 1, idx: navIndex }, cur), "", navHash(cur)); } catch (e) {}
}
function navPersistContinue(entry) {
  if (!entry || entry.overlay || NAV_TRANSIENT[entry.route] ||
      entry.route === "home" || entry.route === "signin" || entry.route === "signup" || entry.route === "reset") return;
  try {
    localStorage.setItem(NAV_KEY, JSON.stringify({ route: entry.route, params: entry.params || {}, at: Date.now() }));
    S.continueRoute = entry.route;
  } catch (e) {}
}
function navReadContinue() {
  try {
    const o = JSON.parse(localStorage.getItem(NAV_KEY) || "null");
    if (o && ROUTES.indexOf(o.route) >= 0 && !NAV_TRANSIENT[o.route]) return o;
  } catch (e) {}
  return null;
}
function navGuarded(route) {
  return NAV_GUARDED[route] && window.RockAuth && !RockAuth.user();
}
function navTo(route, opts) {
  opts = opts || {};
  if (route === "library") route = "enc";
  if (route === "more") { navOverlay("menu"); return; }
  if (ROUTES.indexOf(route) < 0) route = "home";
  if (navGuarded(route)) {
    S.returnTo = route;
    S.inErr = {};
    return navTo("signin", { flash: L("عيّناتك ودفترك يحتاجان حسابًا. سجّل الدخول أو أنشئ حسابًا، والتصوير يعمل بلا حساب.",
      "Your samples and notebook need an account. Sign in or create one; capture works without an account.") });
  }
  const params = opts.params || navParams(route);
  const cur = navStack[navIndex];
  if (!opts.replace && cur && !cur.overlay && cur.route === route &&
      JSON.stringify(cur.params || {}) === JSON.stringify(params) && !S.menu) {
    if (opts.flash) { S.flash = opts.flash; render(true); }
    return;
  }
  navSaveScroll();
  const entry = { route: route, params: params, scroll: 0 };
  /* navigating from an overlay replaces it: back returns to the screen under the drawer */
  const replace = opts.replace || (cur && cur.overlay);
  if (replace && navIndex >= 0) {
    navStack[navIndex] = entry;
    try { history.replaceState(Object.assign({ lithos: 1, idx: navIndex }, entry), "", navHash(entry)); } catch (e) {}
  } else {
    navStack = navStack.slice(0, navIndex + 1);
    navStack.push(entry); navIndex++;
    try { history.pushState(Object.assign({ lithos: 1, idx: navIndex }, entry), "", navHash(entry)); } catch (e) {}
  }
  S.backRoute = cur ? cur.route : "home";
  S.route = route; S.menu = false; S.profOpen = null;
  S.flash = opts.flash || "";
  navApplyParams(entry);
  navPersistContinue(entry);
  if (!opts.noRender) render(true);
}
function navOverlay(kind, profKey) {
  const cur = navStack[navIndex];
  if (cur && cur.overlay === kind && (kind !== "prof" || cur.profKey === profKey)) return;
  if (cur && cur.overlay) {           // switching overlays replaces, never stacks two
    cur.overlay = kind; cur.profKey = profKey || null;
    try { history.replaceState(Object.assign({ lithos: 1, idx: navIndex }, cur), "", navHash(cur)); } catch (e) {}
  } else {
    navSaveScroll();
    const entry = { route: S.route, params: navParams(S.route), scroll: window.scrollY || 0, overlay: kind, profKey: profKey || null };
    navStack = navStack.slice(0, navIndex + 1);
    navStack.push(entry); navIndex++;
    try { history.pushState(Object.assign({ lithos: 1, idx: navIndex }, entry), "", navHash(entry)); } catch (e) {}
  }
  if (kind === "menu") S.menu = true;
  if (kind === "prof") S.profOpen = profKey;
  render();
}
function navCloseOverlay() {
  const cur = navStack[navIndex];
  S.menu = false; S.profOpen = null;
  if (cur && cur.overlay && navIndex > 0) {
    navSuppress = true;               // the UI already closed; just consume the entry
    history.back();
  }
  render();
}
function navApplyEntry(entry) {
  if (entry.overlay === "menu") { S.menu = true; S.profOpen = null; render(); return; }
  if (entry.overlay === "prof") { S.profOpen = entry.profKey; S.menu = false; render(); return; }
  if (navGuarded(entry.route)) {
    S.returnTo = entry.route;
    navStack[navIndex] = { route: "signin", params: {}, scroll: 0 };
    try { history.replaceState({ lithos: 1, idx: navIndex, route: "signin", params: {}, scroll: 0 }, "", "#/signin"); } catch (e) {}
    entry = navStack[navIndex];
  }
  S.backRoute = S.route;
  S.route = entry.route; S.menu = false; S.profOpen = null; S.flash = "";
  navApplyParams(entry);
  navPersistContinue(entry);
  render(true);
  if (entry.scroll) { try { window.scrollTo(0, entry.scroll); } catch (e) {} }
}
window.addEventListener("popstate", function (ev) {
  if (navSuppress) { navSuppress = false; if (navIndex > 0) navIndex--; return; }
  const st = ev && ev.state;
  if (st && st.lithos && typeof st.idx === "number" && navStack[st.idx]) {
    navSaveScrollQuiet();
    navIndex = st.idx;
    navApplyEntry(navStack[navIndex]);
    return;
  }
  /* a history entry we did not create (manual hash edit, external anchor) */
  const parsed = navParse(location.hash);
  if (!parsed || !parsed.route) { navTo("home", { replace: true }); return; }
  if (parsed.route === "continue") { navContinue(true); return; }
  const entry = { route: parsed.route, params: parsed.params || {}, scroll: 0, overlay: parsed.overlay || null };
  navStack = navStack.slice(0, navIndex + 1);
  navStack.push(entry); navIndex++;
  try { history.replaceState(Object.assign({ lithos: 1, idx: navIndex }, entry), "", navHash(entry)); } catch (e) {}
  navApplyEntry(entry);
});
function navSaveScrollQuiet() {
  const cur = navStack[navIndex];
  if (cur) cur.scroll = window.scrollY || document.documentElement.scrollTop || 0;
}
window.addEventListener("hashchange", function () {
  const cur = navStack[navIndex];
  if (cur && navHash(cur) === location.hash) return;   // our own push/pop, already applied
  const parsed = navParse(location.hash);
  if (!parsed || !parsed.route) return;
  if (parsed.route === "continue") { navContinue(false); return; }
  navTo(parsed.route, { params: parsed.params || {} });
});
function navContinue(fromPop) {
  const saved = navReadContinue();
  if (saved && !navGuarded(saved.route)) navTo(saved.route, { params: saved.params || {}, replace: !!fromPop });
  else navTo("home", { replace: !!fromPop });
}
function navInit() {
  const cont = navReadContinue();
  S.continueRoute = cont ? cont.route : null;
  let parsed = null;
  try { parsed = navParse(location.hash); } catch (e) {}
  let route = parsed && parsed.route ? parsed.route : "home";
  let params = (parsed && parsed.params) || {};
  let flash = "";
  if (parsed && !parsed.route) flash = L("هذا الرابط لا يقود إلى شاشة في Lithos، ففتحنا الرئيسية.", "That link does not lead to a Lithos screen, so we opened Home.");
  if (route === "continue") {
    const saved = navReadContinue();
    if (saved) { route = saved.route; params = saved.params || {}; } else route = "home";
  }
  if (NAV_TRANSIENT[route]) {
    flash = L("هذه الشاشة تحتاج صورة ملتقطة في هذه الجلسة، فابدأ من التصوير.", "That screen needs a photo taken in this session, so start from Capture.");
    route = "capture"; params = {};
  }
  if (navGuarded(route)) { S.returnTo = route; route = "signin"; params = {}; }
  const home = { route: "home", params: {}, scroll: 0 };
  const entry = { route: route, params: params, scroll: 0, overlay: parsed && parsed.overlay ? parsed.overlay : null };
  if (route === "home" && !entry.overlay) {
    navStack = [entry]; navIndex = 0;
    try { history.replaceState(Object.assign({ lithos: 1, idx: 0 }, entry), "", navHash(entry)); } catch (e) {}
  } else {
    /* seed home beneath a deep link so back walks into the app, not out of it */
    navStack = [home, entry]; navIndex = 1;
    try {
      history.replaceState(Object.assign({ lithos: 1, idx: 0 }, home), "", navHash(home));
      history.pushState(Object.assign({ lithos: 1, idx: 1 }, entry), "", navHash(entry));
    } catch (e) {}
  }
  S.route = route; S.flash = flash;
  if (entry.overlay === "menu") S.menu = true;
  navApplyParams(entry);
  navPersistContinue(entry);
}

const App = {
  go(r) { navTo(r); },
  /* the header arrow and the phone's own back button do the same thing: walk the stack */
  back() {
    if (navIndex > 0) history.back();
    else if (S.route !== "home") navTo("home", { replace: true });
  },
  describe() { S.desc.ans = null; S.desc.err = ""; S.desc.gem = null; navTo("describe"); },
  chat(ctx) {
    if (ctx !== undefined) S.chat.ctx = ctx;
    S.chat.err = ""; navTo("chat"); chatScroll();
    const el = document.getElementById("rockid-chat-in");
    if (el) el.focus();
  },
  chatCtx(v) { S.chat.ctx = v; chatSave(); render(); },
  chatChip(q) { this.chatText(q); this.chatSend(); },
  chatText(v) { const el = document.getElementById("rockid-chat-in"); if (el) el.value = v; },
  chatGrow(el) { el.style.height = "auto"; el.style.height = Math.min(120, el.scrollHeight) + "px"; el.style.overflowY = el.scrollHeight > 120 ? "auto" : "hidden"; var b = document.querySelector(".composer .send"); if (b) b.setAttribute("data-empty", el.value.trim() ? "0" : "1"); },
  chatClear() { S.chat = { msgs: [], ctx: S.chat.ctx, busy: false, err: "" }; chatSave(); render();
    const el = document.getElementById("rockid-chat-in"); if (el) el.focus(); },
  chatKey(ev) {
    // Enter sends on a fine pointer (desktop); Shift+Enter is a newline; phones keep Enter as newline
    const fine = window.matchMedia && matchMedia("(pointer:fine)").matches;
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && fine) { ev.preventDefault(); this.chatAct(); }
  },
  chatStop() { S.chatStopped = true; if (S.chatAbort) { try { S.chatAbort.abort(); } catch (e) {} } },
  chatRetry() {
    const c = S.chat;
    if (c.busy || !c.msgs.some(m => m.role === "me")) return;
    if (!S.key) { c.err = t("chat_nokey"); render(); return; }
    c.err = ""; c.busy = true; render(); chatScroll(true);
    chatAskGemini(++S.req);
  },
  chatRegen() {
    const c = S.chat;
    if (c.busy) return;
    if (c.msgs.length && c.msgs[c.msgs.length - 1].role !== "me") c.msgs.pop();
    chatSave(); this.chatRetry();
  },
  chatCopy(i) {
    const m = S.chat.msgs[i]; if (!m) return;
    const done = () => { S.flash = L("نُسخ الرد", "Answer copied"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m.text).then(done, done);
    else {
      const ta = document.createElement("textarea");
      ta.value = m.text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) {}
      ta.remove(); done();
    }
  },
  /* the round button in the composer sends when there is text and dictates when there is not */
  chatAct() {
    const el = document.getElementById("rockid-chat-in");
    if (el && el.value.trim()) return this.chatSend();
    return this.dictate();
  },
  dictate() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = document.querySelector(".composer .send");
    const stop = function () {
      var b = document.querySelector(".composer .send");
      if (b) { b.classList.remove("rec"); b.setAttribute("aria-pressed", "false"); }
    };
    if (this._rec && this._rec._on) { try { this._rec.stop(); } catch (e) {} return; }
    if (!SR) {
      S.chat.err = L("الإدخال الصوتي غير متاح في هذا المتصفح. اكتب سؤالك.", "Voice input is not available in this browser. Type your question instead.");
      render(); chatScroll(); return;
    }
    const rec = new SR();
    rec.lang = ar() ? "ar-EG" : "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    const el = document.getElementById("rockid-chat-in");
    const base = el ? el.value : "";
    rec.onstart = function () {
      rec._on = true;
      var b = document.querySelector(".composer .send");
      if (b) { b.classList.add("rec"); b.setAttribute("aria-pressed", "true"); }
    };
    rec.onresult = function (ev) {
      var t = "";
      for (var i = ev.resultIndex; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      var box = document.getElementById("rockid-chat-in");
      if (box) {
        box.value = (base ? base.replace(/\s+$/, "") + " " : "") + t;
        App.chatGrow(box);
      }
    };
    rec.onerror = function (ev) {
      var e = ev && ev.error;
      if (e === "not-allowed" || e === "service-not-allowed") S.chat.err = L("لم يُسمح باستخدام الميكروفون.", "The microphone permission was refused.");
      else if (e === "no-speech") S.chat.err = L("لم يُسمع كلام. جرّب مرة أخرى.", "No speech was heard. Try again.");
      else if (e !== "aborted") S.chat.err = L("تعذّر الإدخال الصوتي.", "Voice input did not work.");
    };
    rec.onend = function () {
      rec._on = false; stop();
      var box = document.getElementById("rockid-chat-in");
      if (box) App.chatGrow(box);
      if (S.chat.err) { render(); chatScroll(); }
    };
    this._rec = rec;
    try { rec.start(); } catch (e) {
      stop();
      S.chat.err = L("لم يبدأ الإدخال الصوتي.", "Voice input did not start.");
      render(); chatScroll();
    }
  },
  chatSend() {
    const c = S.chat, el = document.getElementById("rockid-chat-in");
    const text = el ? el.value.trim() : "";
    if (!text || c.busy) return;
    c.msgs.push({ role: "me", text: text, ts: Date.now() });
    if (el) { el.value = ""; el.style.height = "auto"; }
    c.err = ""; chatSave();
    if (!S.key) { c.err = t("chat_nokey"); render(); chatScroll(); return; }
    c.busy = true; render(); chatScroll();
    chatAskGemini(++S.req);
  },
  treeView(v) { S.treeView = (v === "grid" ? "grid" : "list"); persist(); render(); },
  treeCls(cls) { S.treeOpen[cls] = !S.treeOpen[cls]; render(); },
  treeGrp(k) { S.treeGroup[k] = !S.treeGroup[k]; render(); },
  treeToggle(cls) { if (!S.treeOpen) S.treeOpen = {}; S.treeOpen[cls] = !S.treeOpen[cls]; render(); },
  treeType(id) { S.treeType = (S.treeType === id ? null : id); render(); },
  descText(v) { S.desc.text = v; },
  /* the mic writes into the field itself, so it never floats over the working area */
  descMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    try {
      const r = new SR();
      r.lang = ar() ? "ar-EG" : "en-US";
      r.interimResults = false; r.maxAlternatives = 1;
      r.onresult = function (e) {
        const said = (e.results[0] && e.results[0][0] ? e.results[0][0].transcript : "").trim();
        if (!said) return;
        const ta = document.getElementById("rockid-desc");
        if (!ta) return;
        ta.value = ta.value ? ta.value + " " + said : said;
        S.desc.text = ta.value;
        ta.focus();
      };
      r.start();
    } catch (e) { /* no microphone or no permission: the field still works by typing */ }
  },
  dchip(label) {
    const el = document.getElementById("rockid-desc");
    const cur = S.desc.text || "";
    S.desc.text = cur + ((cur && !/\s$/.test(cur)) ? " " : "") + label + ": ";
    if (el) { el.value = S.desc.text; el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  },
  describeSend() {
    const d = S.desc;
    if (!d.text.trim()) { d.err = t("desc_nothing"); render(); return; }
    d.err = ""; d.gem = null; d.off = []; d.busy = false;
    const m = describeMatch(d.text);
    d.ans = m;
    d.confident = descSure(m);
    d.weak = !d.confident;
    render(true);
    if (d.weak && S.key) { d.busy = true; render(); descAskGemini(++S.req); }
  },
  describeEdit() { S.desc.ans = null; S.desc.gem = null; S.desc.err = ""; S.desc.busy = false; render(true); },
  descIgnore(k) {
    const d = S.desc;
    const i = d.off.indexOf(k);
    if (i >= 0) d.off.splice(i, 1); else d.off.push(k);
    if (!d.ans.allAttrs) d.ans.allAttrs = d.ans.attrs.slice();
    const attrs = d.ans.allAttrs.filter(a => d.off.indexOf(a.key) < 0);
    const ranked = [];
    const all = MIN.map(o => ["m", o]).concat(ROCKS.map(o => ["r", o]));
    for (const pair of all) {
      const sc = dscore(pair[1], pair[0], attrs);
      const kw = dkw(pair[1], d.text);
      ranked.push({ kind: pair[0], id: pair[1].id, obj: pair[1], hits: sc.hits, stated: sc.stated, conflict: sc.conflict,
        pct: Math.max(1, Math.min(99, Math.round(sc.base * 92 + Math.min(8, kw * 2)))) });
    }
    ranked.sort((a, b) => b.pct - a.pct);
    d.ans = { attrs: attrs, ranked: ranked };
    d.confident = descSure(d.ans);
    render();
  },

  tab(r) {
    if (r === "more") { navOverlay("menu"); return; }
    App.go(r);
  },
  refreshAuth() { render(); },
  profToggle(k) {
    if (S.profOpen === k) navCloseOverlay();
    else navOverlay("prof", k);   // back closes the open group first
  },
  authUp() { authDo("up"); },
  authIn() { authDo("in"); },
  authForgot() {
    const A = window.RockAuth; if (!A) return;
    const e = (((document.getElementById("inEmail") || {}).value || "") || S.inEmail || "").trim();
    S.inEmail = e; S.rec = "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) { S.inErr = { email: "f_email" }; render(); return; }
    S.inErr = {};
    A.recover(e).then(function (st) { S.rec = authMsg(st && st.err ? st.err : "rec_sent"); render(); });
  },
  authReset() {
    const A = window.RockAuth; if (!A) return;
    const val = id => ((document.getElementById(id) || {}).value || "");
    const p1 = val("rsPass") || SRP.p1, p2 = val("rsPass2") || SRP.p2;
    SRP.p1 = p1; SRP.p2 = p2;
    const e = {};
    const pe = passErr(p1); if (pe) e.pass = pe;
    if (p1 !== p2) e.pass2 = "f_match";
    S.resetErr = e;
    if (Object.keys(e).length) { render(); return; }
    A.updatePassword(p1).then(function (st) {
      SRP = { p1: "", p2: "" };
      if (st.user && st.notice === "pass_changed") { S.resetErr = {}; navTo("profile", { replace: true, flash: authMsg("pass_changed") }); }
      else render();
    });
  },
  authResend() { const e = (((document.getElementById("inEmail") || {}).value || "") || S.inEmail || "").trim(); if (window.RockAuth) RockAuth.resend(e).then(render); },
  authOut() { if (window.RockAuth) RockAuth.signOut(); },
  saveProfKey() { const el = document.getElementById("profKey"); S.key = ((el && el.value) || "").trim(); S.keySaved = true; persist(); render(); },
  clearProfKey() { S.key = ""; S.keySaved = false; persist(); render(); },
  lang(l) { S.lang = l; S.langChosen = true; persist(); render(); },
  showPass(id, btn) {
    const el = document.getElementById(id); if (!el) return;
    const on = el.type === "password";
    el.type = on ? "text" : "password";
    /* the control is an eye that switches state, not the word Show sitting in the field */
    btn.innerHTML = on
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"></path><circle cx="12" cy="12" r="2.6"></circle><path d="M4 20L20 4"></path></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"></path><circle cx="12" cy="12" r="2.6"></circle></svg>';
    btn.setAttribute("aria-label", on ? L("إخفاء كلمة المرور", "Hide the password") : L("إظهار كلمة المرور", "Show the password"));
  },
  toggleEmail() { S.emailFull = S.emailFull !== true; render(); },
  setTheme(v) { S.theme = (v === "dark") ? "dark" : "light"; S.themeChosen = true;
    try { const p = JSON.parse(localStorage.getItem("lithos.prefs.v1") || "{}");
      p.field = S.theme === "dark"; localStorage.setItem("lithos.prefs.v1", JSON.stringify(p));
      document.documentElement.classList.toggle("fieldmode", !!p.field);
      document.documentElement.style.fontSize = p.bigText ? "118%" : ""; } catch (e) {}
    persist(); render(); },
  set(attr, v) {
    const x = S.tests;
    const cur = recorded(x, attr);
    if (cur === v) {                       // tapping the chosen answer clears it
      if (attr === "hardness") { x.mohs = null; x.nailScratch = null; x.coinScratch = null; x.knifeScratch = null; x.scratchesGlass = null; }
      else if (attr === "magnet") x.magnet = null;
      else x[attr] = null;
    } else applyOption(x, attr, v);
    render();
  },
  num(attr, v) {
    const f = parseFloat(v);
    const lim = attr === "mohs" ? [0.5, 10] : [0.5, 25];
    if (isNaN(f)) { S.tests[attr] = null; } else { S.tests[attr] = Math.max(lim[0], Math.min(lim[1], f)); }
    render();
  },
  toggleExpert() { S.tests.expert = !S.tests.expert; render(); },
  reset() { S.tests = blankTests(); S.flash = ""; render(); },
  mySearch(v) { S.myQ = v; render(); },
  myTags(id, v) { const e = entryById(id); if (e) { e.tags = v.split(",").map(x => x.trim()).filter(Boolean); ulibStore(); } },
  search(v) {                        // re-render list AND article together; render() preserves focus/caret
    S.search = v; S.libLimit = 60;
    render();
  },
  libMore() { S.libLimit = (S.libLimit || 60) + 60; render(); },
  openMineral(id) {
    /* the article opens inside the encyclopedia screen, so the shell, the language and the bar stay */
    if (S.search && !mineralFiltered().some(z => z.id === id)) S.search = "";
    S.mineralId = id;
    navTo("enc", { params: { id: id, q: S.search || "" } });
    scrollToPanel("minpanel");
  },
  top() { const rm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    try { window.scrollTo({ top: 0, behavior: rm ? "auto" : "smooth" }); } catch (e) { window.scrollTo(0, 0); } },
  openRock(id) {
    S.rockId = id;
    navTo("rocks", { params: { id: id } });
    scrollToPanel("rockpanel");
  },
  trait(k, v) { S.traits[k] = S.traits[k] === v ? null : v; render(); },
  resetTraits() { S.traits = blankTraits(); render(); },
  guide(k, v) { S.guide[k] = S.guide[k] === v ? null : v; render(); },
  step(d) {
    const n = (D.guided[S.lang] || D.guided.en).length;
    if (d === -99) { S.guideStep = 0; S.guide = blankTraits(); }
    else S.guideStep = Math.max(0, Math.min(n - 1, S.guideStep + d));
    render(true);
  },
  handover() {
    const g = S.guide;
    if (g.hardness) applyOption(S.tests, "hardness", g.hardness);
    if (g.grain) S.tests.grain = g.grain;
    if (g.acid) S.tests.acid = g.acid;
    navTo("identify");
  },
  kit(id, on) { S.kit[id] = on; persist(); render(); },
  kitReset() { S.kit = {}; persist(); render(); },
  pickUnit(ev, id) { if (ev) ev.stopPropagation(); S.unitId = id; render(); },
  mapClick(ev) {
    const svg = ev.currentTarget, pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    S.lon = Math.round(p.x * 10000) / 10000;
    S.lat = Math.round(-p.y * 10000) / 10000;
    const f = unitAt(S.lat, S.lon);
    S.unitId = f ? f.id : null;
    render();
  },
  findUnit() {
    const la = parseFloat(document.getElementById("lat").value), lo = parseFloat(document.getElementById("lon").value);
    if (isNaN(la) || isNaN(lo)) return;
    S.lat = la; S.lon = lo;
    const f = unitAt(la, lo);
    S.unitId = f ? f.id : null;
    render();
  },
  saveSpecimen() {
    const r = analyse(S.tests);
    const f = S.unitId ? UNITS.find(z => z.id === S.unitId) : (S.lat != null ? unitAt(S.lat, S.lon) : null);
    S.specimens.unshift({
      id: Date.now(), date: new Date().toISOString().slice(0, 16).replace("T", " "),
      tests: JSON.parse(JSON.stringify(S.tests)),
      result: r.best ? nm(r.best.m) : "", resultEn: r.best ? r.best.m.en : "",
      typeId: r.best ? r.best.m.id : null, typeKind: r.best ? "m" : null,
      ownerId: PART.owner, updatedAt: new Date().toISOString(),
      confident: r.confident, unit: f ? nm(f) : "",
      composition: (S.composition || []).slice(),
      lat: S.lat, lon: S.lon
    });
    persist();
    S.flash = t("identify_saved");
    render();
  },
  delSpecimen(id) {
    if (!confirm(t("nb_confirm"))) return;
    S.specimens = S.specimens.filter(s => String(s.id) !== String(id));
    tombstone("specimen", id);
    persist(); render();
  },
  menu(v) {
    const open = v === undefined ? !S.menu : !!v;
    if (open) navOverlay("menu"); else navCloseOverlay();
  },
  loadPhoto(input) { loadPhoto(input); },
  askAgain() { if (!S.photo || !S.key) return; S.error = ""; S.busy = true; const tok = ++S.req; render(); askGemini(tok); },
  toTests() { S.notice = ""; navTo("identify"); },
  saveSettings() {
    const k = document.getElementById("rockid-key"), m = document.getElementById("rockid-model");
    S.key = k ? k.value.trim() : S.key;
    S.model = (m && m.value.trim()) || DEFAULT_MODEL;
    if (DEAD_MODELS.indexOf(S.model) >= 0) S.model = DEFAULT_MODEL;
    persist();
    S.flash = t("settings_saved");
    render();
  },
  setPhoto(url) { setPhoto(url); },
  assignRegion(i, id) {
    const r = S.regions && S.regions.regions[i];
    if (!r) return;
    r.label = id || "";
    if (id) r.ignored = false;
    render();
  },
  ignoreRegion(i) {
    const r = S.regions && S.regions.regions[i];
    if (!r) return;
    r.ignored = !r.ignored;
    if (r.ignored) r.label = "";
    render();
  },
  useRegions() {
    S.composition = composition();
    navTo("identify");
  },
  clearComposition() { S.composition = []; render(); },
  retake() { S.req++; S.busy = false; S.photo = null; S.shot = null; S.quality = null; S.rock = null; S.regions = null; S.match = null; S.stage = 0; S.answer = null; S.error = ""; navTo("capture", { replace: S.route === "rock" || S.route === "result" }); },
  exportCSV() {
    const head = ["id", "date", "result", "result_en", "confident", "hardness", "streak", "lustre", "acid", "magnet", "heft", "fracture", "grain", "sg", "unit", "lat", "lon", "composition", "type_id", "type_kind"];
    const rows = [head].concat(S.specimens.map(s => {
      const x = s.tests;
      return [s.id, s.date, s.result, s.resultEn, s.confident ? "yes" : "no",
        recorded(x, "hardness") || "", x.streak || "", x.lustre || "", x.acid || "",
        x.magnet == null ? "" : (x.magnet ? "yes" : "no"), x.heft || "", x.fracture || "", x.grain || "",
        x.sg == null ? "" : x.sg, s.unit || "", s.lat == null ? "" : s.lat, s.lon == null ? "" : s.lon,
        (s.composition || []).map(c => c.id + " " + c.pct + "%").join("; "), s.typeId || "", s.typeKind || ""];
    }));
    download("rockid-samples.csv", "\ufeff" + toCSV(rows), "text/csv;charset=utf-8");
  },
  exportJSON() {
    download("rockid-samples.json", JSON.stringify({ app: "RockID", version: 3, exported: new Date().toISOString(),
      ownerId: PART.owner, specimens: S.specimens, tombstones: partitionOf(PART.owner).tombstones }, null, 2), "application/json");
  }
};


/* Advisory photo-quality note: never blocks, tells him when a retake beats another question. */
function qualityNote() {
  const q = S.quality;
  if (!q || !q.flags || !q.flags.length) return "";
  const msg = {
    dark: ["الصورة داكنة؛ قد تقلّ الدقة. جرّب ضوء نهار غير مباشر إن أمكن.",
           "This photo is dark, which can lower accuracy. Indirect daylight would help."],
    bright: ["الصورة شديدة السطوع أو مغسولة؛ قد تقلّ الدقة. تجنّب الشمس المباشرة والفلاش.",
             "This photo looks blown out, which can lower accuracy. Avoid direct sun and flash."],
    soft: ["الصورة بلا تفاصيل حادة (اهتزاز أو عينة صغيرة في الإطار)؛ صورة أقرب وأثبت قد تحسم أكثر.",
           "This photo has little sharp detail (blur, or the specimen is small in frame). A closer, steadier photo may settle more."]
  };
  return q.flags.map(f => '<p class="small" role="status" style="color:var(--warn)">' + esc(L(msg[f][0], msg[f][1])) + '</p>').join("");
}

/* ---------- photo capture and colour-region analysis ----------
   Same method as the Android app: downscale, k-means in RGB (k=5, 12 passes),
   fold clusters under 2.5% into their nearest neighbour, keep the colour, the
   area share and the centroid of each region. Colour only: it does not know
   minerals, so he confirms each region himself. Everything runs in this tab. */
const AW = 168;

function loadPhoto(input) {
  const f = input && input.files && input.files[0];
  if (!f) return;
  input.value = "";                    // so picking the same file again still fires
  if (f.type && !/^image\//.test(f.type)) { S.flash = t("capture_badfile"); render(); return; }
  const fr = new FileReader();
  fr.onload = function () { setPhoto(String(fr.result)); };
  fr.onerror = function () { S.flash = t("capture_badfile"); render(); };
  fr.readAsDataURL(f);
}

function setPhoto(url) {
  const img = new Image();
  const selTok = ++S.req;
  img.onload = async function () {
    if (selTok !== S.req) return;
    try { await setPhotoLoaded(img); }
    catch (e) { S.flash = t("capture_badfile"); S.busy = false; render(); }
  };
  img.onerror = function () { if (selTok === S.req) { S.flash = t("capture_badfile"); render(); } };
  img.src = url;
}
async function setPhotoLoaded(img) {
    if (!img.naturalWidth || !img.naturalHeight) { S.flash = t("capture_badfile"); render(); return; }
    const tok = S.req;                   // token assigned at selection time in setPhoto
    // one smaller JPEG for the screen and for the model: quicker to send, and always a real JPEG
    const sm = reduceTo(img, 1280), cv = document.createElement("canvas");
    cv.width = sm.w; cv.height = sm.h;
    const cg = cv.getContext("2d"); cg.fillStyle = "#fff"; cg.fillRect(0, 0, sm.w, sm.h); cg.drawImage(sm.el, 0, 0, sm.w, sm.h);
    const jpg = cv.toDataURL("image/jpeg", 0.88);
    S.photo = jpg;
    S.shot = { url: jpg, w: sm.w, h: sm.h };
    try {
      const qc = document.createElement("canvas");
      const qs = Math.min(1, 320 / Math.max(sm.w, sm.h));
      qc.width = Math.max(2, Math.round(sm.w * qs)); qc.height = Math.max(2, Math.round(sm.h * qs));
      const qg = qc.getContext("2d"); qg.drawImage(cv, 0, 0, qc.width, qc.height);
      S.quality = window.RockIDIdentify ? RockIDIdentify.imageQuality(qg.getImageData(0, 0, qc.width, qc.height).data, qc.width, qc.height) : null;
    } catch (e) { S.quality = null; }
    S.regions = segment(cv);
    thumbOf(jpg, function (t) { if (S.shot) S.shot.thumb = t; });
    S.composition = [];
    S.answer = null;
    S.modelRank = null;
    S.error = "";
    S.notice = "";
    S.flash = "";
    S.match = null;
    S.stage = 0;
    navTo("result", { noRender: true });
    S.busy = true;
    startRock(tok, img, img.naturalWidth, img.naturalHeight);   // crop plan from the real image, not the screen copy
    render();
    // the staged lines, so the wait is filled instead of a spinner on a blank screen
    [1, 2, 3].forEach(k => setTimeout(function () {
      if (tok === S.req && S.busy && S.route === "result") { S.stage = k; render(); }
    }, 320 * k));
    await libReady;                      // the library is measured the same way as this photo
    if (tok !== S.req) return;
    const f = featFromImg(img);
    S.match = { f: f, rocks: rankPhoto(f, "r", 3), minerals: rankPhoto(f, "m", 3) };
    S.busy = !!S.key;
    render();
    if (S.key) askGemini(tok);
}

/* ---------- the photo answer ---------- */
function photoPrompt() {
  const lang = ar() ? "Arabic (Egyptian, as written in Egypt)" : "English";
  // the product's vocabulary, so the answer cannot invent a species: every type the library holds
  const names = MIN.map(m => m.en).concat(ROCKS.map(r => r.en)).join(", ");
  // and the local matcher's own shortlist, with the properties that decide between them
  let near = "";
  if (S.match) {
    const top = (S.match.rocks || []).concat(S.match.minerals || []).slice(0, 6);
    near = top.map(c => {
      const o = (ROCKS.concat(MIN)).filter(z => z.id === c.id)[0];
      if (!o) return "";
      return o.en + " (hardness " + o.hMin + "-" + o.hMax + ", streak " + (o.streak || []).join("/") + ", lustre " + (o.lustre || []).join("/") + ")";
    }).filter(Boolean).join("; ");
  }
  return "You are a field geologist looking at one photo of a rock or mineral specimen.\n" +
    "Answer in " + lang + ".\n" +
    "The library of this app holds exactly these types: " + names + ".\n" +
    (near ? "A local photo matcher shortlisted these, with their properties: " + near + ".\n" : "") +
    "Identify the specimen. Name only types from the list above.\n" +
    "Reply with JSON only, no markdown, in exactly this shape:\n" +
    '{"ranked":[{"name":"a type from the list","confidence":0-100,"reason":"one short line why"}],' +
    '"minerals":["mineral you can see"],"checks":["a field test he can do now to confirm"],' +
    '"enough":true,"note":"what the photo cannot tell"}\n' +
    "Rules: at most three ranked types, most likely first. Confidence is your own honest estimate, not a number to impress with: " +
    "if two types are close, their confidences must be close. Every reason is one short line. " +
    "Checks must be things he can do in the field: hardness, streak, acid, magnet, heft, cleavage. " +
    "If the photo alone is not enough to name it, set \"enough\" to false and say plainly in \"note\" what is missing. " +
    "Never pretend to certainty you do not have: this is an estimate from one photo, not a lab result.";
}

/* The model answers in the library's own names; this maps them back to entries so the same row, the same photo and
   the same tap work for both answers. Anything it names that the library does not hold is dropped, not shown. */
function modelRankFrom(ans) {
  const out = [];
  const list = (ans && ans.ranked) || [];
  const low = z => String(z.en || "").toLowerCase().trim();
  for (const c of list) {
    const want = String((c && c.name) || "").toLowerCase().trim();
    if (!want) continue;
    const hit = MIN.filter(z => low(z) === want)[0] || ROCKS_ALL.filter(z => low(z) === want)[0] ||
                MIN.filter(z => low(z).indexOf(want) >= 0 || want.indexOf(low(z)) >= 0)[0] ||
                ROCKS_ALL.filter(z => low(z).indexOf(want) >= 0 || want.indexOf(low(z)) >= 0)[0];
    if (!hit) continue;
    out.push({ id: hit.id, kind: MIN.indexOf(hit) >= 0 ? "m" : "r",
               pct: Math.max(1, Math.min(99, Math.round(Number(c.confidence) || 0))),
               reason: String(c.reason || "").slice(0, 160) });
    if (out.length >= 3) break;
  }
  return out;
}

function parseAnswer(txt) {
  let s = String(txt || "").trim();
  s = s.replace(/^```(json)?/i, "").replace(/```$/, "").trim();
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) {
    try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { /* fall through to raw */ }
  }
  return { raw: String(txt || "").trim() };
}

function errText(status, j) {
  const msg = j && j.error && j.error.message ? j.error.message : "";
  if (status === 403 || (status === 400 && /api key/i.test(msg))) return t("ai_badkey");
  if (status === 429) return t("ai_quota");
  return t("ai_busy");
}
/* 429 and the 5xx family are the server asking us to come back, not a fault in the app: wait a moment and try the
   next model in the chain. Only a chain that runs out shows him anything. */
const RETRY_STATUS = [429, 500, 502, 503, 504];
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function askGemini(tok) {
  if (!S.photo || !S.key) return;
  const b64 = String(S.photo).split(",")[1] || "";
  const models = [S.model || DEFAULT_MODEL].concat(MODEL_CHAIN)
    .filter((m, i, arr) => arr.indexOf(m) === i && DEAD_MODELS.indexOf(m) < 0);
  let last = "", unknown = false;
  for (const model of models) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) +
        ":generateContent?key=" + encodeURIComponent(S.key), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: photoPrompt() }, { inline_data: { mime_type: "image/jpeg", data: b64 } }] }],
          // room for a model that thinks before it answers: thinking tokens count against this limit
          generationConfig: { maxOutputTokens: 4096, responseMimeType: "application/json" }
        })
      });
      let j = null;
      try { j = await r.json(); } catch (e) { j = null; }
      if (tok !== S.req) return;         // he took another photo or went back: this answer belongs to an old one
      const em = j && j.error && j.error.message ? j.error.message : "";
      if (r.status === 404 || (r.status === 400 && /not found|no longer (available|supported)|has been (deprecated|shut)|unsupported model/i.test(em))) {
        last = String(r.status); unknown = true; continue;
      }
      if (RETRY_STATUS.indexOf(r.status) >= 0) { last = String(r.status); await wait(500); continue; }
      if (!r.ok) { S.busy = false; S.error = errText(r.status, j); render(); return; }
      const cand = (j && j.candidates && j.candidates[0]) || {};
      const parts = (cand.content && cand.content.parts) || [];
      const txt = parts.filter(p => !p.thought).map(p => p.text || "").join("");
      S.answer = parseAnswer(txt);
      S.modelRank = modelRankFrom(S.answer);
      S.busy = false;
      if (model !== S.model) { S.model = model; persist(); }     // remember the one that worked
      render();
      return;
    } catch (e) {
      if (tok !== S.req) return;
      last = String(e && e.message ? e.message : e);
    }
  }
  S.busy = false;
  S.error = unknown ? t("ai_nomodel") : (last === "429" ? t("ai_quota") : t("ai_busy"));
  render();
}

function segment(img) {
  const scale = Math.min(AW / img.width, 512 / Math.max(1, img.height));
  const w = Math.max(2, Math.round(img.width * scale)), h = Math.max(2, Math.round(img.height * scale));
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const cx = cv.getContext("2d");
  cx.drawImage(img, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data;
  const n = w * h;

  let bright = 0;
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx >= 205 && mx - mn <= 28) bright++;
  }
  const whiteShare = bright / n;

  const k = 5, iters = 12;
  const cent = [];
  for (let c = 0; c < k; c++) { const i = Math.floor(n * (c + .5) / k) % n; cent.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]); }
  const asg = new Int32Array(n);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = r - cent[c][0], dg = g - cent[c][1], db = b - cent[c][2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bd) { bd = dist; best = c; }
      }
      asg[i] = best;
    }
    const sr = new Float64Array(k), sg = new Float64Array(k), sb = new Float64Array(k), cn = new Float64Array(k);
    for (let i = 0; i < n; i++) { const c = asg[i]; sr[c] += d[i * 4]; sg[c] += d[i * 4 + 1]; sb[c] += d[i * 4 + 2]; cn[c]++; }
    for (let c = 0; c < k; c++) {
      if (!cn[c]) { const i = Math.floor(n * (c + .5) / k) % n; cent[c] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; continue; }
      cent[c] = [sr[c] / cn[c], sg[c] / cn[c], sb[c] / cn[c]];
    }
  }

  const cnt = new Float64Array(k);
  for (let i = 0; i < n; i++) cnt[asg[i]]++;
  const remap = [];
  for (let c = 0; c < k; c++) remap.push(c);
  for (let c = 0; c < k; c++) {
    if (!cnt[c] || cnt[c] / n >= .025) continue;
    let best = -1, bd = Infinity;
    for (let e = 0; e < k; e++) {
      if (e === c || !cnt[e]) continue;
      const dr = cent[c][0] - cent[e][0], dg = cent[c][1] - cent[e][1], db = cent[c][2] - cent[e][2];
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < bd) { bd = dist; best = e; }
    }
    if (best >= 0) remap[c] = best;
  }

  const map = []; for (let c = 0; c < k; c++) map.push(-1);
  let next = 0;
  for (let i = 0; i < n; i++) { const c = remap[asg[i]]; if (map[c] < 0) map[c] = next++; }
  const labels = new Int32Array(n);
  for (let i = 0; i < n; i++) labels[i] = map[remap[asg[i]]];

  const count = new Float64Array(next), sx = new Float64Array(next), sy = new Float64Array(next);
  const cr = new Float64Array(next), cg = new Float64Array(next), cb = new Float64Array(next);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = labels[i];
    count[c]++; sx[c] += x; sy[c] += y;
    cr[c] += d[i * 4]; cg[c] += d[i * 4 + 1]; cb[c] += d[i * 4 + 2];
  }
  let regions = [];
  for (let c = 0; c < next; c++) {
    regions.push({
      i: c, color: [Math.round(cr[c] / count[c]), Math.round(cg[c] / count[c]), Math.round(cb[c] / count[c])],
      fraction: count[c] / n, cx: sx[c] / count[c], cy: sy[c] / count[c], label: "", ignored: false
    });
  }
  const order = regions.slice().sort((a, b) => b.fraction - a.fraction);
  const relabel = new Int32Array(next);
  order.forEach((r, idx) => { relabel[r.i] = idx; });
  for (let i = 0; i < n; i++) labels[i] = relabel[labels[i]];
  order.forEach((r, idx) => { r.i = idx; });
  return { regions: order, labels: labels, w: w, h: h, whiteShare: whiteShare, white: whiteShare >= .01 };
}

function composition() {
  const R = S.regions;
  if (!R) return [];
  let total = 0;
  for (const r of R.regions) if (!r.ignored && r.label) total += r.fraction;
  const acc = {};
  for (const r of R.regions) {
    if (r.ignored || !r.label) continue;
    acc[r.label] = (acc[r.label] || 0) + (total > 0 ? r.fraction / total * 100 : 0);
  }
  return Object.keys(acc).map(id => ({ id: id, pct: Math.round(acc[id]) })).sort((a, b) => b.pct - a.pct);
}

function drawOverlay() {
  const cv = document.getElementById("shotCanvas");
  if (!cv || !S.shot || !S.regions) return;
  const R = S.regions;
  const width = Math.min(760, cv.parentNode.clientWidth || 700);
  cv.width = Math.round(width);
  cv.height = Math.round(width * S.shot.h / S.shot.w);
  const cx = cv.getContext("2d");
  const img = new Image();
  img.onload = function () {
    cx.drawImage(img, 0, 0, cv.width, cv.height);
    const w = R.w, h = R.h, lab = R.labels;
    const px = cv.width / w, py = cv.height / h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const r = R.regions[lab[y * w + x]];
      cx.fillStyle = "rgba(" + r.color.join(",") + ",0.20)";
      cx.fillRect(x * px, y * py, px + 1, py + 1);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = lab[y * w + x];
      const edge = (x > 0 && lab[y * w + x - 1] !== c) || (x < w - 1 && lab[y * w + x + 1] !== c) ||
                   (y > 0 && lab[(y - 1) * w + x] !== c) || (y < h - 1 && lab[(y + 1) * w + x] !== c);
      if (!edge) continue;
      const r = R.regions[c];
      cx.fillStyle = "rgb(" + r.color.join(",") + ")";
      cx.fillRect(x * px, y * py, px + 1, py + 1);
    }
    for (const r of R.regions) {
      const bx = r.cx * px, by = r.cy * py;
      cx.beginPath(); cx.arc(bx, by, 13, 0, Math.PI * 2);
      cx.fillStyle = r.ignored ? "rgba(70,70,70,.85)" : "rgba(18,16,12,.82)";
      cx.fill();
      cx.strokeStyle = "rgb(" + r.color.join(",") + ")"; cx.lineWidth = 2; cx.stroke();
      cx.fillStyle = "#fff";
      cx.font = "bold 13px system-ui, -apple-system, sans-serif";
      cx.textAlign = "center"; cx.textBaseline = "middle";
      cx.fillText(String(r.i + 1), bx, by + .5);
    }
  };
  img.src = S.shot.url;
}

function mineralOptions(sel) {
  const list = MIN.slice().sort((a, b) => nm(a).localeCompare(nm(b), ar() ? "ar" : "en"));
  let h = '<option value="">' + esc(t("none")) + '</option>';
  for (const m of list) h += '<option value="' + m.id + '"' + (sel === m.id ? " selected" : "") + '>' + esc(nm(m)) + '</option>';
  return h;
}

function viewCapture() {
  const steps = ["capture_g1", "capture_g2", "capture_g3", "capture_g4"];
  let h = '<div class="grid"><section class="panel cap">';
  h += '<h1>' + esc(t("capture_title")) + '</h1>';
  h += '<p class="caplead">' + esc(t("capture_lead")) + '</p>';
  h += '<div class="caps"><h2>' + esc(L("لصورة جيدة", "For a good photo")) + '</h2><ol>';
  for (const s of steps) h += '<li><span>' + esc(t(s)) + '</span></li>';
  h += '</ol></div>';
  h += '<p class="small">' + esc(t("capture_note")) + ' ' +
    esc(L("أول تعرّف ينزّل نموذجًا بنحو 25 ميغابايت مرة واحدة، ثم يعمل دون اتصال.",
          "The first identification downloads a model of about 25 MB once, then works offline.")) + '</p>';
  h += '<div class="btns">' +
    '<label class="btn big"><input type="file" accept="image/*" capture="environment" class="vh" onchange="App.loadPhoto(this)"><span class="grp"><span class="bi">' + ICO.cam + '</span><span class="btxt">' + esc(t("capture_cam")) + '</span></span>' + '</label>' +
    '<label class="btn ghost big"><input type="file" accept="image/*" class="vh" onchange="App.loadPhoto(this)"><span class="grp"><span class="bi">' + ICO.gal + '</span><span class="btxt">' + esc(t("capture_gal")) + '</span></span>' + '</label>' +
    '</div>';
  h += '<div class="row" style="margin-top:10px"><button class="btn ghost sm" onclick="App.go(\'smartcapture\')">' +
    esc(L("تصوير ذكي موجّه: زاوية ثانية ومقياس", "Guided smart capture: second angle and scale")) + '</button></div>';
  if (S.shot) h += '<button class="btn ghost sm" onclick="App.go(\'regions\')">' + esc(t("capture_last")) + '</button>';
  if (S.flash) h += '<p class="small" role="alert" style="color:var(--bad)">' + esc(S.flash) + '</p>';
  h += '</section></div>';
  return h;
}

function viewRegions() {
  const R = S.regions;
  if (!R || !S.shot) return '<div class="grid"><section class="panel"><p>' + esc(t("capture_title")) + '</p>' +
    '<button class="btn" onclick="App.go(\'capture\')">' + esc(t("capture_cam")) + '</button></section></div>';

  let h = '<div class="grid wide"><section class="panel"><h1>' + esc(t("region_title")) + '</h1>' +
    '<p class="small">' + esc(t("region_lead")) + '</p>' +
    '<canvas id="shotCanvas"></canvas>' +
    '<p class="small">' + esc(t("region_hint")) + '</p>' +
    '<p class="small">' + esc(t(R.white ? "region_white" : "region_nowhite", { p: fmt(Math.round(R.whiteShare * 100)) })) + '</p>' +
    '<div class="row"><button class="btn" onclick="App.useRegions()">' + esc(t("region_use")) + '</button>' +
    '<button class="btn ghost" onclick="App.retake()">' + esc(t("region_retake")) + '</button></div></section>';

  let list = '<section class="panel"><h2>' + esc(t("region_title")) + '</h2>';
  for (const r of R.regions) {
    list += '<div class="regrow"><span class="swatch" style="background:rgb(' + r.color.join(",") + ')"></span>' +
      '<b>#' + (r.i + 1) + '</b>' +
      '<span class="small">' + esc(fmt(Math.round(r.fraction * 100)) + "%") + '</span>' +
      '<select aria-label="' + esc(t("region_pick")) + ' ' + (r.i + 1) + '" onchange="App.assignRegion(' + r.i + ', this.value)"' + (r.ignored ? " disabled" : "") + '>' +
      mineralOptions(r.label) + '</select>' +
      '<button class="chip' + (r.ignored ? " on" : "") + '" onclick="App.ignoreRegion(' + r.i + ')">' +
      esc(t(r.ignored ? "region_unignore" : "region_ignore")) + '</button></div>';
  }
  const comp = composition();
  list += '<h3 style="margin-top:14px">' + esc(t("region_comp")) + '</h3>';
  if (!comp.length) list += '<p class="small">' + esc(t("region_none")) + '</p>';
  else {
    list += '<p class="small">' + esc(comp.map(c => nm(MIN.find(m => m.id === c.id)) + " " + fmt(c.pct) + "%").join(" · ")) + '</p>';
    list += '<p class="small">' + esc(t("comp_note")) + '</p>';
  }
  list += '</section></div>';
  return h + list;
}

restore();
window.addEventListener('lithos:features', function () { render(); });
navInit();   /* deep link / continue / guarded / transient handling, seeds the stack */
if (window.RockAuth && RockAuth.onChange) RockAuth.onChange(ownerChanged);
/* the opening overlay lives outside the shell: hold the node across the body swap so its sequence can
   finish on screen and it can fade itself out instead of being wiped with the old body */
const __bootEl = document.getElementById("boot");
const __cground = document.getElementById("cground");
document.body.innerHTML = shell();
if (__cground) document.body.appendChild(__cground);
if (__bootEl) document.body.appendChild(__bootEl);
render();
/* the first screen is painted: the opening has done its job and gets out of the way */
if (window.bootDone) window.bootDone();

/* the device database is an improvement, not a gate: it starts after the first paint, shows a small
   progress line while it fills, and until it is ready every search is answered from memory */
/* the device database mirrors the current account's records; it seeds nothing and
   gates nothing, so it starts quietly after first paint */
(function startDB() {
  if (!window.RockDB) return;
  const go = function () {
    RockDB.init().then(function () {
      const r = RockDB.syncState({ specimens: S.specimens, kit: S.kit }, PART.owner);
      if (r && r.catch) r.catch(function () {});
    }).catch(function () {});
  };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
})();

/* Android Chrome's URL bar makes 100vh taller than the screen he can see, so the home block
   measured with 100vh sits low and leaves a dead band under the title. Measure instead. */
S.chat = chatLoad();

function setVH() {
  try { document.documentElement.style.setProperty("--vh", (window.innerHeight * 0.01) + "px"); } catch (e) { /* nothing to do */ }
}
setVH();
window.addEventListener("resize", setVH);
window.addEventListener("orientationchange", setVH);

/* the details panel lands under the sticky bar, not behind it */
function scrollToPanel(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const bar = document.querySelector(".top");
  const off = (bar ? bar.getBoundingClientRect().height : 52) + 8;
  const y = el.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0) - off;
  try { window.scrollTo({ top: Math.max(0, y), behavior: "smooth" }); } catch (e) { window.scrollTo(0, Math.max(0, y)); }
}
function onScrollTop() {
  const b = document.getElementById("totop");
  if (!b) return;
  const on = (window.pageYOffset || document.documentElement.scrollTop || 0) > 520;
  b.classList.toggle("on", on);
}
window.addEventListener("scroll", onScrollTop, { passive: true });
onScrollTop();


/* =====================================================================
   His own library: samples he saves on this device.
   Two shapes:
     - target set  -> another reference photo for a type that already exists
     - target ""   -> a new entry of his own, with its own name and fields
   Matching uses the photo features only; the fields make it a full record.
   ===================================================================== */
const ULIB_KEY = "rockid.userlib.1";
try {
  const raw = localStorage.getItem(ULIB_KEY);
  if (raw) { const o = JSON.parse(raw); if (o && Array.isArray(o.entries)) ULIB = o; }
} catch (e) { ULIB = { entries: [] }; }
/* entries belong to an account partition like specimens; legacy entries are the
   current account's (or guest's, claimed on sign-in) */
ULIB.entries.forEach(e => { if (e && !e.ownerId) e.ownerId = PART.owner; });
function ulibEntries() { return ULIB.entries.filter(e => e && (e.ownerId || "guest") === PART.owner); }

function L(a, e) { return ar() ? a : e; }

function ulibStore() {
  try { localStorage.setItem(ULIB_KEY, JSON.stringify(ULIB)); }
  catch (e) { S.flash = L("مساحة الجهاز اتملّت. امسح عينة قديمة الأول.", "Device storage is full. Delete an old sample first."); }
}
function ulibVectors(kind, exclude) {
  const out = {};
  for (const e of ulibEntries()) {
    if (e.id === exclude || !e.target || !e.feat || !e.feat.length) continue;
    if ((e.kind === "m" ? "m" : "r") !== kind) continue;
    (out[e.target] = out[e.target] || []).push(e.feat);
  }
  return out;
}
function ulibName(e) {
  if (e.target) {
    const o = (e.kind === "m" ? MIN : ROCKS).find(z => z.id === e.target);
    return o ? nm(o) : e.target;
  }
  return ar() ? (e.nameAr || e.nameEn || L("عينة بدون اسم", "Unnamed sample")) : (e.nameEn || e.nameAr || L("عينة بدون اسم", "Unnamed sample"));
}
function entryById(id) { return ulibEntries().find(e => e.id === id) || null; }

/* ranking that also knows his samples; exclude = the entry left out (leave-one-out) */
function rankPhoto(f, kind, limit, exclude) {
  const table = LIB[kind] || {}, uv = ulibVectors(kind, exclude), out = [];
  const shade = f[5] > 0.55 ? "light" : "dark";
  const grain = f[7] > 0.40 ? "coarse" : f[7] < 0.18 ? "fine" : "medium";
  for (const id in table) {
    let d = dist(f, table[id]);
    const u = uv[id];
    if (u) for (const v of u) d = Math.min(d, dist(f, v));
    let s = simScore(d);
    if (kind === "r") {
      const r = ROCKS.find(z => z.id === id);
      if (r) {
        if (r.shade && r.shade !== "any") s += (r.shade === shade ? 4 : -5);
        if (r.grain === grain) s += 3;
        else if ((grain === "coarse" && r.grain === "fine") || (grain === "fine" && r.grain === "coarse")) s -= 4;
      }
      s = Math.max(1, Math.min(99, s));
    }
    out.push({ id: id, score: s });
  }
  // his own new entries are candidates too
  for (const e of ulibEntries()) {
    if (e.id === exclude || e.target || !e.feat || !e.feat.length) continue;
    if ((e.kind === "m" ? "m" : "r") !== kind) continue;
    out.push({ id: "u:" + e.id, score: Math.max(1, Math.min(99, simScore(dist(f, e.feat)))) });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit || 3);
}

function rankName(kind, id) {
  if (id.indexOf("u:") === 0) { const e = entryById(id.slice(2)); return e ? ulibName(e) : id; }
  const o = (kind === "m" ? MIN : ROCKS).find(z => z.id === id);
  return o ? nm(o) : id;
}

/* leave-one-out over his own samples: hold one out, re-rank, see where its label lands */
function looScore() {
  const groups = {};
  for (const e of ulibEntries()) {
    if (!e.feat || !e.feat.length) continue;
    const lab = e.target ? "t:" + e.target : "u:" + e.id;
    (groups[lab] = groups[lab] || []).push(e);
  }
  let n = 0, t1 = 0, t3 = 0;
  const per = [];
  for (const lab in groups) {
    const g = groups[lab], first = g[0];
    const row = { kind: first.kind === "m" ? "m" : "r", name: ulibName(first), count: g.length, scored: 0, top1: 0, top3: 0 };
    if (g.length >= 2) {
      for (const e of g) {
        const kind = e.kind === "m" ? "m" : "r", want = e.target || ("u:" + e.id);
        const rank = rankPhoto(e.feat, kind, 999, e.id);
        let i = -1;
        for (let k = 0; k < rank.length; k++) if (rank[k].id === want) { i = k; break; }
        row.scored++; n++;
        if (i === 0) { row.top1++; t1++; }
        if (i >= 0 && i < 3) { row.top3++; t3++; }
      }
    }
    per.push(row);
  }
  per.sort((a, b) => b.count - a.count);
  return { n: n, top1: t1, top3: t3, per: per, total: ulibEntries().length };
}

function thumbOf(url, cb) {
  const im = new Image();
  im.onload = function () {
    try {
      const s = Math.min(1, 240 / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round((im.naturalWidth || 1) * s));
      c.height = Math.max(1, Math.round((im.naturalHeight || 1) * s));
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(im, 0, 0, c.width, c.height);
      cb(c.toDataURL("image/jpeg", 0.7));
    } catch (e) { cb(""); }
  };
  im.onerror = function () { cb(""); };
  im.src = url;
}

/* ---------- save card on the result screen: one press, type already filled ---------- */
function saveCard() {
  if (!S.match || !S.shot) return "";
  const best = (S.match.rocks[0] && S.match.rocks[0].score) || 0;
  const bm = (S.match.minerals[0] && S.match.minerals[0].score) || 0;
  const kind = bm > best ? "m" : "r";
  const top = kind === "m" ? (S.match.minerals[0] || {}) : (S.match.rocks[0] || {});
  const nmTop = top.id ? rankName(kind, top.id) : "";
  return '<section class="panel"><h2>' + esc(L("علّم العينة", "Label this sample")) + '</h2>' +
    '<p class="small">' + esc(L("تُحفظ الصورة على جهازك، وتُحتسب مرجعًا للنوع الذي تختاره. ولا تُرفع إلى أي مكان.",
      "The photo stays on your device and counts as a reference for the type you pick. Nothing is uploaded.")) + '</p>' +
    (nmTop ? '<button class="btn" onclick="App.openSave(\'' + kind + '\',\'' + esc(top.id) + '\')">' +
      esc(L("هي " + nmTop + "؟ احفظها", "It is " + nmTop + "? Save it")) + '</button>' : "") +
    '<button class="btn ghost sm" style="margin-top:8px" onclick="App.openSave(\'' + kind + '\',\'\')">' +
    esc(L("نوع تاني، أو عينة جديدة ببياناتها", "Another type, or a new entry with its own data")) + '</button>' +
    '</section>';
}

/* ---------- the save / edit screen ---------- */
function blankSave() {
  return { kind: "r", mode: "attach", target: "", nameAr: "", nameEn: "", fields: {}, editing: "" };
}
const SFIELDS = [
  ["mohsMin", "mohsMax", "الصلابة", "Hardness"],
  ["sgMin", "sgMax", "الوزن النوعي", "Specific gravity"]
];
function fnum(sp, k) { const v = sp.fields ? sp.fields[k] : ""; return v === 0 || v ? v : ""; }

function viewSave() {
  const sp = S.save || blankSave();
  const kind = sp.kind === "m" ? "m" : "r";
  const editing = !!sp.editing;
  let h = '<div class="grid"><section class="panel"><h2>' +
    esc(editing ? L("تعديل العينة", "Edit sample") : L("احفظ العينة في مكتبتك", "Save the sample to your library")) + '</h2>';
  if (S.shot && S.shot.url) h += '<img src="' + esc(S.shot.url) + '" alt="" style="max-width:220px;border-radius:10px">';
  else if (sp.thumb) h += '<img src="' + esc(sp.thumb) + '" alt="" style="max-width:220px;border-radius:10px">';

  h += '<p class="small" style="margin-top:10px">' + esc(L("النوع", "Kind")) + '</p><div class="row">' +
    '<button class="btn' + (kind === "r" ? "" : " ghost") + ' sm" onclick="App.saveKind(\'r\')">' + esc(t("nav_rocks")) + '</button>' +
    '<button class="btn' + (kind === "m" ? "" : " ghost") + ' sm" onclick="App.saveKind(\'m\')">' + esc(t("nav_library")) + '</button></div>';

  h += '<div class="row" style="margin-top:10px">' +
    '<button class="btn' + (sp.mode === "attach" ? "" : " ghost") + ' sm" onclick="App.saveMode(\'attach\')">' +
    esc(L("صورة لنوع موجود", "Photo of an existing type")) + '</button>' +
    '<button class="btn' + (sp.mode === "new" ? "" : " ghost") + ' sm" onclick="App.saveMode(\'new\')">' +
    esc(L("عينة جديدة ببياناتها", "New entry with its own data")) + '</button></div>';

  if (sp.mode === "attach") {
    const list = kind === "m" ? MIN : ROCKS;
    const cands = [];
    if (S.match) for (const c of (kind === "m" ? S.match.minerals : S.match.rocks)) cands.push(c.id);
    h += '<p class="small" style="margin-top:12px">' + esc(L("اختر النوع", "Pick the type")) + '</p><div class="chips">';
    for (const id of cands) h += '<button class="chip' + (sp.target === id ? " on" : "") + '" onclick="App.saveTarget(\'' + id + '\')">' +
      esc(rankName(kind, id)) + '</button>';
    h += '</div>';
    h += '<input id="rockid-utype" name="rockid-utype" type="text" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" aria-label="' + esc(L("ابحث عن نوع آخر", "Search another type")) + '" placeholder="' + esc(L("ابحث عن نوع آخر", "Search another type")) +
      '" value="' + esc(sp.q || "") + '" oninput="App.saveSearch(this.value)" style="margin-top:10px">';
    const q = nzs(sp.q || "");
    const hits = list.map(o => [q ? qscore(q, hayOf(o, [o.ar, o.en, o.id, o.alias || ""])) : 0, o]).filter(p => !q || p[0] > 0)
      .sort((a, b) => a[0] - b[0]).slice(0, q ? 12 : 8).map(p => p[1]);
    h += '<div class="list" style="margin-top:8px">';
    for (const o of hits) h += '<button class="item" onclick="App.saveTarget(\'' + o.id + '\')"><span><b>' + esc(nm(o)) +
      '</b><br><span class="small">' + esc(ar() ? o.en : o.ar) + '</span></span></button>';
    h += '</div>';
    h += '<p class="small">' + esc(sp.target ? L("المختار: ", "Selected: ") + rankName(kind, sp.target) : L("لم يُختر نوع بعد", "No type picked yet")) + '</p>';
  } else {
    h += '<p class="small" style="margin-top:12px">' + esc(L("الاسم", "Name")) + '</p>' +
      '<input id="rockid-nar" name="rockid-nar" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" placeholder="' + esc(L("الاسم بالعربي", "Arabic name")) + '" value="' + esc(sp.nameAr || "") + '" oninput="App.saveField(\'nameAr\',this.value)">' +
      '<input id="rockid-nen" name="rockid-nen" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" placeholder="' + esc(L("الاسم بالإنجليزي", "English name")) + '" value="' + esc(sp.nameEn || "") + '" oninput="App.saveField(\'nameEn\',this.value)" style="margin-top:8px">';
    h += '<p class="small" style="margin-top:12px">' + esc(L("بيانات العينة، مثل وضع الخبير. اترك ما لا تعرفه فارغًا.",
      "Sample data, same fields as expert mode. Leave what you do not know empty.")) + '</p>';
    const pair = (a, b, arL, enL, step) => {
      const lab = esc(L(arL, enL));
      return '<label class="f">' + lab + '</label>' +
        '<input type="number" step="' + step + '" placeholder="' + esc(L("من", "from")) + '" value="' + esc(fnum(sp, a)) + '" oninput="App.saveField(\'' + a + '\',this.value)">' +
        '<input type="number" step="' + step + '" placeholder="' + esc(L("لـ", "to")) + '" value="' + esc(fnum(sp, b)) + '" oninput="App.saveField(\'' + b + '\',this.value)">';
    };
    h += pair("mohsMin", "mohsMax", "الصلابة", "Hardness", "0.5");
    h += pair("sgMin", "sgMax", "الوزن النوعي", "Specific gravity", "0.01");
    const one = (k, arL, enL, ph) => '<label class="f">' + esc(L(arL, enL)) + '</label><input type="text" placeholder="' + esc(ph) +
      '" value="' + esc(fnum(sp, k)) + '" oninput="App.saveField(\'' + k + '\',this.value)">';
    h += one("streak", "المخدش", "Streak", L("لون المخدش", "streak colour"));
    h += one("lustre", "اللمعان", "Lustre", L("زجاجي، معدني...", "vitreous, metallic..."));
    h += one("acid", "التفاعل مع الحمض", "Acid reaction", L("يفور، لا يتفاعل", "fizzes, no reaction"));
    h += one("magnet", "المغناطيس", "Magnet", L("بينجذب، ما بينجذبش", "attracted, not attracted"));
    h += one("fracture", "المكسر", "Fracture", L("محاري، غير منتظم...", "conchoidal, uneven..."));
    h += one("colours", "الألوان", "Colours", L("أبيض، رمادي...", "white, grey..."));
    h += one("formula", "الصيغة الكيميائية", "Formula", "SiO2");
    h += '<label class="f">' + esc(L("وصف قصير", "Short description")) + '</label><textarea id="rockid-note" name="rockid-note" rows="3" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" oninput="App.saveField(\'desc\',this.value)">' + esc(fnum(sp, "desc")) + '</textarea>';
  }
  h += '<div class="row" style="margin-top:14px">' +
    '<button class="btn" onclick="App.saveEntry()">' + esc(editing ? L("احفظ التعديل", "Save changes") : L("احفظ", "Save")) + '</button>' +
    '<button class="btn ghost" onclick="App.cancelSave()">' + esc(L("إلغاء", "Cancel")) + '</button></div>';
  h += '</section></div>';
  return h;
}

/* ---------- his library screen ---------- */
function viewMyLib() {
  const sc = looScore();
  let h = '<div class="grid"><section class="panel"><h2>' + esc(L("عيناتي", "My samples")) + '</h2>';
  if (!ulibEntries().length) {
    h += '<p class="small">' + esc(L("لا توجد عينات بعد. صوِّر عينة، ثم اضغط «علّم العينة» في نتيجة التصوير.",
      "No samples yet. Take a photo, then press \"Label this sample\" on the result.")) + '</p>' +
      '<button class="btn" onclick="App.go(\'capture\')">' + esc(t("capture_cam")) + '</button></section></div>';
    return h;
  }
  h += '<p class="small">' + esc(L("كل صورة تضيفها تُحتسب مرجعًا في المطابقة. والعينات تُحفظ على الجهاز فقط.",
    "Every photo you add counts as a reference in the match. Samples are stored on this device only.")) + '</p>';
  h += '<input type="search" aria-label="' + esc(L("ابحث في عيناتي", "Search my samples")) + '" placeholder="' +
    esc(L("ابحث بالاسم أو الوسم…", "Search by name or tag…")) + '" value="' + esc(S.myQ || "") +
    '" oninput="App.mySearch(this.value)" style="width:100%;margin-bottom:10px">';
  const myQ = String(S.myQ || "").toLowerCase();
  const myEntries = ulibEntries().filter(e => !myQ ||
    (ulibName(e) + " " + (e.tags || []).join(" ")).toLowerCase().indexOf(myQ) >= 0);
  if (!myEntries.length) h += '<p class="small" role="status">' + esc(L("لا عينات مطابقة.", "No matching samples.")) + '</p>';
  for (const e of myEntries) {
    h += '<div class="rank" style="align-items:center">' +
      (e.thumb ? '<img src="' + esc(e.thumb) + '" alt="" style="width:54px;height:54px;object-fit:cover;border-radius:8px">' : '') +
      '<div style="flex:1;margin-left:10px"><div><b>' + esc(ulibName(e)) + '</b> <span class="small">' +
      esc(e.kind === "m" ? t("nav_library") : t("nav_rocks")) + (e.target ? " · " + esc(L("مرجع إضافي", "extra reference")) : " · " + esc(L("عينة خاصة", "own entry"))) + '</span></div>' +
      (e.fields && (e.fields.mohsMin || e.fields.mohsMax || e.fields.streak || e.fields.lustre) ?
        '<div class="small">' + esc([e.fields.mohsMin || e.fields.mohsMax ? L("صلابة ", "hardness ") + (e.fields.mohsMin || "?") + "–" + (e.fields.mohsMax || "?") : "",
          e.fields.sgMin || e.fields.sgMax ? "SG " + (e.fields.sgMin || "?") + "–" + (e.fields.sgMax || "?") : "",
          e.fields.streak ? L("مخدش ", "streak ") + e.fields.streak : "", e.fields.lustre || ""].filter(Boolean).join(" · ")) + '</div>' : "") +
      '</div>' +
      '<input aria-label="' + esc(L("وسوم", "Tags")) + '" placeholder="' + esc(L("وسوم", "tags")) + '" value="' +
        esc((e.tags || []).join(", ")) + '" onchange="App.myTags(\'' + e.id + '\',this.value)" style="width:110px">' +
      '<button class="btn ghost sm" onclick="App.labelPrint(\'' + e.id + '\')">' + esc(L("ملصق", "Label")) + '</button>' +
      '<button class="btn ghost sm" onclick="App.editEntry(\'' + e.id + '\')">' + esc(L("تعديل", "Edit")) + '</button>' +
      '<button class="btn ghost sm" onclick="App.delEntry(\'' + e.id + '\')">' + esc(L("حذف", "Delete")) + '</button></div>';
  }
  h += '</section>';
  h += '<section class="panel"><h2>' + esc(L("مدى تحسّن الدقة على عيناتك", "How much better on your own samples")) + '</h2>';
  if (sc.n === 0) {
    h += '<p class="small">' + esc(L("يلزم صورتان على الأقل للنوع نفسه قبل ظهور رقم. والعينة الواحدة لا تعطي قياسًا.",
      "You need at least two photos of the same type before there is a number. One sample proves nothing.")) + '</p>';
  } else {
    const p1 = Math.round(100 * sc.top1 / sc.n), p3 = Math.round(100 * sc.top3 / sc.n);
    h += '<p><b>' + esc(L("النوع الأول صح: ", "Right type first: ") + p1 + "%") + '</b> · ' +
      esc(L("داخل أول 3: ", "in the top three: ") + p3 + "%") + ' <span class="small">(' +
      esc(L("من ", "out of ") + sc.n + L(" عينة", " samples")) + ')</span></p>';
    h += '<p class="small">' + esc(L("يُحسب هذا الرقم باستبعاد كل عينة على حدة، وإعادة تشغيل المطابقة، ثم رؤية أين يظهر نوعها. وهو ليس نسبة ثقة ولا منحنى تعلّم.",
      "This is measured by leaving each sample out, re-running the match, and seeing where its type lands. It is not a confidence score and not a learning curve.")) + '</p>';
    if (sc.n < 6) h += '<p class="small">' + esc(L("العدد صغير، فالرقم يتغير بسرعة ولا يعني شيئًا بشأن صخور لا توجد لها عينة هنا.",
      "The count is small, so the number moves fast and says little about rocks you have no samples of.")) + '</p>';
    h += '<div class="list" style="margin-top:10px">';
    for (const r of sc.per) {
      h += '<div class="rank"><div style="flex:1"><div>' + esc(r.name) + ' <span class="small">' +
        esc(r.count + L(" عينة", " samples")) + '</span></div>' +
        (r.scored ? '<div class="bar"><i style="width:' + Math.round(100 * r.top1 / r.scored) + '%"></i></div>' : '') + '</div>' +
        '<span class="small">' + (r.scored ? Math.round(100 * r.top1 / r.scored) + "%" : esc(L("يلزم 2+", "needs 2+"))) + '</span></div>';
    }
    h += '</div>';
  }
  h += '</section></div>';
  return h;
}

/* ---------- actions for the save / my-library screens ---------- */
if (!S.save) S.save = blankSave();
const FKEYS = ["mohsMin", "mohsMax", "sgMin", "sgMax", "streak", "lustre", "acid", "magnet", "fracture", "colours", "formula", "desc"];
const FCLAMP = { mohsMin: [0.5, 10], mohsMax: [0.5, 10], sgMin: [0.5, 25], sgMax: [0.5, 25] };
function cleanFields(f) {
  const o = {};
  for (const k of FKEYS) {
    const v = f ? f[k] : null;
    if (v === null || v === undefined || String(v).trim() === "") continue;
    if (FCLAMP[k]) {
      const n = parseFloat(v);
      if (isNaN(n)) continue;
      o[k] = Math.max(FCLAMP[k][0], Math.min(FCLAMP[k][1], n));
    } else {
      o[k] = String(v).trim().slice(0, 300);
    }
  }
  return o;
}

Object.assign(App, {
  openSave(kind, target) {
    S.save = blankSave();
    S.save.kind = kind === "m" ? "m" : "r";
    if (target) { S.save.mode = "attach"; S.save.target = target; }
    navTo("save");
  },
  saveKind(k) { S.save.kind = k === "m" ? "m" : "r"; S.save.target = ""; S.save.q = ""; render(); },
  saveMode(m) {
    S.save.mode = m === "new" ? "new" : "attach";
    if (S.save.mode === "attach" && !S.save.target && S.match) {
      const c = S.save.kind === "m" ? S.match.minerals[0] : S.match.rocks[0];
      if (c) S.save.target = c.id;
    }
    render();
  },
  saveTarget(id) { S.save.target = id; S.save.mode = "attach"; render(); },
  saveSearch(v) { S.save.q = v; render(); },
  saveField(k, v) {
    if (k === "nameAr" || k === "nameEn") { S.save[k] = v; return; }
    S.save.fields = S.save.fields || {};
    S.save.fields[k] = v;
  },
  saveEntry() {
    const sp = S.save || blankSave();
    const kind = sp.kind === "m" ? "m" : "r";
    const f = S.match && S.match.f;
    if (!f) { S.flash = L("لا توجد صورة محسوبة يمكن حفظها.", "There is no measured photo to save."); render(); return; }
    if (sp.mode === "attach" && !sp.target) { S.flash = L("اختر النوع أولًا.", "Pick the type first."); render(); return; }
    const fields = cleanFields(sp.fields);
    if (sp.editing) {
      const e = entryById(sp.editing);
      if (e) {
        e.kind = kind; e.target = sp.mode === "new" ? "" : (sp.target || "");
        e.nameAr = String(sp.nameAr || "").trim().slice(0, 60);
        e.nameEn = String(sp.nameEn || "").trim().slice(0, 60);
        e.fields = fields;
        e.updatedAt = new Date().toISOString();
        ulibStore();
        S.flash = L("تم التعديل.", "Updated.");
      }
    } else {
      ULIB.entries.push({
        id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        kind: kind,
        target: sp.mode === "new" ? "" : (sp.target || ""),
        nameAr: String(sp.nameAr || "").trim().slice(0, 60),
        nameEn: String(sp.nameEn || "").trim().slice(0, 60),
        fields: fields,
        feat: f.slice(0),
        thumb: (S.shot && S.shot.thumb) || "",
        ownerId: PART.owner, updatedAt: new Date().toISOString(),
        added: Date.now()
      });
      ulibStore();
      S.flash = L("تم الحفظ في مكتبتك، وأصبحت مرجعًا في المطابقة.", "Saved to your library and now a reference in the match.");
    }
    if (S.match) S.match = { f: S.match.f, rocks: rankPhoto(S.match.f, "r", 3), minerals: rankPhoto(S.match.f, "m", 3) };
    S.save = blankSave();
    navTo(S.shot ? "result" : "mylib", { replace: true });
  },
  cancelSave() { S.save = blankSave(); navTo(S.shot ? "result" : "mylib", { replace: true }); },
  editEntry(id) {
    const e = entryById(id);
    if (!e) return;
    S.save = {
      kind: e.kind === "m" ? "m" : "r",
      mode: e.target ? "attach" : "new",
      target: e.target || "",
      nameAr: e.nameAr || "", nameEn: e.nameEn || "",
      fields: Object.assign({}, e.fields || {}),
      editing: e.id, q: "", thumb: e.thumb || ""
    };
    navTo("save");
  },
  delEntry(id) {
    const e = entryById(id);
    if (!e) return;
    if (!confirm(L("تحذف العينة دي؟", "Delete this sample?"))) return;
    ULIB.entries = ULIB.entries.filter(z => z.id !== id);
    tombstone("userlib", id);
    ulibStore(); persist();
    if (S.match) S.match = { f: S.match.f, rocks: rankPhoto(S.match.f, "r", 3), minerals: rankPhoto(S.match.f, "m", 3) };
    S.flash = L("تم الحذف.", "Deleted.");
    render(true);
  }
});


/* ---------- the frozen identifier ----------
   The DINOv2 ranking proposes; the field-test questions settle it. Everything runs in this tab.
   If the model does not load, or throws at any point, this section stays silent and the page keeps the
   matcher above: the identification never depends on the model arriving. */
const RKV = {
  yes: ["نعم", "Yes"], no: ["لا", "No"], weak: ["فوران ضعيف", "Fizzes weakly"],
  heavy: ["ثقيل", "Heavy"], normal: ["عادي", "Normal"], light: ["خفيف", "Light"],
  scratches_glass: ["يخدش الزجاج", "Scratches glass"], nail_scratches: ["المسمار يخدشه", "A nail scratches it"],
  banded: ["مخطّط أو مطبّق", "Banded or layered"], massive: ["كتلي", "Massive"],
  visible: ["الحبيبات ظاهرة", "Grains visible"], too_fine: ["الحبيبات أدقّ من أن تُرى", "Grains too fine to see"],
  dark: ["بلورات داكنة", "Dark crystals"], light_crystals: ["بلورات فاتحة", "Light crystals"],
  mixed: ["مختلطة", "Mixed"], none: ["لا بلورات ظاهرة", "No visible crystals"],
  greasy: ["دهني أو صابوني", "Greasy or soapy"], gritty: ["خشن حبيبي", "Gritty"], dry: ["جاف", "Dry"],
  very_large: ["كبيرة جدًا، سنتيمترات ومتفاوتة", "Very large, centimetres and uneven"],
  colourless: ["بلا لون", "Colourless"], white: ["أبيض", "White"], grey: ["رمادي", "Grey"],
  black: ["أسود", "Black"], brown: ["بنّي", "Brown"], red: ["أحمر", "Red"], green: ["أخضر", "Green"],
  yellow: ["أصفر", "Yellow"], pink: ["وردي", "Pink"]
};
function rk(a, e) { return ar() ? a : e; }
function rkv(v) { const p = RKV[v] || [v, v]; return rk(p[0], p[1]); }
/* answers belong to the question that asked them: the same value word means different things under different
   properties, so shade gets its own dark and light rather than borrowing the crystal wording */
const RKV_BY = {
  shade: { dark: ["داكن", "Dark"], light: ["فاتح", "Light"] },
  crystal: { dark: ["بلورات داكنة", "Dark crystals"], light: ["بلورات فاتحة", "Light crystals"], mixed: ["مختلطة", "Mixed"], none: ["لا بلورات ظاهرة", "No visible crystals"] },
  heft: { heavy: ["ثقيل", "Heavy"], normal: ["عادي", "Normal"], light: ["خفيف", "Light"] },
  crystalsize: { very_large: ["كبيرة جدًا، سنتيمترات ومتفاوتة", "Very large, centimetres and uneven"],
                 normal: ["أصغر وأكثر تساويًا", "Smaller and more even"] }
};
function rkvFor(prop, v) {
  const o = RKV_BY[prop] && RKV_BY[prop][v];
  return o ? rk(o[0], o[1]) : rkv(v);
}
function rkQ(prop) {
  const q = window.RockModel && RockModel.questions();
  const o = q && q[prop];
  if (!o || !(o.ar || o.en)) return { q: "", why: "" };   // never show the raw property key
  return { q: ar() ? (o.ar || o.en) : (o.en || o.ar), why: ar() ? (o.why_ar || o.why || "") : (o.why || "") };
}
function rkName(t) { return window.RockModel ? RockModel.nameOf(t, ar() ? "ar" : "en") : t; }

function startRock(tok, img, w, h) {
  if (!window.RockModel || !window.RockIDIdentify) return;
  S.rock = { loading: true, pct: 0, failed: false, pool: null, asked: [], q: null, conf: null, outcome: null, top3: null, hist: [] };
  if (S.route !== "rock") navTo("rock", { noRender: true, replace: S.route === "result" });
  RockModel.load(function (p) { if (tok === S.req && S.rock) { S.rock.pct = p; render(); } })
    .then(function (ok) {
      if (tok !== S.req || !S.rock) return;
      if (!ok) { S.rock.loading = false; S.rock.failed = true; render(); return; }
      return RockModel.identify(img, w, h).then(function (r) {
        if (tok !== S.req || !S.rock) return;
        S.rock.loading = false;
        S.rock.top3 = r.top3.map(function (c) { return c.type; });
        const pool = r.candidates.filter(function (c) { const p = RockModel.props()[c.type]; return p && p.kind === "rock"; }).slice(0, 6);
        S.rock.pool = pool; S.rock.startPool = pool.length;
        rockStep();
        render();
      });
    })
    .catch(function () { if (tok === S.req && S.rock) { S.rock.loading = false; S.rock.failed = true; render(); } });
}

/* one step of the loop: ask the question that best splits what is left, or settle */
function rockStep() {
  const R = S.rock; if (!R || !R.pool) return;
  if (R.pool.length === 1) {
    const cf = RockModel.confirm(R.pool[0].type, R.asked, R.top3);
    if (cf) { R.conf = cf; R.q = cf.prop; }
    else { R.q = null; R.outcome = "answer"; }
    return;
  }
  if (R.pool.length === 0) { R.q = null; R.outside = true; R.outcome = "decline"; return; }
  const prop = R.asked.length < 6 ? RockModel.next(R.pool, R.asked) : null;
  if (!prop) { R.q = null; R.outcome = "decline"; return; }
  R.q = prop;
}

function rockSnapshot(R) {
  R.hist = R.hist || [];
  R.hist.push(JSON.stringify({ pool: R.pool, asked: R.asked, q: R.q, conf: R.conf, outcome: R.outcome,
    outside: !!R.outside, confAsked: !!R.confAsked, confSkipped: !!R.confSkipped }));
}
function rockUndo() {
  const R = S.rock; if (!R || !R.hist || !R.hist.length) return;
  const prev = JSON.parse(R.hist.pop());
  Object.assign(R, prev); render();
}
function rockRetry() {
  if (!S.photo) { App.go("capture"); return; }
  const img = new Image();
  img.onload = function () { startRock(++S.req, img, img.naturalWidth, img.naturalHeight); render(); };
  img.onerror = function () { S.flash = t("capture_badfile"); render(); };
  img.src = S.photo;
}
function rockAnswer(prop, val) {
  const R = S.rock; if (!R || R.q !== prop) return;
  rockSnapshot(R);
  if (R.conf && R.conf.prop === prop) {
    R.outcome = (val === R.conf.expected) ? "answer" : "decline";
    R.outside = (R.outcome === "decline");
    R.confAsked = true;                       // the person answered this one too
    R.q = null; R.conf = null; render(); return;
  }
  R.asked.push(prop);
  const kept = RockModel.apply(R.pool, prop, val);
  R.pool = kept || [];
  rockStep();
  render();
}
function rockSkip() {
  const R = S.rock; if (!R || !R.q) return;
  rockSnapshot(R);
  /* "I don't know" is information about the question, not a verdict: move to the next
     question that can still split the pool, and only decline when none is left. */
  if (R.conf && R.conf.prop === R.q) {
    R.conf = null; R.confSkipped = true; R.outcome = "answer"; R.q = null; render(); return;
  }
  R.asked.push(R.q);
  R.q = null;
  rockStep();
  render();
}
Object.assign(App, { rockAnswer: rockAnswer, rockSkip: rockSkip, rockUndo: rockUndo, rockRetry: rockRetry });

function rockCard() {
  const R = S.rock;
  if (R.failed) return '<section class="panel"><p class="small">' + esc(rk("لم يكتمل تحميل نموذج التعرّف. النتيجة أعلاه من مطابقة الصور، وتعمل كما هي.", "The identification model did not load. The result above comes from photo matching and still works.")) + '</p></section>';
  if (R.loading) {
    const pct = Math.round((R.pct || 0) * 100);
    // after the bytes are in, the model still has to be prepared on the device: say so instead of sitting at 100%
    const line = pct >= 100
      ? esc(rk("جارٍ تجهيز النموذج على الجهاز…", "Preparing the model on the device…"))
      : esc(rk("يُنزّل نموذج التعرّف مرة واحدة (نحو 25 ميغابايت)، ثم يعمل دون اتصال", "The model downloads once (about 25 MB), then works offline"));
    return '<section class="panel"><h3>' + line + '</h3>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div><p class="small">' + pct + '%</p></section>';
  }
  if (R.outcome === "answer" && R.pool && R.pool[0]) {
    const t0 = R.pool[0].type;
    return '<section class="panel"><h3>' + esc(rk("النتيجة", "Result")) + '</h3>' +
      '<p class="big">' + esc(rkName(t0)) + '</p>' +
      '<p class="small">' + esc(rk("رشّحتها الصورة، وأكّدتها إجاباتك عن الأسئلة.", "The photo proposed it, your answers confirmed it.")) + '</p>' +
      '<button class="btn" onclick="App.retake()">' + esc(rk("صورة أخرى", "Another photo")) + '</button></section>';
  }
  if (R.outcome === "decline") {
    const outside = R.outside ? '<p class="small">' + esc(rk("هذا النوع قد لا يكون ضمن المكتبة.", "This type may not be in the library.")) + '</p>' : "";
    const cands = (R.pool && R.pool.length ? R.pool : (R.top3 || []).map(function (t) { return { type: t }; })).slice(0, 3);
    return '<section class="panel"><h3>' + esc(rk("لم تحسمه الصورة ولا الأسئلة", "The photo and the questions did not settle it")) + '</h3>' +
      outside + '<p class="small">' + esc(rk("ضيّقت الصورة الاحتمال إلى أنواع قليلة، ولم تكفِ إجاباتك للفصل بينها. هذه أقرب الاحتمالات، ويمكن أن تحسمها صورة أوضح في ضوء النهار.", "The photo narrowed it to a few types and your answers could not separate them. These are the closest candidates; a clearer photo in daylight may settle it.")) + '</p>' +
      '<p>' + esc(rk("أقرب الاحتمالات", "Closest candidates")) + ': ' + cands.map(function (c) { return esc(rkName(c.type)); }).join(" · ") + '</p>' +
      '<button class="btn" onclick="App.retake()">' + esc(rk("صورة أخرى", "Another photo")) + '</button></section>';
  }
  if (R.q) {
    const Q = rkQ(R.q), QS = (window.RockModel && RockModel.questions()) || {}, vals = R.conf ? [R.conf.expected, "__other"] : ((QS[R.q] || {}).vals || ["yes", "no"]);
    let b = '<section class="panel"><h3>' + esc(Q.q) + '</h3>' + (Q.why ? '<p class="small">' + esc(Q.why) + '</p>' : '');
    for (const v of vals) {
      // the second button must name the answer it actually is, not repeat the first button's word
      const alt = v === "__other" ? (((QS[R.q] || {}).vals || []).filter(function (x) { return x !== R.conf.expected; })[0] || "no") : null;
      const label = rkvFor(R.q, v === "__other" ? alt : v);
      b += '<button class="btn" onclick="App.rockAnswer(\'' + R.q + '\',\'' + v + '\')">' + esc(label) + '</button>';
    }
    b += '<button class="btn ghost" onclick="App.rockSkip()">' + esc(rk("لا أعرف", "I don't know")) + '</button></section>';
    return b;
  }
  return "";
}

/* ---------- render stub ----------
   ?stub=question|answer|decline|outside paints the identification screens with a fixed state so they can be
   captured without running the model. It is only reachable from the query string, never from the normal flow,
   and it never touches a real photo or a real answer. */
(function () {
  const m = /[?&]stub=(question|answer|decline|outside)\b/.exec(location.search);
  if (!m) return;
  const S5 = {
    question: { top3: ["gabbro", "dolerite", "norite"], pool: [{ type: "gabbro", score: 3.1 }, { type: "dolerite", score: 2.4 }], asked: [], q: "fizz", conf: null, outcome: null },
    answer: { top3: ["gabbro", "dolerite", "norite"], pool: [{ type: "gabbro", score: 3.1 }], asked: ["fizz", "magnet", "grainvis"], q: null, conf: null, outcome: "answer" },
    decline: { top3: ["gneiss", "schist", "phyllite"], pool: [{ type: "gneiss", score: 2.9 }, { type: "schist", score: 2.8 }, { type: "phyllite", score: 2.6 }], asked: ["banding", "grainvis"], q: null, conf: null, outcome: "decline", outside: false },
    outside: { top3: ["granite", "pegmatite", "syenite"], pool: [], asked: ["banding", "grainvis", "fizz"], q: null, conf: null, outcome: "decline", outside: true }
  };
  function boot() { setTimeout(function () {
    const st = S5[m[1]], p = (PHOTOS || [])[0];
    S.photo = p; S.shot = { url: p, w: 0, h: 0 }; S.match = null; S.answer = null; S.busy = false; S.stage = 3;
    S.rock = Object.assign({ loading: false, pct: 1, failed: false }, st);
    navTo("rock", { replace: true });
  }, 1200); }
  if (document.readyState === "complete") boot(); else window.addEventListener("load", boot);
})();

/* ---------- benchmark hook (?bench=1 only) ----------
   test/benchmark/run.js drives the real pipeline headlessly through this. It is
   inert without the query flag and exposes no user data: it runs one supplied
   photo and reports the ranked candidates and pool outcome. */
if (/[?&]bench=1\b/.test(location.search)) {
  window.__lithosBench = {
    ready: true,
    identify: function (dataUrl) {
      return new Promise(function (resolve) {
        const t0 = Date.now();
        setPhoto(dataUrl);
        const timer = setInterval(function () {
          const R = S.rock;
          const done = R && !R.loading && (R.failed || R.outcome || R.q || (R.pool && R.pool.length <= 1));
          if (done || Date.now() - t0 > 90000) {
            clearInterval(timer);
            resolve({
              ranked: (R && R.top3) || [],
              pool: R && R.pool ? R.pool.map(c => c.type) : [],
              outcome: !R || R.failed ? "error" : (R.outcome === "decline" || (R.pool && !R.pool.length) ? "decline" : "answer"),
              matchRocks: S.match && S.match.rocks ? S.match.rocks.map(c => c.id) : []
            });
          }
        }, 250);
      });
    }
  };
}

/* ---------- the identify flow's own screen ---------- */
function rockFamily(t) {
  try {
    const p = window.RockModel && RockModel.props();
    const fam = window.RockIDIdentify && p && p[t] ? RockIDIdentify.familyOf(p[t]) : "";
    const arf = window.RockIDIdentify && RockIDIdentify.FAMILY_AR;
    return fam ? ((arf && arf[fam]) || fam) : "";
  } catch (e) { return ""; }
}
function viewRock() {
  const R = S.rock || {};
  let h = '<div class="grid"><section class="panel" spellcheck="false" style="padding-bottom:96px">';
  if (S.photo) h += '<img class="shot" src="' + S.photo + '" alt="' + esc(rk("صورة العينة التي التقطتها", "Your specimen photo")) + '">';
  h += qualityNote();
  if (R.failed) {
    h += '<p class="small" role="alert">' + esc(rk("لم يكتمل تحميل نموذج التعرّف (قد يكون الاتصال ضعيفًا). صورتك محفوظة هنا، ويمكنك إعادة المحاولة أو التصوير من جديد.", "The identification model did not load (the connection may be weak). Your photo is kept here; retry, or take another photo.")) + '</p>' +
      '<div class="row" style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.rockRetry()">' + esc(rk("إعادة المحاولة", "Try again")) + '</button>' +
      '<button class="btn ghost" onclick="App.retake()">' + esc(rk("صورة أخرى", "Another photo")) + '</button></div>';
  } else if (R.loading) {
    const pct = Math.round((R.pct || 0) * 100);
    h += '<h3>' + esc(pct >= 100 ? rk("جارٍ تجهيز النموذج على الجهاز…", "Preparing the model on the device…") : rk("يُنزّل نموذج التعرّف مرة واحدة (نحو 25 ميغابايت)، ثم يعمل دون اتصال", "The model downloads once (about 25 MB), then works offline")) + '</h3>' +
      '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div><p class="small" role="status" aria-live="polite">' + pct + '%</p>';
  } else if (R.outcome === "answer" && R.pool && R.pool[0]) {
    const t0 = R.pool[0].type, fam = rockFamily(t0);
    h += '<h1 style="font-size:40px;line-height:1.15;margin:16px 0 2px;font-weight:800">' + esc(rkName(t0)) + '</h1>';
    if (fam) h += '<p style="margin:0 0 8px;font-size:15px;opacity:.75">' + esc(fam) + '</p>';
    const nq = (R.asked || []).length + (R.confAsked ? 1 : 0), start = R.startPool || nq + 1;
    const how = R.confSkipped
      ? rk("رشّحتها الصورة والأسئلة، لكن سؤال التأكيد تُرك دون إجابة، فالنتيجة غير مؤكدة بعد.",
           "The photo and questions proposed it, but the confirmation question was skipped, so this is not confirmed yet.")
      : nq === 0
      ? rk("رشّحتها الصورة وحدها؛ لم تُسأل أسئلة تأكيد.", "The photo alone proposed it; no confirmation questions were asked.")
      : nq >= 3
      ? rk("ضيّقت الصورة الاحتمال إلى " + start + " أنواع، وحسمتها إجاباتك عن " + nq + " أسئلة.",
           "The photo narrowed it to " + start + " types, and your answers to " + nq + " questions settled it.")
      : rk("رشّحتها الصورة، وأكّدها " + (nq === 1 ? "سؤال واحد" : nq + " سؤالين") + ".",
           "The photo proposed it, and " + (nq === 1 ? "one question" : nq + " questions") + " confirmed it.");
    const alts = (R.top3 || []).filter(function (x) { return x !== t0; }).slice(0, 2);
    h += '<p class="small">' + esc(how) + '</p>' +
      (alts.length ? '<p class="small">' + esc(rk("احتمالات قريبة أخرى: ", "Other close candidates: ")) +
        alts.map(function (x) { return '<button class="chip" onclick="App.openRock(\'' + x + '\')">' + esc(rkName(x)) + '</button>'; }).join(" ") + '</p>' : "") +
      '<p class="small">' + esc(t("result_honest")) + '</p>' +
      '<div class="row" style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.retake()">' + esc(rk("صورة أخرى", "Another photo")) + '</button>' +
      '<button class="btn ghost" onclick="App.openRock(\'' + t0 + '\')">' + esc(rk("صفحة النوع", "Type page")) + '</button>' +
      '<button class="btn ghost" onclick="App.shareCard()">' + esc(rk("بطاقة مشاركة", "Share card")) + '</button>' +
      '<button class="btn ghost" onclick="App.pdfReport()">' + esc(rk("تقرير PDF", "PDF report")) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'compare\')">' + esc(rk("قارن", "Compare")) + '</button>' +
      '<button class="btn ghost" onclick="App.go(\'correct\')">' + esc(rk("تصحيح", "Correct")) + '</button></div>';
  } else if (R.outcome === "decline") {
    const cands = (R.pool && R.pool.length ? R.pool : (R.top3 || []).map(function (t) { return { type: t }; })).slice(0, 3);
    h += '<h3 style="margin:14px 0 6px">' + esc(rk("لم تحسمه الصورة ولا الأسئلة", "The photo and the questions did not settle it")) + '</h3>' +
      '<p class="small">' + esc(rk("ضيّقت الصورة الاحتمال إلى أنواع قليلة لم تفصل بينها إجاباتك، وقد تحسمها صورة أوضح في ضوء النهار.", "The photo narrowed it to a few types and your answers could not separate them. A clearer photo in daylight may settle it.")) + '</p>' +
      (R.outside ? '<p class="small">' + esc(rk("هذا النوع قد لا يكون ضمن المكتبة.", "This type may not be in the library.")) + '</p>' : "") +
      '<p style="margin:10px 0 2px">' + esc(rk("أقرب الاحتمالات", "Closest candidates")) + '</p>' +
      '<div class="chips" style="margin:6px 0 0">' + cands.map(function (c) {
        return '<button class="chip" onclick="App.openRock(\'' + c.type + '\')">' + esc(rkName(c.type)) + '</button>'; }).join("") + '</div>' +
      '<p class="small">' + esc(t("result_honest")) + '</p>' +
      '<div class="row" style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">' +
      '<button class="btn" onclick="App.toTests()">' + esc(t("confirm_tests")) + '</button>' +
      '<button class="btn ghost" onclick="App.retake()">' + esc(rk("صورة أخرى", "Another photo")) + '</button></div>';
  } else if (R.q) {
    const Q = rkQ(R.q), QS = (window.RockModel && RockModel.questions()) || {};
    if (!Q.q) {
      // the question text has not arrived yet (or failed): show a neutral line, never the raw property key
      h += '<p class="small">' + esc(rk("جارٍ تحضير السؤال…", "Preparing the question…")) + '</p>';
      h += '</section></div>';
      return h;
    }
    const vals = R.conf ? [R.conf.expected, "__other"] : ((QS[R.q] || {}).vals || ["yes", "no"]);
    const qn = (R.asked || []).length + 1, left = R.pool ? R.pool.length : 0;
    h += '<p class="small" role="status">' + esc(R.conf
      ? rk("سؤال تأكيد أخير", "One last confirmation question")
      : rk("سؤال " + qn + " · تبقّى " + left + " احتمالات", "Question " + qn + " · " + left + " candidates left")) + '</p>';
    h += '<h3 style="margin:14px 0 6px">' + esc(Q.q) + '</h3>' + (Q.why ? '<p class="small">' + esc(Q.why) + '</p>' : "");
    for (const v of vals) {
      // the second button must name the answer it actually is, not repeat the first button's word
      const alt = v === "__other" ? (((QS[R.q] || {}).vals || []).filter(function (x) { return x !== R.conf.expected; })[0] || "no") : null;
      const label = rkvFor(R.q, v === "__other" ? alt : v);
      h += '<button class="btn" style="margin-top:8px" onclick="App.rockAnswer(\'' + R.q + '\',\'' + v + '\')">' + esc(label) + '</button>';
    }
    h += '<button class="btn ghost" style="margin-top:8px" onclick="App.rockSkip()">' + esc(rk("لا أعرف", "I don't know")) + '</button>';
    if (R.hist && R.hist.length) h += '<button class="btn ghost" style="margin-top:8px" onclick="App.rockUndo()">' +
      esc(rk("رجوع للسؤال السابق", "Back to the previous question")) + '</button>';
  }
  h += '</section>';
  if ((R.outcome === "answer" || R.outcome === "decline") && S.match && S.shot) h += saveCard();
  h += '</div>';
  return h;
}

/* Updates are handled by the one shared mechanism in update.js (waiting worker ->
   user-visible refresh prompt -> reload only on acceptance). The old build-probe
   fetch + cache-delete + unregister flow that competed with it is gone. */

/* the keyboard changes the visual viewport, not the layout viewport: follow the one that moves,
   so a composer stays on the keyboard instead of hanging in the middle of the screen */
(function () {
  function vv() {
    const v = window.visualViewport;
    /* only a viewport that has clearly shrunk is a keyboard. Some in-app browsers report a
       permanently short visual viewport, and following that leaves a dead band under the composer. */
    const open = !!(v && v.height && v.height < window.innerHeight - 80);
    const h = open ? v.height : window.innerHeight;
    document.documentElement.style.setProperty("--vvh", Math.round(h) + "px");
    document.documentElement.classList.toggle("kbopen", open);
  }
  vv();
  if (window.visualViewport) { visualViewport.addEventListener("resize", vv); visualViewport.addEventListener("scroll", vv); }
  window.addEventListener("resize", vv);
  window.addEventListener("orientationchange", vv);
})();

/* ---- the bottom bar steps aside while the page is read downward, and returns on the way up.
   It always returns near the top, at the end of the page, and whenever a screen is drawn. ---- */
(function () {
  var last = 0, acc = 0, hidden = false;
  function set(v) {
    if (v === hidden) return;
    hidden = v;
    document.body.setAttribute("data-nav", v ? "0" : "1");
  }
  function reset() {
    last = window.scrollY || document.documentElement.scrollTop || 0;
    acc = 0;
    set(false);
  }
  window.__navReset = reset;
  reset();
  window.addEventListener("scroll", function () {
    var y = window.scrollY || document.documentElement.scrollTop || 0;
    var dy = y - last;
    last = y;
    var room = document.documentElement.scrollHeight - window.innerHeight - y;
    if (y < 48 || room < 64) { acc = 0; set(false); return; }
    acc = dy > 0 ? Math.max(0, acc) + dy : Math.min(0, acc) + dy;
    if (acc > 36) set(true);
    else if (acc < -18) set(false);
  }, { passive: true });
})();
