# ADR 0010 · Primeiro acesso ao serviço por e-mail

Esta decisão atualiza o acesso do ADR 0007 para a 0.8.0. As referências são a RN-CORE-10 e a RN-CORE-41 do ERP e a RN-CORE-32 e a RN-CORE-82 do FDV. O código por e-mail no primeiro acesso é uma decisão específica do proprietário para o Arturo.

## Conta e sessão

O serviço identifica a conta pelo e-mail normalizado. A instalação pessoal mantém seus nomes de usuário, o PGlite e suas integrações. A senha de entrada tem de 1 a 200 caracteres. Na criação e na troca exigimos de 8 a 200 caracteres, ao menos uma letra e um caractere especial. Espaços internos não contam para o mínimo. Espaços nas pontas são recusados. A senha nova precisa diferir do e-mail e, na troca, da atual. A API revalida a mesma regra da interface.

O servidor aplica o bloqueio do FDV por 15 minutos depois de cinco erros consecutivos. Uma autenticação bem-sucedida zera a contagem. A sessão termina após uma hora sem uso, em até oito horas para a administração ou doze para as demais contas. A consulta automática do painel não renova a sessão. A troca da senha invalida as demais sessões. A auditoria usa identificadores internos e eventos, sem e-mail, senha, código, cookie ou corpo de requisição.

## Ativação

O migrador recebe a identidade anterior e o e-mail inicial em configuração privada. Só pode vincular a conta explicitamente indicada. O UUID continua sendo o dono dos projetos. A conexão do usuário inicial passa primeiro pela tela de criação, independentemente do texto informado na entrada. Não há sessão de trabalho nessa etapa. O cadastro público permanece fechado. O modo de preparação em loopback é restrito ao operador.

A pessoa escolhe e repete a senha. O código de seis dígitos vale dez minutos, admite até cinco erros e só funciona no navegador que o solicitou. Há intervalo de um minuto entre envios e limite por janela. O aplicativo usa um socket Unix restrito. Um processo separado envia a mensagem somente ao endereço configurado, sem dar acesso externo ao processo web. Falha de envio impede a ativação. O consumo do código, a gravação da credencial e a revogação das sessões anteriores são atômicos. A repetição do provisionamento não reabre uma conta ativada.

## Publicação e recuo

A aplicação e a entrega de e-mail usam credenciais distintas no servidor. A versão antiga não entende a nova migração. Antes da troca, ensaiar a restauração de uma cópia isolada do banco Arturo, guardar o pacote anterior e bloquear escritas durante a manutenção. Conferir o remetente e a entrega ao titular com autorização. Conferir a origem, a saúde, o bloqueio do cadastro e a preservação de /baixar. Em caso de falha anterior à reabertura, restaurar a cópia e o pacote correspondentes. Depois da reabertura, preservar as gravações novas antes de qualquer recuo. Nenhuma alteração no banco do BAP ou no serviço pessoal faz parte do procedimento.
