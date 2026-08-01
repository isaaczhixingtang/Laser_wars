import { Peer } from 'peerjs';

export class NetworkManager {
  constructor(callbacks = {}) {
    this.callbacks = {
      onRosterChange: callbacks.onRosterChange || (() => {}),
      onStatusMessage: callbacks.onStatusMessage || (() => {}),
      onPlayerState: callbacks.onPlayerState || (() => {}),
      onPlayerShoot: callbacks.onPlayerShoot || (() => {}),
      onPlayerHit: callbacks.onPlayerHit || (() => {}),
      onPlayerJoined: callbacks.onPlayerJoined || (() => {}),
      onPlayerLeft: callbacks.onPlayerLeft || (() => {})
    };

    this.roomCode = this.generateCode();
    this.isHost = true;
    this.myTeam = 'red';
    this.myId = 'player_' + Math.random().toString(36).substr(2, 6);

    this.peer = null;
    this.connections = new Map(); // peerId -> DataConnection
    this.broadcastChannel = null;

    this.roster = {
      red: { id: this.myId, name: 'Player 1 (Host)', isHost: true },
      green: null,
      yellow: null,
      blue: null
    };

    // Auto-init as Host of own 5-digit room code on startup
    this.initHost(this.roomCode);
  }

  generateCode() {
    return Math.floor(10000 + Math.random() * 90000).toString();
  }

  initHost(code) {
    this.roomCode = code;
    this.isHost = true;
    this.myTeam = 'red';

    this.roster = {
      red: { id: this.myId, name: 'Player 1 (Host)', isHost: true },
      green: null,
      yellow: null,
      blue: null
    };

    this.setupBroadcastChannel();
    this.setupPeerJSHost();
    this.callbacks.onRosterChange(this.roster, this.myTeam, this.roomCode);
    this.callbacks.onStatusMessage(`Hosting Lobby ${this.roomCode} (You are RED TEAM). Share code for others to join!`, 'info');
  }

  setupBroadcastChannel() {
    if (this.broadcastChannel) {
      try { this.broadcastChannel.close(); } catch (e) {}
    }

    try {
      this.broadcastChannel = new BroadcastChannel(`laserwars_code_${this.roomCode}`);
      this.broadcastChannel.onmessage = (event) => {
        this.handleIncomingData(event.data, 'broadcast');
      };
    } catch (e) {
      console.warn('BroadcastChannel not available:', e);
    }
  }

  setupPeerJSHost() {
    if (this.peer) {
      try { this.peer.destroy(); } catch (e) {}
    }

    const hostPeerId = `laserwars-room-${this.roomCode}`;
    try {
      this.peer = new Peer(hostPeerId, {
        debug: 0
      });

      this.peer.on('open', (id) => {
        console.log('PeerJS Host opened:', id);
      });

      this.peer.on('connection', (conn) => {
        conn.on('open', () => {
          this.connections.set(conn.peer, conn);
        });

        conn.on('data', (data) => {
          this.handleIncomingData(data, conn.peer);
        });

        conn.on('close', () => {
          this.handlePeerDisconnect(conn.peer);
        });
      });

      this.peer.on('error', (err) => {
        console.warn('PeerJS Host Error:', err);
      });
    } catch (e) {
      console.warn('Failed to init PeerJS Host:', e);
    }
  }

  joinRoom(targetCode) {
    const code = targetCode ? targetCode.trim() : '';
    if (code.length !== 5 || isNaN(code)) {
      this.callbacks.onStatusMessage('Error: Room code must be a 5-digit number (e.g. 57829)!', 'error');
      return;
    }

    if (code === this.roomCode && this.isHost) {
      this.callbacks.onStatusMessage(`You are already hosting Room ${code}!`, 'warn');
      return;
    }

    this.roomCode = code;
    this.isHost = false;

    this.callbacks.onStatusMessage(`Attempting to join Lobby ${code}...`, 'info');

    this.setupBroadcastChannel();

    // Send Join Request via BroadcastChannel first
    this.sendRaw({
      type: 'JOIN_REQUEST',
      senderId: this.myId,
      code: code
    });

    // Also attempt PeerJS connection to host
    if (this.peer) {
      try { this.peer.destroy(); } catch(e) {}
    }

    try {
      this.peer = new Peer(undefined, { debug: 0 });
      this.peer.on('open', () => {
        const hostPeerId = `laserwars-room-${code}`;
        const conn = this.peer.connect(hostPeerId);

        conn.on('open', () => {
          this.connections.set(hostPeerId, conn);
          conn.send({
            type: 'JOIN_REQUEST',
            senderId: this.myId,
            code: code
          });
        });

        conn.on('data', (data) => {
          this.handleIncomingData(data, hostPeerId);
        });

        conn.on('error', (err) => {
          console.warn('PeerJS Join Connection Error:', err);
        });
      });

      this.peer.on('error', (err) => {
        console.warn('PeerJS Client Error:', err);
      });
    } catch (e) {
      console.warn('PeerJS join error:', e);
    }

    // Timeout check if host does not respond
    setTimeout(() => {
      if (!this.myTeam || this.myTeam === 'red' && !this.isHost) {
        this.callbacks.onStatusMessage(`Connecting to room ${code}... (Make sure host has room open)`, 'info');
      }
    }, 2500);
  }

