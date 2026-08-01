import * as THREE from 'three';
import { CharacterMesh } from './CharacterMesh.js';
import { WEAPON_CATALOG } from './Weapon.js';

// Pre-allocated temporary math objects for zero-allocation updates
const _moveDir = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _displacement = new THREE.Vector3();
const _nextPos = new THREE.Vector3();
const _slideX = new THREE.Vector3();
const _slideZ = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

// Death camera pre-allocated math objects
const _deathCamOffset = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _lookAtTarget = new THREE.Vector3();

export class Player {
  constructor(camera, scene, arena, soundSynth, weapon) {
    this.camera = camera;
    this.scene = scene;
    this.arena = arena;
    this.soundSynth = soundSynth;
    this.weapon = weapon;

    this.id = 'player_human';
    this.name = 'Red Leader (You)';
    this.team = 'red';
    this.hp = 100;
    this.isAlive = true;

    // Movement & Physics
    this.position = new THREE.Vector3(-90, 0, 90); // Red base spawn
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.isGrounded = true;

    // Telescope / Sniper Scope Mode ('1' Key Toggle)
    this.isScoped = false;
    this.normalFov = 75;
    this.scopedFov = 20;

    // Inventory & Equipped Weapons
    this.equippedWeapon = 'laser_rifle';
    this.previousEquippedWeapon = null;
    this.ownedWeapons = ['laser_rifle'];
    this.lastShotTime = 0;

    // Laser Battery / Ammo per weapon
    this.weaponAmmo = {};
    for (const key in WEAPON_CATALOG) {
      this.weaponAmmo[key] = WEAPON_CATALOG[key].capacity;
    }
    this.isReloading = false;

    // Key states
    this.keys = {};
    this.mouseLocked = false;
    this.scopeKeyDebounce = false;
    this.crouchKeyDebounce = false;

    // Crouch stance
    this.isCrouching = false;
    this.currentCamY = 1.6;

    // First person weapon mesh attached to camera
    this.fpWeapon = null;

    this.initPlayer();
    this.setupControls();
  }

  initPlayer() {
    // 3D character body representation (for overhead HUD / third-person shadow)
    this.group = CharacterMesh.createCharacterGroup(this.team || 'red');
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

    // Hide body mesh from camera in 1st person (keep weapon)
    this.group.visible = false;

    // Position camera at head height (1.6m)
    this.camera.position.set(this.position.x, 1.6, this.position.z);
  }

  setupControls() {
    // Key Down / Up
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.key) {
        this.keys[e.key] = true;
        this.keys[e.key.toLowerCase()] = true;
      }

      // Telescope Scope Toggle on 'T'
      if ((e.code === 'KeyT' || e.key === 't' || e.key === 'T') && !this.scopeKeyDebounce && this.isAlive) {
        this.scopeKeyDebounce = true;
        this.toggleScope();
      }

      // Crouch Toggle on 'C'
      if ((e.code === 'KeyC' || e.key === 'c' || e.key === 'C') && !this.crouchKeyDebounce && this.isAlive) {
        this.crouchKeyDebounce = true;
        this.toggleCrouch();
      }

      // Quick weapon swap on 'Q'
      if ((e.code === 'KeyQ' || e.key === 'q' || e.key === 'Q') && this.isAlive) {
        if (this.previousEquippedWeapon && this.ownedWeapons.includes(this.previousEquippedWeapon)) {
          this.equipWeapon(this.previousEquippedWeapon);
        }
      }

