// Lists audio/video in your Cloudinary account as library.json entries (paste into library.json).
// Usage: CLOUDINARY_CLOUD_NAME=... CLOUDINARY_API_KEY=... CLOUDINARY_API_SECRET=... \
//        node scripts/cloudinary-list.mjs [folder-prefix] [authenticated|upload]
const{CLOUDINARY_CLOUD_NAME:cloud,CLOUDINARY_API_KEY:key,CLOUDINARY_API_SECRET:secret}=process.env;
const[,,prefix='',type='authenticated']=process.argv;
if(!cloud||!key||!secret){console.error('Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.');process.exit(1)}
const auth='Basic '+Buffer.from(`${key}:${secret}`).toString('base64');
const out=[];let next='';
do{
  const q=new URLSearchParams({max_results:'100',prefix});if(next)q.set('next_cursor',next);
  const r=await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/video/${type}?${q}`,{headers:{Authorization:auth}});
  const j=await r.json();
  if(!r.ok){console.error(j.error?.message||r.status);process.exit(1)}
  for(const a of j.resources)out.push({id:a.public_id.replace(/[^\w-]+/g,'-').toLowerCase(),title:a.public_id.split('/').pop().replace(/[_-]+/g,' '),src:`cloudinary:${a.public_id}.${a.format}`});
  next=j.next_cursor||'';
}while(next);
console.log(JSON.stringify(out,null,2));
