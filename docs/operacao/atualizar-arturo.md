# Proposta histórica de atualização do Arturo Web da 0.7.0 para a 0.8.0

A [T-0116](../../.coord/tarefas/T-0116.md) registra a operação vigente, as verificações concluídas e as aprovações pendentes. O plano atual prevê atualização direta para a 0.10.0. Preserve esta proposta como referência da 0.8.0. Não a execute como etapa intermediária.

A [decisão 0010](../decisoes/0010-primeiro-acesso.md) define o acesso. Esta é uma proposta para uma operação fixa de atualização no BAP. A instalação inicial da 0.7.0 recusa serviços existentes. A atualização precisa manter o PostgreSQL 16.16 do Arturo, o Caddy, a rota `/baixar` e os demais serviços sem alterações.

## Antes da manutenção

1. Conferir o SHA do produto, o pacote aprovado pelo titular, a assinatura Ed25519, a origem da chave e o inventário. O [protocolo de assinatura](../decisoes/0007-servico.md) continua válido. O inventário da 0.8.0 acrescenta a migração final `004-access.sql` e `apps/api/src/mailer.mjs`. O manifesto exige `mail_incluido=true`. Um pacote de ensaio nunca pode substituir a entrega aprovada.
2. Confirmar a autorização da operação, a ausência de execuções pendentes e a saúde da revisão anterior. Usar o fluxo do BAP com OIDC, acesso temporário restrito ao executor e verificação do fechamento. Bloquear comandos, caminhos e destinos arbitrários. Se faltar uma credencial ou divergir uma unidade, encerrar antes de parar a aplicação.
3. Validar em área isolada as unidades, o remetente autorizado e a correspondência do e-mail de destino com a configuração de migração. Conferir a filtragem efetiva de endereços, DNS e TLS com as restrições da unidade. Permitir a resolução pelo DNS da VPC e bloquear os endereços de metadados da AWS em IPv4 e IPv6. Testar o transporte local e exigir autorização para uma prova de entrega real. Preservar o isolamento de rede do processo web.

## Configuração privada

| Processo | Entradas | Limites |
|---|---|---|
| Migração | `ARTURO_MIGRATION_URL`, `ARTURO_INITIAL_USER` e `ARTURO_INITIAL_EMAIL` | Vincular a identidade existente ao e-mail definido pelo proprietário. Recusar a troca de titular. |
| Aplicação | `ARTURO_DATABASE_URL`, `ARTURO_ORIGIN` e `PORT` | Conservar o papel de aplicação, a origem HTTPS exata e a porta local. O caminho padrão do envio é `/run/arturo-mail/confirm.sock`. |
| Envio | `recipient`, `sender` e `resend` | Destinatário inicial, remetente verificado e chave restrita de envio exclusiva do Arturo. O destino vem da mesma fonte privada usada pelo migrador. |

Disponibilizar as entradas como credenciais protegidas no servidor. O iniciador lê apenas as credenciais do próprio processo. Não gravar os valores em repositórios, parâmetros do workflow, logs, argumentos ou arquivos de evidência.

## Processo de envio

O [socket](arturo-mail.socket) concede acesso apenas à conta web. A [unidade por conexão](arturo-mail@.service) recebe o resumo do destinatário e seis dígitos. O programa limita o destino e produz a mensagem. O processo sai após responder ao solicitante. O remetente e a chave precisam estar disponíveis mesmo após reinício.

Usar cópias verificadas do Node aprovado e do `mailer.mjs` extraído em `/opt/arturo-mail`. Os dois arquivos devem pertencer ao administrador do sistema, sem escrita para o processo de envio. Permitir leitura do programa e execução do Node pela conta temporária. Os três arquivos de entrada em `/etc/arturo-mail` pertencem ao administrador, com modo 0600 e diretório 0700. O systemd os apresenta por `LoadCredential`. A unidade impede o acesso direto à pasta de origem.

Conferir os arquivos exatos com `systemd-analyze verify` em modo de sistema antes da ativação. Habilitar apenas o socket. A releitura do systemd precisa constar da autorização. Verificar o caminho, o proprietário e o modo 0600 do socket e confirmar que o serviço web continua com saída de rede restrita à máquina local.

## Troca, aceite e recuo

1. Bloquear novas gravações no Arturo Web. Com a aplicação parada, guardar o pacote, o recibo e as unidades anteriores. Fazer uma cópia consistente do banco exclusivo. Restaurar em banco isolado e conferir UUID do titular, projetos, tarefas, Caderno e revisões. Ensaiar a migração nessa cópia antes de aplicá-la ao banco de serviço. Descartar a cópia de teste conforme a política de retenção.
2. Executar a migração com o papel correto. Um vínculo ambíguo exige recuo. Conferir as sessões revogadas e a conservação dos dados. Validar a nova versão em porta de loopback fora do tráfego público. Preservar a separação entre o serviço e a instalação pessoal.
3. Exigir saúde com HTTP 200, versão, SHA, migração, modo de operação e banco esperados. Para o cadastro e o login, enviar a origem HTTPS canônica, `X-Arturo: local` e os cabeçalhos válidos do proxy. O cadastro público deve devolver 403 com a mensagem “O cadastro pelo site está desativado.” Uma recusa por origem incorreta não comprova esse bloqueio. Para o titular pendente, a entrada devolve 202, `firstAccess=true` e nenhuma sessão. A sonda não solicita códigos, não ativa a conta e não escolhe sua senha. Após a abertura, somente o titular conclui a confirmação no navegador. Conferir HTTPS e `/baixar` externamente.
4. Em falha antes da reabertura, parar o candidato. Parar e desabilitar o socket instalado nesta operação. Aguardar o término das instâncias de envio, encerrar as remanescentes e conferir a ausência do socket. Restaurar o estado anterior de todas as unidades, inclusive a ausência delas quando for o caso. Recuperar a revisão anterior em banco compatível a partir da cópia conferida. Revogar sessões restauradas antes de reabrir. Conferir novamente a saúde e o isolamento. Depois da reabertura, suspender novas gravações e preservar as alterações antes de decidir o recuo. Nunca iniciar a 0.7.0 contra a migração 004.

Em qualquer saída, confirmar o fechamento do acesso temporário. Se o resultado ficar incerto, reconciliar a execução no BAP antes de solicitar outra.
