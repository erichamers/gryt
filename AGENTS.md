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

- Voltar: sempre `BackButton` (`src/core/components/BackButton.tsx`, "‹") no canto superior esquerdo, com o conteúdo começando em `insets.top`, inclusive em tela cheia e modal de tela cheia. Nunca fechar só tocando em área vazia. O voltar do Android também fecha. Folha de baixo (bottom sheet) é outro padrão: alça no topo, fundo escuro que fecha ao tocar, rótulo verde em DM Mono e ação no botão verde largo embaixo (ex.: `StepEditorSheet`, `RpeSheet`).
- Topo: o "‹" e, à direita, a ação da tela: texto verde (Salvar, Finalizar) ou ícone (compartilhar). Sem menu "···": ações de um item ficam no próprio item aberto (ex.: "Remover exercício", "Excluir etapa" em texto vermelho, com confirmação). Ação que começa algo (Iniciar, Enviar) é o botão verde largo fixo embaixo.
- Excluir/descartar: botão vermelho de contorno no fim da página, com confirmação. Cópia agendada num dia: "Excluir" tira só daquele dia; na biblioteca: "Excluir treino" apaga o modelo.
- Agendar: pelo "+" do dia no calendário ou pelo botão Agendar do treino da biblioteca (folha `ScheduleSheet` com o mês, um ou mais dias). Cópia agendada é independente do modelo.
- Visual só pelo tema (`src/core/theme`) e pelo guia de marca: DM Mono nos números, Bebas Neue nos títulos, verde só como acento, laranja só para recorde.
- Sem textos de ajuda na interface. Exceção: dica de primeira vez (`FirstTimeHint`), balão verde curto que aparece uma vez só e nunca mais volta. Componente que dois módulos usam vai para `src/core/components`.
- Toda mudança de tela é conferida no simulador, lado a lado com a tela irmã do outro módulo, antes de ser dada como pronta.
