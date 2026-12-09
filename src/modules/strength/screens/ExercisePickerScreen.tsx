import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing } from "../../../core/theme";
import ExerciseThumb from "../components/ExerciseThumb";
import ExerciseViewer from "../components/ExerciseViewer";
import { setPicked } from "../data/pick";
import { GROUPS, searchExercises, type Group } from "../domain/catalog";
import type { Exercise } from "../domain/types";
import type { StrengthStackParamList } from "../navigation/types";

type Route = RouteProp<StrengthStackParamList, "ExercisePicker">;

// Escolher exercícios: busca, filtro por grupo e seleção de vários de uma vez.
export default function ExercisePickerScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { params } = useRoute<Route>();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [viewing, setViewing] = useState<string | null>(null);
  const results = useMemo(() => searchExercises(query, group), [query, group]);

  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const add = () => {
    setPicked(params.target, selected);
    navigation.goBack();
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={12}
          style={styles.back}
        >
          <Text style={styles.backText}>‹</Text>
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
          selectionColor={colors.primary}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          {[null, ...GROUPS].map((g) => {
            const on = group?.label === g?.label;
            return (
              <Pressable
                key={g?.label ?? "all"}
                onPress={() => setGroup(g)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>
                  {g?.label ?? "Todos"}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={14}
        windowSize={7}
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        renderItem={({ item }) => (
          <Row
            ex={item}
            on={selected.includes(item.id)}
            onPress={() => toggle(item.id)}
            onThumb={() => setViewing(item.id)}
          />
        )}
      />
      {selected.length > 0 ? (
        <View
          style={[
            styles.ctaWrap,
            { paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          <Pressable
            style={({ pressed }) => [styles.cta, pressed && { opacity: 0.8 }]}
            onPress={add}
          >
            <Text style={styles.ctaText}>Adicionar {selected.length}</Text>
          </Pressable>
        </View>
      ) : null}
      <ExerciseViewer id={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

function Row({
  ex,
  on,
  onPress,
  onThumb,
}: {
  ex: Exercise;
  on: boolean;
  onPress: () => void;
  onThumb: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <ExerciseThumb id={ex.id} size={52} onPress={onThumb} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={2}>
          {ex.name}
        </Text>
        <Text style={styles.eq}>{ex.equipment.toUpperCase()}</Text>
      </View>
      <View style={[styles.check, on && styles.checkOn]}>
        {on ? (
          <Ionicons name="checkmark" size={16} color={colors.background} />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screenHorizontal,
  },
  topBar: { height: 48, justifyContent: "center" },
  back: { width: 40, height: 40, justifyContent: "center" },
  backText: { fontSize: 34, lineHeight: 38, color: colors.text },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontFamily: "DMSans_400Regular",
    fontSize: 16,
    color: colors.text,
  },
  chips: { gap: spacing.sm, paddingVertical: spacing.md },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: {
    fontFamily: "DMSans_400Regular",
    fontSize: 14,
    color: colors.textMuted,
  },
  chipTextOn: { color: colors.background },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceAlt,
  },
  name: { fontFamily: "DMSans_400Regular", fontSize: 16, color: colors.text },
  eq: {
    fontFamily: "DMMono_400Regular",
    fontSize: 11,
    letterSpacing: 1,
    color: colors.textSubtle,
    marginTop: 3,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  ctaWrap: {
    position: "absolute",
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    bottom: 0,
  },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  ctaText: {
    fontFamily: "DMSans_500Medium",
    fontSize: 17,
    color: colors.background,
  },
});
