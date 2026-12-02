import * as THREE from "three";
import { io } from "socket.io-client";
import "./style.css";
import { createVoiceChat } from "./voice.js";
import { LEVEL_DEFS, buildLevel } from "./levels.js";

const socket=io();
const $=id=>document.getElementById(id);
let me=null,partnerId=null,partnerName="",matched=false,gameStarted=false;
let scene,camera,renderer,clock,player,playerVelocity=new THREE.Vector3(),keys={},collected=0,level=1,animationId;
let worldGroup,levelData=null,levelTarget=5,levelCompleted=false,boostTimer=0,toastTimer=0,elapsedTime=0;
const lobby=$("lobby"),gameScreen=$("game-screen");
function status(s){$("lobby-status").textContent=s}
$("join-form").addEventListener("submit",e=>{
  e.preventDefault();
  const name=$("player-name").value.trim(),role=$("player-role").value;
  if(name)socket.emit("player:join",{name,role});
});
const micToggleBtn=$("mic-toggle"),speakerToggleBtn=$("speaker-toggle"),partnerVoiceEl=$("voice-partner-status"),voiceStatusEl=$("voice-status");
const voice=createVoiceChat({
  socket,
  remoteAudio:$("partner-audio"),
  getPartnerId:()=>partnerId,
  onLocalState:({micOn,speakerMuted})=>{
    micToggleBtn.textContent=micOn?"🎙️ Mic On":"🎙️ Mic Off";
    micToggleBtn.classList.toggle("active",micOn);
    micToggleBtn.setAttribute("aria-pressed",String(micOn));
    speakerToggleBtn.textContent=speakerMuted?"🔇":"🔊";
    speakerToggleBtn.classList.toggle("muted",speakerMuted);
    speakerToggleBtn.setAttribute("aria-pressed",String(speakerMuted));
  },
  onPartnerState:({micOn})=>{
    partnerVoiceEl.textContent=micOn?`${partnerName||"Partner"} talking`:"Partner mic off";
    partnerVoiceEl.classList.toggle("live",micOn);
  },
  onStatus:msg=>{
    voiceStatusEl.textContent=msg;
    voiceStatusEl.classList.toggle("hidden",!msg);
  }
});
micToggleBtn.onclick=()=>voice.toggleMic();
speakerToggleBtn.onclick=()=>voice.toggleSpeaker();

let sentRequestToId=null,lastPlayersList=[];
const incomingRequests=new Map();

function renderIncomingRequests(){
  const box=$("incoming-requests"),list=$("requests-list");
  list.innerHTML="";
  if(!incomingRequests.size){box.classList.add("hidden");return;}
  box.classList.remove("hidden");
  incomingRequests.forEach(from=>{
    const row=document.createElement("div");row.className="request-card";
    const label=document.createElement("span");label.textContent=`${from.role==="boy"?"👦":"👧"} ${from.name} wants to connect`;
    const actions=document.createElement("div");actions.className="request-actions";
    const acceptBtn=document.createElement("button");acceptBtn.className="accept-btn";acceptBtn.textContent="Accept";
    acceptBtn.onclick=()=>socket.emit("request:respond",{fromId:from.id,accept:true});
    const declineBtn=document.createElement("button");declineBtn.className="decline-btn";declineBtn.textContent="Decline";
    declineBtn.onclick=()=>socket.emit("request:respond",{fromId:from.id,accept:false});
    actions.append(acceptBtn,declineBtn);row.append(label,actions);list.append(row);
  });
}

function renderPlayersList(){
  if(!me)return;
  const compatible=lastPlayersList.filter(p=>p.role!==me.role);
  $("players-list").innerHTML="";
  if(!compatible.length){$("players-list").innerHTML='<p class="hint">No players of the other role are waiting yet. Invite someone to open the game on their device.</p>';return;}
  compatible.forEach(p=>{
    const row=document.createElement("div");row.className="player-option";
    const label=document.createElement("span");label.textContent=`${p.role==="boy"?"👦":"👧"} ${p.name}`;
    const btn=document.createElement("button");
    if(sentRequestToId===p.id){
      btn.className="sent-btn";
      btn.textContent="Cancel Request";
      btn.onclick=()=>socket.emit("request:cancel");
    } else if(incomingRequests.has(p.id)){
      btn.className="accept-btn";
      btn.textContent="Accept Request";
      btn.onclick=()=>socket.emit("request:respond",{fromId:p.id,accept:true});
    } else {
      btn.textContent="Send Request";
      btn.onclick=()=>socket.emit("request:send",{targetId:p.id});
    }
    row.append(label,btn);$("players-list").append(row);
  });
}

