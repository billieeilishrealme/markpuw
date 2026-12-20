const{sig,same}=require('./_lib');
module.exports=(req,res)=>{
  const pw=process.env.APP_PASSWORD;
  if(!pw)return res.json({ok:true});
  if(req.method!=='POST')return res.status(405).end();
  if(!same((req.body||{}).password??'',pw))return res.status(401).json({error:'Wrong password'});
  res.setHeader('Set-Cookie',`sid=${sig()}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`);
  res.json({ok:true});
};
