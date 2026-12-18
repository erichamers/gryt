# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

# Estrutura do código

- `src/core/`: base comum pequena (login, cliente Supabase, tema, componentes compartilhados, perfil, flags em `config/features.ts`).
- `src/modules/endurance/`: módulo de corrida.
- `src/modules/strength/`: módulo de força (musculação), recomeçado do zero em dez/2026. Telas ficam na pilha raiz (`src/navigation/RootStack.tsx`), por cima das abas. Liberado para todos.
- Biblioteca do treinador: grupos "Meus" e "Alunos" (coluna `for_students` em `workouts` e `strength_workouts`; chips `LibraryGroupChips`). Treino montado ou importado para aluno vai para "Alunos"; o "+" do dia abre em "Alunos" no calendário do aluno.
- `src/modules/coach/`: módulo de treinador (aba Alunos, convite por link, aceitar convite, treinador no Perfil). Liberado por conta (`beta_features` 'coach'). O treinador abre o calendário do aluno com as telas da corrida e da força recebendo `student` (`StudentRef` de `src/core/coach.ts`); os dados do aluno passam só pelas funções `coach_*` do banco.
- `src/navigation/`: pilha raiz e abas do app, que juntam os módulos. Um módulo aparece dentro de tela de outro só por `src/core/moduleSlots.tsx`.
- Módulos não importam um do outro. O app importa cada módulo só pelo `index.ts` dele. Módulos podem importar de `src/core`.
- `scripts/strength/build-catalog.mjs`: gera o catálogo de exercícios (`src/modules/strength/data/catalog.json`) a partir do ExerciseDB em pt-BR (rodar da raiz do repo). Animações (GIF) ficam no Cloudflare R2.

# Consistência de experiência (regra do Eric)

Toda tela, de qualquer módulo, segue a mesma navegação, o mesmo estilo e os mesmos fluxos. A corrida é a referência. Antes de criar ou mudar uma tela, abra a tela equivalente do outro módulo e repita o padrão.

- Voltar: sempre `BackButton` (`src/core/components/BackButton.tsx`, "‹") no canto superior esquerdo, com o conteúdo começando em `insets.top`, inclusive em tela cheia e modal de tela cheia. Nunca fechar só tocando em área vazia. O voltar do Android também fecha. Folha de baixo (bottom sheet) é outro padrão, sempre com `BottomSheet` (`src/core/components/BottomSheet.tsx`; lista dentro usa `SheetScrollView`): alça no topo, fecha ao deslizar para baixo, fundo escuro que fecha ao tocar, rótulo verde em DM Mono e ação no botão verde largo embaixo (ex.: `StepEditorSheet`, `ScheduleSheet`).
- Topo: o "‹" e, à direita, a ação da tela: texto verde (Salvar, Finalizar) ou ícone (compartilhar). Sem menu "···": ações de um item ficam no próprio item aberto (ex.: "Remover" no exercício aberto, "Excluir etapa" em texto vermelho, com confirmação; "Trocar" cinza no lugar do progresso do exercício aberto no treino). Exceção (Eric, 17/12): card da biblioteca (corrida e força) tem ☰ cinza à direita que abre folha com Agendar, Mover para Meus/Alunos (só treinador) e Excluir treino (`LibraryItemSheet`, `src/core/components/LibraryItemMenu.tsx`); o treino aberto da biblioteca não tem Agendar nem Excluir treino. Ação que começa algo (Iniciar, Enviar) é o botão verde largo fixo embaixo.
- Excluir/descartar: botão vermelho de contorno no fim da página (`DangerButton`, `src/core/components/DangerButton.tsx`), com confirmação. Cópia agendada num dia: "Excluir" tira só daquele dia; na biblioteca: "Excluir treino" no ☰ do card apaga o modelo.
- Agendar: pelo "+" do dia no calendário ou pelo Agendar do ☰ do card da biblioteca (folha `ScheduleSheet` com o mês, um ou mais dias). Cópia agendada é independente do modelo.
- Visual só pelo tema (`src/core/theme`) e pelo guia de marca: DM Mono nos números, Bebas Neue nos títulos, verde só como acento, laranja só para recorde.
- Tema claro e escuro: nunca cor fixa. Verde como texto = `colors.primaryText`; barra/linha de gráfico = `colors.primaryGraphic`; contorno ativo = `colors.primaryBorder`; texto sobre o verde = `colors.onPrimary`; rótulo de card (CARGA, SEMANA) termina com `...labelTag`; recorde em texto = `colors.highlightText`. `colors.primary` só como preenchimento. Estilos sempre com `themedStyles(() => ({...}))` (de `src/core/theme/themedStyles`), nunca `StyleSheet.create` lendo `colors`: a troca de tema refaz os estilos sem recarregar o app. Constante de módulo com cor vira getter ou função. Imagens de compartilhar e login usam `darkColors`. Toda tela nova é conferida nos dois temas (Perfil > Aparência do app).
- Sem textos de ajuda na interface. Exceção: dica de primeira vez (`FirstTimeHint`), balão verde curto que aparece uma vez só e nunca mais volta. Componente que dois módulos usam vai para `src/core/components`.
- Data acima do título: sempre `formatDayLine` (`src/core/format/dayLine.ts`, "QUARTA, 10 DEZ · 07:12", ano só se não for o atual) com `headings.dayLine`. Dia dentro de frase ou aviso: `formatDayText` ("quarta, 10 de dezembro").
- Títulos: `headings.tabTitle` (44) no topo das abas Treinos, Calendário e Perfil; a Home mostra o logo. `headings.screenTitle` (40) em toda tela empilhada, inclusive o nome do treino nos montadores.
- Botão verde largo: estilos de `src/core/components/PrimaryButton.tsx` (altura 52, canto 14, DM Sans Medium 17), em tela, folha e card. Desabilitado = opacidade 0,35.
- Excluir: botão vermelho de contorno no fim (canto 14, DM Sans 15), também "Excluir conta" no Perfil. Nada sai deslizando o item nem com toque longo. Exceção (Eric, 17/12): série no treino de força sai deslizando a linha para a esquerda (lixeira sobre fundo vermelho, `SwipeToRemove`). Cópia agendada confirma com "Excluir do dia?"; treino da biblioteca "Excluir treino?"; corrida "Excluir corrida?".
- Sair com alterações não salvas: listener `beforeRemove` com "Descartar alterações?", para o "‹", o gesto de borda e o voltar do Android.
- Erro: `Alert.alert('Não foi possível [ação].')`, sem título e sem "tente de novo".
- Toque em card, linha ou botão: opacidade 0,7. Linha do Perfil que abre outra tela: `ProfileRow`. Botão verde fixo embaixo: margem `insets.bottom + spacing.md`.
- Distância: corrida feita sempre com 2 casas (`formatKm`, "9,02"), inclusive no calendário; distância planejada com `formatPlannedKm` (exata igual às etapas, "9 km"; estimada "~9,0 km"). Tabela longa: `TableRow` (zebra). Lista vazia: `headings.empty`.
- Toda mudança de tela é conferida no simulador, lado a lado com a tela irmã do outro módulo, antes de ser dada como pronta.
