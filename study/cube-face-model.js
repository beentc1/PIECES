/* ================================================================
   CODE INDEX — 코드 색인
   01. 면 축 및 회전 데이터
   02. 벡터 연산
   03. 초기 면 타일 생성
   04. 레이어 회전
   05. 면 투영
   06. 제작 과정 스냅샷
   ================================================================ */

/* 01. 면 축 및 회전 데이터 */
export const FACE_AXES = {
  front: { normal: [0, 0, 1], col: [1, 0, 0], up: [0, 1, 0] },
  right: { normal: [1, 0, 0], col: [0, 0, -1], up: [0, 1, 0] },
  back: { normal: [0, 0, -1], col: [-1, 0, 0], up: [0, 1, 0] },
  left: { normal: [-1, 0, 0], col: [0, 0, 1], up: [0, 1, 0] },
  top: { normal: [0, 1, 0], col: [1, 0, 0], up: [0, 0, -1] },
  bottom: { normal: [0, -1, 0], col: [1, 0, 0], up: [0, 0, 1] },
};
/* 02. 벡터 연산 */
const dot = (a, b) => a.reduce((s, n, i) => s + n * b[i], 0);
const turns = {
  R: [0, 1, -1],
  L: [0, -1, 1],
  U: [1, 1, -1],
  D: [1, -1, 1],
  F: [2, 1, -1],
  B: [2, -1, 1],
};
function quarter(v, axis, sign) {
  const [x, y, z] = v;
  return axis === 0
    ? [x, -sign * z, sign * y]
    : axis === 1
      ? [sign * z, y, -sign * x]
      : [-sign * y, sign * x, z];
}
/* 03. 초기 면 타일 생성 */
export function createFacelets() {
  return Object.entries(FACE_AXES).flatMap(([face, { normal, col, up }]) =>
    Array.from({ length: 9 }, (_, tileIndex) => {
      const row = Math.floor(tileIndex / 3),
        column = tileIndex % 3;
      return {
        face,
        tileIndex,
        position: normal.map((n, i) => n + col[i] * (column - 1) + up[i] * (1 - row)),
        normal: [...normal],
        u: [...col],
        up: [...up],
      };
    }),
  );
}
/* 04. 레이어 회전 */
export function rotateFacelets(state, move) {
  const [axis, layer, cw] = turns[move[0]],
    sign = move.endsWith("'") ? -cw : cw;
  for (const tile of state)
    if (tile.position[axis] === layer)
      for (const key of ["position", "normal", "u", "up"])
        tile[key] = quarter(tile[key], axis, sign);
  return state;
}
/* 05. 면 투영 */
export function projectFace(state, face = "front") {
  const target = FACE_AXES[face];
  return state
    .filter(
      (tile) => dot(tile.normal, target.normal) === 1 && dot(tile.position, target.normal) === 1,
    )
    .map((tile) => ({
      face: tile.face,
      tileIndex: tile.tileIndex,
      col: dot(tile.position, target.col) + 1,
      row: 1 - dot(tile.position, target.up),
      ux: dot(tile.u, target.col),
      uy: -dot(tile.u, target.up),
      vx: -dot(tile.up, target.col),
      vy: dot(tile.up, target.up),
    }))
    .sort((a, b) => a.row - b.row || a.col - b.col);
}
/* 06. 제작 과정 스냅샷 */
export const PROCESS_MOVES = ["R", "U", "F'", "L", "D", "B", "R'", "U'"];
export function processFaces() {
  const state = createFacelets(),
    frames = [projectFace(state)];
  PROCESS_MOVES.forEach((move) => {
    rotateFacelets(state, move);
    frames.push(projectFace(state));
  });
  return frames;
}
