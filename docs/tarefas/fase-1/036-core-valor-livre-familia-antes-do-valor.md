# 036. Core: valor livre confere a família antes do valor

- **Status**: pronta (depois da 025 e da 028)
- **Fase**: 1
- **Branch**: feature/core-valor-livre-familia
- **Depende de**: 025 (registro com `findFreeForms`, uma lista de formas
  livres por família); 028 (o resolvedor passa a resolver os itens de dentro
  das variantes, onde o `AW008` também tem de sair)
- **Paralelo com**: 033, 034 (ver "Observações": a 033 e a 035 também mexem
  em `resolve/resolve-items.ts`)
- **Spec**: `docs/specs/sintaxe.md` R18, R19, R21 a R23, R50, R54, R70, R74;
  seção 6 (tabela de `AW008` e `AW009`, notas de valores livres e de
  sugestões da D188); seção 7.6 (linhas de `AW007`, `AW008` e `AW009`)
- **Decisões**: D197, D192, D188, D127, D118, D105, D30

## Objetivo
No `família=valor`, conferir a família antes do valor (R74): `=` em família
que não aceita dá `AW009` com qualquer valor, família desconhecida dá
`AW101`, e `AW008` fica só para valor inválido em família que aceita `=`.
Para isso o parser deixa de julgar o valor e passa o texto cru ao
resolvedor; quem decide é o registro do vocabulário (fonte única).

## Escopo
- Faz:
  - **Parser** (`parser/parse-look.ts`): no `família=valor`, continua só com
    a parte sintática: `AW007` para família vazia, valor vazio ou mais de um
    `=` (seção 7.6: `w=`, `=50`). Fora isso, entrega ao resolvedor o item
    livre com a família, o **texto cru** depois do `=` e a posição, sem
    nenhum diagnóstico de valor. O parser NÃO emite mais `AW008`.
  - **Árvore** (`parser/syntax-tree.ts`): no nó livre (`kind: 'free'`), o
    campo `value` passa a ser `string` (o texto cru depois do `=`). O
    comentário de `ParseResult.diagnostics` deixa de citar o `AW008`.
  - **Remover** `parser/free-value.ts` do parser: `NUMERIC_FAMILIES` e
    `isNumericFamily` são apagados (a lista de famílias que aceitam número
    ou cor já está no registro, em `accepts` de cada forma livre). A
    classificação léxica do valor (`classifyFreeValue`), a mensagem própria
    (`describeInvalidValue`) e a sugestão óbvia (`suggestFreeValue`) mudam,
    sem mudar o comportamento, para `vocabulary/free-value.ts`, junto do
    tipo `FreeValue` (hoje em `parser/syntax-tree.ts`).
  - **Resolvedor** (`resolve/resolve-items.ts`), nesta ordem (R74):
    1. `findFreeForms(família)` vazio: se `isFamily(família)`, `AW009` sem
       sugestão (R70); se não, `AW101` com a sugestão da R51 sobre as
       famílias livres, como hoje. O valor não é olhado.
    2. A família aceita `=`: classificar o texto cru. Se não for um valor
       livre (R18, R54) ou se nenhuma forma da família aceitar o tipo dele
       (número, `%`, negativo, cor; R19, R21), `AW008` com os argumentos e a
       sugestão que o parser dava hoje: mensagem própria para vírgula, ponto
       inicial e tom da paleta; sugestão só nos casos óbvios (`10,5` →
       `10.5`, `.5` → `0.5`) (D188).
    3. Depois, o `reject` da forma (ex.: opacidade fora da escala), como
       hoje.
  - Os arquivos de família em `vocabulary/` que importam `FreeValue` só
    trocam a linha do import.
- Não faz: mudar quais famílias aceitam `=` ou que valores cada uma aceita
  (`022` a `027`); sugestão no `AW009` (R70, D192); mensagens novas no
  catálogo (`011`); `AW101` de classe sem `=`.

## Arquivos permitidos
- Implementador:
  - `packages/core/src/parser/parse-look.ts`
  - `packages/core/src/parser/syntax-tree.ts`
  - `packages/core/src/parser/free-value.ts` (apagar)
  - `packages/core/src/vocabulary/free-value.ts` (novo)
  - `packages/core/src/vocabulary/types.ts` e os demais
    `packages/core/src/vocabulary/*.ts` (só o import de `FreeValue`)
  - `packages/core/src/resolve/resolve-items.ts`
- QA:
  - `packages/core/test/parser-syntax.test.ts` (os casos de `AW008` saem
    do parser; os de valor válido passam a esperar o texto cru)
  - `packages/core/test/resolve-unknown.test.ts`
  - `packages/core/test/free-value.test.ts` (novo, casos desta tarefa pelo
    `resolveLook`)
  - `packages/core/test/vocabulary-typography.test.ts` (os casos
    `align=left` e `font=mono`, deixados de fora por falta de regra, entram
    agora)
  - `packages/core/test/vocabulary-color.test.ts`,
    `packages/core/test/vocabulary-sizing.test.ts`,
    `packages/core/test/vocabulary-spacing.test.ts` (só se algum caso de
    `#fff` em família numérica, como `pad=#fff` ou `w=#fff`, passar a
    falhar: o esperado é `AW008`, R74)

## Critérios de aceite
- [ ] `NUMERIC_FAMILIES` e `isNumericFamily` não existem mais em
      `packages/core/src`. Este comando não acha nada:
      `grep -rn "NUMERIC_FAMILIES\|isNumericFamily" packages/core/src`.
