/* Living geological background: flowing strata, crystal facets, lava glow and
   mineral sparkle as inline SVG. Transform/opacity only, pauses when hidden,
   still (static) under reduced motion or on very weak devices. */
window.LBG = (function () {
  var svg =
    '<div class="lbg" id="lbg" aria-hidden="true"><svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">' +
    '<defs><radialGradient id="lbgGlow" cx="50%" cy="50%" r="50%">' +
    '<stop offset="0%" stop-color="#E3A008" stop-opacity=".20"/><stop offset="100%" stop-color="#E3A008" stop-opacity="0"/>' +
    '</radialGradient></defs>' +
    '<g class="lbg-c"><circle cx="330" cy="120" r="150" fill="url(#lbgGlow)"/>' +
    '<circle cx="60" cy="700" r="170" fill="url(#lbgGlow)"/></g>' +
    '<g class="lbg-a" fill="none" stroke-width="1.4">' +
    '<path d="M-20 110 Q100 88 210 112 T430 100" stroke="#0E7C5B" stroke-opacity=".16"/>' +
    '<path d="M-20 142 Q110 118 220 144 T430 132" stroke="#C7502B" stroke-opacity=".15"/>' +
    '<path d="M-20 176 Q100 152 215 178 T430 166" stroke="#1450A0" stroke-opacity=".13"/>' +
    '<path d="M-20 620 Q110 596 220 622 T430 610" stroke="#0E7C5B" stroke-opacity=".15"/>' +
    '<path d="M-20 654 Q100 630 215 656 T430 644" stroke="#E3A008" stroke-opacity=".18"/>' +
    '<path d="M-20 690 Q110 666 220 692 T430 680" stroke="#1450A0" stroke-opacity=".12"/></g>' +
    '<g class="lbg-b" fill="none" stroke-width="1.2">' +
    '<path d="M330 40 L372 96 L330 150 L292 96 Z" stroke="#1450A0" stroke-opacity=".16"/>' +
    '<path d="M330 40 L330 150 M292 96 L372 96" stroke="#0E7C5B" stroke-opacity=".13"/>' +
    '<path d="M62 520 L96 566 L62 612 L30 566 Z" stroke="#C7502B" stroke-opacity=".15"/>' +
    '<path d="M62 520 L62 612 M30 566 L96 566" stroke="#E3A008" stroke-opacity=".16"/></g>' +
    '<g fill="#E3A008"><circle cx="84" cy="250" r="2" fill-opacity=".35"/>' +
    '<circle cx="318" cy="330" r="2" fill-opacity=".3"/><circle cx="210" cy="470" r="1.8" fill-opacity=".3"/>' +
    '<circle cx="120" cy="760" r="2" fill-opacity=".32"/><circle cx="352" cy="742" r="1.8" fill-opacity=".3"/></g>' +
    '</svg></div>';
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
  function mount() { return svg; }
  if (document.readyState !== 'loading') watch(); else document.addEventListener('DOMContentLoaded', watch);
  return { svg: svg, mount: mount, weak: weak };
})();