socket.on("connect",()=>status("Connected. Enter your name to join."));
socket.on("disconnect",()=>{status("Connection lost. Reconnecting…");partnerId=null;sentRequestToId=null;incomingRequests.clear();renderIncomingRequests();voice.cleanup();});
socket.on("player:joined",p=>{me=p;status(`Welcome, ${p.name}! Send a request to someone from the list.`);$("players-panel").classList.remove("hidden");});
socket.on("players:list",list=>{
  lastPlayersList=list;
  if(sentRequestToId && !list.some(p=>p.id===sentRequestToId))sentRequestToId=null;
  renderPlayersList();
});
socket.on("request:sent",({to})=>{
  sentRequestToId=to.id;
  status(`Request sent to ${to.name}. Waiting for them to accept.`);
  renderPlayersList();
});
socket.on("request:cleared",()=>{
  sentRequestToId=null;
  status("Request cancelled.");
  renderPlayersList();
});
socket.on("request:received",({from})=>{
  incomingRequests.set(from.id,from);
  status(`${from.name} sent you a request!`);
  renderIncomingRequests();
  renderPlayersList();
});
socket.on("request:cancelled",({fromId,reason})=>{
  const had=incomingRequests.delete(fromId);
  renderIncomingRequests();
  renderPlayersList();
  if(had && reason==="cancelled")status("Incoming request was cancelled.");
});
socket.on("request:declined",({by,reason})=>{
  sentRequestToId=null;
  renderPlayersList();
  if(reason==="matched")status(`${by.name} matched with someone else.`);
  else if(reason==="left")status(`${by.name} left the lobby.`);
  else status(`${by.name} declined your request.`);
});
socket.on("match:confirmed",({players})=>{
  matched=true;
  sentRequestToId=null;
  incomingRequests.clear();
  renderIncomingRequests();
  const partner=players.find(p=>p.id!==me.id);
  partnerId=partner?.id||null;
  partnerName=partner?.name||"your match";
  $("players-panel").classList.add("hidden");$("match-panel").classList.remove("hidden");
  $("match-copy").textContent=`${players.map(p=>p.name).join(" ♥ ")} — you chose each other. Your adventure starts now!`;
});
$("start-game").onclick=()=>socket.emit("game:start");
socket.on("game:started",({partner})=>{
  partnerName=partner||partnerName;gameStarted=true;lobby.classList.add("hidden");gameScreen.classList.remove("hidden");initThree();loadLevel(1);
});
socket.on("partner:progress",({name,level})=>{const el=$("player-label");el.textContent=`You + ${name} reached Level ${level}`;});
socket.on("game:both-complete",({names})=>showFinal(names));
socket.on("app:error",status);

function notifyToast(msg){
  const el=$("game-toast");
  if(!msg){el.classList.add("hidden");return;}
  el.textContent=msg;el.classList.remove("hidden");toastTimer=2.4;
}

function initThree(){
  if(renderer)return;
  const host=$("game-canvas");scene=new THREE.Scene();scene.background=new THREE.Color(0x21133b);scene.fog=new THREE.Fog(0x21133b,22,65);
  camera=new THREE.PerspectiveCamera(60,host.clientWidth/host.clientHeight,.1,100);camera.position.set(0,8,12);
  renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(host.clientWidth,host.clientHeight);renderer.shadowMap.enabled=true;host.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xdccaff,0x34203d,2));
  const light=new THREE.DirectionalLight(0xffd6e8,2.3);light.position.set(-5,12,8);light.castShadow=true;scene.add(light);
  clock=new THREE.Clock();
  const isBoy=me?.role==="boy";
  const bodyColor=isBoy?0x70b8ff:0xff82b8;
  const headColor=isBoy?0xd4ebff:0xffd4e6;
  player=new THREE.Mesh(new THREE.SphereGeometry(.48,24,18),new THREE.MeshStandardMaterial({color:bodyColor,roughness:.35,metalness:.05}));
  player.position.set(0,.5,0);player.castShadow=true;scene.add(player);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.25,18,14),new THREE.MeshStandardMaterial({color:headColor}));head.position.y=.45;player.add(head);
  window.addEventListener("keydown",e=>{keys[e.code]=true;if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();if(!e.repeat&&e.code==="KeyM"&&gameStarted)voice.toggleMic();});
  window.addEventListener("keyup",e=>keys[e.code]=false);
  document.querySelectorAll("[data-key]").forEach(b=>{
    const key=b.dataset.key;b.addEventListener("pointerdown",e=>{e.preventDefault();keys[key]=true;});
    ["pointerup","pointerleave","pointercancel"].forEach(ev=>b.addEventListener(ev,()=>keys[key]=false));
  });
  window.addEventListener("resize",resize);animate();
}
function resize(){if(!renderer)return;const h=$("game-canvas");camera.aspect=h.clientWidth/h.clientHeight;camera.updateProjectionMatrix();renderer.setSize(h.clientWidth,h.clientHeight);}
function clearWorld(){if(worldGroup){scene.remove(worldGroup);worldGroup.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}worldGroup=new THREE.Group();scene.add(worldGroup);}

