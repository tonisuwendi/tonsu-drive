import { Image, StyleSheet } from 'react-native';
import { HudIcon, type HudIconName } from '../../dashboard/components/HudIcon';

const musicIcons = {
  shuffle: require('../assets/icons/shuffle.png'),
  repeat: require('../assets/icons/repeat.png'),
  repeatOne: require('../assets/icons/repeat-one.png'),
  folder: require('../assets/icons/folder.png'),
  folderAdd: require('../assets/icons/folder-add.png'),
  usb: require('../assets/icons/usb.png'),
  storage: require('../assets/icons/storage.png'),
  search: require('../assets/icons/search.png'),
  sort: require('../assets/icons/sort.png'),
  refresh: require('../assets/icons/refresh.png'),
  close: require('../assets/icons/close.png'),
  back: require('../assets/icons/back.png'),
  disc: require('../assets/icons/disc.png'),
  videoAudio: require('../assets/icons/video-audio.png'),
  headphones: require('../assets/icons/headphones.png'),
  heart: require('../assets/icons/heart.png'),
  heartFilled: require('../assets/icons/heart-filled.png'),
  collections: require('../assets/icons/collections.png'),
  queue: require('../assets/icons/queue.png'),
  more: require('../assets/icons/more.png'),
  plus: require('../assets/icons/plus.png'),
  playlistAdd: require('../assets/icons/playlist-add.png'),
  playNext: require('../assets/icons/play-next.png'),
  trash: require('../assets/icons/trash.png'),
  edit: require('../assets/icons/edit.png'),
  dragHandle: require('../assets/icons/drag-handle.png'),
} as const;

export type MusicIconName = keyof typeof musicIcons | HudIconName | 'forward';

type Props = {
  name: MusicIconName;
  size?: number;
  color: string;
};

export function MusicIcon({ name, size = 24, color }: Props) {
  if (name === 'forward') {
    return (
      <Image
        accessible={false}
        fadeDuration={0}
        source={musicIcons.back}
        style={[{ width: size, height: size, tintColor: color }, styles.flip]}
      />
    );
  }
  if (name in musicIcons) {
    return (
      <Image
        accessible={false}
        fadeDuration={0}
        source={musicIcons[name as keyof typeof musicIcons]}
        style={{ width: size, height: size, tintColor: color }}
      />
    );
  }
  return <HudIcon name={name as HudIconName} size={size} color={color} />;
}

const styles = StyleSheet.create({
  flip: { transform: [{ scaleX: -1 }] },
});
