import { useEffect, useState } from 'react';
import { supabase } from '../supabase';

// Liga/desliga módulos inteiros do app.
// Força (musculação): em teste. Liga no simulador (dev) e nas contas listadas em beta_features.
// Para liberar para todos, troque RELEASED.strength para true.
export type Feature = 'strength';

const RELEASED: Record<Feature, boolean> = { strength: false };

let cache: Set<string> | null = null;

async function loadBeta(): Promise<Set<string>> {
  if (cache) return cache;
  try {
    const { data } = await supabase.from('beta_features').select('feature');
    cache = new Set((data ?? []).map((r: { feature: string }) => r.feature));
  } catch {
    cache = new Set();
  }
  return cache;
}

export function useFeature(f: Feature): boolean {
  const [on, setOn] = useState(RELEASED[f] || __DEV__ || !!cache?.has(f));
  useEffect(() => {
    if (on) return;
    loadBeta().then((s) => setOn(s.has(f)));
  }, [f, on]);
  return on;
}
