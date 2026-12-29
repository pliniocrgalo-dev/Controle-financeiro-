import { describe, it, expect } from "vitest";
import { totals, emergencyTarget, groupExpenses, estimateCdi } from "./finance.js";
const data = [
 {type:"Receita", amount:5000, date:"2026-12-01", className:"Salário"},
 {type:"Despesa", amount:1000, date:"2026-12-02", className:"Gastos básicos", subcategory:"Aluguel"},
 {type:"Despesa", amount:500, date:"2026-11-02", className:"Lazer", subcategory:"Passeios"},
];
describe("cálculos financeiros", () => {
 it("calcula receitas, despesas e saldo do mês", () => expect(totals(data,12,2026)).toEqual({income:5000,expenses:1000,balance:4000}));
 it("calcula balanço anual", () => expect(totals(data,null,2026).expenses).toBe(1500));
 it("define reserva equivalente a seis meses", () => expect(emergencyTarget(2500)).toBe(15000));
 it("agrupa despesas por classe", () => expect(groupExpenses(data)).toEqual({"Gastos básicos":1000,Lazer:500}));
 it("projeta rendimento composto positivo", () => expect(estimateCdi({principal:1000,annualCdi:10,cdiPercent:100,months:12}).balance).toBeGreaterThan(1000));
});
