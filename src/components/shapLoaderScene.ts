import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export interface ShapBarSpec {
  label: string;
  positive: boolean;
  minHeight: number;
  maxHeight: number;
}

const BAR_SPECS: readonly ShapBarSpec[] = [
  { label: 'Payment History', positive: true, minHeight: 1.35, maxHeight: 2.35 },
  { label: 'Credit Utilization', positive: false, minHeight: 0.9, maxHeight: 1.7 },
  { label: 'Income', positive: true, minHeight: 1.15, maxHeight: 2.15 },
  { label: 'Debts', positive: false, minHeight: 0.75, maxHeight: 1.55 },
  { label: 'Loan Age', positive: true, minHeight: 0.95, maxHeight: 1.9 },
  { label: 'UPI Cash Flow', positive: true, minHeight: 1.2, maxHeight: 2.2 },
  { label: 'Volatility', positive: false, minHeight: 0.8, maxHeight: 1.5 },
  { label: 'Bill Streak', positive: true, minHeight: 1.0, maxHeight: 1.95 },
];

const CYCLE_DURATION = 3.6; // seconds per full loop
const POSITIVE_COLOR = 0x14d8b4;
const POSITIVE_EMISSIVE = 0x0ea58a;
const NEGATIVE_COLOR = 0xff5a4f;
const NEGATIVE_EMISSIVE = 0xe8412c;
const GOLD_COLOR = 0xf0b84c;
const GOLD_EMISSIVE = 0xd98e1e;
const SHIELD_MAROON = 0x7a1f2b;

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function createNavyBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#040915');
  grad.addColorStop(0.45, '#0a1630');
  grad.addColorStop(0.82, '#0f2247');
  grad.addColorStop(1.0, '#071124');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGridFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#071124';
  ctx.fillRect(0, 0, size, size);

  // Subtle fine sub-grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  const step = size / 8;
  for (let i = 0; i <= 8; i++) {
    const p = i * step + 0.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Primary tile border
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createLabelSprite(text: string, positive: boolean, maxAnisotropy: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Clean subtle glass tag with crisp border (no CSS backdrop-filter)
  const padX = 24;
  const boxH = 68;
  const boxY = 22;
  const radius = 16;
  ctx.font = '600 30px "Plus Jakarta Sans", "Public Sans", system-ui, sans-serif';
  const measured = ctx.measureText(text).width;
  const boxW = Math.min(canvas.width - 20, Math.max(180, measured + padX * 2 + 28));
  const boxX = (canvas.width - boxW) / 2;

  ctx.fillStyle = 'rgba(8, 19, 40, 0.84)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, radius);
  ctx.fill();

  ctx.strokeStyle = positive ? 'rgba(20, 216, 180, 0.65)' : 'rgba(255, 90, 79, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Small directional sign indicator
  ctx.fillStyle = positive ? '#2dd4bf' : '#fb7185';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(positive ? '+' : '−', boxX + 20, boxY + boxH / 2 + 1);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 28px "Plus Jakarta Sans", "Public Sans", system-ui, sans-serif';
  ctx.fillText(text, boxX + 46, boxY + boxH / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  });

  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.75, 0.38, 1);
  return sprite;
}

