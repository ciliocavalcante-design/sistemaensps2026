// Isolated access pilot. No student or teacher identifiers are hardcoded.
const SCHEMA=["CREATE TABLE IF NOT EXISTS planning_teachers_2027 (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, provisional INTEGER NOT NULL DEFAULT 0 CHECK(provisional IN (0,1)), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at INTEGER NOT NULL)","CREATE TABLE IF NOT EXISTS planning_access_2027 (token_hash TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES planning_teachers_2027(id), kind TEXT NOT NULL CHECK(kind IN ('invite','session')), expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)","CREATE INDEX IF NOT EXISTS planning_access_teacher_idx ON planning_access_2027(teacher_id,kind,expires_at)"];
SCHEMA.push("CREATE TABLE IF NOT EXISTS planning_passwords_2027 (teacher_id TEXT PRIMARY KEY REFERENCES planning_teachers_2027(id), salt TEXT NOT NULL, digest TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, window_start INTEGER NOT NULL DEFAULT 0)");
SCHEMA.push("CREATE TABLE IF NOT EXISTS planning_device_requests_2027 (token_hash TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, teacher_id TEXT NOT NULL REFERENCES planning_teachers_2027(id), expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)","CREATE INDEX IF NOT EXISTS planning_device_teacher_idx ON planning_device_requests_2027(teacher_id,expires_at)");
SCHEMA.push("CREATE TABLE IF NOT EXISTS planning_admin_sessions_2027 (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)");
const COOKIE="__Host-ensps-plan2027",PENDING_COOKIE="__Host-ensps-plan2027-request",ADMIN_COOKIE="__Host-ensps-plan2027-admin",DEVICE_COOKIE="__Host-ensps-plan2027-device";
const DEVICE_SCHEMA="CREATE TABLE IF NOT EXISTS planning_trusted_devices_2027 (token_hash TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES planning_teachers_2027(id), created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)";
SCHEMA.push(DEVICE_SCHEMA);
const deviceAge=400*86400;
const H={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const response=(body,status=200,cookie)=>new Response(JSON.stringify(body),{status,headers:{...H,...(cookie?{"Set-Cookie":cookie}:{})}});
const now=()=>Math.floor(Date.now()/1000);
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async value=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))));
const normalize=v=>String(v||"").trim().toUpperCase();
const validLogin=v=>/^(?:[0-9]{6}|PROV-[A-Z0-9-]{3,24}|TESTE-[A-Z0-9-]{1,24})$/.test(v);
const validToken=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
function cookieValue(request,name=COOKIE){return (request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(name+"="))?.slice(name.length+1)||""}
function setCookie(value,age,name=COOKIE){return name+"="+value+"; Path=/; Max-Age="+age+"; Secure; HttpOnly; SameSite=Strict"}
async function adminAuthorized(request,secret){
 const header=request.headers.get("Authorization")||"";
 if(typeof secret!=="string"||secret.length<32||!header.startsWith("Bearer ")||header.length>1024)return false;
 const a=await hash(header.slice(7)),b=await hash(secret);let diff=0;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0
}
async function adminSession(db,request){
 const token=cookieValue(request,ADMIN_COOKIE);
 if(!validToken(token))return false;
 const row=await db.prepare("SELECT token_hash FROM planning_admin_sessions_2027 WHERE token_hash=? AND expires_at>?").bind(await hash(token),now()).first();
 return !!row
}
async function parse(request){
 if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))throw Error("INVALID_BODY");
 const reader=request.body?.getReader();if(!reader)throw Error("INVALID_BODY");
 const pieces=[];let size=0;
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>32768){await reader.cancel();throw Error("INVALID_BODY")}pieces.push(part.value)}}finally{reader.releaseLock()}
 const all=new Uint8Array(size);let offset=0;for(const part of pieces){all.set(part,offset);offset+=part.length}
 const obj=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(all));
 if(!obj||typeof obj!=="object"||Array.isArray(obj))throw Error("INVALID_BODY");return obj
}
async function teacherSession(db,request,name=COOKIE){
 const token=cookieValue(request,name);if(!validToken(token))return null;
 return db.prepare("SELECT t.id,t.login,t.display_name,t.provisional,a.expires_at FROM planning_access_2027 a JOIN planning_teachers_2027 t ON t.id=a.teacher_id WHERE a.token_hash=? AND a.kind='session' AND a.expires_at>? AND t.active=1").bind(await hash(token),now()).first()
}
async function deviceName(login){return DEVICE_COOKIE+"-"+(await hash(normalize(login))).slice(0,24)}
async function trustDevice(db,t){
 await db.prepare(DEVICE_SCHEMA).run();
 const token=random(),stamp=now();
 await db.prepare("INSERT INTO planning_trusted_devices_2027(token_hash,teacher_id,created_at,expires_at) SELECT ?,id,?,? FROM planning_teachers_2027 WHERE id=? AND active=1").bind(await hash(token),stamp,stamp+deviceAge,t.id).run();
 return setCookie(token,deviceAge,await deviceName(t.login))
}
async function trustedTeacher(db,request,login){
 const specific=await deviceName(login),tokens=[...new Set([cookieValue(request,specific),cookieValue(request,DEVICE_COOKIE)].filter(validToken))];
 if(!tokens.length)return null;
 await db.prepare(DEVICE_SCHEMA).run();
 for(const token of tokens){
  const t=await db.prepare("SELECT t.id,t.login,t.display_name,t.provisional FROM planning_trusted_devices_2027 d JOIN planning_teachers_2027 t ON t.id=d.teacher_id WHERE d.token_hash=? AND d.expires_at>? AND t.login=? AND t.active=1").bind(await hash(token),now(),login).first();
  if(t)return {...t,legacy:token!==cookieValue(request,specific)}
 }
 return null
}
async function startSession(db,t,withDevice=false){
 const token=random(),stamp=now(),age=180*86400;
 const result=await db.prepare("INSERT INTO planning_access_2027(token_hash,teacher_id,kind,expires_at,created_at) SELECT ?,id,'session',?,? FROM planning_teachers_2027 WHERE id=? AND active=1").bind(await hash(token),stamp+age,stamp,t.id).run();
 if(result.meta?.changes!==1)return response({ok:false,error:"Acesso bloqueado."},401);
 const res=response({ok:true,teacher:teacherData(t)},200,setCookie(token,age));
 res.headers.append("Set-Cookie",setCookie("",0,PENDING_COOKIE));
 if(withDevice)res.headers.append("Set-Cookie",await trustDevice(db,t));
 return res
}
async function roster(db){return (await db.prepare("SELECT id,login,display_name,provisional,active FROM planning_teachers_2027 ORDER BY display_name COLLATE NOCASE").all()).results||[]}
async function requests(db){return (await db.prepare("SELECT r.reference,r.created_at,r.expires_at,t.display_name,t.login FROM planning_device_requests_2027 r JOIN planning_teachers_2027 t ON t.id=r.teacher_id WHERE r.expires_at>? AND t.active=1 ORDER BY r.created_at DESC LIMIT 200").bind(now()).all()).results||[]}
const adminData=async db=>({ok:true,teachers:await roster(db),requests:await requests(db)});
const teacherData=t=>({name:t.display_name,provisional:!!t.provisional});
export async function onRequest({request,env}){
 const db=env.PLANNING_DB;if(!db)return response({ok:false,error:"Banco ainda não configurado."},503);
 if(!["GET","POST"].includes(request.method))return response({ok:false,error:"Método não permitido."},405);
 // Browser writes must be same-origin; no cross-origin access.
 if(request.method==="POST"&&request.headers.get("Origin")!==new URL(request.url).origin)return response({ok:false,error:"Origem não autorizada."},403);
 try{
  if(request.method==="GET"){
   const teacher=await teacherSession(db,request);
   if(teacher)return response({ok:true,teacher:teacherData(teacher)});
   const pending=cookieValue(request,PENDING_COOKIE);
   if(validToken(pending)){
    const approved=await teacherSession(db,request,PENDING_COOKIE);
    if(approved){const res=response({ok:true,teacher:teacherData(approved)},200,setCookie(pending,Math.max(1,approved.expires_at-now())));res.headers.append("Set-Cookie",setCookie("",0,PENDING_COOKIE));res.headers.append("Set-Cookie",await trustDevice(db,approved));return res}
    const pendingHash=await hash(pending);
    const exists=await db.prepare("SELECT r.reference FROM planning_device_requests_2027 r JOIN planning_teachers_2027 t ON t.id=r.teacher_id WHERE r.token_hash=? AND r.expires_at>? AND t.active=1").bind(pendingHash,now()).first();
    if(exists)return response({ok:true,teacher:null,pending:true,reference:exists.reference});
    return response({ok:true,teacher:null},200,setCookie("",0,PENDING_COOKIE))
   }
   return response({ok:true,teacher:null})
  }
  let b;try{b=await parse(request)}catch{return response({ok:false,error:"Solicitação inválida."},400)}
  const action=b.action;
  if(action==="adminLogin"){
   if(!await adminAuthorized(request,env.PLANNING_PILOT_TOKEN))return response({ok:false,error:"Acesso administrativo não autorizado."},401);
   await db.batch(SCHEMA.map(sql=>db.prepare(sql)));
   const token=random(),stamp=now(),age=30*86400;
   await db.batch([db.prepare("DELETE FROM planning_admin_sessions_2027 WHERE expires_at<=?").bind(stamp),db.prepare("INSERT INTO planning_admin_sessions_2027(token_hash,expires_at,created_at) VALUES(?,?,?)").bind(await hash(token),stamp+age,stamp)]);
   return response(await adminData(db),200,setCookie(token,age,ADMIN_COOKIE));
  }
  if(action==="adminLogout"){
   const token=cookieValue(request,ADMIN_COOKIE);if(validToken(token))await db.prepare("DELETE FROM planning_admin_sessions_2027 WHERE token_hash=?").bind(await hash(token)).run();
   return response({ok:true},200,setCookie("",0,ADMIN_COOKIE));
  }
  if(["setup","list","import","approve","deny","revoke","enable","issueLinks"].includes(action)){
   if(!await adminSession(db,request))return response({ok:false,error:"Sessão da coordenação necessária."},401);
   if(action==="setup"){await db.batch(SCHEMA.map(sql=>db.prepare(sql)));return response(await adminData(db))}
   if(action==="list")return response(await adminData(db));
   if(action==="issueLinks"){
    const all=(await db.prepare("SELECT id,login,display_name FROM planning_teachers_2027 WHERE active=1 ORDER BY display_name COLLATE NOCASE").all()).results||[];
    const chosen=b.teacherId?all.filter(t=>t.id===b.teacherId):all;
    if(!chosen.length||chosen.length>50)return response({ok:false,error:"Nenhum professor ativo selecionado."},400);
    const stamp=now(),expiry=stamp+deviceAge,links=[],stmts=[];
    for(const t of chosen){const token=random();const digest=await hash(token);
     stmts.push(db.prepare("DELETE FROM planning_access_2027 WHERE teacher_id=? AND kind='invite'").bind(t.id),db.prepare("INSERT INTO planning_access_2027(token_hash,teacher_id,kind,expires_at,created_at) SELECT ?,id,'invite',?,? FROM planning_teachers_2027 WHERE id=? AND active=1").bind(digest,expiry,stamp,t.id));
     links.push({name:t.display_name,login:t.login,token})
    }
    await db.batch(stmts);return response({ok:true,links,expiresAt:new Date(expiry*1000).toISOString()})
   }
   if(action==="approve"||action==="deny"){
    const ref=normalize(b.reference);if(!/^[A-F0-9]{12}$/.test(ref))return response({ok:false,error:"Referência inválida."},400);
    if(action==="deny"){await db.prepare("DELETE FROM planning_device_requests_2027 WHERE reference=?").bind(ref).run();return response(await adminData(db))}
    const stamp=now();
    const result=await db.batch([
     db.prepare("INSERT INTO planning_access_2027(token_hash,teacher_id,kind,expires_at,created_at) SELECT r.token_hash,r.teacher_id,'session',?,? FROM planning_device_requests_2027 r JOIN planning_teachers_2027 t ON t.id=r.teacher_id WHERE r.reference=? AND r.expires_at>? AND t.active=1 ON CONFLICT(token_hash) DO NOTHING").bind(stamp+180*86400,stamp,ref,stamp),
     db.prepare("DELETE FROM planning_device_requests_2027 WHERE reference=?").bind(ref)
    ]);
    if(result[0]?.meta?.changes!==1)return response({ok:false,error:"Solicitação vencida ou indisponível."},409);
    return response(await adminData(db))
   }
   if(action==="import"){
    if(!Array.isArray(b.teachers)||!b.teachers.length||b.teachers.length>50)return response({ok:false,error:"Lista inválida."},400);
    const seen=new Set(),items=[];
    for(const item of b.teachers){
     const login=normalize(item?.login),name=String(item?.name||"").trim(),provisional=login.startsWith("PROV-");
     if(!validLogin(login)||!name||name.length>100||seen.has(login))return response({ok:false,error:"Confira matrículas, identificadores e nomes."},400);
     seen.add(login);items.push({login,name,provisional})
    }
    const existing=await roster(db),byLogin=new Map(existing.map(t=>[t.login,t]));
    if(items.some(i=>byLogin.has(i.login)&&byLogin.get(i.login).display_name!==i.name))return response({ok:false,error:"Identificador já cadastrado com outro nome; nenhum registro alterado."},409);
    await db.batch(items.map(i=>db.prepare("INSERT INTO planning_teachers_2027(id,login,display_name,provisional,active,created_at) VALUES(?,?,?,?,1,?) ON CONFLICT(login) DO NOTHING").bind(crypto.randomUUID(),i.login,i.name,i.provisional?1:0,now())));
    return response(await adminData(db))
   }
   if(typeof b.teacherId!=="string"||!/^[a-f0-9-]{36}$/.test(b.teacherId))return response({ok:false,error:"Professor inválido."},400);
   const teacher=await db.prepare("SELECT id,login,active FROM planning_teachers_2027 WHERE id=?").bind(b.teacherId).first();
   if(!teacher)return response({ok:false,error:"Professor não localizado."},404);
   if(action==="revoke"){
    await db.prepare(DEVICE_SCHEMA).run();
    await db.batch([db.prepare("DELETE FROM planning_trusted_devices_2027 WHERE teacher_id=?").bind(teacher.id),db.prepare("UPDATE planning_teachers_2027 SET active=0 WHERE id=?").bind(teacher.id),db.prepare("DELETE FROM planning_access_2027 WHERE teacher_id=?").bind(teacher.id),db.prepare("DELETE FROM planning_device_requests_2027 WHERE teacher_id=?").bind(teacher.id)]);
    return response(await adminData(db))
   }
   if(action==="enable"){
    await db.prepare("UPDATE planning_teachers_2027 SET active=1 WHERE id=?").bind(teacher.id).run();
    return response(await adminData(db))
   }
  }
  if(action==="login"||action==="activate")return response({ok:false,error:"O acesso foi atualizado. Recarregue a página."},410);
  if(action==="redeemLink"){
   const login=normalize(b.login),token=String(b.token||"");
   if(!validLogin(login)||!validToken(token))return response({ok:false,error:"Link ou matrícula inválidos."},401);
   if(await teacherSession(db,request)||await teacherSession(db,request,PENDING_COOKIE))return response({ok:false,error:"Encerre a sessão atual antes de usar outro link."},409);
   const teacher=await db.prepare("SELECT t.id,t.login,t.display_name,t.provisional FROM planning_access_2027 a JOIN planning_teachers_2027 t ON t.id=a.teacher_id WHERE a.token_hash=? AND a.kind='invite' AND a.expires_at>? AND t.login=? AND t.active=1").bind(await hash(token),now(),login).first();
   if(!teacher)return response({ok:false,error:"Link inválido ou vencido. Solicite um novo link à coordenação."},401);
   return startSession(db,teacher,true)
  }
  if(action==="requestDevice"){
   const login=normalize(b.login);
   if(!validLogin(login))return response({ok:false,error:"Confira o formato da matrícula."},400);
   if(await teacherSession(db,request)||await teacherSession(db,request,PENDING_COOKIE))return response({ok:false,error:"Encerre a sessão atual antes de solicitar outro acesso."},409);
   const trusted=await trustedTeacher(db,request,login);
   if(trusted)return startSession(db,trusted,trusted.legacy);
   const token=random(),digest=await hash(token),ref=digest.slice(0,12).toUpperCase(),stamp=now();
   await db.batch([
    db.prepare("DELETE FROM planning_device_requests_2027 WHERE expires_at<=?").bind(stamp),
    db.prepare("INSERT INTO planning_device_requests_2027(token_hash,reference,teacher_id,expires_at,created_at) SELECT ?,?,t.id,?,? FROM planning_teachers_2027 t WHERE t.login=? AND t.active=1 AND (SELECT COUNT(*) FROM planning_device_requests_2027 r WHERE r.teacher_id=t.id AND r.expires_at>?)<5").bind(digest,ref,stamp+600,stamp,login,stamp)
   ]);
   return response({ok:true,teacher:null,pending:true,reference:ref},200,setCookie(token,600,PENDING_COOKIE))
  }
  if(action==="logout"){
   const current=await teacherSession(db,request)||await teacherSession(db,request,PENDING_COOKIE);
   let remember=null;
   if(current&&b.forgetDevice!==true){const known=await trustedTeacher(db,request,current.login);if(!known||known.legacy)remember=await trustDevice(db,current)}
   const personalDevice=current?await deviceName(current.login):null;
   if(b.forgetDevice===true&&current){await db.prepare(DEVICE_SCHEMA).run();for(const device of [cookieValue(request,personalDevice),cookieValue(request,DEVICE_COOKIE)].filter(validToken))await db.prepare("DELETE FROM planning_trusted_devices_2027 WHERE token_hash=? AND teacher_id=?").bind(await hash(device),current.id).run()}
   const tokens=[...new Set([cookieValue(request),cookieValue(request,PENDING_COOKIE)].filter(validToken))];
   for(const token of tokens){const digest=await hash(token);await db.batch([db.prepare("DELETE FROM planning_access_2027 WHERE token_hash=? AND kind='session'").bind(digest),db.prepare("DELETE FROM planning_device_requests_2027 WHERE token_hash=?").bind(digest)])}
   const res=response({ok:true},200,setCookie("",0));res.headers.append("Set-Cookie",setCookie("",0,PENDING_COOKIE));if(remember)res.headers.append("Set-Cookie",remember);else if(b.forgetDevice===true&&personalDevice)res.headers.append("Set-Cookie",setCookie("",0,personalDevice));return res
  }
  return response({ok:false,error:"Operação desconhecida."},400)
 }catch{return response({ok:false,error:"Serviço indisponível. A coordenação deve verificar a configuração."},503)}
}
