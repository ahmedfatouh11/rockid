# -*- coding: utf-8 -*-
"""The reading site at the root: hero, drawer menu, encyclopedia of every photographed type, and a guide."""
import os, glob
from PIL import Image

AR_DIGITS = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')

GROUP_EN = {
    'عنصر حر': 'native element', 'كبريتيد': 'sulfide', 'أكسيد': 'oxide',
    'هيدروكسيد': 'hydroxide', 'كربونات': 'carbonate', 'كبريتات': 'sulfate',
    'هاليد': 'halide', 'سيليكات': 'silicate', 'فوسفات': 'phosphate',
    'تنجستات': 'tungstate',
}
GROUP_ORDER = ['عنصر حر', 'كبريتيد', 'أكسيد', 'هيدروكسيد', 'كربونات', 'كبريتات',
               'هاليد', 'سيليكات', 'فوسفات', 'تنجستات']
CLASS_EN = {'نارية': 'igneous', 'رسوبية': 'sedimentary', 'متحولة': 'metamorphic'}


def num(s, ar=True):
    s = str(s)
    return s.translate(AR_DIGITS) if ar else s


def fmt(v):
    if v is None:
        return ''
    if abs(v - round(v)) < 0.05:
        return str(int(round(v)))
    return ('%.1f' % v).rstrip('0').rstrip('.')


def rng(a, b, ar):
    if a is None and b is None:
        return ''
    if a is None:
        return num(fmt(b), ar)
    if b is None:
        return num(fmt(a), ar)
    if abs(a - b) < 0.05:
        return num(fmt(a), ar)
    if ar:
        # a dash between two Arabic-Indic numbers gets reordered by bidi in RTL text,
        # so the Arabic range is written with a word instead
        return num(fmt(a), ar) + ' إلى ' + num(fmt(b), ar)
    return fmt(a) + '–' + fmt(b)


def esc(s):
    return (str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
            .replace('"', '&quot;'))


def leaf(tag, ar, en, cls=''):
    c = ' class="%s"' % cls if cls else ''
    return '<%s%s data-ar="%s" data-en="%s">%s</%s>' % (tag, c, esc(ar), esc(en), esc(ar), tag)


def make_images(site, width=900):
    out = os.path.join(site, 'enc')
    os.makedirs(out, exist_ok=True)
    made = []
    for f in sorted(glob.glob(os.path.expanduser('~/rockid2/web/photos_hi/*.jpg'))):
        im = Image.open(f).convert('RGB')
        if im.width > width:
            h = int(round(im.height * width / im.width))
            im = im.resize((width, h), Image.LANCZOS)
        name = os.path.basename(f)
        im.save(os.path.join(out, name), 'JPEG', quality=82, optimize=True, progressive=True)
        made.append(name)
    return made


