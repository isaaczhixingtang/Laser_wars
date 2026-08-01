/**
 * Spatial Grid Partitioning for 60-player performance (Zero-Allocation)
 */
const _queryBuffer = [];

export class SpatialGrid {
  constructor(bounds = 140, cellSize = 20) {
    this.bounds = bounds;
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  clear() {
    this.cells.forEach(list => {
      list.length = 0;
    });
  }

  getKey(x, z) {
    const cx = Math.floor((x + this.bounds / 2) / this.cellSize);
    const cz = Math.floor((z + this.bounds / 2) / this.cellSize);
    return (cx + 1000) * 2000 + (cz + 1000);
  }

  insert(entity) {
    const key = this.getKey(entity.position.x, entity.position.z);
    let list = this.cells.get(key);
    if (!list) {
      list = [];
      this.cells.set(key, list);
    }
    list.push(entity);
  }

  getNearby(position, radius = 40) {
    const minX = position.x - radius;
    const maxX = position.x + radius;
    const minZ = position.z - radius;
    const maxZ = position.z + radius;

    _queryBuffer.length = 0;
    const minCx = Math.floor((minX + this.bounds / 2) / this.cellSize);
    const maxCx = Math.floor((maxX + this.bounds / 2) / this.cellSize);
    const minCz = Math.floor((minZ + this.bounds / 2) / this.cellSize);
    const maxCz = Math.floor((maxZ + this.bounds / 2) / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = (cx + 1000) * 2000 + (cz + 1000);
        const list = this.cells.get(key);
        if (list) {
          for (let i = 0; i < list.length; i++) {
            _queryBuffer.push(list[i]);
          }
        }
      }
    }
    return _queryBuffer;
  }
}
