import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { captureScreen } from 'react-native-view-shot';
import { applyScheme, colors, scheme, type Scheme } from './colors';
import { registerSchemeSwitcher, setSchemeSwitching, waitSchemeHolds } from './switcher';

// Troca de tema com cross-fade: tira uma foto da tela, cobre o app com ela, troca o tema por baixo
// (remontando a navegação no mesmo lugar, via `children(themeKey)`) e some com a foto devagar.
export function SchemeTransition({ children }: { children: (themeKey: number, barScheme: Scheme) => ReactNode }) {
  const [themeKey, setThemeKey] = useState(0);
  // A barra de status (hora, bateria) muda junto com o fade, não antes: a foto da tela não inclui a barra.
  const [barScheme, setBarScheme] = useState<Scheme>(scheme);
  const [cover, setCover] = useState<{ uri: string | null; bg: string } | null>(null);
  const fade = useRef(new Animated.Value(1)).current;
  const pending = useRef<{ scheme: Scheme; done: () => void } | null>(null);

  const swap = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setSchemeSwitching(true);
    applyScheme(p.scheme);
    setThemeKey((k) => k + 1);
    // Espera a tela nova desenhar (e quem segurou o fade, como o Perfil voltando à rolagem) antes de sumir com a foto.
    setTimeout(async () => {
      await waitSchemeHolds(900);
      setSchemeSwitching(false);
      setBarScheme(p.scheme);
      Animated.timing(fade, { toValue: 0, duration: 350, useNativeDriver: true }).start(() => {
        setCover(null);
        p.done();
      });
    }, 80);
  }, [fade]);

  useEffect(
    () =>
      registerSchemeSwitcher(async (s) => {
        let uri: string | null = null;
        try {
          uri = await captureScreen({ format: 'jpg', quality: 0.9, result: 'tmpfile' });
        } catch {
          uri = null;
        }
        await new Promise<void>((done) => {
          pending.current = { scheme: s, done };
          fade.setValue(1);
          setCover({ uri, bg: colors.background });
        });
      }),
    [fade],
  );

  // Sem foto (falhou), cobre com a cor de fundo do tema antigo e troca já.
  useEffect(() => {
    if (cover && !cover.uri) swap();
  }, [cover, swap]);

  return (
    <View style={{ flex: 1 }}>
      {children(themeKey, barScheme)}
      {cover ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade, backgroundColor: cover.uri ? 'transparent' : cover.bg }]}>
          {cover.uri ? (
            <Image source={{ uri: cover.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onLoad={swap} onError={swap} fadeDuration={0} />
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}
