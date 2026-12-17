'use strict';
/* ---------- helpers ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const enc=encodeURIComponent;
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯʻ’‘'`]/g,'').toLowerCase().trim();
const safeUrl=u=>{try{const x=new URL(String(u).trim());return /^https?:$/.test(x.protocol)?x.href:''}catch{return ''}};
const clone=o=>JSON.parse(JSON.stringify(o));
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const GM='https://www.google.com/maps/';
const OAHU={s:21.2,n:21.8,w:-158.35,e:-157.6};
const inOahu=ll=>Array.isArray(ll)&&ll.length===2&&ll[0]>=OAHU.s&&ll[0]<=OAHU.n&&ll[1]>=OAHU.w&&ll[1]<=OAHU.e;
const DAYNAMES=DAYS.map(d=>d.short+' '+d.num);
const RES=['','Not needed','Not booked yet','Waitlist / pending','Confirmed'];
function mins(t){const m=/(\d{1,2})(?::(\d\d))?\s*(AM|PM)/i.exec(t||'');if(!m)return null;return (+m[1]%12+(m[3].toUpperCase()==='PM'?12:0))*60+(+m[2]||0)}
function toast(msg){let t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,2600)}

/* ---------- storage ----------
   oahu2026memo0…4  daily notes (original key, unchanged)
   oahu2026.data.v2 everything else */
const KEY='oahu2026.data.v2',MEMO='oahu2026memo';
const blank=()=>({version:2,spots:[],fav:{},stops:{},days:{},prefs:{opt:{},alts:{},mapOpen:true}});
let S=load();
function load(){try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&typeof s==='object'){const b=blank();for(const k in b)if(s[k]!==undefined)b[k]=s[k];b.prefs=Object.assign(blank().prefs,b.prefs);return b}}catch{}return blank()}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));return true}catch{toast('Couldn’t save in this browser. Export a backup.');return false}}
function memo(d){try{return localStorage.getItem(MEMO+d)||''}catch{return ''}}

/* ---------- places ---------- */
let BY={};
function spotPlace(s){return {id:s.id,name:s.name,addr:s.addr||'',hood:s.hood||'',note:s.note||'',cat:s.cat||'Other',drive:s.drive||'',area:typeof s.area==='number'?s.area:-1,days:s.days||[],web:s.web||'',maps:s.maps||'',rec:s.rec||'',res:s.res||'',time:s.time||'',ll:inOahu(s.ll)?s.ll:null,src:s.ll?'Added by you':'',mine:1,booked:s.res==='Confirmed'?1:0}}
function places(){return PLACES.concat(S.spots.map(spotPlace))}
function reindex(){BY={};places().forEach(p=>BY[p.id]=p)}
const tone=cat=>(CATEGORIES.find(c=>c[0]===cat)||[0,'cream'])[1];
const isFav=p=>p.mine?!!(S.spots.find(s=>s.id===p.id)||{}).fav:!!S.fav[p.id];
const areaName=p=>p.hood||(p.area>=0?AREAS[p.area]:'');
function mapsQuery(p){const a=p.addr&&!/^O.?ahu, Haw/.test(p.addr)?p.addr:'Oahu, HI';return p.name+', '+a}
function mapsLink(p){if(p.maps&&safeUrl(p.maps))return safeUrl(p.maps);return GM+'search/?api=1&query='+enc(mapsQuery(p))}
function dirLink(from,to){return GM+'dir/?api=1&travelmode=driving&origin='+enc(mapsQuery(from))+'&destination='+enc(mapsQuery(to))}
function driveText(p){if(p.drive==='0')return 'Your base';return p.drive?p.drive+(/\d$/.test(p.drive)?' min':'')+' drive (est.)':'Drive time: check Maps'}
function badges(p,opts={}){let b='';
 if(!opts.noCat)b+='<span class="tag tone-'+tone(p.cat)+'">'+esc(p.cat)+'</span>';
 if(p.booked)b+='<span class="tag b-booked">✓ Booked</span>';
 if(p.beli)b+='<span class="tag b-beli">♥ Beli</span>';
 if(p.friends)b+='<span class="tag b-friend">✿ '+(p.friends>1?p.friends+' friends':'Friend pick')+'</span>';
 if(isFav(p))b+='<span class="tag b-fav">★ Favorite</span>';
 if(p.mine)b+='<span class="tag b-mine">My spot</span>';
 return b}
/* which days a place belongs to: its recommended days + any day whose schedule uses it */
function placeDays(p){const s=new Set(p.days||[]);DAYS.forEach((_,d)=>dayStops(d).forEach(st=>{if(st.p===p.id||(st.also||[]).includes(p.id)||(st.alts||[]).includes(p.id))s.add(d)}));return s}

/* ---------- island page ---------- */
let area=-1,day=0,mode=0;
const LAYERS=()=>{const ps=places().filter(p=>!p.logistics);return ['All stops','Food','Sightseeing','✓ Booked','♥ Beli ('+ps.filter(p=>p.beli).length+')','✿ Friends ('+ps.filter(p=>p.friends).length+')','★ Favorites ('+ps.filter(isFav).length+')','My spots ('+S.spots.length+')']};
function go(){if(innerWidth<=760)$('stops').scrollIntoView()}
function clear(){area=-1;day=mode=0;$('q').value=$('cat').value=''}
function selectArea(i){let keep=mode>=4?mode:0;clear();mode=keep;area=i;render();go()}
function group(id,labels,current,action){const box=$(id);box.innerHTML='';labels.forEach((s,i)=>{let b=document.createElement('button');b.type='button';b.textContent=s;b.className=i===current?'on':'';b.setAttribute('aria-pressed',i===current);b.onclick=()=>{action(i);render()};box.appendChild(b)})}
function match(p){
 const k=p.cat,food=FOOD_CATS.includes(k);
 switch(mode){case 1:return food;case 2:return !food&&k!=='Hotel';case 3:return !!p.booked;case 4:return !!p.beli;case 5:return !!p.friends;case 6:return isFav(p);case 7:return !!p.mine}return true}
function render(){
 reindex();
 group('days',['All days',...DAYNAMES],day,i=>{day=i;area=-1});
 group('layers',LAYERS(),mode,i=>{mode=i;$('cat').value='';if(i===3){clear();mode=3}});
 document.querySelectorAll('.zone').forEach(g=>g.classList.toggle('chosen',+g.dataset.id===area));
 const query=norm($('q').value),c=$('cat').value,hotel=BY.hotel;
 const found=places().filter(p=>!p.logistics&&(area<0||p.area===area)&&(!day||placeDays(p).has(day-1))&&(!c||c===p.cat)&&match(p)&&norm([p.name,p.addr,p.note,p.cat,areaName(p),p.where,p.order,(p.tags||[]).join(' '),p.mine&&'my spot',p.rec].join(' ')).includes(query))
  .sort((a,b)=>(parseInt(a.drive)||(a.drive==='0'?0:999))-(parseInt(b.drive)||(b.drive==='0'?0:999)));
 const titles={4:'My Beli picks',5:'Friends’ picks',6:'Favorites',7:'My spots'};
 $('place').textContent=titles[mode]?(area<0?titles[mode]:titles[mode]+' · '+AREAS[area]):area<0?'From your hotel':AREAS[area];
 $('total').textContent=found.length+' stop'+(found.length===1?'':'s')+' · nearest first · day filters include alternatives';
 $('cards').innerHTML=found.map(p=>placeCard(p,hotel)).join('')||'<p>No matching stops. Reset all to see the whole island.</p>';
}
function placeCard(p,hotel){
 const web=safeUrl(p.web);
 let extra='';
 if(p.where)extra+='<p class="extra">'+esc(p.where)+'</p>';
 if(p.order)extra+='<p class="extra"><strong>Order:</strong> '+esc(p.order)+'</p>';
 if(p.hours)extra+='<p class="extra">Hours: '+esc(p.hours)+'</p>';
 if(p.visit)extra+='<p class="extra">Suggested visit: '+esc(p.visit)+'</p>';
 if(p.walk)extra+='<p class="extra">Walking: '+esc(p.walk)+'</p>';
 if(p.tags)extra+='<div class="badges">'+p.tags.map(t=>'<span class="tag tone-cream">'+esc(t)+'</span>').join('')+'</div>';
 if(p.mine){
  if(p.days.length||p.time)extra+='<p class="extra">Planned: '+esc([p.days.map(d=>DAYNAMES[d]).join(', '),p.time].filter(Boolean).join(' · '))+'</p>';
  if(p.res)extra+='<p class="extra">Reservation: '+esc(p.res)+'</p>';
  if(p.rec)extra+='<p class="extra">Recommended by '+esc(p.rec)+'</p>';
 }
 return '<div class="card" id="card-'+esc(p.id)+'"><small class="time">'+esc(driveText(p))+'</small>'+badges(p)
 +'<b>'+esc(p.name)+'</b><small class="meta">'+esc([areaName(p),p.addr].filter(Boolean).join(' · '))+'</small><p>'+esc(p.note)+'</p>'+extra
 +'<div class="acts">'+(web?'<a class="primary" target="_blank" rel="noopener" href="'+esc(web)+'">Website ↗</a>':'')
 +'<a target="_blank" rel="noopener" href="'+esc(mapsLink(p))+'">Open in Maps ↗</a>'
 +(p.id==='hotel'?'':'<a target="_blank" rel="noopener" href="'+esc(dirLink(hotel,p))+'">From hotel ↗</a>')
 +(p.ll?'<button type="button" data-street="'+esc(p.id)+'">Street map</button>':'')
 +'<button type="button" class="favbtn" aria-pressed="'+isFav(p)+'" data-fav="'+esc(p.id)+'">'+(isFav(p)?'★ Favorite':'☆ Favorite')+'</button>'
 +(p.id==='hotel'?'':'<button type="button" data-addto="'+esc(p.id)+'">+ Add to day</button>')
 +(p.mine?'<button type="button" data-editspot="'+esc(p.id)+'">Edit</button><button type="button" data-delspot="'+esc(p.id)+'">Delete</button>':'')
 +'</div></div>'}
