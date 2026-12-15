---
name: entrega
description: Lote pronto, com responsáveis e revisão identificados.
---
# entrega

Lote pronto, com responsáveis e revisão identificados.

No lote inicial, antes do manifesto da aplicação, configurar `git config core.hooksPath .githooks` e rodar `pnpm --dir .githooks check`. O comando aceita apenas a governança e o README. A partir do manifesto da aplicação, rodar `pnpm check` na raiz. Verificar os pareceres aplicáveis, as pendências, a reversão e a versão.

Relatório por SHA. Simular falha de etapa e confirmar que bloqueia o fechamento. Não publicar sem autorização.

Permissões limitadas ao mapa de donos. Bloquear em caso de responsável divergente ou permissão ausente.
