# Entrega do Arturo

Consulte o [quadro de retomada](../../.coord/quadro.md) para localizar cada tarefa e o [registro do serviço](../../.coord/tarefas/T-0116.md) para conferir a versão ativa. As demais seções preservam os resultados da época de cada entrega.

## Simulador 0.7.0 publicado

Em 2026-12-15 UTC, a [página da versão](https://github.com/aloirr/Arturo/releases/tag/v0.7.0) e o [download do simulador](https://arturo.macuxifdv.com.br/baixar) foram conferidos em HTTPS. O ZIP contém o HTML, os avisos e o inventário de somas. Seu SHA-256 é `d806130b5e9ea4b85bc83f84d0fd055a1b368533d48e0c5016c3965bf5912b62`. Consulte o [guia de uso](../../README.md#experimentar-sem-conta).

A revisão publicada `d3f26c9ac1631053ee651ff6e5155dbbc6650c3b842ba2690732e2e7056fd860` foi validada localmente com PostgreSQL 16 e 17. O download funciona sem cadastro.

## Integrações na main em 15 de dezembro de 2026 UTC

| Integração | Resultado conferido |
|---|---|
| [PR 1](https://github.com/aloirr/Arturo/pull/1) · `1572c42` | Incorporou a governança dos PRs 29 e 39. Passaram as nove verificações do lote. |
| [PR 49](https://github.com/aloirr/Arturo/pull/49) · `d73ae71` | Reuniu a aplicação publicada, os testes e o download. A proposta passou em 56 testes unitários, 15 de navegador, três integrações de banco e oito provas do pacote. |
| [PR 54](https://github.com/aloirr/Arturo/pull/54) · `71284fb` | Incorporou a [correção da abertura do banco de teste](../../.coord/recados/R-0098-retorno.md) do PR 50. A aplicação permanece idêntica à tag. |

A conferência de ancestralidade registrou 46 rascunhos incorporados pelo PR 49 e um pelo PR 54. As branches intermediárias apontavam umas para as outras. Cada revisão está na main e não há commits desses rascunhos pendentes de integração. Os alertas sobre dados sintéticos de testes estão documentados nos PRs 49 e 50.

Os registros a seguir descrevem as etapas anteriores.

## Relatório de desenvolvimento · v0.2.0 local

Escopo testado no Chromium local com dados fictícios. Suíte com 21 testes de domínio, governança e API, mais 9 testes do navegador. Casos e instruções em README.md e docs/produto/escopo.md. Capturas de referência da demonstração em claro e escuro. Correções internas de pausa, seleção de equipe, curvas e transição de tema. Sem medição histórica de CI, PostgreSQL ou testes de provedores reais.

Revisão interna do autor para evitar informações duplicadas e distinguir simulação da operação real. Não houve cinco pareceres independentes. A validação de acessibilidade em leitor de tela, a aprovação de marca e as revisões independentes aplicáveis continuam pendentes. Esta entrega não representa homologação.

O repositório público aloirr/Arturo recebe os lotes em revisão. A demonstração pública usa um perfil fictício. Não há implantação nem workflows do GitHub Actions.

## Incremento v0.3.0 · revisão da época

A série T-0008 a T-0011 acrescenta conta local, banco embarcado e retomada de simulações. O teste de reinício usa um diretório temporário. A suíte inclui recusa de acesso entre contas, rotação e vencimento de sessão, custo, reenvio e navegação móvel. A simulação do hook de pré-envio recusou uma referência para main. O relatório por SHA acompanha os rascunhos.

Revisões independentes de testes, redundâncias, UX, marca e engenharia permanecem pendentes. A aprovação do proprietário para marca e governança também está pendente. Nenhuma integração de IA foi habilitada. Para reverter sem apagar dados, seguir o ADR 0002.

## v0.4.0 · Conexões e entrega visual

RF-07 e RN-UI-02 contam com galeria de dados sintéticos, validação dos arquivos, PDF e procedimento de conferência pública independente da conversa. RF-08 e RF-09 têm provas em connections.test.ts e local.spec.ts. O diagnóstico fica desativado por padrão. Alterações de tema foram estabilizadas nas capturas. Uma instalação automática foi interrompida devido à seleção do cache. A validação continuou offline com o cache original do projeto. As revisões independentes e o aceite de marca continuam pendentes.

## v0.5.0 · Maestro

O catálogo passou de três para oito opções. A galeria inclui nove imagens e PDF. Os testes usam CLIs fictícias, duas contas Claude, uma conta Codex e sessões do Arturo em banco temporário. A ampliação dos tipos no lote T-0017 exigiu a adaptação da interface no T-0018. Validar o conjunto completo no SHA da entrega. O servidor não enviou pedidos a provedores. Falta homologar contas reais em ambiente pessoal e verificar a experiência em Safari físico. Pareceres independentes de testes, redundâncias, UX, marca e engenharia, aceite da marca e autorização de governança seguem pendentes.

## v0.6.0 · revisão de integração

O Estúdio foi validado com o motor real em CPU e banco temporário. No pedido de teste 13 + 8, o modo direto produziu 21 e a equipe gerou plano, proposta, revisão e síntese usando o contexto salvo. O Chromium conferiu o fluxo com aprovação e download. A galeria inclui as duas capturas dessa prova. A suíte normal cobre o caso de falha parcial, retomada sem repetir trabalho concluído e bloqueio de outra conta.

Os dados de execução são locais. Autenticação de fornecedores reais, troca entre provedores, execução de comandos pelo modelo, homologação em Safari físico, produto multiempresa, planos comerciais e produção continuam fora da entrega validada. A revisão final é registrada por SHA nos PRs. A governança, a marca e qualquer implantação continuam sujeitas às aprovações correspondentes.

### Correções após a revisão de b700ed5

A criação e a retomada consultam a mesma capacidade da fila. Datas inválidas não passam pelo contrato e o agendador não converte datas inválidas em SQL. Um trabalho interrompido sem processo ativo fica pausado. As consultas periódicas da tela solicitam apenas as tarefas em andamento. O preparo evita uma segunda leitura do modelo recém-baixado.

O Estúdio confirma a troca de projeto quando há rascunho, direciona o foco ao resultado escolhido e diferencia o horário do dispositivo das datas exibidas em Manaus. O teste de navegador verifica o conteúdo da exportação e usa localidade brasileira. O PDF contém as capturas locais da revisão.

A validação é exclusivamente local. Para comparar tempos, use o mesmo SHA, comando, versões, navegador, estado de dependências e escopo de testes. Meça o tempo de parede de pnpm check separado de instalação, espera de fila, envio ao GitHub e provas adicionais de inferência. Registre os resultados no PR final sem alterar o SHA avaliado. Não há referência histórica de Actions neste repositório para afirmar ganho relativo.

## v0.7.0 · revisão local do serviço

Em 2026-12-14 UTC, os lotes T-0029 a T-0036 adaptaram o serviço ao PostgreSQL, prepararam o uso por origem HTTPS e acrescentaram a conferência do pacote por revisão e assinatura. O primeiro empacotamento com o novo manifesto recusou o SHA do Arturo porque o formato de referência pressupunha 40 caracteres. O contrato passou a exigir os 64 caracteres do Git SHA-256 deste repositório.

O ensaio preliminar no PostgreSQL 17 usou conta e projeto fictícios, interrupção e retomada de simulação e duas revisões da mesma nota. A troca 0.6.0 → 0.7.0 → 0.6.0 → 0.7.0 preservou o histórico nessas condições. Os testes HTTPS usaram apenas loopback. O [ADR 0007](../decisoes/0007-servico.md) descreve o alcance da verificação.

Resultados e pareceres são vinculados ao SHA avaliado, fora dos arquivos do commit. Permanece necessária a aprovação do proprietário para marca e qualquer publicação. Esta etapa não realiza assinatura de produção, envio de artefatos, implantação nem mudanças no histórico anterior.

### Revisão de cb4cc79 e correções

Em 2026-12-14 UTC, a validação de cb4cc79 concluiu 52 testes unitários, 15 de navegador e três de integração com PostgreSQL, além do ensaio da entrega. A revisão independente em cinco frentes identificou lacunas de prontidão e isolamento do banco, um limite de login compartilhado entre usuários, perda de rascunho quando a sessão expirava, redundâncias, foco de teclado e leitura do agente principal no celular. A matriz de capturas ainda não comprovava o tema e as cotas nas quatro larguras.

Os lotes T-0038 a T-0040 corrigiram esses pontos. O ensaio do pacote em b125f42 confirmou a detecção e recuperação de alterações em políticas e permissões, a recuperação do rascunho no projeto original, a recusa de salvar sobre uma edição mais recente e a separação entre usuários. Uma cópia limpa recuperada do histórico Git reproduziu os bytes do candidato. A nova rodada completa é registrada no relatório da revisão correspondente.

### Revisão de dc2d74d

Em 2026-12-14 UTC, os 72 testes e o ensaio do pacote passaram. A revisão ainda apontou uma janela de perda de texto durante a atualização manual, repetições e um desalinhamento em 390 px. Os lotes T-0042 a T-0044 corrigiram esses pontos e incluíram uma prova com resposta retida. No ensaio de 3535048, a edição ficou suspensa durante a atualização e voltou após o carregamento da nota. As margens dos cartões mantiveram o alinhamento com uma tarefa de título longo.

### Contas temporárias de teste

Em 2026-12-15 UTC, a revisão `6d88c19a935ad199eb073ad541dd65d98d024ac62ce99b1c9334e4c96d86b124` passou em 56 testes unitários, 15 no Chromium e três no PostgreSQL 17. O ensaio do pacote passou com dados descartáveis. A API respondeu 400 ao cadastro com senha curta, 401 à senha incorreta de formato válido e 200 à entrada com a senha cadastrada.

Os dois casos novos verificam a geração de senhas distintas por conta e a validade da senha quando o UUID não contém letras. A [decisão de teste](../decisoes/0007-servico.md#validação-e-reversão-locais) preserva o contrato de autenticação do produto.
