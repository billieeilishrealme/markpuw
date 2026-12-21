import {register,run,suggest,list,get,word} from './registry.js';
import tools from './tools/index.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const pad=n=>String(n|0).padStart(2,'0');
const fmt=s=>{if(!isFinite(s))return'–:––';const h=s/3600|0,m=s%3600/60|0;return h?`${h}:${pad(m)}:${pad(s%60)}`:`${m}:${pad(s%60)}`};
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const I=p=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">${p}</svg>`;
const ico={play:I('<path d="M8 5v14l11-7z"/>'),pause:I('<path d="M7 5h4v14H7zm6 0h4v14h-4z"/>'),next:I('<path d="M6 6l9 6-9 6zm10 0h2v12h-2z"/>'),prev:I('<path d="M18 6l-9 6 9 6zM6 6h2v12H6z"/>')};
const A=$('a'),V=$('v'),inp=$('cmd');
let lib={music:[],video:[],movie:[]},queue=[],qi=-1,shuffle=false,repeat='off',cur=null,curV=null,shown=[],lastSave=-1;
const all=k=>lib[k]||[];
const match=(k,q)=>{q=q.toLowerCase();return all(k).filter(t=>`${t.title} ${t.artist||''}`.toLowerCase().includes(q))};
const fill=el=>el.style.setProperty('--p',el.value/el.max*100+'%');
const toast=m=>{const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),m.length>80?9000:5000)};
const show=(h,home)=>{$('view').innerHTML=h;document.querySelector('main').classList.toggle('top',!home);scrollTo(0,0)};
const head=(t,s)=>`<header><h2>${esc(t)}</h2><small>${esc(s)}</small></header>`;
const cov=t=>`<div class="cw">${t.cover?`<img class="cv" src="${esc(t.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:`<i class="cv">${esc((t.title||'?')[0])}</i>`}</div>`;
const n=(c,w)=>`${c} ${w}${c===1?'':'s'}`;

// ---- views
const home=()=>show(`<div class="chips">${['/music','/video','/movie','/upload','/help'].map(c=>`<button data-run="${c}">${c}</button>`).join('')}</div>`,1);
function login(){show(`<form class="card" id="lf"><h2>Locked</h2><input type="password" id="pw" placeholder="Password" autocomplete="current-password"><button>Unlock</button></form>`);
  $('pw').focus();$('lf').onsubmit=async e=>{e.preventDefault();const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:$('pw').value})});
    if(r.ok){await load();home()}else toast('Wrong password.')}}
const tracks=(title,items,sub)=>{shown=items;show(head(title,sub||n(items.length,'track'))+`<div class="list">${items.map(t=>`<div class="row" data-k="music" data-id="${esc(t.id)}" tabindex="0">${cov(t)}<div><b>${esc(t.title)}</b><small>${esc(t.artist||'Unknown artist')}</small></div><span class="tag">${esc(t.source)}</span><small>${t.duration?fmt(t.duration):''}</small>${ico.play}</div>`).join('')||'<p class="dim">Nothing here. Add tracks to library.json.</p>'}</div>`)};
const grid=(k,title,items)=>show(head(title,n(items.length,'item'))+`<div class="grid">${items.map(v=>`<div class="tile" data-k="${k}" data-id="${esc(v.id)}" tabindex="0"><div class="th">${cov(v)}${ico.play}</div><b>${esc(v.title)}</b><small>${esc(v.source)}</small></div>`).join('')||'<p class="dim">Nothing here. Add items to library.json.</p>'}</div>`);
function help(only){show(head(only?'Tools':'Commands','Tab completes, arrows choose')+`<div class="list">${list().filter(c=>!only||c.tool).map(c=>`<div class="row c" data-fill="/${esc(c.name)} "><div><b>/${esc(c.name)}</b><small>${esc(c.description)}${c.aliases?.length?'  (also '+c.aliases.map(a=>'/'+a).join(', ')+')':''}</small></div></div>`).join('')}</div>`)}