CSS = """
  @font-face{font-family:"Limelight";src:url(fonts/Limelight-400-latin.woff2) format("woff2");font-weight:400;font-display:swap}
  @font-face{font-family:"ElMessiri";src:url(fonts/ElMessiri-400-arabic.woff2) format("woff2");font-weight:400;font-display:swap}
  @font-face{font-family:"ElMessiri";src:url(fonts/ElMessiri-600-arabic.woff2) format("woff2");font-weight:600;font-display:swap}
  @font-face{font-family:"Almarai";src:url(fonts/Almarai-400-arabic.woff2) format("woff2");font-weight:400;font-display:swap}
  @font-face{font-family:"Almarai";src:url(fonts/Almarai-700-arabic.woff2) format("woff2");font-weight:700;font-display:swap}
  @font-face{font-family:"Montserrat";src:url(fonts/Montserrat-latin.woff2) format("woff2");font-weight:100 900;font-display:swap}
  @font-face{font-family:"AlegreyaSC";src:url(fonts/AlegreyaSansSC-400-latin.woff2) format("woff2");font-weight:400;font-display:swap}
  @font-face{font-family:"AlegreyaSC";src:url(fonts/AlegreyaSansSC-700-latin.woff2) format("woff2");font-weight:700;font-display:swap}  :root{--bg:#0A0A0B;--ink:#F2F2F5;--muted:#9A9AA3;--line:rgba(255,255,255,.10);--grad:linear-gradient(135deg,#7C3AED,#E8388F);--panel:#151517}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  html{overflow-x:hidden}
  body{background:var(--bg);color:var(--ink);font-family:-apple-system,"Segoe UI",system-ui,"Noto Naskh Arabic","Noto Kufi Arabic",sans-serif;
    -webkit-text-size-adjust:100%;overflow-x:hidden}
  a{color:inherit}
  .glow{position:absolute;inset:-10% 0 auto 0;height:60vh;pointer-events:none;z-index:0;
    background:radial-gradient(60% 55% at 70% 0%,rgba(124,58,237,.32),rgba(232,56,143,.08) 45%,transparent 72%)}
  .lp{position:relative;z-index:1;max-width:600px;margin:0 auto}
  .glow{max-width:100vw}
  /* top bar over the hero */
  .top{position:absolute;top:0;inset-inline:0;z-index:6;display:flex;align-items:center;justify-content:space-between;
    padding:12px 14px;gap:10px}
  .brand{font-weight:800;font-size:15px;letter-spacing:.2px;text-shadow:0 1px 12px rgba(0,0,0,.6)}
  .burger{width:46px;height:46px;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;
    background:rgba(22,22,24,.55);border:1px solid var(--line);border-radius:14px;cursor:pointer;padding:0;
    -webkit-tap-highlight-color:transparent;transition:background .13s ease-out,border-color .13s ease-out,transform .13s ease-out}
  .burger span{display:block;width:20px;height:2px;border-radius:2px;background:var(--ink)}
  .burger:active{transform:scale(.97);background:rgba(255,255,255,.14)}
  @media (hover:hover) and (pointer:fine){
    .burger:hover{background:rgba(124,58,237,.30);border-color:rgba(124,58,237,.65)}
  }
  /* drawer */
  .scrim{position:fixed;inset:0;background:rgba(0,0,0,.55);opacity:0;pointer-events:none;transition:opacity .18s ease-out;z-index:8}
  .scrim.on{opacity:1;pointer-events:auto}
  .drawer{position:fixed;top:0;bottom:0;inset-inline-end:0;width:min(88vw,380px);z-index:9;background:#101012;
    border-inline-start:1px solid var(--line);transform:translateX(-105%);visibility:hidden;
    transition:transform .22s cubic-bezier(.2,.7,.2,1);
    display:flex;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch;box-shadow:-12px 0 40px rgba(0,0,0,.5)}
  html[dir="ltr"] .drawer{transform:translateX(105%)}
  .drawer.on{transform:none;visibility:visible}
  .dhead{position:sticky;top:0;background:#101012;display:flex;align-items:center;justify-content:space-between;
    padding:12px 14px;border-bottom:1px solid var(--line);z-index:1}
  .dhead b{font-size:15px}
  .x{width:44px;height:44px;border-radius:12px;background:transparent;border:1px solid var(--line);color:var(--ink);
    font:700 16px/1 inherit;cursor:pointer;transition:background .13s ease-out}
  .x:hover{background:rgba(255,255,255,.08)}
  .x:active{background:rgba(255,255,255,.14)}
  .dhalf{padding:8px 0}
  .drow{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:52px;padding:14px 16px;
    text-decoration:none;font-size:15px;font-weight:600;background:transparent;border:0;width:100%;text-align:start;
    color:var(--ink);cursor:pointer;font-family:inherit;transition:background .13s ease-out}
  .drow:hover{background:rgba(124,58,237,.16)}
  .drow:active{background:rgba(124,58,237,.26)}
  .drow .hint{color:var(--muted);font-size:12.5px;font-weight:500}
  .drow.big{font-size:16px;font-weight:800;border-top:1px solid var(--line)}
  .dsep{height:1px;background:var(--line);margin:6px 16px}
  .dlabel{padding:10px 16px 4px;color:var(--muted);font-size:11.5px;letter-spacing:.14em;font-weight:700}
  .dgrp{border-top:1px solid rgba(255,255,255,.06)}
  .dgrp>summary{list-style:none;cursor:pointer;padding:13px 16px;font-size:14px;font-weight:600;display:flex;
    align-items:center;gap:8px;transition:background .13s ease-out}
  .dgrp>summary .gl{flex:0 1 auto}
  .dgrp>summary .gc{margin-inline-start:auto;color:var(--muted);font-size:13px;font-weight:600;
    font-variant-numeric:tabular-nums}
  .dgrp>summary::-webkit-details-marker{display:none}
  .dgrp>summary::after{content:"›";color:var(--muted);font-size:18px;line-height:1;transition:transform .15s ease-out}
  html[dir="rtl"] .dgrp>summary::after{content:"‹"}
  .dgrp[open]>summary::after{transform:rotate(90deg)}
  .dgrp>summary:hover{background:rgba(255,255,255,.05)}
  .dgrid{display:grid;grid-template-columns:1fr 1fr;gap:0 8px;padding:0 10px 12px}
  .dgrid a{display:block;padding:9px 8px;font-size:13.5px;color:#C9C9D1;text-decoration:none;border-radius:9px;
    transition:background .13s ease-out,color .13s ease-out}
  .dgrid a:hover{background:rgba(124,58,237,.20);color:#fff}
  /* notice sheet */
  .sheet{position:fixed;inset-inline:0;bottom:0;z-index:10;background:#131315;border-top:1px solid var(--line);
    border-radius:22px 22px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom));transform:translateY(105%);
    visibility:hidden;transition:transform .22s cubic-bezier(.2,.7,.2,1);max-width:600px;margin:0 auto}
  .sheet.on{transform:none;visibility:visible}
  .sheet h3{margin:0 0 8px;font-size:18px}
  .sheet p{margin:0 0 10px;color:#C9C9D1;font-size:14.5px;line-height:1.75}
  .sheet ul{margin:0 0 16px;padding-inline-start:18px;color:#C9C9D1;font-size:14px;line-height:1.9}
  .sheet .go{display:block;text-align:center;text-decoration:none;background:var(--grad);color:#fff;font-weight:800;
    border-radius:999px;padding:15px;font-size:15px}
  .sheet .close{display:block;width:100%;margin-top:8px;background:transparent;border:0;color:var(--muted);
    font:600 14px/1 inherit;padding:12px;cursor:pointer}
  /* hero */
  .hero{position:relative;height:min(84vh,560px);overflow:hidden;border-radius:0 0 26px 26px}
  .heroimg{position:absolute;inset:0;background-size:cover;background-position:center;animation:kb 24s ease-out both;will-change:transform}
  @media (min-width:1000px){.heroimg{background-image:url(enc/hero-1400.jpg)}}
  .herograd{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,10,11,.28) 0%,rgba(10,10,11,.52) 42%,rgba(10,10,11,.93) 78%,var(--bg) 100%)}
  .herotext{position:absolute;inset-inline:0;bottom:0;padding:0 20px 24px;text-align:center}
  .herotext h1{font-size:clamp(27px,7.6vw,38px);line-height:1.18;margin:0 0 12px;font-weight:800;text-shadow:0 2px 22px rgba(0,0,0,.55)}
  .herotext p{margin:0 auto 20px;max-width:36ch;color:#DADAE0;font-size:15px;line-height:1.65}
  .cta a{display:inline-flex;align-items:center;justify-content:center;border-radius:999px;padding:16px 30px;min-height:52px;
    font-weight:800;font-size:15.5px;text-decoration:none;background:var(--grad);color:#fff;
    box-shadow:0 8px 26px rgba(232,56,143,.28);transition:transform .13s ease-out,filter .13s ease-out}
  .cta a:hover{filter:brightness(1.08);transform:translateY(-1px)}
  .cta a:active{transform:none;filter:brightness(.96)}
  /* encyclopedia */
  .enc{padding:26px 18px 0}
  .enc h2{font-size:24px;margin:0 0 8px;font-weight:800}
  .enc .lead{color:#C9C9D1;font-size:15px;line-height:1.8;margin:0 0 18px}
  .toc{display:flex;gap:10px;margin:0 0 8px}
  .toc a{flex:1;text-decoration:none;color:var(--ink);background:rgba(255,255,255,.05);border:1px solid var(--line);
    border-radius:14px;padding:12px 14px;font-size:13.5px;line-height:1.4;transition:background .13s ease-out,border-color .13s ease-out}
  .toc a:hover{background:rgba(124,58,237,.14);border-color:rgba(124,58,237,.5)}
  .toc b{display:block;font-size:15px;font-weight:800;margin-bottom:2px}
  .sec{margin:34px 0 10px;font-size:12.5px;letter-spacing:.14em;color:var(--muted);font-weight:700}
  .ent{padding:22px 0 26px;border-top:1px solid var(--line)}
  .ph{margin:0 0 16px}
  .ph img{width:100%;height:auto;display:block;border-radius:18px;background:#141416}
  .nm{font-size:22px;margin:0 0 12px;font-weight:800;line-height:1.3}
  .nm .lat{display:block;font-size:12.5px;font-weight:600;color:var(--muted);letter-spacing:.06em;margin-top:4px}
  .props{margin:0 0 14px;display:grid;grid-template-columns:auto 1fr;gap:0}
  .props .pr{display:contents}
  .props dt{color:var(--muted);font-size:12.5px;padding:7px 14px 7px 0;border-top:1px solid rgba(255,255,255,.05)}
  .props dd{margin:0;font-size:13.5px;padding:7px 0;border-top:1px solid rgba(255,255,255,.05);line-height:1.6}
  .body{margin:0 0 12px;font-size:15px;line-height:1.9;color:#E4E4E9}
  .how,.where{margin:0;font-size:14px;line-height:1.85;color:#C6C6CE;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.04)}
  .how::before{content:"كيف تعرفه · ";color:var(--muted);font-weight:700}
  .where::before{content:"أين يوجد · ";color:var(--muted);font-weight:700}
  html[lang="en"] .how::before{content:"How to recognise it · "}
  html[lang="en"] .where::before{content:"Where it is found · "}
  .foot{padding:26px 18px 40px;color:var(--muted);font-size:12.5px;line-height:1.8;text-align:center;border-top:1px solid var(--line);margin-top:10px}
  /* guide page */
  .gwrap{max-width:600px;margin:0 auto;padding:0 18px 48px}
  .ghead{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:12px;padding:12px 0;
    background:rgba(10,10,11,.92);backdrop-filter:none;border-bottom:1px solid var(--line)}
  .ghead a.back{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:12px;
    border:1px solid var(--line);text-decoration:none;font-size:18px;transition:background .13s ease-out}
  .ghead a.back:hover{background:rgba(255,255,255,.08)}
  .ghead b{font-size:15px}
  .gwrap h1{font-size:26px;line-height:1.3;margin:22px 0 6px;font-weight:800}
  .gwrap .sub{color:var(--muted);font-size:13.5px;margin:0 0 22px}
  .gwrap h2{font-size:18.5px;margin:30px 0 8px;font-weight:800}
  .gwrap p{font-size:15px;line-height:1.9;color:#E1E1E7;margin:0 0 12px}
  .gwrap ol,.gwrap ul{margin:0 0 14px;padding-inline-start:20px;color:#E1E1E7;font-size:15px;line-height:1.95}
  .gwrap li{margin:0 0 6px}
  .note{background:rgba(124,58,237,.12);border:1px solid rgba(124,58,237,.35);border-radius:14px;padding:14px 16px;
    font-size:14px;line-height:1.8;color:#DEDEE6;margin:0 0 14px}
  .gcta{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:15px 26px;border-radius:999px;
    background:var(--grad);color:#fff;font-weight:800;text-decoration:none;font-size:15px;margin-top:8px}
  .gcta:hover{filter:brightness(1.08)}
  @keyframes kb{from{transform:scale(1.02)}to{transform:scale(1.13)}}
  @media (prefers-reduced-motion:reduce){.heroimg{animation:none}}

  /* the bar lifts off the page once you scroll, and settles back at the top */
  .top{box-shadow:0 0 0 rgba(0,0,0,0);transition:box-shadow .24s ease-out,background .24s ease-out}
  .top.scrolled{box-shadow:0 10px 30px rgba(0,0,0,.5)}
  @media (min-width:900px){
    .top.scrolled{background:linear-gradient(180deg,rgba(8,8,10,.97) 0%,rgba(8,8,10,.88) 100%)}
  }

  /* ---------- desktop: its own composition, the phone below 900px is untouched ---------- */
  .toplinks,.topacts .login,.rows,.learnmore,#gotop{display:none}
  @media (min-width:900px){
    .lp{max-width:none}
    .glow{display:none}
    .top{position:fixed;top:0;inset-inline:0;z-index:20;display:flex;align-items:center;justify-content:space-between;
      padding:14px 40px;gap:16px;background:linear-gradient(180deg,rgba(8,8,10,.94) 0%,rgba(8,8,10,.72) 62%,rgba(8,8,10,0) 100%)}
    .top .brand{font-size:17px;letter-spacing:.2px;text-shadow:none}
    .toplinks{display:flex;align-items:center;gap:38px;position:absolute;left:50%;transform:translateX(-50%)}
    .toplinks a{position:relative;font-size:15.5px;font-weight:600;color:#B6B6C0;text-decoration:none;padding:8px 0;
      transition:color .12s ease-out}
    .toplinks a::after{content:"";position:absolute;inset-inline:0;bottom:0;height:2px;border-radius:2px;
      background:var(--grad);transform:scaleX(0);transform-origin:center;transition:transform .16s ease-out}
    .toplinks a:hover{color:#fff}
    .toplinks a.on{color:#fff}
    .toplinks a.on::after{transform:scaleX(1)}
    .topacts{display:flex;align-items:center;gap:12px}
    .topacts .login{display:inline-flex;align-items:center;height:42px;padding:0 22px;border-radius:999px;
      background:#fff;color:#0A0A0B;font-weight:800;font-size:14px;text-decoration:none;
      transition:background .12s ease-out,transform .12s ease-out}
    .burger{display:none}
    .hero{height:100vh;min-height:660px;border-radius:0}
    .heroimg{background-position:center 42%;filter:saturate(.92) brightness(.72)}
    .herograd{background:
      radial-gradient(58% 46% at 50% 52%,rgba(8,8,10,.88) 0%,rgba(8,8,10,.55) 62%,rgba(8,8,10,.18) 100%),
      linear-gradient(180deg,rgba(8,8,10,.80) 0%,rgba(8,8,10,.62) 34%,rgba(8,8,10,.80) 70%,var(--bg) 100%)}
    .herotext{top:50%;bottom:auto;transform:translateY(-50%);max-width:1080px;margin:0 auto;padding:0 40px;
      display:grid;justify-items:center;gap:0}
    .herotext h1{font-family:"Limelight",serif;font-weight:400;font-size:clamp(54px,5.1vw,86px);line-height:1.02;
      letter-spacing:-.8px;text-align:center;max-width:17ch;text-shadow:0 4px 44px rgba(0,0,0,.72)}
    .herotext p{font-size:19.5px;line-height:1.62;color:#D2D2DB;max-width:620px;margin:26px auto 0;text-align:center}
    .cta{margin-top:36px}
    .cta a{display:inline-flex;align-items:center;justify-content:center;min-width:244px;height:62px;padding:0 40px;
      border-radius:999px;font-size:18px;font-weight:800;text-decoration:none;
      background:linear-gradient(135deg,#8B3DFF,#E8388F);color:#fff;box-shadow:0 12px 40px rgba(139,61,255,.38);
      transition:transform .12s ease-out,box-shadow .12s ease-out,filter .12s ease-out}
    .learnmore{display:inline-flex;flex-direction:column;align-items:center;gap:6px;margin-top:26px;
      color:#9C9CA8;font-size:14px;font-weight:600;text-decoration:none;transition:color .12s ease-out}
    .learnmore svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .arrowrow{max-width:880px;margin:56px auto 0;padding:22px 26px}
    .arrowrow b{font-size:20px}
    .arrsub{font-size:14.5px}
    .arrchev{width:46px;height:46px}
    .rows{display:block;padding:8px 0 20px}
    .arrowrow{display:none}
    .rowsec{margin:0 0 54px}
    .rowhead{display:flex;align-items:center;justify-content:space-between;gap:24px;
      max-width:1560px;margin:0 auto 18px;padding:0 40px}
    .rowhead h2{display:flex;align-items:center;gap:12px;margin:0;font-size:23px;font-weight:800;letter-spacing:-.2px;
      font-family:inherit}
    .ricon{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:9px;background:rgba(124,58,237,.16);
      color:#C4A6FF}
    .ricon svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .rowhead>a{font-size:14px;font-weight:700;color:#B18CFF;text-decoration:none;transition:color .12s ease-out}
    .rowhead>a:hover{color:#fff}
    .strip{display:grid;grid-auto-flow:column;grid-auto-columns:236px;gap:18px;overflow-x:auto;overflow-y:hidden;
      padding:4px 40px 22px;scroll-snap-type:x proximity;scrollbar-width:none}
    .strip::-webkit-scrollbar{display:none}
    .card{position:relative;display:block;border-radius:16px;overflow:hidden;background:#141416;
      aspect-ratio:3/4;scroll-snap-align:start;text-decoration:none;color:var(--ink)}
    .card img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .4s ease-out}
    .cn{position:absolute;inset-inline:0;bottom:0;display:grid;gap:1px;padding:42px 14px 13px;
      background:linear-gradient(180deg,rgba(8,8,10,0) 0%,rgba(8,8,10,.86) 62%,rgba(8,8,10,.96) 100%)}
    .ca{font-size:15px;font-weight:800;line-height:1.25}
    .ci{font-style:normal;font-size:11.5px;color:#A8A8B4;letter-spacing:.02em}
    /* the rank row: a huge numeral behind each card, the card overlapping it */
    .strip.rank{grid-auto-columns:330px;gap:26px;padding:10px 40px 46px}
    .rcard{position:relative;display:block;text-decoration:none;color:var(--ink);padding-inline-start:118px}
    .rcard b{position:absolute;inset-inline-start:0;bottom:0;z-index:0;font-family:"Limelight",serif;font-weight:400;
      font-size:116px;line-height:.78;color:#1F1F24}
    .rcard img{position:relative;z-index:1;width:204px;height:272px;object-fit:cover;border-radius:14px;display:block;
      transition:transform .4s ease-out}
    .rcard .cn{inset-inline-start:118px;padding:38px 12px 12px;z-index:2}
    .appband{display:flex;align-items:center;justify-content:space-between;gap:36px;max-width:1560px;margin:0 auto;
      padding:26px 32px;border:1px solid var(--line);border-radius:20px;background:rgba(21,21,23,.7)}
    .appband p{margin:0;max-width:760px;font-size:16px;line-height:1.7;color:#C6C6D0}
    .appbtn{display:inline-flex;align-items:center;justify-content:center;height:52px;padding:0 28px;border-radius:999px;
      background:linear-gradient(135deg,#8B3DFF,#E8388F);color:#fff;font-weight:800;font-size:15px;text-decoration:none;
      white-space:nowrap;transition:transform .12s ease-out,filter .12s ease-out}
    .rowsec .appband{margin-inline:40px;max-width:none}
    .foot{max-width:1560px;margin:0 auto;padding:10px 40px 60px;text-align:start;color:#7E7E8A;font-size:13.5px}
    #gotop{display:none;position:fixed;z-index:22;inset-inline-end:32px;bottom:32px;width:46px;height:46px;border-radius:999px;
      border:1px solid var(--line);background:rgba(21,21,23,.9);color:var(--ink);cursor:pointer;place-items:center;
      -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:background .12s ease-out,opacity .18s ease-out}
    #gotop.on{display:grid}
    #gotop svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    /* motion: fast, subtle, CSS only, never fights the reading */
    @media (hover:hover) and (pointer:fine){
      .card:hover img,.rcard:hover img{transform:scale(1.04)}
      .topacts .login:hover{background:#EDEDF2;transform:translateY(-1px)}
      .cta a:hover{transform:translateY(-1px);box-shadow:0 14px 40px rgba(139,61,255,.42)}
      .appbtn:hover{filter:brightness(1.06)}
      .learnmore:hover{color:#fff}
      #gotop:hover{background:#26262B}
    }
    @media (prefers-reduced-motion:no-preference){
      /* the reveal moves things, it never hides them: a page that loses its content when an
         observer stays quiet is worse than a page without motion */
      .anim .rowsec,.anim .arrowrow,.anim .appband{transform:translateY(18px);
        transition:transform .5s cubic-bezier(.2,.7,.2,1)}
      .anim .rowsec.in,.anim .arrowrow.in,.anim .appband.in{transform:none}
      .anim .card,.anim .rcard{transform:translateY(10px) scale(.99);
        transition:transform .42s ease-out}
      .anim .in .card,.anim .in .rcard{transform:none}
      .strip .card:nth-child(2),.strip.rank .rcard:nth-child(2){transition-delay:.04s}
      .strip .card:nth-child(3),.strip.rank .rcard:nth-child(3){transition-delay:.08s}
      .strip .card:nth-child(4),.strip.rank .rcard:nth-child(4){transition-delay:.12s}
      .strip .card:nth-child(5),.strip.rank .rcard:nth-child(5){transition-delay:.16s}
      .strip .card:nth-child(6),.strip.rank .rcard:nth-child(6){transition-delay:.2s}
    }
  }

  /* the way into the encyclopedia: one row, unmistakably a door */
  .arrowrow{display:flex;align-items:center;gap:14px;margin:18px 16px 0;padding:16px 18px;
    border:1px solid var(--line);border-radius:18px;background:rgba(21,21,23,.92);text-decoration:none;
    color:var(--ink);transition:background .12s ease-out,border-color .12s ease-out,transform .12s ease-out}
  .arrtxt{flex:1;min-width:0;display:grid;gap:3px;text-align:start}
  .arrowrow b{font-size:16.5px;font-weight:800;letter-spacing:.1px}
  .arrsub{font-size:13px;color:var(--muted);line-height:1.5}
  .arrchev{flex:0 0 auto;width:38px;height:38px;border-radius:999px;background:#1C1C1F;display:grid;place-items:center;color:#B18CFF}
  .arrchev svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  [dir="rtl"] .arrchev svg{transform:rotate(180deg)}
  @media (hover:hover) and (pointer:fine){
    .arrowrow:hover{background:#1C1C1F;border-color:rgba(124,58,237,.55)}
    .arrowrow:hover .arrchev{background:#2A2A2E}
  }
  .arrowrow:active{transform:scale(.995)}
  @media (min-width:900px){.arrowrow{margin:22px auto 0;max-width:760px;padding:20px 24px}.arrtxt{gap:5px}.arrowrow b{font-size:19px}.arrsub{font-size:14.5px}.arrchev{width:44px;height:44px}}
  /* the encyclopedia page has its own bar, not a bar floating over a photo */
  .encpage{padding-bottom:40px}
  .topbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;
    border-bottom:1px solid var(--line);position:sticky;top:0;z-index:6;background:rgba(10,10,11,.92);
    -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
  .back{display:inline-flex;align-items:center;gap:8px;font-weight:800;font-size:15px;text-decoration:none}
  .bchev{display:inline-grid;place-items:center;width:26px;height:26px;color:var(--muted)}
  .bchev svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  [dir="rtl"] .bchev svg{transform:rotate(180deg)}
  .enc.first{padding-top:14px}
  .enc.first h1{font-size:27px;margin:0 0 8px}

  /* ---------- light theme: the reading pages follow the choice made in Settings ---------- */
  [data-theme="light"]{
    --bg:#F6F6F7;--ink:#111113;--muted:#61616A;--line:rgba(16,16,20,.12);--panel:#FFFFFF}
  [data-theme="light"] .top{background:linear-gradient(180deg,rgba(246,246,247,.97) 0%,rgba(246,246,247,.84) 62%,rgba(246,246,247,0) 100%)}
  [data-theme="light"] .top.scrolled{background:linear-gradient(180deg,rgba(246,246,247,.99),rgba(246,246,247,.93));
    box-shadow:0 10px 30px rgba(16,16,20,.10)}
  [data-theme="light"] .brand,[data-theme="light"] .toplinks a.on,[data-theme="light"] .toplinks a:hover{color:#111113}
  [data-theme="light"] .toplinks a{color:#5C5C66}
  [data-theme="light"] .topacts .login{background:#111113;color:#FFFFFF}
  /* the hero stays a photograph with white type over it in both themes: that is what it is */
  [data-theme="light"] .hero{background:#0A0A0B}
  [data-theme="light"] .herotext,[data-theme="light"] .herotext h1,[data-theme="light"] .herotext p{color:#F6F6F7}
  [data-theme="light"] .learnmore{color:#D2D2DB}
  [data-theme="light"] .arrowrow{background:#FFFFFF;border-color:rgba(16,16,20,.10)}
  [data-theme="light"] .arrowrow:hover{background:#FFFFFF;border-color:rgba(124,58,237,.45)}
  [data-theme="light"] .arrchev{background:#EFEFF3;color:#6D28D9}
  [data-theme="light"] .card{background:#E9E9ED}
  [data-theme="light"] .cn{background:linear-gradient(180deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.88) 62%,rgba(255,255,255,.98) 100%)}
  [data-theme="light"] .ci{color:#5C5C66}
  [data-theme="light"] .rcard b{color:#C7C7D2}
  [data-theme="light"] .appband{background:#FFFFFF;border-color:rgba(16,16,20,.10)}
  [data-theme="light"] .appband p{color:#4C4C55}
  [data-theme="light"] .rowhead>a{color:#6D28D9}
  [data-theme="light"] .ricon{background:rgba(124,58,237,.10);color:#6D28D9}
  [data-theme="light"] #gotop{background:#FFFFFF;border-color:rgba(16,16,20,.12);color:#111113}
  [data-theme="light"] #gotop:hover{background:#EFEFF3}
  [data-theme="light"] .foot{color:#6B6B74}
  [data-theme="light"] .drow,[data-theme="light"] .dgrp>summary{color:#111113}
  [data-theme="light"] .sheet{background:#FFFFFF;color:#111113}
  [data-theme="light"] .sheet p,[data-theme="light"] .sheet ul{color:#3A3A42}
  [data-theme="light"] .dgrid a{color:#3A3A42}
  [data-theme="light"] .dgrid a:hover{background:#EFEFF3}
  [data-theme="light"] .scrim{background:rgba(16,16,20,.32)}
  [data-theme="light"] .glow{display:none}
  [data-theme="light"] .ent .body{color:#26262C}
  [data-theme="light"] .ent .how,[data-theme="light"] .ent .where{color:#3A3A42;background:rgba(16,16,20,.045)}
  [data-theme="light"] .ent .props dd{color:#26262C}
  [data-theme="light"] .ent .props dt,[data-theme="light"] .ent .props dd{border-top-color:rgba(16,16,20,.08)}
  [data-theme="light"] .ent .nm .lat{color:#5C5C66}
  [data-theme="light"] .ent .ph img{background:#E9E9ED}
  [data-theme="light"] .ghead{background:rgba(246,246,247,.94);border-bottom-color:rgba(16,16,20,.10)}
  [data-theme="light"] .ghead b,[data-theme="light"] .gwrap h1,[data-theme="light"] .gwrap h2{color:#111113}
  [data-theme="light"] .gwrap p,[data-theme="light"] .gwrap ol,[data-theme="light"] .gwrap ul,
  [data-theme="light"] .gwrap li{color:#2E2E36}
  [data-theme="light"] .gwrap .sub{color:#5C5C66}
  [data-theme="light"] .ghead a.back{border-color:rgba(16,16,20,.12);color:#111113}
  [data-theme="light"] .ghead a.back:hover{background:rgba(16,16,20,.06)}
  [data-theme="light"] .note{background:rgba(124,58,237,.08);border-color:rgba(124,58,237,.28);color:#26262C}
  /* the phone door card belongs to the phone; at desk width the rows are the way in */
  @media (min-width:900px){.lp .arrowrow{display:none!important}}

  /* ---------- the encyclopedia at desk width: two columns of entries, not one long ribbon ---------- */
  @media (min-width:900px){
    .encpage .enc{padding:24px 40px 0;max-width:1560px;margin:0 auto}
    .encpage .enc .lead{font-size:16px;max-width:78ch;line-height:1.75}
    .encpage .toc{max-width:520px}
    .encpage .ents{display:grid;grid-template-columns:1fr 1fr;column-gap:44px;align-items:start}
    .encpage .ent{padding:26px 0 30px}
    .encpage .ent .nm{font-size:24px}
    .encpage .ent .ph img{max-height:420px;object-fit:cover}
    .encpage .enc h2.sec{margin-top:30px}
  }

  /* ---------- moving between pages ----------
     A cross-document view transition where the browser has it, and a plain short fade
     everywhere else. Nothing here can hide the page: the fade starts at full opacity and
     the transition is off under prefers-reduced-motion, so a browser that ignores all of
     this still paints the page immediately. */
  .top,.topbar{view-transition-name:sitebar}
  @media (prefers-reduced-motion:no-preference){
    @view-transition{navigation:auto}
    ::view-transition-old(root){animation:vtOut .14s ease-out both}
    ::view-transition-new(root){animation:vtIn .2s ease-out both}
    ::view-transition-group(sitebar){animation-duration:.22s}
    @keyframes vtOut{to{opacity:0}}
    @keyframes vtIn{from{opacity:0}}
  }
  [data-theme="light"] .topbar{background:rgba(246,246,247,.94);border-bottom-color:rgba(16,16,20,.10)}
  [data-theme="light"] .back,[data-theme="light"] .enc h1,[data-theme="light"] .enc .nm{color:#111113}
  [data-theme="light"] .ent{background:#FFFFFF;border-color:rgba(16,16,20,.10)}
  [data-theme="light"] .ent .props dt{color:#61616A}
  [data-theme="light"] .enc .lead{color:#4C4C55}
  [data-theme="light"] .catcard{background:#FFFFFF;border-color:rgba(16,16,20,.10)}
  [data-theme="light"] .burger span{background:#111113}

"""

