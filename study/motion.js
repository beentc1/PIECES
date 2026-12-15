/* ================================================================
   CODE INDEX — 코드 색인
   01. 라이브러리 연결
   02. 설정값 및 상수
   03. 재생 상태와 텍스처 캐시
   04. 면 텍스처 및 공통 렌더러
   05. 전개도 구성과 시간표
   06. 27개 조각 구성과 시간표
   07. 9개 큐브 구성과 시간표
   08. 시간 기반 프레이밍
   09. 관찰자·렌더 루프 초기화
   10. 최초 실행
   ================================================================ */

/* 01. 라이브러리 연결 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CUBE_NETS } from "./cube-nets.js";
import { drawCenteredText } from "./face-type.js";
import { createFacelets, rotateFacelets, projectFace } from "./cube-face-model.js";
import {
  NET_PERIOD,
  NET_TIMING,
  CHOREOGRAPHY_TIMING,
  PIECE_PERIOD,
  cue,
  netHinge,
  piecePose,
  pieceStage,
  netFraming,
  pieceFraming,
  framingCue,
} from "./motion-score.js?v=motion-fix-1";

/* 02. 설정값 및 상수 */
// [조절값] 재생·해상도·외곽선·프레이밍 설정
const MOTION_CONFIG = {
  rate: 4 / 3,
  maxDpr: 2,
  minDpr: 1.5,
  reassembleDpr: 2,
  outlineDownsample: 1,
  msaa: 4,
  fps: 30,
  maxDelta: 0.12,
  visibilityThreshold: 0.01,
  portraitRatio: 1.2,
  edgeStrength: 4.5,
  edgeThickness: 1.2,
  edgeGlow: 0,
  faceSize: 1536,
  fontLoad: "900 1000px Unbounded",
  choreographyPeriod: CHOREOGRAPHY_TIMING.period,
  choreographyIdle: CHOREOGRAPHY_TIMING.idle,
  choreographyStart: CHOREOGRAPHY_TIMING.start,
};
// 공통 재생 배율을 적용한다. 각 모션의 호흡은 독립된 시간표로 조절한다.
const MOTION_RATE = MOTION_CONFIG.rate;
/* 03. 재생 상태와 텍스처 캐시 */
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
// 원래 큐브의 텍스처와 실루엣 품질을 유지한다.
const FACE_SIZE = MOTION_CONFIG.faceSize;
const TILE_SIZE = FACE_SIZE / 3;
const MOTION_DPR = Math.min(devicePixelRatio, MOTION_CONFIG.maxDpr);
const faceCanvases = new Map();
const faceMaps = new Map();
const faces = {
  "0,0,1": { letter: "P", up: [0, 1, 0] },
  "1,0,0": { letter: "I", up: [0, 1, 0] },
  "0,0,-1": { letter: "E", up: [0, 1, 0] },
  "-1,0,0": { letter: "C", up: [0, 1, 0] },
  "0,1,0": { letter: "E", up: [0, 0, -1] },
  "0,-1,0": { letter: "S", up: [0, 0, 1] },
};
/* 04. 면 텍스처 및 공통 렌더러 */
function faceCanvas(letter, turn = 0, inverted = false) {
  const key = `${letter}:${turn}:${inverted}`;
  if (faceCanvases.has(key)) return faceCanvases.get(key);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_SIZE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = inverted ? "#ffffff" : "#000000";
  ctx.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  ctx.translate(FACE_SIZE / 2, FACE_SIZE / 2);
  ctx.rotate((turn * Math.PI) / 2);
  ctx.fillStyle = inverted ? "#000000" : "#ffffff";
  ctx.font = `900 ${(FACE_SIZE * 1000) / 1536}px Unbounded`;
  drawCenteredText(ctx, letter, 0, 0);
  faceCanvases.set(key, canvas);
  return canvas;
}
function mapFrom(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  return map;
}
function faceMap(letter, turn) {
  const key = `${letter}:${turn}`;
  if (!faceMaps.has(key)) faceMaps.set(key, mapFrom(faceCanvas(letter, turn)));
  return faceMaps.get(key);
}
function setup(canvas) {
  const inverted = canvas.dataset.palette === "inverse";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(inverted ? "#f7f7f7" : "#080808");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(
    canvas.id === "choreographyMotion"
      ? MOTION_DPR
      : canvas.id === "piecesMotion"
        ? MOTION_CONFIG.reassembleDpr
        : Math.max(MOTION_DPR, MOTION_CONFIG.minDpr),
  );
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 100);
  camera.position.set(3, 2.5, 8);
  camera.lookAt(0, 0, 0);
  const group = new THREE.Group();
  scene.add(group);
  const target = new THREE.WebGLRenderTarget(1, 1, {
    samples: MOTION_CONFIG.msaa,
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const outline = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
  if (canvas.id !== "choreographyMotion") {
    outline.downSampleRatio = MOTION_CONFIG.outlineDownsample;
    outline.renderTargetMaskBuffer.samples = MOTION_CONFIG.msaa;
  }
  outline.edgeStrength = MOTION_CONFIG.edgeStrength;
  outline.edgeThickness = MOTION_CONFIG.edgeThickness;
  outline.edgeGlow = MOTION_CONFIG.edgeGlow;
  outline.visibleEdgeColor.set(inverted ? "#000000" : "#ffffff");
  outline.hiddenEdgeColor.set(inverted ? "#000000" : "#ffffff");
  outline.overlayMaterial.blending = THREE.CustomBlending;
  outline.overlayMaterial.blendSrc = THREE.SrcAlphaFactor;
  outline.overlayMaterial.blendDst = THREE.OneMinusSrcAlphaFactor;
  outline.overlayMaterial.blendEquation = THREE.AddEquation;
  composer.addPass(outline);
  // Reassemble의 가는 조각 외곽선에만 형태 기반 AA를 한 번 더 적용합니다.
  if (canvas.id === "piecesMotion") composer.addPass(new SMAAPass(1, 1));
  composer.addPass(new OutputPass());
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    const a = w / h,
      baseHalf =
        canvas.id === "choreographyMotion"
          ? a < MOTION_CONFIG.portraitRatio
            ? 3.85
            : 3.55
          : a < MOTION_CONFIG.portraitRatio
            ? 3.7
            : 3;
    // 세로로 긴 패널에서도 큐브가 화면 폭 안에 들어오도록 시야를 넓힌다.
    const half = baseHalf / Math.min(1, a);
    camera.left = -half * a;
    camera.right = half * a;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  canvas.dataset.framingMode = "timed";
  canvas.dataset.renderFps = "30";
  canvas.dataset.renderDpr = String(renderer.getPixelRatio());
  canvas.dataset.renderFrames = "0";
  return {
    scene,
    renderer,
    composer,
    outline,
    camera,
    group,
    canvas,
    inverted,
    visible: false,
    time: 0,
    render: () => {
      composer.render();
      canvas.dataset.renderFrames = String(Number(canvas.dataset.renderFrames) + 1);
    },
  };
}
const edgeMaterial = new THREE.LineBasicMaterial({
  color: 0x5e5e5e,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
const invertedEdgeMaterial = new THREE.LineBasicMaterial({
  color: 0xa1a1a1,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
function edgeLines(geometry, inverted = false) {
  return new THREE.LineSegments(geometry, inverted ? invertedEdgeMaterial : edgeMaterial);
}
/* 05. 전개도 구성과 시간표 */
function makeNet() {
  const obj = setup(document.querySelector("#netMotion"));
  const planeGeometry = new THREE.PlaneGeometry(1, 1);
  const lines = [];
  for (let i = 0; i <= 3; i++) {
    const c = i / 3 - 0.5;
    lines.push(c, -0.5, 0.001, c, 0.5, 0.001, -0.5, c, 0.001, 0.5, c, 0.001);
  }
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  const materials = [];
  let hinges = [],
    meshes = [],
    current = -1,
    root,
    netCenter,
    netSpan;
  const flatRotation = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    obj.camera.position.clone().normalize(),
  );
  function selectNet(index) {
    obj.group.clear();
    materials.splice(0).forEach((m) => m.dispose());
    hinges = [];
    const layout = CUBE_NETS[index],
      nodes = [],
      depths = [];
    meshes = [];
    const xs = layout.map((c) => c.x),
      ys = layout.map((c) => c.y);
    netCenter = [
      (Math.min(...xs) + Math.max(...xs)) / 2,
      (Math.min(...ys) + Math.max(...ys)) / 2,
    ];
    // 힌지마다 카메라를 재조정하지 않고 평면 회전 범위를 확보한다.
    netSpan =
      Math.hypot(Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1) +
      0.4;
    for (const cell of layout) {
      const node = new THREE.Group();
      if (cell.parent < 0) {
        root = node;
        obj.group.add(node);
      } else {
        const hinge = new THREE.Group();
        hinge.position.set(cell.dx * 0.5, cell.dy * 0.5, 0);
        nodes[cell.parent].add(hinge);
        node.position.set(cell.dx * 0.5, cell.dy * 0.5, 0);
        hinge.add(node);
        hinges.push({
          hinge,
          axis: cell.dx ? "y" : "x",
          sign: cell.dx || -cell.dy,
        });
      }
      depths.push(cell.parent < 0 ? 0 : depths[cell.parent] + 1);
      nodes.push(node);
      const identity = faces[cell.n.join(",")];
      // 접힌 상태에서 각 글자가 원래 면의 방향을 갖도록 맞춘다.
      const turn = Math.round(
        Math.atan2(dot(identity.up, cell.u), dot(identity.up, cell.v)) / (Math.PI / 2),
      );
      const material = new THREE.MeshBasicMaterial({
        map: faceMap(identity.letter, turn),
        side: THREE.DoubleSide,
      });
      materials.push(material);
      const plane = new THREE.Mesh(planeGeometry, material);
      node.add(plane);
      meshes.push(plane);
      node.add(edgeLines(gridGeometry));
    }
    // 분기 경로와 바깥쪽 접힘 순서로 전개 리듬을 바꾼다.
    const ordered = hinges
      .map((h, i) => ({ h, i, depth: depths[i + 1] }))
      .sort((a, b) => (index % 2 ? b.depth - a.depth : a.depth - b.depth));
    ordered.forEach(({ h }, rank) => (h.rank = rank));
    obj.outline.selectedObjects = meshes;
    current = index;
    obj.canvas.dataset.netIndex = String(index + 1);
    obj.canvas.dataset.netCount = String(CUBE_NETS.length);
  }
  obj.update = (t) => {
    const index = Math.floor(t / NET_PERIOD) % CUBE_NETS.length;
    if (index !== current) selectNet(index);
    const phase = t % NET_PERIOD;
    hinges.forEach(
      ({ hinge, axis, sign, rank }) => (hinge.rotation[axis] = sign * netHinge(phase, rank)),
    );
    const open =
      cue(phase, NET_TIMING.flatStart, NET_TIMING.flatEnd) *
      (1 - cue(phase, NET_TIMING.foldStart, NET_TIMING.foldEnd));
    const closed = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.08, Math.sin(t * 0.25) * 0.22, -0.06),
    );
    const roll =
      (index % 2 ? 1 : -1) *
      Math.PI *
      0.9 *
      cue(phase, NET_TIMING.spinStart, NET_TIMING.spinEnd) *
      (1 - cue(phase, NET_TIMING.foldStart, NET_TIMING.foldEnd));
    obj.group.quaternion
      .copy(closed)
      .slerp(flatRotation, open)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    // 11개 전개도가 같은 큐브 중심으로 접히도록 정렬한다.
    const alignment =
      framingCue(phase, NET_TIMING.flatStart, NET_TIMING.flatEnd) *
      (1 - framingCue(phase, NET_TIMING.foldStart, NET_TIMING.foldEnd));
    root.position.set(
      -netCenter[0] * alignment,
      -netCenter[1] * alignment,
      0.5 * (1 - alignment),
    );
    frameByScore(obj, netFraming(phase), [1.8, 1.8], [netSpan, netSpan], 2.7);
    obj.canvas.dataset.motionState =
      phase < NET_TIMING.openStart || phase > NET_TIMING.foldEnd
        ? "folded"
        : phase < NET_TIMING.flatEnd
          ? "peeling"
          : phase < NET_TIMING.foldStart
            ? "rotating"
            : "folding";
  };
  return obj;
}
/* 06. 27개 조각 구성과 시간표 */
function makePieces(canvas = document.querySelector("#piecesMotion")) {
  const obj = setup(canvas),
    cubes = [],
    meshes = [];
  const geometry = new THREE.BoxGeometry(1, 1, 1),
    edges = new THREE.EdgesGeometry(geometry);
  const flatRotation = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    obj.camera.position.clone().normalize(),
  );
  const internal = new THREE.MeshBasicMaterial({
      color: obj.inverted ? 0xffffff : 0x000000,
    }),
    tiles = {};
  for (const [name, letter] of Object.entries({
    front: "P",
    right: "I",
    back: "E",
    left: "C",
    top: "E",
    bottom: "S",
  })) {
    tiles[name] = [];
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = TILE_SIZE;
        canvas
          .getContext("2d")
          .drawImage(
            faceCanvas(letter, 0, obj.inverted),
            c * TILE_SIZE,
            r * TILE_SIZE,
            TILE_SIZE,
            TILE_SIZE,
            0,
            0,
            TILE_SIZE,
            TILE_SIZE,
          );
        const map = mapFrom(canvas);
        map.anisotropy = obj.renderer.capabilities.getMaxAnisotropy();
        tiles[name].push(new THREE.MeshBasicMaterial({ map }));
      }
  }
  // 원래 큐브 생성과 같은 면 순서 및 타일 매핑을 사용한다.
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        const materials = [
          x === 1 ? tiles.right[(1 - y) * 3 + (1 - z)] : internal,
          x === -1 ? tiles.left[(1 - y) * 3 + (z + 1)] : internal,
          y === 1 ? tiles.top[(z + 1) * 3 + (x + 1)] : internal,
          y === -1 ? tiles.bottom[(1 - z) * 3 + (x + 1)] : internal,
          z === 1 ? tiles.front[(1 - y) * 3 + (x + 1)] : internal,
          z === -1 ? tiles.back[(1 - y) * 3 + (1 - x)] : internal,
        ];
        const g = new THREE.Group(),
          mesh = new THREE.Mesh(geometry, materials);
        g.add(mesh);
        g.add(edgeLines(edges, obj.inverted));
        obj.group.add(g);
        meshes.push(mesh);
        cubes.push({ g, x, y, z });
      }
  obj.outline.selectedObjects = meshes;
  obj.cubes = cubes;
  obj.meshes = meshes;
  obj.canvas.dataset.pieceCount = String(cubes.length);
  obj.update = (t) => {
    const phase = t % PIECE_PERIOD,
      portrait = obj.canvas.clientWidth / obj.canvas.clientHeight < MOTION_CONFIG.portraitRatio;
    cubes.forEach((cell, i) => {
      const pose = piecePose(cell, i, phase, portrait);
      cell.g.position.fromArray(pose.position);
      cell.g.rotation.set(...pose.rotation);
    });
    const facing = cue(phase, 4, 6.8) * (1 - cue(phase, 15, 19.8));
    obj.group.quaternion.identity().slerp(flatRotation, facing);
    frameByScore(obj, pieceFraming(phase), [4.6, 4.6], portrait ? [7.2, 11] : [11, 7.2], 1.1);
    obj.canvas.dataset.motionState = pieceStage(phase);
  };

  return obj;
}