function street(btn,id){
 let old=$('mini'),close=old&&old.parentNode===btn.parentNode.parentNode;if(old)old.remove();if(close)return;
 const p=BY[id];if(!p||!p.ll)return;
 let div=document.createElement('div');div.id='mini';btn.parentNode.after(div);let w=div.clientWidth,h=238,[y,x]=p.ll,z=16,Sz=2**z,X=(x+180)/360*Sz,Y=(1-Math.asinh(Math.tan(y*Math.PI/180))/Math.PI)/2*Sz;
 let a='<em>Offline? Use Open in Maps when connected.</em>';
 for(let u=Math.floor(X-w/512);u<=X+w/512;u++)for(let v=Math.floor(Y-h/512);v<=Y+h/512;v++)a+='<img alt="" width="256" height="256" style="left:'+Math.round(w/2+256*(u-X))+'px;top:'+Math.round(h/2+256*(v-Y))+'px" src="https://tile.openstreetmap.org/'+z+'/'+u+'/'+v+'.png">';
 div.innerHTML=a+'<span style="left:50%;top:50%">'+esc(p.name.split(' · ')[0])+'</span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';div.scrollIntoView({block:'nearest'})
}
function toggleFav(id){const p=BY[id];if(!p)return;if(p.mine){const s=S.spots.find(s=>s.id===id);s.fav=!s.fav}else{if(S.fav[id])delete S.fav[id];else S.fav[id]=true}save();toast(isFav(p)?'Added to favorites':'Removed from favorites');refresh()}

/* ---------- pages ---------- */
function page(plan){
 $('island').hidden=plan;$('schedule').hidden=!plan;
 for(let id of ['mapTab','schedTab']){let active=(id==='schedTab')===plan;$(id).className=active?'on':'';$(id).setAttribute('aria-pressed',active)}
 history.replaceState(null,'',plan?'#schedule':location.pathname+location.search);
 window.scrollTo(0,0);if(plan)setTimeout(()=>{if(map){map.invalidateSize();drawMap(true)}},40)
}
function dayMap(i){clear();day=i+1;render();page(false)}

/* ---------- schedule data ---------- */
let cur=0,editing=false,sel=null;
function dayStops(d){const c=S.days[d];return c&&Array.isArray(c.stops)?c.stops:DAYS[d].stops}
function editDay(d){if(!S.days[d])S.days[d]={base:SCHEDULE_VERSION,stops:clone(DAYS[d].stops)};return S.days[d].stops}
function smeta(id){return S.stops[id]||{}}
function setMeta(id,k,v){const m=S.stops[id]||(S.stops[id]={});if(v)m[k]=v;else delete m[k];if(!Object.keys(m).length)delete S.stops[id]}
function stopType(st){const p=BY[st.p];if(st.type==='food'&&p&&p.cat==='Coffee & Matcha')return 'coffee';if(st.type==='split')return 'split';if(p&&p.cat==='Shopping'&&st.type!=='rest')return 'shop';return st.type||'sight'}
/* numbering: located stops get 1,2,3… ; hotel gets ★ ; moments get a dot */
function numbered(d){let n=0;return dayStops(d).map(st=>{const p=st.p&&BY[st.p];const k=p?++n:0;return {st,p,n:k,label:p?String(k):'',hotel:!!p&&p.id==='hotel'}})}
/* "12:45 PM"+"1:15 PM" -> "12:45–1:15 PM" */
function fmtWhen(t,end){t=t||'';if(!end)return t;const a=t.match(/\s*(AM|PM)$/i),b=end.match(/\s*(AM|PM)$/i);if(a&&b&&a[1].toUpperCase()===b[1].toUpperCase())return t.slice(0,a.index).trim()+'–'+end.trim();return t+'–'+end}
const EMOJI={food:'🍽️',coffee:'☕',photo:'📸',drive:'🚗',split:'🔀',sight:'📍',shop:'🛍️'};
function quickLabel(st){if(st.q)return st.q;const p=BY[st.p];let e=st.booked?'⭐':p&&p.id==='hotel'?'🏨':EMOJI[stopType(st)]||'';return (e?e+' ':'')+(st.title||(p&&p.name)||'Stop')+(st.opt?' (optional)':'')}
function routeStops(d,withOpt){const out=[];numbered(d).forEach(x=>{if(!x.p||(x.st.opt&&!withOpt))return;if(out.length&&out[out.length-1].p.id===x.p.id)return;out.push(x)});
 if(DAYS[d].startHotel&&out.length&&out[0].p.id!=='hotel')out.unshift({st:{id:'_hotel',t:'Start'},p:BY.hotel,label:'',hotel:true});return out}
/* Google Maps URLs allow 3 waypoints on mobile browsers, so routes are split
   into parts of at most 5 places (origin + 3 waypoints + destination). */
function routeParts(d,withOpt){const pts=routeStops(d,withOpt).map(x=>x.p),parts=[];if(pts.length<2)return parts;
 for(let i=0;i<pts.length-1;i+=4){const seg=pts.slice(i,i+5),named=seg.filter(p=>p.id!=='hotel');parts.push({from:named[0]||seg[0],to:named[named.length-1]||seg[seg.length-1],n:named.length,url:GM+'dir/?api=1&travelmode=driving&origin='+enc(mapsQuery(seg[0]))+'&destination='+enc(mapsQuery(seg[seg.length-1]))+(seg.length>2?'&waypoints='+seg.slice(1,-1).map(p=>enc(mapsQuery(p))).join('%7C'):'')})}
 return parts}
function miles(a,b){const r=Math.PI/180,x=(b[1]-a[1])*r*Math.cos((a[0]+b[0])/2*r),y=(b[0]-a[0])*r;return 3958.8*Math.hypot(x,y)}

/* ---------- schedule render ---------- */
function renderDates(){
 $('dates').innerHTML=DAYS.map((d,i)=>{const c=numbered(i).filter(x=>x.p&&x.p.id!=='hotel').length;return '<button type="button" class="'+(i===cur?'on':'')+'" aria-pressed="'+(i===cur)+'" data-day="'+i+'">'+d.short+'<strong>'+d.num+'</strong><em>'+c+' stop'+(c===1?'':'s')+'</em></button>'}).join('')}
