import * as THREE from 'three';

import { createRushModel } from './createRushModel';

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

  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor('#101927');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101927');

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

  camera.position.set(5.4, 2.9, 7.3);
  camera.lookAt(0, 1.0, 0);

  // Lighting
  const ambient = new THREE.HemisphereLight('#D6E8FF', '#202A3D', 2.0);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight('#FFFFFF', 3.0);
  keyLight.position.set(3, 7, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#65ADFF', 2.8);
  rimLight.position.set(-5, 4, -4);
  scene.add(rimLight);

  // Showroom floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({
      color: '#101927',
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.045;
  scene.add(floor);

  // Low-cost display platform
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(3.15, 3.15, 0.1, 48),
    new THREE.MeshStandardMaterial({
      color: '#202F44',
      metalness: 0.2,
      roughness: 0.7,
    }),
  );
  platform.position.y = -0.1;
  scene.add(platform);

  const accentRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.1, 0.025, 6, 64),
    new THREE.MeshBasicMaterial({
      color: '#60B5FF',
    }),
  );
  accentRing.rotation.x = Math.PI / 2;
  accentRing.position.y = -0.035;
  scene.add(accentRing);

  // The main procedural vehicle.
  const car = createRushModel();
  scene.add(car);

  // Initial rear three-quarter view.
  let targetRotation = Math.PI - 0.55;
  car.rotation.y = targetRotation;

  // Input state
  let dragging = false;
  let previousX = 0;
  let activePointerId: number | null = null;
  let lastInteraction = performance.now();

  canvas.style.touchAction = 'none';

  function onPointerDown(event: PointerEvent) {
    if (activePointerId !== null) {
      return;
    }

    activePointerId = event.pointerId;
    dragging = true;
    previousX = event.clientX;
    lastInteraction = performance.now();

    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (!dragging || event.pointerId !== activePointerId) {
      return;
    }

    const deltaX = event.clientX - previousX;
    previousX = event.clientX;

    targetRotation += deltaX * 0.008;
    lastInteraction = performance.now();
  }

  function onPointerEnd(event: PointerEvent) {
    if (event.pointerId !== activePointerId) {
      return;
    }

    dragging = false;
    activePointerId = null;
    lastInteraction = performance.now();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);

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

    if (elapsed < FRAME_INTERVAL - 1) {
      return;
    }

    lastRenderTime = now - (elapsed % FRAME_INTERVAL);

    const deltaSeconds =
      previousUpdateTime === 0
        ? FRAME_INTERVAL / 1000
        : Math.min((now - previousUpdateTime) / 1000, 0.1);

    previousUpdateTime = now;

    // Auto-rotate after 2.2 seconds without input.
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
      notify('metrics', {
        fps: Math.round((renderedFrames * 1000) / sampleDuration),
        cpuRenderMs: Math.round((accumulatedCpuMs / renderedFrames) * 10) / 10,
        drawCalls: lastDrawCalls,
        pixelRatio: renderer.getPixelRatio(),
      });

      renderedFrames = 0;
      accumulatedCpuMs = 0;
      metricsStart = now;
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

    renderer.setAnimationLoop(null);

    if (!document.hidden) {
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
    renderer.setAnimationLoop(null);

    window.removeEventListener('resize', resize);
    window.removeEventListener('pagehide', dispose);

    document.removeEventListener('visibilitychange', updateVisibility);

    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerEnd);
    canvas.removeEventListener('pointercancel', onPointerEnd);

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

      meshMaterials.forEach(material => {
        materials.add(material);
      });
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
  notify('model', 'Rush Konde · Procedural 3D concept');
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
