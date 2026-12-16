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

## Estúdio local

| Critério | Evidência |
|---|---|
| RF-13 e RN-CUSTO-009 · inferência restrita a texto e sem fallback externo | studio.test.ts e smoke.ts |
| RF-14 · memória separada por conta e projeto | studio.test.ts |
| RF-15 e RF-16 · interrupção, fila, retomada de falha parcial e revisão concorrente | studio.test.ts e smoke.ts |
| RF-17 · revisão, histórico, exportação e layout responsivo | studio.spec.ts e docs/telas |

## Serviço com PostgreSQL e entrega offline

| ID | Aceite | Prova local |
|---|---|---|
| RF-18 e RN-SEG-02 | Isolar contas e transações, serializar a fila por conta e recuperar o histórico no PostgreSQL após reinício | tests/integration/postgres.test.ts |
| RF-19 e RN-SEG-03 | Restringir a origem HTTPS e o cadastro, separar sessões e distinguir o serviço da instalação pessoal | tests/unit/service.test.ts, tests/integration/postgres.test.ts e tests/release/browser.mjs |
| RF-20 e RN-ENT-01 | Identificar a revisão, recusar assinatura ou pacote divergente, validar o inventário e conferir o banco do pacote extraído | tests/unit/manifest.test.mjs e tests/release/verify.mjs |

[Contrato de serviço, validação e reversão](../decisoes/0007-servico.md).

## Acesso ao painel por e-mail

| ID | Aceite | Evidência esperada |
|---|---|---|
| RF-25 e RN-SEG-05 | A criação exige a regra global e a confirmação. A entrada verifica o segredo gravado, sem impor a regra de criação. | Contratos, API e navegador |
| RF-26 e RN-SEG-06 | O responsável inicial confirma o código no navegador que pediu a ativação. Até a confirmação não há acesso aos dados. | PostgreSQL, transporte local e HTTPS |
| RF-27 e RN-SEG-07 | Bloquear falhas consecutivas, revogar sessões e limitar tempo ocioso e absoluto. | Sessão, relógio do banco e troca de senha |

[Decisões de segurança e limites da implantação](../decisoes/0010-primeiro-acesso.md).

## Continuidade das simulações

| ID | Aceite | Evidência |
|---|---|---|
| RF-21 e RN-UI-02 | Buscar por texto ou projeto sem acentos e retomar pelo teclado mantendo a seleção correta | Histórico nas três modalidades |
| RF-24 e RN-SEG-04 | Salvar e reabrir simulações sem conta, com validação de conteúdo e tamanho | Contratos e duas abas da demonstração |
| RF-28 e RN-UI-02 | Reutilizar o pedido como rascunho sem iniciar outra tarefa, perder texto ou copiar anexo | Detalhes, formulário e histórico |

[Decisão de continuidade](../decisoes/0011-historico.md).
