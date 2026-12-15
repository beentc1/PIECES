/* ================================================================
   CODE INDEX — 코드 색인
   01. 주기와 이징 상수
   02. 프레이밍 시간표
   03. 전개도 힌지 시간표
   04. 조각 방향과 나선
   05. 27개 조각 시간표
   06. 조각 모션 단계
   ================================================================ */

/* 01. 주기와 이징 상수 */
export const NET_PERIOD = 10.4,
  PIECE_PERIOD = 22;
// [조절값] 펼침·회전·접힘이 겹쳐 이어지는 전개도 시간표
export const NET_TIMING = {
  openStart: 0.5,
  openEnd: 1.7,
  stagger: 0.18,
  closeStart: 6.05,
  closeEnd: 7.4,
  closeStagger: 0.2,
  flatStart: 0.65,
  flatEnd: 2.65,
  foldStart: 6.05,
  foldEnd: 8.55,
  spinStart: 2.5,
  spinEnd: 5.35,
};
// [조절값] 빠른 회전은 유지하고 분해와 느린 회전의 호흡만 늘린다.
export const CHOREOGRAPHY_TIMING = {
  period: 14.6,
  idle: 12.21,
  start: 0.65,
  scatterStart: 2.2,
  scatterEnd: 4.4,
  gridStart: 4.5,
  gridEnd: 5.7,
  appearStart: 5.05,
  spinStart: 5.75,
  spinEnd: 7.14,
  closeStart: 9,
  arriveStart: 9,
  arriveEnd: 10.08,
  shrinkStart: 9.88,
  shrinkEnd: 10.54,
  travelStart: 9.87,
  travelEnd: 10.63,
  growStart: 10.13,
  growEnd: 10.83,
  planarStart: 10.72,
  planarEnd: 11.23,
  joinStart: 11.32,
  joinEnd: 12,
};
export const clamp = (x) => Math.max(0, Math.min(1, x));

export const smooth = (x) => {
  x = clamp(x);
  return x < 0.5 ? 8 * x ** 4 : 1 - 8 * (1 - x) ** 4;
};
export const cue = (t, start, end) => smooth((t - start) / (end - start));

export const framingCue = (t, start, end) => {
  const x = clamp((t - start) / (end - start));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/* 02. 프레이밍 시간표 */
export const netFraming = (phase) =>
  framingCue(phase, 0.25, 2.65) * (1 - framingCue(phase, 6.35, 9.15));
export const pieceFraming = (phase) =>
  framingCue(phase, 0.3, 3.6) * (1 - framingCue(phase, 19.8, 21.6));
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
/* 03. 전개도 힌지 시간표 */
export function netHinge(phase, rank) {
  const open = cue(
    phase,
    NET_TIMING.openStart + rank * NET_TIMING.stagger,
    NET_TIMING.openEnd + rank * NET_TIMING.stagger,
  );
  const close = cue(
    phase,
    NET_TIMING.closeStart + (4 - rank) * NET_TIMING.closeStagger,
    NET_TIMING.closeEnd + (4 - rank) * NET_TIMING.closeStagger,
  );
  // 평면 유지 구간의 펄럭임 없이 펼침과 접힘만 연결합니다.
  return (Math.PI / 2) * (1 - open + close);
}
/* 04. 조각 방향과 나선 */
function decoratedRotation({ x, y, z }) {
  if (z === 1) return [0, 0, 0];
  if (x === 1) return [0, -Math.PI / 2, 0];
  if (y === 1) return [Math.PI / 2, 0, 0];
  if (z === -1) return [0, Math.PI, 0];
  if (x === -1) return [0, Math.PI / 2, 0];
  if (y === -1) return [-Math.PI / 2, 0, 0];
  return [0, 0, 0];
}
function helix(i, phase, baseRotation) {
  const a = i * 0.7 + (phase - 9.6) * 0.48;
  return {
    position: [Math.cos(a) * 2.3, (i - 13) * 0.2, Math.sin(a) * 2.3],
    rotation: [baseRotation[0], baseRotation[1] + a + 0.3, baseRotation[2]],
  };
}
/* 05. 27개 조각 시간표 */
export function piecePose(cell, i, phase, portrait = false) {
  const { x, y, z } = cell,
    home = [x, y, z],
    identity = [0, 0, 0];
  const layerPosition = [x * 1.16, y * 1.16, z * 2.1],
    layerRotation = [0, z * 0.35, 0];
  const cols = portrait ? 3 : 9,
    row = Math.floor(i / cols),
    column = row % 2 ? cols - 1 - (i % cols) : i % cols;
  const gridPosition = [
    (column - (cols - 1) / 2) * 1.18,
    ((27 / cols - 1) / 2 - row) * 1.18,
    0,
  ];
  const gridRotation = decoratedRotation(cell);
  const blend = (a, b, k) => ({
    position: mix(a.position, b.position, k),
    rotation: mix(a.rotation, b.rotation, k),
  });
  const cube = { position: home, rotation: identity },
    layers = { position: layerPosition, rotation: layerRotation },
    grid = { position: gridPosition, rotation: gridRotation };
  if (phase < 4)
    return blend(cube, layers, cue(phase, 1.3 + (z + 1) * 0.22, 3.4 + (z + 1) * 0.22));
  if (phase < 7) return blend(layers, grid, cue(phase, 4 + row * 0.045, 6.6 + row * 0.045));
  if (phase < 9.6) {
    const flip = cue(phase, 7.1 + i * 0.035, 7.95 + i * 0.035);
    return {
      position: gridPosition,
      rotation: [gridRotation[0] + flip * Math.PI * 2, gridRotation[1], 0],
    };
  }
  if (phase < 12.5)
    return blend(
      grid,
      helix(i, phase, gridRotation),
      cue(phase, 9.6 + i * 0.022, 11.5 + i * 0.022),
    );
  if (phase < 15) return helix(i, phase, gridRotation);
  if (phase < 19.8) {
    const start = helix(i, 15, gridRotation),
      k = cue(
        phase,
        15 + (x + 1) * 0.28 + (y + 1) * 0.12,
        18.6 + (x + 1) * 0.28 + (y + 1) * 0.12,
      );
    const pose = blend(start, cube, k),
      arc = Math.sin(k * Math.PI);
    pose.position[0] += arc * Math.cos(i * 0.9) * 0.65;
    pose.position[1] += arc * 0.55;
    return pose;
  }
  return cube;
}
/* 06. 조각 모션 단계 */
export function pieceStage(phase) {
  return phase < 1.3
    ? "assembled"
    : phase < 4
      ? "layers"
      : phase < 7
        ? "to-grid"
        : phase < 9.6
          ? "grid"
          : phase < 12.5
            ? "to-helix"
            : phase < 15
              ? "helix"
              : phase < 19.8
                ? "assembling"
                : "assembled";
}
