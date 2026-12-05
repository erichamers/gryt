# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

# Estrutura do código

- `src/core/`: base comum pequena (login, cliente Supabase, tema, componentes compartilhados, perfil, flags em `config/features.ts`).
- `src/modules/endurance/`: módulo de corrida, foco atual. Código novo e limpo.
- `src/modules/strength/`: musculação, congelada e escondida na V1 (`FEATURES.strength = false`). Não refatorar sem pedido.
- `src/navigation/`: abas raiz do app, que juntam os módulos.
- Módulos não importam um do outro. O app importa cada módulo só pelo `index.ts` dele. Módulos podem importar de `src/core`.
- `scripts/strength/`: scripts avulsos da biblioteca de exercícios (rodar a partir da raiz do repo).
