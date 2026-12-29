import { SystemBarsModal } from '../../components/ui/SystemBarsModal';
import { useEffect, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { GlassPanel } from '../dashboard/components/GlassPanel';
import { HudIcon } from '../dashboard/components/HudIcon';
import { HeaderClock } from '../dashboard/components/HeaderClock';
import { SplitPaneIcon } from '../app-pairs/AppPairVisuals';
import { AppIcon } from './AppIcon';
import { launchApp } from './applications';
import {
  addApp,
  appKey,
  availablePins,
  dockSlots,
  removeApp,
  replaceApp,
  type BuiltInAppId,
  type InstalledApp,
} from './model';
import type { useDock } from './useDock';
export type DockController = ReturnType<typeof useDock>;
const notices = new Set<(message: string) => void>();
export function openApplication(
  app: InstalledApp,
  onOpenBuiltIn?: (id: BuiltInAppId) => void,
) {
  Keyboard.dismiss();
  if (app.kind === 'builtin') {
    onOpenBuiltIn?.(app.id);
    return;
  }
  launchApp(app).catch(error => notices.forEach(show => show(error.message)));
}
function Action({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: colors.glassHighlight,
          opacity: pressed || disabled ? 0.5 : 1,
        },
      ]}
    >
      <AppText style={{ color: colors.accent }}>{label}</AppText>
    </Pressable>
  );
}
export function DockScreens({
  screen,
  close,
  dock,
  onOpenBuiltIn,
  onOpenAppPairs,
}: {
  screen: 'apps' | null;
  close: () => void;
  dock: DockController;
  onOpenBuiltIn?: (id: BuiltInAppId) => void;
  onOpenAppPairs?: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<InstalledApp>();
  const [replacing, setReplacing] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [reset, setReset] = useState(false);
  useEffect(() => {
    notices.add(setNotice);
    return () => {
      notices.delete(setNotice);
    };
  }, []);
  useEffect(() => {
    setQuery('');
    setSelected(undefined);
    setReplacing(false);
    setReset(false);
  }, [screen]);
  const columns = Math.max(2, Math.floor((width - 64) / 140));
  const apps = dock.apps.filter(app =>
    app.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const pinned =
    selected && dock.pins.some(pin => appKey(pin) === appKey(selected));
  const slots = availablePins(dock.pins, dock.apps).slice(0, dockSlots);
  const dismissContext = () => {
    setSelected(undefined);
    setReplacing(false);
    setNotice(undefined);
    setReset(false);
  };
  const dismiss = () => {
    Keyboard.dismiss();
    dismissContext();
    close();
  };
  const contextual = !!(selected || notice || reset);
  return (
    <SystemBarsModal
      visible={screen !== null || !!notice}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={contextual ? dismissContext : dismiss}
      supportedOrientations={['landscape', 'portrait']}
    >
      <View
        style={[
          styles.screen,
          {
            backgroundColor: colors.canvasBase,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.glassHighlight },
          ]}
        />
        <View
          importantForAccessibility={
            contextual ? 'no-hide-descendants' : 'auto'
          }
          style={styles.body}
        >
          <View style={styles.header}>
            <View style={styles.title}>
              <AppText variant="overline" style={{ color: colors.accent }}>
                TONSU DRIVE
              </AppText>
              <AppText variant="heading">All Apps</AppText>
              <AppText muted>
                {`${dock.apps.length} applications · Hold an icon for dock options`}
              </AppText>
            </View>
            {screen === 'apps' && (
              <GlassPanel style={styles.search}>
                <HudIcon name="apps" size={20} color={colors.accent} />
                <TextInput
                  accessibilityLabel="Search applications"
                  placeholder="Search applications"
                  placeholderTextColor={colors.textMuted}
                  value={query}
                  onChangeText={setQuery}
                  style={[styles.input, { color: colors.textPrimary }]}
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                  onSubmitEditing={Keyboard.dismiss}
                />
                {query !== '' && (
                  <Action label="Clear" onPress={() => setQuery('')} />
                )}
              </GlassPanel>
            )}
            {screen === 'apps' && onOpenAppPairs && (
              <Pressable
                testID="all-apps-open-app-pairs"
                accessibilityRole="button"
                accessibilityLabel="App Pairs"
                onPress={() => {
                  dismiss();
                  onOpenAppPairs();
                }}
                style={({ pressed }) => [
                  styles.appPairsAction,
                  {
                    backgroundColor: colors.glassHighlight,
                    borderColor: colors.glassBorderActive,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <SplitPaneIcon size={18} color={colors.accent} />
                <AppText variant="label" style={{ color: colors.accent }}>
                  App Pairs
                </AppText>
              </Pressable>
            )}
            {screen === 'apps' && <HeaderClock />}
            <Action label="Close" onPress={dismiss} />
          </View>
          {dock.error && (
            <GlassPanel style={styles.error}>
              <AppText accessibilityRole="alert">{dock.error}</AppText>
              <Action
                label="Retry"
                onPress={dock.refresh}
                disabled={dock.busy}
              />
            </GlassPanel>
          )}
          {screen === 'apps' && (
            <FlatList
              key={columns}
              numColumns={columns}
              data={apps}
              keyExtractor={appKey}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={styles.grid}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <HudIcon name="apps" size={40} color={colors.textMuted} />
                  <AppText variant="heading">
                    {query
                      ? 'No matching apps'
                      : dock.loaded
                      ? 'No applications yet'
                      : 'Loading applications…'}
                  </AppText>
                  <AppText muted>
                    {query
                      ? 'Try another name.'
                      : 'Launchable applications appear here.'}
                  </AppText>
                </View>
              }
              ListFooterComponent={
                <View style={styles.footer}>
                  <Action
                    label="Restore dock defaults"
                    onPress={() => {
                      Keyboard.dismiss();
                      setReset(true);
                    }}
                    disabled={dock.busy}
                  />
                </View>
              }
              renderItem={({ item }) => {
                const isPinned = dock.pins.some(
                  pin => appKey(pin) === appKey(item),
                );
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${item.label}`}
                    accessibilityHint="Hold for dock options"
                    accessibilityState={{ selected: isPinned }}
                    onPress={() => {
                      if (item.kind === 'builtin') dismiss();
                      openApplication(item, onOpenBuiltIn);
                    }}
                    onLongPress={() => {
                      Keyboard.dismiss();
                      setSelected(item);
                    }}
                    style={({ pressed }) => [
                      styles.tile,
                      {
                        width: (width - 64) / columns,
                        backgroundColor: pressed
                          ? colors.glassHighlight
                          : 'transparent',
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.icon,
                        {
                          backgroundColor: colors.glassHighlight,
                          borderColor: colors.glassBorder,
                        },
                      ]}
                    >
                      <AppIcon app={item} size={52} />
                      {isPinned && (
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: colors.accent },
                          ]}
                        />
                      )}
                    </View>
                    <AppText numberOfLines={2} style={styles.label}>
                      {item.label}
                    </AppText>
                    {isPinned && (
                      <AppText
                        variant="caption"
                        style={{ color: colors.accent }}
                      >
                        Pinned
                      </AppText>
                    )}
                  </Pressable>
                );
              }}
            />
          )}
        </View>
        {contextual && (
          <View style={styles.overlay} accessibilityViewIsModal>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss menu"
              onPress={dismissContext}
              style={[StyleSheet.absoluteFill, styles.scrim]}
            />
            <GlassPanel
              strong
              style={[styles.menu, { backgroundColor: colors.surfaceElevated }]}
            >
              {selected && (
                <>
                  <AppIcon app={selected} size={52} />
                  <AppText variant="heading" numberOfLines={2}>
                    {selected.label}
                  </AppText>
                  {replacing ? (
                    <>
                      <AppText>Choose a dock slot to replace</AppText>
                      <ScrollView style={styles.slotList}>
                        {slots.map(app => (
                          <Action
                            key={appKey(app)}
                            label={`Replace ${app.label}`}
                            disabled={dock.busy}
                            onPress={() => {
                              dock.update(pins =>
                                replaceApp(pins, appKey(app), selected),
                              );
                              dismissContext();
                            }}
                          />
                        ))}
                      </ScrollView>
                    </>
                  ) : (
                    <Action
                      label={pinned ? 'Remove from Dock' : 'Add to Dock'}
                      disabled={!dock.loaded || dock.busy}
                      onPress={() => {
                        if (!pinned && slots.length === dockSlots) {
                          setReplacing(true);
                          return;
                        }
                        dock.update(pins =>
                          pinned
                            ? removeApp(pins, appKey(selected))
                            : addApp(pins, selected),
                        );
                        dismissContext();
                      }}
                    />
                  )}
                </>
              )}
              {notice && (
                <>
                  <AppText variant="heading">Unable to open app</AppText>
                  <AppText>{notice}</AppText>
                </>
              )}
              {reset && (
                <>
                  <AppText variant="heading">Restore default dock?</AppText>
                  <AppText muted>
                    Replace your pins with available preferred applications.
                  </AppText>
                  <Action
                    label="Restore Defaults"
                    disabled={dock.busy}
                    onPress={() => {
                      dock.restore();
                      dismissContext();
                    }}
                  />
                </>
              )}
              <Action
                label={notice ? 'Close message' : 'Cancel'}
                onPress={dismissContext}
              />
            </GlassPanel>
          </View>
        )}
      </View>
    </SystemBarsModal>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, padding: 32, gap: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    flexWrap: 'wrap',
  },
  title: { flexGrow: 1, gap: 6 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minWidth: 240,
    maxWidth: 420,
    flex: 1,
    gap: 12,
  },
  input: { flex: 1, height: 52, fontSize: 16 },
  action: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appPairsAction: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  grid: { paddingVertical: 12, flexGrow: 1 },
  tile: {
    minHeight: 148,
    padding: 12,
    borderRadius: 22,
    alignItems: 'center',
    gap: 8,
  },
  icon: {
    width: 72,
    height: 72,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    position: 'absolute',
    bottom: 4,
    right: 4,
  },
  label: { textAlign: 'center' },
  empty: {
    flex: 1,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  footer: { alignItems: 'center', padding: 24 },
  error: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  scrim: { backgroundColor: 'rgba(0,8,24,0.72)' },
  slotList: {
    alignSelf: 'stretch',
    flexGrow: 0,
    flexShrink: 1,
  },
  menu: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '100%',
    padding: 28,
    gap: 20,
    alignItems: 'center',
  },
});
