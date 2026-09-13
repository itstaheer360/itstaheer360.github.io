$path = "c:\taheer-tech-works\FPS game\deadzone-fps-game\game.js"
$content = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)

# 1. In updatePlayer, replace:
$oldShooting = @'
  // ─── Shooting & Bat Charging
  player.shootCooldown = Math.max(0, player.shootCooldown - dt);
  const w = cw();
  if (mouseDown && w.auto) playerShoot();
'@

$newShooting = @'
  // ─── Current weapon ref & Bat Charging UI
  const w = cw();
'@

# 2. Before screen shake, place shooting logic:
$oldBeforeShake = @'
    // Muzzle flash decay
    if (muzzleFlashTimer > 0 && muzzleFlash) {
      muzzleFlashTimer -= dt;
      if (muzzleFlashTimer <= 0) {
        muzzleFlash.material.opacity = 0;
        muzzleFlashTimer = 0;
      } else {
        muzzleFlash.material.opacity = muzzleFlashTimer / 0.055;
        muzzleFlash.rotation.z += dt * 20;
      }
    }
  }

  // ─── Screen shake
'@

$newBeforeShake = @'
    // Muzzle flash decay
    if (muzzleFlashTimer > 0 && muzzleFlash) {
      muzzleFlashTimer -= dt;
      if (muzzleFlashTimer <= 0) {
        muzzleFlash.material.opacity = 0;
        muzzleFlashTimer = 0;
      } else {
        muzzleFlash.material.opacity = muzzleFlashTimer / 0.055;
        muzzleFlash.rotation.z += dt * 20;
      }
    }

    gunGroup.updateMatrixWorld(true);
  }

  // ─── Shooting (Executes after camera recoil & gun model transforms are fully applied)
  player.shootCooldown = Math.max(0, player.shootCooldown - dt);
  if (mouseDown && w.auto) playerShoot();

  // ─── Screen shake
'@

$contentNorm = $content.Replace("`r`n", "`n")
$oldShootNorm = $oldShooting.Replace("`r`n", "`n")
$newShootNorm = $newShooting.Replace("`r`n", "`n")

if ($contentNorm.Contains($oldShootNorm)) {
    $contentNorm = $contentNorm.Replace($oldShootNorm, $newShootNorm)
    Write-Output "1. Moved shooting check from early updatePlayer."
} else {
    Write-Error "1. Failed to find oldShooting"
}

$oldShakeNorm = $oldBeforeShake.Replace("`r`n", "`n")
$newShakeNorm = $newBeforeShake.Replace("`r`n", "`n")

if ($contentNorm.Contains($oldShakeNorm)) {
    $contentNorm = $contentNorm.Replace($oldShakeNorm, $newShakeNorm)
    Write-Output "2. Added shooting check after gun model and recoil updates."
} else {
    Write-Error "2. Failed to find oldBeforeShake"
}

$content = $contentNorm.Replace("`n", "`r`n")
[System.IO.File]::WriteAllText($path, $content, [System.Text.Encoding]::UTF8)
Write-Output "File written successfully."
