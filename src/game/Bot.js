import * as THREE from 'three';
import { CharacterMesh, TEAM_COLORS } from './CharacterMesh.js';

// Pre-allocated temporary math objects for 59 bots zero-allocation updates
const _validEnemiesBuffer = [];
const _bVec1 = new THREE.Vector3();
const _bVec2 = new THREE.Vector3();
const _bDir = new THREE.Vector3();
const _bNextPos = new THREE.Vector3();
const _bPosX = new THREE.Vector3();
const _bPosZ = new THREE.Vector3();
const _bOrigin = new THREE.Vector3();
const _bTargetHead = new THREE.Vector3();
const _bShotDir = new THREE.Vector3();

const _bProbePos = new THREE.Vector3();
const _bLeftDir = new THREE.Vector3();
const _bRightDir = new THREE.Vector3();
const _bLeftPos = new THREE.Vector3();
const _bRightPos = new THREE.Vector3();
const _bUpAxis = new THREE.Vector3(0, 1, 0);

export class Bot {
  constructor(id, name, teamKey, spawnPos, scene, arena, soundSynth, weapon) {
    this.id = id;
    this.name = name;
    this.team = teamKey;
    this.scene = scene;
    this.arena = arena;
    this.soundSynth = soundSynth;
    this.weapon = weapon;

    this.hp = 100;
    this.isAlive = true;
    this.position = spawnPos.clone();
    this.spawnPos = spawnPos.clone();
    this.targetPos = spawnPos.clone();
    this.velocity = new THREE.Vector3();
    this.rotationY = Math.random() * Math.PI * 2;

    // AI Personalities: BRAVE (40% - fights at low HP), CAUTIOUS (40% - runs to cover), BALANCED (20%)
    const pRand = Math.random();
    if (pRand < 0.40) {
      this.personality = 'BRAVE'; // Fights to the end even at 1 HP!
      this.retreatThreshold = 0;
    } else if (pRand < 0.80) {
      this.personality = 'CAUTIOUS'; // Run away to cover when HP < 45
      this.retreatThreshold = 45;
    } else {
      this.personality = 'BALANCED';
      this.retreatThreshold = 30;
    }

    // AI Tactics & Programming Parameters
    this.priorityTargetTeam = null; // e.g. 'yellow', 'green', 'blue', or null (any)
    this.tacticStance = 'RUSH'; // 'RUSH', 'DEFEND', 'FLANK'
    this.customWaypoint = null; // Custom initial target spot set via Tactical Map

    // AI States: 'HUNT', 'ENGAGE', 'RETREAT'
    this.state = 'HUNT';
    this.targetEnemy = null;
    this.lastShotTime = 0;
    this.fireInterval = 700 + Math.random() * 700; // 0.7s - 1.4s
    this.moveSpeed = 6.0 + Math.random() * 2.0;
    this.isCrouching = false;

    // Walk animation timer
    this.animTimer = Math.random() * 10;

    // Stuck Detection & Obstacle Navigation Out
    this.lastPosCheck = spawnPos.clone();
    this.stuckCheckTimer = 0;
    this.isNavigatingOut = false;
    this.navOutTimer = 0;
    this.navOutCooldown = 0;
    this.navOutDir = new THREE.Vector3();

    // 3D Avatar Mesh & Overhead HUD
    this.initBotMesh();
  }

  initBotMesh() {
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

    // Overhead HUD Tag
    this.hudSprite = CharacterMesh.createOverheadHUD(this.name, this.team);
    this.group.add(this.hudSprite);

    this.scene.add(this.group);
  }

  setProgrammedTactics({ priorityTeam, stance, retreatHp, waypoint }) {
    if (priorityTeam) this.priorityTargetTeam = priorityTeam;
    if (stance) {
      this.tacticStance = stance;
      if (this.hudSprite && this.hudSprite.userData && this.hudSprite.userData.updateHUD) {
        this.hudSprite.userData.updateHUD(this.hp, this.tacticStance);
      }
    }
    if (retreatHp !== undefined && retreatHp !== null) {
      // If unit is BRAVE and retreatHp is default (35), keep 0 threshold unless user explicitly asked
      if (this.personality !== 'BRAVE' || retreatHp > 0) {
        this.retreatThreshold = retreatHp;
      }
    }
    if (waypoint) {
      this.customWaypoint = new THREE.Vector3(waypoint.x, 0, waypoint.z);
    } else if (waypoint === null) {
      this.customWaypoint = null;
    }
    this.targetEnemy = null; // Clear existing target to force instant priority retargeting
  }

