// The hall and cliffside stage sit in local coordinates facing south/north toward the overlook and harbor.
export const HALL_ORIGIN = Object.freeze({ x: 0, y: 5.4, z: 46 });
export const COURTYARD_SPAWN = Object.freeze({ x: 0, y: 1.2, z: 18 });
export const COURTYARD_POLYGON = [
  [-8.8, 23.0],
  [8.8, 23.0],
  [9.6, 19.8],
  [8.2, 16.4],
  [4.6, 14.0],
  [-4.6, 14.0],
  [-8.2, 16.4],
  [-9.6, 19.8],
];

export function toHallLocal({ x, y, z }) {
  return { x: HALL_ORIGIN.x - x, y: y - HALL_ORIGIN.y, z: HALL_ORIGIN.z - z };
}

export function toHallWorld({ x, y, z }) {
  return { x: HALL_ORIGIN.x - x, y: HALL_ORIGIN.y + y, z: HALL_ORIGIN.z - z };
}

export const HALL_LAYOUT = Object.freeze({
  cushionY: 0.14,
});

const cushionColumns = [-4.95, -3.3, -1.65, 1.65, 3.3, 4.95];
const cushionRows = [-3.33, -1.48, 0.37, 2.22];
export const HALL_CUSHIONS = cushionRows.flatMap((z, row) =>
  cushionColumns.map((x, column) => ({
    id: row * cushionColumns.length + column,
    x,
    y: HALL_LAYOUT.cushionY,
    z,
  })),
);
export const WORLD_CUSHIONS = HALL_CUSHIONS.map((mat) => ({ id: mat.id, ...toHallWorld(mat) }));

export function hallFloorHeight(x, z) {
  for (const mat of WORLD_CUSHIONS) {
    const edge = Math.min(0.67 - Math.abs(mat.x - x), 0.51 - Math.abs(mat.z - z));
    if (edge > 0) return HALL_ORIGIN.y + HALL_LAYOUT.cushionY * Math.min(1, edge / 0.13);
  }
  return HALL_ORIGIN.y;
}
