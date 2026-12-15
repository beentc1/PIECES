/* CODE INDEX — 코드 색인
   01. 설정과 SVG 참조
   02. 글자 정규화와 직선·속공간 편집
   03. 앵커·핸들·좌표 표시
   04. 가시성에 따른 재생
   05. 최초 실행
*/
/* 01. 설정과 SVG 참조 */
// [조절값] 한 글자씩 순환하며 기존 무채색으로 앵커와 핸들을 표시합니다.
const CONFIG = {
  duration: 2400,
  returnEnd: 0.78,
  labelFont: 8.5,
  sWidthScale: 0.09,
  labelGap: 5,
  width: 600,
  height: 500,
  glyphWidth: 390,
  glyphHeight: 360,
  node: 3.5,
  shift: 18,
  counterScale: 0.24,
  stemScale: 0.22,
  threshold: 0.01,
  easeX: [0.76, 0.16],
  easeSteps: 14,
};
const LETTERS = "PIECES";
const svg = document.querySelector("#typeCurves"),
  NS = "http://www.w3.org/2000/svg";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let outlines = [],
  visible = false,
  request = 0,
  elapsed = 0,
  previous = 0,
  lastIndex = -1;
const coordinateLayouts = new Map();
const path = make("path", {}),
  handles = make("g", { class: "type-handles" });
