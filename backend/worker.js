// La Spinta API — Cloudflare Worker + D1.
// Privacy: screenshots never reach this server. Only recipient/post text,
// activity (quota), day and status are stored.
const enc = new TextEncoder();
export const norm = s => String(s||"").trim().toLowerCase().replace(/\s+/g," ");
export function dayIn(tz="Africa/Lagos", d=new Date()){
  return new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
}
// Pure quota logic (unit-tested): duplicates blocked, quota locks, no carry-over/overflow credit.
export function planProof({existingToday=0,target,existingNorms=[],items=[]}){
  const seen=new Set(existingNorms.map(norm)), fresh=[], duplicates=[];
  for(const raw of items){ const item=String(raw).trim(); if(!item) continue;
    const k=norm(item); if(seen.has(k)) duplicates.push(item); else {seen.add(k);fresh.push(item);} }
  const room=Math.max(0,target-existingToday);
  return {accepted:fresh.slice(0,room),duplicates,overflow:fresh.slice(room),
          locked:existingToday>=target,totalAfter:existingToday+Math.min(room,fresh.length)};
}
export const canAccess=(user,programmeId)=>!!user&&(user.role==="owner"||user.programme_id===programmeId);
export const winsAllowed=programme=>programme&&programme.type==="job";
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function sha(s){return hex(await crypto.subtle.digest("SHA-256",enc.encode(s)));}
async function hashPassword(pw,salt){
  const key=await crypto.subtle.importKey("raw",enc.encode(pw),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100000,hash:"SHA-256"},key,256);
  return `pbkdf2$${salt}$${hex(bits)}`;
}
async function verifyPassword(pw,stored){
  const [,salt]=String(stored).split("$"); if(!salt) return false;
  const a=await hashPassword(pw,salt); let diff=a.length^stored.length;
  for(let i=0;i<Math.min(a.length,stored.length);i++) diff|=a.charCodeAt(i)^stored.charCodeAt(i);
  return diff===0;
}
const rand=(n=32)=>hex(crypto.getRandomValues(new Uint8Array(n)));
const id=()=>crypto.randomUUID();
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{
  "content-type":"application/json","access-control-allow-origin":"*",
  "access-control-allow-headers":"content-type,authorization","access-control-allow-methods":"GET,POST,PATCH,OPTIONS"}});
