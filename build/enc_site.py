# -*- coding: utf-8 -*-
"""Generates the whole encyclopedia from app/data.json (run from the repo root, after build/tier2/*.py merged the tier2 key):
  enc/index.html            front door: search + two ways in
  enc/minerals/index.html   minerals grouped by chemical class
  enc/rocks/index.html      rocks grouped igneous / sedimentary / metamorphic
  enc/m/<id>/index.html     one article per mineral (library minerals and tier-two minerals alike)
  enc/r/<id>/index.html     one article per rock
  enc/more/index.html       redirect to the minerals index
The identifier never reads d['tier2']; only this site does."""
import json, re, html, os, shutil
d = json.load(open('app/data.json'))
E = lambda x: html.escape(str(x), quote=True)
AR = str.maketrans('0123456789', '0123456789')   # the user's rule: western digits in Arabic body copy too
def an(t):
    def one(m):
        g = m.group(0)
        return g if '.' in g else ('{:,}'.format(int(g)) if len(g) > 3 else g)
    return re.sub(r'\d+(?:\.\d+)?', one, str(t))

# formulas are written the same way everywhere: every digit that follows an element or a bracket
# becomes a real subscript, so SiO2 on an article page reads like NaAlSi₃O₈ in the index row.
SUB = str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')
def fsub(x):
    return re.sub(r'(?<=[A-Za-z\)\]])(\d+)', lambda m: m.group(1).translate(SUB), str(x or ''))
def num(v): return an('%g' % v)
def rng(a, b):
    if a is None or b is None: return None
    return num(a) if a == b else num(a) + ' إلى ' + num(b)
def rngen(a, b):
    if a is None or b is None: return None
    return '%g' % a if a == b else '%g–%g' % (a, b)
LAB = d['labels']; L = d['long']; T2 = d.get('tier2', [])
FRAC = {'conchoidal': ('محاري', 'conchoidal'), 'uneven': ('غير مستوٍ', 'uneven'), 'splintery': ('شظوي', 'splintery'), 'hackly': ('مسنّن', 'hackly'), 'earthy': ('ترابي', 'earthy'), 'elastic': ('مرن', 'elastic'), 'flaky': ('رقائقي', 'flaky'), 'micaceous': ('رقائقي (ميكائي)', 'micaceous'), 'muscoviteceous': ('رقائقي (ميكائي)', 'micaceous'), 'uneven,earthy': ('غير مستوٍ، ترابي', 'uneven, earthy')}
def lab(kind, k): return LAB.get(kind, {}).get(k, {'ar': k, 'en': k})
CLASSES = [('silicates', 'السيليكات', 'Silicates', ['سيليكات']), ('carbonates', 'الكربونات', 'Carbonates', ['كربونات']),
           ('oxides', 'الأكاسيد والهيدروكسيدات', 'Oxides and hydroxides', ['أكسيد', 'هيدروكسيد', 'سيليكا مائية (شبه معدن)']),
           ('sulfides', 'الكبريتيدات', 'Sulfides', ['كبريتيد']), ('sulfates', 'الكبريتات', 'Sulfates', ['كبريتات']),
           ('halides', 'الهاليدات', 'Halides', ['هاليد']), ('phosphates', 'الفوسفات', 'Phosphates', ['فوسفات']),
           ('tungstates', 'التنجستات', 'Tungstates', ['تنجستات']), ('native', 'العناصر الحرة', 'Native elements', ['عنصر حر'])]
RCLS = [('نارية', 'الصخور النارية', 'Igneous rocks'), ('رسوبية', 'الصخور الرسوبية', 'Sedimentary rocks'), ('متحولة', 'الصخور المتحولة', 'Metamorphic rocks'), ('بركانية', 'الصخور البركانية', 'Volcanic rocks')]
# ---------------------------------------------------------------- normalised entries
def mineral_lib(m):
    st = [lab('streak', k) for k in m['streak']]; lu = [lab('lustre', k) for k in m['lustre']]
    fr = FRAC.get(m['fracture'])
    return dict(kind='m', id=m['id'], ar=m['ar'], en=m['en'], formula=m['formula'], group=m['group'], qid=m.get('qid'), tier2=False, alias=None,
        props=[('الصنف', m['group']), ('الصيغة', fsub(m['formula'])), ('النظام البلوري', m.get('system')), ('الصلابة (موس)', rng(m['hMin'], m['hMax'])),
               ('الوزن النوعي', rng(m['sgMin'], m['sgMax'])), ('اللون', m['coloursAr']), ('المخدش', '، '.join(x['ar'] for x in st)), ('اللمعان', '، '.join(x['ar'] for x in lu)),
               ('الانفصال', m.get('cleavageAr')), ('الكسر', fr[0] if fr else None), ('الهيئة', m['habitAr'])],
        lead=m.get('descAr'), tests=m.get('testsAr'), related=m.get('assoc', []))
RN = {'الصيغة'}
def mineral_t2(m):
    return dict(kind='m', id=m['id'], ar=m['ar'], en=m['en'], formula=m['formula'], group=m['group'], qid=m['qid'], tier2=True, alias=m.get('alias'), mineraloid=m.get('kind') == 'mineraloid',
        props=[('الصنف', m['group']), ('الصيغة', fsub(m['formula'])), ('النظام البلوري', m['system']), ('الصلابة (موس)', rng(m['hMin'], m['hMax'])), ('الوزن النوعي', rng(m['sgMin'], m['sgMax'])),
               ('اللون', m['colours']), ('المخدش', m['streak']), ('اللمعان', m['lustre']), ('الانفصال', m['cleavage']), ('الكسر', m['fracture']), ('الهيئة', m['habit']), ('معرّف ويكيداتا', m['qid'])],
        lead=None, tests=None, related=[], t2=m)
MINS = [mineral_lib(m) for m in d['minerals']] + [mineral_t2(m) for m in T2]
MBY = {m['id']: m for m in MINS}
def rock(r):
    km = [k for k in r['keyMinerals']]
    return dict(kind='r', id=r['id'], ar=r['ar'], en=r['en'], cls=r['cls'], sub=r.get('sub'), alias=r.get('alias'), keym=km, lead=r.get('descAr'), where=r.get('whereAr'), raw=r)
def rock2(r):
    return dict(kind='r', id=r['id'], ar=r['ar'], en=r['en'], cls=r['cls'], alias=r.get('alias'), keym=[], lead=r['lead'], where=None, raw=None, r2=r)
ROCKS = [rock(r) for r in d['rocks']] + [rock2(r) for r in d.get('rocks2', [])]
RBY = {r['id']: r for r in ROCKS}
def thumb_of(e):
    t = d['thumbs'].get(e['id'])
    return t if t and (e['kind'] == 'm' or e['id'] in d['rphotos'] or True) else None
def photo_of(e):
    if e['kind'] == 'm':
        if e['id'] in d['photos']: return ('m_%s.jpg' % e['id'])
    elif e['id'] in d['rphotos']: return ('r_%s.jpg' % e['id'])
    return None
from PIL import Image
def dims(name):
    for base in ('enc/', 'app/photos/'):
        if os.path.exists(base + name):
            w, h = Image.open(base + name).size; return w, h
    return 900, 900
PHNOTE = {
 'diamond': 'بلورة ألماس صغيرة داخل صخر الكمبرلايت (أنبوب مير)، وليست عيّنة يدوية منفصلة.',
 'opal': 'يظهر في الصورة مقياس رسم محروق بطول 1 سم.',
 'rutile': 'يظهر في الصورة مقياس رسم محروق بطول 1 سم.',
 'uraninite': 'الصورة للصنف البلوري الرمادي، وليست للبتشبلند الأسود. يظهر مقياس رسم محروق بطول 1 سم.',
 'stibnite': 'الصورة منزوعة التشبّع اللوني، فألوانها أقل من ألوان العيّنة الحقيقية.',
}
CROPNOTE = 'قُصَّت حافة الصورة لإزالة ملصق أو بطاقة تعريف، ولم يُعدَّل شيء من محتواها.'
for _i in ('diabase', 'monzonite', 'mudstone', 'phosphorite', 'dacite'): PHNOTE[_i] = CROPNOTE
PHNOTE.update({k: (v.get('ar') if isinstance(v, dict) else v) for k, v in d.get('photoNotes', {}).items()})
def note_of(e): return PHNOTE.get(e['id'], '')
def credit_of(e):
    return (d['credits'] if e['kind'] == 'm' else d['rcredits']).get(e['id'])
