/* The quiet background: sedimentary strata lines in stone, teal and copper.
   Drawn once as SVG, no images, no gradients, stops for reduced motion. */
window.LBG = (function () {
  var svg =
    '<div class="lbg" id="lbg" aria-hidden="true"><svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">' +
    '<g fill="none" stroke-width="1.2">' +
    '<path d="M0 120 Q100 104 200 120 T400 112" stroke="#0E5A52" stroke-opacity=".10"/>' +
    '<path d="M0 150 Q100 134 200 150 T400 142" stroke="#B4652A" stroke-opacity=".12"/>' +
    '<path d="M0 640 Q100 620 200 640 T400 632" stroke="#0E5A52" stroke-opacity=".10"/>' +
    '<path d="M0 672 Q100 652 200 672 T400 664" stroke="#B4652A" stroke-opacity=".12"/>' +
    '<path d="M0 704 Q100 684 200 704 T400 696" stroke="#0E5A52" stroke-opacity=".08"/>' +
    '</g></svg></div>';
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
