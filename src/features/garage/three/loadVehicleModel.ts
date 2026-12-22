import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import toyCarBytes from './assets/toy-car.glb';

export type LoadedVehicle = {
  model: THREE.Group;
  dispose: () => void;
};

const TARGET_LENGTH = 3.6;

function disposeObject(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }

    geometries.add(object.geometry);

    const meshMaterials = Array.isArray(object.material)
      ? object.material
      : [object.material];

    for (const material of meshMaterials) {
      materials.add(material);

      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          textures.add(value);
        }
      }
    }
  });

  textures.forEach(texture => texture.dispose());
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

function normalizeModel(model: THREE.Group) {
  model.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());

  const longestDimension = Math.max(size.x, size.y, size.z);

  if (!Number.isFinite(longestDimension) || longestDimension <= 0) {
    throw new Error('Invalid vehicle model dimensions');
  }

  const scale = TARGET_LENGTH / longestDimension;
  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);

  const normalizedBounds = new THREE.Box3().setFromObject(model);
  const center = normalizedBounds.getCenter(new THREE.Vector3());

  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= normalizedBounds.min.y;

  model.updateMatrixWorld(true);
}

export function loadVehicleModel(): Promise<LoadedVehicle> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();

    const bytes = toyCarBytes.buffer.slice(
      toyCarBytes.byteOffset,
      toyCarBytes.byteOffset + toyCarBytes.byteLength,
    ) as ArrayBuffer;

    loader.parse(
      bytes,
      '',
      gltf => {
        try {
          const model = gltf.scene;
          normalizeModel(model);

          resolve({
            model,
            dispose: () => disposeObject(model),
          });
        } catch (error) {
          disposeObject(gltf.scene);
          reject(error);
        }
      },
      error => reject(error),
    );
  });
}