function loadLevel(n){
  level=n;collected=0;levelCompleted=false;boostTimer=0;elapsedTime=0;
  clearWorld();
  levelData=buildLevel(n,worldGroup);
  const {title,instruction,target,bg}=levelData.def;
  levelTarget=target;
  scene.background.setHex(bg);
  scene.fog.color.setHex(bg);
  $("level-title").textContent=`Level ${level} — ${title}`;$("level-count").textContent=`${level} / 8`;$("level-instruction").textContent=instruction;
  $("heart-count").textContent="0";$("target-count").textContent=target;$("progress-fill").style.width="0%";
  $("level-overlay").classList.add("hidden");$("final-overlay").classList.add("hidden");
  notifyToast("");
  player.position.set(levelData.spawn.x,levelData.spawn.y,levelData.spawn.z);
  playerVelocity.set(0,0,0);
}

function resolveWalls(){
  const r=0.44;
  for(const w of levelData.walls){
    if(player.position.y>=w.top-0.1)continue;
    const cx=THREE.MathUtils.clamp(player.position.x,w.x-w.w/2,w.x+w.w/2);
    const cz=THREE.MathUtils.clamp(player.position.z,w.z-w.d/2,w.z+w.d/2);
    const dx=player.position.x-cx,dz=player.position.z-cz;
    const distSq=dx*dx+dz*dz;
    if(distSq<r*r){
      if(distSq>1e-6){
        const dist=Math.sqrt(distSq);
        player.position.x+=dx/dist*(r-dist);
        player.position.z+=dz/dist*(r-dist);
      } else {
        const ox=w.w/2+r-Math.abs(player.position.x-w.x);
        const oz=w.d/2+r-Math.abs(player.position.z-w.z);
        if(ox<oz)player.position.x+=player.position.x>=w.x?ox:-ox;
        else player.position.z+=player.position.z>=w.z?oz:-oz;
      }
    }
  }
}

function findStandingPlatform(){
  let best=null;
  for(const p of levelData.platforms){
    const insideX=Math.abs(player.position.x-p.x)<=p.w/2+0.28;
    const insideZ=Math.abs(player.position.z-p.z)<=p.d/2+0.28;
    if(insideX&&insideZ&&player.position.y>=p.y+0.2){
      if(!best||p.y>best.y)best=p;
    }
  }
  return best;
}

function respawnPlayer(msg){
  player.position.set(levelData.spawn.x,levelData.spawn.y+0.2,levelData.spawn.z);
  playerVelocity.set(0,0,0);
  notifyToast(msg);
}