JS = """
(function(){
  var ar = (navigator.language || "ar").slice(0,2) !== "en";
  document.documentElement.lang = ar ? "ar" : "en";
  document.documentElement.dir = ar ? "rtl" : "ltr";
  document.title = ar ? "الصخور والمعادن" : "Rocks & Minerals";
  var els = document.querySelectorAll("[data-ar]");
  for (var i = 0; i < els.length; i++) {
    if (els[i].hasAttribute("data-live")) continue;
    els[i].textContent = ar ? els[i].getAttribute("data-ar") : els[i].getAttribute("data-en");
  }
  var SESSION = "rockid.session.v1";
  function session(){ try { return JSON.parse(localStorage.getItem(SESSION) || "null"); } catch(e){ return null; } }
  var auth = document.getElementById("auth"), hint = document.getElementById("authhint");
  function paintAuth(){
    var s = session();
    if (!auth) return;
    var label = s ? (ar ? "تسجيل الخروج" : "Sign out") : (ar ? "تسجيل الدخول" : "Sign in");
    auth.textContent = label;
    auth.setAttribute("data-ar", "تسجيل الدخول");
    auth.setAttribute("data-en", "Sign in");
    auth.setAttribute("data-live", "1");
    if (hint) hint.textContent = s && s.name ? s.name : "";
  }
  paintAuth();
  if (auth) auth.addEventListener("click", function(ev){
    var s = session();
    if (s) {
      ev.preventDefault();
      try { localStorage.removeItem(SESSION); } catch(e){}
      paintAuth();
      closeDrawer();
      return;
    }
    ev.preventDefault();
    openSheet();
  });

  var drawer = document.getElementById("drawer"), scrim = document.getElementById("scrim"),
      burger = document.getElementById("burger"), x = document.getElementById("dclose"),
      sheet = document.getElementById("sheet"), sheetClose = document.getElementById("sclose");
  function openDrawer(){ if(!drawer) return; drawer.classList.add("on"); scrim.classList.add("on");
    drawer.setAttribute("aria-hidden","false"); if(burger) burger.setAttribute("aria-expanded","true"); }
  function closeDrawer(){ if(!drawer) return; drawer.classList.remove("on"); scrim.classList.remove("on");
    drawer.setAttribute("aria-hidden","true"); if(burger) burger.setAttribute("aria-expanded","false"); }
  function openSheet(){ if(!sheet) return; sheet.classList.add("on"); scrim.classList.add("on"); }
  function closeSheet(){ if(!sheet) return; sheet.classList.remove("on"); scrim.classList.remove("on"); }
  if (burger) burger.addEventListener("click", function(){ drawer.classList.contains("on") ? closeDrawer() : openDrawer(); });
  if (x) x.addEventListener("click", closeDrawer);
  if (sheetClose) sheetClose.addEventListener("click", closeSheet);
  if (scrim) scrim.addEventListener("click", function(){ closeDrawer(); closeSheet(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape") { closeDrawer(); closeSheet(); } });
  var gotop = document.getElementById("gotop");
  if (gotop) {
    var bar = document.querySelector(".top");
    window.addEventListener("scroll", function(){
      gotop.classList.toggle("on", window.pageYOffset > 520);
      if (bar) bar.classList.toggle("scrolled", window.pageYOffset > 8);
    }, {passive:true});
    gotop.addEventListener("click", function(){ window.scrollTo({top:0, behavior:"smooth"}); });
  }
  var canAnim = "IntersectionObserver" in window && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (canAnim) document.documentElement.classList.add("anim");
  if (canAnim) {
    var io = new IntersectionObserver(function(es){
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { es[i].target.classList.add("in"); io.unobserve(es[i].target); }
    }, {rootMargin:"0px 0px -6% 0px", threshold:0.06});
    var rv = document.querySelectorAll(".rowsec,.arrowrow,.appband");
    for (var k = 0; k < rv.length; k++) io.observe(rv[k]);
    // if the observer has not spoken by the time the page settles, show everything rather than leave a blank page
    setTimeout(function(){
      for (var n = 0; n < rv.length; n++) if (!rv[n].classList.contains("in")) rv[n].classList.add("in");
    }, 1600);
  }
  var links = document.querySelectorAll("#drawer a[href^='#']");
  for (var j = 0; j < links.length; j++) links[j].addEventListener("click", function(){ closeDrawer(); });
})();
"""