- [ ] Nada em `packages/core/src/parser/` lista nomes de família nem importa
      de `vocabulary/`.
- [ ] `parseLook` nunca emite `AW008`, `AW009` nem `AW101`; `AW007` continua
      no parser.
- [ ] Exemplos da R74, pelo `resolveLook` com o tema padrão: `align=left` →
      vazia e `AW009[0,10)`; `font=mono` → vazia e `AW009[0,9)`;
      `weight=600` → vazia e `AW009[0,10)`; `foo=abc` → vazia e
      `AW101[0,7)`; `w=10rem` → vazia e `AW008[0,7)`.
- [ ] Todas as linhas de `AW007`, `AW008` e `AW009` da seção 7.6 dão a saída
      e os diagnósticos exatos.
- [ ] Os valores livres válidos das seções 7 e 5 continuam com a mesma IR.
- [ ] `pnpm test`, `pnpm typecheck`, `biome ci` e Knip passam (sem export
      nem arquivo sobrando de `parser/free-value.ts`).
- [ ] R76 (D200) também para os erros do parser: variante descartada
      inteira (`AW004` ou `AW202`) só gera o diagnóstico da variante; os
      erros de sintaxe de dentro (`AW003`, `AW006`, `AW007`, `AW010`) não
      saem. Como o parser não sabe se a variante é conhecida, quem descarta
      esses diagnósticos é o resolvedor (ampliação pedida pelo revisor da
      028; decisão da orquestração).
- [ ] Todo valor esperado nos testes vem da spec (`sintaxe.md`), nunca da
      saída da implementação (skill `teste-de-ouro`).

## Casos que o QA deve cobrir
Pelo `resolveLook`, com o tema padrão, posições `[início,fim)`:

- **Família que não aceita `=`, qualquer valor** (R74, R21, R70; sem
  sugestão):
  - `align=left` → `AW009[0,10)`; `font=mono` → `AW009[0,9)`;
    `weight=600` → `AW009[0,10)` (seção 7.6).
  - Valor que seria inválido mesmo numa família que aceita `=` não muda o
    código: `align=10rem` → `AW009[0,11)`; `weight=10,5` →
    `AW009[0,11)`; `font=#fff` → `AW009[0,9)`.
- **Família desconhecida** (R74): `foo=abc` → `AW101[0,7)`; `foo=600` →
  `AW101[0,7)`; `foo=10rem` → `AW101[0,9)`; `foo=#fff` → `AW101[0,8)`.
  Não conferir o texto da sugestão (a spec não dá exemplo).
- **Família que aceita `=`, valor inválido** (R74, R18, R19, R22, R23, R54,
  seção 7.6 e notas da D188): `w=10rem` → `AW008[0,7)`; `w=-5` →
  `AW008[0,4)`; `bg=#12` → `AW008[0,6)`; `bg=#e11d4880/50` →
  `AW008[0,15)`; `bg=#e11d48/30` → `AW008[0,13)`; `w=10,5` →
  `AW008[0,6)` com sugestão `w=10.5`; `w=.5` → `AW008[0,4)` com sugestão
  `w=0.5`; `bg=red-40` → `AW008[0,9)`; `w=10.`, `w=1.2.3`, `w=5%%`,
  `w=#ggg` → `AW008`; hex em família de tamanho (`w=#fff`, `pad=#fff`) →
  `AW008`; opacidade com zero à esquerda (`bg=#FFF/050`) → `AW008`; número
  não finito (`w=` seguido de 1000 dígitos) → `AW008[0,1002)`.
- **Sintaxe continua no parser** (seção 7.6): `w=` → `AW007[0,2)`; `=50` →
  `AW007[0,3)`.
- **Parser** (`parseLook`): `align=left`, `foo=abc` e `w=10rem` dão um item
  livre com o texto cru (`left`, `abc`, `10rem`) e a posição do item
  inteiro, sem diagnóstico.
- **Vários itens e variantes** (R42, R50):
  - `foo w=10rem bar` → `AW101[0,3)`, `AW008[4,11)`, `AW101[12,15)`.
  - `pad-4 hover(w=10rem pad-2) row` → `pad-4` e `row` valem, `pad-2` vale
    sob `[hover]` e `AW008[12,19)`.
  - `hover(align=left)` → só `AW009[6,16)` (variante esvaziada por erro
    interno só gera o erro interno, notas da D188).
- **Variante descartada inteira** (R76, D200): `hoover(w=10rem)` → só
  `AW004[0,15)`; `dark(light(w=10rem))` → só `AW202[5,19)`; `hoover(w=)` →
  só `AW004[0,10)`; `hoover(dark())` → só `AW004[0,14)`;
  `dark(light(hover:x))` → só `AW202[5,19)`.
- **Valores válidos seguem iguais**: as linhas de valor livre da seção 7
  (`w=137`, `w=50%`, `margin-top=-8`, `bg=#e11d48/50`, `bg=#fff`,
  `bg=#e11d4880`, `border=3`...) com a IR traduzida pelo `tema.md`.

## Observações
- **Ordem de integração**: a 028, a 033 e a 035 também editam
  `resolve/resolve-items.ts`. Esta tarefa entra depois da 028; se a 033 ou a
  035 entrarem antes, a sessão principal atualiza a branch e resolve o
  conflito antes do revisor.
- **Variante descartada com valor livre inválido dentro**
  (`hoover(w=10rem)`, `dark(light(w=10rem))`): só sai o erro da variante
  (`AW004` ou `AW202`), sem `AW008` de dentro (R76, D200). O QA cobre os
  dois casos.
