import * as THREE from 'three';

export const TEAM_COLORS = {
  red: 0xff2a55,
  yellow: 0xffcc00,
  green: 0x00ff66,
  blue: 0x0099ff
};

export const TEAM_HEX_STRINGS = {
  red: '#ff2a55',
  yellow: '#ffcc00',
  green: '#00ff66',
  blue: '#0099ff'
};

// --- Shared Material Cache across all 60 character units ---
const sharedBodyMat = new THREE.MeshStandardMaterial({
  color: 0x1a202c,
  roughness: 0.4,
  metalness: 0.6
});

const sharedArmorMat = new THREE.MeshStandardMaterial({
  color: 0x2d3748,
  roughness: 0.3,
  metalness: 0.7
});

const sharedGlowMats = {
  red: new THREE.MeshBasicMaterial({ color: TEAM_COLORS.red }),
  yellow: new THREE.MeshBasicMaterial({ color: TEAM_COLORS.yellow }),
  green: new THREE.MeshBasicMaterial({ color: TEAM_COLORS.green }),
  blue: new THREE.MeshBasicMaterial({ color: TEAM_COLORS.blue })
};

// --- Shared Geometries across all 60 character units ---
const sharedHeadGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
const sharedVisorGeo = new THREE.BoxGeometry(0.32, 0.1, 0.1);
const sharedTorsoGeo = new THREE.BoxGeometry(0.55, 0.7, 0.35);
const sharedChestGeo = new THREE.BoxGeometry(0.48, 0.4, 0.1);

const sharedCoreGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.04, 8);
sharedCoreGeo.rotateX(Math.PI / 2);

const sharedPackGeo = new THREE.BoxGeometry(0.35, 0.45, 0.15);
const sharedStripGeo = new THREE.BoxGeometry(0.05, 0.3, 0.02);

const sharedArmGeo = new THREE.BoxGeometry(0.16, 0.6, 0.16);
const sharedShoulderGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
const sharedLegGeo = new THREE.BoxGeometry(0.18, 0.7, 0.18);

const sharedRBodyGeo = new THREE.BoxGeometry(0.1, 0.14, 0.6);
const sharedRBarrelGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8);
sharedRBarrelGeo.rotateX(Math.PI / 2);

const sharedRNozzleGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.08, 8);
sharedRNozzleGeo.rotateX(Math.PI / 2);

const sharedRScopeGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8);
sharedRScopeGeo.rotateX(Math.PI / 2);

// Invisible material for raycast hit proxies (Raycaster tests geometry, WebGL skips drawing)
const sharedHitProxyMat = new THREE.MeshBasicMaterial({ visible: false });
const sharedHitProxyGeo = new THREE.CylinderGeometry(0.4, 0.4, 1.4, 8);
sharedHitProxyGeo.translate(0, 0.7, 0);

/**
 * Creates a procedural 3D sci-fi Laser Tag character model
 */