// ---- music (own <audio> element; keeps playing while you browse)
function playAt(i){if(i<0||!queue.length)return;qi=(i+queue.length)%queue.length;cur=queue[qi];
  A.src='/api/stream?id='+encodeURIComponent(cur.id);A.play().catch(e=>e.name==='NotAllowedError'&&toast('Autoplay was blocked. Press play.'));meta(cur)}
function meta(t){$('now').hidden=false;$('nt').textContent=t.title;$('na').textContent=t.artist||t.source;$('nc').innerHTML=cov(t);
  if('mediaSession' in navigator){navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist||'',artwork:t.cover?[{src:t.cover}]:[]});
    [['play',()=>A.play()],['pause',()=>A.pause()],['nexttrack',()=>step(1)],['previoustrack',()=>step(-1)]].forEach(([a,h])=>{try{navigator.mediaSession.setActionHandler(a,h)}catch{}})}}
function step(d,auto){
  if(!queue.length)return toast('Nothing queued. Try /music');
  if(d<0&&A.currentTime>3)return void(A.currentTime=0);
  if(shuffle&&queue.length>1){let x;do x=Math.random()*queue.length|0;while(x===qi);return playAt(x)}
  if(auto&&repeat==='off'&&qi+d>=queue.length)return;
  playAt(qi+d)}
const setShuf=()=>{shuffle=!shuffle;$('bs').classList.toggle('on',shuffle);toast(`Shuffle ${shuffle?'on':'off'}`)};
const setRep=()=>{repeat={off:'all',all:'one',one:'off'}[repeat];$('br').classList.toggle('on',repeat!=='off');$('br').textContent=repeat==='one'?'↻1':'↻';toast(`Repeat ${repeat}`)};
A.onended=()=>repeat==='one'?(A.currentTime=0,A.play()):step(1,true);
A.onplay=A.onpause=()=>$('bt').innerHTML=A.paused?ico.play:ico.pause;
A.ontimeupdate=()=>{const s=$('sk');if(!s.matches(':active')){s.value=A.currentTime/A.duration*1000||0;fill(s)}$('tc').textContent=fmt(A.currentTime)};
A.onloadedmetadata=()=>$('td').textContent=fmt(A.duration);
A.onerror=()=>{$('bt').innerHTML=ico.play;cur&&why(cur,m=>toast(`${cur.title}: ${m}`))};
$('sk').oninput=e=>{A.currentTime=e.target.value/1000*A.duration||0;fill(e.target)};
$('now').addEventListener('click',e=>{const a=e.target.closest('button')?.dataset.a;
  ({prev:()=>step(-1),next:()=>step(1),toggle:()=>A.src&&(A.paused?A.play():A.pause()),shuf:setShuf,rep:setRep})[a]?.()});

// ---- video (separate <video> element; starting a video pauses music so they never mix)
function openVideo(it){if(!it)return;curV=it;A.pause();$('vp').hidden=false;$('vh').textContent=it.title;$('ve').textContent='';
  V.src='/api/stream?id='+encodeURIComponent(it.id);V.playbackRate=+$('vr').value;V.play().catch(()=>{})}
const vClose=()=>{curV=null;V.pause();V.removeAttribute('src');V.load();$('vp').hidden=true;document.fullscreenElement&&document.exitFullscreen()};
const vToggle=()=>V.paused?V.play():V.pause();
const vFull=()=>document.fullscreenElement?document.exitFullscreen():($('vp').requestFullscreen?.()||V.webkitEnterFullscreen?.());
const rate=d=>{const s=$('vr'),i=Math.max(0,Math.min(s.options.length-1,s.selectedIndex+d));s.selectedIndex=i;V.playbackRate=V.defaultPlaybackRate=+s.options[i].value};
V.onloadedmetadata=()=>{$('vd').textContent=fmt(V.duration);const p=store.get('pos:'+curV?.id,0);if(p>5&&p<V.duration-10){V.currentTime=p;$('ve').textContent='Resumed at '+fmt(p)}};
V.ontimeupdate=()=>{if(!curV)return;const s=$('vs');if(!s.matches(':active')){s.value=V.currentTime/V.duration*1000||0;fill(s)}$('vc').textContent=fmt(V.currentTime);
  const b=V.currentTime/5|0;if(b!==lastSave){lastSave=b;store.set('pos:'+curV.id,V.currentTime)}};
