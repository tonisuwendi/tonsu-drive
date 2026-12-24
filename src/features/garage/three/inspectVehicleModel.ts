import * as THREE from 'three';

import type { VehicleDefinition } from './vehicleManifest';

export type ModelInspection = {
  nodeNames: string[];
  hiddenNodeNames: string[];
  visibleMeshCount: number;
};

export function inspectVehicleModel(
  root: THREE.Object3D,
  definition: VehicleDefinition,
): ModelInspection {
  const allNames = new Set<string>();
  const hiddenNames = new Set<string>();

  const hiddenConfiguration = new Set(definition.hiddenNodeNames);

  root.traverse(node => {
    if (node.name) {
      allNames.add(node.name);
    }
  });

  for (const requiredName of definition.requiredNodeNames) {
    if (!allNames.has(requiredName)) {
      throw new Error(`Required GLB node not found: ${requiredName}`);
    }
  }

  root.traverse(node => {
    if (hiddenConfiguration.has(node.name)) {
      node.visible = false;
      hiddenNames.add(node.name);
    }
  });

  let visibleMeshCount = 0;

  root.traverse(node => {
    if (node instanceof THREE.Mesh && isVisibleInHierarchy(node, root)) {
      visibleMeshCount++;
    }
  });

  return {
    nodeNames: [...allNames],
    hiddenNodeNames: [...hiddenNames],
    visibleMeshCount,
  };
}

function isVisibleInHierarchy(
  node: THREE.Object3D,
  root: THREE.Object3D,
): boolean {
  let current: THREE.Object3D | null = node;

  while (current) {
    if (!current.visible) {
      return false;
    }

    if (current === root) {
      return true;
    }

    current = current.parent;
  }

  return false;
}

export function getVisibleModelBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);

  const result = new THREE.Box3().makeEmpty();

  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) {
      return;
    }

    if (!isVisibleInHierarchy(node, root)) {
      return;
    }

    const geometry = node.geometry;

    if (!geometry.boundingBox) {
      geometry.computeBoundingBox();
    }

    if (!geometry.boundingBox) {
      return;
    }

    const worldBounds = geometry.boundingBox
      .clone()
      .applyMatrix4(node.matrixWorld);

    result.union(worldBounds);
  });

  if (result.isEmpty()) {
    throw new Error('No visible vehicle geometry found');
  }

  return result;
}