# ---------------------------------------------------------------- shared page parts
CSS = '''
@font-face{font-family:"Almarai";src:url(FDIRfonts/Almarai-400-arabic.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Almarai";src:url(FDIRfonts/Almarai-700-arabic.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:"Plex";src:url(FDIRfonts/Plex-Regular.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:"Plex";src:url(FDIRfonts/Plex-SemiBold.woff2) format("woff2");font-weight:600;font-display:swap}
@font-face{font-family:"Plex";src:url(FDIRfonts/Plex-Bold.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:"Montserrat";src:url(FDIRfonts/Montserrat-latin.woff2) format("woff2");font-weight:100 900;font-display:swap}
:root{--bg:#F4EDE1;--page:#F4EDE1;--surface:#FFFFFF;--bar:#F4EDE1;--ink:#14181D;--muted:#57493A;--line:#14181D;--hair:#E8DCC2;--card:#FFFFFF;--card2:#FFF1D6;--mat:#E3A008;--acc:#00776E;--accbg:#D9F2EE;--accent:#C62F24;--primary:#C62F24;--on-primary:#FFFFFF;--warn:#A63A00;--warnbg:#FFE0D6;--focus:#1450A0;--yellow:#E3A008;--coral:#C7502B;--coral-d:#C62F24;--teal:#0E7C5B;--blue:#1450A0;--pink:#B83A63;--on-vivid:#14181D;--bd:2.5px solid var(--line);--shc:#14181D;--sh:6px 6px 0 var(--shc);--sh-sm:3px 3px 0 var(--shc);--t1:#FFEDBE;--t2:#D9F2EE;--t3:#FFE0D9;--t4:#DCE8FF;--t5:#FFE3EE}
[data-theme="dark"]{--bg:#14181D;--page:#14181D;--surface:#2B241D;--bar:#14181D;--ink:#F4EDE1;--muted:#D8C9B0;--line:#F4EDE1;--hair:#4A4036;--card:#2B241D;--card2:#3A2F24;--mat:#E3A008;--acc:#3FD6C9;--accbg:#123B38;--accent:#FF8A7A;--primary:#E3A008;--on-primary:#14181D;--warn:#E3A008;--warnbg:#3D2E12;--focus:#E3A008;--shc:#000000;--t1:#3A2E12;--t2:#123B38;--t3:#3D1E1A;--t4:#1C2C4D;--t5:#3D2230}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:"Almarai","Noto Naskh Arabic","Segoe UI",system-ui,sans-serif;font-size:17px;line-height:1.95;overflow-x:hidden}
a{color:var(--acc);text-underline-offset:3px}
.w{max-width:680px;margin:0 auto;padding:0 18px 56px}
.bar{position:sticky;top:0;z-index:30;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;margin:0 -18px;background:var(--bg);border-bottom:1px solid var(--line);font-size:15px}
.bar a{text-decoration:none;color:var(--muted)}.bar a:hover{color:var(--acc)}.bar .crumb{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
h1,h2,h3{font-family:"Plex","Almarai",sans-serif;font-weight:700;line-height:1.4;margin:0}
h1{font-size:32px}h2{font-size:23px}h3{font-size:19px}
.lat{font-family:"Montserrat",system-ui,sans-serif;direction:ltr;unicode-bidi:isolate;display:inline-block}
.mut{color:var(--muted)}.sm{font-size:14.5px;line-height:1.8}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px}
.stack>*+*{margin-top:22px}
.sec{margin-top:30px}.sec>h2{margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--line)}
.sec h2 .n{font-family:"Almarai";font-size:15px;font-weight:700;color:var(--acc);background:var(--accbg);border-radius:999px;padding:1px 12px;margin-inline-start:10px;vertical-align:middle}
/* door */
.hero{padding:34px 0 10px}.hero p{margin:8px 0 0;color:var(--muted)}
.search{display:block;width:100%;margin:22px 0 8px;padding:15px 18px;border-radius:16px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit}
.search:focus{outline:2px solid var(--acc);outline-offset:1px}
.res{margin:0;padding:0;list-style:none}.res li a{display:flex;gap:12px;align-items:baseline;padding:11px 4px;border-bottom:1px solid var(--line);text-decoration:none;color:var(--ink)}
.res .k{font-size:12.5px;color:var(--acc);background:var(--accbg);border-radius:999px;padding:0 10px;flex:none}
.ways{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:20px}
.way{display:block;text-decoration:none;color:var(--ink);padding:24px 18px;border-radius:20px;background:var(--card);border:1px solid var(--line);min-height:150px}
.way:hover{border-color:var(--acc)}.way h2{font-size:27px}.way .c{display:block;margin-top:8px;color:var(--acc);font-weight:700}.way .s{display:block;margin-top:6px;color:var(--muted);font-size:14px;line-height:1.7}
.foot{margin-top:26px;color:var(--muted);font-size:14px}
/* indexes */
.row{display:flex;align-items:center;gap:14px;padding:11px 4px;border-bottom:1px solid var(--line);text-decoration:none;color:var(--ink)}
.row:last-child{border-bottom:0}.row:hover .an{color:var(--acc)}
.row img{width:56px;height:56px;border-radius:12px;object-fit:cover;flex:none;background:var(--card2)}
.row .tx{flex:1;min-width:0}.row .an{display:block;font-weight:700;font-size:18px;line-height:1.6}.row .en{display:block;font-size:13.5px;color:var(--muted);line-height:1.5}
.row .fm{font-size:13.5px;color:var(--muted);flex:none;max-width:42%;text-align:end;overflow-wrap:anywhere}
.grp{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:6px 14px;margin-top:12px}
.box.refb{border-color:var(--acc);background:var(--accbg)}
.badge.refb{background:var(--accbg);color:var(--acc);border:1px solid var(--acc)}
.note{background:var(--accbg);border-radius:14px;padding:11px 15px;font-size:14.5px;line-height:1.8;margin:14px 0}
.note a{font-weight:700}
.empty{display:none;color:var(--muted);padding:16px 4px}
/* article */
.head{padding:18px 0 4px}.head h1{margin:0}.head .en{display:block;font-size:19px;color:var(--muted);margin-top:2px}.head .fm{display:block;font-size:17px;margin-top:6px;color:var(--ink)}
.alias{font-size:14.5px;color:var(--muted);margin-top:6px}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.badge{font-size:13px;border:1px solid var(--line);border-radius:999px;padding:0 12px;color:var(--muted);background:var(--card)}
.ph{margin:18px 0 0}.ph img{display:block;width:100%;max-width:420px;height:auto;margin-inline:auto;border:6px solid var(--mat);border-radius:14px;background:var(--card2)}.ph figcaption{font-size:13px;color:var(--muted);margin-top:8px;line-height:1.7}
.lead{font-size:18.5px;line-height:2.05;margin:20px 0 0}
.box{border-radius:14px;padding:12px 16px;margin:16px 0;font-size:15.5px;line-height:1.9;background:var(--card2)}
.box.warn{background:var(--warnbg);border:1px solid var(--warn);color:var(--ink)}.box b{color:var(--warn)}
.props{margin:0;display:grid;gap:0}.pr{display:grid;grid-template-columns:8.5em 1fr;gap:12px;padding:9px 0;border-bottom:1px solid var(--line);font-size:16px;line-height:1.8}.pr:last-child{border-bottom:0}
.pr dt{color:var(--muted)}.pr dd{margin:0;overflow-wrap:anywhere}.pr dd.l{direction:ltr;unicode-bidi:isolate;text-align:start;font-family:"Montserrat",sans-serif;font-size:15px}
.txt p{margin:0 0 13px}.pending{color:var(--muted);font-size:15px;border:1px dashed var(--line);border-radius:12px;padding:10px 14px;margin:0}
.rf{font-size:11px;line-height:0;vertical-align:super;white-space:nowrap}.rf a{text-decoration:none;font-weight:700;padding:0 1px}.rf .ne{color:var(--warn)}
.srcs{margin:10px 0 0;padding-inline-start:1.5em;font-size:14.5px;line-height:1.85}.srcs li:target{background:var(--accbg);border-radius:8px}.srcs li{margin-bottom:5px}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chips a{border:1px solid var(--line);background:var(--card);border-radius:999px;padding:3px 14px;text-decoration:none;font-size:15px}
.spec img{width:100%;height:auto;border-radius:14px;margin:8px 0}
details.chk{margin-top:12px;font-size:14.5px}details.chk summary{cursor:pointer;color:var(--acc)}details.chk li{margin:6px 0}
@media (max-width:420px){h1{font-size:28px}.pr{grid-template-columns:7em 1fr}.ways{gap:10px}.way{padding:20px 14px}.way h2{font-size:24px}}
'''
THEME = '<script>(function(){try{var r=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");var t=(r.theme==="light"||r.theme==="dark")?r.theme:"light";document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>'
# ---------------------------------------------------------------- the language switch
# One stored choice, the same key the app and the landing use (rockid.web.v1). Every page in both
# editions carries the control and the twin link; a page opened in the other edition redirects to
# its twin, so one language holds across the whole site.
SW = '<div class="sw" role="group" aria-label="اللغة"><a href="#" data-sw="ar"%A%>العربية</a><a href="#" data-sw="en"%B%>English</a></div>'
SW_CSS = '''
.bar{flex-wrap:wrap}.bend{display:flex;align-items:center;gap:10px;flex:none}
.sw{display:flex;gap:2px;border:1px solid var(--line);border-radius:999px;padding:2px}
.sw a{font-size:12.5px;padding:2px 10px;border-radius:999px;text-decoration:none;color:var(--muted);line-height:1.6}
.sw a.on{background:var(--accbg);color:var(--acc);font-weight:700}
'''
SWJS = '''<script>(function(){function st(){try{return JSON.parse(localStorage.getItem("rockid.web.v1")||"{}")}catch(e){return{}}}
var p=location.pathname,isEn=/\\/enc\\/en\\//.test(p),twin=isEn?p.replace("/enc/en/","/enc/"):p.replace("/enc/","/enc/en/");
var s=st(),cur=isEn?"en":"ar";
[].forEach.call(document.querySelectorAll("[data-sw]"),function(a){a.className=(a.getAttribute("data-sw")===cur)?"on":"";
a.setAttribute("href",(a.getAttribute("data-sw")===cur)?p:twin);
a.setAttribute("aria-current",(a.getAttribute("data-sw")===cur)?"true":"false");
a.onclick=function(ev){ev.preventDefault();var w=a.getAttribute("data-sw");if(w===cur)return;
var r=st();r.lang=w;r.langChosen=true;try{localStorage.setItem("rockid.web.v1",JSON.stringify(r))}catch(e){}
location.href=(w==="en")?(isEn?p:p.replace("/enc/","/enc/en/")):(isEn?p.replace("/enc/en/","/enc/"):p)}})})();</script>'''
REDIR = '''<script>(function(){try{var r=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");
var m=/[?&]lang=(ar|en)/.exec(location.search);if(m){r.lang=m[1];r.langChosen=true;localStorage.setItem("rockid.web.v1",JSON.stringify(r));}
var want=(r.langChosen===true&&r.lang==="en")?"en":((r.langChosen===true)?"ar":""),p=location.pathname,isEn=/\\/enc\\/en\\//.test(p);
if(want==="en"&&!isEn)location.replace(p.replace("/enc/","/enc/en/")+location.hash);
else if(want==="ar"&&isEn)location.replace(p.replace("/enc/en/","/enc/")+location.hash);}catch(e){}})();</script>'''

import hashlib
from search_core import core as search_core_js
DVER = hashlib.sha256(open('app/data.json','rb').read()).hexdigest()[:8]
def acc(k, a, inner):
    return '<details class="acc" id="s-%s" open><summary><span>%s</span><i class="chev" aria-hidden="true"></i></summary><div class="accb">%s</div></details>' % (k, a, inner)
ACC_CSS = """sup.rf{font-size:12px;margin-inline-start:3px;line-height:0}sup.rf a{color:var(--acc);text-decoration:none;padding:2px 3px;border-radius:6px}sup.rf.part a{border-bottom:1px dashed var(--acc)}
.srcs li{margin:10px 0;line-height:1.8}.srcs .rk{display:inline-block;font-size:12px;border:1px solid var(--line);border-radius:999px;padding:0 8px;margin-inline-end:6px;color:var(--muted)}.srcs .bt{font-size:12px;color:var(--muted)}
.pop{position:fixed;inset-inline:12px;bottom:12px;z-index:50;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px;box-shadow:0 8px 30px rgba(0,0,0,.35);font-size:14px;line-height:1.8;max-height:50vh;overflow:auto}.pop a{word-break:break-all}.pop .x{float:inline-end;background:none;border:0;color:var(--muted);font-size:18px}
.acc{margin-top:12px;border:1px solid var(--line);border-radius:16px;background:var(--card);overflow:hidden}
.acc>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;padding:12px 18px;font-size:21px;font-weight:700;cursor:pointer;-webkit-tap-highlight-color:transparent}
.acc>summary::-webkit-details-marker{display:none}
.acc>summary:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
.chev{flex:none;width:10px;height:10px;border-inline-end:2.5px solid var(--acc);border-bottom:2.5px solid var(--acc);transform:rotate(45deg);transition:transform .2s;margin-inline-end:4px}
.acc[open]>summary .chev{transform:rotate(-135deg)}
.acc[open]>summary{border-bottom:1px solid var(--line)}
.accb{padding:6px 18px 16px}
.ver{margin:36px 0 8px;font-size:12px;color:var(--muted);text-align:center}
"""
ACC_JS = """<script>(function(){var ds=[].slice.call(document.querySelectorAll("details.acc"));if(!ds.length)return;var key="enc-open:"+location.pathname;function openOnly(d){ds.forEach(function(x){x.open=(x===d)})}
function fromHash(){var h=decodeURIComponent(location.hash.slice(1));var d=h&&document.getElementById(h);return d&&d.classList&&d.classList.contains("acc")?d:null}
var st=null;try{st=sessionStorage.getItem(key)}catch(e){}
var t=fromHash()||(st&&document.getElementById(st));ds.forEach(function(x){x.open=false});if(t&&t.classList.contains("acc")){t.open=true;if(fromHash())setTimeout(function(){t.scrollIntoView()},0)}
ds.forEach(function(d){d.addEventListener("toggle",function(){if(d.open){ds.forEach(function(x){if(x!==d)x.open=false});try{sessionStorage.setItem(key,d.id)}catch(e){}}else{try{if(sessionStorage.getItem(key)===d.id)sessionStorage.removeItem(key)}catch(e){}}})});
addEventListener("hashchange",function(){var d=fromHash();if(d){openOnly(d);d.scrollIntoView()}})})();</script>"""
CITE_JS = """<script>(function(){var pop=null;function close(){if(pop){pop.remove();pop=null}}document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("sup.rf a[href^='#s']");if(!a){if(pop&&!e.target.closest(".pop"))close();return}var li=document.getElementById(a.getAttribute("href").slice(1));if(!li)return;e.preventDefault();close();pop=document.createElement("div");pop.className="pop";pop.setAttribute("role","dialog");pop.innerHTML='<button class="x" aria-label="إغلاق">✕</button>'+li.innerHTML;document.body.appendChild(pop);pop.querySelector(".x").onclick=close});document.addEventListener("keydown",function(e){if(e.key==="Escape")close()})})();</script>"""
SW_JS = '<script>if("serviceWorker" in navigator){addEventListener("load",function(){navigator.serviceWorker.register(SWPATH,{updateViaCache:"none"}).then(function(r){r.update()}).catch(function(){})})}</script>'
DENSE_CSS = '\n/* phones: the long lists should show more than one row per screen. Type and padding step down,\n   nothing is hidden, and the desktop layout is untouched. */\n@media (max-width:640px){\n  .hero{padding:18px 0 4px}\n  .hero h1{font-size:22px;line-height:1.22}\n  .sm{font-size:12px;line-height:1.5}\n  .hero p{font-size:13.5px;line-height:1.5;margin-top:4px}\n  .note{padding:8px 11px;font-size:12px;line-height:1.55;margin:9px 0;border-radius:11px}\n  .note a{font-weight:700}\n  .search{margin:11px 0 5px;padding:10px 13px;border-radius:12px;font-size:15px}\n  .sec{margin-top:16px}\n  .sec>h2{font-size:15.5px;margin-bottom:5px;padding-bottom:5px}\n  .sec h2 .n{font-size:12px;padding:0 8px;margin-inline-start:7px}\n  .grp{padding:3px 9px;border-radius:13px;margin-top:7px}\n  .row{gap:9px;padding:6px 2px}\n  .row img{width:40px;height:40px;border-radius:9px}\n  .row .an{font-size:14.5px;line-height:1.4}\n  .row .en,.row .fm{font-size:11.5px;line-height:1.3}\n  .row .fm{max-width:38%}\n  .res li a{padding:7px 2px;gap:8px}\n  .res .k{font-size:11px;padding:0 8px}\n  .badge{font-size:11.5px;padding:0 9px}\n  .ver{margin-top:14px}\n}\n'
BTN_CSS = '\n/* one button system, encyclopedia: every tappable pill is at least 44px tall and fully rounded */\n.chips a{min-height:44px;display:inline-flex;align-items:center;border-radius:999px;padding:6px 14px}\n.sw a{min-height:44px;display:inline-flex;align-items:center;border-radius:999px;padding:2px 12px}\n.badge{min-height:26px;display:inline-flex;align-items:center;border-radius:999px}\n'
PRESS_CSS = '\n/* press: no grey tap flash and no square outline; a short scale on the pills */\nhtml{-webkit-tap-highlight-color:transparent}\n.chips a,.sw a,.badge,a,touch{}.chips a,.sw a{touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .11s ease-out,background-color .11s ease-out}\n.chips a:active,.sw a:active,.chips a.is-pressed{transform:scale(.97)}\n.chips a:focus-visible,.sw a:focus-visible{outline:3px solid var(--focus);outline-offset:2px}\n@media (prefers-reduced-motion:reduce){.chips a,.sw a{transition:none}.chips a:active{transform:none}}\n'

# The purple living background is gone in the A+B+C redesign: specimen photography carries the pages.
LBG_CSS = ''
LBG_HTML = ''
LBG_JS = ''

