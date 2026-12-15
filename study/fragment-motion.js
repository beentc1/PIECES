/* CODE INDEX — 코드 색인
   01. 설정과 재생 상태
   02. 단일 표면 렌더링
   03. 가시성에 따른 재생
   04. 초기화 및 원본 갱신
*/
/* 01. 설정과 재생 상태 */
// [조절값] 가속·정착 시간과 조각 이동량. 원본 픽셀 좌표는 정착 시 그대로 사용합니다.
const CONFIG = {
  duration: 6800,
  delay: 75,
  panelDelay: 1600,
  shift: 0.07,
  scale: 0.88,
  settleScale: 1.025,
  easingX: [0.76, 0.16],
  easingSteps: 12,
  threshold: 0.01,
};
const records = new WeakMap(),
  active = new Set();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let raf = 0,
  previous = 0;
function ease(t) {
  let low = 0,
    high = 1,
    u = t;
  for (let i = 0; i < CONFIG.easingSteps; i++) {
    u = (low + high) / 2;
    const x =
      3 * (1 - u) ** 2 * u * CONFIG.easingX[0] +
      3 * (1 - u) * u ** 2 * CONFIG.easingX[1] +
      u ** 3;
    if (x < t) low = u;
    else high = u;
  }
  return 3 * (1 - u) * u ** 2 + u ** 3;
}
/* 02. 단일 표면 렌더링 */
function draw(record) {
  const { surface, source, ctx, background, index, time } = record;
  const size = surface.width,
    tile = size / 3;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, size, size);
  let settled = 0;
  for (let j = 0; j < 9; j++) {
    const col = j % 3,
      row = Math.floor(j / 3),
      x = col * tile,
      y = row * tile;
    const p =
      ((time + index * CONFIG.panelDelay + j * CONFIG.delay) % CONFIG.duration) /
      CONFIG.duration;
    let turn = 0,
      scale = 1;
    if (p > 0.14 && p < 0.36) {
      turn = ease((p - 0.14) / 0.22);
      scale = 1 + (CONFIG.scale - 1) * turn;
    } else if (p >= 0.36 && p <= 0.48) {
      turn = 1;
      scale = CONFIG.scale;
    } else if (p > 0.48 && p < 0.66) {
      const t = ease((p - 0.48) / 0.18);
      turn = 1 - t;
      scale = CONFIG.scale + (CONFIG.settleScale - CONFIG.scale) * t;
    } else if (p >= 0.66 && p < 0.76)
      scale = CONFIG.settleScale + (1 - CONFIG.settleScale) * ease((p - 0.66) / 0.1);
    // 회전·배율이 없는 구간은 보간 없이 정수 좌표로 복사합니다.
    if (turn === 0 && scale === 1) {
      settled++;
      ctx.drawImage(source, x, y, tile, tile, x, y, tile, tile);
      continue;
    }
    ctx.save();
    ctx.translate(
      x + tile / 2 + (col - 1) * tile * CONFIG.shift * turn,
      y + tile / 2 + (row - 1) * tile * CONFIG.shift * turn,
    );
    ctx.rotate(((((j + index) % 2 ? 1 : -1) * Math.PI) / 2) * turn);
    ctx.scale(scale, scale);
    ctx.drawImage(source, x, y, tile, tile, -tile / 2, -tile / 2, tile, tile);
    ctx.restore();
  }
  surface.dataset.motionState = settled === 9 ? "rest" : "moving";
}
/* 03. 가시성에 따른 재생 */
function tick(time) {
  const delta = previous ? time - previous : 0;
  previous = time;
  active.forEach((record) => {
    record.time += delta;
    draw(record);
  });
  raf = requestAnimationFrame(tick);
}
function sync() {
  cancelAnimationFrame(raf);
  previous = 0;
  if (!document.hidden && !reduced.matches && active.size) raf = requestAnimationFrame(tick);
  else if (reduced.matches)
    active.forEach((record) => record.ctx.drawImage(record.source, 0, 0));
}
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      const record = records.get(target);
      if (isIntersecting) active.add(record);
      else active.delete(record);
    });
    sync();
  },
  { threshold: CONFIG.threshold },
);
document.addEventListener("visibilitychange", sync);
reduced.addEventListener("change", sync);
/* 04. 초기화 및 원본 갱신 */
export function initFragmentMotion(canvas, index, background) {
  const art = canvas.parentElement;
  let record = records.get(art);
  if (!record) {
    const surface = document.createElement("canvas"),
      source = document.createElement("canvas");
    surface.width = surface.height = source.width = source.height = canvas.width;
    surface.className = "fragment-motion";
    surface.setAttribute("aria-hidden", "true");
    art.append(surface);
    art.classList.add("has-motion");
    record = {
      surface,
      source,
      ctx: surface.getContext("2d", { alpha: false }),
      background,
      index,
      time: 0,
    };
    records.set(art, record);
    observer.observe(art);
  }
  record.source.getContext("2d").drawImage(canvas, 0, 0);
  record.ctx.drawImage(record.source, 0, 0);
}
