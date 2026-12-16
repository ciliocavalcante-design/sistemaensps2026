// Cloudflare Pages Function. Piloto isolado: nenhuma matrícula real.
const PLAN="pilot-mat6-2027-etapa1";
const MAX_BYTES=400000;
const JSON_HEADERS={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:JSON_HEADERS})}
async function authorized(request,secret){
 if(typeof secret!=="string"||secret.length<32)return false;
 const value=request.headers.get("Authorization")||"";
 if(!value.startsWith("Bearer ")||value.length>1024)return false;
 const enc=new TextEncoder();
 const a=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(value.slice(7))));
 const b=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(secret)));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0
}
function validPayload(p){
 if(!p||typeof p!=="object"||Array.isArray(p)||!Array.isArray(p.rows)||p.rows.length!==30)return false;
 if(!["parcial","bimestral"].every(k=>typeof p[k]==="string"&&p[k].length<=12000))return false;
 const ids=new Set();
 for(const r of p.rows){
  if(!r||typeof r.id!=="string"||!/^2027-\d{2}-\d{2}$/.test(r.id)||r.date!==r.id||r.date<"2027-01-19"||r.date>"2027-04-09"||ids.has(r.id)||![0,1,2].includes(r.n))return false;
  if(!["content","method","classe","casa","notes","time","type"].every(k=>typeof r[k]==="string"&&r[k].length<=12000))return false;
  ids.add(r.id)
 }
 return true
}
async function readBody(request){
 if(!request.body)throw Error("Corpo ausente");
 const reader=request.body.getReader();const chunks=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error("Limite excedido")}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes))
}
export async function onRequest({request,env}){
 if(!["GET","PUT"].includes(request.method))return json({ok:false,error:"METHOD_NOT_ALLOWED"},405);
 if(!env.PLANNING_DB||typeof env.PLANNING_PILOT_TOKEN!=="string"||env.PLANNING_PILOT_TOKEN.length<32)return json({ok:false,error:"SERVER_NOT_CONFIGURED"},503);
 if(!await authorized(request,env.PLANNING_PILOT_TOKEN))return json({ok:false,error:"UNAUTHORIZED"},401);
 const db=env.PLANNING_DB;
 const latest=()=>db.prepare("SELECT version,payload,saved_at FROM planning_pilot_revisions WHERE plan_key=? ORDER BY version DESC LIMIT 1").bind(PLAN).first();
 const byOp=op=>db.prepare("SELECT version,payload,saved_at FROM planning_pilot_revisions WHERE plan_key=? AND operation_id=?").bind(PLAN,op).first();
 try{
  if(request.method==="GET"){const row=await latest();return json({ok:true,version:row?.version||0,savedAt:row?.saved_at||null,plan:row?JSON.parse(row.payload):null})}
  if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return json({ok:false,error:"INVALID_CONTENT_TYPE"},415);
  let body;try{body=await readBody(request)}catch{return json({ok:false,error:"INVALID_BODY"},400)}
  if(!body||!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||body.expectedVersion>=Number.MAX_SAFE_INTEGER||typeof body.operationId!=="string"||!(/^[a-f0-9-]{36}$/i.test(body.operationId))||!validPayload(body.plan))return json({ok:false,error:"INVALID_PLAN"},400);
  const payload=JSON.stringify(body.plan);
  if(new TextEncoder().encode(payload).length>MAX_BYTES-1024)return json({ok:false,error:"PLAN_TOO_LARGE"},413);
  const existing=await byOp(body.operationId);
  if(existing){if(existing.payload!==payload||existing.version!==body.expectedVersion+1)return json({ok:false,error:"OPERATION_MISMATCH"},409);return json({ok:true,version:existing.version,savedAt:existing.saved_at,replayed:true})}
  const stamp=new Date().toISOString();
  // Compare-and-insert atômico: dois clientes com a mesma versão não podem sobrescrever-se.
  await db.prepare("INSERT INTO planning_pilot_revisions(plan_key,version,operation_id,payload,saved_at) SELECT ?,?,?,?,? WHERE COALESCE((SELECT MAX(version) FROM planning_pilot_revisions WHERE plan_key=?),0)=? ON CONFLICT DO NOTHING").bind(PLAN,body.expectedVersion+1,body.operationId,payload,stamp,PLAN,body.expectedVersion).run();
  const committed=await byOp(body.operationId);
  if(committed&&committed.payload===payload&&committed.version===body.expectedVersion+1)return json({ok:true,version:committed.version,savedAt:committed.saved_at});
  const current=await latest();return json({ok:false,error:"VERSION_CONFLICT",currentVersion:current?.version||0},409)
 }catch{return json({ok:false,error:"DATABASE_UNAVAILABLE"},503)}
}
