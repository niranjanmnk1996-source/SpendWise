export const categories = {
  expense: [
    "Food",
    "Transport",
    "Study",
    "Shopping",
    "Leisure",
    "Rent",
    "Other",
  ],
  income: ["Allowance", "Work", "Gift", "Other"],
};
export const cents = (amount) => Math.round(Number(amount) * 100);
export const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: value % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(value / 100);
export const sum = (rows) =>
  rows.reduce((total, row) => total + cents(row.amount), 0);
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const dateText = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const iso = (d) => d.toISOString().slice(0, 10);
export function previousMonth(month) {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() - 1);
  return iso(d).slice(0, 7);
}
export function monthly(entries, month) {
  const rows = entries.filter((e) => e.booked.startsWith(month));
  const expenses = rows.filter((e) => e.kind === "expense");
  const groups = categories.expense
    .map((category) => ({
      category,
      value: sum(expenses.filter((e) => e.category === category)),
    }))
    .filter((g) => g.value > 0)
    .sort((a, b) => b.value - a.value);
  return {
    income: sum(rows.filter((e) => e.kind === "income")),
    expenses: sum(expenses),
    groups,
    rows,
  };
}
export function cycle(plan, entries, date = today()) {
  const now = new Date(date + "T00:00:00Z");
  const payday = (offset) => {
    const y = now.getUTCFullYear(),
      m = now.getUTCMonth() + offset;
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(last, plan.payday)));
  };
  const offset = now < payday(0) ? -1 : 0;
  const start = iso(payday(offset)),
    next = payday(offset + 1);
  const days = Math.round((next - now) / 86400000);
  const spent = sum(
    entries.filter(
      (e) => e.kind === "expense" && e.booked >= start && e.booked <= date,
    ),
  );
  const remaining = cents(plan.amount) - spent;
  return {
    start,
    next: iso(next),
    days,
    spent,
    remaining,
    daily: Math.max(0, Math.floor(remaining / days)),
  };
}
export function insights(entries, month) {
  const m = monthly(entries, month),
    prev = monthly(entries, previousMonth(month));
  if (!m.expenses)
    return ["Add an expense in this month to see your spending patterns."];
  const top = m.groups[0];
  const notes = [
    top.category +
      " accounts for " +
      Math.round((100 * top.value) / m.expenses) +
      "% of this month’s expenses (" +
      money(top.value) +
      ").",
  ];
  if (prev.expenses) {
    const diff = m.expenses - prev.expenses;
    notes.push(
      diff === 0
        ? "Spending matches the previous month."
        : "Recorded spending is " +
            money(Math.abs(diff)) +
            (diff > 0 ? " higher" : " lower") +
            " than the previous calendar month.",
    );
  } else
    notes.push("The previous month has no recorded expenses for comparison.");
  const flexible = m.groups
    .filter((g) => ["Shopping", "Leisure"].includes(g.category))
    .reduce((s, g) => s + g.value, 0);
  if (flexible > m.expenses * 0.25)
    notes.push(
      "Shopping and leisure exceed a quarter of spending. Review those purchases before setting next month’s limit.",
    );
  else
    notes.push(
      "Try a " +
        top.category.toLowerCase() +
        " budget to track your largest expense category.",
    );
  return notes;
}
export function csv(rows) {
  const cell = (v) => {
    let s = String(v);
    if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFF" +
    [
      ["Date", "Description", "Type", "Category", "Amount (INR)"],
      ...rows.map((e) => [
        e.booked,
        e.title,
        e.kind,
        e.category,
        Number(e.amount).toFixed(2),
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n")
  );
}