export class CharacterMesh {
  static createCharacterGroup(teamKey) {
    const glowMat = sharedGlowMats[teamKey] || sharedGlowMats.red;
    const bodyMat = sharedBodyMat;
    const armorMat = sharedArmorMat;
    const group = new THREE.Group();

    // Raycast hit proxy mesh (body/torso)
    const hitProxyMesh = new THREE.Mesh(sharedHitProxyGeo, sharedHitProxyMat);

    // 1. Head & Helmet
    const headGroup = new THREE.Group();
    headGroup.position.y = 1.6;

    const headMesh = new THREE.Mesh(sharedHeadGeo, armorMat);
    headGroup.add(headMesh);

    // Glowing Visor
    const visorMesh = new THREE.Mesh(sharedVisorGeo, glowMat);
    visorMesh.position.set(0, 0.05, -0.15);
    headGroup.add(visorMesh);
    group.add(headGroup);

    // 2. Torso & Chest Plate
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 1.05;

    const torsoMesh = new THREE.Mesh(sharedTorsoGeo, bodyMat);
    torsoMesh.castShadow = true; // Primary shadow caster for character
    torsoMesh.receiveShadow = true;
    torsoGroup.add(torsoMesh);

    // Chest Armor Plate
    const chestMesh = new THREE.Mesh(sharedChestGeo, armorMat);
    chestMesh.position.set(0, 0.1, -0.15);
    torsoGroup.add(chestMesh);

    // Glowing Core Emblem
    const coreMesh = new THREE.Mesh(sharedCoreGeo, glowMat);
    coreMesh.position.set(0, 0.1, -0.21);
    torsoGroup.add(coreMesh);

    // Back Power Pack (Laser Battery)
    const packMesh = new THREE.Mesh(sharedPackGeo, armorMat);
    packMesh.position.set(0, 0.05, 0.2);
    torsoGroup.add(packMesh);

    // Battery glow strips
    const strip1 = new THREE.Mesh(sharedStripGeo, glowMat);
    const strip2 = new THREE.Mesh(sharedStripGeo, glowMat);
    strip1.position.set(-0.08, 0.05, 0.28);
    strip2.position.set(0.08, 0.05, 0.28);
    torsoGroup.add(strip1, strip2);

    group.add(torsoGroup);

    // 3. Arms & Rifle
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(-0.35, 1.25, 0);
    const leftArm = new THREE.Mesh(sharedArmGeo, bodyMat);
    leftArm.position.y = -0.25;
    leftArmGroup.add(leftArm);

    const leftShoulder = new THREE.Mesh(sharedShoulderGeo, armorMat);
    leftArmGroup.add(leftShoulder);
    group.add(leftArmGroup);

    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.35, 1.25, 0);
    const rightArm = new THREE.Mesh(sharedArmGeo, bodyMat);
    rightArm.position.y = -0.25;
    rightArmGroup.add(rightArm);

    const rightShoulder = new THREE.Mesh(sharedShoulderGeo, armorMat);
    rightArmGroup.add(rightShoulder);

    // Rifle Model
    const rifleGroup = new THREE.Group();
    rifleGroup.position.set(0, -0.3, -0.3);

    // Rifle Body
    const rBodyMesh = new THREE.Mesh(sharedRBodyGeo, armorMat);
    rifleGroup.add(rBodyMesh);

    // Rifle Barrel
    const rBarrelMesh = new THREE.Mesh(sharedRBarrelGeo, bodyMat);
    rBarrelMesh.position.set(0, 0.02, -0.4);
    rifleGroup.add(rBarrelMesh);

    // Laser Emitter Nozzle (Glows in team color)
    const rNozzleMesh = new THREE.Mesh(sharedRNozzleGeo, glowMat);
    rNozzleMesh.position.set(0, 0.02, -0.56);
    rNozzleMesh.name = 'muzzleNozzle';
    rifleGroup.add(rNozzleMesh);

    // Rifle Scope
    const rScopeMesh = new THREE.Mesh(sharedRScopeGeo, bodyMat);
    rScopeMesh.position.set(0, 0.1, -0.1);
    rifleGroup.add(rScopeMesh);

    rightArmGroup.add(rifleGroup);
    group.add(rightArmGroup);

    // 4. Legs (Stuck together)
    const leftLegGroup = new THREE.Group();
    leftLegGroup.position.set(-0.09, 0.7, 0);
    const leftLeg = new THREE.Mesh(sharedLegGeo, bodyMat);
    leftLeg.position.y = -0.35;
    leftLegGroup.add(leftLeg);
    group.add(leftLegGroup);

    const rightLegGroup = new THREE.Group();
    rightLegGroup.position.set(0.09, 0.7, 0);
    const rightLeg = new THREE.Mesh(sharedLegGeo, bodyMat);
    rightLeg.position.y = -0.35;
    rightLegGroup.add(rightLeg);
    group.add(rightLegGroup);

    // Add hitProxyMesh to main group
    group.add(hitProxyMesh);

    // Store references for animation & raycasting
    group.userData = {
      head: headGroup,
      headMesh: headMesh,
      hitProxy: hitProxyMesh,
      leftArm: leftArmGroup,
      rightArm: rightArmGroup,
      leftLeg: leftLegGroup,
      rightLeg: rightLegGroup,
      torso: torsoGroup,
      rifle: rifleGroup,
      nozzle: rNozzleMesh,
      team: teamKey
    };

