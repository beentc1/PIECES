import { initFragmentMotion } from "./fragment-motion.js";

const studyCanvases = document.querySelectorAll("[data-art]");
const logoPanel = document.querySelector(".type-panel");
const logoWord = logoPanel.querySelector(".type-panel-word");
const SITE_CONFIG = {
  logoThreshold: 0.05,
  logoPieceDelay: 0.035,
  studySize: 900,
  studyTile: 300,
  studyFontSize: 850,
};
const STUDY_COLORS = [
  ["#101010", "#ffffff"],
  ["#f5f5f5", "#101010"],
  ["#101010", "#ffffff"],
];
const STUDY_MAPS = [
  [8, 1, 3, 4, 6, 2, 0, 7, 5],
  [6, 2, 8, 0, 4, 1, 7, 5, 3],
  [3, 7, 0, 8, 1, 5, 2, 6, 4],
];
const STUDY_LETTERS = ["S", "H", "C"];
const LOGO_OFFSETS = [
  [-0.14, -0.14, -6],
  [0.025, -0.2, 4],
  [0.14, -0.12, 6],
  [-0.21, 0.025, 3],
  [0, 0, -4],
  [0.21, -0.025, -3],
  [-0.12, 0.14, 6],
  [-0.025, 0.2, -4],
  [0.14, 0.12, -6],
];
function drawStudies() {
  const colors = STUDY_COLORS;
  const maps = STUDY_MAPS;
  studyCanvases.forEach((canvas, i) => {
    const source = document.createElement("canvas");
    source.width = source.height = SITE_CONFIG.studySize;
    const s = source.getContext("2d");
    s.fillStyle = colors[i][0];
    s.fillRect(0, 0, SITE_CONFIG.studySize, SITE_CONFIG.studySize);
    s.fillStyle = colors[i][1];
    s.font = `900 ${SITE_CONFIG.studyFontSize}px Unbounded, sans-serif`;
    s.textAlign = "center";
    s.textBaseline = "middle";
    s.fillText(STUDY_LETTERS[i], SITE_CONFIG.studySize / 2, SITE_CONFIG.studySize / 2);
    const c = canvas.getContext("2d");
    c.fillStyle = colors[i][0];
    c.fillRect(0, 0, SITE_CONFIG.studySize, SITE_CONFIG.studySize);
    maps[i].forEach((v, j) => {
      const x = (j % 3) * SITE_CONFIG.studyTile,
        y = Math.floor(j / 3) * SITE_CONFIG.studyTile;
      c.save();
      c.beginPath();
      c.rect(x, y, SITE_CONFIG.studyTile, SITE_CONFIG.studyTile);
      c.clip();
      c.translate(x + SITE_CONFIG.studyTile / 2, y + SITE_CONFIG.studyTile / 2);
      c.rotate((((j + i) % 4) * Math.PI) / 2);
      c.drawImage(
        source,
        (v % 3) * SITE_CONFIG.studyTile,
        Math.floor(v / 3) * SITE_CONFIG.studyTile,
        SITE_CONFIG.studyTile,
        SITE_CONFIG.studyTile,
        -SITE_CONFIG.studyTile / 2,
        -SITE_CONFIG.studyTile / 2,
        SITE_CONFIG.studyTile,
        SITE_CONFIG.studyTile,
      );
      c.restore();
    });
    initFragmentMotion(canvas, i, colors[i][0]);
  });
}

function initLogoLoop() {
  const panel = logoPanel;
  const word = logoWord;
  const text = word.textContent.trim();
  const base = document.createElement("span");
  base.className = "logo-base";
  base.textContent = text;
  word.replaceChildren(base);
  const offsets = LOGO_OFFSETS;
  offsets.forEach(([x, y, rotation], i) => {
    const row = Math.floor(i / 3),
      column = i % 3;
    const piece = document.createElement("span");
    piece.className = "logo-piece";
    piece.textContent = text;
    piece.style.setProperty("--cut-top", `${(row * 100) / 3}%`);
    piece.style.setProperty("--cut-right", `${((2 - column) * 100) / 3}%`);
    piece.style.setProperty("--cut-bottom", `${((2 - row) * 100) / 3}%`);
    piece.style.setProperty("--cut-left", `${(column * 100) / 3}%`);
    piece.style.setProperty("--origin-x", `${((column + 0.5) * 100) / 3}%`);
    piece.style.setProperty("--origin-y", `${((row + 0.5) * 100) / 3}%`);
    piece.style.setProperty("--scatter-x", `${x}em`);
    piece.style.setProperty("--scatter-y", `${y}em`);
    piece.style.setProperty("--twist", `${rotation}deg`);
    // 조각별 작은 시간차로 분리와 정착이 순서대로 이어진다.
    piece.style.animationDelay = `${i * SITE_CONFIG.logoPieceDelay}s`;
    word.append(piece);
  });
  word.classList.add("has-logo-loop");
  let visible = false,
    fontsReady = false;
  const sync = () => {
    const playing = visible && fontsReady && !document.hidden;
    panel.classList.toggle("is-logo-playing", playing);
    panel.dataset.logoPlaying = String(playing);
  };
  new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      sync();
    },
    { threshold: SITE_CONFIG.logoThreshold },
  ).observe(panel);
  document.fonts.ready.then(() => {
    fontsReady = true;
    sync();
  });
  document.addEventListener("visibilitychange", sync);
}


initLogoLoop();
document.fonts.load("900 850px Unbounded").then(drawStudies);
