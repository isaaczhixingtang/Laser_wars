import * as THREE from 'three';
import { TEAM_COLORS } from './CharacterMesh.js';

// Pre-allocated reusable math objects for zero-allocation weapon firing
const _weaponRaycaster = new THREE.Raycaster();
const _hitPoint = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _finalHitPoint = new THREE.Vector3();
const _midpoint = new THREE.Vector3();
const _targetMeshes = [];

// Shared geometry for pooled laser beams (unit cylinder scaled to length & radius)
const _baseCylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
_baseCylinderGeo.rotateX(Math.PI / 2);

const _beamMaterialCache = new Map();
function getBeamMaterial(colorHex) {
  if (!_beamMaterialCache.has(colorHex)) {
    _beamMaterialCache.set(colorHex, new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95
    }));
  }
  return _beamMaterialCache.get(colorHex);
}

const _particleMaterialCache = new Map();
function getParticleMaterial(colorHex) {
  if (!_particleMaterialCache.has(colorHex)) {
    _particleMaterialCache.set(colorHex, new THREE.PointsMaterial({
      color: colorHex,
      size: 0.25,
      transparent: true,
      opacity: 1.0
    }));
  }
  return _particleMaterialCache.get(colorHex);
}

export const WEAPON_CATALOG = {
  laser_rifle: {
    id: 'laser_rifle',
    name: 'Standard Laser Rifle',
    icon: '⚡',
    price: 0,
    damage: 10,
    capacity: 100,
    fireRate: 0.15,
    batteryCost: 10,
    range: 130,
    description: 'Standard issue rapid-fire laser tag rifle. Balanced accuracy and fast auto-recharge.'
  },
  smg: {
    id: 'smg',
    name: 'Hyper SMG',
    icon: '⚡',
    price: 76,
    damage: 14,
    capacity: 150,
    fireRate: 0.06,
    batteryCost: 5,
    range: 90,
    description: 'Compact submachine gun with ultra-fast rate of fire and rapid reload speed.'
  },
  machine_gun: {
    id: 'machine_gun',
    name: 'Heavy Machine Gun',
    icon: '💥',
    price: 95,
    damage: 18,
    capacity: 200,
    fireRate: 0.08,
    batteryCost: 6,
    range: 140,
    description: 'Heavy automatic laser machine gun with massive suppression output and high capacity.'
  },
  pulse_rifle: {
    id: 'pulse_rifle',
    name: 'Pulse Laser Rifle',
    icon: '⚡',
    price: 114,
    damage: 24,
    capacity: 120,
    fireRate: 0.12,
    batteryCost: 8.3,
    range: 150,
    description: 'High-tech burst pulse rifle featuring rapid energy discharge and superior stability.'
  },
  shotgun: {
    id: 'shotgun',
    name: 'Tactical Shotgun',
    icon: '🔥',
    price: 152,
    damage: 45,
    capacity: 6,
    fireRate: 0.6,
    batteryCost: 16.6,
    range: 65,
    pellets: 5,
    spread: 0.12,
    description: 'Devastating close-range scatter laser emitting 5 high-impact energy pellets per blast.'
  },
  flamethrower: {
    id: 'flamethrower',
    name: 'Plasma Incinerator',
    icon: '🔥',
    price: 228,
    damage: 35,
    capacity: 180,
    fireRate: 0.07,
    batteryCost: 5,
    range: 45,
    pellets: 3,
    spread: 0.18,
    description: 'Short-range plasma flame thrower spraying continuous destructive energy streams.'
  },
  sniper: {
    id: 'sniper',
    name: 'Plasma Sniper Rifle',
    icon: '🎯',
    price: 228,
    damage: 75,
    capacity: 5,
    fireRate: 1.1,
    batteryCost: 20,
    range: 200,
    description: 'High-caliber long-range sniper rifle dealing massive precision damage and instant headshot kills.'
  },
  grenade_launcher: {
    id: 'grenade_launcher',
    name: 'Laser Grenade Launcher',
    icon: '💣',
    price: 285,
    damage: 90,
    capacity: 4,
    fireRate: 0.9,
    batteryCost: 25,
    range: 100,
    isExplosive: true,
    splashRadius: 12,
    description: 'Launches heavy plasma explosive charges that detonate with a wide area-of-effect blast radius.'
  },
  beam_minigun: {
    id: 'beam_minigun',
    name: 'Vulcan Beam Minigun',
    icon: '💥',
    price: 342,
    damage: 22,
    capacity: 300,
    fireRate: 0.05,
    batteryCost: 4,
    range: 160,
    description: 'Devastating high-velocity rotary minigun with unparalleled suppression fire rate.'
  },
  plasma_cannon: {
    id: 'plasma_cannon',
    name: 'Heavy Plasma Cannon',
    icon: '🔮',
    price: 380,
    damage: 130,
    capacity: 3,
    fireRate: 1.4,
    batteryCost: 33.3,
    range: 180,
    isExplosive: true,
    splashRadius: 16,
    description: 'Supercharged heavy artillery plasma cannon with massive explosive radius.'
  },
  railgun: {
    id: 'railgun',
    name: 'Hyper Railgun',
    icon: '⚡',
    price: 475,
    damage: 150,
    capacity: 4,
    fireRate: 1.5,
    batteryCost: 25,
    range: 250,
    description: 'Electromagnetic hyper railgun delivering instant armor-piercing damage.'
  }
};

