# Arturo em telas · 0.6.0

[Ver as onze telas em um único PDF](arturo.pdf)

Abra qualquer imagem para ampliar. No iPhone, se a prévia da conversa não carregar, abra esta galeria no Safari. Cada título também leva ao arquivo no GitHub, onde é possível baixar a imagem. A galeria é pública e usa dados fictícios de teste. O Estúdio mostra uma inferência local real com um pedido de teste. Cotas e agentes externos são ilustrativos.

[Estúdio no celular](estudio-celular.png) · [Estúdio](estudio.png) · [Maestro no celular](maestro-celular.png) · [Maestro](maestro.png) · [Celular](celular.png) · [Painel](painel.png) · [Conexões](conexoes.png) · [Conexões no celular](conexoes-celular.png) · [Acesso no celular](login-celular.png) · [Acesso no computador](login.png) · [Modo escuro](escuro.png)

## [Estúdio local no celular](estudio-celular.png)

<img src="estudio-celular.png" alt="Estúdio local com a resposta do modelo em CPU e o Caderno do Maestro" width="390">

## [Estúdio local no computador](estudio.png)

![Inferência local, fila e controles para aprovar e exportar um resultado](estudio.png)

## [Configuração do Maestro no celular](maestro-celular.png)

<img src="maestro-celular.png" alt="Seleção de perfis e contas de demonstração no celular" width="390">

## [Configuração do Maestro](maestro.png)

![Sugestões de branding, duas contas fictícias do Claude e modelos de oito IAs](maestro.png)

## [Visão geral no celular](celular.png)

<img src="celular.png" alt="Arturo no celular com cotas de exemplo, tarefa e etapas" width="390">

## [Painel pessoal](painel.png)

![Simulação pausada em um projeto de exemplo](painel.png)

## [Conexões no celular](conexoes-celular.png)

<img src="conexoes-celular.png" alt="Verificação opcional do login do Codex e bloqueio de gastos" width="390">

## [Conexões no computador](conexoes.png)

![Agentes e proteção de custos no tema escuro](conexoes.png)

## [Acesso no celular](login-celular.png)

<img src="login-celular.png" alt="Acesso à conta local pelo celular" width="390">

## [Acesso no computador](login.png)

![Formulário de entrada no Arturo](login.png)

## [Modo escuro](escuro.png)

![Demonstração com tema escuro](escuro.png)

## Como manter as imagens disponíveis

Em cada entrega visual, rode `pnpm check`, confira as capturas fictícias do Playwright em `test-results` e atualize apenas os arquivos correspondentes em `docs/telas`. Não publique capturas recebidas pelo chat, dados de contas reais ou a pasta inteira de resultados. Registre as telas no lote de documentação.

Depois de atualizar o índice e as imagens, execute novamente `pnpm exec playwright test galeria.spec.ts`. Ele verifica o inventário e a decodificação das imagens e produz uma página por tela. Copie `test-results/arturo.pdf` para `docs/telas/arturo.pdf` antes da validação final.

Após enviar o branch, confirme a leitura do PDF e dos PNGs no GitHub e compare com os arquivos locais. Na resposta inclua links HTTPS para esta galeria e para as principais telas pelo SHA completo da versão. Evite depender da prévia do chat, de caminhos locais ou de links temporários. Preserve a versão anterior pelo histórico.