def drawer(data, have, base='', anchor=''):
    minerals = [m for m in data['minerals'] if ('m_%s.jpg' % m['id']) in have]
    rocks = [r for r in data['rocks'] if ('r_%s.jpg' % r['id']) in have]
    groups = {}
    for m in minerals:
        groups.setdefault(m.get('group') or '—', []).append(m)
    parts = ['<aside id="drawer" class="drawer" aria-hidden="true">',
             '<div class="dhead"><b>%s</b><button class="x" id="dclose" type="button" aria-label="إغلاق">✕</button></div>' % leaf('span', 'الصخور والمعادن', 'Rocks & Minerals'),
             '<div class="dhalf">',
             '<button class="drow" id="auth" type="button" data-ar="تسجيل الدخول" data-en="Sign in">تسجيل الدخول</button>',
             '<a class="drow" href="' + base + 'guide/">%s<span class="hint">%s</span></a>' % (leaf('span', 'دليل الاستخدام', 'How to use it'), leaf('span', 'خطوة بخطوة', 'step by step')),
             '</div>',
             '<div class="dsep"></div>',
             '<div class="dlabel">%s</div>' % leaf('span', 'الموسوعة', 'ENCYCLOPEDIA'),
             '<div class="dhalf">',
             '<a class="drow big" href="' + base + '#minerals">%s%s</a>' % (leaf('span', 'المعادن', 'Minerals'),
                 leaf('span', num(len(minerals)), num(len(minerals), False), 'hint')),
             '<a class="drow big" href="' + base + '#rocks">%s%s</a>' % (leaf('span', 'الصخور', 'Rocks'),
                 leaf('span', num(len(rocks)), num(len(rocks), False), 'hint'))]
    for g in GROUP_ORDER:
        if g not in groups:
            continue
        items = groups.pop(g)
        parts.append('<details class="dgrp"><summary>%s%s</summary><div class="dgrid">%s</div></details>' % (
            leaf('span', g, GROUP_EN.get(g, g), 'gl'),
            leaf('span', num(len(items)), num(len(items), False), 'gc'),
            ''.join('<a href="' + base + '#m-%s">%s</a>' % (m['id'], esc(m['ar'])) for m in items)))
    for g, items in groups.items():
        parts.append('<details class="dgrp"><summary>%s%s</summary><div class="dgrid">%s</div></details>' % (
            leaf('span', g, GROUP_EN.get(g, g), 'gl'),
            leaf('span', num(len(items)), num(len(items), False), 'gc'),
            ''.join('<a href="' + base + '#m-%s">%s</a>' % (m['id'], esc(m['ar'])) for m in items)))
    byclass = {}
    for r in rocks:
        byclass.setdefault(r.get('cls') or '—', []).append(r)
    for c in ('نارية', 'رسوبية', 'متحولة'):
        if c not in byclass:
            continue
        items = byclass.pop(c)
        parts.append('<details class="dgrp"><summary>%s%s</summary><div class="dgrid">%s</div></details>' % (
            leaf('span', 'صخور %s' % c, '%s rocks' % CLASS_EN.get(c, c), 'gl'),
            leaf('span', num(len(items)), num(len(items), False), 'gc'),
            ''.join('<a href="' + base + '#r-%s">%s</a>' % (r['id'], esc(r['ar'])) for r in items)))
    parts.append('</div></aside>')
    return ''.join(parts)


