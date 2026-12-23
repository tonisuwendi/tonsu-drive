import { Image, StyleSheet } from 'react-native';

const icons = {
  home: require('../assets/icons/home.png'),
  maps: require('../assets/icons/maps.png'),
  wifi: require('../assets/icons/wifi.png'),
  location: require('../assets/icons/location.png'),
  bluetooth: require('../assets/icons/bluetooth.png'),
  media: require('../assets/icons/media.png'),
  youtube: require('../assets/icons/youtube.png'),
  settings: require('../assets/icons/settings.png'),
  apps: require('../assets/icons/apps.png'),
  drive: require('../assets/icons/drive.png'),
  arrow: require('../assets/icons/arrow.png'),
  sun: require('../assets/icons/sun.png'),
  moon: require('../assets/icons/moon.png'),
  navigate: require('../assets/icons/navigate.png'),
  car: require('../assets/icons/car.png'),
  play: require('../assets/icons/play.png'),
  pause: require('../assets/icons/pause.png'),
  next: require('../assets/icons/next.png'),
  mark: require('../assets/icons/mark.png'),
} as const;

export type HudIconName = keyof typeof icons | 'prev';

type Props = {
  name: HudIconName;
  size?: number;
  color: string;
};

export function HudIcon({ name, size = 24, color }: Props) {
  return (
    <Image
      accessible={false}
      fadeDuration={0}
      source={icons[name === 'prev' ? 'next' : name]}
      style={[
        { width: size, height: size, tintColor: color },
        name === 'prev' && styles.flip,
      ]}
    />
  );
}
const styles = StyleSheet.create({ flip: { transform: [{ scaleX: -1 }] } });
