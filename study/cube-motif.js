/* ================================================================
   CODE INDEX — 코드 색인
   01. 설정값 및 상수
   02. 재생 환경과 이징
   03. 공용 27조각 큐브 렌더러
   ================================================================ */

/* 01. 설정값 및 상수 */
// [조절값] 첫 진입 로더와 콘셉트 모티프가 같은 그림·시간표를 공유한다.
const MOTIF_CONFIG = {
  maxDpr: 2,
  maxDelta: 0.12,
  strokeThreshold: 0.05,
  motifPeriod: 6.2,
  motifFps: 30,
  motifYaw: -0.65,
  motifPitch: 0.52,
  motifScale: 0.16,
  motifSpread: 0.7,
  motifGridWidth: 420,
  motifOutlineWidth: 220,
};
/* 02. 재생 환경과 이징 */
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => {
  x = clamp(x);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/* 03. 공용 27조각 큐브 렌더러 */
export function initCubeMotif(canvas, { strokeScale = 1 } = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const cells = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) cells.push({ x, y, z });
  const faces = [
    {
      normal: [1, 0, 0],
      points: [
        [0.5, -0.5, -0.5],
        [0.5, 0.5, -0.5],
        [0.5, 0.5, 0.5],
        [0.5, -0.5, 0.5],
      ],
    },
    {
      normal: [-1, 0, 0],
      points: [
        [-0.5, -0.5, 0.5],
        [-0.5, 0.5, 0.5],
        [-0.5, 0.5, -0.5],
        [-0.5, -0.5, -0.5],
      ],
    },
    {
      normal: [0, 1, 0],
      points: [
        [-0.5, 0.5, -0.5],
        [-0.5, 0.5, 0.5],
        [0.5, 0.5, 0.5],
        [0.5, 0.5, -0.5],
      ],
    },
    {
      normal: [0, -1, 0],
      points: [
        [-0.5, -0.5, 0.5],
        [-0.5, -0.5, -0.5],
        [0.5, -0.5, -0.5],
        [0.5, -0.5, 0.5],
      ],
    },
    {
      normal: [0, 0, 1],
      points: [
        [-0.5, -0.5, 0.5],
        [0.5, -0.5, 0.5],
        [0.5, 0.5, 0.5],
        [-0.5, 0.5, 0.5],
      ],
    },
    {
      normal: [0, 0, -1],
      points: [
        [0.5, -0.5, -0.5],
        [-0.5, -0.5, -0.5],
        [-0.5, 0.5, -0.5],
        [0.5, 0.5, -0.5],
      ],
    },
  ];
  let time = 0,
    raf = 0,
    last = 0,
    drawnAt = 0,
    visible = false,
    previousPose = "";
  const viewCosY = Math.cos(MOTIF_CONFIG.motifYaw),
    viewSinY = Math.sin(MOTIF_CONFIG.motifYaw);
  const viewCosX = Math.cos(MOTIF_CONFIG.motifPitch),
    viewSinX = Math.sin(MOTIF_CONFIG.motifPitch);
  const view = ([x, y, z]) => {
    const vx = x * viewCosY + z * viewSinY;
    const vz = -x * viewSinY + z * viewCosY;
    return [vx, y * viewCosX - vz * viewSinX, y * viewSinX + vz * viewCosX];
  };
  const rotate = ([x, y, z], [cosine, sine]) => [
    x * cosine + z * sine,
    y,
    -x * sine + z * cosine,
  ];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function hull(points) {
    const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const side = (sequence) => {
      const edge = [];
      for (const point of sequence) {
        while (edge.length > 1 && cross(edge.at(-2), edge.at(-1), point) <= 0) edge.pop();
        edge.push(point);
      }
      return edge.slice(0, -1);
    };
    return [...side(sorted), ...side(sorted.slice().reverse())];
  }
  function path(points, scale) {
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      const px = canvas.width / 2 + x * scale,
        py = canvas.height / 2 - y * scale;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.closePath();
  }
  function draw() {
    const phase = reduced.matches ? 0 : time % MOTIF_CONFIG.motifPeriod;
    const spread = ease((phase - 0.4) / 1.15) * (1 - ease((phase - 4.25) / 1.25));
    const turn = ease((phase - 1.7) / 1.65);
    const pose = `${spread.toFixed(4)}:${turn.toFixed(4)}:${canvas.width}`;
    if (pose === previousPose) return;
    previousPose = pose;
    const scale = canvas.width * MOTIF_CONFIG.motifScale;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 아래층부터 불투명하게 그려 가려진 조각의 선이 앞면을 뚫고 보이지 않게 한다.
    for (const layer of [-1, 0, 1]) {
      const angle = ((turn * Math.PI) / 2) * (layer === 0 ? -1 : 1);
      const rotation = [Math.cos(angle), Math.sin(angle)];
      const polygons = [],
        corners = [];
      for (const cell of cells.filter((cell) => cell.y === layer)) {
        for (const face of faces) {
          if (view(rotate(face.normal, rotation))[2] <= 0) continue;
          const points = face.points.map(([x, y, z]) => {
            const point = rotate([cell.x + x, cell.y + y, cell.z + z], rotation);
            point[1] += layer * spread * MOTIF_CONFIG.motifSpread;
            return view(point);
          });
          polygons.push({
            points,
            depth: points.reduce((sum, p) => sum + p[2], 0) / 4,
          });
          corners.push(...points);
        }
      }
      polygons
        .sort((a, b) => a.depth - b.depth)
        .forEach(({ points }) => {
          path(points, scale);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.strokeStyle = "#909090";
          ctx.lineWidth = (canvas.width / MOTIF_CONFIG.motifGridWidth) * strokeScale;
          ctx.stroke();
        });
      // 층의 실루엣만 진하게 감싸고 내부 Y자 모서리 강조는 넣지 않는다.
      path(hull(corners), scale);
      ctx.strokeStyle = "#171717";
      ctx.lineWidth = (canvas.width / MOTIF_CONFIG.motifOutlineWidth) * strokeScale;
      ctx.stroke();
    }
    canvas.dataset.renderFrames = String(Number(canvas.dataset.renderFrames || 0) + 1);
    canvas.dataset.pieceCount = String(cells.length);
    canvas.dataset.motionState = spread > 0.01 ? "layers" : "assembled";
  }
  function start() {
    if (raf || !visible || document.hidden || reduced.matches) return;
    last = performance.now();
    drawnAt = last;
    raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    if (!visible || document.hidden || reduced.matches) return;
    if (now - drawnAt >= 1000 / MOTIF_CONFIG.motifFps - 1) {
      time += Math.min((now - last) / 1000, MOTIF_CONFIG.maxDelta);
      last = drawnAt = now;
      draw();
    }
    raf = requestAnimationFrame(tick);
  }
  const sync = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    canvas.dataset.renderActive = String(visible && !document.hidden && !reduced.matches);
    if (visible) draw();
    start();
  };
  const observer = new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      sync();
    },
    { threshold: MOTIF_CONFIG.strokeThreshold },
  );
  observer.observe(canvas);
  const resizeObserver = new ResizeObserver(() => {
    const size = Math.max(
      1,
      Math.round(canvas.clientWidth * Math.min(devicePixelRatio, MOTIF_CONFIG.maxDpr)),
    );
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
      previousPose = "";
    }
    if (visible) draw();
  });
  resizeObserver.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
    resizeObserver.disconnect();
    document.removeEventListener("visibilitychange", sync);
    reduced.removeEventListener("change", sync);
  };
}