function createShieldGroup(): {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  haloMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];

  // 1. Primary Shield Body (ExtrudeGeometry with clean bevels)
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 1.05);
  shieldShape.lineTo(0.86, 0.68);
  shieldShape.lineTo(0.86, 0.02);
  shieldShape.quadraticCurveTo(0.84, -0.66, 0, -1.06);
  shieldShape.quadraticCurveTo(-0.84, -0.66, -0.86, 0.02);
  shieldShape.lineTo(-0.86, 0.68);
  shieldShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 3,
  });
  bodyGeo.center();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: SHIELD_MAROON,
    emissive: 0x450d16,
    emissiveIntensity: 0.45,
    metalness: 0.35,
    roughness: 0.4,
    transparent: true,
    opacity: 0,
  });
  materials.push(bodyMat);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  group.add(bodyMesh);

  // 2. Raised Brushed-Gold Shield Rim Frame (ExtrudeGeometry with hole)
  const outerRim = new THREE.Shape();
  outerRim.moveTo(0, 1.15);
  outerRim.lineTo(0.95, 0.75);
  outerRim.lineTo(0.95, 0.02);
  outerRim.quadraticCurveTo(0.93, -0.73, 0, -1.17);
  outerRim.quadraticCurveTo(-0.93, -0.73, -0.95, 0.02);
  outerRim.lineTo(-0.95, 0.75);
  outerRim.closePath();

  const innerCut = new THREE.Path();
  innerCut.moveTo(0, 0.99);
  innerCut.lineTo(0.8, 0.64);
  innerCut.lineTo(0.8, 0.02);
  innerCut.quadraticCurveTo(0.78, -0.61, 0, -0.99);
  innerCut.quadraticCurveTo(-0.78, -0.61, -0.8, 0.02);
  innerCut.lineTo(-0.8, 0.64);
  innerCut.closePath();
  outerRim.holes.push(innerCut);

  const rimGeo = new THREE.ExtrudeGeometry(outerRim, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  rimGeo.center();

  const goldMat = new THREE.MeshStandardMaterial({
    color: GOLD_COLOR,
    emissive: GOLD_EMISSIVE,
    emissiveIntensity: 1.05,
    metalness: 0.9,
    roughness: 0.18,
    transparent: true,
    opacity: 0,
  });
  materials.push(goldMat);

  const rimMesh = new THREE.Mesh(rimGeo, goldMat);
  rimMesh.position.z = 0.02;
  rimMesh.castShadow = true;
  group.add(rimMesh);

  // 3. Sculpted Gold Checkmark Emblem (2 angled beveled bars on front face)
  const checkGroup = new THREE.Group();
  checkGroup.position.set(0, -0.02, 0.12);

  const checkMat = new THREE.MeshStandardMaterial({
    color: 0xfbd37b,
    emissive: GOLD_EMISSIVE,
    emissiveIntensity: 1.35,
    metalness: 0.85,
    roughness: 0.16,
    transparent: true,
    opacity: 0,
  });
  materials.push(checkMat);

  const shortLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.07), checkMat);
  shortLeg.position.set(-0.2, -0.09, 0);
  shortLeg.rotation.z = -Math.PI / 4;
  checkGroup.add(shortLeg);

  const longLeg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.07), checkMat);
  longLeg.position.set(0.14, 0.05, 0);
  longLeg.rotation.z = Math.PI / 4;
  checkGroup.add(longLeg);

  group.add(checkGroup);

  // 4. Subtle Gold Halo Ring behind shield
  const haloGeo = new THREE.RingGeometry(1.22, 1.31, 48);
  const haloMat = new THREE.MeshBasicMaterial({
    color: GOLD_COLOR,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.z = -0.14;
  group.add(haloMesh);

  return { group, materials, haloMat };
}

interface AnimatedBar {
  spec: ShapBarSpec;
  group: THREE.Group;
  shaft: THREE.Mesh;
  cap: THREE.Mesh;
  collar: THREE.Mesh;
  shaftMat: THREE.MeshStandardMaterial;
  capMat: THREE.MeshStandardMaterial;
  label: THREE.Sprite;
  homeX: number;
  targetHeight: number;
  phaseOffset: number;
}

export interface ShapSceneHandle {
  dispose: () => void;
}

export function mountShapLoaderScene(
  container: HTMLDivElement,
  onProgress?: (pct: number) => void
): ShapSceneHandle {
  const isSoftwareGl = detectSoftwareWebGL();
  let disposed = false;
  let frameId = 0;

  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);

  const scene = new THREE.Scene();
  const backdropTex = createNavyBackdropTexture();
  scene.background = backdropTex;
  scene.fog = new THREE.FogExp2(0x071124, 0.048);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  // Studio environment reflections for gold shield & glossy bars
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmremGenerator.dispose();

  // Balanced 3-point warm/cool lighting rig
  const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x09152b, 0.75);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.6);
  keyLight.position.set(5.5, 9.0, 6.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 7;
  keyLight.shadow.camera.bottom = -7;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
  rimLight.position.set(-6, 4.5, -5.5);
  scene.add(rimLight);

  const shieldGlowLight = new THREE.PointLight(GOLD_COLOR, 0, 9, 2);
  shieldGlowLight.position.set(0, 0.45, 1.4);
  scene.add(shieldGlowLight);

  // Grid floor positioned cleanly beneath downward negative bars
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const gridTex = createGridFloorTexture(maxAniso);
  const floorGeo = new THREE.PlaneGeometry(46, 46);
  const floorMat = new THREE.MeshStandardMaterial({
    map: gridTex,
    roughness: 0.72,
    metalness: 0.2,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -2.3;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Translucent SHAP zero-baseline rail at y = 0
  const baselineGeo = new THREE.BoxGeometry(9.6, 0.035, 0.65);
  const baselineMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    metalness: 0.6,
    roughness: 0.25,
    transparent: true,
    opacity: 0.42,
  });
  const baselineMesh = new THREE.Mesh(baselineGeo, baselineMat);
  baselineMesh.position.set(0, 0, 0);
  scene.add(baselineMesh);

  // Subtle ambient floating data motes (single InstancedMesh — zero draw call bloat)
  const moteCount = 36;
  const moteGeo = new THREE.OctahedronGeometry(0.038, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.4,
  });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motes.frustumCulled = false;
  const moteSeeds: Array<{ x: number; y: number; z: number; speed: number; phase: number }> = [];
  const dummyObj = new THREE.Object3D();
  for (let i = 0; i < moteCount; i++) {
    const seed = {
      x: (Math.random() - 0.5) * 14,
      y: -1.8 + Math.random() * 5.2,
      z: -4.5 + Math.random() * 6.5,
      speed: 0.35 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
    };
    moteSeeds.push(seed);
    dummyObj.position.set(seed.x, seed.y, seed.z);
    dummyObj.updateMatrix();
    motes.setMatrixAt(i, dummyObj.matrix);
  }
  motes.instanceMatrix.needsUpdate = true;
  scene.add(motes);

  // Build 8 glowing 3D SHAP bars with caps, collars & floating labels
  const sharedShaftGeo = new THREE.BoxGeometry(0.46, 1, 0.46);
  const sharedCapGeo = new THREE.BoxGeometry(0.5, 0.08, 0.5);
  const sharedCollarGeo = new THREE.BoxGeometry(0.56, 0.06, 0.56);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.22,
  });

  const spacing = 1.06;
  const startX = -((BAR_SPECS.length - 1) * spacing) / 2;
  const bars: AnimatedBar[] = [];

  const randomizeHeights = () => {
    for (const bar of bars) {
      const { minHeight, maxHeight } = bar.spec;
      bar.targetHeight = minHeight + Math.random() * (maxHeight - minHeight);
    }
  };

  BAR_SPECS.forEach((spec, idx) => {
    const group = new THREE.Group();
    const homeX = startX + idx * spacing;
    group.position.set(homeX, 0, 0);

    const shaftMat = new THREE.MeshStandardMaterial({
      color: spec.positive ? POSITIVE_COLOR : NEGATIVE_COLOR,
      emissive: spec.positive ? POSITIVE_EMISSIVE : NEGATIVE_EMISSIVE,
      emissiveIntensity: 0.75,
      metalness: 0.25,
      roughness: 0.26,
      transparent: true,
      opacity: 0.94,
    });

    const capMat = new THREE.MeshStandardMaterial({
      color: spec.positive ? 0x99f6e4 : 0xfecaca,
      emissive: spec.positive ? POSITIVE_COLOR : NEGATIVE_COLOR,
      emissiveIntensity: 1.45,
      metalness: 0.65,
      roughness: 0.15,
      transparent: true,
      opacity: 0.98,
    });

    const shaft = new THREE.Mesh(sharedShaftGeo, shaftMat);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const cap = new THREE.Mesh(sharedCapGeo, capMat);
    group.add(cap);

    const collar = new THREE.Mesh(sharedCollarGeo, collarMat);
    collar.position.y = 0;
    group.add(collar);

    const label = createLabelSprite(spec.label, spec.positive, maxAniso);
    label.position.set(0, spec.positive ? 1.8 : 0.45, 0);
    group.add(label);

    scene.add(group);

    bars.push({
      spec,
      group,
      shaft,
      cap,
      collar,
      shaftMat,
      capMat,
      label,
      homeX,
      targetHeight: spec.minHeight + Math.random() * (spec.maxHeight - spec.minHeight),
      phaseOffset: idx * 0.65,
    });
  });

  // Composite 3D CreditGuard shield logo at center
  const shield = createShieldGroup();
  shield.group.position.set(0, 0.35, 0);
  shield.group.scale.setScalar(0.001);
  shield.group.visible = false;
  scene.add(shield.group);

  // Post-processing UnrealBloomPass on GPU devices (skipped on software WebGL for smooth framerate)
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.72, 0.55, 0.32);
    composer.addPass(bloomPass);
  }

  // Responsive camera framing (pulls back smoothly on narrow mobile portrait viewports)
  let baseCamRadius = 9.4;
  let baseCamY = 2.0;
  const applyResponsiveCamera = (w: number, h: number) => {
    const aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    if (aspect < 0.75) {
      camera.fov = 52;
      baseCamRadius = 13.8;
      baseCamY = 2.4;
    } else if (aspect < 1.1) {
      camera.fov = 46;
      baseCamRadius = 11.4;
      baseCamY = 2.15;
    } else {
      camera.fov = 40;
      baseCamRadius = 9.4;
      baseCamY = 1.95;
    }
    camera.updateProjectionMatrix();
  };
  applyResponsiveCamera(width, height);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  const handleResize = () => {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    applyResponsiveCamera(w, h);
    renderer.setSize(w, h);
    if (composer) {
      composer.setSize(w, h);
    }
    if (bloomPass) {
      bloomPass.resolution.set(w, h);
    }
  };
  window.addEventListener('resize', handleResize);

  // Pre-allocated lookAt vector (zero per-frame GC)
  const lookTarget = new THREE.Vector3(0, 0.15, 0);
  const startTime = performance.now();
  let lastCycleIndex = 0;

  function updateScene(elapsedSec: number) {
    const cycleIndex = Math.floor(elapsedSec / CYCLE_DURATION);
    if (cycleIndex > lastCycleIndex) {
      lastCycleIndex = cycleIndex;
      randomizeHeights();
    }

    const cycleT = elapsedSec % CYCLE_DURATION;

    // Report smooth visual progress (reaches 96% over first 2.6s, gently breathes if still waiting)
    if (onProgress) {
      const progressPct = Math.min(98, (elapsedSec / 2.75) * 96);
      onProgress(progressPct);
    }

    // Slow camera orbit (+/- 8 degrees)
    const orbitAngle = Math.sin(elapsedSec * 0.85) * 0.14;
    camera.position.set(
      Math.sin(orbitAngle) * baseCamRadius,
      baseCamY + Math.sin(elapsedSec * 0.6) * 0.14,
      Math.cos(orbitAngle) * baseCamRadius
    );
    camera.lookAt(lookTarget);

    // Subtle floating data motes
    for (let i = 0; i < moteCount; i++) {
      const s = moteSeeds[i];
      dummyObj.position.set(
        s.x,
        s.y + Math.sin(elapsedSec * s.speed + s.phase) * 0.22,
        s.z
      );
      dummyObj.rotation.set(elapsedSec * 0.4 + s.phase, elapsedSec * 0.6, 0);
      dummyObj.updateMatrix();
      motes.setMatrixAt(i, dummyObj.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;

    // Animation sequence phases:
    // 0.00 - 1.15s: Staggered ease-out bar growth
    // 1.15 - 2.05s: Gentle pulse & camera orbit
    // 2.05 - 2.75s: Bars shrink & merge to center; CreditGuard shield fades in with gold glow
    // 2.75 - 3.60s: Shield holds and gently breathes before looping
    const mergeProgress = easeInOutCubic((cycleT - 2.05) / 0.68);
    const shieldInProgress = easeOutCubic((cycleT - 2.25) / 0.58);
    const shieldOutProgress = cycleT > 3.35 ? easeInOutCubic((cycleT - 3.35) / 0.25) : 0;
    const shieldAlpha = Math.max(0, Math.min(1, shieldInProgress * (1 - shieldOutProgress)));

    // Baseline fades out while shield takes center stage
    baselineMat.opacity = 0.42 * (1 - mergeProgress) + 0.06 * shieldOutProgress;

    bars.forEach((bar, idx) => {
      const staggerDelay = idx * 0.065;
      const growT = easeOutCubic((cycleT - staggerDelay) / 0.62);
      const shrinkFactor = 1 - mergeProgress;

      // Gentle breathing pulse during Phase 2
      const pulseWindow =
        cycleT > 0.7 && cycleT < 2.2
          ? Math.sin((elapsedSec * 4.2) + bar.phaseOffset) * 0.055
          : 0;

      const currentH = Math.max(0.004, bar.targetHeight * growT * (1 + pulseWindow) * shrinkFactor);
      const sign = bar.spec.positive ? 1 : -1;

      // Merge bars smoothly toward center X = 0
      bar.group.position.x = THREE.MathUtils.lerp(bar.homeX, 0, mergeProgress);
      bar.group.position.y = THREE.MathUtils.lerp(0, 0.32, mergeProgress);

      bar.shaft.scale.set(
        0.2 + 0.8 * shrinkFactor,
        currentH,
        0.2 + 0.8 * shrinkFactor
      );
      bar.shaft.position.y = (sign * currentH) / 2;

      bar.cap.scale.setScalar(Math.max(0.001, shrinkFactor * growT));
      bar.cap.position.y = sign * (currentH + 0.04);

      bar.collar.scale.setScalar(Math.max(0.001, shrinkFactor));

      const emissivePulse = 0.75 + Math.sin(elapsedSec * 4.0 + bar.phaseOffset) * 0.28;
      bar.shaftMat.emissiveIntensity = emissivePulse * (0.45 + 0.55 * shrinkFactor);
      bar.shaftMat.opacity = 0.94 * shrinkFactor;
      bar.capMat.opacity = 0.98 * shrinkFactor;

      // Floating label positioned cleanly above bar (or above baseline for downward negative bars)
      const labelMat = bar.label.material as THREE.SpriteMaterial;
      const labelFadeIn = easeOutCubic((cycleT - staggerDelay - 0.18) / 0.35);
      const labelFadeOut = 1 - easeOutCubic((cycleT - 1.98) / 0.28);
      labelMat.opacity = Math.max(0, Math.min(1, labelFadeIn * labelFadeOut));
      bar.label.position.y = bar.spec.positive
        ? currentH + 0.42 + (idx % 2 === 0 ? 0.08 : 0.34)
        : 0.42 + (idx % 2 === 0 ? 0.05 : 0.3);
      bar.group.visible = shrinkFactor > 0.02;
    });

    // CreditGuard Shield reveal & warm gold glow
    shield.group.visible = shieldAlpha > 0.01;
    if (shield.group.visible) {
      const sScale = 0.55 + 0.58 * easeOutCubic(shieldInProgress);
      const breath = 1 + Math.sin(elapsedSec * 3.0) * 0.025;
      shield.group.scale.setScalar(sScale * breath);
      shield.group.rotation.y = (1 - shieldInProgress) * 0.65 + Math.sin(elapsedSec * 1.4) * 0.14;

      for (const m of shield.materials) {
        m.opacity = shieldAlpha;
      }
      shield.haloMat.opacity = shieldAlpha * (0.42 + Math.sin(elapsedSec * 3.4) * 0.14);
      shieldGlowLight.intensity = shieldAlpha * 2.8;
    } else {
      shieldGlowLight.intensity = 0;
    }
  }

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;
    const elapsedSec = (performance.now() - startTime) / 1000;
    updateScene(elapsedSec);

    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  tick();

  return {
    dispose: () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
          obj.geometry?.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => {
              if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
              m.dispose();
            });
          } else if (mat) {
            if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
            mat.dispose();
          }
        }
      });

      backdropTex.dispose();
      gridTex.dispose();
      envTarget.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
