// Heights are shared by the stair mesh and the walking surface.
export function stairHeight(z: number) {
  if (z >= -5) return Math.max(0, ((16 - z) * 12) / 21);
  if (z >= -7) return 12;
  return Math.min(15, 12 + (-7 - z) * 0.6);
}
export const tables = [
  [-7.46, -11],
  [-3.56, -13.72],
];
export function upperFloor(x: number, z: number) {
  if (z >= -6.75 && z <= -5.25) return true;
  if (x < -9.02 || x > -1.98 || z < -16.02 || z > -6.75) return false;
  if (z > -8.02) return Math.abs(x + 5.5) < 0.77;
  if (z < -15.38 && x < -6) return false;
  return tables.every(([a, b]) => {
    const dx = Math.abs(x - a),
      dz = Math.abs(z - b);
    return !(
      (dx < 0.91 && dz < 0.91) ||
      (dx < 0.49 && dz < 1.56) ||
      (dz < 0.49 && dx < 1.56)
    );
  });
}
