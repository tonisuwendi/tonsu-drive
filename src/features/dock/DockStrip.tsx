import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Modal,
  AppState,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTheme } from '../../design-system/ThemeProvider';
import { AppText } from '../../components/ui/AppText';
import { dockAppearance } from './appearance';
import { AppIcon } from './AppIcon';
import {
  appKey,
  dockSlots,
  moveApp,
  removeApp,
  type InstalledApp,
} from './model';
import type { DockController } from './DockScreens';

type Props = {
  apps: InstalledApp[];
  dock: DockController;
  compact: boolean;
  appearance?: ReturnType<typeof dockAppearance>;
  launch: (app: InstalledApp) => void;
};
export function DockStrip(props: Props) {
  const { apps, compact, dock } = props;
  const { colors } = useTheme();
  const {
    width: size,
    height,
    icon,
    showLabels,
    labelGap,
  } = props.appearance ??
  dockAppearance('standard', compact, false, Infinity, apps.length);
  const metrics = useRef({ size });
  metrics.current.size = size;
  const width = Math.min(apps.length, dockSlots) * size;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const viewport = useRef(width);
  const positions = useRef(new Map<string, Animated.Value>());
  const [editing, setEditing] = useState<string>();
  const [active, setActive] = useState<string>();
  const [removeTarget, setRemoveTarget] = useState(false);
  const ghostX = useRef(new Animated.Value(0)).current;
  const ghostY = useRef(new Animated.Value(0)).current;
  const latest = useRef(props);
  latest.current = props;
  const gesture = useRef({
    key: '',
    start: 0,
    target: 0,
    dx: 0,
    dy: 0,
    base: 0,
    dragging: false,
    moved: false,
    remove: false,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const auto = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const value = (key: string) => {
    if (!positions.current.has(key))
      positions.current.set(key, new Animated.Value(0));
    return positions.current.get(key)!;
  };
  function arrange() {
    const g = gesture.current;
    const list = [...latest.current.apps];
    const selected = list.splice(g.start, 1)[0];
    if (!selected) return;
    list.splice(g.target, 0, selected);
    list.forEach((app, index) => {
      const key = appKey(app);
      if (key !== g.key)
        Animated.spring(value(key), {
          toValue: index * size,
          useNativeDriver: true,
          friction: 9,
        }).start();
    });
  }
  function updateDrag() {
    const g = gesture.current;
    const x = g.start * size + g.dx + offset.current - g.base;
    value(g.key).setValue(x);
    const target = Math.max(
      0,
      Math.min(latest.current.apps.length - 1, Math.round(x / size)),
    );
    if (target !== g.target) {
      g.target = target;
      arrange();
    }
  }
  function stop(cancel = true) {
    clearTimeout(timer.current);
    clearInterval(auto.current);
    const g = gesture.current;
    if (g.dragging && !cancel && g.remove) {
      latest.current.dock.update(pins => removeApp(pins, g.key));
    } else if (g.dragging && !cancel && g.start !== g.target) {
      const key = g.key;
      const destApp = latest.current.apps[g.target];
      const destination = destApp ? appKey(destApp) : undefined;
      latest.current.dock.update(pins => {
        const from = pins.findIndex(pin => appKey(pin) === key);
        const to = pins.findIndex(pin => appKey(pin) === destination);
        return moveApp(pins, key, to - from);
      });
    }
    const settled = [...latest.current.apps];
    if (g.dragging && !cancel && !g.remove) {
      const selected = settled.splice(g.start, 1)[0];
      if (selected) settled.splice(g.target, 0, selected);
    }
    g.dragging = false;
    setActive(undefined);
    setRemoveTarget(false);
    if (!cancel && g.moved) setEditing(undefined);
    settled.forEach((app, index) =>
      Animated.spring(value(appKey(app)), {
        toValue: index * metrics.current.size,
        useNativeDriver: true,
        friction: 9,
      }).start(),
    );
  }
  useEffect(() => {
    apps.forEach((app, index) => value(appKey(app)).setValue(index * size));
    setEditing(undefined);
    // Stop an interrupted drag when discovery or saved order changes.
    gesture.current.dragging = false;
    setActive(undefined);
    setRemoveTarget(false);
    clearTimeout(timer.current);
    clearInterval(auto.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apps.map(appKey).join('|'), size, dock.error]);
  useEffect(() => {
    const animationValues = positions.current;
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        stop();
        setEditing(undefined);
      }
    });
    return () => {
      clearTimeout(timer.current);
      clearInterval(auto.current);
      sub.remove();
      animationValues.forEach(position => position.stopAnimation());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function startDrag(app: InstalledApp, index: number) {
    const g = gesture.current;
    if (g.dragging || latest.current.dock.busy) return;
    clearTimeout(timer.current);
    g.dragging = true;
    ghostX.setValue(index * size + g.dx - g.base);
    ghostY.setValue(g.dy);
    const key = appKey(app);
    setActive(key);
    setEditing(key);
    auto.current = setInterval(() => {
      const current = gesture.current;
      if (!current.dragging || current.remove) return;
      const screenX =
        current.start * size + current.dx + size / 2 - current.base;
      const delta =
        screenX < size / 2 ? -8 : screenX > viewport.current - size / 2 ? 8 : 0;
      const next = Math.max(
        0,
        Math.min(
          latest.current.apps.length * size - viewport.current,
          offset.current + delta,
        ),
      );
      if (next !== offset.current) {
        offset.current = next;
        scroll.current?.scrollTo({ x: next, animated: false });
        updateDrag();
      }
    }, 32);
  }
  function responder(app: InstalledApp, index: number) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        gesture.current = {
          key: appKey(app),
          start: index,
          target: index,
          dx: 0,
          dy: 0,
          base: offset.current,
          dragging: false,
          moved: false,
          remove: false,
        };
        timer.current = setTimeout(() => startDrag(app, index), 350);
      },
      onPanResponderMove: (_event, state) => {
        const g = gesture.current;
        g.dx = state.dx;
        g.dy = state.dy;
        // Upward pull can begin immediately; a slightly moving hold still activates.
        if (
          !g.dragging &&
          state.dy < -18 &&
          Math.abs(state.dy) > Math.abs(state.dx)
        )
          startDrag(app, index);
        if (g.dragging) {
          if (Math.abs(state.dx) > 8 || Math.abs(state.dy) > 8) g.moved = true;
          const removing = state.dy < -70;
          if (removing !== g.remove) {
            g.remove = removing;
            setRemoveTarget(removing);
            if (removing) {
              clearInterval(auto.current);
              g.target = g.start;
              arrange();
            }
          }
          ghostX.setValue(g.start * size + state.dx - g.base);
          ghostY.setValue(state.dy);
          if (!removing && g.moved) updateDrag();
        } else if (Math.abs(state.dx) > 24 || Math.abs(state.dy) > 24) {
          g.moved = true;
          clearTimeout(timer.current);
          offset.current = Math.max(
            0,
            Math.min(apps.length * size - viewport.current, g.base - state.dx),
          );
          scroll.current?.scrollTo({ x: offset.current, animated: false });
        }
      },
      onPanResponderRelease: () => {
        const g = gesture.current;
        const tap = !g.dragging && !g.moved;
        stop(false);
        if (tap) {
          if (editing) setEditing(undefined);
          else latest.current.launch(app);
        }
      },
      onPanResponderTerminate: () => {
        stop();
        setEditing(undefined);
      },
      onPanResponderTerminationRequest: () => false,
    }).panHandlers;
  }
  return (
    <View style={styles.strip}>
      {editing && !active && (
        <Modal
          transparent
          animationType="fade"
          onRequestClose={() => setEditing(undefined)}
          supportedOrientations={['landscape', 'portrait']}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exit dock editing"
            style={StyleSheet.absoluteFill}
            onPress={() => setEditing(undefined)}
          />
          <View
            style={[styles.tools, { backgroundColor: colors.surfaceElevated }]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove from Dock"
              onPress={() => {
                dock.update(pins => removeApp(pins, editing));
                setEditing(undefined);
              }}
              style={styles.action}
            >
              <AppText>Remove from Dock</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Done editing dock"
              onPress={() => setEditing(undefined)}
              style={styles.action}
            >
              <AppText>Done</AppText>
            </Pressable>
          </View>
        </Modal>
      )}
      {active &&
        (() => {
          const dragged = apps.find(app => appKey(app) === active);
          return dragged ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.ghost,
                { height },
                {
                  width: size,
                  transform: [{ translateX: ghostX }, { translateY: ghostY }],
                },
              ]}
            >
              {removeTarget && (
                <View
                  style={[
                    styles.removeLabel,
                    {
                      backgroundColor: colors.surfaceElevated,
                      bottom: height + 3,
                    },
                  ]}
                >
                  <AppText
                    variant="caption"
                    style={{ color: colors.textPrimary }}
                  >
                    Remove
                  </AppText>
                </View>
              )}
              <AppIcon app={dragged} size={icon} />
            </Animated.View>
          ) : null;
        })()}
      <ScrollView
        ref={scroll}
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={apps.length > dockSlots}
        onLayout={event => {
          viewport.current = event.nativeEvent.layout.width;
          const next = Math.min(
            offset.current,
            Math.max(0, apps.length * size - viewport.current),
          );
          if (next !== offset.current) {
            offset.current = next;
            scroll.current?.scrollTo({ x: next, animated: false });
          }
        }}
        style={[styles.strip, { width }]}
      >
        <View style={[{ height }, { width: apps.length * size }]}>
          {apps.map((app, index) => {
            const key = appKey(app);
            return (
              <Animated.View
                key={key}
                {...responder(app, index)}
                accessible
                accessibilityRole="button"
                accessibilityLabel={app.label}
                accessibilityHint="Hold to drag. Swipe to scroll."
                accessibilityActions={[
                  { name: 'increment', label: 'Move later' },
                  { name: 'decrement', label: 'Move earlier' },
                  { name: 'activate' },
                  { name: 'longpress', label: 'Edit dock' },
                ]}
                onAccessibilityAction={event => {
                  if (event.nativeEvent.actionName === 'activate')
                    latest.current.launch(app);
                  else if (
                    event.nativeEvent.actionName === 'increment' ||
                    event.nativeEvent.actionName === 'decrement'
                  )
                    dock.update(pins =>
                      moveApp(
                        pins,
                        key,
                        event.nativeEvent.actionName === 'increment' ? 1 : -1,
                      ),
                    );
                  else setEditing(key);
                }}
                style={[
                  styles.icon,
                  { height, rowGap: labelGap },
                  active === key && styles.lifted,
                  active === key && styles.hidden,
                  {
                    width: size,
                    transform: [
                      { translateX: value(key) },
                      { scale: active === key ? 1.1 : 1 },
                      { translateY: active === key ? -3 : 0 },
                    ],
                  },
                ]}
              >
                <AppIcon app={app} size={icon} />
                {showLabels && (
                  <AppText
                    variant="caption"
                    style={styles.label}
                    numberOfLines={1}
                  >
                    {app.label}
                  </AppText>
                )}
              </Animated.View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  strip: { flexGrow: 0, flexShrink: 1 },
  label: {
    fontSize: 11,
    lineHeight: 16,
    maxWidth: '100%',
    paddingHorizontal: 3,
    textAlign: 'center',
  },
  lifted: { zIndex: 10, elevation: 8 },
  hidden: { opacity: 0 },
  ghost: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 20,
    elevation: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeLabel: {
    position: 'absolute',
    minWidth: 76,
    minHeight: 30,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
  },
  icon: {
    position: 'absolute',
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tools: {
    position: 'absolute',
    bottom: 110,
    alignSelf: 'center',
    flexDirection: 'row',
    backgroundColor: '#172946',
    borderRadius: 24,
    elevation: 12,
  },
  action: { minHeight: 48, padding: 12, justifyContent: 'center' },
});
