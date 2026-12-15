# ADR 0008 · Validação inicial da governança

**Proposta de 2026-12-15 UTC.** A implementação está na branch separada `agente/T-0050-governanca`, filha do [PR 1](https://github.com/aloirr/Arturo/pull/1). A árvore da aplicação conserva os controles existentes até a integração autorizada.

## Problema

O primeiro lote traz os Guardiões, mas o manifesto da aplicação só chega no PR 2. Rodar o pnpm na raiz do primeiro lote pode falhar ou usar o manifesto de uma pasta superior.

## Decisão proposta

No clone da proposta, configure `git config core.hooksPath .githooks`. Para conferir o primeiro lote, use `pnpm --dir .githooks check` a partir da raiz, com Node 24 e pnpm 11.25.0. O manifesto local aos hooks usa os testes do Node e não tem dependências externas. O mapa aceita apenas os caminhos da governança e o README inicial.

Quando existe `package.json` na raiz, o hook exige `pnpm check` na aplicação. Se o manifesto da aplicação já existiu ou o workspace está presente, a ausência desse arquivo bloqueia o envio antes de chamar o pnpm. Uma falha da suíte interrompe o envio.

O hook exige uma cópia limpa no mesmo commit antes e depois da execução. Cada referência enviada precisa apontar para o commit em avaliação. O destino `main` segue bloqueado. Os ensaios usam repositórios descartáveis em disco. Nenhum deles constitui autorização para publicar ou integrar.

## Reversão

Enquanto a proposta está em revisão, mantenha o checkout da aplicação em sua branch de origem. Se a mudança for integrada e precisar de reversão, prepare um novo PR de governança e repita as provas no SHA correspondente. Preserve os Guardiões e o histórico.