V.onended=()=>curV&&store.set('pos:'+curV.id,0);
V.onplay=V.onpause=()=>$('vt').innerHTML=V.paused?ico.play:ico.pause;
V.onerror=()=>{$('vt').innerHTML=ico.play;curV&&why(curV,m=>$('ve').textContent=m)};
V.onclick=vToggle;
$('vs').oninput=e=>{V.currentTime=e.target.value/1000*V.duration||0;fill(e.target)};
$('vr').onchange=()=>rate(0);
$('vv').oninput=e=>applyVol(+e.target.value);$('vl').oninput=e=>applyVol(+e.target.value);
$('vp').addEventListener('click',e=>{({t:vToggle,f:vFull,x:vClose})[e.target.closest('button')?.dataset.a]?.()});
document.addEventListener('change',e=>e.target.closest('#vp')&&e.target.blur());

// ---- shared helpers
const applyVol=v=>{A.volume=V.volume=v/100;$('vl').value=$('vv').value=v;fill($('vl'));fill($('vv'))};
const setVol=a=>{a=String(a).trim();if(a===''||isNaN(+a))return toast('Usage: /volume 0–100');const v=Math.min(100,Math.max(0,+a));applyVol(v);toast(`Volume ${v}`)};
async function why(it,out){let m;try{const r=await fetch(`/api/stream?id=${encodeURIComponent(it.id)}&check=1`),j=await r.json().catch(()=>({}));
  m=j.error||(r.ok?'The source resolved, but playback failed: unsupported format (use MP4 H.264/AAC or MP3/AAC) or the host is unreachable.':`Request failed (${r.status}).`)}
  catch{m='Backend unreachable. Use `vercel dev` locally, or deploy to Vercel.'}out(m)}
const resume=()=>curV?V.play():cur?A.play():toast('Nothing selected. Try /music or /play song name');
const playName=q=>{for(const k of['music','video','movie']){const t=match(k,q)[0];if(t){if(k==='music'){queue=all('music').slice();return playAt(queue.indexOf(t))}return openVideo(t)}}toast(`No match for “${q}”`)};
const stop=()=>{cur=null;queue=[];qi=-1;vClose();A.pause();A.removeAttribute('src');A.load();$('now').hidden=true};
function playlist(a){const[s,...r]=a.split(/\s+/),nm=r.join(' '),p=store.get('pl',{});
  if(s==='new'&&nm){p[nm]=p[nm]||[];store.set('pl',p);return toast(`Created “${nm}”`)}
  if(s==='add'&&nm){if(!cur)return toast('Play a track first.');p[nm]=p[nm]||[];if(!p[nm].includes(cur.id))p[nm].push(cur.id);store.set('pl',p);return toast(`Added “${cur.title}” to “${nm}”`)}
  const name=s==='play'?nm:a;
  if(!name)return show(head('Playlists',n(Object.keys(p).length,'playlist'))+`<div class="chips">${Object.keys(p).map(k=>`<button data-run="/playlist play ${esc(k)}">${esc(k)}</button>`).join('')||'<p class="dim">None yet. Use /playlist new name, then /playlist add name while a track plays.</p>'}</div>`);
  if(!p[name])return toast(`No playlist “${name}”`);
  tracks(name,p[name].map(id=>all('music').find(t=>t.id===id)).filter(Boolean));
  if(s==='play'&&shown.length){queue=shown.slice();playAt(0)}}

