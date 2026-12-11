import { useEffect, useState, type ComponentType } from 'react';
import { View } from 'react-native';
import { applyScheme } from './colors';
import { loadAppearancePref, resolveScheme, watchSystemScheme, type AppearancePref } from './appearance';

// Escolhe o tema antes de carregar o app: os módulos montam seus StyleSheet na carga, lendo `colors`.
// Por isso o App é carregado com require só depois de applyScheme.
export default function ThemeBoot() {
  const [App, setApp] = useState<ComponentType | null>(null);
  const [pref, setPref] = useState<AppearancePref | null>(null);

  useEffect(() => {
    loadAppearancePref().then((p) => {
      applyScheme(resolveScheme(p));
      setPref(p);
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      setApp(() => require('../../../App').default as ComponentType);
    });
  }, []);

  useEffect(() => (pref ? watchSystemScheme(pref) : undefined), [pref]);

  if (!App) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  return <App />;
}
