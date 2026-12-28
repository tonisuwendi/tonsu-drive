import {
  Modal,
  Platform,
  StyleSheet,
  requireNativeComponent,
  type ModalProps,
  type ViewProps,
} from 'react-native';
import { useTheme } from '../../design-system/ThemeProvider';

type BarMode = 'normal' | 'fullscreen' | 'immersive';
const NativeDialogBars =
  Platform.OS === 'android'
    ? requireNativeComponent<ViewProps & { mode: BarMode; darkIcons: boolean }>(
        'TonsuDialogSystemBars',
      )
    : undefined;

export function DialogSystemBars({ mode = 'normal' }: { mode?: BarMode }) {
  const { mode: theme } = useTheme();
  if (!NativeDialogBars) return null;
  return (
    <NativeDialogBars
      mode={mode}
      darkIcons={theme !== 'dark'}
      pointerEvents="none"
      style={styles.policy}
    />
  );
}

export function SystemBarsModal({
  children,
  manageSystemBars = true,
  ...props
}: ModalProps & { manageSystemBars?: boolean }) {
  return (
    <Modal {...props}>
      {manageSystemBars && <DialogSystemBars />}
      {children}
    </Modal>
  );
}

const styles = StyleSheet.create({
  policy: { position: 'absolute', width: 0, height: 0 },
});
