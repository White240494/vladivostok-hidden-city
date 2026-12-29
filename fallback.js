(() => {
"use strict";
window.startFallbackWorld = function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Даже 2D Canvas недоступен в этом браузере.");
  const start = document.getElementById("start");
  const hud = document.getElementById("hud");
  const button = document.getElementById("startButton");
  const status = document.getElementById("worldStatus");
  const mode = document.getElementById("mode");
  const finds = document.getElementById("finds");
  const prompt = document.getElementById("prompt");
  const help = document.getElementById("help");
  const toast = document.getElementById("toast");
  const keys = Object.create(null);
  const player = { x: 0, y: 0, angle: 0 };
  const car = { x: 155, y: 65, angle: -0.5 };
  let inCar = false, started = false, collected = 0, last = 0, toastUntil = 0;
  const caches = [
    {x:-105,y:-78,name:"Под камнем",desc:"Под расшатанной плитой нашлась первая находка.",kind:"stone"},
    {x:115,y:-145,name:"Магнитный тайник",desc:"Небольшой контейнер был закреплён на перилах.",kind:"magnet"},
    {x:210,y:105,name:"Старая урна",desc:"Внутри урны обнаружилась чужая находка.",kind:"bin"},
    {x:-220,y:155,name:"Прикоп",desc:"Под рыхлой землёй оказался небольшой свёрток.",kind:"buried"},
    {x:35,y:245,name:"Секрет подъезда",desc:"За почтовыми ящиками лежал свёрток.",kind:"porch"}
  ];
  const buildings = [];
  for (let y=-420;y<=420;y+=190) for (let x=-520;x<=520;x+=220) {
    buildings.push({x:x+((y/190)%2)*24,y,w:118+(Math.abs(x+y)%3)*18,h:104+(Math.abs(x-y)%3)*18,shade:(Math.abs(x*3+y*7)%4)});
  }
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function resize(){
    const dpr=Math.min(window.devicePixelRatio||1,1.6);
    canvas.width=Math.floor(innerWidth*dpr);canvas.height=Math.floor(innerHeight*dpr);
    canvas.style.width=innerWidth+"px";canvas.style.height=innerHeight+"px";
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  function notify(message){
    if(toast){toast.textContent=message;toast.classList.add("show");toastUntil=performance.now()+2600;}
  }
  function worldToScreen(x,y,cx,cy,scale){return {x:(x-cx)*scale+innerWidth/2,y:(y-cy)*scale+innerHeight/2};}
  function draw(){
    const w=innerWidth,h=innerHeight;
    const target=inCar?car:player;
    const scale=Math.min(1.15,Math.max(.72,Math.min(w/1050,h/700)));
    ctx.fillStyle="#26342f";ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.translate(-target.x,-target.y);
    // Пятна зелёных дворов и газоны.
    for(let y=-600;y<600;y+=190)for(let x=-700;x<700;x+=220){
      ctx.fillStyle=((x+y)/10)%2?"#344638":"#3b4b3b";ctx.fillRect(x+10,y+10,185,155);
      ctx.fillStyle="rgba(170,170,125,.09)";
      for(let i=0;i<18;i++){ctx.beginPath();ctx.arc(x+20+(i*47)%155,y+18+(i*31)%120,2+(i%3),0,Math.PI*2);ctx.fill();}
    }
    // Улицы, тротуары и разметка.
    ctx.fillStyle="#a5a59c";
    for(let x=-700;x<=700;x+=220)ctx.fillRect(x-18,-650,36,1300);
    for(let y=-650;y<=650;y+=190)ctx.fillRect(-800,y-18,1600,36);
    ctx.fillStyle="#252b30";
    for(let x=-700;x<=700;x+=220)ctx.fillRect(x-13,-650,26,1300);
    for(let y=-650;y<=650;y+=190)ctx.fillRect(-800,y-13,1600,26);
    ctx.strokeStyle="#d8d2bb";ctx.lineWidth=2;ctx.setLineDash([17,18]);
    for(let x=-700;x<=700;x+=220){ctx.beginPath();ctx.moveTo(x,-650);ctx.lineTo(x,650);ctx.stroke();}
    for(let y=-650;y<=650;y+=190){ctx.beginPath();ctx.moveTo(-800,y);ctx.lineTo(800,y);ctx.stroke();}
    ctx.setLineDash([]);
    // Здания с объёмной тенью, фасадами, окнами и крышами.
    for(const b of buildings){
      ctx.fillStyle="rgba(0,0,0,.32)";ctx.fillRect(b.x- b.w/2+10,b.y-b.h/2+14,b.w,b.h);
      const colors=["#777a78","#8b8177","#66777b","#9a9081"];
      ctx.fillStyle=colors[b.shade];ctx.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h);
      ctx.fillStyle="rgba(255,255,255,.12)";ctx.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,5);
      ctx.fillStyle="#263b45";
      for(let wy=b.y-b.h/2+15;wy<b.y+b.h/2-8;wy+=22)for(let wx=b.x-b.w/2+13;wx<b.x+b.w/2-7;wx+=24){
        ctx.fillRect(wx,wy,11,13);ctx.fillStyle="rgba(220,190,135,.22)";ctx.fillRect(wx+1,wy+1,3,11);ctx.fillStyle="#263b45";
      }
      ctx.fillStyle="rgba(0,0,0,.15)";ctx.fillRect(b.x-b.w/2,b.y+b.h/2-7,b.w,7);
    }
    // Деревья и фонари во дворах.
    for(let y=-500;y<550;y+=95)for(let x=-620;x<650;x+=110){
      if(Math.abs(x%220)<50||Math.abs(y%190)<40)continue;
      ctx.fillStyle="#282b25";ctx.fillRect(x-3,y+2,6,18);
      ctx.fillStyle="#506b4e";ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="rgba(190,205,158,.18)";ctx.beginPath();ctx.arc(x-4,y-5,6,0,Math.PI*2);ctx.fill();
    }
    // Машина игрока.
    ctx.save();ctx.translate(car.x,car.y);ctx.rotate(car.angle);
    ctx.fillStyle="rgba(0,0,0,.35)";ctx.fillRect(-23,-10,52,27);
    ctx.fillStyle="#9c4c3f";ctx.fillRect(-24,-13,48,25);
    ctx.fillStyle="#263e4b";ctx.fillRect(-13,-10,26,19);
    ctx.fillStyle="#d4c7a7";ctx.fillRect(-22,-11,5,5);ctx.fillRect(17,-11,5,5);
    ctx.fillStyle="#171b1e";ctx.fillRect(-17,-16,10,5);ctx.fillRect(9,-16,10,5);ctx.fillRect(-17,12,10,5);ctx.fillRect(9,12,10,5);
    ctx.restore();
    // Тайники.
    for(const item of caches){if(item.done)continue;ctx.fillStyle="#d6a15f";ctx.beginPath();ctx.arc(item.x,item.y,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#f1d3a2";ctx.lineWidth=2;ctx.stroke();}
    // Персонаж.
    ctx.fillStyle="rgba(0,0,0,.35)";ctx.beginPath();ctx.ellipse(player.x+3,player.y+7,9,5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#d3a16f";ctx.beginPath();ctx.arc(player.x,player.y,7,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#26323a";ctx.beginPath();ctx.arc(player.x,player.y-2,4,0,Math.PI*2);ctx.fill();
    ctx.restore();
    const nearest=caches.filter(c=>!c.done).map(c=>({...c,d:Math.hypot(c.x-target.x,c.y-target.y)})).sort((a,b)=>a.d-b.d)[0];
    const canSearch=!inCar&&nearest&&nearest.d<28;
    if(prompt){prompt.classList.toggle("hidden",!canSearch);if(canSearch)prompt.textContent="E — осмотреть: "+nearest.name;}
    if(finds)finds.textContent="НАХОДКИ: "+collected+" / "+caches.length;
    // Компасный маркер в мини-карте.
    const map=document.getElementById("minimap");
    if(map){const m=map.getContext("2d");m.clearRect(0,0,160,160);m.fillStyle="#26343a";m.fillRect(0,0,160,160);m.strokeStyle="#788783";m.lineWidth=5;for(let x=20;x<160;x+=40){m.beginPath();m.moveTo(x,0);m.lineTo(x,160);m.stroke();}for(let y=20;y<160;y+=40){m.beginPath();m.moveTo(0,y);m.lineTo(160,y);m.stroke();}m.fillStyle="#d6a15f";for(const c of caches)if(!c.done){m.beginPath();m.arc(80+(c.x-target.x)*.13,80+(c.y-target.y)*.13,3,0,Math.PI*2);m.fill();}m.fillStyle="#f4b36b";m.beginPath();m.arc(80,80,4,0,Math.PI*2);m.fill();}
    if(toast&&performance.now()>toastUntil)toast.classList.remove("show");
  }
  function interact(){
    if(inCar){inCar=false;player.x=car.x+34;player.y=car.y+12;mode.textContent="ПЕШКОМ";notify("Вы вышли из автомобиля.");return;}
    const nearest=caches.filter(c=>!c.done).map(c=>({...c,d:Math.hypot(c.x-player.x,c.y-player.y)})).sort((a,b)=>a.d-b.d)[0];
    if(nearest&&nearest.d<28){const original=caches.find(c=>c.name===nearest.name);original.done=true;collected++;notify("Найдено: "+original.name+". "+original.desc);if(collected===caches.length)notify("Район обследован! Все находки собраны.");}
  }
  function tick(time){
    const dt=Math.min((time-last)/1000,.04)||0;last=time;
    if(started){
      const actor=inCar?car:player;
      const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
      const side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
      if(forward||side){
        const speed=inCar?125:inCar?125:(keys.ShiftLeft||keys.ShiftRight?150:92);
        if(inCar){car.angle+=side*dt*1.7* (forward>=0?1:-1);car.x+=Math.sin(car.angle)*forward*speed*dt;car.y-=Math.cos(car.angle)*forward*speed*dt;}
        else{const len=Math.hypot(forward,side)||1;player.x+=side/len*speed*dt;player.y-=forward/len*speed*dt;}
        actor.x=clamp(actor.x,-650,650);actor.y=clamp(actor.y,-520,520);
      }
    }
    draw();requestAnimationFrame(tick);
  }
  window.addEventListener("keydown",e=>{keys[e.code]=true;if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code))e.preventDefault();if(e.code==="KeyE"&&!e.repeat)interact();if(e.code==="KeyF"&&!e.repeat){if(inCar)interact();else if(Math.hypot(player.x-car.x,player.y-car.y)<55){inCar=true;mode.textContent="ЗА РУЛЁМ";notify("Вы за рулём. WASD — движение.");}else notify("Подойдите к красному автомобилю.");}});
  window.addEventListener("keyup",e=>keys[e.code]=false);window.addEventListener("blur",()=>{for(const k in keys)keys[k]=false;});
  window.addEventListener("resize",resize);
  button.disabled=false;button.textContent="НАЧАТЬ ИГРУ";
  status.textContent="Запущен совместимый 2D-режим: WebGL на этом устройстве недоступен.";
  if(help)help.textContent="WASD — движение · SHIFT — бег · E — осмотреть тайник · F — сесть в авто / выйти";
  button.addEventListener("click",()=>{started=true;start.classList.add("hidden");hud.classList.remove("hidden");notify("Добро пожаловать во Владивосток. Найдите пять тайников.");},{once:true});
  resize();draw();requestAnimationFrame(tick);
};
})();