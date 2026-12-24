// How many rounds a thread needs to settle, against three bounds, with a kit that keeps its obligations; then how deep a
// payload may nest, and a value stated under the key `__proto__`. Measures, and changes nothing. What it found is in
// docs/project/settling-and-limits.md. Run with Node 24: node scripts/settling.mjs
import { readFileSync } from 'node:fs';
const root=new URL('../',import.meta.url).href;
const c=await import(root+'packages/consequitur/src/index.ts');
const {BASE_KIT}=await import(root+'packages/consequitur-base-kit/src/index.ts');
const NOW='2026-12-24T10:00:00.000Z', by='user::a';
const rec=['set','join','leave'].map(gist=>({gist,writers:['system'],rules:[]}));
// G goals, each waiting for the record of the count the one before wrote; P keys, each left by the policy while the key before is 0
async function chain(G,P){
  const keys=[...Array(P+1).keys()].map(i=>`s${i}`);
  const states=[...keys.map(k=>({rule:'value',key:k,from:'s'})),{rule:'value',key:'c',from:'n'}];
  const {schema,problems}=c.readSchema({opening:'open',authority:'system::x',sets:[],records:{value:'set',join:'join',leave:'leave'},gists:[...rec,
    {gist:'open',writers:['user'],rules:states},{gist:'go',writers:['user'],rules:[]},{gist:'plan',writers:['user'],rules:[{rule:'goal'}]},{gist:'step',writers:['goal'],rules:states}]},BASE_KIT);
  if(problems.length) throw new Error(problems.join(' '));
  const pol=c.readPolicy([...keys.slice(1),...(P?['c']:[])].map((k,i)=>({leave:{kind:'value',key:k},while:{values:{[k==='c'?keys.at(-1):keys[i]]:0}}})),schema);
  if(pol.problems.length) throw new Error(pol.problems.join(' '));
  let state=c.emptyState(schema);
  const send=async(gist,payload)=>{const o=await c.post(state,{gist,writer:by,payload},schema,NOW,{policy:pol.policy}); if(o.refusal) throw new Error(o.refusal.detail); state=o.state; return o;};
  await send('open',{s:0,n:0});
  for(let i=1;i<=G;i++) await send('plan',{name:`g${i}`,when:i===1?{line:{gist:'go'}}:{line:{gist:'set',payload:{key:'c',value:i-1}}},then:'step',with:{s:i%2,n:i}});
  // the go line alone, then settle by hand until nothing is answered, counting rounds
  const go=await c.stamp({gist:'go',writer:by,payload:{}},state.lines,NOW,{schema}); state={...state,lines:[...state.lines,go]};
  let rounds=0,calls=0,first;
  for(;;){const o=await c.settle(state,schema,NOW,pol.policy); state=o.state; rounds+=o.rounds.length; first??=o.rounds.length; calls++; if(o.rounds.length===0||calls>500) break;}
  const fired=c.consequitur(state.lines,state.handles,schema).goals.filter(g=>g.outcome).length;
  const E=pol.policy.length;
  return {goals:G,entries:E,rounds,fired,'bound now':G+2,'proposed 2G+P+2':2*G+E+2,'(G+1)(P+1)+G':(G+1)*(E+1)+G};
}
const out=[];
for(const [g,p] of [[1,0],[2,0],[3,0],[6,0],[1,3],[2,3],[4,3],[6,3],[6,6]]) out.push(await chain(g,p));
console.table(out);

// how deep a goal's condition and a comment may nest, and a key every object inherits
const j=n=>JSON.parse(readFileSync(new URL('cases/'+n,root),'utf8'));
const raw=j('warehouse-arrival/schema.json'); raw.laws=[]; const {schema}=c.readSchema(raw,BASE_KIT);
const open=(await c.post(c.emptyState(schema),{gist:'open',writer:'user::ana',payload:{name:'W',team:['ana']}},schema,NOW)).state;
const nest=(n,wrap,v)=>{for(let i=0;i<n;i++) v=wrap(v); return v;};
for(const [what,make] of [['goal of nested not',n=>({gist:'set_goal',writer:'user::ana',payload:{name:'g',when:nest(n,x=>({not:x}),{line:{gist:'memo'}}),then:'notice'}})],['comment of nested lists',n=>({gist:'comment',writer:'user::ana',payload:{text:nest(n,x=>[x],'a')}})]]) for(const n of [100,1000,3000,10000]){let r;try{const o=await c.post(open,make(n),schema,NOW);r=o.refusal?.code??'taken';}catch(e){r='throws '+e.name;}console.log(what,n,r);}
let s=open; const counts=[];
for(const payload of [JSON.parse('{"key":"__proto__","value":1}')]) {const o=await c.post(s,{gist:'fill',writer:'user::ana',payload},schema,NOW); s=o.state; counts.push([o.refusal?.code??'taken',o.added.length,o.reading.settled]);}
for(let i=0;i<2;i++){const o=await c.post(s,{gist:'comment',writer:'user::ana',payload:{text:'x'}},schema,NOW); s=o.state; counts.push([o.refusal?.code??'taken',o.added.length,o.reading.settled]);}
console.log('__proto__ fill, then two comments [answer, lines added, settled]',JSON.stringify(counts));
