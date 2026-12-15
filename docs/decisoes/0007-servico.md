# ADR 0007 · Serviço e conferência da versão 0.7.0

## Decisão

Manter API Fastify, interface React e PostgreSQL. Como no FDV e no ERP, o processo identifica a revisão, gera um pacote offline por commit e confere os mesmos bytes antes de uma eventual promoção. O Arturo empacota a aplicação Node 24, sem imagens de contêiner ou serviço de e-mail. O Git deste repositório usa SHA-256 de 64 caracteres. Um validador que exija SHA-1 de 40 caracteres não é compatível.

A direção é comum aos produtos. Cada produto conserva banco, artefato e versão próprios. Esta decisão complementa o [ADR 0006](0006-macuxi.md) e atualiza a conferência do pacote a partir da 0.7.0. O desenvolvimento e os testes locais dispensam acesso a cofres, GitHub Actions e provedores de IA.

## RF-19 · Acesso ao serviço

O processo escuta somente em `127.0.0.1`, porta `3401` ou `PORT`. Passe `ARTURO_MIGRATION_URL` de `arturo_migrator` apenas ao migrador. Inicie a API com `ARTURO_DATABASE_URL` de `arturo_app`. Os papéis e a preparação do banco estão no ADR 0006. Os dados pessoais do PGlite ficam separados.

| Uso | Configuração | Resultado |
|---|---|---|
| Preparação local | Sem `ARTURO_ORIGIN`, acesso direto pelo endereço de loopback | Permite criar uma conta do serviço. Recusa cabeçalhos de proxy. Mantenha o acesso restrito ao computador local. |
| Serviço com HTTPS | `ARTURO_ORIGIN` definida como origem canônica, por exemplo `https://arturo.example` | Só entram contas existentes. A interface oculta o cadastro e a API recusa a operação com 403. |

O proxy local deve encerrar TLS, preservar o `Host` correto, descartar os cabeçalhos encaminhados pelo cliente e definir `X-Forwarded-Proto: https`. Se enviar `X-Forwarded-Host`, use o mesmo host com a porta quando ela fizer parte da origem. Mantenha o acesso ao processo restrito ao proxy de confiança. Não publique a origem de preparação.

RN-SEG-03 exige origem exata, sem caminho, barra final ou credenciais. Para alterações, o cliente envia também `Origin` e `X-Arturo: local`. A sessão HTTPS usa `__Host-arturo_session`, `Secure`, `HttpOnly`, `SameSite=Strict` e `Path=/`. O modo pessoal e a preparação do serviço usam cookies distintos. O acesso HTTPS não habilita CLIs, execução de IA ou faturamento.

O serviço admite até dez tentativas por usuário e sessenta no total em uma janela móvel de um minuto. A instalação pessoal mantém o limite de dez no total. As tentativas com dados válidos para o contrato contam mesmo quando o login é bem-sucedido. O limite em memória é local a cada processo.

Se a sessão expirar durante a edição do Caderno, entre novamente na mesma conta e na mesma aba. O texto ainda não salvo fica na memória da aba e reaparece no projeto original. Se outra aba tiver alterado a nota, copie o rascunho antes de atualizar. A API exige a revisão correspondente para salvar. Recarregar ou fechar a aba, confirmar o descarte ou entrar em outra conta elimina o rascunho. Só o texto salvo persiste no banco.

## RF-18 · Prontidão

Consulte `GET /v1/saude` pela origem configurada. No pacote, confirme HTTP 200, `status=ok`, `modo=operacao`, `banco=ok`, `produto=arturo`, versão, SHA completo e `migracao_head` esperados. O SHA é fixado no build. A execução a partir dos fontes não atesta a revisão. A rota genérica `/health` informa apenas se o processo responde.

O serviço recusa iniciar com banco incompatível. Se a verificação falhar depois do início, a sonda responde 503 com `modo=manutencao_banco`. Interrompa a avaliação da versão e verifique a conexão, a sequência das migrações, os papéis e o isolamento por linha. A sonda não restaura o banco nem bloqueia o tráfego por conta própria.

O papel `arturo_member` precisa dos privilégios de leitura e escrita de cada tabela conforme as migrações. A sonda e as transações por conta conferem a política de proprietário, incluindo o filtro e a ausência de políticas adicionais. Ao trocar de versão do PostgreSQL ou do PGlite, valide a representação de `pg_get_expr` e a suíte de isolamento. Uma representação diferente exige revisão antes do uso.

