import * as THREE from 'three';

import { loadVehicleModel } from './loadVehicleModel';

type GarageMetrics = {
  fps: number;
  cpuRenderMs: number;
  drawCalls: number;
  pixelRatio: number;
};

declare global {
  interface Window {
    ReactNativeWebView?: {
      postMessage: (message: string) => void;
    };
  }
}

const TARGET_FPS = 30;
const FRAME_INTERVAL = 1000 / TARGET_FPS;
const PIXEL_RATIO = 1;
const METRICS_INTERVAL = 2000;

function notify(
  type: 'ready' | 'metrics' | 'model' | 'error',
  data?: GarageMetrics | string,
) {
  window.ReactNativeWebView?.postMessage(JSON.stringify({ type, data }));
}

function createGarage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  });

  renderer.setPixelRatio(PIXEL_RATIO);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor('#101927');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101927');

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

  camera.position.set(5.2, 2.8, 6.7);
  camera.lookAt(0, 0.95, 0);

  // Lighting
  const ambient = new THREE.HemisphereLight('#C4E0FF', '#182438', 2.1);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight('#FFFFFF', 3.2);
  keyLight.position.set(3, 7, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#4C9CFF', 2.5);
  rimLight.position.set(-5, 4, -4);
  scene.add(rimLight);

  // Seamless showroom background and floor.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshBasicMaterial({
      color: '#101927',
    }),
  );

  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.045;
  scene.add(floor);

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(3.25, 3.25, 0.12, 48),
    new THREE.MeshStandardMaterial({
      color: '#25364C',
      metalness: 0.25,
      roughness: 0.65,
    }),
  );

  platform.position.y = -0.11;
  scene.add(platform);

  const platformAccent = new THREE.Mesh(
    new THREE.TorusGeometry(3.16, 0.025, 6, 64),
    new THREE.MeshBasicMaterial({
      color: '#59A9FF',
    }),
  );

  platformAccent.rotation.x = Math.PI / 2;
  platformAccent.position.y = -0.035;
  scene.add(platformAccent);

  // Vehicle group
  const car = new THREE.Group();
  scene.add(car);

  const paint = new THREE.MeshStandardMaterial({
    color: '#EBF0F7',
    metalness: 0.25,
    roughness: 0.34,
  });

  const glass = new THREE.MeshStandardMaterial({
    color: '#19354D',
    metalness: 0.2,
    roughness: 0.2,
  });

  const black = new THREE.MeshStandardMaterial({
    color: '#10151D',
    roughness: 0.8,
  });

  const red = new THREE.MeshStandardMaterial({
    color: '#F04455',
    emissive: '#80121C',
    emissiveIntensity: 0.35,
  });

  const headlight = new THREE.MeshStandardMaterial({
    color: '#E0F3FF',
    emissive: '#78BAFF',
    emissiveIntensity: 0.35,
  });

  const rimMaterial = new THREE.MeshStandardMaterial({
    color: '#A6B2C2',
    metalness: 0.65,
    roughness: 0.35,
  });

  function box(
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      material,
    );

    mesh.position.set(x, y, z);
    car.add(mesh);

    return mesh;
  }

  // Main body and cabin
  box(1.86, 0.62, 3.75, 0, 0.88, 0, paint);
  box(1.56, 0.78, 2.25, 0, 1.48, -0.18, paint);
  box(1.62, 0.1, 2.38, 0, 1.91, -0.18, paint);

  // Windows
  box(1.42, 0.52, 0.035, 0, 1.5, 0.96, glass);
  box(1.42, 0.52, 0.035, 0, 1.5, -1.32, glass);

  const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 20);

  const rimGeometry = new THREE.CylinderGeometry(0.23, 0.23, 0.235, 20);

  for (const side of [-1, 1]) {
    box(0.035, 0.44, 1.65, side * 0.8, 1.52, -0.18, glass);

    box(0.22, 0.14, 0.35, side * 1.02, 1.42, 0.65, black);

    for (const z of [-1.15, 1.15]) {
      const wheel = new THREE.Mesh(wheelGeometry, black);

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.96, 0.43, z);
      car.add(wheel);

      const rim = new THREE.Mesh(rimGeometry, rimMaterial);

      rim.rotation.z = Math.PI / 2;
      rim.position.copy(wheel.position);
      car.add(rim);
    }

    box(0.39, 0.14, 0.045, side * 0.64, 1.03, 1.9, headlight);

    box(0.24, 0.43, 0.05, side * 0.77, 1.12, -1.9, red);
  }

  // Rear spare wheel
  const spareTire = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.13, 12, 28),
    black,
  );

  spareTire.position.set(0, 1.04, -2.02);
  car.add(spareTire);

  const spareCover = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.09, 32),
    paint,
  );

  spareCover.rotation.x = Math.PI / 2;
  spareCover.position.set(0, 1.04, -2.1);
  car.add(spareCover);

  // Bumpers
  box(1.78, 0.16, 0.15, 0, 0.59, 1.88, black);
  box(1.78, 0.16, 0.15, 0, 0.59, -1.88, black);

  // Load the external GLB vehicle asynchronously.
  // The existing low-poly vehicle remains as fallback.

  let loadedVehicle: Awaited<ReturnType<typeof loadVehicleModel>> | undefined;

  let modelLoadCancelled = false;

  loadVehicleModel()
    .then(result => {
      if (modelLoadCancelled) {
        result.dispose();
        return;
      }

      loadedVehicle = result;

      // Hide the procedural fallback before mounting the GLB.
      car.children.forEach(child => {
        child.visible = false;
      });

      car.add(result.model);

      const { definition, inspection } = result;

      console.log('[Garage] Model loaded:', definition.id);
      console.log('[Garage] Nodes:', inspection.nodeNames);
      console.log('[Garage] Hidden nodes:', inspection.hiddenNodeNames);
      console.log('[Garage] Visible meshes:', inspection.visibleMeshCount);

      notify(
        'model',
        `${definition.displayName} · ${
          inspection.visibleMeshCount
        } meshes · hidden: ${inspection.hiddenNodeNames.join(', ') || 'none'}`,
      );
    })
    .catch(error => {
      if (!modelLoadCancelled) {
        notify('model', `Fallback active: ${String(error)}`);
      }
    });

  // Interaction state
  let targetRotation = -0.55;
  car.rotation.y = targetRotation;

  let dragging = false;
  let previousX = 0;
  let lastInteraction = performance.now();

  canvas.style.touchAction = 'none';

  function handlePointerDown(event: PointerEvent) {
    dragging = true;
    previousX = event.clientX;
    lastInteraction = performance.now();
    canvas.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent) {
    if (!dragging) {
      return;
    }

    const deltaX = event.clientX - previousX;
    previousX = event.clientX;

    targetRotation += deltaX * 0.008;
    lastInteraction = performance.now();
  }

  function handlePointerEnd() {
    dragging = false;
    lastInteraction = performance.now();
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  // Rendering statistics
  let lastRenderTime = 0;
  let previousUpdateTime = 0;
  let metricsStart = performance.now();

  let renderedFrames = 0;
  let accumulatedCpuMs = 0;
  let lastDrawCalls = 0;
  let disposed = false;

  function animate(now: number) {
    if (disposed || document.hidden) {
      return;
    }

    if (lastRenderTime === 0) {
      lastRenderTime = now - FRAME_INTERVAL;
    }

    const elapsed = now - lastRenderTime;

    // Frame pacing with accumulated remainder.
    if (elapsed < FRAME_INTERVAL - 1) {
      return;
    }

    lastRenderTime = now - (elapsed % FRAME_INTERVAL);

    const deltaSeconds =
      previousUpdateTime === 0
        ? FRAME_INTERVAL / 1000
        : Math.min((now - previousUpdateTime) / 1000, 0.1);

    previousUpdateTime = now;

    if (!dragging && now - lastInteraction > 2200) {
      targetRotation += deltaSeconds * 0.18;
    }

    const smoothing = 1 - Math.exp(-8 * deltaSeconds);

    car.rotation.y += (targetRotation - car.rotation.y) * smoothing;

    const renderStart = performance.now();

    renderer.render(scene, camera);

    const cpuRenderMs = performance.now() - renderStart;

    renderedFrames++;
    accumulatedCpuMs += cpuRenderMs;
    lastDrawCalls = renderer.info.render.calls;

    const sampleDuration = now - metricsStart;

    if (sampleDuration >= METRICS_INTERVAL) {
      const metrics: GarageMetrics = {
        fps: Math.round((renderedFrames * 1000) / sampleDuration),
        cpuRenderMs: Math.round((accumulatedCpuMs / renderedFrames) * 10) / 10,
        drawCalls: lastDrawCalls,
        pixelRatio: renderer.getPixelRatio(),
      };

      notify('metrics', metrics);

      metricsStart = now;
      renderedFrames = 0;
      accumulatedCpuMs = 0;
    }
  }

  function resize() {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height, false);
  }

  function updateVisibility() {
    if (disposed) {
      return;
    }

    if (document.hidden) {
      renderer.setAnimationLoop(null);
    } else {
      lastRenderTime = 0;
      previousUpdateTime = 0;
      metricsStart = performance.now();
      renderedFrames = 0;
      accumulatedCpuMs = 0;

      renderer.setAnimationLoop(animate);
    }
  }

  function dispose() {
    if (disposed) {
      return;
    }

    disposed = true;

    modelLoadCancelled = true;

    if (loadedVehicle) {
      car.remove(loadedVehicle.model);
      loadedVehicle.dispose();
      loadedVehicle = undefined;
    }

    renderer.setAnimationLoop(null);

    window.removeEventListener('resize', resize);
    window.removeEventListener('pagehide', dispose);

    document.removeEventListener('visibilitychange', updateVisibility);

    canvas.removeEventListener('pointerdown', handlePointerDown);
    canvas.removeEventListener('pointermove', handlePointerMove);
    canvas.removeEventListener('pointerup', handlePointerEnd);
    canvas.removeEventListener('pointercancel', handlePointerEnd);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) {
        return;
      }

      geometries.add(object.geometry);

      const meshMaterials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      meshMaterials.forEach(materials.add, materials);
    });

    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());

    renderer.dispose();
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', dispose);

  document.addEventListener('visibilitychange', updateVisibility);

  resize();
  notify('ready');
  updateVisibility();
}

const canvas = document.querySelector<HTMLCanvasElement>('#garage-canvas');

if (!canvas) {
  notify('error', 'Garage canvas not found');
} else {
  try {
    createGarage(canvas);
  } catch (error) {
    notify('error', String(error));
  }
}
