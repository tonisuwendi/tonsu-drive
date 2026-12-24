import { StyleSheet } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useClock } from '../hooks/useClock';

export function HeaderClock() {
  const { time, period } = useClock();
  return (
    <AppText variant="label" muted style={styles.time} numberOfLines={1}>
      {period ? `${time} ${period}` : time}
    </AppText>
  );
}

const styles = StyleSheet.create({ time: { fontVariant: ['tabular-nums'] } });
