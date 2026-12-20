const{lib,KINDS,isOD,authed}=require('./_lib');
// Catalog for the UI. Source URLs are never included; the browser only learns opaque ids.
module.exports=(req,res)=>{
  if(!authed(req))return res.status(401).json({error:'locked'});
  const out={};
  for(const k of KINDS)out[k]=(lib[k]||[]).map(({id,title,artist,cover,duration,src})=>({id,title,artist,cover,duration,source:isOD(src)?'OneDrive':new URL(src).hostname}));
  res.setHeader('Cache-Control','private, no-store');res.json(out);
};
