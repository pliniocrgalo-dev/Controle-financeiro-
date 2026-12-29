export const DEFAULT_CATEGORIES = {
  "Gastos básicos": ["Aluguel", "Luz", "Água", "Internet", "Alimentação", "Feira", "Farmácia", "Academia", "Outros"],
  Trabalho: ["Hospedagem", "Transporte", "Alimentação", "Combustível", "Outros"],
  Lazer: ["Bebidas", "Alimentação", "Passeios", "Combustível", "Ingressos", "Passagem", "Outros"],
  Assinaturas: ["Netflix", "HBO Max", "Spotify", "Seguros", "Planos de saúde", "Outros"],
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

export function averageBasicExpensesLastThreeMonths(transactions, referenceDate = new Date()) {
  const anchor = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1);
  const monthlyExpenses = Array.from({ length: 3 }, (_, i) => {
    const month = new Date(anchor.getFullYear(), anchor.getMonth() - i, 1);
    return transactions.filter(t => {
      const date = new Date(`${t.date}T12:00:00`);
      return t.type === "Despesa" && t.className === "Gastos básicos" &&
        date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
    }).reduce((sum, t) => sum + Number(t.amount || 0), 0);
  });
  const monthsWithExpenses = monthlyExpenses.filter(value => value > 0);
  if (!monthsWithExpenses.length) return 0;
  return monthsWithExpenses.reduce((sum, value) => sum + value, 0) / monthsWithExpenses.length;
}

export function parseBcbDate(value) {
  const [day, month, year] = String(value || "").split("/");
  return day && month && year ? `${year}-${month.padStart(2,"0")}-${day.padStart(2,"0")}` : "";
}

// Replica a acumulação diária de títulos pós-fixados indexados à Taxa DI.
// rates: [{ date: "YYYY-MM-DD", value: 0.05 }] em % ao dia (SGS 12).
export function calculateCdiPerformance(account, movements, rates, referenceDate = new Date()) {
  const cdiPercent = Math.max(0, Number(account?.cdiPercent || 0));
  const accountMoves = (movements || [])
    .filter(move => move.accountId === account?.id && Number(move.amount) > 0)
    .map(move => ({ ...move, date: String(move.date || "") }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const dailyRates = (rates || [])
    .filter(rate => rate.date && Number.isFinite(Number(rate.value)))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  let principal = 0;
  let balance = 0;
  let movementIndex = 0;
  let totalEarnings = 0;
  let monthlyEarnings = 0;
  let dailyEarnings = 0;
  let lastRateDate = "";
  const monthKey = `${referenceDate.getFullYear()}-${String(referenceDate.getMonth()+1).padStart(2,"0")}`;

  const applyMovement = move => {
    const amount = Number(move.amount);
    if (move.kind === "Aporte") {
      principal += amount;
      balance += amount;
    } else if (move.kind === "Retirada" && balance > 0) {
      const redeemed = Math.min(amount, balance);
      const remainingRatio = (balance - redeemed) / balance;
      principal *= remainingRatio;
      balance -= redeemed;
    }
  };

  for (const rate of dailyRates) {
    while (movementIndex < accountMoves.length && accountMoves[movementIndex].date <= rate.date) {
      applyMovement(accountMoves[movementIndex]);
      movementIndex += 1;
    }
    const dailyRate = Math.max(0, Number(rate.value)) / 100;
    const effectiveRate = dailyRate * cdiPercent / 100;
    const gain = balance * effectiveRate;
    balance += gain;
    totalEarnings += gain;
    dailyEarnings = gain;
    lastRateDate = rate.date;
    if (rate.date.slice(0, 7) === monthKey) monthlyEarnings += gain;
  }

  while (movementIndex < accountMoves.length) {
    applyMovement(accountMoves[movementIndex]);
    movementIndex += 1;
  }

  const invested = Math.max(0, principal);
  const total = Math.max(0, balance);
  return {
    invested,
    earnings: total - invested,
    total,
    dailyEarnings,
    monthlyEarnings,
    lastRateDate,
    businessDays: dailyRates.filter(rate => rate.date <= (lastRateDate || "0000-00-00")).length,
    cdiPercent,
  };
}