const FLOWER='<svg class="flower" viewBox="0 0 100 100" aria-hidden="true"><g fill="#f9b9c5"><circle cx="50" cy="26" r="17"/><circle cx="73" cy="43" r="17"/><circle cx="64" cy="70" r="17"/><circle cx="36" cy="70" r="17"/><circle cx="27" cy="43" r="17"/></g><circle cx="50" cy="50" r="10" fill="#f6bc4a"/></svg>';
function renderBanner(){
 const D=DAYS[cur],list=numbered(cur),withOpt=!!S.prefs.opt[cur];
 const located=list.filter(x=>x.p&&x.p.id!=='hotel'),opt=located.filter(x=>x.st.opt).length,booked=located.filter(x=>x.st.booked).length;
 const parts=routeParts(cur,withOpt);
 let routeBtns=parts.length===1?'<a class="primary" target="_blank" rel="noopener" href="'+esc(parts[0].url)+'">Open route in Google Maps ↗</a>'
  :parts.map((r,i)=>'<a class="'+(i?'':'primary')+'" target="_blank" rel="noopener" href="'+esc(r.url)+'">Route part '+(i+1)+': '+esc(short(r.from))+(r.n>1?' → '+esc(short(r.to)):'')+' ↗</a>').join('')+(parts.length>1?'<small style="width:100%">Split into parts because Google Maps on phones allows only a few stops per route.</small>':'');
 const stale=S.days[cur]&&S.days[cur].base!==SCHEDULE_VERSION?'<p class="notice">The original plan for this day changed since you edited it. Use “Reset day” to see the new version (your edits to this day would be replaced).</p>':'';
 $('banner').innerHTML=FLOWER+'<small>'+esc(D.date.toUpperCase())+'</small><h2>'+esc(D.title)+'</h2><p class="areas">'+esc(D.areas.join(' • '))+'</p>'
 +'<p class="count">'+located.length+' stops'+(opt?' · '+opt+' optional':'')+(booked?' · '+booked+' confirmed booking'+(booked>1?'s':''):'')+(withOpt?' · route includes optional stops':'')+'</p>'
 +'<div class="btns">'+routeBtns+'<button type="button" data-browse="'+cur+'">Browse nearby food & activities</button></div>'+stale}
const short=p=>p.id==='hotel'?'Hotel':p.name.split(' · ')[0].replace(/ \(.*\)/,'');
function stopCard(x,i,prevLoc){
 const {st,p,label}=x,m=smeta(st.id),ty=stopType(st),hotel=BY.hotel,isHotel=x.hotel;
 const cls=['stop','t-'+ty,p?'':'moment',st.opt?'opt':'',st.booked?'booked':'',m.visited?'visited':'',sel===st.id?'sel':''].filter(Boolean).join(' ');
 let b='';
 if(st.booked)b+='<span class="tag b-booked">✓ Confirmed</span>';
 if(st.opt)b+='<span class="tag tone-butter">Optional</span>';
 if(st.type==='split')b+='<span class="tag tone-lavender">Split</span>';
 if(ty==='food'||ty==='coffee')b+='<span class="tag tone-'+(ty==='coffee'?'green':'peach')+'">'+(p?esc(p.cat):'Food')+'</span>';
 else if(ty==='photo')b+='<span class="tag tone-aqua">Photo stop</span>';
 else if(ty==='rest')b+='<span class="tag tone-cream">Rest break</span>';
 else if(ty==='drive')b+='<span class="tag tone-cream">Travel</span>';
 else if(p&&p.id!=='hotel')b+='<span class="tag tone-'+tone(p.cat)+'">'+esc(p.cat)+'</span>';
 if(p&&p.beli)b+='<span class="tag b-beli">♥ Beli</span>';
 if(p&&p.friends)b+='<span class="tag b-friend">✿ '+(p.friends>1?p.friends+' friends':'Friend pick')+'</span>';
 if(p&&isFav(p))b+='<span class="tag b-fav">★</span>';
 if(p&&p.mine)b+='<span class="tag b-mine">My spot</span>';
 const chips=(arr,lbl)=>arr&&arr.filter(id=>BY[id]).length?'<div class="alts"><span>'+esc(lbl)+'</span>'+arr.filter(id=>BY[id]).map(id=>'<a target="_blank" rel="noopener" href="'+esc(mapsLink(BY[id]))+'">'+esc(BY[id].name)+' ↗</a>').join('')+'</div>':'';
 let acts='';
 if(p){acts+='<a class="primary" target="_blank" rel="noopener" href="'+esc(prevLoc&&prevLoc.id!==p.id?dirLink(prevLoc,p):(p.id==='hotel'?mapsLink(p):dirLink(hotel,p)))+'">Directions ↗</a>';
  if(p.ll)acts+='<button type="button" data-showmap="'+esc(st.id)+'">Show on map</button>';
  else acts+='<a target="_blank" rel="noopener" href="'+esc(mapsLink(p))+'">Open in Maps ↗</a>';}
 (st.links||[]).forEach(([l,u])=>{u=safeUrl(u);if(u)acts+='<a target="_blank" rel="noopener" href="'+esc(u)+'">'+esc(l)+' ↗</a>'});
 acts+='<button type="button" data-visit="'+esc(st.id)+'" aria-pressed="'+!!m.visited+'">'+(m.visited?'✓ Visited':'Mark visited')+'</button>';
 if(p&&p.id!=='hotel')acts+='<button type="button" class="favbtn" aria-pressed="'+isFav(p)+'" data-fav="'+esc(p.id)+'">'+(isFav(p)?'★':'☆')+'<span class="sr"> Favorite</span></button>';
 acts+='<button type="button" data-editstop="'+esc(st.id)+'">Edit</button>';
 if(editing)acts+='<button type="button" data-up="'+i+'" aria-label="Move up">↑</button><button type="button" data-down="'+i+'" aria-label="Move down">↓</button><button type="button" data-remove="'+esc(st.id)+'">Remove</button>';
 const when=esc(fmtWhen(st.t,st.end));
 return '<li class="'+cls+'" id="stop-'+esc(st.id)+'" data-id="'+esc(st.id)+'"><div class="rail">'+(label?'<span class="num'+(isHotel?' star':'')+'"'+(isHotel?' title="Hotel"':'')+'>'+label+'</span>':'<span class="dot"></span>')+'</div>'
 +'<div class="box" data-select="'+esc(st.id)+'"><div class="when">'+(when||'Anytime')+'</div>'+(b?'<div class="badges">'+b+'</div>':'')
 +'<h3>'+esc(st.title||(p&&p.name)||'Stop')+'</h3>'+(st.who?'<p class="who">'+esc(st.who)+'</p>':'')+(st.text?'<p>'+esc(st.text)+'</p>':'')+(st.bullets&&st.bullets.length?'<ul class="bul">'+st.bullets.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'')
 +(p&&p.id!=='hotel'?'<p class="place">'+esc(p.name)+(areaName(p)&&!norm(p.name).includes(norm(areaName(p)))?' · '+esc(areaName(p)):'')+(p.ll?'':' · no map pin (location not verified)')+'</p>':'')
 +(p&&p.mine&&p.note&&p.note!==st.text?'<p class="place">'+esc(p.note)+'</p>':'')
 +(m.note?'<p class="mynote">'+esc(m.note)+'</p>':'')
 +(st.also&&st.also.length&&p?chips([p.id,...st.also],'Google Maps:'):'')+chips(st.by,'Drive past:')+chips(st.alts,st.altLabel||'Alternatives:')
 +(st.details||[]).map(([s,items])=>'<details><summary>'+esc(s)+'</summary><ul>'+items.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details>').join('')
 +'<div class="acts">'+acts+'</div></div>'+(editing?'<div class="handle" aria-hidden="true" title="Drag to reorder">⋮⋮</div>':'')+'</li>'}
function renderTimeline(){
 const list=numbered(cur);let html='',prev=null;
 list.forEach((x,i)=>{
  if(x.p&&prev&&prev.id!==x.p.id&&!editing){
   const d=prev.ll&&x.p.ll?miles(prev.ll,x.p.ll):null;
   html+='<li class="leg">'+(d!=null?'≈ '+(d<0.2?'under 0.2':d.toFixed(d<10?1:0))+' mi straight-line ·':'Next stop ·')+' <a target="_blank" rel="noopener" href="'+esc(dirLink(prev,x.p))+'">Live drive time ↗</a></li>'}
  html+=stopCard(x,i,prev);if(x.p)prev=x.p});
 $('tl').innerHTML=html||'<li class="leg">No stops yet. Add one below.</li>';
 $('tl').classList.toggle('editing',editing);
 $('editBtn').textContent=editing?'Done rearranging':'Rearrange stops';$('editBtn').classList.toggle('on',editing);
}
function renderNotes(){const D=DAYS[cur];$('dayNotes').innerHTML='<h3>Daily notes</h3><ul>'+D.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>';
 $('memoLabel').firstChild.textContent='My notes for '+DAYNAMES[cur];$('memo').value=memo(cur);$('memoStatus').textContent='Notes stay in this browser. Use Your data → Export to move them.'}
function pick(i){cur=i;sel=null;editing=false;$('optToggle').checked=!!S.prefs.opt[i];$('altToggle').checked=!!S.prefs.alts[i];renderDates();renderBanner();renderTimeline();renderBehind();renderNotes();renderQuick();drawMap(true)}
function refreshDay(){renderDates();renderBanner();renderTimeline();renderQuick();drawMap(false)}
function renderBehind(){const b=DAYS[cur].behind,box=$('behind');if(!b){box.hidden=true;box.innerHTML='';return}box.hidden=false;const p=BY[b.go];
 box.innerHTML='<summary>Running behind?</summary><ul>'+b.items.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><p class="est">'+esc(b.note)+'</p>'+(p?'<a class="primary" target="_blank" rel="noopener" href="'+esc(GM+'dir/?api=1&travelmode=driving&destination='+enc(mapsQuery(p)))+'">'+esc(b.goLabel)+' ↗</a><small>Opens Google Maps directions from your current location.</small>':'')}
/* quick view: a compact table built from the same stop data as the timeline */
function quickTitle(){const D=DAYS[cur];return D.date.replace('December','Dec')+' — '+D.title}
function quickRows(){return dayStops(cur).map(st=>({id:st.id,time:fmtWhen(st.t,st.end)||'Anytime',label:quickLabel(st),booked:!!st.booked&&(!st.q||st.q.startsWith('⭐')),opt:!!st.opt,visited:!!smeta(st.id).visited}))}
function renderQuick(){$('quickTitle').textContent=quickTitle();$('quickBody').innerHTML=quickRows().map(r=>'<tr class="'+[r.booked?'booked':'',r.opt?'opt':'',r.visited?'visited':''].join(' ').trim()+'"><td>'+esc(r.time)+'</td><td>'+esc(r.label)+'</td></tr>').join('')}
function setView(v){S.prefs.view=v;save();const q=v==='quick';$('detail').hidden=q;$('quick').hidden=!q;$('viewDetail').classList.toggle('on',!q);$('viewQuick').classList.toggle('on',q);$('viewDetail').setAttribute('aria-pressed',!q);$('viewQuick').setAttribute('aria-pressed',q);if(!q)setTimeout(()=>{if(map){map.invalidateSize();drawMap(true)}},40)}
function wrapText(ctx,text,w){const words=text.split(' '),lines=[];let line='';words.forEach(wd=>{const t=line?line+' '+wd:wd;if(ctx.measureText(t).width>w&&line){lines.push(line);line=wd}else line=t});if(line)lines.push(line);return lines}
function rr(x,X,Y,w,h,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath();x.fill()}
/* Save as image: draws the quick view on a canvas (no external library) */
async function saveImage(){
 const W=1080,P=72,TW=300,LW=W-P*2-TW-28,font='-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,"Apple Color Emoji","Segoe UI Emoji",sans-serif';
 const c=document.createElement('canvas'),x=c.getContext('2d');x.font='500 34px '+font;
 const rows=quickRows().map(r=>({...r,lines:wrapText(x,r.label,LW)}));
 x.font='bold 54px Georgia,serif';const tl=wrapText(x,DAYS[cur].title,W-P*2);
 const H=P+44+tl.length*64+40+rows.reduce((a,r)=>a+28+r.lines.length*44,0)+110;
 c.width=W;c.height=H;x.textBaseline='alphabetic';
 x.fillStyle='#fffbf2';x.fillRect(0,0,W,H);
 x.fillStyle='#c7eae7';rr(x,20,20,W-40,H-40,44);
 x.fillStyle='#ffffff';rr(x,40,40,W-80,H-80,34);
 let y=P+44;x.fillStyle='#45636a';x.font='700 26px '+font;x.fillText(DAYS[cur].date.replace('December','Dec').toUpperCase(),P,y);
 x.fillStyle='#153f46';x.font='bold 54px Georgia,serif';tl.forEach(l=>{y+=64;x.fillText(l,P,y)});y+=40;
 rows.forEach(r=>{const h=28+r.lines.length*44;
  if(r.booked){x.fillStyle='#ffd3dc';rr(x,P-16,y,W-P*2+32,h,18)}
  else if(r.opt){x.fillStyle='#ffeaa6';x.fillRect(P-16,y+10,6,h-20)}
  x.fillStyle=r.booked?'#7a2643':'#a23a55';x.font='700 30px '+font;x.fillText(r.time,P,y+44);
  x.fillStyle=r.booked?'#7a2643':'#153f46';x.font=(r.booked?'700':'500')+' 34px '+font;r.lines.forEach((l,i)=>x.fillText(l,P+TW+28,y+44+i*44));
  y+=h;if(!r.booked){x.strokeStyle='#ebe7da';x.lineWidth=2;x.beginPath();x.moveTo(P,y);x.lineTo(W-P,y);x.stroke()}});
 x.fillStyle='#45636a';x.font='500 24px '+font;x.fillText('Oʻahu · Dec 16–20, 2026 · Hawaiʻi time · ⭐ confirmed',P,H-78);
 const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(!blob){toast('Couldn’t create the image');return}
 const name='oahu-'+DAYS[cur].short.toLowerCase()+'-'+DAYS[cur].num+'.png',file=new File([blob],name,{type:'image/png'});
 try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:quickTitle()});return}}catch(e){if(e&&e.name==='AbortError')return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},800);toast('Image saved')}
