import * as THREE from 'three';
import { TEAM_COLORS } from './CharacterMesh.js';

// Pre-allocated reusable math objects for collision checks
const _testBox = new THREE.Box3();

export class Arena {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // Array of THREE.Box3 bounding boxes for physics/raycasts
    this.spawnPoints = {
      red: [],
      yellow: [],
      green: [],
      blue: []
    };
    this.coverPoints = []; // Array of Vector3 positions for AI bot tactics
    this.clouds = []; // Volumetric sky clouds

    this.initArena();
  }

  addStaticMesh(mesh) {
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.scene.add(mesh);
    return mesh;
  }

  initArena() {
    // 1. Enlarged Bright Arena Floor (260m x 260m)
    const floorGeo = new THREE.PlaneGeometry(260, 260);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1e2d42,
      roughness: 0.3,
      metalness: 0.5
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.addStaticMesh(floor);

    // Glowing Neon Grid Overlay (260m)
    const grid = new THREE.GridHelper(260, 130, 0x00f0ff, 0x3a5578);
    grid.position.y = 0.02;
    this.addStaticMesh(grid);

    // Outer Perimeter Boundary Box (-130 to 130)
    this.createOuterWalls();

    // 2. 4 Team Base Corners & Spawn Locations (Spread out to ±90)
    this.createTeamBases();

    // 3. Central Multi-Tier Sniper Tower
    this.createCentralTower();

    // 4. Tactical Cover Blocks, Pillars & Energy Barriers
    this.createTacticalCovers();

    // 5. Bright Sky Clouds
    this.createClouds();

    // 6. Arena Lighting
    this.initLighting();

    // 7. Spatial Grid Partitioning for Fast Collisions
    this.buildSpatialGrid();
  }

  buildSpatialGrid() {
    this.gridCellSize = 20;
    this.gridBounds = 280;
    this.colliderMap = new Map();

    for (let i = 0; i < this.colliders.length; i++) {
      const box = this.colliders[i];
      const minCx = Math.floor((box.min.x + this.gridBounds / 2) / this.gridCellSize);
      const maxCx = Math.floor((box.max.x + this.gridBounds / 2) / this.gridCellSize);
      const minCz = Math.floor((box.min.z + this.gridBounds / 2) / this.gridCellSize);
      const maxCz = Math.floor((box.max.z + this.gridBounds / 2) / this.gridCellSize);

      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = (cx + 1000) * 2000 + (cz + 1000);
          if (!this.colliderMap.has(key)) {
            this.colliderMap.set(key, []);
          }
          this.colliderMap.get(key).push(box);
        }
      }
    }
  }

  createOuterWalls() {
    const wallHeight = 14;
    const wallThickness = 3;
    const size = 260;

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x142036,
      roughness: 0.3,
      metalness: 0.7
    });

    const capMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff
    });

    const positions = [
      { x: 0, z: -size/2, w: size, d: wallThickness }, // North
      { x: 0, z: size/2, w: size, d: wallThickness },  // South
      { x: -size/2, z: 0, w: wallThickness, d: size }, // West
      { x: size/2, z: 0, w: wallThickness, d: size }   // East
    ];

    positions.forEach(pos => {
      const geo = new THREE.BoxGeometry(pos.w, wallHeight, pos.d);
      const mesh = new THREE.Mesh(geo, wallMat);
      mesh.position.set(pos.x, wallHeight / 2, pos.z);
      this.addStaticMesh(mesh);

      // Glowing top cap
      const capGeo = new THREE.BoxGeometry(pos.w, 0.5, pos.d);
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.set(pos.x, wallHeight + 0.25, pos.z);
      this.addStaticMesh(capMesh);

      // Add collider
      const box = new THREE.Box3().setFromObject(mesh);
      this.colliders.push(box);
    });
  }

  createTeamBases() {
    const baseConfigs = [
      { team: 'red', color: TEAM_COLORS.red, center: new THREE.Vector3(-90, 0, 90) },
      { team: 'yellow', color: TEAM_COLORS.yellow, center: new THREE.Vector3(-90, 0, -90) },
      { team: 'green', color: TEAM_COLORS.green, center: new THREE.Vector3(90, 0, -90) },
      { team: 'blue', color: TEAM_COLORS.blue, center: new THREE.Vector3(90, 0, 90) }
    ];

    baseConfigs.forEach(base => {
      // Base Floor Pad
      const padGeo = new THREE.CylinderGeometry(15, 15, 0.2, 24);
      const padMat = new THREE.MeshStandardMaterial({
        color: base.color,
        roughness: 0.2,
        metalness: 0.6
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(base.center.x, 0.1, base.center.z);
      this.addStaticMesh(pad);

      // Single consolidated central base PointLight per team
      const baseLight = new THREE.PointLight(base.color, 3.0, 40);
      baseLight.position.set(base.center.x, 8.3, base.center.z);
      this.scene.add(baseLight);

      // Base Pillar Lights (Visual spheres & pillars)
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const px = base.center.x + Math.cos(angle) * 12;
        const pz = base.center.z + Math.sin(angle) * 12;

        const pillarGeo = new THREE.CylinderGeometry(0.5, 0.5, 8, 12);
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0x223048 });
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(px, 4, pz);
        this.addStaticMesh(pillar);

        const capGeo = new THREE.SphereGeometry(0.7, 16, 16);
        const capMat = new THREE.MeshBasicMaterial({ color: base.color });
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(px, 8.3, pz);
        this.addStaticMesh(cap);
      }

      // Generate 20 Spawn Points around base pad
      for (let i = 0; i < 20; i++) {
        const r = 3 + (i % 4) * 3.2;
        const a = (i / 20) * Math.PI * 2;
        const spawnX = base.center.x + Math.cos(a) * r;
        const spawnZ = base.center.z + Math.sin(a) * r;
        this.spawnPoints[base.team].push(new THREE.Vector3(spawnX, 0, spawnZ));
      }
    });
  }

  createCentralTower() {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x283854,
      roughness: 0.3,
      metalness: 0.7
    });

    // Lower Level Center Platform (36m x 36m, height 3.5m)
    const platGeo = new THREE.BoxGeometry(36, 3.5, 36);
    const platMesh = new THREE.Mesh(platGeo, wallMat);
    platMesh.position.set(0, 1.75, 0);
    this.addStaticMesh(platMesh);
    this.colliders.push(new THREE.Box3().setFromObject(platMesh));

    // Upper Level Sniper Tower Platform (20m x 20m, height 8m)
    const upperGeo = new THREE.BoxGeometry(20, 0.8, 20);
    const upperMesh = new THREE.Mesh(upperGeo, wallMat);
    upperMesh.position.set(0, 8.4, 0);
    this.addStaticMesh(upperMesh);
    this.colliders.push(new THREE.Box3().setFromObject(upperMesh));

    // Tower Pillars (4 corners supporting upper platform)
    [-8, 8].forEach(x => {
      [-8, 8].forEach(z => {
        const pillarGeo = new THREE.BoxGeometry(1.6, 8, 1.6);
        const pillar = new THREE.Mesh(pillarGeo, wallMat);
        pillar.position.set(x, 4, z);
        this.addStaticMesh(pillar);
        this.colliders.push(new THREE.Box3().setFromObject(pillar));
      });
    });

    // Sniper Vantage Point Railings / Covers on upper tower
    const railPositions = [
      { x: 0, z: -9.5, w: 18, h: 1.4, d: 0.5 },
      { x: 0, z: 9.5, w: 18, h: 1.4, d: 0.5 },
      { x: -9.5, z: 0, w: 0.5, h: 1.4, d: 18 },
      { x: 9.5, z: 0, w: 0.5, h: 1.4, d: 18 }
    ];

    railPositions.forEach(p => {
      const railGeo = new THREE.BoxGeometry(p.w, p.h, p.d);
      const rail = new THREE.Mesh(railGeo, wallMat);
      rail.position.set(p.x, 9.5, p.z);
      this.addStaticMesh(rail);
      this.colliders.push(new THREE.Box3().setFromObject(rail));

      // Add cover points for AI snipers
      this.coverPoints.push(new THREE.Vector3(p.x * 0.8, 8.8, p.z * 0.8));
    });

    // Central Energy Beacon (Glowing Core)
    const beaconGeo = new THREE.CylinderGeometry(2, 2, 16, 24);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.8
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 8, 0);
    this.addStaticMesh(beacon);

    const beaconLight = new THREE.PointLight(0x00ffff, 4, 50);
    beaconLight.position.set(0, 9, 0);
    this.scene.add(beaconLight);
  }

  createTacticalCovers() {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x25354c,
      roughness: 0.4,
      metalness: 0.5
    });

    const energyMat = new THREE.MeshBasicMaterial({
      color: 0x00ffaa,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide
    });

    // Create extensive maze of tactical barrier walls across four quadrants (260m layout)
    const obstacles = [
      // Quadrant N (-Z)
      { x: 0, z: -50, w: 28, h: 4, d: 2 },
      { x: -40, z: -50, w: 2, h: 4, d: 28 },
      { x: 40, z: -50, w: 2, h: 4, d: 28 },
      { x: 0, z: -80, w: 32, h: 4, d: 2 },

      // Quadrant S (+Z)
      { x: 0, z: 50, w: 28, h: 4, d: 2 },
      { x: -40, z: 50, w: 2, h: 4, d: 28 },
      { x: 40, z: 50, w: 2, h: 4, d: 28 },
      { x: 0, z: 80, w: 32, h: 4, d: 2 },

      // Quadrant W (-X)
      { x: -50, z: 0, w: 2, h: 4, d: 28 },
      { x: -70, z: 30, w: 24, h: 4, d: 2 },
      { x: -70, z: -30, w: 24, h: 4, d: 2 },
      { x: -80, z: 0, w: 2, h: 4, d: 32 },

      // Quadrant E (+X)
      { x: 50, z: 0, w: 2, h: 4, d: 28 },
      { x: 70, z: 30, w: 24, h: 4, d: 2 },
      { x: 70, z: -30, w: 24, h: 4, d: 2 },
      { x: 80, z: 0, w: 2, h: 4, d: 32 },

      // Diagonal Sniper & Cover Blocks
      { x: -35, z: -35, w: 6, h: 3, d: 6 },
      { x: 35, z: -35, w: 6, h: 3, d: 6 },
      { x: -35, z: 35, w: 6, h: 3, d: 6 },
      { x: 35, z: 35, w: 6, h: 3, d: 6 },

      { x: -60, z: -60, w: 8, h: 3.5, d: 8 },
      { x: 60, z: -60, w: 8, h: 3.5, d: 8 },
      { x: -60, z: 60, w: 8, h: 3.5, d: 8 },
      { x: 60, z: 60, w: 8, h: 3.5, d: 8 }
    ];

    obstacles.forEach(obs => {
      const geo = new THREE.BoxGeometry(obs.w, obs.h, obs.d);
      const mesh = new THREE.Mesh(geo, wallMat);
      mesh.position.set(obs.x, obs.h / 2, obs.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.addStaticMesh(mesh);

      const box = new THREE.Box3().setFromObject(mesh);
      this.colliders.push(box);

      // Register cover positions behind obstacles for AI bots
      this.coverPoints.push(new THREE.Vector3(obs.x + obs.w/2 + 2, 0, obs.z));
      this.coverPoints.push(new THREE.Vector3(obs.x - obs.w/2 - 2, 0, obs.z));
      this.coverPoints.push(new THREE.Vector3(obs.x, 0, obs.z + obs.d/2 + 2));
      this.coverPoints.push(new THREE.Vector3(obs.x, 0, obs.z - obs.d/2 - 2));
    });

    // Translucent Energy Barrier Panels
    const energyWalls = [
      { x: -25, z: 0, w: 16, h: 5 },
      { x: 25, z: 0, w: 16, h: 5 },
      { x: 0, z: -25, w: 16, h: 5, rotY: Math.PI / 2 },
      { x: 0, z: 25, w: 16, h: 5, rotY: Math.PI / 2 },

      { x: -60, z: 0, w: 16, h: 5, rotY: Math.PI / 2 },
      { x: 60, z: 0, w: 16, h: 5, rotY: Math.PI / 2 },
      { x: 0, z: -60, w: 16, h: 5 },
      { x: 0, z: 60, w: 16, h: 5 }
    ];

    energyWalls.forEach(ew => {
      const geo = new THREE.PlaneGeometry(ew.w, ew.h);
      const mesh = new THREE.Mesh(geo, energyMat);
      mesh.position.set(ew.x, ew.h / 2, ew.z);
      if (ew.rotY) mesh.rotation.y = ew.rotY;
      this.addStaticMesh(mesh);

      const box = new THREE.Box3().setFromObject(mesh);
      box.expandByScalar(0.3);
      this.colliders.push(box);
    });
  }

  createClouds() {
    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.1,
      transparent: true,
      opacity: 0.85
    });

    // Generate 35 fluffy procedural clouds in sky with merged geometries per cloud
    for (let c = 0; c < 35; c++) {
      const cx = (Math.random() - 0.5) * 320;
      const cy = 35 + Math.random() * 20;
      const cz = (Math.random() - 0.5) * 320;

      const puffCount = 5 + Math.floor(Math.random() * 6);
      const puffGeos = [];

      for (let p = 0; p < puffCount; p++) {
        const radius = 6 + Math.random() * 8;
        const puffGeo = new THREE.SphereGeometry(radius, 8, 8);
        puffGeo.translate(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 14
        );
        puffGeos.push(puffGeo);
      }

      // Merge puff geometries into a single cloud geometry
      const mergedGeo = this.mergeCloudGeometries(puffGeos);
      const cloudMesh = new THREE.Mesh(mergedGeo, cloudMat);
      cloudMesh.position.set(cx, cy, cz);

      this.clouds.push({
        mesh: cloudMesh,
        speed: 0.8 + Math.random() * 1.5
      });
      cloudGroup.add(cloudMesh);
    }

    this.scene.add(cloudGroup);
  }

  mergeCloudGeometries(geometries) {
    let totalPositions = 0;
    let totalIndices = 0;

    for (let i = 0; i < geometries.length; i++) {
      const g = geometries[i];
      totalPositions += g.attributes.position.array.length;
      if (g.index) totalIndices += g.index.array.length;
    }

    const mergedPositions = new Float32Array(totalPositions);
    const mergedNormals = new Float32Array(totalPositions);
    const mergedIndices = totalIndices > 0 ? new Uint32Array(totalIndices) : null;

    let posOffset = 0;
    let indexOffset = 0;
    let vertexOffset = 0;

    for (let i = 0; i < geometries.length; i++) {
      const g = geometries[i];
      const pos = g.attributes.position.array;
      const norm = g.attributes.normal ? g.attributes.normal.array : null;

      mergedPositions.set(pos, posOffset);
      if (norm) mergedNormals.set(norm, posOffset);

      if (g.index) {
        const idx = g.index.array;
        for (let j = 0; j < idx.length; j++) {
          mergedIndices[indexOffset + j] = idx[j] + vertexOffset;
        }
        indexOffset += idx.length;
      }

      vertexOffset += pos.length / 3;
      posOffset += pos.length;
      g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(mergedPositions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(mergedNormals, 3));
    if (mergedIndices) merged.setIndex(new THREE.BufferAttribute(mergedIndices, 1));

    return merged;
  }

  initLighting() {
    // Brighter Sky Environment & Ambient Light
    this.scene.background = new THREE.Color(0x87ceeb); // Sky blue background

    const ambient = new THREE.AmbientLight(0xffffff, 2.8); // High brightness ambient light
    this.scene.add(ambient);

    // Main Directional Sun Light
    const sun = new THREE.DirectionalLight(0xfffaee, 2.5); // Bright warm sun
    sun.position.set(80, 160, 80);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 300;
    const d = 110;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    // Light atmospheric fog
    this.scene.fog = new THREE.FogExp2(0xb0e2ff, 0.002);
  }

  updateClouds(delta) {
    this.clouds.forEach(c => {
      c.mesh.position.x += c.speed * delta;
      if (c.mesh.position.x > 180) {
        c.mesh.position.x = -180;
      }
    });
  }

  // Check if position collides with any arena obstacle box (spatial grid accelerated)
  checkCollision(position, radius = 0.5) {
    _testBox.min.set(position.x - radius, position.y, position.z - radius);
    _testBox.max.set(position.x + radius, position.y + 1.8, position.z + radius);

    if (!this.colliderMap) return false;

    const minCx = Math.floor((_testBox.min.x + this.gridBounds / 2) / this.gridCellSize);
    const maxCx = Math.floor((_testBox.max.x + this.gridBounds / 2) / this.gridCellSize);
    const minCz = Math.floor((_testBox.min.z + this.gridBounds / 2) / this.gridCellSize);
    const maxCz = Math.floor((_testBox.max.z + this.gridBounds / 2) / this.gridCellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = (cx + 1000) * 2000 + (cz + 1000);
        const list = this.colliderMap.get(key);
        if (list) {
          for (let i = 0; i < list.length; i++) {
            if (_testBox.intersectsBox(list[i])) {
              return true;
            }
          }
        }
      }
    }
    return false;
  }
}
