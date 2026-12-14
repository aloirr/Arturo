# Fase 2 · fundação e protótipo
| ID | Aceite | Prova local |
|---|---|---|
| RF-01 | Criar projeto e simular uma tarefa válida em português | dashboard.spec.ts e foundation.test.ts |
| RF-02 | Editar equipe, pausar, retomar e conferir histórico da aba | dashboard.spec.ts |
| RN-UI-01 | Diferenciar cotas ilustrativas e progresso de 0 a 100 | foundation.test.ts e capturas |
| RN-CUSTO-001 e 008 | Bloquear qualquer integração real ou de custo incerto, inclusive com credenciais no ambiente | foundation.test.ts, política do HTML e observação de rede no Playwright |
| RN-GOV-01 | Validar dono, recusar caminhos ambíguos e não ativar Actions | guardiao.test.mjs e scripts/coord.mjs |

## Espaço pessoal local

| ID | Aceite | Prova local |
|---|---|---|
| RF-04 e RN-SEG-01 | Criar conta, entrar, revogar e expirar sessões, negar acesso entre proprietários | storage.test.ts e local.spec.ts |
| RF-05 e RN-CUSTO-001 | Persistir projeto e pausa após reinício, bloquear rota paga e evitar duplicação no reenvio do mesmo ID | storage.test.ts |
| RF-06 | Criar projeto, iniciar, sair, entrar e continuar pelo histórico sem tráfego externo | local.spec.ts |

O trabalho futuro inclui executor isolado e conectores elegíveis. Antes de um conector real, verificar termos, custo, plano, privacidade e mecanismo oficial de bloqueio de cobrança. Não vincular credenciais do ambiente compartilhado. A memória exibida nesta etapa lista tarefas apenas do projeto escolhido.
