/* Stockage local (IndexedDB, hors ligne) + synchronisation Supabase */
(()=>{
const C=window.CONFIG||{},on=!!(C.url&&C.key),COLS=["folders","decks","cards","pre","log","meta"];
const req=r=>new Promise((ok,ko)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
let idb,rows=new Map(),subs={},session=null,cursor="",running=null,again=false;
try{session=JSON.parse(localStorage.getItem("sb"))}catch(e){}
const ready=(async()=>{
  const o=indexedDB.open("fiches",1);
  o.onupgradeneeded=()=>{o.result.createObjectStore("rows");o.result.createObjectStore("kv")};
  idb=await req(o);
  (await req(idb.transaction("rows").objectStore("rows").getAll())).forEach(r=>rows.set(r.col+"/"+r.id,r));
  cursor=await req(idb.transaction("kv").objectStore("kv").get("cursor"))||"";
})();
const save=(store,k,v)=>new Promise((ok,ko)=>{const t=idb.transaction(store,"readwrite");t.objectStore(store).put(v,k);t.oncomplete=ok;t.onerror=t.onabort=()=>ko(t.error)});
const snap=col=>({docs:[...rows.values()].filter(r=>r.col==col&&!r.deleted).map(r=>({id:r.id,data:()=>({...r.data})}))});
const emit=col=>(subs[col]||[]).forEach(f=>f(snap(col)));
async function write(col,id,data,deleted){
  await ready;
  const r={col,id,data,deleted,t:Date.now(),dirty:true};
  rows.set(col+"/"+id,r);await save("rows",col+"/"+id,r);
  clearTimeout(write.h);write.h=setTimeout(sync,800);
}
const db={collection:col=>({
  get:async()=>{await ready;return snap(col)},
  onSnapshot:f=>{(subs[col]=subs[col]||[]).push(f);ready.then(()=>f(snap(col)))},
  doc:id=>({set:d=>write(col,id,d,false),delete:()=>write(col,id,{},true)})
})};
function say(m){const e=document.getElementById("syncmsg");if(e)e.textContent=m}
function keep(j){session={access:j.access_token,refresh:j.refresh_token,exp:Date.now()+j.expires_in*1000};localStorage.setItem("sb",JSON.stringify(session))}
async function auth(type,body){
  const r=await fetch(C.url+"/auth/v1/token?grant_type="+type,{method:"POST",headers:{apikey:C.key,"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(!r.ok){const e=new Error("auth "+r.status);e.status=r.status;throw e}
  keep(await r.json());
}
/* une autre fenêtre a pu renouveler la session : on relit la plus récente */
const reload=()=>{try{session=JSON.parse(localStorage.getItem("sb"))||session}catch(e){}};
async function api(path,opt={}){
  reload();
  if(Date.now()>session.exp-60000)await auth("refresh_token",{refresh_token:session.refresh});
  const r=await fetch(C.url+"/rest/v1/"+path,{...opt,headers:{apikey:C.key,Authorization:"Bearer "+session.access,"Content-Type":"application/json",...opt.headers}});
  if(!r.ok)throw new Error("api "+r.status);
  return r;
}
async function pull(){
  const since=cursor?new Date(Date.parse(cursor)-60000).toISOString():"1970-01-01T00:00:00Z",changed=new Set();
  let max=cursor;
  for(let from=0;;){
    const list=await(await api(`items?select=*&server_at=gte.${since}&order=server_at,col,id&offset=${from}&limit=500`)).json();
    for(const x of list){
      const k=x.col+"/"+x.id,l=rows.get(k);
      if(!max||x.server_at>max)max=x.server_at;
      if(l&&(l.t>x.t||(l.t==x.t&&!l.dirty)))continue;
      const r={col:x.col,id:x.id,data:x.data,deleted:x.deleted,t:x.t,dirty:false};
      rows.set(k,r);await save("rows",k,r);changed.add(x.col);
    }
    if(!list.length)break;from+=list.length;
  }
  cursor=max;await save("kv","cursor",cursor);
  changed.forEach(emit);
}
async function push(){
  const d=[...rows.values()].filter(r=>r.dirty);
  for(let i=0;i<d.length;i+=50){
    const part=d.slice(i,i+50);
    await api("items?on_conflict=user_id,col,id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(part.map(({col,id,data,deleted,t})=>({col,id,data,deleted,t})))});
    for(const r of part){const k=r.col+"/"+r.id;if(rows.get(k)===r){r.dirty=false;await save("rows",k,r)}}
  }
}
function sync(){
  if(!on)return say("Sur cet appareil uniquement (serveur non configuré)");
  if(!session)return say("Non connecté : tes fiches restent sur cet appareil");
  if(running){again=true;return}
  say("Synchronisation…");
  running=ready.then(pull).then(push).then(()=>say("Synchronisé à "+new Date().toLocaleTimeString("fr",{hour:"2-digit",minute:"2-digit"})))
    .catch(e=>say(e.status==400?"Session expirée : reconnecte-toi":"Hors ligne ou serveur indisponible : envoi plus tard"))
    .finally(()=>{running=null;if(again){again=false;sync()}});
}
async function exportData(){
  await ready;
  const out={};COLS.forEach(c=>out[c]=snap(c).docs.map(d=>({id:d.id,...d.data()})));
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:"application/json"}));
  a.download="fiches-sauvegarde-"+new Date().toISOString().slice(0,10)+".json";a.click();
}
async function importData(file){
  const o=JSON.parse(await file.text());
  for(const c of COLS)for(const {id,...d} of o[c]||[])await write(c,id,d,false);
  COLS.forEach(emit);
}
window.addEventListener("DOMContentLoaded",()=>{
  const bar=document.createElement("div");bar.style.cssText="max-width:640px;margin:-130px auto 0;padding:0 16px 140px;text-align:center;font-size:13px;color:var(--mute)";
  bar.innerHTML='<p id="syncmsg"></p><button class="lnk" id="log"></button> <button class="lnk" id="exp">Exporter</button> <label class="lnk">Importer une sauvegarde<input type="file" id="bk" accept=".json" hidden></label>';
  document.querySelector(".wrap").after(bar);
  const btn=bar.querySelector("#log"),label=()=>{btn.hidden=!on;btn.textContent=session?"Se déconnecter":"Se connecter"};label();
  btn.onclick=async()=>{
    if(session){session=null;localStorage.removeItem("sb");label();return sync()}
    const box=document.createElement("form");box.className="sheet";
    box.innerHTML='<p class="t">Connexion</p><input class="inp" type="email" placeholder="E-mail" autocomplete="username" required><input class="inp" type="password" placeholder="Mot de passe" autocomplete="current-password" required><p style="margin:-8px 0 8px;text-align:right"><button type="button" class="lnk" id="eye" aria-pressed="false">Afficher le mot de passe</button></p><p class="msg"></p><button class="btn3 wide">Se connecter</button><button type="button" class="lnk">Annuler</button>';
    document.body.appendChild(box);
    box.querySelector(".lnk:not(#eye)").onclick=()=>box.remove();
    const eye=box.querySelector("#eye");eye.onclick=()=>{const i=box.querySelectorAll("input")[1],show=i.type=="password";i.type=show?"text":"password";eye.textContent=(show?"Masquer":"Afficher")+" le mot de passe";eye.setAttribute("aria-pressed",show)};
    box.onsubmit=async e=>{e.preventDefault();const [m,p]=box.querySelectorAll("input");
      try{await auth("password",{email:m.value,password:p.value});box.remove();label();cursor="";sync()}
      catch(x){box.querySelector(".msg").textContent="Connexion impossible : vérifie l’e-mail, le mot de passe et le réseau."}};
  };
  bar.querySelector("#exp").onclick=exportData;
  bar.querySelector("#bk").onchange=e=>{const f=e.target.files[0];if(f)importData(f).then(()=>say("Sauvegarde importée")).catch(()=>say("Fichier illisible"));e.target.value=""};
  sync();
});
window.addEventListener("online",sync);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
setInterval(()=>{if(!document.hidden)sync()},60000);
const assets={upload:blob=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok({id:f.result});f.readAsDataURL(blob)})};
window.claude={use:async n=>n=="db"?db:assets};
navigator.storage&&navigator.storage.persist&&navigator.storage.persist();
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js");
})();
