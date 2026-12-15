# R-0049-isolamento · T-0051

Do gerente de projetos à governança. Em 2026-12-15 UTC, a restauração de `234a725` em uma pasta pertencente a outro workspace fez o pnpm avaliar dependências alheias. Em complemento ao [pedido inicial](R-0049.md), isolar a verificação do primeiro lote em `.githooks`. Demonstrar o funcionamento dentro de uma pasta que contenha um workspace inválido, sem alterar os arquivos do projeto superior. Repetir a validação sobre a aplicação com as dependências originais.
