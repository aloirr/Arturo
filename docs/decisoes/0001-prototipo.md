# ADR 0001 · Execução exclusivamente simulada

Adotada na fundação. Uma demonstração portátil evita custos e dependência de credenciais. React, Vite, Tailwind e Lucide compõem o cliente. A API Fastify compartilha contratos Zod e a mesma política de negação por padrão. O HTML de produção contém seus recursos e bloqueia conexões por CSP. Não há upload, persistência, fila ou executor nesta versão. Adiar PostgreSQL, Redis, vetores e componentes avançados até o respectivo caso de uso.

O código fica isolado do ERP e FDV. O repositório Arturo é público por decisão do proprietário. A verificação é local. Ações do GitHub não são necessárias. O Guardião bloqueia novos workflows. Para introduzir CI remoto, submeter mudança de governança com análise de cobrança. Reversão do protótipo por fechamento da aba. Reverter mudanças compartilhadas apenas em PR de reversão.

O repositório novo não possui grafo próprio nesta fase. A inspeção se limitou a arquivos da fundação. Não foi importado código, histórico, credencial ou configuração de execução de outros projetos.
