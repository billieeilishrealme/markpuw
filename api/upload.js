const crypto=require('crypto');
const{authed,cloudEnv,TAG}=require('./_lib');
// Signs a direct browser-to-Cloudinary upload. The file never passes through Vercel (4.5 MB body limit),
// and the API secret never leaves the server: the browser only gets a signature for these exact parameters.
const FOLDER={music:'music',video:'videos',movie:'movies'};
const ctx=s=>String(s||'').replace(/[\r\n]+/g,' ').trim().slice(0,120).replace(/[\\=|]/g,m=>'\\'+m);
module.exports=(req,res)=>{
  if(req.method!=='POST')return res.status(405).json({error:'POST only.'});
  if(!authed(req))return res.status(401).json({error:'Not signed in.'});
  if(!process.env.APP_PASSWORD)return res.status(403).json({error:'Uploads need APP_PASSWORD set in Vercel. Without it anyone with the URL could upload to your Cloudinary account.'});
  const{cloud,key,secret,type}=cloudEnv();
  const miss=[!cloud&&'CLOUDINARY_CLOUD_NAME',!key&&'CLOUDINARY_API_KEY',!secret&&'CLOUDINARY_API_SECRET'].filter(Boolean);
  if(miss.length)return res.status(501).json({error:'Uploading is not configured: set '+miss.join(', ')+' in Vercel, then redeploy (see README).'});
  const b=req.body||{},kind=FOLDER[b.kind]?b.kind:'music';
  const slug=String(b.title||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||kind;
  const params={
    context:`title=${ctx(b.title)||slug}|artist=${ctx(b.artist)}|kind=${kind}`,
    public_id:`${FOLDER[kind]}/${slug}-${crypto.randomBytes(3).toString('hex')}`,
    tags:TAG,timestamp:String(Math.floor(Date.now()/1000)),type
  };
  const str=Object.keys(params).sort().map(k=>`${k}=${params[k]}`).join('&');
  const signature=crypto.createHash(process.env.CLOUDINARY_SIG_ALGO==='sha256'?'sha256':'sha1').update(str+String(secret).trim()).digest('hex');
  res.setHeader('Cache-Control','private, no-store');
  res.json({url:`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/video/upload`,fields:{...params,api_key:key,signature}});
};
