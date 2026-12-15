/* ================================================================
   CODE INDEX — 코드 색인
   01. 라이브러리 연결
   02. 설정값 및 상수
   03. 상태와 이징
   04. 실제 큐브 면 스냅샷
   05. 그래픽 순환 단계
   06. 제작 과정 렌더링과 관찰자
   07. 최초 실행
   ================================================================ */

/* 01. 라이브러리 연결 */
import { drawCenteredText } from "./face-type.js";
import { processFaces } from "./cube-face-model.js";
import { initCubeMotif } from "./cube-motif.js?v=loop-panels-1";

/* 02. 설정값 및 상수 */
// [조절값] 기존 재생 배율과 출력 크기
const PROCESS_CONFIG = {
  rate: 4 / 3,
  sourceSize: 1536,
  snapshotSize: 768,
  maxDpr: 2,
  fps: 60,
  maxDelta: 0.12,
  visibilityThreshold: 0.01,
  graphicInterval: 3.35,
  fontLoad: "900 1000px Unbounded",
};
const MOTION_RATE = PROCESS_CONFIG.rate;
/* 03. 상태와 이징 */
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => {
  x = clamp(x);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
// 예비 동작 후 가속하고 한 번의 오버슈트로 정착한다.
const pull = (x) => {
  x = clamp(x);
  return x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2;
};
function motion(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x < 0.17) return -0.035 * ease(x / 0.17);
  if (x < 0.8) return -0.035 + 1.06 * pull((x - 0.17) / 0.63);
  return 1.025 - 0.025 * ease((x - 0.8) / 0.2);
}
const cue = (t, a, b) => motion((t - a) / (b - a));
/* 04. 실제 큐브 면 스냅샷 */
function buildSnapshots() {
  const sourceSize = PROCESS_CONFIG.sourceSize,
    size = PROCESS_CONFIG.snapshotSize,
    tile = sourceSize / 3;
  const sources = new Map();
  for (const letter of ["P", "I", "E", "C", "S"]) {
    const c = document.createElement("canvas");
    c.width = c.height = sourceSize;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, sourceSize, sourceSize);
    ctx.fillStyle = "#fff";
    ctx.font = "900 1000px Unbounded";
    drawCenteredText(ctx, letter, sourceSize / 2, sourceSize / 2);
    sources.set(letter, c);
  }
  const letters = {
    front: "P",
    right: "I",
    back: "E",
    left: "C",
    top: "E",
    bottom: "S",
  };
  return processFaces().map((tiles) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, size, size);
    tiles.forEach(({ face, tileIndex, col, row, ux, uy, vx, vy }) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect((col * size) / 3, (row * size) / 3, size / 3, size / 3);
      ctx.clip();
      ctx.translate(((col + 0.5) * size) / 3, ((row + 0.5) * size) / 3);
      ctx.transform(ux, uy, vx, vy, 0, 0);
      ctx.drawImage(
        sources.get(letters[face]),
        (tileIndex % 3) * tile,
        Math.floor(tileIndex / 3) * tile,
        tile,
        tile,
        -size / 6,
        -size / 6,
        size / 3,
        size / 3,
      );
      ctx.restore();
    });
    return c;
  });
}
/* 05. 그래픽 순환 단계 */
function graphPhase(time, count) {
  const step = time / PROCESS_CONFIG.graphicInterval,
    index = Math.floor(step),
    t = (step - index) * PROCESS_CONFIG.graphicInterval;
  return {
    from: (count - 1 + index) % count,
    to: (count + index) % count,
    time: t,
    index,
  };
}
/* 06. 제작 과정 렌더링과 관찰자 */
async function initProcess() {
  // 소개 문구의 앵커 대신 세 캔버스를 포함하는 제작 과정 전체를 관찰한다.
  const section = document.querySelector(".generation");
  if (!section) return;
  await document.fonts.load(PROCESS_CONFIG.fontLoad);
  await document.fonts.ready;
  document.documentElement.dataset.processReady = "true";
  // 2D 스냅샷을 사용해 별도 WebGL 컨텍스트나 후처리 버퍼를 만들지 않는다.
  let frames = null;
  const canvases = [...section.querySelectorAll("canvas[data-process]")];
  const visibleCanvases = new Set();
  let visible = false,
    raf = 0,
    last = 0,
    drawAt = 0,
    time = 0;
  function grid(ctx, size) {
    ctx.strokeStyle = "#5e5e5e";
    ctx.lineWidth = size / 768;
    for (let i = 1; i < 3; i++) {
      const n = (i * size) / 3;
      ctx.beginPath();
      ctx.moveTo(n, 0);
      ctx.lineTo(n, size);
      ctx.moveTo(0, n);
      ctx.lineTo(size, n);
      ctx.stroke();
    }
  }
  function draw(canvas, mode, t) {
    const size = canvas.width,
      ctx = canvas.getContext("2d");
    const beat = t % 8;
    const p = cue(beat, 1.45, 2.85) * (1 - cue(beat, 5.05, 6.45));
    const phase = graphPhase(t, frames.length - 4);
    phase.from += 4;
    phase.to += 4;
    const wipes = Array.from({ length: 9 }, (_, i) => {
      const r = Math.floor(i / 3),
        c = i % 3,
        delay = (phase.index % 2 ? r + c : 2 - r + c) * 0.065;
      return cue(phase.time, 0.65 + delay, 1.95 + delay);
    });
    const key = reduced.matches
      ? mode
      : mode === "turn"
        ? p.toFixed(4)
        : mode === "graphic"
          ? `${phase.from}:${phase.to}:${wipes.map((q) => q.toFixed(4))}`
          : "static";
    if (canvas.dataset.drawKey === key) return;
    canvas.dataset.drawKey = key;
    ctx.clearRect(0, 0, size, size);
    if (mode === "turn") {
      ctx.drawImage(frames[0], 0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.rect((size * 2) / 3, 0, size / 3, size);
      ctx.clip();
      ctx.fillStyle = "#000";
      ctx.fillRect((size * 2) / 3, 0, size / 3, size);
      // R 회전으로 앞면 열이 위로 이동하며 아랫면이 아래에서 진입한다.
      for (const [frame, offset] of [
        [0, -p],
        [1, 1 - p],
        [1, -1 - p],
      ])
        ctx.drawImage(
          frames[frame],
          512,
          0,
          256,
          768,
          (size * 2) / 3,
          offset * size,
          size / 3,
          size,
        );
      ctx.restore();
      grid(ctx, size);
    } else if (mode === "graphic") {
      const cell = size / 3;
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const q = wipes[r * 3 + c],
            direction = (phase.index + r) % 2 ? 1 : -1;
          ctx.save();
          ctx.beginPath();
          ctx.rect(c * cell, r * cell, cell, cell);
          ctx.clip();
          ctx.fillStyle = "#000";
          ctx.fillRect(c * cell, r * cell, cell, cell);
          for (const [frame, offset] of [
            [phase.from, -q],
            [phase.to, 1 - q],
            [phase.to, -1 - q],
          ]) {
            const dx = phase.index % 2 ? 0 : direction * offset * cell,
              dy = phase.index % 2 ? direction * offset * cell : 0;
            ctx.drawImage(
              frames[frame],
              c * 256,
              r * 256,
              256,
              256,
              c * cell + dx,
              r * cell + dy,
              cell,
              cell,
            );
          }
          ctx.restore();
        }
    }
    canvas.dataset.renderFrames = String(Number(canvas.dataset.renderFrames || 0) + 1);
  }
  function render() {
    visibleCanvases.forEach((c) => draw(c, c.dataset.process, reduced.matches ? 0 : time));
  }
  function resize() {
    canvases.forEach((c) => {
      const size = Math.max(
        1,
        Math.round(c.clientWidth * Math.min(devicePixelRatio, PROCESS_CONFIG.maxDpr)),
      );
      if (c.width !== size) {
        c.width = c.height = size;
        delete c.dataset.drawKey;
      }
    });
    if (visible) render();
  }
  function hasAnimatedCanvas() {
    return visibleCanvases.size > 0;
  }
  function start() {
    if (!raf && visible && hasAnimatedCanvas() && !document.hidden && !reduced.matches) {
      last = performance.now();
      drawAt = last;
      raf = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    raf = 0;
    if (!visible || !hasAnimatedCanvas() || document.hidden || reduced.matches) return;
    if (now - drawAt >= 1000 / PROCESS_CONFIG.fps - 1) {
      time += Math.min((now - last) / 1000, PROCESS_CONFIG.maxDelta) * MOTION_RATE;
      last = drawAt = now;
      render();
    }
    raf = requestAnimationFrame(tick);
  }
  new ResizeObserver(resize).observe(section);
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) visibleCanvases.add(e.target);
        else visibleCanvases.delete(e.target);
        e.target.dataset.renderActive = String(e.isIntersecting && !document.hidden);
      });
      visible = visibleCanvases.size > 0;
      if (visible) {
        if (!frames) frames = buildSnapshots();
        resize();
        render();
        start();
      }
      if (!hasAnimatedCanvas()) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    { threshold: PROCESS_CONFIG.visibilityThreshold },
  );
  canvases.forEach((c) => observer.observe(c));
  document.addEventListener("visibilitychange", () => {
    canvases.forEach(
      (c) => (c.dataset.renderActive = String(visibleCanvases.has(c) && !document.hidden)),
    );
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else start();
  });
  reduced.addEventListener("change", () => {
    cancelAnimationFrame(raf);
    raf = 0;
    canvases.forEach((c) => delete c.dataset.drawKey);
    if (visible) render();
    start();
  });
}
/* 07. 최초 실행 */
initProcess();
initCubeMotif(document.querySelector("#motifCube"), { strokeScale: 0.6 });
