const{find,authed,isOD,isCld,cloudinaryUrl,downloadUrl}=require('./_lib');
// Redirects the browser's media request to the real file. The browser then sends Range requests
// (seeking, progressive playback) straight to the host, so nothing is proxied or fully downloaded here.
module.exports=async(req,res)=>{
  if(!authed(req))return res.status(401).json({error:'Not signed in.'});
  const it=find(req.query.id);if(!it)return res.status(404).json({error:'Unknown media id.'});
  try{
    const url=isCld(it.src)?cloudinaryUrl(it.src):isOD(it.src)?await downloadUrl(it.src):it.src;
    res.setHeader('Cache-Control','private, no-store');
    if(req.query.check)return res.json({ok:true});
    res.redirect(302,url);
  }catch(e){res.status(e.code||500).json({error:e.message})}
};
