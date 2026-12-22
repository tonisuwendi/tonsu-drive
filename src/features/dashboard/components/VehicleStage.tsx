import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing } from '../../../design-system/tokens';

export function VehicleStage() {
  const { colors } = useTheme();

  const themeStyles = useMemo(
    () => ({
      container: {
        backgroundColor: colors.surfaceElevated,
        borderColor: colors.border,
      },
      road: {
        borderColor: colors.border,
      },
      carBody: {
        backgroundColor: colors.textPrimary,
      },
      window: {
        backgroundColor: colors.surfaceElevated,
      },
      accent: {
        backgroundColor: colors.accent,
      },
    }),
    [colors],
  );

  return (
    <View style={[styles.container, themeStyles.container]}>
      <View style={styles.header}>
        <AppText variant="overline" muted>
          VEHICLE STAGE
        </AppText>

        <AppText variant="caption" muted>
          STATIC PREVIEW
        </AppText>
      </View>

      <View style={styles.scene}>
        <View style={styles.horizon} />

        <View style={[styles.road, themeStyles.road]}>
          <View style={styles.roadLine} />
          <View style={styles.roadLine} />
          <View style={styles.roadLine} />
        </View>

        <View style={styles.car}>
          <View style={[styles.roof, themeStyles.carBody]}>
            <View style={[styles.window, themeStyles.window]} />
          </View>

          <View style={[styles.carBody, themeStyles.carBody]}>
            <View style={styles.lights}>
              <View style={[styles.light, themeStyles.accent]} />
              <View style={[styles.light, themeStyles.accent]} />
            </View>

            <View style={styles.grille} />
          </View>

          <View style={styles.wheels}>
            <View style={styles.wheel} />
            <View style={styles.wheel} />
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <View>
          <AppText variant="heading">Toyota Rush</AppText>
          <AppText variant="caption" muted>
            2014 · Initial vehicle skin
          </AppText>
        </View>

        <View style={styles.sceneStatus}>
          <AppText variant="caption" muted>
            Motion data unavailable
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 340,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  scene: {
    flex: 1,
    minHeight: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
  horizon: {
    position: 'absolute',
    top: '38%',
    left: '5%',
    right: '5%',
    height: 1,
    backgroundColor: '#43668A',
    opacity: 0.5,
  },
  road: {
    position: 'absolute',
    bottom: 0,
    width: '84%',
    height: '44%',
    borderTopWidth: 1,
    justifyContent: 'space-evenly',
    alignItems: 'center',
    opacity: 0.55,
  },
  roadLine: {
    height: 2,
    width: '35%',
    backgroundColor: '#527DA8',
    opacity: 0.5,
  },
  car: {
    width: 210,
    height: 138,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  roof: {
    width: 155,
    height: 65,
    borderTopLeftRadius: 45,
    borderTopRightRadius: 45,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
  },
  window: {
    width: '100%',
    height: 44,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  carBody: {
    width: 210,
    height: 62,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  lights: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
  },
  light: {
    width: 36,
    height: 9,
    borderRadius: radius.pill,
  },
  grille: {
    width: 72,
    height: 9,
    borderRadius: radius.pill,
    backgroundColor: '#303B4B',
  },
  wheels: {
    position: 'absolute',
    bottom: -6,
    width: 178,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  wheel: {
    width: 28,
    height: 17,
    backgroundColor: '#080B10',
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  sceneStatus: {
    alignItems: 'flex-end',
  },
});
