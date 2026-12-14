# ADR 0006 · Serviço Arturo no padrão Macuxi

## Decisão

O Arturo mantém o monorepo pnpm, a API Fastify e a interface React. O serviço usa PostgreSQL via `pg`, a sonda `GET /v1/saude` e um pacote offline identificado por versão e commit, como FDV e ERP. A web é servida pela API. O pacote inclui JavaScript para Node 24, HTML e migrações, sem imagens Docker. Esta etapa termina na validação local do pacote. Promoção de versão, assinatura, S3, proxy, implantação e reversão na VM ficam fora desta entrega.

O serviço é independente do BAPCentral e do fluxo `arturo-hml`. Não precisa de ZIP privado, GitHub Actions, cofre ou conta de IA. Continua limitado ao loopback. Não exponha o cadastro local à internet. Conexões CLI e inferência do computador pessoal ficam desativadas no serviço.

## RF-18 · Validação local em banco descartável

Use Node 24, pnpm 11.25, PostgreSQL 17, GNU tar, zstd e um cluster local isolado. Instale com `pnpm install --frozen-lockfile`. Para uma instância nova, o administrador local cria estes papéis e banco uma única vez. Os papéis pertencem ao cluster. Nunca reutilize papéis de outro produto.

```sql
CREATE ROLE arturo_member NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE arturo_app LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS;
GRANT arturo_member TO arturo_app;
CREATE ROLE arturo_migrator LOGIN;
CREATE DATABASE arturo_test OWNER arturo_migrator;
```

Use autenticação local controlada. Passe cada URL apenas ao processo que a utiliza. Nunca grave uma URL com credenciais no repositório.

1. Execute `pnpm db:migrar` com `ARTURO_MIGRATION_URL` do proprietário do banco. Uma trava transacional serializa as migrações. Repetir o comando mantém os dados existentes.
2. Rode `pnpm check`. Para o banco nativo, use `pnpm test:postgres` com `ARTURO_TEST_DATABASE_URL` do papel arturo_app no banco de teste. O teste cria contas fictícias e exige um nome terminado em `_test`.
3. Execute `pnpm servico` com `ARTURO_DATABASE_URL` do papel arturo_app e acesse http://127.0.0.1:3401/v1/saude. A porta pode ser definida por `PORT`. A sonda informa versão e estado do banco, com HTTP 503 se o banco ficar indisponível. O serviço falha ao iniciar sem o banco preparado.
4. No checkout limpo, execute `pnpm pacote`. Dentro de `dist/<sha>`, confira `sha256sum -c SHA256SUMS`. Extraia o arquivo .tar.zst em uma pasta vazia e confira novamente `sha256sum -c SHA256SUMS` dentro dela. As somas verificam integridade. Autenticidade requer assinatura antes de promover.
5. Na pasta extraída use `node apps/api/src/migrate.mjs` e `node apps/api/src/service.mjs` com as mesmas variáveis separadas. Verifique a saúde e abra a página inicial. Não é necessário instalar dependências nessa pasta.

## RN-SEG-02 · Dados e continuidade

O serviço usa o papel restrito arturo_app. As operações por conta assumem arturo_member apenas dentro de uma transação, com políticas por linha e trava por conta. A API não recebe o papel de migração.

O comando `pnpm local` continua usando o diretório PGlite original. O serviço não copia, altera nem importa esse histórico. Para voltar ao modo pessoal, encerre o serviço e abra o modo local com o diretório de origem. As duas bases são independentes. Migração de dados pessoais exige cópia verificada e validação própria.
