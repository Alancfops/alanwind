# ADRs do alanwind

Registros de decisões de arquitetura. Só nascem de decisões já registradas em
`../00-visao-e-decisoes.md`. Ver a skill `escrever-adr`.

| Número | Título | Status |
|---|---|---|
| [0001](0001-typescript-e-monorepo.md) | TypeScript e monorepo | aceito |
| [0002](0002-core-ir-e-emissores.md) | Core puro, IR e emissores | aceito |
| [0003](0003-jest-nos-componentes-react-native.md) | Jest nos componentes React Native | aceito |
| [0004](0004-runtime-no-react-native.md) | Runtime no React Native | proposto |
| [0005](0005-web-look-cdn-e-plugin.md) | Web: `look`, CDN e plugin de build | proposto |

## Relações entre ADRs

- O 0003 **ajusta parcialmente** o 0001: o Jest nos componentes React Native
  complementa a escolha de ferramentas de teste do 0001 (D114 ajusta a D69). O
  resto do 0001 continua valendo.
- O 0004 e o 0005 se apoiam no 0002 (core puro, IR e emissores): o runtime do
  React Native e a web são bordas sobre o mesmo `core`.