const pagination = document.createElement("div");
pagination.className = "type-pagination";
pagination.setAttribute("aria-hidden", "true");
const dots = [...LETTERS].map(() => {
  const dot = document.createElement("span");
  pagination.append(dot);
  return dot;
});
function make(tag, attrs) {
  const node = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([key, value]) =>
    node.setAttribute(key, value),
  );
  return node;
}
function ease(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let low = 0,
    high = 1,
    u = t;
  for (let i = 0; i < CONFIG.easeSteps; i++) {
    u = (low + high) / 2;
    const x =
      3 * (1 - u) ** 2 * u * CONFIG.easeX[0] +
      3 * (1 - u) * u ** 2 * CONFIG.easeX[1] +
      u ** 3;
    if (x < t) low = u;
    else high = u;
  }
  return 3 * (1 - u) * u ** 2 + u ** 3;
}
/* 02. 글자 정규화와 직선·속공간 편집 */
function normalize(commands) {
  const points = commands.flatMap((c) => c.slice(1)),
    xs = points.filter((_, i) => i % 2 === 0),
    ys = points.filter((_, i) => i % 2 === 1);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const scale = Math.min(
    CONFIG.glyphWidth / (maxX - minX),
    CONFIG.glyphHeight / (maxY - minY),
  );
  return commands.map(([tag, ...values]) => [
    tag,
    ...values.map(
      (v, i) =>
        (v - (i % 2 ? (minY + maxY) / 2 : (minX + maxX) / 2)) * scale +
        (i % 2 ? 245 : 300),
    ),
  ]);
}
function render(time) {
  const index = Math.floor(time / CONFIG.duration) % outlines.length,
    phase = (time % CONFIG.duration) / CONFIG.duration;
  // 변형 상태에서 시작해 원본으로 정리한 뒤 잠시 유지하고 다음 글자로 전환합니다.
  const amount = reduced.matches
    ? 0
    : 1 - ease(Math.min(phase / CONFIG.returnEnd, 1));
  const commands = deform(
    outlines[index].map((c) => [...c]),
    LETTERS[index],
    amount,
    index,
  );
  path.setAttribute(
    "d",
    commands.map(([tag, ...values]) => tag + values.join(" ")).join(" "),
  );
  // 글자·앵커는 즉시 바꾸며 점의 색상만 CSS에서 dissolve합니다.
  drawHandles(commands, index);
  if (index !== lastIndex) {
    dots.forEach((dot, i) =>
      dot.setAttribute("aria-current", String(i === index)),
    );
    lastIndex = index;
  }
  svg.dataset.letter = LETTERS[index];
}
// 제어점을 개별로 흔들지 않고 직선 단면과 속공간을 일관된 축으로 이동합니다.
function deform(commands, letter, amount, index = 4) {
  if (amount === 0) return commands;
  if (letter === "I")
    commands.forEach((c) => {
      for (let j = 1; j < c.length; j += 2)
        c[j] = 300 + (c[j] - 300) * (1 + CONFIG.stemScale * amount);
    });
  if (letter === "P") {
    let contour = -1;
    const inner = commands.filter((c) => {
      if (c[0] === "M") contour++;
      return contour > 0;
    });
    const xs = inner.flatMap((c) => c.slice(1).filter((_, i) => i % 2 === 0));
    const center = (Math.min(...xs) + Math.max(...xs)) / 2;
    inner.forEach((c) => {
      for (let j = 1; j < c.length; j += 2)
        c[j] = center + (c[j] - center) * (1 - CONFIG.counterScale * amount);
    });
  }
  if (letter === "C")
    commands.slice(5).forEach((c) => {
      for (let j = 1; j < c.length; j += 2)
        c[j] = 300 + (c[j] - 300) * (1 + CONFIG.counterScale * amount);
    });
  if (letter === "E") {
    if (index === 2) {
      // 첫 E: 왼쪽 수직부를 곧게 편 상태에서 Unbounded의 꺾임으로 복귀합니다.
      commands[7][1] +=
        ((commands[6][1] + commands[8][1]) / 2 - commands[7][1]) * amount;
    } else {
      commands[0][1] -= CONFIG.shift * amount;
      commands[1][1] -= CONFIG.shift * amount;
    }
  }
  if (letter === "S") {
    // 양쪽 볼과 모든 핸들을 같은 축으로 조절해 접선이 따로 꺾이지 않게 합니다.
    commands.forEach((c) => {
      for (let j = 1; j < c.length; j += 2)
        c[j] = 300 + (c[j] - 300) * (1 - CONFIG.sWidthScale * amount);
    });
  }
  return commands;
}
/* 03. 앵커·핸들·좌표 표시 */
function drawHandles(commands, layoutKey) {
  const target = handles;
  const seenAnchors = new Set(),
    labelPoints = [],
    movingLabels = [],
    obstacles = [];
  const base = outlines[layoutKey];
  const animated = deform(
    base.map((c) => [...c]),
    LETTERS[layoutKey],
    1,
    layoutKey,
  );
  target.replaceChildren();
  let cursor = null;
  commands.forEach((c) => {
    if (c[0] === "Z") return;
    const end = c.slice(-2);
    if (c[0] === "C" && cursor) {
      const origin = cursor;
      for (let i = 1; i <= 16; i++) {
        const t = i / 16,
          u = 1 - t;
        obstacles.push([
          u ** 3 * origin[0] +
            3 * u ** 2 * t * c[1] +
            3 * u * t ** 2 * c[3] +
            t ** 3 * end[0],
          u ** 3 * origin[1] +
            3 * u ** 2 * t * c[2] +
            3 * u * t ** 2 * c[4] +
            t ** 3 * end[1],
        ]);
      }
      // 핸들 선도 피하며 좌표는 앵커에만 표시합니다.
      [
        [origin, c.slice(1, 3)],
        [end, c.slice(3, 5)],
      ].forEach(([a, b]) => {
        for (let i = 0; i <= 8; i++)
          obstacles.push([
            a[0] + ((b[0] - a[0]) * i) / 8,
            a[1] + ((b[1] - a[1]) * i) / 8,
          ]);
      });
    } else if (c[0] === "L" && cursor) {
      for (let i = 0; i <= 16; i++)
        obstacles.push([
          cursor[0] + ((end[0] - cursor[0]) * i) / 16,
          cursor[1] + ((end[1] - cursor[1]) * i) / 16,
        ]);
    }
    obstacles.push(end);
    cursor = end;
  });
  function label(point, moving) {
    labelPoints.push(point);
    movingLabels.push(moving);
  }
  function anchor(point, moving) {
    const key = point.map((v) => v.toFixed(3)).join(",");
    if (seenAnchors.has(key)) return;
    seenAnchors.add(key);
    target.append(
      make("rect", {
        x: point[0] - CONFIG.node,
        y: point[1] - CONFIG.node,
        width: CONFIG.node * 2,
        height: CONFIG.node * 2,
        class: "anchor",
      }),
    );
    label(point, moving);
  }
  let start = null,
    prior = null;
  commands.forEach((c, i) => {
    if (c[0] === "Z") {
      prior = start;
      return;
    }
    const end = c.slice(-2);
    const startPoint = base[i].slice(-2),
      endPoint = animated[i].slice(-2);
    const moving =
      !reduced.matches &&
      Math.hypot(endPoint[0] - startPoint[0], endPoint[1] - startPoint[1]) >
        CONFIG.threshold;
    if (c[0] === "M") {
      start = end;
      anchor(end, moving);
    } else anchor(end, moving);
    if (c[0] === "C" && prior) {
      [
        [prior, c.slice(1, 3)],
        [end, c.slice(3, 5)],
      ].forEach(([a, b]) => {
        target.append(make("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }));
        target.append(
          make("circle", {
            cx: b[0],
            cy: b[1],
            r: CONFIG.node,
            class: "control",
          }),
        );
      });
    }
    prior = end;
  });
  const placed = [];
  const overlaps = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  // 앵커 기준 오프셋을 유지하며 매 프레임 충돌을 검사합니다.
  const cached = coordinateLayouts.get(layoutKey),
    layout = [];
  labelPoints.forEach((point, index) => {
    const value = `${Math.round(point[0])}, ${Math.round(CONFIG.height - point[1])}`;
    const width = value.length * CONFIG.labelFont * 0.62,
      height = CONFIG.labelFont + CONFIG.labelGap;
    const prior = cached?.[index];
    const cost = (box) => {
      if (
        box.x < 6 ||
        box.x + width > CONFIG.width - 6 ||
        box.y < 6 ||
        box.y + height > CONFIG.height - 44 ||
        placed.some((b) => overlaps(box, b))
      )
        return Infinity;
      const hits = obstacles.filter(
        (p) =>
          p[0] > box.x - 4 &&
          p[0] < box.x + width + 4 &&
          p[1] > box.y - 4 &&
          p[1] < box.y + height + 4,
      ).length;
      const offsetX = box.x - point[0],
        offsetY = box.y - point[1];
      const change = prior
        ? Math.hypot(offsetX - prior.x, offsetY - prior.y)
        : 0;
      return hits * 20 + Math.hypot(offsetX, offsetY) * 0.01 + change * 0.04;
    };
    let best = prior
      ? { x: point[0] + prior.x, y: point[1] + prior.y, w: width, h: height }
      : null;
    let score = best ? cost(best) : Infinity;
    // 이전 배치가 안전하면 그대로 따라가고, 충돌이 생길 때만 가까운 안전 위치를 찾습니다.
    if (score >= 20)
      for (const radius of [12, 24, 40, 60, 84, 108, 140]) {
        for (const [dx, dy] of [
          [1, -1],
          [-1, -1],
          [1, 1],
          [-1, 1],
          [0, -1],
          [0, 1],
        ]) {
          const box = {
            x: point[0] + dx * radius - (dx <= 0 ? width : 0),
            y: point[1] + dy * radius - height / 2,
            w: width,
            h: height,
          };
          const candidateScore = cost(box);
          if (candidateScore < score) {
            best = box;
            score = candidateScore;
          }
        }
      }
    if (!best || !Number.isFinite(score)) return;
    layout[index] = { x: best.x - point[0], y: best.y - point[1] };
    placed.push(best);
    // 변형 과정에서 실제 위치가 바뀌는 앵커에만 연결선을 표시합니다.
    const attachX = Math.max(best.x, Math.min(best.x + best.w, point[0]));
    const attachY = Math.max(best.y, Math.min(best.y + best.h, point[1]));
    if (movingLabels[index])
      target.append(
        make("line", {
          x1: point[0],
          y1: point[1],
          x2: attachX,
          y2: attachY,
          class: "coordinate-link",
        }),
      );
    const text = make("text", {
      x: best.x,
      y: best.y + CONFIG.labelFont,
      class: "coordinate",
      "font-size": CONFIG.labelFont,
      "data-anchor-x": point[0],
      "data-anchor-y": point[1],
    });
    text.textContent = value;
    target.append(text);
  });
  coordinateLayouts.set(layoutKey, layout);
}
/* 04. 가시성에 따른 재생 */
function tick(time) {
  if (previous) elapsed += time - previous;
  previous = time;
  render(elapsed);
  request = requestAnimationFrame(tick);
}
function sync() {
  cancelAnimationFrame(request);
  previous = 0;
  if (visible && !document.hidden && !reduced.matches)
    request = requestAnimationFrame(tick);
  else if (reduced.matches && outlines.length) render(elapsed);
}
/* 05. 최초 실행 */
try {
  const response = await fetch(new URL("./assets/type-curves.json", import.meta.url));
  if (!response.ok) throw new Error("윤곽 로드 실패");
  outlines = (await response.json()).map(normalize);
  svg.append(path, handles);
  svg.parentElement.append(pagination);
  render(0);
  new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      sync();
    },
    { threshold: CONFIG.threshold },
  ).observe(svg);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
} catch {
  const fallback = make("text", { x: 300, y: 270, "text-anchor": "middle" });
  fallback.textContent = "P";
  svg.append(fallback);
}
