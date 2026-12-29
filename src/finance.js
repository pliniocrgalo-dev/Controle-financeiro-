export const DEFAULT_CATEGORIES = {
  "Gastos básicos": ["Aluguel", "Luz", "Água", "Internet", "Alimentação", "Feira", "Farmácia", "Academia", "Outros"],
  Trabalho: ["Hospedagem", "Transporte", "Alimentação", "Combustível", "Outros"],
  Lazer: ["Bebidas", "Alimentação", "Passeios", "Combustível", "Ingressos", "Passagem", "Outros"],
};
export const DEFAULT_INCOME_CATEGORIES = ["Salário", "Serviços e trabalhos", "Rendimentos", "Outras receitas"];
export const money = (n) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(n || 0));
export function totals(transactions, month = null, year = null) {
  const list = transactions.filter(t => { const d = new Date(`${t.date}T12:00:00`); return (!month || d.getMonth() + 1 === month) && (!year || d.getFullYear() === year); });
  const income = list.filter(t => t.type === "Receita").reduce((s,t) => s + Number(t.amount), 0);
  const expenses = list.filter(t => t.type === "Despesa").reduce((s,t) => s + Number(t.amount), 0);
  return { income, expenses, balance: income - expenses };
}
export function emergencyTarget(basicMonthlyExpenses) { return Math.max(0, Number(basicMonthlyExpenses || 0) * 6); }
export function groupExpenses(transactions, field = "className") {
  return transactions.filter(t => t.type === "Despesa").reduce((acc,t) => { const key = t[field] || "Sem categoria"; acc[key] = (acc[key] || 0) + Number(t.amount); return acc; }, {});
}
export function estimateCdi({principal=0, monthlyContribution=0, annualCdi=0, cdiPercent=100, months=0}) {
  const monthlyRate = Math.pow(1 + (annualCdi / 100) * (cdiPercent / 100), 1 / 12) - 1;
  let balance = Number(principal);
  for (let i=0; i<Number(months); i++) balance = balance * (1 + monthlyRate) + Number(monthlyContribution);
  return { balance, invested: Number(principal) + Number(monthlyContribution) * Number(months), earnings: balance - (Number(principal) + Number(monthlyContribution) * Number(months)) };
}

// Build trigger: preparar compilação do APK Android.