const err=(m,s=400)=>json({error:m},s);
async function body(req){try{return await req.json()}catch{return{}}}
async function auth(req,env){
  const t=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,""); if(!t) return null;
  return env.DB.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>datetime('now')`).bind(await sha(t)).first();
}
async function session(env,user){
  const token=rand(); const exp=new Date(Date.now()+30*864e5).toISOString();
  await env.DB.prepare("INSERT INTO sessions VALUES(?,?,?)").bind(await sha(token),user.id,exp).run();
  return token;
}
const pubUser=u=>({id:u.id,username:u.username,name:u.name,role:u.role,programme:u.programme_id,mustChange:!!u.must_change});
async function programme(env,slug){return env.DB.prepare("SELECT * FROM programmes WHERE slug=? AND status='approved'").bind(slug).first();}
async function quotas(env,pid){return (await env.DB.prepare("SELECT * FROM quotas WHERE programme_id=?").bind(pid).all()).results;}

export default { async fetch(req,env){
  if(req.method==="OPTIONS") return json({});
  const url=new URL(req.url), path=url.pathname.replace(/\/$/,"")||"/";
  try{
    if(path==="/api/health") return json({ok:true,service:"laspinta-api",privacy:"screenshots never leave the phone"});
    if(path==="/api/programmes"&&req.method==="GET"){
      const ps=(await env.DB.prepare("SELECT slug,name,type,colour_main,colour_second,deadline,reminder,timezone FROM programmes WHERE status='approved'").all()).results;
      return json({programmes:ps});
    }
    if(path==="/api/auth/login"&&req.method==="POST"){
      const b=await body(req);
      const u=await env.DB.prepare("SELECT * FROM users WHERE username=?").bind(norm(b.username)).first();
      if(!u||!(await verifyPassword(String(b.password||""),u.password_hash))) return err("Wrong username or password.",401);
      return json({token:await session(env,u),user:pubUser(u)});
    }
    if(path==="/api/org-requests"&&req.method==="POST"){
      const b=await body(req); if(!b.name||!b.requestedBy) return err("Organisation name and your name are required.");
      const rid=id();
      await env.DB.prepare("INSERT INTO org_requests VALUES(?,?,?,?,?,'pending',datetime('now'))")
        .bind(rid,String(b.name).slice(0,120),String(b.requestedBy).slice(0,120),String(b.contact||"").slice(0,160),b.type==="job"?"job":"push").run();
      return json({ok:true,id:rid,message:"Sent to Shekinah for approval."},201);
    }
    if(path==="/api/join"&&req.method==="POST"){
      const b=await body(req);
      const inv=await env.DB.prepare("SELECT * FROM invites WHERE token_hash=? AND expires_at>datetime('now')").bind(await sha(String(b.invite||""))).first();
      if(!inv) return err("This invite link is invalid or expired. Ask your admin for a fresh one.",403);
      const username=norm(b.username).replace(/[^a-z0-9._-]/g,"");
      if(!b.name||username.length<3||String(b.password||"").length<8) return err("Add your name, a username (3+ characters) and a password (8+ characters).");
      if(await env.DB.prepare("SELECT id FROM users WHERE username=?").bind(username).first()) return err("That username is taken — try another.",409);
      const u={id:id(),username,name:String(b.name).slice(0,80),role:"student",programme_id:inv.programme_id,must_change:0};
      await env.DB.prepare("INSERT INTO users VALUES(?,?,?,?,?,?,0,datetime('now'))")
        .bind(u.id,u.username,u.name,u.role,u.programme_id,await hashPassword(String(b.password),rand(12))).run();
      await env.DB.prepare("UPDATE invites SET used_by=? WHERE token_hash=?").bind(u.id,inv.token_hash).run();
      return json({token:await session(env,u),user:pubUser(u)},201);
    }
    const user=await auth(req,env);
    if(!user) return err("Sign in first.",401);
    if(path==="/api/me") return json({user:pubUser(user)});
    if(path==="/api/auth/change-password"&&req.method==="POST"){
      const b=await body(req);
      if(!(await verifyPassword(String(b.current||""),user.password_hash))) return err("Current password is wrong.",403);
      if(String(b.next||"").length<8) return err("New password must be 8+ characters.");
      await env.DB.prepare("UPDATE users SET password_hash=?,must_change=0 WHERE id=?")
        .bind(await hashPassword(String(b.next),rand(12)),user.id).run();
      return json({ok:true});
    }
    if(path==="/api/invites"&&req.method==="POST"){
      const b=await body(req), p=await programme(env,b.programme||user.programme_id);
      if(!p||!canAccess(user,p.id)||user.role==="student") return err("Only the programme admin or owner can create invites.",403);
      const token=rand(24), exp=new Date(Date.now()+14*864e5).toISOString();
      await env.DB.prepare("INSERT INTO invites VALUES(?,?,?,?,NULL)").bind(await sha(token),p.id,user.id,exp).run();
      return json({invite:token,programme:p.slug,expiresAt:exp,path:`/?invite=${token}`},201);
    }
    const stateMatch=path.match(/^\/api\/programmes\/([a-z0-9-]+)\/state$/);
    if(stateMatch&&req.method==="GET"){
      const p=await programme(env,stateMatch[1]); if(!p) return err("Programme not found.",404);
      if(!canAccess(user,p.id)) return err("You belong to a different programme.",403);
      const qs=await quotas(env,p.id), day=dayIn(p.timezone);
      const mine=(await env.DB.prepare("SELECT quota_id,recipient,day,status FROM proofs WHERE user_id=? AND programme_id=? AND day=? AND status='approved'")
        .bind(user.id,p.id,day).all()).results;
      const board=(await env.DB.prepare(`SELECT u.id,u.name,COUNT(pr.id) done FROM users u
        LEFT JOIN proofs pr ON pr.user_id=u.id AND pr.programme_id=? AND pr.day=? AND pr.status='approved'
        WHERE u.programme_id=? AND u.role='student' GROUP BY u.id ORDER BY done DESC,u.name`).bind(p.id,day,p.id).all()).results;
      const followups=(await env.DB.prepare("SELECT id,name,status,check_back_date FROM followups WHERE user_id=? AND programme_id=? ORDER BY created_at DESC")
        .bind(user.id,p.id).all()).results;
      const wins=winsAllowed(p)?(await env.DB.prepare("SELECT id,name,role,start_date,created_at FROM wins WHERE programme_id=? ORDER BY created_at DESC").bind(p.id).all()).results:[];
      return json({programme:{slug:p.slug,name:p.name,type:p.type,deadline:p.deadline,reminder:p.reminder,timezone:p.timezone,
        colour:{name:p.colour_name,main:p.colour_main,second:p.colour_second}},day,quotas:qs,myProofs:mine,leaderboard:board,followups,wins});
    }
    if(path==="/api/proof"&&req.method==="POST"){
      const b=await body(req), p=await programme(env,b.programme||user.programme_id);
      if(!p||!canAccess(user,p.id)) return err("You belong to a different programme.",403);
      const q=(await quotas(env,p.id)).find(x=>x.id===b.quota); if(!q) return err("Unknown quota for this programme.",404);
      const day=dayIn(p.timezone);
      const existing=(await env.DB.prepare("SELECT recipient_norm,day FROM proofs WHERE user_id=? AND programme_id=? AND quota_id=? AND status='approved'")
        .bind(user.id,p.id,q.id).all()).results;
      const plan=planProof({existingToday:existing.filter(x=>x.day===day).length,target:q.target,
        existingNorms:existing.map(x=>x.recipient_norm),items:Array.isArray(b.items)?b.items:[]});
      for(const item of plan.accepted)
        await env.DB.prepare("INSERT INTO proofs VALUES(?,?,?,?,?,?,?,'approved',datetime('now'))")
          .bind(id(),user.id,p.id,q.id,item.slice(0,160),norm(item),day).run();
      return json({ok:true,day,quota:q.id,target:q.target,...plan,
        message:plan.locked?`${q.label} already locked at ${q.target}. No extra credit, no carry-over.`
          :`Counted ${plan.accepted.length} (${plan.totalAfter}/${q.target}).`});
    }
    if(path==="/api/followups"&&req.method==="POST"){
      const b=await body(req), p=await programme(env,b.programme||user.programme_id);
      if(!p||!canAccess(user,p.id)) return err("You belong to a different programme.",403);
      const statuses=["Responded","Did not respond","Followed up","Check back"];
      if(!b.name||!statuses.includes(b.status)) return err("Name and a valid status are required.");
      const fid=id();
      await env.DB.prepare("INSERT INTO followups VALUES(?,?,?,?,?,?,datetime('now'))")
        .bind(fid,user.id,p.id,String(b.name).slice(0,120),b.status,b.status==="Check back"?(b.date||null):null).run();
      return json({ok:true,id:fid,countsTowardQuota:false},201);
    }
    const fuMatch=path.match(/^\/api\/followups\/([a-f0-9-]+)$/);
    if(fuMatch&&req.method==="PATCH"){
      const b=await body(req), statuses=["Responded","Did not respond","Followed up","Check back"];
      if(!statuses.includes(b.status)) return err("Invalid status.");
      const r=await env.DB.prepare("UPDATE followups SET status=?,check_back_date=? WHERE id=? AND user_id=?")
        .bind(b.status,b.status==="Check back"?(b.date||null):null,fuMatch[1],user.id).run();
      return r.meta.changes?json({ok:true}):err("Follow-up not found.",404);
    }
    if(path==="/api/wins"&&req.method==="POST"){
      const b=await body(req), p=await programme(env,b.programme||user.programme_id);
      if(!p||!canAccess(user,p.id)) return err("You belong to a different programme.",403);
      if(!winsAllowed(p)) return err("The wins wall is for job-hunting programmes only.",403);
      const wid=id();
      await env.DB.prepare("INSERT INTO wins VALUES(?,?,?,?,?,?,datetime('now'))")
        .bind(wid,user.id,p.id,String(b.name||user.name).slice(0,80),String(b.role||"").slice(0,140),b.start||null).run();
      return json({ok:true,id:wid},201);
    }
    const setMatch=path.match(/^\/api\/programmes\/([a-z0-9-]+)\/settings$/);
    if(setMatch&&req.method==="PATCH"){
      const p=await programme(env,setMatch[1]);
      if(!p||!canAccess(user,p.id)||user.role==="student") return err("Only the programme admin or owner can change settings.",403);
      const b=await body(req);
      await env.DB.prepare("UPDATE programmes SET colour_main=?,colour_second=?,colour_name=?,deadline=?,reminder=? WHERE id=?")
        .bind(b.colour?.main||p.colour_main,b.colour?.second||p.colour_second,b.colour?.name||p.colour_name,
              b.deadline||p.deadline,b.reminder||p.reminder,p.id).run();
      if(b.targets) for(const [qid,t] of Object.entries(b.targets))
        if(Number(t)>=1) await env.DB.prepare("UPDATE quotas SET target=? WHERE programme_id=? AND id=?").bind(Math.min(200,Number(t)),p.id,qid).run();
      return json({ok:true});
    }
    const admMatch=path.match(/^\/api\/admin\/([a-z0-9-]+)$/);
    if(admMatch&&req.method==="GET"){
      const p=await programme(env,admMatch[1]);
      if(!p||!canAccess(user,p.id)||user.role==="student") return err("Admins only.",403);
      const day=dayIn(p.timezone);
      const students=(await env.DB.prepare(`SELECT u.id,u.name,u.username,COUNT(pr.id) done FROM users u
        LEFT JOIN proofs pr ON pr.user_id=u.id AND pr.programme_id=? AND pr.day=? AND pr.status='approved'
        WHERE u.programme_id=? AND u.role='student' GROUP BY u.id ORDER BY done DESC`).bind(p.id,day,p.id).all()).results;
      const wins=winsAllowed(p)?(await env.DB.prepare("SELECT name,role,start_date FROM wins WHERE programme_id=?").bind(p.id).all()).results:[];
      return json({programme:p.slug,day,students,wins});
    }
    if(path==="/api/admin/override"&&req.method==="POST"){
      const b=await body(req), p=await programme(env,b.programme||user.programme_id);
      if(!p||!canAccess(user,p.id)||user.role==="student") return err("Admins only.",403);
      if(b.action==="remove"){
        const r=await env.DB.prepare("UPDATE proofs SET status='removed' WHERE id=? AND programme_id=?").bind(b.proofId,p.id).run();
        return r.meta.changes?json({ok:true}):err("Proof not found.",404);
      }
      if(b.action==="add"&&b.userId&&b.quota&&b.recipient){
        await env.DB.prepare("INSERT OR IGNORE INTO proofs VALUES(?,?,?,?,?,?,?,'approved',datetime('now'))")
          .bind(id(),b.userId,p.id,b.quota,String(b.recipient).slice(0,160),norm(b.recipient),dayIn(p.timezone)).run();
        return json({ok:true});
      }
      return err("Override needs action add (userId, quota, recipient) or remove (proofId).");
    }
    if(path==="/api/org-requests"&&req.method==="GET"){
      if(user.role!=="owner") return err("Owner only.",403);
      return json({requests:(await env.DB.prepare("SELECT * FROM org_requests ORDER BY created_at DESC").all()).results});
    }
    const orgMatch=path.match(/^\/api\/org-requests\/([a-f0-9-]+)\/approve$/);
    if(orgMatch&&req.method==="POST"){
      if(user.role!=="owner") return err("Owner only.",403);
      const r=await env.DB.prepare("SELECT * FROM org_requests WHERE id=?").bind(orgMatch[1]).first();
      if(!r) return err("Request not found.",404);
      const slug=norm(r.name).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40)||id().slice(0,8);
      await env.DB.prepare("INSERT OR IGNORE INTO programmes(id,slug,name,type,created_at) VALUES(?,?,?,?,datetime('now'))")
        .bind(slug,slug,r.name,r.type).run();
      await env.DB.prepare("INSERT OR IGNORE INTO quotas VALUES('outreach',?,'Daily outreach','Admin-selectable channels',20)").bind(slug).run();
      await env.DB.prepare("UPDATE org_requests SET status='approved' WHERE id=?").bind(r.id).run();
      return json({ok:true,programme:slug});
    }
    return err("Not found.",404);
  }catch(e){ return err("Server error: "+e.message,500); }
}};
