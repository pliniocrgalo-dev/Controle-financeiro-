# Meu Controle Financeiro

Aplicação web responsiva para controle financeiro pessoal. A primeira versão inclui:

- Cadastro manual de receitas e despesas, com classes e subclasses.
- Classes iniciais: Gastos básicos, Trabalho e Lazer.
- Balanço mensal e anual.
- Planejamento de percentuais sobre as receitas.
- Reserva de emergência calculada como seis vezes os gastos básicos do mês selecionado.
- Cadastro manual de investimentos da reserva e registro de aportes/retiradas.
- Relatórios por classe e subclasse, gráficos e exportação CSV compatível com Excel.
- Persistência local no navegador (localStorage).

## Requisitos

- Node.js 20 ou superior
- npm

## Executar localmente

\`\`\`bash
npm install
npm run dev
\`\`\`

## Testes e compilação

\`\`\`bash
npm test
npm run build
\`\`\`

## Observações importantes

- Esta é uma versão inicial de desenvolvimento. Os dados permanecem no navegador/dispositivo em que foram cadastrados; ainda não há login, sincronização em nuvem ou backup automático.
- A rentabilidade CDI ainda não é creditada automaticamente ao saldo efetivo da reserva. Os parâmetros dos investimentos são cadastrados para a próxima etapa de cálculo e conciliação manual.
- A meta de reserva usa os gastos básicos registrados no mês selecionado. A definição de média de vários meses poderá ser configurada em versão posterior.
- A exportação atual é CSV, que pode ser aberto no Excel. Exportação PDF e empacotamento Android via Capacitor ainda serão adicionados.
- Não informe credenciais bancárias nem dados sensíveis.
