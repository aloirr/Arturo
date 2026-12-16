---
name: entrega
description: Lote pronto, com responsáveis e revisão identificados.
---
# Entrega

No lote inicial, antes do manifesto da aplicação, configurar `git config core.hooksPath .githooks` e rodar `pnpm --dir .githooks check`. O comando aceita apenas a governança e o README. A partir do manifesto da aplicação, rodar `pnpm check` na raiz.

Aplicar a seção de entrega de AGENTS.md. Incluir o estado dos testes de banco, revisões por responsável, diferença entre o SHA do PR e o da versão, aceite do pacote e condição de recuo. Nas mudanças de acesso, verificar também o cadastro fechado, a sessão após a troca e a recuperação de dados anteriores. Em falha, registrar apenas a etapa, o erro sanitizado e a correção.

Relatório por SHA. Simular falha de etapa e confirmar que bloqueia o fechamento. Não publicar sem autorização.

Permissões limitadas ao mapa de donos. Bloquear em caso de responsável divergente ou permissão ausente.