// 정육면체 형태와 원래 외곽선을 유지한다. 9개 큐브는 6개의 면 아틀라스를 공유한다.
/* 07. 9개 큐브 구성과 시간표 */
function makeChoreography() {
  const obj = makePieces(document.querySelector("#choreographyMotion"));
  obj.camera.position.set(5, 4, 8);
  obj.camera.lookAt(0, 0, 0);
  const minis = [],
    miniMeshes = [],
    geometry = new THREE.BoxGeometry(3, 3, 3);
  const moves = ["R", "U", "F'", "L", "D", "B", "R'", "U'", "F", "L'", "B", "D'"];
  const states = Array.from({ length: 9 }, (_, i) => {
    const state = createFacelets();
    // 인터랙티브 큐브의 회전 모델로 각 문양이 실제 가능한 상태를 갖게 한다.
    for (let j = 0; j < 5 + i; j++) rotateFacelets(state, moves[(i * 5 + j) % moves.length]);
    return state;
  });
  const faceNames = ["right", "left", "top", "bottom", "front", "back"];
  const letters = {
    front: "P",
    right: "I",
    back: "E",
    left: "C",
    top: "E",
    bottom: "S",
  };
  const facePixels = 384,
    atlasPixels = facePixels * 3,
    tilePixels = facePixels / 3;
  const materials = faceNames.map((face) => {
    const atlas = document.createElement("canvas");
    atlas.width = atlas.height = atlasPixels;
    const ctx = atlas.getContext("2d");
    ctx.fillStyle = obj.inverted ? "#fff" : "#000";
    ctx.fillRect(0, 0, atlasPixels, atlasPixels);
    states.forEach((state, i) => {
      const left = (i % 3) * facePixels,
        top = Math.floor(i / 3) * facePixels;
      for (const tile of projectFace(state, face)) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(
          left + tile.col * tilePixels,
          top + tile.row * tilePixels,
          tilePixels,
          tilePixels,
        );
        ctx.clip();
        ctx.translate(
          left + (tile.col + 0.5) * tilePixels,
          top + (tile.row + 0.5) * tilePixels,
        );
        ctx.transform(tile.ux, tile.uy, tile.vx, tile.vy, 0, 0);
        ctx.drawImage(
          faceCanvas(letters[tile.face], 0, obj.inverted),
          (tile.tileIndex % 3) * TILE_SIZE,
          Math.floor(tile.tileIndex / 3) * TILE_SIZE,
          TILE_SIZE,
          TILE_SIZE,
          -tilePixels / 2,
          -tilePixels / 2,
          tilePixels,
          tilePixels,
        );
        ctx.restore();
      }
    });
    const map = mapFrom(atlas);
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.anisotropy = obj.renderer.capabilities.getMaxAnisotropy();
    return new THREE.MeshBasicMaterial({ map });
  });
  const subdivisions = [];
  for (const axis of [0, 1, 2])
    for (const side of [-1, 1]) {
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3;
      for (const offset of [-0.5, 0.5])
        for (const direction of [0, 1]) {
          const a = [0, 0, 0],
            b = [0, 0, 0];
          a[axis] = b[axis] = side * 1.501;
          a[direction ? u : v] = b[direction ? u : v] = offset;
          a[direction ? v : u] = -1.5;
          b[direction ? v : u] = 1.5;
          subdivisions.push(...a, ...b);
        }
    }
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute("position", new THREE.Float32BufferAttribute(subdivisions, 3));
  const edgeGeometry = new THREE.EdgesGeometry(geometry);
  const direction = obj.camera.position.clone().normalize(),
    right = new THREE.Vector3().crossVectors(obj.camera.up, direction).normalize(),
    up = new THREE.Vector3().crossVectors(direction, right).normalize();
  for (let i = 0; i < 9; i++) {
    const miniGeometry = geometry.clone(),
      uv = miniGeometry.attributes.uv;
    for (let vertex = 0; vertex < uv.count; vertex++)
      uv.setXY(
        vertex,
        ((i % 3) * facePixels + 0.5 + uv.getX(vertex) * (facePixels - 1)) / atlasPixels,
        ((2 - Math.floor(i / 3)) * facePixels + 0.5 + uv.getY(vertex) * (facePixels - 1)) /
          atlasPixels,
      );
    const g = new THREE.Group(),
      mesh = new THREE.Mesh(miniGeometry, materials);
    g.add(mesh, edgeLines(edgeGeometry, obj.inverted), edgeLines(gridGeometry, obj.inverted));
    obj.group.add(g);
    const center = right
      .clone()
      .multiplyScalar(((i % 3) - 1) * 2.2)
      .addScaledVector(up, (1 - Math.floor(i / 3)) * 2.2);
    g.position.copy(center);
    g.scale.setScalar(0);
    g.visible = false;
    const angles = [
      [-0.18, -0.4, 0.11],
      [0.16, 0.17, -0.08],
      [-0.08, 0.5, 0.14],
      [0.22, -0.22, -0.14],
      [-0.12, 0.3, 0.05],
      [0.16, -0.46, -0.1],
      [-0.16, 0.15, 0.16],
      [0.12, 0.46, -0.11],
      [-0.2, -0.2, 0.1],
    ][i];
    minis.push({ g, center, angles });
    miniMeshes.push(mesh);
  }
  // 글자가 있는 바깥 면을 카메라로 향하게 해 빈 내부 면의 노출을 줄인다.
  obj.cubes.forEach((cell, i) => {
    const { x, y, z } = cell;
    const normal = new THREE.Vector3(
      ...(z === 1
        ? [0, 0, 1]
        : x === 1
          ? [1, 0, 0]
          : y === 1
            ? [0, 1, 0]
            : z === -1
              ? [0, 0, -1]
              : x === -1
                ? [-1, 0, 0]
                : y === -1
                  ? [0, -1, 0]
                  : [0, 0, 1]),
    );
    const aim = direction
      .clone()
      .addScaledVector(right, Math.sin(i * 1.7) * 0.28)
      .addScaledVector(up, Math.cos(i * 0.9) * 0.22)
      .normalize();
    cell.presentation = new THREE.Quaternion()
      .setFromUnitVectors(normal, aim)
      .multiply(new THREE.Quaternion().setFromAxisAngle(normal, Math.sin(i * 0.8) * 0.13));
  });
  const originalMeshes = obj.meshes,
    allMeshes = [...originalMeshes, ...miniMeshes];
  const temp = new THREE.Vector3(),
    turnQuaternion = new THREE.Quaternion(),
    axis = new THREE.Vector3(0, 1, 0);
  const ease = (x) => {
    x = Math.max(0, Math.min(1, x));
    return x * x * x * (x * (x * 6 - 15) + 10);
  };
  const transition = (t, a, b) => ease((t - a) / (b - a));
  const arrayAngle = (elapsed) => {
    const duration = 0.95,
      speed = 0.32,
      u = Math.max(0, Math.min(1, elapsed / duration));
    // 에르미트 보정으로 빠른 회전과 느린 회전의 각도·속도·가속도를 연결한다.
    return (
      Math.PI * 2.5 * ease(u) +
      speed * duration * u ** 3 * (-3 * u * u + 7 * u - 4) +
      speed * Math.max(0, elapsed - duration)
    );
  };
  obj.canvas.dataset.projection = "3d-orthographic";
  obj.canvas.dataset.framingMode = "fixed";
  obj.canvas.dataset.cubeCount = "9";
  obj.canvas.dataset.patternCount = "9";
  obj.canvas.dataset.spinTurns = "1.25";
  const identity = new THREE.Quaternion(),
    dock = new THREE.Vector3(),
    spreadPose = new THREE.Vector3();
  const CHOREOGRAPHY_PERIOD = MOTION_CONFIG.choreographyPeriod;
  obj.update = (t) => {
    // 분해와 느린 회전의 여유를 늘리고, 재조립 뒤 추가 회전 없이 끝맺는다.
    const p = t % CHOREOGRAPHY_PERIOD;
    const spin = transition(p, 0.65, 1.5) * 1.09 - transition(p, 1.5, 1.82) * 0.09;
    const score = CHOREOGRAPHY_TIMING;
    const grid = transition(p, score.gridStart, score.gridEnd);
    const appear = transition(p, score.appearStart, score.gridEnd);
    const closing = p >= score.closeStart;
    const topTurn = (spin * Math.PI) / 2;
    obj.group.scale.setScalar(1);
    obj.group.rotation.set(0, 0, 0);

    minis.forEach(({ g, angles, center }, i) => {
      const start = score.spinStart + i * 0.055,
        angle = arrayAngle(p - start);
      const rx = angles[0] * appear + (i % 3 === 0 ? angle : 0),
        ry = angles[1] * appear + (i % 3 !== 0 ? angle : 0),
        rz = angles[2] * appear + (i % 3 === 2 ? angle * 0.15 : 0);
      if (i === 0) obj.canvas.dataset.arrayAngle = angle.toFixed(6);
      g.rotation.set(rx, ry, rz);
      g.position.copy(center);
      let scale = appear;
      if (closing) {
        // 가운데부터 곡선으로 수렴하고 쿼터니언의 최단 경로로 방향을 정렬한다.
        const column = i % 3,
          row = Math.floor(i / 3),
          delay = (Math.abs(column - 1) + Math.abs(row - 1)) * 0.07;
        const arrive = transition(p, score.arriveStart + delay, score.arriveEnd + delay),
          arc = Math.sin(arrive * Math.PI);
        dock.set((Math.floor(i / 3) - 1) * 1.18, ((i % 3) - 1) * 1.5, 0);
        g.position
          .lerp(dock, arrive)
          .addScaledVector(right, arc * (column - 1) * 0.35)
          .addScaledVector(up, arc * (1 - row) * 0.25)
          .addScaledVector(direction, arc * (i % 2 ? -0.28 : 0.28));
        g.quaternion.slerp(identity, arrive);
        scale =
          1 - transition(p, score.shrinkStart + delay * 0.3, score.shrinkEnd + delay * 0.3);
      }
      g.scale.setScalar(0.35 * Math.max(0.001, scale));
      g.visible = scale > 0.002;
    });

    let maxAssemblyError = 0;
    obj.cubes.forEach((cell, i) => {
      const { x, y, z, g } = cell,
        group = minis[Math.floor(i / 3)];
      let scale;
      if (!closing) {
        const layer = y === 1 ? topTurn : 0;
        turnQuaternion.setFromAxisAngle(axis, layer);
        const home = temp.set(x, y, z).applyQuaternion(turnQuaternion).clone();
        const theta = i * 2.399963,
          radius = 2.75 + (i % 4) * 0.2;
        const cloud = new THREE.Vector3(
          Math.cos(theta) * radius,
          Math.sin(theta) * radius * 0.76,
          Math.sin(theta * 0.65) * 1.3,
        );
        const fly = transition(
          p,
          score.scatterStart + (i % 3) * 0.06,
          score.scatterEnd + (i % 3) * 0.06,
        );
        g.position.copy(home).lerp(cloud, fly).lerp(group.center, grid);
        g.quaternion.copy(turnQuaternion).slerp(cell.presentation, fly * (1 - grid));
        scale = (1 - appear) * (1 - 0.32 * fly);
      } else {
        // 조각을 이동시킨 뒤 확대하고 기존 큐브를 먼저 줄여 실루엣 중첩을 피한다.
        const delay = (z + 1) * 0.035;
        const travel = transition(p, score.travelStart + delay, score.travelEnd + delay);
        const grow = transition(p, score.growStart + delay, score.growEnd + delay);
        const planar = transition(p, score.planarStart, score.planarEnd);
        const join = transition(
          p,
          score.joinStart + (y + 1) * 0.105,
          score.joinEnd + (y + 1) * 0.105,
        );
        // 세 층을 최종 방향 그대로 결합해 끝부분의 추가 회전을 없앤다.
        turnQuaternion.copy(identity);
        // 각 층의 아홉 조각을 먼저 맞춘 뒤 세 층을 순서대로 결합한다.
        const spacing = 1 + 0.13 * (1 - planar);
        spreadPose
          .set(x * spacing, y * (1 + 0.5 * (1 - join)), z * spacing)
          .applyQuaternion(turnQuaternion);
        g.position.copy(group.g.position).lerp(spreadPose, travel);
        g.quaternion.copy(group.g.quaternion).slerp(turnQuaternion, travel);
        scale = grow;
        maxAssemblyError = Math.max(
          maxAssemblyError,
          g.position.distanceTo(temp.set(x, y, z)),
          g.quaternion.angleTo(identity),
          Math.abs(1 - scale),
        );
      }
      // 전환 중 비균일 크기 변형·투명도 교차·카메라 재조정을 사용하지 않는다.
      g.scale.setScalar(Math.max(0.001, scale));
      g.visible = scale > 0.002;
    });
    const originalsVisible = obj.cubes.some(({ g }) => g.visible),
      minisVisible = minis.some(({ g }) => g.visible);
    const selection = originalsVisible
      ? minisVisible
        ? allMeshes
        : originalMeshes
      : miniMeshes;
    if (obj.outline.selectedObjects !== selection) obj.outline.selectedObjects = selection;
    obj.canvas.dataset.motionState =
      p < score.start
        ? "assembled"
        : p < score.scatterStart
          ? "twist"
          : p < score.gridStart
            ? "scatter"
            : p < score.gridEnd
              ? "to-array"
              : p < score.spinEnd
                ? "array-spin"
                : p < score.closeStart
                  ? "array-glide"
                  : p < score.arriveEnd
                    ? "converge"
                    : p < score.planarStart
                      ? "handoff"
                      : p < score.joinStart
                        ? "plate-align"
                        : p < score.idle
                          ? "layer-join"
                          : "assembled";
    obj.canvas.dataset.scatterDuration = String(
      (score.gridStart - score.scatterStart) / MOTION_RATE,
    );
    obj.canvas.dataset.glideDuration = String((score.closeStart - score.spinEnd) / MOTION_RATE);
    obj.canvas.dataset.loopTime = (p / MOTION_RATE).toFixed(3);
    obj.canvas.dataset.loopDuration = String(CHOREOGRAPHY_PERIOD / MOTION_RATE);
    obj.canvas.dataset.assemblyError = closing ? maxAssemblyError.toFixed(6) : "0";
  };

  return obj;
}

