# ENSPS 2027 — ativação do piloto D1

Escopo: somente Matemática, 6º ano, 1ª etapa, dados fictícios. Não migrar nem alterar as bases de frequência, advertências ou outros módulos. Não cadastrar matrículas reais nesta fase.

## Ativação no Cloudflare

1. Em Workers & Pages / D1, criar um banco separado, por exemplo ensps-planejamento-2027-piloto.
2. Na console SQL desse banco, executar o conteúdo completo de database/planejamento-2027.sql.
3. Em Workers & Pages > projeto sistemaensps2026 > Settings > Bindings, adicionar binding D1 de nome PLANNING_DB apontando para esse banco.
4. Nas variáveis e secrets do mesmo ambiente, criar PLANNING_PILOT_TOKEN como segredo criptografado. Gerar uma chave aleatória de pelo menos 32 caracteres em um gerenciador de senhas. Não usar a senha geral da escola, matrícula, valor de exemplo ou credencial compartilhada com professores.
5. Fazer novo deploy do projeto, mantendo a configuração de build atual. Confirmar que Pages Functions foi compilado. Não adicionar credenciais ao GitHub nem ao HTML.
6. Abrir /planejamento-2027.html > Sincronização com o servidor. Inserir a chave diretamente na tela do piloto. O segredo fica somente na memória da página e não integra a base local.
7. Testar com dados fictícios em dois navegadores: salvar no A, carregar no B, editar A e B, salvar A, confirmar conflito no B. Desconectar a rede, editar, salvar localmente, reconectar e retomar envio. Testar exportação e agenda. Confirmar versões no banco e exportar backup privado.

## Comportamento e recuperação
- O endpoint /api/planejamento-2027 responde sem cache e exige o segredo de teste. Sem binding/segredo, devolve erro de configuração; não aceita escrita anônima.
- Uma inserção condicionada à versão anterior protege contra gravações concorrentes. Revisões são registradas separadamente e o ID da operação evita duplicação por nova tentativa.
- A página preserva o rascunho local, mantém fila de envio não confirmado e distingue o salvamento local da confirmação do servidor.
- O carregamento remoto é explícito, com cópia local anterior. Não apagar a fila ou o backup para solucionar um conflito sem revisar seu conteúdo.
- Backups locais não substituem backup privado do banco. Programação de backups, retenção e recuperação precisam ser configuradas e testadas antes de produção.
- Não compartilhar a chave piloto com professores. O acesso individual será uma etapa separada, com autorização server-side por professor e plano, credencial inicial individual e sessão revogável. A matrícula identifica o professor; não comprova sua identidade.
- Sem integração com a Agenda Escolar nem alteração de dados de outros módulos. Não considerar aprovado para produção até testes reais em D1 e autenticação multiusuário.
- Se ocorrer falha de implantação, usar o histórico de deploy do Cloudflare para retornar à última implantação funcional, preservando o banco separado.

Documentação oficial: https://developers.cloudflare.com/pages/functions/bindings/ e https://developers.cloudflare.com/d1/worker-api/prepared-statements/
