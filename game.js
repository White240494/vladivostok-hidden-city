(()=>{
"use strict";
const canvas=document.getElementById("game");
const engine=new BABYLON.Engine(canvas,true,{preserveDrawingBuffer:false,stencil:false,antialias:false,powerPreference:"high-performance"});
// Render at CSS resolution first; an adaptive scaler below raises the scale only if FPS drops.
engine.setHardwareScalingLevel(1);
let adaptiveScale=1,lastPerfCheck=0,lastMapDraw=0;
let scene,camera,player,car,cityWorld=null,driving=false,nearby=null,found=0,toastTimer,lastPos;
const keys=Object.create(null),spots=[],solids=[];
const V=(x,y,z)=>new BABYLON.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const textureCache=new Map();
function surfaceTexture(kind){
 if(textureCache.has(kind))return textureCache.get(kind);
 const tex=new BABYLON.DynamicTexture("surface_"+kind,{width:1024,height:1024},scene,false);
 const ctx=tex.getContext();
 const palettes={
  asphalt:["#55595b","#414649"],concrete:["#aaa69e","#c1bbb0"],
  facade:["#c8bfb2","#b5aa9d"],grass:["#657b53","#829264"],
  earth:["#655342","#806b53"],roof:["#45494a","#62615b"],
  water:["#527b89","#7c9da5"]
 };
 const p=palettes[kind]||palettes.concrete;
 const gradient=ctx.createLinearGradient(0,0,1024,1024);
 gradient.addColorStop(0,p[0]);gradient.addColorStop(.52,p[1]);gradient.addColorStop(1,p[0]);
 ctx.fillStyle=gradient;ctx.fillRect(0,0,1024,1024);
 let seed=kind.split("").reduce((v,c)=>v+c.charCodeAt(0),17);
 const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 if(kind==="asphalt"){
  for(let i=0;i<34;i++){
   const x=rand()*1024,y=rand()*1024,w=45+rand()*190,h=18+rand()*70;
   ctx.fillStyle=i%2?"#343a3d":"#747678";ctx.globalAlpha=.12+rand()*.10;
   ctx.beginPath();ctx.ellipse(x,y,w,h,rand()*Math.PI,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=.25;ctx.strokeStyle="#252a2c";ctx.lineWidth=2;
  for(let i=0;i<9;i++){
   let x=rand()*1024,y=rand()*1024;ctx.beginPath();ctx.moveTo(x,y);
   for(let j=0;j<5;j++){x+=(rand()-.5)*60;y+=15+rand()*35;ctx.lineTo(x,y)}
   ctx.stroke();
  }
 }else if(kind==="grass"){
  for(let i=0;i<90;i++){
   const x=rand()*1024,y=rand()*1024,r=18+rand()*75;
   const g=ctx.createRadialGradient(x,y,1,x,y,r);
   g.addColorStop(0,i%2?"#354b32":"#9aa36c");g.addColorStop(1,"#657b53");
   ctx.globalAlpha=.12+rand()*.12;ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=.16;ctx.strokeStyle="#b4b987";ctx.lineWidth=2;
  for(let i=0;i<900;i++){const x=rand()*1024,y=rand()*1024;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*5,y-3-rand()*8);ctx.stroke()}
 }else if(kind==="facade"||kind==="concrete"||kind==="roof"){
  for(let i=0;i<22;i++){
   const x=rand()*1024,y=rand()*1024,r=20+rand()*90;
   const g=ctx.createRadialGradient(x,y,1,x,y,r);
   g.addColorStop(0,"#5a5148");g.addColorStop(1,"transparent");
   ctx.globalAlpha=.035+rand()*.04;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  if(kind==="facade"){
   ctx.globalAlpha=.10;ctx.strokeStyle="#fff";ctx.lineWidth=2;
   for(let y=128;y<1024;y+=256){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1024,y);ctx.stroke()}
  }
 }else if(kind==="water"){
  for(let i=0;i<220;i++){
   const x=rand()*1024,y=rand()*1024;
   ctx.globalAlpha=.06+rand()*.12;ctx.strokeStyle=i%2?"#d3e2df":"#183d50";
   ctx.lineWidth=1+rand()*3;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+30,y-8,x+65,y+8,x+110,y);ctx.stroke();
  }
 }
 ctx.globalAlpha=1;tex.update(false);
 tex.wrapU=BABYLON.Texture.WRAP_ADDRESSMODE;tex.wrapV=BABYLON.Texture.WRAP_ADDRESSMODE;
 tex.anisotropicFilteringLevel=8;
 tex.uScale=kind==="asphalt"?1.5:kind==="grass"?2.2:kind==="facade"?1.2:2;
 tex.vScale=tex.uScale;
 textureCache.set(kind,tex);return tex;
}
function mat(name,color,emissive=false,textureKind=null){
 const m=new BABYLON.PBRMaterial(name,scene);
 m.albedoColor=BABYLON.Color3.FromHexString(color);
 m.metallic=0.02;m.roughness=textureKind==="water"?.28:textureKind==="facade"?.92:.82;
 m.environmentIntensity=1.0;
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
 const palette=["#aaa69e","#899397","#b7a18d","#747e82","#c1b6a5","#96948d"];
 const wall=mat("facade"+n,palette[n%palette.length],false,"facade");
 const glass=mat("windowGlass"+n,"#263d49"),frame=mat("windowFrame"+n,"#d0c9bd");
 glass.metallic=.35;glass.roughness=.12;glass.alpha=.92;
 const trim=mat("facadeTrim"+n,"#777873"),metal=mat("balconyMetal"+n,"#343b3c");
 const concreteTrim=mat("concreteTrim"+n,"#c0b9ab",false,"concrete");
 const body=box("apartmentBlock",[x,h/2,z],[w,h,d],wall,angle);
 addSolid(x,z,w*.94,d*.94);
 // цоколь, межэтажные пояса и парапет крыши
 box("buildingPlinth",[x,.48,z],[w+.12,.8,d+.12],trim,angle);
 for(let y=2.85;y<h;y+=2.8)box("floorBelt",[x,y,z],[w+.08,.10,d+.08],concreteTrim,angle);
 box("roof",[x,h+.12,z],[w+.55,.24,d+.55],mat("roof"+n,n%2?"#42494b":"#56524d",false,"roof"),angle);
 box("roofParapetFront",[x,h+.48,z-d/2],[w,.48,.18],trim,angle);
 box("roofParapetBack",[x,h+.48,z+d/2],[w,.48,.18],trim,angle);
 const floors=Math.floor((h-2)/2.8),cols=Math.floor(w/2.5);
 for(let floor=0;floor<floors;floor++){
  const y=2.0+floor*2.7;
  for(let col=0;col<cols;col++){
   const lx=-w/2+1.25+col*2.5;
   const wx=x+lx*Math.cos(angle),wz=z-lx*Math.sin(angle);
   // оконная ниша, рама, стеклопакет и отлив
   box("windowRecess",[wx,y,wz-d/2-.035],[1.36,1.66,.08],trim,angle);
   box("windowGlass",[wx,y,wz-d/2-.09],[1.12,1.42,.045],glass,angle);
   box("windowFrameTop",[wx,y+.76,wz-d/2-.12],[1.3,.09,.10],frame,angle);
   box("windowFrameBottom",[wx,y-.76,wz-d/2-.12],[1.3,.09,.10],frame,angle);
   box("windowFrameLeft",[wx-.61,y,wz-d/2-.12],[.08,1.5,.10],frame,angle);
   box("windowFrameRight",[wx+.61,y,wz-d/2-.12],[.08,1.5,.10],frame,angle);
   box("windowMullion",[wx,y,wz-d/2-.15],[.045,1.42,.04],frame,angle);
   box("windowSill",[wx,y-.86,wz-d/2-.16],[1.48,.10,.24],concreteTrim,angle);
   // случайные балконы на части окон
   if((floor+col+n)%4===0){
    box("balconySlab",[wx,y-.78,wz-d/2-.72],[1.65,.14,1.15],concreteTrim,angle);
    for(let k=0;k<6;k++){
     const bx=wx-.72+k*.288;
     box("balconyRailing",[bx,y-.22,wz-d/2-1.22],[.045,.92,.045],metal,angle);
    }
    box("balconyTopRail",[wx,y+.25,wz-d/2-1.22],[1.55,.055,.055],metal,angle);
    box("balconySideRailL",[wx-.76,y-.22,wz-d/2-.72],[.055,.9,1.0],metal,angle);
    box("balconySideRailR",[wx+.76,y-.22,wz-d/2-.72],[.055,.9,1.0],metal,angle);
   }
   // наружные блоки кондиционеров
   if((floor*3+col+n)%7===0){
    box("airConditioner",[wx+.88,y-.18,wz-d/2-.20],[.48,.34,.28],mat("acBody","#d0d0c8"),angle);
    cylinder("acFan",[wx+.88,y-.18,wz-d/2-.36],.22,.035,metal).rotation.x=Math.PI/2;
   }
  }
 }
 // Боковые и дворовые фасады: координаты рам повёрнуты вместе со стеной.
 for(let floor=0;floor<floors;floor++){
  const y=2.0+floor*2.7;
  const sideCount=Math.max(2,Math.floor(d/3.2));
  for(let col=0;col<sideCount;col++){
   const localZ=-d/2+1.6+col*(d-3.2)/(sideCount-1);
   for(const side of [-1,1]){
    const rot=angle+side*Math.PI/2;
    const cx=x+side*(w/2+.055)*Math.cos(angle)+localZ*Math.sin(angle);
    const cz=z-side*(w/2+.055)*Math.sin(angle)+localZ*Math.cos(angle);
    const at=(u,dy=0,depth=0)=>[cx+u*Math.cos(rot)+depth*Math.sin(rot),y+dy,cz-u*Math.sin(rot)+depth*Math.cos(rot)];
    box("sideWindowRecess",at(0,0,.01),[1.22,1.55,.07],trim,rot);
    box("sideWindowGlass",at(0,0,.075),[1.02,1.30,.045],glass,rot);
    box("sideWindowTop",at(0,.69,.08),[1.18,.08,.08],frame,rot);
    box("sideWindowBottom",at(0,-.69,.08),[1.18,.08,.08],frame,rot);
    box("sideWindowLeft",at(-.55,0,.08),[.07,1.38,.08],frame,rot);
    box("sideWindowRight",at(.55,0,.08),[.07,1.38,.08],frame,rot);
    box("sideWindowSill",at(0,-.80,.15),[1.28,.09,.20],concreteTrim,rot);
   }
  }
  for(let col=0;col<cols;col++){
   const lx=-w/2+1.25+col*2.5;
   const wx=x+lx*Math.cos(angle),wz=z+lx*Math.sin(angle);
   const rot=angle+Math.PI;
   box("rearWindowRecess",[wx,y,wz+d/2+.055],[1.22,1.55,.07],trim,rot);
   box("rearWindowGlass",[wx,y,wz+d/2+.12],[1.02,1.30,.045],glass,rot);
   box("rearWindowTop",[wx,y+.69,wz+d/2+.16],[1.18,.08,.08],frame,rot);
   box("rearWindowBottom",[wx,y-.69,wz+d/2+.16],[1.18,.08,.08],frame,rot);
   box("rearWindowLeft",[wx-.55,y,wz+d/2+.16],[.07,1.38,.08],frame,rot);
   box("rearWindowRight",[wx+.55,y,wz+d/2+.16],[.07,1.38,.08],frame,rot);
  }
 }
 // входная группа с козырьком, ступенями, дверью и боковым остеклением
 const doorX=x-w*.28*Math.cos(angle),doorZ=z+w*.28*Math.sin(angle);
 box("entranceSteps",[doorX,.18,doorZ-d/2-.72],[2.5,.36,1.25],concreteTrim,angle);
 box("entrancePortal",[doorX,1.15,doorZ-d/2-.10],[1.85,2.3,.24],trim,angle);
 box("entranceDoor",[doorX,1.08,doorZ-d/2-.25],[1.12,2.05,.10],mat("door"+n,"#303d42"),angle);
 box("entranceGlass",[doorX-.25,1.15,doorZ-d/2-.32],[.36,1.5,.035],glass,angle);
 cylinder("doorHandle",[doorX+.38,1.05,doorZ-d/2-.36],.07,.42,frame).rotation.z=Math.PI/2;
 box("entranceAwning",[doorX,2.38,doorZ-d/2-.48],[2.5,.16,1.0],mat("awning"+n,"#50595b"),angle);
 for(let k=-1;k<=1;k++)box("awningSupport",[doorX+k*.9,2.0,doorZ-d/2-.20],[.07,.65,.07],metal,angle);
 // водосточные трубы на фасаде
 for(const side of [-1,1]){
  const px=x+side*(w/2-.25);
  cylinder("rainPipe",[px,h/2,z-d/2-.16],.10,h,metal);
  for(let y=1;y<h;y+=2.8)box("pipeBracket",[px,y,z-d/2-.16],[.24,.07,.12],frame,angle);
 }
 return body;
}
function makeTree(x,z){
 const bark=mat("treeBark","#514334"),leafA=mat("leafA","#344d3a"),leafB=mat("leafB","#49664a"),leafC=mat("leafC","#607754");
 cylinder("treeTrunk",[x,1.35,z],.42,2.7,bark);
 for(const side of [-1,1]){
  const branch=cylinder("treeBranch",[x+side*.48,2.25,z],.16,1.45,bark);
  branch.rotation.z=side*.65;
 }
 const clusters=[[-.65,2.9,0,1.8], [.55,3.05,.15,1.9],[0,3.55,-.35,2.1],[0,2.65,.65,1.7],[-.2,3.2,-.75,1.55]];
 clusters.forEach((p,i)=>{
  const crown=BABYLON.MeshBuilder.CreateSphere("treeFoliage",{radius:p[3]/2,subdivisions:2},scene);
  crown.position=V(x+p[0],p[1],z+p[2]);crown.scaling.y=.82;crown.material=[leafA,leafB,leafC][i%3];
 });
}
function makeLamp(x,z){
 const metal=mat("lampMetal","#252d31"),glass=mat("lampGlass","#e5d6aa",true);
 cylinder("lampBase",[x,.18,z],.42,.36,metal);
 cylinder("lampPole",[x,2.25,z],.13,4.5,metal);
 const arm=box("lampArm",[x+.58,4.38,z],[1.25,.10,.12],metal);
 const fixture=box("lampFixture",[x+1.08,4.28,z],[.52,.18,.38],metal);
 const bulb=BABYLON.MeshBuilder.CreateSphere("lampBulb",{diameter:.24,segments:12},scene);
 bulb.position=V(x+1.08,4.17,z);bulb.material=glass;
 const hood=box("lampHood",[x+1.08,4.43,z],[.62,.08,.46],metal);
}
function makeCar(x,z,color="#496b7b",angle=-Math.PI/2){
 const root=new BABYLON.TransformNode("carRoot",scene);
 const paint=mat("carPaint"+spots.length,color),glass=mat("carGlass","#142630"),rubber=mat("rubber","#17191b");
 const chrome=mat("carChrome","#aeb8b8"),lamp=mat("headlamp","#f5e8c7",true),tail=mat("tailLamp","#a72e24",true);
 paint.metallic=.48;paint.roughness=.27;glass.metallic=.22;glass.roughness=.12;
 function part(name,pos,size,material,rot=0){
  const m=box(name,[0,0,0],size,material,rot);m.parent=root;m.position=V(...pos);return m;
 }
 function smoothPart(name,pos,scale,material){
  const m=BABYLON.MeshBuilder.CreateSphere(name,{diameter:2,segments:32},scene);
  m.parent=root;m.position=V(...pos);m.scaling.set(...scale);m.material=material;return m;
 }
 // Скруглённый несущий кузов вместо коробчатого блока.
 smoothPart("carLowerBody",[0,.83,0],[1.0,.38,2.08],paint);
 smoothPart("carHood",[0,1.03,-1.34],[.94,.13,.68],paint);
 smoothPart("carTrunk",[0,1.03,1.43],[.93,.13,.54],paint);
 part("frontBumper",[0,.62,-2.12],[2.08,.24,.20],chrome);
 part("rearBumper",[0,.62,2.12],[2.08,.24,.20],chrome);
 for(const side of [-1,1]){
  part("sideSkirt",[side*1.02,.55,0],[.12,.22,2.7],paint);
  part("sideMirror",[side*1.04,1.38,-.72],[.22,.18,.34],paint);
  part("doorHandleFront",[side*1.025,1.03,-.15],[.035,.07,.24],chrome);
  part("doorHandleRear",[side*1.025,1.03,.82],[.035,.07,.24],chrome);
 }
 // салон и остекление
 smoothPart("carCabin",[0,1.48,-.10],[.79,.40,1.02],glass);
 smoothPart("roof",[0,1.82,-.10],[.75,.075,.84],paint);
 part("windshield",[0,1.58,-1.18],[1.48,.70,.055],glass,-.16);
 part("rearWindow",[0,1.58,.93],[1.45,.68,.055],glass,.16);
 for(const side of [-1,1]){
  part("sideWindowFront",[side*.825,1.58,-.62],[.045,.57,.88],glass);
  part("sideWindowRear",[side*.825,1.58,.48],[.045,.57,.76],glass);
  part("windowPillar",[side*.84,1.58,-.10],[.07,.84,.09],paint);
 }
 // решётка, оптика и номерные таблички
 part("frontGrille",[0,.91,-2.105],[.72,.25,.045],mat("grille","#202729"));
 part("frontPlate",[0,.62,-2.235],[.52,.13,.025],chrome);
 part("rearPlate",[0,.68,2.235],[.52,.13,.025],chrome);
 for(const side of [-1,1]){
  part("headlight",[side*.70,1.02,-2.12],[.42,.22,.07],lamp);
  part("tailLight",[side*.72,1.0,2.12],[.36,.25,.07],tail);
  part("fogLamp",[side*.72,.66,-2.13],[.18,.10,.05],lamp);
 }
 // четыре колеса, резина, диски и ступицы
 for(const side of [-1,1])for(const end of [-1,1]){
  const wheel=BABYLON.MeshBuilder.CreateCylinder("carTyre",{diameter:.76,height:.30,tessellation:24},scene);
  wheel.rotation.z=Math.PI/2;wheel.parent=root;wheel.position.set(side*1.04,.48,end*1.36);wheel.material=rubber;
  const rim=BABYLON.MeshBuilder.CreateCylinder("alloyRim",{diameter:.43,height:.315,tessellation:12},scene);
  rim.rotation.z=Math.PI/2;rim.parent=root;rim.position.set(side*1.04,.48,end*1.36);rim.material=chrome;
  const hub=BABYLON.MeshBuilder.CreateCylinder("wheelHub",{diameter:.16,height:.33,tessellation:12},scene);
  hub.rotation.z=Math.PI/2;hub.parent=root;hub.position.set(side*1.04,.48,end*1.36);hub.material=mat("hubMetal","#59666a");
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
 // люки, ливневые решётки, заплатки и бордюры вдоль улиц
 const iron=mat("streetIron","#343b3e"),patch=mat("asphaltPatch","#292f31",false,"asphalt");
 for(const x of [-60,-20,20,60])for(const z of [-72,-32,8,48,78]){
  cylinder("manhole",[x+3,.015,z],1.05,.045,iron);
  for(let k=0;k<5;k++)box("manholeGroove",[x+3,.042,z-.38+k*.19],[.68,.012,.025],paint);
  box("roadRepairPatch",[x-3,-.015,z+5],[2.8,.025,1.4],patch);
 }
 for(const z of [-60,-20,20,60])for(const x of [-78,-38,2,42,78]){
  box("stormDrain",[x,.035,z-4],[1.1,.07,.38],iron);
  for(let k=-4;k<=4;k++)box("drainSlot",[x+k*.105,.075,z-4],[.035,.015,.32],mat("drainSlotMat","#161c1e"));
 }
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
function findOpenSpot(x,z,radius=1.2,maxRadius=30){
 if(!cityWorld||!cityWorld.isBlocked(x,z,radius))return {x,z};
 for(let d=3;d<=maxRadius;d+=3)for(let a=0;a<Math.PI*2;a+=Math.PI/4){
  const px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
  if(!cityWorld.isBlocked(px,pz,radius))return {x:px,z:pz};
 }
 return {x,z};
}
function addCache(type,title,description,x,z){
 const before=new Set(scene.meshes);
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
 const groundY=cityWorld?cityWorld.heightAt(x,z):0;
 for(const mesh of scene.meshes)if(!before.has(mesh))mesh.position.y+=groundY;
 spots.push({type,title,description,x,z,anchor,found:false});
}
async function build(){
 scene=new BABYLON.Scene(engine);
 // GLB/glTF and generated city coordinates use a right-handed, Y-up world.
 scene.useRightHandedSystem=true;
 scene.clearColor=new BABYLON.Color4(.64,.75,.84,1);
 scene.fogMode=BABYLON.Scene.FOGMODE_EXP2;scene.fogDensity=.00055;scene.fogColor=new BABYLON.Color3(.64,.74,.81);
 scene.imageProcessingConfiguration.toneMappingEnabled=true;
 scene.imageProcessingConfiguration.toneMappingType=BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
 scene.imageProcessingConfiguration.exposure=1.15;
 scene.imageProcessingConfiguration.contrast=1.08;
 // Реальное HDR-окружение даёт отражения на стекле, кузове и мокрых поверхностях.
 const hdr=new BABYLON.HDRCubeTexture("https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/sunset_jhbcentral_1k.hdr",scene,512,false,true,false,true);
 scene.environmentTexture=hdr;scene.environmentIntensity=.9;
 scene.createDefaultSkybox(hdr,true,1000,.18);
 const hemi=new BABYLON.HemisphericLight("sky",V(0,1,0),scene);hemi.intensity=.92;
 hemi.diffuse=new BABYLON.Color3(.78,.84,.91);
 hemi.groundColor=new BABYLON.Color3(.38,.40,.34);
 const sun=new BABYLON.DirectionalLight("sun",V(-.48,-1,.32),scene);
 sun.position=V(45,70,-32);sun.intensity=1.65;
 sun.diffuse=new BABYLON.Color3(1,.88,.72);
 sun.shadowMinZ=1;sun.shadowMaxZ=180;
 const shadows=new BABYLON.ShadowGenerator(1024,sun);
 shadows.useContactHardeningShadow=false;
 shadows.usePercentageCloserFiltering=true;
 shadows.filteringQuality=BABYLON.ShadowGenerator.QUALITY_LOW;
 shadows.bias=.00045;shadows.normalBias=.02;
 shadows.setDarkness(.30);
 scene.metadata={shadowGenerator:shadows};
 try{
  cityWorld=await window.VladWorld.load(scene);
 }catch(error){
  console.warn("Open city world is not installed yet; using the prototype district.",error);
  cityWorld=null;makeRoads();makeCity();
  const status=document.getElementById("worldStatus");if(status)status.textContent="Пока загружен тестовый район · запустите Build Vladivostok World в GitHub Actions";
 }
 const spawn=cityWorld?cityWorld.spawn:{x:-4,z:-4,heading:0};
 player=BABYLON.MeshBuilder.CreateCapsule("player",{height:1.8,radius:.38},scene);
 player.position=V(spawn.x,(cityWorld?cityWorld.heightAt(spawn.x,spawn.z):0)+.95,spawn.z);player.material=mat("playerJacket","#bd8d61");
 camera=new BABYLON.ArcRotateCamera("camera",-Math.PI/2,1.15,8,player.position,scene);
 scene.activeCamera=camera;
 camera.setTarget(player.position.add(V(0,.7,0)));
 camera.attachControl(canvas,true);camera.lowerRadiusLimit=4;camera.upperRadiusLimit=18;camera.wheelPrecision=45;
 camera.minZ=.08;camera.maxZ=420;
 camera.lowerBetaLimit=.35;camera.upperBetaLimit=1.48;camera.panningSensibility=0;
 const carSpot=findOpenSpot(spawn.x+4,spawn.z+2,1.5,35);
 car=makeCar(carSpot.x,carSpot.z,"#496b7b",spawn.heading||0);
 if(cityWorld)car.position.y=cityWorld.heightAt(car.position.x,car.position.z);
 const parkedSpotA=findOpenSpot(spawn.x-22,spawn.z-18,1.5,45);
 const parkedSpotB=findOpenSpot(spawn.x+45,spawn.z+42,1.5,45);
 const parkedCarA=makeCar(parkedSpotA.x,parkedSpotA.z,"#9a493b",0);
 const parkedCarB=makeCar(parkedSpotB.x,parkedSpotB.z,"#d0c5a5",Math.PI);
 if(cityWorld){parkedCarA.position.y=cityWorld.heightAt(parkedCarA.position.x,parkedCarA.position.z);parkedCarB.position.y=cityWorld.heightAt(parkedCarB.position.x,parkedCarB.position.z);}
 const cacheSpot=(dx,dz)=>findOpenSpot(spawn.x+dx,spawn.z+dz,1.1,28);
 let p=cacheSpot(-5,-4);addCache("stone","Под камнем","Во дворе что-то спрятано под расшатанной плитой.",p.x,p.z);
 p=cacheSpot(-34,4);addCache("magnet","Магнитный тайник","Небольшой контейнер закреплён на металлических перилах.",p.x,p.z);
 p=cacheSpot(8,5);addCache("bin","Старая урна","Внутри обнаружилась забытая кем-то находка.",p.x,p.z);
 p=cacheSpot(-48,20);addCache("buried","Прикоп","Небольшой холмик земли выглядит подозрительно.",p.x,p.z);
 p=cacheSpot(34,-18);addCache("porch","Секрет подъезда","За старым почтовым ящиком лежит свёрток.",p.x,p.z);
 scene.onBeforeRenderObservable.add(update);
 // Настраиваем тени после создания всей геометрии.
 for(const mesh of scene.meshes){
  if(mesh.getTotalVertices&&mesh.getTotalVertices()>0){
   mesh.receiveShadows=false;
   if(/apartmentBlock|buildingPlinth|roof$|treeTrunk|treeBranch|treeFoliage|lampPole|lampArm|lampFixture|carLowerBody|carHood|carTrunk|carCabin|garageRow|benchSeat/.test(mesh.name))shadows.addShadowCaster(mesh,true);
   if(mesh.material&&mesh.material.freeze)mesh.material.freeze();
  }
 }
 // Постобработка: сглаживание, мягкое свечение и цветокоррекция.
 const pipeline=new BABYLON.DefaultRenderingPipeline("cinematic",true,scene,[camera]);
 pipeline.fxaaEnabled=true;
 pipeline.samples=1;
 pipeline.bloomEnabled=false;
 pipeline.chromaticAberrationEnabled=false;
 pipeline.grainEnabled=false;
 pipeline.imageProcessingEnabled=true;
 pipeline.imageProcessing.toneMappingEnabled=true;
 pipeline.imageProcessing.toneMappingType=BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
 pipeline.imageProcessing.exposure=1.15;pipeline.imageProcessing.contrast=1.08;
 // SSAO was removed from the default preset: the full-screen blur pass was a major FPS cost.
 scene.skipPointerMovePicking=true;
 // Зафиксировать статическую геометрию: меньше CPU-нагрузка на кадр.
 const startButton=document.getElementById("startButton");if(startButton)startButton.disabled=false;
 const status=document.getElementById("worldStatus");
 if(status)status.textContent=cityWorld?"Мир Владивостока загружен. Нажмите «Начать игру».":"Тестовый район загружен. Нажмите «Начать игру».";
 engine.resize();
 for(const mesh of scene.meshes){
  let node=mesh.parent,movingWithCar=false;
  while(node){if(node===car){movingWithCar=true;break;}node=node.parent;}
  if(mesh!==player&&!movingWithCar&&mesh.isReady())mesh.freezeWorldMatrix();
 }

}
function notify(text){
 const e=document.getElementById("toast");e.textContent=text;e.classList.add("show");
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove("show"),2800);
}
function blocked(pos,radius){
 if(cityWorld)return cityWorld.isBlocked(pos.x,pos.z,radius);
 if(Math.abs(pos.x)>88||Math.abs(pos.z)>88)return true;
 return solids.some(s=>Math.abs(pos.x-s.x)<s.w/2+radius&&Math.abs(pos.z-s.z)<s.d/2+radius);
}
function drawMap(){
 const c=document.getElementById("minimap"),ctx=c.getContext("2d");
 ctx.clearRect(0,0,160,160);ctx.fillStyle="#26343a";ctx.fillRect(0,0,160,160);
 let project;
 if(cityWorld){
  const b=cityWorld.map.bounds||[-300,-300,300,300],scale=150/(b[2]-b[0]);
  project=(x,z)=>({x:5+(x-b[0])*scale,y:5+(z-b[1])*scale});
  ctx.strokeStyle="#7d8988";ctx.lineCap="round";
  for(const road of cityWorld.map.roads||[]){
   if(!road.p||road.p.length<2)continue;
   ctx.lineWidth=Math.max(.7,Math.min(5,(road.w||3)*scale));
   ctx.beginPath();road.p.forEach((pt,i)=>{const q=project(pt[0],pt[1]);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y)});ctx.stroke();
  }
 }else{
  project=(x,z)=>({x:80+x*.72,y:80+z*.72});
  ctx.fillStyle="#65716a";
  for(const x of [-60,-20,20,60])ctx.fillRect(80+x*.72-3,0,6,160);
  for(const z of [-60,-20,20,60])ctx.fillRect(0,80+z*.72-3,160,6);
 }
 ctx.fillStyle="#9c9b8e";
 for(const s of spots){if(!s.found){const q=project(s.x,s.z);ctx.beginPath();ctx.arc(q.x,q.y,3,0,Math.PI*2);ctx.fill()}}
 const p=driving?car.position:player.position,q=project(p.x,p.z);
 ctx.fillStyle="#f1ad5f";ctx.beginPath();ctx.arc(q.x,q.y,4.5,0,Math.PI*2);ctx.fill();
}
function update(){
 const dt=Math.min(engine.getDeltaTime()/1000,.04);
 if(driving){
  const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
  const steer=(keys.KeyA||keys.ArrowLeft?1:0)-(keys.KeyD||keys.ArrowRight?1:0);
  if(forward){
   car.rotation.y+=steer*dt*1.55*(forward>0?1:-1);
   const direction=V(-Math.sin(car.rotation.y),0,-Math.cos(car.rotation.y));
   const next=car.position.add(direction.scale(forward*dt*14));
   if(!blocked(next,1.2)){car.position.copyFrom(next);if(cityWorld)car.position.y=cityWorld.heightAt(next.x,next.z);}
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
   if(!blocked(next,.45)){player.position.copyFrom(next);if(cityWorld)player.position.y=cityWorld.heightAt(next.x,next.z)+.95;}
   player.rotation.y=Math.atan2(move.x,move.z);
  }
  camera.target=player.position.add(V(0,.7,0));
 }
 const pos=driving?car.position:player.position;
 if(cityWorld)cityWorld.update(pos);
 let best=null,dist=3.2;
 if(!driving)for(const s of spots){if(s.found)continue;const d=Math.hypot(pos.x-s.x,pos.z-s.z);if(d<dist){best=s;dist=d}}
 nearby=best;
 const prompt=document.getElementById("prompt");
 prompt.classList.toggle("hidden",!nearby);
 if(nearby)prompt.textContent="E — осмотреть: "+nearby.title;
 const now=performance.now();
 if(now-lastMapDraw>160){drawMap();lastMapDraw=now;}
}
function interact(){
 if(driving){
  driving=false;player.position=car.position.add(V(2,0,0));player.position.y=(cityWorld?cityWorld.heightAt(player.position.x,player.position.z):0)+.95;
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
build().then(()=>{
 if(!scene.activeCamera&&camera)scene.activeCamera=camera;
 engine.resize();
 engine.runRenderLoop(()=>{
  if(scene&&scene.activeCamera)scene.render();
  const now=performance.now();
  if(now-lastPerfCheck>2500){
   const fps=engine.getFps();
   if(fps<42&&adaptiveScale<1.6){adaptiveScale=Math.min(1.6,adaptiveScale+.15);engine.setHardwareScalingLevel(adaptiveScale);}
   else if(fps>58&&adaptiveScale>1){adaptiveScale=Math.max(1,adaptiveScale-.1);engine.setHardwareScalingLevel(adaptiveScale);}
   lastPerfCheck=now;
  }
 });
}).catch(error=>{
 console.error("Game initialization failed:",error);
 const status=document.getElementById("worldStatus");
 if(status)status.textContent="Ошибка запуска: "+(error&&error.message?error.message:String(error));
 const start=document.getElementById("start");if(start)start.classList.remove("hidden");
});
window.addEventListener("resize",()=>engine.resize());
})();