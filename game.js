// ════════════════════════════════════════════════════════════
//  RIVALS ARENA — 1v1 Multiplayer & Bot Arena FPS
// ════════════════════════════════════════════════════════════

// ── WEAPON DEFINITIONS ──
const WEAPON_DB = {
  rifle: {
    id: 'rifle', name: 'ASSAULT RIFLE', short: 'RIFLE',
    damage: 24, headshotMult: 1.75, pellets: 1,
    fireRate: 0.10, mag: 30, reserve: 120, reloadTime: 1.45,
    spread: 0.016, adsSpread: 0.004, adsFov: 64, auto: true, melee: false, speedMult: 1.0
  },
  sniper: {
    id: 'sniper', name: 'SNIPER RIFLE', short: 'SNIPER',
    damage: 75, headshotMult: 2.0, pellets: 1,
    fireRate: 1.05, mag: 5, reserve: 20, reloadTime: 1.9,
    spread: 0.035, adsSpread: 0.0004, adsFov: 30, auto: false, melee: false, scoped: true, speedMult: 0.94
  },
  shotgun: {
    id: 'shotgun', name: 'COMBAT SHOTGUN', short: 'SHOTGUN',
    damage: 14, headshotMult: 1.5, pellets: 8,
    fireRate: 0.78, mag: 6, reserve: 24, reloadTime: 1.75,
    spread: 0.075, adsSpread: 0.048, adsFov: 70, auto: false, melee: false, speedMult: 1.0
  },
  revolver: {
    id: 'revolver', name: 'REVOLVER', short: 'REVOLVER',
    damage: 42, headshotMult: 1.9, pellets: 1,
    fireRate: 0.40, mag: 6, reserve: 30, reloadTime: 1.35,
    spread: 0.012, adsSpread: 0.002, adsFov: 68, auto: false, melee: false, speedMult: 1.04
  },
  uzi: {
    id: 'uzi', name: 'MICRO UZI', short: 'UZI',
    damage: 16, headshotMult: 1.6, pellets: 1,
    fireRate: 0.068, mag: 28, reserve: 112, reloadTime: 1.3,
    spread: 0.028, adsSpread: 0.012, adsFov: 70, auto: true, melee: false, speedMult: 1.05
  },
  knife: {
    id: 'knife', name: 'COMBAT KNIFE', short: 'KNIFE',
    damage: 55, headshotMult: 1.5, pellets: 1,
    fireRate: 0.42, mag: 0, reserve: 0, reloadTime: 0,
    spread: 0, adsSpread: 0, adsFov: 78, auto: false, melee: true, range: 3.2, speedMult: 1.24
  }
};

// ── GLOBAL STATE ──
let scene, camera, renderer, weaponScene, weaponCamera, clock;
let audioCtx = null;
let isPointerLocked = false;
let gameActive = false;
let isPaused = false;
let isScoreboardOpen = false;

const keys = {};
let mouseDown = false;
let rightMouseDown = false;
let currentFov = 80;

const colliders = []; // { minX, maxX, minY, maxY, minZ, maxZ }
const ramps = [];     // { minX, maxX, minZ, maxZ, yStart, yEnd, axis }
const tracers = [];
const hitSparks = [];
const weaponModels = {};
let activeWeaponGroup = null;

// Match & Round State
const match = {
  mode: 'bot', // 'bot' | 'online'
  roomCode: 'PRACTICE',
  phase: 'menu', // 'menu' | 'waiting' | 'countdown' | 'fighting' | 'round_over' | 'match_over'
  phaseTimer: 0,
  round: 1,
  youScore: 0,
  rivalScore: 0,
  targetScore: 5,
  youKills: 0,
  youDeaths: 0,
  youDamage: 0,
  rivalKills: 0,
  rivalDeaths: 0,
  rivalDamage: 0
};

// Local Player
const player = {
  id: 'local',
  name: 'Striker',
  isHost: true,
  hp: 100,
  maxHp: 100,
  alive: true,
  pos: new THREE.Vector3(0, 1.7, -21),
  vel: new THREE.Vector3(),
  yaw: Math.PI, // face +Z
  pitch: 0,
  eyeHeight: 1.7,
  grounded: true,
  slideTimer: 0,
  slideCooldown: 0,
  slideDir: new THREE.Vector3(),
  slideType: 'none', // 'none' | 'front' | 'back'
  lastSlideType: 'front',
  slideAnimBlend: 0,
  camRoll: 0,
  camSlidePitch: 0,
  shootCooldown: 0,
  reloadTimer: 0,
  isReloading: false,
  recoilOffset: 0,
  bobPhase: 0,
  slotIdx: 0,
  weapons: []
};

let rival = null; // RivalPlayer instance
let net = null;   // NetworkManager instance

// ════════════════════════════════════════════════════════════
//  PROCEDURAL WEB AUDIO (ZERO EXTERNAL FILES NEEDED)
// ════════════════════════════════════════════════════════════
function initAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playTone(freq, endFreq, dur, type = 'square', vol = 0.12) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + dur);
}

function playNoise(dur, filterFreq, vol = 0.18) {
  if (!audioCtx) return;
  const sampleRate = audioCtx.sampleRate;
  const len = Math.floor(sampleRate * dur);
  const buf = audioCtx.createBuffer(1, len, sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));

  const src = audioCtx.createBufferSource();
  src.buffer = buf;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;

  const gain = audioCtx.createGain();
  gain.gain.value = vol;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();
}

function playWeaponSFX(id) {
  if (id === 'sniper') {
    playNoise(0.28, 2200, 0.32);
    playTone(180, 45, 0.25, 'sawtooth', 0.22);
  } else if (id === 'shotgun') {
    playNoise(0.22, 1400, 0.3);
    playTone(140, 38, 0.18, 'triangle', 0.22);
  } else if (id === 'revolver') {
    playNoise(0.14, 2400, 0.24);
    playTone(260, 70, 0.14, 'square', 0.16);
  } else if (id === 'knife') {
    playNoise(0.1, 3200, 0.14);
    playTone(420, 180, 0.08, 'sine', 0.08);
  } else {
    playNoise(0.09, 2800, 0.18);
    playTone(220, 80, 0.08, 'sawtooth', 0.1);
  }
}

function playHitmarkerSFX(isHeadshot) {
  if (isHeadshot) {
    playTone(1350, 1850, 0.09, 'sine', 0.18);
    setTimeout(() => playTone(1900, 2200, 0.08, 'sine', 0.15), 40);
  } else {
    playTone(900, 620, 0.05, 'triangle', 0.14);
  }
}

function playSlideSFX() {
  playNoise(0.25, 1100, 0.1);
}

