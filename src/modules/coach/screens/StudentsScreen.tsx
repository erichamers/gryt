import { useCallback, useMemo, useState, type ComponentType } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing } from '../../../core/theme';
import { fetchStudents, type Person } from '../../../core/coach';
import InviteSheet from '../components/InviteSheet';
import { themedStyles } from '../../../core/theme/themedStyles';

/** Card de cada aluno (vem do módulo de corrida: carga, semana e último treino). */
export type StudentCardType = ComponentType<{ student: Person; onPress: () => void }>;

const normalize = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// Aba Alunos (só treinador): busca por nome, convite pelo + e a lista de alunos.
export default function StudentsScreen({ Card }: { Card: StudentCardType }) {
  const insets = useSafeAreaInsets();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [students, setStudents] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [inviting, setInviting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    try {
      setStudents(await fetchStudents());
      setFailed(false);
      setReloadKey((k) => k + 1);
    } catch (e) {
      console.warn('fetchStudents falhou', e);
      setFailed(true);
      setStudents((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const shown = useMemo(() => {
    const q = normalize(query.trim());
    return (students ?? []).filter((s) => !q || normalize(s.name).includes(q) || normalize(s.accountName ?? '').includes(q));
  }, [students, query]);

  const closeInvite = useCallback(() => setInviting(false), []);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: spacing.lg, paddingBottom: spacing.xxxl }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={colors.primaryText}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>ALUNOS</Text>
          <Pressable style={styles.plus} onPress={() => setInviting(true)} hitSlop={8} accessibilityLabel="Convidar aluno">
            <Ionicons name="add" size={26} color={colors.onPrimary} />
          </Pressable>
        </View>

        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textSubtle} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar"
            placeholderTextColor={colors.textSubtle}
            selectionColor={colors.primaryText}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>

        {students === null ? (
          <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
        ) : shown.length === 0 ? (
          <Text style={styles.empty}>
            {failed ? 'Não foi possível carregar.' : query.trim() ? 'Nenhum aluno encontrado.' : 'Nenhum aluno.'}
          </Text>
        ) : (
          shown.map((s) => (
            <Card
              key={`${s.id}-${reloadKey}`}
              student={s}
              onPress={() => navigation.navigate('StudentCalendar', {
                  student: { id: s.id, name: s.name, avatarUrl: s.avatarUrl, accountName: s.accountName, nickname: s.nickname },
                })}
            />
          ))
        )}
      </ScrollView>
      <InviteSheet visible={inviting} onClose={closeInvite} />
    </View>
  );
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  title: headings.tabTitle,
  plus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: spacing.lg,
  },
  searchInput: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text, height: 46 },
  empty: headings.empty,
}));
