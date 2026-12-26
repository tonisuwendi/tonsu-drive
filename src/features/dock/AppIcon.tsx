import { useState } from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import { useTheme } from '../../design-system/ThemeProvider';
import { HudIcon } from '../dashboard/components/HudIcon';
import type { BuiltInAppId, InstalledApp } from './model';

const builtInIcons: Record<BuiltInAppId, ImageSourcePropType> = {
  'tonsu-music': require('./assets/tonsu-music-icon.png'),
  'tonsu-video': require('./assets/tonsu-video-icon.png'),
};

export function BuiltInAppIcon({
  id,
  size = 44,
}: {
  id: BuiltInAppId;
  size?: number;
}) {
  return (
    <Image
      accessible={false}
      fadeDuration={0}
      source={builtInIcons[id]}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.22),
      }}
    />
  );
}

export function AppIcon({
  app,
  size = 44,
}: {
  app: InstalledApp;
  size?: number;
}) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState<string>();

  if (app.kind === 'builtin') {
    return <BuiltInAppIcon id={app.id} size={size} />;
  }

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
