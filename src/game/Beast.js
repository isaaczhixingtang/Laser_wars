import * as THREE from 'three';

// Pre-allocated temporary vectors for zero-allocation Beast updates
const _beastDir = new THREE.Vector3();
const _beastHitDir = new THREE.Vector3();
const _beastFlyCrashForce = new THREE.Vector3();

/**
 * Tentacled Giant Stickman Boss ("The Beast") - 500 HP
 * Features writhing tentacle arms, legs stuck together, reverse walking direction,
 * red flash hit reaction, and ragdoll physics on death.
 */
export class Beast {
  constructor(scene, soundSynth, arena, ragdollManager) {
    this.scene = scene;
    this.soundSynth = soundSynth;
    this.arena = arena;
    this.ragdollManager = ragdollManager;

    this.id = 'beast_boss';
    this.name = 'THE BEAST';
    this.team = 'beast';
    this.hp = 500;
    this.maxHp = 500;
    this.isAlive = true;

    this.isAwoken = false;
    this.position = new THREE.Vector3(0, 0, 0); // Center spawn
    this.moveSpeed = 11.0;
    this.animTimer = 0;
    this.flashTimer = 0;

    this.target = null;
    this.lastWhapTime = 0;
    this.whapCooldown = 0.95; // Whap every ~1s

    this.tentacles = [];
    this.subMeshes = [];
    this.whapAnimation = {
      active: false,
      timer: 0,
      tentacleIndex: 0,
      targetPos: new THREE.Vector3()
    };

    this.initMesh();
  }

