import { Image } from 'react-native';
import type { VehicleBranding } from '../scene/vehicleProfile';

export function VehicleEmblem({
  branding,
  size,
}: {
  branding: VehicleBranding;
  size: number;
}) {
  if (!branding.emblem) return null;
  return (
    <Image
      source={branding.emblem}
      style={{ width: size, height: size }}
      resizeMode="contain"
      fadeDuration={0}
      accessible={false}
    />
  );
}
