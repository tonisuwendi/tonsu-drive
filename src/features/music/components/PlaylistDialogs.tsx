import { SystemBarsModal } from '../../../components/ui/SystemBarsModal';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import {
  MAX_PLAYLIST_NAME_LENGTH,
  normalizePlaylistName,
  trackIdentityKey,
} from '../collectionsModel';
import { useMusicCollectionsContext, useMusicFeedback } from '../MusicContext';
import { useMusicLayout } from '../musicLayout';
import { MusicIcon } from './MusicIcon';

type NameDialogProps = {
  visible: boolean;
  title: string;
  initialName?: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: (name: string) => void;
};

export function PlaylistNameDialog({
  visible,
  title,
  initialName = '',
  confirmLabel,
  onCancel,
  onConfirm,
}: NameDialogProps) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();
  const [name, setName] = useState(initialName);

  useEffect(() => {
    if (visible) setName(initialName);
  }, [initialName, visible]);

  if (!visible) return null;

  const valid = normalizePlaylistName(name) !== null;
  const hairline = dark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(16, 24, 36, 0.10)';
  const inputBg = dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(16, 24, 36, 0.05)';

  const submit = () => {
    const clean = normalizePlaylistName(name);
    if (!clean) return;
    onConfirm(clean);
  };

  return (
    <SystemBarsModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.backdrop, layout.isNarrow && styles.backdropNarrow]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel dialog"
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
        />
        <View
          testID="playlist-name-dialog"
          style={[
            styles.dialog,
            layout.isNarrow && styles.dialogNarrow,
            { backgroundColor: colors.surface, borderColor: hairline },
          ]}
        >
          <AppText variant="heading" style={styles.dialogTitle}>
            {title}
          </AppText>
          <TextInput
            testID="playlist-name-input"
            accessibilityLabel="Playlist name"
            autoFocus
            value={name}
            onChangeText={setName}
            maxLength={MAX_PLAYLIST_NAME_LENGTH}
            placeholder="Playlist name"
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            onSubmitEditing={submit}
            style={[
              styles.input,
              {
                backgroundColor: inputBg,
                borderColor: hairline,
                color: colors.textPrimary,
              },
            ]}
          />
          <View style={styles.dialogActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={onCancel}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: inputBg },
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="label">Cancel</AppText>
            </Pressable>
            <Pressable
              testID="playlist-name-confirm"
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              accessibilityState={{ disabled: !valid }}
              disabled={!valid}
              onPress={submit}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: valid ? colors.accent : inputBg,
                },
                (!valid || pressed) && { opacity: !valid ? 0.42 : 0.78 },
              ]}
            >
              <AppText
                variant="label"
                style={{
                  color: valid ? colors.accentContrast : colors.textSecondary,
                }}
              >
                {confirmLabel}
              </AppText>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SystemBarsModal>
  );
}

type ConfirmDialogProps = {
  visible: boolean;
  testID?: string;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmActionDialog({
  visible,
  testID = 'confirm-action-dialog',
  title,
  message,
  confirmLabel,
  destructive = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();

  if (!visible) return null;

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.12)'
    : 'rgba(16, 24, 36, 0.10)';
  const subtleBg = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.06)';
  const confirmBg = destructive
    ? dark
      ? '#E05A66'
      : '#C2273C'
    : colors.accent;
  const confirmText = destructive ? '#FFFFFF' : colors.accentContrast;

  return (
    <SystemBarsModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onCancel}
    >
      <View style={[styles.backdrop, layout.isNarrow && styles.backdropNarrow]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
        />
        <View
          testID={testID}
          style={[
            styles.dialog,
            layout.isNarrow && styles.dialogNarrow,
            { backgroundColor: colors.surface, borderColor: hairline },
          ]}
        >
          <AppText variant="heading" style={styles.dialogTitle}>
            {title}
          </AppText>
          <AppText muted style={styles.confirmMessage}>
            {message}
          </AppText>
          <View style={styles.dialogActions}>
            <Pressable
              testID={`${testID}-cancel`}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={onCancel}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: subtleBg },
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="label">Cancel</AppText>
            </Pressable>
            <Pressable
              testID={`${testID}-confirm`}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: confirmBg },
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="label" style={{ color: confirmText }}>
                {confirmLabel}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </SystemBarsModal>
  );
}

