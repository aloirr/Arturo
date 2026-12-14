# Arturo · 0.7.0 em desenvolvimento

[Ver a galeria da versão pessoal](docs/telas/README.md)

Central de agentes em português. O painel simula o trabalho da equipe, as cotas e o progresso. Nenhuma solicitação sai para provedores de IA.

## Serviço com PostgreSQL

O serviço salva contas, projetos, simulações e o **Caderno** no PostgreSQL do servidor. Em **Maestro**, escolha um dos nove perfis e use a equipe sugerida na próxima simulação. O serviço mantém desativados os logins de provedores, as ferramentas do computador pessoal e a inferência local.

Para conferir a versão em uma cópia limpa desta revisão, instale as dependências e rode `pnpm validar:versao`. O [guia de serviço e entrega](docs/decisoes/0007-servico.md) explica os pré-requisitos, a origem HTTPS, o cadastro fechado e a validação offline. A [preparação do PostgreSQL](docs/decisoes/0006-macuxi.md) continua válida.

## Usar com uma conta local

Na raiz desta revisão, com Node 24 e pnpm 11.25, execute os comandos abaixo. O [ramo público T-0028](https://github.com/aloirr/Arturo/tree/agente/T-0028-gerente-projetos) corresponde à versão pessoal 0.6.0.

```sh
git config core.hooksPath .githooks
pnpm install --frozen-lockfile
pnpm local
```

1. Abra http://127.0.0.1:3401 no mesmo computador. Escolha **Criar conta local** e use uma senha exclusiva do Arturo. Não há recuperação automática de senha.
2. Selecione **Meu projeto** ou crie outro. Ajuste a equipe no botão ao lado de **Fluxo de trabalho**.
3. Descreva uma tarefa de exemplo e clique em **Executar**. O Arturo registra o texto e, se houver anexo, apenas o nome do arquivo. Evite dados sensíveis.
4. Pause a simulação, saia por **Minha conta** e entre novamente. Em **Histórico**, abra o registro e escolha **Continuar simulação**.
5. Para encerrar o servidor, use Ctrl+C. Para voltar, rode `pnpm local` com o mesmo diretório de dados.

O servidor usa PostgreSQL embarcado via PGlite. Por padrão os dados ficam em `~/.local/share/arturo/postgres`. Não há criptografia do banco em repouso. Mantenha a pasta privada, fora do repositório, e não exponha o serviço à rede. Veja [segurança, limites e cópia de segurança](docs/decisoes/0002-local.md).

## Estúdio no computador pessoal

Em Linux x86-64 com Python 3.12, venv e libseccomp2, crie sua conta local e encerre o servidor. Na raiz do Arturo, use os comandos abaixo. Troque `visitante` pelo usuário já cadastrado. A preparação baixa o modelo e as dependências uma única vez. Reserve cerca de 1 GB de disco.

```sh
pnpm preparar:local
ARTURO_LOCAL_USER=visitante pnpm local
```

Abra **Estúdio local**, escreva o pedido e escolha **Resposta direta** ou **Equipe local**. Os quatro papéis da equipe usam o mesmo modelo Qwen2.5. O Caderno do Maestro, os resultados, a aprovação, o agendamento e a recuperação por etapa funcionam no servidor pessoal. A visão geral continua sendo o simulador dos fornecedores.

[Guia do Estúdio, custos, proteção e limites](docs/decisoes/0005-estudio.md) · [Telas do Estúdio em PDF](docs/telas/arturo.pdf)

## Configuração do Maestro no computador pessoal

Abra **Maestro** para explorar nove perfis, editar modelos e escolher a conta principal ou o modo automático. Use [o guia de contas e verificação](docs/decisoes/0004-maestro.md) para configurar o diagnóstico no computador pessoal. O perfil só pode ser salvo após a confirmação do login de uma IA. O [PDF da galeria](docs/telas/arturo.pdf) está disponível mesmo sem instalar o sistema.

## Conexões no computador pessoal

Em **Agentes**, veja o estado de cada integração. Consulte o [guia de diagnóstico do Codex](docs/decisoes/0003-conexoes.md) para habilitar a verificação opcional no computador pessoal. Todos os prompts continuam locais.

## Experimentar sem conta

Rode `pnpm dev` e acesse http://127.0.0.1:3400 ou abra `apps/web/dist/index.html` após `pnpm build`. O HTML avulso funciona sem servidor e restaura a demonstração ao recarregar. Nos dois modos, os interruptores são ilustrativos e não concedem permissões de execução.

## Verificar a entrega

Rode `pnpm check` para validar o código, os testes, o build e o mapa de responsáveis. O Playwright usa /usr/bin/chromium ou o caminho indicado em CHROMIUM_PATH, exige portas locais 3491 a 3494 livres e gera capturas em test-results. Os testes usam bancos temporários e dados fictícios. As provas locais podem ser repetidas sem GitHub Actions.

Leia [AGENTS.md](AGENTS.md) antes de alterar. Consulte o [escopo](docs/produto/escopo.md) e as [pendências de revisão](docs/status/entrega.md). Código próprio sem licença pública concedida nesta entrega. AVISOS.txt reúne atribuições de terceiros.
