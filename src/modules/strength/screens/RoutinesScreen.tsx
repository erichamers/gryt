import { signOut } from '../../../core/auth/auth';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState, useCallback } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, FlatList } from 'react-native';
import { useFocusEffect, useNavigation, CompositeNavigationProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { UserRoutine, WorkoutSession } from '../types';
import {
  getSessions,
  getPMCMetrics,
  getPMCDiagnosis,
  getUserRoutines,
  PMCMetrics,
} from '../data/storage';
import { colors, spacing, typography } from '../../../core/theme';
import { userRoutineToRoutine } from '../utils/routines';
import { HomeStackParamList } from '../navigation/types';
import { RootTabParamList } from '../navigation/types';
import Svg, { Text as SvgText, TSpan } from 'react-native-svg';

type RoutinesNavProp = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList, 'Routines'>,
  BottomTabNavigationProp<RootTabParamList>
>;

function formatDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}min`;
}

function totalVolume(session: WorkoutSession): number {
  return session.exercises.reduce((acc, ex) => {
    return acc + ex.completedSets.filter((s) => s.completed).reduce((a, s) => a + s.weight * s.reps, 0);
  }, 0);
}

// Fadiga só faz sentido com pelo menos 7 dias de dados (uma janela ATL completa)
function hasFatigueData(pmc: PMCMetrics): boolean {
  return pmc.daysOfData >= 3 && pmc.atl > 0;
}

export default function RoutinesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RoutinesNavProp>();
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [pmc, setPmc] = useState<PMCMetrics | null>(null);
  const [userRoutines, setUserRoutines] = useState<UserRoutine[]>([]);

  useFocusEffect(
    useCallback(() => {
      getUserRoutines().then(setUserRoutines);
      getSessions().then(setSessions);
      getPMCMetrics().then(setPmc);
    }, [])
  );

  const diagnosis = pmc ? getPMCDiagnosis(pmc) : null;
  const showFatigue = pmc ? hasFatigueData(pmc) : false;

  return (
    <View style={styles.container}>
      <FlatList
        data={sessions.slice(0, 10)}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
              <View>
                <Svg width={160} height={45} viewBox="0 0 320 90">
                  <SvgText
                    x="0" y="80"
                    fontFamily="Arial Black, Helvetica Neue, Arial, sans-serif"
                    fontSize="96" fontWeight="900" letterSpacing="-3" fill="#FFFFFF"
                  >
                    {'GR'}<TSpan fill="#3DFF5C">Y</TSpan>{'T'}
                  </SvgText>
                </Svg>
                <Text style={styles.tagline}>Treine com propósito</Text>
              </View>
              <TouchableOpacity onPress={signOut}>
                <Text style={{ color: colors.textSubtle, ...typography.tiny }}>Sair</Text>
              </TouchableOpacity>
            </View>

            {diagnosis && pmc && (
              <View style={styles.metricsCard}>
                <Text style={styles.metricsTitle}>Status de treino</Text>

                {diagnosis.hasEnoughData ? (
                  <>
                    <View style={styles.diagnosisRow}>
                      <View style={styles.diagnosisItem}>
                        <Text style={styles.diagnosisLabel}>Evolução</Text>
                        <Text style={[styles.diagnosisValue, { color: diagnosis.trainingColor }]}>
                          {diagnosis.trainingStatus}
                        </Text>
                      </View>
                      <View style={styles.diagnosisDivider} />
                      <View style={styles.diagnosisItem}>
                        <Text style={styles.diagnosisLabel}>Fadiga</Text>
                        <Text style={[styles.diagnosisValue, { color: showFatigue ? diagnosis.fatigueColor : colors.textSubtle }]}>
                          {showFatigue ? diagnosis.fatigueStatus : '—'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.technicalRow}>
                      <Text style={styles.technicalItem}>
                        <Text style={styles.technicalLabel}>CTL </Text>
                        <Text style={styles.technicalValue}>{pmc.ctl.toFixed(1)}</Text>
                      </Text>
                      <Text style={styles.technicalSep}>·</Text>
                      <Text style={styles.technicalItem}>
                        <Text style={styles.technicalLabel}>ATL </Text>
                        <Text style={styles.technicalValue}>{pmc.atl.toFixed(1)}</Text>
                      </Text>
                      <Text style={styles.technicalSep}>·</Text>
                      <Text style={styles.technicalItem}>
                        <Text style={styles.technicalLabel}>TSB </Text>
                        <Text style={[styles.technicalValue, { color: pmc.tsb >= 0 ? colors.primary : colors.danger }]}>
                          {pmc.tsb > 0 ? '+' : ''}{pmc.tsb.toFixed(1)}
                        </Text>
                      </Text>
                    </View>
                  </>
                ) : (
                  <Text style={styles.noDataText}>
                    Continue registrando seus treinos para ver seu diagnóstico.
                  </Text>
                )}
              </View>
            )}

            {sessions.length > 0 && <Text style={styles.sectionTitle}>Atividade recente</Text>}

            {sessions.length === 0 && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>Nenhum treino ainda</Text>
                <Text style={styles.emptySubtitle}>Vá para Treinos e inicie sua primeira sessão</Text>
              </View>
            )}
          </>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.sessionCard}
            onPress={() => navigation.navigate('SessionDetail', { session: item })}
          >
            <View style={styles.sessionTop}>
              <Text style={styles.sessionName}>{item.routineName}</Text>
              <Text style={styles.sessionDate}>{formatDate(item.date)}</Text>
            </View>
            <View style={styles.sessionStats}>
              <Text style={styles.sessionStat}>{formatDuration(item.durationSeconds)}</Text>
              <Text style={styles.sessionStatDot}>·</Text>
              <Text style={styles.sessionStat}>{totalVolume(item).toLocaleString('pt-BR')} kg</Text>
              <Text style={styles.sessionStatDot}>·</Text>
              <Text style={styles.sessionStat}>{item.exercises.length} exercícios</Text>
              {item.rpe && (
                <>
                  <Text style={styles.sessionStatDot}>·</Text>
                  <Text style={styles.sessionStat}>RPE {item.rpe}</Text>
                </>
              )}
            </View>
            <View style={styles.sessionExercises}>
              {item.exercises.slice(0, 3).map((ex, i) => (
                <Text key={i} style={styles.sessionExercise}>
                  {ex.completedSets.filter((s) => s.completed).length} séries {ex.exercise.name}
                </Text>
              ))}
              {item.exercises.length > 3 && (
                <Text style={styles.sessionMore}>+ {item.exercises.length - 3} exercícios</Text>
              )}
            </View>
          </TouchableOpacity>
        )}
        ListFooterComponent={<View style={{ height: 40 }} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: spacing.screenHorizontal, marginBottom: spacing.xl,
  },
  tagline: { ...typography.small, color: colors.textSubtle, marginTop: 2, letterSpacing: 0.5 },
  metricsCard: {
    backgroundColor: colors.surface, borderRadius: 16, padding: spacing.lg,
    marginHorizontal: spacing.screenHorizontal, marginBottom: spacing.xl,
    borderWidth: 0.5, borderColor: colors.border,
  },
  metricsTitle: {
    ...typography.tiny, color: colors.textSubtle, textTransform: 'uppercase',
    letterSpacing: 1, marginBottom: spacing.md,
  },
  diagnosisRow: { flexDirection: 'row', marginBottom: spacing.md , paddingVertical: spacing.md},
  diagnosisItem: { flex: 1, alignItems: 'center' },
  diagnosisDivider: { width: 0.5, backgroundColor: colors.border },
  diagnosisLabel: { ...typography.tiny, color: colors.textSubtle, marginBottom: 4 },
  diagnosisValue: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  technicalRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  technicalItem: {},
  technicalLabel: { ...typography.tiny, color: colors.textSubtle },
  technicalValue: { ...typography.tiny, color: colors.textMuted, fontWeight: '600' },
  technicalSep: { ...typography.tiny, color: colors.border },
  noDataText: { ...typography.small, color: colors.textSubtle, textAlign: 'center', paddingVertical: spacing.sm },
  sectionTitle: {
    ...typography.tiny, color: colors.textSubtle, textTransform: 'uppercase',
    letterSpacing: 1, marginBottom: spacing.md, marginHorizontal: spacing.screenHorizontal,
  },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { ...typography.label, color: colors.textMuted, marginBottom: spacing.xs },
  emptySubtitle: { ...typography.small, color: colors.textSubtle },
  sessionCard: {
    backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg,
    marginHorizontal: spacing.screenHorizontal, marginBottom: spacing.md,
    borderWidth: 0.5, borderColor: colors.border,
  },
  sessionTop: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm,
  },
  sessionName: { ...typography.label, color: colors.text, fontWeight: '600' },
  sessionDate: { ...typography.tiny, color: colors.textSubtle },
  sessionStats: {
    flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md,
    gap: spacing.xs, flexWrap: 'wrap',
  },
  sessionStat: { ...typography.small, color: colors.textMuted },
  sessionStatDot: { ...typography.small, color: colors.textSubtle },
  sessionExercises: { gap: 4 },
  sessionExercise: { ...typography.small, color: colors.textSubtle },
  sessionMore: { ...typography.small, color: colors.textSubtle, fontStyle: 'italic', marginTop: 2 },
});