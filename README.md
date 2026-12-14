# Arturo · 0.6.0

[Ver todas as telas no GitHub, inclusive no celular](docs/telas/README.md)

Central pessoal de agentes em português. A versão local salva contas, projetos e histórico de simulações no computador que executa o servidor. Claude, ChatGPT e Gemini, suas cotas e o progresso são ilustrativos. Nenhuma solicitação sai para provedores de IA.

## Serviço com PostgreSQL

A [arquitetura Macuxi do Arturo](docs/decisoes/0006-macuxi.md) descreve a preparação do banco, o serviço em loopback, os testes e o pacote offline. A versão pessoal continua com a base local separada.

## Usar com uma conta local

Enquanto a versão estiver em revisão, use o branch completo da série. Com Node 24 e pnpm 11.25, execute os comandos abaixo. Se baixou o ZIP, entre na pasta extraída e comece em `pnpm install`.

```sh
git clone --branch agente/T-0028-gerente-projetos https://github.com/aloirr/Arturo.git
cd Arturo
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

## Executar IA local de verdade

Em Linux x86-64 com Python 3.12, venv e libseccomp2, crie sua conta local e encerre o servidor. Na raiz do Arturo, use os comandos abaixo. Troque `visitante` pelo usuário já cadastrado. A preparação baixa o modelo e as dependências uma única vez. Reserve cerca de 1 GB de disco.

```sh
pnpm preparar:local
ARTURO_LOCAL_USER=visitante pnpm local
```

Abra **Estúdio local**, escreva o pedido e escolha **Resposta direta** ou **Equipe local**. Os quatro papéis da equipe usam o mesmo modelo Qwen2.5. O Caderno do Maestro, os resultados, a aprovação, o agendamento e a recuperação por etapa funcionam no servidor pessoal. A visão geral continua sendo o simulador dos fornecedores.

[Guia do Estúdio, custos, proteção e limites](docs/decisoes/0005-estudio.md) · [Telas do Estúdio em PDF](docs/telas/arturo.pdf)

## Configuração do Maestro

Abra **Maestro** para explorar nove perfis, editar modelos e escolher a conta principal ou o modo automático. Use [o guia de contas e verificação](docs/decisoes/0004-maestro.md) para configurar o diagnóstico no computador pessoal. O perfil só pode ser salvo após a confirmação do login de uma IA. O [PDF da galeria](docs/telas/arturo.pdf) está disponível mesmo sem instalar o sistema.

## Conexões

Em **Agentes**, veja o estado de cada integração. Consulte o [guia de diagnóstico do Codex](docs/decisoes/0003-conexoes.md) para habilitar a verificação opcional no computador pessoal. Todos os prompts continuam locais.

## Experimentar sem conta

Rode `pnpm dev` e acesse http://127.0.0.1:3400 ou abra `apps/web/dist/index.html` após `pnpm build`. O HTML avulso funciona sem servidor e restaura a demonstração ao recarregar. Nos dois modos, os interruptores são ilustrativos e não concedem permissões de execução.

## Verificar a entrega

Rode `pnpm check` para validar o código, os testes, o build e o mapa de responsáveis. O Playwright usa /usr/bin/chromium ou o caminho indicado em CHROMIUM_PATH, exige portas locais 3491 a 3494 livres e gera capturas em test-results. Os testes usam bancos temporários e dados fictícios. As provas locais podem ser repetidas sem GitHub Actions.

Leia [AGENTS.md](AGENTS.md) antes de alterar. Consulte o [escopo](docs/produto/escopo.md) e as [pendências de revisão](docs/status/entrega.md). Código próprio sem licença pública concedida nesta entrega. AVISOS.txt reúne atribuições de terceiros.
