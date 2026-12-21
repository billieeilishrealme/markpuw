// Safe arithmetic parser (no eval).
function calc(s){let i=0;const t=s.replace(/\s/g,'');
  const num=()=>{const m=/^\d*\.?\d+/.exec(t.slice(i));if(!m)throw 0;i+=m[0].length;return+m[0]};
  const atom=()=>{if(t[i]==='('){i++;const v=add();if(t[i++]!==')')throw 0;return v}if(t[i]==='-'){i++;return-atom()}return num()};
  const mul=()=>{let v=atom();while('*/'.includes(t[i]||'x'))v=t[i++]==='*'?v*atom():v/atom();return v};
  const add=()=>{let v=mul();while('+-'.includes(t[i]||'x'))v=t[i++]==='+'?v+mul():v-mul();return v};
  try{const v=add();if(i<t.length||!isFinite(v))throw 0;return String(+v.toFixed(10))}catch{return'Invalid expression'}}
export default{name:'calc',aliases:['calculator'],description:'Calculate — /calc 2*(3+4)',
  run(a,ctx){ctx.show(`<div class="card"><small>${ctx.esc(a)}</small><h2>${ctx.esc(calc(a))}</h2></div>`)}};
