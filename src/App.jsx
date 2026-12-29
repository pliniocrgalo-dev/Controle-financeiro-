import React, { useEffect, useMemo, useRef, useState } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from "recharts";
import { LayoutDashboard, ArrowLeftRight, Target, ShieldCheck, ChartNoAxesCombined, Settings, Plus, Trash2, Download, Upload, Wallet } from "lucide-react";
import { DEFAULT_CATEGORIES, DEFAULT_INCOME_CATEGORIES, money, totals, emergencyTarget, averageBasicExpensesLastThreeMonths, groupExpenses, expenseBreakdownByClass, calculateCdiPerformance, parseBcbDate } from "./finance.js";
import { createBackupPayload, parseBackupPayload } from "./backup.js";

const COLORS = ["#168b70", "#4786c7", "#d69b42", "#9b75bd", "#d46b6b", "#719b9a"];
const today = new Date().toISOString().slice(0,10);
const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

export default function App() {
  const [transactions,setTransactions] = useState(() => load("mcf_transactions", []));
  const [categories,setCategories] = useState(() => {
    const saved = load("mcf_categories", DEFAULT_CATEGORIES);
    return {...saved, "Assinaturas": saved["Assinaturas"] || [...DEFAULT_CATEGORIES["Assinaturas"]], "Outros": saved["Outros"] || ["Outros"]};
  });
  const [incomeCategories,setIncomeCategories] = useState(() => load("mcf_income_categories", DEFAULT_INCOME_CATEGORIES));
  const [accounts,setAccounts] = useState(() => load("mcf_accounts", []));
  const [cdiRate,setCdiRate] = useState(() => load("mcf_cdi_rate", null));
  const [cdiLoading,setCdiLoading] = useState(false);
  const [cdiError,setCdiError] = useState("");
  const [cdiDailyRates,setCdiDailyRates] = useState(() => load("mcf_cdi_daily_rates", { rates: [] })?.rates || []);
  const [cdiHistoryError,setCdiHistoryError] = useState("");
  const [reserveMoves,setReserveMoves] = useState(() => load("mcf_reserve_moves", []));
  const [goals,setGoals] = useState(() => ({...{"Gastos básicos":40,"Trabalho":15,"Lazer":10,"Assinaturas":0,"Reserva":35},...load("mcf_goals", {})}));
  const [tab,setTab] = useState("Início");
  const backupInputRef = useRef(null);
  const [detail,setDetail] = useState(null);
  const [selectedExpenseClass,setSelectedExpenseClass] = useState("");
  const [form,setForm] = useState({type:"Despesa",date:today,description:"",amount:"",className:"Gastos básicos",subcategory:"Aluguel",paymentMethod:"À vista",discount:"",installments:""});
  const [editForm,setEditForm] = useState(null);
  const [period,setPeriod] = useState(String(new Date().getFullYear()));
  const [month,setMonth] = useState(String(new Date().getMonth()+1));
  const [newClass,setNewClass] = useState("");
  const [newSub,setNewSub] = useState("");
  const [aporte,setAporte] = useState({accountId:"",amount:"",date:today,kind:"Aporte",note:""});
  const persist = (key,value,setter) => { setter(value); localStorage.setItem(key,JSON.stringify(value)); };
  const saveTransactions = v => persist("mcf_transactions",v,setTransactions);
  const saveCategories = v => persist("mcf_categories",v,setCategories);
  const saveAccounts = v => persist("mcf_accounts",v,setAccounts);
  const saveMoves = v => persist("mcf_reserve_moves",v,setReserveMoves);
  const downloadBackupFile = payload => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `meu-controle-financeiro-backup-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  const exportBackup = () => {
    const entries = Object.keys(localStorage).filter(key => key.startsWith("mcf_")).map(key => [key, localStorage.getItem(key)]);
    downloadBackupFile(createBackupPayload(entries));
  };
  const restoreBackup = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const restored = parseBackupPayload(await file.text());
      if (!window.confirm("A restauração substituirá os dados atuais deste aplicativo. Antes disso, será baixado um backup de segurança dos dados atuais. Deseja continuar?")) return;
      const currentEntries = Object.keys(localStorage).filter(key => key.startsWith("mcf_")).map(key => [key, localStorage.getItem(key)]);
      if (currentEntries.length) downloadBackupFile(createBackupPayload(currentEntries));
      Object.keys(localStorage).filter(key => key.startsWith("mcf_")).forEach(key => localStorage.removeItem(key));
      Object.entries(restored).forEach(([key, value]) => localStorage.setItem(key, value));
      alert("Backup restaurado com sucesso. O aplicativo será reiniciado.");
      window.location.reload();
    } catch (error) {
      alert(error?.message || "Não foi possível restaurar o backup.");
    } finally {
      event.target.value = "";
    }
  };
  const refreshCdi = async (force = false) => {
    const cached = load("mcf_cdi_rate", null);
    if (!force && cached?.fetchedAt && Date.now() - new Date(cached.fetchedAt).getTime() < 6 * 60 * 60 * 1000) return;
    setCdiLoading(true);
    setCdiError("");
    try {
      const response = await fetch("https://api.bcb.gov.br/dados/serie/bcdata.sgs.4389/dados/ultimos/1?formato=json");
      if (!response.ok) throw new Error(`Consulta ao Banco Central retornou HTTP ${response.status}.`);
      const data = await response.json();
      const latest = Array.isArray(data) && data.length ? data[data.length - 1] : null;
      const value = Number(String(latest?.valor ?? "").replace(",", "."));
      if (!latest?.data || !Number.isFinite(value) || value <= 0) throw new Error("O Banco Central não retornou uma taxa CDI válida.");
      const updated = { value, date: latest.data, fetchedAt: new Date().toISOString(), source: "Banco Central do Brasil — SGS 4389" };
      localStorage.setItem("mcf_cdi_rate", JSON.stringify(updated));
      setCdiRate(updated);
      setAccounts(current => {
        const next = current.map(account => account.cdiPercent > 0 ? { ...account, annualCdi: value } : account);
        localStorage.setItem("mcf_accounts", JSON.stringify(next));
        return next;
      });
    } catch (error) {
      setCdiError(error?.message || "Não foi possível atualizar o CDI. Será mantida a última taxa salva, se houver.");
    } finally {
      setCdiLoading(false);
    }
  };
  const refreshCdiHistory = async (force = false) => {
    const cached = load("mcf_cdi_daily_rates", null);
    const movementDates = reserveMoves.map(move => move.date).filter(Boolean).sort();
    const fallbackStart = new Date();
    fallbackStart.setDate(fallbackStart.getDate() - 60);
    const requestedStart = movementDates[0] || fallbackStart.toISOString().slice(0,10);
    if (!force && cached?.fetchedAt && cached.startDate <= requestedStart && Date.now() - new Date(cached.fetchedAt).getTime() < 6 * 60 * 60 * 1000) return;
    setCdiLoading(true);
    setCdiHistoryError("");
    try {
      const formatBcb = iso => { const [year, month, day] = iso.split("-"); return `${day}/${month}/${year}`; };
      const todayIso = new Date().toISOString().slice(0,10);
      const rates = [];
      let cursor = new Date(`${requestedStart}T12:00:00`);
      const end = new Date(`${todayIso}T12:00:00`);
      while (cursor <= end) {
        const chunkEnd = new Date(cursor);
        chunkEnd.setFullYear(chunkEnd.getFullYear() + 5);
        chunkEnd.setDate(chunkEnd.getDate() - 1);
        const finalDate = chunkEnd < end ? chunkEnd : end;
        const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${encodeURIComponent(formatBcb(cursor.toISOString().slice(0,10)))}&dataFinal=${encodeURIComponent(formatBcb(finalDate.toISOString().slice(0,10)))}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Consulta da série diária do CDI retornou HTTP ${response.status}.`);
        const data = await response.json();
        for (const item of data) {
          const date = parseBcbDate(item.data);
          const value = Number(String(item.valor ?? "").replace(",", "."));
          if (date && Number.isFinite(value) && value >= 0) rates.push({ date, value });
        }
        cursor = new Date(finalDate);
        cursor.setDate(cursor.getDate() + 1);
      }
      const uniqueRates = Array.from(new Map(rates.map(rate => [rate.date, rate])).values()).sort((x,y) => x.date.localeCompare(y.date));
      if (!uniqueRates.length) throw new Error("O Banco Central não retornou taxas DI diárias para o período.");
      const updated = { rates: uniqueRates, startDate: requestedStart, fetchedAt: new Date().toISOString(), source: "Banco Central do Brasil — SGS 12" };
      localStorage.setItem("mcf_cdi_daily_rates", JSON.stringify(updated));
      setCdiDailyRates(uniqueRates);
    } catch (error) {
      setCdiHistoryError(error?.message || "Não foi possível atualizar o histórico diário do CDI.");
      if (cached?.rates?.length) setCdiDailyRates(cached.rates);
    } finally {
      setCdiLoading(false);
    }
  };
  useEffect(() => {
    refreshCdi(false);
    refreshCdiHistory(false);
    const interval = window.setInterval(() => { refreshCdi(true); refreshCdiHistory(true); }, 6 * 60 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [reserveMoves]);
  const year = Number(period);
  const monthNum = Number(month);
  const monthTransactions = useMemo(() => transactions.filter(t => {const d=new Date(t.date+"T12:00:00");return d.getFullYear()===year && d.getMonth()+1===monthNum;}),[transactions,year,monthNum]);
  const monthly = totals(transactions,monthNum,year);
  const annual = totals(transactions,null,year);
  const basicSpend = monthTransactions.filter(t=>t.type==="Despesa" && t.className==="Gastos básicos").reduce((s,t)=>s+Number(t.amount),0);
  const averageBasicSpend = averageBasicExpensesLastThreeMonths(transactions);
  const target = emergencyTarget(averageBasicSpend);
  const accountBalances = accounts.map(a=>({...a,...calculateCdiPerformance(a,reserveMoves,cdiDailyRates)}));
  const reserveBalance = accountBalances.reduce((sum,a)=>sum+a.total,0);
  const expenseClasses = groupExpenses(monthTransactions,"className");
  const monthlyClassBreakdown = useMemo(() => expenseBreakdownByClass(monthTransactions), [monthTransactions]);
  const expenseSubs = groupExpenses(monthTransactions,"subcategory");
  const pieData = Object.entries(expenseClasses).map(([name,value])=>({name,value}));
  const selectedClassBreakdown = monthlyClassBreakdown.find(group => group.className === selectedExpenseClass) || null;
  const monthsData = Array.from({length:12},(_,i)=>{const t=totals(transactions,i+1,year);return {month:new Date(year,i,1).toLocaleDateString("pt-BR",{month:"short"}),Receitas:t.income,Despesas:t.expenses};});
  const addTransaction = e => {
    e.preventDefault();
    const baseAmount = Number(form.amount);
    if (!(baseAmount > 0)) return;
    if (form.type === "Despesa" && form.paymentMethod === "À vista") {
      const discount = Number(form.discount || 0);
      if (discount < 0 || discount >= baseAmount) { alert("O desconto deve ser maior ou igual a zero e menor que o valor informado."); return; }
      const entry = {...form, description:form.description.trim(), amount:Number((baseAmount-discount).toFixed(2)), originalAmount:baseAmount, discount, paymentMethod:"À vista", id:crypto.randomUUID()};
      saveTransactions([entry,...transactions]);
    } else if (form.type === "Despesa" && form.paymentMethod === "Recorrente") {
      const entries = Array.from({length:12},(_,i)=>({...form,date:addMonths(form.date,i),description:form.description.trim(),amount:baseAmount,paymentMethod:"Recorrente",recurrenceIndex:i+1,recurrenceTotal:12,recurrenceId:crypto.randomUUID(),id:crypto.randomUUID()}));
      saveTransactions([...entries,...transactions]);
    } else if (form.type === "Despesa" && form.paymentMethod === "Parcelado") {
      const count = Math.floor(Number(form.installments));
      if (!(count >= 2 && count <= 120)) { alert("Informe um número de parcelas entre 2 e 120."); return; }
      const totalCents = Math.round(baseAmount * 100);
      const baseCents = Math.floor(totalCents / count);
      const extraCents = totalCents % count;
      const groupId = crypto.randomUUID();
      const firstInstallmentDate = addMonths(form.date, 0);
      const entries = Array.from({length:count},(_,i)=>({...form,date:addMonths(firstInstallmentDate,i),description:`${form.description.trim() || "Compra"} (${i+1}/${count})`,amount:(baseCents+(i<extraCents?1:0))/100,totalPurchaseAmount:baseAmount,paymentMethod:"Parcelado",installmentNumber:i+1,installmentTotal:count,installmentId:groupId,id:crypto.randomUUID()}));
      saveTransactions([...entries,...transactions]);
    } else {
      saveTransactions([{...form,description:form.description.trim(),amount:baseAmount,id:crypto.randomUUID()},...transactions]);
    }
    setForm({...form,description:"",amount:"",discount:"",installments:""});
  };
  const addAccount = () => {const name=prompt("Nome da instituição/produto:");if(!name)return;const rate=Number(prompt("Percentual do CDI (ex.: 100). Informe 0 se não for atrelado ao CDI:","100"));saveAccounts([...accounts,{id:crypto.randomUUID(),name,cdiPercent:rate||0,annualCdi:cdiRate?.value||0}]);};
  const editAccount = a => {const name=prompt("Instituição/produto:",a.name);if(name===null||!name.trim())return;const rate=prompt("Percentual do CDI:",String(a.cdiPercent??0));if(rate===null)return;saveAccounts(accounts.map(x=>x.id===a.id?{...x,name:name.trim(),cdiPercent:Number(rate)||0,annualCdi:cdiRate?.value??x.annualCdi??0}:x));};
  const editTransaction = t => setEditForm({id:t.id,type:t.type,date:t.date,className:t.className||"",subcategory:t.subcategory||"",amount:String(t.installmentId?(t.totalPurchaseAmount??t.amount):t.amount),isInstallment:Boolean(t.installmentId),installmentCount:String(t.installmentTotal||2),installmentNumber:t.installmentNumber||1});
  const saveEditedTransaction = e => {
    e.preventDefault();
    if(!editForm)return;
    const amount=Number(editForm.amount);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(editForm.date)||!(amount>0)||!Number.isFinite(amount)){alert("Informe uma data válida e um valor maior que zero.");return;}
    const classOptions=editForm.type==="Despesa"?Object.keys(categories):incomeCategories;
    if(!classOptions.includes(editForm.className)){alert("Selecione uma classe válida.");return;}
    const validSubs=editForm.type==="Despesa"?(categories[editForm.className]||[]):[editForm.className];
    if(!validSubs.includes(editForm.subcategory)){alert("Selecione uma subclasse válida.");return;}
    if(editForm.isInstallment){
      const count=Number(editForm.installmentCount);
      if(!Number.isInteger(count)||count<2||count>120){alert("Informe um número de parcelas entre 2 e 120.");return;}
      const selected=transactions.find(x=>x.id===editForm.id);
      if(!selected?.installmentId){alert("Não foi possível localizar o parcelamento.");return;}
      const group=transactions.filter(x=>x.installmentId===selected.installmentId).sort((a,b)=>(a.installmentNumber||0)-(b.installmentNumber||0));
      const firstDate=addMonths(editForm.date,-((selected.installmentNumber||1)-1));
      const totalCents=Math.round(amount*100);
      const baseCents=Math.floor(totalCents/count);
      const extraCents=totalCents%count;
      const originalDescription=(selected.description||"Compra").replace(/\s*\(\d+\/\d+\)$/,"");
      const updated=Array.from({length:count},(_,i)=>{
        const existing=group[i];
        return {...(existing||selected),id:existing?.id||crypto.randomUUID(),date:addMonths(firstDate,i),description:`${originalDescription} (${i+1}/${count})`,className:editForm.className,subcategory:editForm.subcategory,amount:(baseCents+(i<extraCents?1:0))/100,totalPurchaseAmount:Number(amount.toFixed(2)),installmentNumber:i+1,installmentTotal:count};
      });
      const groupIds=new Set(group.map(x=>x.id));
      const next=[...transactions.filter(x=>!groupIds.has(x.id)),...updated];
      saveTransactions(next);
    }else{
      saveTransactions(transactions.map(x=>x.id===editForm.id?{...x,date:editForm.date,className:editForm.className,subcategory:editForm.subcategory,amount:Number(amount.toFixed(2))}:x));
    }
    setEditForm(null);
  };
  const deleteTransaction = id => {
    const selected=transactions.find(x=>x.id===id);
    if(!selected)return;
    if(selected.installmentId){
      const group=transactions.filter(x=>x.installmentId===selected.installmentId);
      if(!window.confirm(`Este lançamento faz parte de um parcelamento com ${group.length} parcelas. Deseja excluir todas as parcelas?`))return;
      saveTransactions(transactions.filter(x=>x.installmentId!==selected.installmentId));
      return;
    }
    saveTransactions(transactions.filter(x=>x.id!==id));
  };
  const editReserveMove = m => {const date=prompt("Data (AAAA-MM-DD):",m.date);if(date===null)return;const amount=prompt("Valor em reais:",String(m.amount));if(amount===null)return;const note=prompt("Observação:",m.note||"");if(note===null)return;if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!(Number(amount)>0)){alert("Data ou valor inválido.");return;}const otherMoves=reserveMoves.filter(x=>x.id!==m.id);const selectedAccount=accounts.find(account=>account.id===m.accountId);const balance=selectedAccount?calculateCdiPerformance(selectedAccount,otherMoves,cdiDailyRates).total:0;if(m.kind==="Retirada"&&Number(amount)>balance){alert("A retirada não pode ser maior que o valor total atualizado do investimento.");return;}saveMoves(reserveMoves.map(x=>x.id===m.id?{...x,date,amount:Number(amount),note}:x));};
  const addReserveMove = e => {e.preventDefault();if(!aporte.accountId || !(Number(aporte.amount)>0))return;const accountBalance=accountBalances.find(a=>a.id===aporte.accountId)?.total||0;if(aporte.kind==="Retirada"&&Number(aporte.amount)>accountBalance){alert("A retirada não pode ser maior que o valor total atualizado deste investimento.");return;}saveMoves([{...aporte,amount:Number(aporte.amount),id:crypto.randomUUID()},...reserveMoves]);setAporte({...aporte,amount:"",note:""});};
  const showDetail = (kind,name,className=null) => setDetail({kind,name,className});
  const detailRows = detail ? transactions.filter(t=>t.type==="Despesa"&&(detail.kind==="className"?t.className===detail.name:t.subcategory===detail.name)&&(!detail.className||t.className===detail.className)&&new Date(t.date+"T12:00:00").getFullYear()===year&&new Date(t.date+"T12:00:00").getMonth()+1===monthNum) : [];
  const exportCsv = () => {const rows=[["Data","Tipo","Classe","Subclasse","Descrição","Valor"],...transactions.map(t=>[t.date,t.type,t.className,t.subcategory,t.description,t.amount])];const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(";")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8;"}));a.download="relatorio-financeiro.csv";a.click();URL.revokeObjectURL(a.href);};
  const nav=[["Início",LayoutDashboard],["Lançamentos",ArrowLeftRight],["Objetivos",Target],["Reserva",ShieldCheck],["Relatórios",ChartNoAxesCombined],["Categorias",Settings],["Backup",Download]];
  const field=(label,child)=><label className="field"><span>{label}</span>{child}</label>;
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-icon"><Wallet/></div><div><b>Meu Controle</b><small>Financeiro pessoal</small></div></div><nav>{nav.map(([name,Icon])=><button key={name} className={tab===name?"nav-item active":"nav-item"} onClick={()=>setTab(name)}><Icon size={18}/>{name}</button>)}</nav><div className="side-note">Seus dados ficam salvos neste dispositivo.</div></aside>
    {tab==="Início" && <><section className="cards"><article className="metric"><span>Receitas do mês</span><strong className="green">{money(monthly.income)}</strong><small>Entradas registradas</small></article><article className="metric"><span>Despesas do mês</span><strong className="red">{money(monthly.expenses)}</strong><small>Saídas registradas</small></article><article className="metric featured"><span>Saldo do mês</span><strong>{money(monthly.balance)}</strong><small>Receitas menos despesas</small></article><article className="metric"><span>Saldo anual</span><strong>{money(annual.balance)}</strong><small>Resultado de {year}</small></article></section><section className="panel"><div className="panel-heading"><div><h2>Despesas por classe</h2><p className="muted">Valores e participação percentual. Clique em uma classe para consultar suas subclasses em reais.</p></div><strong>{money(monthly.expenses)}</strong></div>{pieData.length?<ResponsiveContainer width="100%" height={300}><PieChart><Pie data={pieData} dataKey="value" nameKey="name" outerRadius={105} label={({name,value,percent})=>name+": "+Number(value).toLocaleString("pt-BR",{maximumFractionDigits:1})+" ("+(percent*100).toFixed(1)+"%)"} onClick={entry=>setSelectedExpenseClass(entry.name)}>{pieData.map((d,i)=><Cell key={d.name} fill={COLORS[i%COLORS.length]}/>)}</Pie><Tooltip formatter={v=>money(v)}/><Legend/></PieChart></ResponsiveContainer>:<p className="empty">Registre despesas para visualizar a distribuição.</p>}</section>{selectedExpenseClass&&<section className="panel"><div className="panel-heading"><div><h2>Subclasses: {selectedExpenseClass}</h2><p className="muted">Detalhamento das despesas da classe selecionada no mês consultado.</p></div><button className="secondary" onClick={()=>setSelectedExpenseClass("")}>Fechar</button></div>{selectedClassBreakdown?<>{selectedClassBreakdown.subcategories.map(sub=><div className="rank" key={sub.subcategory}><div><b>{sub.subcategory}</b><small>{sub.count} lançamento(s) · {sub.percentage.toFixed(1)}% da classe</small></div><strong>{money(sub.total)}</strong></div>)}<div className="goal-total">Total da classe: <b>{money(selectedClassBreakdown.total)}</b></div></>:<p className="empty">Não há subclasses com despesas nesta classe no período.</p>}</section>}{detail&&<section className="panel"><div className="panel-heading"><div><h2>Detalhamento: {detail.name}</h2><p className="muted">Lançamentos que compõem o valor selecionado.</p></div><button className="secondary" onClick={()=>setDetail(null)}>Fechar detalhamento</button></div><TransactionTable rows={detailRows} onDelete={deleteTransaction} onEdit={editTransaction}/></section>}</>}
    {tab==="Início" && <><section className="cards"><article className="metric"><span>Receitas do mês</span><strong className="green">{money(monthly.income)}</strong><small>Entradas registradas</small></article><article className="metric"><span>Despesas do mês</span><strong className="red">{money(monthly.expenses)}</strong><small>Saídas registradas</small></article><article className="metric featured"><span>Saldo do mês</span><strong>{money(monthly.balance)}</strong><small>Receitas menos despesas</small></article><article className="metric"><span>Saldo anual</span><strong>{money(annual.balance)}</strong><small>Resultado de {year}</small></article></section><section className="grid-two"><article className="panel"><h2>Despesas por classe</h2>{pieData.length?<ResponsiveContainer width="100%" height={260}><PieChart><Pie data={pieData} dataKey="value" nameKey="name" outerRadius={90} label onClick={d=>showDetail("className",d.name)}>{pieData.map((d,i)=><Cell key={d.name} fill={COLORS[i%COLORS.length]}/>)}</Pie><Tooltip formatter={v=>money(v)}/><Legend/></PieChart></ResponsiveContainer>:<p className="empty">Registre despesas para visualizar a distribuição.</p>}</article><article className="panel"><h2>Principais subclasses</h2>{subData.length?subData.slice(0,6).map((d,i)=><div className="rank clickable" key={d.name} role="button" tabIndex={0} onClick={()=>showDetail("subcategory",d.name)} onKeyDown={e=>e.key==="Enter"&&showDetail("subcategory",d.name)}><div><span className="rank-dot" style={{background:COLORS[i%COLORS.length]}}/><b>{d.className} · {d.name}</b></div><strong>{money(d.value)}</strong></div>):<p className="empty">Ainda não há despesas neste período.</p>}</article></section><section className="panel"><div className="panel-heading"><div><h2>Despesas por classe e subclasse</h2><p className="muted">Composição do mês selecionado, com participação percentual e quantidade de lançamentos.</p></div><strong>{money(monthly.expenses)}</strong></div><ExpenseBreakdown groups={monthlyClassBreakdown} total={monthly.expenses} onClassClick={name=>showDetail("className",name)} onSubClick={(name,className)=>showDetail("subcategory",name,className)}/></section>{detail&&<section className="panel"><div className="panel-heading"><div><h2>Detalhamento: {detail.name}</h2><p className="muted">Lançamentos que compõem o valor selecionado.</p></div><button className="secondary" onClick={()=>setDetail(null)}>Fechar detalhamento</button></div><TransactionTable rows={detailRows} onDelete={deleteTransaction} onEdit={editTransaction}/></section>}</>}
    {tab==="Lançamentos" && <section className="panel"><h2>Novo lançamento</h2><form className="form-grid" onSubmit={addTransaction}>{field("Tipo",<select value={form.type} onChange={e=>{const type=e.target.value;setForm({...form,type,className:type==="Despesa"?"Gastos básicos":incomeCategories[0],subcategory:type==="Despesa"?categories["Gastos básicos"][0]:incomeCategories[0]});}}><option>Despesa</option><option>Receita</option></select>)}{field("Data",<input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} required/>)}{field("Classe",<select value={form.className} onChange={e=>{const c=e.target.value;setForm({...form,className:c,subcategory:form.type==="Despesa"?categories[c][0]:c});}}>{(form.type==="Despesa"?Object.keys(categories):incomeCategories).map(c=><option key={c}>{c}</option>)}</select>)}{field("Subclasse",form.type==="Despesa"?<select value={form.subcategory} onChange={e=>setForm({...form,subcategory:e.target.value})}>{(categories[form.className]||[]).map(s=><option key={s}>{s}</option>)}</select>:<input value={form.subcategory} onChange={e=>setForm({...form,subcategory:e.target.value})}/>)}{field("Descrição",<input value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Opcional — ex.: Conta de energia"/>)}{field(form.type==="Despesa"&&form.paymentMethod==="Parcelado"?"Valor total da compra (R$)":"Valor (R$)",<input type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} required/>)}{form.type==="Despesa"&&field("Forma de pagamento",<select value={form.paymentMethod} onChange={e=>setForm({...form,paymentMethod:e.target.value,discount:"",installments:""})}><option>À vista</option><option>Recorrente</option><option>Parcelado</option></select>)}{form.type==="Despesa"&&form.paymentMethod==="À vista"&&field("Desconto imediato (R$)",<input type="number" min="0" step="0.01" value={form.discount} onChange={e=>setForm({...form,discount:e.target.value})} placeholder="0,00"/>)}{form.type==="Despesa"&&form.paymentMethod==="Parcelado"&&field("Número de parcelas",<input type="number" min="2" max="120" step="1" value={form.installments} onChange={e=>setForm({...form,installments:e.target.value})} required/>)}{form.type==="Despesa"&&<p className="muted payment-hint">{form.paymentMethod==="À vista"?"O desconto será abatido imediatamente do valor lançado.":form.paymentMethod==="Recorrente"?"Serão criados 12 lançamentos mensais, começando na data informada.":"Informe o valor total da compra. O sistema dividirá o total pelo número de parcelas e começará a lançar no mês da compra, com as demais parcelas nos meses subsequentes, identificando cada parcela na descrição."}</p>}<button className="primary full" type="submit"><Plus size={17}/> Registrar lançamento</button></form><h2 className="subheading">Movimentações do período</h2><TransactionTable rows={monthTransactions} onDelete={deleteTransaction} onEdit={editTransaction}/></section>}
    {tab==="Objetivos" && <section className="panel"><h2>Planejamento da renda mensal</h2><p className="muted">Defina somente o percentual da renda que será destinado à reserva e aos investimentos. O restante fica disponível para os demais gastos.</p><div className="goal-list"><div className="goal-row"><div><b>Reserva / investimentos</b><small>Percentual reservado da receita mensal</small></div><input aria-label="Percentual da reserva" type="number" min="0" max="100" value={Number(goals.Reserva??35)} onChange={e=>{const value=Math.min(100,Math.max(0,Number(e.target.value)||0));const next={...goals,Reserva:value};setGoals(next);localStorage.setItem("mcf_goals",JSON.stringify(next));}}/><b>{money(monthly.income*Number(goals.Reserva??35)/100)}</b></div><div className="goal-row"><div><b>Demais gastos</b><small>Percentual restante da receita</small></div><b>{100-Number(goals.Reserva??35)}%</b><b>{money(monthly.income*(100-Number(goals.Reserva??35))/100)}</b></div></div><div className="goal-total">Saldo disponível para demais gastos: <b className={monthly.income*(100-Number(goals.Reserva??35))/100-monthly.expenses>=0?"green":"red"}>{money(monthly.income*(100-Number(goals.Reserva??35))/100-monthly.expenses)}</b></div><p className="muted">Cálculo automático: receita do período menos a parcela destinada à reserva/investimentos e menos as despesas já lançadas no período. Despesas registradas atualizam esse saldo automaticamente.</p><p className="muted">Receitas: {money(monthly.income)} · Reserva planejada: {money(monthly.income*Number(goals.Reserva??35)/100)} · Despesas lançadas: {money(monthly.expenses)}</p><p className="muted">O planejamento não realiza transferências automaticamente; registre os aportes na aba Reserva.</p></section>}
    {tab==="Reserva" && <><section className="cards"><article className="metric"><span>Saldo da reserva</span><strong className="green">{money(reserveBalance)}</strong><small>Aportes menos retiradas</small></article><article className="metric"><span>Meta total da reserva</span><strong>{money(target)}</strong><small>Média dos meses com gastos básicos nos últimos 3 meses: {money(averageBasicSpend)} × 6 meses</small></article><article className="metric"><span>Progresso</span><strong>{target?((reserveBalance/target)*100).toFixed(1)+"%":"—"}</strong><small>Meta atingida</small></article></section><section className="panel"><div className="panel-heading"><div><h2>Investimentos da reserva</h2><p className="muted">Cadastro manual de instituição, produto e remuneração.</p></div><button className="primary" onClick={addAccount}><Plus size={16}/> Novo investimento</button></div><div className="cdi-reference" aria-live="polite"><div><b>CDI atual (anualizado)</b><strong>{cdiRate?`${cdiRate.value.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4})}% a.a.`:"Aguardando consulta"}</strong><small>{cdiRate?`Última taxa publicada: ${cdiRate.date} · Banco Central (SGS 4389)`:"Fonte: Banco Central do Brasil"}</small>{cdiError&&<small className="cdi-warning">{cdiRate?"Falha na atualização. Mantida a última taxa disponível.":"Não foi possível consultar o CDI. Verifique sua conexão."}</small>}</div><button className="secondary" type="button" onClick={()=>{refreshCdi(true);refreshCdiHistory(true);}} disabled={cdiLoading}>{cdiLoading?"Consultando...":"Atualizar CDI"}</button></div>{accounts.length?accountBalances.map(a=><div className="investment-card" key={a.id}><div className="investment-heading"><div><b>{a.name}</b><small>{a.cdiPercent}% do CDI · taxa diária oficial · referência {cdiRate?.value??a.annualCdi??0}% a.a.</small></div><button className="icon-button" aria-label="Editar investimento" onClick={()=>editAccount(a)}><Settings size={15}/></button></div><div className="investment-values"><div><span>Valor aplicado</span><strong>{money(a.invested)}</strong></div><div><span>Rendimento acumulado</span><strong className="green">{money(a.earnings)}</strong></div><div><span>Valor total bruto</span><strong>{money(a.total)}</strong></div></div><div className="investment-period"><span>Rendimento diário mais recente <b className="green">{money(a.dailyEarnings)}</b></span><span>Rendimento no mês <b className="green">{money(a.monthlyEarnings)}</b></span></div><small className="investment-date">Última taxa DI considerada: {a.lastRateDate?new Date(`${a.lastRateDate}T12:00:00`).toLocaleDateString("pt-BR"):"aguardando histórico"}</small></div>):<p className="empty">Cadastre onde mantém sua reserva.</p>}<p className="muted cdi-disclaimer">Cálculo bruto estimado pela taxa DI diária oficial (SGS 12), com capitalização em dias úteis e percentual contratado. Não inclui IR, IOF, taxas, carência ou regras específicas do emissor. {cdiHistoryError&&`Aviso: ${cdiHistoryError} `}A última taxa disponível é mantida quando a consulta falha.</p><h2 className="subheading">Registrar aporte ou retirada</h2><form className="form-grid" onSubmit={addReserveMove}>{field("Investimento",<select value={aporte.accountId} onChange={e=>setAporte({...aporte,accountId:e.target.value})}><option value="">Selecione</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>)}{field("Movimentação",<select value={aporte.kind} onChange={e=>setAporte({...aporte,kind:e.target.value})}><option>Aporte</option><option>Retirada</option></select>)}{field("Data",<input type="date" value={aporte.date} onChange={e=>setAporte({...aporte,date:e.target.value})}/>)}{field("Valor",<input type="number" min="0.01" step="0.01" value={aporte.amount} onChange={e=>setAporte({...aporte,amount:e.target.value})} required/>)}{field("Observação",<input value={aporte.note} onChange={e=>setAporte({...aporte,note:e.target.value})}/>)}<button className="primary full" type="submit">Registrar movimentação</button></form><h2 className="subheading">Histórico da reserva</h2>{reserveMoves.map(m=><div className="rank" key={m.id}><div><b>{m.kind} · {accounts.find(a=>a.id===m.accountId)?.name||"Investimento"}</b><small>{m.date} {m.note}</small></div><strong className={m.kind==="Aporte"?"green":"red"}>{m.kind==="Aporte"?"+":"−"} {money(m.amount)}</strong><button className="icon-button" aria-label="Editar movimentação" onClick={()=>editReserveMove(m)}><Settings size={15}/></button><button className="icon-button" aria-label="Excluir movimentação" onClick={()=>saveMoves(reserveMoves.filter(x=>x.id!==m.id))}><Trash2 size={15}/></button></div>)}</section></>}
    {tab==="Relatórios" && <><section className="cards"><article className="metric"><span>Receitas anuais</span><strong className="green">{money(annual.income)}</strong></article><article className="metric"><span>Despesas anuais</span><strong className="red">{money(annual.expenses)}</strong></article><article className="metric"><span>Saldo anual</span><strong>{money(annual.balance)}</strong></article></section><section className="panel"><div className="panel-heading"><div><h2>Relatório de {year}</h2><p className="muted">Evolução mensal e composição dos gastos.</p></div><button className="secondary" onClick={exportCsv}><Download size={16}/> Exportar CSV/Excel</button></div><ResponsiveContainer width="100%" height={300}><BarChart data={monthsData}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month"/><YAxis/><Tooltip formatter={v=>money(v)}/><Legend/><Bar dataKey="Receitas" fill="#168b70" radius={[5,5,0,0]}/><Bar dataKey="Despesas" fill="#d46b6b" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></section><section className="grid-two"><article className="panel"><h2>Gastos por classe no ano</h2>{Object.entries(groupExpenses(transactions.filter(t=>new Date(t.date+"T12:00:00").getFullYear()===year))).map(([k,v])=><div className="rank clickable" key={k} role="button" tabIndex={0} onClick={()=>{setDetail({kind:"className",name:k});setTab("Início");}}><b>{k}</b><strong>{money(v)}</strong></div>)}</article><article className="panel"><h2>Gastos por subclasse no ano</h2>{Object.entries(groupExpenses(transactions.filter(t=>new Date(t.date+"T12:00:00").getFullYear()===year),"subcategory")).sort((a,b)=>b[1]-a[1]).map(([k,v])=><div className="rank clickable" key={k} role="button" tabIndex={0} onClick={()=>{setDetail({kind:"subcategory",name:k});setTab("Início");}}><b>{k}</b><strong>{money(v)}</strong></div>)}</article></section><section className="panel"><h2>Detalhamento dos lançamentos</h2><TransactionTable rows={transactions.filter(t=>new Date(t.date+"T12:00:00").getFullYear()===year)} onDelete={deleteTransaction} onEdit={editTransaction}/></section></>}
    {tab==="Backup" && <section className="panel backup-panel"><h2>Backup e restauração dos dados</h2><p className="muted">Exporte todos os dados e configurações armazenados localmente neste dispositivo. O arquivo pode ser guardado em local seguro e usado para recuperar as informações em uma reinstalação ou troca de celular.</p><div className="backup-actions"><button className="primary" onClick={exportBackup}><Download size={17}/> Exportar backup completo</button><button className="secondary" onClick={()=>backupInputRef.current?.click()}><Upload size={17}/> Restaurar backup</button><input ref={backupInputRef} type="file" accept=".json,application/json" hidden onChange={restoreBackup}/></div><div className="backup-notice"><b>Importante sobre a restauração</b><p>Ao restaurar, os dados atuais serão substituídos pelos dados do arquivo. Antes da substituição, o aplicativo baixará automaticamente um backup de segurança do conteúdo atual.</p></div><div className="backup-notice"><b>Segurança e privacidade</b><p>O backup contém informações financeiras pessoais. Guarde o arquivo em local protegido e não o compartilhe com terceiros.</p></div><p className="muted">O backup inclui lançamentos, classes e subclasses personalizadas, investimentos, aportes e retiradas, metas e histórico de taxas CDI salvo no dispositivo.</p></section>}
    {tab==="Categorias" && <section className="panel"><h2>Gerenciar classes e subclasses</h2><div className="form-grid">{field("Nova classe",<input value={newClass} onChange={e=>setNewClass(e.target.value)} placeholder="Nome da classe"/>)}<button className="primary" onClick={()=>{if(newClass.trim()&&!categories[newClass.trim()]){saveCategories({...categories,[newClass.trim()]:["Outros"]});setNewClass("");}}}>Adicionar classe</button></div>{Object.entries(categories).map(([c,subs])=><div className="category-block" key={c}><div className="panel-heading"><h3>{c}</h3><button className="icon-button" aria-label={"Excluir classe "+c} onClick={()=>{const n={...categories};delete n[c];saveCategories(n);}}><Trash2 size={16}/></button></div><div className="chips">{subs.map(s=><span className="chip" key={s}>{s}<button aria-label={"Excluir "+s} onClick={()=>saveCategories({...categories,[c]:subs.filter(x=>x!==s)})}>×</button></span>)}</div><div className="inline-add"><input value={newSub} onChange={e=>setNewSub(e.target.value)} placeholder={"Nova subclasse em "+c}/><button className="secondary" onClick={()=>{if(newSub.trim()&&!subs.includes(newSub.trim())){saveCategories({...categories,[c]:[...subs,newSub.trim()]});setNewSub("");}}}>Adicionar</button></div></div>)}</section>}
    {editForm&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditForm(null);}}><section className="edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-transaction-title"><div className="panel-heading"><div><h2 id="edit-transaction-title">Editar lançamento</h2><p className="muted">Altere os dados e salve para atualizar os relatórios e saldos.</p></div><button type="button" className="icon-button" aria-label="Fechar" onClick={()=>setEditForm(null)}>×</button></div><form className="form-grid edit-form" onSubmit={saveEditedTransaction}>{field("Data",<input type="date" value={editForm.date} onChange={e=>setEditForm({...editForm,date:e.target.value})} required/>)}{field("Classe",<select value={editForm.className} onChange={e=>{const className=e.target.value;setEditForm({...editForm,className,subcategory:editForm.type==="Despesa"?(categories[className]||[])[0]||"":className});}}>{(editForm.type==="Despesa"?Object.keys(categories):incomeCategories).map(c=><option key={c} value={c}>{c}</option>)}</select>)}{field("Subclasse",editForm.type==="Despesa"?<select value={editForm.subcategory} onChange={e=>setEditForm({...editForm,subcategory:e.target.value})}>{(categories[editForm.className]||[]).map(s=><option key={s} value={s}>{s}</option>)}</select>:<input value={editForm.subcategory} onChange={e=>setEditForm({...editForm,subcategory:e.target.value})} required/>)}{field(editForm.isInstallment?"Valor total da compra (R$)":"Valor (R$)",<input type="number" min="0.01" step="0.01" value={editForm.amount} onChange={e=>setEditForm({...editForm,amount:e.target.value})} required/>)}{editForm.isInstallment&&field("Número de parcelas",<input type="number" min="2" max="120" step="1" value={editForm.installmentCount} onChange={e=>setEditForm({...editForm,installmentCount:e.target.value})} required/>)}<div className="edit-actions"><button type="button" className="secondary" onClick={()=>setEditForm(null)}>Cancelar</button><button type="submit" className="primary">Salvar alterações</button></div></form></section></div>}
    <footer>Meu Controle Financeiro · Versão 1.4.0 · Dados armazenados localmente neste dispositivo</footer></main>
  </div>;
}
function addMonths(dateString, offset) {
  const [year, month, day] = dateString.split("-").map(Number);
  const target = new Date(year, month - 1 + offset, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,"0")}-${String(target.getDate()).padStart(2,"0")}`;
}
function ExpenseBreakdown({groups,total,onClassClick,onSubClick}) {
  if (!groups.length) return <p className="empty">Não há despesas registradas neste mês.</p>;
  return <div className="expense-breakdown">{groups.map(group=><div className="expense-class" key={group.className}>
    <button className="expense-class-heading" onClick={()=>onClassClick(group.className)}>
      <span><b>{group.className}</b><small>{group.count} lançamento(s) · {group.percentage.toFixed(1)}% das despesas</small></span>
      <strong>{money(group.total)}</strong>
    </button>
    <div className="expense-progress"><span style={{width:`${Math.min(100,group.percentage)}%`}}/></div>
    <div className="expense-subcategories">{group.subcategories.map(sub=><button className="expense-sub-row" key={sub.subcategory} onClick={()=>onSubClick(sub.subcategory,group.className)}>
      <span>{sub.subcategory}<small>{sub.count} lançamento(s) · {sub.percentage.toFixed(1)}% da classe</small></span>
      <strong>{money(sub.total)}</strong>
    </button>)}</div>
  </div>)}</div>;
}
function TransactionTable({rows,onDelete,onEdit}) { return <div className="table-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th>Classe / subclasse</th><th>Valor</th><th>Ações</th></tr></thead><tbody>{rows.length?rows.map(t=><tr key={t.id}><td>{t.date}</td><td>{t.description}<small>{t.type}{t.paymentMethod?` · ${t.paymentMethod}`:""}{t.discount>0?` · desconto ${money(t.discount)}`:""}</small></td><td>{t.className}<small>{t.subcategory}</small></td><td className={t.type==="Receita"?"green":"red"}>{t.type==="Receita"?"+":"−"} {money(t.amount)}</td><td><button className="icon-button" aria-label="Editar lançamento" onClick={()=>onEdit(t)}><Settings size={15}/></button><button className="icon-button" aria-label="Excluir lançamento" onClick={()=>onDelete(t.id)}><Trash2 size={15}/></button></td></tr>):<tr><td colSpan="5" className="empty">Nenhum lançamento encontrado.</td></tr>}</tbody></table></div>; }
