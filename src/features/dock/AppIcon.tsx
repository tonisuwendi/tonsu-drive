import { useState } from 'react';
import { Image } from 'react-native';
import { useTheme } from '../../design-system/ThemeProvider';
import { HudIcon } from '../dashboard/components/HudIcon';
import type { InstalledApp } from './model';
export function AppIcon({
  app,
  size = 44,
}: {
  app: InstalledApp;
  size?: number;
}) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState<string>();
  return app.iconUri && failed !== app.iconUri ? (
    <Image
      accessible={false}
      fadeDuration={0}
      source={{ uri: app.iconUri }}
      onError={() => setFailed(app.iconUri)}
      style={{ width: size, height: size }}
    />
  ) : (
    <HudIcon name="apps" color={colors.textPrimary} size={size} />
  );
}