SHEET = """
<div class="sheet" id="sheet" role="dialog" aria-modal="true">
  <h3>%s</h3>
  <p>%s</p>
  <ul>
    <li>%s</li>
    <li>%s</li>
    <li>%s</li>
  </ul>
  <p>%s</p>
  <a class="go" href="__BASE__app/">%s</a>
  <button class="close" id="sclose" type="button">%s</button>
</div>
""" % (
    leaf('span', 'الحساب غير مفعّل بعد', 'Accounts are not live yet'),
    leaf('span', 'لا يوجد خادم حسابات في هذه النسخة، فلن أطلب منك بريداً أو كلمة مرور ليعمل زر لا يعمل. التطبيق يعمل كاملاً بدون حساب.',
         'There is no account server in this release, so you will not be asked for an email or a password behind a button that does nothing. The app works fully without an account.'),
    leaf('span', 'كل ما تفعله اليوم محفوظ على جهازك: العينات، المحادثات، وما تضيفه للمكتبة.',
         'Everything you do today is stored on your device: specimens, chats and anything you add to your library.'),
    leaf('span', 'عند تشغيل الحسابات، ستنقل هذه البيانات معك عند تسجيل الدخول، ولن تُحذف من الجهاز قبل موافقتك.',
         'When accounts open, that data will move with you at sign-in, and nothing is removed from the device before you agree.'),
    leaf('span', 'ما سيضيفه الحساب: ملاحظاتك، سجل المحادثات، ومكتبتك الشخصية عبر أكثر من جهاز.',
         'What an account will add: your notes, chat history and your personal library across more than one device.'),
    leaf('span', 'هذا هو كل ما يحدث الآن. لا تسجيل ولا كلمة مرور قبل أن يصبح هناك ما يحفظها.',
         'That is the whole of it for now. No sign-up and no password until there is something to keep them.'),
    leaf('span', 'افتح التطبيق', 'Open the app'),
    leaf('span', 'إغلاق', 'Close'),
)


