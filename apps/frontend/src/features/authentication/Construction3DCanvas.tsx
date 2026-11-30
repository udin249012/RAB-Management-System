import { useEffect, useRef } from "react";
import * as THREE from "three";

export type BlueTone = "royal" | "sky" | "navy";

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function easeOut(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function rp(p: number, a: number, b: number) {
  return easeOut(clamp01((p - a) / (b - a)));
}

function makeLatticeTex(repeatX: number, repeatY: number) {
  if (typeof document === "undefined") return new THREE.Texture();
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return new THREE.Texture();

  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = "#f5b30a";
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 114, 114);
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(120, 120);
  ctx.moveTo(120, 8);
  ctx.lineTo(8, 120);
  ctx.stroke();

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGlassLouverTex() {
  if (typeof document === "undefined") return new THREE.Texture();
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return new THREE.Texture();

  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#7dd3fc");
  g.addColorStop(0.5, "#2563eb");
  g.addColorStop(1, "#1e3a8a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(140, 0);
  ctx.lineTo(70, 128);
  ctx.lineTo(-30, 128);
  ctx.fill();

  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(x + 3, 0, 5, 128);
  }
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 120, 512, 8);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface CraneInstance {
  group: THREE.Group;
  top: THREE.Group;
  trolley: THREE.Group;
  cableGroup: THREE.Group;
  hookAssembly: THREE.Group;
  baseYaw: number;
}

interface Construction3DCanvasProps {
  blueTone?: BlueTone;
  className?: string;
}

export function Construction3DCanvas({ blueTone = "royal", className = "" }: Construction3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      // In environments where WebGL is not supported (e.g. headless tests), gracefully return
      return;
    }

    const scene = new THREE.Scene();
    const width = container.clientWidth || 600;
    const height = container.clientHeight || 800;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 180);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // Textures & Materials
    const glassTex = makeGlassLouverTex();
    const matMastLattice = new THREE.MeshStandardMaterial({
      map: makeLatticeTex(1, 14),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.4,
      metalness: 0.25,
    });
    const matJibLattice = new THREE.MeshStandardMaterial({
      map: makeLatticeTex(12, 1),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.4,
      metalness: 0.25,
    });

    const matConcrete = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.78 });
    const matConcreteDark = new THREE.MeshStandardMaterial({ color: 0x8d99a8, roughness: 0.84 });
    const matSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.78 });
    const matCraneYellow = new THREE.MeshStandardMaterial({ color: 0xf5b30a, roughness: 0.38, metalness: 0.25 });
    const matFormwork = new THREE.MeshStandardMaterial({ color: 0xe09f24, roughness: 0.62 });
    const matOrangeMesh = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      roughness: 0.8,
    });
    const matGlassWall = new THREE.MeshStandardMaterial({
      map: glassTex,
      color: 0xdbeafe,
      emissive: 0x0284c7,
      emissiveIntensity: 0.16,
      roughness: 0.16,
      metalness: 0.38,
    });
    const matCabWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const matWorkGlow = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd570, emissiveIntensity: 0.45 });
    const matBeacon = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3.0 });

    // Lights
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e3a8a, blueTone === "sky" ? 1.05 : blueTone === "navy" ? 0.7 : 0.95);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffaf0, blueTone === "sky" ? 1.9 : blueTone === "navy" ? 1.4 : 1.65);
    sunLight.position.set(22, 30, 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 80;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -18;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.8);
    rimLight.position.set(-20, 14, -18);
    scene.add(rimLight);

    // Blueprint base & shadow plane
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(26, 36),
      new THREE.ShadowMaterial({ opacity: 0.25 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.01;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const blueprintGrid = new THREE.GridHelper(32, 24, 0x93c5fd, 0x3b82f6);
    blueprintGrid.position.y = 0.02;
    (blueprintGrid.material as THREE.Material).opacity = 0.24;
    (blueprintGrid.material as THREE.Material).transparent = true;
    scene.add(blueprintGrid);

    // 7-Story Building Construction
    const B_W = 12.6,
      B_D = 9.2,
      F_H = 1.45,
      FLOORS = 7;
    const bldgGroup = new THREE.Group();
    scene.add(bldgGroup);

    const foundSlab = new THREE.Mesh(new THREE.BoxGeometry(B_W + 1.0, 0.38, B_D + 1.0), matConcreteDark);
    foundSlab.position.y = 0.19;
    foundSlab.castShadow = true;
    foundSlab.receiveShadow = true;
    bldgGroup.add(foundSlab);

    const colGeo = new THREE.BoxGeometry(0.38, F_H, 0.38);
    const slabGeo = new THREE.BoxGeometry(B_W + 0.12, 0.18, B_D + 0.12);
    const coreGeo = new THREE.BoxGeometry(3.4, F_H, 2.8);
    const glassGeo = new THREE.BoxGeometry(B_W + 0.22, F_H - 0.04, B_D + 0.22);
    const glowGeo = new THREE.BoxGeometry(B_W - 0.8, F_H - 0.26, B_D - 0.8);

    const floorStructs: THREE.Group[] = [];
    const floorGlasses: THREE.Mesh[] = [];
    const floorNets: THREE.Mesh[] = [];

    for (let f = 0; f < FLOORS; f++) {
      const y0 = 0.38 + f * F_H;
      const sGrp = new THREE.Group();
      sGrp.position.y = y0;

      const coreSeg = new THREE.Mesh(coreGeo, matConcreteDark);
      coreSeg.position.y = F_H / 2;
      coreSeg.castShadow = true;
      sGrp.add(coreSeg);

      // 8 Columns
      const colPositions: Array<[number, number]> = [
        [-B_W / 2 + 0.35, -B_D / 2 + 0.35],
        [0, -B_D / 2 + 0.35],
        [B_W / 2 - 0.35, -B_D / 2 + 0.35],
        [-B_W / 2 + 0.35, B_D / 2 - 0.35],
        [0, B_D / 2 - 0.35],
        [B_W / 2 - 0.35, B_D / 2 - 0.35],
        [-B_W / 2 + 0.35, 0],
        [B_W / 2 - 0.35, 0],
      ];
      colPositions.forEach(([cx, cz]) => {
        const col = new THREE.Mesh(colGeo, matConcrete);
        col.position.set(cx, F_H / 2, cz);
        col.castShadow = true;
        sGrp.add(col);
      });

      const slab = new THREE.Mesh(slabGeo, matConcrete);
      slab.position.y = F_H - 0.09;
      slab.castShadow = true;
      slab.receiveShadow = true;
      sGrp.add(slab);

      const glowBox = new THREE.Mesh(glowGeo, matWorkGlow);
      glowBox.position.y = F_H / 2;
      sGrp.add(glowBox);

      bldgGroup.add(sGrp);
      floorStructs.push(sGrp);

      const glassMesh = new THREE.Mesh(glassGeo, matGlassWall);
      glassMesh.position.y = y0 + F_H / 2;
      bldgGroup.add(glassMesh);
      floorGlasses.push(glassMesh);

      const netBox = new THREE.Mesh(new THREE.BoxGeometry(B_W + 0.28, F_H * 0.56, B_D + 0.28), matOrangeMesh);
      netBox.position.y = y0 + F_H * 0.42;
      bldgGroup.add(netBox);
      floorNets.push(netBox);
    }

    // Top Elevator Core + Placing Boom
    const topCoreGroup = new THREE.Group();
    topCoreGroup.position.y = 0.38 + FLOORS * F_H;

    const topCore = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.8, 3.0), matConcreteDark);
    topCore.position.y = 1.4;
    topCore.castShadow = true;
    const formworkCollar = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.35, 3.5), matFormwork);
    formworkCollar.position.y = 2.05;
    formworkCollar.castShadow = true;
    topCoreGroup.add(topCore, formworkCollar);

    const pumpPivot = new THREE.Group();
    pumpPivot.position.set(0.8, 2.8, -0.4);
    const pArm1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.18), matCabWhite);
    pArm1.position.set(0.55, 1.1, 0);
    pArm1.rotation.z = -0.45;
    const pArm2 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 0.15), matCabWhite);
    pArm2.position.set(0.65, 1.45, 0);
    pArm2.rotation.z = 0.65;
    pumpPivot.add(pArm1, pArm2);
    topCoreGroup.add(pumpPivot);
    bldgGroup.add(topCoreGroup);

    // Tower Crane Builder Helper
    const UP_VEC = new THREE.Vector3(0, 1, 0);
    function addCable(parent: THREE.Group, p1: [number, number, number], p2: [number, number, number], thick: number, mat: THREE.Material) {
      const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
      const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
      const dir = new THREE.Vector3().subVectors(v2, v1);
      const len = dir.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, len, 6), mat);
      m.position.copy(v1).add(v2).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(UP_VEC, dir.normalize());
      parent.add(m);
    }

    function createTowerCrane(
      x: number,
      z: number,
      mastH: number,
      jibLen: number,
      initYaw: number,
      loadType: "beam" | "panel",
    ): CraneInstance {
      const g = new THREE.Group();
      g.position.set(x, 0.02, z);

      const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.48, 2.0), matConcreteDark);
      base.position.y = 0.24;
      base.castShadow = true;
      g.add(base);

      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.86, mastH, 0.86), matMastLattice);
      mast.position.y = 0.48 + mastH / 2;
      mast.castShadow = true;
      g.add(mast);

      const topY = 0.48 + mastH;
      const turntable = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.28, 16), matSteel);
      turntable.position.y = topY + 0.14;
      g.add(turntable);

      const top = new THREE.Group();
      top.position.y = topY + 0.28;
      top.rotation.y = initYaw;

      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.2, 0.95), matCabWhite);
      cab.position.set(0.35, 0.55, 0.88);
      cab.castShadow = true;
      const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.98), matGlassWall);
      cabWin.position.set(0.45, 0.65, 0.88);
      top.add(cab, cabWin);

      const cLen = 4.2;
      const totalJib = jibLen + cLen;
      const jibMid = (jibLen - cLen) / 2;
      const jib = new THREE.Mesh(new THREE.BoxGeometry(totalJib, 0.78, 0.78), matJibLattice);
      jib.position.set(jibMid, 0.39, 0);
      jib.castShadow = true;
      top.add(jib);

      const cw = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.12, 1.15), matConcreteDark);
      cw.position.set(-cLen + 0.85, 0.48, 0);
      cw.castShadow = true;
      top.add(cw);

      const apexH = 3.1;
      const apex = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.5, 4), matCraneYellow);
      apex.position.set(0, 1.85, 0);
      apex.rotation.y = Math.PI / 4;
      top.add(apex);

      addCable(top, [0, apexH, 0], [jibLen * 0.52, 0.78, 0], 0.032, matSteel);
      addCable(top, [0, apexH, 0], [jibLen * 0.88, 0.78, 0], 0.032, matSteel);
      addCable(top, [0, apexH, 0], [-cLen + 0.3, 0.78, 0], 0.036, matSteel);

      const bcn = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), matBeacon);
      bcn.position.set(0, apexH + 0.15, 0);
      top.add(bcn);

      const trolley = new THREE.Group();
      trolley.position.set(jibLen * 0.55, -0.05, 0);
      trolley.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.92), matSteel));

      const cableGroup = new THREE.Group();
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), matSteel);
      c1.position.set(0, -0.5, 0.14);
      const c2 = c1.clone();
      c2.position.z = -0.14;
      cableGroup.add(c1, c2);
      trolley.add(cableGroup);

      const hookAssembly = new THREE.Group();
      hookAssembly.position.y = -3.0;

      const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.4, 0.38), matCraneYellow);
      hookAssembly.add(hookBlock);

      const loadObj =
        loadType === "beam"
          ? new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.24, 0.28), matSteel)
          : new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.1, 0.45), matFormwork);
      loadObj.position.y = -0.95;
      loadObj.castShadow = true;
      addCable(hookAssembly, [0, -0.16, 0], [-0.75, -0.88, 0], 0.018, matSteel);
      addCable(hookAssembly, [0, -0.16, 0], [0.75, -0.88, 0], 0.018, matSteel);
      hookAssembly.add(loadObj);

      trolley.add(hookAssembly);
      top.add(trolley);
      g.add(top);
      scene.add(g);
      return { group: g, top, trolley, cableGroup, hookAssembly, baseYaw: initYaw };
    }

    const craneFrontR = createTowerCrane(8.8, 2.2, 17.2, 11.4, 2.85, "beam");
    const craneBackL = createTowerCrane(-8.6, -3.4, 15.0, 10.2, -0.45, "panel");

    // Fixed realistic progress (approx 68% construction phase)
    const applyProgress = (p: number) => {
      const pf = rp(p, 0, 12);
      foundSlab.visible = pf > 0.01;
      foundSlab.scale.y = Math.max(0.01, pf);

      for (let f = 0; f < FLOORS; f++) {
        const sP = rp(p, 10 + f * 7.5, 17 + f * 7.5);
        const struct = floorStructs[f];
        if (struct) {
          struct.visible = sP > 0.01;
          struct.scale.y = Math.max(0.01, sP);
        }

        const gP = rp(p, 44 + f * 7.5, 51 + f * 7.5);
        const glass = floorGlasses[f];
        if (glass) {
          glass.visible = gP > 0.02;
          glass.scale.y = Math.max(0.01, gP);
        }

        const net = floorNets[f];
        if (net) {
          net.visible = sP > 0.65 && gP < 0.25 && f >= 2;
        }
      }

      const cP = rp(p, 56, 68);
      topCoreGroup.visible = cP > 0.01;
      topCoreGroup.scale.y = Math.max(0.01, cP);
    };

    applyProgress(68.0);

    // Camera Orbit Controller
    const camState = {
      target: new THREE.Vector3(0.2, 6.2, 0),
      desiredTarget: new THREE.Vector3(0.2, 6.2, 0),
      spherical: new THREE.Spherical(),
      desiredSpherical: new THREE.Spherical(),
      isDragging: false,
      isPanning: false,
      prevX: 0,
      prevY: 0,
      pinchDist: 0,
    };

    const setCam = (posArr: [number, number, number], tgtArr: [number, number, number], immediate?: boolean) => {
      camState.desiredTarget.set(tgtArr[0], tgtArr[1], tgtArr[2]);
      const off = new THREE.Vector3(posArr[0], posArr[1], posArr[2]).sub(camState.desiredTarget);
      camState.desiredSpherical.setFromVector3(off);
      if (immediate) {
        camState.target.copy(camState.desiredTarget);
        camState.spherical.copy(camState.desiredSpherical);
      }
    };
    // Default Aerial Iso Preset
    setCam([-17.5, 14.5, 20.5], [0.2, 6.2, 0.0], true);

    const clampCam = () => {
      camState.desiredSpherical.phi = Math.max(0.14, Math.min(Math.PI * 0.48, camState.desiredSpherical.phi));
      camState.desiredSpherical.radius = Math.max(9.0, Math.min(52.0, camState.desiredSpherical.radius));
    };

    const canvasDom = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      camState.isDragging = true;
      camState.isPanning = e.button === 2 || e.shiftKey;
      camState.prevX = e.clientX;
      camState.prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!camState.isDragging) return;
      const dx = e.clientX - camState.prevX;
      const dy = e.clientY - camState.prevY;
      if (camState.isPanning) {
        const pan = camState.desiredSpherical.radius * 0.0014;
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
        camState.desiredTarget.addScaledVector(right, -dx * pan);
        camState.desiredTarget.addScaledVector(up, dy * pan);
      } else {
        camState.desiredSpherical.theta -= dx * 0.0055;
        camState.desiredSpherical.phi -= dy * 0.0045;
        clampCam();
      }
      camState.prevX = e.clientX;
      camState.prevY = e.clientY;
    };

    const onPointerUp = () => {
      camState.isDragging = false;
      camState.isPanning = false;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camState.desiredSpherical.radius *= 1 + e.deltaY * 0.001;
      clampCam();
    };

    const onTouchStart = (e: TouchEvent) => {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      if (t0 && t1) {
        camState.pinchDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      if (t0 && t1 && camState.pinchDist > 0) {
        const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        if (dist > 0) {
          camState.desiredSpherical.radius *= camState.pinchDist / dist;
          clampCam();
          camState.pinchDist = dist;
        }
      }
    };

    canvasDom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvasDom.addEventListener("contextmenu", onContextMenu);
    canvasDom.addEventListener("wheel", onWheel, { passive: false });
    canvasDom.addEventListener("touchstart", onTouchStart, { passive: true });
    canvasDom.addEventListener("touchmove", onTouchMove, { passive: true });

    // Handle container resize dynamically via ResizeObserver
    const resizeHandler = (w: number, h: number) => {
      if (w > 0 && h > 0 && renderer) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        resizeHandler(w, h);
      }
    });
    ro.observe(container);

    // Animation loop (Live Cranes & Smooth Auto-Orbit)
    const clock = new THREE.Clock();
    let animId = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();

      // Live Crane Animation
      craneFrontR.top.rotation.y = craneFrontR.baseYaw + Math.sin(t * 0.32) * 0.32;
      craneFrontR.trolley.position.x = 6.4 + Math.sin(t * 0.5) * 2.0;
      const h1 = 2.2 + Math.abs(Math.sin(t * 0.72)) * 2.2;
      craneFrontR.cableGroup.scale.y = h1;
      craneFrontR.hookAssembly.position.y = -h1;

      craneBackL.top.rotation.y = craneBackL.baseYaw + Math.cos(t * 0.28) * 0.32;
      craneBackL.trolley.position.x = 5.6 + Math.cos(t * 0.44) * 1.6;
      const h2 = 1.9 + Math.abs(Math.cos(t * 0.65)) * 1.6;
      craneBackL.cableGroup.scale.y = h2;
      craneBackL.hookAssembly.position.y = -h2;

      pumpPivot.rotation.y = Math.sin(t * 0.65) * 0.55;
      matBeacon.emissiveIntensity = Math.max(0.25, 1.5 + Math.sin(t * 5.2) * 2.5);

      // Auto-Orbit when user is not actively dragging
      if (!camState.isDragging) {
        camState.desiredSpherical.theta += dt * 0.12;
      }

      camState.target.lerp(camState.desiredTarget, 0.08);
      camState.spherical.radius += (camState.desiredSpherical.radius - camState.spherical.radius) * 0.08;
      camState.spherical.phi += (camState.desiredSpherical.phi - camState.spherical.phi) * 0.08;
      camState.spherical.theta += (camState.desiredSpherical.theta - camState.spherical.theta) * 0.08;

      const off = new THREE.Vector3().setFromSpherical(camState.spherical);
      camera.position.copy(camState.target).add(off);
      camera.lookAt(camState.target);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      canvasDom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      canvasDom.removeEventListener("contextmenu", onContextMenu);
      canvasDom.removeEventListener("wheel", onWheel);
      canvasDom.removeEventListener("touchstart", onTouchStart);
      canvasDom.removeEventListener("touchmove", onTouchMove);

      // Recursive disposal
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else if (obj.material) {
            obj.material.dispose();
          }
        }
      });
      glassTex.dispose();
      renderer?.dispose();
      if (renderer?.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [blueTone]);

  const bgStyle =
    blueTone === "sky"
      ? "radial-gradient(circle at 60% 35%, #60a5fa 0%, #2563eb 58%, #1d4ed8 100%)"
      : blueTone === "navy"
        ? "radial-gradient(circle at 60% 35%, #163470 0%, #0a1b42 58%, #040c21 100%)"
        : "radial-gradient(circle at 60% 35%, #2563eb 0%, #13409c 55%, #092054 100%)";

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing select-none overflow-hidden ${className}`}
      style={{ background: bgStyle }}
    />
  );
}

// Re-export as ArchitecturalShowcaseCanvas for backwards compatibility
export { Construction3DCanvas as ArchitecturalShowcaseCanvas };
