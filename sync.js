/* Stockage local (IndexedDB, hors ligne) + synchronisation Supabase */
(()=>{
const C=window.CONFIG||{},on=!!(C.url&&C.key),COLS=["folders","decks","cards","pre","log","meta","scenes"];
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
const ST={s:"off",msg:""};
function setState(s,msg){ST.s=s;ST.msg=msg;window.dispatchEvent(new CustomEvent("syncstate",{detail:ST}))}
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
  if(!on)return setState("off","Serveur non configuré : tes fiches restent sur cet appareil");
  if(!session)return setState("off","Non connecté : tes fiches restent sur cet appareil");
  if(running){again=true;return}
  setState("syncing","Synchronisation…");
  running=ready.then(pull).then(push).then(()=>setState("ok","Synchronisé à "+new Date().toLocaleTimeString("fr",{hour:"2-digit",minute:"2-digit"})))
    .catch(e=>setState("err",e.status==400?"Session expirée : reconnecte-toi":"Hors ligne ou serveur indisponible : les modifications seront envoyées plus tard"))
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
window.Sync={state:ST,configured:on,get signedIn(){return !!session},
  email(){try{return JSON.parse(atob(session.access.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).email||""}catch(e){return""}},
  async signIn(email,pw){await auth("password",{email,password:pw});cursor="";sync()},
  signOut(){session=null;localStorage.removeItem("sb");sync()},
  now:sync,exportData,importData};
window.addEventListener("DOMContentLoaded",()=>sync());
window.addEventListener("online",sync);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
setInterval(()=>{if(!document.hidden)sync()},60000);
const assets={upload:blob=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok({id:f.result});f.readAsDataURL(blob)})};
window.claude={use:async n=>n=="db"?db:assets};
navigator.storage&&navigator.storage.persist&&navigator.storage.persist();
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js");
})();
