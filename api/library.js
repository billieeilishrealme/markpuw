const{lib,KINDS,label,authed,uploaded}=require('./_lib');
// Catalog for the UI: library.json plus files added with /upload. Source URLs are never included; the browser only learns opaque ids.
module.exports=async(req,res)=>{
  if(!authed(req))return res.status(401).json({error:'locked'});
  const extra={music:[],video:[],movie:[]};let warn;
  try{for(const{k,item}of await uploaded(!!req.query.fresh))extra[k].push(item)}catch(e){warn=e.message}
  const have=new Set(KINDS.flatMap(k=>lib[k]||[]).map(i=>i.src)),out={};
  for(const k of KINDS)out[k]=[...(lib[k]||[]),...extra[k].filter(i=>!have.has(i.src))].map(({id,title,artist,cover,duration,src})=>({id,title,artist,cover,duration,source:label(src)}));
  if(warn)out.warn=warn;
  res.setHeader('Cache-Control','private, no-store');res.json(out);
};
