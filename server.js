/* ============================================================
   DEADZONE MULTIPLAYER SERVER (server.js)
   Real-Time Authoritative PvP Deathmatch Server
   Built with Express & Socket.IO
   Free hosting ready (Render, Railway, Glitch, Heroku, or local)
   ============================================================ */

const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// Serve static game files directly
app.use(express.static(path.join(__dirname)));

// ── Spawn Points for Tactical PvP Arena ──
const SPAWN_POINTS = [
  { x: -28, y: 1.65, z: -28 },
  { x: 28, y: 1.65, z: 28 },
  { x: -28, y: 1.65, z: 28 },
  { x: 28, y: 1.65, z: -28 },
  { x: 0, y: 1.65, z: -24 },
  { x: 0, y: 1.65, z: 24 },
  { x: -24, y: 1.65, z: 0 },
  { x: 24, y: 1.65, z: 0 },
  { x: -15, y: 1.65, z: -15 },
  { x: 15, y: 1.65, z: 15 }
];

function getRandomSpawn() {
  const sp = SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
  return {
    x: sp.x + (Math.random() - 0.5) * 3,
    y: sp.y,
    z: sp.z + (Math.random() - 0.5) * 3
  };
}

// Global active players map
// key: socket.id -> { id, name, x, y, z, yaw, pitch, health, maxHealth, kills, deaths, score, weaponId, isCrouch, isSprint, isShooting, isReloading, ping }
const players = new Map();

