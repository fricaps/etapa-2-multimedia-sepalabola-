import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ConstraintsSnapshot } from '../../domain/entities/ConstraintsConfig';
import { colors, MIN_TOUCH } from '../theme/theme';
import { formatBytes } from '../utils/formatBytes';

interface Props {
  snapshot: ConstraintsSnapshot;
  onChangeProfile: (profileId: string | null) => void;
}

export const ConstraintsPanel: React.FC<Props> = ({ snapshot, onChangeProfile }) => {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const usedRatio =
    snapshot.cacheMaxBytes > 0
      ? Math.min(snapshot.cacheUsedBytes / snapshot.cacheMaxBytes, 1)
      : 0;
  const almostFull = usedRatio >= 0.9;
  const isAuto = snapshot.profileSource === 'auto';
  const ramText =
    snapshot.detectedRamMB !== null
      ? `${(snapshot.detectedRamMB / 1024).toFixed(1)} GB de RAM`
      : 'RAM no disponible';
  const syncMinutes = Math.round(snapshot.syncIntervalSeconds / 60);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Videos guardados en tu teléfono</Text>

      <View style={styles.barTrack}>
        <View
          style={[
            styles.barFill,
            { width: `${usedRatio * 100}%` },
            almostFull && styles.barFillWarn,
          ]}
        />
      </View>
      <Text style={styles.big}>
        {formatBytes(snapshot.cacheUsedBytes)}{' '}
        <Text style={styles.bigSoft}>de {formatBytes(snapshot.cacheMaxBytes)}</Text>
      </Text>
      {almostFull && (
        <Text style={styles.warn}>
          Espacio casi lleno: se borrarán los videos que menos uses para hacer lugar.
        </Text>
      )}

      <Text style={styles.line}>
        Videos de hasta {formatBytes(snapshot.maxPackageBytes)} · Se actualiza cada {syncMinutes} min
      </Text>

      {snapshot.canForceProfile && (
        <>
          <Pressable
            onPress={() => setShowAdvanced((v) => !v)}
            style={styles.toggle}
            accessibilityRole="button"
            accessibilityLabel="Mostrar u ocultar ajustes del dispositivo"
          >
            <Text style={styles.toggleText}>
              {showAdvanced ? 'Ocultar ajustes del dispositivo ▲' : 'Ajustes del dispositivo ▼'}
            </Text>
          </Pressable>

          {showAdvanced && (
            <View style={styles.advanced}>
              <Text style={styles.line}>
                Detectamos {ramText}. Modo actual: {snapshot.profileLabel}
                {isAuto ? ' (automático)' : ' (elegido a mano)'}.
              </Text>
              <Text style={styles.hint}>Para probar cómo se ve en otro tipo de teléfono:</Text>

              <View style={styles.row}>
                <Chip label="Automático" active={isAuto} onPress={() => onChangeProfile(null)} />
                {snapshot.availableProfiles.map((p) => (
                  <Chip
                    key={p.id}
                    label={p.label}
                    active={!isAuto && snapshot.profileId === p.id}
                    onPress={() => onChangeProfile(p.id)}
                  />
                ))}
              </View>
            </View>
          )}
        </>
      )}
    </View>
  );
};

const Chip: React.FC<{ label: string; active: boolean; onPress: () => void }> = ({
  label,
  active,
  onPress,
}) => (
  <Pressable
    onPress={onPress}
    style={[styles.chip, active && styles.chipActive]}
    accessibilityRole="button"
    accessibilityState={{ selected: active }}
  >
    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  title: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 10 },
  barTrack: {
    height: 10,
    backgroundColor: colors.neutralSoft,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barFill: { height: 10, backgroundColor: colors.primary },
  barFillWarn: { backgroundColor: colors.warning },
  big: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 8 },
  bigSoft: { fontSize: 14, fontWeight: '500', color: colors.textSoft },
  warn: { fontSize: 13, color: colors.warning, marginTop: 4 },
  line: { fontSize: 13, color: colors.textSoft, marginTop: 6 },
  hint: { fontSize: 13, color: colors.textSoft, marginTop: 10 },
  toggle: { minHeight: MIN_TOUCH, justifyContent: 'center', marginTop: 4 },
  toggleText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  advanced: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.primary,
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: { backgroundColor: colors.primary },
  chipText: { fontSize: 13, color: colors.primary, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
});
