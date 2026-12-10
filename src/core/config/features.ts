import { useEffect, useState } from 'react';
import { supabase } from '../supabase';

// Liga/desliga módulos inteiros do app.
// Força (musculação): em teste. Liga no simulador (dev) e nas contas listadas em beta_features.
// Para liberar para todos, troque RELEASED.strength para true.
export type Feature = 'strength' | 'coach';

// Treinador: só para contas liberadas à mão (beta_features 'coach').
const RELEASED: Record<Feature, boolean> = { strength: true, coach: false };

// Por conta: trocar de conta não herda o que a anterior tinha.
let cache: { userId: string; features: Set<string> } | null = null;

async function loadBeta(): Promise<Set<string>> {
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return new Set();
  if (cache?.userId === userId) return cache.features;
  try {
    // A RLS já limita às linhas da própria conta; o filtro deixa isso explícito.
    const { data } = await supabase.from('beta_features').select('feature').eq('user_id', userId);
    cache = { userId, features: new Set((data ?? []).map((r: { feature: string }) => r.feature)) };
  } catch {
    return new Set();
  }
  return cache.features;
}

export function useFeature(f: Feature): boolean {
  const [on, setOn] = useState(RELEASED[f] || __DEV__);
  useEffect(() => {
    if (on) return;
    loadBeta().then((s) => setOn(s.has(f)));
  }, [f, on]);
  return on;
}
