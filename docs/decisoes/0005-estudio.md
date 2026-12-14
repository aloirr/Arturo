# ADR 0005 · Estúdio de inferência local

## Decisão e custo

A versão 0.6 introduz uma via de geração de texto offline. O simulador de fornecedores conserva a política de recusa de rotas externas. O Estúdio usa exclusivamente um processo local em CPU, sem chamadas de inferência remota. Há consumo de disco, energia e tempo da máquina. O preparo opcional requer internet. Não há cobrança de API, contratação de serviço, login de terceiros ou download de modelo implícito durante a execução.

O modelo de referência é [Qwen2.5 0.5B Instruct GGUF Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/tree/9217f5db79a29953eb74d5343926648285ec7e67), sob Apache 2.0. Os pesos não integram o Git. A escolha prioriza uma prova reproduzível em CPU. O modelo pequeno pode errar mesmo em tarefas simples. Revise o resultado antes de utilizá-lo. Não delegue decisões jurídicas, acadêmicas ou financeiras ao modelo.

## Operação pessoal

- Siga o README. O servidor reconhece apenas o nome indicado em ARTURO_LOCAL_USER se a conta já existir na inicialização. Para desativar, reinicie sem essa variável. ARTURO_ENGINE pode apontar para uma pasta absoluta privada com model.gguf e venv/bin/python. Nunca use uma pasta gravável por terceiros.
- O programa de preparação instala versões fixadas em ~/.local/share/arturo/engine. Verifica o SHA-256 dos pesos e o download da distribuição do llama-cpp-python. O worker repete a conferência dos pesos antes da inferência. Se a plataforma, a biblioteca ou os pesos falharem, o sistema não recorre a outro serviço.
- O worker recebe texto por entrada padrão. Python é executado com ambiente mínimo, isolamento de importações, tempo limite e restrições de recursos. O filtro Linux seccomp restringe sockets, execução de programas adicionais e outras chamadas. O worker falha se conseguir criar um socket. Ele ainda roda sob o usuário do sistema operacional. Esse isolamento é parcial. Use apenas binários de confiança e não ofereça o serviço pela rede.
- O Estúdio aceita pedidos de até 1.600 caracteres, caderno de até 2.000 caracteres e até 32 pedidos em fila ou em andamento. O contexto por etapa é limitado a 3.550 tokens de entrada e 320 tokens de saída. Unicode e contexto longo podem atingir o limite antes do máximo de caracteres. Faça outro pedido menor em caso de excesso.
- A execução direta usa uma etapa. A equipe salva o plano, executa proposta e revisão do plano em paralelo e envia até 780 caracteres de cada etapa à síntese. O perfil salvo do Maestro fornece a especialidade. A preferência por uma IA externa não autoriza usar a conta. Os papéis locais continuam com o mesmo modelo.
- A memória opcional incorpora uma cópia do caderno e até 900 caracteres da resposta final do pedido concluído criado mais recentemente no projeto. Alterações posteriores não mudam o contexto de pedidos já criados. O PostgreSQL separa proprietários por políticas de linha e verifica a associação ao projeto. A revisão do caderno protege contra sobrescrita entre abas.
- A fila roda em segundo plano enquanto o servidor estiver ativo. O horário é informado no fuso do dispositivo e guardado em UTC. A interface apresenta os registros em Manaus. Um agendamento vencido na ausência do servidor fica apto na próxima inicialização. Sair da conta não interrompe tarefas. Cancele antes de sair se necessário.
- O navegador consulta o andamento periodicamente. O texto parcial é transitório. A retomada repete apenas etapas inacabadas. Após interrupção do servidor uma execução em curso volta pausada quando o operador habilita novamente o motor para o mesmo usuário. Cada etapa concluída fica salva. O mesmo identificador e conteúdo não duplicam o pedido. O histórico é destinado a volumes pessoais pequenos.
- Com aprovação ativada, a resposta fica em revisão até a decisão humana. A aprovação permite que o resultado componha a memória posterior. Não autoriza comandos, publicação ou gastos. A exportação TXT inclui prompt, contexto e atividades privadas. Proteja os arquivos e as cópias do banco, que não conta com criptografia própria.
- Para voltar ao estado anterior, pare o servidor e preserve o banco. Use a cópia anterior à migração 003 em outra pasta e a versão correspondente. A exclusão do modelo não remove o histórico.

## Elegibilidade em 14 de dezembro de 2026 UTC

| Recurso | O que foi verificado | Decisão |
|---|---|---|
| Qwen local | Inferência em CPU, bloqueio de rede e teste de ponta a ponta | Habilitação explícita para um usuário |
| [OpenAI Codex](https://developers.openai.com/codex/pricing/) | O uso adicional pode consumir créditos. O diagnóstico de login não prova o saldo ou um teto | Somente diagnóstico opcional |
| [Claude Code](https://code.claude.com/docs/en/legal-and-compliance) | Restrições de intermediação das credenciais Claude.ai e do encaminhamento de solicitações de assinantes | Somente leitura opcional do estado informado pela CLI |
| [Antigravity](https://antigravity.google/docs/cli/credits/) | A opção useG1Credits desligada restringe consumo de créditos após a cota. O painel de uso é oficial | Ainda sem prova automática de plano, autenticação, restrição e elegibilidade de cada execução |
| [Gemini CLI](https://geminicli.com/docs/resources/quota-and-pricing/) | Cotas variam com autenticação. A chave de API pode gerar cobrança por uso | Sem envio |
| Grok, DeepSeek, Manus, Mistral e Perplexity | Consultar ADR 0004. Catálogo não comprova direito de uso gratuito | Sem envio |

A homologação das CLIs com contas pessoais deve ocorrer fora do Codex Cloud. Nenhuma sessão pessoal, autorização OAuth ou chave foi usada nesta validação.

## Reproduzir a prova

Com o modelo instalado, execute `node --import tsx tests/local/smoke.ts`. O teste cria banco temporário, avalia o modo direto e a equipe, verifica o uso do contexto e aprova resultados. Para o navegador, depois de `pnpm build`, rode `ARTURO_TEST_ENGINE="$HOME/.local/share/arturo/engine" pnpm exec playwright test studio.spec.ts`. O comando `pnpm check` usa respostas de teste por padrão e não baixa pesos.