  initMesh() {
    this.group = new THREE.Group();

    // Base Materials
    this.stickMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a12,
      roughness: 0.2,
      metalness: 0.8
    });

    this.glowEyeMat = new THREE.MeshBasicMaterial({
      color: 0xff0044
    });

    this.tentacleMat = new THREE.MeshStandardMaterial({
      color: 0x1a0628,
      roughness: 0.3,
      metalness: 0.7,
      emissive: 0x880033,
      emissiveIntensity: 0.7
    });

    // Default color cache for flash restoration
    this.origStickColor = this.stickMat.color.getHex();
    this.origTentacleColor = this.tentacleMat.color.getHex();
    this.origTentacleEmissive = this.tentacleMat.emissive.getHex();

    // --- Giant Stickman Body (26m tall) ---
    // 1. Head (Sphere, y=22m)
    const headGeo = new THREE.SphereGeometry(1.8, 16, 16);
    const headMesh = new THREE.Mesh(headGeo, this.stickMat);
    headMesh.position.y = 22;
    headMesh.userData.combatant = this;
    this.group.add(headMesh);
    this.subMeshes.push(headMesh);

    // Glowing Eyes
    const eyeGeo = new THREE.BoxGeometry(0.8, 0.4, 0.4);
    const leftEye = new THREE.Mesh(eyeGeo, this.glowEyeMat);
    const rightEye = new THREE.Mesh(eyeGeo, this.glowEyeMat);
    leftEye.position.set(-0.7, 22.4, -1.5);
    rightEye.position.set(0.7, 22.4, -1.5);
    this.group.add(leftEye, rightEye);

    // Glowing Horns
    const hornGeo = new THREE.ConeGeometry(0.5, 3.2, 8);
    hornGeo.rotateX(-0.3);
    const leftHorn = new THREE.Mesh(hornGeo, this.glowEyeMat);
    const rightHorn = new THREE.Mesh(hornGeo, this.glowEyeMat);
    leftHorn.position.set(-1.2, 23.9, -0.4);
    rightHorn.position.set(1.2, 23.9, -0.4);
    this.group.add(leftHorn, rightHorn);

    // 2. Torso (Cylinder, height 10m, y=14m)
    const torsoGeo = new THREE.CylinderGeometry(0.75, 0.75, 10, 12);
    const torsoMesh = new THREE.Mesh(torsoGeo, this.stickMat);
    torsoMesh.position.y = 14;
    torsoMesh.userData.combatant = this;
    this.group.add(torsoMesh);
    this.subMeshes.push(torsoMesh);

    // 3. Stick Legs - STUCK TOGETHER (x = -0.65 and 0.65)
    const legGeo = new THREE.CylinderGeometry(0.65, 0.65, 10, 10);
    
    this.leftLeg = new THREE.Mesh(legGeo, this.stickMat);
    this.leftLeg.position.set(-0.65, 5, 0);
    this.leftLeg.userData.combatant = this;
    
    this.rightLeg = new THREE.Mesh(legGeo, this.stickMat);
    this.rightLeg.position.set(0.65, 5, 0);
    this.rightLeg.userData.combatant = this;

    this.group.add(this.leftLeg, this.rightLeg);
    this.subMeshes.push(this.leftLeg, this.rightLeg);

    // 4. TENTACLE ARMS & APPENDAGES (Replaces rigid hands/arms with writhing tentacles)
    // 2 main shoulder tentacles + 6 torso tentacles = 8 writhing appendages
    const tentacleConfigs = [
      { attachPos: new THREE.Vector3(-3.2, 17, 0), scale: 1.2 }, // Left shoulder main arm tentacle
      { attachPos: new THREE.Vector3(3.2, 17, 0), scale: 1.2 },  // Right shoulder main arm tentacle
      { attachPos: new THREE.Vector3(-1.3, 15, 0.8), scale: 1.0 },
      { attachPos: new THREE.Vector3(1.3, 15, 0.8), scale: 1.0 },
      { attachPos: new THREE.Vector3(-1.3, 12, -0.8), scale: 1.0 },
      { attachPos: new THREE.Vector3(1.3, 12, -0.8), scale: 1.0 },
      { attachPos: new THREE.Vector3(-1.4, 18, -0.5), scale: 0.9 },
      { attachPos: new THREE.Vector3(1.4, 18, -0.5), scale: 0.9 }
    ];

    const segmentsPerTentacle = 8;
    const baseSegmentLength = 3.0;

    for (let t = 0; t < tentacleConfigs.length; t++) {
      const cfg = tentacleConfigs[t];
      const tentacleGroup = new THREE.Group();
      tentacleGroup.position.copy(cfg.attachPos);

      const segmentLength = baseSegmentLength * cfg.scale;
      const segments = [];
      let parentJoint = tentacleGroup;

      for (let s = 0; s < segmentsPerTentacle; s++) {
        const joint = new THREE.Group();
        const thickness = (0.55 * (1 - s / segmentsPerTentacle) + 0.18) * cfg.scale;
        const segGeo = new THREE.CylinderGeometry(thickness * 0.75, thickness, segmentLength, 8);
        segGeo.translate(0, segmentLength / 2, 0);

        const segMesh = new THREE.Mesh(segGeo, this.tentacleMat);
        segMesh.userData.combatant = this;
        this.subMeshes.push(segMesh);
        
        // Glowing tip on last segment
        if (s === segmentsPerTentacle - 1) {
          const tipGeo = new THREE.SphereGeometry(0.7 * cfg.scale, 8, 8);
          const tipMesh = new THREE.Mesh(tipGeo, this.glowEyeMat);
          tipMesh.position.y = segmentLength;
          tipMesh.userData.combatant = this;
          segMesh.add(tipMesh);
          this.subMeshes.push(tipMesh);
        }

        joint.add(segMesh);
        parentJoint.add(joint);

        segments.push({
          joint,
          mesh: segMesh
        });

        parentJoint = joint;
        if (s > 0) joint.position.y = segmentLength;
      }

      this.group.add(tentacleGroup);
      this.tentacles.push({
        baseGroup: tentacleGroup,
        segments,
        attachAngle: t * 0.8
      });
    }

    this.group.position.copy(this.position);
    this.group.visible = false;
    this.scene.add(this.group);
  }

  awaken() {
    if (this.isAwoken) return;
    this.isAwoken = true;
    this.isAlive = true;
    this.hp = 500;
    this.group.visible = true;
    this.position.set(0, 0, 0);
    this.group.position.copy(this.position);

    if (this.soundSynth && this.soundSynth.playBeastRoar) {
      this.soundSynth.playBeastRoar();
    }
  }

  reset() {
    this.isAwoken = false;
    this.isAlive = true;
    this.hp = 500;
    this.flashTimer = 0;
    if (this.group) {
      this.group.visible = false;
    }
    this.position.set(0, 0, 0);
    if (this.group) {
      this.group.position.copy(this.position);
    }
    this.target = null;
    this.animTimer = 0;
    this.lastWhapTime = 0;
    this.whapAnimation.active = false;
    this.resetMaterials();
  }

  takeDamage(amount, impactDir) {
    if (!this.isAlive) return;

    this.hp -= amount;
    this.flashTimer = 0.25; // Trigger bright red hit flash for 0.25 seconds

    if (this.soundSynth && this.soundSynth.playDamageTaken) {
      this.soundSynth.playDamageTaken();
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.isAlive = false;
      this.resetMaterials();
      if (this.onDeathCallback) {
        this.onDeathCallback(impactDir);
      }
    }
  }

  resetMaterials() {
    if (this.stickMat) {
      this.stickMat.color.setHex(this.origStickColor);
      this.stickMat.emissive.setHex(0x000000);
    }
    if (this.tentacleMat) {
      this.tentacleMat.color.setHex(this.origTentacleColor);
      this.tentacleMat.emissive.setHex(this.origTentacleEmissive);
      this.tentacleMat.emissiveIntensity = 0.7;
    }
  }

  update(delta, allCombatants, handleHitCallback) {
    if (!this.isAwoken || !this.isAlive) return;

    this.animTimer += delta * 4.5;

    // --- Red Hit Flash Effect Update ---
    if (this.flashTimer > 0) {
      this.flashTimer -= delta;
      if (this.stickMat) {
        this.stickMat.color.setHex(0xff0000);
        this.stickMat.emissive.setHex(0xff0022);
        this.stickMat.emissiveIntensity = 1.0;
      }
      if (this.tentacleMat) {
        this.tentacleMat.color.setHex(0xff0044);
        this.tentacleMat.emissive.setHex(0xff0000);
        this.tentacleMat.emissiveIntensity = 1.0;
      }
    } else {
      this.resetMaterials();
    }

    // 1. Acquire Nearest Active Target (Player or Bot)
    let closestTarget = null;
    let minDist = Infinity;

    for (let i = 0; i < allCombatants.length; i++) {
      const c = allCombatants[i];
      if (c && c.isAlive) {
        const dx = c.position.x - this.position.x;
        const dz = c.position.z - this.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist) {
          minDist = dSq;
          closestTarget = c;
        }
      }
    }

    this.target = closestTarget;

    // 2. Move Towards Target (Walking facing the other way!)
    if (this.target) {
      _beastDir.subVectors(this.target.position, this.position);
      _beastDir.y = 0;
      const dist = _beastDir.length();

      if (dist > 8) {
        _beastDir.normalize();
        this.position.addScaledVector(_beastDir, this.moveSpeed * delta);
        
        // Face target direction facing THE OTHER WAY (+ Math.PI!)
        const targetYaw = Math.atan2(_beastDir.x, _beastDir.z) + Math.PI;
        this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, targetYaw, delta * 5);
      }

      // 3. Tentacle WHAP Attack Execution (range <= 32 meters)
      if (dist <= 32) {
        const now = performance.now() / 1000;
        if (now - this.lastWhapTime >= this.whapCooldown) {
          this.lastWhapTime = now;
          this.triggerWhapAttack(this.target, handleHitCallback);
        }
      }
    } else {
      // Idle rotation when all targets cleared
      this.group.rotation.y += delta * 0.4;
    }

    this.group.position.copy(this.position);

    // 4. Update Stomp & Tentacle Animations
    this.animateMovement(delta);
    this.animateTentacles(delta);
  }

  triggerWhapAttack(target, handleHitCallback) {
    if (!target || !target.isAlive) return;

    if (this.soundSynth && this.soundSynth.playTentacleWhap) {
      this.soundSynth.playTentacleWhap();
    }

    const tentacleIdx = Math.floor(Math.random() * this.tentacles.length);
    this.whapAnimation.active = true;
    this.whapAnimation.timer = 0.4;
    this.whapAnimation.tentacleIndex = tentacleIdx;
    this.whapAnimation.targetPos.copy(target.position);

    // Calculate Fly Crashing Launch Impulse (45 m/s scalar + skyward trajectory)
    _beastHitDir.subVectors(target.position, this.position);
    _beastHitDir.y = 0;
    if (_beastHitDir.lengthSq() > 0) _beastHitDir.normalize();

    _beastFlyCrashForce.copy(_beastHitDir).multiplyScalar(45.0);
    _beastFlyCrashForce.y = 22.0;

    if (handleHitCallback) {
      handleHitCallback({
        shooter: this,
        victim: target,
        damage: 90,
        isHeadshot: false,
        isScoped: false,
        direction: _beastFlyCrashForce
      });
    }
  }

  animateMovement(delta) {
    // Leg stomp walk cycle
    const legAngle = Math.sin(this.animTimer) * 0.4;
    this.leftLeg.rotation.x = legAngle;
    this.rightLeg.rotation.x = -legAngle;
  }

  animateTentacles(delta) {
    const isWhapActive = this.whapAnimation.active;
    const activeTentacleIdx = this.whapAnimation.tentacleIndex;

    for (let tIdx = 0; tIdx < this.tentacles.length; tIdx++) {
      const t = this.tentacles[tIdx];
      const waveOffset = tIdx * 1.3;
      const isWhapping = isWhapActive && activeTentacleIdx === tIdx;

      for (let sIdx = 0; sIdx < t.segments.length; sIdx++) {
        const s = t.segments[sIdx];
        if (isWhapping) {
          // Fast whip crack animation forward toward target
          s.joint.rotation.x = Math.sin(this.animTimer * 12 + sIdx) * 0.9 + 0.6;
          s.joint.rotation.z = Math.cos(this.animTimer * 12 + sIdx) * 0.9;
        } else {
          // Smooth writhing organic sine wave wiggles
          const phase = this.animTimer * 2.2 + waveOffset + sIdx * 0.45;
          s.joint.rotation.x = Math.sin(phase) * 0.3;
          s.joint.rotation.z = Math.cos(phase * 0.85) * 0.3;
        }
      }
    }

    if (this.whapAnimation.active) {
      this.whapAnimation.timer -= delta;
      if (this.whapAnimation.timer <= 0) {
        this.whapAnimation.active = false;
      }
    }
  }
}
