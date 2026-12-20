const{find,authed,isOD,isCld,cloudinaryResolve,downloadUrl,probe}=require('./_lib');
// Redirects the browser's media request to the real file. The browser then sends Range requests
// (seeking, progressive playback) straight to the host, so nothing is proxied or fully downloaded here.
module.exports=async(req,res)=>{
  if(!authed(req))return res.status(401).json({error:'Not signed in.'});
  const it=find(req.query.id);if(!it)return res.status(404).json({error:'Unknown media id.'});
  try{
    const url=isCld(it.src)?await cloudinaryResolve(it.src):isOD(it.src)?await downloadUrl(it.src):it.src;
    res.setHeader('Cache-Control','private, no-store');
    if(req.query.check){
      // Diagnostics: report what the host really answers, not a guess.
      if(!isCld(it.src)){const p=await probe(url);
        if(p.status===0)return res.status(502).json({error:'The media host is unreachable from the server'+(p.net?` (${p.net})`:'')+'.'});
        if(!p.ok)return res.status(502).json({error:`The media host answered HTTP ${p.status}. The link may be dead, private or blocked.`});
        if(/^text\//i.test(p.type))return res.status(502).json({error:'The link returns a web page, not a media file. Use a direct file URL.'});
        return res.json({ok:true,type:p.type})}
      return res.json({ok:true})}
    res.redirect(302,url);
  }catch(e){res.status(e.code||500).json({error:e.message})}
};