function refresh(){reindex();render();refreshDay()}

/* ---------- day map (Leaflet) ---------- */
let map=null,layer=null,markers={},tileErr=0,tileOk=0,needFit=true;
function initMap(){
 if(map||!window.L)return;
 map=L.map('dayMap',{zoomControl:true,scrollWheelZoom:false});
 /* OpenStreetMap's standard tiles: free, no key; attribution required */
 const t=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,
  attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(map);
 t.on('tileerror',()=>{tileErr++;if(!tileOk&&tileErr>3)$('offline').hidden=false});
 t.on('tileload',()=>{tileOk++;$('offline').hidden=true});
 layer=L.layerGroup().addTo(map);
}
function pinHtml(x,isSel){const ty=stopType(x.st),p=x.p;let c='pin';
 if(x.hotel)c+=' star';else if(x.st.booked)c+=' booked';else if(x.st.opt)c+=' opt';
 const bg={food:'var(--peach)',coffee:'var(--green)',sight:'var(--aqua)',photo:'var(--aqua)',shop:'var(--lav)',split:'var(--lav)',activity:'var(--aqua)',rest:'var(--neutral)',drive:'var(--neutral)'}[ty]||'#fff';
 return '<div class="'+c+(isSel?' sel':'')+'" style="background:'+bg+'">'+(x.label||'★')+'</div>'}