  update(delta, spatialGrid, allCombatants, arenaColliders, onHitCallback, playerPos = null, frameCount = 0, botIndex = 0) {
    if (!this.isAlive) return;

    this.animTimer += delta * 8;
    if (this.navOutCooldown > 0) this.navOutCooldown -= delta;

    // --- Distance-based Level of Detail (LOD) ---
    let distToPlayerSq = 0;
    if (playerPos) {
      const dx = this.position.x - playerPos.x;
      const dz = this.position.z - playerPos.z;
      distToPlayerSq = dx * dx + dz * dz;
    }
    const isFar = distToPlayerSq > 2025; // >45m

    // Hide overhead HUD sprite for distant units to save WebGL draw calls
    if (this.hudSprite) {
      this.hudSprite.visible = !isFar;
    }

    // --- Stuck Detection & Moving Away ---
    this.stuckCheckTimer += delta;
    if (this.stuckCheckTimer >= 0.25) {
      this.stuckCheckTimer = 0;
      const distMoved = this.position.distanceTo(this.lastPosCheck);
      if (distMoved < 0.14 && !this.isNavigatingOut) {
        this.startNavigateOut();
      }
      this.lastPosCheck.copy(this.position);
    }

    if (this.isNavigatingOut) {
      this.isCrouching = false;
      this.navOutTimer -= delta;
      if (this.navOutTimer <= 0) {
        this.isNavigatingOut = false;
      } else {
        this.moveInDirection(this.navOutDir, delta, 1.3);
      }
    }

    // --- Bot Tactical Crouching: ONLY at a wall when hiding OR when seeing an enemy to shoot ---
    if (!this.isNavigatingOut) {
      const nearCoverPoint = this.findNearestCover();
      const distToCover = nearCoverPoint ? this.position.distanceTo(nearCoverPoint) : 999;
      const isAtWall = distToCover < 4.5 || this.arena.checkCollision(this.position, 2.5);

      const isHiding = (this.state === 'RETREAT') || 
                       (this.tacticStance === 'DEFEND' || this.tacticStance === 'FLANK' || this.tacticStance === 'SNIPER');

      const distToEnemy = (this.targetEnemy && this.targetEnemy.isAlive) ? this.position.distanceTo(this.targetEnemy.position) : 999;
      const seesEnemyToShoot = !!(this.targetEnemy && this.targetEnemy.isAlive && (this.state === 'ENGAGE' || distToEnemy <= 40));

      if (isAtWall && (isHiding || seesEnemyToShoot)) {
        this.isCrouching = true;
      } else {
        this.isCrouching = false;
      }
    } else {
      this.isCrouching = false;
    }

    // Update 3D avatar crouch stance animation
    CharacterMesh.updateCrouchState(this.group, this.isCrouching, delta);

    // 1. Health Check & Brains (BRAVE bots never retreat; CAUTIOUS bots run away to cover when HP < retreatThreshold)
    if (this.hp <= this.retreatThreshold && this.state !== 'RETREAT' && this.retreatThreshold > 0) {
      this.state = 'RETREAT';
      const safeCover = this.findNearestCover();
      if (safeCover) {
        this.targetPos.copy(safeCover);
      } else {
        this.targetPos.copy(this.spawnPos); // Fall back to base pad
      }
    }

    // --- 2. Custom Waypoint Navigation First ---
    if (this.customWaypoint && this.state !== 'RETREAT') {
      const distToWp = this.position.distanceTo(this.customWaypoint);
      if (distToWp > 3.0) {
        // Move towards custom waypoint spot first
        this.moveTowards(this.customWaypoint, delta, 1.15);

        // Self-defense aiming if enemies are close by
        const nearbyEnemy = this.findEnemyTarget(spatialGrid, allCombatants);
        if (nearbyEnemy && this.position.distanceTo(nearbyEnemy.position) < 14.0) {
          this.aimAndShoot(nearbyEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);
        }

        this.group.position.copy(this.position);
        if (!isFar) {
          this.animateWalkCycle();
        }
        return; // Complete waypoint movement turn first
      } else {
        // Waypoint reached! Clear waypoint and resume normal combat/hunting AI
        this.customWaypoint = null;
      }
    }

    // 3. State Machine Execution
    if (this.state === 'RETREAT') {
      // Run away to cover / base pad & slowly regenerate health
      this.moveTowards(this.targetPos, delta, 1.2); // sprint fast when retreating
      this.hp = Math.min(100, this.hp + delta * 6); // Heal while retreating

      if (this.hudSprite && this.hudSprite.userData.updateHUD && !isFar) {
        this.hudSprite.userData.updateHUD(this.hp);
      }

      // Recovered health! Return to fight
      if (this.hp >= 70) {
        this.state = 'HUNT';
      }
    } else {
      // 4. Target Acquisition (Staggered target re-acquisition)
      // If bot is currently targeting an enemy from another team while priority team members are alive, switch target
      if (this.targetEnemy && this.priorityTargetTeam && this.priorityTargetTeam !== 'any' && this.targetEnemy.team !== this.priorityTargetTeam) {
        if (allCombatants.some(c => c && c.isAlive && c.team === this.priorityTargetTeam)) {
          this.targetEnemy = null;
        }
      }

      if (!this.targetEnemy || !this.targetEnemy.isAlive) {
        if ((frameCount + botIndex) % 2 === 0 || !this.targetEnemy) {
          this.targetEnemy = this.findEnemyTarget(spatialGrid, allCombatants);
          if (this.targetEnemy) {
            this.state = 'HUNT';
            this.targetPos.copy(this.targetEnemy.position);
          }
        }
      }

      if (this.targetEnemy && this.targetEnemy.isAlive) {
        const distToEnemy = this.position.distanceTo(this.targetEnemy.position);

        // --- Tactical Stance / Role Execution ---
        if (this.tacticStance === 'HOLD_LINE') {
          // Hold the line: Stand at position/front without moving towards target, just face & shoot!
          this.state = 'ENGAGE';
          this.aimAndShoot(this.targetEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);
        } else if (this.tacticStance === 'BODYGUARD' && playerPos) {
          // Escort / Bodyguard: Follow player closely (within 6m), attack nearby threats
          const distToPlayer = this.position.distanceTo(playerPos);
          if (distToPlayer > 7.0) {
            this.moveTowards(playerPos, delta * 1.1);
          }
          if (distToEnemy <= 35) {
            this.aimAndShoot(this.targetEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);
          }
        } else if (this.tacticStance === 'SNIPER') {
          // Sniper: Maintain long range (25-45m), shoot from distance without closing in
          this.state = 'ENGAGE';
          this.aimAndShoot(this.targetEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);
          if (distToEnemy < 22) {
            // Back up if enemy gets too close
            _bVec1.copy(this.position).sub(this.targetEnemy.position).normalize();
            this.moveInDirection(_bVec1, delta, 0.9);
          }
        } else if (this.tacticStance === 'FLANK') {
          // Flank Cover: Move towards side cover points
          const coverPoint = this.findNearestCover();
          if (coverPoint && this.position.distanceTo(coverPoint) > 3.0) {
            this.moveTowards(coverPoint, delta * 0.9);
          }
          if (distToEnemy <= 35) {
            this.aimAndShoot(this.targetEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);
          }
        } else if (this.tacticStance === 'DEFENDER') {
          // Base Defender: Stay near home base pad, defend against invaders
          const distToBase = this.position.distanceTo(this.spawnPos);
          if (distToBase > 12.0) {
            this.moveTowards(this.spawnPos, delta);
          }
          if (distToEnemy <= 40) {
            this.aimAndShoot(this.targetEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);
          }
        } else if (this.tacticStance === 'SCOUT') {
          // Scout & Patrol: Rapid perimeter movement and ambush
          this.moveTowards(this.targetEnemy.position, delta * 1.15);
          if (distToEnemy <= 30) {
            this.aimAndShoot(this.targetEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);
          }
        } else {
          // RUSH / Aggressive default: Charge forward and engage
          if (distToEnemy > 35) {
            this.state = 'HUNT';
            this.moveTowards(this.targetEnemy.position, delta);
          } else {
            this.state = 'ENGAGE';
            this.aimAndShoot(this.targetEnemy, allCombatants, arenaColliders, onHitCallback, delta, isFar);

            if (distToEnemy > 15) {
              this.moveTowards(this.targetEnemy.position, delta * 0.8);
            } else if (Math.random() < 0.08) {
              const strafeDir = _bVec1.set(
                this.position.x + (Math.random() - 0.5) * 16,
                0,
                this.position.z + (Math.random() - 0.5) * 16
              );
              this.moveTowards(strafeDir, delta);
            }
          }
        }
      } else {
        // No enemies in sight:
        if (this.tacticStance === 'BODYGUARD' && playerPos && this.position.distanceTo(playerPos) > 7.0) {
          this.moveTowards(playerPos, delta);
        } else if (this.tacticStance === 'DEFENDER' && this.position.distanceTo(this.spawnPos) > 4.0) {
          this.moveTowards(this.spawnPos, delta);
        } else if (this.tacticStance !== 'HOLD_LINE') {
          this.state = 'HUNT';
          this.patrolBehavior(delta);
        }
      }
    }

    // 4. Update Mesh Position & Walk Cycle Animation (LOD skipped for distant units)
    this.group.position.copy(this.position);
    if (!isFar) {
      this.animateWalkCycle();
    }
  }

