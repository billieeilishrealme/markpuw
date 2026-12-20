// One-time sign-in (device code flow: no redirect URL needed). Prints MS_REFRESH_TOKEN.
const[,,client,tenant='consumers']=process.argv;
if(!client){console.log('Usage: node scripts/get-refresh-token.mjs <CLIENT_ID> [consumers|organizations|<tenant-id>]');process.exit(1)}
const base=`https://login.microsoftonline.com/${tenant}/oauth2/v2.0`;
const post=(p,b)=>fetch(base+p,{method:'POST',body:new URLSearchParams(b)}).then(r=>r.json());
const d=await post('/devicecode',{client_id:client,scope:'Files.Read offline_access'});
if(!d.device_code){console.error(d);process.exit(1)}
console.log(d.message);
for(;;){
  await new Promise(r=>setTimeout(r,d.interval*1000));
  const t=await post('/token',{client_id:client,grant_type:'urn:ietf:params:oauth:grant-type:device_code',device_code:d.device_code});
  if(t.refresh_token){console.log('\nMS_REFRESH_TOKEN=\n'+t.refresh_token);break}
  if(t.error!=='authorization_pending'&&t.error!=='slow_down'){console.error(t);process.exit(1)}
}
