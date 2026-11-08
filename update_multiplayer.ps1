$path = "c:\taheer-tech-works\FPS game\deadzone-fps-game\game.js"
$content = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)

# 1. Update performBatSwing targets & hit logic
$oldBat = @'
  // Sound: weak = whoosh, charged = whoosh + clang
  playPanSwing(isCharged);

  // Hitscan
'@
# Let's inspect performBatSwing
$content = $content -replace '(?s)function performBatSwing\(isCharged\) \{.*?playPanSwing\(isCharged\);.*?if \(intersects\.length > 0 && intersects\[0\]\.distance < range\) \{.*?\}\s*\}', @'
function performBatSwing(isCharged) {
  if (!isMobile && !isPointerLocked) return;
  if (isSwitchingWeapon) return;
  if (batState.isSwinging) return;
  if (player.shootCooldown > 0) return;

  const w = cw();
  if (!w.melee) return;

  const damage = isCharged ? 9999 : 40 + Math.floor(Math.random() * 20);
  const cooldown = isCharged ? 1.1 : 0.55;

  player.shootCooldown = cooldown;
  batState.isSwinging = true;
  batState.swingTimer = 0;
  batState.isCharged = isCharged;
  batState.windupActive = false;
  batState.isCharging = false;
  batState.chargeTime = 0;

  playPanSwing(isCharged);

  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const targets = [];
  remotePlayers.forEach(p => {
    if (p.alive) p.group.traverse(c => { if (c.isMesh) targets.push(c); });
  });

  const intersects = raycaster.intersectObjects(targets, false);
  const range = isCharged ? 3.2 : 2.2;
  if (intersects.length > 0 && intersects[0].distance < range) {
    const hitObj = intersects[0].object;
    for (const [id, rp] of remotePlayers.entries()) {
      if (!rp.alive) continue;
      let matched = false;
      rp.group.traverse(c => { if (c === hitObj) matched = true; });
      if (matched) {
        const hitPt = intersects[0].point.clone();
        const swingDir = camera.getWorldDirection(new THREE.Vector3());
        rp.takeDamage(damage, false, swingDir, hitPt, localPlayerId);
        if (networkManager) {
          networkManager.sendHit({
            targetId: rp.id,
            damage: damage,
            hitPoint: hitPt,
            shotDir: swingDir,
            canDecapitate: false,
            isHeadshot: false,
            weaponId: 'bat'
          });
        }
        showHitMarker();
        shakeIntensity = isCharged ? 0.22 : 0.08;
        break;
      }
    }
  }
}'

# 2. Update playerShoot targets to target remotePlayers and broadcast shots & hits
$content = $content -replace '(?s)const targets = \[\];\s*enemies\.forEach\(e => \{.*?if \(e\.alive\) e\.group\.traverse\(c => \{ if \(c\.isMesh\) targets\.push\(c\); \}\);\s*\}\);', @'
  const targets = [];
  remotePlayers.forEach(p => {
    if (p.alive) p.group.traverse(c => { if (c.isMesh) targets.push(c); });
  });
'@

# Update playerShoot hit detection loop
$content = $content -replace '(?s)for \(const enemy of enemies\) \{.*?if \(!enemy\.alive\) continue;.*?let matched = false;.*?enemy\.group\.traverse\(c => \{ if \(c === hitObj\) matched = true; \}\);.*?if \(matched\) \{.*?hitEnemy = enemy;.*?enemyHitDist = enemyIntersects\[0\]\.distance;.*?enemyHitPoint = enemyIntersects\[0\]\.point\.clone\(\);.*?isHeadshot = enemyHitPoint\.y > 1\.3;.*?break;.*?\}\s*\}', @'
      for (const [id, rp] of remotePlayers.entries()) {
        if (!rp.alive) continue;
        let matched = false;
        rp.group.traverse(c => { if (c === hitObj) matched = true; });
        if (matched) {
          hitEnemy = rp;
          enemyHitDist = enemyIntersects[0].distance;
          enemyHitPoint = enemyIntersects[0].point.clone();
          isHeadshot = enemyHitPoint.y > (rp.group.position.y + 1.35);
          break;
        }
      }
'@

# Update damage application & network relay inside playerShoot
$content = $content -replace '(?s)hitEnemy\.takeDamage\(dmg, canDecapitate, shotDir, enemyHitPoint\);\s*showHitMarker\(\);\s*playHitSound\(\);', @'
      hitEnemy.takeDamage(dmg, canDecapitate, shotDir, enemyHitPoint, localPlayerId);
      showHitMarker();
      playHitSound();

      if (networkManager && hitEnemy.id) {
        networkManager.sendHit({
          targetId: hitEnemy.id,
          damage: dmg,
          canDecapitate: canDecapitate,
          isHeadshot: isHeadshot,
          hitPoint: enemyHitPoint,
          shotDir: shotDir,
          weaponId: w.id
        });
      }
