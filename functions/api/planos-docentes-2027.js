// ENSPS: private assignments, catalog and immutable revisions.
const H={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:H});
const now=()=>Math.floor(Date.now()/1000);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const cookie=(r,n)=>(r.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(n+"="))?.slice(n.length+1)||"";
const validToken=s=>/^[a-f0-9]{64}$/.test(s);
const schema=[
"CREATE TABLE IF NOT EXISTS planning_assignments_2027 (id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES planning_teachers_2027(id), grade TEXT NOT NULL, subject TEXT NOT NULL, slots TEXT NOT NULL CHECK(json_valid(slots)), catalog TEXT NOT NULL CHECK(json_valid(catalog)), UNIQUE(teacher_id,grade,subject))",
"CREATE TABLE IF NOT EXISTS planning_docent_revisions_2027 (assignment_id TEXT NOT NULL REFERENCES planning_assignments_2027(id), stage INTEGER NOT NULL CHECK(stage BETWEEN 1 AND 4), version INTEGER NOT NULL CHECK(version>0), operation_id TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), saved_at TEXT NOT NULL, PRIMARY KEY(assignment_id,stage,version), UNIQUE(assignment_id,stage,operation_id))"
];
const stages=[["2027-01-19","2027-04-09"],["2027-04-12","2027-06-23"],["2027-07-26","2027-10-05"],["2027-10-06","2027-11-25"]];
const str=(s,n)=>typeof s==="string"&&s.length<=n;
const validId=s=>typeof s==="string"&&/^[a-f0-9-]{36}$/.test(s);
const time=s=>typeof s==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
const grade=s=>["6º EF","7º EF","8º EF","9º EF","1º EM","2º EM","3º EM"].includes(s);
const validSlots=s=>Array.isArray(s)&&s.length>0&&s.length<=20&&s.every(x=>x&&Number.isInteger(x.day)&&x.day>=1&&x.day<=5&&time(x.start)&&time(x.end)&&x.start<x.end&&Number.isInteger(x.periods)&&x.periods>=1&&x.periods<=4);
const validCatalog=a=>Array.isArray(a)&&a.length<=200&&a.every(x=>x&&str(x.title,1200)&&str(x.book,100)&&str(x.pages,100)&&str(x.activities,1500)&&str(x.notes,1000)&&Number.isInteger(x.stage)&&x.stage>=1&&x.stage<=4);
async function admin(db,r){const t=cookie(r,"__Host-ensps-plan2027-admin");if(!validToken(t))return false;return !!await db.prepare("SELECT token_hash FROM planning_admin_sessions_2027 WHERE token_hash=? AND expires_at>?").bind(await hash(t),now()).first()}
async function teacher(db,r){const t=cookie(r,"__Host-ensps-plan2027");if(!validToken(t))return null;return db.prepare("SELECT t.id,t.display_name FROM planning_access_2027 a JOIN planning_teachers_2027 t ON t.id=a.teacher_id WHERE a.token_hash=? AND a.kind='session' AND a.expires_at>? AND t.active=1").bind(await hash(t),now()).first()}
async function body(r){if(!r.headers.get("Content-Type")?.startsWith("application/json"))throw Error("Formato inválido");const rd=r.body?.getReader();if(!rd)throw Error("Corpo vazio");let length=0;const chunks=[];try{while(true){const x=await rd.read();if(x.done)break;length+=x.value.length;if(length>1800000){await rd.cancel();throw Error("Arquivo muito grande")}chunks.push(x.value)}}finally{rd.releaseLock()}const buf=new Uint8Array(length);let n=0;for(const x of chunks){buf.set(x,n);n+=x.length}const v=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buf));if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Inválido");return v}
function validPlan(p,stage,slots){if(!p||!Array.isArray(p.rows)||p.rows.length>160||!str(p.partial,5000)||!str(p.final,5000)||(p.annualCatalogOverride!==undefined&&(!validCatalog(p.annualCatalogOverride)||p.annualCatalogOverride.some(c=>c.stage!==stage))))return false;const [from,to]=stages[stage-1];const seen=new Set();return p.rows.every(r=>{if(!r||!str(r.date,10)||! /^\d{4}-\d{2}-\d{2}$/.test(r.date)||r.date<from||r.date>to||!str(r.start,5)||!str(r.end,5)||!Number.isInteger(r.periods))return false;const d=new Date(r.date+"T12:00:00Z");if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==r.date||!slots.some(s=>s.day===d.getUTCDay()&&s.start===r.start&&s.end===r.end&&s.periods===r.periods))return false;const k=r.date+" "+r.start;if(seen.has(k))return false;seen.add(k);return ["content","method","classwork","homework","notes"].every(f=>str(r[f],4000))&&(r.bncc===undefined||str(r.bncc,3000))&&(r.competencies===undefined||str(r.competencies,3000))&&["prevista","realizada","revisao","falta","cancelada","parcial","avaliacao","substituicao"].includes(r.status)})}
async function latest(db,id,stage){return db.prepare("SELECT version,payload,saved_at FROM planning_docent_revisions_2027 WHERE assignment_id=? AND stage=? ORDER BY version DESC LIMIT 1").bind(id,stage).first()}
export async function onRequest({request,env}){
const db=env.PLANNING_DB;if(!db)return reply({ok:false,error:"Banco indisponível."},503);
if(request.method!=="POST")return reply({ok:false,error:"Método não permitido."},405);
if(request.headers.get("Origin")!==new URL(request.url).origin)return reply({ok:false,error:"Origem não autorizada."},403);
let b;try{b=await body(request)}catch{return reply({ok:false,error:"Solicitação inválida ou arquivo muito grande."},400)}
try{
const isAdmin=await admin(db,request),t=await teacher(db,request);
if(b.action==="agendaDay"||b.action==="schedule2027"){
 if(!isAdmin)return reply({ok:false,error:"Sessão da coordenação necessária."},401);
 const isDay=b.action==="agendaDay";
 const stage=isDay?stages.findIndex(([from,to])=>typeof b.date==="string"&&/^2027-\d{2}-\d{2}$/.test(b.date)&&b.date>=from&&b.date<=to)+1:0;
 if(isDay&&!stage)return reply({ok:false,error:"Data fora das etapas letivas de 2027."},400);
 const day=isDay?new Date(b.date+"T12:00:00Z").getUTCDay():0;
 const rows=await db.prepare("SELECT a.id,a.grade,a.subject,a.slots,a.catalog,t.display_name FROM planning_assignments_2027 a JOIN planning_teachers_2027 t ON t.id=a.teacher_id ORDER BY a.grade,a.subject").all();
 const assignments=(rows.results||[]).map(a=>({id:a.id,grade:a.grade,subject:a.subject,teacherName:a.display_name,slots:JSON.parse(a.slots),...(isDay?{annualCatalog:JSON.parse(a.catalog)}:{})}));
 if(!isDay)return reply({ok:true,assignments});
 const eligible=assignments.filter(a=>a.slots.some(s=>s.day===day));
 const revisions=await db.prepare("SELECT r.assignment_id,r.stage,r.version,CASE WHEN r.stage=? THEN r.payload ELSE NULL END AS payload,json_extract(r.payload,'$.annualCatalogOverride') AS catalog_override FROM planning_docent_revisions_2027 r WHERE r.version=(SELECT MAX(s.version) FROM planning_docent_revisions_2027 s WHERE s.assignment_id=r.assignment_id AND s.stage=r.stage)").bind(stage).all();
 const byId=new Map();
 for(const r of revisions.results||[]){if(!byId.has(r.assignment_id))byId.set(r.assignment_id,[]);byId.get(r.assignment_id).push(r)}
 return reply({ok:true,stage,assignments:eligible.map(a=>{const rs=byId.get(a.id)||[],v=rs.find(r=>r.stage===stage),p=v?.payload?JSON.parse(v.payload):null;return {...a,catalog:a.annualCatalog.filter(c=>c.stage===stage),stageOverrides:Object.fromEntries(rs.filter(r=>r.catalog_override).map(r=>[r.stage,JSON.parse(r.catalog_override)])),version:v?.version||0,plan:p?{rows:p.rows.filter(r=>r.date===b.date)}:null}})});
}
if(b.action==="setup"||b.action==="import"||b.action==="overview"){
 if(!isAdmin)return reply({ok:false,error:"Sessão da coordenação necessária."},401);
 if(b.action==="setup"){await db.batch(schema.map(s=>db.prepare(s)));return reply({ok:true})}
 if(b.action==="overview"){const r=await db.prepare("SELECT a.id,t.display_name,a.grade,a.subject,a.slots,(SELECT COUNT(DISTINCT stage) FROM planning_docent_revisions_2027 r WHERE r.assignment_id=a.id) AS saved_stages, (SELECT COALESCE(MAX(version),0) FROM planning_docent_revisions_2027 r WHERE r.assignment_id=a.id AND r.stage=1) AS stage_1, (SELECT COALESCE(MAX(version),0) FROM planning_docent_revisions_2027 r WHERE r.assignment_id=a.id AND r.stage=2) AS stage_2, (SELECT COALESCE(MAX(version),0) FROM planning_docent_revisions_2027 r WHERE r.assignment_id=a.id AND r.stage=3) AS stage_3, (SELECT COALESCE(MAX(version),0) FROM planning_docent_revisions_2027 r WHERE r.assignment_id=a.id AND r.stage=4) AS stage_4 FROM planning_assignments_2027 a JOIN planning_teachers_2027 t ON t.id=a.teacher_id ORDER BY t.display_name,a.grade,a.subject").all();return reply({ok:true,assignments:r.results||[]})}
 const teachers=b.teachers,links=b.assignments;
 if(!Array.isArray(teachers)||teachers.length>50||!Array.isArray(links)||links.length>150)return reply({ok:false,error:"Pacote inválido."},400);
 const map=new Map();for(const item of teachers){if(!item||!str(item.login,30)||! /^(?:[0-9]{6}|PROV-[A-Z0-9-]{3,24})$/.test(item.login)||!str(item.name,100)||!item.name.trim()||map.has(item.login))return reply({ok:false,error:"Cadastro inválido."},400);map.set(item.login,item)}
 const seen=new Set();for(const x of links){if(!x||!map.has(x.login)||!grade(x.grade)||!str(x.subject,100)||!x.subject.trim()||!validSlots(x.slots)||!validCatalog(x.catalog))return reply({ok:false,error:"Vínculo ou catálogo inválido."},400);const k=[x.login,x.grade,x.subject].join("|");if(seen.has(k))return reply({ok:false,error:"Vínculo duplicado."},400);seen.add(k)}
 await db.batch([...map.values()].map(x=>db.prepare("INSERT INTO planning_teachers_2027(id,login,display_name,provisional,active,created_at) VALUES(?,?,?,?,1,?) ON CONFLICT(login) DO NOTHING").bind(crypto.randomUUID(),x.login,x.name,x.login.startsWith("PROV-")?1:0,now())));
 // Preserve previously imported assignments and revisions. Explicit updates are a separate workflow.
 for(let i=0;i<links.length;i+=25)await db.batch(links.slice(i,i+25).map(x=>db.prepare("INSERT INTO planning_assignments_2027(id,teacher_id,grade,subject,slots,catalog) SELECT ?,id,?,?,?,? FROM planning_teachers_2027 WHERE login=? ON CONFLICT(teacher_id,grade,subject) DO NOTHING").bind(crypto.randomUUID(),x.grade,x.subject,JSON.stringify(x.slots),JSON.stringify(x.catalog),x.login)));
 return reply({ok:true,teachers:map.size,assignments:links.length})
}
if(!t&&!isAdmin)return reply({ok:false,error:"Acesso autorizado necessário."},401);
if(b.action==="list"){
 if(!t)return reply({ok:false,error:"Entre como professor."},403);
 const r=await db.prepare("SELECT id,grade,subject,slots FROM planning_assignments_2027 WHERE teacher_id=? ORDER BY grade,subject").bind(t.id).all();
 return reply({ok:true,teacher:t.display_name,assignments:(r.results||[]).map(x=>({...x,slots:JSON.parse(x.slots)}))})
}
if(!validId(b.id)||!Number.isInteger(b.stage)||b.stage<1||b.stage>4)return reply({ok:false,error:"Planejamento inválido."},400);
const a=await db.prepare("SELECT a.id,a.teacher_id,a.grade,a.subject,a.slots,a.catalog,t.display_name FROM planning_assignments_2027 a JOIN planning_teachers_2027 t ON t.id=a.teacher_id WHERE a.id=?").bind(b.id).first();
if(!a||(!isAdmin&&a.teacher_id!==t?.id))return reply({ok:false,error:"Planejamento não localizado."},404);
const slots=JSON.parse(a.slots);
if(b.action==="load"||b.action==="annual"){
 const all=JSON.parse(a.catalog);
 const revisions=await db.batch(stages.map((_,i)=>db.prepare("SELECT version,payload,saved_at FROM planning_docent_revisions_2027 WHERE assignment_id=? AND stage=? ORDER BY version DESC LIMIT 1").bind(a.id,i+1)));
 const views=revisions.map((res,i)=>{const r=res.results?.[0];return {stage:i+1,version:r?.version||0,plan:r?JSON.parse(r.payload):null,savedAt:r?.saved_at||null}});
 const stageOverrides=Object.fromEntries(views.filter(v=>Array.isArray(v.plan?.annualCatalogOverride)).map(v=>[v.stage,v.plan.annualCatalogOverride]));
 const assignment={id:a.id,grade:a.grade,subject:a.subject,teacherName:a.display_name,slots,catalog:all.filter(x=>x.stage===b.stage),annualCatalog:all,stageOverrides};
 if(b.action==="annual")return reply({ok:true,assignment,stages:views});
 const v=views[b.stage-1];return reply({ok:true,assignment,version:v.version,plan:v.plan,savedAt:v.savedAt})
}
if(b.action==="annualMove"){
 if(!t||a.teacher_id!==t.id)return reply({ok:false,error:"Somente o professor vinculado pode remanejar."},403);
 const changes=b.changes;
 if(!validId(b.operationId)||!Array.isArray(changes)||changes.length!==2||new Set(changes.map(x=>x?.stage)).size!==2||changes.some(x=>!x||!Number.isInteger(x.stage)||x.stage<1||x.stage>4||!Number.isInteger(x.expectedVersion)||x.expectedVersion<0||!validPlan(x.plan,x.stage,slots)||!Array.isArray(x.plan.annualCatalogOverride)))return reply({ok:false,error:"Remanejamento inválido."},400);
 const packed=changes.map(x=>({...x,payload:JSON.stringify(x.plan)}));
 if(packed.some(x=>x.payload.length>400000))return reply({ok:false,error:"Plano muito extenso."},400);
 const old=await db.batch(packed.map(x=>db.prepare("SELECT version,payload FROM planning_docent_revisions_2027 WHERE assignment_id=? AND stage=? AND operation_id=?").bind(a.id,x.stage,b.operationId)));
 if(old.some(x=>x.results?.length)){
  if(!old.every((x,i)=>x.results?.length===1&&x.results[0].payload===packed[i].payload))return reply({ok:false,error:"Operação divergente."},409);
  return reply({ok:true,replay:true,versions:packed.map((x,i)=>({stage:x.stage,version:old[i].results[0].version}))})
 }
 const stamp=new Date().toISOString(),[x,y]=packed;
 // Single atomic statement: both revisions are inserted or neither is.
 const sql="INSERT INTO planning_docent_revisions_2027(assignment_id,stage,version,operation_id,payload,saved_at) SELECT ?,v.stage,v.version,?,v.payload,? FROM (SELECT ? AS stage,? AS version,? AS payload UNION ALL SELECT ?,?,?) v WHERE COALESCE((SELECT MAX(version) FROM planning_docent_revisions_2027 WHERE assignment_id=? AND stage=?),0)=? AND COALESCE((SELECT MAX(version) FROM planning_docent_revisions_2027 WHERE assignment_id=? AND stage=?),0)=? AND EXISTS (SELECT 1 FROM planning_teachers_2027 WHERE id=? AND active=1)";
 const result=await db.prepare(sql).bind(a.id,b.operationId,stamp,x.stage,x.expectedVersion+1,x.payload,y.stage,y.expectedVersion+1,y.payload,a.id,x.stage,x.expectedVersion,a.id,y.stage,y.expectedVersion,t.id).run();
 if(result.meta?.changes!==2)return reply({ok:false,error:"Uma das etapas foi alterada. Reabra a visão anual antes de remanejar."},409);
 return reply({ok:true,versions:packed.map(x=>({stage:x.stage,version:x.expectedVersion+1})),savedAt:stamp})
}
if(b.action==="save"){
 if(!t||a.teacher_id!==t.id)return reply({ok:false,error:"Somente o professor vinculado pode salvar."},403);
 if(!Number.isInteger(b.expectedVersion)||b.expectedVersion<0||!validId(b.operationId)||!validPlan(b.plan,b.stage,slots))return reply({ok:false,error:"Plano ou versão inválida."},400);
 const latestPlan=await latest(db,a.id,b.stage);
 if(latestPlan&&Array.isArray(JSON.parse(latestPlan.payload).annualCatalogOverride)&&!Array.isArray(b.plan.annualCatalogOverride))return reply({ok:false,error:"A distribuição anual mudou. Recarregue o planejamento antes de salvar."},409);
 const payload=JSON.stringify(b.plan);if(payload.length>400000)return reply({ok:false,error:"Plano muito extenso."},400);
 const old=await db.prepare("SELECT version,payload FROM planning_docent_revisions_2027 WHERE assignment_id=? AND stage=? AND operation_id=?").bind(a.id,b.stage,b.operationId).first();
 if(old){if(old.payload!==payload)return reply({ok:false,error:"Operação divergente."},409);return reply({ok:true,version:old.version,replay:true})}
 const stamp=new Date().toISOString();
 const result=await db.prepare("INSERT INTO planning_docent_revisions_2027(assignment_id,stage,version,operation_id,payload,saved_at) SELECT ?,?,?,?,?,? WHERE COALESCE((SELECT MAX(version) FROM planning_docent_revisions_2027 WHERE assignment_id=? AND stage=?),0)=? ON CONFLICT DO NOTHING").bind(a.id,b.stage,b.expectedVersion+1,b.operationId,payload,stamp,a.id,b.stage,b.expectedVersion).run();
 if(result.meta?.changes!==1)return reply({ok:false,error:"Conflito de versões. Sua cópia deve ser preservada antes de carregar a versão do servidor."},409);
 return reply({ok:true,version:b.expectedVersion+1,savedAt:stamp})
}
return reply({ok:false,error:"Operação desconhecida."},400)
}catch{return reply({ok:false,error:"Serviço indisponível. A coordenação deve verificar a instalação do módulo."},503)}
}