    return group;
  }

  /**
   * Smoothly interpolates character group body parts for crouched vs standing stance
   */
  static updateCrouchState(group, isCrouching, delta) {
    if (!group || !group.userData) return;
    const ud = group.userData;
    const alpha = 1 - Math.exp(-14 * delta);

    const targetHeadY = isCrouching ? 1.05 : 1.6;
    const targetTorsoY = isCrouching ? 0.65 : 1.05;
    const targetArmY = isCrouching ? 0.82 : 1.25;
    const targetLegY = isCrouching ? 0.45 : 0.7;
    const targetLegScaleY = isCrouching ? 0.6 : 1.0;
    const targetHitProxyScaleY = isCrouching ? 0.6 : 1.0;

    if (ud.head) ud.head.position.y = THREE.MathUtils.lerp(ud.head.position.y, targetHeadY, alpha);
    if (ud.torso) ud.torso.position.y = THREE.MathUtils.lerp(ud.torso.position.y, targetTorsoY, alpha);
    if (ud.leftArm) ud.leftArm.position.y = THREE.MathUtils.lerp(ud.leftArm.position.y, targetArmY, alpha);
    if (ud.rightArm) ud.rightArm.position.y = THREE.MathUtils.lerp(ud.rightArm.position.y, targetArmY, alpha);

    if (ud.leftLeg) {
      ud.leftLeg.position.y = THREE.MathUtils.lerp(ud.leftLeg.position.y, targetLegY, alpha);
      ud.leftLeg.scale.y = THREE.MathUtils.lerp(ud.leftLeg.scale.y, targetLegScaleY, alpha);
    }
    if (ud.rightLeg) {
      ud.rightLeg.position.y = THREE.MathUtils.lerp(ud.rightLeg.position.y, targetLegY, alpha);
      ud.rightLeg.scale.y = THREE.MathUtils.lerp(ud.rightLeg.scale.y, targetLegScaleY, alpha);
    }

    if (ud.hitProxy) {
      ud.hitProxy.scale.y = THREE.MathUtils.lerp(ud.hitProxy.scale.y, targetHitProxyScaleY, alpha);
    }
  }

  // Creates Canvas Sprite overhead HP bar & Name Tag
  static createOverheadHUD(name, teamKey, initialRole = null) {
    const canvas = document.createElement('canvas');
    canvas.width = 280;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    let texture = null;
    let lastHp = -1;
    let currentRole = initialRole;

    const roleBadges = {
      HOLD_LINE: '🛡️ HOLD',
      FLANK: '🏃 FLANK',
      RUSH: '🔥 RUSH',
      SNIPER: '🎯 SNIPER',
      BODYGUARD: '👑 ESCORT',
      SCOUT: '🏹 SCOUT',
      DEFENDER: '🛡️ DEFEND'
    };

    const updateHUD = (hp = 100, newRole = null) => {
      const roundedHp = Math.ceil(Math.max(0, hp));
      if (newRole !== null) currentRole = newRole;
      if (roundedHp === lastHp && newRole === null) return;
      lastHp = roundedHp;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const roleLabel = currentRole && roleBadges[currentRole] ? ` [${roleBadges[currentRole]}]` : '';

      // Name Text & Tactical Role Tag
      ctx.font = 'bold 18px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = TEAM_HEX_STRINGS[teamKey] || '#ffffff';
      ctx.shadowColor = TEAM_HEX_STRINGS[teamKey] || '#ffffff';
      ctx.shadowBlur = 8;
      ctx.fillText(`${name}${roleLabel} (${roundedHp} HP)`, 140, 24);
      ctx.shadowBlur = 0;

      // HP Bar Background Outline
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(40, 34, 200, 18);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(40, 34, 200, 18);

      // Dynamic HP Color: Green (>60%) -> Yellow (30-60%) -> Red (<30%)
      let hpColor = '#00ffaa';
      if (hp < 30) hpColor = '#ff2a55';
      else if (hp < 60) hpColor = '#ffcc00';

      // HP Fill
      const hpWidth = Math.max(0, Math.min(196, (hp / 100) * 196));
      ctx.fillStyle = hpColor;
      ctx.fillRect(42, 36, hpWidth, 14);

      if (texture) {
        texture.needsUpdate = true;
      }
    };

    updateHUD(100, initialRole);

    texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const spriteMat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false
    });

    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.2, 0.8, 1);
    sprite.position.y = 2.4;

    sprite.userData = {
      canvas,
      ctx,
      texture,
      updateHUD
    };

    return sprite;
  }
}