// ---- upload: the browser sends the file straight to Cloudinary using a signature from /api/upload
const nameOf=f=>f.name.replace(/\.[^.]+$/,'').replace(/[_]+/g,' ').trim();
function sendUpload(file,s,onp){
  const CH=20*1024*1024,id=Date.now()+'-'+Math.random().toString(36).slice(2),tot=file.size;
  const part=st=>new Promise((ok,no)=>{
    const end=Math.min(st+CH,tot),x=new XMLHttpRequest(),f=new FormData();
    Object.entries(s.fields).forEach(([k,v])=>f.append(k,v));f.append('file',file.slice(st,end),file.name);
    x.open('POST',s.url);
    if(tot>CH){x.setRequestHeader('X-Unique-Upload-Id',id);x.setRequestHeader('Content-Range',`bytes ${st}-${end-1}/${tot}`)}
    x.upload.onprogress=e=>e.lengthComputable&&onp(Math.min(1,(st+Math.min(e.loaded,end-st))/tot));
    x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch{}x.status<300?ok(j):no(new Error(j.error?.message||`Upload failed (${x.status})`))};
    x.onerror=()=>no(new Error('Network error while uploading.'));
    x.send(f)});
  return(async()=>{let r;for(let st=0;st<tot;st+=CH)r=await part(st);return r})();
}
function uploadView(pre){
  show(head('Upload','Audio or video')+`<form class="card" id="uf"><input type="file" id="uff" accept="audio/*,video/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.mp4,.m4v,.mov,.webm"><input id="ut" placeholder="Title"><input id="ua" placeholder="Artist (for music)"><select id="uk" aria-label="Type"><option value="">Type: auto</option><option value="music">Music</option><option value="video">Video</option><option value="movie">Movie</option></select><button id="ub">Upload</button><div class="prog" hidden><i id="upb"></i></div><small id="ums"></small></form>`);
  if(pre)$('uk').value=pre;
  $('uff').onchange=()=>{const f=$('uff').files[0];if(f&&!$('ut').value)$('ut').value=nameOf(f)};
  $('uf').onsubmit=async e=>{e.preventDefault();
    const f=$('uff').files[0],ms=$('ums'),btn=$('ub');
    if(!f)return void(ms.textContent='Choose a file first.');
    if(!f.size)return void(ms.textContent='That file is empty.');
    const isA=f.type.startsWith('audio')||/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name);
    const kind=$('uk').value||(isA?'music':'video');
    if(kind!=='music'&&isA)return void(ms.textContent='That is an audio file. Pick Music or leave the type on auto.');
    const el=document.createElement(isA?'audio':'video');
    if(f.type&&!el.canPlayType(f.type)&&!confirm(`This browser may not be able to play ${f.type}. Upload anyway? MP3/M4A (audio) and MP4 H.264/AAC (video) always work.`))return;
    btn.disabled=true;$('uff').disabled=true;ms.textContent='Preparing…';$('upb').parentNode.hidden=false;$('upb').style.width='0';
    try{
      const r=await fetch('/api/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:$('ut').value.trim()||nameOf(f),artist:$('ua').value.trim(),kind})});
      const s=await r.json().catch(()=>({}));if(!r.ok)throw new Error(s.error||`Signing failed (${r.status})`);
      ms.textContent='Uploading…';
      const j=await sendUpload(f,s,p=>{$('upb').style.width=p*100+'%';ms.textContent=`Uploading ${Math.round(p*100)}%`});
      if(!j.public_id)throw new Error('Cloudinary did not return the file. Try again.');
      const item={id:'cld:'+j.public_id+'.'+j.format,title:$('ut').value.trim()||nameOf(f),artist:$('ua').value.trim()||undefined,source:'Cloudinary',duration:j.duration};
      lib[kind]=[item,...all(kind).filter(t=>t.id!==item.id)];
      toast(`Uploaded “${item.title}”`);
      kind==='music'?tracks('Music',all('music')):grid(kind,kind==='movie'?'Movies':'Videos',all(kind));
      load(true).catch(()=>{});
    }catch(err){ms.textContent=err.message;btn.disabled=false;$('uff').disabled=false;toast(err.message)}}
}