def build(data, ver, site, mode='root'):
    labels = data.get('labels') or {}
    minerals, rocks = data['minerals'], data['rocks']
    have = {os.path.basename(p) for p in glob.glob(os.path.join(site, 'enc', '*.jpg'))}
    IMG = '../enc/' if mode == 'enc' else 'enc/'

    def lab(kind, key, lang):
        d = labels.get(kind, {}).get(key)
        return (d.get(lang) if isinstance(d, dict) else key) or key

    def row(ar_k, en_k, ar_v, en_v):
        return '<div class="pr">%s%s</div>' % (leaf('dt', ar_k, en_k), leaf('dd', ar_v, en_v))

    def mineral_entry(m):
        f = 'm_%s.jpg' % m['id']
        img = ('<figure class="ph"><img loading="lazy" decoding="async" src="%s%s" alt="%s" width="900"></figure>'
               % (IMG, f, esc(m['en']))) if f in have else ''
        streaks = '، '.join(lab('streak', s, 'ar') for s in (m.get('streak') or []))
        streaks_en = ', '.join(lab('streak', s, 'en') for s in (m.get('streak') or []))
        lust = '، '.join(lab('lustre', s, 'ar') for s in (m.get('lustre') or []))
        lust_en = ', '.join(lab('lustre', s, 'en') for s in (m.get('lustre') or []))
        rows = [row('المجموعة', 'Group', m.get('group') or '—', GROUP_EN.get(m.get('group'), m.get('group') or '—')),
                row('الصيغة', 'Formula', m.get('formula') or '—', m.get('formula') or '—'),
                row('الصلابة', 'Hardness', rng(m.get('hMin'), m.get('hMax'), True), rng(m.get('hMin'), m.get('hMax'), False)),
                row('الوزن النوعي', 'Specific gravity', rng(m.get('sgMin'), m.get('sgMax'), True), rng(m.get('sgMin'), m.get('sgMax'), False))]
        if m.get('coloursAr'):
            rows.append(row('اللون', 'Colour', m['coloursAr'], m.get('coloursEn') or ''))
        if streaks:
            rows.append(row('المخدش', 'Streak', streaks, streaks_en))
        if lust:
            rows.append(row('اللمعان', 'Lustre', lust, lust_en))
        if m.get('habitAr'):
            rows.append(row('الهيئة', 'Habit', m['habitAr'], m.get('habitEn') or ''))
        return ('<article class="ent" id="m-%s">%s<h3 class="nm">%s<span class="lat" data-ar="%s" data-en="%s">%s</span></h3>'
                '<dl class="props">%s</dl>%s%s</article>' %
                (m['id'], img, leaf('span', m['ar'], m['en']), esc(m['en']), esc(m['ar']), esc(m['en']), ''.join(rows),
                 leaf('p', m.get('descAr') or '', m.get('descEn') or '', 'body'),
                 leaf('p', m.get('testsAr') or '', m.get('testsEn') or '', 'how')))

    def rock_entry(r):
        f = 'r_%s.jpg' % r['id']
        img = ('<figure class="ph"><img loading="lazy" decoding="async" src="%s%s" alt="%s" width="900"></figure>'
               % (IMG, f, esc(r['en']))) if f in have else ''
        byid = {m['id']: m for m in minerals}
        km_ar = '، '.join(byid[k]['ar'] for k in (r.get('keyMinerals') or []) if k in byid)
        km_en = ', '.join(byid[k]['en'] for k in (r.get('keyMinerals') or []) if k in byid)
        rows = [row('الصنف', 'Class', r.get('cls') or '—', CLASS_EN.get(r.get('cls'), r.get('cls') or '—'))]
        if r.get('structure'):
            rows.append(row('النسيج', 'Structure', lab('structure', r['structure'], 'ar'), lab('structure', r['structure'], 'en')))
        if r.get('grain'):
            rows.append(row('الحبيبات', 'Grain', lab('grain', r['grain'], 'ar'), lab('grain', r['grain'], 'en')))
        if km_ar:
            rows.append(row('المعادن الأساسية', 'Key minerals', km_ar, km_en))
        return ('<article class="ent" id="r-%s">%s<h3 class="nm">%s<span class="lat" data-ar="%s" data-en="%s">%s</span></h3>'
                '<dl class="props">%s</dl>%s%s</article>' %
                (r['id'], img, leaf('span', r['ar'], r['en']), esc(r['en']), esc(r['ar']), esc(r['en']), ''.join(rows),
                 leaf('p', r.get('descAr') or '', r.get('descEn') or '', 'body'),
                 leaf('p', r.get('whereAr') or '', r.get('whereEn') or '', 'where')))

    mentries = [mineral_entry(m) for m in minerals if ('m_%s.jpg' % m['id']) in have]
    rentries = [rock_entry(r) for r in rocks if ('r_%s.jpg' % r['id']) in have]
    nmin, nrock = len(mentries), len(rentries)

    H1_AR = 'حدّد نوع الصخر من صورة واحدة'
    H1_EN = 'Identify the rock type from a single photo'
    P_AR = ('صوّر العينة في ضوء النهار، فيقارنها التطبيق بصور المكتبة على جهازك، '
            'ويعطيك أقرب الاحتمالات وما يجب اختباره في الحقل.')
    P_EN = ('Photograph the specimen in daylight; the app compares it with the library on your device '
            'and gives the closest calls and what to test in the field.')

    def strip(items, prefix, n=10):
        picks = [z for z in items if ('%s_%s.jpg' % (prefix, z['id'])) in have][:n]
        out = []
        for z in picks:
            out.append('<a class="card" href="enc/#%s-%s">'
                       '<img loading="lazy" decoding="async" src="enc/%s_%s.jpg" alt="%s" width="900">'
                       '<span class="cn">%s<i>%s</i></span></a>'
                       % (prefix, z['id'], prefix, z['id'], esc(z['en']),
                          leaf('span', z['ar'], z['en'], 'ca'), leaf('span', z['en'], z['ar'], 'ci')))
        return ''.join(out)

    # a rank row that the data actually supports: hardest first, by Mohs
    hard = sorted([m for m in minerals if ('m_%s.jpg' % m['id']) in have],
                  key=lambda m: -(m.get('hMax') or 0))[:6]
    rank_cards = ''.join(
        '<a class="rcard" href="enc/#m-%s"><b>%s</b>'
        '<img loading="lazy" decoding="async" src="enc/m_%s.jpg" alt="%s" width="900">'
        '<span class="cn">%s<i>%s</i></span></a>'
        % (m['id'], num(k + 1), m['id'], esc(m['en']),
           leaf('span', m['ar'], m['en'], 'ca'), leaf('span', m['en'], m['ar'], 'ci'))
        for k, m in enumerate(hard))

    APP_AR = ('صوّر العينة في ضوء النهار، فيقارنها التطبيق بصور المكتبة على جهازك، '
              'ويعطيك أقرب الاحتمالات وما يجب اختباره في الحقل. المطابقة تعمل بدون إنترنت.')
    APP_EN = ('Photograph the specimen in daylight; the app compares it with the library on your device '
              'and gives the closest calls and what to test in the field. Matching runs with no internet.')
    IC_M = ('<svg viewBox="0 0 24 24"><path d="M12 3l7 5-2.6 10H7.6L5 8z"></path>'
            '<path d="M5 8h14M9.5 8L12 3l2.5 5M12 18l-2.5-10M12 18l2.5-10"></path></svg>')
    IC_R = ('<svg viewBox="0 0 24 24"><path d="M3 16l4-6 4 3 3-5 7 8"></path>'
            '<path d="M3 20h18"></path></svg>')
    IC_H = ('<svg viewBox="0 0 24 24"><path d="M13 3L6 13h5l-1 8 8-11h-5z"></path></svg>')
    rows = ''.join([
        '<div class="rows" id="rows">',
        '<section class="rowsec"><div class="rowhead">',
        '<h2><span class="ricon">' + IC_M + '</span>',
        '<span data-ar="المعادن" data-en="Minerals">المعادن</span></h2>',
        '<a href="enc/#minerals" data-ar="كل المعادن" data-en="All minerals">كل المعادن</a></div>',
        '<div class="strip">' + strip(minerals, 'm') + '</div></section>',
        '<section class="rowsec"><div class="rowhead">',
        '<h2><span class="ricon">' + IC_R + '</span>',
        '<span data-ar="الصخور" data-en="Rocks">الصخور</span></h2>',
        '<a href="enc/#rocks" data-ar="كل الصخور" data-en="All rocks">كل الصخور</a></div>',
        '<div class="strip">' + strip(rocks, 'r') + '</div></section>',
        '<section class="rowsec rankrow"><div class="rowhead">',
        '<h2><span class="ricon">' + IC_H + '</span>',
        '<span data-ar="الأصلب في المكتبة" data-en="Hardest in the library">الأصلب في المكتبة</span></h2>',
        '<a href="enc/#minerals" data-ar="المقياس كله" data-en="The whole scale">المقياس كله</a></div>',
        '<div class="strip rank">' + rank_cards + '</div></section>',
        '<section class="rowsec"><div class="rowhead">',
        '<h2><span class="ricon">' + IC_M + '</span>',
        '<span data-ar="التطبيق" data-en="The app">التطبيق</span></h2>',
        '<a href="app/" data-ar="افتح التطبيق" data-en="Open the app">افتح التطبيق</a></div>',
        '<div class="appband"><p data-ar="' + esc(APP_AR) + '" data-en="' + esc(APP_EN) + '">' + esc(APP_AR) + '</p>',
        '<a class="appbtn" href="app/" data-ar="افتح التطبيق" data-en="Open the app">افتح التطبيق</a></div></section>',
        '</div>'])

    counts = {
        '__NMIN__': num(nmin), '__NMIN_EN__': num(nmin, False),
        '__NROCK__': num(nrock), '__NROCK_EN__': num(nrock, False),
        '__NTOT__': num(nmin + nrock), '__NTOT_EN__': num(nmin + nrock, False),
    }
    if mode == 'enc':
        html = ENC_TMPL
        for k, v in dict(counts, **{
            '__VER__': ver, '__CSS__': CSS, '__JS__': JS,
            '__DRAWER__': drawer(data, have, '', ''), '__SHEET__': SHEET.replace('__BASE__', '../'),
            '__MIN__': ''.join(mentries), '__ROCK__': ''.join(rentries),
        }).items():
            html = html.replace(k, v)
        return html

    html = TMPL
    for k, v in dict(counts, **{
        '__VER__': ver, '__CSS__': CSS, '__JS__': JS,
        '__DRAWER__': drawer(data, have, 'enc/', 'enc/'), '__SHEET__': SHEET.replace('__BASE__', ''),
        '__H1AR__': esc(H1_AR), '__H1EN__': esc(H1_EN), '__PAR__': esc(P_AR), '__PEN__': esc(P_EN), '__ROWS__': rows,
    }).items():
        html = html.replace(k, v)
    return html


TMPL = """<!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<script>(function(){try{var r=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");
var t=(r.theme==="light"||r.theme==="dark")?r.theme:((window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches)?"light":"dark");
document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="description" content="الصخور والمعادن — موسوعة مصوّرة للمعادن والصخور، وتطبيق يعرّف العينة من صورة على جهازك">
<title>الصخور والمعادن</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23161b22'/%3E%3Cpath d='M6 24l7-14 5 9 3-4 5 9z' fill='%23c9a227'/%3E%3C/svg%3E">
<style>__CSS__</style>
</head>
<body>
<div class="glow"></div>
<div class="lp">
  <section class="hero">
    <div class="heroimg" style="background-image:url(enc/hero-800.jpg)"></div>
    <div class="herograd"></div>
    <div class="top">
      <span class="brand">%BRAND%</span>
      <nav class="toplinks" aria-label="sections">
        <a href="enc/" data-ar="الموسوعة" data-en="Encyclopedia">الموسوعة</a>
        <a href="app/" data-ar="التطبيق" data-en="App">التطبيق</a>
        <a href="guide/" data-ar="دليل الاستخدام" data-en="How to use it">دليل الاستخدام</a>
      </nav>
      <div class="topacts">
        <a class="login" href="#" id="loginTop" data-ar="تسجيل الدخول" data-en="Log in">تسجيل الدخول</a>
        <button class="burger" id="burger" type="button" aria-label="القائمة" aria-expanded="false" aria-controls="drawer">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
    <div class="herotext">
      <h1 data-ar="__H1AR__" data-en="__H1EN__">__H1AR__</h1>
      <p data-ar="__PAR__" data-en="__PEN__">__PAR__</p>
      <div class="cta"><a href="app/" data-ar="افتح التطبيق" data-en="Open the app">افتح التطبيق</a></div>
      <a class="learnmore" href="#rows"><span data-ar="اعرف أكتر" data-en="Learn more">اعرف أكتر</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg></a>
    </div>
  </section>

  <a class="arrowrow" href="enc/">
    <span class="arrtxt">
      <b data-ar="موسوعة الصخور والمعادن" data-en="Rocks and minerals">موسوعة الصخور والمعادن</b>
      <span class="arrsub" data-ar="__NTOT__ نوعاً، لكل نوع صورته ووصفه وخصائصه" data-en="__NTOT_EN__ types, each photographed, described and listed">__NTOT__ نوعاً، لكل نوع صورته ووصفه وخصائصه</span>
    </span>
    <span class="arrchev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"></path></svg></span>
  </a>

  __ROWS__
  <p class="foot" data-ar="المطابقة تعمل على الجهاز بدون إنترنت، والنتيجة تقدير من صورة لا تحليل معملي. وبياناتك تبقى على جهازك."
     data-en="Matching runs on the device with no internet, and the answer is an estimate from a photo, not a lab result. Your data stays on your device.">المطابقة تعمل على الجهاز بدون إنترنت، والنتيجة تقدير من صورة لا تحليل معملي. وبياناتك تبقى على جهازك.</p>
</div>
<button id="gotop" type="button" aria-label="لأول الصفحة"><svg viewBox="0 0 24 24"><path d="M12 19V6"></path><path d="M6 12l6-6 6 6"></path></svg></button>
__DRAWER__
<div class="scrim" id="scrim"></div>
__SHEET__
<script>__JS__</script>
</body>
</html>
""".replace('%BRAND%', '<span data-ar="الصخور والمعادن" data-en="Rocks &amp; Minerals">الصخور والمعادن</span>')