// ════════════════════════════════════════════════════════════
//  STYLIZED RIVALS ARENA MAP
// ════════════════════════════════════════════════════════════
function buildRivalsArena() {
  // Bright competitive daylight
  scene.background = new THREE.Color(0x88ccff);
  scene.fog = new THREE.Fog(0x88ccff, 55, 135);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x3b4d63, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff7e6, 0.9);
  sun.position.set(28, 45, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 120;
  const d = 40;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  scene.add(sun);

  // Arena dimensions: Width 44 (-22 to 22), Length 56 (-28 to 28)
  const W = 44, L = 56;

  // Grid Floor Texture
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d8e0eb';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#bec9d9';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.fillStyle = '#cfd8e6';
  ctx.fillRect(4, 4, 120, 120);
  ctx.fillRect(132, 132, 120, 120);

  const floorTex = new THREE.CanvasTexture(canvas);
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(22, 28);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, L),
    new THREE.MeshLambertMaterial({ map: floorTex })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Helper to add a solid box with collider
  function addBlock(x, y, z, w, h, d, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y, maxY: y + h,
      minZ: z - d / 2, maxZ: z + d / 2
    });
    return mesh;
  }

  // Helper to add a walkable ramp along X axis
  function addRampX(xCenter, zCenter, widthX, depthZ, yLow, yHigh, highIsPositiveX) {
    const steps = 10;
    const stepW = widthX / steps;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const h = highIsPositiveX ? THREE.MathUtils.lerp(yLow, yHigh, t) : THREE.MathUtils.lerp(yHigh, yLow, t);
      const sx = xCenter - widthX / 2 + stepW * (i + 0.5);
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(stepW + 0.04, h, depthZ),
        new THREE.MeshLambertMaterial({ color: 0x4b5d78 })
      );
      stepMesh.position.set(sx, h / 2, zCenter);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      scene.add(stepMesh);
    }
    ramps.push({
      minX: xCenter - widthX / 2,
      maxX: xCenter + widthX / 2,
      minZ: zCenter - depthZ / 2,
      maxZ: zCenter + depthZ / 2,
      yStart: highIsPositiveX ? yLow : yHigh,
      yEnd: highIsPositiveX ? yHigh : yLow
    });
  }

  // Outer Boundary Walls
  const wallH = 8;
  addBlock(0, 0, -L / 2 - 1, W + 4, wallH, 2, 0x263244); // North (-Z)
  addBlock(0, 0, L / 2 + 1, W + 4, wallH, 2, 0x263244);  // South (+Z)
  addBlock(-W / 2 - 1, 0, 0, 2, wallH, L, 0x263244);     // West (-X)
  addBlock(W / 2 + 1, 0, 0, 2, wallH, L, 0x263244);      // East (+X)

  // Spawn Accent Pads (Blue -Z, Red +Z)
  const bluePad = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.08, 6),
    new THREE.MeshLambertMaterial({ color: 0x1e88e5 })
  );
  bluePad.position.set(0, 0.04, -22);
  scene.add(bluePad);

  const redPad = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.08, 6),
    new THREE.MeshLambertMaterial({ color: 0xe53935 })
  );
  redPad.position.set(0, 0.04, 22);
  scene.add(redPad);

  // Central Elevated Platform & Ramps (Classic Rivals High Ground!)
  addBlock(0, 0, 0, 10, 2.0, 8, 0x3b4c66);
  addBlock(0, 2.0, 0, 2.2, 1.3, 2.2, 0xffaa00); // Center gold pillar cover
  addRampX(-8, 0, 6, 5, 0.1, 2.0, true);
  addRampX(8, 0, 6, 5, 0.1, 2.0, false);

  // Symmetrical Lane Cover Blocks (Blue Side -Z & Red Side +Z)
  const coverPositions = [
    // Mid-lane crates
    [-12, -8, 3.2, 2.2, 3.2, 0xe67e22],
    [12, -8, 3.2, 2.2, 3.2, 0xe67e22],
    [-12, 8, 3.2, 2.2, 3.2, 0xe67e22],
    [12, 8, 3.2, 2.2, 3.2, 0xe67e22],
    // Spawn peek walls
    [-6, -15, 4.5, 2.6, 1.4, 0x34495e],
    [6, -15, 4.5, 2.6, 1.4, 0x34495e],
    [-6, 15, 4.5, 2.6, 1.4, 0x34495e],
    [6, 15, 4.5, 2.6, 1.4, 0x34495e],
    // Flank pillars
    [-17, 0, 2.6, 4.2, 2.6, 0x2c3e50],
    [17, 0, 2.6, 4.2, 2.6, 0x2c3e50],
    // Low jump boxes near center
    [-4.5, -10, 1.8, 1.1, 1.8, 0x16a085],
    [4.5, 10, 1.8, 1.1, 1.8, 0x16a085]
  ];

  coverPositions.forEach(([x, z, w, h, d, col]) => addBlock(x, 0, z, w, h, d, col));
}

// ════════════════════════════════════════════════════════════
//  FIRST-PERSON VIEWMODEL WEAPONS
// ════════════════════════════════════════════════════════════
function buildViewModels() {
  weaponScene = new THREE.Scene();
  weaponCamera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 10);

  const wLight = new THREE.DirectionalLight(0xffffff, 1.1);
  wLight.position.set(1, 2, 2);
  weaponScene.add(wLight);
  weaponScene.add(new THREE.AmbientLight(0xffffff, 0.65));

  const darkMetal = new THREE.MeshLambertMaterial({ color: 0x222831 });
  const gunBody = new THREE.MeshLambertMaterial({ color: 0x393e46 });
  const accentCyan = new THREE.MeshLambertMaterial({ color: 0x00e5ff });
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x8d5524 });
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0xdce6f2 });

  function makeGun(parts) {
    const g = new THREE.Group();
    parts.forEach(([w, h, d, x, y, z, mat]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      g.add(m);
    });
    // Muzzle flash
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffdd55, transparent: true, opacity: 0 })
    );
    flash.position.set(0, 0.03, -0.52);
    g.add(flash);
    g.userData.flash = flash;
    g.visible = false;
    weaponScene.add(g);
    return g;
  }

  weaponModels.rifle = makeGun([
    [0.06, 0.08, 0.48, 0, 0, -0.15, gunBody],
    [0.04, 0.04, 0.30, 0, 0.02, -0.45, darkMetal],
    [0.045, 0.14, 0.06, 0, -0.10, -0.16, darkMetal],
    [0.05, 0.03, 0.18, 0, 0.055, -0.12, accentCyan]
  ]);

  weaponModels.sniper = makeGun([
    [0.055, 0.075, 0.52, 0, 0, -0.15, darkMetal],
    [0.03, 0.03, 0.48, 0, 0.015, -0.55, gunBody],
    [0.045, 0.045, 0.22, 0, 0.07, -0.14, accentCyan]
  ]);

  weaponModels.shotgun = makeGun([
    [0.07, 0.08, 0.44, 0, 0, -0.14, darkMetal],
    [0.05, 0.05, 0.34, 0, 0.02, -0.42, gunBody],
    [0.06, 0.06, 0.20, 0, -0.04, -0.25, woodMat]
  ]);

  weaponModels.revolver = makeGun([
    [0.045, 0.06, 0.22, 0, 0, -0.14, gunBody],
    [0.055, 0.055, 0.07, 0, 0.01, -0.14, darkMetal],
    [0.035, 0.11, 0.05, 0, -0.07, -0.04, woodMat]
  ]);

  weaponModels.uzi = makeGun([
    [0.055, 0.09, 0.26, 0, 0, -0.14, darkMetal],
    [0.04, 0.16, 0.045, 0, -0.11, -0.12, gunBody],
    [0.045, 0.025, 0.12, 0, 0.05, -0.14, accentCyan]
  ]);

  weaponModels.knife = makeGun([
    [0.03, 0.03, 0.14, 0, -0.03, -0.10, darkMetal],
    [0.015, 0.05, 0.24, 0, 0.01, -0.26, bladeMat]
  ]);
}

function setActiveWeaponModel(id) {
  Object.values(weaponModels).forEach(m => { m.visible = false; });
  activeWeaponGroup = weaponModels[id] || weaponModels.rifle;
  activeWeaponGroup.visible = true;
}

// ════════════════════════════════════════════════════════════
//  RIVAL PLAYER (REMOTE OPPONENT OR BOT)
// ════════════════════════════════════════════════════════════
class RivalPlayer {
  constructor(id, name, isBot = false) {
    this.id = id;
    this.name = name || 'Rival';
    this.isBot = isBot;
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;

    this.group = new THREE.Group();
    this.targetPos = new THREE.Vector3(0, 0, 21);
    this.targetYaw = 0;
    this.isCrouch = false;
    this.slideType = 'none';
    this.weaponId = 'rifle';
    this.bobPhase = 0;

    // Bot AI state
    this.botMoveTarget = new THREE.Vector3(0, 0, 14);
    this.botTimer = 0;
    this.botShootCD = 1.0;

    this._buildRig();
    this._buildNameplate();
    scene.add(this.group);
  }

