# 0004. Runtime no React Native

- **Status**: proposto
- **Data**: 2026-12-01
- **Decisões de origem**: D15, D64, D109, D119, D152, D158, D159, D160, D162,
  D175, D184

## Contexto

No React Native não existe CSS: o estilo é um objeto passado à prop `style`. O
alanwind precisava decidir **quando** a string de classes do `look` vira esse
objeto: no build ou na execução. Essa escolha define a API, o cache, a
configuração do tema e como o app muda o esquema de cor sem precisar de
Provider. A fase 1 começa pelo React Native (D60) e o alvo de referência é o
Expo SDK 58 (D14).

## Decisão

**O React Native resolve as classes em runtime, com cache** (D15). O build fica
como otimização futura. A seção 3.2 do documento de visão exige que a função de
resolução seja pura e determinística (mesma entrada, mesma saída), o que
permite rodar o mesmo código em build mais tarde sem mudar a API.

O que isso implica, decidido em D## próprias:

- **API pública** (D158): `look(input, { context?, states? })` devolve o estilo
  e as props; sem `context`, lê o esquema e a janela naquele instante, sem
  reagir a mudanças. `useLook(input, states?)` reage às mudanças de contexto, é
  o que os componentes usam e é público já na fase 1.
- **Chave do cache** (D109): a faixa de tela (`compact`, `medium`, `expanded`),
  não a largura exata, mais o esquema de cor, a plataforma e o tema.
- **Limite do cache** (D109, D159): exatamente 500 entradas, com descarte das
  mais antigas (LRU). Cada entrada guarda o resultado de cada combinação de
  estados de interação já pedida, no máximo 16.
- **Unidades de tela** (D152): `w-screen`, `h-screen` e `size-screen` usam a
  janela (`useWindowDimensions`). Quando a IR do `look` tem unidade de tela, a
  chave do cache leva a janela exata; os demais `look` continuam só com a
  faixa.
- **Configuração sem plugin** (D119): `defineConfig` e `configure` vêm de
  `@alanwind/native`; o app chama `configure(config)` uma vez, no arquivo de
  entrada. Sem a chamada, os atalhos ficam desligados, com aviso em dev.
- **Avisos em dev** (D160): dev é `__DEV__`, o canal é `console.warn` e há um
  aviso por combinação de `look`, código e posição, mostrado quando o `look`
  entra no cache.
- **Esquema de cor** (D64, D162, D184): `setColorScheme('light' | 'dark' |
  'system')` funciona sem Provider e muda só um estado próprio do alanwind,
  igual no iOS, no Android e na web; não usa `Appearance.setColorScheme`, para
  não mexer em barra de status, teclado e alertas. Sem preferência do sistema e
  sem `setColorScheme`, o esquema é `light`.
- **Estado do módulo** (D175): `@alanwind/native` é publicado só em ESM, para
  um app nunca carregar duas cópias do estado do módulo (cache e `configure`).

## Alternativas consideradas

- **Transformar as classes em build (por exemplo com Babel)**: não foi
  escolhida para começar. O documento de visão (seção 3.3) registra que o
  runtime é bem mais simples e estável do que transformar `className` no build
  com Babel. O build segue como otimização futura (D15).
- **Chave de cache com a largura exata da tela**: descartada em favor da faixa
  (D109). A janela exata só entra na chave quando a IR tem unidade de tela
  (D152).
- **`Appearance.setColorScheme` para forçar o esquema**: descartada (D162), por
  mexer em barra de status, teclado e alertas.

## Consequências

- Positivas:
  - A configuração é simples: sem plugin no app React Native (D119) e sem
    Provider para o esquema (D64).
  - O mesmo código determinístico poderá rodar em build depois, como
    otimização, sem mudar a API (D15).
  - O cache limitado a 500 entradas (D109, D159) evita crescimento sem fim.
- Negativas / custos:
  - O trabalho de resolver o `look` acontece na execução do app; o cache é o
    que o amortiza.
  - O estado do módulo (cache, `configure`) obriga a publicar o `native` só em
    ESM (D175).
- O que isso obriga a fazer depois:
  - Manter a função de resolução pura e determinística, para a otimização em
    build continuar possível.
  - As specs `funcionamento-interno.md` e `emissor-native.md` carregam os
    detalhes (chave do cache, `look()` e `useLook()`); este ADR não os
    substitui.
  - Se o build virar o caminho, registrar a decisão e escrever um ADR novo que
    substitua este.
