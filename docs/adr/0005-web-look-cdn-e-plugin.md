# 0005. Web: `look`, CDN e plugin de build

- **Status**: proposto
- **Data**: 2026-12-01
- **Decisões de origem**: D4, D42, D55, D56, D65

## Contexto

Na web, o alanwind precisava de um jeito de ligar a prop `look` ao CSS, que
funcione com React e também sem React (HTML puro, Vue, Svelte, Astro). O
`look` usa variantes agrupadas como `hover(bg-raised shadow-md)`, com espaço e
parênteses, que não existem como nome de classe de CSS comum. A decisão
também precisava respeitar a regra de "uma só forma" de escrever (D18) e a
distribuição por npm (D56). A D4 já tinha escolhido o plugin de build e a CDN
como primeiras entregas para a web.

## Decisão

- **`look` em todo lugar** (D42): `<Box look="...">` no React Native e no
  React na web, e `<div look="...">` no HTML puro. Não existe `class` como
  segunda forma. O suporte a HTML puro fica, como caso de menor prioridade.
- **CDN é um script** (D55, que ajusta a D4): um script pequeno lê os atributos
  `look` da página, gera o CSS no navegador e liga aos elementos. É indicado
  para testar e para páginas simples. O script deve ficar no `<head>`, para
  evitar o "pisca" do visual.
- **O plugin de build é o caminho de produção** (D55): gera só o CSS usado
  antes de publicar. No HTML puro, ele reescreve o `look` por uma classe
  gerada (por exemplo `class="aw-x7f2"`) no HTML final, e o CSS usa essa
  classe (D65). No código-fonte continua existindo só o `look`. O script da
  CDN faz o equivalente no navegador.
- **Instalação por npm também** (D56): `npm install alanwind` serve para
  qualquer projeto com bundler. Os componentes (`Box`, `Text` etc.) são para
  React e React Native; Vue, Svelte, Astro e HTML com Vite usam o atributo
  `look` com o plugin de build. Sem npm, vale a CDN.

## Alternativas consideradas

- **CSS pré-gerado como entrega da CDN**: era a ideia da D4, descartada pela
  D55, porque um CSS pré-gerado sozinho não consegue ler o `look`. Um arquivo
  de CSS só com as classes simples continua como extra opcional ainda sem
  decisão (seção 4 do documento de visão).
- **`class` como segunda forma no HTML**: descartada (D42), por ferir a regra
  de uma só forma óbvia (D18).
- **Componentes apenas para React**: descartada (D56); o atributo `look` com
  o plugin de build cobre outros frameworks e o HTML puro.

## Consequências

- Positivas:
  - Uma só sintaxe (`look`) em React Native, React na web e HTML puro (D42).
  - A produção gera só o CSS usado (D55), e a variante agrupada funciona em
    qualquer lugar (D65).
  - Quem não usa npm ainda tem a CDN (D55, D56).
- Negativas / custos:
  - `look` não é atributo padrão do HTML: navegadores ignoram, mas validadores
    podem reclamar (D42).
  - A CDN gera o CSS no navegador, por isso é só para testes e páginas simples
    (D55), e o script precisa ficar no `<head>`.
  - Dois caminhos web para manter (script e plugin), que precisam produzir o
    mesmo resultado (D65).
- O que isso obriga a fazer depois:
  - Spec do emissor de CSS (`emissor-css.md`), do plugin de build e do script
    da CDN, inclusive como o script observa mudanças na página (seção 9 do
    documento de visão).
  - O plugin e a CDN dependem só do emissor `css` e, por ele, do `core`
    (regra de dependência do ADR 0002); a borda mostra os diagnósticos.
  - Pacotes `vite-plugin` e `cdn` na estrutura do monorepo (ADR 0001), nomes
    npm pela D68.
