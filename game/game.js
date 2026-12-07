(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (edge0, edge1, value) => {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const distance2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  const SAVE_KEY = "tidebound-island-save-v1";
  const canvas = $("#scene");
  const ctx = canvas.getContext("2d", { alpha: false });
  const introOverlay = $("#introOverlay");
  const helpOverlay = $("#helpOverlay");
  const endOverlay = $("#endOverlay");
  const confirmOverlay = $("#confirmOverlay");
  const toast = $("#toast");
  const worldTip = $("#worldTip");
  const dayWash = $("#dayWash");

  const TOOL_INFO = {
    collect: ["采集", "点击椰树或礁石，收集建造材料。"],
    till: ["开垦", "点击草地里的空菜畦，翻出松软的土壤。"],
    plant: ["播种", "点击已开垦的空菜畦，种下一粒种子。"],
    water: ["浇水", "点击菜苗浇水。湿润的土壤才会让作物生长。"],
    build: ["建造", "点击木屋图纸或海边烽火，投入材料施工。"],
    harvest: ["收获", "点击成熟的蔬菜，把收成装进篮子。"],
  };

  const CROP_DEFS = {
    carrot: {
      name: "胡萝卜",
      growSeconds: 45,
      seedColor: "#df9a54",
      yield: 2,
    },
    tomato: {
      name: "小番茄",
      growSeconds: 55,
      seedColor: "#ca5a48",
      yield: 3,
    },
    pumpkin: {
      name: "南瓜",
      growSeconds: 70,
      seedColor: "#df853d",
      yield: 4,
    },
  };

  const HOUSE_COSTS = [
    { wood: 6, stone: 0, name: "搭建风雨棚", next: "风雨棚" },
    { wood: 9, stone: 3, name: "围起木墙", next: "木屋" },
    { wood: 14, stone: 6, name: "扩建海岛小屋", next: "海岛小屋" },
  ];
  const BEACON_COST = { wood: 10, stone: 5 };

  const PALM_DEFS = [
    { id: "palm-0", x: -6.05, z: 1.15, scale: 1.02 },
    { id: "palm-1", x: 5.45, z: 0.25, scale: 0.92 },
    { id: "palm-2", x: -5.15, z: 4.55, scale: 0.84 },
    { id: "palm-3", x: 5.25, z: 3.85, scale: 1.05 },
    { id: "palm-4", x: 0.15, z: 6.65, scale: 0.88 },
  ];

  const ROCK_DEFS = [
    { id: "rock-0", x: -5.65, z: -3.6, scale: 1.2 },
    { id: "rock-1", x: 5.85, z: -3.15, scale: 0.98 },
    { id: "rock-2", x: -3.75, z: 5.95, scale: 0.87 },
    { id: "rock-3", x: 6.25, z: 4.85, scale: 0.9 },
  ];

  const PLOT_DEFS = [
    { x: 1.45, z: -2.0, rot: 0.08 },
    { x: 2.82, z: -2.02, rot: -0.04 },
    { x: 4.18, z: -1.98, rot: 0.03 },
    { x: 1.46, z: -0.68, rot: -0.03 },
    { x: 2.84, z: -0.65, rot: 0.05 },
    { x: 4.2, z: -0.62, rot: -0.05 },
  ];

  const HOUSE = { x: -2.75, z: -1.25, rot: 0.16 };
  const BARREL = { x: -0.62, z: 1.12 };
  const CAMPFIRE = { x: -3.05, z: 1.22 };
  const CRATE = { x: 1.8, z: 5.72 };
  const BEACON = { x: 4.92, z: 5.65 };

  const COLORS = {
    sand: "#dec990",
    sandDeep: "#bc9d68",
    grass: "#719858",
    grassDark: "#5d814c",
    foliage: "#5d9058",
    foliageLight: "#88ad63",
    trunk: "#86633e",
    trunkLight: "#a67c4b",
    rock: "#7d8579",
    wood: "#9f7544",
    woodLight: "#c3975b",
    roof: "#a75842",
    roofLight: "#c26d51",
    water: "#65bdc4",
    coral: "#e88362",
    cream: "#f5e9c8",
    soil: "#6c4b35",
    soilDark: "#493226",
    leaf: "#477b4a",
    gold: "#efc466",
  };

  function createPlots() {
    return PLOT_DEFS.map((plot, index) => ({
      id: `plot-${index}`,
      x: plot.x,
      z: plot.z,
      rot: plot.rot,
      tilled: false,
      crop: null,
      growth: 0,
      moisture: 0,
    }));
  }

  function makeDefaultState() {
    return {
      version: 1,
      day: 1,
      minute: 8 * 60,
      stamina: 100,
      wood: 2,
      stone: 0,
      water: 9,
      food: 2,
      seeds: 7,
      selectedTool: "collect",
      selectedSeed: "carrot",
      houseStage: 0,
      beaconBuilt: false,
      beaconCelebrated: false,
      crateClaimed: false,
      barrelReady: true,
      totalWood: 0,
      totalPlanted: 0,
      totalHarvested: 0,
      sound: true,
      plots: createPlots(),
      palms: PALM_DEFS.map((node) => ({ id: node.id, depleted: false })),
      rocks: ROCK_DEFS.map((node) => ({ id: node.id, depleted: false })),
      lastSaved: 0,
    };
  }

  function normalizeState(saved) {
    const base = makeDefaultState();
    if (!saved || typeof saved !== "object") return base;
    const merged = { ...base, ...saved };
    merged.plots = base.plots.map((plot, index) => ({
      ...plot,
      ...(Array.isArray(saved.plots) ? saved.plots[index] : {}),
      x: plot.x,
      z: plot.z,
      rot: plot.rot,
      tilled: Boolean(saved.plots?.[index]?.tilled),
      crop: CROP_DEFS[saved.plots?.[index]?.crop] ? saved.plots[index].crop : null,
      growth: clamp(Number(saved.plots?.[index]?.growth) || 0, 0, 100),
      moisture: clamp(Number(saved.plots?.[index]?.moisture) || 0, 0, 100),
    }));
    merged.palms = base.palms.map((palm, index) => ({
      ...palm,
      depleted: Boolean(saved.palms?.[index]?.depleted),
    }));
    merged.rocks = base.rocks.map((rock, index) => ({
      ...rock,
      depleted: Boolean(saved.rocks?.[index]?.depleted),
    }));
    merged.minute = clamp(Number(merged.minute) || 480, 0, 1439.9);
    merged.day = Math.max(1, Number(merged.day) || 1);
    merged.stamina = clamp(Number(merged.stamina) || 100, 0, 100);
    merged.wood = Math.max(0, Number(merged.wood) || 0);
    merged.stone = Math.max(0, Number(merged.stone) || 0);
    merged.water = clamp(Number(merged.water) || 0, 0, 20);
    merged.food = Math.max(0, Number(merged.food) || 0);
    merged.seeds = Math.max(0, Number(merged.seeds) || 0);
    merged.houseStage = clamp(Number(merged.houseStage) || 0, 0, 3);
    merged.totalWood = Math.max(0, Number(merged.totalWood) || 0);
    merged.totalPlanted = Math.max(0, Number(merged.totalPlanted) || 0);
    merged.totalHarvested = Math.max(0, Number(merged.totalHarvested) || 0);
    merged.selectedTool = TOOL_INFO[merged.selectedTool] ? merged.selectedTool : "collect";
    merged.selectedSeed = CROP_DEFS[merged.selectedSeed] ? merged.selectedSeed : "carrot";
    return merged;
  }

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? normalizeState(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  function saveGame() {
    if (!started) return;
    try {
      state.lastSaved = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      // A private browsing session may reject storage; the game still works in memory.
    }
  }

  const savedGame = loadSavedState();
  let state = makeDefaultState();
  let started = false;
  let paused = false;
  let resting = false;
  let previousQuestDone = [false, false, false, false, false];
  let lastFrame = performance.now();
  let lastHudUpdate = 0;
  let lastSaveTime = 0;
  let toastTimer = 0;
  let audioContext = null;
  let ambientGain = null;
  let ambientSource = null;

  const player = {
    x: 1.05,
    z: 4.72,
    facing: 3.5,
    target: null,
    walkPhase: 0,
    moving: false,
  };
  let pendingInteraction = null;

  const camera = {
    yaw: 0.56,
    pitch: 0.55,
    distance: 24,
    targetX: 0.05,
    targetY: 0.2,
    targetZ: -0.1,
  };

  const pointer = {
    active: false,
    id: null,
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  };

  let screenWidth = 1;
  let screenHeight = 1;
  let focalLength = 1;
  let camPosition = { x: 0, y: 1, z: 1 };
  let camForward = { x: 0, y: 0, z: -1 };
  let camRight = { x: 1, y: 0, z: 0 };
  let camUp = { x: 0, y: 1, z: 0 };
  let sceneLight = 1;
  let hoveredObject = null;
  let sceneFaces = [];
  let particles = [];
  let targetPulse = 0;

  function subtract(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }

  function add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
  }

  function scaleVector(v, scalar) {
    return { x: v.x * scalar, y: v.y * scalar, z: v.z * scalar };
  }

  function dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  function cross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x,
    };
  }

  function normalize(v) {
    const length = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / length, y: v.y / length, z: v.z / length };
  }

  function hexToRgb(hex) {
    const cleaned = hex.replace("#", "");
    const value = parseInt(
      cleaned.length === 3
        ? cleaned
            .split("")
            .map((character) => character + character)
            .join("")
        : cleaned,
      16,
    );
    return {
      r: (value >> 16) & 255,
      g: (value >> 8) & 255,
      b: value & 255,
    };
  }

  function shadeHex(hex, multiplier = 1, alpha = 1) {
    const rgb = hexToRgb(hex);
    return `rgba(${Math.round(clamp(rgb.r * multiplier, 0, 255))},${Math.round(
      clamp(rgb.g * multiplier, 0, 255),
    )},${Math.round(clamp(rgb.b * multiplier, 0, 255))},${alpha})`;
  }

  function mixHex(a, b, t) {
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
    return `rgb(${Math.round(lerp(ca.r, cb.r, t))},${Math.round(
      lerp(ca.g, cb.g, t),
    )},${Math.round(lerp(ca.b, cb.b, t))})`;
  }

  function getTimeState() {
    const hour = (state.minute / 60) % 24;
    const dawn = smoothstep(5.25, 7.25, hour);
    const dusk = 1 - smoothstep(17.5, 20.1, hour);
    const daylight = dawn * dusk;
    const dawnGlow = hour >= 4.8 && hour < 8.2 ? 1 - Math.abs(hour - 6.6) / 1.9 : 0;
    const duskGlow =
      hour >= 15.8 && hour < 20.2 ? 1 - Math.abs(hour - 18.1) / 2.2 : 0;
    return {
      hour,
      daylight,
      glow: clamp(Math.max(dawnGlow, duskGlow), 0, 1),
    };
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    screenWidth = Math.max(1, rect.width);
    screenHeight = Math.max(1, rect.height);
    const pixelWidth = Math.round(screenWidth * dpr);
    const pixelHeight = Math.round(screenHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateCameraBasis(time) {
    const introSway = !started ? Math.sin(time * 0.16) * 0.055 : 0;
    const yaw = camera.yaw + introSway;
    camPosition = {
      x: camera.targetX + camera.distance * Math.sin(yaw) * Math.cos(camera.pitch),
      y: camera.targetY + camera.distance * Math.sin(camera.pitch),
      z: camera.targetZ + camera.distance * Math.cos(yaw) * Math.cos(camera.pitch),
    };
    const target = {
      x: camera.targetX,
      y: camera.targetY,
      z: camera.targetZ,
    };
    camForward = normalize(subtract(target, camPosition));
    camRight = normalize(cross(camForward, { x: 0, y: 1, z: 0 }));
    camUp = normalize(cross(camRight, camForward));
    focalLength = Math.min(screenWidth * 1.15, screenHeight * 1.7);
    const timeState = getTimeState();
    sceneLight = 0.53 + timeState.daylight * 0.57;
  }

  function project(point) {
    const relative = subtract(point, camPosition);
    const depth = dot(relative, camForward);
    if (depth <= 0.2) return null;
    const horizontal = dot(relative, camRight);
    const vertical = dot(relative, camUp);
    return {
      x: screenWidth * 0.5 + (horizontal * focalLength) / depth,
      y: screenHeight * 0.5 - (vertical * focalLength) / depth,
      depth,
    };
  }

  function screenToGround(x, y) {
    const ndcX = (x - screenWidth * 0.5) / focalLength;
    const ndcY = -(y - screenHeight * 0.5) / focalLength;
    const ray = normalize(
      add(camForward, add(scaleVector(camRight, ndcX), scaleVector(camUp, ndcY))),
    );
    if (Math.abs(ray.y) < 0.0001) return null;
    const t = -camPosition.y / ray.y;
    if (t <= 0) return null;
    return {
      x: camPosition.x + ray.x * t,
      z: camPosition.z + ray.z * t,
    };
  }

  function coastRadius(angle) {
    return (
      8.15 +
      Math.sin(angle * 3 + 0.8) * 0.34 +
      Math.sin(angle * 7 - 0.4) * 0.18 +
      Math.cos(angle * 11 + 1.3) * 0.08
    );
  }

  function clampToIsland(point, padding = 0.25) {
    const angle = Math.atan2(point.z, point.x);
    const maxRadius = coastRadius(angle) * 0.82 - padding;
    const radius = Math.hypot(point.x, point.z);
    if (radius <= maxRadius) return point;
    return {
      x: Math.cos(angle) * maxRadius,
      z: Math.sin(angle) * maxRadius,
    };
  }

  function pushFace(points, color, multiplier = 1, alpha = 1, outline = true) {
    const projected = [];
    let depthSum = 0;
    for (const point of points) {
      const screenPoint = project(point);
      if (!screenPoint) return;
      projected.push(screenPoint);
      depthSum += screenPoint.depth;
    }
    sceneFaces.push({
      points: projected,
      depth: depthSum / points.length,
      fill: shadeHex(color, multiplier * sceneLight, alpha),
      outline: outline && alpha > 0.9,
    });
  }

  function groundPoint(x, z, y = 0) {
    return {
      x,
      y,
      z,
    };
  }

  function rotatePoint(localX, localZ, originX, originZ, rotation) {
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    return {
      x: originX + localX * cos - localZ * sin,
      z: originZ + localX * sin + localZ * cos,
    };
  }

  function addBox(cx, cy, cz, width, height, depth, color, rotation = 0, alpha = 1) {
    const halfW = width / 2;
    const halfH = height / 2;
    const halfD = depth / 2;
    const corners = [];
    for (const y of [cy - halfH, cy + halfH]) {
      for (const [x, z] of [
        [-halfW, -halfD],
        [halfW, -halfD],
        [halfW, halfD],
        [-halfW, halfD],
      ]) {
        const rotated = rotatePoint(x, z, cx, cz, rotation);
        corners.push({ x: rotated.x, y, z: rotated.z });
      }
    }
    const [a, b, c, d, e, f, g, h] = corners;
    pushFace([a, b, c, d], color, 0.68, alpha);
    pushFace([e, h, g, f], color, 0.77, alpha);
    pushFace([a, e, f, b], color, 0.88, alpha);
    pushFace([d, c, g, h], color, 0.74, alpha);
    pushFace([b, f, g, c], color, 0.96, alpha);
    pushFace([a, d, h, e], color, 1.09, alpha);
  }

  function addCylinder(cx, baseY, cz, height, bottomRadius, topRadius, color, sides = 7, rotation = 0) {
    const bottom = [];
    const top = [];
    for (let i = 0; i < sides; i += 1) {
      const angle = (i / sides) * Math.PI * 2 + rotation;
      bottom.push({
        x: cx + Math.cos(angle) * bottomRadius,
        y: baseY,
        z: cz + Math.sin(angle) * bottomRadius,
      });
      top.push({
        x: cx + Math.cos(angle) * topRadius,
        y: baseY + height,
        z: cz + Math.sin(angle) * topRadius,
      });
    }
    for (let i = 0; i < sides; i += 1) {
      const next = (i + 1) % sides;
      const multiplier = 0.78 + Math.sin((i / sides) * Math.PI * 2 + 0.3) * 0.12;
      pushFace([bottom[i], bottom[next], top[next], top[i]], color, multiplier);
    }
    pushFace(top, color, 1.03);
  }

  function addLowPolySphere(cx, cy, cz, rx, ry, rz, color, segments = 8, rings = 4) {
    const vertices = [];
    for (let ring = 0; ring <= rings; ring += 1) {
      const phi = (ring / rings) * Math.PI;
      const ringVertices = [];
      for (let segment = 0; segment < segments; segment += 1) {
        const theta = (segment / segments) * Math.PI * 2;
        ringVertices.push({
          x: cx + Math.sin(phi) * Math.cos(theta) * rx,
          y: cy + Math.cos(phi) * ry,
          z: cz + Math.sin(phi) * Math.sin(theta) * rz,
        });
      }
      vertices.push(ringVertices);
    }
    for (let ring = 0; ring < rings; ring += 1) {
      for (let segment = 0; segment < segments; segment += 1) {
        const next = (segment + 1) % segments;
        const multiplier = 0.72 + (ring / rings) * 0.34 + Math.sin(segment * 2) * 0.025;
        if (ring === 0) {
          pushFace(
            [vertices[ring][segment], vertices[ring + 1][next], vertices[ring + 1][segment]],
            color,
            multiplier,
          );
        } else if (ring === rings - 1) {
          pushFace(
            [vertices[ring][segment], vertices[ring][next], vertices[ring + 1][segment]],
            color,
            multiplier,
          );
        } else {
          pushFace(
            [
              vertices[ring][segment],
              vertices[ring][next],
              vertices[ring + 1][next],
              vertices[ring + 1][segment],
            ],
            color,
            multiplier,
          );
        }
      }
    }
  }

  function addGroundDisc(x, z, radiusX, radiusZ, color, alpha = 1, y = 0.035) {
    const points = [];
    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * Math.PI * 2;
      points.push({
        x: x + Math.cos(angle) * radiusX,
        y,
        z: z + Math.sin(angle) * radiusZ,
      });
    }
    const projected = points.map(project).filter(Boolean);
    if (projected.length !== points.length) return;
    ctx.beginPath();
    projected.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.fillStyle = shadeHex(color, sceneLight, alpha);
    ctx.fill();
  }

  function addGroundPolygon(points, color, alpha = 1, stroke = null) {
    const projected = points.map(project).filter(Boolean);
    if (projected.length !== points.length) return;
    ctx.beginPath();
    projected.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.fillStyle = shadeHex(color, sceneLight, alpha);
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawBackdrop(time) {
    const timeState = getTimeState();
    const daylight = timeState.daylight;
    const glow = timeState.glow;
    const skyTop = mixHex("#0b2434", "#6eb7c1", daylight);
    const skyBottomBase = mixHex("#1e4650", "#c6e1c5", daylight);
    const skyBottom = mixHex(skyBottomBase, "#f0a481", glow * 0.7);
    const gradient = ctx.createLinearGradient(0, 0, 0, screenHeight);
    gradient.addColorStop(0, skyTop);
    gradient.addColorStop(0.36, mixHex(skyTop, skyBottom, 0.54));
    gradient.addColorStop(0.66, skyBottom);
    gradient.addColorStop(1, skyBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, screenWidth, screenHeight);

    if (daylight < 0.74) {
      const starAlpha = (1 - daylight) * 0.72;
      for (const star of stars) {
        const x = star.x * screenWidth;
        const y = star.y * screenHeight * 0.45;
        ctx.beginPath();
        ctx.arc(x, y, star.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245,240,210,${(0.28 + star.alpha) * starAlpha})`;
        ctx.fill();
      }
    }

    const arc = clamp((timeState.hour - 5.7) / 12.7, 0, 1);
    const sunX = lerp(screenWidth * 0.08, screenWidth * 0.92, arc);
    const sunY = screenHeight * 0.34 - Math.sin(arc * Math.PI) * screenHeight * 0.22;
    const sunVisible = timeState.hour >= 5.2 && timeState.hour <= 19.4;
    if (sunVisible) {
      const radius = clamp(screenWidth * 0.034, 22, 56);
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, radius * 3.7);
      sunGlow.addColorStop(0, "rgba(255,241,177,0.92)");
      sunGlow.addColorStop(0.22, "rgba(255,222,132,0.65)");
      sunGlow.addColorStop(1, "rgba(255,196,103,0)");
      ctx.fillStyle = sunGlow;
      ctx.fillRect(sunX - radius * 3.7, sunY - radius * 3.7, radius * 7.4, radius * 7.4);
      ctx.beginPath();
      ctx.arc(sunX, sunY, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,239,173,0.94)";
      ctx.fill();
    } else {
      const moonX = lerp(screenWidth * 0.86, screenWidth * 0.12, arc);
      const moonY = screenHeight * 0.28 - Math.sin(arc * Math.PI) * screenHeight * 0.12;
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 21, 0, Math.PI * 2);
      ctx.fillStyle = "#f2edcc";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(moonX + 8, moonY - 3, 19, 0, Math.PI * 2);
      ctx.fillStyle = skyTop;
      ctx.fill();
      ctx.restore();
    }

    const cloudAlpha = 0.11 + daylight * 0.2;
    for (const cloud of clouds) {
      const x = (((cloud.x + time * cloud.speed * 0.002) % 1.3) - 0.15) * screenWidth;
      const y = cloud.y * screenHeight;
      const size = cloud.scale * screenWidth * 0.055;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = `rgba(250,244,222,${cloudAlpha * cloud.alpha})`;
      ctx.beginPath();
      ctx.ellipse(-size * 0.9, size * 0.15, size, size * 0.36, 0, 0, Math.PI * 2);
      ctx.ellipse(-size * 0.15, -size * 0.05, size * 0.8, size * 0.43, 0, 0, Math.PI * 2);
      ctx.ellipse(size * 0.8, size * 0.12, size * 0.95, size * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const horizonY = screenHeight * 0.35;
    const seaGradient = ctx.createLinearGradient(0, horizonY, 0, screenHeight);
    seaGradient.addColorStop(0, mixHex("#173c4d", "#75bdc0", daylight));
    seaGradient.addColorStop(0.42, mixHex("#123a48", "#4e9ba0", daylight));
    seaGradient.addColorStop(1, mixHex("#0c2c3a", "#27747d", daylight));
    ctx.fillStyle = seaGradient;
    ctx.fillRect(0, horizonY, screenWidth, screenHeight - horizonY);

    ctx.save();
    ctx.globalAlpha = 0.2 + daylight * 0.24;
    ctx.strokeStyle = "#e9f6d8";
    ctx.lineWidth = 1;
    for (let i = 0; i < 48; i += 1) {
      const seeded = waves[i];
      const y = horizonY + Math.pow(i / 48, 1.5) * (screenHeight - horizonY) * 1.08;
      const drift = Math.sin(time * 0.55 + seeded.phase) * 24 + time * seeded.speed;
      const x = ((seeded.x * screenWidth + drift) % (screenWidth + 180)) - 90;
      const width = seeded.length * screenWidth * (0.35 + i / 55);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + width * 0.5, y - 2 - seeded.curve, x + width, y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.28 + daylight * 0.2;
    ctx.fillStyle = mixHex("#102e3a", "#3f7779", daylight);
    for (const island of farIslands) {
      ctx.beginPath();
      ctx.moveTo(island.x * screenWidth, horizonY + 2);
      ctx.quadraticCurveTo(
        (island.x + island.width * 0.35) * screenWidth,
        horizonY - island.height * screenHeight,
        (island.x + island.width) * screenWidth,
        horizonY + 2,
      );
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const seededRandom = (seed) => {
    const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return value - Math.floor(value);
  };

  const stars = Array.from({ length: 78 }, (_, index) => ({
    x: seededRandom(index + 1),
    y: seededRandom(index + 31) * 0.8,
    size: 0.45 + seededRandom(index + 93) * 1.1,
    alpha: seededRandom(index + 201) * 0.6,
  }));
  const clouds = Array.from({ length: 7 }, (_, index) => ({
    x: seededRandom(index + 15),
    y: 0.08 + seededRandom(index + 45) * 0.2,
    scale: 0.7 + seededRandom(index + 81) * 0.85,
    speed: 0.25 + seededRandom(index + 122) * 0.55,
    alpha: 0.5 + seededRandom(index + 155) * 0.5,
  }));
  const waves = Array.from({ length: 48 }, (_, index) => ({
    x: seededRandom(index + 7),
    phase: seededRandom(index + 51) * Math.PI * 2,
    speed: seededRandom(index + 99) * 4,
    length: 0.018 + seededRandom(index + 140) * 0.055,
    curve: seededRandom(index + 170) * 3,
  }));
  const farIslands = [
    { x: -0.04, width: 0.18, height: 0.045 },
    { x: 0.74, width: 0.15, height: 0.026 },
    { x: 0.89, width: 0.09, height: 0.06 },
  ];

  function drawIsland(time) {
    const timeState = getTimeState();
    const segments = 64;
    const coast = [];
    const sandInner = [];
    const grassInner = [];
    for (let i = 0; i < segments; i += 1) {
      const angle = (i / segments) * Math.PI * 2;
      coast.push({
        angle,
        radius: coastRadius(angle),
      });
      sandInner.push({
        angle,
        radius: coast[i].radius * 0.84,
      });
      grassInner.push({
        angle,
        radius: coast[i].radius * 0.8,
      });
    }

    const shadowPoints = coast
      .map(({ angle, radius }) =>
        project({
          x: Math.cos(angle) * radius * 1.07,
          y: -0.62,
          z: Math.sin(angle) * radius * 1.04 + 0.22,
        }),
      )
      .filter(Boolean);
    if (shadowPoints.length === coast.length) {
      ctx.beginPath();
      shadowPoints.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.closePath();
      ctx.fillStyle = `rgba(3,27,31,${0.22 + timeState.daylight * 0.1})`;
      ctx.fill();
    }

    const foamColors = [
      "rgba(234,246,214,0.54)",
      "rgba(210,239,218,0.31)",
      "rgba(248,244,218,0.18)",
    ];
    for (let layer = 0; layer < 3; layer += 1) {
      const foam = coast
        .map(({ angle, radius }) => {
          const waveOffset =
            Math.sin(angle * 6 + time * (0.55 + layer * 0.1) + layer) * 0.05;
          return project({
            x: Math.cos(angle) * radius * (1.06 + layer * 0.055 + waveOffset),
            y: -0.48 + layer * 0.025,
            z: Math.sin(angle) * radius * (1.06 + layer * 0.055 + waveOffset),
          });
        })
        .filter(Boolean);
      if (foam.length === coast.length) {
        ctx.beginPath();
        foam.forEach((point, index) => {
          if (index === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        });
        ctx.closePath();
        ctx.strokeStyle = foamColors[layer];
        ctx.lineWidth = 5 - layer * 1.2;
        ctx.stroke();
      }
    }

    for (let i = 0; i < segments; i += 1) {
      const next = (i + 1) % segments;
      const sidePoints = [
        {
          x: Math.cos(coast[i].angle) * coast[i].radius,
          y: -0.66,
          z: Math.sin(coast[i].angle) * coast[i].radius,
        },
        {
          x: Math.cos(coast[next].angle) * coast[next].radius,
          y: -0.66,
          z: Math.sin(coast[next].angle) * coast[next].radius,
        },
        {
          x: Math.cos(coast[next].angle) * coast[next].radius,
          y: 0,
          z: Math.sin(coast[next].angle) * coast[next].radius,
        },
        {
          x: Math.cos(coast[i].angle) * coast[i].radius,
          y: 0,
          z: Math.sin(coast[i].angle) * coast[i].radius,
        },
      ];
      const projected = sidePoints.map(project).filter(Boolean);
      if (projected.length !== 4) continue;
      ctx.beginPath();
      projected.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.closePath();
      const alternating = 0.88 + (i % 3) * 0.04;
      ctx.fillStyle = shadeHex(COLORS.sandDeep, alternating * sceneLight);
      ctx.fill();
    }

    for (let i = 0; i < segments; i += 1) {
      const next = (i + 1) % segments;
      const points = [
        {
          x: Math.cos(coast[i].angle) * coast[i].radius,
          y: 0.015,
          z: Math.sin(coast[i].angle) * coast[i].radius,
        },
        {
          x: Math.cos(coast[next].angle) * coast[next].radius,
          y: 0.015,
          z: Math.sin(coast[next].angle) * coast[next].radius,
        },
        {
          x: Math.cos(sandInner[next].angle) * sandInner[next].radius,
          y: 0.02,
          z: Math.sin(sandInner[next].angle) * sandInner[next].radius,
        },
        {
          x: Math.cos(sandInner[i].angle) * sandInner[i].radius,
          y: 0.02,
          z: Math.sin(sandInner[i].angle) * sandInner[i].radius,
        },
      ];
      addGroundPolygon(points, COLORS.sand, 1);
    }

    const grassPoints = grassInner.map(({ angle, radius }) => ({
      x: Math.cos(angle) * radius,
      y: 0.032,
      z: Math.sin(angle) * radius,
    }));
    addGroundPolygon(grassPoints, COLORS.grass, 1);

    const patches = [
      [-4.8, -2.1, 1.2, 0.65, 0.78],
      [2.7, 3.4, 1.5, 0.62, 0.9],
      [-2.7, 4.3, 0.9, 0.48, 0.82],
      [5.2, -1.45, 0.8, 0.42, 0.86],
      [-0.85, -3.85, 1.1, 0.45, 0.8],
    ];
    for (const [x, z, rx, rz, light] of patches) {
      addGroundDisc(x, z, rx, rz, COLORS.grassDark, 0.16 * light, 0.026);
    }

    drawIslandPath();
    drawFarmGround();
    drawGroundShadows();
    drawSelectionHints(time);
    drawMoveTarget(time);
  }

  function drawIslandPath() {
    const path = [
      { x: -1.75, z: 0.05 },
      { x: -0.9, z: 1.58 },
      { x: 0.2, z: 3.05 },
      { x: 1.2, z: 4.55 },
      { x: 1.72, z: 5.95 },
    ];
    for (let i = 0; i < path.length - 1; i += 1) {
      const start = path[i];
      const end = path[i + 1];
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const length = Math.hypot(dx, dz) || 1;
      const nx = (-dz / length) * 0.28;
      const nz = (dx / length) * 0.28;
      addGroundPolygon(
        [
          { x: start.x + nx, y: 0.042, z: start.z + nz },
          { x: end.x + nx, y: 0.042, z: end.z + nz },
          { x: end.x - nx, y: 0.042, z: end.z - nz },
          { x: start.x - nx, y: 0.042, z: start.z - nz },
        ],
        "#c8b37f",
        0.52,
      );
    }
    for (let i = 1; i < path.length - 1; i += 1) {
      addGroundDisc(path[i].x, path[i].z, 0.54, 0.2, "#d7c590", 0.25, 0.048);
    }
  }

  function drawFarmGround() {
    state.plots.forEach((plot, index) => {
      const width = 1.28;
      const depth = 1.04;
      const corners = [
        [-width / 2, -depth / 2],
        [width / 2, -depth / 2],
        [width / 2, depth / 2],
        [-width / 2, depth / 2],
      ].map(([x, z]) => {
        const point = rotatePoint(x, z, plot.x, plot.z, plot.rot);
        return { x: point.x, y: 0.055, z: point.z };
      });
      addGroundPolygon(
        corners,
        plot.tilled ? COLORS.soil : COLORS.grassDark,
        0.96,
        plot.tilled ? "rgba(48,31,22,0.48)" : "rgba(238,222,169,0.3)",
      );
      if (plot.tilled) {
        for (let row = -1; row <= 1; row += 1) {
          const leftLocal = -0.48;
          const rightLocal = 0.48;
          const zLocal = row * 0.26;
          const a = rotatePoint(leftLocal, zLocal, plot.x, plot.z, plot.rot);
          const b = rotatePoint(rightLocal, zLocal, plot.x, plot.z, plot.rot);
          const pa = project({ x: a.x, y: 0.064, z: a.z });
          const pb = project({ x: b.x, y: 0.064, z: b.z });
          if (pa && pb) {
            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.lineTo(pb.x, pb.y);
            ctx.strokeStyle = shadeHex(
              plot.moisture > 12 ? COLORS.soilDark : "#7c5a40",
              sceneLight,
              0.9,
            );
            ctx.lineWidth = Math.max(1, 2.4 - index * 0.1);
            ctx.stroke();
          }
        }
      }
      if (plot.crop && plot.moisture < 8 && plot.growth < 100) {
        addGroundDisc(plot.x, plot.z, 0.68, 0.5, "#82c7cc", 0.12, 0.065);
      }
    });
  }

  function drawGroundShadows() {
    addGroundDisc(HOUSE.x, HOUSE.z + 0.16, 2.2, 1.45, "#102f2d", 0.16, 0.045);
    for (const palm of PALM_DEFS) {
      addGroundDisc(palm.x, palm.z + 0.1, 1.08 * palm.scale, 0.4 * palm.scale, "#102f2d", 0.17, 0.046);
    }
    for (const rock of ROCK_DEFS) {
      addGroundDisc(rock.x, rock.z, 0.75 * rock.scale, 0.34 * rock.scale, "#102f2d", 0.16, 0.046);
    }
    addGroundDisc(player.x, player.z + 0.06, 0.28, 0.12, "#102f2d", 0.2, 0.05);
    addGroundDisc(BEACON.x, BEACON.z + 0.08, 0.68, 0.3, "#102f2d", 0.15, 0.047);
  }

  function drawGroundRing(x, z, radius, color, alpha = 0.65, dash = [5, 5]) {
    const points = [];
    for (let i = 0; i <= 42; i += 1) {
      const angle = (i / 42) * Math.PI * 2;
      points.push(
        project({
          x: x + Math.cos(angle) * radius,
          y: 0.075,
          z: z + Math.sin(angle) * radius,
        }),
      );
    }
    if (points.some((point) => !point)) return;
    ctx.save();
    ctx.beginPath();
    points.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.6;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  }

  function drawSelectionHints(time) {
    const pulse = 0.48 + Math.sin(time * 3.2) * 0.18;
    if (hoveredObject) {
      drawGroundRing(hoveredObject.x, hoveredObject.z, hoveredObject.ringRadius || 0.82, "#fff1b0", 0.95, [4, 4]);
    }
    const tool = state.selectedTool;
    const highlightAll =
      tool === "collect" || tool === "till" || tool === "plant" || tool === "water" || tool === "harvest";
    if (!highlightAll) return;
    for (const object of getInteractables()) {
      if (object === hoveredObject || !isCompatible(object, tool)) continue;
      const isNear = distance2D(player, object) < 4.8;
      drawGroundRing(
        object.x,
        object.z,
        object.ringRadius || 0.75,
        isNear ? "rgba(245,231,171,0.82)" : "rgba(245,231,171,0.48)",
        pulse * (isNear ? 1 : 0.7),
        [3, 6],
      );
    }
  }

  function drawMoveTarget(time) {
    if (!player.target) return;
    const pulse = 0.7 + Math.sin(time * 5) * 0.22;
    drawGroundRing(player.target.x, player.target.z, 0.28, "#f7eab9", pulse, [2, 4]);
  }

  function addPalm(palm, index) {
    const nodeState = state.palms[index];
    const shake =
      nodeState.shakeUntil && nodeState.shakeUntil > performance.now()
        ? Math.sin((nodeState.shakeUntil - performance.now()) * 0.06) * 0.045
        : 0;
    const x = palm.x + shake;
    const z = palm.z;
    const height = 3.25 * palm.scale;
    addCylinder(x, 0.04, z, height, 0.23 * palm.scale, 0.13 * palm.scale, COLORS.trunk, 7, 0.3);
    for (let band = 0; band < 5; band += 1) {
      const bandY = 0.5 + band * (height - 0.8) / 5;
      const radius = lerp(0.2, 0.13, band / 5) * palm.scale;
      const ring = [];
      for (let side = 0; side < 7; side += 1) {
        const angle = (side / 7) * Math.PI * 2;
        ring.push({
          x: x + Math.cos(angle) * radius,
          y: bandY,
          z: z + Math.sin(angle) * radius,
        });
      }
      pushFace(ring, COLORS.trunkLight, 0.8, 1, false);
    }
    const crownY = height + 0.02;
    if (!nodeState.depleted) {
      for (let leaf = 0; leaf < 8; leaf += 1) {
        const angle = (leaf / 8) * Math.PI * 2 + 0.2;
        const directionX = Math.cos(angle);
        const directionZ = Math.sin(angle);
        const sideX = -directionZ * 0.31;
        const sideZ = directionX * 0.31;
        const reach = (1.55 + (leaf % 3) * 0.18) * palm.scale;
        const base = { x, y: crownY, z };
        const mid = {
          x: x + directionX * reach * 0.55,
          y: crownY + 0.2 - (leaf % 2) * 0.1,
          z: z + directionZ * reach * 0.55,
        };
        const tip = {
          x: x + directionX * reach,
          y: crownY - 0.58 - (leaf % 3) * 0.07,
          z: z + directionZ * reach,
        };
        pushFace(
          [
            base,
            { x: mid.x + sideX, y: mid.y, z: mid.z + sideZ },
            { x: tip.x + sideX * 0.3, y: tip.y, z: tip.z + sideZ * 0.3 },
            tip,
            { x: mid.x - sideX, y: mid.y, z: mid.z - sideZ },
          ],
          leaf % 2 ? COLORS.foliageLight : COLORS.foliage,
          0.82 + (leaf % 3) * 0.08,
        );
      }
      addLowPolySphere(x + 0.17, crownY - 0.13, z + 0.12, 0.15, 0.14, 0.15, "#715238", 6, 3);
      addLowPolySphere(x - 0.15, crownY - 0.17, z - 0.08, 0.13, 0.12, 0.13, "#82603e", 6, 3);
    } else {
      for (let leaf = 0; leaf < 5; leaf += 1) {
        const angle = (leaf / 5) * Math.PI * 2;
        pushFace(
          [
            { x, y: crownY - 0.1, z },
            {
              x: x + Math.cos(angle) * 0.72,
              y: crownY - 0.28,
              z: z + Math.sin(angle) * 0.72,
            },
            {
              x: x + Math.cos(angle + 0.3) * 0.38,
              y: crownY - 0.02,
              z: z + Math.sin(angle + 0.3) * 0.38,
            },
          ],
          "#648453",
          0.76,
        );
      }
    }
  }

  function addRock(rock, index) {
    const nodeState = state.rocks[index];
    const height = nodeState.depleted ? 0.42 : 0.88 * rock.scale;
    const sides = 7;
    const bottom = [];
    const top = [];
    for (let i = 0; i < sides; i += 1) {
      const angle = (i / sides) * Math.PI * 2 + 0.24;
      const radius = rock.scale * (0.52 + seededRandom(i + index * 9) * 0.24);
      bottom.push({
        x: rock.x + Math.cos(angle) * radius,
        y: 0.05,
        z: rock.z + Math.sin(angle) * radius * 0.72,
      });
      top.push({
        x: rock.x + Math.cos(angle) * radius * 0.62,
        y: height * (0.7 + seededRandom(i + index * 13) * 0.45),
        z: rock.z + Math.sin(angle) * radius * 0.46,
      });
    }
    const center = { x: rock.x, y: height * 1.1, z: rock.z };
    for (let i = 0; i < sides; i += 1) {
      const next = (i + 1) % sides;
      pushFace(
        [bottom[i], bottom[next], top[next], top[i]],
        nodeState.depleted ? "#687166" : COLORS.rock,
        0.74 + (i % 3) * 0.07,
      );
      pushFace([top[i], top[next], center], nodeState.depleted ? "#737a6f" : "#959c8c", 1);
    }
  }

  function addFarmMarkers() {
    state.plots.forEach((plot) => {
      const width = 1.34;
      const depth = 1.1;
      addBox(plot.x, 0.1, plot.z - depth / 2, width, 0.1, 0.075, "#a17b4b", plot.rot);
      addBox(plot.x, 0.1, plot.z + depth / 2, width, 0.1, 0.075, "#a17b4b", plot.rot);
      const left = rotatePoint(-width / 2, 0, plot.x, plot.z, plot.rot);
      const right = rotatePoint(width / 2, 0, plot.x, plot.z, plot.rot);
      addBox(left.x, 0.1, left.z, 0.075, 0.1, depth, "#8d6a40", plot.rot);
      addBox(right.x, 0.1, right.z, 0.075, 0.1, depth, "#8d6a40", plot.rot);
      for (const [x, z] of [
        [-width / 2, -depth / 2],
        [width / 2, -depth / 2],
        [width / 2, depth / 2],
        [-width / 2, depth / 2],
      ]) {
        const point = rotatePoint(x, z, plot.x, plot.z, plot.rot);
        addBox(point.x, 0.17, point.z, 0.1, 0.2, 0.1, "#c39a61", plot.rot);
      }
    });
  }

  function addCrate() {
    addBox(CRATE.x, 0.32, CRATE.z, 1.05, 0.62, 0.74, COLORS.wood, -0.12);
    const frontZ = CRATE.z + 0.39;
    for (const offset of [-0.24, 0.24]) {
      addBox(CRATE.x + offset, 0.34, frontZ, 0.08, 0.58, 0.04, "#6c4c30", -0.12);
    }
    addBox(CRATE.x, 0.61, CRATE.z, 1.1, 0.08, 0.8, COLORS.woodLight, -0.12);
  }

  function addBarrel(time) {
    addCylinder(BARREL.x, 0.04, BARREL.z, 0.85, 0.39, 0.36, "#6c7f65", 10, 0.2);
    addCylinder(BARREL.x, 0.24, BARREL.z, 0.1, 0.42, 0.42, "#3b554b", 10, 0.2);
    addCylinder(BARREL.x, 0.66, BARREL.z, 0.1, 0.39, 0.38, "#485f54", 10, 0.2);
    if (state.barrelReady) {
      const pulse = 0.1 + Math.sin(time * 3.6) * 0.05;
      addGroundDisc(BARREL.x, BARREL.z, 0.58, 0.34, COLORS.water, pulse, 0.065);
    }
  }

  function addCampfire(time) {
    addCylinder(CAMPFIRE.x, 0.04, CAMPFIRE.z, 0.16, 0.6, 0.7, "#715f4b", 8, 0.2);
    for (let i = 0; i < 4; i += 1) {
      const angle = 0.4 + (i / 4) * Math.PI * 2;
      addBox(
        CAMPFIRE.x + Math.cos(angle) * 0.35,
        0.2,
        CAMPFIRE.z + Math.sin(angle) * 0.3,
        0.58,
        0.2,
        0.24,
        "#7a5536",
        angle,
      );
    }
    const flameHeight = 0.65 + Math.sin(time * 8.2) * 0.08;
    pushFace(
      [
        {
          x: CAMPFIRE.x - 0.18,
          y: 0.3,
          z: CAMPFIRE.z + 0.06,
        },
        {
          x: CAMPFIRE.x + 0.08,
          y: 0.3 + flameHeight,
          z: CAMPFIRE.z,
        },
        {
          x: CAMPFIRE.x + 0.19,
          y: 0.31,
          z: CAMPFIRE.z + 0.04,
        },
      ],
      COLORS.gold,
      1.12,
      0.96,
      false,
    );
    addLowPolySphere(CAMPFIRE.x + Math.cos(time * 2) * 0.08, 0.52, CAMPFIRE.z, 0.22, 0.3, 0.22, "#e98646", 6, 3);
  }

  function addBeacon(time) {
    addCylinder(BEACON.x, 0.04, BEACON.z, 0.16, 0.72, 0.82, "#786a58", 9, 0.2);
    if (!state.beaconBuilt) {
      addBox(BEACON.x - 0.16, 0.35, BEACON.z, 0.22, 0.6, 0.22, COLORS.wood, 0.25);
      addBox(BEACON.x + 0.25, 0.27, BEACON.z + 0.06, 0.2, 0.45, 0.2, COLORS.wood, -0.5);
      addBox(BEACON.x + 0.02, 0.18, BEACON.z, 0.8, 0.18, 0.2, COLORS.woodLight, Math.PI / 2);
      return;
    }
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      addBox(
        BEACON.x + Math.cos(angle) * 0.35,
        0.42,
        BEACON.z + Math.sin(angle) * 0.3,
        0.7,
        0.2,
        0.24,
        i % 2 ? "#725037" : "#876143",
        angle,
      );
    }
    addCylinder(BEACON.x + 0.55, 0.1, BEACON.z - 0.42, 2.7, 0.08, 0.06, "#765535", 5);
    pushFace(
      [
        { x: BEACON.x + 0.56, y: 2.55, z: BEACON.z - 0.42 },
        { x: BEACON.x + 1.38, y: 2.25, z: BEACON.z - 0.4 },
        { x: BEACON.x + 0.56, y: 2.05, z: BEACON.z - 0.38 },
      ],
      COLORS.coral,
      1.08,
    );
    const flameHeight = 1.1 + Math.sin(time * 9) * 0.1;
    addLowPolySphere(BEACON.x, 0.85, BEACON.z, 0.35, 0.46, 0.34, "#f0a247", 7, 3);
    pushFace(
      [
        { x: BEACON.x - 0.35, y: 0.82, z: BEACON.z },
        { x: BEACON.x + 0.08, y: 0.82 + flameHeight, z: BEACON.z + 0.04 },
        { x: BEACON.x + 0.4, y: 0.82, z: BEACON.z },
      ],
      "#f3d06e",
      1.14,
      0.98,
      false,
    );
    if (Math.random() < 0.055) {
      spawnParticle(BEACON.x, 1.45, BEACON.z, "#d9d8c7", 1, "smoke");
    }
  }

  function addHouse() {
    const stage = state.houseStage;
    const origin = HOUSE;
    const rotation = HOUSE.rot;
    if (stage === 0) {
      for (const [lx, lz] of [
        [-1.6, -1.1],
        [1.6, -1.1],
        [1.6, 1.1],
        [-1.6, 1.1],
      ]) {
        const point = rotatePoint(lx, lz, origin.x, origin.z, rotation);
        addBox(point.x, 0.15, point.z, 0.18, 0.3, 0.18, COLORS.woodLight, rotation);
      }
      const width = 3.45;
      const depth = 2.4;
      addBox(origin.x, 0.12, origin.z - depth / 2, width, 0.1, 0.12, COLORS.wood, rotation, 0.7);
      addBox(origin.x, 0.12, origin.z + depth / 2, width, 0.1, 0.12, COLORS.wood, rotation, 0.7);
      for (const x of [-width / 2, width / 2]) {
        const p = rotatePoint(x, 0, origin.x, origin.z, rotation);
        addBox(p.x, 0.12, p.z, 0.12, 0.1, depth, COLORS.wood, rotation, 0.7);
      }
      return;
    }

    if (stage === 1) {
      for (const [lx, lz] of [
        [-1.45, -0.9],
        [1.45, -0.9],
        [1.45, 0.9],
        [-1.45, 0.9],
      ]) {
        const point = rotatePoint(lx, lz, origin.x, origin.z, rotation);
        addBox(point.x, 0.72, point.z, 0.18, 1.45, 0.18, COLORS.wood, rotation);
      }
      const eaveY = 1.54;
      const ridgeY = 2.12;
      const halfWidth = 1.72;
      const halfDepth = 1.2;
      const leftA = rotatePoint(-halfWidth, -halfDepth, origin.x, origin.z, rotation);
      const leftB = rotatePoint(-halfWidth, halfDepth, origin.x, origin.z, rotation);
      const rightA = rotatePoint(halfWidth, -halfDepth, origin.x, origin.z, rotation);
      const rightB = rotatePoint(halfWidth, halfDepth, origin.x, origin.z, rotation);
      const ridgeA = rotatePoint(0, -halfDepth, origin.x, origin.z, rotation);
      const ridgeB = rotatePoint(0, halfDepth, origin.x, origin.z, rotation);
      pushFace(
        [
          { x: leftA.x, y: eaveY, z: leftA.z },
          { x: leftB.x, y: eaveY, z: leftB.z },
          { x: ridgeB.x, y: ridgeY, z: ridgeB.z },
          { x: ridgeA.x, y: ridgeY, z: ridgeA.z },
        ],
        "#c7a15e",
        0.95,
        0.94,
      );
      pushFace(
        [
          { x: rightA.x, y: eaveY, z: rightA.z },
          { x: rightB.x, y: eaveY, z: rightB.z },
          { x: ridgeB.x, y: ridgeY, z: ridgeB.z },
          { x: ridgeA.x, y: ridgeY, z: ridgeA.z },
        ],
        "#d7b36f",
        1.02,
        0.94,
      );
      addBox(origin.x - 0.7, 0.23, origin.z + 1.05, 1.1, 0.12, 0.7, "#94704e", rotation);
      addBox(origin.x - 0.7, 0.42, origin.z + 1.05, 0.75, 0.22, 0.9, COLORS.cream, rotation);
      return;
    }

    const width = stage === 3 ? 3.85 : 3.55;
    const depth = 2.55;
    const wallHeight = stage === 3 ? 1.72 : 1.56;
    if (stage === 3) {
      addBox(origin.x, 0.11, origin.z + 0.1, 4.25, 0.18, 3.25, "#98734c", rotation);
      addBox(origin.x, 0.21, origin.z + 1.7, 3.85, 0.18, 0.8, "#ad895a", rotation);
    }
    addBox(origin.x, 0.17 + wallHeight / 2, origin.z, width, wallHeight, depth, COLORS.woodLight, rotation);
    const door = rotatePoint(0.1, depth / 2 + 0.018, origin.x, origin.z, rotation);
    addBox(door.x, 0.17 + 0.58, door.z, 0.58, 1.06, 0.055, "#704b30", rotation);
    const windowLeft = rotatePoint(-1.08, depth / 2 + 0.02, origin.x, origin.z, rotation);
    addBox(windowLeft.x, 0.17 + 0.9, windowLeft.z, 0.62, 0.52, 0.06, "#38605d", rotation);
    addBox(windowLeft.x, 0.17 + 0.9, windowLeft.z - 0.015, 0.05, 0.53, 0.07, COLORS.cream, rotation);
    addBox(windowLeft.x - 0.015, 0.17 + 0.9, windowLeft.z, 0.63, 0.05, 0.07, COLORS.cream, rotation);
    const sideWindow = rotatePoint(width / 2 + 0.02, -0.28, origin.x, origin.z, rotation);
    addBox(sideWindow.x, 0.17 + 0.88, sideWindow.z, 0.06, 0.5, 0.62, "#315855", rotation);

    const eaveY = 0.17 + wallHeight + 0.05;
    const ridgeY = eaveY + (stage === 3 ? 0.98 : 0.82);
    const halfWidth = width / 2 + 0.28;
    const halfDepth = depth / 2 + 0.3;
    const leftA = rotatePoint(-halfWidth, -halfDepth, origin.x, origin.z, rotation);
    const leftB = rotatePoint(-halfWidth, halfDepth, origin.x, origin.z, rotation);
    const rightA = rotatePoint(halfWidth, -halfDepth, origin.x, origin.z, rotation);
    const rightB = rotatePoint(halfWidth, halfDepth, origin.x, origin.z, rotation);
    const ridgeA = rotatePoint(0, -halfDepth, origin.x, origin.z, rotation);
    const ridgeB = rotatePoint(0, halfDepth, origin.x, origin.z, rotation);
    pushFace(
      [
        { x: leftA.x, y: eaveY, z: leftA.z },
        { x: leftB.x, y: eaveY, z: leftB.z },
        { x: ridgeB.x, y: ridgeY, z: ridgeB.z },
        { x: ridgeA.x, y: ridgeY, z: ridgeA.z },
      ],
      COLORS.roof,
      0.85,
    );
    pushFace(
      [
        { x: rightA.x, y: eaveY, z: rightA.z },
        { x: rightB.x, y: eaveY, z: rightB.z },
        { x: ridgeB.x, y: ridgeY, z: ridgeB.z },
        { x: ridgeA.x, y: ridgeY, z: ridgeA.z },
      ],
      COLORS.roofLight,
      1.02,
    );
    const gableA = rotatePoint(width / 2, -depth / 2 + 0.01, origin.x, origin.z, rotation);
    const gableB = rotatePoint(width / 2, depth / 2 - 0.01, origin.x, origin.z, rotation);
    pushFace(
      [
        { x: gableA.x, y: eaveY, z: gableA.z },
        { x: gableB.x, y: eaveY, z: gableB.z },
        { x: (gableA.x + gableB.x) / 2, y: ridgeY, z: (gableA.z + gableB.z) / 2 },
      ],
      "#b48653",
      0.82,
    );
    if (stage === 3) {
      const chimney = rotatePoint(0.96, 0.46, origin.x, origin.z, rotation);
      addBox(chimney.x, 2.1, chimney.z, 0.42, 1.45, 0.46, "#8e6850", rotation);
      addBox(chimney.x, 2.85, chimney.z, 0.54, 0.12, 0.56, "#755241", rotation);
      const flowerBox = rotatePoint(-1.05, depth / 2 + 0.17, origin.x, origin.z, rotation);
      addBox(flowerBox.x, 0.68, flowerBox.z, 0.7, 0.18, 0.2, "#70513b", rotation);
      for (let i = 0; i < 4; i += 1) {
        addLowPolySphere(flowerBox.x - 0.25 + i * 0.17, 0.83 + (i % 2) * 0.05, flowerBox.z, 0.07, 0.08, 0.07, i % 2 ? COLORS.coral : COLORS.gold, 5, 2);
      }
      addCylinder(origin.x - 2.35, 0.05, origin.z + 1.26, 0.82, 0.38, 0.3, "#7d5738", 8, 0.2);
      addLowPolySphere(origin.x - 2.35, 1.0, origin.z + 1.26, 0.53, 0.45, 0.53, COLORS.foliage, 7, 3);
    }
  }

  function addCrop(plot, index) {
    if (!plot.crop) return;
    const def = CROP_DEFS[plot.crop];
    const growth = plot.growth / 100;
    const mature = plot.growth >= 99.8;
    const scale = 0.45 + growth * 0.65;
    const yBase = 0.08;
    const sway = Math.sin(performance.now() * 0.0012 + index) * 0.018 * scale;
    if (plot.crop === "carrot") {
      addBox(plot.x + sway, yBase + 0.22 * scale, plot.z, 0.08, 0.44 * scale, 0.08, "#51804b", plot.rot);
      for (let leaf = 0; leaf < 5; leaf += 1) {
        const angle = (leaf / 5) * Math.PI * 2 + 0.2;
        pushFace(
          [
            { x: plot.x, y: yBase + 0.38 * scale, z: plot.z },
            {
              x: plot.x + Math.cos(angle) * 0.24 * scale,
              y: yBase + (0.55 + (leaf % 2) * 0.08) * scale,
              z: plot.z + Math.sin(angle) * 0.2 * scale,
            },
            {
              x: plot.x + Math.cos(angle + 0.32) * 0.12,
              y: yBase + 0.34 * scale,
              z: plot.z + Math.sin(angle + 0.32) * 0.11,
            },
          ],
          leaf % 2 ? "#5e9050" : "#72a35b",
          0.9,
        );
      }
      if (mature) {
        addLowPolySphere(plot.x, 0.2, plot.z, 0.21, 0.25, 0.21, "#df8345", 7, 3);
      }
    } else if (plot.crop === "tomato") {
      addBox(plot.x, yBase + 0.27 * scale, plot.z, 0.07, 0.54 * scale, 0.07, "#4e7748", plot.rot);
      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2 + 0.4;
        addLowPolySphere(
          plot.x + Math.cos(angle) * 0.2 * scale,
          yBase + 0.38 * scale,
          plot.z + Math.sin(angle) * 0.18 * scale,
          0.25 * scale,
          0.2 * scale,
          0.25 * scale,
          i % 2 ? "#5d8b50" : "#6e9f59",
          6,
          3,
        );
      }
      const fruitCount = mature ? 4 : growth > 0.58 ? 2 : 0;
      for (let i = 0; i < fruitCount; i += 1) {
        const angle = (i / fruitCount) * Math.PI * 2 + 0.2;
        addLowPolySphere(
          plot.x + Math.cos(angle) * 0.24,
          yBase + (0.4 + (i % 2) * 0.13) * scale,
          plot.z + Math.sin(angle) * 0.19,
          0.11,
          0.12,
          0.11,
          "#ca5d46",
          6,
          3,
        );
      }
    } else {
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2;
        addLowPolySphere(
          plot.x + Math.cos(angle) * 0.26 * scale,
          yBase + 0.22 * scale,
          plot.z + Math.sin(angle) * 0.21 * scale,
          0.24 * scale,
          0.14 * scale,
          0.24 * scale,
          i % 2 ? "#5d8f50" : "#719e58",
          6,
          3,
        );
      }
      addBox(plot.x, yBase + 0.28 * scale, plot.z, 0.06, 0.48 * scale, 0.06, "#527749", plot.rot);
      if (growth > 0.48) {
        addLowPolySphere(
          plot.x + 0.08,
          yBase + 0.18,
          plot.z + 0.03,
          0.22 * scale,
          0.17 * scale,
          0.22 * scale,
          mature ? "#d78638" : "#829f4f",
          8,
          4,
        );
      }
    }
  }

  function addPlayer() {
    const walk = player.moving ? Math.sin(player.walkPhase) : 0;
    const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 0.045 : 0;
    const rot = player.facing;
    const originX = player.x;
    const originZ = player.z;
    const bodyColor = "#d97858";
    const shirtColor = "#f0c56b";
    const skinColor = "#d9a06f";

    for (const side of [-1, 1]) {
      const legOffset = rotatePoint(side * 0.12, 0, originX, originZ, rot);
      const legLift = walk * side * 0.06;
      addBox(legOffset.x, 0.25 + bob + legLift, legOffset.z, 0.13, 0.4, 0.14, "#4e6157", rot);
      addBox(legOffset.x, 0.075 + bob + legLift, legOffset.z + 0.04, 0.18, 0.12, 0.28, "#384b43", rot);
    }
    addBox(originX, 0.59 + bob, originZ, 0.45, 0.5, 0.3, shirtColor, rot);
    addBox(originX, 0.7 + bob, originZ - 0.02, 0.32, 0.16, 0.36, bodyColor, rot);
    const leftArm = rotatePoint(-0.31, 0, originX, originZ, rot);
    const rightArm = rotatePoint(0.31, 0, originX, originZ, rot);
    addBox(leftArm.x, 0.61 + bob - walk * 0.03, leftArm.z, 0.12, 0.43, 0.12, shirtColor, rot + walk * 0.12);
    addBox(rightArm.x, 0.61 + bob + walk * 0.03, rightArm.z, 0.12, 0.43, 0.12, shirtColor, rot - walk * 0.12);
    addLowPolySphere(originX, 1.02 + bob, originZ, 0.22, 0.24, 0.22, skinColor, 7, 3);
    addCylinder(originX, 1.12 + bob, originZ, 0.06, 0.39, 0.35, "#d9b879", 10, rot);
    addCylinder(originX, 1.14 + bob, originZ, 0.2, 0.2, 0.14, "#c49f62", 8, rot);
    addBox(originX, 0.71 + bob, originZ - 0.22, 0.34, 0.46, 0.16, "#826044", rot);
  }

  function addEnvironmentGrass(time) {
    const tufts = [
      [-4.2, 2.4],
      [-2.1, 3.8],
      [0.7, 2.7],
      [4.5, -2.9],
      [3.1, 4.1],
      [-0.5, -4.5],
      [5.8, 1.6],
      [-4.9, -0.4],
    ];
    tufts.forEach(([x, z], index) => {
      const sway = Math.sin(time * 1.6 + index) * 0.05;
      for (let blade = 0; blade < 3; blade += 1) {
        pushFace(
          [
            { x: x - 0.07, y: 0.02, z },
            { x: x + 0.03 + sway, y: 0.3 + blade * 0.04, z },
            { x: x + 0.08, y: 0.02, z },
          ],
          blade % 2 ? "#6f9550" : "#7fa15b",
          0.94,
        );
      }
    });
  }

  function buildScene(time) {
    sceneFaces = [];
    addHouse();
    addBeacon(time);
    addBarrel(time);
    addCrate();
    addCampfire(time);
    addFarmMarkers();
    PALM_DEFS.forEach(addPalm);
    ROCK_DEFS.forEach(addRock);
    state.plots.forEach(addCrop);
    addEnvironmentGrass(time);
    addPlayer();
  }

  function renderSceneFaces() {
    sceneFaces.sort((a, b) => b.depth - a.depth);
    for (const face of sceneFaces) {
      ctx.beginPath();
      face.points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.closePath();
      ctx.fillStyle = face.fill;
      ctx.fill();
      if (face.outline) {
        ctx.strokeStyle = "rgba(26,46,36,0.13)";
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }
    }
  }

  function spawnParticle(x, y, z, color, count = 4, type = "chip") {
    for (let i = 0; i < count; i += 1) {
      const life = 0.55 + Math.random() * 0.55;
      particles.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * (type === "smoke" ? 0.18 : 0.9),
        vy: type === "smoke" ? 0.35 + Math.random() * 0.28 : 0.8 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * (type === "smoke" ? 0.18 : 0.9),
        life,
        maxLife: life,
        color,
        size: type === "smoke" ? 4 + Math.random() * 5 : 2 + Math.random() * 3,
        type,
      });
    }
  }

  function updateParticles(dt) {
    for (const particle of particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      if (particle.type === "smoke") {
        particle.size += dt * 4;
        particle.vy += dt * 0.05;
      } else {
        particle.vy -= dt * 2.6;
      }
    }
    particles = particles.filter((particle) => particle.life > 0);
  }

  function drawParticles() {
    for (const particle of particles) {
      const projected = project({ x: particle.x, y: particle.y, z: particle.z });
      if (!projected) continue;
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.beginPath();
      ctx.arc(projected.x, projected.y, particle.size * (0.55 + alpha * 0.45), 0, Math.PI * 2);
      if (particle.type === "smoke") {
        ctx.fillStyle = `rgba(213,215,202,${alpha * 0.17})`;
      } else {
        ctx.fillStyle = shadeHex(particle.color, sceneLight, alpha);
      }
      ctx.fill();
    }
  }

  function roundedRectPath(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function drawWorldPill(text, worldPoint, options = {}) {
    const projected = project(worldPoint);
    if (!projected) return;
    ctx.save();
    ctx.font = "600 10px 'Microsoft YaHei', 'PingFang SC', sans-serif";
    const textWidth = ctx.measureText(text).width;
    const width = textWidth + 22;
    const height = 24;
    const x = projected.x - width / 2;
    const y = projected.y - 34;
    roundedRectPath(x, y, width, height, 8);
    ctx.fillStyle = options.background || "rgba(19,54,48,0.88)";
    ctx.fill();
    if (options.border) {
      ctx.strokeStyle = options.border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = options.color || "#f7edcf";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, projected.x, y + height / 2 + 0.5);
    ctx.restore();
  }

  function drawWorldLabels() {
    if (hoveredObject) return;
    if (state.selectedTool === "build") {
      if (state.houseStage < 3) {
        const cost = HOUSE_COSTS[state.houseStage];
        drawWorldPill(`${cost.name} · ${cost.wood}木 ${cost.stone}石`, {
          x: HOUSE.x,
          y: 2.9,
          z: HOUSE.z,
        }, {
          background: "rgba(245,235,201,0.93)",
          color: "#173831",
          border: "rgba(255,255,255,0.48)",
        });
      }
      if (!state.beaconBuilt && state.houseStage >= 2) {
        drawWorldPill(`点亮烽火 · ${BEACON_COST.wood}木 ${BEACON_COST.stone}石`, {
          x: BEACON.x,
          y: 2.2,
          z: BEACON.z,
        }, {
          background: "rgba(239,138,105,0.92)",
          color: "#fff4de",
        });
      }
    }
    if (!state.crateClaimed && !started) {
      drawWorldPill("漂流补给", { x: CRATE.x, y: 1.1, z: CRATE.z });
    }
    if (state.barrelReady) {
      drawWorldPill("可补淡水", { x: BARREL.x, y: 1.25, z: BARREL.z }, {
        background: "rgba(34,76,70,0.82)",
        color: "#c7eef0",
      });
    }
    state.plots.forEach((plot) => {
      if (!plot.crop || plot.growth >= 99.8) return;
      if (plot.moisture < 5) {
        drawWorldPill("缺水", { x: plot.x, y: 1.0, z: plot.z }, {
          background: "rgba(51,109,116,0.82)",
          color: "#d6f4f2",
        });
      }
    });
    state.plots.forEach((plot) => {
      if (!plot.crop || plot.growth < 99.8) return;
      const projected = project({ x: plot.x, y: 1.1, z: plot.z });
      if (!projected) return;
      ctx.save();
      ctx.translate(projected.x, projected.y);
      ctx.rotate(-0.08);
      ctx.fillStyle = "rgba(245,198,103,0.95)";
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#18362f";
      ctx.font = "700 9px 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("获", 0, 0.5);
      ctx.restore();
    });
  }

  function render(time) {
    updateCameraBasis(time);
    drawBackdrop(time);
    drawIsland(time);
    buildScene(time);
    renderSceneFaces();
    drawParticles();
    drawWorldLabels();
  }

  function getObjectDefinitions() {
    const objects = [];
    PALM_DEFS.forEach((palm, index) => {
      objects.push({
        id: palm.id,
        kind: "palm",
        index,
        x: palm.x,
        z: palm.z,
        y: 2.1 * palm.scale,
        label: "海岛椰树",
        description: state.palms[index].depleted ? "今天已经采集过了" : "可取得 3 份木材",
        ringRadius: 0.92,
        hitRadius: 34,
      });
    });
    ROCK_DEFS.forEach((rock, index) => {
      objects.push({
        id: rock.id,
        kind: "rock",
        index,
        x: rock.x,
        z: rock.z,
        y: 0.65 * rock.scale,
        label: "海边礁石",
        description: state.rocks[index].depleted ? "今天已经敲过了" : "可取得 2 份石块",
        ringRadius: 0.68,
        hitRadius: 30,
      });
    });
    state.plots.forEach((plot, index) => {
      const cropName = plot.crop ? CROP_DEFS[plot.crop].name : "";
      let description = "先用锄头开垦";
      if (plot.tilled && !plot.crop) description = "松软的土壤，可播种";
      if (plot.crop && plot.growth >= 99.8) description = `${cropName}成熟了，可以收获`;
      else if (plot.crop && plot.moisture < 5) description = `${cropName}正在缺水`;
      else if (plot.crop) description = `${cropName}生长中 · ${Math.floor(plot.growth)}%`;
      objects.push({
        id: plot.id,
        kind: "plot",
        index,
        x: plot.x,
        z: plot.z,
        y: plot.crop ? 0.76 : 0.24,
        label: `菜畦 ${index + 1}`,
        description,
        ringRadius: 0.72,
        hitRadius: 27,
      });
    });
    objects.push({
      id: "house",
      kind: "house",
      x: HOUSE.x,
      z: HOUSE.z,
      y: state.houseStage === 0 ? 0.35 : 1.8,
      label: state.houseStage === 0 ? "木屋图纸" : ["", "风雨棚", "木屋", "海岛小屋"][state.houseStage],
      description:
        state.houseStage >= 3
          ? "小屋已经扩建完成"
          : `${HOUSE_COSTS[state.houseStage].name} · 需要 ${HOUSE_COSTS[state.houseStage].wood} 木材`,
      ringRadius: 1.9,
      hitRadius: 66,
    });
    objects.push({
      id: "barrel",
      kind: "barrel",
      x: BARREL.x,
      z: BARREL.z,
      y: 0.85,
      label: "雨水收集桶",
      description: state.barrelReady ? "今天可以补充 9 份淡水" : "今天的雨水已经用完了",
      ringRadius: 0.55,
      hitRadius: 27,
    });
    objects.push({
      id: "crate",
      kind: "crate",
      x: CRATE.x,
      z: CRATE.z,
      y: 0.72,
      label: "漂流补给箱",
      description: state.crateClaimed ? "补给已经取走了" : "里面装着种子和食物",
      ringRadius: 0.7,
      hitRadius: 30,
    });
    objects.push({
      id: "beacon",
      kind: "beacon",
      x: BEACON.x,
      z: BEACON.z,
      y: state.beaconBuilt ? 2.1 : 0.75,
      label: state.beaconBuilt ? "求救烽火" : "烽火台地基",
      description: state.beaconBuilt
        ? "浓烟会指引远处的船只"
        : state.houseStage >= 2
          ? `需要 ${BEACON_COST.wood} 木材与 ${BEACON_COST.stone} 石块`
          : "先建好木屋，再来搭建烽火",
      ringRadius: 0.82,
      hitRadius: 36,
    });
    return objects;
  }

  function getInteractables() {
    return getObjectDefinitions();
  }

  function findObjectById(id) {
    return getInteractables().find((object) => object.id === id) || null;
  }

  function findObjectAtScreen(x, y) {
    let best = null;
    let bestDistance = Infinity;
    for (const object of getInteractables()) {
      const projected = project({ x: object.x, y: object.y, z: object.z });
      if (!projected) continue;
      const distance = Math.hypot(projected.x - x, projected.y - y);
      if (distance < object.hitRadius && distance < bestDistance) {
        best = object;
        bestDistance = distance;
      }
    }
    return best;
  }

  function isCompatible(object, tool) {
    if (object.kind === "palm" || object.kind === "rock" || object.kind === "crate") {
      return tool === "collect";
    }
    if (object.kind === "house" || object.kind === "beacon") return tool === "build";
    if (object.kind !== "plot") return false;
    const plot = state.plots[object.index];
    if (tool === "till") return !plot.tilled;
    if (tool === "plant") return plot.tilled && !plot.crop;
    if (tool === "water") return Boolean(plot.crop && plot.growth < 99.8 && plot.moisture < 96);
    if (tool === "harvest") return Boolean(plot.crop && plot.growth >= 99.8);
    return false;
  }

  function actionLabel(object) {
    if (object.kind === "palm" || object.kind === "rock" || object.kind === "crate") return "使用采集斧";
    if (object.kind === "house" || object.kind === "beacon") return "使用建造锤";
    if (object.kind === "barrel") return "取用淡水";
    if (object.kind === "plot") {
      const tool = state.selectedTool;
      return TOOL_INFO[tool]?.[0] || "查看菜畦";
    }
    return "查看";
  }

  function updateHover(x, y) {
    if (!started || paused || pointer.moved) {
      hoveredObject = null;
      hideWorldTip();
      return;
    }
    hoveredObject = findObjectAtScreen(x, y);
    if (hoveredObject) {
      const projected = project({ x: hoveredObject.x, y: hoveredObject.y, z: hoveredObject.z });
      if (projected) {
        worldTip.innerHTML = `<b>${hoveredObject.label}</b><span>${actionLabel(hoveredObject)} · ${hoveredObject.description}</span>`;
        worldTip.style.left = `${clamp(projected.x, 90, screenWidth - 90)}px`;
        worldTip.style.top = `${clamp(projected.y - 18, 65, screenHeight - 40)}px`;
        worldTip.classList.add("is-visible");
        worldTip.setAttribute("aria-hidden", "false");
      }
      canvas.classList.add("is-pointing");
    } else {
      hideWorldTip();
      canvas.classList.remove("is-pointing");
    }
  }

  function hideWorldTip() {
    worldTip.classList.remove("is-visible");
    worldTip.setAttribute("aria-hidden", "true");
    if (!pointer.active) canvas.classList.remove("is-pointing");
  }

  function showToast(message, type = "") {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.className = "toast";
    if (type) toast.classList.add(`is-${type}`);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2300);
  }

  function updateActionHint() {
    const [name, text] = TOOL_INFO[state.selectedTool];
    $("#actionToolName").textContent = name;
    $("#actionText").textContent = text;
    $$(".tool-button").forEach((button) => {
      const active = button.dataset.tool === state.selectedTool;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    $("#seedPicker").classList.toggle("is-visible", state.selectedTool === "plant");
    $("#seedBadge").textContent = CROP_DEFS[state.selectedSeed].name;
    $$(".seed-option").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.seed === state.selectedSeed));
    });
  }

  function selectTool(tool) {
    if (!TOOL_INFO[tool]) return;
    state.selectedTool = tool;
    updateActionHint();
    if (tool === "plant") {
      showToast(`当前种子：${CROP_DEFS[state.selectedSeed].name}`);
    }
  }

  function setSeed(seed) {
    if (!CROP_DEFS[seed]) return;
    state.selectedSeed = seed;
    updateActionHint();
    showToast(`已选择 ${CROP_DEFS[seed].name} 种子`);
  }

  function spendStamina(amount) {
    if (state.stamina < amount) {
      showToast("体力不够了。吃点食物，或休息到清晨。", "warning");
      return false;
    }
    state.stamina = Math.max(0, state.stamina - amount);
    return true;
  }

  function getApproachPoint(object) {
    const dx = player.x - object.x;
    const dz = player.z - object.z;
    const length = Math.hypot(dx, dz) || 1;
    const radius = object.kind === "house" ? 2.45 : object.kind === "plot" ? 1.18 : 1.45;
    const raw = {
      x: object.x + (dx / length) * radius,
      z: object.z + (dz / length) * radius,
    };
    return clampToIsland(raw);
  }

  function queueInteraction(object, tool) {
    if (!started || paused) return;
    const distance = distance2D(player, object);
    if (distance <= 1.72) {
      executeInteraction(object, tool);
      return;
    }
    player.target = getApproachPoint(object);
    pendingInteraction = { id: object.id, tool };
    showToast(`正在前往${object.label}…`);
  }

  function handleCanvasTap(x, y) {
    if (!started || paused) return;
    const object = findObjectAtScreen(x, y);
    if (object) {
      queueInteraction(object, state.selectedTool);
      return;
    }
    const ground = screenToGround(x, y);
    if (!ground) return;
    const point = clampToIsland(ground);
    player.target = point;
    pendingInteraction = null;
  }

  function executeInteraction(object, tool) {
    if (!started || paused) return;
    pendingInteraction = null;
    if (object.kind === "palm") {
      if (tool !== "collect") {
        showToast("切换到「采集斧」再砍椰树。", "warning");
        return;
      }
      if (state.palms[object.index].depleted) {
        showToast("这棵椰树今天已经被采集过了，明天会重新长好。", "warning");
        return;
      }
      if (!spendStamina(6)) return;
      state.palms[object.index].depleted = true;
      state.palms[object.index].shakeUntil = performance.now() + 620;
      state.wood += 3;
      state.totalWood += 3;
      spawnParticle(object.x, 2.15, object.z, COLORS.woodLight, 8);
      playTone("wood");
      showToast("获得 3 份木材", "success");
      refreshHUD(true);
      saveGame();
      return;
    }
    if (object.kind === "rock") {
      if (tool !== "collect") {
        showToast("切换到「采集斧」再敲礁石。", "warning");
        return;
      }
      if (state.rocks[object.index].depleted) {
        showToast("这块礁石今天已经敲过了，明天再来。", "warning");
        return;
      }
      if (!spendStamina(7)) return;
      state.rocks[object.index].depleted = true;
      state.stone += 2;
      spawnParticle(object.x, 0.65, object.z, "#aeb5a9", 7);
      playTone("stone");
      showToast("获得 2 份石块", "success");
      refreshHUD(true);
      saveGame();
      return;
    }
    if (object.kind === "crate") {
      if (tool !== "collect") {
        showToast("用「采集斧」打开漂流补给箱。", "warning");
        return;
      }
      if (state.crateClaimed) {
        showToast("补给箱已经空了。", "warning");
        return;
      }
      if (!spendStamina(2)) return;
      state.crateClaimed = true;
      state.wood += 2;
      state.seeds += 3;
      state.water = Math.min(20, state.water + 3);
      state.food += 1;
      spawnParticle(CRATE.x, 0.75, CRATE.z, COLORS.gold, 9);
      playTone("success");
      showToast("找到 2 木材、3 种子、1 食物和 3 淡水", "success");
      refreshHUD(true);
      saveGame();
      return;
    }
    if (object.kind === "barrel") {
      if (!state.barrelReady) {
        showToast("桶里的雨水已经取完了，明早会重新蓄满。", "warning");
        return;
      }
      state.barrelReady = false;
      state.water = Math.min(20, state.water + 9);
      spawnParticle(BARREL.x, 0.92, BARREL.z, COLORS.water, 9);
      playTone("water");
      showToast("补充了 9 份淡水", "success");
      refreshHUD(true);
      saveGame();
      return;
    }
    if (object.kind === "house") {
      if (tool !== "build") {
        showToast("切换到「建造锤」来升级木屋。", "warning");
        return;
      }
      if (state.houseStage >= 3) {
        showToast("海岛小屋已经扩建完成，去照顾菜园吧。", "success");
        return;
      }
      const cost = HOUSE_COSTS[state.houseStage];
      if (state.wood < cost.wood || state.stone < cost.stone) {
        showToast(`还需要 ${Math.max(0, cost.wood - state.wood)} 木材和 ${Math.max(0, cost.stone - state.stone)} 石块。`, "warning");
        return;
      }
      if (!spendStamina(14)) return;
      state.wood -= cost.wood;
      state.stone -= cost.stone;
      state.houseStage += 1;
      spawnParticle(HOUSE.x, 1.1, HOUSE.z, "#d7b785", 13);
      playTone("build");
      showToast(`建造完成：${["", "风雨棚", "木屋", "海岛小屋"][state.houseStage]}`, "success");
      refreshHUD(true);
      saveGame();
      return;
    }
    if (object.kind === "beacon") {
      if (tool !== "build") {
        showToast("切换到「建造锤」点燃烽火。", "warning");
        return;
      }
      if (state.beaconBuilt) {
        showToast("烽火正在燃烧，远处也许有人看见了。", "success");
        return;
      }
      if (state.houseStage < 2) {
        showToast("先把木屋建起来，再搭建求救烽火。", "warning");
        return;
      }
      if (state.wood < BEACON_COST.wood || state.stone < BEACON_COST.stone) {
        showToast(`还需要 ${Math.max(0, BEACON_COST.wood - state.wood)} 木材和 ${Math.max(0, BEACON_COST.stone - state.stone)} 石块。`, "warning");
        return;
      }
      if (!spendStamina(16)) return;
      state.wood -= BEACON_COST.wood;
      state.stone -= BEACON_COST.stone;
      state.beaconBuilt = true;
      spawnParticle(BEACON.x, 1.1, BEACON.z, "#f1c96f", 22);
      playTone("success");
      showToast("求救烽火点亮了，浓烟升向远方。", "success");
      refreshHUD(true);
      saveGame();
      if (!state.beaconCelebrated) {
        window.setTimeout(showEnding, 1100);
      }
      return;
    }
    if (object.kind === "plot") {
      const plot = state.plots[object.index];
      if (tool === "till") {
        if (plot.tilled) {
          showToast("这块菜畦已经松过土了。", "warning");
          return;
        }
        if (!spendStamina(8)) return;
        plot.tilled = true;
        spawnParticle(plot.x, 0.15, plot.z, COLORS.soil, 9);
        playTone("soil");
        showToast("泥土翻好了，接下来可以播种。", "success");
      } else if (tool === "plant") {
        if (!plot.tilled) {
          showToast("先用锄头翻开这块菜畦。", "warning");
          return;
        }
        if (plot.crop) {
          showToast("这里已经种着作物了。", "warning");
          return;
        }
        if (state.seeds <= 0) {
          showToast("种子用完了，收获蔬菜会留下新的种子。", "warning");
          return;
        }
        if (!spendStamina(4)) return;
        const crop = state.selectedSeed;
        plot.crop = crop;
        plot.growth = 0;
        plot.moisture = 0;
        state.seeds -= 1;
        state.totalPlanted += 1;
        spawnParticle(plot.x, 0.2, plot.z, CROP_DEFS[crop].seedColor, 5);
        playTone("plant");
        showToast(`种下了${CROP_DEFS[crop].name}，记得浇水。`, "success");
      } else if (tool === "water") {
        if (!plot.crop) {
          showToast("这里还没有需要浇水的作物。", "warning");
          return;
        }
        if (plot.growth >= 99.8) {
          showToast("作物已经成熟，用采收篮收下吧。", "success");
          return;
        }
        if (plot.moisture >= 96) {
          showToast("土壤还很湿润。", "warning");
          return;
        }
        if (state.water <= 0) {
          showToast("淡水用完了，去雨水桶补充。", "warning");
          return;
        }
        if (!spendStamina(3)) return;
        state.water -= 1;
        plot.moisture = 100;
        spawnParticle(plot.x, 0.8, plot.z, COLORS.water, 10);
        playTone("water");
        showToast(`${CROP_DEFS[plot.crop].name}喝饱水了。`, "success");
      } else if (tool === "harvest") {
        if (!plot.crop) {
          showToast("这里还没有成熟的作物。", "warning");
          return;
        }
        if (plot.growth < 99.8) {
          showToast(`${CROP_DEFS[plot.crop].name}还需要一些时间，记得保持土壤湿润。`, "warning");
          return;
        }
        if (!spendStamina(5)) return;
        const def = CROP_DEFS[plot.crop];
        state.food += def.yield;
        state.seeds += 1;
        state.totalHarvested += 1;
        spawnParticle(plot.x, 0.72, plot.z, def.seedColor, 14);
        playTone("harvest");
        showToast(`收获${def.name}：食物 +${def.yield}，种子 +1`, "success");
        plot.crop = null;
        plot.growth = 0;
        plot.moisture = 0;
        plot.tilled = true;
      } else {
        showToast(`这块菜畦：${object.description}`, "warning");
        return;
      }
      refreshHUD(true);
      saveGame();
    }
  }

  function updatePlayer(dt) {
    if (!player.target) {
      player.moving = false;
      return;
    }
    const dx = player.target.x - player.x;
    const dz = player.target.z - player.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.08) {
      player.x = player.target.x;
      player.z = player.target.z;
      player.target = null;
      player.moving = false;
      if (pendingInteraction) {
        const object = findObjectById(pendingInteraction.id);
        if (object) executeInteraction(object, pendingInteraction.tool);
        pendingInteraction = null;
      }
      return;
    }
    player.moving = true;
    player.facing = Math.atan2(dx, dz);
    const speed = 2.65;
    const step = Math.min(distance, speed * dt);
    player.x += (dx / distance) * step;
    player.z += (dz / distance) * step;
    player.walkPhase += dt * 12;
    if (pendingInteraction) {
      const object = findObjectById(pendingInteraction.id);
      if (object && distance2D(player, object) <= 1.7) {
        player.target = null;
        player.moving = false;
        executeInteraction(object, pendingInteraction.tool);
        pendingInteraction = null;
      }
    }
  }

  function updatePlots(dt) {
    for (const plot of state.plots) {
      if (!plot.crop || plot.growth >= 100) continue;
      if (plot.moisture > 0) {
        const def = CROP_DEFS[plot.crop];
        plot.growth = Math.min(100, plot.growth + (100 / def.growSeconds) * dt);
        plot.moisture = Math.max(0, plot.moisture - dt * 0.85);
      }
    }
  }

  function updateGame(dt) {
    if (!started || paused) return;
    state.minute += dt * 1.35;
    const timeState = getTimeState();
    if (state.minute >= 1440) {
      state.minute -= 1440;
      advanceDay(false);
    }
    if (timeState.daylight > 0.15 && !player.moving && state.stamina < 100) {
      state.stamina = Math.min(100, state.stamina + dt * 0.42);
    }
    updatePlots(dt);
    updatePlayer(dt);
    updateParticles(dt);
    targetPulse += dt;
  }

  function formatTime(minute) {
    const normalized = ((minute % 1440) + 1440) % 1440;
    const hours = Math.floor(normalized / 60);
    const minutes = Math.floor(normalized % 60);
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  function getWeatherText() {
    const hour = (state.minute / 60) % 24;
    if (hour < 6.2) return "薄雾";
    if (hour < 16.8) return "晴间多云";
    if (hour < 19.2) return "晚霞";
    return "星夜";
  }

  function getQuestData() {
    return [
      {
        id: "wood",
        title: "收集漂流木材",
        detail: "为第一处落脚点准备材料",
        done: state.totalWood >= 6,
        value: `${Math.min(state.totalWood, 6)}/6`,
      },
      {
        id: "house",
        title: "搭起遮风木屋",
        detail: "点击木屋图纸逐步建造",
        done: state.houseStage >= 2,
        value: `${Math.min(state.houseStage, 2)}/2`,
      },
      {
        id: "plant",
        title: "播下第一粒种子",
        detail: "开垦菜畦并种下蔬菜",
        done: state.totalPlanted >= 1,
        value: `${Math.min(state.totalPlanted, 1)}/1`,
      },
      {
        id: "harvest",
        title: "收获一季蔬菜",
        detail: "照料作物直到成熟",
        done: state.totalHarvested >= 3,
        value: `${Math.min(state.totalHarvested, 3)}/3`,
      },
      {
        id: "beacon",
        title: "点亮求救烽火",
        detail: "让远处的船看见浓烟",
        done: state.beaconBuilt,
        value: state.beaconBuilt ? "完成" : "未完成",
      },
    ];
  }

  function renderQuests(announce = false) {
    const quests = getQuestData();
    const activeIndex = quests.findIndex((quest) => !quest.done);
    $("#questList").innerHTML = quests
      .map((quest, index) => {
        const classes = ["quest-step"];
        if (quest.done) classes.push("is-done");
        else if (index === activeIndex) classes.push("is-active");
        return `
          <li class="${classes.join(" ")}">
            <span class="quest-check">${quest.done ? "✓" : String(index + 1).padStart(2, "0")}</span>
            <span class="quest-copy"><b>${quest.title}</b><small>${quest.detail}</small></span>
            <span class="quest-value">${quest.value}</span>
          </li>
        `;
      })
      .join("");
    const completed = quests.filter((quest) => quest.done).length;
    $("#questCount").textContent = `${completed}/5`;
    $("#questProgress").style.width = `${(completed / 5) * 100}%`;
    if (announce) {
      quests.forEach((quest, index) => {
        if (quest.done && !previousQuestDone[index]) {
          showToast(`岛居计划完成：${quest.title}`, "success");
          playTone("success");
        }
      });
    }
    previousQuestDone = quests.map((quest) => quest.done);
  }

  function updateHUD(force = false) {
    const now = performance.now();
    if (!force && now - lastHudUpdate < 180) return;
    lastHudUpdate = now;
    $("#clockTime").textContent = formatTime(state.minute);
    $("#dayNumber").textContent = `第 ${state.day} 天`;
    $("#weatherText").textContent = getWeatherText();
    $("#woodCount").textContent = state.wood;
    $("#stoneCount").textContent = state.stone;
    $("#waterCount").textContent = state.water;
    $("#foodCount").textContent = state.food;
    updateActionHint();
    renderQuests(force);
  }

  function refreshHUD(announceQuests = false) {
    $("#clockTime").textContent = formatTime(state.minute);
    $("#dayNumber").textContent = `第 ${state.day} 天`;
    $("#weatherText").textContent = getWeatherText();
    $("#woodCount").textContent = state.wood;
    $("#stoneCount").textContent = state.stone;
    $("#waterCount").textContent = state.water;
    $("#foodCount").textContent = state.food;
    updateActionHint();
    renderQuests(announceQuests);
  }

  function dailyReset(slept) {
    state.palms.forEach((palm) => {
      palm.depleted = false;
    });
    state.rocks.forEach((rock) => {
      rock.depleted = false;
    });
    state.barrelReady = true;
    state.water = Math.min(20, state.water + 4);
    for (const plot of state.plots) {
      if (plot.crop && plot.growth < 100 && plot.moisture > 0) {
        plot.growth = Math.min(100, plot.growth + 18);
        plot.moisture = Math.max(0, plot.moisture - 12);
      }
    }
    state.stamina = slept ? 100 : Math.min(100, state.stamina + 32);
  }

  function advanceDay(slept) {
    state.day += 1;
    if (slept) state.minute = 7 * 60;
    dailyReset(slept);
    refreshHUD(false);
    saveGame();
    showToast(slept ? `第 ${state.day} 天。海风带来了新的清晨。` : `第 ${state.day} 天开始了。`, "success");
  }

  function restUntilMorning() {
    if (!started || paused || resting) return;
    resting = true;
    dayWash.classList.add("is-active");
    window.setTimeout(() => {
      advanceDay(true);
      window.setTimeout(() => dayWash.classList.remove("is-active"), 180);
      resting = false;
    }, 420);
  }

  function eatFood() {
    if (!started || paused) return;
    if (state.food <= 0) {
      showToast("没有食物了。去菜园看看吧。", "warning");
      return;
    }
    if (state.stamina >= 98) {
      showToast("现在还不饿。", "warning");
      return;
    }
    state.food -= 1;
    state.stamina = Math.min(100, state.stamina + 28);
    playTone("eat");
    showToast("吃了一份食物，体力恢复了。", "success");
    refreshHUD(false);
    saveGame();
  }

  function showEnding() {
    if (state.beaconCelebrated) return;
    state.beaconCelebrated = true;
    paused = true;
    $("#endDays").textContent = state.day;
    $("#endHarvest").textContent = state.totalHarvested;
    $("#endHouse").textContent = state.houseStage;
    endOverlay.hidden = false;
    saveGame();
  }

  function openHelp() {
    if (!started) return;
    paused = true;
    helpOverlay.hidden = false;
    syncSoundUI();
  }

  function closeOverlay(id) {
    const overlay = document.getElementById(id);
    if (overlay) overlay.hidden = true;
    if (
      helpOverlay.hidden &&
      endOverlay.hidden &&
      confirmOverlay.hidden
    ) {
      paused = false;
    }
  }

  function syncPause() {
    paused = !helpOverlay.hidden || !endOverlay.hidden || !confirmOverlay.hidden;
  }

  function startGame(continueSaved) {
    if (continueSaved && savedGame) state = normalizeState(savedGame);
    else state = makeDefaultState();
    started = true;
    paused = false;
    previousQuestDone = [false, false, false, false, false];
    pointer.active = false;
    player.x = 1.05;
    player.z = 4.72;
    player.target = null;
    pendingInteraction = null;
    introOverlay.classList.add("is-hidden");
    window.setTimeout(() => {
      introOverlay.hidden = true;
    }, 720);
    initAudio();
    if (!state.sound) toggleSound(false);
    refreshHUD(false);
    saveGame();
    window.setTimeout(() => {
      if (!state.crateClaimed) {
        showToast("先从海滩的漂流补给箱开始，或去砍一棵椰树。");
      } else if (state.totalPlanted === 0) {
        showToast("开垦一块菜畦，种下第一粒种子吧。");
      } else {
        showToast("欢迎回到潮汐一隅。");
      }
    }, 850);
  }

  function requestReset() {
    confirmOverlay.hidden = false;
    paused = true;
  }

  function resetGame() {
    state = makeDefaultState();
    player.x = 1.05;
    player.z = 4.72;
    player.target = null;
    pendingInteraction = null;
    previousQuestDone = [false, false, false, false, false];
    particles = [];
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Memory state is still reset.
    }
    helpOverlay.hidden = true;
    endOverlay.hidden = true;
    confirmOverlay.hidden = true;
    paused = false;
    started = true;
    refreshHUD(false);
    showToast("新的漂流开始了。", "success");
  }

  function showSavedButtons() {
    $("#continueButton").hidden = !savedGame;
    if (savedGame) {
      $("#startButton").textContent = "开始新的漂流";
    }
  }

  function initAudio() {
    if (audioContext) {
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      audioContext = new AudioContextClass();
      ambientGain = audioContext.createGain();
      ambientGain.gain.value = state.sound ? 0.028 : 0;
      ambientGain.connect(audioContext.destination);
      const bufferSize = audioContext.sampleRate * 2;
      const buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        data[i] = (Math.random() * 2 - 1) * 0.3;
      }
      ambientSource = audioContext.createBufferSource();
      ambientSource.buffer = buffer;
      ambientSource.loop = true;
      const filter = audioContext.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 420;
      ambientSource.connect(filter);
      filter.connect(ambientGain);
      ambientSource.start();
    } catch {
      audioContext = null;
    }
  }

  function playTone(type) {
    if (!audioContext || !state.sound) return;
    const notes = {
      wood: [170, 120],
      stone: [105, 78],
      water: [640, 520],
      soil: [145, 118],
      plant: [430, 570],
      harvest: [520, 690],
      build: [250, 390],
      success: [440, 660],
      eat: [320, 410],
    };
    const pair = notes[type] || notes.success;
    const now = audioContext.currentTime;
    pair.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = index ? "sine" : "triangle";
      oscillator.frequency.setValueAtTime(frequency, now + index * 0.07);
      gain.gain.setValueAtTime(0.0001, now + index * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.065, now + index * 0.07 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.07 + 0.2);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now + index * 0.07);
      oscillator.stop(now + index * 0.07 + 0.22);
    });
  }

  function toggleSound(forceValue) {
    if (typeof forceValue === "boolean") state.sound = forceValue;
    else state.sound = !state.sound;
    if (state.sound) initAudio();
    if (ambientGain && audioContext) {
      ambientGain.gain.setTargetAtTime(state.sound ? 0.028 : 0, audioContext.currentTime, 0.08);
    }
    syncSoundUI();
    if (started) {
      showToast(state.sound ? "海浪声已开启" : "声音已关闭");
      saveGame();
    }
  }

  function syncSoundUI() {
    const icon = state.sound ? "#i-sound" : "#i-muted";
    $("#soundButton").innerHTML = `<svg><use href="${icon}"></use></svg>`;
    $("#soundButton").setAttribute("aria-label", state.sound ? "关闭声音" : "开启声音");
    $("#modalSoundButton").textContent = `声音：${state.sound ? "开启" : "关闭"}`;
  }

  function onKeyDown(event) {
    if (!started) return;
    if (event.key === "Escape") {
      if (!helpOverlay.hidden) closeOverlay("helpOverlay");
      else if (!confirmOverlay.hidden) closeOverlay("confirmOverlay");
      else if (!endOverlay.hidden) closeOverlay("endOverlay");
      else openHelp();
      return;
    }
    if (paused) return;
    const keyMap = {
      "1": "collect",
      "2": "till",
      "3": "plant",
      "4": "water",
      "5": "build",
      "6": "harvest",
    };
    if (keyMap[event.key]) {
      selectTool(keyMap[event.key]);
      return;
    }
    if (event.key.toLowerCase() === "f") eatFood();
    if (event.key.toLowerCase() === "r") restUntilMorning();
  }

  function bindUI() {
    $$(".tool-button").forEach((button) => {
      button.addEventListener("click", () => selectTool(button.dataset.tool));
    });
    $$(".seed-option").forEach((button) => {
      button.addEventListener("click", () => setSeed(button.dataset.seed));
    });
    $("#startButton").addEventListener("click", () => startGame(false));
    $("#continueButton").addEventListener("click", () => startGame(true));
    $("#restButton").addEventListener("click", restUntilMorning);
    $("#eatButton").addEventListener("click", eatFood);
    $("#soundButton").addEventListener("click", () => toggleSound());
    $("#modalSoundButton").addEventListener("click", () => toggleSound());
    $("#helpButton").addEventListener("click", openHelp);
    $("#resetButton").addEventListener("click", requestReset);
    $("#cancelReset").addEventListener("click", () => closeOverlay("confirmOverlay"));
    $("#confirmReset").addEventListener("click", resetGame);
    $("#continueIslandButton").addEventListener("click", () => closeOverlay("endOverlay"));
    $("#restartEndButton").addEventListener("click", () => {
      endOverlay.hidden = true;
      requestReset();
    });
    $$("[data-close]").forEach((button) => {
      button.addEventListener("click", () => closeOverlay(button.dataset.close));
    });
    $("#rotateLeft").addEventListener("click", () => {
      camera.yaw -= 0.35;
    });
    $("#rotateRight").addEventListener("click", () => {
      camera.yaw += 0.35;
    });
    $("#zoomIn").addEventListener("click", () => {
      camera.distance = clamp(camera.distance - 1.4, 18.5, 31);
    });
    $("#zoomOut").addEventListener("click", () => {
      camera.distance = clamp(camera.distance + 1.4, 18.5, 31);
    });
    $("#resetCamera").addEventListener("click", () => {
      camera.yaw = 0.56;
      camera.pitch = 0.55;
      camera.distance = 24;
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (!started || paused) return;
      pointer.active = true;
      pointer.id = event.pointerId;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.startX = event.clientX;
      pointer.startY = event.clientY;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
      pointer.moved = false;
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("is-grabbing");
    });

    canvas.addEventListener("pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (!pointer.active) {
        updateHover(x, y);
        return;
      }
      const totalDistance = Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY);
      if (totalDistance > 5) pointer.moved = true;
      if (pointer.moved) {
        const dx = event.clientX - pointer.lastX;
        const dy = event.clientY - pointer.lastY;
        camera.yaw -= dx * 0.0062;
        camera.pitch = clamp(camera.pitch + dy * 0.0031, 0.4, 0.72);
        hideWorldTip();
      }
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
    });

    const releasePointer = (event) => {
      if (!pointer.active) return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const shouldTap = !pointer.moved && Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) < 7;
      pointer.active = false;
      pointer.id = null;
      canvas.classList.remove("is-grabbing");
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      if (shouldTap) handleCanvasTap(x, y);
      updateHover(x, y);
    };
    canvas.addEventListener("pointerup", releasePointer);
    canvas.addEventListener("pointercancel", (event) => {
      pointer.active = false;
      pointer.id = null;
      canvas.classList.remove("is-grabbing");
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointerleave", () => {
      if (!pointer.active) {
        hoveredObject = null;
        hideWorldTip();
        canvas.classList.remove("is-pointing");
      }
    });
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        camera.distance = clamp(camera.distance + event.deltaY * 0.012, 18.5, 31);
      },
      { passive: false },
    );
    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", () => {
      pointer.active = false;
      canvas.classList.remove("is-grabbing");
    });
  }

  function gameLoop(now) {
    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    updateGame(dt);
    render(now / 1000);
    updateHUD();
    if (started && !paused && now - lastSaveTime > 6000) {
      lastSaveTime = now;
      saveGame();
    }
    requestAnimationFrame(gameLoop);
  }

  resizeCanvas();
  bindUI();
  showSavedButtons();
  syncSoundUI();
  updateActionHint();
  refreshHUD(false);
  if (new URLSearchParams(window.location.search).get("play") === "1") {
    window.setTimeout(() => startGame(false), 80);
  }
  requestAnimationFrame(gameLoop);
})();
