/* The living background: a quartz cluster, a cut gem and rock strata, drawn once as SVG and moved
   with transforms only. No images, nothing to download, and it stops itself when it should.
   window.LBG.svg is the markup; window.LBG.mount() puts it behind the app shell. */
window.LBG = (function () {
  var svg =
    '<div class="lbg" id="lbg" aria-hidden="true"><svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">' +
    '<defs>' +
    '<linearGradient id="lbgG1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B5CF6" stop-opacity=".8"/><stop offset="1" stop-color="#22D3EE" stop-opacity=".22"/></linearGradient>' +
    '<linearGradient id="lbgG2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#E8388F" stop-opacity=".62"/><stop offset="1" stop-color="#7C3AED" stop-opacity=".18"/></linearGradient>' +
    '<linearGradient id="lbgG3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22D3EE" stop-opacity=".32"/><stop offset="1" stop-color="#7C3AED" stop-opacity=".04"/></linearGradient>' +
    '</defs>' +
    '<g class="lbg-a" opacity=".26">' +
    '<polygon points="58,142 84,176 84,268 32,268 32,176" fill="url(#lbgG1)"/>' +
    '<polygon points="96,196 116,222 116,286 76,286 76,222" fill="url(#lbgG2)"/>' +
    '<polygon points="34,238 50,260 50,300 18,300 18,260" fill="url(#lbgG3)"/>' +
    '<path d="M58 142 L58 268 M32 176 L84 176" stroke="#F3F1FB" stroke-opacity=".16" stroke-width="1" fill="none"/>' +
    '</g>' +
    '<g class="lbg-b" opacity=".22">' +
    '<polygon points="320,392 342,420 342,486 298,486 298,420" fill="url(#lbgG2)"/>' +
    '<polygon points="284,436 302,458 302,504 266,504 266,458" fill="url(#lbgG1)"/>' +
    '<path d="M320 392 L320 486" stroke="#F3F1FB" stroke-opacity=".14" stroke-width="1" fill="none"/>' +
    '</g>' +
    '<g class="lbg-c" opacity=".24">' +
    '<polygon points="200,606 236,628 236,672 200,694 164,672 164,628" fill="url(#lbgG1)"/>' +
    '<polygon points="200,606 236,628 200,650 164,628" fill="#F3F1FB" fill-opacity=".10"/>' +
    '<polygon points="164,628 200,650 200,694" fill="#000" fill-opacity=".16"/>' +
    '<polygon points="236,628 200,650 200,694" fill="#fff" fill-opacity=".07"/>' +
    '</g>' +
    '<g opacity=".13">' +
    '<path d="M0 724 Q100 704 200 724 T400 718 L400 800 L0 800 Z" fill="url(#lbgG3)"/>' +
    '<path d="M0 752 Q110 734 210 754 T400 746 L400 800 L0 800 Z" fill="url(#lbgG1)"/>' +
    '</g>' +
    '</svg></div>';

  /* Only two things stop it: the visitor asking for reduced motion, and a single-core device.
     Headless browsers and some phones report a low deviceMemory, so that is not a safe signal. */
  function weak() {
    return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
           (navigator.hardwareConcurrency === 1 && navigator.deviceMemory === 1);
  }
  function watch() {
    document.addEventListener('visibilitychange', function () {
      var l = document.getElementById('lbg');
      if (l) l.classList.toggle('paused', document.hidden);
    });
  }
  function mount() { return weak() ? '' : svg; }

  if (document.readyState !== 'loading') watch(); else document.addEventListener('DOMContentLoaded', watch);
  return { svg: svg, mount: mount, weak: weak };
})();