## RF-20 e RN-ENT-01 · Pacote e autenticidade

Em um checkout limpo, `pnpm pacote` grava em `dist/<sha>/` o arquivo `arturo-v<versao>-<sha>.tar.zst`, o `SHA256SUMS` externo e `candidato.json`. Uma nova geração para o mesmo SHA deve produzir os mesmos bytes. Se houver divergência, o pacote existente é preservado. O arquivo inclui os programas de serviço e migração, a interface, as migrações, os avisos, a identificação da versão e o `SHA256SUMS` interno.

O candidato **aguarda aprovação**. Para conferir uma entrega aprovada, obtenha os valores esperados e a chave pública Ed25519 de uma fonte de confiança independente da pasta recebida. A chave é da assinatura da entrega. O processo não consulta a API de Secrets do GitHub.

O manifesto aprovado é uma cópia dos nove campos de `candidato.json` na mesma ordem, acrescida de `issue_numero` inteiro positivo, `aprovado_por` e `aprovado_em_utc` em ISO 8601 UTC com segundos, opcionalmente milissegundos, e sufixo Z. Use JSON UTF-8 formatado com dois espaços e LF final. A assinatura Ed25519 dos bytes exatos de `manifesto.json` vai em Base64 em `manifesto.json.sig`. A verificação local valida a assinatura e compara os dados fornecidos. A identificação do responsável, a aprovação da issue e a autorização de publicação são etapas independentes.

```sh
pnpm pacote:verificar --dir "$ENTREGA" --versao 0.7.0 --sha "$REVISAO" \
  --issue "$ISSUE" --aprovador "$APROVADOR" --chave-publica "$CHAVE_CONFIAVEL"
```

A opção `--extrair` recebe uma nova pasta em diretório de confiança. O verificador confere assinatura, manifesto, somas, inventário e revisão interna antes de criar a pasta. Em caso de falha, descarte a extração incompleta e preserve o pacote original. Nenhuma etapa de conferência instala dependências ou recompila o candidato.

## Validação e reversão locais

Os testes de autenticação criam cada conta com `testAccount` em `tests/support/account.ts`. O gerador acrescenta uma letra e um símbolo a um UUID aleatório para atender ao contrato mesmo quando o UUID contém apenas dígitos e hifens. Para testar um novo login, reutilize a conta criada no início do caso. O gerador fica fora do pacote da aplicação.

Use Linux com Node 24, pnpm 11.25, Git com suporte a SHA-256, GNU tar, zstd, OpenSSL, Chromium e PostgreSQL 17 com `initdb` e `pg_ctl` disponíveis a um usuário sem privilégios. Se necessário, defina `CHROMIUM_PATH` para o executável e `ARTURO_PGBIN` para a pasta de binários do PostgreSQL. Por padrão o ensaio consulta `pg_config --bindir`.

```sh
git config core.hooksPath .githooks
pnpm install --frozen-lockfile
pnpm validar:versao
```

O comando executa `pnpm check`, gera o pacote e testa a cópia extraída com assinatura efêmera de teste, PostgreSQL descartável por socket Unix e proxy HTTPS em loopback. Confere a recusa de conteúdo divergente, a migração repetida, o cadastro, a sessão, o Caderno, o Maestro, o reinício e a recuperação da sonda. As evidências ficam em `test-results/servico/<sha>/`. Preserve o relatório e as capturas fora dessa pasta antes de outra rodada do Playwright. A assinatura de teste não aprova o candidato.

Para ensaiar a reversão, use apenas dados fictícios no banco isolado. Guarde o pacote anterior e confira sua soma. Crie projeto, nota e simulação pausada na 0.6.0. Pare o processo, valide o mesmo histórico na 0.7.0, atualize a nota e pause novamente. Confira a nova revisão da nota e a mesma tarefa ao retornar à 0.6.0 e ao reabrir a 0.7.0. As duas versões aqui avaliadas usam as mesmas migrações até `003-studio.sql`. A 0.6.0 deve ficar em loopback, sem proxy. Este ensaio não autoriza reverter versões com esquema incompatível nem substitui uma cópia de segurança validada.
