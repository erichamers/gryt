# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

# Estrutura do código

- `src/core/`: base comum pequena (login, cliente Supabase, tema, componentes compartilhados, perfil, flags em `config/features.ts`).
- `src/modules/endurance/`: módulo de corrida.
- `src/modules/strength/`: módulo de força (musculação), recomeçado do zero em dez/2026. Telas ficam na pilha raiz (`src/navigation/RootStack.tsx`), por cima das abas. Ligado por `FEATURES.strength`.
- `src/navigation/`: pilha raiz e abas do app, que juntam os módulos. Um módulo aparece dentro de tela de outro só por `src/core/moduleSlots.tsx`.
- Módulos não importam um do outro. O app importa cada módulo só pelo `index.ts` dele. Módulos podem importar de `src/core`.
- `scripts/strength/build-catalog.mjs`: gera o catálogo de exercícios (`src/modules/strength/data/catalog.json`) a partir do ExerciseDB em pt-BR (rodar da raiz do repo). Animações (GIF) ficam no Cloudflare R2.

# Consistência de experiência (regra do Eric)

Toda tela, de qualquer módulo, segue a mesma navegação, o mesmo estilo e os mesmos fluxos. A corrida é a referência. Antes de criar ou mudar uma tela, abra a tela equivalente do outro módulo e repita o padrão.

- Voltar: sempre `BackButton` (`src/core/components/BackButton.tsx`, "‹") no canto superior esquerdo, inclusive em tela cheia e modal. Nunca fechar só tocando em área vazia. O voltar do Android também fecha.
- Topo: só o "‹" e, se houver, a ação principal em verde (Salvar, Finalizar). Sem menu "···".
- Excluir/descartar: botão vermelho de contorno no fim da página, com confirmação. Cópia agendada num dia: "Excluir" tira só daquele dia; na biblioteca: "Excluir treino" apaga o modelo.
- Agendar: só pelo "+" do dia no calendário. Cópia agendada é independente do modelo.
- Visual só pelo tema (`src/core/theme`) e pelo guia de marca: DM Mono nos números, Bebas Neue nos títulos, verde só como acento, laranja só para recorde.
- Sem textos de ajuda na interface. Componente que dois módulos usam vai para `src/core/components`.
- Toda mudança de tela é conferida no simulador, lado a lado com a tela irmã do outro módulo, antes de ser dada como pronta.