io.on('connection', (socket) => {
  console.log(`[+] Operator connected: ${socket.id}`);

  // Send current player list and spawn position
  const initialSpawn = getRandomSpawn();

  socket.on('join_game', (data) => {
    const playerName = (data && data.name && data.name.trim()) 
      ? data.name.trim().substring(0, 16) 
      : `Operator_${socket.id.substring(0, 4)}`;

    const playerRecord = {
      id: socket.id,
      name: playerName,
      x: initialSpawn.x,
      y: initialSpawn.y,
      z: initialSpawn.z,
      yaw: 0,
      pitch: 0,
      health: 100,
      maxHealth: 100,
      kills: 0,
      deaths: 0,
      score: 0,
      weaponId: data.weaponId || 'rifle',
      isCrouch: false,
      isSprint: false,
      isShooting: false,
      isReloading: false,
      ping: 0,
      lastUpdate: Date.now()
    };

    players.set(socket.id, playerRecord);

    // Reply to joining player with spawn info & full roster
    socket.emit('init_self', {
      id: socket.id,
      spawn: initialSpawn,
      players: Array.from(players.values())
    });

    // Notify all other players
    socket.broadcast.emit('player_joined', playerRecord);

    // Send updated leaderboard
    broadcastLeaderboard();
    console.log(`[★] ${playerName} joined match (${players.size} online)`);
  });

  // Real-time Player Transform & State Update
  socket.on('player_update', (data) => {
    const p = players.get(socket.id);
    if (!p) return;

    p.x = data.x;
    p.y = data.y;
    p.z = data.z;
    p.yaw = data.yaw;
    p.pitch = data.pitch;
    p.weaponId = data.weaponId || p.weaponId;
    p.isCrouch = !!data.isCrouch;
    p.isSprint = !!data.isSprint;
    p.isShooting = !!data.isShooting;
    p.isReloading = !!data.isReloading;
    p.lastUpdate = Date.now();
  });

  // Player Fired Weapon (Broadcast tracer streak, audio event, muzzle flash)
  socket.on('player_shoot', (shootData) => {
    socket.broadcast.emit('player_shot', {
      id: socket.id,
      weaponId: shootData.weaponId,
      origin: shootData.origin,
      dir: shootData.dir,
      targetPoint: shootData.targetPoint
    });
  });

  // Hit Detection & Damage Registration
  socket.on('hit_player', (hitData) => {
    const target = players.get(hitData.targetId);
    const attacker = players.get(socket.id);
    if (!target || !attacker) return;
    if (target.health <= 0) return; // already dead

    const dmg = Math.max(1, Math.min(9999, hitData.damage || 25));
    target.health = Math.max(0, target.health - dmg);

    // Check if close-range shotgun headshot decapitation
    const isHeadshot = !!hitData.isHeadshot;
    const canDecapitate = !!hitData.canDecapitate;

    // Send damage event to victim and bystanders
    io.emit('player_damaged', {
      targetId: target.id,
      attackerId: attacker.id,
      attackerName: attacker.name,
      damage: dmg,
      health: target.health,
      isHeadshot: isHeadshot,
      canDecapitate: canDecapitate,
      hitPoint: hitData.hitPoint,
      shotDir: hitData.shotDir,
      weaponId: hitData.weaponId || attacker.weaponId
    });

    // If target died from this hit
    if (target.health <= 0) {
      attacker.kills++;
      attacker.score += isHeadshot ? 150 : 100;
      target.deaths++;

      const killInfo = {
        killerId: attacker.id,
        killerName: attacker.name,
        killerHp: attacker.health,
        killerPos: { x: attacker.x, y: attacker.y, z: attacker.z },
        killerYaw: attacker.yaw,
        killerPitch: attacker.pitch,
        victimId: target.id,
        victimName: target.name,
        weaponId: hitData.weaponId || attacker.weaponId,
        isHeadshot: isHeadshot,
        canDecapitate: canDecapitate,
        distance: Math.hypot(attacker.x - target.x, attacker.z - target.z).toFixed(1)
      };

      // Broadcast kill feed and killcam triggers
      io.emit('player_killed', killInfo);
      broadcastLeaderboard();
    }
  });

  // Respawn request after killcam
  socket.on('request_respawn', () => {
    const p = players.get(socket.id);
    if (!p) return;

    p.health = 100;
    const newSpawn = getRandomSpawn();
    p.x = newSpawn.x;
    p.y = newSpawn.y;
    p.z = newSpawn.z;

    io.emit('player_respawned', {
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      health: p.health
    });
  });

  // Ping calculation
  socket.on('ping_check', (timestamp) => {
    socket.emit('pong_reply', timestamp);
  });

  socket.on('report_ping', (pingVal) => {
    const p = players.get(socket.id);
    if (p) p.ping = Math.round(pingVal);
  });

  // Disconnection cleanup
  socket.on('disconnect', () => {
    console.log(`[-] Operator disconnected: ${socket.id}`);
    players.delete(socket.id);
    io.emit('player_left', socket.id);
    broadcastLeaderboard();
  });
});

// Periodic high-frequency state sync (25 ticks/sec = 40ms)
setInterval(() => {
  if (players.size === 0) return;
  const snapshot = [];
  players.forEach((p) => {
    snapshot.push({
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      pitch: p.pitch,
      weaponId: p.weaponId,
      health: p.health,
      isCrouch: p.isCrouch,
      isSprint: p.isSprint,
      isShooting: p.isShooting,
      isReloading: p.isReloading
    });
  });

  io.emit('sync_state', snapshot);
}, 40);

function broadcastLeaderboard() {
  const board = Array.from(players.values())
    .map(p => ({
      id: p.id,
      name: p.name,
      kills: p.kills,
      deaths: p.deaths,
      kd: (p.deaths === 0 ? p.kills : (p.kills / p.deaths)).toFixed(2),
      score: p.score,
      ping: p.ping
    }))
    .sort((a, b) => b.kills - a.kills || b.score - a.score);

  io.emit('leaderboard_update', board);
}

server.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`  DEADZONE MULTIPLAYER PvP SERVER ACTIVE`);
  console.log(`  Port: ${PORT}`);
  console.log(`  Local URL: http://localhost:${PORT}`);
  console.log(`  PvP Deathmatch mode ready`);
  console.log(`====================================================`);
});