/* 08. 시간 기반 프레이밍 */
function frameByScore(obj, progress, closedSpan, openSpan, maxScale) {
  const width = obj.camera.right - obj.camera.left,
    height = obj.camera.top - obj.camera.bottom;
  const fit = (span) => Math.min(maxScale, (width * 0.82) / span[0], (height * 0.77) / span[1]);
  const closed = fit(closedSpan),
    open = fit(openSpan);
  // 변화하는 형상 대신 시간표로 표시 범위를 보간해 중심이 흔들리지 않게 한다.
  const scale = 1 / (1 / closed + (1 / open - 1 / closed) * progress);
  obj.group.scale.setScalar(scale);
  obj.group.position.set(0, 0, 0);
  obj.canvas.dataset.frameScale = scale.toFixed(5);
}
/* 09. 관찰자·렌더 루프 초기화 */
async function init() {
  await document.fonts.load(MOTION_CONFIG.fontLoad);
  await document.fonts.ready;
  document.documentElement.dataset.motionReady = "true";
  // 화면에 진입한 패널만 초기화하고 화면 밖에서는 렌더 루프를 중단한다.
  const objects = new Map();
  let raf = 0,
    last = 0,
    previousFrame = 0;
  const render = (obj) => {
    obj.update(reduced.matches ? (obj.canvas.id === "choreographyMotion" ? 0 : 4.8) : obj.time);
    obj.render();
    obj.lastStage = obj.canvas.dataset.motionState;
  };
  function start() {
    if (
      !raf &&
      !reduced.matches &&
      !document.hidden &&
      [...objects.values()].some((o) => o.visible)
    ) {
      last = performance.now();
      previousFrame = last;
      raf = requestAnimationFrame(animate);
    }
  }
  function animate(now) {
    raf = 0;
    if (document.hidden || reduced.matches) return;
    const visible = [...objects.values()].filter((o) => o.visible);
    if (!visible.length) return;
    if (now - previousFrame >= 1000 / MOTION_CONFIG.fps - 1) {
      const dt = Math.min((now - last) / 1000, MOTION_CONFIG.maxDelta);
      last = now;
      previousFrame = now;
      visible.forEach((o) => {
        o.time += dt * MOTION_RATE;
        const choreography = o.canvas.id === "choreographyMotion";
        const phase = o.time % (choreography ? MOTION_CONFIG.choreographyPeriod : PIECE_PERIOD);
        const idle = choreography
          ? phase < MOTION_CONFIG.choreographyStart || phase >= MOTION_CONFIG.choreographyIdle
          : phase <= 0.3 || phase >= 21.6;
        if (o.canvas.id !== "netMotion" && idle && o.lastStage === "assembled") return;
        render(o);
      });
    }
    raf = requestAnimationFrame(animate);
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        let obj = objects.get(entry.target);
        if (entry.isIntersecting && !obj) {
          try {
            obj =
              entry.target.id === "netMotion"
                ? makeNet()
                : entry.target.id === "choreographyMotion"
                  ? makeChoreography()
                  : makePieces();
            objects.set(entry.target, obj);
          } catch (error) {
            console.error("PIECES motion unavailable", error);
          }
        }
        if (obj) {
          obj.visible = entry.isIntersecting;
          obj.canvas.dataset.renderActive = String(obj.visible && !document.hidden);
          if (obj.visible) render(obj);
        }
      });
      start();
    },
    { threshold: MOTION_CONFIG.visibilityThreshold },
  );
  document
    .querySelectorAll(".motion-panel canvas")
    .forEach((canvas) => observer.observe(canvas));
  reduced.addEventListener("change", () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    objects.forEach((o) => {
      if (o.visible) render(o);
    });
    start();
  });
  document.addEventListener("visibilitychange", () => {
    objects.forEach(
      (o) => (o.canvas.dataset.renderActive = String(o.visible && !document.hidden)),
    );
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else start();
  });
}
/* 10. 최초 실행 */
init();
