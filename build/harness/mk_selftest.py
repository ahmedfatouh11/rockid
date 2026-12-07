import io, json, subprocess, os, re
SITE = '/downloads/rockid-site'
APP = os.path.join(SITE, 'app')
s = io.open(os.path.join(APP, 'index.html'), encoding='utf-8').read()

HARNESS = r'''
<script>
(function(){
var T0=Date.now();
function ready(cb){ if (typeof featFromImg==='function' && typeof rankPhoto==='function' && typeof startLib==='function') cb(); else if (Date.now()-T0>60000) {var p=document.createElement('pre');p.id='ST';p.textContent='{"error":"timeout"}';document.body.appendChild(p);} else setTimeout(function(){ready(cb)},200); }
ready(function(){
 (async function(){
  try{
  await startLib();
  function load(src){return new Promise(function(res,rej){var i=new Image();i.onload=function(){res(i)};i.onerror=function(){rej(new Error(src))};i.src=src;});}
  function degrade(im){
    var W=200, H=Math.round(im.naturalHeight*W/im.naturalWidth);
    var c=document.createElement('canvas');c.width=W;c.height=H;var x=c.getContext('2d');
    x.filter='blur(1px)'; x.drawImage(im,0,0,W,H);
    return load(c.toDataURL('image/jpeg',0.55));
  }
  var out={normal:[],degraded:[],libcount:[0,0]};
  var kinds=['m','r'];
  for (var ki=0; ki<2; ki++){
    var kind=kinds[ki];
    var map = kind==='m'?PHOTOS:RPHOTOS;
    var n=0;
    for (var id in map){
      n++;
      var im = await load(map[id]);
      var f1 = featFromImg(im);
      var r1 = rankPhoto(f1, kind, 3);
      out.normal.push([kind,id,r1[0].id,r1[0].id===id?1:0,Math.round(r1[0].score),r1[1]?r1[1].id:'']);
      var dim = await degrade(im);
      var f2 = featFromImg(dim);
      var r2 = rankPhoto(f2, kind, 3);
      out.degraded.push([kind,id,r2[0].id,r2[0].id===id?1:0,Math.round(r2[0].score),r2[1]?r2[1].id:'']);
    }
    out.libcount[ki]=n;
  }
  var pre=document.createElement('pre'); pre.id='ST'; pre.textContent=JSON.stringify(out); document.body.appendChild(pre);
  }catch(e){ var p=document.createElement('pre');p.id='ST';p.textContent=JSON.stringify({error:String(e&&e.message||e)});document.body.appendChild(p); }
 })();
});
})();
</script>
'''
io.open(os.path.join(APP, 'st.html'), 'w', encoding='utf-8').write(
    s.replace('</body>', HARNESS + '</body>'))
print('harness written')
