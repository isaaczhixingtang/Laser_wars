import { TacticalMap } from './TacticalMap.js';

export class UIOverlay {
  constructor() {
    // DOM Elements
    this.scopeOverlay = document.getElementById('scope-overlay');
    this.crosshairNormal = document.getElementById('crosshair');
    this.scopeRangeText = document.getElementById('scope-range');
    this.scopeTargetText = document.getElementById('scope-target');

    this.hpBarFill = document.getElementById('hp-bar-fill');
    this.hpValue = document.getElementById('hp-value');
    this.ammoBarFill = document.getElementById('ammo-bar-fill');
    this.ammoValue = document.getElementById('ammo-value');
    this.weaponAmmoLabel = document.getElementById('weapon-ammo-label');
    this.scopeModeText = document.getElementById('scope-mode-text');
    this.crouchModeText = document.getElementById('crouch-mode-text');

    this.countRed = document.getElementById('count-red');
    this.countYellow = document.getElementById('count-yellow');
    this.countGreen = document.getElementById('count-green');
    this.countBlue = document.getElementById('count-blue');

    this.cardRed = document.getElementById('card-red');
    this.cardYellow = document.getElementById('card-yellow');
    this.cardGreen = document.getElementById('card-green');
    this.cardBlue = document.getElementById('card-blue');

    this.killFeed = document.getElementById('kill-feed');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.startScreen = document.getElementById('start-screen');
    this.respawnScreen = document.getElementById('respawn-screen');
    this.gameOverScreen = document.getElementById('game-over-screen');

    this.btnStart = document.getElementById('btn-start');
    this.btnRespawn = document.getElementById('btn-respawn');
    this.btnRestart = document.getElementById('btn-restart');
    this.btnProgramAi = document.getElementById('btn-program-ai');

    this.selectTargetTeam = document.getElementById('select-target-team');
    this.selectAiStance = document.getElementById('select-ai-stance');
    this.selectRetreatHp = document.getElementById('select-retreat-hp');
    this.programStatusMsg = document.getElementById('program-status');

    // Multiplayer Room Code & Lobby Elements
    this.mpRoomCodeDisplay = document.getElementById('mp-room-code-display');
    this.btnCopyCode = document.getElementById('btn-copy-code');
    this.inputRoomCode = document.getElementById('input-room-code');
    this.btnJoinRoom = document.getElementById('btn-join-room');
    this.mpStatusBanner = document.getElementById('mp-status-banner');

    this.slotRed = document.getElementById('slot-red');
    this.slotGreen = document.getElementById('slot-green');
    this.slotYellow = document.getElementById('slot-yellow');
    this.slotBlue = document.getElementById('slot-blue');

    this.nameRed = document.getElementById('name-red');
    this.nameGreen = document.getElementById('name-green');
    this.nameYellow = document.getElementById('name-yellow');
    this.nameBlue = document.getElementById('name-blue');

    this.selectUnitTarget = document.getElementById('select-unit-target');
    this.tacticalMapCanvas = document.getElementById('tactical-map-canvas');

    this.btnPresetTower = document.getElementById('btn-preset-tower');
    this.btnPresetFlank = document.getElementById('btn-preset-flank');
    this.btnClearSelectedWp = document.getElementById('btn-clear-selected-wp');
    this.btnClearAllWp = document.getElementById('btn-clear-all-wp');

    this.victoryTitle = document.getElementById('victory-title');
    this.winningTeamBanner = document.getElementById('winning-team-banner');
    this.statKills = document.getElementById('stat-kills');
    this.statDamage = document.getElementById('stat-damage');
    this.statAccuracy = document.getElementById('stat-accuracy');
    this.statTeamRank = document.getElementById('stat-team-rank');

    this.beastAwokenBanner = document.getElementById('beast-awoken-banner');
    this.noRespawnMsg = document.getElementById('no-respawn-msg');
    this.respawnSubtitle = document.getElementById('respawn-subtitle');

    // Gun Shop & Economy UI Elements
    this.shopModal = document.getElementById('shop-modal');
    this.btnOpenShop = document.getElementById('btn-open-shop');
    this.btnOpenShopMenu = document.getElementById('btn-open-shop-menu');
    this.btnCloseShop = document.getElementById('btn-close-shop');
    this.weaponsShopGrid = document.getElementById('weapons-shop-grid');
    this.hudCoinsVal = document.getElementById('hud-coins-val');
    this.shopCoinsVal = document.getElementById('shop-coins-val');
    this.quickWeaponBar = document.getElementById('quick-weapon-bar');
    this.coinRewardsContainer = document.getElementById('coin-rewards-container');

    this.squadRosterGrid = document.getElementById('squad-roster-grid');
    this.btnPresetRandomRoles = document.getElementById('btn-preset-random-roles');
    this.btnPresetDefensive = document.getElementById('btn-preset-defensive');
    this.btnPresetAssault = document.getElementById('btn-preset-assault');
    this.btnPresetSnipers = document.getElementById('btn-preset-snipers');

    // Initialize Tactical Arena Map Canvas & Squad Role Roster
    if (this.tacticalMapCanvas) {
      this.tacticalMap = new TacticalMap(
        this.tacticalMapCanvas,
        this.programStatusMsg,
        this.selectUnitTarget
      );

      if (this.btnPresetTower) {
        this.btnPresetTower.addEventListener('click', () => {
          const unitId = this.selectUnitTarget ? this.selectUnitTarget.value : 'all';
          this.tacticalMap.setWaypointForUnit(unitId, 0, 0);
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      if (this.btnPresetFlank) {
        this.btnPresetFlank.addEventListener('click', () => {
          const unitId = this.selectUnitTarget ? this.selectUnitTarget.value : 'all';
          this.tacticalMap.setWaypointForUnit(unitId, -60, -30);
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      if (this.btnClearSelectedWp) {
        this.btnClearSelectedWp.addEventListener('click', () => {
          const unitId = this.selectUnitTarget ? this.selectUnitTarget.value : 'all';
          this.tacticalMap.clearWaypointForUnit(unitId);
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      if (this.btnClearAllWp) {
        this.btnClearAllWp.addEventListener('click', () => {
          this.tacticalMap.clearAllWaypoints();
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      // Squad Preset Role Actions
      const allRoles = ['HOLD_LINE', 'FLANK', 'RUSH', 'SNIPER', 'BODYGUARD', 'SCOUT', 'DEFENDER'];

      if (this.btnPresetRandomRoles) {
        this.btnPresetRandomRoles.addEventListener('click', () => {
          for (let i = 1; i <= 19; i++) {
            this.tacticalMap.setRoleForUnit(`bot_red_${i}`, allRoles[(i - 1) % allRoles.length]);
          }
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      if (this.btnPresetDefensive) {
        this.btnPresetDefensive.addEventListener('click', () => {
          const defRoles = ['HOLD_LINE', 'DEFENDER', 'BODYGUARD'];
          for (let i = 1; i <= 19; i++) {
            this.tacticalMap.setRoleForUnit(`bot_red_${i}`, defRoles[(i - 1) % defRoles.length]);
          }
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      if (this.btnPresetAssault) {
        this.btnPresetAssault.addEventListener('click', () => {
          const assaultRoles = ['RUSH', 'SCOUT', 'FLANK'];
          for (let i = 1; i <= 19; i++) {
            this.tacticalMap.setRoleForUnit(`bot_red_${i}`, assaultRoles[(i - 1) % assaultRoles.length]);
          }
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      if (this.btnPresetSnipers) {
        this.btnPresetSnipers.addEventListener('click', () => {
          const sniperRoles = ['SNIPER', 'BODYGUARD', 'FLANK', 'HOLD_LINE'];
          for (let i = 1; i <= 19; i++) {
            this.tacticalMap.setRoleForUnit(`bot_red_${i}`, sniperRoles[(i - 1) % sniperRoles.length]);
          }
          this.renderSquadRoleRoster(this.tacticalMap);
        });
      }

      this.tacticalMap.onSelectUnitCallback = () => this.renderSquadRoleRoster(this.tacticalMap);
      this.tacticalMap.onWaypointsChangedCallback = () => this.renderSquadRoleRoster(this.tacticalMap);

      // Initial render of squad role roster matrix
      this.renderSquadRoleRoster(this.tacticalMap);
    }

    this.setupShopEvents();
  }

  setupShopEvents() {
    if (this.btnOpenShop) {
      this.btnOpenShop.addEventListener('click', () => this.openShop());
    }
    if (this.btnOpenShopMenu) {
      this.btnOpenShopMenu.addEventListener('click', () => this.openShop());
    }
    if (this.btnCloseShop) {
      this.btnCloseShop.addEventListener('click', () => this.closeShop());
    }
  }

  openShop() {
    if (this.shopModal) {
      this.shopModal.classList.remove('hidden');
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      if (this.onShopToggleCallback) {
        this.onShopToggleCallback(true);
      }
    }
  }

  closeShop() {
    if (this.shopModal) {
      this.shopModal.classList.add('hidden');
      if (this.onShopToggleCallback) {
        this.onShopToggleCallback(false);
      }
    }
  }

  updateCoins(amount) {
    if (this.hudCoinsVal) this.hudCoinsVal.textContent = amount;
    if (this.shopCoinsVal) this.shopCoinsVal.textContent = amount;
  }

  showCoinRewardPopup(coinsEarned, isBeast = false) {
    if (!this.coinRewardsContainer) return;
    const popup = document.createElement('div');
    popup.className = 'coin-popup';
    popup.textContent = isBeast ? `🪙 +${coinsEarned} BEAST KILL BONUS!` : `🪙 +${coinsEarned} COINS`;
    this.coinRewardsContainer.appendChild(popup);
    setTimeout(() => {
      if (popup.parentNode) popup.remove();
    }, 1200);
  }

  renderGunShop(weaponCatalog, ownedWeapons, equippedWeapon, currentCoins, onBuy, onEquip) {
    if (!this.weaponsShopGrid) return;
    this.weaponsShopGrid.innerHTML = '';

    Object.values(weaponCatalog).forEach(w => {
      const isOwned = ownedWeapons.includes(w.id);
      const isEquipped = equippedWeapon === w.id;
      const canAfford = currentCoins >= w.price;

      const card = document.createElement('div');
      card.className = `weapon-card ${isEquipped ? 'equipped' : ''}`;

      let actionHtml = '';
      if (isEquipped) {
        actionHtml = `<div class="badge-equipped">EQUIPPED ✓</div>`;
      } else if (isOwned) {
        actionHtml = `<button class="btn-card-action btn-card-equip">EQUIP WEAPON</button>`;
      } else {
        actionHtml = `<button class="btn-card-action btn-card-buy" ${canAfford ? '' : 'disabled'}>BUY FOR 🪙 ${w.price}</button>`;
      }

      card.innerHTML = `
        <div class="card-top">
          <div class="w-icon">${w.icon}</div>
          <div class="w-meta">
            <h3>${w.name}</h3>
            <div class="w-price ${isOwned ? 'owned' : ''}">
              ${isOwned ? 'OWNED' : `🪙 ${w.price} COINS`}
            </div>
          </div>
        </div>
        <div class="w-desc">${w.description}</div>
        <div class="w-stats">
          <div class="stat-row"><span>DAMAGE</span><span class="stat-val">${w.damage} HP</span></div>
          <div class="stat-row"><span>MAGAZINE / CAPACITY</span><span class="stat-val">${w.capacity}</span></div>
          <div class="stat-row"><span>FIRE RATE</span><span class="stat-val">${w.fireRate}s</span></div>
          <div class="stat-row"><span>RANGE</span><span class="stat-val">${w.range}m</span></div>
        </div>
        <div class="card-action-container">${actionHtml}</div>
      `;

      const btnBuy = card.querySelector('.btn-card-buy');
      if (btnBuy) {
        btnBuy.addEventListener('click', () => onBuy(w.id));
      }

      const btnEquip = card.querySelector('.btn-card-equip');
      if (btnEquip) {
        btnEquip.addEventListener('click', () => onEquip(w.id));
      }

      this.weaponsShopGrid.appendChild(card);
    });
  }

  renderQuickWeaponBar(weaponCatalog, ownedWeapons, equippedWeapon, onEquip, playerWeaponAmmo = {}) {
    if (!this.quickWeaponBar) return;
    this.quickWeaponBar.innerHTML = '';

    const currentW = weaponCatalog[equippedWeapon];
    if (currentW && this.weaponAmmoLabel) {
      this.weaponAmmoLabel.textContent = `${currentW.name.toUpperCase()} BATTERY`;
    }

    ownedWeapons.forEach((wId, idx) => {
      const w = weaponCatalog[wId];
      if (!w) return;
      const isEquipped = wId === equippedWeapon;
      const curAmmo = playerWeaponAmmo[wId] !== undefined ? Math.floor(playerWeaponAmmo[wId]) : w.capacity;

      const slot = document.createElement('div');
      slot.className = `weapon-slot ${isEquipped ? 'active' : ''}`;
      slot.title = `Equip ${w.name} (${curAmmo}/${w.capacity} Ammo)`;
      slot.innerHTML = `
        <span class="weapon-slot-key">${idx + 1}</span>
        <span>${w.icon} ${w.name}</span>
        <span class="weapon-slot-ammo">(${curAmmo}/${w.capacity})</span>
      `;

      slot.addEventListener('click', (e) => {
        e.stopPropagation();
        onEquip(wId);
      });
      this.quickWeaponBar.appendChild(slot);
    });
  }

  renderSquadRoleRoster(tacticalMap, onRoleChanged = null) {
    if (!this.squadRosterGrid || !tacticalMap) return;
    this.squadRosterGrid.innerHTML = '';

    const rolesMap = tacticalMap.getUnitRoles();
    const waypointsMap = tacticalMap.getWaypoints();
    const selectedUnitId = tacticalMap.selectedUnitId;

    const roleOptions = [
      { key: 'HOLD_LINE', label: '🛡️ Hold Line' },
      { key: 'FLANK', label: '🏃 Flank' },
      { key: 'RUSH', label: '🔥 Rush' },
      { key: 'SNIPER', label: '🎯 Sniper' },
      { key: 'BODYGUARD', label: '👑 Bodyguard' },
      { key: 'SCOUT', label: '🏹 Scout' },
      { key: 'DEFENDER', label: '🛡️ Defender' }
    ];

    for (let i = 1; i <= 19; i++) {
      const unitId = `bot_red_${i}`;
      const unitName = `Red_Unit_${i}`;
      const currentRole = rolesMap.get(unitId) || 'RUSH';
      const hasWaypoint = waypointsMap.has(unitId);
      const isSelected = selectedUnitId === unitId;

      const card = document.createElement('div');
      card.className = `roster-card ${isSelected ? 'selected' : ''}`;

      const optionsHtml = roleOptions.map(r =>
        `<option value="${r.key}" ${r.key === currentRole ? 'selected' : ''}>${r.label}</option>`
      ).join('');

      card.innerHTML = `
        <div class="roster-card-name">
          <span>${unitName}</span>
          <span>${hasWaypoint ? '📍' : ''}</span>
        </div>
        <select class="roster-role-select" data-unit-id="${unitId}">
          ${optionsHtml}
        </select>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'SELECT') return;
        tacticalMap.selectedUnitId = unitId;
        if (this.selectUnitTarget) this.selectUnitTarget.value = unitId;
        tacticalMap.updateStatusText();
        tacticalMap.render();
        this.renderSquadRoleRoster(tacticalMap, onRoleChanged);
      });

      const selectEl = card.querySelector('.roster-role-select');
      if (selectEl) {
        selectEl.addEventListener('change', (e) => {
          e.stopPropagation();
          const newRole = e.target.value;
          tacticalMap.setRoleForUnit(unitId, newRole);
          if (onRoleChanged) onRoleChanged(unitId, newRole);
          this.renderSquadRoleRoster(tacticalMap, onRoleChanged);
        });
      }

      this.squadRosterGrid.appendChild(card);
    }
  }

  updatePlayerHUD(hp, currentAmmo = 100, weaponConfig = null, isReloading = false) {
    const hpPercent = Math.ceil(Math.max(0, Math.min(100, hp)));
    const maxRounds = weaponConfig ? (weaponConfig.capacity || 100) : 100;
    const rounds = isReloading ? 0 : Math.max(0, Math.min(maxRounds, Math.floor(currentAmmo)));
    const ammoPercent = Math.max(0, Math.min(100, Math.ceil((rounds / maxRounds) * 100)));

    // Update HP display
    if (this.hpBarFill && this.hpValue) {
      this.hpBarFill.style.width = `${hpPercent}%`;
      this.hpValue.textContent = `${hpPercent} / 100 HP`;

      // Dynamic color shift based on health state
      if (hpPercent > 60) {
        this.hpBarFill.style.background = 'linear-gradient(90deg, #00ffaa, #00f0ff)';
        this.hpBarFill.style.boxShadow = '0 0 10px rgba(0, 255, 170, 0.8)';
      } else if (hpPercent > 30) {
        this.hpBarFill.style.background = 'linear-gradient(90deg, #ffcc00, #ff8800)';
        this.hpBarFill.style.boxShadow = '0 0 10px rgba(255, 204, 0, 0.8)';
      } else {
        this.hpBarFill.style.background = 'linear-gradient(90deg, #ff2a55, #ff0000)';
        this.hpBarFill.style.boxShadow = '0 0 12px rgba(255, 42, 85, 0.9)';
      }
    }

    // Update Ammo & Battery display
    if (this.ammoBarFill && this.ammoValue) {
      if (isReloading) {
        this.ammoBarFill.style.width = `0%`;
        this.ammoValue.textContent = `RELOADING...`;
        this.ammoValue.style.color = '#ffcc00';
      } else {
        this.ammoBarFill.style.width = `${ammoPercent}%`;
        this.ammoValue.textContent = `${rounds} / ${maxRounds} AMMO (${ammoPercent}%)`;
        this.ammoValue.style.color = ammoPercent < 25 ? '#ff2a55' : '#00f0ff';
      }
    }
  }

  updateTeamCounts(counts) {
    if (this.countRed) this.countRed.textContent = counts.red;
    if (this.countYellow) this.countYellow.textContent = counts.yellow;
    if (this.countGreen) this.countGreen.textContent = counts.green;
    if (this.countBlue) this.countBlue.textContent = counts.blue;

    if (this.cardRed) this.cardRed.classList.toggle('eliminated', counts.red === 0);
    if (this.cardYellow) this.cardYellow.classList.toggle('eliminated', counts.yellow === 0);
    if (this.cardGreen) this.cardGreen.classList.toggle('eliminated', counts.green === 0);
    if (this.cardBlue) this.cardBlue.classList.toggle('eliminated', counts.blue === 0);
  }

  updateScopeInfo(range, targetName) {
    if (this.scopeRangeText) {
      this.scopeRangeText.textContent = range ? `${Math.round(range)}` : '--';
    }
    if (this.scopeTargetText) {
      this.scopeTargetText.textContent = targetName ? targetName.toUpperCase() : 'SEARCHING';
      this.scopeTargetText.style.color = targetName ? '#ff2a55' : '#a0ffe0';
    }
  }

  setScopeMode(isScoped) {
    if (this.scopeOverlay) {
      this.scopeOverlay.classList.toggle('hidden', !isScoped);
    }
    if (this.crosshairNormal) {
      this.crosshairNormal.classList.toggle('hidden', isScoped);
    }
    if (this.scopeModeText) {
      this.scopeModeText.textContent = isScoped ? 'TELESCOPE 4X (Press T)' : 'NORMAL (Press T)';
      this.scopeModeText.style.color = isScoped ? '#ff2a55' : '#00f0ff';
    }
  }

  setCrouchMode(isCrouching) {
    if (this.crouchModeText) {
      this.crouchModeText.textContent = isCrouching ? 'CROUCHING [C]' : 'STANDING [C]';
      this.crouchModeText.style.color = isCrouching ? '#ffcc00' : '#00f0ff';
    }
  }

  addKillFeed(attackerName, attackerTeam, victimName, victimTeam, isHeadshot) {
    if (!this.killFeed) return;

    // Keep max 5 kill feed entries to prevent DOM buildup and layout thrashing
    while (this.killFeed.children.length >= 5) {
      this.killFeed.removeChild(this.killFeed.firstChild);
    }

    const msg = document.createElement('div');
    msg.className = 'kill-msg';

    const teamHex = {
      red: '#ff2a55',
      yellow: '#ffcc00',
      green: '#00ff66',
      blue: '#0099ff'
    };

    const headshotTag = isHeadshot ? ' 🎯 [HEADSHOT]' : '';
    const attackerColor = teamHex[attackerTeam] || '#ff6600';
    const victimColor = teamHex[victimTeam] || '#ffffff';
    msg.innerHTML = `<span class="attacker" style="color: ${attackerColor}">${attackerName}</span> eliminated <span class="victim" style="color: ${victimColor}">${victimName}</span>${headshotTag}`;

    this.killFeed.appendChild(msg);

    setTimeout(() => {
      if (msg.parentNode) {
        msg.remove();
      }
    }, 4000);
  }

  showBeastAwokenBanner() {
    if (this.beastAwokenBanner) {
      this.beastAwokenBanner.classList.remove('hidden');
      setTimeout(() => {
        this.beastAwokenBanner.classList.add('hidden');
      }, 6000);
    }
  }

  setNoRespawnMode() {
    if (this.noRespawnMsg) {
      this.noRespawnMsg.classList.remove('hidden');
    }
    if (this.btnRespawn) {
      this.btnRespawn.disabled = true;
      this.btnRespawn.style.display = 'none';
    }
    if (this.respawnSubtitle) {
      this.respawnSubtitle.textContent = 'NO MORE RESPAWNING - A TEAM WAS ELIMINATED!';
      this.respawnSubtitle.style.color = '#ff2a55';
    }
  }

  showRespawnScreen(isNoRespawn = false) {
    if (isNoRespawn) {
      this.setNoRespawnMode();
    }
    this.respawnScreen.classList.remove('hidden');
  }

  hideRespawnScreen() {
    this.respawnScreen.classList.add('hidden');
  }

  updateRadar(player, allCombatants) {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const center = w / 2;
    const scale = 0.55; // scale factor for enlarged 260m arena

    ctx.clearRect(0, 0, w, h);

    // Radar Ring Lines
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(center, center, 35, 0, Math.PI * 2);
    ctx.arc(center, center, 65, 0, Math.PI * 2);
    ctx.stroke();

    // Radar Center Crosshairs
    ctx.beginPath();
    ctx.moveTo(center - 10, center); ctx.lineTo(center + 10, center);
    ctx.moveTo(center, center - 10); ctx.lineTo(center, center + 10);
    ctx.stroke();

    if (!player || !player.isAlive) return;

    const playerPos = player.position;
    const playerYaw = player.yaw;
    const cosYaw = Math.cos(-playerYaw);
    const sinYaw = Math.sin(-playerYaw);
    const maxRadiusSq = 5184; // 72 * 72

    // Draw Combatant Dots relative to Player
    const teamColors = {
      red: '#ff2a55',
      yellow: '#ffcc00',
      green: '#00ff66',
      blue: '#0099ff'
    };

    for (let i = 0; i < allCombatants.length; i++) {
      const c = allCombatants[i];
      if (!c || !c.isAlive || c.id === player.id) continue;

      const relX = c.position.x - playerPos.x;
      const relZ = c.position.z - playerPos.z;

      const rotX = relX * cosYaw - relZ * sinYaw;
      const rotZ = relX * sinYaw + relZ * cosYaw;

      const relMapX = rotX * scale;
      const relMapY = rotZ * scale;

      if (relMapX * relMapX + relMapY * relMapY < maxRadiusSq) {
        const mapX = center + relMapX;
        const mapY = center + relMapY;
        ctx.fillStyle = teamColors[c.team] || '#fff';
        ctx.beginPath();
        ctx.arc(mapX, mapY, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player self icon (White Arrow pointing up)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(center, center - 6);
    ctx.lineTo(center - 4, center + 5);
    ctx.lineTo(center + 4, center + 5);
    ctx.closePath();
    ctx.fill();
  }

  showGameOver({ winningTeam, kills, damage, accuracy, rank }) {
    this.gameOverScreen.classList.remove('hidden');

    const isPlayerWin = winningTeam === 'red';
    this.victoryTitle.textContent = isPlayerWin ? 'VICTORY!' : 'DEFEAT';
    this.victoryTitle.style.color = isPlayerWin ? '#00ffaa' : '#ff2a55';
    this.victoryTitle.style.textShadow = isPlayerWin ? '0 0 30px #00ffaa' : '0 0 30px #ff2a55';

    this.winningTeamBanner.textContent = `${winningTeam.toUpperCase()} TEAM WINS THE MATCH`;
    this.statKills.textContent = kills;
    this.statDamage.textContent = damage;
    this.statAccuracy.textContent = `${Math.round(accuracy)}%`;
    this.statTeamRank.textContent = `#${rank}`;
  }

  updateMultiplayerRoster(roster, myTeam, roomCode) {
    if (this.mpRoomCodeDisplay) {
      this.mpRoomCodeDisplay.textContent = roomCode || '-----';
    }

    const teamSlots = {
      red: { slot: this.slotRed, nameEl: this.nameRed, defaultText: 'Player 1 (Host)' },
      green: { slot: this.slotGreen, nameEl: this.nameGreen, defaultText: 'Waiting for Player 2...' },
      yellow: { slot: this.slotYellow, nameEl: this.nameYellow, defaultText: 'Waiting for Player 3...' },
      blue: { slot: this.slotBlue, nameEl: this.nameBlue, defaultText: 'Waiting for Player 4...' }
    };

    for (const key in teamSlots) {
      const { slot, nameEl, defaultText } = teamSlots[key];
      const playerInfo = roster ? roster[key] : null;

      if (slot && nameEl) {
        if (playerInfo) {
          slot.classList.add('active');
          const isYou = key === myTeam;
          nameEl.textContent = `${playerInfo.name}${isYou ? ' (You)' : ''}`;
        } else {
          slot.classList.remove('active');
          nameEl.textContent = defaultText;
        }
      }
    }
  }

  updateMultiplayerStatus(message, type = 'info') {
    if (!this.mpStatusBanner) return;
    this.mpStatusBanner.textContent = `Status: ${message}`;
    this.mpStatusBanner.className = 'mp-status-info';
    if (type === 'error') this.mpStatusBanner.classList.add('error');
    if (type === 'warn') this.mpStatusBanner.classList.add('warn');
  }
}