// ---- /w: open a site full screen inside the app (a plain embedded frame; the site is loaded directly by your browser)
let webEl=null;
function parseSite(q){
  q=q.trim();if(!q||/\s/.test(q))return null;
  try{const u=new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(q)?q:'https://'+q);
    if(!['https:','http:'].includes(u.protocol)||!u.hostname.includes('.'))return null;
    u.protocol='https:';return u}catch{return null}
}
function closeWeb(fromPop){
  if(!webEl)return;const el=webEl;webEl=null;
  document.removeEventListener('keydown',el._k);clearTimeout(el._t);
  el.classList.remove('on');setTimeout(()=>el.remove(),260);
  if(!fromPop&&history.state?.w)history.back();
}
function openWeb(q){
  const u=parseSite(q);if(!u)return toast('Usage: /w example.com');
  if(webEl){ // already open: swap the site in place instead of tearing down and re-animating
    const el=webEl;clearTimeout(el._t);el.classList.remove('loaded','hint');el.setAttribute('aria-label',u.hostname);
    el.querySelector('iframe').src=u.href;el.querySelector('a').href=u.href;
    el._t=setTimeout(()=>el.classList.add('hint'),3500);
    return;
  }
  const el=document.createElement('div');el.id='web';el.setAttribute('role','dialog');el.setAttribute('aria-label',u.hostname);
  el.innerHTML='<div id="wl"><i></i></div><iframe title="" referrerpolicy="no-referrer" allow="fullscreen; autoplay; clipboard-write; encrypted-media; picture-in-picture" allowfullscreen sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-modals"></iframe><button id="wx" aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div id="wh"><span>Blank? Some sites don’t allow being embedded.</span><a target="_blank" rel="noopener noreferrer">Open in new tab</a></div>';
  const fr=el.querySelector('iframe');
  fr.onload=()=>el.classList.add('loaded');
  fr.src=u.href;
  el.querySelector('a').href=u.href;
  el.querySelector('#wx').onclick=()=>closeWeb();
  el._k=e=>{if(e.key==='Escape')closeWeb()};document.addEventListener('keydown',el._k);
  document.body.appendChild(el);webEl=el;
  history.pushState({w:1},'');
  requestAnimationFrame(()=>el.classList.add('on'));
  el._t=setTimeout(()=>el.classList.add('hint'),3500);
}
addEventListener('popstate',()=>{if(webEl)closeWeb(true)});

// ---- command bar
const ctx={show,toast,esc,store};
let sl=[],si=0;const sg=$('sug');
const clear=()=>{sl=[];sg.innerHTML=''};
const draw=()=>{sg.innerHTML=sl.map((c,i)=>`<div class="${i===si?'on':''}" data-n="${esc(c.name)}"><b>/${esc(c.name)}</b><small>${esc(c.description)}</small></div>`).join('')};
const exec=l=>{inp.value='';clear();return run(l,ctx)};
inp.addEventListener('input',()=>{const v=inp.value;sl=v[0]==='/'&&!/\s/.test(v)?suggest(v):[];si=0;draw()});
inp.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!sl.length)return;e.preventDefault();si=(si+(e.key==='ArrowDown'?1:sl.length-1))%sl.length;draw()}
  else if(e.key==='Tab'&&sl.length){e.preventDefault();inp.value='/'+sl[si].name+' ';clear()}
  else if(e.key==='Enter'){e.preventDefault();let v=inp.value.trim();if(!v)return;if(sl.length&&!get(word(v)))v='/'+sl[si].name;exec(v)}
  else if(e.key==='Escape')clear()});
