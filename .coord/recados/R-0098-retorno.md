# R-0098 · Resultado da preparação da sessão

Em 2026-12-15 UTC, o [PR 54](https://github.com/aloirr/Arturo/pull/54) incorporou a correção do [PR 50](https://github.com/aloirr/Arturo/pull/50). A API de teste aguarda a abertura do banco antes do encerramento. O prazo de 45 segundos vale para a preparação compartilhada. Cada cenário mantém as asserções e o prazo anterior.

Os três casos passaram em uma cópia isolada com uma demora adicional de 15,5 segundos antes de abrir o banco. A injeção de uma falha impediu que os demais casos iniciassem e deixou o erro visível. Os dois ensaios removeram a pasta temporária. Um travamento permanente ainda está sujeito ao prazo de encerramento do executor.

Na revisão `82616140f94b645052f6ab5cea18b23a426b9e9873526b156af034b648a662e9`, duas provas de banco ultrapassaram os prazos com dois processos unitários simultâneos. A repetição por contenção de recursos usou `VITEST_MAX_WORKERS=1 pnpm check`. Passaram os 56 testes unitários e os 15 testes no Chromium, além de lint, tipos, compilação e mapa de donos. Nenhuma nova tentativa automática foi habilitada.
