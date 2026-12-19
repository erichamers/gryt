import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, labelTag } from '../theme';
import { themedStyles } from '../theme/themedStyles';
import { BottomSheet } from './BottomSheet';
import ScheduleSheet from './ScheduleSheet';

// Menu dos treinos da biblioteca (corrida e força): ☰ cinza no card abre a folha com Agendar,
// Mover (só treinador, entre "Meus" e "Alunos") e Excluir treino. O treino aberto não tem esses botões.

/** ☰ à direita do card da biblioteca. */
export function CardMenuButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} style={({ pressed }) => [styles.menuBtn, pressed && { opacity: 0.7 }]}>
      <Ionicons name="menu" size={20} color={colors.textSubtle} />
    </Pressable>
  );
}

/** Grupos da biblioteca do treinador: false = Meus, true = Alunos. */
export function LibraryGroupChips({ value, onChange }: { value: boolean; onChange: (forStudents: boolean) => void }) {
  return (
    <View style={styles.chips}>
      {[false, true].map((g) => (
        <Pressable
          key={String(g)}
          onPress={() => onChange(g)}
          style={({ pressed }) => [styles.chip, value === g && styles.chipOn, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.chipText, value === g && styles.chipTextOn]}>{g ? 'Alunos' : 'Meus'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export type LibraryItem = { name: string; forStudents?: boolean };

type Props<T extends LibraryItem> = {
  /** Treino com o menu aberto (null fecha). */
  item: T | null;
  /** Treinador: mostra "Mover para Meus/Alunos". */
  canMove: boolean;
  onClose: () => void;
  /** Agenda nos dias escolhidos. Erro: a folha de agendar avisa e fica aberta. */
  onSchedule: (item: T, days: string[]) => Promise<void>;
  onMove: (item: T) => Promise<void>;
  onDelete: (item: T) => Promise<void>;
};

export function LibraryItemSheet<T extends LibraryItem>({ item, canMove, onClose, onSchedule, onMove, onDelete }: Props<T>) {
  // Guarda o último treino para a folha não ficar vazia enquanto fecha.
  const last = useRef<T | null>(null);
  if (item) last.current = item;
  const shown = item ?? last.current;
  const [scheduling, setScheduling] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // Fecha a folha e só depois segue: a folha de agendar e a confirmação de excluir não podem
  // abrir enquanto esta ainda está fechando (o aviso some junto com a folha e nada acontece).
  function afterClose(next: (it: T) => void) {
    const it = item;
    onClose();
    if (!it) return;
    timer.current = setTimeout(() => next(it), 300);
  }

  function openSchedule() {
    afterClose(setScheduling);
  }

  async function move() {
    const it = item;
    onClose();
    if (!it) return;
    try {
      await onMove(it);
    } catch {
      Alert.alert('Não foi possível mover o treino.');
    }
  }

  function remove() {
    afterClose(confirmRemove);
  }

  function confirmRemove(it: T) {
    Alert.alert('Excluir treino?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await onDelete(it);
          } catch {
            Alert.alert('Não foi possível excluir o treino.');
          }
        },
      },
    ]);
  }

  return (
    <>
      <BottomSheet visible={!!item} onClose={onClose}>
        <Text style={styles.label} numberOfLines={1}>
          {shown?.name.toUpperCase()}
        </Text>
        <Option label="Agendar" onPress={openSchedule} />
        {canMove ? <Option label={shown?.forStudents ? 'Mover para Meus' : 'Mover para Alunos'} onPress={move} /> : null}
        <Option label="Excluir treino" danger onPress={remove} />
      </BottomSheet>
      <ScheduleSheet
        visible={!!scheduling}
        name={scheduling?.name ?? ''}
        onClose={() => setScheduling(null)}
        onConfirm={async (days) => {
          try {
            if (scheduling) await onSchedule(scheduling, days);
            setScheduling(null);
          } catch {
            Alert.alert('Não foi possível agendar o treino.');
          }
        }}
      />
    </>
  );
}

function Option({ label, danger, onPress }: { label: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.optionText, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  menuBtn: { marginLeft: spacing.md, paddingVertical: 2 },
  chips: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textMuted },
  chipTextOn: { fontFamily: 'DMSans_500Medium', color: colors.onPrimary },
  label: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 12,
    letterSpacing: 3,
    color: colors.primaryText,
    marginBottom: spacing.lg,
    ...labelTag,
  },
  option: {
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: 15,
    marginBottom: spacing.sm,
  },
  optionText: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
}));