sg.addEventListener('mousedown',e=>{const d=e.target.closest('[data-n]');if(d){e.preventDefault();inp.value='/'+d.dataset.n+' ';clear();inp.focus()}});
$('view').addEventListener('click',e=>{
  const el=e.target.closest('[data-run],[data-fill],[data-id]');if(!el)return;
  if(el.dataset.run)return exec(el.dataset.run);
  if(el.dataset.fill){inp.value=el.dataset.fill;inp.focus();return inp.dispatchEvent(new Event('input'))}
  const{k,id}=el.dataset;
  if(k==='music'){queue=shown.slice();playAt(queue.findIndex(t=>t.id===id))}else openVideo(all(k).find(v=>v.id===id))});
$('view').addEventListener('keydown',e=>e.key==='Enter'&&e.target.click?.());
addEventListener('keydown',e=>{
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
  if($('vp').hidden){if(e.key==='/'){e.preventDefault();inp.focus()}return}
  const seek=d=>V.currentTime=Math.max(0,Math.min(V.duration||0,V.currentTime+d));
  const keys={' ':vToggle,k:vToggle,ArrowLeft:()=>seek(-5),ArrowRight:()=>seek(5),j:()=>seek(-10),l:()=>seek(10),
    ArrowUp:()=>applyVol(Math.min(100,Math.round(V.volume*100)+5)),ArrowDown:()=>applyVol(Math.max(0,Math.round(V.volume*100)-5)),
    f:vFull,m:()=>V.muted=!V.muted,'>':()=>rate(1),'<':()=>rate(-1),Escape:()=>document.fullscreenElement||vClose()};
  if(keys[e.key]){e.preventDefault();keys[e.key]()}});

[
 {name:'music',aliases:['songs','song'],description:'Browse music — /music [search]',run:q=>tracks('Music',match('music',q))},
 {name:'video',aliases:['videos'],description:'Browse videos — /video [search]',run:q=>grid('video','Videos',match('video',q))},
 {name:'movie',aliases:['movies','film'],description:'Browse movies — /movie [search]',run:q=>grid('movie','Movies',match('movie',q))},
 {name:'play',aliases:['resume'],description:'Resume, or play by name — /play [name]',run:q=>q?playName(q):resume()},
 {name:'pause',description:'Pause playback',run:()=>{A.pause();V.pause()}},
 {name:'stop',description:'Stop and close the player',run:stop},
 {name:'next',aliases:['skip'],description:'Next track',run:()=>step(1)},
 {name:'previous',aliases:['prev','back'],description:'Previous track (restarts after 3 seconds)',run:()=>step(-1)},
 {name:'shuffle',description:'Toggle shuffle',run:setShuf},
 {name:'repeat',description:'Cycle repeat: off, all, one',run:setRep},
 {name:'volume',aliases:['vol'],description:'Set volume — /volume 0-100',run:setVol},
 {name:'playlist',aliases:['pl'],description:'Playlists — /playlist [new|add|play] name',run:playlist},
 {name:'w',aliases:['web','webapp'],description:'Open a site full screen — /w example.com',run:q=>openWeb(q)},
 {name:'upload',aliases:['add'],description:'Upload music, video or a movie — /upload [music|video|movie]',run:q=>uploadView(['music','video','movie'].find(k=>k===q.toLowerCase()))},
 {name:'tools',description:'List tools',run:()=>help(1)},
 {name:'help',aliases:['?'],description:'List commands',run:()=>help()},
].forEach(register);
tools.forEach(t=>register({...t,tool:true}));

async function load(fresh){const r=await fetch('/api/library'+(fresh?'?fresh=1':''));if(r.status===401){login();return false}if(!r.ok)throw new Error(r.status);lib=await r.json();if(lib.warn)toast(lib.warn);return true}
$('bp').innerHTML=ico.prev;$('bn').innerHTML=ico.next;$('bt').innerHTML=ico.play;$('vt').innerHTML=ico.play;
document.querySelectorAll('input[type=range]').forEach(fill);
home();
load().catch(()=>toast('Backend unreachable. Use `vercel dev` locally, or deploy to Vercel.'));
