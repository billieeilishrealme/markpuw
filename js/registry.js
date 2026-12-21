// Central command registry. A command is {name, aliases?, description, run(args, ctx)}.
// Only registered commands run; input is never evaluated as code.
const cmds=new Map(),alias=new Map();
export const register=c=>{cmds.set(c.name,c);(c.aliases||[]).forEach(a=>alias.set(a,c.name))};
export const get=n=>cmds.get(alias.get(n)||n);
export const list=()=>[...cmds.values()];
export const word=s=>s.slice(1).split(/\s/)[0].toLowerCase();
export const suggest=s=>{const n=word(s);return list().filter(c=>[c.name,...(c.aliases||[])].some(x=>x.startsWith(n)))};
export async function run(line,ctx){
  const m=/^\/(\S+)\s*([\s\S]*)$/.exec(line.trim());
  if(!m)return ctx.toast('Commands start with “/”. Try /help');
  const c=get(m[1].toLowerCase());
  if(!c)return ctx.toast(`Unknown command “/${m[1]}”. Try /help`);
  try{await c.run(m[2].trim(),ctx)}catch(e){ctx.toast(`/${c.name} failed: ${e.message}`)}
}