function drawMap(fit){
 const box=$('dayMap');
 if(!window.L){box.classList.add('fallback');box.innerHTML='<p><strong>The map couldn’t load.</strong> Every stop is still listed below with Directions links.</p>';$('stepper').hidden=true;return}
 initMap();if(!map)return;
 layer.clearLayers();markers={};
 const withOpt=!!S.prefs.opt[cur],list=numbered(cur).filter(x=>x.p&&x.p.ll);
 // offset pins that share a spot so every number stays tappable
 const seen={};const pts=[];
 list.forEach(x=>{const k=x.p.ll.join();const n=seen[k]=(seen[k]||0)+1;const dx=(n-1)*16;
  const isSel=sel===x.st.id;
  const m=L.marker(x.p.ll,{icon:L.divIcon({className:'',html:pinHtml(x,isSel),iconSize:[30,30],iconAnchor:[15-dx,15],popupAnchor:[dx,-14]}),keyboard:true,title:x.n+'. '+x.p.name,zIndexOffset:x.st.booked?500:(x.st.opt?-100:0)+(isSel?1000:0)});
  m.bindPopup(()=>popupHtml(x),{maxWidth:260,autoPanPadding:[20,60]});
  m.on('click',()=>selectStop(x.st.id,{fromMap:true}));
  m.addTo(layer);if(!markers[x.st.id])markers[x.st.id]=m;pts.push(x.p.ll)});
 if(!list.some(x=>x.p.id==='hotel')&&BY.hotel.ll){L.marker(BY.hotel.ll,{icon:L.divIcon({className:'',html:'<div class="pin star">★</div>',iconSize:[30,30],iconAnchor:[15,15]}),title:'Hotel'}).bindPopup('<h4>Holiday Inn Express Waikiki</h4>2058 Kūhiō Ave · your base').addTo(layer);pts.push(BY.hotel.ll)}
 // visit-order line (straight, dotted): not a road route
 const line=routeStops(cur,true).filter(x=>x.p.ll).map(x=>x.p.ll);
 if(line.length>1)L.polyline(line,{color:'#e8799a',weight:3.5,opacity:.95,dashArray:'2 9',lineCap:'round'}).addTo(layer);
 // scenic drive-by points (small markers, not stops)
 dayStops(cur).forEach(st=>(st.by||[]).forEach(id=>{const p=BY[id];if(!p||!p.ll)return;L.marker(p.ll,{icon:L.divIcon({className:'',html:'<div class="pin by"></div>',iconSize:[18,18],iconAnchor:[9,9]}),title:'Drive-by: '+p.name,zIndexOffset:-200})
  .bindPopup('<h4>'+esc(p.name)+'</h4><span class="tag tone-aqua">Scenic drive-by</span><div><strong>'+esc(fmtWhen(st.t,st.end))+'</strong> · '+esc(st.title)+'</div><p>'+esc(p.note)+'</p><div class="pacts"><a class="primary" target="_blank" rel="noopener" href="'+esc(mapsLink(p))+'">Open in Google Maps ↗</a><button type="button" data-jump="'+esc(st.id)+'">Jump to schedule</button></div>').addTo(layer);pts.push(p.ll)}));
 // alternatives (small unnumbered dots)
 if(S.prefs.alts[cur]){const ids=new Set();dayStops(cur).forEach(st=>(st.alts||[]).forEach(id=>ids.add(id)));
  ids.forEach(id=>{const p=BY[id];if(!p||!p.ll)return;L.marker(p.ll,{icon:L.divIcon({className:'',html:'<div class="pin alt" style="border-color:var(--rose)"></div>',iconSize:[14,14],iconAnchor:[7,7]}),title:'Alternative: '+p.name,zIndexOffset:-300})
   .bindPopup('<h4>'+esc(p.name)+'</h4><span class="tag tone-'+tone(p.cat)+'">'+esc(p.cat)+'</span> <span class="tag tone-butter">Alternative</span><p>'+esc(p.note)+'</p><div class="pacts"><a class="primary" target="_blank" rel="noopener" href="'+esc(mapsLink(p))+'">Open in Google Maps ↗</a></div>').addTo(layer);pts.push(p.ll)})}
 if(box.offsetWidth===0){needFit=true}else if(fit||needFit||!map._loaded){needFit=false;map.invalidateSize({animate:false});if(pts.length>1)map.fitBounds(pts,{padding:[34,34],maxZoom:15,animate:false});else if(pts.length)map.setView(pts[0],14,{animate:false});else map.setView([21.47,-157.98],10,{animate:false})}
 const unpinned=numbered(cur).filter(x=>x.p&&!x.p.ll).length;
 $('mapNote').textContent='Dotted line shows visit order, not driving roads. Distances in the list are straight-line.'+(unpinned?' '+unpinned+(unpinned>1?' stops have':' stop has')+' no verified pin and '+(unpinned>1?'are':'is')+' listed below only.':'');
 updateStepper();
}
function popupHtml(x){const {st,p}=x;const dirTo=p.id==='hotel'?mapsLink(p):dirLink(BY.hotel,p);
 return '<h4>'+x.n+'. '+esc(p.name)+(x.hotel?' ★':'')+'</h4><div class="badges">'+(st.booked?'<span class="tag b-booked">✓ Confirmed</span>':'')+(st.opt?'<span class="tag tone-butter">Optional</span>':'')+(p.id!=='hotel'?'<span class="tag tone-'+tone(p.cat)+'">'+esc(p.cat)+'</span>':'')+'</div>'
 +'<div><strong>'+esc(fmtWhen(st.t,st.end))+'</strong> · '+esc(st.title||'')+'</div>'+(st.text?'<p>'+esc(st.text)+'</p>':'')+(smeta(st.id).note?'<p class="mynote">'+esc(smeta(st.id).note)+'</p>':'')
 +'<div class="pacts"><a class="primary" target="_blank" rel="noopener" href="'+esc(mapsLink(p))+'">Open in Google Maps ↗</a><a target="_blank" rel="noopener" href="'+esc(dirTo)+'">Directions ↗</a><button type="button" data-jump="'+esc(st.id)+'">Jump to schedule</button></div>'
 +'<small>Pin: '+esc(p.src||'')+'</small>'}
function updateStepper(){const order=numbered(cur).filter(x=>x.p&&x.p.ll);$('stepper').hidden=!order.length;
 const i=order.findIndex(x=>x.st.id===sel);const x=order[i];
 $('stepLabel').textContent=x?x.n+'. '+(x.st.title||x.p.name):order.length+' pins · tap one or use the arrows';
 $('prevStop').disabled=i<=0&&i!==-1?true:false;$('nextStop').disabled=i===order.length-1}
function step(dir){const order=numbered(cur).filter(x=>x.p&&x.p.ll);if(!order.length)return;let i=order.findIndex(x=>x.st.id===sel);i=i<0?(dir>0?0:order.length-1):Math.max(0,Math.min(order.length-1,i+dir));selectStop(order[i].st.id,{pan:true,popup:true})}
function selectStop(id,o={}){
 sel=id;document.querySelectorAll('.stop.sel').forEach(e=>e.classList.remove('sel'));const card=$('stop-'+id);if(card)card.classList.add('sel');
 if(map){Object.entries(markers).forEach(([sid,m])=>{const el=m.getElement&&m.getElement();if(el){const pin=el.querySelector('.pin');if(pin)pin.classList.toggle('sel',sid===id);m.setZIndexOffset(sid===id?1000:0)}});
  const m=markers[id];if(m&&(o.pan||o.popup)){map.panTo(m.getLatLng(),{animate:true});if(o.popup)m.openPopup()}}
 updateStepper();
 if(o.scroll&&card)card.scrollIntoView({behavior:'smooth',block:'center'});
}

/* ---------- schedule editing ---------- */
function findStop(id){for(let d=0;d<DAYS.length;d++){const i=dayStops(d).findIndex(s=>s.id===id);if(i>=0)return {d,i,st:dayStops(d)[i]}}return null}
function insertByTime(arr,st){const m=mins(st.t);if(m==null){arr.push(st);return}let i=arr.findIndex(s=>{const x=mins(s.t);return x!=null&&x>m});if(i<0)i=arr.length;arr.splice(i,0,st)}
function moveStop(i,dir){const arr=editDay(cur),j=i+dir;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];save();refreshDay();const b=document.querySelector('[data-'+(dir<0?'up':'down')+'="'+j+'"]');if(b)b.focus()}
function removeStop(id){const f=findStop(id);if(!f)return;
 if(f.st.booked&&!confirm('“'+(f.st.title||'This stop')+'” is a CONFIRMED reservation. Remove it from the itinerary anyway? (The booking itself is not cancelled.)'))return;
 if(!f.st.booked&&!confirm('Remove “'+(f.st.title||'this stop')+'” from '+DAYNAMES[f.d]+'? The place stays in your list.'))return;
 editDay(f.d).splice(f.i,1);save();refresh();toast('Removed from '+DAYNAMES[f.d])}
function resetDay(){if(!S.days[cur]){toast('This day already matches the original plan');return}
 if(!confirm('Reset '+DAYNAMES[cur]+' to the original schedule? Your added, moved and edited stops for this day will be replaced. Visited marks and notes are kept.'))return;
 delete S.days[cur];save();refresh();toast(DAYNAMES[cur]+' reset')}
