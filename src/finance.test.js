import { describe, it, expect } from "vitest";
import { DEFAULT_CATEGORIES, totals, emergencyTarget, averageBasicExpensesLastThreeMonths, groupExpenses, expenseBreakdownByClass, estimateCdi, calculateCdiPerformance, parseBcbDate } from "./finance.js";
import { createBackupPayload, parseBackupPayload } from "./backup.js";
const data = [
 {type:"Receita", amount:5000, date:"2026-12-01", className:"Salário"},
 {type:"Despesa", amount:1000, date:"2026-12-02", className:"Gastos básicos", subcategory:"Aluguel"},
 {type:"Despesa", amount:500, date:"2026-11-02", className:"Lazer", subcategory:"Passeios"},
];
describe("cálculos financeiros", () => {
 it("calcula receitas, despesas e saldo do mês", () => expect(totals(data,12,2026)).toEqual({income:5000,expenses:1000,balance:4000}));
 it("calcula balanço anual", () => expect(totals(data,null,2026).expenses).toBe(1500));
 it("define reserva equivalente a seis meses", () => expect(emergencyTarget(2500)).toBe(15000));
 it("inclui a classe Assinaturas com as subclasses solicitadas", () => expect(DEFAULT_CATEGORIES["Assinaturas"]).toEqual(["Netflix","HBO Max","Spotify","Seguros","Planos de saúde","Outros"]));
 it("calcula a média dos três meses anteriores, desconsiderando o mês de referência e considerando apenas meses com gastos básicos", () => {
  const entries = [
   {type:"Despesa",className:"Gastos básicos",amount:1200,date:"2026-12-02"},
   {type:"Despesa",className:"Gastos básicos",amount:900,date:"2026-11-10"},
   {type:"Despesa",className:"Gastos básicos",amount:600,date:"2026-10-10"},
   {type:"Despesa",className:"Gastos básicos",amount:300,date:"2026-09-10"},
   {type:"Despesa",className:"Lazer",amount:900,date:"2026-11-10"},
   {type:"Receita",className:"Gastos básicos",amount:5000,date:"2026-09-10"},
  ];
  const average = averageBasicExpensesLastThreeMonths(entries, new Date(2026,11,28));
  expect(average).toBe(600);
  expect(emergencyTarget(average)).toBe(3600);
 });
 it("desconsidera gastos do mês atual e retorna zero quando os três meses anteriores não têm gastos básicos", () => {
  expect(averageBasicExpensesLastThreeMonths([], new Date(2026,11,28))).toBe(0);
 });
 it("agrupa despesas por classe", () => expect(groupExpenses(data)).toEqual({"Gastos básicos":1000,Lazer:500}));

 it("agrupa despesas mensais por classe e subclasse sem misturar subclasses homônimas", () => {
  const result = expenseBreakdownByClass([
   {type:"Despesa",className:"Gastos básicos",subcategory:"Alimentação",amount:300},
   {type:"Despesa",className:"Lazer",subcategory:"Alimentação",amount:200},
   {type:"Despesa",className:"Gastos básicos",subcategory:"Luz",amount:100},
   {type:"Receita",className:"Salário",subcategory:"Salário",amount:5000},
  ]);
  expect(result[0].className).toBe("Gastos básicos");
  expect(result[0].total).toBe(400);
  expect(result[0].percentage).toBeCloseTo(66.6667,3);
  expect(result[0].subcategories.map(x=>x.subcategory)).toEqual(["Alimentação","Luz"]);
  expect(result[1].className).toBe("Lazer");
 });
 it("cria e valida backup apenas com chaves do aplicativo", () => {
  const backup = createBackupPayload([["mcf_transactions",'[]'],["mcf_goals",'{"Reserva":35}'],["other","ignored"]],"2026-12-29T00:00:00.000Z");
  const restored = parseBackupPayload(JSON.stringify(backup));
  expect(Object.keys(restored)).toEqual(["mcf_transactions","mcf_goals"]);
  expect(JSON.parse(restored.mcf_goals).Reserva).toBe(35);
 });
 it("rejeita backup inválido ou dados corrompidos", () => {
  expect(() => parseBackupPayload("{}")).toThrow();
  expect(() => parseBackupPayload({format:"meu-controle-financeiro",version:1,data:{mcf_transactions:"not-json"}})).toThrow();
 });


 it("converte datas da série SGS do Banco Central", () => {
  expect(parseBcbDate("29/12/2026")).toBe("2026-12-29");
 });
 it("acumula CDI diário com juros compostos e percentual contratado", () => {
  const result = calculateCdiPerformance(
   {id:"cdb-1",cdiPercent:100},
   [{id:"m1",accountId:"cdb-1",kind:"Aporte",amount:1000,date:"2026-12-01"}],
   [{date:"2026-12-01",value:0.05},{date:"2026-12-02",value:0.05}],
   new Date(2026,11,2)
  );
  expect(result.invested).toBe(1000);
  expect(result.total).toBeCloseTo(1001.00025,7);
  expect(result.earnings).toBeCloseTo(1.00025,7);
  expect(result.monthlyEarnings).toBeCloseTo(1.00025,7);
  expect(result.dailyEarnings).toBeCloseTo(0.50025,7);
 });
 it("aplica o percentual contratado do CDI", () => {
  const result = calculateCdiPerformance(
   {id:"cdb-110",cdiPercent:110},
   [{accountId:"cdb-110",kind:"Aporte",amount:1000,date:"2026-12-01"}],
   [{date:"2026-12-01",value:0.05}],
   new Date(2026,11,1)
  );
  expect(result.total).toBeCloseTo(1000.55,7);
 });
 it("considera aportes e retiradas nas datas e mantém rendimento acumulado", () => {
  const result = calculateCdiPerformance(
   {id:"cdb-2",cdiPercent:100},
   [
    {accountId:"cdb-2",kind:"Aporte",amount:1000,date:"2026-12-01"},
    {accountId:"cdb-2",kind:"Retirada",amount:200,date:"2026-12-02"},
   ],
   [{date:"2026-12-01",value:0.05},{date:"2026-12-02",value:0.05},{date:"2026-12-03",value:0.05}],
   new Date(2026,11,3)
  );
  expect(result.total).toBeGreaterThan(800);
  expect(result.invested).toBeLessThan(1000);
  expect(result.earnings).toBeGreaterThan(0);
 });

 it("projeta rendimento composto positivo", () => expect(estimateCdi({principal:1000,annualCdi:10,cdiPercent:100,months:12}).balance).toBeGreaterThan(1000));
});
