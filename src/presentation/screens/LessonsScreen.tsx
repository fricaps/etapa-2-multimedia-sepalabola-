import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DownloadStatus, Lesson } from '../../domain/entities/Lesson';
import { ConnectionStatusBadge } from '../components/ConnectionStatusBadge';
import { ConstraintsPanel } from '../components/ConstraintsPanel';
import { useAppStore } from '../store/useAppStore';
import { colors, MIN_TOUCH, topInset } from '../theme/theme';

interface StatusView {
  label: string;
  fg: string;
  bg: string;
}

const STATUS_VIEW: Record<DownloadStatus, StatusView> = {
  NOT_DOWNLOADED: { label: 'Solo texto', fg: colors.neutral, bg: colors.neutralSoft },
  QUEUED: { label: 'Video en espera de señal', fg: colors.warning, bg: colors.warningSoft },
  DOWNLOADING: { label: 'Descargando video…', fg: colors.primary, bg: colors.primarySoft },
  READY: { label: '✓ Video listo sin internet', fg: colors.success, bg: colors.successSoft },
  FAILED: { label: 'Descarga pausada', fg: colors.warning, bg: colors.warningSoft },
  BLOCKED: { label: 'Video muy pesado para este modo', fg: colors.danger, bg: colors.dangerSoft },
};

const LessonCard: React.FC<{ item: Lesson; onOpen: (id: string) => void }> = ({
  item,
  onOpen,
}) => {
  const st = STATUS_VIEW[item.downloadStatus];
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => onOpen(item.id)}
      accessibilityRole="button"
      accessibilityLabel={`${item.subject}. ${item.title}. ${st.label}`}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.subject}>{item.subject.toUpperCase()}</Text>
        <Text style={styles.title}>{item.title}</Text>
        <View style={[styles.badge, { backgroundColor: st.bg }]}>
          <Text style={[styles.badgeText, { color: st.fg }]}>{st.label}</Text>
        </View>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
};

export const LessonsScreen: React.FC = () => {
  const { lessons, networkStatus, constraints, openLesson, refreshLessons, changeProfile } =
    useAppStore();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshLessons();
    } finally {
      setRefreshing(false);
    }
  }, [refreshLessons]);

  const onOpen = useCallback((id: string) => void openLesson(id), [openLesson]);

  const header = (
    <View>
      <ConnectionStatusBadge status={networkStatus} />
      {constraints && (
        <ConstraintsPanel
          snapshot={constraints}
          onChangeProfile={(id) => void changeProfile(id)}
        />
      )}
      <Text style={styles.sectionTitle}>Mis lecciones</Text>
      <Text style={styles.sectionHint}>
        Toca una lección para abrirla. Todo el texto funciona sin internet.
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.header}>EduRural Nicaragua</Text>

      <FlashList
        data={lessons}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <LessonCard item={item} onOpen={onOpen} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Aún no hay lecciones</Text>
            <Text style={styles.emptyText}>
              Cuando tengas señal se descargarán solas. Desliza hacia abajo para revisar.
            </Text>
          </View>
        }
        refreshing={refreshing}
        onRefresh={onRefresh}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: topInset },
  header: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
  sectionHint: { fontSize: 13, color: colors.textSoft, marginTop: 2, marginBottom: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH + 40,
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardPressed: { backgroundColor: colors.primarySoft },
  subject: { fontSize: 11, color: colors.textSoft, fontWeight: '700', letterSpacing: 0.6 },
  title: { fontSize: 17, color: colors.text, fontWeight: '700', marginVertical: 4 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  chevron: { fontSize: 28, color: colors.textSoft, marginLeft: 8 },
  empty: { alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  emptyText: { fontSize: 14, color: colors.textSoft, textAlign: 'center', marginTop: 6 },
});