/* pointer-based drag (works with touch). Only the ⋮⋮ handle starts a drag. */
function startDrag(e){const h=e.target.closest('.handle');if(!h)return;const li=h.closest('.stop');e.preventDefault();
 li.classList.add('dragging');
 const move=ev=>{const y=ev.clientY;const items=[...$('tl').querySelectorAll('.stop:not(.dragging)')];
  let before=items.find(it=>{const r=it.getBoundingClientRect();return y<r.top+r.height/2});
  if(before)$('tl').insertBefore(li,before);else $('tl').appendChild(li);
  if(y<70)scrollBy(0,-12);else if(y>innerHeight-70)scrollBy(0,12)};
 const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);li.classList.remove('dragging');
  const ids=[...$('tl').querySelectorAll('.stop')].map(e=>e.dataset.id),arr=editDay(cur);
  const next=ids.map(id=>arr.find(s=>s.id===id)).filter(Boolean);if(next.length===arr.length){S.days[cur].stops=next;save()}refreshDay()};
 addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up)}

/* ---------- sheets ---------- */
let lastFocus=null;
function openSheet(id){lastFocus=document.activeElement;const s=$(id);s.hidden=false;document.body.style.overflow='hidden';setTimeout(()=>{const f=s.querySelector('input:not([type=hidden]),select,textarea,button');f&&f.focus()},60)}
function closeSheet(id){$(id).hidden=true;if(![...document.querySelectorAll('.sheet')].some(s=>!s.hidden))document.body.style.overflow='';lastFocus&&lastFocus.focus&&lastFocus.focus()}

/* stop sheet: add or edit a stop */
let editingStop=null;
function placeOptions(selected){const groups={};places().forEach(p=>{const k=p.id==='hotel'?'Hotel':p.cat;(groups[k]=groups[k]||[]).push(p)});
 return '<option value="">No place (a moment, like a break)</option>'+Object.keys(groups).sort().map(k=>'<optgroup label="'+esc(k)+'">'+groups[k].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>'<option value="'+esc(p.id)+'"'+(p.id===selected?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</optgroup>').join('')}
function openStop(id,presetPlace,presetDay){
 const f=id?findStop(id):null;editingStop=f;const st=f?f.st:{};const d=f?f.d:(presetDay!=null?presetDay:cur);
 $('stopTitle').textContent=f?'Edit stop':'Add a stop';
 $('sp').innerHTML=placeOptions(f?st.p:presetPlace);$('sTitle').value=st.title||(presetPlace&&BY[presetPlace]?BY[presetPlace].name:'');
 $('sTime').value=st.t||'';$('sEnd').value=st.end||'';$('sText').value=st.text||'';$('sNote').value=f?(smeta(st.id).note||''):'';
 $('sOpt').checked=!!st.opt;$('sDay').innerHTML=DAYNAMES.map((n,i)=>'<option value="'+i+'"'+(i===d?' selected':'')+'>'+n+'</option>').join('');
 $('sDel').hidden=!f;$('sErr').textContent='';$('sBooked').hidden=!st.booked;openSheet('stopSheet')}
function saveStop(e){e.preventDefault();
 const p=$('sp').value,title=$('sTitle').value.trim()||(BY[p]&&BY[p].name)||'';
 if(!title){$('sErr').textContent='Add a title or choose a place.';$('sTitle').focus();return}
 const d=+$('sDay').value,data={t:$('sTime').value.trim(),end:$('sEnd').value.trim(),title,text:$('sText').value.trim(),opt:$('sOpt').checked?1:0};
 const note=$('sNote').value.trim();
 if(editingStop){const {d:od,st}=editingStop;
  const changed=(st.p||'')!==p||['t','end','title','text'].some(k=>(st[k]||'')!==data[k])||!!st.opt!==!!data.opt||od!==d;
  setMeta(st.id,'note',note);
  if(changed){const arr=editDay(od),i=arr.findIndex(s=>s.id===st.id),obj=arr[i];
   if(obj.title!==data.title||(obj.p||'')!==p)delete obj.q;Object.assign(obj,data);if(p)obj.p=p;else delete obj.p;if(!obj.end)delete obj.end;if(!obj.opt)delete obj.opt;
   if(!p&&obj.type==='food'&&!obj.alts)obj.type='rest';
   if(od!==d){arr.splice(i,1);insertByTime(editDay(d),obj)}}
  save();closeSheet('stopSheet');refresh();toast(od!==d?'Moved to '+DAYNAMES[d]:'Stop updated');if(od!==d)pick(d)}
 else{const pl=BY[p],obj={id:uid('u-'),...data,type:pl?(FOOD_CATS.includes(pl.cat)?'food':pl.cat==='Photo Spots'||pl.cat==='Beaches'?'photo':'sight'):'rest'};if(p)obj.p=p;if(!obj.end)delete obj.end;if(!obj.opt)delete obj.opt;
  insertByTime(editDay(d),obj);if(note)setMeta(obj.id,'note',note);save();closeSheet('stopSheet');reindex();render();
  if($('schedule').hidden)page(true);pick(d);selectStop(obj.id,{scroll:true});toast('Added to '+DAYNAMES[d])}}

/* add / edit spot */
let editingSpot=null,dupOk=false;
function openSpot(id){const s=id?S.spots.find(x=>x.id===id):null;editingSpot=s;dupOk=false;
 $('spotTitle').textContent=s?'Edit spot':'Add a spot';
 const f=$('spotForm');f.reset();
 $('fArea').innerHTML='<option value="">Choose…</option>'+AREAS.map((a,i)=>'<option value="'+i+'">'+esc(a)+'</option>').join('')+'<option value="-1">Somewhere else on Oʻahu</option>';
 $('fCat').innerHTML=CATEGORIES.map(c=>'<option>'+esc(c[0])+'</option>').join('');
 $('fRes').innerHTML=RES.map(r=>'<option value="'+esc(r)+'">'+(r||'—')+'</option>').join('');
 $('fDays').innerHTML=DAYNAMES.map((n,i)=>'<label><input type="checkbox" name="days" value="'+i+'">'+n+'</label>').join('');
 if(s){$('fName').value=s.name;$('fAddr').value=s.addr||'';$('fMaps').value=s.maps||'';$('fArea').value=String(s.area??'');$('fHood').value=s.hood||'';$('fCat').value=s.cat||'Other';$('fWeb').value=s.web||'';$('fDrive').value=s.drive||'';$('fTime').value=s.time||'';$('fNote').value=s.note||'';$('fRec').value=s.rec||'';$('fRes').value=s.res||'';$('fFav').checked=!!s.fav;$('fLL').value=s.ll?s.ll.join(', '):'';
  (s.days||[]).forEach(d=>{const c=f.querySelector('input[name=days][value="'+d+'"]');if(c)c.checked=true})}
 $('fDel').hidden=!s;$('fWarn').hidden=true;$('fSave').textContent=s?'Save changes':'Save spot';document.querySelectorAll('#spotForm .err').forEach(e=>e.textContent='');$('fGeo').textContent='';
 openSheet('spotSheet')}
function parseLL(t){const m=String(t||'').match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);if(!m)return null;const ll=[+(+m[1]).toFixed(5),+(+m[2]).toFixed(5)];return inOahu(ll)?ll:null}
function llFromMaps(u){if(!u)return null;const a=u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)||u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)||u.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i);if(!a)return null;const ll=[+(+a[1]).toFixed(5),+(+a[2]).toFixed(5)];return inOahu(ll)?ll:null}
function findDup(name,addr,selfId){const n=norm(name),num=(String(addr).match(/^\s*([\d-]+)/)||[])[1];
 return places().find(p=>p.id!==selfId&&(norm(p.name)===n||(num&&String(p.addr).startsWith(num)&&(norm(p.name).includes(n)||n.includes(norm(p.name).split(' ')[0])))))}