export class Weapon {
  constructor(scene, soundSynth) {
    this.scene = scene;
    this.soundSynth = soundSynth;

    this.activeBeams = [];
    this.beamPool = [];
    this.wrapperBeamPool = [];

    this.activeParticles = [];
    this.particlePool = [];
    this.wrapperParticlePool = [];
  }

  /**
   * Fires a laser beam from origin vector in direction vector
   */
  fireLaser({
    shooter,
    origin,
    direction,
    isScoped = false,
    teamKey,
    targets = [],
    arenaColliders = [],
    onHitCallback,
    skipAudio = false,
    weaponKey = 'laser_rifle'
  }) {
    const config = WEAPON_CATALOG[weaponKey] || WEAPON_CATALOG.laser_rifle;
    const laserColor = TEAM_COLORS[teamKey] || 0xff0055;
    const baseDamage = isScoped ? config.damage * 1.5 : config.damage;

    // Shotgun pellet handling
    const pelletCount = config.pellets || 1;
    let mainHitResult = null;

    for (let p = 0; p < pelletCount; p++) {
      const shotDir = direction.clone();
      if (p > 0 || config.spread) {
        const spreadAmt = config.spread || 0.02;
        shotDir.x += (Math.random() - 0.5) * spreadAmt;
        shotDir.y += (Math.random() - 0.5) * spreadAmt;
        shotDir.z += (Math.random() - 0.5) * spreadAmt;
        shotDir.normalize();
      }

      // Raycast setup
      _weaponRaycaster.set(origin, shotDir);
      _weaponRaycaster.near = 0.2;
      _weaponRaycaster.far = config.range || 120;
      
      // Gather candidate target sub-meshes without traversing scene graphs or allocating maps
      _targetMeshes.length = 0;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (t && t.isAlive && t !== shooter && t.team !== teamKey) {
          const dx = t.position.x - origin.x;
          const dz = t.position.z - origin.z;
          const distSq = dx * dx + dz * dz;
          if (distSq <= 40000 && distSq > 0.01) {
            const invDist = 1.0 / Math.sqrt(distSq);
            const dot = (dx * invDist) * shotDir.x + (dz * invDist) * shotDir.z;
            if (dot > -0.1) {
              const meshes = t.subMeshes;
              if (meshes) {
                for (let j = 0; j < meshes.length; j++) {
                  _targetMeshes.push(meshes[j]);
                }
              }
            }
          }
        }
      }

      const intersects = _weaponRaycaster.intersectObjects(_targetMeshes, false);
      _hitPoint.copy(origin).addScaledVector(shotDir, config.range || 100);
      let hitCombatant = null;
      let isHeadshot = false;

      if (intersects.length > 0) {
        const hit = intersects[0];
        _hitPoint.copy(hit.point);
        const victim = hit.object.userData.combatant;

        if (victim && victim.team !== teamKey) {
          hitCombatant = victim;
          const ud = victim.group ? victim.group.userData : null;
          if (ud && (hit.object === ud.headMesh || (hit.object.parent && hit.object.parent.parent && hit.object.parent.parent.userData && hit.object.parent.parent.userData.head === hit.object.parent))) {
            isHeadshot = true;
          }
        }
      }

      // Raycast against nearby arena wall colliders
      let currentHitDistSq = origin.distanceToSquared(_hitPoint);
      const ray = _weaponRaycaster.ray;
      for (let i = 0; i < arenaColliders.length; i++) {
        const box = arenaColliders[i];
        const center = box.getCenter(_targetVec);
        const dx = center.x - origin.x;
        const dz = center.z - origin.z;
        if (dx * dx + dz * dz > 22500) continue;

        if (ray.intersectBox(box, _targetVec)) {
          const dSq = origin.distanceToSquared(_targetVec);
          if (dSq < currentHitDistSq) {
            currentHitDistSq = dSq;
            _hitPoint.copy(_targetVec);
            hitCombatant = null;
          }
        }
      }

      _finalHitPoint.copy(_hitPoint);

      // Visual Laser Beam & Impact Particles
      this.createLaserBeam(origin, _finalHitPoint, laserColor, isScoped || weaponKey === 'sniper');
      this.createImpactParticles(_finalHitPoint, laserColor);

      // Explosive Grenade Splash Damage
      if (config.isExplosive) {
        const splashRad = config.splashRadius || 10;
        const splashRadSq = splashRad * splashRad;
        targets.forEach(t => {
          if (t && t.isAlive && t !== shooter && t.team !== teamKey) {
            const distSq = t.position.distanceToSquared(_finalHitPoint);
            if (distSq <= splashRadSq) {
              const falloff = 1 - Math.sqrt(distSq) / splashRad;
              const splashDmg = Math.round(baseDamage * falloff);
              if (splashDmg > 0 && onHitCallback) {
                onHitCallback({
                  shooter,
                  victim: t,
                  damage: splashDmg,
                  isHeadshot: false,
                  isScoped,
                  hitPoint: _finalHitPoint.clone(),
                  direction: shotDir.clone()
                });
              }
            }
          }
        });
      } else if (hitCombatant && onHitCallback) {
        const dmgPerPellet = pelletCount > 1 ? Math.round(baseDamage / pelletCount) : baseDamage;
        const finalDamage = isHeadshot ? dmgPerPellet * 2 : dmgPerPellet;
        onHitCallback({
          shooter,
          victim: hitCombatant,
          damage: finalDamage,
          isHeadshot,
          isScoped,
          hitPoint: _finalHitPoint.clone(),
          direction: shotDir.clone()
        });
      }

      if (p === 0) {
        mainHitResult = { hitPoint: _finalHitPoint, hitCombatant };
      }
    }

