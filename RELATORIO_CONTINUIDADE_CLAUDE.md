# Continuidade do sistema ENSPS 2026

## Estado em 04/12/2026

- Repositório: `ciliocavalcante-design/sistemaensps2026`, branch de produção `main`.
- Site: `https://sistemaensps2026.pages.dev/`. O Cloudflare Pages publica os commits do GitHub. As atualizações do banco também geram commits no `main`; não sobrescrever os JSON de `storage/` com uma cópia antiga.
- O módulo de Boletim Informativo é aberto em um iframe a partir de `index.html`; sua página é `boletim.html` e a lógica principal está em `assets/js/boletim.js`.
- A logo oficial fornecida pelo usuário está em `assets/img/ensps-logo.png`. A impressão usa essa imagem local no rodapé. Evitar URLs externas como Imgur, que falharam no PDF.

## Alterações recentes no boletim

- A contagem de dias letivos de julho de 2027 foi corrigida. O retorno das férias é 26/07; os dias úteis 26 a 30 somam cinco dias letivos. As férias são identificadas pelos eventos de início e retorno, sem depender de um evento em cada dia útil.
- O PDF mantém o estilo de calendário com texto dentro de cada dia. Referência visual do usuário: `/Users/ciliocavalcante/Documents/ENSPS/2026/Boletim Informativo/Boletim Informativo 2026 Impressão.pdf`. O usuário não gostou da alternativa que retirou os textos das células e os colocou em duas colunas.
- O PDF usa fundo branco nas células e bordas coloridas, inspirado no boletim 2026. A impressão não depende de uma requisição extra de CSS porque isso falhava dentro do iframe. O CSS relevante está embutido no HTML gerado pelo botão `Gerar PDF`.
- O conteúdo da base remota do boletim não foi alterado por esses ajustes. Preservar `storage/ensps_db_boletim.json` e todas as alterações recentes feitas no site.

## Verificação

- Teste de navegador: `/Users/ciliocavalcante/Documents/Playground/boletim-2027/testar-impressao.cjs`. Ele usa uma cópia de leitura do banco remoto em `/tmp/boletim-teste-impressao.json`; atualizar essa cópia para testar dados novos.
- O teste anterior gerou 13 páginas para os 13 meses, com julho em cinco dias letivos e sem textos cortados. Confirmar a logo no PDF após qualquer mudança de impressão.
- O teste abre o boletim em iframe, bloqueia o CSS externo de impressão e verifica que o botão ainda funciona.
- A saída de revisão fica em `/Users/ciliocavalcante/Documents/Playground/boletim-2027/Boletim-2027-impressao-revisada.pdf`.

## Cuidados para próximas mudanças

- O checkout antigo `sistemaensps2026-main` está atrasado em relação ao `main` remoto. Preferir atualizar a partir do `main` atual e conferir o diff antes de publicar.
- Não restaurar o banco a partir de ZIP antigo. O ZIP em Downloads serve apenas como referência de código.
- Antes de finalizar: executar `node --check assets/js/boletim.js`, testar o PDF em iframe, conferir visualmente uma página carregada e outra com mais eventos, verificar o número de páginas e confirmar o deploy no site.
