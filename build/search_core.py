"""One forgiving text matcher, shared by the static encyclopedia pages and the app.

Typing a name that is only close to the real one should still find the entry: typos,
English spelling variants, and Arabic spelling variants (hamza, ta marbuta, alef forms,
diacritics). Everything here is plain ES5, inline in the page, with no network and no
dependencies, so it keeps working offline and on a thousand entries.
"""

CORE = r"""function nzs(s){s=String(s==null?"":s).toLowerCase();if(s.normalize){s=s.normalize("NFKD").replace(/[\u0300-\u036f\u0653-\u0655]/g,"")}return s.replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g,"").replace(/[\u0623\u0625\u0622\u0671]/g,"\u0627").replace(/\u0649/g,"\u064A").replace(/\u0626/g,"\u064A").replace(/\u0624/g,"\u0648").replace(/\u0621/g,"").replace(/\u0629/g,"\u0647").replace(/[^\w\u0600-\u06FF]+/g," ").replace(/\s+/g," ").trim()}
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
"""


def core():
    return CORE
