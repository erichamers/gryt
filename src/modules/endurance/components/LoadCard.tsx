import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, labelTag, isLight } from '../../../core/theme';
import { CALIBRATION_DAYS, STATUS_INFO, STATUS_ORDER, type LoadSummary } from '../domain/load';
import { themedStyles } from '../../../core/theme/themedStyles';

const mono = 'DMMono_400Regular';
const display = 'BebasNeue_400Regular';
const sans = 'DMSans_300Light';
const sansRegular = 'DMSans_400Regular';

// Card CARGA da Home: fitness, fadiga e forma (só corrida), com status em texto, barra e folha "Como ler".
// Pernas cansadas (força pesada de pernas nas últimas 48 h) aparece só quando houver.
export default function LoadCard({ load, tiredLegs }: { load: LoadSummary | null; tiredLegs?: boolean }) {
  const [info, setInfo] = useState(false);
  const [legsInfo, setLegsInfo] = useState(false);
  const fmt = (n: number | undefined) => (n === undefined ? '—' : String(Math.round(n) || 0));
  const dim = !load || load.calibrating;
  const calibrationSegments = CALIBRATION_DAYS / 7;
  const filled = load ? Math.min(calibrationSegments, Math.ceil(load.historyDays / 7)) : 0;

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>CARGA</Text>
      <View style={styles.statsRow}>
        <Stat label="FITNESS" value={fmt(load?.fitness)} dim={dim} />
        <Stat label="FADIGA" value={fmt(load?.fatigue)} dim={dim} />
        <Stat label="FORMA" value={fmt(load?.form)} dim={dim} />
      </View>

      {load && (
        <View style={styles.status}>
          <View style={styles.statusLine}>
            <View style={styles.statusLeft}>
              <View>
                {/* No tema claro o status ganha marca-texto neon (o verde não tem contraste como texto). */}
                {isLight() && !load.calibrating ? <View style={styles.marker} /> : null}
                <Text style={[styles.statusName, load.calibrating && { color: colors.text }]}>
                  {load.calibrating ? 'CALIBRANDO' : STATUS_INFO[load.status].name}
                </Text>
              </View>
              {tiredLegs ? (
                <Pressable
                  onPress={() => setLegsInfo(true)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.legsChip, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.legsText}>PERNAS CANSADAS</Text>
                </Pressable>
              ) : null}
            </View>
            <Pressable onPress={() => setInfo(true)} hitSlop={12} style={styles.infoButton}>
              <Text style={styles.infoText}>i</Text>
            </Pressable>
          </View>
          <View style={styles.bar}>
            {load.calibrating
              ? Array.from({ length: calibrationSegments }, (_, i) => (
                  <View key={i} style={[styles.seg, i < filled && styles.segOn]} />
                ))
              : STATUS_ORDER.map((s) => <View key={s} style={[styles.seg, s === load.status && styles.segOn]} />)}
          </View>
          <View style={styles.ends}>
            {load.calibrating ? (
              <Text style={styles.endText}>
                {Math.min(load.historyDays, CALIBRATION_DAYS)} DE {CALIBRATION_DAYS} DIAS
              </Text>
            ) : (
              <>
                <Text style={styles.endText}>CANSADO</Text>
                <Text style={styles.endText}>DESCANSADO</Text>
              </>
            )}
          </View>
        </View>
      )}

      <LegsSheet visible={legsInfo} onClose={() => setLegsInfo(false)} />

      <InfoSheet
        visible={info}
        current={load && !load.calibrating ? load.status : null}
        calibrating={!!load?.calibrating}
        tiredLegs={!!tiredLegs}
        onClose={() => setInfo(false)}
      />
    </View>
  );
}

