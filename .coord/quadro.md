# Quadro do Arturo

## Retomada

Abra o registro da tarefa e confira as evidências da revisão antes de agir. As issues de aprovação guardam a decisão sobre o pacote. A ativação do painel tem registro próprio.

| Tarefa | Registro vigente | Escopo |
|---|---|---|
| T-0116 | [Atualização e recuo do serviço](tarefas/T-0116.md) | Versão em serviço, teste de envio, recebimento e janela de implantação |
| T-0109 | [PR 58](https://github.com/aloirr/Arturo/pull/58) | Distribuição do servidor 0.7.0 e integração dos arquivos da issue 57 |
| T-0117 | [Servidor 0.8.0](tarefas/T-0117.md) | Distribuição da issue 66 |
| T-0125 | [Servidor 0.10.0](tarefas/T-0125.md) | Distribuição da issue 75 |
| T-0126 | [PR da gerência](https://github.com/aloirr/Arturo/pulls?q=is%3Apr+head%3Aagente%2FT-0126-gerente-projetos) | Conferência das tarefas abertas e do quadro |
| T-0127 | [PR 77 de governança](https://github.com/aloirr/Arturo/pull/77) | [Retorno do R-0126](recados/R-0126-retorno.md) sobre o procedimento comum |

## Lotes incorporados à main

- T-0110 a T-0115 · [Primeiro acesso e segurança do painel](tarefas/T-0110.md). RF-25 a RF-27, RN-SEG-05 a RN-SEG-07 e RN-GOV-01. PRs 59 a 64. [Retorno dos ensaios](recados/R-0110-retorno.md).
- T-0118 a T-0124 · [Histórico, cópias e reaproveitamento de pedidos](tarefas/T-0118.md). RF-21, RF-24, RF-28, RN-SEG-04 e RN-UI-02. PRs 68 a 74. A busca e a cópia da 0.9.0 chegaram à 0.10.0 com a reutilização de pedidos em rascunho.

## Histórico da primeira entrega

| Lote | Papel técnico | Estado |
|---|---|---|
| T-0001 | governanca | Proposta de regras, mapa e Guardiões |
| T-0002 | engenheiro-software | Monorepo, contratos, custos e API |
| T-0003 | engenheiro-apps | Demonstração e componentes |
| T-0004 | testes | Testes e capturas |
| T-0005 | gerente-projetos | Documentação e entrega |

Um único executor técnico trabalhou por escopo. Os papéis dos commits não representam revisores independentes. As pendências abaixo descrevem a época do lote. A integração posterior está no [histórico da entrega](../docs/status/entrega.md).

T-0006 · gerente-projetos · Preparação para revisão pública em aloirr/Arturo.

T-0007 · gerente-projetos · Repositório oficial em https://github.com/aloirr/Arturo.

## v0.3.0 · espaço local
T-0008 a T-0011 · Persistência, autenticação, painel, testes e documentação. Ver .coord/tarefas/T-0008.md. Sem serviços pagos ou execução real de IA.

Os quatro lotes entraram no [PR 49](https://github.com/aloirr/Arturo/pull/49). Os critérios RF-04 a RF-06, RN-SEG-01 e RN-CUSTO-001 constam em docs/produto/escopo.md. Há cadastro local. Contas de provedores continuam fora do escopo desta entrega.

## v0.4.0 · evidências e conexões
T-0012 · gerente-projetos · RF-07 e RN-UI-02. Galeria pública com imagens de teste legíveis fora da conversa, links diretos e protocolo de validação em docs/telas.

T-0013 a T-0016 · Contrato de diagnóstico, painel, testes e documentação. Critérios em .coord/tarefas/T-0012.md.

## Maestro
T-0017 a T-0020 · Perfis de orquestração, escolha de IA principal e modelos. Critérios em .coord/tarefas/T-0017.md.

RF-12 acrescentou cadastro de várias contas do mesmo fornecedor, diretório separado para Claude Code e Codex CLI e seleção de oito IAs. Aceite em tests/unit/maestro.test.ts e tests/e2e/maestro.spec.ts. Na época do registro, a revisão independente estava pendente.

## 0.6.0 · Estúdio local
T-0021 a T-0024 · RF-13 a RF-17 e RN-CUSTO-009. Ver .coord/tarefas/T-0021.md. O lote foi encaminhado para revisão local. O lote preservou os limites de envio externo, credenciais, faturamento e produção.

T-0025 a T-0028 · Revisão local da 0.6.0. RF-15, RN-UI-02 e RN-CUSTO-009. Correção de fila, proteção de rascunhos, acessibilidade e medições locais. Sem Actions. Ver .coord/tarefas/T-0025.md.

## Arquitetura Macuxi
T-0029 a T-0031 · RF-18 e RN-SEG-02. PostgreSQL, saúde e pacote offline. Aceite em .coord/tarefas/T-0029.md.

## Serviço e entrega offline · desenvolvimento da 0.7.0

T-0032 a T-0036 · RF-19 e RF-20, RN-SEG-03 e RN-ENT-01. Acesso por origem definida, interface do serviço, conferência offline da versão e recuperação local. [Critérios e responsáveis](tarefas/T-0032.md).

Implementação local encaminhada para revisão. [Retorno do R-0032](recados/R-0032-retorno.md) e [contrato de entrega](../docs/decisoes/0007-servico.md). As evidências e os pareceres identificam a revisão exata avaliada.

T-0037 a T-0041 · Correções após a avaliação independente de cb4cc79. RF-18, RF-19, RN-SEG-02, RN-SEG-03 e RN-UI-02. [Critérios de prontidão, acesso e interface](tarefas/T-0037.md).

T-0041 · [Retorno das correções](recados/R-0037-retorno.md). Revisão local, sem ativação externa.

T-0042 a T-0045 · RF-19 e RN-UI-02. [Edição durante a atualização do Caderno](tarefas/T-0042.md). Revisão de concorrência, foco e redundâncias.

T-0045 · [Retorno da atualização do Caderno](recados/R-0042-retorno.md). Conferência do candidato local por SHA.

T-0046 a T-0048 · RF-04, RF-06, RF-19 e RN-SEG-01. [Contas temporárias nos testes](tarefas/T-0046.md). Gerar uma senha por conta e verificar o acesso após sair e entrar de novo.

T-0048 · [Retorno do R-0046](recados/R-0046-retorno.md). Correção concluída na cópia local.

T-0049 a T-0051 · [Validação do primeiro lote](tarefas/T-0049.md). Conferir a governança isolada e manter a suíte completa da aplicação. RF-20 e RN-ENT-01 continuam como critérios de regressão da entrega.

T-0051 · [Revisão do manifesto](recados/R-0049-revisao.md) e [retorno do isolamento](recados/R-0049-isolamento-retorno.md). Proposta de governança testada em branch separada e integrada no primeiro lote.

## Publicação do simulador 0.7.0

T-0056 · RF-01, RF-02 e RN-CUSTO-001. [Acesso à versão avulsa](tarefas/T-0056.md). Manter a publicação do simulador separada da ativação do serviço e dos incrementos da próxima versão.

T-0065 · RF-01 e RN-CUSTO-001. [Download do simulador 0.7.0](tarefas/T-0065.md). Acesso temporário pelo domínio à versão oficial no GitHub.

T-0092 · RN-GOV-01. O [PR 39](https://github.com/aloirr/Arturo/pull/39) corrige o reconhecimento da main no commit e valida a ancestralidade das branches no envio. Integrado ao [primeiro lote](https://github.com/aloirr/Arturo/pull/1) com a validação inicial do [PR 29](https://github.com/aloirr/Arturo/pull/29).

T-0093 · [Integração da 0.7.0](tarefas/T-0093.md). Manter a revisão do produto, os avisos e os arquivos públicos conferidos. [Retorno da preparação](recados/R-0093.md).

T-0098 · testes · [Preparação do banco de teste local](tarefas/T-0098.md). RF-06 e RN-SEG-01. Isolar o prazo da inicialização e garantir que o encerramento não concorra com a criação do banco.

T-0103 · gerente-projetos · [Guia da versão avulsa](tarefas/T-0103.md). Conferir a pausa e a retomada, identificar a galeria 0.6.0 e registrar a integração dos lotes.

T-0104 · gerente-projetos · [Prévia para guardar simulações](tarefas/T-0104.md). Distribuir separadamente a prévia da T-0091 e preservar a versão estável e o pacote privado.
