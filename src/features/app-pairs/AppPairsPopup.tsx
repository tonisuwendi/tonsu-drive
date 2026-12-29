import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import type { AppIdentity, InstalledApp } from '../dock/model';
import { MusicIcon } from '../music/components/MusicIcon';
import { AppPairEditor, type PickingSide } from './AppPairEditor';
import { PairedIconsBadge, SplitPaneIcon } from './AppPairVisuals';
import { resolvePairTarget } from './helpers';
import {
  MAX_APP_PAIRS,
  type AppPair,
  type AppPairDraft,
  type AppPairLaunchResult,
} from './model';
import { useAppPairs, type AppPairStore } from './useAppPairs';

type EditorState = { mode: 'create' } | { mode: 'edit'; pair: AppPair };

type Props = {
  visible: boolean;
  onClose: () => void;
  initialApps?: InstalledApp[];
  store?: AppPairStore;
  discover?: () => Promise<InstalledApp[]>;
  launch?: (
    first: AppIdentity,
    second: AppIdentity,
  ) => Promise<AppPairLaunchResult>;
  launchCooldownMs?: number;
};

export function AppPairsPopup({
  visible,
  onClose,
  initialApps,
  store,
  discover,
  launch,
  launchCooldownMs,
}: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const horizontalPadding =
    Math.max(insets.left, 16) + Math.max(insets.right, 16);
  const verticalPadding =
    Math.max(insets.top, 16) + Math.max(insets.bottom, 16);
  const availableWidth = Math.max(280, width - horizontalPadding);
  const availableHeight = Math.max(300, height - verticalPadding);

  // Target ~40-45% of landscape width on 1280x720, adapting cleanly to smaller viewports.
  const sheetWidth =
    width >= 960
      ? Math.min(560, Math.max(480, Math.round(availableWidth * 0.43)))
      : Math.min(540, availableWidth);
  const maxSheetHeight = Math.min(620, availableHeight);
  const pickerMaxHeight = Math.max(200, maxSheetHeight - 156);

  const controller = useAppPairs({
    visible,
    store,
    discover,
    launch,
    initialApps,
    launchCooldownMs,
  });

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [pickingSide, setPickingSide] = useState<PickingSide>(null);
  const [expandedPairId, setExpandedPairId] = useState<string | null>(null);
  const [deletingPair, setDeletingPair] = useState<AppPair | null>(null);

  useEffect(() => {
    if (!visible) {
      setEditor(null);
      setPickingSide(null);
      setExpandedPairId(null);
      setDeletingPair(null);
    }
  }, [visible]);

  const handleBack = useCallback(() => {
    if (deletingPair) {
      setDeletingPair(null);
      return true;
    }
    if (pickingSide !== null) {
      Keyboard.dismiss();
      setPickingSide(null);
      return true;
    }
    if (editor) {
      Keyboard.dismiss();
      controller.dismissNotice();
      setEditor(null);
      return true;
    }
    if (expandedPairId) {
      setExpandedPairId(null);
      return true;
    }
    Keyboard.dismiss();
    onClose();
    return true;
  }, [controller, deletingPair, editor, expandedPairId, onClose, pickingSide]);

  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleBack,
    );
    return () => subscription.remove();
  }, [handleBack, visible]);

  if (!visible) return null;

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(16, 24, 36, 0.10)';
  const subtleBg = dark
    ? 'rgba(255, 255, 255, 0.055)'
    : 'rgba(16, 24, 36, 0.045)';
  const cardBg = dark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(16, 24, 36, 0.03)';
  const cardPressedBg = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.07)';
  const scrimBg = dark ? 'rgba(4, 9, 18, 0.68)' : 'rgba(15, 24, 38, 0.42)';
  const warningColor = dark ? '#F5B971' : '#B25E09';
  const warningBg = dark
    ? 'rgba(245, 185, 113, 0.12)'
    : 'rgba(178, 94, 9, 0.09)';
  const dangerColor = dark ? '#F27C85' : '#C2273C';
  const dangerBg = dark
    ? 'rgba(224, 90, 102, 0.16)'
    : 'rgba(194, 39, 60, 0.10)';
  const infoBg = dark ? 'rgba(142, 197, 255, 0.12)' : 'rgba(24, 92, 169, 0.09)';

  const openEditById = (id: string) => {
    const target = controller.pairs.find(pair => pair.id === id);
    if (!target) return;
    controller.dismissNotice();
    setExpandedPairId(null);
    setDeletingPair(null);
    setPickingSide(null);
    setEditor({ mode: 'edit', pair: target });
  };

  const openCreate = () => {
    if (
      controller.atPairLimit ||
      controller.storageError ||
      controller.loading
    ) {
      return;
    }
    controller.dismissNotice();
    setExpandedPairId(null);
    setDeletingPair(null);
    setPickingSide(null);
    setEditor({ mode: 'create' });
  };

  const handleSaveDraft = async (draft: AppPairDraft) => {
    if (!editor) return;
    const saved =
      editor.mode === 'create'
        ? await controller.createPair(draft)
        : await controller.updatePair(editor.pair.id, draft);
    if (saved) {
      setPickingSide(null);
      setEditor(null);
      setExpandedPairId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPair) return;
    const targetId = deletingPair.id;
    const deleted = await controller.deletePair(targetId);
    if (deleted) {
      setDeletingPair(null);
      if (expandedPairId === targetId) setExpandedPairId(null);
    }
  };

  const showCreateButton = !controller.storageError && !controller.loading;
  const createDisabled = controller.atPairLimit;
  const noticeTone = controller.notice?.tone;
  const noticeColor =
    noticeTone === 'error'
      ? dangerColor
      : noticeTone === 'warning'
      ? warningColor
      : colors.accent;
  const noticeSurface =
    noticeTone === 'error'
      ? dangerBg
      : noticeTone === 'warning'
      ? warningBg
      : infoBg;

  const subtitle = controller.storageError
    ? 'Storage unavailable'
    : controller.loading && !controller.pairsLoaded
    ? 'Loading…'
    : controller.atPairLimit
    ? `${controller.pairs.length} of ${MAX_APP_PAIRS} saved pairs · Limit reached`
    : `${controller.pairs.length} of ${MAX_APP_PAIRS} saved pairs`;

  return (
    <View
      testID="app-pairs-popup"
      accessibilityViewIsModal
      style={[
        styles.root,
        {
          backgroundColor: scrimBg,
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: Math.max(insets.bottom, 16),
          paddingLeft: Math.max(insets.left, 16),
          paddingRight: Math.max(insets.right, 16),
        },
      ]}
    >
      <Pressable
        testID="app-pairs-backdrop"
        accessibilityRole="button"
        accessibilityLabel="Dismiss App Pairs"
        onPress={handleBack}
        style={StyleSheet.absoluteFill}
      />

      <View
        style={[
          styles.sheet,
          {
            width: sheetWidth,
            maxHeight: maxSheetHeight,
            backgroundColor: colors.surface,
            borderColor: colors.glassBorder,
          },
        ]}
      >
        {editor ? (
          <AppPairEditor
            editingPair={editor.mode === 'edit' ? editor.pair : undefined}
            apps={controller.apps}
            appsLoaded={controller.appsLoaded}
            appsError={controller.appsError}
            saveError={
              controller.notice?.tone === 'error'
                ? controller.notice.message
                : undefined
            }
            saving={controller.saving}
            pickingSide={pickingSide}
            onPickingSideChange={setPickingSide}
            pickerMaxHeight={pickerMaxHeight}
            onRetryApps={controller.refreshApps}
            onCancel={() => {
              controller.dismissNotice();
              setPickingSide(null);
              setEditor(null);
            }}
            onSave={handleSaveDraft}
          />
        ) : (
          <>
            <View style={[styles.header, { borderBottomColor: hairline }]}>
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.headerEmblem,
                    {
                      backgroundColor: infoBg,
                      borderColor: colors.glassBorderActive,
                    },
                  ]}
                >
                  <SplitPaneIcon size={18} color={colors.accent} />
                </View>
                <View style={styles.headerMeta}>
                  <AppText variant="heading" style={styles.headerTitle}>
                    App Pairs
                  </AppText>
                  <AppText
                    testID="app-pairs-count"
                    variant="caption"
                    muted
                    numberOfLines={1}
                  >
                    {subtitle}
                  </AppText>
                </View>
              </View>

              <View style={styles.headerRight}>
                {showCreateButton && (
                  <Pressable
                    testID="app-pairs-create-button"
                    accessibilityRole="button"
                    accessibilityLabel="Create App Pair"
                    accessibilityState={{ disabled: createDisabled }}
                    disabled={createDisabled}
                    onPress={openCreate}
                    style={({ pressed }) => [
                      styles.createButton,
                      {
                        backgroundColor: createDisabled
                          ? subtleBg
                          : colors.accent,
                        opacity: createDisabled ? 0.42 : pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <MusicIcon
                      name="plus"
                      size={16}
                      color={
                        createDisabled
                          ? colors.textSecondary
                          : colors.accentContrast
                      }
                    />
                    <AppText
                      variant="label"
                      style={{
                        color: createDisabled
                          ? colors.textSecondary
                          : colors.accentContrast,
                      }}
                    >
                      New
                    </AppText>
                  </Pressable>
                )}
                <Pressable
                  testID="app-pairs-close-button"
                  accessibilityRole="button"
                  accessibilityLabel="Close App Pairs"
                  onPress={onClose}
                  style={({ pressed }) => [
                    styles.closeButton,
                    { backgroundColor: subtleBg },
                    pressed && styles.pressed,
                  ]}
                >
                  <MusicIcon
                    name="close"
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>

            {controller.notice && (
              <View
                testID="app-pairs-notice"
                accessibilityRole="alert"
                style={[
                  styles.noticeBar,
                  {
                    backgroundColor: noticeSurface,
                    borderBottomColor: hairline,
                  },
                ]}
              >
                <AppText style={[styles.noticeText, { color: noticeColor }]}>
                  {controller.notice.message}
                </AppText>
                <View style={styles.noticeActions}>
                  {controller.notice.repairPairId && (
                    <Pressable
                      testID="app-pairs-notice-repair"
                      accessibilityRole="button"
                      accessibilityLabel="Repair pair"
                      onPress={() =>
                        openEditById(controller.notice!.repairPairId!)
                      }
                      style={({ pressed }) => [
                        styles.inlinePillButton,
                        {
                          backgroundColor: colors.surface,
                          borderColor: noticeColor,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText variant="caption" style={{ color: noticeColor }}>
                        Repair
                      </AppText>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss message"
                    onPress={controller.dismissNotice}
                    style={({ pressed }) => [
                      styles.noticeDismiss,
                      pressed && styles.pressed,
                    ]}
                  >
                    <MusicIcon name="close" size={16} color={noticeColor} />
                  </Pressable>
                </View>
              </View>
            )}

            {controller.appsError && !controller.storageError && (
              <View
                testID="app-pairs-apps-error"
                style={[
                  styles.noticeBar,
                  {
                    backgroundColor: warningBg,
                    borderBottomColor: hairline,
                  },
                ]}
              >
                <AppText style={[styles.noticeText, { color: warningColor }]}>
                  {controller.appsError}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading apps"
                  onPress={controller.refreshApps}
                  style={({ pressed }) => [
                    styles.inlinePillButton,
                    {
                      backgroundColor: colors.surface,
                      borderColor: warningColor,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText variant="caption" style={{ color: warningColor }}>
                    Retry
                  </AppText>
                </Pressable>
              </View>
            )}

            {deletingPair && (
              <View
                testID="app-pair-delete-confirm"
                style={[
                  styles.deleteConfirmBar,
                  {
                    backgroundColor: dangerBg,
                    borderBottomColor: hairline,
                  },
                ]}
              >
                <View style={styles.deleteConfirmMeta}>
                  <AppText variant="label" style={{ color: dangerColor }}>
                    {`Delete "${deletingPair.name}"?`}
                  </AppText>
                  <AppText variant="caption" muted>
                    This removes the saved App Pair.
                  </AppText>
                </View>
                <View style={styles.deleteConfirmActions}>
                  <Pressable
                    testID="app-pair-delete-cancel"
                    accessibilityRole="button"
                    accessibilityLabel="Cancel delete"
                    disabled={controller.saving}
                    onPress={() => setDeletingPair(null)}
                    style={({ pressed }) => [
                      styles.confirmBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: hairline,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppText variant="label">Cancel</AppText>
                  </Pressable>
                  <Pressable
                    testID="app-pair-delete-confirm-button"
                    accessibilityRole="button"
                    accessibilityLabel={`Confirm delete ${deletingPair.name}`}
                    disabled={controller.saving}
                    onPress={handleConfirmDelete}
                    style={({ pressed }) => [
                      styles.confirmBtn,
                      {
                        backgroundColor: dangerColor,
                        borderColor: dangerColor,
                      },
                      (pressed || controller.saving) && styles.pressed,
                    ]}
                  >
                    <AppText variant="label" style={styles.destructiveText}>
                      {controller.saving ? 'Deleting…' : 'Delete'}
                    </AppText>
                  </Pressable>
                </View>
              </View>
            )}

            {controller.loading &&
            !controller.pairsLoaded &&
            !controller.storageError ? (
              <View testID="app-pairs-loading" style={styles.centeredState}>
                <ActivityIndicator size="small" color={colors.accent} />
                <AppText variant="label">Loading App Pairs…</AppText>
              </View>
            ) : controller.storageError ? (
              <View
                testID="app-pairs-storage-error"
                style={styles.centeredState}
              >
                <View
                  style={[
                    styles.stateEmblem,
                    { backgroundColor: dangerBg, borderColor: dangerColor },
                  ]}
                >
                  <SplitPaneIcon size={24} color={dangerColor} />
                </View>
                <AppText variant="label" style={styles.stateTitle}>
                  Unable to read saved App Pairs
                </AppText>
                <AppText variant="caption" muted style={styles.stateBody}>
                  Existing data could not be loaded and has been left untouched.
                </AppText>
                <Pressable
                  testID="app-pairs-storage-retry"
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading App Pairs"
                  onPress={controller.refresh}
                  style={({ pressed }) => [
                    styles.retryButton,
                    { backgroundColor: colors.accent },
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText
                    variant="label"
                    style={{ color: colors.accentContrast }}
                  >
                    Retry
                  </AppText>
                </Pressable>
              </View>
            ) : controller.pairs.length === 0 ? (
              <View testID="app-pairs-empty" style={styles.centeredState}>
                <View
                  style={[
                    styles.stateEmblem,
                    {
                      backgroundColor: infoBg,
                      borderColor: colors.glassBorderActive,
                    },
                  ]}
                >
                  <SplitPaneIcon size={24} color={colors.accent} />
                </View>
                <AppText variant="label" style={styles.stateTitle}>
                  No App Pairs yet
                </AppText>
                <AppText variant="caption" muted style={styles.stateBody}>
                  Save two installed apps together for one-tap split-screen
                  launch.
                </AppText>
                <Pressable
                  testID="app-pairs-empty-create"
                  accessibilityRole="button"
                  accessibilityLabel="Create your first App Pair"
                  onPress={openCreate}
                  style={({ pressed }) => [
                    styles.emptyCreateButton,
                    { backgroundColor: colors.accent },
                    pressed && styles.pressed,
                  ]}
                >
                  <MusicIcon
                    name="plus"
                    size={16}
                    color={colors.accentContrast}
                  />
                  <AppText
                    variant="label"
                    style={{ color: colors.accentContrast }}
                  >
                    Create App Pair
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <ScrollView
                testID="app-pairs-list"
                style={styles.listScroll}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
              >
                {controller.pairs.map((pair, index) => {
                  const first = resolvePairTarget(
                    pair.first,
                    controller.apps,
                    controller.appsLoaded,
                  );
                  const second = resolvePairTarget(
                    pair.second,
                    controller.apps,
                    controller.appsLoaded,
                  );
                  const unavailable =
                    first.status === 'unavailable' ||
                    second.status === 'unavailable';
                  const restricted =
                    first.status === 'restricted' ||
                    second.status === 'restricted';
                  const hasIssue = unavailable || restricted;
                  const isExpanded = expandedPairId === pair.id;
                  const isLaunching = controller.launchingPairId === pair.id;
                  const canMoveUp = index > 0 && !controller.saving;
                  const canMoveDown =
                    index < controller.pairs.length - 1 && !controller.saving;

                  return (
                    <View
                      key={pair.id}
                      testID={`app-pair-card-${pair.id}`}
                      style={[
                        styles.rowCard,
                        {
                          backgroundColor: cardBg,
                          borderColor: isExpanded
                            ? colors.accent
                            : hasIssue
                            ? warningColor
                            : hairline,
                        },
                      ]}
                    >
                      <View style={styles.rowMain}>
                        <Pressable
                          testID={`app-pair-launch-${pair.id}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Launch ${pair.name}`}
                          accessibilityHint={`${first.label} and ${second.label}`}
                          accessibilityState={{
                            busy: isLaunching,
                            disabled: controller.launchingPairId !== null,
                          }}
                          onPress={() => {
                            if (isExpanded) {
                              setExpandedPairId(null);
                              return;
                            }
                            controller.requestLaunchPair(pair);
                          }}
                          onLongPress={() => {
                            setDeletingPair(null);
                            setExpandedPairId(current =>
                              current === pair.id ? null : pair.id,
                            );
                          }}
                          style={({ pressed }) => [
                            styles.rowLaunchArea,
                            pressed && { backgroundColor: cardPressedBg },
                          ]}
                        >
                          <PairedIconsBadge
                            first={first}
                            second={second}
                            iconSize={34}
                          />
                          <View style={styles.rowMeta}>
                            <AppText
                              variant="label"
                              numberOfLines={1}
                              style={styles.pairName}
                            >
                              {pair.name}
                            </AppText>
                            <AppText variant="caption" muted numberOfLines={1}>
                              {`${first.label} · ${second.label}`}
                            </AppText>
                            {isLaunching ? (
                              <AppText
                                variant="caption"
                                style={{ color: colors.accent }}
                              >
                                Requesting launch…
                              </AppText>
                            ) : hasIssue ? (
                              <AppText
                                variant="caption"
                                numberOfLines={1}
                                style={{ color: warningColor }}
                              >
                                {unavailable
                                  ? 'App unavailable · Edit to repair'
                                  : 'Restricted app · Edit to repair'}
                              </AppText>
                            ) : null}
                          </View>
                        </Pressable>

                        <Pressable
                          testID={`app-pair-menu-${pair.id}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Actions for ${pair.name}`}
                          accessibilityState={{ expanded: isExpanded }}
                          onPress={() => {
                            setDeletingPair(null);
                            setExpandedPairId(current =>
                              current === pair.id ? null : pair.id,
                            );
                          }}
                          style={({ pressed }) => [
                            styles.rowMenuButton,
                            isExpanded && { backgroundColor: infoBg },
                            pressed && styles.pressed,
                          ]}
                        >
                          <MusicIcon
                            name={isExpanded ? 'close' : 'more'}
                            size={18}
                            color={
                              isExpanded ? colors.accent : colors.textSecondary
                            }
                          />
                        </Pressable>
                      </View>

                      {isExpanded && (
                        <View
                          testID={`app-pair-actions-${pair.id}`}
                          style={[
                            styles.overflowMenu,
                            { borderTopColor: hairline },
                          ]}
                        >
                          <Pressable
                            testID={`app-pair-edit-${pair.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${pair.name}`}
                            onPress={() => openEditById(pair.id)}
                            style={({ pressed }) => [
                              styles.overflowAction,
                              { backgroundColor: infoBg },
                              pressed && styles.pressed,
                            ]}
                          >
                            <MusicIcon
                              name="edit"
                              size={15}
                              color={colors.accent}
                            />
                            <AppText
                              variant="caption"
                              style={[
                                styles.overflowActionText,
                                { color: colors.accent },
                              ]}
                            >
                              Edit
                            </AppText>
                          </Pressable>

                          <Pressable
                            testID={`app-pair-move-up-${pair.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${pair.name} up`}
                            accessibilityState={{ disabled: !canMoveUp }}
                            disabled={!canMoveUp}
                            onPress={() =>
                              controller.movePair(pair.id, index - 1)
                            }
                            style={({ pressed }) => [
                              styles.overflowAction,
                              {
                                backgroundColor: subtleBg,
                                opacity: canMoveUp
                                  ? pressed
                                    ? 0.72
                                    : 1
                                  : 0.36,
                              },
                            ]}
                          >
                            <AppText
                              variant="caption"
                              style={styles.overflowActionText}
                            >
                              ↑ Move Up
                            </AppText>
                          </Pressable>

                          <Pressable
                            testID={`app-pair-move-down-${pair.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${pair.name} down`}
                            accessibilityState={{ disabled: !canMoveDown }}
                            disabled={!canMoveDown}
                            onPress={() =>
                              controller.movePair(pair.id, index + 1)
                            }
                            style={({ pressed }) => [
                              styles.overflowAction,
                              {
                                backgroundColor: subtleBg,
                                opacity: canMoveDown
                                  ? pressed
                                    ? 0.72
                                    : 1
                                  : 0.36,
                              },
                            ]}
                          >
                            <AppText
                              variant="caption"
                              style={styles.overflowActionText}
                            >
                              ↓ Move Down
                            </AppText>
                          </Pressable>

                          <Pressable
                            testID={`app-pair-delete-${pair.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${pair.name}`}
                            onPress={() => setDeletingPair(pair)}
                            style={({ pressed }) => [
                              styles.overflowAction,
                              { backgroundColor: dangerBg },
                              pressed && styles.pressed,
                            ]}
                          >
                            <MusicIcon
                              name="trash"
                              size={15}
                              color={dangerColor}
                            />
                            <AppText
                              variant="caption"
                              style={[
                                styles.overflowActionText,
                                { color: dangerColor },
                              ]}
                            >
                              Delete
                            </AppText>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 24px 56px rgba(0, 0, 0, 0.45)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    flexShrink: 1,
  },
  headerEmblem: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    gap: 1,
    flexShrink: 1,
  },
  headerTitle: {
    fontSize: 20,
    lineHeight: 25,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 0,
  },
  createButton: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  closeButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  noticeText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  noticeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  inlinePillButton: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeDismiss: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.sm + 4,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  deleteConfirmMeta: {
    flex: 1,
    minWidth: 180,
    gap: 2,
  },
  deleteConfirmActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  confirmBtn: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destructiveText: {
    color: '#FFFFFF',
  },
  centeredState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.xs + 2,
  },
  stateEmblem: {
    width: 54,
    height: 54,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xxs,
  },
  stateTitle: {
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'center',
  },
  stateBody: {
    textAlign: 'center',
    maxWidth: 340,
  },
  emptyCreateButton: {
    marginTop: spacing.sm,
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  retryButton: {
    marginTop: spacing.sm,
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  listContent: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rowMain: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowLaunchArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
    paddingLeft: spacing.sm + 4,
    paddingRight: spacing.xs,
    minHeight: 74,
  },
  rowMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  pairName: {
    fontSize: 15.5,
    lineHeight: 20,
  },
  rowMenuButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    marginRight: spacing.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overflowMenu: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  overflowAction: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  overflowActionText: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});
