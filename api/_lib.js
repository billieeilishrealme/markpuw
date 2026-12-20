const crypto=require('crypto');
const lib=require('../library.json');
const KINDS=['music','video','movie'];
const fail=(code,msg)=>Object.assign(new Error(msg),{code});
const OD=/(^|\.)(1drv\.ms|onedrive\.live\.com|onedrive\.com|sharepoint\.com)$/i;
const isOD=u=>{try{return OD.test(new URL(u).hostname)}catch{return false}};
const isCld=u=>/^cloudinary:/i.test(String(u));
const label=u=>isOD(u)?'OneDrive':isCld(u)?'Cloudinary':new URL(u).hostname.replace(/^www\./,'');
// Ids starting "cld:" are files uploaded through /upload: "cld:<public_id>.<ext>". They are not in library.json.
const find=id=>KINDS.flatMap(k=>lib[k]||[]).find(i=>i.id===id)||(/^cld:[^.].*\.\w+$/.test(String(id))?{id,src:'cloudinary:'+String(id).slice(4)}:null);
const h=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const same=(a,b)=>crypto.timingSafeEqual(Buffer.from(h(a)),Buffer.from(h(b)));
const sig=()=>crypto.createHmac('sha256',process.env.APP_PASSWORD||'').update('session-v1').digest('hex');
const authed=req=>{if(!process.env.APP_PASSWORD)return true;const m=/(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie||'');return !!m&&same(m[1],sig())};
const enc=u=>'u!'+Buffer.from(u).toString('base64').replace(/=+$/,'').replace(/\//g,'_').replace(/\+/g,'-');

let tok={v:'',exp:0};const cache=new Map();
async function token(){
  if(tok.v&&tok.exp>Date.now())return tok.v;
  const{MS_CLIENT_ID:c,MS_REFRESH_TOKEN:r,MS_TENANT:t='consumers'}=process.env;
  if(!c||!r)throw fail(501,'OneDrive is not configured: set MS_CLIENT_ID and MS_REFRESH_TOKEN (see README).');
  const res=await fetch(`https://login.microsoftonline.com/${t}/oauth2/v2.0/token`,{method:'POST',body:new URLSearchParams({client_id:c,grant_type:'refresh_token',refresh_token:r,scope:'Files.Read offline_access'})});
  const j=await res.json().catch(()=>({}));
  if(!res.ok)throw fail(502,'Microsoft sign-in failed ('+String(j.error_description||j.error||res.status).split('\r')[0]+'). The refresh token may have expired: rerun scripts/get-refresh-token.mjs.');
  tok={v:j.access_token,exp:Date.now()+(j.expires_in-120)*1000};return tok.v;
}
// Resolve a OneDrive sharing link to a short-lived, pre-authenticated download URL via Microsoft Graph.
async function downloadUrl(src){
  const hit=cache.get(src);if(hit&&hit.exp>Date.now())return hit.url;
  const r=await fetch(`https://graph.microsoft.com/v1.0/shares/${enc(src)}/driveItem`,{headers:{Authorization:'Bearer '+await token()}});
  if(!r.ok){const s=r.status;throw fail(s===404?404:s===401||s===403?403:502,
    s===404?'OneDrive item not found: the link was deleted, revoked or expired.':
    s===401||s===403?`The signed-in Microsoft account cannot open this link (Graph ${s}).`:`Microsoft Graph error ${s}.`)}
  const url=(await r.json())['@microsoft.graph.downloadUrl'];
  if(!url)throw fail(422,'This link is not a single file (folder or unsupported item), so it has no download URL.');
  cache.set(src,{url,exp:Date.now()+10*60e3});return url;
}

// Cloudinary: library.json holds "cloudinary:folder/name.mp4" (public_id + format). The browser never sees that.
// Audio and video are both the "video" resource type in Cloudinary. By default files are delivery type
// "authenticated", so a URL only works with a signature made here from CLOUDINARY_API_SECRET.
const seg=p=>p.split('/').map(encodeURIComponent).join('/');
function cloudinaryUrl(src,algoOverride){
  const{CLOUDINARY_CLOUD_NAME:cloud,CLOUDINARY_API_SECRET:secret,CLOUDINARY_DELIVERY:type='authenticated',CLOUDINARY_SIG_ALGO:envAlgo='sha1'}=process.env;
  const algo=algoOverride||envAlgo;
  if(!cloud)throw fail(501,'Cloudinary is not configured: set CLOUDINARY_CLOUD_NAME (and CLOUDINARY_API_SECRET) in Vercel, see README.');
  const ref=String(src).replace(/^cloudinary:/i,'').replace(/^\/+/,'');
  if(!ref||ref.includes('..'))throw fail(422,'Invalid Cloudinary reference. Use cloudinary:folder/file.mp4');
  const base=`https://res.cloudinary.com/${encodeURIComponent(cloud)}/video/${type}`;
  if(type==='upload')return `${base}/${seg(ref)}`;
  if(!secret)throw fail(501,'Cloudinary signing needs CLOUDINARY_API_SECRET.');
  const path=seg(ref);
  const s=crypto.createHash(algo==='sha256'?'sha256':'sha1').update(path+String(secret).trim()).digest('base64').replace(/\+/g,'-').replace(/\//g,'_').slice(0,8);
  return `${base}/s--${s}--/${path}`;
}
// Ask the host what it really answers for this URL (one byte), so errors are specific instead of guessed.
async function probe(url){
  try{
    const r=await fetch(url,{headers:{Range:'bytes=0-0'},redirect:'follow',signal:AbortSignal.timeout(8000)});
    try{await r.body?.cancel()}catch{}
    return{status:r.status,ok:r.ok,type:r.headers.get('content-type')||'',cld:r.headers.get('x-cld-error')||''};
  }catch(e){return{status:0,ok:false,type:'',cld:'',net:String(e.message||e)}}
}
const pcache=new Map();
// Cloudinary: try the configured signature algorithm, then the other one, and keep whichever works.
async function cloudinaryResolve(src){
  const hit=pcache.get(src);if(hit&&hit.exp>Date.now())return hit.url;
  const first=process.env.CLOUDINARY_SIG_ALGO==='sha256'?'sha256':'sha1';
  const order=process.env.CLOUDINARY_DELIVERY==='upload'?[first]:[first,first==='sha1'?'sha256':'sha1'];
  let last,firstUrl;
  for(const a of order){
    const url=cloudinaryUrl(src,a);firstUrl=firstUrl||url;
    const p=await probe(url);
    if(p.ok&&!/^(text|application\/json)/i.test(p.type)){pcache.set(src,{url,exp:Date.now()+10*60e3});return url}
    last=p;if(p.status===0)break;
  }
  if(last.status===0)return firstUrl; // could not probe from here; let the browser try
  const s=last.status,d=last.cld?` Cloudinary says: ${last.cld}`:'';
  throw fail(502,s===404?`Cloudinary cannot find that file (404).${d} Check the public ID and extension in library.json, and that it was uploaded with access mode "Authenticated" (otherwise set CLOUDINARY_DELIVERY=upload).`
    :s===401||s===403?`Cloudinary refused the request (${s}).${d} Check CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_SECRET (no extra spaces) and CLOUDINARY_SIG_ALGO.`
    :last.ok?`Cloudinary returned a web page instead of media.${d}`:`Cloudinary error ${s}.${d}`);
}
// Files added with /upload live in Cloudinary (tagged), so the catalog survives redeploys. Needs CLOUDINARY_API_KEY.
const TAG='command-app';let uc={v:null,exp:0};
const cloudEnv=()=>{const{CLOUDINARY_CLOUD_NAME:cloud,CLOUDINARY_API_KEY:key,CLOUDINARY_API_SECRET:secret,CLOUDINARY_DELIVERY:type='authenticated'}=process.env;return{cloud,key,secret,type}};
async function uploaded(fresh){
  const{cloud,key,secret,type}=cloudEnv();if(!cloud||!key||!secret)return[];
  if(!fresh&&uc.v&&uc.exp>Date.now())return uc.v;
  const r=await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/resources/video/tags/${TAG}?max_results=500&context=true`,{headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64')},signal:AbortSignal.timeout(8000)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(`Could not list uploads from Cloudinary (${r.status}${j.error?.message?': '+j.error.message:''}). Check CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.`);
  const out=(j.resources||[]).filter(x=>x.type===type).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).map(x=>{
    const c=x.context?.custom||{},ref=x.public_id+'.'+x.format;
    return{k:KINDS.includes(c.kind)?c.kind:'music',item:{id:'cld:'+ref,title:c.title||x.public_id.split('/').pop(),artist:c.artist,src:'cloudinary:'+ref,duration:x.duration}}});
  uc={v:out,exp:Date.now()+30e3};return out;
}
module.exports={lib,TAG,cloudEnv,uploaded,probe,cloudinaryResolve,KINDS,find,isOD,isCld,label,cloudinaryUrl,authed,sig,same,enc,downloadUrl};
