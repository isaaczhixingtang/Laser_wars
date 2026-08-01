import * as THREE from 'three';

// Pre-allocated reusable math objects to avoid GC allocations during ragdoll creation & physics
const _rVec1 = new THREE.Vector3();
const _rQuat = new THREE.Quaternion();
const _rKnockback = new THREE.Vector3();
const _rRifleKnockback = new THREE.Vector3();
const _rDefaultImpulse = new THREE.Vector3(0, 0, -1);
const _rifleBox = new THREE.Box3();

export class Ragdoll {
  constructor(group, impactDirection, scene) {
    this.group = group;
    if (this.group) {
      this.group.visible = true;
      // Instantly hide overhead HUD and name tag sprites so they don't float above ragdoll body
      this.group.traverse(child => {
        if (child.isSprite) child.visible = false;
      });
    }
    this.scene = scene;
    this.isSettled = false;
    this.settleTimer = 0;
    this.maxDuration = 6.0; // Settles within 6 seconds

    // Calculate natural horizontal impact push
    let horizSpeed = 0.6 + Math.random() * 0.4;
    if (impactDirection && impactDirection.lengthSq() > 0.001) {
      _rKnockback.copy(impactDirection);
      _rKnockback.y = 0; // Ignore upward vertical launch - ragdoll must drop to ground under normal gravity
      if (_rKnockback.lengthSq() > 0.001) {
        _rKnockback.normalize().multiplyScalar(horizSpeed);
      } else {
        _rKnockback.copy(_rDefaultImpulse).multiplyScalar(horizSpeed);
      }
    } else {
      _rKnockback.copy(_rDefaultImpulse).multiplyScalar(horizSpeed);
    }
    
    // Initial downward velocity so body immediately drops toward the floor
    _rKnockback.y = -2.0 - Math.random() * 1.0;
    this.velocity = _rKnockback.clone();

    // Determine slump direction from impact direction (collapse forward or backward)
    let slumpForward = Math.random() < 0.5;
    if (impactDirection && impactDirection.lengthSq() > 0.001) {
      slumpForward = impactDirection.z < 0;
    }
    this.slumpStyle = slumpForward ? 'FORWARD' : 'BACKWARD';

    const pitchRate = this.slumpStyle === 'FORWARD' ? (2.8 + Math.random() * 0.8) : (-2.8 - Math.random() * 0.8);
    this.rotVelocity = new THREE.Vector3(
      pitchRate,
      (Math.random() - 0.5) * 1.0,
      (Math.random() - 0.5) * 1.0
    );

    this.ud = group ? group.userData || {} : {};

    // Hide hitProxy mesh so invisible collision cylinder doesn't skew visual geometry
    if (this.ud && this.ud.hitProxy) {
      this.ud.hitProxy.visible = false;
    }

    // Detach rifle so it drops independently on the floor
    this.detachedRifle = null;
    if (this.ud.rifle && this.ud.rightArm && scene) {
      const rifle = this.ud.rifle;
      rifle.getWorldPosition(_rVec1);
      rifle.getWorldQuaternion(_rQuat);

      // Remove from right arm, add to main scene
      this.ud.rightArm.remove(rifle);
      rifle.position.copy(_rVec1);
      rifle.quaternion.copy(_rQuat);
      scene.add(rifle);

      _rRifleKnockback.copy(this.velocity).multiplyScalar(0.7);
      _rRifleKnockback.y = -1.0;

      this.detachedRifle = {
        mesh: rifle,
        position: _rVec1.clone(),
        velocity: _rRifleKnockback.clone(),
        rotVelocity: new THREE.Vector3(
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 6
        ),
        isSettled: false
      };
    }

    // Determine target resting height for root position when slumped flat on floor
    // Humans slump to y ~ 0.15m, Beast boss slumps to y ~ 0.5m
    this.targetRestingY = (this.ud && this.ud.headMesh && !this.ud.leftLeg) ? 0.5 : 0.15;
  }

  dispose() {
    if (this.group && this.scene) {
      this.scene.remove(this.group);
    }
    if (this.detachedRifle && this.detachedRifle.mesh && this.scene) {
      this.scene.remove(this.detachedRifle.mesh);
    }
  }

