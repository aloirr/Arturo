# ADR 0003 · Diagnóstico opcional do Codex CLI

## Decisão

Manter a execução no simulador. O login ChatGPT pode usar recursos incluídos no plano. Após o limite, créditos disponíveis podem ser consumidos. A API usa faturamento separado. A leitura de cotas pelo App Server não garante um teto de cobrança por execução. Assim o diagnóstico informa só o método de login. Saldo e autorização para executar permanecem desconhecidos e bloqueados, respectivamente.

## Como habilitar na máquina pessoal

1. Em computador pessoal confiável com Linux, use a CLI oficial e o fluxo de login ChatGPT do fornecedor. Não use chaves nem cole credenciais no Arturo. Não faça isso em CI, no Codex Cloud ou em uma sessão aninhada.
2. Crie uma conta local no Arturo. Encerre o serviço e confirme o caminho absoluto da CLI instalada. A conta deve existir antes de reiniciar o serviço.
3. Na raiz do Arturo, ajuste o exemplo ao seu usuário local em minúsculas e ao executável oficial de confiança. O processo usa o diretório pessoal padrão e um PATH mínimo. Instalações que dependem de perfis especiais ou variáveis extras podem não funcionar.

```sh
ARTURO_CODEX_USER=meuusuario ARTURO_CODEX_BIN=/usr/local/bin/codex pnpm local
```

4. Acesse **Agentes → Verificar login**. Para desativar, reinicie o serviço sem essas duas variáveis.

## Limites e privacidade

POST /v1/connections/codex exige sessão da conta, origem local e corpo vazio em JSON. A API usa o executável escolhido pelo operador com os argumentos fixos `login status`, sem shell, limite de cinco segundos, ambiente reduzido e resposta limitada. Nunca configure programas não confiáveis. O resultado da CLI pode incluir fragmentos de chave. O Arturo descarta o texto e expõe apenas uma classificação. Não lê arquivos de credenciais. Uma resposta diferente da mensagem reconhecida não habilita a conta. Não há execução de tarefas, troca de tokens, compra de créditos nem ativação de APIs.

A validação automatizada usa executável fictício e contas temporárias. Login pessoal real e comportamento das instalações específicas continuam sem homologação.

## Fontes oficiais consultadas em 14 de dezembro de 2026 UTC

- [Autenticação do Codex](https://developers.openai.com/codex/auth/)
- [CLI e código de saída](https://developers.openai.com/codex/cli/reference/)
- [Implementação de login status](https://github.com/openai/codex/blob/main/codex-rs/cli/src/login.rs)
- [Limites e créditos](https://developers.openai.com/codex/pricing/)
- [App Server e consulta de cotas](https://developers.openai.com/codex/app-server/)
