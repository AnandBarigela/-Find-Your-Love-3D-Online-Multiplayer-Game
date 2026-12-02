import express from "express";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.get("/health", (_req,res)=>res.json({ok:true,game:"Find Your Love"}));
const server = http.createServer(app);
const io = new Server(server,{cors:{origin:"*"}});
const players = new Map();
const matches = new Map();

function publicPlayers(exceptId) {
  return [...players.values()].filter(p=>p.id!==exceptId && !p.matchId).map(({id,name,role})=>({id,name,role}));
}
function sendLobbyLists() {
  for (const p of players.values()) io.to(p.id).emit("players:list",publicPlayers(p.id));
}
function getPartnerId(socketId) {
  const p = players.get(socketId);
  if (!p?.matchId) return null;
  const match = matches.get(p.matchId);
  return match?.ids.find(id => id !== socketId) || null;
}
function clearMatch(player) {
  if (!player.matchId) return;
  const match=matches.get(player.matchId);
  if(match){for(const id of match.ids){const other=players.get(id);if(other){other.matchId=null;if(id!==player.id)io.to(id).emit("voice:partner-left");}}matches.delete(player.matchId);}
}
function cancelOutgoingRequest(player, reason = "cancelled") {
  if (!player?.selectedId) return;
  const prevTarget = players.get(player.selectedId);
  player.selectedId = null;
  if (prevTarget) {
    io.to(prevTarget.id).emit("request:cancelled", { fromId: player.id, reason });
  }
}
function confirmMatch(a, b) {
  const matchId = `match-${a.id}-${b.id}`;
  const match = { id: matchId, ids: [a.id, b.id], names: [a.name, b.name], completed: {} };
  matches.set(matchId, match);
  a.matchId = matchId;
  b.matchId = matchId;
  a.selectedId = null;
  b.selectedId = null;

  for (const other of players.values()) {
    if (other.id !== a.id && other.id !== b.id && (other.selectedId === a.id || other.selectedId === b.id)) {
      const target = players.get(other.selectedId);
      other.selectedId = null;
      io.to(other.id).emit("request:declined", {
        by: { id: target?.id, name: target?.name || "Player" },
        reason: "matched",
      });
    }
  }

  for (const id of match.ids) {
    io.to(id).emit("match:confirmed", {
      matchId,
      players: match.ids.map(pid => ({
        id: players.get(pid).id,
        name: players.get(pid).name,
        role: players.get(pid).role,
      })),
    });
  }
  sendLobbyLists();
}
io.on("connection",socket=>{
  socket.on("player:join",({name,role})=>{
    const cleanName=String(name||"").trim().slice(0,18);
    if(!cleanName || !["boy","girl"].includes(role)) return socket.emit("app:error","Enter a name and choose Boy or Girl.");
    const player={id:socket.id,name:cleanName,role,matchId:null,selectedId:null};
    players.set(socket.id,player);
    socket.emit("player:joined",{id:socket.id,name:cleanName,role});
    sendLobbyLists();
  });
  socket.on("request:send",({targetId})=>{
    const player=players.get(socket.id),target=players.get(targetId);
    if(!player||!target||player.id===target.id||player.role===target.role||player.matchId||target.matchId) return;
    if(player.selectedId && player.selectedId!==target.id) cancelOutgoingRequest(player,"replaced");
    if(target.selectedId===player.id){
      confirmMatch(target,player);
      return;
    }
    player.selectedId=target.id;
    io.to(target.id).emit("request:received",{from:{id:player.id,name:player.name,role:player.role}});
    socket.emit("request:sent",{to:{id:target.id,name:target.name,role:target.role}});
  });
  socket.on("request:cancel",()=>{
    const player=players.get(socket.id);
    if(!player?.selectedId) return;
    cancelOutgoingRequest(player,"cancelled");
    socket.emit("request:cleared");
  });
  socket.on("request:respond",({fromId,accept})=>{
    const player=players.get(socket.id),requester=players.get(fromId);
    if(!player||!requester||player.matchId||requester.matchId||requester.selectedId!==player.id) return;
    if(accept){
      confirmMatch(requester,player);
    } else {
      requester.selectedId=null;
      io.to(requester.id).emit("request:declined",{by:{id:player.id,name:player.name},reason:"declined"});
      socket.emit("request:cancelled",{fromId:requester.id,reason:"declined"});
    }
  });
  socket.on("game:start",()=>{
    const p=players.get(socket.id);if(!p?.matchId)return;
    const match=matches.get(p.matchId);if(!match)return;
    for(const id of match.ids)io.to(id).emit("game:started",{partner:match.ids.map(pid=>players.get(pid)).find(x=>x.id!==id)?.name});
  });
  socket.on("level:complete",({level})=>{
    const p=players.get(socket.id);if(!p?.matchId)return;
    const match=matches.get(p.matchId);if(!match)return;
    const safeLevel=Math.max(1,Math.min(8,Number(level)||1));
    match.completed[socket.id]=Math.max(match.completed[socket.id]||0,safeLevel);
    for(const id of match.ids)io.to(id).emit("partner:progress",{name:p.name,level:safeLevel});
    if(match.ids.every(id=>(match.completed[id]||0)>=8)){
      for(const id of match.ids)io.to(id).emit("game:both-complete",{names:match.names});
    }
  });
  socket.on("voice:signal",payload=>{
    const partnerId=getPartnerId(socket.id);
    if(partnerId&&payload&&typeof payload==="object")io.to(partnerId).emit("voice:signal",{from:socket.id,...payload});
  });
  socket.on("voice:state",({micOn})=>{
    const partnerId=getPartnerId(socket.id);
    if(partnerId)io.to(partnerId).emit("voice:partner-state",{micOn:Boolean(micOn)});
  });
  socket.on("disconnect",()=>{
    const p=players.get(socket.id);
    if(p){
      cancelOutgoingRequest(p,"left");
      for(const other of players.values()){
        if(other.selectedId===p.id){
          other.selectedId=null;
          io.to(other.id).emit("request:declined",{by:{id:p.id,name:p.name},reason:"left"});
        }
      }
      clearMatch(p);
      players.delete(socket.id);
      sendLobbyLists();
    }
  });
});
const port=process.env.PORT||3000;
server.listen(port,()=>console.log(`Find Your Love server running on http://localhost:${port}`));