ENC_TMPL = """<!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<script>(function(){try{var r=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");
var t=(r.theme==="light"||r.theme==="dark")?r.theme:((window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches)?"light":"dark");
document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="description" content="موسوعة مصوّرة للمعادن والصخور: الصورة والوصف والخصائص وكيف تعرف العينة في اليد">
<title>الموسوعة — الصخور والمعادن</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23161b22'/%3E%3Cpath d='M6 24l7-14 5 9 3-4 5 9z' fill='%23c9a227'/%3E%3C/svg%3E">
<style>__CSS__</style>
</head>
<body>
<div class="lp encpage">
  <header class="topbar">
    <a class="back" href="../"><span class="bchev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"></path></svg></span><span data-ar="الصخور والمعادن" data-en="Rocks &amp; Minerals">الصخور والمعادن</span></a>
    <button class="burger" id="burger" type="button" aria-label="القائمة" aria-expanded="false" aria-controls="drawer">
      <span></span><span></span><span></span>
    </button>
  </header>

  <section class="enc first">
    <h1 data-ar="موسوعة الصخور والمعادن" data-en="Rocks and minerals">موسوعة الصخور والمعادن</h1>
    <p class="lead" data-ar="__NTOT__ نوعاً، لكل نوع صورته ووصفه وخصائصه وكيف تعرفه في اليد. اقرأ قبل أن تصوّر، ثم افتح التطبيق ليقارن صورتك بالمكتبة على جهازك."
       data-en="__NTOT_EN__ types, each with its photograph, description, properties and how to recognise it in the hand. Read before you photograph, then open the app to compare your photo with the library on your device.">__NTOT__ نوعاً، لكل نوع صورته ووصفه وخصائصه وكيف تعرفه في اليد.</p>
    <div class="toc">
      <a href="#minerals"><b data-ar="المعادن" data-en="Minerals">المعادن</b><span data-ar="__NMIN__ نوعاً" data-en="__NMIN_EN__ types">__NMIN__ نوعاً</span></a>
      <a href="#rocks"><b data-ar="الصخور" data-en="Rocks">الصخور</b><span data-ar="__NROCK__ نوعاً" data-en="__NROCK_EN__ types">__NROCK__ نوعاً</span></a>
    </div>
    <h2 class="sec" id="minerals" data-ar="المعادن" data-en="MINERALS">المعادن</h2>
    <div class="ents">__MIN__</div>
    <h2 class="sec" id="rocks" data-ar="الصخور" data-en="ROCKS">الصخور</h2>
    <div class="ents">__ROCK__</div>
  </section>

  <p class="foot" data-ar="المطابقة تعمل على الجهاز بدون إنترنت، والنتيجة تقدير من صورة لا تحليل معملي. وبياناتك تبقى على جهازك."
     data-en="Matching runs on the device with no internet, and the answer is an estimate from a photo, not a lab result. Your data stays on your device.">المطابقة تعمل على الجهاز بدون إنترنت، والنتيجة تقدير من صورة لا تحليل معملي. وبياناتك تبقى على جهازك.</p>
</div>
__DRAWER__
<div class="scrim" id="scrim"></div>
__SHEET__
<script>__JS__</script>
</body>
</html>
"""


