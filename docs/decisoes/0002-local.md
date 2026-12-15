# ADR 0002 · Contas e histórico no computador pessoal

## Decisão

Para a fase pessoal, servir a interface e a API Fastify na mesma origem em 127.0.0.1. Usar PGlite em um processo e migrações SQL transacionais versionadas. O PostgreSQL embarcado permite testar a separação de contas com políticas por linha (RLS) sem serviço gerenciado, contêiner ou despesa de infraestrutura. Adiar ORM e fila até haver necessidade de execução externa concorrente. A demonstração HTML continua separada, com conexões bloqueadas.

## Limites de confiança

- A conta do Arturo é local. A senha passa por scrypt com sal aleatório. O servidor mantém o resumo do token de sessão. O cookie HttpOnly e SameSite Strict vale por até 12 horas. Sair revoga a sessão atual.
- A API confere o host e, nas alterações, a origem e o cabeçalho do cliente. O cadastro e a entrada compartilham um limite de dez tentativas válidas para o esquema por minuto no processo.
- O servidor usa privilégios administrativos para a migração e autenticação. Em cada transação de projetos e tarefas, assume um papel restrito e fixa o proprietário autenticado. A RLS complementa a validação do serviço. Quem controla o computador ou o processo pode acessar o banco.
- Use só em máquina pessoal confiável. O serviço usa HTTP local, admite cadastro e não isola processos do sistema operacional. Cookies de um mesmo host podem alcançar outras portas. Não usar em máquina compartilhada nem expor por proxy.
- Os prompts e nomes de anexos ficam no banco sem criptografia de disco pelo Arturo. Proteja o disco e as cópias. Não use senhas de terceiros, chaves, documentos sigilosos ou dados de produção.

## Funcionamento e continuidade

`pnpm local` gera o HTML e inicia a API. Após o build, `pnpm api` inicia somente o servidor. ARTURO_PORT altera a porta 3401. ARTURO_DATA define a pasta que contém o subdiretório postgres. Execute uma única instância por pasta.

GET /health identifica o modo. POST /v1/register, /v1/login e /v1/logout gerenciam a sessão. GET /v1/workspace retorna o espaço da conta. POST /v1/projects e /v1/tasks criam registros. POST /v1/tasks/{id}/pause e /resume controlam a simulação. POST /v1/simulations/validate avalia o contrato de custos.

Uma conta pode ter uma simulação em andamento. Reenviar o mesmo identificador e conteúdo preserva o registro. O progresso deriva do relógio do banco, com duração simulada de 20 segundos e consulta periódica pelo painel. Uma tarefa pausada conserva o ponto de parada. Uma tarefa em andamento pode aparecer concluída após reiniciar. Nenhum agente executou o pedido nesse intervalo. O histórico é lido integralmente e destina-se a volumes pequenos.

## Recuperação e evolução

Pare o servidor antes de copiar a pasta de dados inteira. Guarde a cópia fora do Git com acesso restrito. Para testar a restauração, use outra pasta privada e indique seu caminho em ARTURO_DATA antes de iniciar a mesma versão. A cópia inclui sessões ainda válidas. Para voltar à demonstração use o HTML avulso, preservando os dados locais. A versão anterior não abre o banco.

Antes de uso compartilhado, exigir revisão de segurança, TLS, gestão de segredos e sessões, paginação, restauração testada e migração validada para PostgreSQL dedicado. Conectores reais e execução isolada dependem de validação separada.
