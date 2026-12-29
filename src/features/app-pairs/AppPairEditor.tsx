import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { AppIcon } from '../dock/AppIcon';
import {
  appKey,
  identity,
  type AppIdentity,
  type InstalledApp,
} from '../dock/model';
import { MusicIcon } from '../music/components/MusicIcon';
import { PairTargetBadge } from './AppPairVisuals';
import {
  MAX_PAIR_NAME_LENGTH,
  defaultPairName,
  eligiblePairApps,
  hasRestrictedApps,
  isSamePairTarget,
  resolvePairTarget,
  validatePairEditorDraft,
  type ResolvedPairTarget,
} from './helpers';
import type { AppPair, AppPairDraft } from './model';

export type PickingSide = 'left' | 'right' | null;

type Props = {
  editingPair?: AppPair;
  apps: InstalledApp[];
  appsLoaded: boolean;
  appsError?: string;
  saveError?: string;
  saving: boolean;
  pickingSide: PickingSide;
  onPickingSideChange: (side: PickingSide) => void;
  pickerMaxHeight: number;
  onRetryApps: () => void;
  onCancel: () => void;
  onSave: (draft: AppPairDraft) => Promise<void>;
};

export function AppPairEditor({
  editingPair,
  apps,
  appsLoaded,
  appsError,
  saveError,
  saving,
  pickingSide,
  onPickingSideChange,
  pickerMaxHeight,
  onRetryApps,
  onCancel,
  onSave,
}: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';

  const [first, setFirst] = useState<AppIdentity | undefined>(() =>
    editingPair ? identity(editingPair.first) : undefined,
  );
  const [second, setSecond] = useState<AppIdentity | undefined>(() =>
    editingPair ? identity(editingPair.second) : undefined,
  );
  const [customName, setCustomName] = useState<string>(
    () => editingPair?.name ?? '',
  );
  const [query, setQuery] = useState('');

  const resolvedFirst = useMemo(
    () => (first ? resolvePairTarget(first, apps, appsLoaded) : undefined),
    [apps, appsLoaded, first],
  );
  const resolvedSecond = useMemo(
    () => (second ? resolvePairTarget(second, apps, appsLoaded) : undefined),
    [apps, appsLoaded, second],
  );

  const eligible = useMemo(() => eligiblePairApps(apps), [apps]);
  const restrictedExcluded = useMemo(() => hasRestrictedApps(apps), [apps]);
  const filteredApps = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return eligible;
    return eligible.filter(app => app.label.toLocaleLowerCase().includes(term));
  }, [eligible, query]);

  const autoDefaultName =
    resolvedFirst && resolvedSecond
      ? defaultPairName(resolvedFirst.label, resolvedSecond.label)
      : '';

  const validation = useMemo(
    () => validatePairEditorDraft(resolvedFirst, resolvedSecond, customName),
    [customName, resolvedFirst, resolvedSecond],
  );

  const hasTargetIssue =
    resolvedFirst?.status === 'unavailable' ||
    resolvedFirst?.status === 'restricted' ||
    resolvedSecond?.status === 'unavailable' ||
    resolvedSecond?.status === 'restricted';

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(16, 24, 36, 0.10)';
  const subtleBg = dark
    ? 'rgba(255, 255, 255, 0.055)'
    : 'rgba(16, 24, 36, 0.045)';
  const pressedBg = dark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(16, 24, 36, 0.08)';
  const accentSoftBg = dark
    ? 'rgba(142, 197, 255, 0.13)'
    : 'rgba(24, 92, 169, 0.10)';
  const warningColor = dark ? '#F5B971' : '#B25E09';
  const warningBg = dark
    ? 'rgba(245, 185, 113, 0.12)'
    : 'rgba(178, 94, 9, 0.08)';
  const warningBorder = dark
    ? 'rgba(245, 185, 113, 0.34)'
    : 'rgba(178, 94, 9, 0.28)';
  const dangerColor = dark ? '#F27C85' : '#C2273C';
  const dangerBg = dark
    ? 'rgba(224, 90, 102, 0.16)'
    : 'rgba(194, 39, 60, 0.10)';

  function maybeSyncDefaultName(
    prevFirst: ResolvedPairTarget | undefined,
    prevSecond: ResolvedPairTarget | undefined,
    nextFirstLabel: string | undefined,
    nextSecondLabel: string | undefined,
  ) {
    const trimmed = customName.trim();
    if (!trimmed) return;
    if (
      prevFirst &&
      prevSecond &&
      trimmed === defaultPairName(prevFirst.label, prevSecond.label) &&
      nextFirstLabel &&
      nextSecondLabel
    ) {
      setCustomName(defaultPairName(nextFirstLabel, nextSecondLabel));
    }
  }

  function handleSelectApp(app: InstalledApp) {
    if (!pickingSide) return;
    const chosen = identity(app);
    const other = pickingSide === 'left' ? second : first;
    if (other && isSamePairTarget(chosen, other)) return;

    if (pickingSide === 'left') {
      maybeSyncDefaultName(
        resolvedFirst,
        resolvedSecond,
        app.label,
        resolvedSecond?.label,
      );
      setFirst(chosen);
    } else {
      maybeSyncDefaultName(
        resolvedFirst,
        resolvedSecond,
        resolvedFirst?.label,
        app.label,
      );
      setSecond(chosen);
    }

    Keyboard.dismiss();
    setQuery('');
    onPickingSideChange(null);
  }

  function handleSwap() {
    if (!first && !second) return;
    maybeSyncDefaultName(
      resolvedFirst,
      resolvedSecond,
      resolvedSecond?.label,
      resolvedFirst?.label,
    );
    const nextFirst = second;
    const nextSecond = first;
    setFirst(nextFirst);
    setSecond(nextSecond);
  }

  async function handleSave() {
    if (!validation.valid || !first || !second || saving) return;
    Keyboard.dismiss();
    await onSave({
      name: validation.resolvedName,
      first: identity(first),
      second: identity(second),
    });
  }

  if (pickingSide !== null) {
    const isLeft = pickingSide === 'left';
    const oppositeLabel = isLeft ? 'Right' : 'Left';

    return (
      <View testID="app-pair-picker" style={styles.pickerContainer}>
        <View style={[styles.header, { borderBottomColor: hairline }]}>
          <Pressable
            testID="app-pair-picker-back"
            accessibilityRole="button"
            accessibilityLabel="Back to form"
            onPress={() => {
              Keyboard.dismiss();
              setQuery('');
              onPickingSideChange(null);
            }}
            style={({ pressed }) => [
              styles.iconButton,
              { backgroundColor: subtleBg },
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon name="back" size={20} color={colors.textPrimary} />
          </Pressable>
          <AppText variant="heading" style={styles.headerTitle}>
            {isLeft ? 'Select Left Application' : 'Select Right Application'}
          </AppText>
        </View>

        <View style={styles.pickerSearchWrap}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: subtleBg, borderColor: hairline },
            ]}
          >
            <MusicIcon name="search" size={16} color={colors.textMuted} />
            <TextInput
              testID="app-pair-picker-search"
              accessibilityLabel="Search applications"
              value={query}
              onChangeText={setQuery}
              placeholder="Search apps"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={Keyboard.dismiss}
              style={[styles.searchInput, { color: colors.textPrimary }]}
            />
            {query !== '' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setQuery('')}
                style={styles.clearSearchBtn}
              >
                <MusicIcon
                  name="close"
                  size={14}
                  color={colors.textSecondary}
                />
              </Pressable>
            )}
          </View>
        </View>

        {appsError ? (
          <View style={styles.pickerCentered}>
            <AppText variant="label">Unable to load installed apps</AppText>
            <AppText variant="caption" muted style={styles.centeredText}>
              {appsError}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading apps"
              onPress={onRetryApps}
              style={({ pressed }) => [
                styles.secondaryButton,
                { backgroundColor: subtleBg, borderColor: hairline },
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="label" style={{ color: colors.accent }}>
                Retry
              </AppText>
            </Pressable>
          </View>
        ) : !appsLoaded ? (
          <View style={styles.pickerCentered}>
            <ActivityIndicator size="small" color={colors.accent} />
            <AppText variant="caption" muted>
              Loading installed apps…
            </AppText>
          </View>
        ) : eligible.length < 2 ? (
          <View style={styles.pickerCentered}>
            <AppText variant="label">Not enough eligible apps</AppText>
            <AppText variant="caption" muted style={styles.centeredText}>
              Install at least two eligible applications to create an App Pair.
            </AppText>
          </View>
        ) : (
          <FlatList
            data={filteredApps}
            keyExtractor={appKey}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{ maxHeight: pickerMaxHeight }}
            contentContainerStyle={styles.pickerList}
            ListEmptyComponent={
              <View style={styles.pickerCentered}>
                <AppText variant="label">No matching apps</AppText>
                <AppText variant="caption" muted>
                  Try another search term.
                </AppText>
              </View>
            }
            ListFooterComponent={
              restrictedExcluded ? (
                <AppText variant="caption" muted style={styles.pickerFootnote}>
                  Video applications are excluded from App Pairs.
                </AppText>
              ) : undefined
            }
            renderItem={({ item }) => {
              const itemId = identity(item);
              const selectedInLeft = first
                ? isSamePairTarget(itemId, first)
                : false;
              const selectedInRight = second
                ? isSamePairTarget(itemId, second)
                : false;
              const selectedInCurrent = isLeft
                ? selectedInLeft
                : selectedInRight;
              const selectedInOther = isLeft ? selectedInRight : selectedInLeft;

              return (
                <Pressable
                  testID={`app-pair-picker-item-${appKey(item)}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${item.label}`}
                  accessibilityState={{
                    selected: selectedInCurrent,
                    disabled: selectedInOther,
                  }}
                  disabled={selectedInOther}
                  onPress={() => handleSelectApp(item)}
                  style={({ pressed }) => [
                    styles.pickerRow,
                    {
                      backgroundColor: selectedInCurrent
                        ? accentSoftBg
                        : pressed
                        ? pressedBg
                        : 'transparent',
                      borderColor: selectedInCurrent
                        ? colors.accent
                        : 'transparent',
                      opacity: selectedInOther ? 0.42 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.pickerIconWrap,
                      {
                        backgroundColor: subtleBg,
                        borderColor: hairline,
                      },
                    ]}
                  >
                    <AppIcon app={item} size={32} />
                  </View>
                  <AppText
                    numberOfLines={1}
                    style={[
                      styles.pickerRowTitle,
                      selectedInCurrent && { color: colors.accent },
                    ]}
                  >
                    {item.label}
                  </AppText>
                  {selectedInCurrent && (
                    <View
                      style={[
                        styles.statePill,
                        { backgroundColor: colors.accent },
                      ]}
                    >
                      <AppText
                        variant="caption"
                        style={[
                          styles.statePillText,
                          { color: colors.accentContrast },
                        ]}
                      >
                        Selected
                      </AppText>
                    </View>
                  )}
                  {selectedInOther && (
                    <View
                      style={[
                        styles.statePill,
                        styles.statePillOutlined,
                        {
                          backgroundColor: subtleBg,
                          borderColor: hairline,
                        },
                      ]}
                    >
                      <AppText variant="caption" muted>
                        {oppositeLabel}
                      </AppText>
                    </View>
                  )}
                </Pressable>
              );
            }}
          />
        )}
      </View>
    );
  }

  const renderSelector = (
    side: 'left' | 'right',
    resolved: ResolvedPairTarget | undefined,
  ) => {
    const title = side === 'left' ? 'Left Application' : 'Right Application';
    const isIssue =
      resolved?.status === 'unavailable' || resolved?.status === 'restricted';

    return (
      <Pressable
        testID={`app-pair-slot-${side}`}
        accessibilityRole="button"
        accessibilityLabel={
          resolved ? `${title}: ${resolved.label}` : `Select ${title}`
        }
        onPress={() => {
          Keyboard.dismiss();
          setQuery('');
          onPickingSideChange(side);
        }}
        style={({ pressed }) => [
          styles.selectorCard,
          {
            backgroundColor: pressed ? pressedBg : subtleBg,
            borderColor: isIssue ? warningColor : hairline,
          },
        ]}
      >
        <AppText variant="caption" muted style={styles.selectorLabel}>
          {title}
        </AppText>
        <PairTargetBadge target={resolved} size={40} />
        <AppText
          variant="label"
          numberOfLines={1}
          style={[
            styles.selectorName,
            !resolved && { color: colors.textMuted },
          ]}
        >
          {resolved ? resolved.label : 'Select app'}
        </AppText>
        {isIssue && (
          <AppText
            variant="caption"
            numberOfLines={1}
            style={{ color: warningColor }}
          >
            {resolved?.status === 'unavailable' ? 'Unavailable' : 'Restricted'}
          </AppText>
        )}
      </Pressable>
    );
  };

  return (
    <View testID="app-pair-editor" style={styles.formContainer}>
      <View style={[styles.header, { borderBottomColor: hairline }]}>
        <Pressable
          testID="app-pair-editor-back"
          accessibilityRole="button"
          accessibilityLabel="Back to App Pairs"
          onPress={() => {
            Keyboard.dismiss();
            onCancel();
          }}
          style={({ pressed }) => [
            styles.iconButton,
            { backgroundColor: subtleBg },
            pressed && styles.pressed,
          ]}
        >
          <MusicIcon name="back" size={20} color={colors.textPrimary} />
        </Pressable>
        <AppText variant="heading" style={styles.headerTitle}>
          {editingPair ? 'Edit App Pair' : 'Create App Pair'}
        </AppText>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.formBody}
      >
        <View style={styles.fieldGroup}>
          <AppText variant="label">Pair Name (optional)</AppText>
          <View
            style={[
              styles.nameInputWrap,
              { backgroundColor: subtleBg, borderColor: hairline },
            ]}
          >
            <TextInput
              testID="app-pair-name-input"
              accessibilityLabel="Pair Name"
              value={customName}
              onChangeText={setCustomName}
              maxLength={MAX_PAIR_NAME_LENGTH}
              placeholder={autoDefaultName || 'Optional custom name'}
              placeholderTextColor={colors.textMuted}
              returnKeyType="done"
              onSubmitEditing={Keyboard.dismiss}
              style={[styles.nameInput, { color: colors.textPrimary }]}
            />
            {customName.length > 0 && (
              <Pressable
                testID="app-pair-name-clear"
                accessibilityRole="button"
                accessibilityLabel="Clear pair name"
                onPress={() => setCustomName('')}
                style={({ pressed }) => [
                  styles.clearIconBtn,
                  pressed && styles.pressed,
                ]}
              >
                <MusicIcon
                  name="close"
                  size={16}
                  color={colors.textSecondary}
                />
              </Pressable>
            )}
          </View>
        </View>

        <View style={styles.selectorsRow}>
          {renderSelector('left', resolvedFirst)}
          <Pressable
            testID="app-pair-swap-button"
            accessibilityRole="button"
            accessibilityLabel="Swap applications"
            accessibilityState={{ disabled: !first && !second }}
            disabled={!first && !second}
            onPress={handleSwap}
            style={({ pressed }) => [
              styles.swapButton,
              {
                backgroundColor: subtleBg,
                borderColor: hairline,
                opacity: !first && !second ? 0.36 : pressed ? 0.72 : 1,
              },
            ]}
          >
            <AppText style={[styles.swapArrows, { color: colors.accent }]}>
              ⇄
            </AppText>
          </Pressable>
          {renderSelector('right', resolvedSecond)}
        </View>

        {saveError && (
          <View
            testID="app-pair-save-error"
            accessibilityRole="alert"
            style={[
              styles.inlineAlert,
              { backgroundColor: dangerBg, borderColor: dangerColor },
            ]}
          >
            <AppText variant="caption" style={{ color: dangerColor }}>
              {saveError}
            </AppText>
          </View>
        )}

        {!saveError && hasTargetIssue && (
          <View
            testID="app-pair-repair-hint"
            style={[
              styles.inlineAlert,
              { backgroundColor: warningBg, borderColor: warningBorder },
            ]}
          >
            <AppText variant="caption" style={{ color: warningColor }}>
              Replace the unavailable application to save.
            </AppText>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: hairline }]}>
        <Pressable
          testID="app-pair-cancel-button"
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          disabled={saving}
          onPress={() => {
            Keyboard.dismiss();
            onCancel();
          }}
          style={({ pressed }) => [
            styles.secondaryButton,
            { backgroundColor: subtleBg, borderColor: hairline },
            (pressed || saving) && styles.pressed,
          ]}
        >
          <AppText variant="label">Cancel</AppText>
        </Pressable>
        <Pressable
          testID="app-pair-save-button"
          accessibilityRole="button"
          accessibilityLabel="Save"
          accessibilityState={{ disabled: !validation.valid || saving }}
          disabled={!validation.valid || saving}
          onPress={handleSave}
          style={({ pressed }) => [
            styles.primaryButton,
            {
              backgroundColor: validation.valid ? colors.accent : subtleBg,
              opacity: !validation.valid || saving ? 0.42 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <AppText
            variant="label"
            style={{
              color: validation.valid
                ? colors.accentContrast
                : colors.textSecondary,
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  formContainer: {
    flexShrink: 1,
  },
  pickerContainer: {
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm + 2,
  },
  headerTitle: {
    fontSize: 20,
    lineHeight: 26,
    flexShrink: 1,
  },
  iconButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formBody: {
    padding: spacing.md + 4,
    gap: spacing.md + 2,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  nameInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget.minimum,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
  },
  nameInput: {
    flex: 1,
    minHeight: touchTarget.minimum,
    fontSize: 15,
  },
  clearIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  selectorCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 136,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  selectorLabel: {
    fontWeight: '600',
  },
  selectorName: {
    textAlign: 'center',
    maxWidth: '100%',
  },
  swapButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  swapArrows: {
    fontSize: 19,
    lineHeight: 22,
    fontWeight: '600',
  },
  inlineAlert: {
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.sm + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  secondaryButton: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerSearchWrap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xs + 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontSize: 15,
  },
  clearSearchBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerList: {
    paddingHorizontal: spacing.sm + 2,
    paddingBottom: spacing.md,
    gap: 2,
  },
  pickerRow: {
    minHeight: 56,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm + 4,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  pickerIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerRowTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  statePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  statePillOutlined: {
    borderWidth: 1,
  },
  statePillText: {
    fontWeight: '700',
  },
  pickerCentered: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  centeredText: {
    textAlign: 'center',
    maxWidth: 320,
  },
  pickerFootnote: {
    textAlign: 'center',
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xs,
  },
  pressed: {
    opacity: 0.72,
  },
});
