import { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { AppIcon } from './AppIcon';
import { launchApp } from './applications';
import { addApp, moveApp, removeApp, type InstalledApp } from './model';
import type { useDock } from './useDock';
export type DockController = ReturnType<typeof useDock>;
export function openApplication(app: InstalledApp) {
  launchApp(app).catch(error =>
    Alert.alert('Unable to open app', error.message),
  );
}
function Action({
  label,
  onPress,
  disabled = false,
  accessibilityLabel = label,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.action}
    >
      <AppText style={{ color: disabled ? colors.textMuted : colors.accent }}>
        {label}
      </AppText>
    </Pressable>
  );
}
export function DockScreens({
  screen,
  close,
  dock,
}: {
  screen: 'apps' | 'settings' | null;
  close: () => void;
  dock: DockController;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<InstalledApp>();
  const columns = Math.max(2, Math.floor((width - 64) / 150));
  const editable = dock.loaded && !dock.busy;
  return (
    <Modal
      visible={screen !== null}
      animationType="fade"
      onRequestClose={() => {
        setSelected(undefined);
        close();
      }}
      supportedOrientations={['landscape', 'portrait']}
    >
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <AppText variant="heading">
            {screen === 'apps' ? 'All Apps' : 'Tonsu Drive Settings'}
          </AppText>
          <Action
            label="Close"
            onPress={() => {
              setSelected(undefined);
              close();
            }}
          />
        </View>
        {dock.error && (
          <View>
            <AppText accessibilityRole="alert">{dock.error}</AppText>
            <Action label="Retry" onPress={dock.refresh} disabled={dock.busy} />
          </View>
        )}
        {!dock.loaded && !dock.error && (
          <AppText>Loading applications…</AppText>
        )}
        {screen === 'apps' ? (
          <>
            <AppText muted>
              Long-press an application to add it to the dock.
            </AppText>
            {selected && (
              <View style={styles.header}>
                <AppText>{selected.label}</AppText>
                <Action
                  label={
                    dock.pins.some(
                      pin => pin.componentName === selected.componentName,
                    )
                      ? 'Already pinned'
                      : 'Add to Dock'
                  }
                  disabled={
                    !editable ||
                    dock.pins.some(
                      pin => pin.componentName === selected.componentName,
                    )
                  }
                  onPress={() => {
                    dock.update(pins => addApp(pins, selected));
                    setSelected(undefined);
                  }}
                />
                <Action label="Cancel" onPress={() => setSelected(undefined)} />
              </View>
            )}
            <FlatList
              key={columns}
              numColumns={columns}
              data={dock.apps}
              keyExtractor={app => app.componentName}
              contentContainerStyle={styles.grid}
              ListEmptyComponent={
                dock.loaded ? (
                  <AppText>No launchable applications found.</AppText>
                ) : undefined
              }
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${item.label}`}
                  accessibilityHint="Long-press to add to dock"
                  onPress={() => openApplication(item)}
                  onLongPress={() => setSelected(item)}
                  style={[styles.tile, { width: (width - 64) / columns }]}
                >
                  <AppIcon app={item} />
                  <AppText numberOfLines={2} style={styles.label}>
                    {item.label}
                  </AppText>
                  {dock.pins.some(
                    pin => pin.componentName === item.componentName,
                  ) && <AppText muted>Pinned</AppText>}
                </Pressable>
              )}
            />
          </>
        ) : (
          <ScrollView>
            <AppText variant="heading">Dock Customization</AppText>
            <AppText muted>
              Use All Apps to add applications. All Apps and Settings always
              stay in the dock.
            </AppText>
            {dock.loaded && dock.pins.length === 0 && (
              <AppText>No pinned apps. Open All Apps to add one.</AppText>
            )}
            {dock.pins.map((pin, index) => {
              const app = dock.apps.find(
                item => item.componentName === pin.componentName,
              );
              const label = app?.label ?? `${pin.packageName} (unavailable)`;
              return (
                <View
                  key={pin.componentName}
                  style={[styles.row, { borderBottomColor: colors.border }]}
                >
                  {app && <AppIcon app={app} size={36} />}
                  <AppText style={styles.name}>
                    {index + 1}. {label}
                  </AppText>
                  <Action
                    label="Move earlier"
                    accessibilityLabel={`Move ${label} earlier`}
                    disabled={!editable || index === 0}
                    onPress={() =>
                      dock.update(pins => moveApp(pins, pin.componentName, -1))
                    }
                  />
                  <Action
                    label="Move later"
                    accessibilityLabel={`Move ${label} later`}
                    disabled={!editable || index === dock.pins.length - 1}
                    onPress={() =>
                      dock.update(pins => moveApp(pins, pin.componentName, 1))
                    }
                  />
                  <Action
                    label="Remove"
                    accessibilityLabel={`Remove ${label}`}
                    disabled={!editable}
                    onPress={() =>
                      dock.update(pins => removeApp(pins, pin.componentName))
                    }
                  />
                </View>
              );
            })}
            <Action
              label="Restore Defaults"
              disabled={dock.busy}
              onPress={() =>
                Alert.alert(
                  'Restore default dock?',
                  'Rebuild the dock with currently installed preferred applications.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Restore', onPress: dock.restore },
                  ],
                )
              }
            />
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, paddingTop: 32, gap: 12 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  action: {
    minWidth: 48,
    minHeight: 48,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { paddingVertical: 16 },
  tile: { minHeight: 130, padding: 12, alignItems: 'center', gap: 8 },
  label: { textAlign: 'center' },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  name: { flexGrow: 1, flexShrink: 1, minWidth: 100 },
});