function saveSpot(e){e.preventDefault();
 const f=$('spotForm'),err=(id,m)=>{$(id).textContent=m;return !m};let ok=true;
 const name=$('fName').value.trim();ok&=err('eName',name?'':'Place name is required.');
 const maps=$('fMaps').value.trim(),web=$('fWeb').value.trim();
 ok&=err('eMaps',maps&&!safeUrl(maps)?'Use a full link starting with https://':'');
 ok&=err('eWeb',web&&!safeUrl(web)?'Use a full link starting with https://':'');
 const llText=$('fLL').value.trim();let ll=llText?parseLL(llText):llFromMaps(maps);
 ok&=err('eLL',llText&&!ll?'Use “latitude, longitude” on Oʻahu, for example 21.2839, -157.8311':'');
 if(!ok){const first=f.querySelector('.err:not(:empty)');first&&first.previousElementSibling&&first.previousElementSibling.focus();return}
 const dup=findDup(name,$('fAddr').value,editingSpot&&editingSpot.id);
 if(dup&&!dupOk){$('fWarn').hidden=false;$('fWarn').textContent='“'+dup.name+'” is already in your list'+(dup.addr?' ('+dup.addr+')':'')+'. Save anyway?';$('fSave').textContent='Save anyway';dupOk=true;return}
 const days=[...f.querySelectorAll('input[name=days]:checked')].map(c=>+c.value);
 const areaV=$('fArea').value;
 const s=editingSpot||{id:uid('spot-'),created:new Date().toISOString()};
 const oldDays=editingSpot?[...(editingSpot.days||[])]:[];
 Object.assign(s,{name:name.slice(0,120),addr:$('fAddr').value.trim().slice(0,200),maps:safeUrl(maps),area:areaV===''?-1:+areaV,hood:$('fHood').value.trim().slice(0,80),cat:$('fCat').value,web:safeUrl(web),drive:$('fDrive').value.trim().slice(0,20),days,time:$('fTime').value.trim().slice(0,30),note:$('fNote').value.trim().slice(0,2000),rec:$('fRec').value.trim().slice(0,80),res:$('fRes').value,fav:$('fFav').checked,ll:ll||null,updated:new Date().toISOString()});
 if(!editingSpot)S.spots.push(s);
 reindex();
 // keep the schedule in step with the chosen days
 days.forEach(d=>{if(!dayStops(d).some(st=>st.p===s.id)){const pl=BY[s.id];insertByTime(editDay(d),{id:uid('u-'),t:s.time||'Anytime',p:s.id,type:FOOD_CATS.includes(s.cat)?'food':(s.cat==='Photo Spots'||s.cat==='Beaches'?'photo':'sight'),title:s.name,text:s.note.slice(0,240),booked:s.res==='Confirmed'?1:undefined,auto:1})}});
 oldDays.filter(d=>!days.includes(d)).forEach(d=>{if(S.days[d])S.days[d].stops=S.days[d].stops.filter(st=>!(st.p===s.id&&st.auto))});
 DAYS.forEach((_,d)=>{if(S.days[d])S.days[d].stops.forEach(st=>{if(st.p===s.id&&st.auto){st.title=s.name;if(s.res==='Confirmed')st.booked=1;else delete st.booked}})});
 save();closeSheet('spotSheet');refresh();toast(editingSpot?'Spot updated':'Spot saved'+(days.length?' and added to '+days.map(d=>DAYNAMES[d]).join(', '):''));
 if(!editingSpot&&!$('island').hidden){clear();mode=7;render();const c=$('card-'+s.id);c&&c.scrollIntoView({behavior:'smooth',block:'center'})}}
function deleteSpot(id){const s=S.spots.find(x=>x.id===id);if(!s)return;
 const used=DAYS.map((_,d)=>d).filter(d=>dayStops(d).some(st=>st.p===id));
 if(!confirm('Delete “'+s.name+'”?'+(used.length?' It will also be removed from '+used.map(d=>DAYNAMES[d]).join(', ')+'.':'')+' This can’t be undone.'))return;
 S.spots=S.spots.filter(x=>x.id!==id);used.forEach(d=>{S.days[d].stops=S.days[d].stops.filter(st=>st.p!==id)});
 save();closeSheet('spotSheet');refresh();toast('Spot deleted')}
async function geocode(){const q=[$('fName').value,$('fAddr').value].filter(Boolean).join(', ');if(!q.trim()){$('fGeo').textContent='Enter a name or address first.';return}
 $('fGeo').textContent='Searching OpenStreetMap…';
 try{const r=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&bounded=1&viewbox=-158.35,21.75,-157.6,21.2&q='+enc(q));const j=await r.json();
  if(j[0]){const ll=[+(+j[0].lat).toFixed(5),+(+j[0].lon).toFixed(5)];$('fLL').value=ll.join(', ');$('fGeo').textContent='Found: '+j[0].display_name.slice(0,110)+'. Check that this is the right place.'}
  else $('fGeo').textContent='No match found. Paste a Google Maps link that includes coordinates, or leave the pin empty.'}
 catch{$('fGeo').textContent='Couldn’t reach the lookup service. You can leave the pin empty.'}}

