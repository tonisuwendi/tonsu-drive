import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import { queueDisplayMetadata } from '../musicFormat';
import { useMusicLayout } from '../musicLayout';
import { useMusicSession } from '../MusicContext';
import {
  useEffectiveQueue,
  type EffectiveQueueRow,
} from '../useEffectiveQueue';
import { MusicIcon } from './MusicIcon';
import { ConfirmActionDialog } from './PlaylistDialogs';
import { TrackArtwork } from './TrackArtwork';

const QUEUE_ROW_HEIGHT = 66;

type QueueItemRowProps = {
  item: EffectiveQueueRow;
  listIndex: number;
  listLength: number;
  isDragging: boolean;
  isDropTarget: boolean;
  dragTranslateY: Animated.Value;
  onSelect: (entryId: string) => void;
  onRemove: (entryId: string) => void;
  onMoveStep: (entryId: string, toEffectiveIndex: number) => void;
  onDragStart: (listIndex: number) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: (commit: boolean) => void;
};

function QueueItemRowComponent({
  item,
  listIndex,
  listLength,
  isDragging,
  isDropTarget,
  dragTranslateY,
  onSelect,
  onRemove,
  onMoveStep,
  onDragStart,
  onDragMove,
  onDragEnd,
}: QueueItemRowProps) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const entry = item.entry;
  const formatted = useMemo(() => queueDisplayMetadata(entry), [entry]);

  const callbacksRef = useRef({
    onDragStart,
    onDragMove,
    onDragEnd,
    listIndex,
  });
  callbacksRef.current = { onDragStart, onDragMove, onDragEnd, listIndex };

  const canReorder = listLength > 1;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => canReorder,
        onMoveShouldSetPanResponder: () => canReorder,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          callbacksRef.current.onDragStart(callbacksRef.current.listIndex);
        },
        onPanResponderMove: (_evt, gesture) => {
          callbacksRef.current.onDragMove(gesture.dy);
        },
        onPanResponderRelease: () => {
          callbacksRef.current.onDragEnd(true);
        },
        onPanResponderTerminate: () => {
          callbacksRef.current.onDragEnd(false);
        },
      }),
    [canReorder],
  );

  const pressedBg = dark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(16, 24, 36, 0.06)';
  const dividerColor = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.07)';

  const accessibilityActions = [
    ...(listIndex > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
    ...(listIndex < listLength - 1
      ? [{ name: 'moveDown', label: 'Move down' }]
      : []),
    { name: 'remove', label: 'Remove from queue' },
  ];

  return (
    <Animated.View
      style={[
        styles.queueRow,
        isDropTarget &&
          !isDragging && [
            styles.queueRowDropTarget,
            { borderTopColor: colors.accent },
          ],
        isDragging && [
          styles.queueRowDragging,
          {
            backgroundColor: colors.surfaceElevated,
            transform: [{ translateY: dragTranslateY }, { scale: 1.015 }],
          },
        ],
      ]}
    >
      {canReorder && (
        <View
          testID={`queue-drag-handle-${entry.entryId}`}
          accessible
          accessibilityLabel={`Drag to reorder ${formatted.title}`}
          style={styles.dragHandle}
          {...panResponder.panHandlers}
        >
          <MusicIcon name="dragHandle" size={18} color={colors.textMuted} />
        </View>
      )}

      <Pressable
        testID={`queue-item-${entry.entryId}`}
        accessibilityRole="button"
        accessibilityLabel={
          formatted.artist
            ? `Play ${formatted.title} by ${formatted.artist}`
            : `Play ${formatted.title}`
        }
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={event => {
          const action = event.nativeEvent.actionName;
          if (action === 'moveUp' && listIndex > 0) {
            onMoveStep(entry.entryId, item.effectiveIndex - 1);
          } else if (action === 'moveDown' && listIndex < listLength - 1) {
            onMoveStep(entry.entryId, item.effectiveIndex + 1);
          } else if (action === 'remove') {
            onRemove(entry.entryId);
          }
        }}
        onPress={() => onSelect(entry.entryId)}
        style={({ pressed }) => [
          styles.queueRowMain,
          !canReorder && styles.queueRowMainIndented,
          pressed && { backgroundColor: pressedBg },
        ]}
      >
        <TrackArtwork
          mediaId={entry.mediaId}
          sourceId={entry.sourceId}
          kind={entry.kind}
          size={40}
          borderRadius={8}
        />
        <View
          style={[styles.queueRowMeta, { borderBottomColor: dividerColor }]}
        >
          <AppText numberOfLines={1} style={styles.queueRowTitle}>
            {formatted.title}
          </AppText>
          {formatted.artist && (
            <AppText
              variant="caption"
              muted
              numberOfLines={1}
              style={styles.queueRowSubtitle}
            >
              {formatted.artist}
            </AppText>
          )}
        </View>
      </Pressable>

      <Pressable
        testID={`queue-remove-${entry.entryId}`}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${formatted.title} from queue`}
        onPress={() => onRemove(entry.entryId)}
        style={({ pressed }) => [
          styles.removeButton,
          { borderBottomColor: dividerColor },
          pressed && { backgroundColor: pressedBg },
        ]}
      >
        <MusicIcon name="close" size={16} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

const QueueItemRow = memo(QueueItemRowComponent);

type Props = {
  fullPane?: boolean;
  onClose: () => void;
};

export function QueuePanel({ fullPane = false, onClose }: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();
  const session = useMusicSession();

  const queue = useEffectiveQueue(
    true,
    session.queueRevision,
    session.queueSize,
    session.shuffle,
    session.current?.entryId,
    session.effectiveIndex,
  );

  const [draggingListIdx, setDraggingListIdx] = useState<number | null>(null);
  const [dropListIdx, setDropListIdx] = useState<number | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const dragTranslateY = useRef(new Animated.Value(0)).current;
  const dragRef = useRef({ start: -1, target: -1 });
  const upcomingRef = useRef(queue.upcoming);
  upcomingRef.current = queue.upcoming;

  const handleDragStart = useCallback(
    (listIdx: number) => {
      dragRef.current = { start: listIdx, target: listIdx };
      dragTranslateY.setValue(0);
      setDraggingListIdx(listIdx);
      setDropListIdx(listIdx);
    },
    [dragTranslateY],
  );

  const handleDragMove = useCallback(
    (dy: number) => {
      dragTranslateY.setValue(dy);
      const { start } = dragRef.current;
      const len = upcomingRef.current.length;
      if (start < 0 || len === 0) return;
      const target = Math.max(
        0,
        Math.min(len - 1, start + Math.round(dy / QUEUE_ROW_HEIGHT)),
      );
      if (target !== dragRef.current.target) {
        dragRef.current.target = target;
        setDropListIdx(target);
      }
    },
    [dragTranslateY],
  );

  const handleDragEnd = useCallback(
    (commit: boolean) => {
      const { start, target } = dragRef.current;
      dragRef.current = { start: -1, target: -1 };
      dragTranslateY.setValue(0);
      setDraggingListIdx(null);
      setDropListIdx(null);
      if (!commit || start < 0 || target < 0 || start === target) return;
      const movedRow = upcomingRef.current[start];
      const destRow = upcomingRef.current[target];
      if (movedRow && destRow) {
        session.controls.moveQueueEntry(
          movedRow.entry.entryId,
          destRow.effectiveIndex,
        );
      }
    },
    [dragTranslateY, session.controls],
  );

  const currentTrack = session.current;
  const currentFormatted = useMemo(
    () => (currentTrack ? queueDisplayMetadata(currentTrack) : null),
    [currentTrack],
  );

  const panelBg = dark ? 'rgba(6, 10, 18, 0.42)' : 'rgba(255, 255, 255, 0.56)';
  const hairline = dark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(16, 24, 36, 0.09)';
  const currentRowBg = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.05)';

  const upcomingCount = Math.max(
    0,
    session.effectiveIndex >= 0
      ? session.queueSize - session.effectiveIndex - 1
      : queue.upcoming.length,
  );

  const isCurrentUnavailable =
    session.status === 'error' ||
    session.status === 'sourceUnavailable' ||
    Boolean(session.error);
  const currentStateLabel = isCurrentUnavailable
    ? 'Unavailable'
    : session.playing
    ? 'Playing'
    : session.buffering || session.status === 'loading'
    ? 'Buffering'
    : 'Paused';

  const modeNote =
    session.repeat === 1
      ? 'Repeat one active · Next stays queued'
      : session.shuffle && session.repeat === 2
      ? 'Shuffled · Repeat all'
      : session.shuffle
      ? 'Shuffled order'
      : session.repeat === 2
      ? 'Repeat all'
      : null;

  return (
    <View
      testID="split-queue-panel"
      style={[
        styles.panel,
        fullPane && styles.panelFullPane,
        {
          backgroundColor: panelBg,
          borderLeftColor: hairline,
          borderTopColor: hairline,
          borderBottomColor: hairline,
        },
      ]}
    >
      {/* Queue Header */}
      <View
        style={[
          styles.header,
          layout.isNarrow && styles.headerNarrow,
          { borderBottomColor: hairline },
        ]}
      >
        <View style={styles.headerText}>
          <AppText style={styles.headerTitle}>Up Next</AppText>
          <AppText variant="caption" muted numberOfLines={1}>
            {upcomingCount === 0
              ? 'No upcoming tracks'
              : upcomingCount === 1
              ? '1 upcoming track'
              : `${upcomingCount} upcoming tracks`}
            {modeNote ? ` · ${modeNote}` : ''}
          </AppText>
        </View>

        <View style={styles.headerActions}>
          {upcomingCount > 0 && (
            <Pressable
              testID="queue-clear-upcoming"
              accessibilityRole="button"
              accessibilityLabel="Clear upcoming tracks"
              onPress={() => setConfirmingClear(true)}
              style={({ pressed }) => [
                styles.clearButton,
                { borderColor: hairline },
                pressed && styles.pressed,
              ]}
            >
              <AppText
                variant="caption"
                style={[styles.clearText, { color: colors.textSecondary }]}
              >
                {layout.isNarrow ? 'Clear' : 'Clear upcoming'}
              </AppText>
            </Pressable>
          )}
          <Pressable
            testID="queue-close-button"
            accessibilityRole="button"
            accessibilityLabel="Close queue"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon name="close" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>

      {/* Pinned Current Track Indicator — reflects authoritative playback state */}
      {session.current && currentFormatted && (
        <View
          testID="queue-current-banner"
          style={[
            styles.currentBanner,
            layout.isNarrow && styles.currentBannerNarrow,
            { backgroundColor: currentRowBg, borderBottomColor: hairline },
          ]}
        >
          <View
            style={[
              styles.currentAccentBar,
              {
                backgroundColor: session.playing
                  ? colors.accent
                  : colors.textMuted,
              },
            ]}
          />
          <TrackArtwork
            mediaId={session.current.mediaId}
            sourceId={session.current.sourceId}
            kind={session.current.kind}
            size={40}
            borderRadius={8}
          />
          <View style={styles.currentMeta}>
            <AppText
              numberOfLines={1}
              style={[
                styles.currentTitle,
                {
                  color: session.playing ? colors.accent : colors.textPrimary,
                },
              ]}
            >
              {currentFormatted.title}
            </AppText>
            {currentFormatted.artist && (
              <AppText variant="caption" muted numberOfLines={1}>
                {currentFormatted.artist}
              </AppText>
            )}
          </View>
          <View
            testID="queue-current-state"
            style={[
              styles.stateBadge,
              layout.isNarrow && styles.stateBadgeNarrow,
              dark ? styles.stateBadgeDark : styles.stateBadgeLight,
              {
                borderColor: session.playing
                  ? colors.glassBorderActive
                  : hairline,
              },
            ]}
          >
            <MusicIcon
              name={session.playing ? 'pause' : 'play'}
              size={10}
              color={session.playing ? colors.accent : colors.textSecondary}
            />
            {!layout.isNarrow && (
              <AppText
                variant="caption"
                style={[
                  styles.stateBadgeText,
                  {
                    color: session.playing
                      ? colors.accent
                      : colors.textSecondary,
                  },
                ]}
              >
                {currentStateLabel}
              </AppText>
            )}
          </View>
        </View>
      )}

      {/* Upcoming Queue List */}
      {queue.loading ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      ) : queue.error ? (
        <View style={styles.centeredState}>
          <AppText muted>{queue.error}</AppText>
        </View>
      ) : (
        <FlatList
          data={queue.upcoming}
          scrollEnabled={draggingListIdx === null}
          keyExtractor={row => row.entry.entryId}
          onEndReached={queue.hasMore ? queue.loadMore : undefined}
          onEndReachedThreshold={0.4}
          contentContainerStyle={[
            styles.listContent,
            queue.upcoming.length === 0 && styles.listEmpty,
          ]}
          ListEmptyComponent={
            <View testID="queue-empty-state" style={styles.centeredState}>
              <MusicIcon name="queue" size={26} color={colors.textMuted} />
              <AppText variant="label" style={styles.emptyTitle}>
                Nothing else queued
              </AppText>
              <AppText variant="caption" muted style={styles.emptyBody}>
                Use Play Next or Add to Queue from Songs, Folders, or
                Collections.
              </AppText>
            </View>
          }
          renderItem={({ item, index }) => (
            <QueueItemRow
              item={item}
              listIndex={index}
              listLength={queue.upcoming.length}
              isDragging={draggingListIdx === index}
              isDropTarget={dropListIdx === index && draggingListIdx !== null}
              dragTranslateY={dragTranslateY}
              onSelect={session.controls.selectQueueEntry}
              onRemove={session.controls.removeQueueEntry}
              onMoveStep={session.controls.moveQueueEntry}
              onDragStart={handleDragStart}
              onDragMove={handleDragMove}
              onDragEnd={handleDragEnd}
            />
          )}
        />
      )}
      <ConfirmActionDialog
        visible={confirmingClear}
        testID="clear-upcoming-dialog"
        title="Clear upcoming tracks?"
        message="The current track will continue playing."
        confirmLabel="Clear"
        destructive
        onCancel={() => setConfirmingClear(false)}
        onConfirm={() => {
          setConfirmingClear(false);
          session.controls.clearUpcoming();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    marginVertical: spacing.xs,
    borderTopLeftRadius: radius.lg,
    borderBottomLeftRadius: radius.lg,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  panelFullPane: {
    marginVertical: 0,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.md + 2,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerNarrow: {
    paddingLeft: spacing.sm + 2,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headerTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  clearButton: {
    minHeight: 42,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  currentBannerNarrow: {
    paddingHorizontal: spacing.sm + 2,
    gap: spacing.sm,
  },
  currentAccentBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
  },
  currentMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  currentTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '600',
  },
  stateBadge: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    flexShrink: 0,
  },
  stateBadgeNarrow: {
    width: 26,
    paddingHorizontal: 0,
    gap: 0,
  },
  stateBadgeDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  stateBadgeLight: {
    backgroundColor: 'rgba(16, 24, 36, 0.04)',
  },
  stateBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  listContent: {
    paddingVertical: spacing.xxs,
    paddingBottom: spacing.lg,
  },
  listEmpty: {
    flexGrow: 1,
  },
  queueRow: {
    height: QUEUE_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  queueRowDragging: {
    zIndex: 20,
    elevation: 8,
    borderRadius: radius.sm,
    boxShadow: '0 8px 22px rgba(0, 0, 0, 0.36)',
  },
  dragHandle: {
    width: touchTarget.minimum,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueRowMain: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  queueRowMainIndented: {
    paddingLeft: spacing.md,
  },
  queueRowMeta: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 1,
    paddingRight: spacing.xs,
  },
  queueRowTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  queueRowSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  removeButton: {
    width: touchTarget.minimum,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.xs,
  },
  emptyTitle: {
    marginTop: spacing.xxs,
  },
  emptyBody: {
    textAlign: 'center',
    maxWidth: 280,
  },
  pressed: {
    opacity: 0.72,
  },
  queueRowDropTarget: {
    borderTopWidth: 2,
  },
});
