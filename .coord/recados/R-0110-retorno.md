# R-0110 · Retorno dos ensaios de acesso

Em 2026-12-16 UTC, a gerência registra o retorno dos lotes de implementação, testes e governança ao [pedido inicial](R-0110.md). Vínculo com [T-0116](../tarefas/T-0116.md).

A revisão de produto `8d49e4e128835b7cedc640d866fe3005d15222a743f85ebe669c01ad9490e0e5` passou em `pnpm validar:versao`. Foram 65 testes unitários, 15 de navegador e 6 de integração. A assinatura da 0.8.0 foi de ensaio. O processo de e-mail do pacote respondeu pelo socket Unix com o provedor simulado. O teste de retorno ao login revelou uma mudança tardia de foco. Após a correção o campo de e-mail preservou o valor durante a digitação da senha.

O ensaio adicional conferiu a assinatura da entrega anterior da issue 57, migrou uma cópia em PostgreSQL 16.16 e confirmou o primeiro acesso com a origem HTTPS simulada. Conferiu a revogação da sessão anterior e a preservação do titular, do projeto, da nota e de sua revisão. Um terceiro banco recebeu a restauração da cópia inicial. A 0.7.0 voltou a responder com o acesso anterior. Todos os dados usados eram fictícios.

Os pareceres independentes de engenharia, testes, redundâncias, UX e marca sobre o produto não apontaram pendências técnicas. A governança em `df3720278ba5792b97df50eee336c5dfd7fcff4a0b3b926e13102fcb9ef982c0` recebeu pareceres de engenharia, testes e redundâncias. A aprovação de marca e a autorização da governança cabem ao proprietário.

Encerra-se o ensaio local. Continuam pendentes a aprovação do pacote, a entrega real de e-mail e a implantação pelo fluxo do BAP.