  startNavigateOut() {
    if (this.navOutCooldown > 0) return;
    this.navOutCooldown = 0.8;
    this.isNavigatingOut = true;
    this.navOutTimer = 1.2 + Math.random() * 0.5;

    let bestAngle = Math.random() * Math.PI * 2;
    let maxClearDist = -1;

    // Radial angle probing in 8 directions (0, 45, 90, ... 315 deg)
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      _bVec1.set(Math.sin(angle), 0, Math.cos(angle));
      let clearDist = 0;

      for (let d = 1.0; d <= 5.0; d += 1.0) {
        _bVec2.copy(this.position).addScaledVector(_bVec1, d);
        if (!this.arena.checkCollision(_bVec2, 0.6)) {
          clearDist = d;
        } else {
          break;
        }
      }

      if (clearDist > maxClearDist) {
        maxClearDist = clearDist;
        bestAngle = angle;
      }
    }

    this.navOutDir.set(Math.sin(bestAngle), 0, Math.cos(bestAngle)).normalize();
    this.targetPos.copy(this.position).addScaledVector(this.navOutDir, 12.0);
  }

  findEnemyTarget(spatialGrid, allCombatants) {
    // 1. If a priority target team is set (and not 'any'), search for alive enemies of that specific team first across the arena
    if (this.priorityTargetTeam && this.priorityTargetTeam !== 'any') {
      _validEnemiesBuffer.length = 0;
      for (let i = 0; i < allCombatants.length; i++) {
        const c = allCombatants[i];
        if (c && c.isAlive && c.team === this.priorityTargetTeam && c.id !== this.id) {
          _validEnemiesBuffer.push(c);
        }
      }

      if (_validEnemiesBuffer.length > 0) {
        // Find closest priority targets among alive members of the priority team
        let minD1 = Infinity, minD2 = Infinity, minD3 = Infinity;
        let t1 = null, t2 = null, t3 = null;

        for (let i = 0; i < _validEnemiesBuffer.length; i++) {
          const enemy = _validEnemiesBuffer[i];
          const dx = enemy.position.x - this.position.x;
          const dz = enemy.position.z - this.position.z;
          const d = dx * dx + dz * dz;

          if (d < minD1) {
            minD3 = minD2; t3 = t2;
            minD2 = minD1; t2 = t1;
            minD1 = d; t1 = enemy;
          } else if (d < minD2) {
            minD3 = minD2; t3 = t2;
            minD2 = d; t2 = enemy;
          } else if (d < minD3) {
            minD3 = d; t3 = enemy;
          }
        }

        if (Math.random() < 0.75 || !t2) {
          return t1;
        } else {
          const choices = [t1, t2];
          if (t3) choices.push(t3);
          return choices[Math.floor(Math.random() * choices.length)];
        }
      }
    }

    // 2. Fallback (or if priority team is 'any', or if programmed team has 0 surviving members):
    // Target any alive enemy from any opposing team
    let pool = null;
    if (spatialGrid) {
      const nearby = spatialGrid.getNearby(this.position, 45);
      if (nearby && nearby.length > 0) {
        pool = nearby;
      }
    }
    if (!pool) pool = allCombatants;

    _validEnemiesBuffer.length = 0;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (c && c.isAlive && c.team !== this.team && c.id !== this.id) {
        _validEnemiesBuffer.push(c);
      }
    }

    if (_validEnemiesBuffer.length === 0 && pool !== allCombatants) {
      for (let i = 0; i < allCombatants.length; i++) {
        const c = allCombatants[i];
        if (c && c.isAlive && c.team !== this.team && c.id !== this.id) {
          _validEnemiesBuffer.push(c);
        }
      }
    }

    if (_validEnemiesBuffer.length === 0) return null;

    let minD1 = Infinity, minD2 = Infinity, minD3 = Infinity;
    let t1 = null, t2 = null, t3 = null;

    for (let i = 0; i < _validEnemiesBuffer.length; i++) {
      const enemy = _validEnemiesBuffer[i];
      const dx = enemy.position.x - this.position.x;
      const dz = enemy.position.z - this.position.z;
      const d = dx * dx + dz * dz;

      if (d < minD1) {
        minD3 = minD2; t3 = t2;
        minD2 = minD1; t2 = t1;
        minD1 = d; t1 = enemy;
      } else if (d < minD2) {
        minD3 = minD2; t3 = t2;
        minD2 = d; t2 = enemy;
      } else if (d < minD3) {
        minD3 = d; t3 = enemy;
      }
    }

    if (Math.random() < 0.70 || !t2) {
      return t1;
    } else {
      const choices = [t1, t2];
      if (t3) choices.push(t3);
      return choices[Math.floor(Math.random() * choices.length)];
    }
  }

  findNearestCover() {
    let closest = null;
    let minDistSq = Infinity;
    const coverPoints = this.arena.coverPoints;
    for (let i = 0; i < coverPoints.length; i++) {
      const cp = coverPoints[i];
      const dx = cp.x - this.position.x;
      const dz = cp.z - this.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        closest = cp;
      }
    }
    return closest;
  }

  patrolBehavior(delta) {
    if (this.position.distanceTo(this.targetPos) < 4 || Math.random() < 0.005) {
      // Pick new random destination across 260m arena
      this.targetPos.set(
        (Math.random() - 0.5) * 220,
        0,
        (Math.random() - 0.5) * 220
      );
    }
    this.moveTowards(this.targetPos, delta);
  }

  moveInDirection(dir, delta, speedMultiplier = 1.0) {
    if (dir.lengthSq() < 0.01) return;
    dir.normalize();

    // Active Obstacle Avoidance (Steer Around): Probe 3.2m ahead to see if an object blocks path
    if (!this.isNavigatingOut) {
      _bProbePos.copy(this.position).addScaledVector(dir, 3.2);
      if (this.arena.checkCollision(_bProbePos, 0.65)) {
        // Object detected in front! Probe left (+40 deg) and right (-40 deg) vectors to go around it
        _bLeftDir.copy(dir).applyAxisAngle(_bUpAxis, Math.PI / 4.5);
        _bRightDir.copy(dir).applyAxisAngle(_bUpAxis, -Math.PI / 4.5);

        _bLeftPos.copy(this.position).addScaledVector(_bLeftDir, 3.2);
        _bRightPos.copy(this.position).addScaledVector(_bRightDir, 3.2);

        const leftBlocked = this.arena.checkCollision(_bLeftPos, 0.6);
        const rightBlocked = this.arena.checkCollision(_bRightPos, 0.6);

        if (!leftBlocked && rightBlocked) {
          dir.copy(_bLeftDir);
        } else if (!rightBlocked && leftBlocked) {
          dir.copy(_bRightDir);
        } else if (!leftBlocked && !rightBlocked) {
          // If both free, pick left or right consistently based on bot ID hash
          const preferLeft = (this.id.charCodeAt(this.id.length - 1) % 2 === 0);
          dir.copy(preferLeft ? _bLeftDir : _bRightDir);
        }
      }
    }

    // Requirement: Players/bots walk facing the other way!
    const targetAngle = Math.atan2(dir.x, dir.z) + Math.PI;
    const rotAlpha = 1 - Math.exp(-14 * delta);
    let diff = (targetAngle - this.group.rotation.y) % (Math.PI * 2);
    if (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > Math.PI) diff -= Math.PI * 2;
    this.group.rotation.y += diff * rotAlpha;

    const crouchSpeedMult = this.isCrouching ? 0.6 : 1.0;
    const stepLength = this.moveSpeed * speedMultiplier * crouchSpeedMult * delta;
    _bNextPos.copy(this.position).addScaledVector(dir, stepLength);

    if (!this.arena.checkCollision(_bNextPos, 0.5)) {
      this.position.copy(_bNextPos);
    } else {
      // Wall Sliding: Test X-only or Z-only sliding vectors along obstacles
      _bPosX.copy(this.position);
      _bPosX.x += dir.x * stepLength;

      _bPosZ.copy(this.position);
      _bPosZ.z += dir.z * stepLength;

      let slid = false;
      if (!this.arena.checkCollision(_bPosX, 0.5)) {
        this.position.copy(_bPosX);
        slid = true;
      } else if (!this.arena.checkCollision(_bPosZ, 0.5)) {
        this.position.copy(_bPosZ);
        slid = true;
      }

      if (!slid && !this.isNavigatingOut) {
        // Immediately initiate navigation out maneuver if stuck against corner/obstacle
        this.startNavigateOut();
      }
    }
  }

  moveTowards(targetPoint, delta, speedMultiplier = 1.0) {
    if (this.isNavigatingOut) return;
    _bDir.subVectors(targetPoint, this.position);
    _bDir.y = 0;
    this.moveInDirection(_bDir, delta, speedMultiplier);
  }

  aimAndShoot(targetEnemy, allCombatants, arenaColliders, onHitCallback, delta = 0.016, isFar = false) {
    // Requirement: Walk & face target facing the other way (+ Math.PI)
    const dx = targetEnemy.position.x - this.position.x;
    const dz = targetEnemy.position.z - this.position.z;
    const aimAngle = Math.atan2(dx, dz) + Math.PI;
    const rotAlpha = 1 - Math.exp(-18 * delta);
    let diff = (aimAngle - this.group.rotation.y) % (Math.PI * 2);
    if (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > Math.PI) diff -= Math.PI * 2;
    this.group.rotation.y += diff * rotAlpha;

    const now = performance.now();
    if (now - this.lastShotTime > this.fireInterval) {
      this.lastShotTime = now;

      // Add slight aim inaccuracy & adjust height for crouched shooter/target
      const spread = 0.07;
      _bOrigin.copy(this.position);
      _bOrigin.y += this.isCrouching ? 0.95 : 1.4;

      _bTargetHead.copy(targetEnemy.position);
      _bTargetHead.x += (Math.random() - 0.5) * spread;
      const targetAimY = targetEnemy.isCrouching ? 0.95 : 1.4;
      _bTargetHead.y += targetAimY + (Math.random() - 0.5) * spread;
      _bTargetHead.z += (Math.random() - 0.5) * spread;

      _bShotDir.subVectors(_bTargetHead, _bOrigin).normalize();

      // Bot fires weapon in forward facing direction! Distance filter sound synth for distant bots (>45m)
      const skipAudio = isFar;

      this.weapon.fireLaser({
        shooter: this,
        origin: _bOrigin,
        direction: _bShotDir,
        isScoped: false,
        teamKey: this.team,
        targets: allCombatants,
        arenaColliders,
        onHitCallback,
        skipAudio
      });
    }
  }

  animateWalkCycle() {
    const ud = this.group.userData;
    if (!ud.leftLeg) return;

    const angle = Math.sin(this.animTimer) * 0.45;
    ud.leftLeg.rotation.x = angle;
    ud.rightLeg.rotation.x = -angle;
    ud.leftArm.rotation.x = -angle * 0.6;
    ud.rightArm.rotation.x = angle * 0.6;
  }

  takeDamage(amount, impactDir) {
    if (!this.isAlive) return;

    this.hp -= amount;
    if (this.hudSprite && this.hudSprite.userData.updateHUD) {
      this.hudSprite.userData.updateHUD(this.hp);
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.isAlive = false;
      if (this.hudSprite) {
        this.hudSprite.visible = false;
      }
      this.soundSynth.playOof();
      this.soundSynth.playElimination();
      if (this.onDeathCallback) {
        this.onDeathCallback(this, impactDir);
      }
    }
  }
}