  _buildRig() {
    const suitMat = new THREE.MeshLambertMaterial({ color: 0x222a38 });
    const armorMat = new THREE.MeshLambertMaterial({ color: 0xe53935 }); // Rival Red!
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
    const visorMat = new THREE.MeshLambertMaterial({ color: 0x111111 });

    // Torso
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.36), suitMat);
    this.torso.position.y = 1.05;
    this.torso.castShadow = true;
    this.torso.userData = { part: 'body' };
    this.group.add(this.torso);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 0.40), armorMat);
    vest.position.y = 0.04;
    vest.userData = { part: 'body' };
    this.torso.add(vest);

    // Head (distinct hitbox!)
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.66;
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), skinMat);
    headMesh.castShadow = true;
    headMesh.userData = { part: 'head' };
    this.headGroup.add(headMesh);

    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.48), armorMat);
    helmet.position.y = 0.16;
    helmet.userData = { part: 'head' };
    this.headGroup.add(helmet);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.06), visorMat);
    visor.position.set(0, 0.04, 0.22);
    visor.userData = { part: 'head' };
    this.headGroup.add(visor);
    this.group.add(this.headGroup);

    // Arms
    this.leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), suitMat);
    this.leftArm.position.set(-0.48, 1.05, 0.12);
    this.leftArm.rotation.x = -0.6;
    this.leftArm.userData = { part: 'body' };
    this.group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), suitMat);
    this.rightArm.position.set(0.48, 1.05, 0.16);
    this.rightArm.rotation.x = -0.8;
    this.rightArm.userData = { part: 'body' };
    this.group.add(this.rightArm);

    // Mini Gun in hand
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.55), visorMat);
    gun.position.set(0, -0.25, 0.28);
    this.rightArm.add(gun);

    // Legs
    this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.68, 0.28), suitMat);
    this.leftLeg.position.set(-0.18, 0.34, 0);
    this.leftLeg.castShadow = true;
    this.leftLeg.userData = { part: 'body' };
    this.group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.68, 0.28), suitMat);
    this.rightLeg.position.set(0.18, 0.34, 0);
    this.rightLeg.castShadow = true;
    this.rightLeg.userData = { part: 'body' };
    this.group.add(this.rightLeg);
  }

  _buildNameplate() {
    const layer = document.getElementById('nameplates-layer');
    this.npEl = document.createElement('div');
    this.npEl.className = 'rival-nameplate';
    this.npEl.innerHTML = `<div class="np-name">${this.name}</div><div class="np-bar"><div class="np-fill"></div></div>`;
    this.npFill = this.npEl.querySelector('.np-fill');
    layer.appendChild(this.npEl);
  }

  resetForRound(x, y, z, yaw) {
    this.hp = 100;
    this.alive = true;
    this.group.visible = true;
    this.group.rotation.set(0, yaw, 0);
    this.group.position.set(x, y, z);
    this.targetPos.set(x, y, z);
    this.targetYaw = yaw;
    this.botShootCD = 0.8;
    if (this.npFill) this.npFill.style.width = '100%';
  }

  takeDamage(dmg) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - dmg);
    if (this.npFill) this.npFill.style.width = `${this.hp}%`;
    if (this.hp <= 0) {
      this.alive = false;
      this.group.visible = false;
      if (this.npEl) this.npEl.style.display = 'none';
    }
  }

  update(dt) {
    if (!this.alive) {
      if (this.npEl) this.npEl.style.display = 'none';
      return;
    }

    if (this.isBot && match.phase === 'fighting') {
      this._updateBotAI(dt);
    }

    // Smooth interpolation
    const prevPos = this.group.position.clone();
    this.group.position.lerp(this.targetPos, Math.min(1, dt * 15));

    let dyaw = this.targetYaw - this.group.rotation.y;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    this.group.rotation.y += dyaw * Math.min(1, dt * 14);

    // Limb & Slide animations
    const lerpRate = Math.min(1, dt * 14);
    const speed = prevPos.distanceTo(this.group.position) / Math.max(0.001, dt);

    if (this.slideType === 'front' || this.slideType === 'left') {
      this.group.rotation.x += (-0.42 - this.group.rotation.x) * lerpRate;
      this.group.rotation.z += (0 - this.group.rotation.z) * lerpRate;
      this.torso.position.y += (0.68 - this.torso.position.y) * lerpRate;
      this.leftLeg.rotation.x += (-1.25 - this.leftLeg.rotation.x) * lerpRate;
      this.rightLeg.rotation.x += (0.65 - this.rightLeg.rotation.x) * lerpRate;
      this.rightLeg.rotation.z += (0 - this.rightLeg.rotation.z) * lerpRate;
      this.leftArm.rotation.x += (0.35 - this.leftArm.rotation.x) * lerpRate;
      this.leftArm.rotation.z += (0 - this.leftArm.rotation.z) * lerpRate;
    } else if (this.slideType === 'right') {
      this.group.rotation.x += (-0.22 - this.group.rotation.x) * lerpRate;
      this.group.rotation.z += (0.32 - this.group.rotation.z) * lerpRate;
      this.torso.position.y += (0.68 - this.torso.position.y) * lerpRate;
      this.rightLeg.rotation.x += (-1.15 - this.rightLeg.rotation.x) * lerpRate;
      this.rightLeg.rotation.z += (-0.35 - this.rightLeg.rotation.z) * lerpRate;
      this.leftLeg.rotation.x += (0.55 - this.leftLeg.rotation.x) * lerpRate;
      this.leftArm.rotation.x += (-0.25 - this.leftArm.rotation.x) * lerpRate;
      this.leftArm.rotation.z += (0.45 - this.leftArm.rotation.z) * lerpRate;
    } else if (this.slideType === 'back') {
      this.group.rotation.x += (0.38 - this.group.rotation.x) * lerpRate;
      this.group.rotation.z += (0 - this.group.rotation.z) * lerpRate;
      this.torso.position.y += (0.74 - this.torso.position.y) * lerpRate;
      this.leftLeg.rotation.x += (0.95 - this.leftLeg.rotation.x) * lerpRate;
      this.rightLeg.rotation.x += (0.70 - this.rightLeg.rotation.x) * lerpRate;
      this.rightLeg.rotation.z += (0 - this.rightLeg.rotation.z) * lerpRate;
      this.leftArm.rotation.x += (-1.05 - this.leftArm.rotation.x) * lerpRate;
      this.leftArm.rotation.z += (0 - this.leftArm.rotation.z) * lerpRate;
    } else {
      this.group.rotation.x += (0 - this.group.rotation.x) * lerpRate;
      this.group.rotation.z += (0 - this.group.rotation.z) * lerpRate;
      this.rightLeg.rotation.z += (0 - this.rightLeg.rotation.z) * lerpRate;
      this.leftArm.rotation.x += (-0.6 - this.leftArm.rotation.x) * lerpRate;
      this.leftArm.rotation.z += (0 - this.leftArm.rotation.z) * lerpRate;

      if (speed > 0.5) {
        this.bobPhase += dt * 11;
        const s = Math.sin(this.bobPhase) * 0.55;
        this.leftLeg.rotation.x = s;
        this.rightLeg.rotation.x = -s;
      } else {
        this.leftLeg.rotation.x *= 0.85;
        this.rightLeg.rotation.x *= 0.85;
      }

      const torsoY = this.isCrouch ? 0.78 : 1.05;
      this.torso.position.y += (torsoY - this.torso.position.y) * Math.min(1, dt * 12);
    }

    this.headGroup.position.y = this.torso.position.y + 0.61;

    this._updateNameplate();
  }

  _updateBotAI(dt) {
    // Strafe & pick tactical positions
    this.botTimer -= dt;
    if (this.botTimer <= 0 || this.targetPos.distanceTo(this.botMoveTarget) < 1.2) {
      this.botTimer = 1.6 + Math.random() * 1.4;
      const pts = [
        new THREE.Vector3(-8, 0, 8),
        new THREE.Vector3(8, 0, 8),
        new THREE.Vector3(0, 2.0, 2),
        new THREE.Vector3(-12, 0, -2),
        new THREE.Vector3(12, 0, -2),
        new THREE.Vector3(0, 0, 14)
      ];
      this.botMoveTarget.copy(pts[Math.floor(Math.random() * pts.length)]);
    }

    const dir = this.botMoveTarget.clone().sub(this.targetPos);
    dir.y = 0;
    if (dir.length() > 0.2) {
      dir.normalize();
      this.targetPos.addScaledVector(dir, 6.2 * dt);
    }
    const groundY = getSupportHeight(this.targetPos.x, this.targetPos.z, this.targetPos.y);
    this.targetPos.y = groundY;

    // Face local player
    const dx = player.pos.x - this.targetPos.x;
    const dz = player.pos.z - this.targetPos.z;
    this.targetYaw = Math.atan2(dx, dz);

    // Line-of-sight check & shooting
    this.botShootCD -= dt;
    if (this.botShootCD <= 0 && player.alive) {
      this.botShootCD = 0.55 + Math.random() * 0.55;
      const eyeOrigin = this.targetPos.clone().add(new THREE.Vector3(0, 1.5, 0));
      const toPlayer = player.pos.clone().sub(eyeOrigin);
      const dist = toPlayer.length();
      const rayDir = toPlayer.clone().normalize();

      if (!rayHitsWall(eyeOrigin, rayDir, dist)) {
        playWeaponSFX('rifle');
        const endPt = player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.6));
        spawnTracer(eyeOrigin, endPt, 0xff4466);

        // Bot accuracy
        if (Math.random() < 0.42) {
          const isHead = Math.random() < 0.18;
          const dmg = isHead ? 28 : 14;
          applyLocalDamage(dmg, isHead);
        }
      }
    }
  }

  _updateNameplate() {
    if (!this.npEl) return;
    const worldPos = this.group.position.clone();
    worldPos.y += 2.25;
    const proj = worldPos.project(camera);
    if (proj.z > 1) {
      this.npEl.style.display = 'none';
      return;
    }
    const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    this.npEl.style.display = 'flex';
    this.npEl.style.left = `${sx}px`;
    this.npEl.style.top = `${sy}px`;
  }

  destroy() {
    scene.remove(this.group);
    if (this.npEl && this.npEl.parentNode) this.npEl.parentNode.removeChild(this.npEl);
  }
}