export function AddToPlaylistModal() {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();
  const collections = useMusicCollectionsContext();
  const feedback = useMusicFeedback();
  const [creating, setCreating] = useState(false);

  const track = feedback.playlistPickerTrack;
  if (!track) return null;

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.11)'
    : 'rgba(16, 24, 36, 0.09)';
  const rowPressedBg = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.05)';
  const trackKey = trackIdentityKey(track.mediaId, track.sourceId);

  if (creating) {
    return (
      <PlaylistNameDialog
        visible
        title="New Playlist"
        confirmLabel="Create & Add"
        onCancel={() => setCreating(false)}
        onConfirm={async name => {
          setCreating(false);
          const created = await collections.createPlaylist(name);
          if (!created) {
            feedback.showToast('Unable to create playlist');
            return;
          }
          const outcome = await collections.addToPlaylist(created.id, track);
          feedback.closePlaylistPicker();
          if (outcome === 'added') {
            feedback.showToast(`Added to ${created.name}`);
          } else {
            feedback.showToast('Unable to add track to playlist');
          }
        }}
      />
    );
  }

  return (
    <SystemBarsModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={feedback.closePlaylistPicker}
    >
      <View style={[styles.backdrop, layout.isNarrow && styles.backdropNarrow]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Add to Playlist"
          style={StyleSheet.absoluteFill}
          onPress={feedback.closePlaylistPicker}
        />

        <View
          testID="add-to-playlist-modal"
          style={[
            styles.pickerSheet,
            { backgroundColor: colors.surface, borderColor: hairline },
          ]}
        >
          <View style={[styles.pickerHeader, { borderBottomColor: hairline }]}>
            <AppText variant="heading" style={styles.dialogTitle}>
              Add to Playlist
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={feedback.closePlaylistPicker}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          <Pressable
            testID="picker-create-playlist"
            accessibilityRole="button"
            accessibilityLabel="Create new playlist"
            onPress={() => setCreating(true)}
            style={({ pressed }) => [
              styles.createRow,
              { borderBottomColor: hairline },
              pressed && { backgroundColor: rowPressedBg },
            ]}
          >
            <View
              style={[styles.createIconBox, { backgroundColor: colors.accent }]}
            >
              <MusicIcon name="plus" size={18} color={colors.accentContrast} />
            </View>
            <AppText
              variant="label"
              style={[styles.createLabel, { color: colors.accent }]}
            >
              Create new playlist
            </AppText>
          </Pressable>

          <ScrollView style={styles.pickerScroll}>
            {collections.playlists.length === 0 ? (
              <View style={styles.emptyPicker}>
                <AppText muted style={styles.emptyPickerText}>
                  No playlists yet. Create one above to save this track.
                </AppText>
              </View>
            ) : (
              collections.playlists.map(playlist => {
                const alreadyIn = playlist.items.some(
                  item =>
                    trackIdentityKey(item.mediaId, item.sourceId) === trackKey,
                );
                return (
                  <Pressable
                    key={playlist.id}
                    testID={`picker-playlist-${playlist.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={playlist.name}
                    onPress={async () => {
                      const outcome = await collections.addToPlaylist(
                        playlist.id,
                        track,
                      );
                      feedback.closePlaylistPicker();
                      if (outcome === 'added') {
                        feedback.showToast(`Added to ${playlist.name}`);
                      } else if (outcome === 'duplicate') {
                        feedback.showToast(`Already in ${playlist.name}`);
                      } else {
                        feedback.showToast('Unable to update playlist');
                      }
                    }}
                    style={({ pressed }) => [
                      styles.playlistRow,
                      { borderBottomColor: hairline },
                      pressed && { backgroundColor: rowPressedBg },
                    ]}
                  >
                    <MusicIcon
                      name="collections"
                      size={20}
                      color={alreadyIn ? colors.accent : colors.textSecondary}
                    />
                    <View style={styles.playlistMeta}>
                      <AppText numberOfLines={1} style={styles.playlistName}>
                        {playlist.name}
                      </AppText>
                      <AppText variant="caption" muted>
                        {playlist.items.length === 1
                          ? '1 track'
                          : `${playlist.items.length} tracks`}
                      </AppText>
                    </View>
                    {alreadyIn && (
                      <AppText
                        variant="caption"
                        style={[styles.addedLabel, { color: colors.accent }]}
                      >
                        Added
                      </AppText>
                    )}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 8, 16, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  backdropNarrow: {
    padding: spacing.md,
  },
  dialog: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
    boxShadow: '0 24px 56px rgba(0, 0, 0, 0.42)',
  },
  dialogNarrow: {
    padding: spacing.md,
  },
  dialogTitle: {
    fontSize: 20,
    lineHeight: 26,
  },
  confirmMessage: {
    fontSize: 15,
    lineHeight: 22,
  },
  input: {
    minHeight: 52,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  dialogActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  button: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerSheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '78%',
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 24px 56px rgba(0, 0, 0, 0.42)',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createRow: {
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  createIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createLabel: {
    fontSize: 15,
  },
  pickerScroll: {
    maxHeight: 320,
  },
  emptyPicker: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  emptyPickerText: {
    textAlign: 'center',
    fontSize: 14,
  },
  playlistRow: {
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  playlistMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  playlistName: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  addedLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});
