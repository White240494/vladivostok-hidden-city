(()=>{"use strict";
const ROOT="./world/",TILE_ROOT=ROOT+"tiles/";
const pointInRing=(x,z,ring)=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(((a[1]>z)!==(b[1]>z))&&(x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]))inside=!inside;}return inside;};
window.VladWorld={async load(scene){
 const setStatus=value=>{const el=document.getElementById("worldStatus");if(el)el.textContent=value;};
 const withTimeout=(promise,ms,label)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(label+" — превышено время ожидания "+Math.round(ms/1000)+" сек.")),ms))]);
 setStatus("Подключение к данным города…");
 const read=async path=>{const r=await withTimeout(fetch(ROOT+path,{cache:"no-cache"}),20000,"Загрузка "+path);if(!r.ok)throw new Error("Нет файла "+ROOT+path+" (HTTP "+r.status+")");return withTimeout(r.json(),20000,"Чтение "+path);};
 const [index,map,config]=await Promise.all([read("tiles/tiles.json"),read("map.json"),read("config.json")]);
 setStatus("Данные города получены · "+index.tiles.length+" тайлов. Подготовка графики…");
 if(!index.tiles||!index.tiles.length)throw new Error("Пустой список городских тайлов");
 // Optimized city tiles share one PBR material library instead of embedding duplicate textures.
 const sharedMaterials=new Map();
 let materialLibrary=null;
 try{
  setStatus("Загрузка облегчённых PBR-материалов…");
  materialLibrary=await withTimeout(BABYLON.SceneLoader.LoadAssetContainerAsync(TILE_ROOT,"materials-mobile.glb",scene),25000,"PBR-материалы");
  materialLibrary.addAllToScene();
  for(const material of materialLibrary.materials)sharedMaterials.set(material.name,material);
  for(const mesh of materialLibrary.meshes){mesh.setEnabled(false);mesh.isPickable=false;}
  const status=document.getElementById("worldStatus");if(status)status.textContent="PBR-материалы загружены · "+sharedMaterials.size;
 }catch(error){console.warn("Shared PBR material library could not be loaded:",error);setStatus("PBR-библиотека пропущена · загружаем геометрию города…");}
 const tiles=index.tiles.map(t=>({...t,state:"idle",container:null})),loaded=new Map(),pending=new Map(),queue=[];
 let active=0,disposed=false;
 const distance=(t,p)=>Math.hypot(Math.max(t.min[0]-p.x,0,p.x-t.max[0]),Math.max(t.min[2]-p.z,0,p.z-t.max[2]));
 const loadTile=async tile=>{
  if(disposed||loaded.has(tile.id))return;
  if(pending.has(tile.id))return pending.get(tile.id);
  tile.state="loading";
  const promise=(async()=>{
   try{
    setStatus(tile.id==="base"?"Загрузка базовой геометрии города…":"Загрузка района: "+tile.id);
    const container=await withTimeout(BABYLON.SceneLoader.LoadAssetContainerAsync(TILE_ROOT,tile.id+".glb",scene),45000,"Городской тайл "+tile.id);
    if(disposed){container.dispose();return;}
    container.addAllToScene();
    for(const mesh of container.meshes){
     if(!mesh||!mesh.getTotalVertices||!mesh.getTotalVertices())continue;
     const current=mesh.material;
     if(current&&sharedMaterials.has(current.name))mesh.material=sharedMaterials.get(current.name);
     mesh.receiveShadows=true;mesh.isPickable=false;mesh.checkCollisions=false;mesh.computeWorldMatrix(true);
     const shadow=scene.metadata&&scene.metadata.shadowGenerator;
     if(shadow&&/Building|Landmark|Bridge|Tree/.test(mesh.name))shadow.addShadowCaster(mesh,true);
     if(mesh.freezeWorldMatrix)mesh.freezeWorldMatrix();
    }
    const shadow=scene.metadata&&scene.metadata.shadowGenerator;
    const shadowMap=shadow&&shadow.getShadowMap();
    if(shadowMap)shadowMap.refreshRate=BABYLON.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    tile.container=container;tile.state="loaded";loaded.set(tile.id,tile);
   }catch(error){tile.state="idle";throw error;}
   finally{pending.delete(tile.id);}
  })();
  pending.set(tile.id,promise);return promise;
 };
 const pump=()=>{while(active<2&&queue.length){const tile=queue.shift();if(loaded.has(tile.id)||pending.has(tile.id))continue;active++;loadTile(tile).catch(error=>console.warn("City tile failed:",tile.id,error)).finally(()=>{active--;pump();});}};
 const enqueue=tile=>{if(!loaded.has(tile.id)&&!pending.has(tile.id)&&!queue.some(q=>q.id===tile.id))queue.push(tile);};
 const heightAt=(x,z)=>{
  const t=map.terrain;if(!t||!t.dm||!t.n)return 0;
  const fx=Math.max(0,Math.min(t.n-1.00001,(x-t.x0)/t.step)),fz=Math.max(0,Math.min(t.n-1.00001,(z-t.z0)/t.step));
  const ix=Math.floor(fx),iz=Math.floor(fz),tx=fx-ix,tz=fz-iz,at=(row,col)=>t.dm[row*t.n+col]/10;
  const a=at(iz,ix)*(1-tx)+at(iz,ix+1)*tx,b=at(iz+1,ix)*(1-tx)+at(iz+1,ix+1)*tx;
  return a*(1-tz)+b*tz;
 };
 const isBlocked=(x,z,radius=.4)=>{
  const bounds=map.bounds||[-300,-300,300,300];
  if(x<bounds[0]+radius||z<bounds[1]+radius||x>bounds[2]-radius||z>bounds[3]-radius)return true;
  const samples=[[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]];
  for(const ring of map.buildings||[])if(samples.some(([dx,dz])=>pointInRing(x+dx,z+dz,ring)))return true;
  return false;
 };
 let lastStreamPosition=null,lastStreamAt=0;
 const update=(position,force=false)=>{
  if(disposed)return;
  const now=performance.now();
  if(!force&&lastStreamPosition&&Math.hypot(position.x-lastStreamPosition.x,position.z-lastStreamPosition.z)<14&&now-lastStreamAt<850)return;
  lastStreamPosition={x:position.x,z:position.z};lastStreamAt=now;
  const needed=tiles.filter(t=>t.id!=="base"&&distance(t,position)<115).sort((a,b)=>distance(a,position)-distance(b,position));
  for(const t of needed.slice(0,12))enqueue(t);
  for(const t of tiles){
   if(t.id==="base"||t.state!=="loaded"||distance(t,position)<185)continue;
   const shadow=scene.metadata&&scene.metadata.shadowGenerator;
   if(shadow)for(const mesh of t.container.meshes)if(mesh&&mesh.getTotalVertices&&mesh.getTotalVertices())shadow.removeShadowCaster(mesh);
   const shadowMap=shadow&&shadow.getShadowMap();
   if(shadowMap)shadowMap.refreshRate=BABYLON.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
   t.container.removeAllFromScene();t.container.dispose();t.container=null;t.state="idle";loaded.delete(t.id);
  }
  pump();
 };
 const base=tiles.find(t=>t.id==="base");if(!base)throw new Error("В карте нет базового тайла base.glb");
 setStatus("Загрузка города: рельеф, дороги и здания…");
 await loadTile(base);
 const spawn=config.spawn||{x:0,z:0,heading:0};
 const first=tiles.filter(t=>t.id!=="base"&&distance(t,{x:spawn.x,z:spawn.z})<115).sort((a,b)=>distance(a,spawn)-distance(b,spawn)).slice(0,4);
 await Promise.all(first.map(loadTile));update({x:spawn.x,z:spawn.z});
 setStatus("Город загружен · OpenStreetMap");
 const attribution=document.getElementById("attribution");if(attribution)attribution.textContent=map.attribution||config.attribution||"© OpenStreetMap contributors";
 return{map,config,spawn,tiles,update,heightAt,isBlocked,dispose(){disposed=true;for(const t of loaded.values()){t.container.removeAllFromScene();t.container.dispose();}loaded.clear();queue.length=0;}};
}};
})();