# ADR 0008 · Validação inicial da governança

**Proposta de 2026-12-15 UTC.** A implementação está na branch separada `agente/T-0050-governanca`, filha do [PR 1](https://github.com/aloirr/Arturo/pull/1). A árvore da aplicação conserva os controles existentes até a integração autorizada.

## Problema

O primeiro lote traz os Guardiões, mas o manifesto da aplicação só chega no PR 2. Rodar o pnpm na raiz do primeiro lote pode falhar ou usar o manifesto de uma pasta superior.

## Decisão proposta

No clone da proposta, configure `git config core.hooksPath .githooks`. Para conferir o primeiro lote, use `pnpm --dir .githooks check` a partir da raiz, com Node 24 e pnpm 11.25.0. O manifesto em `.githooks` usa os testes do Node e não tem dependências externas. A verificação inicial aceita apenas os caminhos da governança e o README.

O arquivo `.githooks/pnpm-workspace.yaml` define a própria pasta como raiz da verificação inicial. Assim, um clone dentro de outro projeto não herda as dependências do workspace superior. No ensaio de regressão, a conferência direta e o envio local precisam passar mesmo se o projeto superior declarar uma dependência interna ausente. Os arquivos e diretórios desse projeto devem permanecer intactos.

O hook seleciona o manifesto pelo commit e confere o arquivo local antes de chamar o pnpm. Na verificação inicial, também confere a definição do workspace em `.githooks`. Com `package.json` na raiz da revisão, exige `pnpm check` na aplicação. Se o manifesto da aplicação já existiu ou o workspace está presente, a ausência desse arquivo bloqueia o envio. Uma falha da suíte interrompe o envio.

O hook exige uma cópia limpa no mesmo commit antes e depois da execução. Cada referência criada ou atualizada precisa apontar para o commit em avaliação. O destino `main` segue bloqueado, inclusive para exclusões. Os ensaios usam repositórios descartáveis em disco. Nenhum deles constitui autorização para publicar ou integrar.

## Reversão

Enquanto a proposta está em revisão, mantenha o checkout da aplicação em sua branch de origem. Se a mudança for integrada e precisar de reversão, prepare um novo PR de governança e repita as provas no SHA correspondente. Preserve os Guardiões e o histórico.