'@

# Broadcast shot tracer to network after pellet loop
$content = $content -replace '(?s)(// Start shotgun pump animation\s*if \(isShotgun)', @'
  if (networkManager) {
    networkManager.sendShoot({
      weaponId: w.id,
      origin: muzzleWorldPos,
      dir: baseDir,
      targetPoint: null
    });
  }

  $1
'@

# 3. Add Tab key toggle in setupInput()
$content = $content -replace "if \(e\.code === 'KeyR'\) startReload\(\);", @'
      if (e.code === 'KeyR') startReload();
      if (e.code === 'Tab') {
        e.preventDefault();
        toggleLeaderboard();
      }
'@

# 4. Update startGame() to initialize Multiplayer PvP, Codename, Room & Spawn Point
$content = $content -replace '(?s)spawnWave\(\);\s*gameState = ''playing'';', @'
  // Read Operator Codename & Room
  const nameInp = document.getElementById('player-name-input');
  const customName = (nameInp && nameInp.value) ? nameInp.value.trim() : 'Operator';
  const roomInp = document.getElementById('room-code-input');
  const customRoom = (roomInp && roomInp.value) ? roomInp.value.trim() : 'GLOBAL-PVP';

  // Initialize Network Manager
  if (!networkManager) {
    networkManager = new NetworkManager();
  }
  networkManager.connect(customName, customRoom);

  // Tactical Arena Spawn Position
  const spawnPt = getPvPSpawnPoint();
  camera.position.set(spawnPt.x, player.eyeHeight, spawnPt.z);
  camera.rotation.set(0, 0, 0);

  localKills = 0;
  localDeaths = 0;
  localScore = 0;
  document.getElementById('kills').textContent = '0';
  const dHud = document.getElementById('deaths-hud');
  if (dHud) dHud.textContent = '0';

  gameState = 'playing';
'@

# 5. Update gameLoop() to handle killcam, network updates, and remote players
$content = $content -replace '(?s)function gameLoop\(\) \{.*?if \(gameState === ''playing'' \|\| gameState === ''wavecomplete'' \|\| gameState === ''gameover''\) \{.*?updatePlayer\(dt\);.*?let alive = 0;.*?enemies\.forEach\(e => \{ e\.update\(dt\); if \(e\.alive\) alive\+\+; \}\);.*?if \(gameState === ''playing''\) \{.*?document\.getElementById\(''enemy-num''\)\.textContent = alive;.*?checkWaveComplete\(\);.*?\}', @'
function gameLoop() {
  requestAnimationFrame(gameLoop);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (gameState === 'playing' || gameState === 'wavecomplete' || gameState === 'gameover') {
    if (respawnInvulnerableTimer > 0) {
      respawnInvulnerableTimer -= dt;
    }

    if (killcamState.active) {
      updateKillcam(dt);
    } else if (player.alive) {
      updatePlayer(dt);
    }

    // Network Sync
    if (networkManager && gameState === 'playing') {
      networkManager.sendUpdate(dt);
    }

    // Update Remote Players
    remotePlayers.forEach(rp => rp.update(dt));

    const totalCombatants = remotePlayers.size + 1;
    const enemyNumEl = document.getElementById('enemy-num');
    if (enemyNumEl) enemyNumEl.textContent = totalCombatants;
'@

# 6. Setup HUD Tab and Room buttons in init()
$content = $content -replace '(?s)(// Resize handler\s*window\.addEventListener\(''resize'', \(\) => \{)', @'
  // HUD Leaderboard Tab Button & Room Generator
  const hudTabBtn = document.getElementById('hud-tab-btn');
  if (hudTabBtn) {
    hudTabBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLeaderboard();
    });
  }

  const btnCreateRoom = document.getElementById('btn-create-room');
  if (btnCreateRoom) {
    btnCreateRoom.addEventListener('click', () => {
      const randomCode = 'DZ' + Math.floor(Math.random() * 899 + 100);
      const rInp = document.getElementById('room-code-input');
      if (rInp) rInp.value = randomCode;
    });
  }

  const lbOverlay = document.getElementById('leaderboard-overlay');
  if (lbOverlay) {
    lbOverlay.addEventListener('click', (e) => {
      if (e.target === lbOverlay) toggleLeaderboard(false);
    });
  }

  $1
'@

[System.IO.File]::WriteAllText($path, $content, [System.Text.Encoding]::UTF8)
Write-Output "Successfully updated game.js with Multiplayer PvP, Killcam & Leaderboard!"

