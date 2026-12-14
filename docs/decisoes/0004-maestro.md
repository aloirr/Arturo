# ADR 0004 · Configuração do Maestro e contas separadas

## O que funciona

A conta local do Arturo controla o acesso ao painel. Cada usuário pode guardar até 32 cadastros extras e um perfil de orquestração. O cadastro contém fornecedor e apelido. Somente uma conta de IA com login confirmado pode ser a principal. O Arturo verifica o estado local informado pela CLI e não valida o plano ou a disponibilidade do serviço remoto. Uma conta expirada ainda pode parecer ativa se a CLI não informar a expiração.

| Fornecedor | Escolha na simulação | Verificação do login |
|---|---|---|
| ChatGPT | Modelos do Codex | Codex CLI com CODEX_HOME separado ou conta padrão autorizada |
| Claude | Famílias Opus, Sonnet e Haiku | Claude Code com CLAUDE_CONFIG_DIR separado e método claude.ai |
| Gemini, Grok, DeepSeek, Mistral e Perplexity | Modelos de referência | Cadastro pendente, sem verificador |
| Manus | Automático ou padrão do fornecedor | Cadastro pendente, sem verificador |

As opções são preferências ilustrativas. Disponibilidade no catálogo de API não garante acesso pelo plano pessoal. Todos os pedidos são simulações. Não há autenticação OAuth intermediada pelo Arturo, roteamento de assinaturas, compra de créditos ou rodízio de contas para superar limites.

## Como usar em Linux pessoal

1. Crie uma conta local, encerre o Arturo e confira os caminhos absolutos das CLIs oficiais instaladas no computador. Use apenas executáveis de sua confiança. Faça uma cópia do banco com o servidor parado antes de atualizar.
2. Substitua os exemplos abaixo. Omita o caminho de cada CLI indisponível. Com as variáveis ausentes a verificação fica desligada. A variável ARTURO_CODEX_USER do ADR 0003 habilita também a conta padrão do Codex. Para manter apenas as contas extras, deixe-a ausente.

```sh
ARTURO_MAESTRO_USER=meuusuario \
ARTURO_CODEX_BIN=/usr/local/bin/codex \
ARTURO_CLAUDE_BIN=/usr/local/bin/claude \
pnpm local
```

3. Em **Maestro → Adicionar conta**, escolha um fornecedor e um apelido como Pessoal ou Trabalho. Repita para cada conta. Nunca insira segredos no apelido.
4. Abra **Como entrar nesta conta**. Revise e execute o comando individual no terminal pessoal com a CLI oficial. Use a conta correta no fluxo do fornecedor. Cada cadastro recebe um UUID próprio em `~/.local/share/arturo/profiles`. A pasta é gerenciada pela CLI e pode conter credenciais. Não a publique ou copie para o repositório. Use uma versão do Claude Code que informe configDirectory no status e mantenha o método de armazenamento oficial. Não execute em nuvem compartilhada, dentro do Codex ou em CI.
5. Clique em **Verificar** para cada conta que deseja considerar. Ao entrar novamente na seção, repita a verificação. O servidor repete a consulta de estado da principal ao salvar. Métodos por chave não contam. O estado não é uma autorização para enviar tarefas.
6. Explore os perfis e respectivos papéis. Ajuste os modelos e selecione uma conta verificada ou **Automático**. O automático percorre as sugestões em ordem de prioridade e depois o catálogo, usando a primeira conta verificada da IA correspondente. Para distinguir contas da mesma IA, escolha explicitamente pelo apelido.
7. Clique em **Salvar perfil**. A seleção orienta o modo automático da simulação. Os modos manual e equipe conservam as escolhas explícitas. No histórico de novas tarefas, os modelos e o perfil ficam registrados como preferências. Automático como modelo deixa a decisão em aberto. As sugestões são regras locais e requerem revisão humana, em especial para fontes acadêmicas e atos jurídicos.

A ação de remover um cadastro elimina seu vínculo no Arturo e o perfil que o usa como principal. Para sair do fornecedor, antes de remover use o mesmo diretório da instrução de login com `claude auth logout` ou `codex logout`. O Arturo não encerra sessões do fornecedor e não apaga diretórios de credenciais.

## Segurança e reversão

O servidor seleciona uma conta local que já existe na inicialização. Usa política por linha em linked_accounts e maestro, valida modelos e não aceita caminhos, argumentos, saídas de CLI ou alegações de autenticação do navegador. Os verificadores só consultam o estado local. Claude Code precisa devolver o diretório exato e a forma de login esperada. A CLI pode usar configurações de armazenamento compartilhado do sistema operacional. Confirme a identidade dentro da própria ferramenta. Vários cadastros não comprovam várias identidades distintas.

A migração 002 é aditiva e transacional. Para suspender o diagnóstico, reinicie sem as variáveis acima e sem ARTURO_CODEX_USER. Para reverter a atualização, use a cópia anterior do banco em outra pasta com a versão correspondente, mantendo a atual intacta.

## Documentação consultada em 14 de dezembro de 2026 UTC

- [Codex e armazenamento da autenticação](https://developers.openai.com/codex/auth/) e [modelos](https://developers.openai.com/codex/models/)
- [Múltiplas contas do Claude Code](https://code.claude.com/docs/en/env-vars), [status](https://code.claude.com/docs/en/cli-reference), [limites de uso de OAuth](https://code.claude.com/docs/en/legal-and-compliance) e [modelos](https://platform.claude.com/docs/en/about-claude/models/overview)
- [Google](https://ai.google.dev/gemini-api/docs/models), [xAI](https://docs.x.ai/developers/models), [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing), [Manus](https://open.manus.im/docs), [Mistral](https://docs.mistral.ai/getting-started/models) e [Perplexity](https://docs.perplexity.ai/getting-started/models)
