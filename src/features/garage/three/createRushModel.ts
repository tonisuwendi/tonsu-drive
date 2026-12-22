import * as THREE from 'three';

type Material = THREE.MeshStandardMaterial;

export function createRushModel(): THREE.Group {
  const car = new THREE.Group();
  car.name = 'RushKondeConcept';

  // One material instance can be reused across meshes.
  const paint = new THREE.MeshStandardMaterial({
    color: '#E5EAF0',
    metalness: 0.25,
    roughness: 0.35,
  });

  const glass = new THREE.MeshStandardMaterial({
    color: '#18354D',
    metalness: 0.15,
    roughness: 0.2,
    side: THREE.DoubleSide,
  });

  const trim = new THREE.MeshStandardMaterial({
    color: '#17202A',
    roughness: 0.8,
  });

  const silver = new THREE.MeshStandardMaterial({
    color: '#A5B2BF',
    metalness: 0.65,
    roughness: 0.38,
  });

  const red = new THREE.MeshStandardMaterial({
    color: '#F04455',
    emissive: '#6B0F1B',
    emissiveIntensity: 0.25,
  });

  const headlight = new THREE.MeshStandardMaterial({
    color: '#D7F0FF',
    emissive: '#69A9E8',
    emissiveIntensity: 0.2,
  });

  function addMesh(
    geometry: THREE.BufferGeometry,
    material: Material,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    car.add(mesh);
    return mesh;
  }

  function addBox(
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    material: Material,
  ) {
    return addMesh(
      new THREE.BoxGeometry(width, height, depth),
      material,
      x,
      y,
      z,
    );
  }

  // Coordinates for the profiles below:
  // X in Shape = longitudinal Z in the 3D scene.
  // Y in Shape = vertical height.
  // Vehicle front = positive Z.
  // Vehicle rear = negative Z.

  function addBodyProfile(
    points: Array<[number, number]>,
    width: number,
    material: Material,
    bevelSize: number,
  ) {
    const shape = new THREE.Shape();

    points.forEach(([z, y], index) => {
      if (index === 0) {
        shape.moveTo(z, y);
      } else {
        shape.lineTo(z, y);
      }
    });

    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      steps: 1,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelThickness: bevelSize,
      bevelSize,
      curveSegments: 4,
    });

    const mesh = addMesh(geometry, material);

    // Map extrusion depth to vehicle width (X).
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.x = width / 2;

    return mesh;
  }

  // Lower SUV silhouette with softened corners.
  addBodyProfile(
    [
      [-1.96, 0.6],
      [1.83, 0.6],
      [2.02, 0.78],
      [2.0, 1.17],
      [1.72, 1.33],
      [-1.83, 1.33],
      [-2.0, 1.17],
      [-2.0, 0.76],
    ],
    1.76,
    paint,
    0.055,
  );

  // Upper cabin: high roof and upright rear.
  addBodyProfile(
    [
      [-1.53, 1.23],
      [-1.51, 1.79],
      [-1.33, 1.98],
      [-1.15, 2.04],
      [0.65, 2.04],
      [1.1, 1.67],
      [1.22, 1.23],
    ],
    1.54,
    paint,
    0.035,
  );

  // Side windows are shaped to match the cabin profile.
  function addSideWindow(points: Array<[number, number]>, side: number) {
    const shape = new THREE.Shape();

    points.forEach(([z, y], index) => {
      if (index === 0) {
        shape.moveTo(z, y);
      } else {
        shape.lineTo(z, y);
      }
    });

    shape.closePath();

    const mesh = addMesh(
      new THREE.ShapeGeometry(shape),
      glass,
      side * 0.81,
      0,
      0,
    );

    mesh.rotation.y = -Math.PI / 2;
  }

  for (const side of [-1, 1]) {
    addSideWindow(
      [
        [-1.34, 1.42],
        [-1.32, 1.78],
        [-1.17, 1.91],
        [-0.28, 1.91],
        [-0.28, 1.42],
      ],
      side,
    );

    addSideWindow(
      [
        [-0.14, 1.42],
        [-0.14, 1.91],
        [0.56, 1.91],
        [0.95, 1.62],
        [1.01, 1.42],
      ],
      side,
    );

    // Middle pillar between front and rear doors.
    addBox(0.045, 0.53, 0.07, side * 0.81, 1.67, -0.21, trim);

    // Side mirrors.
    addBox(0.25, 0.15, 0.3, side * 1.02, 1.35, 0.94, trim);

    // Door handles.
    for (const z of [-0.75, 0.53]) {
      addBox(0.045, 0.055, 0.23, side * 0.91, 1.27, z, silver);
    }

    // Lower body side trim.
    addBox(0.055, 0.1, 2.52, side * 0.91, 0.77, -0.08, trim);

    // Roof rail.
    addBox(0.075, 0.07, 2.55, side * 0.58, 2.13, -0.22, trim);

    for (const z of [-1.16, 0.7]) {
      addBox(0.085, 0.1, 0.1, side * 0.58, 2.07, z, silver);
    }
  }

  // Windshield and rear window.
  addBox(1.34, 0.43, 0.035, 0, 1.63, 1.15, glass);
  addBox(1.36, 0.45, 0.035, 0, 1.66, -1.57, glass);

  // Four wheels and their visible rims.
  const tireGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.23, 24);

  const rimGeometry = new THREE.CylinderGeometry(0.23, 0.23, 0.245, 20);

  for (const side of [-1, 1]) {
    for (const z of [-1.3, 1.35]) {
      const wheel = addMesh(tireGeometry, trim, side * 0.99, 0.43, z);
      wheel.rotation.z = Math.PI / 2;

      const rim = addMesh(rimGeometry, silver, side * 1.005, 0.43, z);
      rim.rotation.z = Math.PI / 2;
    }
  }

  // Front headlights and grille.
  for (const side of [-1, 1]) {
    addBox(0.43, 0.16, 0.05, side * 0.59, 1.1, 2.05, headlight);

    addBox(0.26, 0.38, 0.06, side * 0.74, 1.1, -2.04, red);
  }

  addBox(0.94, 0.16, 0.06, 0, 0.95, 2.07, trim);

  // Front and rear bumpers.
  addBox(1.77, 0.17, 0.15, 0, 0.63, 2.0, trim);
  addBox(1.77, 0.17, 0.15, 0, 0.63, -2.01, trim);

  // Rear-mounted spare wheel = "KONDE".
  // Cylinder axis is rotated to face backward.
  const spareTire = addMesh(
    new THREE.CylinderGeometry(0.49, 0.49, 0.15, 32),
    trim,
    0,
    1.17,
    -2.17,
  );
  spareTire.rotation.x = Math.PI / 2;

  const spareCover = addMesh(
    new THREE.CylinderGeometry(0.43, 0.43, 0.12, 32),
    paint,
    0,
    1.17,
    -2.27,
  );
  spareCover.rotation.x = Math.PI / 2;

  // Decorative circle on the cover.
  const coverBadge = addMesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.015, 24),
    silver,
    0,
    1.17,
    -2.345,
  );
  coverBadge.rotation.x = Math.PI / 2;

  // License-plate area.
  addBox(0.53, 0.13, 0.035, 0, 0.79, -2.07, trim);

  return car;
}