  handleIncomingData(data, sourceId) {
    if (!data || !data.type) return;

    switch (data.type) {
      case 'JOIN_REQUEST':
        if (this.isHost && data.code === this.roomCode) {
          this.handleJoinRequest(data, sourceId);
        }
        break;

      case 'JOIN_RESPONSE':
        if (data.targetId === this.myId) {
          if (data.success) {
            this.myTeam = data.assignedTeam;
            this.roster = data.roster;
            this.callbacks.onRosterChange(this.roster, this.myTeam, this.roomCode);
            const teamName = this.myTeam.toUpperCase();
            this.callbacks.onStatusMessage(`Successfully joined Lobby ${this.roomCode}! You are on ${teamName} TEAM 💚💛💙`, 'success');
            this.callbacks.onPlayerJoined(data.assignedTeam);
          } else {
            this.callbacks.onStatusMessage(`Failed to join: ${data.message || 'Lobby full'}`, 'error');
          }
        }
        break;

      case 'ROSTER_UPDATE':
        this.roster = data.roster;
        this.callbacks.onRosterChange(this.roster, this.myTeam, this.roomCode);
        break;

      case 'PLAYER_STATE':
        if (data.senderId !== this.myId) {
          this.callbacks.onPlayerState(data);
        }
        break;

      case 'PLAYER_SHOOT':
        if (data.senderId !== this.myId) {
          this.callbacks.onPlayerShoot(data);
        }
        break;

      case 'PLAYER_HIT':
        this.callbacks.onPlayerHit(data);
        break;
    }
  }

  handleJoinRequest(data, sourceId) {
    const senderId = data.senderId;

    // Check existing team assignment for this sender
    let assignedTeam = null;
    for (const t of ['green', 'yellow', 'blue']) {
      if (this.roster[t] && this.roster[t].id === senderId) {
        assignedTeam = t;
        break;
      }
    }

    // Otherwise assign next available team: Green (2nd), Yellow (3rd), Blue (4th)
    if (!assignedTeam) {
      if (!this.roster.green) {
        assignedTeam = 'green';
      } else if (!this.roster.yellow) {
        assignedTeam = 'yellow';
      } else if (!this.roster.blue) {
        assignedTeam = 'blue';
      }
    }

    if (!assignedTeam) {
      // Room full
      this.sendRaw({
        type: 'JOIN_RESPONSE',
        targetId: senderId,
        success: false,
        message: 'Lobby is full (4/4 players connected)'
      });
      return;
    }

    const playerNumber = assignedTeam === 'green' ? 2 : (assignedTeam === 'yellow' ? 3 : 4);

    this.roster[assignedTeam] = {
      id: senderId,
      name: `Player ${playerNumber} (${assignedTeam.toUpperCase()})`,
      isHost: false
    };

    // Respond to joined player
    this.sendRaw({
      type: 'JOIN_RESPONSE',
      targetId: senderId,
      success: true,
      assignedTeam: assignedTeam,
      roster: this.roster
    });

    // Broadcast updated roster to all players
    this.broadcastRoster();
    this.callbacks.onPlayerJoined(assignedTeam);
    this.callbacks.onStatusMessage(`Player ${playerNumber} joined on ${assignedTeam.toUpperCase()} TEAM!`, 'success');
  }

  handlePeerDisconnect(peerId) {
    for (const team of ['green', 'yellow', 'blue']) {
      if (this.roster[team] && this.roster[team].id === peerId) {
        this.roster[team] = null;
        this.callbacks.onPlayerLeft(team);
        this.broadcastRoster();
        this.callbacks.onStatusMessage(`Player on ${team.toUpperCase()} TEAM disconnected.`, 'warn');
        break;
      }
    }
  }

  broadcastRoster() {
    this.sendRaw({
      type: 'ROSTER_UPDATE',
      roster: this.roster
    });
    this.callbacks.onRosterChange(this.roster, this.myTeam, this.roomCode);
  }

  sendRaw(data) {
    // Send over BroadcastChannel
    if (this.broadcastChannel) {
      try { this.broadcastChannel.postMessage(data); } catch (e) {}
    }

    // Send over PeerJS connections
    this.connections.forEach((conn) => {
      if (conn && conn.open) {
        try { conn.send(data); } catch (e) {}
      }
    });
  }

  sendPlayerState(pos, yaw, pitch, weapon, isCrouching, hp) {
    this.sendRaw({
      type: 'PLAYER_STATE',
      senderId: this.myId,
      team: this.myTeam,
      pos: { x: pos.x, y: pos.y, z: pos.z },
      yaw: yaw,
      pitch: pitch,
      weapon: weapon,
      isCrouching: isCrouching,
      hp: hp
    });
  }

  sendShoot(origin, direction, weaponId) {
    this.sendRaw({
      type: 'PLAYER_SHOOT',
      senderId: this.myId,
      team: this.myTeam,
      origin: { x: origin.x, y: origin.y, z: origin.z },
      direction: { x: direction.x, y: direction.y, z: direction.z },
      weaponId: weaponId
    });
  }

  sendHit(shooterTeam, targetId, damage) {
    this.sendRaw({
      type: 'PLAYER_HIT',
      senderId: this.myId,
      shooterTeam: shooterTeam,
      targetId: targetId,
      damage: damage
    });
  }
}
