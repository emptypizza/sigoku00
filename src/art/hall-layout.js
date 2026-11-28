// The center aisle leads north to the altar. Coordinates use the finished wood floor as zero.
export const HALL_LAYOUT = Object.freeze({
  spawn: { x: 0, y: 0, z: 2.55 },
  bounds: { minX: -10.3, maxX: 10.3, minZ: -6.25, maxZ: 4.45 },
  exit: { x: 0, z: 3.8 },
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