    // Audio effect based on weapon type
    if (!skipAudio) {
      if (weaponKey === 'shotgun' || weaponKey === 'flamethrower') {
        this.soundSynth.playShotgun();
      } else if (weaponKey === 'grenade_launcher' || weaponKey === 'plasma_cannon') {
        this.soundSynth.playGrenadeExplode();
      } else if (weaponKey === 'machine_gun' || weaponKey === 'smg' || weaponKey === 'beam_minigun' || weaponKey === 'pulse_rifle') {
        this.soundSynth.playRapidFire();
      } else if (weaponKey === 'railgun' || weaponKey === 'sniper') {
        this.soundSynth.playLaserShot(true);
      } else {
        this.soundSynth.playLaserShot(isScoped);
      }
    }

    return mainHitResult;
  }

  createLaserBeam(start, end, colorHex, isScoped) {
    const distance = start.distanceTo(end);
    const radius = isScoped ? 0.08 : 0.04;
    const material = getBeamMaterial(colorHex);

    let beamMesh;
    if (this.beamPool.length > 0) {
      beamMesh = this.beamPool.pop();
      beamMesh.material = material;
      beamMesh.visible = true;
    } else {
      beamMesh = new THREE.Mesh(_baseCylinderGeo, material);
      this.scene.add(beamMesh);
    }

    beamMesh.scale.set(radius, radius, distance);
    _midpoint.copy(start).add(end).multiplyScalar(0.5);
    beamMesh.position.copy(_midpoint);
    beamMesh.lookAt(end);

    let bWrapper = this.wrapperBeamPool.length > 0 ? this.wrapperBeamPool.pop() : {};
    bWrapper.mesh = beamMesh;
    bWrapper.createdAt = performance.now();
    bWrapper.duration = isScoped ? 220 : 140;

    this.activeBeams.push(bWrapper);
  }

  createImpactParticles(position, colorHex) {
    const particleCount = 12;
    let pObj;

    if (this.particlePool.length > 0) {
      pObj = this.particlePool.pop();
      pObj.group.position.copy(position);
      pObj.pSystem.material = getParticleMaterial(colorHex);
      pObj.group.visible = true;

      const positions = pObj.geometry.attributes.position.array;
      for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = 0;
        positions[i * 3 + 1] = 0;
        positions[i * 3 + 2] = 0;

        pObj.velocities[i].set(
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6
        );
      }
      pObj.geometry.attributes.position.needsUpdate = true;
    } else {
      const group = new THREE.Group();
      group.position.copy(position);

      const velocities = [];
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(particleCount * 3);

      for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = 0;
        positions[i * 3 + 1] = 0;
        positions[i * 3 + 2] = 0;

        velocities.push(new THREE.Vector3(
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6
        ));
      }

      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = getParticleMaterial(colorHex);
      const pSystem = new THREE.Points(geo, mat);
      group.add(pSystem);
      this.scene.add(group);

      pObj = {
        group,
        pSystem,
        geometry: geo,
        velocities
      };
    }

    let pWrapper = this.wrapperParticlePool.length > 0 ? this.wrapperParticlePool.pop() : {};
    pWrapper.pObj = pObj;
    pWrapper.createdAt = performance.now();
    pWrapper.duration = 250;

    this.activeParticles.push(pWrapper);
  }

  update(delta) {
    const now = performance.now();

    // Update active laser beams fade out & recycling
    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const b = this.activeBeams[i];
      const age = now - b.createdAt;
      if (age >= b.duration) {
        b.mesh.visible = false;
        this.beamPool.push(b.mesh);
        this.wrapperBeamPool.push(b);
        this.activeBeams.splice(i, 1);
      } else {
        b.mesh.material.opacity = (1 - (age / b.duration)) * 0.95;
      }
    }

    // Update hit impact particles & recycling
    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const item = this.activeParticles[i];
      const age = now - item.createdAt;
      if (age >= item.duration) {
        item.pObj.group.visible = false;
        this.particlePool.push(item.pObj);
        this.wrapperParticlePool.push(item);
        this.activeParticles.splice(i, 1);
      } else {
        const opacity = 1 - (age / item.duration);
        item.pObj.pSystem.material.opacity = opacity;
        const positions = item.pObj.geometry.attributes.position.array;
        const vels = item.pObj.velocities;
        for (let j = 0; j < vels.length; j++) {
          const vel = vels[j];
          positions[j * 3] += vel.x * delta;
          positions[j * 3 + 1] += vel.y * delta;
          positions[j * 3 + 2] += vel.z * delta;
        }
        item.pObj.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  clear() {
    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const b = this.activeBeams[i];
      b.mesh.visible = false;
      this.beamPool.push(b.mesh);
      this.wrapperBeamPool.push(b);
    }
    this.activeBeams.length = 0;

    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const item = this.activeParticles[i];
      item.pObj.group.visible = false;
      this.particlePool.push(item.pObj);
      this.wrapperParticlePool.push(item);
    }
    this.activeParticles.length = 0;
  }
}

