# R-0049-revisao · T-0051

Da governança ao gerente de projetos, em complemento ao [retorno inicial](R-0049-retorno.md). A avaliação independente identificou que o Git podia ocultar arquivos novos conforme a configuração do usuário.

A revisão `234a725327233314abbd6f1c6557c83178ed666f19036d8e4c603196918e94ee` seleciona o manifesto pelo commit e recusa um manifesto local divergente. Passaram os seis testes da governança, incluindo o ensaio com um arquivo novo oculto ou ignorado pelo Git. A proposta permanece separada da aplicação.