// ════════════════════════════════════════════════════════════
//  PEERJS 1v1 NETWORK MANAGER
// ════════════════════════════════════════════════════════════
class NetworkManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.isHost = false;
    this.syncTimer = 0;
  }

  connect(roomCode) {
    this.disconnect();
    const cleanRoom = roomCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'RIVAL1';
    const hostId = `RIVALS_${cleanRoom}_HOST`;
    this._initPeer(hostId, true, cleanRoom);
  }

  _initPeer(peerId, isHostAttempt, cleanRoom) {
    if (typeof Peer === 'undefined') {
      updateNetStatus('PEERJS ERROR — USE BOT MODE');
      return;
    }

    const p = new Peer(peerId, { host: '0.peerjs.com', port: 443, path: '/', secure: true, debug: 1 });
    this.peer = p;

    p.on('open', (id) => {
      player.id = id;
      this.isHost = isHostAttempt;
      player.isHost = isHostAttempt;

      if (isHostAttempt) {
        updateNetStatus(`HOSTING: ${cleanRoom}`);
        setWaitingBanner(true, `WAITING FOR RIVAL IN ROOM "${cleanRoom}"...`);
      } else {
        updateNetStatus(`JOINED: ${cleanRoom}`);
        const conn = p.connect(`RIVALS_${cleanRoom}_HOST`, { reliable: true });
        this._bindConn(conn);
      }
    });

    p.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close(); // 1v1 room full
        return;
      }
      this._bindConn(conn);
    });

    p.on('error', (err) => {
      if (isHostAttempt && err.type === 'unavailable-id') {
        try { p.destroy(); } catch (_) {}
        const clientId = `RIVALS_${cleanRoom}_P_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        this._initPeer(clientId, false, cleanRoom);
      } else {
        updateNetStatus(`NET: ${err.type}`);
      }
    });
  }

  _bindConn(conn) {
    this.conn = conn;
    conn.on('open', () => {
      setWaitingBanner(false);
      conn.send({ type: 'greet', id: player.id, name: player.name });
      if (this.isHost) {
        startMatchFromRound1();
        conn.send({ type: 'start_match' });
      }
    });

    conn.on('data', (msg) => this._onMessage(msg));

    conn.on('close', () => {
      this.conn = null;
      if (rival) {
        rival.destroy();
        rival = null;
      }
      document.getElementById('hud-rival-name').textContent = 'DISCONNECTED';
      if (gameActive && match.mode === 'online') {
        setWaitingBanner(true, 'RIVAL LEFT — WAITING FOR OPPONENT...');
      }
    });
  }

  _onMessage(msg) {
    if (!msg || !msg.type) return;

    if (msg.type === 'greet') {
      if (rival) rival.destroy();
      rival = new RivalPlayer(msg.id, msg.name, false);
      document.getElementById('hud-rival-name').textContent = msg.name.toUpperCase();
      addKillFeed(`${msg.name} entered the arena!`);
      updateScoreboard();
    } else if (msg.type === 'start_match') {
      startMatchFromRound1();
    } else if (msg.type === 'state' && rival) {
      rival.targetPos.set(msg.x, msg.y, msg.z);
      rival.targetYaw = msg.yaw;
      rival.isCrouch = msg.isCrouch;
      rival.slideType = msg.slideType || 'none';
      rival.hp = msg.hp;
      if (rival.npFill) rival.npFill.style.width = `${msg.hp}%`;
    } else if (msg.type === 'shoot') {
      playWeaponSFX(msg.weaponId);
      if (msg.from && msg.to) {
        spawnTracer(
          new THREE.Vector3(msg.from.x, msg.from.y, msg.from.z),
          new THREE.Vector3(msg.to.x, msg.to.y, msg.to.z),
          0xff4466
        );
      }
    } else if (msg.type === 'hit') {
      applyLocalDamage(msg.damage, msg.isHeadshot);
      match.rivalDamage += msg.damage;
    } else if (msg.type === 'died') {
      // Rival died -> You win the round!
      if (rival) rival.takeDamage(999);
      match.youKills++;
      onRoundEnded(true);
    } else if (msg.type === 'rematch') {
      startMatchFromRound1();
    }
  }

  send(data) {
    if (this.conn && this.conn.open) {
      this.conn.send(data);
    }
  }

  sendState(dt) {
    if (!this.conn || !this.conn.open) return;
    this.syncTimer += dt;
    if (this.syncTimer < 0.04) return; // 25Hz
    this.syncTimer = 0;

    this.conn.send({
      type: 'state',
      x: player.pos.x,
      y: player.pos.y - player.eyeHeight,
      z: player.pos.z,
      yaw: player.yaw,
      isCrouch: player.slideTimer > 0 || keys['ControlLeft'] || keys['KeyC'],
      slideType: player.slideTimer > 0 ? player.slideType : 'none',
      hp: player.hp
    });
  }

  disconnect() {
    if (this.conn) { try { this.conn.close(); } catch (_) {} this.conn = null; }
    if (this.peer) { try { this.peer.destroy(); } catch (_) {} this.peer = null; }
  }
}

// ════════════════════════════════════════════════════════════
//  COLLISION & PHYSICS HELPERS
// ════════════════════════════════════════════════════════════
function getSupportHeight(x, z, feetY) {
  let maxH = 0;
  // Check ramps
  for (const r of ramps) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      const t = THREE.MathUtils.clamp((x - r.minX) / (r.maxX - r.minX), 0, 1);
      const ry = THREE.MathUtils.lerp(r.yStart, r.yEnd, t);
      if (ry <= feetY + 0.65 && ry > maxH) maxH = ry;
    }
  }
  // Check top of blocks
  for (const c of colliders) {
    if (x + 0.35 > c.minX && x - 0.35 < c.maxX && z + 0.35 > c.minZ && z - 0.35 < c.maxZ) {
      if (c.maxY <= feetY + 0.45 && c.maxY > maxH) maxH = c.maxY;
    }
  }
  return maxH;
}

function resolveHorizontalCollisions(pos, feetY, radius = 0.4) {
  for (const c of colliders) {
    if (feetY + 1.6 > c.minY && feetY + 0.35 < c.maxY) {
      const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    }
  }
}

function rayHitsWall(origin, dir, maxDist) {
  const ray = new THREE.Ray(origin, dir);
  const box = new THREE.Box3();
  const hitPt = new THREE.Vector3();
  for (const c of colliders) {
    box.min.set(c.minX, c.minY, c.minZ);
    box.max.set(c.maxX, c.maxY, c.maxZ);
    if (ray.intersectBox(box, hitPt)) {
      if (origin.distanceTo(hitPt) < maxDist) return true;
    }
  }
  return false;
}

function raycastWalls(origin, dir) {
  const ray = new THREE.Ray(origin, dir);
  const box = new THREE.Box3();
  const hitPt = new THREE.Vector3();
  let bestDist = 120;
  let bestPt = origin.clone().addScaledVector(dir, 120);

  for (const c of colliders) {
    box.min.set(c.minX, c.minY, c.minZ);
    box.max.set(c.maxX, c.maxY, c.maxZ);
    if (ray.intersectBox(box, hitPt)) {
      const d = origin.distanceTo(hitPt);
      if (d < bestDist) {
        bestDist = d;
        bestPt = hitPt.clone();
      }
    }
  }
  // Floor plane y = 0
  if (dir.y < -0.001) {
    const tFloor = -origin.y / dir.y;
    if (tFloor > 0 && tFloor < bestDist) {
      bestDist = tFloor;
      bestPt = origin.clone().addScaledVector(dir, tFloor);
    }
  }
  return { dist: bestDist, point: bestPt };
}

// ════════════════════════════════════════════════════════════
//  VISUAL EFFECTS (TRACERS, SPARKS, DAMAGE NUMBERS)
// ════════════════════════════════════════════════════════════
function spawnTracer(from, to, color = 0xffee55) {
  const dist = from.distanceTo(to);
  if (dist < 0.2) return;
  const geom = new THREE.CylinderGeometry(0.025, 0.025, dist, 6);
  geom.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.copy(from).lerp(to, 0.5);
  mesh.lookAt(to);
  scene.add(mesh);
  tracers.push({ mesh, life: 0.11 });
}

function spawnImpactSparks(pt) {
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffcc44 })
    );
    m.position.copy(pt);
    scene.add(m);
    hitSparks.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6),
      life: 0.25
    });
  }
}

function showFloatingDamage(worldPt, dmg, isHeadshot) {
  const proj = worldPt.clone().project(camera);
  if (proj.z > 1) return;
  const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;

  const el = document.createElement('div');
  el.className = 'dmg-num' + (isHeadshot ? ' headshot' : '');
  el.textContent = isHeadshot ? `${dmg}!` : `${dmg}`;
  el.style.left = `${sx}px`;
  el.style.top = `${sy}px`;
  document.getElementById('damage-numbers-layer').appendChild(el);
  setTimeout(() => el.remove(), 700);
}

function triggerHitmarker(isHeadshot) {
  const hm = document.getElementById('hitmarker');
  hm.classList.remove('hidden', 'headshot');
  if (isHeadshot) hm.classList.add('headshot');
  clearTimeout(triggerHitmarker._t);
  triggerHitmarker._t = setTimeout(() => hm.classList.add('hidden'), 120);
}

function addKillFeed(text) {
  const kf = document.getElementById('killfeed');
  const item = document.createElement('div');
  item.className = 'kf-item';
  item.textContent = text;
  kf.appendChild(item);
  setTimeout(() => item.remove(), 4500);
}

// ════════════════════════════════════════════════════════════
//  COMBAT: SHOOTING, RELOAD, DAMAGE
// ════════════════════════════════════════════════════════════
function cw() {
  return player.weapons[player.slotIdx];
}

function switchWeapon(idx) {
  if (idx < 0 || idx >= player.weapons.length || idx === player.slotIdx) return;
  player.slotIdx = idx;
  player.isReloading = false;
  player.reloadTimer = 0;
  document.getElementById('reload-badge').classList.add('hidden');
  setActiveWeaponModel(cw().id);
  updateWeaponHUD();
}

function startReload() {
  const w = cw();
  if (!w || w.melee || player.isReloading) return;
  if (w.curAmmo >= w.mag || w.curReserve <= 0) return;
  player.isReloading = true;
  player.reloadTimer = w.reloadTime;
  document.getElementById('reload-badge').classList.remove('hidden');
  playTone(320, 480, 0.12, 'triangle', 0.08);
}

function fireWeapon() {
  if (!player.alive || player.isReloading || player.shootCooldown > 0) return;
  if (match.phase === 'countdown' || match.phase === 'round_over' || match.phase === 'match_over') return;

  const w = cw();
  if (!w) return;

  if (!w.melee) {
    if (w.curAmmo <= 0) {
      startReload();
      return;
    }
    w.curAmmo--;
    updateWeaponHUD();
    if (w.curAmmo === 0 && w.curReserve > 0) startReload();
  }

  player.shootCooldown = w.fireRate;
  player.recoilOffset = w.melee ? 0.16 : (w.id === 'sniper' ? 0.14 : 0.06);
  playWeaponSFX(w.id);

  // Flash
  if (activeWeaponGroup && activeWeaponGroup.userData.flash) {
    const f = activeWeaponGroup.userData.flash;
    f.material.opacity = 0.9;
    setTimeout(() => { f.material.opacity = 0; }, 45);
  }

  // Forward direction
  const camDir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
  const origin = player.pos.clone();
  const muzzleOrigin = origin.clone().addScaledVector(camDir, 0.6).add(new THREE.Vector3(0, -0.1, 0));

  const isAds = rightMouseDown && !w.melee;
  const spread = isAds ? w.adsSpread : w.spread;
  const raycaster = new THREE.Raycaster();

  let totalDmgDealt = 0;
  let anyHeadshot = false;
  let lastHitPt = null;

  for (let p = 0; p < w.pellets; p++) {
    const dir = camDir.clone();
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    const wallHit = raycastWalls(origin, dir);
    let endPt = wallHit.point;

    if (rival && rival.alive) {
      raycaster.set(origin, dir);
      const hits = raycaster.intersectObject(rival.group, true);
      const maxRange = w.melee ? w.range : wallHit.dist;
      if (hits.length > 0 && hits[0].distance <= maxRange) {
        const hit = hits[0];
        endPt = hit.point;
        const isHead = hit.object.userData && hit.object.userData.part === 'head';
        const dmg = Math.round(w.damage * (isHead ? w.headshotMult : 1));
        totalDmgDealt += dmg;
        if (isHead) anyHeadshot = true;
        lastHitPt = hit.point;
      } else if (!w.melee) {
        spawnImpactSparks(wallHit.point);
      }
    } else if (!w.melee) {
      spawnImpactSparks(wallHit.point);
    }

    if (!w.melee) {
      spawnTracer(muzzleOrigin, endPt, 0xffee55);
      if (net && match.mode === 'online' && p === 0) {
        net.send({ type: 'shoot', weaponId: w.id, from: muzzleOrigin, to: endPt });
      }
    }
  }

  if (totalDmgDealt > 0 && rival && rival.alive) {
    match.youDamage += totalDmgDealt;
    triggerHitmarker(anyHeadshot);
    playHitmarkerSFX(anyHeadshot);
    if (lastHitPt) showFloatingDamage(lastHitPt, totalDmgDealt, anyHeadshot);

    if (match.mode === 'bot') {
      rival.takeDamage(totalDmgDealt);
      if (!rival.alive) {
        match.youKills++;
        addKillFeed(`YOU eliminated ${rival.name}` + (anyHeadshot ? ' [HEADSHOT]' : ''));
        onRoundEnded(true);
      }
    } else if (net) {
      rival.takeDamage(totalDmgDealt); // Immediate visual feedback
      net.send({ type: 'hit', damage: totalDmgDealt, isHeadshot: anyHeadshot });
    }
  }
}

function applyLocalDamage(dmg, isHeadshot) {
  if (!player.alive || match.phase !== 'fighting') return;
  player.hp = Math.max(0, player.hp - dmg);
  updateHealthHUD();

  const vig = document.getElementById('damage-vignette');
  vig.classList.add('hit');
  setTimeout(() => vig.classList.remove('hit'), 180);
  playTone(160, 70, 0.12, 'sawtooth', 0.15);

  if (player.hp <= 0) {
    player.alive = false;
    match.youDeaths++;
    match.rivalKills++;
    addKillFeed(`${rival ? rival.name : 'RIVAL'} eliminated YOU` + (isHeadshot ? ' [HEADSHOT]' : ''));
    if (match.mode === 'online' && net) {
      net.send({ type: 'died' });
    }
    onRoundEnded(false);
  }
}

// ════════════════════════════════════════════════════════════
//  ROUND & MATCH FLOW (FIRST TO 5 ROUNDS)
// ════════════════════════════════════════════════════════════
function startMatchFromRound1() {
  match.round = 1;
  match.youScore = 0;
  match.rivalScore = 0;
  match.youKills = 0;
  match.youDeaths = 0;
  match.youDamage = 0;
  match.rivalKills = 0;
  match.rivalDeaths = 0;
  match.rivalDamage = 0;
  document.getElementById('match-end-overlay').classList.add('hidden');
  beginRoundCountdown();
}

function beginRoundCountdown() {
  match.phase = 'countdown';
  match.phaseTimer = 2.4;
  resetPlayersForRound();
  updateRoundHUD();
  showCenterBanner(`ROUND ${match.round}`, 'GET READY...');
}

function resetPlayersForRound() {
  player.hp = 100;
  player.alive = true;
  player.vel.set(0, 0, 0);
  player.slideTimer = 0;
  player.isReloading = false;
  document.getElementById('reload-badge').classList.add('hidden');

  player.weapons.forEach(w => {
    if (!w.melee) {
      w.curAmmo = w.mag;
      w.curReserve = w.reserve;
    }
  });

  // Host / Bot-mode player spawns on Blue (-Z), Client spawns on Red (+Z)
  if (player.isHost) {
    player.pos.set(0, player.eyeHeight, -22);
    player.yaw = Math.PI;
    if (rival) rival.resetForRound(0, 0, 22, 0);
  } else {
    player.pos.set(0, player.eyeHeight, 22);
    player.yaw = 0;
    if (rival) rival.resetForRound(0, 0, -22, Math.PI);
  }
  player.pitch = 0;

  updateHealthHUD();
  updateWeaponHUD();
}

function onRoundEnded(youWon) {
  if (match.phase === 'round_over' || match.phase === 'match_over') return;

  if (youWon) match.youScore++;
  else match.rivalScore++;

  updateRoundHUD();

  if (match.youScore >= match.targetScore || match.rivalScore >= match.targetScore) {
    match.phase = 'match_over';
    const victory = match.youScore >= match.targetScore;
    showCenterBanner(victory ? 'VICTORY!' : 'DEFEAT', `${match.youScore} — ${match.rivalScore}`);
    setTimeout(() => {
      hideCenterBanner();
      showMatchEnd(victory);
    }, 2000);
  } else {
    match.phase = 'round_over';
    match.phaseTimer = 2.2;
    showCenterBanner(youWon ? 'ROUND WON' : 'ROUND LOST', `${match.youScore} — ${match.rivalScore}`);
  }
}

function updateMatchPhase(dt) {
  if (match.phase === 'countdown') {
    match.phaseTimer -= dt;
    const sec = Math.ceil(match.phaseTimer);
    showCenterBanner(`ROUND ${match.round}`, sec > 0 ? `${sec}` : 'FIGHT!');
    if (match.phaseTimer <= 0) {
      match.phase = 'fighting';
      hideCenterBanner();
      playTone(660, 880, 0.16, 'triangle', 0.14);
    }
  } else if (match.phase === 'round_over') {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      match.round++;
      beginRoundCountdown();
    }
  }
}

function showMatchEnd(victory) {
  if (document.pointerLockElement) document.exitPointerLock();
  const overlay = document.getElementById('match-end-overlay');
  const res = document.getElementById('me-result');
  res.textContent = victory ? 'VICTORY' : 'DEFEAT';
  res.className = 'me-result ' + (victory ? 'win' : 'lose');
  document.getElementById('me-score').textContent = `${match.youScore} — ${match.rivalScore}`;
  overlay.classList.remove('hidden');
}

// ════════════════════════════════════════════════════════════
//  HUD UPDATES
// ════════════════════════════════════════════════════════════
function updateHealthHUD() {
  document.getElementById('hud-hp-num').textContent = Math.ceil(player.hp);
  document.getElementById('hud-hp-fill').style.width = `${player.hp}%`;
}

function updateWeaponHUD() {
  const w = cw();
  if (!w) return;
  document.getElementById('hud-ammo-cur').textContent = w.melee ? '∞' : w.curAmmo;
  document.getElementById('hud-ammo-res').textContent = w.melee ? '∞' : w.curReserve;

  const slots = document.querySelectorAll('#hud-weapon-slots .w-slot');
  slots.forEach((el, idx) => el.classList.toggle('active', idx === player.slotIdx));
}

function updateRoundHUD() {
  document.getElementById('hud-you-score').textContent = match.youScore;
  document.getElementById('hud-rival-score').textContent = match.rivalScore;
  document.getElementById('hud-round-label').textContent = `ROUND ${match.round}`;

  const youPips = document.getElementById('you-pips');
  const rivalPips = document.getElementById('rival-pips');
  youPips.innerHTML = '';
  rivalPips.innerHTML = '';
  for (let i = 0; i < match.targetScore; i++) {
    const p1 = document.createElement('div');
    p1.className = 'pip' + (i < match.youScore ? ' filled' : '');
    youPips.appendChild(p1);

    const p2 = document.createElement('div');
    p2.className = 'pip' + (i < match.rivalScore ? ' filled' : '');
    rivalPips.appendChild(p2);
  }
  updateScoreboard();
}

function updateScoreboard() {
  const tbody = document.getElementById('sb-tbody');
  if (!tbody) return;
  const rivalName = rival ? rival.name : 'WAITING...';
  tbody.innerHTML = `
    <tr>
      <td style="color:var(--cyan)">${player.name} (YOU)</td>
      <td>${match.youScore}</td>
      <td>${match.youKills}</td>
      <td>${match.youDeaths}</td>
      <td>${match.youDamage}</td>
    </tr>
    <tr>
      <td style="color:var(--red)">${rivalName}</td>
      <td>${match.rivalScore}</td>
      <td>${match.rivalKills}</td>
      <td>${match.rivalDeaths}</td>
      <td>${match.rivalDamage}</td>
    </tr>
  `;
}

function showCenterBanner(title, sub) {
  const b = document.getElementById('center-banner');
  document.getElementById('center-banner-title').textContent = title;
  document.getElementById('center-banner-sub').textContent = sub;
  b.classList.remove('hidden');
}

function hideCenterBanner() {
  document.getElementById('center-banner').classList.add('hidden');
}

function setWaitingBanner(visible, text = '') {
  const el = document.getElementById('waiting-banner');
  if (text) document.getElementById('waiting-text').textContent = text;
  el.classList.toggle('hidden', !visible);
}

function updateNetStatus(text) {
  const el = document.getElementById('net-status-label');
  if (el) el.textContent = text;
}

// ════════════════════════════════════════════════════════════
//  PLAYER MOVEMENT & CAMERA
// ════════════════════════════════════════════════════════════
function triggerSlide() {
  if (!player.grounded || player.slideTimer > 0 || player.slideCooldown > 0) return;
  const moveDir = getMoveInputDir();
  if (moveDir.lengthSq() < 0.01) return;
  player.slideDir.copy(moveDir).normalize();

  // Determine front, back, left, or right slide relative to camera look direction
  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const fDot = player.slideDir.dot(forward);
  const rDot = player.slideDir.dot(right);

  if (Math.abs(rDot) > Math.abs(fDot)) {
    player.slideType = rDot > 0 ? 'right' : 'left';
  } else {
    player.slideType = fDot < -0.15 ? 'back' : 'front';
  }
  player.lastSlideType = player.slideType;

  player.slideTimer = 0.52;
  player.slideCooldown = 0.75;
  playSlideSFX();
}

function getMoveInputDir() {
  const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const dir = new THREE.Vector3();
  if (keys['KeyW']) dir.add(forward);
  if (keys['KeyS']) dir.sub(forward);
  if (keys['KeyD']) dir.add(right);
  if (keys['KeyA']) dir.sub(right);
  return dir;
}

function updatePlayer(dt) {
  if (!player.alive) return;

  if (player.shootCooldown > 0) player.shootCooldown -= dt;
  if (player.slideCooldown > 0) player.slideCooldown -= dt;

  // Reload timer
  if (player.isReloading) {
    player.reloadTimer -= dt;
    if (player.reloadTimer <= 0) {
      const w = cw();
      if (w && !w.melee) {
        const needed = w.mag - w.curAmmo;
        const take = Math.min(needed, w.curReserve);
        w.curAmmo += take;
        w.curReserve -= take;
      }
      player.isReloading = false;
      document.getElementById('reload-badge').classList.add('hidden');
      updateWeaponHUD();
    }
  }

  // Auto-fire
  if (mouseDown && cw() && cw().auto && isPointerLocked) {
    fireWeapon();
  }

  // Movement (locked during countdown)
  const w = cw();
  const baseSpeed = 8.4 * (w ? w.speedMult : 1.0);
  const canMove = match.phase !== 'countdown';

  if (canMove) {
    const slideInd = document.getElementById('slide-indicator');
    if (player.slideTimer > 0) {
      player.slideTimer -= dt;
      const slideSpeed = baseSpeed * 1.65;
      player.pos.x += player.slideDir.x * slideSpeed * dt;
      player.pos.z += player.slideDir.z * slideSpeed * dt;
      slideInd.textContent = player.slideType.toUpperCase() + ' SLIDE';
      slideInd.classList.remove('hidden');
      if (player.slideTimer <= 0) {
        player.slideTimer = 0;
        player.slideType = 'none';
      }
    } else {
      player.slideType = 'none';
      slideInd.classList.add('hidden');
      const dir = getMoveInputDir();
      if (dir.lengthSq() > 0) {
        dir.normalize();
        player.pos.x += dir.x * baseSpeed * dt;
        player.pos.z += dir.z * baseSpeed * dt;
        player.bobPhase += dt * 11;
      }
    }

    // Jump & Gravity
    if (keys['Space'] && player.grounded) {
      player.vel.y = 8.2;
      player.grounded = false;
      player.slideTimer = 0;
      player.slideType = 'none';
    }
  }

  player.vel.y -= 22 * dt;
  player.pos.y += player.vel.y * dt;

  const isSliding = player.slideTimer > 0;
  const activeSlide = isSliding ? player.slideType : player.lastSlideType;
  const isBackSlide = activeSlide === 'back';
  const isRightSlide = activeSlide === 'right';
  const targetEye = isSliding ? (isBackSlide ? 1.05 : 0.95) : 1.7;
  player.eyeHeight += (targetEye - player.eyeHeight) * Math.min(1, dt * 14);

  let feetY = player.pos.y - player.eyeHeight;
  const supportY = getSupportHeight(player.pos.x, player.pos.z, feetY);

  if (feetY <= supportY) {
    feetY = supportY;
    player.pos.y = feetY + player.eyeHeight;
    player.vel.y = 0;
    player.grounded = true;
  } else {
    player.grounded = false;
  }

  resolveHorizontalCollisions(player.pos, feetY);

  // Smooth directional slide camera & viewmodel animation blend
  // Note: 'left' keeps the exact same animation as 'front'; 'right' counter-leans left (+roll)
  player.slideAnimBlend += ((isSliding ? 1 : 0) - player.slideAnimBlend) * Math.min(1, dt * 14);
  const targetRoll = isSliding ? (isBackSlide ? 0.075 : (isRightSlide ? 0.085 : -0.075)) : 0;
  const targetSlidePitch = isSliding ? (isBackSlide ? -0.055 : (isRightSlide ? 0.025 : 0.045)) : 0;
  player.camRoll += (targetRoll - player.camRoll) * Math.min(1, dt * 14);
  player.camSlidePitch += (targetSlidePitch - player.camSlidePitch) * Math.min(1, dt * 14);

  // Camera transform
  camera.position.copy(player.pos);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = THREE.MathUtils.clamp(player.pitch + player.camSlidePitch, -1.5, 1.5);
  camera.rotation.z = player.camRoll;

  // ADS FOV & Sniper Scope
  const isAds = rightMouseDown && w && !w.melee && isPointerLocked;
  const slideFov = isBackSlide ? 85 : 89;
  const targetFov = isAds ? w.adsFov : (isSliding ? slideFov : 80);
  currentFov += (targetFov - currentFov) * Math.min(1, dt * 14);
  camera.fov = currentFov;
  camera.updateProjectionMatrix();

  const scopeEl = document.getElementById('sniper-scope');
  const showScope = isAds && w.scoped;
  scopeEl.classList.toggle('hidden', !showScope);
  if (activeWeaponGroup) {
    activeWeaponGroup.visible = !showScope;
    const restX = isAds ? 0 : 0.22;
    const restY = isAds ? -0.11 : -0.18;
    const restZ = isAds ? -0.25 : -0.34;
    player.recoilOffset *= Math.max(0, 1 - dt * 14);
    const bobY = (player.grounded && !isSliding) ? Math.sin(player.bobPhase) * 0.008 : 0;

    // Distinct directional slide weapon viewmodel pose ('left' matches 'front'; 'right' has its own pose)
    const b = player.slideAnimBlend;
    const wOffX = isAds ? 0 : (isBackSlide ? 0.025 : (isRightSlide ? 0.045 : -0.045)) * b;
    const wOffY = isAds ? 0 : (isBackSlide ? 0.025 : (isRightSlide ? -0.035 : -0.04)) * b;
    const wOffZ = isAds ? 0 : (isBackSlide ? 0.06 : (isRightSlide ? -0.02 : -0.03)) * b;
    const wRotX = isAds ? 0 : (isBackSlide ? 0.24 : (isRightSlide ? -0.08 : -0.12)) * b;
    const wRotZ = (isBackSlide ? -1 : (isRightSlide ? -1 : 1)) * (isAds ? 0.10 : (isRightSlide ? 0.32 : 0.30)) * b;

    activeWeaponGroup.position.set(restX + wOffX, restY + bobY + wOffY, restZ + player.recoilOffset + wOffZ);
    activeWeaponGroup.rotation.x = player.recoilOffset * 1.4 + wRotX;
    activeWeaponGroup.rotation.z = wRotZ;
  }
}

// ════════════════════════════════════════════════════════════
//  MAIN LOOP & INITIALIZATION
// ════════════════════════════════════════════════════════════
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (gameActive && !isPaused) {
    updateMatchPhase(dt);
    updatePlayer(dt);
    if (rival) rival.update(dt);
    if (net && match.mode === 'online') net.sendState(dt);

    // Update tracers & sparks
    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life -= dt;
      tracers[i].mesh.material.opacity = Math.max(0, tracers[i].life / 0.11);
      if (tracers[i].life <= 0) {
        scene.remove(tracers[i].mesh);
        tracers.splice(i, 1);
      }
    }
    for (let i = hitSparks.length - 1; i >= 0; i--) {
      const s = hitSparks[i];
      s.life -= dt;
      s.vel.y -= 18 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) {
        scene.remove(s.mesh);
        hitSparks.splice(i, 1);
      }
    }
  }

  renderer.autoClear = false;
  renderer.clear();
  renderer.render(scene, camera);
  renderer.clearDepth();
  renderer.render(weaponScene, weaponCamera);
}

function startGame(mode) {
  initAudio();
  match.mode = mode;
  player.name = document.getElementById('player-name').value.trim() || 'Striker';
  document.getElementById('hud-you-name').textContent = player.name.toUpperCase();

  // Build Loadout
  const pId = document.getElementById('sel-primary').value;
  const sId = document.getElementById('sel-secondary').value;
  const mId = document.getElementById('sel-melee').value;

  player.weapons = [pId, sId, mId].map(id => {
    const base = WEAPON_DB[id];
    return { ...base, curAmmo: base.mag, curReserve: base.reserve };
  });
  player.slotIdx = 0;
  setActiveWeaponModel(player.weapons[0].id);
  document.getElementById('slot-name-0').textContent = player.weapons[0].short;
  document.getElementById('slot-name-1').textContent = player.weapons[1].short;
  document.getElementById('slot-name-2').textContent = player.weapons[2].short;

  if (rival) { rival.destroy(); rival = null; }
  if (net) net.disconnect();

  document.getElementById('main-menu').classList.remove('active');
  document.getElementById('game-container').classList.remove('hidden');
  document.getElementById('pointer-lock-overlay').classList.remove('hidden');

  gameActive = true;
  isPaused = false;

  if (mode === 'bot') {
    match.roomCode = 'PRACTICE';
    player.isHost = true;
    setWaitingBanner(false);
    rival = new RivalPlayer('bot', 'RIVAL_BOT', true);
    document.getElementById('hud-rival-name').textContent = 'RIVAL_BOT';
    document.getElementById('sb-room-tag').textContent = 'MODE: PRACTICE VS BOT';
    startMatchFromRound1();
  } else {
    const codeInput = document.getElementById('room-code').value.trim().toUpperCase();
    match.roomCode = codeInput || ('RIVAL' + Math.floor(100 + Math.random() * 899));
    document.getElementById('room-code').value = match.roomCode;
    document.getElementById('sb-room-tag').textContent = `ROOM: ${match.roomCode}`;
    document.getElementById('hud-rival-name').textContent = 'WAITING...';
    match.phase = 'waiting';
    resetPlayersForRound();
    updateRoundHUD();
    net = new NetworkManager();
    net.connect(match.roomCode);
  }
}

function leaveToMenu() {
  gameActive = false;
  isPaused = false;
  if (document.pointerLockElement) document.exitPointerLock();
  if (net) net.disconnect();
  if (rival) { rival.destroy(); rival = null; }
  document.getElementById('pause-overlay').classList.add('hidden');
  document.getElementById('match-end-overlay').classList.add('hidden');
  document.getElementById('game-container').classList.add('hidden');
  document.getElementById('main-menu').classList.add('active');
}

function copyInviteLink() {
  const codeEl = document.getElementById('room-code');
  const code = codeEl.value.trim().toUpperCase() || ('RIVAL' + Math.floor(100 + Math.random() * 899));
  codeEl.value = code;
  const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      const btn = document.getElementById('btn-copy-link');
      const prev = btn.textContent;
      btn.textContent = '✅ COPIED';
      setTimeout(() => { btn.textContent = prev; }, 1800);
    }).catch(() => prompt('Copy invite link:', url));
  } else {
    prompt('Copy invite link:', url);
  }
}

function init() {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.1, 200);
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game-canvas'), antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  clock = new THREE.Clock();
  buildRivalsArena();
  buildViewModels();

  // Pre-fill room code from URL ?room=XYZ
  const urlRoom = new URLSearchParams(window.location.search).get('room');
  if (urlRoom) document.getElementById('room-code').value = urlRoom.toUpperCase();

  // Lobby Buttons
  document.getElementById('btn-new-room').addEventListener('click', () => {
    document.getElementById('room-code').value = 'RIVAL' + Math.floor(100 + Math.random() * 899);
  });
  document.getElementById('btn-copy-link').addEventListener('click', copyInviteLink);
  document.getElementById('hud-copy-invite').addEventListener('click', copyInviteLink);
  document.getElementById('btn-play-online').addEventListener('click', () => startGame('online'));
  document.getElementById('btn-play-bot').addEventListener('click', () => startGame('bot'));

  // Pause & Match End Buttons
  document.getElementById('btn-resume').addEventListener('click', () => {
    isPaused = false;
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('game-canvas').requestPointerLock();
  });
  document.getElementById('btn-leave').addEventListener('click', leaveToMenu);
  document.getElementById('btn-quit-menu').addEventListener('click', leaveToMenu);
  document.getElementById('btn-rematch').addEventListener('click', () => {
    if (match.mode === 'online' && net) net.send({ type: 'rematch' });
    startMatchFromRound1();
    document.getElementById('game-canvas').requestPointerLock();
  });

  // Pointer Lock
  document.getElementById('pointer-lock-overlay').addEventListener('click', () => {
    document.getElementById('game-canvas').requestPointerLock();
  });
  document.addEventListener('pointerlockchange', () => {
    isPointerLocked = document.pointerLockElement === document.getElementById('game-canvas');
    if (isPointerLocked) {
      document.getElementById('pointer-lock-overlay').classList.add('hidden');
    } else if (gameActive && !isPaused && match.phase !== 'match_over') {
      document.getElementById('pointer-lock-overlay').classList.remove('hidden');
    }
  });

  // Input Listeners
  document.addEventListener('mousemove', (e) => {
    if (!isPointerLocked || !player.alive || isPaused) return;
    const sens = rightMouseDown ? 0.0013 : 0.0022;
    player.yaw -= e.movementX * sens;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * sens, -1.48, 1.48);
  });

  document.addEventListener('mousedown', (e) => {
    if (!isPointerLocked || isPaused) return;
    if (e.button === 0) {
      mouseDown = true;
      fireWeapon();
    } else if (e.button === 2) {
      rightMouseDown = true;
    }
  });

  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDown = false;
    if (e.button === 2) rightMouseDown = false;
  });

  document.addEventListener('contextmenu', e => e.preventDefault());

  document.addEventListener('wheel', (e) => {
    if (!isPointerLocked || isPaused) return;
    const next = (player.slotIdx + (e.deltaY > 0 ? 1 : -1) + 3) % 3;
    switchWeapon(next);
  });

  document.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (!gameActive) return;

    if (e.code === 'Tab') {
      e.preventDefault();
      isScoreboardOpen = !isScoreboardOpen;
      updateScoreboard();
      document.getElementById('scoreboard-overlay').classList.toggle('hidden', !isScoreboardOpen);
    }

    if (e.code === 'Escape' && match.phase !== 'match_over') {
      isPaused = !isPaused;
      document.getElementById('pause-overlay').classList.toggle('hidden', !isPaused);
      if (isPaused && document.pointerLockElement) document.exitPointerLock();
    }

    if (isPaused) return;
    if (e.code === 'Digit1') switchWeapon(0);
    if (e.code === 'Digit2') switchWeapon(1);
    if (e.code === 'Digit3') switchWeapon(2);
    if (e.code === 'KeyR') startReload();
    if (e.code === 'KeyC' || e.code === 'ControlLeft') triggerSlide();
  });

  document.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    weaponCamera.aspect = window.innerWidth / window.innerHeight;
    weaponCamera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  animate();
}

window.addEventListener('DOMContentLoaded', init);