      // Number keys 1-9 & Numpad keys 1-9 for quick weapon switching
      const numMap = {
        'Digit1': 0, 'Digit2': 1, 'Digit3': 2, 'Digit4': 3, 'Digit5': 4, 'Digit6': 5, 'Digit7': 6, 'Digit8': 7, 'Digit9': 8,
        'Numpad1': 0, 'Numpad2': 1, 'Numpad3': 2, 'Numpad4': 3, 'Numpad5': 4, 'Numpad6': 5, 'Numpad7': 6, 'Numpad8': 7, 'Numpad9': 8,
        '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, '8': 7, '9': 8
      };
      const keyToken = numMap[e.code] !== undefined ? numMap[e.code] : numMap[e.key];
      if (keyToken !== undefined && this.isAlive) {
        if (keyToken < this.ownedWeapons.length) {
          this.equipWeapon(this.ownedWeapons[keyToken]);
        }
      }

      // Reload on 'R'
      const cfgR = WEAPON_CATALOG[this.equippedWeapon] || WEAPON_CATALOG.laser_rifle;
      if ((e.code === 'KeyR' || e.key === 'r' || e.key === 'R') && !this.isReloading && this.getCurrentAmmo() < cfgR.capacity) {
        this.reloadBattery();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.key) {
        this.keys[e.key] = false;
        this.keys[e.key.toLowerCase()] = false;
      }
      if (e.code === 'KeyT' || e.key === 't' || e.key === 'T') {
        this.scopeKeyDebounce = false;
      }
      if (e.code === 'KeyC' || e.key === 'c' || e.key === 'C') {
        this.crouchKeyDebounce = false;
      }
    });

    // Mouse wheel to cycle through owned weapons (only when mouse is locked in game)
    window.addEventListener('wheel', (e) => {
      if (!this.mouseLocked || !this.isAlive || this.ownedWeapons.length <= 1) return;
      const currentIdx = this.ownedWeapons.indexOf(this.equippedWeapon);
      let nextIdx = e.deltaY > 0 ? currentIdx + 1 : currentIdx - 1;
      if (nextIdx < 0) nextIdx = this.ownedWeapons.length - 1;
      if (nextIdx >= this.ownedWeapons.length) nextIdx = 0;
      this.equipWeapon(this.ownedWeapons[nextIdx]);
    });

    // Mouse Movement Look
    window.addEventListener('mousemove', (e) => {
      if (!this.mouseLocked || !this.isAlive) return;

      const sensitivity = this.isScoped ? 0.0006 : 0.0022;
      const mx = Number.isFinite(e.movementX) ? e.movementX : 0;
      const my = Number.isFinite(e.movementY) ? e.movementY : 0;

      this.yaw -= mx * sensitivity;
      this.pitch -= my * sensitivity;

      this.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, this.pitch));

      if (!Number.isFinite(this.yaw)) this.yaw = 0;
      if (!Number.isFinite(this.pitch)) this.pitch = 0;

      this.updateCameraRotation();
    });

    // Mouse Click Shoot
    window.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.mouseLocked && this.isAlive) {
        this.shoot();
      }
    });
  }

  equipWeapon(weaponId) {
    if (!this.ownedWeapons.includes(weaponId)) return;
    if (this.equippedWeapon !== weaponId) {
      this.previousEquippedWeapon = this.equippedWeapon;
      this.equippedWeapon = weaponId;
    }
    if (this.onWeaponEquippedCallback) {
      this.onWeaponEquippedCallback(weaponId);
    }
  }

  toggleScope() {
    this.isScoped = !this.isScoped;
    this.soundSynth.playScopeToggle(this.isScoped);

    this.camera.fov = this.isScoped ? this.scopedFov : this.normalFov;
    this.camera.updateProjectionMatrix();

    if (this.onScopeToggleCallback) {
      this.onScopeToggleCallback(this.isScoped);
    }
  }

  toggleCrouch() {
    this.isCrouching = !this.isCrouching;
    if (this.onCrouchToggleCallback) {
      this.onCrouchToggleCallback(this.isCrouching);
    }
  }

  getCurrentAmmo() {
    const cfg = WEAPON_CATALOG[this.equippedWeapon] || WEAPON_CATALOG.laser_rifle;
    if (this.weaponAmmo[this.equippedWeapon] === undefined) {
      this.weaponAmmo[this.equippedWeapon] = cfg.capacity;
    }
    return this.weaponAmmo[this.equippedWeapon];
  }

  get battery() {
    const cfg = WEAPON_CATALOG[this.equippedWeapon] || WEAPON_CATALOG.laser_rifle;
    const maxCap = cfg.capacity || 100;
    const ammo = this.getCurrentAmmo();
    return (ammo / maxCap) * 100;
  }

  reloadBattery() {
    const cfg = WEAPON_CATALOG[this.equippedWeapon] || WEAPON_CATALOG.laser_rifle;
    if (this.weaponAmmo[this.equippedWeapon] >= cfg.capacity) return;
    this.isReloading = true;
    this.soundSynth.playReload();
    setTimeout(() => {
      this.weaponAmmo[this.equippedWeapon] = cfg.capacity;
      this.isReloading = false;
    }, 1200);
  }

  shoot() {
    const now = performance.now();
    const cfg = WEAPON_CATALOG[this.equippedWeapon] || WEAPON_CATALOG.laser_rifle;

    if (now - this.lastShotTime < cfg.fireRate * 1000) {
      return;
    }

    const currentAmmo = this.getCurrentAmmo();

    if (currentAmmo < 1 || this.isReloading) {
      if (currentAmmo < 1 && !this.isReloading) this.reloadBattery();
      return;
    }

    this.lastShotTime = now;
    this.weaponAmmo[this.equippedWeapon] = Math.max(0, currentAmmo - 1);

    const origin = this.camera.position.clone();
    const direction = new THREE.Vector3(0, 0, -1);
    direction.applyQuaternion(this.camera.quaternion);

    this.weapon.fireLaser({
      shooter: this,
      origin,
      direction,
      isScoped: this.isScoped,
      teamKey: this.team,
      targets: this.getEnemyTargetsCallback ? this.getEnemyTargetsCallback() : [],
      arenaColliders: this.arena.colliders,
      onHitCallback: this.onHitCallback,
      weaponKey: this.equippedWeapon
    });

    if (this.onShootCallback) {
      this.onShootCallback(origin, direction, this.equippedWeapon);
    }
  }

  updateCameraRotation() {
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.pitch);

    this.camera.quaternion.copy(qYaw.multiply(qPitch));
  }

  update(delta) {
    if (!this.isAlive) {
      if (this.group) {
        _deathCamOffset.set(0, 2.5, 3.5).applyAxisAngle(_upAxis, this.yaw);
        _targetCamPos.copy(this.group.position).add(_deathCamOffset);
        const camAlpha = 1 - Math.exp(-8 * delta);
        this.camera.position.lerp(_targetCamPos, camAlpha);
        _lookAtTarget.copy(this.group.position);
        _lookAtTarget.y += 0.5;
        this.camera.lookAt(_lookAtTarget);
      }
      return;
    }

    // Recharge weapon ammo slowly over time when not firing
    const cfg = WEAPON_CATALOG[this.equippedWeapon] || WEAPON_CATALOG.laser_rifle;
    const maxCap = cfg.capacity || 100;
    const currentAmmo = this.getCurrentAmmo();
    if (!this.isReloading && currentAmmo < maxCap) {
      const rechargeRate = Math.max(1, maxCap / 6);
      this.weaponAmmo[this.equippedWeapon] = Math.min(maxCap, currentAmmo + delta * rechargeRate);
    }

    // Process WASD movement & speed (crouching reduces movement speed)
    const baseSpeed = this.isScoped ? 4.0 : 9.0;
    const moveSpeed = this.isCrouching ? baseSpeed * 0.55 : baseSpeed;
    _moveDir.set(0, 0, 0);

    if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['w'] || this.keys['W']) _moveDir.z -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.keys['s'] || this.keys['S']) _moveDir.z += 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.keys['d'] || this.keys['D']) _moveDir.x += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.keys['a'] || this.keys['A']) _moveDir.x -= 1;

    if (_moveDir.lengthSq() > 0) {
      _moveDir.normalize();

      // Transform direction based on camera yaw rotation
      _forward.set(0, 0, -1).applyAxisAngle(_upAxis, this.yaw);
      _right.set(1, 0, 0).applyAxisAngle(_upAxis, this.yaw);

      _displacement.set(0, 0, 0)
        .addScaledVector(_forward, -_moveDir.z)
        .addScaledVector(_right, _moveDir.x)
        .multiplyScalar(moveSpeed * delta);

      // New position proposal
      _nextPos.copy(this.position).add(_displacement);

      // Arena Collision check with Wall-Sliding for smooth movement
      if (!this.arena.checkCollision(_nextPos, 0.6)) {
        this.position.copy(_nextPos);
      } else {
        _slideX.set(this.position.x + _displacement.x, 0, this.position.z);
        _slideZ.set(this.position.x, 0, this.position.z + _displacement.z);
        if (!this.arena.checkCollision(_slideX, 0.6)) {
          this.position.copy(_slideX);
        } else if (!this.arena.checkCollision(_slideZ, 0.6)) {
          this.position.copy(_slideZ);
        }
      }
    }

    // Keep position within outer bounds
    this.position.x = Math.max(-125, Math.min(125, this.position.x));
    this.position.z = Math.max(-125, Math.min(125, this.position.z));

    // Smoothly interpolate camera height (1.6m standing vs 0.95m crouching)
    const targetCamY = this.isCrouching ? 0.95 : 1.6;
    const camAlpha = 1 - Math.exp(-14 * delta);
    this.currentCamY = THREE.MathUtils.lerp(this.currentCamY || 1.6, targetCamY, camAlpha);

    // Update camera position and player group position & facing direction (facing the other way)
    this.camera.position.set(this.position.x, this.currentCamY, this.position.z);
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw + Math.PI;

    // Update 3D avatar mesh crouch stance animation
    CharacterMesh.updateCrouchState(this.group, this.isCrouching, delta);
  }

  takeDamage(amount, impactDir) {
    if (!this.isAlive) return;

    this.hp -= amount;
    this.soundSynth.playDamageTaken();

    if (this.hp <= 0) {
      this.hp = 0;
      this.isAlive = false;
      this.group.visible = true; // Show avatar for ragdoll collapse
      this.soundSynth.playOof();
      this.soundSynth.playElimination();
      if (this.isScoped) this.toggleScope(); // exit scope on death
      if (this.onDeathCallback) this.onDeathCallback(impactDir);
    }
  }

  respawn(spawnPos) {
    this.hp = 100;
    for (const key in WEAPON_CATALOG) {
      this.weaponAmmo[key] = WEAPON_CATALOG[key].capacity;
    }
    this.isReloading = false;
    this.isAlive = true;
    this.position.copy(spawnPos);

    // Create new player character group for next life
    this.group = CharacterMesh.createCharacterGroup(this.team || 'red');
    this.group.position.copy(this.position);
    this.group.visible = false;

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

    this.camera.position.set(this.position.x, 1.6, this.position.z);
    this.updateCameraRotation();
  }

  reset(spawnPos) {
    if (this.group && this.scene) {
      this.scene.remove(this.group);
    }
    this.hp = 100;
    for (const key in WEAPON_CATALOG) {
      this.weaponAmmo[key] = WEAPON_CATALOG[key].capacity;
    }
    this.isAlive = true;
    this.isScoped = false;
    this.isReloading = false;
    this.position.copy(spawnPos);
    this.yaw = 0;
    this.pitch = 0;
    this.velocity.set(0, 0, 0);

    this.group = CharacterMesh.createCharacterGroup(this.team || 'red');
    this.group.position.copy(this.position);
    this.group.visible = false;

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

    this.camera.position.set(this.position.x, 1.6, this.position.z);
    this.updateCameraRotation();
  }
}
