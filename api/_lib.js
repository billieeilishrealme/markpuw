const crypto=require('crypto');
const lib=require('../library.json');
const KINDS=['music','video','movie'];
const fail=(code,msg)=>Object.assign(new Error(msg),{code});
const OD=/(^|\.)(1drv\.ms|onedrive\.live\.com|onedrive\.com|sharepoint\.com)$/i;
const isOD=u=>{try{return OD.test(new URL(u).hostname)}catch{return false}};
const find=id=>KINDS.flatMap(k=>lib[k]||[]).find(i=>i.id===id);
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
module.exports={lib,KINDS,find,isOD,authed,sig,same,enc,downloadUrl};
