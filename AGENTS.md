# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

# Estrutura do código

- `src/core/`: base comum pequena (login, cliente Supabase, tema, componentes compartilhados, perfil, flags em `config/features.ts`).
- `src/modules/endurance/`: módulo de corrida.
- `src/modules/strength/`: módulo de força (musculação), recomeçado do zero em dez/2026. Telas ficam na pilha raiz (`src/navigation/RootStack.tsx`), por cima das abas. Ligado por `FEATURES.strength`.
- `src/navigation/`: pilha raiz e abas do app, que juntam os módulos. Um módulo aparece dentro de tela de outro só por `src/core/moduleSlots.tsx`.
- Módulos não importam um do outro. O app importa cada módulo só pelo `index.ts` dele. Módulos podem importar de `src/core`.
- `scripts/strength/build-catalog.mjs`: gera o catálogo de exercícios (`src/modules/strength/data/catalog.json`) a partir do ExerciseDB em pt-BR (rodar da raiz do repo). Animações (GIF) ficam no Cloudflare R2.
