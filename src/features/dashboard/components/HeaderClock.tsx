import { StyleSheet } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useVisualVisibility } from '../hooks/useVisualVisibility';
import { useClock } from '../hooks/useClock';

export function HeaderClock({ visible = true }: { visible?: boolean }) {
  const windowVisible = useVisualVisibility();
  const { time, period } = useClock(visible && windowVisible);
  return (
    <AppText variant="label" muted style={styles.time} numberOfLines={1}>
      {period ? `${time} ${period}` : time}
    </AppText>
  );
}

const styles = StyleSheet.create({ time: { fontVariant: ['tabular-nums'] } });