function animate(){
  animationId=requestAnimationFrame(animate);if(!renderer||!levelData)return;
  const dt=Math.min(clock.getDelta(),.04);
  elapsedTime+=dt;
  if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)notifyToast("");}
  if(boostTimer>0)boostTimer-=dt;

  if(!levelCompleted){
    levelData.extraUpdate(dt,elapsedTime,player,playerVelocity,notifyToast);

    const speed=boostTimer>0?11.5:7;
    const forward=(keys.KeyW||keys.ArrowUp)?1:0,back=(keys.KeyS||keys.ArrowDown)?1:0,left=(keys.KeyA||keys.ArrowLeft)?1:0,right=(keys.KeyD||keys.ArrowRight)?1:0;
    player.position.x+=(right-left)*speed*dt;
    player.position.z+=(back-forward)*speed*dt;

    resolveWalls();
    player.position.x=THREE.MathUtils.clamp(player.position.x,levelData.bounds.minX,levelData.bounds.maxX);
    player.position.z=THREE.MathUtils.clamp(player.position.z,levelData.bounds.minZ,levelData.bounds.maxZ);

    for(const pad of levelData.boostPads){
      if(Math.hypot(player.position.x-pad.x,player.position.z-pad.z)<pad.radius&&player.position.y<1.2){
        if(boostTimer<=0.5)notifyToast("Speed boost!");
        boostTimer=2.2;
      }
    }

    const standing=findStandingPlatform();
    playerVelocity.y-=19*dt;
    player.position.y+=playerVelocity.y*dt;

    let grounded=false;
    if(standing&&player.position.y<=standing.y+0.5&&playerVelocity.y<=0){
      player.position.y=standing.y+0.5;
      player.position.x+=standing.dx||0;
      player.position.z+=standing.dz||0;
      if(standing.bounce){
        playerVelocity.y=standing.bounce;
        notifyToast("Cloud bounce!");
      } else {
        playerVelocity.y=0;
        grounded=true;
      }
    }

    if(grounded&&(keys.Space||(keys.KeyW&&keys.ShiftLeft))){
      playerVelocity.y=9.0;
    }

    if(!standing&&player.position.y<=0.55&&levelData.waterZones.some(z=>player.position.z>=z.minZ&&player.position.z<=z.maxZ)){
      respawnPlayer("Splash! Ride the rainbow rafts!");
    } else if(levelData.hasVoid&&player.position.y<-2.6){
      respawnPlayer("Fell off! Back to start!");
    }

    levelData.collectibles.forEach((c,i)=>{
      if(!c.active||!c.mesh.visible)return;
      c.mesh.rotation.y+=dt*1.9;
      c.mesh.position.y=c.baseY+Math.sin(elapsedTime*2.5+i)*0.14;
      if(player.position.distanceTo(c.mesh.position)<1.1){
        c.mesh.visible=false;
        collected++;
        $("heart-count").textContent=collected;
        $("progress-fill").style.width=`${collected/levelTarget*100}%`;
        levelData.onItemCollected(c,collected,notifyToast);
        if(collected>=levelTarget&&!(levelData.gate?.isExitGate)){
          completeLevel();
        }
      }
    });

    if(levelData.gate?.isExitGate&&levelData.gate.ready){
      if(Math.hypot(player.position.x-levelData.gate.x,player.position.z-levelData.gate.z)<levelData.gate.radius){
        completeLevel();
      }
    }
  }

  camera.position.lerp(new THREE.Vector3(player.position.x,player.position.y+7.5,player.position.z+11),.06);
  camera.lookAt(player.position.x,player.position.y,player.position.z);
  renderer.render(scene,camera);
}

function completeLevel(){
  if(levelCompleted)return;
  levelCompleted=true;
  $("level-overlay").classList.remove("hidden");
  $("overlay-title").textContent=level===8?"You reached the meeting gate!":"Level "+level+" complete!";
  $("overlay-copy").textContent=level===8?"Your part is complete. Your partner must also finish all 8 levels for the final meeting.":`Beautiful! You completed ${LEVEL_DEFS[level-1].title}. One step closer to meeting ${partnerName}.`;
  socket.emit("level:complete",{level});
  $("next-level").textContent=level===8?"Finish journey":"Next level";
}
$("next-level").onclick=()=>{
  if(level<8)loadLevel(level+1);
  else{$("level-overlay").classList.add("hidden");$("overlay-title").textContent="All 8 levels completed!";$("overlay-copy").textContent="Waiting for your partner to complete their journey…";}
};
function showFinal(names){
  $("final-copy").textContent=`${names.join(" and ")} — you both completed all eight levels. Now the distance between your characters disappears.`;
  $("final-overlay").classList.remove("hidden");
  const heart=new THREE.Mesh(new THREE.TorusGeometry(2,.35,16,50),new THREE.MeshStandardMaterial({color:0xff83b9,emissive:0x9b1b55,emissiveIntensity:1}));
  heart.position.set(0,4,0);heart.rotation.x=Math.PI/2;scene.add(heart);
  const glow=new THREE.PointLight(0xff70b0,4,20);glow.position.set(0,4,0);scene.add(glow);
}
