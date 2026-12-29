(()=>{
"use strict";
const canvas=document.getElementById("game");
const engine=new BABYLON.Engine(canvas,true,{preserveDrawingBuffer:false,stencil:true});
let scene,camera,player,car,driving=false,nearby=null,found=0,toastTimer,lastPos;
const keys=Object.create(null),spots=[],solids=[];
const V=(x,y,z)=>new BABYLON.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const textureCache=new Map();
function surfaceTexture(kind){
 if(textureCache.has(kind))return textureCache.get(kind);
 const tex=new BABYLON.DynamicTexture("surface_"+kind,{width:512,height:512},scene,false);
 const ctx=tex.getContext();
 const palettes={
  asphalt:["#34383a","#414648"],concrete:["#8b8b85","#aaa9a1"],
  facade:["#b5aea2","#c4bbae"],grass:["#53634a","#71805d"],
  earth:["#51483b","#665846"],roof:["#343638","#55504a"],
  water:["#355e70","#527b89"]
 };
 const p=palettes[kind]||palettes.concrete;
 ctx.fillStyle=p[0];ctx.fillRect(0,0,512,512);
 if(kind==="water"){
  for(let i=0;i<180;i++){ctx.strokeStyle=i%2?"#8eabb0":"#244c5d";ctx.globalAlpha=.12+Math.random()*.18;ctx.lineWidth=1+Math.random()*3;ctx.beginPath();const y=Math.random()*512;ctx.moveTo(0,y);ctx.lineTo(512,y+(Math.random()-.5)*12);ctx.stroke()}
 }else{
  for(let i=0;i<6500;i++){
   const v=Math.random();ctx.globalAlpha=.08+Math.random()*.2;
   ctx.fillStyle=v>.5?p[1]:"#171a18";
   const size=kind==="grass"?1+Math.random()*5:1+Math.random()*2.5;
   ctx.fillRect(Math.random()*512,Math.random()*512,size,size);
  }
  if(kind==="facade"||kind==="concrete"){
   ctx.globalAlpha=.12;ctx.strokeStyle="#ffffff";ctx.lineWidth=1;
   for(let y=0;y<512;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y);ctx.stroke()}
  }
 }
 ctx.globalAlpha=1;tex.update(false);
 tex.wrapU=BABYLON.Texture.WRAP_ADDRESSMODE;tex.wrapV=BABYLON.Texture.WRAP_ADDRESSMODE;
 tex.uScale=kind==="asphalt"||kind==="concrete"?5:2;tex.vScale=tex.uScale;
 textureCache.set(kind,tex);return tex;
}
function mat(name,color,emissive=false,textureKind=null){
 const m=new BABYLON.PBRMaterial(name,scene);
 m.albedoColor=BABYLON.Color3.FromHexString(color);
 m.metallic=0.02;m.roughness=.88;
 if(textureKind)m.albedoTexture=surfaceTexture(textureKind);
 if(emissive){m.emissiveColor=m.albedoColor.scale(.55);m.roughness=.35}
 return m;
}
function box(name,pos,size,material,rotation=0){
 const b=BABYLON.MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2]},scene);
 b.position=V(...pos);b.material=material;b.rotation.y=rotation;return b;
}
function cylinder(name,pos,diameter,height,material){
 const c=BABYLON.MeshBuilder.CreateCylinder(name,{diameter,height,tessellation:12},scene);
 c.position=V(...pos);c.material=material;return c;
}
function addSolid(x,z,w,d){solids.push({x,z,w,d});}
function makeBuilding(x,z,w,d,h,n,angle=0){
 const palette=["#b6b0a4","#8c9698","#b8a18a","#777f82","#c4b8a4","#9d9a91"];
 const wall=mat("facade"+n,palette[n%palette.length],false,"facade");
 const glass=mat("windowGlass"+n,"#263d4a");
 const frame=mat("windowFrame"+n,"#d1c9b8");
 const body=box("apartmentBlock",[x,h/2,z],[w,h,d],wall,angle);
 addSolid(x,z,w*.94,d*.94);
 box("roof",[x,h+.12,z],[w+.35,.24,d+.35],mat("roof"+n,n%2?"#42494b":"#56524d"),angle);
 const floors=Math.floor(h/2.8);
 for(let floor=0;floor<floors;floor++){
  const y=2+floor*2.7;
  for(let col=0;col<Math.floor(w/2.5);col++){
   const localX=-w/2+1.25+col*2.5;
   const wx=x+localX*Math.cos(angle),wz=z-localX*Math.sin(angle);
   const win=box("window",[wx,y,wz-d/2-.025],[1.05,1.35,.055],glass,angle);
   box("sill",[wx,y-.72,wz-d/2-.08],[1.18,.09,.13],frame,angle);
  }
 }
 // Подъездная дверь и козырёк
 const doorX=x-w*.28*Math.cos(angle),doorZ=z+w*.28*Math.sin(angle);
 box("entranceDoor",[doorX,1.05,doorZ-d/2-.06],[1.1,2.1,.12],mat("door"+n,"#39464a"),angle);
 box("entranceAwning",[doorX,2.2,doorZ-d/2-.28],[2,.16,.75],mat("awning"+n,"#626b6b"),angle);
 return body;
}
function makeTree(x,z){
 const trunk=cylinder("treeTrunk",[x,1,z],.34,2,mat("bark","#514334"));
 const crown=BABYLON.MeshBuilder.CreateSphere("treeCrown",{diameter:2.7,segments:7},scene);
 crown.position=V(x,2.8,z);crown.material=mat("leaves","#536b50");
}
function makeLamp(x,z){
 const pole=cylinder("lampPole",[x,2.2,z],.12,4.4,mat("lampMetal","#303a3d"));
 const arm=box("lampArm",[x+.55,4.25,z],[1.2,.09,.1],mat("lampMetal2","#303a3d"));
 const bulb=BABYLON.MeshBuilder.CreateSphere("lampBulb",{diameter:.32},scene);
 bulb.position=V(x+1.05,4.2,z);bulb.material=mat("lampLight","#f5d89b",true);
}
function makeCar(x,z,color="#496b7b",angle=-Math.PI/2){
 const root=new BABYLON.TransformNode("carRoot",scene);
 const paint=mat("carPaint"+spots.length,color),glass=mat("carGlass","#182a34"),rubber=mat("rubber","#17191b");
 paint.metallic=.42;paint.roughness=.32;glass.metallic=.18;glass.roughness=.18;
 const body=box("carBody",[0,0,0],[2.15,.72,4.1],paint);body.parent=root;body.position.y=.85;
 const cabin=box("carCabin",[0,0,0],[1.65,.85,2.05],glass);cabin.parent=root;cabin.position.set(0,1.55,-.25);
 for(const side of [-1,1])for(const end of [-1,1]){
  const wheel=BABYLON.MeshBuilder.CreateCylinder("carWheel",{diameter:.78,height:.28,tessellation:14},scene);
  wheel.rotation.z=Math.PI/2;wheel.parent=root;wheel.position.set(side*1.08,.48,end*1.35);wheel.material=rubber;
 }
 root.position=V(x,0,z);root.rotation.y=angle;
 return root;
}
function makeRoads(){
 const asphalt=mat("asphalt","#343a3d",false,"asphalt"),concrete=mat("concrete","#858786",false,"concrete"),paint=mat("roadPaint","#d1c7a8");
 box("cityGround",[0,-.42,0],[190,.5,190],mat("ground","#65705f",false,"grass"));
 // Улицы сеткой и широкие тротуары
 for(const x of [-60,-20,20,60]){
  box("streetX",[x,-.12,0],[11,.18,180],asphalt);
  box("sidewalkX1",[x-6,.02,0],[1.5,.22,180],concrete);
  box("sidewalkX2",[x+6,.02,0],[1.5,.22,180],concrete);
  for(let z=-82;z<85;z+=13)box("laneMark",[x,.0,z],[.13,.025,5],paint);
 }
 for(const z of [-60,-20,20,60]){
  box("streetZ",[0,-.11,z],[180,.18,11],asphalt);
  box("sidewalkZ1",[0,.02,z-6],[180,.22,1.5],concrete);
  box("sidewalkZ2",[0,.02,z+6],[180,.22,1.5],concrete);
 }
 // Пешеходные переходы
 for(const x of [-60,-20,20,60])for(let i=-4;i<=4;i++)
  box("crosswalk",[x+i*1.15,.005,-13],[.65,.035,3.8],paint);
}
function makeCourtyards(){
 const grass=mat("yardGrass","#66745c",false,"grass"),path=mat("yardPath","#777b76",false,"concrete"),fence=mat("yardFence","#505b5d");
 // Двор между жилыми домами
 for(const [x,z] of [[-40,-40],[0,-40],[40,-40],[-40,0],[40,0],[-40,40],[0,40],[40,40]]){
  box("courtyardGrass",[x,.015,z],[23,.08,23],grass);
  box("courtyardPath",[x,.07,z+7],[2,.08,12],path);
  for(let i=-2;i<=2;i++){makeTree(x+i*4,z-5);makeTree(x+i*4,z+5)}
  // лавочки
  for(const bx of [-7,7]){
   box("benchSeat",[x+bx,.55,z],[2,.16,.55],mat("benchWood","#765a42"));
   box("benchLeg1",[x+bx-.7,.27,z],[.12,.55,.12],fence);
   box("benchLeg2",[x+bx+.7,.27,z],[.12,.55,.12],fence);
  }
 }
}
function makeCity(){
 // Несколько характерных для Владивостока кварталов: плотная застройка, дворы и вид на бухту.
 let n=0;
 const buildings=[
 [-40,-48,19,17,20,0],[-1,-48,18,17,27,0],[39,-48,19,17,16,0],
 [-40,-8,19,17,24,0],[40,-8,19,17,21,0],
 [-40,32,19,17,17,0],[-1,32,18,17,23,0],[39,32,19,17,19,0],
 [-80,-28,13,22,14,0],[80,28,13,22,18,0],[-80,48,13,18,16,0],[80,-48,13,18,15,0]
 ];
 for(const b of buildings)makeBuilding(...b,n++);
 const warehouse=mat("warehouse","#777b76");
 box("garageRow",[-72,2,-3],[13,4,35],warehouse);
 for(let z=-17;z<15;z+=5)box("garageDoor",[-65.42,1.4,z],[.08,2.5,4],mat("garageDoorMat","#3d4849"));
 makeCourtyards();
 for(let x=-85;x<=85;x+=17){makeLamp(x,-12);makeLamp(x,12)}
 // Портовая вода и дальний склон
 const water=mat("bayWater","#527986",false,"water");
 box("goldenHornBay",[0,-.25,112],[190,.18,36],water);
 const hill=mat("distantHill","#52665a");
 for(let i=0;i<8;i++)box("hillside",[ -82+i*23,5+i%3*3,88+i*2],[27,14+i%3*5,18],hill);
}
function addCache(type,title,description,x,z){
 const metal=mat("cacheMetal","#687477"),dark=mat("cacheDark","#242a2b"),bright=mat("cacheHint","#e0a35c",true);
 let anchor;
 if(type==="stone"){
  anchor=BABYLON.MeshBuilder.CreateSphere("looseStone",{diameter:1},scene);anchor.scaling.set(1.25,.48,.9);anchor.position=V(x,.32,z);anchor.material=mat("stone","#777b76");
  box("stoneEdge",[x,.08,z],[1.9,.12,1.4],dark);
 }else if(type==="magnet"){
  box("railingPost",[x,.85,z],[.12,1.7,.12],metal);
  box("railingBar",[x,.95,z],[2.3,.12,.12],metal);
  anchor=box("magneticContainer",[x,.55,z-.15],[.42,.24,.3],bright);
 }else if(type==="bin"){
  cylinder("binBody",[x,.65,z],1,1.3,mat("binGreen","#455e54"));
  cylinder("binLid",[x,1.34,z],1.08,.14,metal);
  anchor=box("binHandle",[x,1.46,z],[.32,.08,.12],dark);
 }else if(type==="buried"){
  const mound=BABYLON.MeshBuilder.CreateSphere("earthMound",{diameter:1.5,segments:8},scene);mound.scaling.y=.25;mound.position=V(x,.12,z);mound.material=mat("freshEarth","#554b3b");
  anchor=BABYLON.MeshBuilder.CreateCylinder("buriedMarker",{diameter:.3,height:.12},scene);anchor.position=V(x,.25,z);anchor.material=bright;
 }else{
  box("porchWall",[x,.9,z],[3,1.8,.22],mat("porchWall","#8d8a80"));
  box("mailbox",[x,.95,z-.2],[.55,.65,.3],mat("mailbox","#53636a"));
  anchor=box("mailSlot",[x,1.05,z-.39],[.25,.08,.025],bright);
 }
 spots.push({type,title,description,x,z,anchor,found:false});
}
function build(){
 scene=new BABYLON.Scene(engine);
 scene.clearColor=new BABYLON.Color4(.58,.68,.75,1);
 scene.fogMode=BABYLON.Scene.FOGMODE_EXP2;scene.fogDensity=.0018;scene.fogColor=new BABYLON.Color3(.58,.68,.75);
 scene.imageProcessingConfiguration.toneMappingEnabled=true;
 scene.imageProcessingConfiguration.toneMappingType=BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
 scene.imageProcessingConfiguration.exposure=1.05;
 scene.imageProcessingConfiguration.contrast=1.18;
 const hemi=new BABYLON.HemisphericLight("sky",V(0,1,0),scene);hemi.intensity=.48;
 hemi.groundColor=new BABYLON.Color3(.28,.30,.27);
 const sun=new BABYLON.DirectionalLight("sun",V(-.55,-1,.38),scene);
 sun.position=V(35,65,-28);sun.intensity=2.15;
 sun.diffuse=new BABYLON.Color3(1,.91,.78);
 sun.shadowMinZ=1;sun.shadowMaxZ=180;
 const shadows=new BABYLON.ShadowGenerator(2048,sun);
 shadows.useBlurExponentialShadowMap=true;shadows.blurKernel=24;
 shadows.bias=.0005;shadows.normalBias=.025;
 scene.metadata={shadowGenerator:shadows};
 makeRoads();makeCity();
 player=BABYLON.MeshBuilder.CreateCapsule("player",{height:1.8,radius:.38},scene);
 player.position=V(-4,.95,-4);player.material=mat("playerJacket","#bd8d61");
 camera=new BABYLON.ArcRotateCamera("camera",-Math.PI/2,1.15,8,player.position,scene);
 camera.attachControl(canvas,true);camera.lowerRadiusLimit=4;camera.upperRadiusLimit=15;camera.wheelPrecision=55;
 camera.lowerBetaLimit=.35;camera.upperBetaLimit=1.48;camera.panningSensibility=0;
 car=makeCar(0,0,"#496b7b",-Math.PI/2);
 makeCar(-22,-18,"#9a493b",0);makeCar(45,42,"#d0c5a5",Math.PI);
 addCache("stone","Под камнем","Во дворе что-то спрятано под расшатанной плитой.",-5,-4);
 addCache("magnet","Магнитный тайник","Небольшой контейнер закреплён на металлических перилах.",-34,4);
 addCache("bin","Старая урна","Внутри обнаружилась забытая кем-то находка.",8,5);
 addCache("buried","Прикоп","Небольшой холмик земли выглядит подозрительно.",-48,20);
 addCache("porch","Секрет подъезда","За старым почтовым ящиком лежит свёрток.",34,-18);
 scene.onBeforeRenderObservable.add(update);
 // Настраиваем тени после создания всей геометрии.
 for(const mesh of scene.meshes){
  if(mesh.getTotalVertices&&mesh.getTotalVertices()>0){
   mesh.receiveShadows=true;
   if(mesh.name!=="ground"&&mesh.name!=="goldenHornBay")shadows.addShadowCaster(mesh,true);
  }
 }
 // Постобработка: сглаживание, мягкое свечение и цветокоррекция.
 const pipeline=new BABYLON.DefaultRenderingPipeline("cinematic",true,scene,[camera]);
 pipeline.fxaaEnabled=true;
 pipeline.samples=4;
 pipeline.bloomEnabled=true;pipeline.bloomThreshold=.82;
 pipeline.bloomWeight=.12;pipeline.bloomKernel=48;
 pipeline.imageProcessingEnabled=true;
 pipeline.imageProcessing.toneMappingEnabled=true;
 pipeline.imageProcessing.toneMappingType=BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
 pipeline.imageProcessing.exposure=1.05;pipeline.imageProcessing.contrast=1.18;
}
function notify(text){
 const e=document.getElementById("toast");e.textContent=text;e.classList.add("show");
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove("show"),2800);
}
function blocked(pos,radius){
 if(Math.abs(pos.x)>88||Math.abs(pos.z)>88)return true;
 return solids.some(s=>Math.abs(pos.x-s.x)<s.w/2+radius&&Math.abs(pos.z-s.z)<s.d/2+radius);
}
function drawMap(){
 const c=document.getElementById("minimap"),ctx=c.getContext("2d");
 ctx.clearRect(0,0,160,160);ctx.fillStyle="#26343a";ctx.fillRect(0,0,160,160);
 ctx.fillStyle="#65716a";
 for(const x of [-60,-20,20,60])ctx.fillRect(80+x*.72-3,0,6,160);
 for(const z of [-60,-20,20,60])ctx.fillRect(0,80+z*.72-3,160,6);
 ctx.fillStyle="#9c9b8e";
 for(const s of spots){if(!s.found){ctx.beginPath();ctx.arc(80+s.x*.72,80+s.z*.72,3,0,Math.PI*2);ctx.fill()}}
 const p=driving?car.position:player.position;
 ctx.fillStyle="#f1ad5f";ctx.beginPath();ctx.arc(80+p.x*.72,80+p.z*.72,4.5,0,Math.PI*2);ctx.fill();
}
function update(){
 const dt=Math.min(engine.getDeltaTime()/1000,.04);
 if(driving){
  const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
  const steer=(keys.KeyA||keys.ArrowLeft?1:0)-(keys.KeyD||keys.ArrowRight?1:0);
  if(forward){
   car.rotation.y+=steer*dt*1.55*(forward>0?1:-1);
   const direction=V(Math.sin(car.rotation.y),0,Math.cos(car.rotation.y));
   const next=car.position.add(direction.scale(forward*dt*14));
   if(!blocked(next,1.2))car.position.copyFrom(next);
  }
  camera.target=car.position.add(V(0,1,0));
 }else{
  const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
  const side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  if(forward||side){
   const f=V(Math.sin(camera.alpha),0,Math.cos(camera.alpha));
   const r=V(Math.cos(camera.alpha),0,-Math.sin(camera.alpha));
   const move=f.scale(forward).add(r.scale(side)).normalize();
   const next=player.position.add(move.scale(dt*(keys.ShiftLeft||keys.ShiftRight?7:4.2)));
   if(!blocked(next,.45))player.position.copyFrom(next);
   player.rotation.y=Math.atan2(move.x,move.z);
  }
  camera.target=player.position.add(V(0,.7,0));
 }
 const pos=driving?car.position:player.position;
 let best=null,dist=3.2;
 if(!driving)for(const s of spots){if(s.found)continue;const d=Math.hypot(pos.x-s.x,pos.z-s.z);if(d<dist){best=s;dist=d}}
 nearby=best;
 const prompt=document.getElementById("prompt");
 prompt.classList.toggle("hidden",!nearby);
 if(nearby)prompt.textContent="E — осмотреть: "+nearby.title;
 drawMap();
}
function interact(){
 if(driving){
  driving=false;player.position=car.position.add(V(2,0,0));player.position.y=.95;
  camera.radius=8;document.getElementById("mode").textContent="ПЕШКОМ";notify("Вы вышли из автомобиля.");return;
 }
 if(nearby){
  nearby.found=true;nearby.anchor.dispose();found++;
  document.getElementById("finds").textContent="НАХОДКИ: "+found+" / "+spots.length;
  notify("Найдено: "+nearby.title+". "+nearby.description);
  if(found===spots.length)notify("Район обследован! Все находки собраны.");
 }
}
window.addEventListener("keydown",e=>{
 keys[e.code]=true;
 if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code))e.preventDefault();
 if(e.code==="KeyE"&&!e.repeat)interact();
 if(e.code==="KeyF"&&!e.repeat){
  if(driving){interact();}
  else if(BABYLON.Vector3.Distance(player.position,car.position)<4){
   driving=true;camera.radius=11;document.getElementById("mode").textContent="ЗА РУЛЁМ";notify("Вы за рулём. WASD — газ, тормоз и поворот.");
  }else notify("Подойдите к синему автомобилю, чтобы сесть за руль.");
 }
});
window.addEventListener("keyup",e=>keys[e.code]=false);
window.addEventListener("blur",()=>{for(const k in keys)keys[k]=false});
document.getElementById("startButton").addEventListener("click",()=>{
 document.getElementById("start").classList.add("hidden");
 document.getElementById("hud").classList.remove("hidden");
 notify("Добро пожаловать! Осмотритесь во дворе и найдите первую находку.");
});
build();
engine.runRenderLoop(()=>scene.render());
window.addEventListener("resize",()=>engine.resize());
})();