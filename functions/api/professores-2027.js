// Isolated access pilot. No student or teacher identifiers are hardcoded.
const SCHEMA=["CREATE TABLE IF NOT EXISTS planning_teachers_2027 (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, provisional INTEGER NOT NULL DEFAULT 0 CHECK(provisional IN (0,1)), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at INTEGER NOT NULL)","CREATE TABLE IF NOT EXISTS planning_access_2027 (token_hash TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES planning_teachers_2027(id), kind TEXT NOT NULL CHECK(kind IN ('invite','session')), expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)","CREATE INDEX IF NOT EXISTS planning_access_teacher_idx ON planning_access_2027(teacher_id,kind,expires_at)"];
SCHEMA.push("CREATE TABLE IF NOT EXISTS planning_passwords_2027 (teacher_id TEXT PRIMARY KEY REFERENCES planning_teachers_2027(id), salt TEXT NOT NULL, digest TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, window_start INTEGER NOT NULL DEFAULT 0)");
const COOKIE="__Host-ensps-plan2027";
const H={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const response=(body,status=200,cookie)=>new Response(JSON.stringify(body),{status,headers:{...H,...(cookie?{"Set-Cookie":cookie}:{})}});
const now=()=>Math.floor(Date.now()/1000);
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async value=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))));
const validPassword=p=>typeof p==="string"&&p.length>=12&&p.length<=128;
async function derivePassword(password,salt){
 const encoder=new TextEncoder();
 const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
 return hex(new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:encoder.encode(salt),iterations:100000},key,256)));
}
function equalDigest(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
const normalize=v=>String(v||"").trim().toUpperCase();
const validLogin=v=>/^(?:[0-9]{6}|PROV-[A-Z0-9-]{3,24}|TESTE-[A-Z0-9-]{1,24})$/.test(v);
const validToken=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
function cookieValue(request){return (request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||""}
function setCookie(value,age){return COOKIE+"="+value+"; Path=/; Max-Age="+age+"; Secure; HttpOnly; SameSite=Strict"}
async function adminAuthorized(request,secret){
 const header=request.headers.get("Authorization")||"";
 if(typeof secret!=="string"||secret.length<32||!header.startsWith("Bearer ")||header.length>1024)return false;
 const a=await hash(header.slice(7)),b=await hash(secret);let diff=0;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0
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
async function teacherSession(db,request){
 const token=cookieValue(request);if(!validToken(token))return null;
 return db.prepare("SELECT t.id,t.display_name,t.provisional FROM planning_access_2027 a JOIN planning_teachers_2027 t ON t.id=a.teacher_id WHERE a.token_hash=? AND a.kind='session' AND a.expires_at>? AND t.active=1").bind(await hash(token),now()).first()
}
async function roster(db){return (await db.prepare("SELECT t.id,t.login,t.display_name,t.provisional,t.active,CASE WHEN p.teacher_id IS NULL THEN 0 ELSE 1 END AS password_set FROM planning_teachers_2027 t LEFT JOIN planning_passwords_2027 p ON p.teacher_id=t.id ORDER BY t.display_name COLLATE NOCASE").all()).results||[]}
export async function onRequest({request,env}){
 const db=env.PLANNING_DB;if(!db)return response({ok:false,error:"Banco ainda não configurado."},503);
 if(!["GET","POST"].includes(request.method))return response({ok:false,error:"Método não permitido."},405);
 // Browser writes must be same-origin; no cross-origin access.
 if(request.method==="POST"&&request.headers.get("Origin")!==new URL(request.url).origin)return response({ok:false,error:"Origem não autorizada."},403);
 try{
  if(request.method==="GET"){
   const teacher=await teacherSession(db,request);
   return response({ok:true,teacher:teacher?{name:teacher.display_name,provisional:!!teacher.provisional}:null})
  }
  let b;try{b=await parse(request)}catch{return response({ok:false,error:"Solicitação inválida."},400)}
  const action=b.action;
  if(["setup","list","import","setPassword","revoke"].includes(action)){
   if(!await adminAuthorized(request,env.PLANNING_PILOT_TOKEN))return response({ok:false,error:"Acesso administrativo não autorizado."},401);
   if(action==="setup"){await db.batch(SCHEMA.map(sql=>db.prepare(sql)));return response({ok:true,teachers:await roster(db)})}
   if(action==="list")return response({ok:true,teachers:await roster(db)});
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
    return response({ok:true,teachers:await roster(db)})
   }
   if(typeof b.teacherId!=="string"||!/^[a-f0-9-]{36}$/.test(b.teacherId))return response({ok:false,error:"Professor inválido."},400);
   const teacher=await db.prepare("SELECT id,login,active FROM planning_teachers_2027 WHERE id=?").bind(b.teacherId).first();
   if(!teacher)return response({ok:false,error:"Professor não localizado."},404);
   if(action==="revoke"){
    await db.batch([db.prepare("DELETE FROM planning_access_2027 WHERE teacher_id=?").bind(teacher.id),db.prepare("DELETE FROM planning_passwords_2027 WHERE teacher_id=?").bind(teacher.id)]);
    return response({ok:true})
   }
   if(!teacher.active)return response({ok:false,error:"Cadastro inativo."},409);
   if(!validPassword(b.password)||b.password===teacher.login)return response({ok:false,error:"Defina uma senha individual de 12 a 128 caracteres, diferente da matrícula."},400);
   const salt=random(),digest=await derivePassword(b.password,salt);
   await db.batch([
    db.prepare("INSERT INTO planning_passwords_2027(teacher_id,salt,digest,attempts,window_start) VALUES(?,?,?,0,0) ON CONFLICT(teacher_id) DO UPDATE SET salt=excluded.salt,digest=excluded.digest,attempts=0,window_start=0").bind(teacher.id,salt,digest),
    db.prepare("DELETE FROM planning_access_2027 WHERE teacher_id=?").bind(teacher.id)
   ]);
   return response({ok:true,teachers:await roster(db)})
  }
  if(action==="activate")return response({ok:false,error:"O acesso por código foi substituído por senha. Atualize a página."},410);
  if(action==="login"){
   const login=normalize(b.login),password=b.password;
   const invalid=()=>response({ok:false,error:"Matrícula ou senha inválida, ou acesso ainda não liberado."},401);
   if(!validLogin(login)||!validPassword(password))return invalid();
   const t=await db.prepare("SELECT t.id,t.display_name,t.provisional,p.salt,p.digest FROM planning_teachers_2027 t JOIN planning_passwords_2027 p ON p.teacher_id=t.id WHERE t.login=? AND t.active=1").bind(login).first();
   if(!t)return invalid();
   const stamp=now(),cutoff=stamp-900;
   const reserved=await db.prepare("UPDATE planning_passwords_2027 SET attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<=? THEN ? ELSE window_start END WHERE teacher_id=? AND digest=? AND (window_start<=? OR attempts<5)").bind(cutoff,cutoff,stamp,t.id,t.digest,cutoff).run();
   if(reserved.meta?.changes!==1)return response({ok:false,error:"Acesso temporariamente limitado. Aguarde 15 minutos ou procure a coordenação."},429);
   if(!equalDigest(await derivePassword(password,t.salt),t.digest))return invalid();
   const session=random(),digest=await hash(session),age=30*86400;
   const result=await db.batch([
    db.prepare("INSERT INTO planning_access_2027(token_hash,teacher_id,kind,expires_at,created_at) SELECT ?,t.id,'session',?,? FROM planning_teachers_2027 t JOIN planning_passwords_2027 p ON p.teacher_id=t.id WHERE t.id=? AND t.active=1 AND p.digest=?").bind(digest,stamp+age,stamp,t.id,t.digest),
    db.prepare("UPDATE planning_passwords_2027 SET attempts=0,window_start=0 WHERE teacher_id=? AND digest=?").bind(t.id,t.digest),
    db.prepare("DELETE FROM planning_access_2027 WHERE teacher_id=? AND expires_at<=?").bind(t.id,stamp)
   ]);
   if(result[0]?.meta?.changes!==1)return invalid();
   return response({ok:true,teacher:{name:t.display_name,provisional:!!t.provisional}},200,setCookie(session,age))
  }
  if(action==="logout"){
   const token=cookieValue(request);
   if(validToken(token))await db.prepare("DELETE FROM planning_access_2027 WHERE token_hash=? AND kind='session'").bind(await hash(token)).run();
   return response({ok:true},200,setCookie("",0))
  }
  return response({ok:false,error:"Operação desconhecida."},400)
 }catch{return response({ok:false,error:"Serviço indisponível. A coordenação deve verificar a configuração."},503)}
}
