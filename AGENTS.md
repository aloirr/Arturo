# Arturo · regras do repositório

Trabalhe em português do Brasil. Use Manaus para comunicação e UTC nos registros técnicos. Preserve outros projetos, chaves, bancos e ambientes. Não opere o Codex dentro de outra sessão do Codex Cloud. Não use Docker neste workspace. Quando houver Graphify válido para o SHA, consulte o mapa antes do código. Sem mapa correspondente, registre a lacuna e limite a leitura aos caminhos da tarefa.

O gerente mantém um quadro único. Antes de editar confira o responsável em .coord/donos.json com node scripts/coord.mjs dono <caminho>. Solicite ações de outros responsáveis por recado. Nunca desligue os Guardiões. Configure git config core.hooksPath .githooks no clone. Os hooks são defesa local, não provam identidade, nem substituem controles do servidor.

## Entrega

1. Registre T, RF, RN e aceite no quadro. Use contratos públicos, revalide na API, teste a regra de domínio e documente decisões em ADR.
2. Um branch e PR por responsável e lote, com trailer Agente no commit. Rode pnpm check no SHA da entrega e registre falhas. Proibidos push direto à main, force push, alteração de histórico compartilhado e merge com falha.
3. Colete no SHA final os pareceres aplicáveis em paralelo de testes, corretor-redundancias, designer-ux, design-de-marca e engenheiro-software independente. Revalide quando mudar o SHA. Registre ausências, sem simular aprovação. Só o proprietário aprova a marca. Zero pendência de redundância, exceto achado leve em comentário ou título de teste registrado para o lote seguinte.
4. Governança em PR separado. Hooks, regras, donos e workflows requerem autorização do proprietário identificando PR e SHA completo antes do merge. O papel governanca é o autor técnico da proposta, não uma assinatura do proprietário. Deploy, produção, faturamento e credenciais exigem autorizações próprias.
5. CI local por enquanto. Não habilitar Actions. Quando autorizado, medir fila e duração de execuções equivalentes, dividir por tempo, isolar caches, artefatos, diretórios e bancos. Manter casos com estado compartilhado no mesmo grupo, provar cobertura única de cada caso e bloquear se faltar qualquer etapa obrigatória. Cancelar apenas execução superada do próprio PR. Um rerun por falha de infraestrutura. Validar CI no primeiro PR e rodar suíte completa no SHA da versão.

## Produto

Somente simulações nesta versão. Nenhuma rota externa de IA, recarga ou crédito comprado. Uma informação por lugar, ações agrupadas, modais preservam contexto e foco. Verifique claro e escuro, teclado e larguras 390, 768, 1366 e 1920. Sem dados pessoais em logs. Nenhuma publicação automática.
