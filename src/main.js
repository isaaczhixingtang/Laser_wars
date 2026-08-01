import * as THREE from 'three';
import { Arena } from './game/Arena.js';
import { Player } from './game/Player.js';
import { Bot } from './game/Bot.js';
import { Weapon, WEAPON_CATALOG } from './game/Weapon.js';
import { SoundSynth } from './game/SoundSynth.js';
import { SpatialGrid } from './game/SpatialGrid.js';
import { UIOverlay } from './game/UIOverlay.js';
import { RagdollManager } from './game/Ragdoll.js';
import { Beast } from './game/Beast.js';
import { NetworkManager } from './game/NetworkManager.js';
import { RemotePlayer } from './game/RemotePlayer.js';

// Pre-allocated math objects for main game loop performance
const _scopeRaycaster = new THREE.Raycaster();
const _scopeOrigin = new THREE.Vector3();
const _scopeDir = new THREE.Vector3();
const _scopeTargetMeshes = [];

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.gameState = 'MENU'; // MENU, PLAYING, GAME_OVER
    this.noMoreRespawning = false;

    // Economy & Inventory Persistence
    const savedCoins = localStorage.getItem('laser_wars_coins');
    this.coins = savedCoins !== null ? parseInt(savedCoins, 10) : 100;

    const savedWeapons = localStorage.getItem('laser_wars_weapons');
    this.ownedWeapons = savedWeapons ? JSON.parse(savedWeapons) : ['laser_rifle'];
    this.equippedWeapon = 'laser_rifle';

    // 1. Three.js Setup
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 400);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // 2. Systems Initialization
    this.soundSynth = new SoundSynth();
    this.arena = new Arena(this.scene);
    this.weapon = new Weapon(this.scene, this.soundSynth);
    this.spatialGrid = new SpatialGrid(280, 25);
    this.ui = new UIOverlay();
    this.ragdollManager = new RagdollManager(this.scene);
    this.beast = new Beast(this.scene, this.soundSynth, this.arena, this.ragdollManager);

    // Stats tracking
    this.stats = {
      shotsFired: 0,
      shotsHit: 0,
      kills: 0,
      damageDealt: 0
    };

    // 3. Combatants & Multiplayer Initialization
    this.player = null;
    this.bots = [];
    this.allCombatants = [];
    this.remotePlayers = new Map(); // team -> RemotePlayer

    this.clock = new THREE.Clock();

    this.onHit = (hitData) => this.handleHit(hitData);

    this.initNetwork();
    this.initGame();
    this.setupEvents();
    this.refreshShopUI();
  }

  initNetwork() {
    this.networkManager = new NetworkManager({
      onRosterChange: (roster, myTeam, roomCode) => {
        this.ui.updateMultiplayerRoster(roster, myTeam, roomCode);
        if (this.player && this.player.team !== myTeam) {
          this.player.team = myTeam;
          const spawns = this.arena.spawnPoints[myTeam];
          const spawnPos = spawns[0].clone();
          this.player.reset(spawnPos);
        }
      },
      onStatusMessage: (msg, type) => {
        this.ui.updateMultiplayerStatus(msg, type);
      },
      onPlayerState: (data) => {
        let remote = this.remotePlayers.get(data.team);
        if (!remote && data.team !== this.networkManager.myTeam) {
          const spawns = this.arena.spawnPoints[data.team];
          const spawnPos = spawns ? spawns[0].clone() : new THREE.Vector3();
          const teamName = `Player (${data.team.toUpperCase()})`;
          remote = new RemotePlayer(
            data.senderId,
            teamName,
            data.team,
            spawnPos,
            this.scene,
            this.soundSynth,
            this.weapon,
            this.ragdollManager
          );
          this.remotePlayers.set(data.team, remote);
          this.allCombatants.push(remote);
        }
        if (remote) {
          remote.applyNetworkState(data);
        }
      },
      onPlayerShoot: (data) => {
        let remote = this.remotePlayers.get(data.team);
        if (remote) {
          remote.shootLaser(data.origin, data.direction, data.weaponId);
        }
      },
      onPlayerHit: (data) => {
        if (data.targetId === this.player.id) {
          this.player.takeDamage(data.damage);
        }
      },
      onPlayerJoined: (team) => {
        if (team !== this.networkManager.myTeam && !this.remotePlayers.has(team)) {
          const spawns = this.arena.spawnPoints[team];
          const spawnPos = spawns ? spawns[0].clone() : new THREE.Vector3();
          const teamName = `Player (${team.toUpperCase()})`;
          const remote = new RemotePlayer(
            'remote_' + team,
            teamName,
            team,
            spawnPos,
            this.scene,
            this.soundSynth,
            this.weapon,
            this.ragdollManager
          );
          this.remotePlayers.set(team, remote);
          this.allCombatants.push(remote);
        }
      },
      onPlayerLeft: (team) => {
        const remote = this.remotePlayers.get(team);
        if (remote) {
          remote.destroy();
          this.remotePlayers.delete(team);
          const idx = this.allCombatants.indexOf(remote);
          if (idx !== -1) this.allCombatants.splice(idx, 1);
        }
      }
    });
  }

  addCoins(amount, isBeast = false) {
    this.coins += amount;
    localStorage.setItem('laser_wars_coins', this.coins.toString());
    this.soundSynth.playCoinPickup(isBeast);
    this.ui.updateCoins(this.coins);
    this.ui.showCoinRewardPopup(amount, isBeast);
    this.refreshShopUI();
  }

  buyWeapon(weaponId) {
    const w = WEAPON_CATALOG[weaponId];
    if (!w) return;
    if (this.coins < w.price) return;
    if (this.ownedWeapons.includes(weaponId)) return;

    this.coins -= w.price;
    localStorage.setItem('laser_wars_coins', this.coins.toString());
    this.ownedWeapons.push(weaponId);
    localStorage.setItem('laser_wars_weapons', JSON.stringify(this.ownedWeapons));

    this.soundSynth.playShopBuy();
    this.equipWeapon(weaponId);
    this.refreshShopUI();
  }

  equipWeapon(weaponId) {
    if (!this.ownedWeapons.includes(weaponId)) return;
    this.equippedWeapon = weaponId;
    if (this.player) {
      this.player.ownedWeapons = this.ownedWeapons;
      this.player.equipWeapon(weaponId);
    }
    this.refreshShopUI();
  }

  refreshShopUI() {
    this.ui.updateCoins(this.coins);
    this.ui.renderGunShop(
      WEAPON_CATALOG,
      this.ownedWeapons,
      this.equippedWeapon,
      this.coins,
      (wId) => this.buyWeapon(wId),
      (wId) => this.equipWeapon(wId)
    );
    this.ui.renderQuickWeaponBar(
      WEAPON_CATALOG,
      this.ownedWeapons,
      this.equippedWeapon,
      (wId) => this.equipWeapon(wId),
      this.player ? this.player.weaponAmmo : {}
    );
  }

  initGame() {
    const myTeam = this.networkManager ? this.networkManager.myTeam : 'red';
    const spawns = this.arena.spawnPoints[myTeam];
    const playerSpawn = spawns[0].clone();

    // Setup Beast death ragdoll callback
    this.beast.onDeathCallback = (impactDir) => {
      this.ragdollManager.addRagdoll(this.beast.group, impactDir);
      this.ui.addKillFeed('ANNOUNCEMENT', myTeam, 'THE BEAST HAS BEEN DEFEATED!', 'green', false);
      this.addCoins(100, true);
    };

    // Instantiate or reset Player
    if (!this.player) {
      this.player = new Player(this.camera, this.scene, this.arena, this.soundSynth, this.weapon);
      this.player.team = myTeam;
      this.player.getEnemyTargetsCallback = () => (this.beast && this.beast.isAwoken && this.beast.isAlive) ? [...this.allCombatants, this.beast] : this.allCombatants;
      this.player.onScopeToggleCallback = (isScoped) => this.ui.setScopeMode(isScoped);
      this.player.onCrouchToggleCallback = (isCrouching) => this.ui.setCrouchMode(isCrouching);
      this.player.onHitCallback = (hitData) => this.handleHit(hitData);
      this.player.onDeathCallback = (impactDir) => this.handlePlayerDeath(impactDir);
      this.player.onShootCallback = (origin, direction, weaponId) => {
        if (this.networkManager) {
          this.networkManager.sendShoot(origin, direction, weaponId);
        }
      };
      this.player.onWeaponEquippedCallback = (wId) => {
        this.equippedWeapon = wId;
        this.refreshShopUI();
      };
    } else {
      this.player.team = myTeam;
      this.player.reset(playerSpawn);
    }

    this.player.ownedWeapons = this.ownedWeapons;
    this.player.equippedWeapon = this.equippedWeapon;

    this.allCombatants = [this.player];

    // Include existing remote players in active combatants list
    this.remotePlayers.forEach((remote) => {
      if (remote.isAlive) {
        this.allCombatants.push(remote);
      }
    });

    // Spawn 79 AI Bots (filling remaining team slots so each team has 20 combatants)
    const teams = [
      { key: 'red', prefix: 'Red_Unit_' },
      { key: 'yellow', prefix: 'Yellow_Unit_' },
      { key: 'green', prefix: 'Green_Unit_' },
      { key: 'blue', prefix: 'Blue_Unit_' }
    ];

    const priorityTeam = 'yellow';
    const stance = 'RUSH';
    const retreatHp = 35;
    const unitRoles = this.ui && this.ui.tacticalMap ? this.ui.tacticalMap.getUnitRoles() : new Map();

    teams.forEach(t => {
      const isHumanTeam = (t.key === myTeam);
      const isRemoteTeam = this.remotePlayers.has(t.key);
      const botCount = (isHumanTeam || isRemoteTeam) ? 19 : 20;
      const teamSpawns = this.arena.spawnPoints[t.key];

      for (let i = 0; i < botCount; i++) {
        const botId = `bot_${t.key}_${i+1}`;
        const botName = `${t.prefix}${i+1}`;
        const spawnPos = teamSpawns[i % teamSpawns.length].clone();

        const bot = new Bot(
          botId,
          botName,
          t.key,
          spawnPos,
          this.scene,
          this.arena,
          this.soundSynth,
          this.weapon
        );

        bot.onDeathCallback = (deadBot, impactDir) => {
          this.ragdollManager.addRagdoll(deadBot.group, impactDir);
        };

        if (t.key === myTeam) {
          const unitRole = unitRoles.get(botId) || stance;
          bot.setProgrammedTactics({ priorityTeam, stance: unitRole, retreatHp });
        }

        this.bots.push(bot);
        this.allCombatants.push(bot);
      }
    });

    this.updateTeamCounts();
  }

  resetGame() {
    // 1. Clear weapon beams & impact particles
    if (this.weapon) {
      this.weapon.clear();
    }

    // 2. Clear ragdolls from scene
    if (this.ragdollManager) {
      this.ragdollManager.clear();
    }

    // 3. Reset Beast
    if (this.beast) {
      this.beast.reset();
    }

    // 4. Remove old bot meshes
    if (this.bots) {
      this.bots.forEach(b => {
        if (b.group) this.scene.remove(b.group);
      });
      this.bots = [];
    }

    this.allCombatants = [];

    // 5. Reset flags and stats
    this.noMoreRespawning = false;
    this.matchEnding = false;
    this.stats = {
      shotsFired: 0,
      shotsHit: 0,
      kills: 0,
      damageDealt: 0
    };

    // 6. Reset UI state
    if (this.ui) {
      if (this.ui.beastAwokenBanner) {
        this.ui.beastAwokenBanner.classList.add('hidden');
      }
      if (this.ui.noRespawnMsg) {
        this.ui.noRespawnMsg.classList.add('hidden');
      }
      if (this.ui.respawnSubtitle) {
        const teamTitle = (this.player ? this.player.team : 'Red').toUpperCase();
        this.ui.respawnSubtitle.textContent = `${teamTitle} Team is still fighting in the arena.`;
        this.ui.respawnSubtitle.style.color = '';
      }
      if (this.ui.btnRespawn) {
        this.ui.btnRespawn.disabled = false;
        this.ui.btnRespawn.style.display = 'block';
      }
      this.ui.hideRespawnScreen();
      if (this.ui.gameOverScreen) {
        this.ui.gameOverScreen.classList.add('hidden');
      }
      if (this.ui.startScreen) {
        this.ui.startScreen.classList.add('hidden');
      }
      this.ui.setScopeMode(false);
    }

    // 7. Re-initialize player and bots for a fresh match
    this.initGame();

    // 8. Reset camera projection matrix
    this.camera.fov = 75;
    this.camera.updateProjectionMatrix();
  }

  setupEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Copy 5-Digit Room Code Button
    if (this.ui.btnCopyCode) {
      this.ui.btnCopyCode.addEventListener('click', () => {
        if (this.networkManager && this.networkManager.roomCode) {
          navigator.clipboard.writeText(this.networkManager.roomCode);
          this.ui.updateMultiplayerStatus(`Copied 5-digit room code ${this.networkManager.roomCode} to clipboard!`, 'info');
        }
      });
    }

    // Join Room Button & Input enter key
    if (this.ui.btnJoinRoom) {
      this.ui.btnJoinRoom.addEventListener('click', () => {
        if (this.ui.inputRoomCode) {
          const code = this.ui.inputRoomCode.value;
          this.networkManager.joinRoom(code);
        }
      });
    }

    if (this.ui.inputRoomCode) {
      this.ui.inputRoomCode.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const code = this.ui.inputRoomCode.value;
          this.networkManager.joinRoom(code);
        }
      });
    }

    // Program AI Allies Button Click
    if (this.ui.btnProgramAi) {
      this.ui.btnProgramAi.addEventListener('click', () => {
        const selectedTarget = this.ui.selectUnitTarget ? this.ui.selectUnitTarget.value : 'all';
        const priorityTeam = this.ui.selectTargetTeam ? this.ui.selectTargetTeam.value : 'yellow';
        const stance = this.ui.selectAiStance ? this.ui.selectAiStance.value : 'RUSH';
        const retreatHp = this.ui.selectRetreatHp ? parseInt(this.ui.selectRetreatHp.value, 10) : 35;
        const waypoints = this.ui.tacticalMap ? this.ui.tacticalMap.getWaypoints() : new Map();

        if (this.ui.tacticalMap) {
          this.ui.tacticalMap.setRoleForUnit(selectedTarget, stance);
        }

        const unitRoles = this.ui.tacticalMap ? this.ui.tacticalMap.getUnitRoles() : new Map();

        this.bots.forEach(bot => {
          if (bot.team === this.player.team) {
            const wp = waypoints.get(bot.id);
            const role = unitRoles.get(bot.id) || stance;
            bot.setProgrammedTactics({
              priorityTeam,
              stance: role,
              retreatHp,
              waypoint: wp || null
            });
          }
        });

        const waypointsCount = waypoints.size;
        const wpMsg = waypointsCount > 0 ? ` with ${waypointsCount} spot waypoint(s)` : '';
        if (this.ui.programStatusMsg) {
          this.ui.programStatusMsg.textContent = `Status: Squad Tactics Applied${wpMsg}! (Selected: ${selectedTarget}, Stance: ${stance})`;
          this.ui.programStatusMsg.style.color = '#00ffaa';
        }
        if (this.ui.tacticalMap) {
          this.ui.renderSquadRoleRoster(this.ui.tacticalMap);
        }
      });
    }

    // Start Button Click ("DEPLOY TO ARENA")
    this.ui.btnStart.addEventListener('click', () => {
      this.soundSynth.init();

      if (!this.player || !this.player.isAlive || this.beast.isAwoken || this.noMoreRespawning || this.matchEnding) {
        this.resetGame();
      }

      this.requestPointerLock();
      this.ui.startScreen.classList.add('hidden');
      this.gameState = 'PLAYING';
    });

    // Respawn Button Click
    if (this.ui.btnRespawn) {
      this.ui.btnRespawn.addEventListener('click', () => {
        if (this.noMoreRespawning) return;

        this.ui.hideRespawnScreen();
        const teamSpawns = this.arena.spawnPoints[this.player.team];
        const spawnPos = teamSpawns[Math.floor(Math.random() * teamSpawns.length)].clone();
        this.player.respawn(spawnPos);
        this.requestPointerLock();
      });
    }

    // Play Again Button Click
    this.ui.btnRestart.addEventListener('click', () => {
      this.resetGame();
      this.requestPointerLock();
      this.gameState = 'PLAYING';
    });

    // Keyboard shortcut 'B' for Gun Shop
    window.addEventListener('keydown', (e) => {
      if ((e.code === 'KeyB' || e.key === 'b' || e.key === 'B') && this.player && this.player.isAlive) {
        if (this.ui.shopModal && !this.ui.shopModal.classList.contains('hidden')) {
          this.ui.closeShop();
          this.requestPointerLock();
        } else {
          this.ui.openShop();
        }
      }
    });

    // PointerLock state handler
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.gameState === 'PLAYING') {
        // Pointer unlocked
      }
    });
  }

  requestPointerLock() {
    this.canvas.requestPointerLock();
  }

  handleHit(hitData) {
    const { shooter, target, damage, hitPosition, isHeadshot, weaponKey } = hitData;
    if (!shooter || !target || !target.isAlive) return;

    if (shooter.team === target.team) return;

    if (shooter === this.player) {
      this.stats.shotsHit++;
      this.stats.damageDealt += damage;
    }

    target.takeDamage(damage, shooter.position ? target.position.clone().sub(shooter.position).normalize() : null);

    if (!target.isAlive) {
      const killerName = shooter.name || 'Unknown';
      const victimName = target.name || 'Enemy';
      this.ui.addKillFeed(killerName, shooter.team, victimName, target.team, isHeadshot);

      if (shooter === this.player) {
        this.stats.kills++;
        this.addCoins(10, false);
      }

      this.checkMatchEndCondition();
    }
  }

  handlePlayerDeath(impactDir) {
    this.soundSynth.playOof();
    this.ragdollManager.addRagdoll(this.player.group, impactDir);
    this.ui.showRespawnScreen();
    this.checkMatchEndCondition();
  }

  updateTeamCounts() {
    const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
    this.allCombatants.forEach(c => {
      if (c.isAlive) counts[c.team]++;
    });
    this.ui.updateTeamCounts(counts);

    if (!this.noMoreRespawning) {
      const anyTeamDown = Object.values(counts).some(cnt => cnt === 0);
      if (anyTeamDown) {
        this.noMoreRespawning = true;
        this.ui.setNoRespawnMode();
        this.ui.addKillFeed('ANNOUNCEMENT', 'red', 'TEAM ELIMINATED - NO MORE RESPAWNING!', 'yellow', false);

        if (this.beast && !this.beast.isAwoken) {
          this.beast.awaken();
          this.ui.showBeastAwokenBanner();
        }
      }
    }

    return counts;
  }

  checkMatchEndCondition() {
    const counts = this.updateTeamCounts();
    const activeTeams = Object.keys(counts).filter(t => counts[t] > 0);

    if (activeTeams.length <= 1 && !this.matchEnding) {
      this.matchEnding = true;
      const winningTeam = activeTeams.length > 0 ? activeTeams[0] : 'None';

      if (winningTeam === this.player.team) {
        this.soundSynth.playVictory();
      }

      const teamRanks = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      const playerRank = teamRanks.findIndex(t => t[0] === this.player.team) + 1;

      setTimeout(() => {
        document.exitPointerLock();
        this.gameState = 'GAME_OVER';
        const accuracy = this.stats.shotsFired > 0 ? (this.stats.shotsHit / this.stats.shotsFired) * 100 : 0;
        this.ui.showGameOver({
          winningTeam,
          kills: this.stats.kills,
          damage: this.stats.damageDealt,
          accuracy,
          rank: playerRank
        });
      }, 2500);
    }
  }

  updateScopeRangefinder() {
    if (!this.player || !this.player.isScoped) return;

    _scopeOrigin.copy(this.camera.position);
    _scopeDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion);

    _scopeRaycaster.set(_scopeOrigin, _scopeDir);
    _scopeRaycaster.near = 0.1;
    _scopeRaycaster.far = 300;

    _scopeTargetMeshes.length = 0;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (b.isAlive && b.subMeshes) {
        for (let j = 0; j < b.subMeshes.length; j++) {
          _scopeTargetMeshes.push(b.subMeshes[j]);
        }
      }
    }

    const intersects = _scopeRaycaster.intersectObjects(_scopeTargetMeshes, false);
    if (intersects.length > 0) {
      const hit = intersects[0];
      const bot = hit.object.userData.combatant;
      this.ui.updateScopeInfo(hit.distance, bot ? bot.name : 'Target Locked');
    } else {
      this.ui.updateScopeInfo(null, null);
    }
  }

  run() {
    let frameCount = 0;

    this.renderer.setAnimationLoop(() => {
      const delta = Math.min(this.clock.getDelta(), 0.1);
      frameCount++;

      this.arena.updateClouds(delta);

      this.ragdollManager.update(delta);
      this.weapon.update(delta);

      this.beast.update(delta, this.allCombatants, this.onHit);

      if (this.gameState === 'PLAYING') {
        // Send local player state to multiplayer network
        if (this.player && this.player.isAlive && this.networkManager) {
          this.networkManager.sendPlayerState(
            this.player.position,
            this.player.yaw,
            this.player.pitch,
            this.player.equippedWeapon,
            this.player.isCrouching,
            this.player.hp
          );
        }

        // Update remote players
        this.remotePlayers.forEach((remote) => {
          remote.update(delta, this.camera);
        });

        // Populate spatial grid
        this.spatialGrid.clear();
        for (let i = 0; i < this.allCombatants.length; i++) {
          const c = this.allCombatants[i];
          if (c && c.isAlive) this.spatialGrid.insert(c);
        }

        // Update local player
        this.player.update(delta);
        const activeConfig = WEAPON_CATALOG[this.player.equippedWeapon] || WEAPON_CATALOG.laser_rifle;
        this.ui.updatePlayerHUD(this.player.hp, this.player.getCurrentAmmo(), activeConfig, this.player.isReloading);

        // Update AI bots
        const playerPos = this.player ? this.player.position : null;
        for (let i = 0; i < this.bots.length; i++) {
          this.bots[i].update(delta, this.spatialGrid, this.allCombatants, this.arena.colliders, this.onHit, playerPos, frameCount, i);
        }

        if (frameCount % 4 === 0) {
          this.updateScopeRangefinder();
        }
        if (frameCount % 3 === 0) {
          this.ui.updateRadar(this.player, this.allCombatants);
        }
      } else if (this.gameState === 'MENU' && this.beast.isAwoken) {
        this.spatialGrid.clear();
        for (let i = 0; i < this.allCombatants.length; i++) {
          const c = this.allCombatants[i];
          if (c && c.isAlive) this.spatialGrid.insert(c);
        }
        const camPos = this.camera.position;
        for (let i = 0; i < this.bots.length; i++) {
          this.bots[i].update(delta, this.spatialGrid, this.allCombatants, this.arena.colliders, this.onHit, camPos, frameCount, i);
        }
      }

      this.renderer.render(this.scene, this.camera);
    });
  }
}

// Track shots fired for accuracy
window.addEventListener('mousedown', (e) => {
  if (e.button === 0 && document.pointerLockElement) {
    if (window.gameInstance) {
      window.gameInstance.stats.shotsFired++;
    }
  }
});

// Boot game
window.addEventListener('DOMContentLoaded', () => {
  window.gameInstance = new Game();
  window.gameInstance.run();
});