/* ---------- export / import ---------- */
function exportData(){const memos={};DAYS.forEach((_,d)=>memos[d]=memo(d));
 const blob=new Blob([JSON.stringify({app:'oahu-2026',version:2,exportedAt:new Date().toISOString(),data:S,memos},null,1)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='oahu-trip-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);toast('Backup downloaded')}
const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
function cleanSpot(s){if(!s||typeof s!=='object'||typeof s.id!=='string'||!str(s.name,120).trim())return null;
 const cat=CATEGORIES.some(c=>c[0]===s.cat)?s.cat:'Other',ll=Array.isArray(s.ll)&&s.ll.every(Number.isFinite)&&inOahu(s.ll)?s.ll:null;
 return {id:str(s.id,60),name:str(s.name,120),addr:str(s.addr,200),maps:safeUrl(s.maps||''),area:Number.isInteger(s.area)&&s.area>=-1&&s.area<AREAS.length?s.area:-1,hood:str(s.hood,80),cat,web:safeUrl(s.web||''),drive:str(s.drive,20),days:Array.isArray(s.days)?[...new Set(s.days.filter(d=>Number.isInteger(d)&&d>=0&&d<DAYS.length))]:[],time:str(s.time,30),note:str(s.note,2000),rec:str(s.rec,80),res:RES.includes(s.res)?s.res:'',fav:!!s.fav,ll,created:str(s.created,40),updated:str(s.updated,40)}}
function cleanStop(s){if(!s||typeof s!=='object'||typeof s.id!=='string')return null;const o={id:str(s.id,60),t:str(s.t,30),title:str(s.title,160),text:str(s.text,2000),type:['food','sight','photo','rest','drive','split','activity'].includes(s.type)?s.type:'sight'};
 if(typeof s.p==='string')o.p=s.p.slice(0,60);['end','who'].forEach(k=>{if(s[k])o[k]=str(s[k],120)});['opt','booked','auto'].forEach(k=>{if(s[k])o[k]=1});
 ['also','alts'].forEach(k=>{if(Array.isArray(s[k]))o[k]=s[k].filter(x=>typeof x==='string').slice(0,12)});
 if(Array.isArray(s.links))o.links=s.links.filter(l=>Array.isArray(l)&&safeUrl(l[1])).map(l=>[str(l[0],60),safeUrl(l[1])]);
 if(Array.isArray(s.details))o.details=s.details.filter(x=>Array.isArray(x)&&Array.isArray(x[1])).map(x=>[str(x[0],80),x[1].filter(t=>typeof t==='string').map(t=>t.slice(0,300))]);
 return o}
function importData(file){const r=new FileReader();r.onload=()=>{let j;try{j=JSON.parse(r.result)}catch{toast('That file isn’t valid JSON');return}
 if(!j||j.app!=='oahu-2026'||typeof j.data!=='object'||!j.data){alert('This doesn’t look like an Oʻahu trip backup. Nothing was changed.');return}
 const D=j.data,inc={spots:(Array.isArray(D.spots)?D.spots:[]).map(cleanSpot).filter(Boolean),fav:D.fav&&typeof D.fav==='object'?D.fav:{},stops:D.stops&&typeof D.stops==='object'?D.stops:{},days:D.days&&typeof D.days==='object'?D.days:{},memos:j.memos&&typeof j.memos==='object'?j.memos:{}};
 const conflicts=[],plan=[];let added=0,same=0;
 inc.spots.forEach(s=>{const mine=S.spots.find(x=>x.id===s.id)||S.spots.find(x=>norm(x.name)===norm(s.name)&&norm(x.addr)===norm(s.addr));
  if(!mine){plan.push(()=>S.spots.push(s));added++}else{const a=JSON.stringify({...mine,updated:0,created:0}),b=JSON.stringify({...s,id:mine.id,updated:0,created:0});if(a===b)same++;else conflicts.push(['spot “'+s.name+'”',()=>Object.assign(mine,s,{id:mine.id})])}});
 Object.keys(inc.fav).forEach(id=>{if(inc.fav[id]&&!S.fav[id]&&PLACES.some(p=>p.id===id)){plan.push(()=>S.fav[id]=true);added++}});
 Object.entries(inc.stops).forEach(([id,m])=>{if(!m||typeof m!=='object')return;const mine=S.stops[id]||{};
  if(m.visited&&!mine.visited){plan.push(()=>setMeta(id,'visited',true));added++}
  const n=str(m.note,2000);if(n&&n!==mine.note){if(!mine.note){plan.push(()=>setMeta(id,'note',n));added++}else conflicts.push(['note on a stop',()=>setMeta(id,'note',n)])}});
 Object.entries(inc.days).forEach(([d,v])=>{d=+d;if(!(d>=0&&d<DAYS.length)||!v||!Array.isArray(v.stops))return;const stops=v.stops.map(cleanStop).filter(Boolean);if(!stops.length)return;
  const val={base:Number.isInteger(v.base)?v.base:SCHEDULE_VERSION,stops};
  if(!S.days[d]){plan.push(()=>S.days[d]=val);added++}else if(JSON.stringify(S.days[d].stops)!==JSON.stringify(stops))conflicts.push([DAYNAMES[d]+' schedule',()=>S.days[d]=val]);else same++});
 Object.entries(inc.memos).forEach(([d,t])=>{d=+d;t=str(t,20000);if(!(d>=0&&d<DAYS.length)||!t)return;const mine=memo(d);if(mine===t)return;
  if(!mine){plan.push(()=>{try{localStorage.setItem(MEMO+d,t)}catch{}});added++}else conflicts.push(['notes for '+DAYNAMES[d],()=>{try{localStorage.setItem(MEMO+d,t)}catch{}}])});
 plan.forEach(f=>f());
 let replaced=0;
 if(conflicts.length&&confirm('The backup has different versions of '+conflicts.length+' item'+(conflicts.length>1?'s':'')+' you already have:\n\n• '+conflicts.slice(0,8).map(c=>c[0]).join('\n• ')+(conflicts.length>8?'\n• …':'')+'\n\nOK = replace yours with the backup’s versions\nCancel = keep yours')){conflicts.forEach(c=>c[1]());replaced=conflicts.length}
 save();closeSheet('dataSheet');refresh();pick(cur);
 toast('Imported: '+added+' new'+(replaced?', '+replaced+' replaced':'')+(conflicts.length&&!replaced?', '+conflicts.length+' kept as yours':'')+(same?', '+same+' already matched':''))};
 r.readAsText(file)}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-street],[data-fav],[data-addto],[data-editspot],[data-delspot],[data-day],[data-browse],[data-visit],[data-editstop],[data-up],[data-down],[data-remove],[data-showmap],[data-jump],[data-close],[data-select]');
 if(!t)return;const ds=t.dataset;
 if(ds.street)street(t,ds.street);
 else if(ds.fav)toggleFav(ds.fav);
 else if(ds.addto)openStop(null,ds.addto,[...placeDays(BY[ds.addto])][0]??cur);
 else if(ds.editspot)openSpot(ds.editspot);
 else if(ds.delspot)deleteSpot(ds.delspot);
 else if(ds.day!==undefined)pick(+ds.day);
 else if(ds.browse!==undefined)dayMap(+ds.browse);
 else if(ds.visit){const v=!smeta(ds.visit).visited;setMeta(ds.visit,'visited',v);save();renderTimeline();toast(v?'Marked visited':'Unmarked')}
 else if(ds.editstop)openStop(ds.editstop);
 else if(ds.up!==undefined)moveStop(+ds.up,-1);
 else if(ds.down!==undefined)moveStop(+ds.down,1);
 else if(ds.remove)removeStop(ds.remove);
 else if(ds.showmap){if(!S.prefs.mapOpen)toggleMap();$('mapCard').scrollIntoView({behavior:'smooth',block:'start'});selectStop(ds.showmap,{pan:true,popup:true})}
 else if(ds.jump){map&&map.closePopup();selectStop(ds.jump,{scroll:true})}
 else if(ds.close)closeSheet(ds.close);
 else if(ds.select&&!e.target.closest('a,button,summary,details'))selectStop(ds.select,{pan:true});
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const open=[...document.querySelectorAll('.sheet')].find(s=>!s.hidden);if(open)closeSheet(open.id)}});
document.querySelectorAll('.sheet').forEach(s=>s.addEventListener('click',e=>{if(e.target===s)closeSheet(s.id)}));
function toggleMap(){S.prefs.mapOpen=!S.prefs.mapOpen;save();$('mapBody').hidden=!S.prefs.mapOpen;$('mapToggle').textContent=S.prefs.mapOpen?'Hide map':'Show map';$('mapToggle').setAttribute('aria-expanded',S.prefs.mapOpen);if(S.prefs.mapOpen)setTimeout(()=>{map&&map.invalidateSize();drawMap(true)},30)}

function init(){
 reindex();
 CATEGORIES.forEach(c=>$('cat').add(new Option(c[0],c[0])));
 document.querySelectorAll('.zone').forEach(g=>{g.onclick=()=>selectArea(+g.dataset.id);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick()}}});
 $('q').oninput=()=>{area=-1;render()};$('cat').onchange=()=>{if(mode<4)mode=0;render()};$('reset').onclick=()=>{clear();render()};
 $('home').onclick=()=>{page(false);selectArea(10)};
 $('mapTab').onclick=()=>page(false);$('schedTab').onclick=()=>page(true);
 $('addBtn').onclick=()=>openSpot(null);$('dataBtn').onclick=()=>openSheet('dataSheet');
 $('spotForm').onsubmit=saveSpot;$('fDel').onclick=()=>editingSpot&&deleteSpot(editingSpot.id);$('fGeoBtn').onclick=geocode;
 $('fName').oninput=()=>{dupOk=false;$('fWarn').hidden=true;$('fSave').textContent=editingSpot?'Save changes':'Save spot'};
 $('stopForm').onsubmit=saveStop;$('sDel').onclick=()=>{const f=editingStop;closeSheet('stopSheet');f&&removeStop(f.st.id)};
 $('sp').onchange=()=>{const p=BY[$('sp').value];if(p&&!$('sTitle').value.trim())$('sTitle').value=p.name};
 $('exportBtn').onclick=exportData;$('importFile').onchange=e=>{const f=e.target.files[0];if(f)importData(f);e.target.value=''};
 $('editBtn').onclick=()=>{editing=!editing;renderTimeline()};$('addStopBtn').onclick=()=>openStop(null);$('resetDayBtn').onclick=resetDay;
 $('tl').addEventListener('pointerdown',startDrag);
 $('memo').oninput=()=>{try{localStorage.setItem(MEMO+cur,$('memo').value);$('memoStatus').textContent='Saved in this browser.'}catch{$('memoStatus').textContent='Storage unavailable. Copy your notes before closing.'}};
 $('prevStop').onclick=()=>step(-1);$('nextStop').onclick=()=>step(1);
 $('optToggle').onchange=e=>{S.prefs.opt[cur]=e.target.checked;save();renderBanner();drawMap(false)};
 $('altToggle').onchange=e=>{S.prefs.alts[cur]=e.target.checked;save();drawMap(true)};
 $('viewDetail').onclick=()=>setView('detail');$('viewQuick').onclick=()=>setView('quick');$('saveImg').onclick=saveImage;setView(S.prefs.view==='quick'?'quick':'detail');
 $('mapToggle').onclick=toggleMap;$('mapBody').hidden=!S.prefs.mapOpen;$('mapToggle').textContent=S.prefs.mapOpen?'Hide map':'Show map';$('mapToggle').setAttribute('aria-expanded',!!S.prefs.mapOpen);
 const top=$('toTop');addEventListener('scroll',()=>{top.hidden=scrollY<700},{passive:true});top.onclick=()=>scrollTo({top:0,behavior:'smooth'});
 render();
 // open on today's date while on the trip (Hawaiʻi time)
 let start=0;try{const t=new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Honolulu'}).format(new Date());const m=t.match(/^2026-12-(\d\d)$/);if(m&&+m[1]>=16&&+m[1]<=20)start=+m[1]-16}catch{}
 page(location.hash==='#schedule');pick(start);
}
init();
