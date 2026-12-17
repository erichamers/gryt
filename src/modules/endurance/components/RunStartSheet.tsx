import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, spacing, labelTag } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BottomSheet } from '../../../core/components/BottomSheet';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { requestGps, watchGpsReady } from '../data/liveRun';
import { connectStrap, searchStraps, stopSearch, useHrStrap } from '../data/hrStrap';

const PREFS = 'gryt.run.prefs';
export type RunPrefs = { voice: boolean; autoPause: boolean };

type Props = {
  visible: boolean;
  onClose: () => void;
  onStart: (prefs: RunPrefs) => void;
};

// Antes de começar o treino pelo celular: GPS, cinta de FC (opcional), voz e pausa automática.
export default function RunStartSheet({ visible, onClose, onStart }: Props) {
  const [gps, setGps] = useState<'wait' | 'ok' | 'denied'>('wait');
  const [prefs, setPrefs] = useState<RunPrefs>({ voice: true, autoPause: true });
  const [listing, setListing] = useState(false);
  const strap = useHrStrap();

  useEffect(() => {
    if (!visible) return;
    AsyncStorage.getItem(PREFS)
      .then((raw) => raw && setPrefs(JSON.parse(raw) as RunPrefs))
      .catch(() => {});
    setGps('wait');
    setListing(false);
    let stop: (() => void) | null = null;
    let alive = true;
    requestGps().then((ok) => {
      if (!alive) return;
      if (!ok) return setGps('denied');
      stop = watchGpsReady((ready) => ready && setGps('ok'));
    });
    void connectStrap();
    return () => {
      alive = false;
      stop?.();
      stopSearch();
    };
  }, [visible]);

  function set(p: Partial<RunPrefs>) {
    const next = { ...prefs, ...p };
    setPrefs(next);
    AsyncStorage.setItem(PREFS, JSON.stringify(next)).catch(() => {});
  }

  const strapValue =
    strap.status === 'connected'
      ? `${strap.saved?.name ?? 'Cinta'}${strap.bpm ? ` · ${strap.bpm} bpm` : ''}`
      : strap.status === 'connecting'
        ? `${strap.saved?.name ?? 'Cinta'} · …`
        : strap.status === 'searching'
          ? 'Procurando…'
          : 'Conectar';

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.label}>INICIAR TREINO</Text>

      <View style={[styles.row, { marginTop: spacing.sm }]}>
        <Text style={styles.rowText}>GPS</Text>
        <View style={[styles.pill, gps === 'ok' && styles.pillOk]}>
          {gps === 'wait' ? <ActivityIndicator size="small" color={colors.textMuted} /> : null}
          <Text style={[styles.pillText, gps === 'ok' && styles.pillTextOk]}>
            {gps === 'ok' ? '● PRONTO' : gps === 'denied' ? 'SEM PERMISSÃO' : 'PROCURANDO'}
          </Text>
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        onPress={() => {
          setListing(true);
          void searchStraps();
        }}
      >
        <Text style={styles.rowText}>Cinta de FC</Text>
        <Text style={[styles.value, strap.status === 'off' && !listing && styles.valueAction]}>{strapValue}</Text>
      </Pressable>
      {listing &&
        strap.found
          .filter((f) => !(strap.status === 'connected' && f.id === strap.saved?.id))
          .map((f) => (
            <Pressable
              key={f.id}
              style={({ pressed }) => [styles.found, pressed && { opacity: 0.7 }]}
              onPress={() => {
                setListing(false);
                void connectStrap(f);
              }}
            >
              <Text style={styles.foundText}>{f.name}</Text>
            </Pressable>
          ))}

      <View style={styles.row}>
        <Text style={styles.rowText}>Voz</Text>
        <Switch
          value={prefs.voice}
          onValueChange={(v) => set({ voice: v })}
          trackColor={{ true: colors.primary, false: colors.border }}
          ios_backgroundColor={colors.border}
          thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
        />
      </View>
      <View style={[styles.row, { borderBottomWidth: 0 }]}>
        <Text style={styles.rowText}>Pausa automática</Text>
        <Switch
          value={prefs.autoPause}
          onValueChange={(v) => set({ autoPause: v })}
          trackColor={{ true: colors.primary, false: colors.border }}
          ios_backgroundColor={colors.border}
          thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
        />
      </View>

      <Pressable
        style={({ pressed }) => [styles.btn, gps !== 'ok' && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
        disabled={gps !== 'ok'}
        onPress={() => onStart(prefs)}
      >
        <Text style={styles.btnText}>Começar</Text>
      </Pressable>
    </BottomSheet>
  );
}

const mono = 'DMMono_400Regular';
const styles = themedStyles(() => ({
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
  },
  rowText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  value: { fontFamily: mono, fontSize: 13, color: colors.textMuted },
  valueAction: { color: colors.primaryText },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillOk: { borderColor: colors.primaryBorder },
  pillText: { fontFamily: mono, fontSize: 12, letterSpacing: 1.5, color: colors.textMuted },
  pillTextOk: { color: colors.primaryText },
  found: { paddingVertical: 12, paddingLeft: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt },
  foundText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  btn: { ...primaryButtonStyle, marginTop: spacing.lg },
  btnText: primaryButtonText,
}));
