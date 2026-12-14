# Fase 2 · fundação e protótipo
| ID | Aceite | Prova local |
|---|---|---|
| RF-01 | Criar projeto e simular uma tarefa válida em português | dashboard.spec.ts e foundation.test.ts |
| RF-02 | Editar equipe, pausar, retomar e conferir histórico da aba | dashboard.spec.ts |
| RN-UI-01 | Diferenciar cotas ilustrativas e progresso de 0 a 100 | foundation.test.ts e capturas |
| RN-CUSTO-001 e 008 | Bloquear qualquer integração real ou de custo incerto, inclusive com credenciais no ambiente | foundation.test.ts, política do HTML e observação de rede no Playwright |
| RN-GOV-01 | Validar dono, recusar caminhos ambíguos e não ativar Actions | guardiao.test.mjs e scripts/coord.mjs |

O trabalho futuro inclui persistência PostgreSQL e RLS, autenticação própria, executor isolado e conectores elegíveis. Antes de um conector real, verificar termo, custo, plano, privacidade e mecanismo oficial de bloqueio de cobrança. Não vincular credenciais do ambiente compartilhado. A memória exibida nesta etapa lista tarefas apenas do projeto escolhido.