# ------------------------------------------------------------------ the guide
GUIDE_SECTIONS = [
    ("ما هذا التطبيق", "What this app is", [
        ("يعرّف التطبيق نوع العينة من صورة واحدة: معدن أو صخر. يعمل على جهازك، ويقارن صورتك بصور المكتبة المخزّنة في التطبيق، ثم يعطيك أقرب الاحتمالات مع الفروق بينها.",
         "The app identifies a specimen from one photo: a mineral or a rock. It runs on your device, compares your photo with the library stored inside the app, and gives you the closest calls with the differences between them."),
        ("النتيجة تقدير من صورة، وليست تحليلاً معملياً. الصورة تحمل اللون والشكل واللمعان، ولا تحمل الصلابة ولا المخدش ولا التفاعل مع الحمض، ولهذا تأتي الاختبارات في آخر كل نتيجة: لتحسم أنت ما لم تحسمه الصورة.",
         "The answer is an estimate from a photo, not a lab analysis. A photo carries colour, form and lustre; it does not carry hardness, streak or reaction to acid. That is why every result ends with field tests, so you can settle what the photo cannot."),
    ]),
    ("قبل أن تصوّر", "Before you photograph", [
        ("ضوء النهار هو الأفضل، وبعيداً عن الشمس المباشرة. الضوء الأصفر للمصابيح يغيّر اللون، واللون أول ما تعتمد عليه المطابقة.",
         "Daylight is best, away from direct sun. Yellow indoor light shifts colour, and colour is the first thing the matching relies on."),
        ("ضع العينة على خلفية محايدة: ورقة بيضاء أو رمادية، أو راحة اليد. الخلفية المزدحمة تجعل التطبيق يقيس لون ما حول العينة.",
         "Put the specimen on a neutral background: white or grey paper, or the palm of your hand. A busy background makes the app measure the colour of what surrounds the specimen."),
        ("نظّف السطح من التراب بفرشاة أو بالإصبع، وصوّر الوجه الذي يظهر فيه البلور أو النسيج. الوجه المكسور حديثاً يبيّن المخدش واللمعان أفضل من الوجه المتجوي.",
         "Clean the surface of dust with a brush or your finger, and photograph the face that shows the crystal or the texture. A freshly broken face shows streak and lustre better than a weathered one."),
        ("ضع شيئاً معروف الحجم إلى جانب العينة، مثل عملة أو مسطرة، ليبقى المقياس واضحاً في الصورة.",
         "Put something of known size beside the specimen, a coin or a ruler, so the scale stays clear in the photo."),
    ]),
    ("خطوات التصوير", "Taking the photo", [
        ("افتح التطبيق واضغط زر التصوير في الشاشة الرئيسية. صوّر العينة كاملة في الإطار، مع مسافة صغيرة حولها.",
         "Open the app and press the camera button on the home screen. Frame the whole specimen with a little space around it."),
        ("إن كانت الصورة في هاتفك بالفعل، اخترها من المعرض بالزر المجاور.",
         "If the photo is already on your phone, choose it from the gallery with the button beside it."),
        ("انتظر ثانية أو ثانيتين حتى تثبت الصورة قبل الضغط، فالصورة المهتزة تفقد تفاصيل السطح.",
         "Hold still for a second or two before pressing: a blurred photo loses the surface detail."),
        ("إن جاءت النتيجة بعيدة عن العينة التي في يدك، أعد التصوير في ضوء أفضل وبخلفية أنظف قبل أن تستنتج أن المكتبة لا تحتوي هذا النوع.",
         "If the answer is far from the specimen in your hand, retake the photo in better light on a cleaner background before concluding that the library does not contain this type."),
    ]),
    ("قراءة النتيجة", "Reading the result", [
        ("تظهر في الشاشة بطاقتان منفصلتان. الأولى «المطابقة على الجهاز»: نسبة تشابه بين صورتك وصور المكتبة، محسوبة على الهاتف بدون إنترنت. والثانية «تقدير من الموديل»: رأي موديل الرؤية، ويظهر فقط عند توفره.",
         "The screen shows two separate cards. The first is the on-device match: a similarity score between your photo and the library, computed on the phone with no internet. The second is the model estimate: a vision model's opinion, shown only when it is available."),
        ("النسبة ليست احتمالاً. «٨٦٪» تعني أن الصورة تشبه صور هذا النوع بنسبة ٨٦٪ من حيث اللون والنسيج والشكل، ولا تعني أن هناك احتمالاً ٨٦٪ أن تكون العينة كذلك. النسبة أداة مقارنة بين المرشحين، لا حكم على العينة.",
         "The number is not a probability. 86% means the photo resembles the photos of that type by 86% in colour, texture and form; it does not mean there is an 86% chance the specimen is that mineral. The number compares candidates; it does not judge the specimen."),
        ("عندما تكون أفضل نتيجتين متقاربتين، تظهر عبارة «غير مؤكد» ويُعرض المرشحان معاً. هذا مقصود: الفرق الصغير بين نتيجتين يعني أن الصورة لا تكفي للفصل بينهما، والاختبار الحقلي هو الذي يفصل.",
         "When the top two candidates are close, the app says it is uncertain and shows both. That is deliberate: a small gap between two candidates means the photo cannot separate them, and a field test can."),
        ("اقرأ أيضاً سطر الاختبارات أسفل النتيجة: فيه ما يميز هذا النوع عن أقرب مرشح له، وهو أنفع ما في الشاشة.",
         "Read the tests line under the result as well: it holds what separates this type from its closest candidate, and it is the most useful thing on the screen."),
    ]),
    ("الاختبارات التي تحسم", "The tests that settle it", [
        ("الصلابة: جرّب الظفر (٢.٥)، والعملة النحاسية (٣.٥)، والزجاج (٥.٥)، والمسمار (٦.٥ تقريباً). المعدن الذي يخدش الزجاج أصلب من ٥.٥، والذي يخدشه الظفر ألين من ٢.٥.",
         "Hardness: try a fingernail (2.5), a copper coin (3.5), glass (5.5) and a steel nail (about 6.5). A mineral that scratches glass is harder than 5.5; one a fingernail scratches is softer than 2.5."),
        ("المخدش: احكّ العينة على ظهر بلاطة خزف غير مصقولة، ولاحظ لون المسحوق. المخدش قد يخالف لون العينة، وهو أثبت من اللون الظاهر.",
         "Streak: rub the specimen on the back of an unglazed porcelain tile and look at the colour of the powder. The streak can differ from the specimen's colour, and it is more reliable than the surface colour."),
        ("الحمض: قطرة من الخل أو حمض مخفف على سطح نظيف. الفوران يعني كربونات، وأشهرها الكالسيت.",
         "Acid: a drop of vinegar or dilute acid on a clean surface. Fizzing means a carbonate, most often calcite."),
        ("الوزن في اليد: قارن العينة بقطعة كوارتز أو زجاج من الحجم نفسه. الثقل غير العادي يعني معدناً ثقيلاً كالباريت أو الغالينا أو الذهب.",
         "Heft in the hand: compare the specimen with a piece of quartz or glass of the same size. Unusual weight means a heavy mineral such as barite, galena or gold."),
        ("المغناطيس: قرّب مغناطيساً صغيراً. الانجذاب القوي يعني الماجنتيت، والضعيف قد يعني هيماتيت أو بيروتيت.",
         "Magnet: bring a small magnet near. A strong pull means magnetite; a weak one may mean hematite or pyrrhotite."),
    ]),
    ("المكتبة وشجرة الصخور", "The library and the rock tree", [
        ("المكتبة تعرض كل نوع مع صورته وخصائصه: الصيغة، والصلابة، والوزن النوعي، والمخدش، والهيئة، والاختبارات. تستطيع الوصول إليها من شريط التنقل في أسفل الشاشة.",
         "The library shows every type with its photo and properties: formula, hardness, specific gravity, streak, habit and tests. You reach it from the navigation bar at the bottom of the screen."),
        ("شجرة الصخور تجمع الأنواع في مجموعات: المعادن بحسب المجموعة الكيميائية (سيليكات، كبريتيد، كربونات…)، والصخور بحسب أصلها (نارية، رسوبية، متحولة). تصفح الشجرة يعطيك صورة عامة أسرع من تصفح قائمة طويلة.",
         "The rock tree groups the types: minerals by chemical group (silicate, sulfide, carbonate…), rocks by origin (igneous, sedimentary, metamorphic). Browsing the tree gives you the wider picture faster than a long list."),
        ("«عيناتي» مكتبتك الخاصة: كل صورة تصوّرها تُحفظ عندك على الجهاز، وتستطيع إضافة ملاحظة لكل عينة.",
         "My specimens is your own library: every photo you take is kept on your device, and you can add a note to each specimen."),
    ]),
    ("المساعد الذكي", "The smart assistant", [
        ("المساعد يجيب عن أسئلة الصخور والمعادن بالكلام: ما الفرق بين الهيماتيت والماجنتيت، ما معنى المخدش، لماذا فقاعات الحمض تدل على الكالسيت، وكيف تختبر عينة بلا أدوات.",
         "The assistant answers rock and mineral questions in words: the difference between hematite and magnetite, what streak means, why acid fizzing points to calcite, and how to test a specimen with no tools."),
        ("تفتحه من الأيقونة أعلى الشاشة أو من الشريط أسفلها. يقرأ سؤالك ويجيب بنفس لغتك: إن كتبت بالعربية أجاب بالعربية، وإن كتبت بالإنجليزية أجاب بالإنجليزية.",
         "You open it from the icon at the top of the screen or the bar at the bottom. It reads your question and answers in your own language: Arabic in, Arabic out; English in, English out."),
        ("المساعد لا يرى صورتك إلا إذا أرسلتها في المحادثة، ولا يعطي حكماً قاطعاً على عينة من صورة. وظيفته أن يشرح ويقارن ويقترح اختباراً، لا أن يستبدل المطابقة.",
         "The assistant does not see your photo unless you send it in the chat, and it does not give a final verdict on a specimen from a photo. Its job is to explain, compare and suggest a test, not to replace the matching."),
        ("إن لم يكن هناك اتصال بالإنترنت، تظل المطابقة والمكتبة تعملان، ويحتاج المساعد إلى اتصال ليجيب.",
         "With no internet connection the matching and the library still work; the assistant needs a connection to answer."),
    ]),
    ("الخصوصية والإنترنت", "Privacy and the internet", [
        ("صورك تبقى على جهازك. المطابقة تُحسب على الهاتف، ولا تُرسل الصورة إلى أي خادم لتلك العملية.",
         "Your photos stay on your device. The matching is computed on the phone, and the photo is not sent to any server for it."),
        ("إذا استخدمت المساعد، يُرسل نص سؤالك إلى خدمة الموديل ليعود بالجواب. وإذا ظهرت بطاقة «تقدير من الموديل»، فهذا يعني أن الخدمة متاحة وأن الصورة أُرسلت لأجلها؛ وإن لم تظهر البطاقة، فلم يُرسل شيء.",
         "If you use the assistant, the text of your question goes to the model service so an answer can come back. If the model estimate card appears, the service was available and the photo was sent for it; if the card does not appear, nothing was sent."),
        ("لا يوجد حساب في هذه النسخة، ولا شيء يُرفع إلى خادم باسمك. وكل ما تحفظه — العينات والملاحظات والمحادثات — مخزّن في متصفح أو تطبيق جهازك، ويُحذف بحذف بيانات التطبيق.",
         "There is no account in this release, and nothing is uploaded to a server under your name. Everything you save (specimens, notes, chats) is stored by the app on your device and is removed when you clear its data."),
    ]),
]


def build_guide(data, ver, site):
    out = os.path.join(site, 'guide')
    os.makedirs(out, exist_ok=True)
    parts = []
    for ar_t, en_t, paras in GUIDE_SECTIONS:
        body = ''.join(leaf('p', a, e) for a, e in paras)
        parts.append('<h2>%s</h2>%s' % (leaf('span', ar_t, en_t), body))
    html = GUIDE_TMPL.replace('__CSS__', CSS).replace('__JS__', GUIDE_JS)
    html = html.replace('__BODY__', ''.join(parts)).replace('__VER__', ver)
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(html)
    return os.path.join(out, 'index.html')


GUIDE_JS = """
(function(){
  var ar = (navigator.language || "ar").slice(0,2) !== "en";
  document.documentElement.lang = ar ? "ar" : "en";
  document.documentElement.dir = ar ? "rtl" : "ltr";
  document.title = ar ? "دليل الاستخدام — الصخور والمعادن" : "How to use it — Rocks & Minerals";
  var els = document.querySelectorAll("[data-ar]");
  for (var i = 0; i < els.length; i++) els[i].textContent = ar ? els[i].getAttribute("data-ar") : els[i].getAttribute("data-en");
})();
"""

GUIDE_TMPL = """<!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<script>(function(){try{var r=JSON.parse(localStorage.getItem("rockid.web.v1")||"{}");
var t=(r.theme==="light"||r.theme==="dark")?r.theme:((window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches)?"light":"dark");
document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>دليل الاستخدام — الصخور والمعادن</title>
<style>__CSS__</style>
</head>
<body>
<div class="gwrap">
  <div class="ghead">
    <a class="back" href="../" aria-label="رجوع">↩</a>
    <b data-ar="دليل الاستخدام" data-en="How to use it">دليل الاستخدام</b>
  </div>
  <h1 data-ar="كيف تستخدم التطبيق والمساعد الذكي" data-en="How to use the app and the smart assistant">كيف تستخدم التطبيق والمساعد الذكي</h1>
  <p class="sub" data-ar="من أول صورة إلى اختبار يحسم النتيجة، خطوة بخطوة." data-en="From the first photo to the test that settles it, step by step.">من أول صورة إلى اختبار يحسم النتيجة، خطوة بخطوة.</p>
  __BODY__
  <p><a class="gcta" href="../app/" data-ar="افتح التطبيق" data-en="Open the app">افتح التطبيق</a></p>
</div>
<script>__JS__</script>
</body>
</html>
"""
