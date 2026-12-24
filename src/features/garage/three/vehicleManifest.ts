export type VehicleDefinition = {
  id: string;
  displayName: string;
  manufacturer: string;
  assetFile: string;

  // Required nodes must exist inside the GLB.
  requiredNodeNames: readonly string[];

  // Nodes that should not appear in the showroom.
  hiddenNodeNames: readonly string[];

  // Normalized longest dimension in Three.js units.
  targetLongestDimension: number;

  // Optional model orientation correction.
  rotationY: number;
};

export const toyCarDefinition: VehicleDefinition = {
  id: 'khronos-toy-car',
  displayName: 'ToyCar',
  manufacturer: 'Khronos Sample Assets',
  assetFile: 'toy-car.glb',

  requiredNodeNames: ['ToyCar', 'Glass'],

  hiddenNodeNames: ['Fabric'],

  targetLongestDimension: 3.6,

  rotationY: 0,
};
