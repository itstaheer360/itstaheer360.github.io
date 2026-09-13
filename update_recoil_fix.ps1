$path = "c:\taheer-tech-works\FPS game\deadzone-fps-game\game.js"
$content = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)

# 1. Update getPlayerMuzzleWorldPos()
$oldMuzzleFunc = @'
function getPlayerMuzzleWorldPos() {
  const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
  const rgt = new THREE.Vector3(1, 0, 0).applyEuler(camera.rotation);
  const up = new THREE.Vector3(0, 1, 0).applyEuler(camera.rotation);

  if (isAds) {
    return camera.position.clone()
      .addScaledVector(fwd, 0.75)
      .addScaledVector(up, -0.05);
  } else {
    return camera.position.clone()
      .addScaledVector(fwd, 0.68)
      .addScaledVector(rgt, 0.22)
      .addScaledVector(up, -0.14);
  }
}
'@

$newMuzzleFunc = @'
function getPlayerMuzzleWorldPos() {
  const w = cw();
  const usingAds = isAds && !w.melee && !isSwitchingWeapon && !w.isReloading;
  const isSniperScope = usingAds && w.id === 'sniper';

  // In full-screen sniper scope overlay, bullet emerges directly along the scope reticle
  if (isSniperScope) {
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    return camera.position.clone().addScaledVector(fwd, 0.4);
  }

  // Use the exact transformed 3D position of the weapon muzzle flash mesh
  if (gunGroup && gunGroup.userData.muzzleFlash) {
    gunGroup.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const camMuzzlePos = new THREE.Vector3();
    gunGroup.userData.muzzleFlash.getWorldPosition(camMuzzlePos);
    return camMuzzlePos.applyMatrix4(camera.matrixWorld);
  }

  // Robust fallback
  const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
  const rgt = new THREE.Vector3(1, 0, 0).applyEuler(camera.rotation);
  const up = new THREE.Vector3(0, 1, 0).applyEuler(camera.rotation);

  if (usingAds) {
    return camera.position.clone()
      .addScaledVector(fwd, 0.75)
      .addScaledVector(up, -0.05);
  } else {
    return camera.position.clone()
      .addScaledVector(fwd, 0.68)
      .addScaledVector(rgt, 0.22)
      .addScaledVector(up, -0.14);
  }
}
'@

$contentNorm = $content.Replace("`r`n", "`n")
$oldMuzzleNorm = $oldMuzzleFunc.Replace("`r`n", "`n")
$newMuzzleNorm = $newMuzzleFunc.Replace("`r`n", "`n")
if ($contentNorm.Contains($oldMuzzleNorm)) {
    $contentNorm = $contentNorm.Replace($oldMuzzleNorm, $newMuzzleNorm)
    Write-Output "1. Updated getPlayerMuzzleWorldPos with normalized line breaks."
} else {
    Write-Error "1. Failed to find getPlayerMuzzleWorldPos"
}

# 2. Update playerShoot() muzzle smoke and bullet trajectory
$oldShootBlock = @'
  // Compute 3D world origin of the gun muzzle
  const muzzleWorldPos = getPlayerMuzzleWorldPos();

  // Spawn expanding gunpowder smoke from the barrel tip
  spawnMuzzleSmoke(w.id, muzzleWorldPos, camera.getWorldDirection(new THREE.Vector3()));

  // Raycaster from screen center (camera view)
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
'@

$newShootBlock = @'
  // Compute 3D world origin of the gun muzzle
  const muzzleWorldPos = getPlayerMuzzleWorldPos();

  // Raycaster from screen center (camera view)
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const aimDir = raycaster.ray.direction.clone();

  // Spawn expanding gunpowder smoke from the barrel tip
  spawnMuzzleSmoke(w.id, muzzleWorldPos, aimDir);
'@

$oldShootNorm = $oldShootBlock.Replace("`r`n", "`n")
$newShootNorm = $newShootBlock.Replace("`r`n", "`n")

if ($contentNorm.Contains($oldShootNorm)) {
    $contentNorm = $contentNorm.Replace($oldShootNorm, $newShootNorm)
    Write-Output "2. Updated playerShoot smoke block successfully."
} else {
    Write-Error "2. Failed to find oldShootBlock"
}

$oldSpawnBullet = 'spawnPlayerBullet(w.id, muzzleWorldPos, shotDir, targetDist, targetPoint, targetNormal, isEnemyHit);'
$newSpawnBullet = @'
const bulletFlightDir = targetPoint ? targetPoint.clone().sub(muzzleWorldPos).normalize() : shotDir;
    const bulletDist = targetPoint ? muzzleWorldPos.distanceTo(targetPoint) : targetDist;
    spawnPlayerBullet(w.id, muzzleWorldPos, bulletFlightDir, bulletDist, targetPoint, targetNormal, isEnemyHit);
'@

$oldSpawnNorm = $oldSpawnBullet.Replace("`r`n", "`n")
$newSpawnNorm = $newSpawnBullet.Replace("`r`n", "`n")

if ($contentNorm.Contains($oldSpawnNorm)) {
    $contentNorm = $contentNorm.Replace($oldSpawnNorm, $newSpawnNorm)
    Write-Output "3. Updated spawnPlayerBullet call successfully."
} else {
    Write-Error "3. Failed to find oldSpawnBullet"
}

# 3. Remove conflicting lerp in gunGroup.rotation.x
$oldConflictingLerp = @'
        } else if (!w.melee) {
          gunGroup.rotation.x += (0 - gunGroup.rotation.x) * dt * 12;
          if (w.id === 'shotgun' && gunGroup.userData.leftHand && gunGroup.userData.handRest) {
            gunGroup.userData.leftHand.position.lerp(gunGroup.userData.handRest, dt * 15);
          }
        }
'@

$newConflictingLerp = @'
        } else if (!w.melee) {
          if (w.id === 'shotgun' && gunGroup.userData.leftHand && gunGroup.userData.handRest) {
            gunGroup.userData.leftHand.position.lerp(gunGroup.userData.handRest, dt * 15);
          }
        }
'@

$oldLerpNorm = $oldConflictingLerp.Replace("`r`n", "`n")
$newLerpNorm = $newConflictingLerp.Replace("`r`n", "`n")

if ($contentNorm.Contains($oldLerpNorm)) {
    $contentNorm = $contentNorm.Replace($oldLerpNorm, $newLerpNorm)
    Write-Output "4. Removed conflicting gunGroup.rotation.x lerp successfully."
} else {
    Write-Error "4. Failed to find oldConflictingLerp"
}

# 4. Remove camera.rotation.x = player.pitch from top of updatePlayer and apply camera with recoil
$oldTopCamera = @'
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
'@

$newTopCamera = @'
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = Math.max(-1.45, Math.min(1.45, player.pitch + weaponRecoil.pitchDisp));
  camera.updateMatrixWorld(true);
'@

$oldTopNorm = $oldTopCamera.Replace("`r`n", "`n")
$newTopNorm = $newTopCamera.Replace("`r`n", "`n")

if ($contentNorm.Contains($oldTopNorm)) {
    $contentNorm = $contentNorm.Replace($oldTopNorm, $newTopNorm)
    Write-Output "5. Updated camera rotation initialization at top of updatePlayer successfully."
} else {
    Write-Error "5. Failed to find oldTopCamera"
}

# Save back to file with CRLF
$content = $contentNorm.Replace("`n", "`r`n")
[System.IO.File]::WriteAllText($path, $content, [System.Text.Encoding]::UTF8)
Write-Output "File written successfully."
