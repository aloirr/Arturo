# Arturo · 0.2.0

Demonstração pessoal em português. Os nomes dos agentes, cotas e andamento ilustram o produto. Todas as tarefas são transitórias. Recarregar a página restaura o cenário inicial. Não há autenticação, banco de produção nem consulta a provedores.

## Executar

Use Node 24, pnpm 11.25 e Chromium. Na raiz do clone, configure o Guardião e instale com o arquivo de resolução fixo.

```sh
git config core.hooksPath .githooks
pnpm install --frozen-lockfile
pnpm dev
```

A interface abre em http://127.0.0.1:3400. Para gerar um HTML autônomo com fonte, estilos e ícones incorporados, rode `pnpm build` e abra `apps/web/dist/index.html` num navegador que aceite arquivos locais. Como alternativa, rode `pnpm exec vite preview apps/web --host 127.0.0.1 --port 3400`. Nenhuma instalação é necessária para o HTML já entregue.

## Roteiro de demonstração

1. Verifique a indicação Demonstração. Clique em um cartão para descobrir o fornecedor e selecionar o modo manual.
2. Escolha um projeto ou crie um. Edite a equipe pelo botão ao lado de Fluxo de trabalho.
3. Digite um pedido e clique em Executar. O anexo apenas registra o nome, sem ler o conteúdo.
4. Pause, confira o histórico e continue a simulação. Use o ícone de lua para mudar o tema.
5. Os interruptores mostram preferências do desenho do produto. Nenhum deles concede permissão real. A seleção automática e econômica é ilustrativa.

## Fundação e testes

A API Fastify opcional roda separadamente com `pnpm api` em 127.0.0.1 na porta 3401. GET /health informa o modo e POST /v1/simulations/validate valida o pedido sem executá-lo. O painel utiliza a mesma política diretamente no navegador, sem depender de rede. Consulte packages/contracts e packages/policies.

Rode `pnpm check`. O Playwright usa /usr/bin/chromium ou o caminho CHROMIUM_PATH, exige a porta local 3491 livre e gera capturas em test-results. Não há workflows GitHub Actions. Testes locais não consomem minutos do GitHub. Os hooks não são instalados automaticamente no clone.

Leia AGENTS.md antes de alterar. Código próprio sem licença pública concedida nesta entrega. AVISOS.txt reúne atribuições de componentes de terceiros.
