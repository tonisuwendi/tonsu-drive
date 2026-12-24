export const dashboardLayouts = [
  { value: 'signature', label: 'Signature' },
  { value: 'media-focus', label: 'Media Focus' },
  { value: 'minimal', label: 'Minimal' },
] as const;

export const speedometerStyles = [
  { value: 'modern-arc', label: 'Modern Arc' },
  { value: 'digital', label: 'Digital' },
  { value: 'analog', label: 'Analog' },
] as const;

export const dockIconSizes = [
  { value: 'compact', label: 'Compact' },
  { value: 'standard', label: 'Standard' },
  { value: 'large', label: 'Large' },
] as const;

export type DashboardLayout = (typeof dashboardLayouts)[number]['value'];
export type SpeedometerStyle = (typeof speedometerStyles)[number]['value'];
export type DockIconSize = (typeof dockIconSizes)[number]['value'];

export function dashboardComposition(
  layout: DashboardLayout,
  width: number,
  height: number,
) {
  const compact = width < 1050 || height < 540 || width / height < 1.48;
  const margin = compact ? 16 : Math.round(width * 0.038);
  const panel = compact
    ? Math.round(width * (width / height < 1.48 ? 0.2 : 0.234))
    : Math.min(264, Math.max(244, Math.round(width * 0.21)));

  if (layout === 'signature') {
    return {
      compact,
      margin,
      speedWidth: Math.max(panel, 140),
      mediaWidth: width >= 640 ? Math.max(panel, 148) : 0,
      featureMedia: false,
      showDeviceStatus: true,
    };
  }

  const featureMedia = layout === 'media-focus';
  const speedWidth = Math.min(210, Math.max(120, Math.round(width * 0.16)));
  return {
    compact,
    margin,
    speedWidth,
    mediaWidth: featureMedia
      ? Math.min(
          365,
          Math.max(160, Math.round(width * 0.285)),
          Math.max(0, width - margin * 2 - speedWidth - 12),
        )
      : 0,
    featureMedia,
    showDeviceStatus: false,
  };
}
