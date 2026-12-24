import { PermissionsAndroid } from 'react-native';

export async function requestPreciseLocation() {
  const { ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION } =
    PermissionsAndroid.PERMISSIONS;
  // Android 12 and later require fine and coarse to be requested together.
  const result = await PermissionsAndroid.requestMultiple([
    ACCESS_COARSE_LOCATION,
    ACCESS_FINE_LOCATION,
  ]);
  return result[ACCESS_FINE_LOCATION];
}
