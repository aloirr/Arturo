# Arturo · regras do repositório

Trabalhe em português do Brasil. Use Manaus para comunicação e UTC nos registros técnicos. Preserve outros projetos, chaves, bancos e ambientes. Não opere o Codex dentro de outra sessão do Codex Cloud. Não use Docker neste workspace. Quando houver Graphify válido para o SHA, consulte o mapa antes do código. Sem mapa correspondente, registre a lacuna e limite a leitura aos caminhos da tarefa.

O gerente mantém um quadro único. Antes de editar confira o responsável em .coord/donos.json com node scripts/coord.mjs dono <caminho>. Solicite ações de outros responsáveis por recado. Nunca desligue os Guardiões. Configure git config core.hooksPath .githooks no clone. Os hooks são defesa local, não provam identidade, nem substituem controles do servidor.

## Segurança do acesso

1. No painel do servidor a pessoa entra por e-mail. A API verifica a senha gravada sem aplicar a política de criação no login. Para senhas novas em todos os perfis, inclusive o superadministrador, exigir de 8 a 200 caracteres, uma letra e um caractere especial. Ignorar espaços internos no mínimo de oito e recusar espaços nas pontas. Confirmar a nova senha. Ela deve diferir do e-mail e, na troca, da atual. Usar um contrato comum e testar a revalidação pela API.
2. A configuração privada identifica a conta inicial. Antes da confirmação pelo titular, a entrada só permite criar a senha. Um código tem destino fixo, prazo, limite de tentativas e consumo único vinculado ao navegador. Nenhuma senha, código, cookie, chave ou dado pessoal em logs, recados, URLs, evidências públicas ou mensagens de erro. Nas provas, usar contas descartáveis e transporte isolado.
3. No servidor, limitar tentativas, revogar sessões na troca e aplicar inatividade de uma hora. Limitar a sessão administrativa a oito horas e as demais a doze. O relógio do banco decide. Atualizações automáticas não renovam a sessão. Manter HTTPS, origem exata, cookie protegido, papéis de banco separados, isolamento por proprietário e auditoria sem segredos. Preservar o modo pessoal e o histórico de cada titular.

## Tudo local antes do GitHub

Antes do envio final, executar no Bash nativo a verificação do projeto, os testes com PostgreSQL local isolado e as revisões aplicáveis. Corrigir as falhas na sessão. Consolidar um commit e um envio por dono e lote. Registrar no PR os resultados, os riscos, os passos de recuo e o SHA testado. A gerência confere identidade, estado da main, revisões, conflitos e verificações obrigatórias antes de integrar um PR comum. O Git do Arturo usa SHA-256 de 64 caracteres.

## Entrega

1. Registre T, RF, RN e aceite no quadro. Use contratos públicos, revalide na API, teste a regra de domínio e documente decisões em ADR.
2. Um branch e PR por responsável e lote, com trailer Agente no commit. Rode pnpm check no SHA da entrega e registre falhas. Proibidos push direto à main, force push, alteração de histórico compartilhado e merge com falha.
3. Colete no SHA final os pareceres aplicáveis em paralelo de testes, corretor-redundancias, designer-ux, design-de-marca e engenheiro-software independente. Revalide quando mudar o SHA. Registre ausências, sem simular aprovação. Só o proprietário aprova a marca. Resolver todas as redundâncias antes de enviar, inclusive em comentários e títulos de testes.
4. Governança em PR separado. Hooks, regras, donos e workflows requerem a declaração do proprietário `autorizo o merge do PR #N no commit <SHA completo>` antes do merge. O papel governanca é o autor técnico da proposta, não uma assinatura do proprietário. Deploy, produção, faturamento e credenciais exigem autorizações próprias.
5. CI local por enquanto. Não habilitar Actions. Quando autorizado, medir fila e duração de execuções equivalentes, dividir por tempo, isolar caches, artefatos, diretórios e bancos. Manter casos com estado compartilhado no mesmo grupo, provar cobertura única de cada caso e bloquear se faltar qualquer etapa obrigatória. Cancelar apenas execução superada do próprio PR. Um rerun por falha de infraestrutura. Validar CI no primeiro PR e rodar suíte completa no SHA da versão.

## Publicação

Na versão candidata, rodar `pnpm validar:versao` sobre o SHA final com PostgreSQL compatível. Conferir o pacote extraído, assinatura Ed25519, inventário, migrações, restauração, acesso e saúde. A chave de ensaio não aprova uma entrega. Produção exige pacote aprovado para a versão e o SHA, autorização de implantação e operação fixa no fluxo autorizado do BAP. Usar OIDC, credenciais segregadas no servidor e uma implantação por vez. Proibidos comandos livres na VM, compartilhamento de segredos entre projetos e publicação com resultado anterior incerto.

## Produto

Somente simulações nesta versão. Nenhuma rota externa de IA, recarga ou crédito comprado. Uma informação por lugar, ações agrupadas, modais preservam contexto e foco. Verifique claro e escuro, teclado e larguras 390, 768, 1366 e 1920. Nenhuma publicação automática.