function Stat({ label, value, dim }: { label: string; value: string; dim: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.statValue, dim && styles.statDim]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function LegsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>PERNAS CANSADAS</Text>
          <Text style={styles.intro}>
            Você fez força pesada de pernas nas últimas 48 h. Tiros e treinos de limiar tendem a render menos até
            lá. Rodagem leve não é afetada.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

function InfoSheet({
  visible,
  current,
  calibrating,
  tiredLegs,
  onClose,
}: {
  visible: boolean;
  current: LoadSummary['status'] | null;
  calibrating: boolean;
  tiredLegs: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.sheetTitle}>COMO LER</Text>
            <Text style={styles.intro}>
              <Text style={styles.strong}>Fitness</Text> é a carga média de corrida das últimas 6 semanas.{' '}
              <Text style={styles.strong}>Fadiga</Text>, da última semana. <Text style={styles.strong}>Forma</Text> é
              fitness menos fadiga.
            </Text>
            {calibrating && (
              <View style={styles.item}>
                <View style={[styles.itemDot, styles.segOn]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemName, { color: colors.primaryText }]}>
                    CALIBRANDO
                    <Text style={styles.itemRange}>{'  '}primeiras 4 semanas</Text>
                  </Text>
                  <Text style={styles.itemText}>Ainda há pouco histórico. Os números se ajustam a cada corrida.</Text>
                </View>
              </View>
            )}
            {STATUS_ORDER.map((s) => {
              const on = s === current;
              return (
                <View key={s} style={styles.item}>
                  <View style={[styles.itemDot, on && styles.segOn]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, on && { color: colors.primaryText }]}>
                      {STATUS_INFO[s].name}
                      <Text style={styles.itemRange}>{'  '}{STATUS_INFO[s].range}</Text>
                    </Text>
                    <Text style={styles.itemText}>{STATUS_INFO[s].text}</Text>
                  </View>
                </View>
              );
            })}
            <View style={styles.item}>
              <View style={[styles.itemDot, tiredLegs && styles.segOn]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemName, tiredLegs && { color: colors.primaryText }]}>PERNAS CANSADAS</Text>
                <Text style={styles.itemText}>
                  Força pesada de pernas nas últimas 48 h. Tiros e limiar tendem a render menos.
                </Text>
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  cardLabel: { fontFamily: mono, fontSize: 13, letterSpacing: 2, color: colors.primaryText, marginBottom: spacing.md, ...labelTag },
  statsRow: { flexDirection: 'row' },
  statValue: { fontFamily: mono, fontSize: 24, color: colors.text },
  statDim: { color: colors.textSubtle },
  statLabel: { fontFamily: mono, fontSize: 13, letterSpacing: 1, color: colors.textSubtle, marginTop: 2 },
  status: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  statusLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  marker: { position: 'absolute', left: -3, right: -3, bottom: 4, height: 13, backgroundColor: colors.primary },
  statusName: { fontFamily: display, fontSize: 32, letterSpacing: 1, color: colors.primaryText },
  infoButton: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.textSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: { fontFamily: mono, fontSize: 12, lineHeight: 14, color: colors.textMuted },
  bar: { flexDirection: 'row', gap: 4, marginTop: spacing.sm },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  segOn: { backgroundColor: colors.primaryGraphic },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  endText: { fontFamily: mono, fontSize: 9, letterSpacing: 1, color: colors.textSubtle },
  statusLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: 4 },
  legsChip: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  legsText: { fontFamily: mono, fontSize: 10, letterSpacing: 1, color: colors.textMuted },
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.screenHorizontal,
    paddingTop: spacing.md,
    maxHeight: '85%',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  sheetTitle: { fontFamily: display, fontSize: 28, letterSpacing: 1, color: colors.text, marginBottom: spacing.xs },
  intro: { fontFamily: sans, fontSize: 14, lineHeight: 20, color: colors.textMuted, marginBottom: spacing.md },
  strong: { fontFamily: sansRegular, color: colors.text },
  item: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  itemDot: { width: 4, borderRadius: 2, backgroundColor: colors.border },
  itemName: { fontFamily: mono, fontSize: 12, letterSpacing: 1.5, color: colors.text },
  itemRange: { fontFamily: mono, fontSize: 11, letterSpacing: 0, color: colors.textSubtle },
  itemText: { fontFamily: sans, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 3 },
}));
