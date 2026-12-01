import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { colors, MIN_TOUCH, topInset } from '../theme/theme';
import { formatBytes } from '../utils/formatBytes';

// TODO (Fase 3): reemplazar por el estudiante autenticado y la nota real de la evaluación.
const DEMO_STUDENT_ID = 'est-nic-001';
const DEMO_SCORE = 95;

const LocalMediaPlayer: React.FC<{ localUri: string }> = ({ localUri }) => {
  const player = useVideoPlayer(localUri, (instance) => {
    instance.loop = false;
  });
  return (
    <VideoView
      style={styles.video}
      player={player}
      fullscreenOptions={{ enable: true }}
      nativeControls
    />
  );
};

const InfoBox: React.FC<{ tone: 'warning' | 'danger'; title: string; text: string }> = ({
  tone,
  title,
  text,
}) => (
  <View style={[styles.infoBox, tone === 'danger' ? styles.infoDanger : styles.infoWarning]}>
    <Text style={[styles.infoTitle, { color: tone === 'danger' ? colors.danger : colors.warning }]}>
      {title}
    </Text>
    <Text style={styles.infoText}>{text}</Text>
  </View>
);

export const LessonDetailScreen: React.FC = () => {
  const { selectedLesson, closeLesson, submitLessonCompletion, lastSyncMessage } = useAppStore();
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  // Al cambiar de lección se reinicia el estado del botón
  useEffect(() => {
    setDone(false);
    setSaving(false);
  }, [selectedLesson?.id]);

  if (!selectedLesson) return null;

  const isVideoReady =
    selectedLesson.downloadStatus === 'READY' && Boolean(selectedLesson.localMediaUri);

  const onComplete = async () => {
    if (saving || done) return;
    setSaving(true);
    try {
      await submitLessonCompletion(DEMO_STUDENT_ID, selectedLesson.id, DEMO_SCORE);
      setDone(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Pressable
          onPress={closeLesson}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver a la lista de lecciones"
        >
          <Text style={styles.backText}>‹ Lecciones</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subject}>{selectedLesson.subject.toUpperCase()}</Text>
        <Text style={styles.title}>{selectedLesson.title}</Text>

        {isVideoReady && selectedLesson.localMediaUri ? (
          <LocalMediaPlayer localUri={selectedLesson.localMediaUri} />
        ) : selectedLesson.downloadStatus === 'BLOCKED' ? (
          <InfoBox
            tone="danger"
            title="El video no se guardó"
            text={`Pesa ${formatBytes(selectedLesson.mediaSizeBytes)} y es demasiado grande para este modo del teléfono. Puedes estudiar con la guía escrita.`}
          />
        ) : (
          <InfoBox
            tone="warning"
            title="El video se descargará solo"
            text="Cuando haya buena señal y batería suficiente. Mientras tanto, estudia con la guía escrita."
          />
        )}

        <Text style={styles.bodyLabel}>Guía de la lección</Text>
        <Text style={styles.body}>{selectedLesson.summaryText}</Text>
      </ScrollView>

      <View style={styles.footer}>
        {done && lastSyncMessage ? (
          <Text style={styles.syncFeedback}>{lastSyncMessage}</Text>
        ) : null}
        <Pressable
          style={[styles.completeBtn, (done || saving) && styles.completeBtnDone]}
          onPress={() => void onComplete()}
          disabled={saving || done}
          accessibilityRole="button"
        >
          <Text style={styles.completeBtnText}>
            {done ? '✓ Lección completada' : saving ? 'Guardando…' : 'Marcar como completada'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card, paddingTop: topInset },
  topBar: { paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 8 },
  backText: { color: colors.primary, fontSize: 17, fontWeight: '700' },
  content: { padding: 16, paddingBottom: 24 },
  subject: { fontSize: 12, color: colors.textSoft, fontWeight: '700', letterSpacing: 0.6 },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 4, marginBottom: 8 },
  video: { width: '100%', height: 210, backgroundColor: '#000', borderRadius: 12, marginVertical: 12 },
  infoBox: { padding: 14, borderRadius: 12, marginVertical: 12 },
  infoWarning: { backgroundColor: colors.warningSoft },
  infoDanger: { backgroundColor: colors.dangerSoft },
  infoTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  infoText: { fontSize: 14, lineHeight: 20, color: colors.text },
  bodyLabel: { fontSize: 13, fontWeight: '800', color: colors.textSoft, marginTop: 8 },
  body: { fontSize: 17, lineHeight: 27, color: colors.text, marginTop: 6 },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  syncFeedback: {
    fontSize: 13,
    color: colors.text,
    backgroundColor: colors.bg,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  completeBtn: {
    minHeight: 54,
    backgroundColor: colors.success,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeBtnDone: { backgroundColor: '#64748B' },
  completeBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