CC_URL = {'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'Public domain': 'https://creativecommons.org/publicdomain/mark/1.0/'}
def licence_url(name):
    n = (name or '').strip()
    if n in CC_URL: return CC_URL[n]
    m = re.match(r'CC BY(-[A-Z]{2})?(-SA)? ([0-9.]+)(?: ([a-z]{2}))?', n)
    if m:
        parts = ['by'] + ([m.group(1).lstrip('-').lower()] if m.group(1) else []) + (['sa'] if m.group(2) else [])
        # a ported licence keeps its jurisdiction code in the URL: by-sa/2.5/ca, by/2.0/fr, by-sa/3.0/de
        if m.group(4):
            return 'https://creativecommons.org/licenses/%s/%s/%s/' % ('-'.join(parts), m.group(3), m.group(4))
        return 'https://creativecommons.org/licenses/%s/%s/' % ('-'.join(parts), m.group(3))
    return None

def lic_html(name):
    n = (name or '').strip()
    u = licence_url(n)
    return ('<a href="%s" rel="noopener" class="lat">%s</a>' % (E(u), E(n))) if u else ('<span class="lat">%s</span>' % E(n))

def hot_box(hot, lang='ar'):
    if lang == 'ar':
        return ('<div class="box">لا صورة مرخّصة معروضة لهذا المدخل. الصورة على صفحة مصدرها: <span class="badge">%s</span> '
                '<a href="%s" rel="noopener">%s</a>%s</div>') % (
            E(hot.get('label') or 'حقوق الصورة غير مؤكدة'), E(hot['page']), E(hot['author']),
            (' · ' + E(hot['note'])) if hot.get('note') else '')
    return ('<div class="box">No licensed photo is shown for this entry. The picture is on its source page: <span class="badge">%s</span> '
            '<a href="%s" rel="noopener">%s</a>%s</div>') % (
        E(hot.get('labelEn') or hot.get('label') or 'Rights not confirmed'), E(hot['page']), E(hot['author']),
        (' · ' + E(hot.get('noteEn') or hot.get('note'))) if (hot.get('noteEn') or hot.get('note')) else '')

GAL_CSS = ('.gal{display:flex;flex-wrap:wrap;gap:10px;margin:8px 0 0}'
           '.gal figure{margin:0;flex:1 1 200px;max-width:240px}'
           '.gal img{width:100%;height:auto;border-radius:10px;display:block}'
           '.gal figcaption{font-size:11.5px;line-height:1.45;color:var(--muted);margin-top:4px}')
TOP_CSS = '''
/* Direction 3 "bold colorful explorer" (Ahmed's pick, prototypes/redesign-v2/3-bold-explorer.html):
   paper, ink borders, hard offset shadows, sticker badges, vivid category tints.
   Dark = field mode: ink ground, cream borders, vivid accents. Text pairs checked >=4.5:1. */
::selection{background:var(--yellow);color:var(--on-vivid)}
body{background:var(--bg)}
.w{max-width:780px}
a{color:var(--acc);font-weight:700}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px;border-radius:6px}
/* top bar: sticker logo, pill nav */
.bar{background:var(--bar);border-bottom:var(--bd);padding:10px 18px;gap:8px}
.bar .logo{display:inline-flex;align-items:center;gap:9px;min-height:44px;color:var(--ink);font-family:"Plex","Almarai",sans-serif;font-size:22px;font-weight:700;text-decoration:none}
.bar .logo .mark{width:40px;height:40px;border:var(--bd);border-radius:13px;background:var(--yellow);color:var(--on-vivid);display:grid;place-items:center;font-size:18px;box-shadow:var(--sh-sm);transform:rotate(-4deg)}
.bar a,.bar button{min-height:44px}
.bar .crumb a{display:inline-flex;align-items:center;padding:6px 14px;background:var(--surface);color:var(--ink);border:var(--bd);border-radius:999px;box-shadow:var(--sh-sm);font-weight:700;text-decoration:none}
.bar .crumb>span:not(.mut){display:inline-flex;align-items:center;min-height:44px;padding:6px 14px;background:var(--yellow);color:var(--on-vivid);border:var(--bd);border-radius:999px;box-shadow:var(--sh-sm);font-weight:700}
.bend{flex-wrap:wrap;justify-content:flex-end}
.bend>a{display:inline-flex;align-items:center;padding:6px 16px;background:var(--coral-d);color:#FFFFFF;border:var(--bd);border-radius:999px;box-shadow:var(--sh-sm);font-weight:700;text-decoration:none}
.tbtn{display:inline-flex;align-items:center;min-height:44px;padding:6px 14px;border:var(--bd);background:var(--surface);color:var(--ink);border-radius:999px;box-shadow:var(--sh-sm);font:700 13.5px inherit;cursor:pointer;text-decoration:none}
.sw{display:flex;gap:2px;border:var(--bd);border-radius:999px;padding:3px;background:var(--surface);box-shadow:var(--sh-sm)}
.sw a{min-height:44px;display:inline-flex;align-items:center;padding:4px 13px;border-radius:999px;color:var(--muted);font-weight:700;text-decoration:none}
.sw a.on{background:var(--yellow);color:var(--on-vivid)}
/* headings as stickers */
h1{font-size:clamp(30px,6vw,42px);line-height:1.35}
h2{font-size:24px}h3{font-size:20px}
.hero{padding:30px 0 6px}
.hero h1,.head h1{display:inline-block;background:var(--yellow);color:var(--on-vivid);border:var(--bd);border-radius:18px;padding:2px 18px 6px;box-shadow:5px 5px 0 var(--shc);transform:rotate(-1deg)}
[data-theme="dark"] .hero h1,[data-theme="dark"] .head h1{box-shadow:5px 5px 0 var(--coral)}
.hero p{color:var(--muted);font-size:17px;margin-top:16px}
.head{padding:24px 0 4px}
.head .en{color:var(--muted);font-weight:700;margin-top:14px}
.head .fm{display:inline-block;margin-top:10px;background:var(--accbg);color:var(--ink);border:var(--bd);border-radius:999px;padding:2px 16px;box-shadow:var(--sh-sm);font-weight:700}
.alias{color:var(--muted)}
.lead{border-inline-start:6px solid var(--accent);padding-inline-start:14px}
/* search */
.search{background:var(--surface);color:var(--ink);border:var(--bd);border-radius:20px;box-shadow:var(--sh);min-height:56px;padding:13px 18px;font-weight:700}
.search::placeholder{color:var(--muted);opacity:1}
.search:focus{outline:3px solid var(--focus);outline-offset:2px}
button.search{background:var(--yellow);color:var(--on-vivid);font-family:"Plex","Almarai",sans-serif}
.res li a{min-height:52px;padding:9px 10px;border-bottom:1.5px solid var(--hair);border-radius:12px}
.res li a:hover{background:var(--surface)}
.res .k{background:var(--yellow);color:var(--on-vivid);border:2px solid var(--line);border-radius:999px;padding:1px 11px;font-weight:700;box-shadow:2px 2px 0 var(--shc)}
.res li:nth-child(2n) .k{background:var(--pink)}
/* door: two big colorful ways in */
.ways{gap:18px;margin-top:24px}
.way{border:var(--bd);border-radius:26px;box-shadow:7px 7px 0 var(--shc);padding:26px 20px;color:var(--on-vivid);background:var(--yellow)}
.way:nth-child(2){background:var(--pink)}
[data-theme="dark"] .way{box-shadow:7px 7px 0 var(--coral)}
[data-theme="dark"] .way:nth-child(2){box-shadow:7px 7px 0 var(--teal)}
.way h2{font-size:30px}
.way .c{color:var(--on-vivid);font-family:"Plex","Almarai",sans-serif;font-size:24px}
.way .s{color:#4A4036;font-weight:700}
/* sections + colorful category groups */
.sec{margin-top:34px}
.sec>h2{border-bottom:0;margin-bottom:12px}
.sec h2 .n{display:inline-flex;align-items:center;min-height:30px;background:var(--yellow);color:var(--on-vivid);border:var(--bd);border-radius:999px;padding:0 13px;box-shadow:var(--sh-sm);transform:rotate(-2deg);font-size:15px}
.grp{background:var(--card);border:var(--bd);border-radius:22px;box-shadow:var(--sh);padding:8px 16px;margin-top:12px}
.sec:nth-of-type(5n+1) .grp{background:var(--t1)}
.sec:nth-of-type(5n+2) .grp{background:var(--t2)}
.sec:nth-of-type(5n+3) .grp{background:var(--t3)}
.sec:nth-of-type(5n+4) .grp{background:var(--t4)}
.sec:nth-of-type(5n+5) .grp{background:var(--t5)}
.row{min-height:68px;padding:10px 8px;gap:14px;border-bottom:1.5px solid var(--hair);border-radius:14px}
.row:hover{background:var(--surface)}
.row:hover .an{color:var(--acc)}
.row img{width:60px;height:60px;border:2px solid var(--line);border-radius:14px;background:var(--card2)}
.row .an{font-family:"Plex","Almarai",sans-serif;font-size:18px}
.row .en,.row .fm{color:var(--muted)}
.empty{color:var(--muted);font-weight:700;text-align:center;padding:22px 4px}
/* cards, notes, boxes */
.card{background:var(--card);border:var(--bd);border-radius:22px;box-shadow:var(--sh)}
.note{background:var(--accbg);color:var(--ink);border:var(--bd);border-radius:18px;box-shadow:var(--sh-sm);padding:13px 17px}
.box{background:var(--t1);color:var(--ink);border:var(--bd);border-radius:18px;box-shadow:var(--sh-sm);padding:14px 18px}
.box b{color:inherit}
.box.warn{background:var(--warnbg);border:var(--bd)}
.box.warn b{color:var(--warn)}
.box.refb{background:var(--accbg);border:var(--bd)}
.pending,.pend{color:var(--ink);background:var(--accbg);border:2.5px dashed var(--acc);border-radius:16px;padding:11px 15px}
/* sticker badges + chips */
.badges{gap:10px;margin-top:16px}
.badge{display:inline-flex;align-items:center;min-height:32px;background:var(--pink);color:var(--on-vivid);border:var(--bd);border-radius:999px;padding:2px 14px;box-shadow:var(--sh-sm);font-weight:700;transform:rotate(-1.5deg)}
.badge:nth-child(2n){background:var(--yellow);transform:rotate(1.5deg)}
.badge:nth-child(3n){background:#B8ECE6;transform:rotate(-1deg)}
.badge.refb{background:var(--blue);color:#FFFFFF;border:var(--bd)}
button.badge{min-height:44px;font:inherit;cursor:pointer}
.chips{gap:10px}
.chips a{min-height:44px;display:inline-flex;align-items:center;background:var(--t2);color:var(--ink);border:var(--bd);border-radius:999px;padding:6px 16px;box-shadow:var(--sh-sm);font-weight:700;text-decoration:none}
.chips a:nth-child(3n+2){background:var(--t1)}
.chips a:nth-child(3n){background:var(--t5)}
/* photos */
.ph img{max-width:680px;border:var(--bd);border-radius:24px;box-shadow:8px 8px 0 var(--teal);background:var(--card2)}
.ph figcaption{color:var(--muted)}
.gal{display:flex;flex-wrap:wrap;gap:14px;margin:8px 0 0}
.gal figure{margin:0;flex:1 1 200px;max-width:240px}
.gal img{width:100%;height:auto;border:2px solid var(--line);border-radius:16px;box-shadow:var(--sh-sm);display:block}
.gal figcaption{font-size:11.5px;line-height:1.45;color:var(--muted);margin-top:6px}
.spec img{border:var(--bd);border-radius:20px;box-shadow:var(--sh)}
/* properties */
.props{background:var(--card);border:var(--bd);border-radius:22px;box-shadow:var(--sh);padding:8px 18px}
.pr{border-bottom:1.5px solid var(--hair);padding:11px 0}
.pr dt{color:var(--muted);font-weight:700;font-family:"Plex","Almarai",sans-serif}
/* accordions */
.acc{border:var(--bd);border-radius:20px;background:var(--card);box-shadow:var(--sh-sm);margin-top:14px}
.acc>summary{font-family:"Plex","Almarai",sans-serif;font-size:20px;min-height:60px}
.acc[open]>summary{background:var(--t1);border-bottom:1.5px solid var(--hair)}
.chev{border-inline-end-color:var(--accent);border-bottom-color:var(--accent)}
details.chk summary{min-height:44px;display:flex;align-items:center;color:var(--acc);font-weight:700;cursor:pointer}
/* sources + citations */
.srcs li:target{background:var(--accbg);border-radius:10px}
.srcs .rk{background:var(--t3);color:var(--ink);border:2px solid var(--line);border-radius:999px;padding:0 10px;font-weight:700}
.srcs .bt{color:var(--muted)}
sup.rf a{color:var(--acc);font-weight:700;padding:4px 3px}
.rf .ne{color:var(--warn)}
.pop{background:var(--card);border:var(--bd);border-radius:20px;box-shadow:var(--sh)}
.pop .x{width:44px;height:44px;color:var(--ink);font-weight:700;cursor:pointer}
.chip{min-height:44px;padding:6px 18px;background:var(--yellow);color:var(--on-vivid);border:var(--bd);border-radius:999px;box-shadow:var(--sh-sm);font:inherit;font-weight:700;cursor:pointer}
.ver{color:var(--muted)}
.foot{color:var(--muted)}
/* press + hover lift (pointer only, motion-safe) */
.chips a,.tbtn,.bend>a,.bar .crumb a,.way,.sw a{transition:transform .12s ease-out,box-shadow .12s ease-out,background-color .12s ease-out}
@media(hover:hover) and (prefers-reduced-motion:no-preference){
.chips a:hover,.tbtn:hover,.bend>a:hover,.bar .crumb a:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 var(--shc)}
.way:hover{transform:translate(-2px,-2px) rotate(-.4deg);box-shadow:9px 9px 0 var(--shc)}
[data-theme="dark"] .way:hover{box-shadow:9px 9px 0 var(--coral)}
[data-theme="dark"] .way:nth-child(2):hover{box-shadow:9px 9px 0 var(--teal)}
.tbtn:hover,.bar .crumb a:hover{background:var(--yellow);color:var(--on-vivid)}
.chips a:hover{background:var(--yellow);color:var(--on-vivid)}
}
.chips a:active,.tbtn:active,.bend>a:active,.bar .crumb a:active,.way:active{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--shc)}
/* phones: keep the bold look, keep rows dense, targets stay >=44px */
@media(max-width:640px){
.hero{padding:20px 0 4px}
.hero h1{font-size:clamp(26px,8vw,34px)}
.hero p{font-size:15px;line-height:1.75;margin-top:12px}
.head h1{font-size:clamp(27px,8vw,36px)}
.sec{margin-top:24px}
.sec>h2{font-size:20px}
.grp{padding:5px 11px;border-radius:18px;box-shadow:4px 4px 0 var(--shc)}
.row{min-height:56px;padding:7px 6px;gap:10px}
.row img{width:46px;height:46px;border-radius:12px}
.row .an{font-size:16px}
.search{min-height:52px;border-radius:17px;box-shadow:4px 4px 0 var(--shc)}
.ways{gap:14px}
.way{padding:20px 16px;border-radius:22px;box-shadow:5px 5px 0 var(--shc)}
.way h2{font-size:25px}
.ph img{border-radius:20px;box-shadow:6px 6px 0 var(--teal)}
.props{padding:5px 14px;border-radius:18px;box-shadow:4px 4px 0 var(--shc)}
.acc>summary{font-size:18px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}.hero h1,.head h1,.badge,.sec h2 .n,.bar .logo .mark{transform:none}}
'''
LIVING_CSS = '''
/* LITHOS — LIVING STRATA encyclopedia: animated strata/aurora/crystal backgrounds, calm reading surface */
:root{--bg:#F4EDE1;--page:#F4EDE1;--surface:#FBF7EE;--bar:rgba(244,237,225,.94);--ink:#14181D;--muted:#4C463C;--line:#D8C9AE;--hair:#E3D5B8;--card:#FBF7EE;--card2:#F1E7D3;--mat:#0E7C5B;--acc:#0A5F45;--accbg:#DDEEE5;--accent:#9C3B1D;--primary:#0A5F45;--on-primary:#FFFFFF;--warn:#8A5F00;--warnbg:#F8EBC8;--focus:#1450A0;--yellow:#E3A008;--coral:#C7502B;--coral-d:#9C3B1D;--teal:#0E7C5B;--blue:#1450A0;--pink:#B83A63;--on-vivid:#14181D;--bd:1px solid var(--line);--shc:rgba(20,24,29,.14);--sh:0 14px 36px rgba(20,24,29,.12);--sh-sm:0 6px 18px rgba(20,24,29,.1);--t1:#FBF7EE;--t2:#FBF7EE;--t3:#FBF7EE;--t4:#FBF7EE;--t5:#FBF7EE;--live-a:rgba(14,124,91,.16);--live-b:rgba(20,80,160,.14);--live-c:rgba(199,80,43,.13);--live-d:rgba(227,160,8,.16)}
[data-theme="dark"]{--bg:#14181D;--page:#14181D;--surface:#232A31;--bar:rgba(20,24,29,.94);--ink:#F4EDE1;--muted:#D8C9AE;--line:#3A434C;--hair:#333C44;--card:#232A31;--card2:#2B333B;--mat:#3ECF8E;--acc:#3ECF8E;--accbg:#123B2E;--accent:#FF8A6B;--primary:#3ECF8E;--on-primary:#14181D;--warn:#E3A008;--warnbg:#3D2E12;--focus:#E3A008;--shc:rgba(0,0,0,.4);--t1:#232A31;--t2:#232A31;--t3:#232A31;--t4:#232A31;--t5:#232A31;--live-a:rgba(62,207,142,.15);--live-b:rgba(20,80,160,.22);--live-c:rgba(199,80,43,.17);--live-d:rgba(227,160,8,.14)}
body{position:relative;background:var(--bg)}
body::before,body::after{content:"";position:fixed;inset:-18%;z-index:-1;pointer-events:none}
body::before{background:radial-gradient(42% 30% at 10% 6%,var(--live-a),transparent 70%),radial-gradient(38% 28% at 90% 14%,var(--live-b),transparent 70%),radial-gradient(46% 32% at 84% 90%,var(--live-c),transparent 72%),radial-gradient(34% 26% at 6% 94%,var(--live-d),transparent 70%);animation:livingAurora 26s ease-in-out infinite alternate;will-change:transform,opacity}
body::after{background:repeating-linear-gradient(174deg,transparent 0 52px,var(--live-a) 52px 54px,transparent 54px 104px,var(--live-c) 104px 106px,transparent 106px 156px,var(--live-b) 156px 158px);opacity:.45;animation:livingStrata 40s ease-in-out infinite alternate;will-change:transform}
@keyframes livingAurora{from{transform:translate3d(-2%,-1%,0) scale(1);opacity:.82}to{transform:translate3d(2%,2%,0) scale(1.06);opacity:1}}
@keyframes livingStrata{from{transform:translate3d(0,-1.5%,0)}to{transform:translate3d(0,1.5%,0)}}
@keyframes livingBar{from{background-position:0 0}to{background-position:176px 0}}
::selection{background:var(--accbg);color:var(--ink)}
.bar{background:var(--bar);border-bottom:var(--bd);box-shadow:0 6px 24px rgba(20,24,29,.08)}
.bar .logo .mark{background:linear-gradient(180deg,var(--yellow) 0 25%,var(--coral) 25% 50%,var(--teal) 50% 75%,var(--blue) 75%);color:#fff;border:0;box-shadow:var(--sh-sm);transform:none}
.bar .crumb a,.tbtn,.sw{border:var(--bd);background:var(--surface);box-shadow:none}
.bar .crumb>span:not(.mut){background:var(--accbg);color:var(--acc);border:var(--bd);box-shadow:none}
.bend>a{background:var(--primary);color:var(--on-primary);border:0;box-shadow:var(--sh-sm)}
.sw a.on{background:var(--primary);color:var(--on-primary)}
.hero h1,.head h1{display:block;background:none;color:var(--ink);border:0;box-shadow:none;transform:none;padding:0}
[data-theme="dark"] .hero h1,[data-theme="dark"] .head h1{box-shadow:none}
.head .fm{background:var(--accbg);color:var(--ink);border:var(--bd);box-shadow:none}
.lead{border-inline-start:5px solid var(--teal);padding-inline-start:14px}
.search{background:var(--surface);border:1.5px solid var(--line);border-radius:18px;box-shadow:var(--sh-sm)}
button.search{background:var(--primary);color:var(--on-primary)}
.res .k{background:var(--accbg);color:var(--acc);border:var(--bd);box-shadow:none}
.res li:nth-child(2n) .k{background:var(--accbg)}
.way{position:relative;overflow:hidden;border:var(--bd);border-radius:26px;box-shadow:var(--sh);background:var(--card);color:var(--ink)}
.way::before{content:"";position:absolute;top:0;inset-inline:0;height:7px;background:repeating-linear-gradient(90deg,var(--yellow) 0 22px,var(--coral) 22px 44px,var(--teal) 44px 66px,var(--blue) 66px 88px);background-size:176px 100%;animation:livingBar 9s linear infinite}
.way:nth-child(2){background:var(--card)}
[data-theme="dark"] .way,[data-theme="dark"] .way:nth-child(2){box-shadow:var(--sh)}
.way .c{color:var(--acc)}.way .s{color:var(--muted)}
.sec h2 .n{background:var(--accbg);color:var(--acc);border:var(--bd);box-shadow:none;transform:none}
.grp,.sec:nth-of-type(n) .grp{background:var(--card);border:var(--bd);border-radius:22px;box-shadow:var(--sh-sm)}
.row img{border:1px solid var(--line)}
.card,.note,.box,.props,.acc,.pop{background:var(--card);border:var(--bd);border-radius:20px;box-shadow:var(--sh-sm)}
.note{background:var(--accbg)}.box.warn{background:var(--warnbg)}
.badge{background:var(--accbg);color:var(--acc);border:var(--bd);box-shadow:none;transform:none}
.badge:nth-child(n){background:var(--accbg);transform:none}
.badge.refb{background:var(--blue);color:#fff;border:0}
.chips a{background:var(--surface);color:var(--ink);border:var(--bd);box-shadow:none}
.chips a:nth-child(n){background:var(--surface)}
.ph img{border:var(--bd);border-radius:24px;box-shadow:var(--sh)}
.gal img{border:1px solid var(--line);box-shadow:var(--sh-sm)}
.spec img{border:var(--bd);box-shadow:var(--sh-sm)}
.acc[open]>summary{background:var(--accbg)}
.srcs .rk{background:var(--accbg);color:var(--ink);border:var(--bd)}
.chip{background:var(--primary);color:var(--on-primary);border:0;box-shadow:var(--sh-sm)}
@media(hover:hover) and (prefers-reduced-motion:no-preference){
.chips a:hover,.tbtn:hover,.bend>a:hover,.bar .crumb a:hover{transform:translateY(-1px);box-shadow:var(--sh-sm);background:var(--accbg);color:var(--ink)}
.bend>a:hover{background:var(--primary);color:var(--on-primary)}
.way:hover{transform:translateY(-3px);box-shadow:var(--sh)}
}
.chips a:active,.tbtn:active,.bend>a:active,.bar .crumb a:active,.way:active{transform:translateY(1px);box-shadow:none}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important}.hero h1,.head h1,.badge,.sec h2 .n,.bar .logo .mark{transform:none}}
'''
THEME_JS = '<script>(function(){var b=document.getElementById("themetoggle");if(!b)return;var ar=document.documentElement.lang!=="en";function paint(){var d=document.documentElement.getAttribute("data-theme")==="dark";b.setAttribute("aria-pressed",d?"true":"false");var s=b.querySelector("span")||b;s.textContent=d?(ar?"الوضع النهاري":"Day mode"):(ar?"وضع الميدان":"Field mode");}b.addEventListener("click",function(){var n=document.documentElement.getAttribute("data-theme")==="dark"?"light":"dark";document.documentElement.setAttribute("data-theme",n);try{var o=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");o.theme=n;localStorage.setItem("rockid.web.v1",JSON.stringify(o));}catch(e){}paint();});paint();})();</script>'
def top_bar(depth, crumbs_html, sw, en=False):
    f = "../" * depth
    logo = '<a class="logo" href="%s" aria-label="Lithos"><span class="mark" aria-hidden="true">◆</span>Lithos</a>' % f
    search = ('<a class="tbtn" href="%sapp/#/search">%s</a>'
              '<button class="tbtn" id="themetoggle" type="button" aria-pressed="false"><span>%s</span></button>'
              % (f, "Search everything" if en else "بحث شامل", "Field mode" if en else "وضع الميدان"))
    return ('<div class="bar">%s<div class="crumb">%s</div><div class="bend">%s'
            '<a href="%sapp/">%s</a>%s</div></div>'
            % (logo, crumbs_html, search, f, "Open the app →" if en else "فتح التطبيق ←", sw))
FACTS_CSS = """
.facts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0 0}
.fact{display:flex;flex-direction:column;gap:2px;background:var(--card);border:var(--bd);border-radius:16px;box-shadow:var(--sh-sm);padding:9px 12px}
.fact .fl{font-size:11.5px;color:var(--muted);font-weight:700;line-height:1.2}
.fact .fv{font-size:15.5px;font-weight:700;line-height:1.35;overflow-wrap:anywhere}
.fact .fu{font-size:11px;color:var(--muted);line-height:1.1}
@media(min-width:700px){.facts{grid-template-columns:repeat(4,1fr)}}
body{line-height:1.82}
.lead{line-height:1.92}
.sec{margin-top:28px}
"""

def facts_strip(e, lang='ar'):
    """The four cells under the hero: formula, hardness, class, streak.
    Values come from the same props list the properties table renders, so the
    strip and the table can never disagree. Unit on its own line."""
    if e.get('kind') != 'm':
        return ''
    d = {}
    for k, v in (e.get('props') or []):
        if v:
            d[k.split(' ')[0]] = v
    lab = {'ar': ('\u0627\u0644\u0635\u064a\u063a\u0629', '\u0627\u0644\u0635\u0644\u0627\u0628\u0629',
                  '\u0627\u0644\u0635\u0646\u0641', '\u0627\u0644\u0645\u062e\u062f\u0634', '\u0645\u0648\u0633'),
           'en': ('Formula', 'Hardness', 'Class', 'Streak', 'Mohs')}[lang]
    keys = ('\u0627\u0644\u0635\u064a\u063a\u0629', '\u0627\u0644\u0635\u0644\u0627\u0628\u0629',
            '\u0627\u0644\u0635\u0646\u0641', '\u0627\u0644\u0645\u062e\u062f\u0634')
    vals = [d.get(k, '') for k in keys]
    cells = []
    for i, (l, v) in enumerate(zip(lab[:4], vals)):
        unit = '<span class="fu">%s</span>' % E(lab[4]) if i == 1 and v else ''
        cells.append('<div class="fact"><span class="fl">%s</span><span class="fv">%s</span>%s</div>'
                     % (E(l), v if v else '\u2014', unit))
    return '<div class="facts">' + ''.join(cells) + '</div>'


def gallery(e, lang='ar'):
    """The extra licensed photos of one entry, from the manifest through d['rmore'] / d['mmore']."""
    more = ((d.get('mmore') if e['kind'] == 'm' else d.get('rmore')) or {}).get(e['id']) or []
    if not more: return ''
    items = ''
    for m in more:
        fname = (m.get('local') or '').split('/')[-1]
        if not fname: continue
        prefix = '../../' if lang == 'ar' else '../../../'
        w_, h_ = dims(fname)
        note = (m.get('note') if lang == 'ar' else (m.get('noteEn') or m.get('note'))) or ''
        alt = ('%s (%s)' % (e['ar'], e['en'])) if lang == 'ar' else ('%s (%s)' % (e['en'], e['ar']))
        items += ('<figure><img src="' + prefix + '%s" alt="%s" width="%d" height="%d" loading="lazy" decoding="async">'
                  '<figcaption>%s <a href="%s" rel="noopener">%s</a> · %s %s%s</figcaption></figure>') % (
            E(fname), E(alt), w_, h_, E('صورة:' if lang == 'ar' else 'Photo:'), E(m.get('source') or ''),
            E(m.get('author') or ''), E('الترخيص:' if lang == 'ar' else 'Licence:'), lic_html(m.get('licence') or ''),
            (' · ' + E(note)) if note else '')
    head = 'صور أخرى' if lang == 'ar' else 'More photos'
    return '<section class="sec"><h2>%s</h2><div class="gal">%s</div></section>' % (E(head), items)

def mincss(css):
    """Inline CSS ships in every encyclopedia page; minify so the offline
    precache stays light on low-end phones. Whitespace-only transform."""
    import re as _re
    css = _re.sub(r'/\*.*?\*/', '', css, flags=_re.S)
    css = _re.sub(r'\s+', ' ', css)
    css = _re.sub(r'\s*([{}:;,>])\s*', r'\1', css)
    css = css.replace(';}', '}')
    return css.strip()

def page(title, body, depth, extra_head='', script=''):
    f = '../' * depth
    return '<!doctype html>\n<html lang="ar" dir="rtl" data-theme="light"><head>' + REDIR + THEME + '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + E(title) + '</title><link rel="stylesheet" href="' + f + 'enc/enc.css">' + extra_head + '</head><body><div class="w">' + body + '<p class="ver">إصدار البيانات: ' + DVER + '</p></div>' + script + (ACC_JS if 'class="acc"' in body else '') + (CITE_JS if 'class="rf' in body else '') + SWJS + THEME_JS + SW_JS.replace('SWPATH', '"' + f + 'sw.js"') + '</body></html>\n'
def bar(depth, crumbs):
    f = '../' * depth
    c = ''.join(('<a href="%s">%s</a>' % (h, E(t))) if h else '<span>%s</span>' % E(t) for h, t in crumbs)
    sw = SW.replace('%A%', ' class="on" aria-current="true"').replace('%B%', '')
    return top_bar(depth, c.replace('</a><a', '</a><span class="mut">›</span><a').replace('</a><span>', '</a><span class="mut">›</span><span>'), sw)
def norm_js(): return search_core_js() + '\n' + 'function nz(s){return String(s||"").toLowerCase().replace(/[\\\\u064B-\\\\u0652\\\\u0640]/g,"").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه")}'
# ---------------------------------------------------------------- rows
def row(e, depth):
    f = '../' * depth
    t = thumb_of(e)
    img = '<img src="%sapp/%s" alt="" width="56" height="56" loading="lazy" decoding="async">' % (f, E(t)) if t else ''
    href = '%s%s/%s/' % (f if depth == 0 else '', 'm' if e['kind'] == 'm' else 'r', e['id']) if depth == 0 else '../%s/%s/' % ('m' if e['kind'] == 'm' else 'r', e['id'])
    fm = '<span class="fm lat">%s</span>' % E(fsub(e['formula'])) if e['kind'] == 'm' and e.get('formula') else ''
    s = an(e['ar']) + ' ' + e['en'] + ' ' + (e.get('formula') or '') + ' ' + (e.get('alias') or '')
    return '<a class="row" href="%s" data-s="%s">%s<span class="tx"><span class="an">%s</span><span class="en lat">%s</span></span>%s</a>' % (href, E(s), img, E(e['ar']), E(e['en']), fm)
def group_of(e):
    for k, a, en, gs in CLASSES:
        if e['group'] in gs: return k
    return 'other:' + e['group']
def mineral_groups():
    out = []
    for k, a, en, gs in CLASSES:
        items = sorted([m for m in MINS if m['group'] in gs], key=lambda m: m['en'].lower())
        if items: out.append((k, a, en, items))
    known = {g for c in CLASSES for g in c[3]}
    for g in sorted({m['group'] for m in MINS} - known):
        out.append(('other', g, g, sorted([m for m in MINS if m['group'] == g], key=lambda m: m['en'].lower())))
    return out
FILTER_JS = '<script>(function(){%s var q=document.getElementById("q"),secs=[].slice.call(document.querySelectorAll("[data-grp]")),none=document.getElementById("none");var ROWS=[].slice.call(document.querySelectorAll(".row")).map(function(r){return [r,nzs(r.getAttribute("data-s")),r.parentNode]});function grp(el){while(el&&!el.getAttribute)el=el.parentNode;while(el&&!el.getAttribute("data-grp"))el=el.parentNode;return el}function go(){var s=nzs(q.value.trim()),any=false;ROWS.forEach(function(t){t[0].style.display=(!s||qscore(s,t[1])>0)?"":"none"});secs.forEach(function(g){var n=0;[].forEach.call(g.querySelectorAll(".row"),function(r){if(r.style.display!=="none")n++});g.style.display=n?"":"none";var c=g.querySelector(".n");if(c)c.textContent=String(n);if(n)any=true});none.style.display=any?"none":"block"}q.addEventListener("input",go)})();</script>' % norm_js()
def minerals_index():
    gs = mineral_groups(); total = len(MINS)
    body = bar(2, [('../', 'الموسوعة'), (None, 'المعادن')])
    body += '<div class="hero"><h1>المعادن</h1><p>%s معدنًا في الموسوعة، مجموعة بحسب الصنف الكيميائي؛ والمُعرِّف يرتّب %s منها. اضغط على أي معدن لتقرأ مقاله.</p></div>' % (an(total), an(len(d['minerals'])))
    body += '<input id="q" class="search" type="search" placeholder="ابحث بالاسم العربي أو الإنجليزي أو الصيغة" autocomplete="off">'
    body += '<div class="note">القائمة الكاملة لأسماء الأنواع المعدنية (%s اسمًا، أسماء وصيغ فقط وليست مقالات) في <a href="../species/">فهرس الأنواع المعدنية</a>. يحتاج اتصالًا بالشبكة.</div>' % an(len(json.load(open('app/mineral_index.json'))['items']))
    for k, a, en, items in gs:
        body += '<section class="sec" data-grp="%s"><h2>%s<span class="n">%s</span></h2><div class="grp">%s</div></section>' % (k, E(a), an(len(items)), ''.join(row(m, 2) for m in items))
    body += '<p id="none" class="empty">لا يوجد معدن بهذا الاسم في المكتبة. جرّب «فهرس الأنواع المعدنية».</p>'
    return page('المعادن — الموسوعة', body, 2, script=FILTER_JS)
def rocks_index():
    body = bar(2, [('../', 'الموسوعة'), (None, 'الصخور')])
    body += '<div class="hero"><h1>الصخور</h1><p>%s صخرًا في الموسوعة، مجموعة بحسب نشأتها؛ والمُعرِّف يرتّب %s منها.</p></div>' % (an(len(ROCKS)), an(len(d['rocks'])))
    body += '<input id="q" class="search" type="search" placeholder="ابحث بالاسم العربي أو الإنجليزي" autocomplete="off">'
    for c, a, en in RCLS:
        items = sorted([r for r in ROCKS if r['cls'] == c], key=lambda r: r['en'].lower())
        if items: body += '<section class="sec" data-grp="%s"><h2>%s<span class="n">%s</span></h2><div class="grp">%s</div></section>' % (c, E(a), an(len(items)), ''.join(row(r, 2) for r in items))
    body += '<p id="none" class="empty">لا يوجد صخر بهذا الاسم في المكتبة.</p>'
    return page('الصخور — الموسوعة', body, 2, script=FILTER_JS)
def door():
    idx = [dict(k=e['kind'], i=e['id'], a=e['ar'], e=e['en'], f=e.get('formula') or '', s=(e.get('alias') or '')) for e in MINS + ROCKS]
    js = ('<script>(function(){%s var IDX=%s;var h=location.hash;if(/^#m-/.test(h))location.replace("m/"+h.slice(3)+"/");else if(/^#r-/.test(h))location.replace("r/"+h.slice(3)+"/");else if(h==="#minerals")location.replace("minerals/");else if(h==="#rocks")location.replace("rocks/");'
          'var q=document.getElementById("q"),res=document.getElementById("res"),AD="0123456789";function LNK(x){return \'<li><a href="\'+(x.k==="m"?"m/":"r/")+x.i+\'/"><span class="k">\'+(x.k==="m"?"معدن":"صخر")+\'</span><b>\'+x.a+\'</b><span class="lat mut sm">\'+x.e+\'</span></a></li>\'}function starter(){res.innerHTML=\'<li class="mut" style="padding:12px 4px">اكتب اسمًا للبحث، أو ابدأ من أحد هذه المداخل:</li>\'+IDX.slice(0,8).map(LNK).join("")}q.addEventListener("input",function(){var s=nzs(q.value.trim());if(!s){starter();return}var o=[];for(var i=0;i<IDX.length;i++){var x=IDX[i];var sc=qscore(s,nzs(x.a+" "+x.e+" "+x.f+" "+x.s));if(sc)o.push([sc,i])}o.sort(function(p,r){return p[0]-r[0]||p[1]-r[1]});o=o.slice(0,24).map(function(p){return IDX[p[1]]});res.innerHTML=o.length?o.map(LNK).join(""):\'<li class="mut" style="padding:12px 4px">لا نتيجة في المكتبة.</li>\'});starter();})();</script>') % (norm_js(), json.dumps(idx, ensure_ascii=False, separators=(',', ':')))
    sw = SW.replace('%A%', ' class="on" aria-current="true"').replace('%B%', '')
    body = bar(1, [('../', '← الرئيسية')])
    body += '<div class="hero"><h1>موسوعة الصخور والمعادن</h1><p>%s مادة، لكل منها مقال بمصادره.</p></div>' % an(len(MINS) + len(ROCKS))
    body += '<input id="q" class="search" type="search" placeholder="ابحث عن معدن أو صخر" autocomplete="off"><ul id="res" class="res"></ul>'
    body += '<div class="ways"><a class="way" href="minerals/"><h2>معادن</h2><span class="c">%s</span><span class="s">مجموعة بحسب الصنف الكيميائي</span></a><a class="way" href="rocks/"><h2>صخور</h2><span class="c">%s</span><span class="s">نارية ورسوبية ومتحولة</span></a></div>' % (an(len(MINS)), an(len(ROCKS)))
    return page('موسوعة الصخور والمعادن', body, 1, script=js)
# ---------------------------------------------------------------- articles
SECS = [('made', 'مم يتكوّن'), ('hand', 'كيف يبدو في اليد'), ('tell', 'كيف تميّزه'), ('where', 'أين يوجد'), ('use', 'فيمَ يُستعمل')]
class Refs:
    def __init__(s): s.items = []; s.ix = {}; s.raw = set()
    def add(s, key, text, url=None, raw=False):
        if key not in s.ix:
            s.items.append((key, text, url)); s.ix[key] = len(s.items)
            if raw: s.raw.add(key)
        return s.ix[key]
    def mark(s, keys, ne=False, part=False):
        if not keys: return ''
        a = ''.join('<a href="#s%d">[%s]</a>' % (s.ix[k], an(s.ix[k])) for k in keys if k in s.ix)
        if not a: return ''
        return '<sup class="rf%s">%s%s</sup>' % (' part' if part else '', a, '<a class="ne" href="#chk" title="اختلفت المصادر">≠</a>' if ne else '')
    def html(s):
        out = ''
        for i, (k, t, u) in enumerate(s.items):
            body = t if k in s.raw else E(t)
            out += '<li id="s%d">%s</li>' % (i + 1, ('<a href="%s" rel="noopener">%s</a>' % (E(u), body) if u else body))
        return '<ol class="srcs">%s</ol>' % out
CIT = {}
if os.path.exists('build/citations.json'): CIT = json.load(open('build/citations.json'))['entries']
def _ltr(t): return '<bdi dir="ltr" class="lat">%s</bdi>' % E(t)
def cit_ref_html(c):
    b = c.get('support_basis') or ''
    tag = ' <span class="bt">(راجعنا الملخص)</span>' if b == 'abstract' else ' <span class="bt">(راجعنا العنوان فقط)</span>' if b == 'title' else ' <span class="bt">(النص الكامل للمدخل)</span>' if c['type'] == 'handbook' else ''
    if c['type'] == 'handbook':
        return '<span class="rk">كتيّب مرجعي</span> ' + _ltr('%s. %s. %s.' % (c['authors'], c['title'], c.get('publisher') or '')) + tag
    au = c.get('authors') or ''
    au = au if au.count(';') < 3 else au.split(';')[0] + ' et al.'
    pub = c.get('journal') or c.get('publisher') or ''
    pg = (c.get('pages') or '').replace('-None', '').replace('-None.', '.')
    vol = (' ' + c['volume'] if c.get('volume') else '') + ('(' + c['issue'] + ')' if c.get('issue') else '') + (', ' + pg if pg else '')
    kind = {'article': 'مقالة محكَّمة', 'review': 'مقالة مراجعة', 'report': 'تقرير', 'book': 'كتاب', 'book-chapter': 'فصل في كتاب', 'conference-paper': 'ورقة مؤتمر'}.get(c['type'], 'مرجع')
    if 'usgs' in (pub + (c.get('url') or '')).lower() or 'geological survey' in (pub + au).lower(): kind = 'منشور المسح الجيولوجي الأمريكي (USGS)'
    doi = (' DOI: ' + c['doi']) if c.get('doi') else ''
    return '<span class="rk">%s</span> ' % kind + _ltr('%s (%s). %s. %s%s.%s' % (au, c.get('year') or 'n.d.', c['title'], pub, vol, doi)) + tag
def cit_refs(cit):
    R = Refs()
    for c in cit['sources']: R.add(c['key'], cit_ref_html(c), c.get('url'), raw=True)
    cc = {}
    for c in cit['claims']:
        cc.setdefault(c['claim'].split(' ')[0].split(':')[0], c)
    return R, cc
def fmt_num(v): return an(v.replace('-', ' إلى ').replace('–', ' إلى '))
EGP = re.compile('مصر|سيناء|الصحراء الشرقية|الصحراء الغربية|أسوان|هضاب|مصري')
def sents(t): return [x for x in re.split(r'(?<=[.؟!])\s+', t.strip()) if x.strip()]
def drop_s(t, pat): return ' '.join(x for x in sents(t or '') if not pat.search(x))
def eg_removed(cit): return any(c['status'] == 'removed' for c in cit['claims'])
def eg_only(cit):
    ks = []
    for c in cit['claims']:
        if c['claim'].startswith('Egypt-specific') and c['status'] in ('supported', 'partially supported'):
            ks += [k for k in c['by'] if k not in ks]
    return ks
def eg_keys(cit):
    ks = []
    for c in cit['claims']:
        if (c['claim'].startswith('occurrence') or c['claim'].startswith('Egypt-specific')) and c['status'] in ('supported', 'partially supported'):
            ks += [k for k in c['by'] if k not in ks]
    return ks
XC = {}
if os.path.exists('/tmp/xcheck.json'): XC = json.load(open('/tmp/xcheck.json'))
LIBDIS = {'kaolinite': ['الصلابة'], 'apatite': ['الصلابة']}
def mineral_article(e):
    R = Refs(); t2 = e.get('t2'); ne_rows = set(); row_refs = {}; para_refs = {}; chk = []
    if t2:
        for sdef in t2['src']: R.add(sdef['c'], sdef['n'] + ' (' + sdef['f'] + ')', sdef['u'])
        hb = 'h' in R.ix; base = ['h'] if hb else ['p']
        rr = {'الصنف': ['w'], 'الصيغة': ['w'], 'النظام البلوري': ['w'], 'معرّف ويكيداتا': ['w'], 'الصلابة (موس)': base, 'الوزن النوعي': base, 'المخدش': base, 'اللمعان': base, 'الانفصال': base, 'الكسر': base, 'اللون': ['p'], 'الهيئة': ['p']}
        if 'm' in R.ix:
            for k in ('الصلابة (موس)', 'الوزن النوعي', 'اللمعان', 'اللون'): rr[k] = ['m']
            rr['النظام البلوري'] = ['p']; rr['الصنف'] = ['m']
        if e['id'] == 'spinel':
            rr['الصلابة (موس)'] = ['w', 'p']; rr['الوزن النوعي'] = ['p']
        row_refs = rr; chk = list(t2.get('check', []))
        KW = {'الصلابة (موس)': ('صلابة',), 'الوزن النوعي': ('كثافة', 'وزن'), 'المخدش': ('مخدش',), 'الكسر': ('كسر',), 'الانفصال': ('انفصال', 'الانفصال')}
        for k, ws in KW.items():
            if any(any(w in c and 'اعتُمد' in c for w in ws) for c in chk): ne_rows.add(k)
    else:
        lg = L.get(e['id'], {})
        wd = [s for s in lg.get('src', []) if s.startswith('Wikidata')]
        for s in lg.get('src', []):
            m = re.match(r'Wikidata (Q\d+)', s)
            if m: R.add('w', 'ويكيداتا (الصيغة والنظام البلوري، وتحقق متقاطع من الصلابة والوزن النوعي)', 'https://www.wikidata.org/wiki/' + m.group(1))
            else: R.add(s, s, None)
        if 'w' in R.ix:
            for k in ('الصيغة', 'النظام البلوري', 'معرّف ويكيداتا'): row_refs[k] = ['w']
            if e['id'] not in LIBDIS:
                row_refs['الصلابة (موس)'] = ['w']; row_refs['الوزن النوعي'] = ['w']
            else:
                row_refs['الصلابة (موس)'] = ['w']; ne_rows.add('الصلابة (موس)')
                chk.append('الصلابة في ويكيداتا تخالف ما في المكتبة لهذا المعدن. تحقق المكتبة المتقاطع سجّل هذا الخلاف ولم يُحسم بمرجع ثالث، فالقيمة المعروضة هي قيمة المكتبة.')
    cit = CIT.get(e['id']) if not t2 else None
    cc = {}; lead_mark = ''; occ = []; lim = False; cutwords = []
    if cit:
        R, cc = cit_refs(cit); occ = eg_keys(cit)
        lim = cc.get('mineral') is not None and cc['mineral']['status'] == 'unsupported'
    PFX = {'الصلابة (موس)': 'hardness', 'الوزن النوعي': 'specific', 'المخدش': 'streak', 'اللمعان': 'lustre', 'الانفصال': 'cleavage', 'النظام البلوري': 'crystal', 'الصيغة': 'formula'}
    KWC = {'hardness': 'الصلابة', 'specific': 'الوزن النوعي', 'streak': 'المخدش', 'cleavage': 'الانفصال'}
    dl = ''
    for k, v in e['props']:
        if not v: continue
        l = k in RN
        if cit:
            px = PFX.get(k); c = cc.get(px) if px else None
            if lim and px in ('hardness', 'specific', 'streak', 'lustre', 'cleavage'): cutwords.append(KWC.get(px)); continue
            if px and c and c['status'] in ('unsupported', 'removed'): cutwords.append(KWC.get(px)); continue
            if px and c and c.get('narrowed_to'): v = fmt_num(c['narrowed_to']); cutwords.append(KWC.get(px))
            mk = R.mark(c['by'], part=(c['status'] == 'partially supported')) if (px and c) else ''
            dl += '<div class="pr"><dt>%s</dt><dd%s>%s%s</dd></div>' % (E(k), ' class="l"' if l else '', E(v), mk)
            continue
        dl += '<div class="pr"><dt>%s</dt><dd%s>%s%s</dd></div>' % (E(k), ' class="l"' if l else '', E(v), R.mark(row_refs.get(k), k in ne_rows))
    # header
    alias = '<div class="alias">اسم بديل: %s</div>' % E(e['alias']) if e.get('alias') else ''
    badges = ''
    if e.get('mineraloid'): badges += '<span class="badge">شبه معدن (<bdi dir="ltr" class="lat">mineraloid</bdi>)</span>'
    if t2 and t2['short']: badges += '<span class="badge">مقال قصير</span>'
    h = '<div class="head"><h1>%s</h1><span class="en lat">%s</span><span class="fm lat">%s</span>%s<div class="badges">%s</div></div>' % (E(e['ar']), E(e['en']), E(fsub(e['formula'])), alias, badges)
    ph = photo_of(e); cr = credit_of(e); fig = ''
    if ph:
        capt = ''
        if cr: capt = '<figcaption>صورة: <a href="%s" rel="noopener">%s</a> · الترخيص: %s%s</figcaption>' % (E(cr[2]), E(cr[0]), lic_html(cr[1]), (' · ' + E(note_of(e))) if note_of(e) else '')
        w_, h_ = dims(ph); fig = '<figure class="ph"><img src="../../%s" alt="%s" width="%d" height="%d" style="aspect-ratio:%d/%d" decoding="async">%s</figure>' % (ph, E(e['en']), w_, h_, w_, h_, capt)
    elif (d.get('photoHot') or {}).get(e['id']): fig = hot_box(d['photoHot'][e['id']])
    else: fig = '<p class="sm mut">لا توجد صورة</p>'
    lead = e['lead']; tests = e.get('tests')
    if cit:
        if eg_removed(cit): lead = drop_s(lead, EGP)
        if lim:
            lead = 'الليمونيت خليط من أكاسيد الحديد المائية، وليس نوعًا معدنيًّا واحدًا: يغلب عليه الجيوثيت مع الكاولينيت والكوارتز وقليل من الليبيدوكروسيت.'
            cc_ = cc.get('composition') or cc.get('occurrence')
        dm = cc.get('description')
        lead_mark = R.mark((dm or {}).get('by') or (list(R.ix)[:1] if lim else []), part=bool(dm and dm['status'] == 'partially supported'))
        cw = [w for w in cutwords if w]
        if tests:
            tests = ' '.join(x for x in sents(tests) if not any(w in x for w in cw))
    if t2: lead = 'مقال قصير. فيه اسم المعدن وصيغته ونظامه البلوري وخصائصه المقيسة مع مصدر كل منها، وفقرة موجزة. الأقسام التي لم يُعثر لها على مصدر لم تُكتب بعد.'
    if cit and occ and not eg_removed(cit) and lead:
        lead_html = ' '.join(E(x) + (R.mark(eg_only(cit) or occ) if EGP.search(x) else '') for x in sents(lead)) + lead_mark
    else: lead_html = E(lead) + lead_mark if lead else ''
    body = h + fig + facts_strip(e, 'ar') + ('<p class="lead">%s</p>' % lead_html if lead else '') + gallery(e, 'ar')
    if tests: body += '<div class="box"><b>للتأكد بسرعة:</b> %s</div>' % E(tests)
    if t2 and t2.get('caution'): body += '<div class="box warn"><b>تنبيه.</b> %s</div>' % E(an(t2['caution']))
    body += '<section class="sec"><h2>الخصائص</h2><dl class="props">%s</dl></section>' % dl
    # five sections
    secs = {}
    if t2:
        pr = []
        for ptxt in t2['desc']:
            tx, _, codes = ptxt.partition('§')
            pr.append((tx, list(codes)))
        secs['made'] = [pr[0]] if pr else []
        secs['hand'] = pr[1:]
        if t2.get('groupNote'): secs['made'] = secs.get('made', []) + [(t2['groupNote'], ['w'] if 'albite' not in e['id'] else ['p'])]
        if t2.get('where'): secs['where'] = [(t2['where'], ['h'])]
    else:
        lg = L.get(e['id'], {})
        for k, _ in SECS: secs[k] = [(x, []) for x in lg.get(k, [])]
        if cit:
            if eg_removed(cit):
                for _k in secs: secs[_k] = [(x2, []) for x2 in (drop_s(x, EGP) for x, _c in secs.get(_k, [])) if x2]
                secs['where'] = [(x, ['handbook:' + e['id']]) for x, _c in secs.get('where', [])]
            else: secs['where'] = [(x, (eg_only(cit) or occ) if EGP.search(x) else occ) for x, _c in secs.get('where', [])]
    for k, a in SECS:
        items = secs.get(k) or []
        if items: inner = '<div class="txt">%s</div>' % ''.join('<p>%s%s</p>' % (E(an(x) if t2 else x), R.mark([c for c in cs if c in R.ix])) for x, cs in items)
        else: inner = '<p class="pending">لم يُكتب هذا القسم بعد. لا نكتب فيه شيئًا ما لم نجد له مصدرًا.</p>'
        body += acc(k, a, inner)
        if k == 'tell' and not t2 and L.get(e['id'], {}).get('alabaster'):
            body += '<section class="sec"><h2>عن اسم «الألباستر»</h2><div class="txt">%s</div></section>' % ''.join('<p>%s</p>' % E(x) for x in L[e['id']]['alabaster'])
    # sources
    srcn = ''
    if t2: srcn = '<p class="sm mut">العلامات [1] وما بعدها تشير إلى مصدر كل خاصية وكل فقرة. العلامة ≠ تعني أن مصدرين اختلفا واعتمدنا أحدهما، والتفصيل في «مراجعة المصادر».</p>'
    elif cit: srcn = '<p class="sm mut">العلامة [1] بجانب المعلومة تفتح مرجعها. العلامة المتقطعة تعني أن المصدر يدعم المعلومة جزئيًّا. حيث لا علامة فلا مصدر مسجَّل للمعلومة. قيم الصلابة والوزن النوعي مأخوذة من مدخل Handbook of Mineralogy حيث وُجد.</p>'
    else: srcn = '<p class="sm mut">العلامات [1] تشير إلى مصدر الخاصية المعلَّمة وحدها. الفقرات في الأقسام الخمسة لم تُنسب فقرةً فقرة بعد، ومصادرها العامة في القائمة.</p>'
    sh = R.html() if R.items else '<p class="pending">لا مصدر مسجَّل لهذا المقال بعد.</p>'
    chkh = ('<details class="chk" id="chk"><summary>مراجعة المصادر لهذا المعدن</summary><ul>%s</ul></details>' % ''.join('<li>%s</li>' % E(an(c)) for c in chk)) if chk else ''
    body += '<section class="sec"><h2>المصادر</h2>%s%s%s</section>' % (srcn, sh, chkh)
    lg = L.get(e['id'], {})
    if lg.get('appnote'): body += '<p class="sm mut"><b>ملاحظة عن التطبيق:</b> %s</p>' % E(lg['appnote'])
    # related
    rel = [x for x in e['related'] if x in MBY and x != e['id']]
    for m in MINS:
        if len(rel) >= 6: break
        if m['group'] == e['group'] and m['id'] != e['id'] and m['id'] not in rel: rel.append(m['id'])
    rel = rel[:6]
    body += '<section class="sec"><h2>مقالات متصلة</h2><div class="chips">%s</div></section>' % ''.join('<a href="../%s/">%s</a>' % (x, E(MBY[x]['ar'])) for x in rel)
    return page('%s (%s) — الموسوعة' % (e['ar'], e['en']), bar(3, [('../../', 'الموسوعة'), ('../../minerals/', 'المعادن'), (None, e['ar'])]) + body, 3)
def rock2_article(e):
    r = e['r2']; R = Refs()
    if r.get('qid'): R.add('w', 'ويكيداتا (التصنيف والاسم العربي)', 'https://www.wikidata.org/wiki/' + r['qid'])
    if r.get('wp') and r.get('srcLead') == 'ar' and r.get('wpAr'):
        R.add('p', 'Wikipedia (العربية): %s، الفقرة الافتتاحية' % r['ar'], r['wpAr'])
        R.add('e', 'Wikipedia (الإنجليزية): %s، الفقرة الافتتاحية' % r['en'], r['wp'])
    elif r.get('wp'): R.add('p', 'Wikipedia (الإنجليزية): %s، الفقرة الافتتاحية، مترجمة إلى العربية' % r['en'], r['wp'])
    u = r.get('usgs') if isinstance(r.get('usgs'), dict) else None
    if u: R.add('u', u['label'], u['url'])
    rrefs = r.get('refs') or {}
    for key, rv in rrefs.items(): R.add(key, rv[0], rv[1] if len(rv) > 1 else None)
    lead_keys = (['w1'] if 'w1' in rrefs else []) or (['u'] if u else (['p'] if r.get('wp') else []))
    badges = '<span class="badge">مقال قصير</span>' + ('<span class="badge refb">مدخل مرجعي</span>' if r.get('ref') else '')
    al = '<div class="alias">اسم بديل: %s</div>' % E(e['alias']) if e.get('alias') else ''
    h = '<div class="head"><h1>%s</h1><span class="en lat">%s</span>%s<div class="badges">%s</div></div>' % (E(e['ar']), E(e['en']), al, badges)
    ph = photo_of(e); cr = credit_of(e); fig = ''
    if ph:
        capt = '<figcaption>صورة: <a href="%s" rel="noopener">%s</a> · الترخيص: %s%s</figcaption>' % (E(cr[2]), E(cr[0]), lic_html(cr[1]), (' · ' + E(note_of(e))) if note_of(e) else '') if cr else ''
        w_, h_ = dims(ph); fig = '<figure class="ph"><img src="../../%s" alt="%s" width="%d" height="%d" style="aspect-ratio:%d/%d" decoding="async">%s</figure>' % (ph, E(e['en']), w_, h_, w_, h_, capt)
    elif (d.get('photoHot') or {}).get(e['id']): fig = hot_box(d['photoHot'][e['id']])
    else: fig = '<p class="sm mut">لا توجد صورة</p>'
    body = h + fig + '<p class="lead">%s%s</p>' % (E(r['lead']), R.mark(lead_keys)) + gallery(e)
    if r.get('ref'): body += '<div class="box refb"><b>مدخل مرجعي.</b> %s</div>' % E(r['ref'])
    if r.get('caveat'): body += '<div class="box warn"><b>تنبيه.</b> %s</div>' % E(r['caveat'])
    if r.get('nameTag'): body += '<div class="box"><b>عن الاسم.</b> %s</div>' % E(r['nameTag'])
    if r.get('note'): body += '<div class="box"><b>ملاحظة.</b> %s</div>' % E(r['note'])
    if r.get('check'): body += '<div class="box"><b>عن المصدر.</b> %s</div>' % E(r['check'])
    dl = '<div class="pr"><dt>الصنف</dt><dd>%s%s</dd></div>' % (E({'نارية': 'صخر ناري', 'رسوبية': 'صخر رسوبي', 'متحولة': 'صخر متحول', 'بركانية': 'صخر بركاني'}[r['cls']]), R.mark(['w']))
    if r.get('sub'):
        dl += '<div class="pr"><dt>الصنف الفرعي</dt><dd>%s%s</dd></div>' % (E(LAB.get('sub', {}).get(r['sub'], {}).get('ar', r['sub'])), R.mark(['w']))
    if r.get('comp'):
        dl += '<div class="pr"><dt>التركيب</dt><dd>%s%s</dd></div>' % (E('، '.join(r['comp'])), R.mark(['w']))
    body += '<section class="sec"><h2>الخصائص</h2><dl class="props">%s</dl></section>' % dl
    sc = r.get('secs') or {}; ps = r.get('psrc') or {}
    for k, a in SECS:
        items = sc.get(k) or []
        marks = ps.get(k) or []
        if items: body += acc(k, a, '<div class="txt">%s</div>' % ''.join('<p>%s%s</p>' % (E(x), R.mark(marks[i] if i < len(marks) else ['p'])) for i, x in enumerate(items)))
        else: body += acc(k, a, '<p class="pending">لم يُكتب هذا القسم بعد. لا نكتب فيه شيئًا ما لم نجد له مصدرًا.</p>')
    src_line = ('مصدر هذا المقال بيان من هيئة المسح الجيولوجي الأمريكية (USGS)، والعلامة [1] بجانب المعلومة تفتح مرجعه.'
                if u else 'مقال قصير: مصدره ويكيداتا وويكيبيديا الإنجليزية، ولم تُربط به أوراق محكَّمة بعد. العلامة [1] بجانب المعلومة تفتح مرجعها.')
    body += '<section class="sec"><h2>المصادر</h2><p class="sm mut">%s</p>%s</section>' % (E(src_line), R.html())
    rel = [('../%s/' % x['id'], x['ar']) for x in ROCKS if x['cls'] == e['cls'] and x['id'] != e['id']][:6]
    body += '<section class="sec"><h2>مقالات متصلة</h2><div class="chips">%s</div></section>' % ''.join('<a href="%s">%s</a>' % (h_, E(t)) for h_, t in rel)
    return page('%s (%s) — الموسوعة' % (e['ar'], e['en']), bar(3, [('../../', 'الموسوعة'), ('../../rocks/', 'الصخور'), (None, e['ar'])]) + body, 3)
def rock_article(e):
    if e.get('r2'): return rock2_article(e)
    r = e['raw']; R = Refs(); lg = L.get(e['id'], {})
    for s in lg.get('src', []):
        m = re.match(r'Wikidata (Q\d+)', s)
        if m: R.add('w', 'ويكيداتا', 'https://www.wikidata.org/wiki/' + m.group(1))
        else: R.add(s, s, None)
    cit = CIT.get(e['id']); cc = {}
    if cit: R, cc = cit_refs(cit)
    for key, rv in (lg.get('refs') or {}).items():          # paragraph-level sources, when the entry carries them 
        R.add(key, rv[0], rv[1] if len(rv) > 1 else None)
    c = lab('cls', r['cls']); st = lab('structure', r['structure']); gr = lab('grain', r['grain']) if r['grain'] != 'any' else {'ar': 'متغيرة'}
    RSTR = {}
    km = [MBY[k] for k in r['keyMinerals'] if k in MBY]
    dl = ''
    ACID = {'none': 'لا تفاعل', 'weak': 'فوران ضعيف', 'strong': 'فوران قوي'}; SHADE = {'light': 'فاتح', 'dark': 'غامق', 'any': 'متغير'}
    for k, v in [('الصنف', {'نارية': 'صخر ناري', 'رسوبية': 'صخر رسوبي', 'متحولة': 'صخر متحول'}.get(r['cls'], r['cls'])), ('النسيج', st['ar']), ('الحبيبات', gr['ar']), ('اللون العام', SHADE.get(r['shade'])), ('التفاعل مع الحمض', ACID.get(r['acid']))]:
        if not v: continue
        cl = cc.get('class') if k in ('الصنف', 'النسيج', 'الحبيبات', 'اللون العام') else None
        dl += '<div class="pr"><dt>%s</dt><dd>%s%s</dd></div>' % (E(k), E(v), R.mark(cl['by'], part=cl['status'] == 'partially supported') if cl else '')
    if e.get('sub'):
        dl += '<div class="pr"><dt>الصنف الفرعي</dt><dd>%s%s</dd></div>' % (E(LAB.get('sub', {}).get(e['sub'], {}).get('ar', e['sub'])), R.mark(['w']))
    kc = cc.get('key')
    if km: dl += '<div class="pr"><dt>المعادن الأساسية</dt><dd>%s%s</dd></div>' % ('، '.join('<a href="../../m/%s/">%s</a>' % (m['id'], E(m['ar'])) for m in km), R.mark(kc['by'], part=kc['status'] == 'partially supported') if kc else '')
    al = '<div class="alias">اسم بديل: %s</div>' % E(e['alias']) if e.get('alias') else ''
    h = '<div class="head"><h1>%s</h1><span class="en lat">%s</span>%s%s</div>' % (E(e['ar']), E(e['en']), al, ('<div class="badges"><span class="badge refb">مدخل مرجعي</span></div>' if lg.get('ref') else ''))
    ph = photo_of(e); cr = credit_of(e); fig = ''
    if ph:
        capt = '<figcaption>صورة: <a href="%s" rel="noopener">%s</a> · الترخيص: %s%s</figcaption>' % (E(cr[2]), E(cr[0]), lic_html(cr[1]), (' · ' + E(note_of(e))) if note_of(e) else '') if cr else ''
        w_, h_ = dims(ph); fig = '<figure class="ph"><img src="../../%s" alt="%s" width="%d" height="%d" style="aspect-ratio:%d/%d" decoding="async">%s</figure>' % (ph, E(e['en']), w_, h_, w_, h_, capt)
    elif (d.get('photoHot') or {}).get(e['id']):
        hot = d['photoHot'][e['id']]
        lu = licence_url(hot.get('licence'))
        if hot.get('licence'):
            lic = ('<a href="%s" rel="noopener" class="lat">%s</a>' % (E(lu), E(hot['licence']))) if lu else ('<span class="lat">%s</span>' % E(hot['licence']))
            fig = ('<figure class="ph"><img src="%s" alt="%s" loading="lazy" decoding="async" referrerpolicy="no-referrer" '
                   'onerror="this.style.display=\'none\';document.getElementById(\'hotfb-%s\').style.display=\'block\'">'
                   '<figcaption>صورة: <a href="%s" rel="noopener">%s</a> · الترخيص: %s%s</figcaption>'
                   '<p class="sm mut" id="hotfb-%s" style="display:none">الصورة مستضافة عند مصدرها ولم تُنسخ إلى هذا الموقع. <a href="%s" rel="noopener">عرض الصورة في المصدر</a></p></figure>'
                   ) % (E(hot['url']), E(e['en']), E(e['id']), E(hot['page']), E(hot['author']), lic,
                        (' · ' + E(hot['note'])) if hot.get('note') else '', E(e['id']), E(hot['page']))
        else:
            fig = hot_box(hot)
    elif e['kind'] == 'r': fig = '<p class="sm mut">لا توجد صورة</p>'
    rlead = e['lead']
    if cit and eg_removed(cit): rlead = drop_s(rlead, EGP)
    dm = cc.get('description')
    body = h + fig + ('<p class="lead">%s%s</p>' % (E(rlead), R.mark(dm['by'], part=dm['status'] == 'partially supported') if dm else '') if rlead else '') + gallery(e)
    if lg.get('ref'): body += '<div class="box refb"><b>مدخل مرجعي.</b> %s</div>' % E(lg['ref'])
    nt = lg.get('nameTag')
    if nt:
        if isinstance(nt, list):
            body += '<div class="box"><b>عن الاسم.</b> %s</div>' % ' '.join('%s%s' % (E(x['t']), R.mark(x.get('k') or [])) for x in nt)
        else:
            body += '<div class="box"><b>عن الاسم.</b> %s</div>' % E(nt)
    body += '<section class="sec"><h2>الخصائص</h2><dl class="props">%s</dl></section>' % dl
    for k, a in SECS:
        items = lg.get(k) or ([e['where']] if k == 'where' and not lg.get('where') and e['where'] else [])
        if cit and eg_removed(cit): items = [x2 for x2 in (drop_s(x, EGP) for x in items) if x2]
        marks = (lg.get('psrc') or {}).get(k) or []
        inner = '<div class="txt">%s</div>' % ''.join('<p>%s%s</p>' % (E(x), R.mark(marks[i] if i < len(marks) else [])) for i, x in enumerate(items)) if items else '<p class="pending">لم يُكتب هذا القسم بعد. لا نكتب فيه شيئًا ما لم نجد له مصدرًا.</p>'
        body += acc(k, a, inner)
        if k == 'tell' and lg.get('alabaster'):
            body += '<section class="sec"><h2>عن اسم «الألباستر»</h2><div class="txt">%s</div></section>' % ''.join('<p>%s</p>' % E(x) for x in lg['alabaster'])
    sp = [z for z in d['specimens'] if z['rock'] == e['id']]
    if sp:
        body += '<section class="sec spec"><h2>عيّناتك</h2>'
        for z in sp:
            body += '<h3>%s</h3>' % E(z['ar']) + ''.join('<img loading="lazy" decoding="async" src="../../../app/photos/%s" alt="%s" width="800" height="800">' % (E(u.split('/')[-1]), E(z['en'])) for u in d['sphotos'].get(z['id'], []) if not (u.split('/')[-1] == 's_%s.jpg' % e['id'] and e['id'] not in d['rphotos'])) + '<p>%s</p>' % E(drop_s(z['thisAr'], EGP) if cit and eg_removed(cit) else z['thisAr'])
        body += '</section>'
    srcn = ('<p class="sm mut">العلامة [1] بجانب المعلومة تفتح مرجعها، وكل فقرة تحمل مرجعها.</p>' if lg.get('psrc') else
            ('<p class="sm mut">العلامة [1] بجانب المعلومة تفتح مرجعها. العلامة المتقطعة تعني دعمًا جزئيًّا. فقرات الأقسام الخمسة لم تُنسب فقرةً فقرة بعد.</p>' if cit else
             '<p class="sm mut">الفقرات في الأقسام الخمسة لم تُنسب فقرةً فقرة بعد، ومصادرها العامة في القائمة.</p>'))
    body += '<section class="sec"><h2>المصادر</h2>%s%s</section>' % (srcn, R.html() if R.items else '<p class="pending">لا مصدر مسجَّل لهذا المقال بعد.</p>')
    if lg.get('appnote'): body += '<p class="sm mut"><b>ملاحظة عن التطبيق:</b> %s</p>' % E(lg['appnote'])
    rel = [('../../m/%s/' % m['id'], m['ar']) for m in km] + [('../%s/' % x['id'], x['ar']) for x in ROCKS if x['cls'] == e['cls'] and x['id'] != e['id']][:4]
    body += '<section class="sec"><h2>مقالات متصلة</h2><div class="chips">%s</div></section>' % ''.join('<a href="%s">%s</a>' % (h_, E(t)) for h_, t in rel[:8])
    return page('%s (%s) — الموسوعة' % (e['ar'], e['en']), bar(3, [('../../', 'الموسوعة'), ('../../rocks/', 'الصخور'), (None, e['ar'])]) + body, 3)
STAT = {'approved mineral and/or valid name (A)': 'اسم معتمد', 'grandfathered mineral (G)': 'اسم قديم معتمد', 'redefined mineral (Rd)': 'اسم أُعيد تعريفه', 'renamed mineral (Rn)': 'اسم تغيّر', 'questionable (Q)': 'مشكوك فيه', 'discredited mineral (D)': 'غير معتمد', 'published without approval (N)': 'نُشر دون اعتماد', 'hypothetical mineral (H)': 'افتراضي', 'unnamed - invalid': 'بلا اسم، غير صالح'}
STATD = {'A': ['اسم معتمد', 'اسم معتمدته الجمعية الدولية للمعادن (IMA)، ويُستعمل كما هو.'],
 'G': ['اسم قديم معتمد', 'اسم سبق قواعد التسمية الحالية، وتُبقيه الجمعية كما هو دون تغيير.'],
 'Rd': ['اسم أُعيد تعريفه', 'أُعيد تعريف المعدن، فأصبح الاسم يشير إلى تعريف جديد.'],
 'Rn': ['اسم تغيّر', 'استُبدل الاسم القديم باسم جديد معتمد.'],
 'Q': ['مشكوك فيه', 'صحة المعدن أو تعريفه موضع شك، ولم يُحسم.'],
 'D': ['غير معتمد', 'لم تعد الجمعية الدولية للمعادن تعترف به نوعًا صالحًا.'],
 'N': ['نُشر دون اعتماد', 'نُشر الاسم في المطبوعات قبل أن تعتمده الجمعية.'],
 'H': ['افتراضي', 'وجوده مفترض بحسب التركيب، ولم يُعثر عليه في الطبيعة.'],
 'unnamed - invalid': ['بلا اسم، غير صالح', 'لا يحمل اسمًا معتمدًا، ولا يُعدّ نوعًا صالحًا.']}
SPJS = '''<script>(function(){%NZ% var LIB=%LIB%,STAT=%STAT%,STATD=%STATD%;
var SP={},items=[],view=[],shown=0,STEP=120,list=document.getElementById("list"),more=document.getElementById("more"),cnt=document.getElementById("cnt"),q=document.getElementById("q"),st=document.getElementById("st");
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function AD(n){return String(n)}
function stat(x){return x.ima[0]||""}
function code(x){var m=/\(([A-Za-z]+)\)$/.exec(stat(x));return m?m[1]:stat(x)}
function valid(x){return /\((A|G|Rd|Rn)\)$/.test(stat(x))}
function rank(x){return LIB[x.q]?0:(valid(x)?1:2)}
/* the licence link is the same mapping the articles use, so a species thumb is credited the same way */
function licUrl(n){n=String(n||"").trim();if(!n)return "";
if(n==="CC0")return "https://creativecommons.org/publicdomain/zero/1.0/";
if(n==="Public domain")return "https://creativecommons.org/publicdomain/mark/1.0/";
var m=/^CC BY(-[A-Z]{2})?(-SA)? ([0-9.]+)(?: ([a-z]{2}))?/.exec(n);if(!m)return "";
var parts=["by"];if(m[1])parts.push(m[1].replace("-","").toLowerCase());if(m[2])parts.push("sa");
return "https://creativecommons.org/licenses/"+parts.join("-")+"/"+m[3]+"/"+(m[4]?m[4]+"/":"")}
/* one species thumb, only when the record carries its credit too: a thumb without its author and licence is not shown */
function thumbOf(q){var p=SP[q];if(!p||!p.thumb||!p.author||!p.licence||!p.source)return "";
var u=/^(https?:|\/)/.test(p.thumb)?p.thumb:"../../app/"+p.thumb;
/* a span, not a link: a row that is already a link cannot hold another one, and the browser
   would hoist this out of the row. The source page is linked from the credit line instead. */
return '<span class="th" title="'+esc(p.author+" — "+p.licence)+'"><img src="'+esc(u)+'" alt="" width="56" height="56" loading="lazy" decoding="async"></span>'}
function credOf(q){var p=SP[q];if(!p||!p.thumb||!p.author||!p.licence||!p.source)return "";var lu=licUrl(p.licence);
var who=p.author;
var full=esc(who)+" · "+esc(p.licence);
return '<span class="en lat cr" title="'+full+'"><a class="au" href="'+esc(p.source)+'" target="_blank" rel="noopener" title="'+esc(who)+'">'+esc(who)+"</a><span class=\'sep\'> · </span>"+(lu?'<a class="lic" href="'+esc(lu)+'" target="_blank" rel="noopener" class="lat">'+esc(p.licence)+"</a>":'<span class="lic">'+esc(p.licence)+"</span>")+"</span>"}
function draw(reset){if(reset){list.innerHTML="";shown=0}
var end=Math.min(view.length,shown+STEP),h="";
for(var i=shown;i<end;i++){var x=view[i],L=LIB[x.q],im=L&&L[3]?'<img src="../../app/'+L[3]+'" alt="" width="56" height="56" loading="lazy" decoding="async">':"";
var th=thumbOf(x.q),cr=credOf(x.q);
var meta=esc((x.f[0]||"—")+" · "+(x.sys[0]||"—").replace(" crystal system","")),sl=STAT[stat(x)]||"";
var names=(L?'<a class="nm" href="../m/'+L[0]+'/">':'<span class="nm">')+(L?'<span class="an">'+esc(L[1])+'</span>':"")+'<span class="'+(L?"en":"an")+' lat" style="'+(L?"":"font-size:17px")+'">'+esc(x.en)+'</span>'+(L?'</a>':'</span>');
var inner=(th||im)+'<span class="tx">'+names+'<span class="en lat">'+meta+'</span>'+cr+'</span>'+(sl?'<button type="button" class="badge" style="flex:none;cursor:pointer" data-st="'+esc(code(x))+'">'+sl+'</button>':"");
h+='<div class="row">'+inner+'</div>'}
list.insertAdjacentHTML("beforeend",h);shown=end;more.hidden=shown>=view.length;cnt.textContent=AD(view.length)+" من "+AD(items.length)+" نوعًا"}
function hays(x){if(!x._h){x._h=nzs(x.en)+" "+nzs(x.f[0]||"")+" "+nzs((LIB[x.q]||[])[1]||"")}return x._h}
function filter(){var s=nzs(q.value.trim()),t=st.value;view=items.filter(function(x){return(!t||(t==="valid"?valid(x):code(x)===t))&&(!s||qscore(s,hays(x))>0)});if(!view.length&&t&&s){st.value="";return filter()}view.sort(function(a,b){return rank(a)-rank(b)});draw(true)}
/* app/species_photos.json is written by the photo pipeline and may not exist yet: a missing file leaves
   every row exactly as it was, and a row with no record gets no image and no gap */
fetch("../../app/species_photos.json").then(function(r){return r.ok?r.json():null}).then(function(j){
if(j&&typeof j==="object"&&!Array.isArray(j)){SP=j;if(items.length)draw(true)}}).catch(function(){});
fetch("../../app/mineral_index.json").then(function(r){return r.json()}).then(function(j){items=j.items;document.getElementById("src").textContent="المصدر: ويكيداتا (CC0). الاسم المعروض لاتيني، والصيغة والنظام البلوري منها، وحالة الاسم من تسمية الجمعية الدولية للمعادن (IMA).";
var seen={};items.forEach(function(x){var s=stat(x);if(s&&!seen[s]){seen[s]=1;var o=document.createElement("option");o.value=code(x);o.textContent=STAT[s]||s;st.appendChild(o)}});st.value="valid";filter()});
function statInfo(c){var d=STATD[c]||[STAT[c]||c,""];var b=document.getElementById("statbox");
b.innerHTML='<div class="txt"><b>'+esc(d[0])+'</b><p>'+esc(d[1])+'</p></div><button type="button" class="chip" onclick="document.getElementById(&#39;statbox&#39;).hidden=true">إغلاق</button>';b.hidden=false}
list.addEventListener("click",function(e){var t=e.target.closest?e.target.closest("button[data-st]"):null;if(t){e.preventDefault();statInfo(t.getAttribute("data-st"))}});
q.addEventListener("input",filter);st.addEventListener("change",filter);more.addEventListener("click",function(){draw(false)});})();</script>'''
def species():
    lib = {m['qid']: [m['id'], m['ar'], 0, d['thumbs'].get(m['id'], '')] for m in MINS if m.get('qid') and m['id'] not in ('garnet', 'tourmaline')}
    n = len(json.load(open('app/mineral_index.json'))['items'])
    body = bar(2, [('../', 'الموسوعة'), ('../minerals/', 'المعادن'), (None, 'فهرس الأنواع')])
    body += '<style>.row .th{flex:none;width:56px;height:56px;border-radius:14px;overflow:hidden;background:var(--card2);display:block;border:2px solid var(--line)}.row .th img{width:56px;height:56px;object-fit:cover;display:block}.row .cr{display:flex;align-items:baseline;font-size:10.5px;line-height:1.35;color:var(--muted);white-space:nowrap;overflow:hidden;min-width:0;margin-top:1px}.row .cr .au{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.row .cr .sep,.row .cr .lic{flex:none}.row .cr a{color:inherit;text-decoration:underline}.row .nm{display:block;text-decoration:none;color:inherit}</style>'
    body += '<div class="hero"><h1>فهرس الأنواع المعدنية</h1><p>%s نوعًا: أسماء وصيغ ونظام بلوري وحالة الاعتماد، وليست مقالات. المعادن التي لها مقال في الموسوعة تظهر أولًا وتفتح مقالها.</p></div>' % an(n)
    body += '<div class="note"> الأسماء العربية لا تُعرض إلا لمعادن الموسوعة، فلا نعرض اسمًا عربيًّا ما لم يتفق عليه مصدر ثانٍ.</div>'
    body += '<p class="sm mut">الحالة بجانب كل اسم هي حالة الاسم نفسه في تسمية الجمعية الدولية للمعادن (IMA)، لا جهة تملك المعدن: اسم معتمد، أو قديم معتمد، أو أُعيد تعريفه، أو تغيّر، أو غير معتمد. اضغط الحالة ليُشرح معناها.</p>'
    body += '<input id="q" class="search" type="search" placeholder="ابحث بالاسم اللاتيني أو الصيغة" autocomplete="off"><select id="st" class="search" style="padding:12px 16px"><option value="valid">الأنواع القائمة فقط</option><option value="">كل الحالات</option></select>'
    body += '<div id="statbox" hidden style="position:fixed;inset-inline:12px;bottom:12px;z-index:40;display:flex;align-items:center;gap:12px;padding:12px 14px;border:2.5px solid var(--line);border-radius:20px;background:var(--card);box-shadow:6px 6px 0 var(--shc)"><div class="txt" style="flex:1"><b></b><p class="sm mut" style="margin:4px 0 0"></p></div></div><p class="sm mut" id="cnt"></p><div class="grp" id="list" style="padding:6px 14px"></div><button id="more" hidden class="search" style="text-align:center;cursor:pointer">عرض المزيد</button><p class="sm mut" id="src"></p>'
    js = SPJS.replace('%NZ%', norm_js()).replace('%LIB%', json.dumps(lib, ensure_ascii=False, separators=(',', ':'))).replace('%STAT%', json.dumps(STAT, ensure_ascii=False, separators=(',', ':'))).replace('%STATD%', json.dumps(STATD, ensure_ascii=False, separators=(',', ':')))
    return page('فهرس الأنواع المعدنية — الموسوعة', body, 2, script=js)
def write(p, t):
    os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w', encoding='utf-8').write(t)
def build():
    # one shared stylesheet for all 562 encyclopedia pages (was inlined in
    # every page): keeps pages and the offline precache light.
    write('enc/enc.css', mincss(CSS.replace('FDIR', '../') + ACC_CSS + SW_CSS + DENSE_CSS + BTN_CSS + PRESS_CSS + GAL_CSS + TOP_CSS + LIVING_CSS + FACTS_CSS) + '\n')
    for sub in ('m', 'r'): shutil.rmtree('enc/' + sub, ignore_errors=True)
    write('enc/species/index.html', species()); write('enc/index.html', door()); write('enc/minerals/index.html', minerals_index()); write('enc/rocks/index.html', rocks_index())
    for e in MINS: write('enc/m/%s/index.html' % e['id'], mineral_article(e))
    for e in ROCKS: write('enc/r/%s/index.html' % e['id'], rock_article(e))
    write('enc/more/index.html', '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=../minerals/"><title>المعادن</title></head><body><a href="../minerals/">المعادن</a></body></html>')
    return ['enc/index.html', 'enc/minerals/index.html', 'enc/rocks/index.html'] + ['enc/m/%s/index.html' % e['id'] for e in MINS] + ['enc/r/%s/index.html' % e['id'] for e in ROCKS]
if __name__ == '__main__':
    pages = build(); print('enc site', len(MINS), 'minerals', len(ROCKS), 'rocks', len(pages), 'pages')
