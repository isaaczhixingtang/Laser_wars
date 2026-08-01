export class TacticalMap {
  constructor(canvasElement, statusElement, unitSelectElement) {
    this.canvas = canvasElement;
    this.ctx = this.canvas.getContext('2d');
    this.statusEl = statusElement;
    this.unitSelectEl = unitSelectElement;

    this.arenaSize = 260; // 260m x 260m (-130 to 130)
    this.halfSize = 130;

    // Unit waypoints map: key = botId (or 'all' / 'player'), value = { x, z }
    this.waypoints = new Map();

    // Unit roles map: key = botId, value = role string ('RUSH', 'HOLD_LINE', 'FLANK', 'SNIPER', 'BODYGUARD')
    this.unitRoles = new Map();

    // Currently selected unit key
    this.selectedUnitId = 'all';

    // Combatant positions list (filled from game state or default initial spawns)
    this.units = [];

    this.initDefaultSpawns();
    this.setupEvents();
    this.render();
  }

  initDefaultSpawns() {
    this.units = [];

    const baseCenters = {
      red: { x: -90, z: 90 },
      yellow: { x: -90, z: -90 },
      green: { x: 90, z: -90 },
      blue: { x: 90, z: 90 }
    };

    // Red Player
    this.units.push({
      id: 'player',
      name: 'Player (Red Leader)',
      team: 'red',
      isPlayer: true,
      x: baseCenters.red.x,
      z: baseCenters.red.z
    });

    // 19 Red AI Allies
    for (let i = 1; i <= 19; i++) {
      const r = 3 + (i % 4) * 3.2;
      const a = (i / 19) * Math.PI * 2;
      this.units.push({
        id: `bot_red_${i}`,
        name: `Red_Unit_${i}`,
        team: 'red',
        isPlayer: false,
        x: baseCenters.red.x + Math.cos(a) * r,
        z: baseCenters.red.z + Math.sin(a) * r
      });
      // Diverse initial default roles per unit
      const roles = ['HOLD_LINE', 'FLANK', 'RUSH', 'SNIPER', 'BODYGUARD', 'SCOUT', 'DEFENDER'];
      this.unitRoles.set(`bot_red_${i}`, roles[(i - 1) % roles.length]);
    }

    // 20 Yellow Enemies
    for (let i = 1; i <= 20; i++) {
      const r = 3 + (i % 4) * 3.2;
      const a = (i / 20) * Math.PI * 2;
      this.units.push({
        id: `bot_yellow_${i}`,
        name: `Yellow_Unit_${i}`,
        team: 'yellow',
        isPlayer: false,
        x: baseCenters.yellow.x + Math.cos(a) * r,
        z: baseCenters.yellow.z + Math.sin(a) * r
      });
      const roles = ['HOLD_LINE', 'FLANK', 'RUSH', 'SNIPER', 'DEFENDER'];
      this.unitRoles.set(`bot_yellow_${i}`, roles[(i - 1) % roles.length]);
    }

    // 20 Green Enemies
    for (let i = 1; i <= 20; i++) {
      const r = 3 + (i % 4) * 3.2;
      const a = (i / 20) * Math.PI * 2;
      this.units.push({
        id: `bot_green_${i}`,
        name: `Green_Unit_${i}`,
        team: 'green',
        isPlayer: false,
        x: baseCenters.green.x + Math.cos(a) * r,
        z: baseCenters.green.z + Math.sin(a) * r
      });
      const roles = ['HOLD_LINE', 'FLANK', 'RUSH', 'SNIPER', 'DEFENDER'];
      this.unitRoles.set(`bot_green_${i}`, roles[(i - 1) % roles.length]);
    }

    // 20 Blue Enemies
    for (let i = 1; i <= 20; i++) {
      const r = 3 + (i % 4) * 3.2;
      const a = (i / 20) * Math.PI * 2;
      this.units.push({
        id: `bot_blue_${i}`,
        name: `Blue_Unit_${i}`,
        team: 'blue',
        isPlayer: false,
        x: baseCenters.blue.x + Math.cos(a) * r,
        z: baseCenters.blue.z + Math.sin(a) * r
      });
      const roles = ['HOLD_LINE', 'FLANK', 'RUSH', 'SNIPER', 'DEFENDER'];
      this.unitRoles.set(`bot_blue_${i}`, roles[(i - 1) % roles.length]);
    }
  }

  updateUnitPositions(allCombatants) {
    if (!allCombatants || allCombatants.length === 0) return;

    allCombatants.forEach(c => {
      if (!c) return;
      const id = c.isPlayer ? 'player' : c.id;
      const found = this.units.find(u => u.id === id);
      if (found && c.position) {
        found.x = c.position.x;
        found.z = c.position.z;
        found.isAlive = c.isAlive !== false;
      }
    });

    this.render();
  }

  worldToCanvas(x, z) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const px = ((x + this.halfSize) / this.arenaSize) * w;
    const py = ((z + this.halfSize) / this.arenaSize) * h;
    return { x: px, y: py };
  }

  canvasToWorld(px, py) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const x = (px / w) * this.arenaSize - this.halfSize;
    const z = (py / h) * this.arenaSize - this.halfSize;
    return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
  }

  setupEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const clickPx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
      const clickPy = (e.clientY - rect.top) * (this.canvas.height / rect.height);

      // Check if user clicked on any unit dot to select it
      const clickedUnit = this.units.find(u => {
        if (u.isAlive === false) return false;
        const pos = this.worldToCanvas(u.x, u.z);
        const dist = Math.hypot(pos.x - clickPx, pos.y - clickPy);
        return dist <= 12; // 12px click radius
      });

      if (clickedUnit) {
        if (clickedUnit.team !== 'red') {
          if (this.statusEl) {
            this.statusEl.textContent = `❌ You can only command Red Team allies! (${clickedUnit.name} is an enemy)`;
            this.statusEl.style.color = '#ff2a55';
          }
          return;
        }
        this.selectedUnitId = clickedUnit.id;
        if (this.unitSelectEl) {
          this.unitSelectEl.value = clickedUnit.id;
        }
        this.updateStatusText();
        this.render();
        if (this.onSelectUnitCallback) this.onSelectUnitCallback(clickedUnit.id);
        return;
      }

      // Otherwise, set target spot for currently selected unit or group
      const targetPos = this.canvasToWorld(clickPx, clickPy);

      if (this.selectedUnitId === 'all' || this.selectedUnitId === 'all_red') {
        for (let i = 1; i <= 19; i++) {
          this.waypoints.set(`bot_red_${i}`, { x: targetPos.x, z: targetPos.z });
        }
      } else {
        const unit = this.units.find(u => u.id === this.selectedUnitId);
        if (unit && unit.team === 'red') {
          this.waypoints.set(this.selectedUnitId, { x: targetPos.x, z: targetPos.z });
        }
      }

      this.updateStatusText();
      this.render();
      if (this.onWaypointsChangedCallback) this.onWaypointsChangedCallback();
    });

    if (this.unitSelectEl) {
      this.unitSelectEl.addEventListener('change', (e) => {
        const selected = this.units.find(u => u.id === e.target.value);
        if (selected && selected.team !== 'red') {
          if (this.statusEl) {
            this.statusEl.textContent = `❌ You can only command Red Team allies! (${selected.name} is an enemy)`;
            this.statusEl.style.color = '#ff2a55';
          }
          this.unitSelectEl.value = 'all';
          this.selectedUnitId = 'all';
        } else {
          this.selectedUnitId = e.target.value;
        }
        this.updateStatusText();
        this.render();
      });
    }
  }

  setWaypointForUnit(unitId, x, z) {
    if (unitId === 'all' || unitId === 'all_red') {
      for (let i = 1; i <= 19; i++) {
        this.waypoints.set(`bot_red_${i}`, { x, z });
      }
    } else {
      const unit = this.units.find(u => u.id === unitId);
      if (unit && unit.team === 'red') {
        this.waypoints.set(unitId, { x, z });
      }
    }
    this.updateStatusText();
    this.render();
  }

  clearWaypointForUnit(unitId) {
    if (unitId === 'all' || unitId === 'all_red') {
      for (let i = 1; i <= 19; i++) {
        this.waypoints.delete(`bot_red_${i}`);
      }
    } else {
      const unit = this.units.find(u => u.id === unitId);
      if (unit && unit.team === 'red') {
        this.waypoints.delete(unitId);
      }
    }
    this.updateStatusText();
    this.render();
  }

  setRoleForUnit(unitId, role) {
    if (unitId === 'all' || unitId === 'all_red') {
      for (let i = 1; i <= 19; i++) {
        this.unitRoles.set(`bot_red_${i}`, role);
      }
    } else {
      const unit = this.units.find(u => u.id === unitId);
      if (unit && unit.team === 'red') {
        this.unitRoles.set(unitId, role);
      }
    }
    this.updateStatusText();
    this.render();
  }

  getUnitRoles() {
    return new Map(this.unitRoles);
  }

  getUnitRole(unitId) {
    return this.unitRoles.get(unitId) || 'RUSH';
  }

  clearAllWaypoints() {
    this.waypoints.clear();
    this.updateStatusText();
    this.render();
  }

  updateStatusText() {
    if (!this.statusEl) return;

    if (this.selectedUnitId === 'all' || this.selectedUnitId === 'all_red') {
      const role = this.getUnitRole('bot_red_1');
      this.statusEl.textContent = `⚡ Selected: ALL RED ALLIES (Role: ${role}, Click map to set target spot)`;
      this.statusEl.style.color = '#00f0ff';
    } else {
      const unit = this.units.find(u => u.id === this.selectedUnitId);
      if (unit && unit.team !== 'red') {
        this.selectedUnitId = 'all';
        if (this.unitSelectEl) this.unitSelectEl.value = 'all';
        this.updateStatusText();
        return;
      }
      const name = unit ? unit.name : this.selectedUnitId;
      const role = this.getUnitRole(this.selectedUnitId);
      const wp = this.waypoints.get(this.selectedUnitId);
      if (wp) {
        this.statusEl.textContent = `🎯 ${name} [Role: ${role}] -> Waypoint (X: ${wp.x}m, Z: ${wp.z}m)`;
        this.statusEl.style.color = '#00ffaa';
      } else {
        this.statusEl.textContent = `⚡ Selected: ${name} [Role: ${role}] (Click map spot to assign movement)`;
        this.statusEl.style.color = '#00f0ff';
      }
    }
  }

  render() {
    if (!this.ctx || !this.canvas) return;

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 1. Background Floor & Grid
    ctx.fillStyle = '#0a1426';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines (20m grid step)
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let pos = -120; pos <= 120; pos += 20) {
      const p = this.worldToCanvas(pos, pos);
      ctx.beginPath(); ctx.moveTo(p.x, 0); ctx.lineTo(p.x, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p.y); ctx.lineTo(w, p.y); ctx.stroke();
    }

    // Outer Boundary Wall
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    // 2. Render Team Bases (Pads & Light rings)
    const bases = [
      { team: 'red', color: '#ff2a55', x: -90, z: 90, label: 'RED BASE' },
      { team: 'yellow', color: '#ffcc00', x: -90, z: -90, label: 'YELLOW BASE' },
      { team: 'green', color: '#00ff66', x: 90, z: -90, label: 'GREEN BASE' },
      { team: 'blue', color: '#0099ff', x: 90, z: 90, label: 'BLUE BASE' }
    ];

    bases.forEach(b => {
      const p = this.worldToCanvas(b.x, b.z);
      const rad = (15 / this.arenaSize) * w;

      ctx.fillStyle = b.color + '22';
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = b.color + '88';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = b.color;
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, p.x, p.y + (b.z > 0 ? rad + 12 : -rad - 4));
    });

    // 3. Central Multi-Tier Tower
    const towerBase = this.worldToCanvas(-18, -18);
    const towerSize = (36 / this.arenaSize) * w;
    ctx.fillStyle = 'rgba(40, 56, 84, 0.7)';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 1.5;
    ctx.fillRect(towerBase.x, towerBase.y, towerSize, towerSize);
    ctx.strokeRect(towerBase.x, towerBase.y, towerSize, towerSize);

    const upperBase = this.worldToCanvas(-10, -10);
    const upperSize = (20 / this.arenaSize) * w;
    ctx.fillStyle = 'rgba(60, 80, 115, 0.9)';
    ctx.fillRect(upperBase.x, upperBase.y, upperSize, upperSize);
    ctx.strokeRect(upperBase.x, upperBase.y, upperSize, upperSize);

    const center = this.worldToCanvas(0, 0);
    ctx.fillStyle = '#00ffff';
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(center.x, center.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#00ffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SNIPER TOWER', center.x, center.y - 12);

    // 4. Tactical Cover Obstacles
    const obstacles = [
      { x: 0, z: -50, w: 28, d: 2 },
      { x: -40, z: -50, w: 2, d: 28 },
      { x: 40, z: -50, w: 2, d: 28 },
      { x: 0, z: -80, w: 32, d: 2 },
      { x: 0, z: 50, w: 28, d: 2 },
      { x: -40, z: 50, w: 2, d: 28 },
      { x: 40, z: 50, w: 2, d: 28 },
      { x: 0, z: 80, w: 32, d: 2 },
      { x: -50, z: 0, w: 2, d: 28 },
      { x: -70, z: 30, w: 24, d: 2 },
      { x: -70, z: -30, w: 24, d: 2 },
      { x: -80, z: 0, w: 2, d: 32 },
      { x: 50, z: 0, w: 2, d: 28 },
      { x: 70, z: 30, w: 24, d: 2 },
      { x: 70, z: -30, w: 24, d: 2 },
      { x: 80, z: 0, w: 2, d: 32 }
    ];

    ctx.fillStyle = '#25354c';
    ctx.strokeStyle = '#3a5578';
    ctx.lineWidth = 1;
    obstacles.forEach(obs => {
      const topPx = this.worldToCanvas(obs.x - obs.w / 2, obs.z - obs.d / 2);
      const widthPx = (obs.w / this.arenaSize) * w;
      const heightPx = (obs.d / this.arenaSize) * h;
      ctx.fillRect(topPx.x, topPx.y, widthPx, heightPx);
      ctx.strokeRect(topPx.x, topPx.y, widthPx, heightPx);
    });

    // 5. Draw Waypoints & Dotted Lines
    this.waypoints.forEach((wp, unitId) => {
      const unit = this.units.find(u => u.id === unitId);
      if (!unit) return;

      const unitPx = this.worldToCanvas(unit.x, unit.z);
      const wpPx = this.worldToCanvas(wp.x, wp.z);

      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#00ffaa';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(unitPx.x, unitPx.y);
      ctx.lineTo(wpPx.x, wpPx.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#00ffaa';
      ctx.shadowColor = '#00ffaa';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(wpPx.x, wpPx.y, 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(wpPx.x - 9, wpPx.y); ctx.lineTo(wpPx.x + 9, wpPx.y);
      ctx.moveTo(wpPx.x, wpPx.y - 9); ctx.lineTo(wpPx.x, wpPx.y + 9);
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#00ffaa';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(unit.name.replace('bot_', '').replace('_Unit_', '_'), wpPx.x, wpPx.y - 10);
    });

    // 6. Draw Combatant Unit Dots & Role Badges
    const teamHex = {
      red: '#ff2a55',
      yellow: '#ffcc00',
      green: '#00ff66',
      blue: '#0099ff'
    };

    const roleBadges = {
      HOLD_LINE: '🛡️',
      FLANK: '🏃',
      RUSH: '🔥',
      SNIPER: '🎯',
      BODYGUARD: '👑',
      SCOUT: '🏹',
      DEFENDER: '🛡️'
    };

    this.units.forEach(u => {
      if (u.isAlive === false) return;

      const p = this.worldToCanvas(u.x, u.z);
      const isSelected = (this.selectedUnitId === 'all' && u.team === 'red') ||
                         (this.selectedUnitId === `all_${u.team}`) ||
                         this.selectedUnitId === u.id;

      if (isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.shadowColor = '#00ffaa';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      ctx.fillStyle = teamHex[u.team] || '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, u.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      if (u.team === 'red') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Draw small role badge icon next to unit
      const role = this.unitRoles.get(u.id);
      if (role && roleBadges[role]) {
        ctx.font = '8px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(roleBadges[role], p.x + 5, p.y - 4);
      }
    });

    // 7. Legend Overlay
    ctx.fillStyle = 'rgba(10, 20, 38, 0.85)';
    ctx.fillRect(8, 8, 200, 48);
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
    ctx.strokeRect(8, 8, 200, 48);

    ctx.font = '9px sans-serif';
    ctx.textAlign = 'left';

    ctx.fillStyle = '#ff2a55'; ctx.fillRect(14, 14, 8, 8);
    ctx.fillStyle = '#ffffff'; ctx.fillText('Red (20)', 26, 22);

    ctx.fillStyle = '#ffcc00'; ctx.fillRect(104, 14, 8, 8);
    ctx.fillStyle = '#ffffff'; ctx.fillText('Yellow (20)', 116, 22);

    ctx.fillStyle = '#00ff66'; ctx.fillRect(14, 30, 8, 8);
    ctx.fillStyle = '#ffffff'; ctx.fillText('Green (20)', 26, 38);

    ctx.fillStyle = '#0099ff'; ctx.fillRect(104, 30, 8, 8);
    ctx.fillStyle = '#ffffff'; ctx.fillText('Blue (20)', 116, 38);
  }

  getWaypoints() {
    return new Map(this.waypoints);
  }
}
