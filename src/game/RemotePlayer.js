import * as THREE from 'three';
import { CharacterMesh, TEAM_HEX_STRINGS } from './CharacterMesh.js';
import { WEAPON_CATALOG } from './Weapon.js';

export class RemotePlayer {
  constructor(id, name, team, spawnPos, scene, soundSynth, weaponSystem, ragdollManager) {
    this.id = id;
    this.name = name;
    this.team = team;
    this.scene = scene;
    this.soundSynth = soundSynth;
    this.weaponSystem = weaponSystem;
    this.ragdollManager = ragdollManager;

    this.position = spawnPos.clone();
    this.targetPosition = spawnPos.clone();
    this.yaw = 0;
    this.targetYaw = 0;
    this.pitch = 0;
    this.targetPitch = 0;

    this.hp = 100;
    this.maxHp = 100;
    this.isAlive = true;
    this.isCrouching = false;
    this.equippedWeapon = 'laser_rifle';

    this.initMesh();
    this.createNameplate();
  }

  initMesh() {
    this.group = CharacterMesh.createCharacterGroup(this.team);
    this.group.position.copy(this.position);

    const ud = this.group.userData;
    this.subMeshes = [];
    if (ud.hitProxy) {
      ud.hitProxy.userData.combatant = this;
      this.subMeshes.push(ud.hitProxy);
    }
    if (ud.headMesh) {
      ud.headMesh.userData.combatant = this;
      this.subMeshes.push(ud.headMesh);
    }

    this.scene.add(this.group);
  }

  createNameplate() {
    // 2D Overhead DOM Nameplate or Canvas Label
    const div = document.createElement('div');
    div.className = `remote-nameplate nameplate-${this.team}`;
    div.innerHTML = `
      <div class="nameplate-title" style="color: ${TEAM_HEX_STRINGS[this.team] || '#fff'}">${this.name}</div>
      <div class="nameplate-hp-bg">
        <div class="nameplate-hp-fill" id="remote-hp-${this.id}" style="width: 100%; background: ${TEAM_HEX_STRINGS[this.team] || '#00ff66'}"></div>
      </div>
    `;
    div.style.position = 'absolute';
    div.style.pointerEvents = 'none';
    div.style.zIndex = '9';
    div.style.transform = 'translate(-50%, -100%)';
    div.style.display = 'none';
    document.body.appendChild(div);
    this.nameplateEl = div;
    this.nameplateHpFill = div.querySelector('.nameplate-hp-fill');
  }

  update(dt, camera) {
    if (!this.isAlive) {
      if (this.nameplateEl) this.nameplateEl.style.display = 'none';
      return;
    }

    // Smoothly interpolate position & rotation towards target network state
    this.position.lerp(this.targetPosition, Math.min(dt * 15, 1));
    this.group.position.copy(this.position);

    // Crouch height adjustment
    const targetY = this.isCrouching ? 0.7 : 1.05;
    if (this.group.children[1]) {
      this.group.children[1].position.y = THREE.MathUtils.lerp(this.group.children[1].position.y, targetY, dt * 10);
    }

    // Yaw rotation
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, dt * 15);
    this.group.rotation.y = this.yaw;

    // Update 3D overhead nameplate position
    this.updateNameplatePosition(camera);
  }

  updateNameplatePosition(camera) {
    if (!this.nameplateEl || !camera) return;

    const headPos = this.position.clone();
    headPos.y += this.isCrouching ? 1.4 : 2.1;

    // Project 3D position to 2D screen coordinates
    const proj = headPos.clone().project(camera);
    if (proj.z > 1) {
      this.nameplateEl.style.display = 'none';
      return;
    }

    const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;

    this.nameplateEl.style.left = `${x}px`;
    this.nameplateEl.style.top = `${y}px`;
    this.nameplateEl.style.display = 'block';
  }

  applyNetworkState(state) {
    if (state.pos) {
      this.targetPosition.set(state.pos.x, state.pos.y, state.pos.z);
    }
    if (state.yaw !== undefined) this.targetYaw = state.yaw;
    if (state.pitch !== undefined) this.targetPitch = state.pitch;
    if (state.isCrouching !== undefined) this.isCrouching = state.isCrouching;
    if (state.weapon) this.equippedWeapon = state.weapon;
    if (state.hp !== undefined) {
      this.hp = state.hp;
      if (this.nameplateHpFill) {
        const pct = Math.max(0, Math.min(100, (this.hp / this.maxHp) * 100));
        this.nameplateHpFill.style.width = `${pct}%`;
      }
    }
  }

  shootLaser(origin, direction, weaponId) {
    if (!this.isAlive) return;
    const wId = weaponId || this.equippedWeapon || 'laser_rifle';
    const cfg = WEAPON_CATALOG[wId] || WEAPON_CATALOG.laser_rifle;

    const startPos = new THREE.Vector3(origin.x, origin.y, origin.z);
    const dir = new THREE.Vector3(direction.x, direction.y, direction.z).normalize();
    const endPos = startPos.clone().add(dir.clone().multiplyScalar(cfg.range || 150));

    this.weaponSystem.createLaserBeam(startPos, endPos, this.team, wId);
    this.soundSynth.playLaserSound(this.team, wId);
  }

  takeDamage(amount, impactDir = null) {
    if (!this.isAlive) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.nameplateHpFill) {
      const pct = Math.max(0, Math.min(100, (this.hp / this.maxHp) * 100));
      this.nameplateHpFill.style.width = `${pct}%`;
    }

    if (this.hp <= 0) {
      this.die(impactDir);
    }
  }

  die(impactDir = null) {
    if (!this.isAlive) return;
    this.isAlive = false;
    this.group.visible = false;
    if (this.nameplateEl) this.nameplateEl.style.display = 'none';

    if (this.ragdollManager && this.group) {
      const imp = impactDir || new THREE.Vector3(0, 0, -1);
      this.ragdollManager.addRagdoll(this.group, imp);
    }
  }

  respawn(spawnPos) {
    this.position.copy(spawnPos);
    this.targetPosition.copy(spawnPos);
    this.group.position.copy(spawnPos);
    this.hp = 100;
    this.isAlive = true;
    this.group.visible = true;
    if (this.nameplateHpFill) this.nameplateHpFill.style.width = '100%';
  }

  destroy() {
    this.isAlive = false;
    if (this.group) {
      this.scene.remove(this.group);
    }
    if (this.nameplateEl && this.nameplateEl.parentNode) {
      this.nameplateEl.parentNode.removeChild(this.nameplateEl);
    }
  }
}
