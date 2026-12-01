# 037. Core: a mensagem do `AW301` mostra o ciclo inteiro

- **Status**: pronta (depois da 034)
- **Fase**: 1
- **Branch**: feature/core-atalhos-ciclo-na-mensagem
- **Depende de**: 034 (`validateShortcuts` e o `AW301`)
- **Paralelo com**: 029, 031, 032, 035 (ver "Observações": a 035 também
  pode mexer em `packages/core/src/shortcuts/`)
- **Spec**: `docs/specs/sintaxe.md` R77, R44, seção 6 (linha do `AW301` e
  notas de atalhos); `docs/specs/tema.md` R25, seção 7.3 (os três ciclos);
  `docs/specs/funcionamento-interno.md` R40
- **Decisões**: D202, D101, D144, D7

## Objetivo
A mensagem do `AW301` passa a listar o ciclo inteiro de atalhos, começando
e terminando no atalho do diagnóstico (`a -> b -> c -> a`), em vez de só
dois nomes (R77, D202). Atalho que usa a si mesmo dá `a -> a`.

## Escopo
- Faz:
  - Em `validateShortcuts`, a busca do ciclo devolve, além da referência
    que fecha o ciclo (a da `position`, como hoje), o **caminho** de nomes
    do atalho até voltar a ele. Esse caminho vai como argumento do
    `AW301`.
  - No catálogo, a mensagem do `AW301` monta o ciclo a partir do caminho:
    os nomes ligados por ` -> `, do atalho do diagnóstico até ele mesmo,
    seguindo o modelo da seção 6 (`...: {ciclo}.`). O texto em volta
    continua em inglês (D7), como as outras mensagens do catálogo.
- Não faz:
  - Mudar quem recebe `AW301`, a `position`, a `origin`, a ordem dos
    diagnósticos ou a lista de atalhos válidos (034).
  - Mudar o atalho fora do ciclo que usa um atalho do ciclo: ele continua
    válido na carga, sem `AW301` (decisão da orquestração na 034); o erro
    dele aparece na expansão (035), que esta tarefa não testa.
  - Mexer nas outras mensagens do catálogo (`AW302`, `AW304`...).

## Arquivos permitidos
- Implementador:
  - `packages/core/src/shortcuts/validate-shortcuts.ts`
  - `packages/core/src/diagnostics/catalog.ts` (só a entrada `AW301`)
- QA: `packages/core/test/shortcuts-validation.test.ts` (só um bloco
  `describe` novo com os casos desta tarefa; os casos da 034 não mudam).

## Critérios de aceite
- [ ] Com `{ a: 'b pad-2', b: 'c', c: 'a' }`, o `AW301` de `a` tem a
      mensagem terminando em `: a -> b -> c -> a.`, o de `b` em
      `: b -> c -> a -> b.` e o de `c` em `: c -> a -> b -> c.` (R77).
- [ ] Com `{ a: 'a' }`, a mensagem do `AW301` termina em `: a -> a.` (R77).
- [ ] Os testes da 034 em `shortcuts-validation.test.ts` continuam passando
      sem mudança (mesmos códigos, nomes, posições e atalhos válidos).
- [ ] `validateShortcuts` continua sem lançar exceção para nenhuma entrada,
      inclusive o ciclo de 200 atalhos da 034.
- [ ] `pnpm test`, `pnpm typecheck`, `biome ci` e Knip passam.
- [ ] Todo valor esperado nos testes vem da R77, nunca da saída da
      implementação (skill `teste-de-ouro`).

## Casos que o QA deve cobrir
Pelo `validateShortcuts`, procurando cada `AW301` pelo `origin.shortcut`.
O que a R77 fixa é o ciclo, não o resto do texto (R40): o QA confere só que
a `message` **termina** em `: {ciclo}.`, com o ciclo exato abaixo, e não
compara o começo da frase.

- **Ciclo de 2** (R77, `tema.md` 7.3): `{ a: 'b', b: 'a' }` → `a`:
  `a -> b -> a`; `b`: `b -> a -> b`.
- **Ciclo de 3, cada atalho na sua rotação** (R77, exemplo da própria
  regra): `{ a: 'b pad-2', b: 'c', c: 'a' }` → `a`: `a -> b -> c -> a`;
  `b`: `b -> c -> a -> b`; `c`: `c -> a -> b -> c`.
- **Auto-referência** (R77): `{ a: 'a' }` → `a -> a`; `{ a: 'hover(a)' }`
  → `a -> a` (atalho dentro de variante conta, R44).
- **Ciclo passando por variante** (R44, R77): `{ a: 'hover(b)', b: 'a' }`
  → `a`: `a -> b -> a`; `b`: `b -> a -> b`.
- **Atalho fora do ciclo que usa um atalho do ciclo** (decisão da
  orquestração na 034): `{ a: 'b', b: 'a', d: 'a pad-4' }` → só `a` e `b`
  têm `AW301` (com `a -> b -> a` e `b -> a -> b`); `d` não tem diagnóstico
  e está na lista de válidos; nenhuma mensagem cita `d`. O mesmo com
  `{ a: 'a', d: 'a' }`: só `a` tem `AW301` (`a -> a`).
- **Ciclo longo** (R77): o ciclo de 200 atalhos da 034 (`s0` usa `s1`...,
  `s199` usa `s0`) → a mensagem de `s0` termina em
  `: s0 -> s1 -> ... -> s199 -> s0.`, com os 201 nomes; a de `s5` começa o
  ciclo em `s5` e termina em `s5`
  (`: s5 -> s6 -> ... -> s199 -> s0 -> ... -> s4 -> s5.`).
- **Classe comum antes do atalho** (R77): `{ a: 'pad-2 b', b: 'a' }` → `a`:
  `a -> b -> a` (classes que não são atalho não entram no ciclo).

## Observações
- **Arquivos vizinhos da 035**: a 035 tem permissão em
  `packages/core/src/shortcuts/**`. Se ela também editar
  `validate-shortcuts.ts` e entrar antes, a sessão principal atualiza a
  branch e resolve o conflito antes do revisor.
- **R40 e R77**: a R40 da `funcionamento-interno.md` diz que a `message` não
  é contrato e que os testes de ouro não comparam o texto; a R77 torna o
  ciclo dentro da mensagem obrigatório. A tarefa lê a R77 como exceção só
  para o trecho do ciclo: o QA confere o final `: {ciclo}.` e nada mais da
  frase. Se o Alan decidir outra coisa (ver README, "Perguntas em aberto"),
  a tarefa muda antes do QA.
- **Atalho em mais de um ciclo** (ex.: `{ a: 'b c', b: 'a', c: 'a' }`): a
  R77 não diz qual ciclo mostrar. Até a resposta do Alan (ver README,
  "Perguntas em aberto"), o QA não fixa o ciclo nesse caso; confere só que
  a mensagem começa e termina em `a` e que cada passo `x -> y` do ciclo é
  um atalho que `x` de fato usa.
