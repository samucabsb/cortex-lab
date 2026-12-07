import * as THREE from "three";
import { ROOM_ZONES, SCIENTISTS, SCIENTIST_ORDER, WORLD_BOUNDS } from "../domain/worldLayout";

export interface BuiltLabWorld {
  root: THREE.Group;
  floorMesh: THREE.Mesh;
  seeThroughTargets: THREE.Group;
  clickMarker: THREE.Mesh;
  stationMarker: THREE.Mesh;
  animate: (dt: number, elapsed: number, prismaCompleted: boolean, hitlAlert: boolean) => void;
  dispose: () => void;
}

const PAL = {
  wallMain: "#F3EFE7",
  wallTrim: "#363D49",
  wallCap: "#C7BFB3",
  wood: "#8B5E3C",
  woodTop: "#B78456",
  woodDark: "#4B3322",
  slateDesk: "#E2E8F0",
  slateTrim: "#475569",
  metal: "#334155",
  metalLight: "#94A3B8",
  glass: "#BAE6FD",
  pot: "#B4533C",
  leaf: "#3F7D4C",
  leafDark: "#2B5B36",
  screenBg: "#0F172A",
  paper: "#FFFDF7",
  gold: "#D9B45A",
};

function makePixelTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  return tex;
}

function createFloorTileTexture(baseHex: string, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const c = new THREE.Color(baseHex);
  const darker = c.clone().multiplyScalar(0.92).getStyle();
  const grout = c.clone().multiplyScalar(0.84).getStyle();
  const tex = makePixelTexture(32, 32, (g, w, h) => {
    g.fillStyle = baseHex;
    g.fillRect(0, 0, w, h);
    g.fillStyle = darker;
    g.fillRect(0, 0, 16, 16);
    g.fillRect(16, 16, 16, 16);
    g.fillStyle = grout;
    g.fillRect(0, 0, w, 1);
    g.fillRect(0, 16, w, 1);
    g.fillRect(0, 0, 1, h);
    g.fillRect(16, 0, 1, h);
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function createTelemetryScreenTexture(): THREE.CanvasTexture {
  const tex = makePixelTexture(48, 64, (g, w, h) => {
    g.fillStyle = PAL.screenBg;
    g.fillRect(0, 0, w, h);
    const colors = ["#60A5FA", "#34D399", "#FBBF24", "#A78BFA", "#E2E8F0"];
    let seed = 19;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 3; y < h; y += 3) {
      let x = 3 + Math.floor(rnd() * 3) * 3;
      while (x < w - 5 && rnd() < 0.85) {
        const len = 3 + Math.floor(rnd() * 9);
        g.fillStyle = colors[Math.floor(rnd() * colors.length)];
        g.fillRect(x, y, Math.min(len, w - 3 - x), 1);
        x += len + 2;
      }
    }
  });
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 0.55);
  return tex;
}

function createPicoBoardTexture(): THREE.CanvasTexture {
  return makePixelTexture(96, 56, (g, w, h) => {
    g.fillStyle = "#1E3A2F";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#8B5E3C";
    g.lineWidth = 4;
    g.strokeRect(1, 1, w - 2, h - 2);
    // 2x2 PICO quadrants
    g.fillStyle = "rgba(255,255,255,0.22)";
    g.fillRect(48, 6, 1, h - 12);
    g.fillRect(8, 28, w - 16, 1);

    const drawQuad = (qx: number, qy: number, letter: string, color: string) => {
      g.fillStyle = color;
      g.font = "bold 9px monospace";
      g.fillText(letter, qx + 4, qy + 11);
      g.fillStyle = "#E2E8F0";
      g.fillRect(qx + 16, qy + 6, 18, 2);
      g.fillStyle = "#94A3B8";
      g.fillRect(qx + 4, qy + 15, 28, 1);
      g.fillRect(qx + 4, qy + 18, 22, 1);
    };
    drawQuad(8, 5, "P", "#93C5FD");
    drawQuad(52, 5, "I", "#6EE7B7");
    drawQuad(8, 30, "C", "#FCD34D");
    drawQuad(52, 30, "O", "#F9A8D4");
  });
}

function createRob2WallChartTexture(): THREE.CanvasTexture {
  return makePixelTexture(72, 44, (g, w, h) => {
    g.fillStyle = "#FFFDF8";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#334155";
    g.fillRect(0, 0, w, 6);
    const bars = [
      { y: 11, g: 34, a: 12, r: 8 },
      { y: 19, g: 40, a: 10, r: 4 },
      { y: 27, g: 26, a: 18, r: 10 },
      { y: 35, g: 44, a: 6, r: 4 },
    ];
    for (const b of bars) {
      g.fillStyle = "#10B981";
      g.fillRect(8, b.y, b.g, 4);
      g.fillStyle = "#F59E0B";
      g.fillRect(8 + b.g, b.y, b.a, 4);
      g.fillStyle = "#EF4444";
      g.fillRect(8 + b.g + b.a, b.y, b.r, 4);
    }
  });
}

function createBookshelfTexture(): THREE.CanvasTexture {
  return makePixelTexture(64, 64, (g, w, h) => {
    g.fillStyle = "#4B3322";
    g.fillRect(0, 0, w, h);
    const colors = ["#7C2128", "#2B5B84", "#C99A3B", "#2F6A4A", "#6B3FA0", "#94A3B8", "#D97706"];
    for (let row = 0; row < 4; row++) {
      const sy = 3 + row * 15;
      g.fillStyle = "#2E1E14";
      g.fillRect(3, sy, w - 6, 12);
      let bx = 4;
      let idx = row * 3;
      while (bx < w - 6) {
        const bw = 2 + (idx % 2);
        const bh = 8 + ((idx * 5) % 4);
        g.fillStyle = colors[idx % colors.length];
        g.fillRect(bx, sy + 12 - bh, bw, bh);
        bx += bw + (idx % 4 === 0 ? 2 : 1);
        idx++;
      }
      g.fillStyle = "#8B5E3C";
      g.fillRect(2, sy + 12, w - 4, 2);
    }
  });
}

function createWallPlaqueTexture(title: string, accent: string): THREE.CanvasTexture {
  return makePixelTexture(256, 48, (g, w, h) => {
    g.fillStyle = "#1E293B";
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, 0, 10, h);
    g.fillStyle = "#F8FAFC";
    g.font = "bold 17px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(title, (w + 10) / 2, h / 2, w - 26);
  });
}

