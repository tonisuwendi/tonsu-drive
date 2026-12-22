import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import toyCarBytes from './assets/toy-car.glb';

import {
  getVisibleModelBounds,
  inspectVehicleModel,
  type ModelInspection,
} from './inspectVehicleModel';

import { toyCarDefinition, type VehicleDefinition } from './vehicleManifest';

export type LoadedVehicle = {
  model: THREE.Group;
  definition: VehicleDefinition;
  inspection: ModelInspection;
  dispose: () => void;
};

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

function normalizeModel(model: THREE.Group, definition: VehicleDefinition) {
  // Correct the orientation before measuring.
  model.rotation.y += definition.rotationY;

  model.updateMatrixWorld(true);

  // Only visible vehicle meshes affect normalization.
  const bounds = getVisibleModelBounds(model);

  const size = bounds.getSize(new THREE.Vector3());

  const longestDimension = Math.max(size.x, size.y, size.z);

  if (!Number.isFinite(longestDimension) || longestDimension <= 0) {
    throw new Error('Invalid vehicle dimensions');
  }

  const target = definition.targetLongestDimension;

  const scale = target / longestDimension;

  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);

  // Recalculate using the updated scale.
  const normalizedBounds = getVisibleModelBounds(model);

  const center = normalizedBounds.getCenter(new THREE.Vector3());

  // Center horizontally on the showroom platform.
  model.position.x -= center.x;
  model.position.z -= center.z;

  // Place the lowest visible geometry on the floor.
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
        const model = gltf.scene;
        const definition = toyCarDefinition;

        try {
          const inspection = inspectVehicleModel(model, definition);

          normalizeModel(model, definition);

          resolve({
            model,
            definition,
            inspection,
            dispose: () => disposeObject(model),
          });
        } catch (error) {
          disposeObject(model);
          reject(error);
        }
      },
      error => reject(error),
    );
  });
}
