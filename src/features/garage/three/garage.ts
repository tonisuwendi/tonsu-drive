import * as THREE from 'three';

declare global {
  interface Window {
    ReactNativeWebView?: {
      postMessage: (message: string) => void;
    };
  }
}

function notify(type: string, value?: number | string) {
  window.ReactNativeWebView?.postMessage(JSON.stringify({ type, value }));
}

const canvas = document.querySelector<HTMLCanvasElement>('#garage-canvas');

if (!canvas) {
  throw new Error('Garage canvas not found');
}

try {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor('#101927');
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#101927');

  const camera = new THREE.PerspectiveCamera(
    38,
    window.innerWidth / window.innerHeight,
    0.1,
    100,
  );

  camera.position.set(5.7, 3.2, 7.5);
  camera.lookAt(0, 1.0, 0);

  const ambient = new THREE.HemisphereLight('#C4E0FF', '#172033', 2.3);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight('#FFFFFF', 3.5);
  keyLight.position.set(3, 8, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#4C9CFF', 2.8);
  rimLight.position.set(-5, 5, -4);
  scene.add(rimLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({
      color: '#172132',
      metalness: 0.15,
      roughness: 0.6,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.04;
  scene.add(floor);

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(3.25, 3.25, 0.12, 64),
    new THREE.MeshStandardMaterial({
      color: '#25364C',
      metalness: 0.5,
      roughness: 0.45,
    }),
  );
  platform.position.y = -0.11;
  scene.add(platform);

  const platformAccent = new THREE.Mesh(
    new THREE.TorusGeometry(3.16, 0.025, 8, 64),
    new THREE.MeshBasicMaterial({
      color: '#59A9FF',
    }),
  );
  platformAccent.rotation.x = Math.PI / 2;
  platformAccent.position.y = -0.035;
  scene.add(platformAccent);

  const car = new THREE.Group();
  scene.add(car);

  const paint = new THREE.MeshStandardMaterial({
    color: '#EBF0F7',
    metalness: 0.3,
    roughness: 0.28,
  });

  const glass = new THREE.MeshStandardMaterial({
    color: '#19354D',
    metalness: 0.25,
    roughness: 0.18,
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

  // Main SUV body
  box(1.86, 0.62, 3.75, 0, 0.88, 0, paint);

  // Cabin and roof
  box(1.56, 0.78, 2.25, 0, 1.48, -0.18, paint);
  box(1.62, 0.1, 2.38, 0, 1.91, -0.18, paint);

  // Front windshield and rear window
  box(1.42, 0.52, 0.035, 0, 1.5, 0.96, glass);
  box(1.42, 0.52, 0.035, 0, 1.5, -1.32, glass);

  // Side windows
  for (const side of [-1, 1]) {
    box(0.035, 0.44, 1.65, side * 0.8, 1.52, -0.18, glass);

    // Side mirrors
    box(0.22, 0.14, 0.35, side * 1.02, 1.42, 0.65, black);

    // Wheels
    for (const z of [-1.15, 1.15]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.22, 20),
        black,
      );

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.96, 0.43, z);
      car.add(wheel);

      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.23, 0.235, 20),
        new THREE.MeshStandardMaterial({
          color: '#A6B2C2',
          metalness: 0.7,
          roughness: 0.3,
        }),
      );

      rim.rotation.z = Math.PI / 2;
      rim.position.copy(wheel.position);
      car.add(rim);
    }

    // Front headlights
    box(0.39, 0.14, 0.045, side * 0.64, 1.03, 1.9, headlight);

    // Rear lights
    box(0.24, 0.43, 0.05, side * 0.77, 1.12, -1.9, red);
  }

  // Spare tire on rear hatch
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

  // Initial showroom angle
  let targetRotation = -0.55;
  car.rotation.y = targetRotation;

  let dragging = false;
  let previousX = 0;
  let lastInteraction = performance.now();

  canvas.style.touchAction = 'none';

  canvas.addEventListener('pointerdown', event => {
    dragging = true;
    previousX = event.clientX;
    lastInteraction = performance.now();
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', event => {
    if (!dragging) {
      return;
    }

    const deltaX = event.clientX - previousX;
    previousX = event.clientX;

    targetRotation += deltaX * 0.008;
    lastInteraction = performance.now();
  });

  function stopDragging() {
    dragging = false;
    lastInteraction = performance.now();
  }

  canvas.addEventListener('pointerup', stopDragging);
  canvas.addEventListener('pointercancel', stopDragging);

  let frameId = 0;
  let lastFrame = 0;
  let frames = 0;
  let lastReport = 0;

  function animate(now: number) {
    frameId = requestAnimationFrame(animate);

    // Target approximately 30 FPS during the experiment.
    if (now - lastFrame < 1000 / 30) {
      return;
    }

    lastFrame = now;

    if (!dragging && now - lastInteraction > 2200) {
      targetRotation += 0.006;
    }

    car.rotation.y += (targetRotation - car.rotation.y) * 0.14;

    renderer.render(scene, camera);

    frames++;

    if (now - lastReport >= 2000) {
      notify('fps', Math.round((frames * 1000) / (now - lastReport)));

      lastReport = now;
      frames = 0;
    }
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
  }

  window.addEventListener('resize', resize);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frameId);
    } else {
      lastFrame = 0;
      lastReport = performance.now();
      frames = 0;
      frameId = requestAnimationFrame(animate);
    }
  });

  notify('ready');
  lastReport = performance.now();
  frameId = requestAnimationFrame(animate);
} catch (error) {
  notify('error', String(error));
}