export function buildLabWorld(): BuiltLabWorld {
  const root = new THREE.Group();
  root.name = "CortexLabWorld";
  const seeThroughTargets = new THREE.Group();
  root.add(seeThroughTargets);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const keepGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const keepMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const keepTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const matCache = new Map<string, THREE.MeshLambertMaterial>();
  const lambert = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) => {
    const key = color + JSON.stringify(extra);
    if (!matCache.has(key)) {
      matCache.set(
        key,
        keepMat(new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }))
      );
    }
    return matCache.get(key)!;
  };

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: string | THREE.Material,
    x: number,
    y: number,
    z: number,
    { shadow = true, floor = true } = {}
  ) => {
    const mesh = new THREE.Mesh(
      keepGeo(new THREE.BoxGeometry(w, h, d)),
      typeof mat === "string" ? lambert(mat) : mat
    );
    mesh.position.set(x, floor ? y + h / 2 : y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // --- 1. MAIN FLOOR & ROOM TILES ---
  const totalW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
  const totalD = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
  const promenadeTex = keepTex(createFloorTileTexture("#ECE8E0", 18, 8));
  const floorMesh = new THREE.Mesh(
    keepGeo(new THREE.PlaneGeometry(totalW, totalD).rotateX(-Math.PI / 2)),
    keepMat(new THREE.MeshLambertMaterial({ map: promenadeTex }))
  );
  floorMesh.position.set(0, 0, 0);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  // Subtle plinth under building
  addBox(root, totalW + 0.8, 0.35, totalD + 0.8, "#CBD5E1", 0, -0.35, 0, {
    shadow: false,
  });

  // Per-room tiled floor overlays
  for (const zone of ROOM_ZONES) {
    const rw = zone.bounds.maxX - zone.bounds.minX;
    const rd = zone.bounds.maxZ - zone.bounds.minZ;
    const cx = (zone.bounds.minX + zone.bounds.maxX) / 2;
    const cz = (zone.bounds.minZ + zone.bounds.maxZ) / 2;
    const tex = keepTex(createFloorTileTexture(zone.floorHexDay, Math.round(rw / 1.5), Math.round(rd / 1.5)));
    const tile = new THREE.Mesh(
      keepGeo(new THREE.PlaneGeometry(rw - 0.1, rd - 0.1).rotateX(-Math.PI / 2)),
      keepMat(new THREE.MeshLambertMaterial({ map: tex }))
    );
    tile.position.set(cx, 0.008, cz);
    tile.receiveShadow = true;
    root.add(tile);
  }

  // Woven scholarly rug in Central HITL Atrium (around Researcher spawn)
  addBox(root, 4.6, 0.025, 3.2, "#334155", 0, 0.004, 4.2, { shadow: false });
  addBox(root, 4.2, 0.03, 2.8, "#E2E8F0", 0, 0.006, 4.2, { shadow: false });

  // --- 2. EXTERIOR BACK & SIDE WALLS ---
  addBox(root, totalW + 0.4, 4.4, 0.35, PAL.wallMain, 0, 0, -8.1);
  addBox(root, totalW + 0.4, 0.9, 0.38, PAL.wallTrim, 0, 0, -8.08, { shadow: false });
  addBox(root, 0.35, 4.4, totalD + 0.2, PAL.wallMain, -18.1, 0, 0);
  addBox(root, 0.35, 4.4, totalD + 0.2, PAL.wallMain, 18.1, 0, 0);

  // Room plaques along the back wall
  for (const zone of ROOM_ZONES) {
    const cx = (zone.bounds.minX + zone.bounds.maxX) / 2;
    const plaqueTex = keepTex(createWallPlaqueTexture(zone.shortLabel, zone.accentHex));
    const plaque = new THREE.Mesh(
      keepGeo(new THREE.PlaneGeometry(2.6, 0.65)),
      keepMat(new THREE.MeshBasicMaterial({ map: plaqueTex }))
    );
    plaque.position.set(cx, 3.75, -7.88);
    root.add(plaque);
  }

  // --- 3. PARTITION WALLS (into seeThroughTargets so Bayer dither reveals player behind them!) ---
  const glassMat = keepMat(
    new THREE.MeshLambertMaterial({
      color: PAL.glass,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  for (const wx of [-10.8, -3.6, 3.6, 10.8]) {
    // North partition segment (z: -8.0 .. -2.4)
    addBox(seeThroughTargets, 0.28, 1.35, 5.6, PAL.wallTrim, wx, 0, -5.2);
    addBox(seeThroughTargets, 0.2, 1.9, 5.5, glassMat, wx, 1.35, -5.2, { shadow: false });
    addBox(seeThroughTargets, 0.3, 0.35, 5.6, PAL.wallCap, wx, 3.25, -5.2);

    // Doorway overhead lintel (z: -2.4 .. +0.4)
    addBox(seeThroughTargets, 0.3, 0.75, 2.8, PAL.wallCap, wx, 2.85, -1.0);

    // South partition segment (z: +0.4 .. +2.6)
    addBox(seeThroughTargets, 0.28, 1.35, 2.2, PAL.wallTrim, wx, 0, 1.5);
    addBox(seeThroughTargets, 0.2, 1.9, 2.1, glassMat, wx, 1.35, 1.5, { shadow: false });
    addBox(seeThroughTargets, 0.3, 0.35, 2.2, PAL.wallCap, wx, 3.25, 1.5);
  }

  // Low front dollhouse curb wall (z = +8.05) with entrance gap at x: -2.0..+2.0
  addBox(seeThroughTargets, 16.0, 0.68, 0.32, PAL.wallTrim, -10.0, 0, 8.05);
  addBox(seeThroughTargets, 16.0, 0.14, 0.38, PAL.wallCap, -10.0, 0.68, 8.05);
  addBox(seeThroughTargets, 16.0, 0.68, 0.32, PAL.wallTrim, 10.0, 0, 8.05);
  addBox(seeThroughTargets, 16.0, 0.14, 0.38, PAL.wallCap, 10.0, 0.68, 8.05);

  // --- 4. DESKS, ANIMATED SCREENS & SCIENTIST WORKSTATIONS ---
  const screenTex = keepTex(createTelemetryScreenTexture());
  const screenMat = keepMat(
    new THREE.MeshBasicMaterial({ map: screenTex })
  );

  const buildDesk = (x: number, z: number, w: number, d: number, topColor: string) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    addBox(g, w, 0.1, d, topColor, 0, 0.78, 0);
    addBox(g, w - 0.14, 0.78, 0.08, PAL.metal, 0, 0, -d / 2 + 0.1);
    addBox(g, 0.1, 0.78, d - 0.16, PAL.metal, -w / 2 + 0.14, 0, 0);
    addBox(g, 0.1, 0.78, d - 0.16, PAL.metal, w / 2 - 0.14, 0, 0);
    seeThroughTargets.add(g);
    return g;
  };

  const buildMonitor = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    addBox(parent, 0.14, 0.2, 0.14, PAL.metal, x, y, z, { shadow: false });
    addBox(parent, 0.85, 0.56, 0.06, PAL.metal, x, y + 0.16, z);
    const screen = new THREE.Mesh(
      keepGeo(new THREE.PlaneGeometry(0.75, 0.46)),
      screenMat
    );
    screen.position.set(x, y + 0.44, z + 0.036);
    parent.add(screen);
  };

  for (const id of SCIENTIST_ORDER) {
    const s = SCIENTISTS[id];
    const desk = buildDesk(
      s.deskPosition.x,
      s.deskPosition.z,
      s.deskSize.w,
      s.deskSize.d,
      id === "turing" || id === "rosalind" ? PAL.woodTop : PAL.slateDesk
    );

    // Every scientist gets a crisp laptop/monitor or papers on their bench
    if (id === "turing") {
      // PICO notebook + red coffee mug
      addBox(desk, 0.55, 0.04, 0.42, PAL.paper, -0.45, 0.88, 0.05, { shadow: false });
      addBox(desk, 0.24, 0.02, 0.34, "#3B82F6", -0.45, 0.91, 0.05, { shadow: false });
      addBox(desk, 0.18, 0.22, 0.18, "#B91C1C", 0.65, 0.88, 0.1);
    } else if (id === "ada") {
      buildMonitor(desk, -0.32, 0.88, -0.2);
      buildMonitor(desk, 0.42, 0.88, -0.2);
    } else if (id === "cross") {
      buildMonitor(desk, -0.25, 0.88, -0.15);
      // Crossref stack + stamp
      addBox(desk, 0.38, 0.12, 0.3, PAL.paper, 0.45, 0.88, 0.15, { shadow: false });
      addBox(desk, 0.2, 0.16, 0.2, "#2563EB", 0.45, 1.0, 0.15, { shadow: false });
    } else if (id === "fitz") {
      buildMonitor(desk, -0.35, 0.88, -0.18);
      // Brass optical microscope
      addBox(desk, 0.26, 0.08, 0.26, PAL.metal, 0.42, 0.88, 0.1);
      addBox(desk, 0.1, 0.36, 0.1, PAL.gold, 0.42, 0.96, 0.04);
      addBox(desk, 0.1, 0.16, 0.22, PAL.gold, 0.42, 1.24, 0.12);
    } else if (id === "cochrane") {
      buildMonitor(desk, 0, 0.88, -0.2);
      addBox(desk, 0.45, 0.08, 0.32, "#991B1B", 0.45, 0.88, 0.18, { shadow: false });
    }
  }

  // Central HITL Hub Command Desk
  const hubDesk = buildDesk(0, -3.4, 3.0, 1.5, PAL.woodTop);
  buildMonitor(hubDesk, -0.75, 0.88, -0.2);
  buildMonitor(hubDesk, 0.75, 0.88, -0.2);
  const hitlTrayMat = keepMat(
    new THREE.MeshLambertMaterial({ color: "#F59E0B", emissive: "#000000" })
  );
  addBox(hubDesk, 0.65, 0.12, 0.5, hitlTrayMat, 0, 0.88, 0.18, { shadow: false });

  // --- 5. ROOM WALL PROPS & SPECIAL EQUIPMENT ---
  // Sala 01: Digital PICO Chalkboard
  const picoTex = keepTex(createPicoBoardTexture());
  const picoBoard = new THREE.Mesh(
    keepGeo(new THREE.PlaneGeometry(3.4, 2.0)),
    keepMat(new THREE.MeshBasicMaterial({ map: picoTex }))
  );
  picoBoard.position.set(-14.4, 2.25, -7.88);
  root.add(picoBoard);

  // Sala 02: OpenAlex / PubMed Server Rack with animated LEDs
  const rack = new THREE.Group();
  rack.position.set(-9.3, 0, -7.1);
  addBox(rack, 1.5, 2.8, 0.95, "#1E293B", 0, 0, 0);
  const serverLeds: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    addBox(rack, 1.28, 0.45, 0.06, "#0F172A", 0, 0.35 + i * 0.6, 0.48, { shadow: false });
    const ledMat = keepMat(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? "#10B981" : "#38BDF8",
      })
    );
    serverLeds.push(ledMat);
    addBox(rack, 0.12, 0.1, 0.04, ledMat, -0.45, 0.52 + i * 0.6, 0.52, { shadow: false });
  }
  seeThroughTargets.add(rack);

  // Sala 03: Large Wall Telemetry Banner
  const hubBannerTex = keepTex(createWallPlaqueTexture("HITL • TRIAGEM & VIÉS", "#F59E0B"));
  const hubBanner = new THREE.Mesh(
    keepGeo(new THREE.PlaneGeometry(3.8, 0.95)),
    keepMat(new THREE.MeshBasicMaterial({ map: hubBannerTex }))
  );
  hubBanner.position.set(0, 2.35, -7.88);
  root.add(hubBanner);

  // Sala 04: Cochrane RoB 2 Audit Wall Chart
  const robTex = keepTex(createRob2WallChartTexture());
  const robChart = new THREE.Mesh(
    keepGeo(new THREE.PlaneGeometry(2.8, 1.7)),
    keepMat(new THREE.MeshBasicMaterial({ map: robTex }))
  );
  robChart.position.set(7.2, 2.25, -7.88);
  root.add(robChart);

  // Sala 05: PRISMA Bookshelf + Rosalind's Open/Closed Dossier + Star Sparkles
  const shelfTex = keepTex(createBookshelfTexture());
  addBox(seeThroughTargets, 4.6, 3.0, 0.85, PAL.woodDark, 14.4, 0, -7.1);
  const shelfFace = new THREE.Mesh(
    keepGeo(new THREE.PlaneGeometry(4.3, 2.7)),
    keepMat(new THREE.MeshBasicMaterial({ map: shelfTex }))
  );
  shelfFace.position.set(14.4, 1.5, -6.66);
  seeThroughTargets.add(shelfFace);

  const openDossierGroup = new THREE.Group();
  openDossierGroup.position.set(14.4, 0.89, -3.4);
  addBox(openDossierGroup, 0.9, 0.04, 0.6, "#E2C98F", 0, 0, 0, { shadow: false });
  addBox(openDossierGroup, 0.38, 0.05, 0.5, PAL.paper, -0.22, 0.02, 0, { shadow: false });
  addBox(openDossierGroup, 0.38, 0.05, 0.5, PAL.paper, 0.22, 0.02, 0, { shadow: false });
  root.add(openDossierGroup);

  const closedDossierGroup = new THREE.Group();
  closedDossierGroup.position.set(14.4, 0.92, -3.4);
  addBox(closedDossierGroup, 0.72, 0.14, 0.54, "#5B3256", 0, 0, 0, { shadow: false });
  addBox(closedDossierGroup, 0.42, 0.16, 0.28, PAL.gold, 0, 0.02, 0, { shadow: false });
  closedDossierGroup.visible = false;
  root.add(closedDossierGroup);

  const prismaStars: THREE.Mesh[] = [];
  const starMat = keepMat(new THREE.MeshBasicMaterial({ color: "#FBBF24" }));
  for (let i = 0; i < 4; i++) {
    const star = new THREE.Mesh(keepGeo(new THREE.OctahedronGeometry(0.11, 0)), starMat);
    star.position.set(14.4 + (i - 1.5) * 0.45, 1.4, -3.4 + (i % 2 === 0 ? 0.25 : -0.25));
    star.visible = false;
    root.add(star);
    prismaStars.push(star);
  }

  // Potted botanical plants
  const buildPlant = (px: number, pz: number) => {
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
    const pot = new THREE.Mesh(
      keepGeo(new THREE.CylinderGeometry(0.34, 0.26, 0.56, 8)),
      lambert(PAL.pot)
    );
    pot.position.y = 0.28;
    const crown1 = new THREE.Mesh(
      keepGeo(new THREE.DodecahedronGeometry(0.46, 0)),
      lambert(PAL.leaf)
    );
    crown1.position.y = 0.92;
    const crown2 = new THREE.Mesh(
      keepGeo(new THREE.DodecahedronGeometry(0.32, 0)),
      lambert(PAL.leafDark)
    );
    crown2.position.set(0.14, 1.32, -0.06);
    for (const m of [pot, crown1, crown2]) {
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    seeThroughTargets.add(g);
  };
  buildPlant(-2.7, -7.0);
  buildPlant(2.7, -7.0);
  buildPlant(16.85, 6.55);

  // --- 6. FLOOR INTERACTION & CLICK TARGET RINGS ---
  const clickMarker = new THREE.Mesh(
    keepGeo(new THREE.RingGeometry(0.24, 0.36, 20).rotateX(-Math.PI / 2)),
    keepMat(
      new THREE.MeshBasicMaterial({
        color: "#2563EB",
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    )
  );
  clickMarker.position.y = 0.025;
  clickMarker.visible = false;
  root.add(clickMarker);

  const stationMarker = new THREE.Mesh(
    keepGeo(new THREE.RingGeometry(0.65, 0.82, 24).rotateX(-Math.PI / 2)),
    keepMat(
      new THREE.MeshBasicMaterial({
        color: "#F59E0B",
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    )
  );
  stationMarker.position.y = 0.022;
  stationMarker.visible = false;
  root.add(stationMarker);

  const animate = (
    dt: number,
    elapsed: number,
    prismaCompleted: boolean,
    hitlAlert: boolean
  ) => {
    // Scroll live telemetry monitors subtly
    screenTex.offset.y = (screenTex.offset.y + dt * 0.12) % 1;

    // Blink OpenAlex server LEDs
    serverLeds.forEach((m, idx) => {
      const on = Math.sin(elapsed * (3.2 + idx * 1.1) + idx) > -0.2;
      m.color.setHex(
        on ? (idx % 2 === 0 ? 0x10b981 : 0x38bdf8) : 0x1e293b
      );
    });

    // HITL tray pulse when awaiting human decision
    if (hitlAlert) {
      const p = 0.4 + 0.6 * Math.abs(Math.sin(elapsed * 3.5));
      hitlTrayMat.emissive.setRGB(0.8 * p, 0.45 * p, 0.05 * p);
    } else {
      hitlTrayMat.emissive.setRGB(0, 0, 0);
    }

    // PRISMA dossier celebration state
    openDossierGroup.visible = !prismaCompleted;
    closedDossierGroup.visible = prismaCompleted;
    prismaStars.forEach((star, idx) => {
      star.visible = prismaCompleted;
      if (prismaCompleted) {
        star.rotation.y += dt * 2.2;
        star.position.y = 1.35 + Math.sin(elapsed * 3 + idx * 1.3) * 0.14;
      }
    });

    // Gentle pulse on floor markers
    if (clickMarker.visible) {
      const s = 0.88 + 0.16 * Math.sin(elapsed * 6);
      clickMarker.scale.set(s, 1, s);
    }
    if (stationMarker.visible) {
      const s = 0.94 + 0.08 * Math.sin(elapsed * 4.5);
      stationMarker.scale.set(s, 1, s);
    }
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return {
    root,
    floorMesh,
    seeThroughTargets,
    clickMarker,
    stationMarker,
    animate,
    dispose,
  };
}
