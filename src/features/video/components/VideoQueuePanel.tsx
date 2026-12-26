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
import { MusicIcon } from '../../music/components/MusicIcon';
import { ConfirmActionDialog } from '../../music/components/PlaylistDialogs';
import {
  useEffectiveQueue,
  type EffectiveQueueRow,
} from '../../music/useEffectiveQueue';
import { useVideoSession } from '../VideoContext';
import { formatVideoDuration, videoDisplayTitle } from '../videoFormat';
import { VideoThumbnail } from './VideoThumbnail';

const QUEUE_ROW_HEIGHT = 68;

type RowProps = {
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

function VideoQueueRowComponent({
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
}: RowProps) {
  const { colors } = useTheme();
  const entry = item.entry;
  const title = useMemo(
    () => videoDisplayTitle(entry.title, entry.filename),
    [entry.filename, entry.title],
  );
  const secondary = useMemo(() => {
    const parts: string[] = [];
    if (entry.kind === 'audio') parts.push('Audio track');
    const dur = formatVideoDuration(entry.duration);
    if (dur) parts.push(dur);
    return parts.length > 0 ? parts.join(' · ') : null;
  }, [entry.duration, entry.kind]);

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
          !isDragging && [styles.dropTarget, { borderTopColor: colors.accent }],
        isDragging && [
          styles.draggingRow,
          { transform: [{ translateY: dragTranslateY }, { scale: 1.015 }] },
        ],
      ]}
    >
      {canReorder && (
        <View
          testID={`video-queue-drag-${entry.entryId}`}
          accessible
          accessibilityLabel={`Drag to reorder ${title}`}
          style={styles.dragHandle}
          {...panResponder.panHandlers}
        >
          <MusicIcon
            name="dragHandle"
            size={17}
            color="rgba(245, 247, 250, 0.48)"
          />
        </View>
      )}

      <Pressable
        testID={`video-queue-item-${entry.entryId}`}
        accessibilityRole="button"
        accessibilityLabel={`Play ${title}`}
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
          styles.rowMain,
          !canReorder && styles.rowMainIndented,
          pressed && styles.rowPressed,
        ]}
      >
        <VideoThumbnail
          mediaId={entry.mediaId}
          sourceId={entry.sourceId}
          decodeSize={240}
          showDuration={false}
          borderRadius={7}
          style={styles.rowThumb}
        />
        <View style={styles.rowMeta}>
          <AppText numberOfLines={2} style={styles.rowTitle}>
            {title}
          </AppText>
          {secondary && (
            <AppText variant="caption" style={styles.rowSub}>
              {secondary}
            </AppText>
          )}
        </View>
      </Pressable>

      <Pressable
        testID={`video-queue-remove-${entry.entryId}`}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${title} from queue`}
        onPress={() => onRemove(entry.entryId)}
        style={({ pressed }) => [
          styles.removeBtn,
          pressed && styles.rowPressed,
        ]}
      >
        <MusicIcon name="close" size={16} color="rgba(245, 247, 250, 0.56)" />
      </Pressable>
    </Animated.View>
  );
}

const VideoQueueRow = memo(VideoQueueRowComponent);

type Props = {
  onClose: () => void;
};

export function VideoQueuePanel({ onClose }: Props) {
  const { colors } = useTheme();
  const session = useVideoSession();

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

  const upcomingCount = Math.max(
    0,
    session.effectiveIndex >= 0
      ? session.queueSize - session.effectiveIndex - 1
      : queue.upcoming.length,
  );

  const isUnavailable =
    session.status === 'error' ||
    session.status === 'sourceUnavailable' ||
    Boolean(session.error);
  const stateLabel = isUnavailable
    ? 'Unavailable'
    : session.playing
    ? 'Playing'
    : session.buffering || session.status === 'loading'
    ? 'Buffering'
    : 'Paused';

  const modeNote =
    upcomingCount === 0
      ? null
      : session.repeat === 1
      ? 'Repeat one'
      : session.shuffle && session.repeat === 2
      ? 'Shuffled · Repeat all'
      : session.shuffle
      ? 'Shuffled'
      : session.repeat === 2
      ? 'Repeat all'
      : null;

  const current = session.current;

  return (
    <View testID="video-split-queue-panel" style={styles.panel}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <AppText style={styles.headerTitle}>Up Next</AppText>
          <AppText variant="caption" style={styles.headerSub} numberOfLines={1}>
            {upcomingCount === 0
              ? 'No upcoming videos'
              : upcomingCount === 1
              ? '1 upcoming'
              : `${upcomingCount} upcoming`}
            {modeNote ? ` · ${modeNote}` : ''}
          </AppText>
        </View>

        <View style={styles.headerActions}>
          {upcomingCount > 0 && (
            <Pressable
              testID="video-queue-clear-upcoming"
              accessibilityRole="button"
              accessibilityLabel="Clear upcoming"
              onPress={() => setConfirmingClear(true)}
              style={({ pressed }) => [
                styles.clearBtn,
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="caption" style={styles.clearText}>
                Clear upcoming
              </AppText>
            </Pressable>
          )}
          <Pressable
            testID="video-queue-close"
            accessibilityRole="button"
            accessibilityLabel="Close queue"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon
              name="close"
              size={18}
              color="rgba(245, 247, 250, 0.84)"
            />
          </Pressable>
        </View>
      </View>

      {current && (
        <View testID="video-queue-current" style={styles.currentBanner}>
          <View
            style={[
              styles.currentBar,
              session.playing
                ? { backgroundColor: colors.accent }
                : styles.currentBarPaused,
            ]}
          />
          <VideoThumbnail
            mediaId={current.mediaId}
            sourceId={current.sourceId}
            decodeSize={240}
            showDuration={false}
            borderRadius={7}
            style={styles.rowThumb}
          />
          <View style={styles.currentMeta}>
            <AppText
              numberOfLines={1}
              style={[
                styles.currentTitle,
                session.playing && { color: colors.accent },
              ]}
            >
              {videoDisplayTitle(current.title, current.filename)}
            </AppText>
            <AppText variant="caption" style={styles.currentStateText}>
              {[stateLabel, formatVideoDuration(session.duration)]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
        </View>
      )}

      {queue.loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      ) : queue.error ? (
        <View style={styles.centered}>
          <AppText style={styles.emptySub}>{queue.error}</AppText>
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
            <View testID="video-queue-empty" style={styles.centered}>
              <MusicIcon
                name="queue"
                size={24}
                color="rgba(245, 247, 250, 0.42)"
              />
              <AppText variant="label" style={styles.emptyTitle}>
                Nothing else queued
              </AppText>
              <AppText variant="caption" style={styles.emptySub}>
                Use Play Next or Add to Queue from Videos or Folders.
              </AppText>
            </View>
          }
          renderItem={({ item, index }) => (
            <VideoQueueRow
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
        testID="video-clear-upcoming-dialog"
        title="Clear upcoming videos?"
        message="The current video will continue playing."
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
    backgroundColor: '#0D121B',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(255, 255, 255, 0.12)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.md + 2,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.10)',
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headerTitle: {
    color: '#F5F7FA',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  headerSub: {
    color: 'rgba(245, 247, 250, 0.62)',
    fontSize: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  clearBtn: {
    minHeight: 38,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    justifyContent: 'center',
  },
  clearText: {
    color: 'rgba(245, 247, 250, 0.80)',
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
    backgroundColor: 'rgba(255, 255, 255, 0.055)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.10)',
  },
  currentBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
  },
  currentBarPaused: {
    backgroundColor: 'rgba(245, 247, 250, 0.42)',
  },
  currentMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  currentTitle: {
    color: '#F5F7FA',
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
  },
  currentStateText: {
    color: 'rgba(245, 247, 250, 0.64)',
    fontSize: 11.5,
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
  draggingRow: {
    zIndex: 20,
    elevation: 8,
    backgroundColor: '#192231',
    borderRadius: radius.sm,
  },
  dropTarget: {
    borderTopWidth: 2,
  },
  dragHandle: {
    width: touchTarget.minimum,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMain: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowMainIndented: {
    paddingLeft: spacing.md,
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  rowThumb: {
    width: 72,
    height: 40,
    flexShrink: 0,
  },
  rowMeta: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    paddingRight: spacing.xs,
    gap: 2,
  },
  rowTitle: {
    color: '#F5F7FA',
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  rowSub: {
    color: 'rgba(245, 247, 250, 0.56)',
    fontSize: 11.5,
  },
  removeBtn: {
    width: touchTarget.minimum,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.xs,
  },
  emptyTitle: {
    color: '#F5F7FA',
  },
  emptySub: {
    color: 'rgba(245, 247, 250, 0.60)',
    textAlign: 'center',
    maxWidth: 250,
  },
  pressed: {
    opacity: 0.72,
  },
});