  update(delta) {
    if (this.isSettled || !this.group) return;

    this.settleTimer += delta;
    // Normal gravity: Standard Earth gravity ~9.81 m/s²
    const gravity = 9.81;

    // Ensure hitProxy is hidden during ragdoll physics
    if (this.ud && this.ud.hitProxy) {
      this.ud.hitProxy.visible = false;
    }

    // --- 1. Main Body Ragdoll Falling under Normal Gravity ---
    this.velocity.y -= gravity * delta;
    this.group.position.addScaledVector(this.velocity, delta);

    // Rotate body naturally as it slumps
    this.group.rotation.x += this.rotVelocity.x * delta;
    this.group.rotation.y += this.rotVelocity.y * delta;
    this.group.rotation.z += this.rotVelocity.z * delta;

    // --- Ground Floor Collision & Slump Handling ---
    const groundY = 0.0;
    const isGrounded = (this.group.position.y <= this.targetRestingY);

    if (isGrounded) {
      // Clamp body position to ground level
      this.group.position.y = this.targetRestingY;

      // Ground impact absorption & friction
      if (this.velocity.y < 0) {
        this.velocity.y = -this.velocity.y * 0.12;
      }
      if (Math.abs(this.velocity.y) < 0.2) {
        this.velocity.y = 0;
      }

      this.velocity.x *= 0.25;
      this.velocity.z *= 0.25;

      // Friction damps body rotation quickly as it slumps onto floor
      this.rotVelocity.multiplyScalar(0.20);

      // Lerp character to flat and relaxed lying posture directly on floor
      const targetAngleX = (this.slumpStyle === 'FORWARD') ? Math.PI / 2 : -Math.PI / 2;
      this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, targetAngleX, delta * 10.0);
      this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, 0, delta * 8.0);
    }

    // --- 2. Limp Human Slump & Knee Buckling Animation ---
    if (this.settleTimer < 1.4) {
      if (this.slumpStyle === 'FORWARD') {
        // Knee Buckle: Knees fold backward as legs collapse beneath body falling forward
        if (this.ud.leftLeg) {
          this.ud.leftLeg.rotation.x = THREE.MathUtils.lerp(this.ud.leftLeg.rotation.x, -1.4, delta * 10);
          this.ud.leftLeg.rotation.z = THREE.MathUtils.lerp(this.ud.leftLeg.rotation.z, -0.2, delta * 8);
        }
        if (this.ud.rightLeg) {
          this.ud.rightLeg.rotation.x = THREE.MathUtils.lerp(this.ud.rightLeg.rotation.x, -1.3, delta * 10);
          this.ud.rightLeg.rotation.z = THREE.MathUtils.lerp(this.ud.rightLeg.rotation.z, 0.2, delta * 8);
        }
        // Head slump forward onto chest
        if (this.ud.head) {
          this.ud.head.rotation.x = THREE.MathUtils.lerp(this.ud.head.rotation.x, 0.75, delta * 8);
          this.ud.head.rotation.z = THREE.MathUtils.lerp(this.ud.head.rotation.z, 0.35, delta * 6);
        }
        // Arms collapse limp downward
        if (this.ud.leftArm) {
          this.ud.leftArm.rotation.x = THREE.MathUtils.lerp(this.ud.leftArm.rotation.x, 0.4, delta * 8);
          this.ud.leftArm.rotation.z = THREE.MathUtils.lerp(this.ud.leftArm.rotation.z, -1.2, delta * 8);
        }
        if (this.ud.rightArm) {
          this.ud.rightArm.rotation.x = THREE.MathUtils.lerp(this.ud.rightArm.rotation.x, 0.4, delta * 8);
          this.ud.rightArm.rotation.z = THREE.MathUtils.lerp(this.ud.rightArm.rotation.z, 1.2, delta * 8);
        }
      } else {
        // Knee Buckle: Knees bend up/forward as body collapses backward
        if (this.ud.leftLeg) {
          this.ud.leftLeg.rotation.x = THREE.MathUtils.lerp(this.ud.leftLeg.rotation.x, 1.5, delta * 10);
          this.ud.leftLeg.rotation.z = THREE.MathUtils.lerp(this.ud.leftLeg.rotation.z, -0.3, delta * 8);
        }
        if (this.ud.rightLeg) {
          this.ud.rightLeg.rotation.x = THREE.MathUtils.lerp(this.ud.rightLeg.rotation.x, 1.4, delta * 10);
          this.ud.rightLeg.rotation.z = THREE.MathUtils.lerp(this.ud.rightLeg.rotation.z, 0.3, delta * 8);
        }
        // Head slump backward/side
        if (this.ud.head) {
          this.ud.head.rotation.x = THREE.MathUtils.lerp(this.ud.head.rotation.x, -0.4, delta * 8);
          this.ud.head.rotation.z = THREE.MathUtils.lerp(this.ud.head.rotation.z, 0.4, delta * 6);
        }
        // Arms collapse limp downward
        if (this.ud.leftArm) {
          this.ud.leftArm.rotation.x = THREE.MathUtils.lerp(this.ud.leftArm.rotation.x, 0.2, delta * 8);
          this.ud.leftArm.rotation.z = THREE.MathUtils.lerp(this.ud.leftArm.rotation.z, -1.3, delta * 8);
        }
        if (this.ud.rightArm) {
          this.ud.rightArm.rotation.x = THREE.MathUtils.lerp(this.ud.rightArm.rotation.x, 0.2, delta * 8);
          this.ud.rightArm.rotation.z = THREE.MathUtils.lerp(this.ud.rightArm.rotation.z, 1.3, delta * 8);
        }
      }
    } else {
      // Grounded resting posture: Limbs stay relaxed and slumped flat on the floor
      if (this.ud.head) {
        this.ud.head.rotation.x = THREE.MathUtils.lerp(this.ud.head.rotation.x, 0.3, delta * 6);
        this.ud.head.rotation.z = THREE.MathUtils.lerp(this.ud.head.rotation.z, 0.4, delta * 6);
      }
      if (this.ud.leftArm) {
        this.ud.leftArm.rotation.x = THREE.MathUtils.lerp(this.ud.leftArm.rotation.x, 0.2, delta * 6);
        this.ud.leftArm.rotation.z = THREE.MathUtils.lerp(this.ud.leftArm.rotation.z, -1.2, delta * 6);
      }
      if (this.ud.rightArm) {
        this.ud.rightArm.rotation.x = THREE.MathUtils.lerp(this.ud.rightArm.rotation.x, 0.2, delta * 6);
        this.ud.rightArm.rotation.z = THREE.MathUtils.lerp(this.ud.rightArm.rotation.z, 1.2, delta * 6);
      }
      if (this.ud.leftLeg) {
        this.ud.leftLeg.rotation.x = THREE.MathUtils.lerp(this.ud.leftLeg.rotation.x, (this.slumpStyle === 'FORWARD' ? -1.2 : 1.2), delta * 6);
        this.ud.leftLeg.rotation.z = THREE.MathUtils.lerp(this.ud.leftLeg.rotation.z, -0.2, delta * 6);
      }
      if (this.ud.rightLeg) {
        this.ud.rightLeg.rotation.x = THREE.MathUtils.lerp(this.ud.rightLeg.rotation.x, (this.slumpStyle === 'FORWARD' ? -1.1 : 1.1), delta * 6);
        this.ud.rightLeg.rotation.z = THREE.MathUtils.lerp(this.ud.rightLeg.rotation.z, 0.2, delta * 6);
      }
    }

    // --- 3. Detached Rifle Physics under Normal Gravity ---
    if (this.detachedRifle && !this.detachedRifle.isSettled) {
      const r = this.detachedRifle;
      r.velocity.y -= gravity * delta;
      r.mesh.position.addScaledVector(r.velocity, delta);

      r.mesh.rotation.x += r.rotVelocity.x * delta;
      r.mesh.rotation.y += r.rotVelocity.y * delta;
      r.mesh.rotation.z += r.rotVelocity.z * delta;

      _rifleBox.setFromObject(r.mesh);
      if (_rifleBox.min.y <= groundY) {
        r.mesh.position.y += (groundY - _rifleBox.min.y);
        if (Math.abs(r.velocity.y) > 0.5) {
          r.velocity.y = -r.velocity.y * 0.25;
        } else {
          r.velocity.y = 0;
        }
        r.velocity.x *= 0.65;
        r.velocity.z *= 0.65;
        r.rotVelocity.multiplyScalar(0.60);

        if (r.velocity.lengthSq() < 0.02) {
          r.isSettled = true;
        }
      }
    }

    // Check settlement condition - ensure body falls all the way to floor before settling
    const isAtRest = isGrounded && (this.velocity.lengthSq() < 0.02) && (this.rotVelocity.lengthSq() < 0.02);

    if (this.settleTimer >= this.maxDuration || (this.settleTimer >= 1.0 && isAtRest)) {
      this.isSettled = true;
    }
  }
}

export class RagdollManager {
  constructor(scene, maxRagdolls = 500) {
    this.scene = scene;
    this.maxRagdolls = maxRagdolls;
    this.ragdolls = [];
  }

  addRagdoll(group, impactDirection) {
    if (!group) return;

    // Prune oldest ragdoll if exceeding pool limit to prevent scene graph bloat
    while (this.ragdolls.length >= this.maxRagdolls) {
      const oldest = this.ragdolls.shift();
      if (oldest) {
        oldest.dispose();
      }
    }

    const ragdoll = new Ragdoll(group, impactDirection, this.scene);
    this.ragdolls.push(ragdoll);
    return ragdoll;
  }

  update(delta) {
    for (let i = 0; i < this.ragdolls.length; i++) {
      const r = this.ragdolls[i];
      if (!r.isSettled) {
        r.update(delta);
      }
    }
  }

  clear() {
    for (let i = 0; i < this.ragdolls.length; i++) {
      this.ragdolls[i].dispose();
    }
    this.ragdolls = [];
  }
}
