import {
  categories,
  cents,
  money,
  sum,
  today,
  dateText,
  monthly,
  cycle,
  insights,
  csv,
} from "./finance.js";

const root = document.querySelector("#root"),
  dialog = document.querySelector("#dialog");
const pages = [
  "Overview",
  "Transactions",
  "Budgets",
  "Pocket money",
  "Split bills",
  "Savings goals",
  "Insights",
];
const paths = {
  Overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Transactions: "M3 7h17l-4-4 M21 17H4l4 4",
  Budgets: "M3 20V8h4v12z M10 20V3h4v17z M17 20V11h4v9z",
  "Pocket money": "M3 7h17v13H3z M4 7V5l13-3v5 M16 12h5v4h-5z",
  "Split bills":
    "M3 20v-2a5 5 0 0 1 10 0v2 M5 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M15 5a3 3 0 0 1 0 6 M16 14q5 0 5 6",
  "Savings goals": "M12 3a9 9 0 1 0 9 9 M12 7a5 5 0 1 0 5 5 M12 12l8-8",
  Insights: "M3 18l6-7 4 3 8-10 M16 4h5v5",
  theme: "M12 3a9 9 0 1 0 9 9A8 8 0 0 1 12 3z",
  logout: "M9 3H3v18h6 M9 12h12l-4-4 M21 12l-4 4",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  plus: "M12 5v14 M5 12h14",
  income: "M5 5l14 14 M9 19h10V9",
  expense: "M5 19L19 5 M9 5h10v10",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  paths[k] +
  '"/></svg>';
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const logo = '<span class="brand"><img src="/icon.svg" alt="">SpendWise</span>';
const btn = (label, act, cls = "quiet") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  act +
  '">' +
  label +
  "</button>";
const opt = (list) =>
  list.map((s) => "<option>" + esc(s) + "</option>").join("");
let session,
  data,
  page = pages[0],
  month = today().slice(0, 7),
  register = false,
  charts = [],
  busy = false;
let filters = { query: "", kind: "", category: "", date: "" };
document.documentElement.dataset.theme =
  localStorage.getItem("sw-theme") || "dark";
function tell(message) {
  const n = document.querySelector("#notice");
  n.textContent = message;
  clearTimeout(tell.timer);
  tell.timer = setTimeout(() => (n.textContent = ""), 5500);
}
async function api(path, method = "GET", body) {
  const form = body instanceof URLSearchParams;
  const res = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: {
      ...(body && !form ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" ? { "X-CSRF-TOKEN": session?.csrf ?? "" } : {}),
    },
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
  });
  if (!res.ok) {
    if (res.status === 401 && path !== "login") {
      await start();
      throw Error("Please sign in again.");
    }
    if (res.status === 403) {
      session = await api("session");
      if (!session.name) auth();
      throw Error("Session refreshed. Please try again.");
    }
    let detail = {};
    try {
      detail = await res.json();
    } catch {}
    throw Error(
      detail.message ||
        (res.status === 401
          ? "Email or password is incorrect."
          : "Request failed (" + res.status + ")."),
    );
  }
  return res.headers.get("content-type")?.includes("json") ? res.json() : null;
}
function auth() {
  if (dialog.open) dialog.close();
  data = null;
  charts.forEach((c) => c.destroy());
  charts = [];
  root.innerHTML =
    '<div class="auth"><section class="intro">' +
    logo +
    '<div class="art"><i></i><i></i><i></i><i></i></div><div class="introtext"><p class="eyebrow">STUDENT FINANCE</p><h1>Your money,<br>at a glance.</h1><p>Keep track of pocket money, shared bills and the things you’re saving for.</p></div></section><section class="authbox"><div class="authform"><p class="eyebrow">SPENDWISE ACCOUNT</p><h2>' +
    (register ? "Create your account" : "Welcome back") +
    '</h2><form id="authform">' +
    (register
      ? field("Name", "name", "text", 'maxlength="60" autocomplete="name"')
      : "") +
    field(
      "Email address",
      "email",
      "email",
      'maxlength="160" autocomplete="email"',
    ) +
    field(
      "Password",
      "password",
      "password",
      register
        ? 'minlength="10" maxlength="72" autocomplete="new-password" placeholder="At least 10 characters"'
        : 'autocomplete="current-password"',
    ) +
    '<p class="error" role="alert"></p><button class="primary">' +
    (register ? "Create account" : "Sign in") +
    '</button></form><p class="switch">' +
    (register ? "Already registered? " : "New to SpendWise? ") +
    btn(register ? "Sign in" : "Create an account", "switch", "link") +
    "</p></div></section></div>";
}
function field(label, name, type, attrs = "", value = "") {
  return (
    "<label>" +
    label +
    '<input required type="' +
    type +
    '" name="' +
    name +
    '" ' +
    attrs +
    ' value="' +
    esc(value) +
    '"></label>'
  );
}
function select(label, name, list) {
  return (
    "<label>" +
    label +
    '<select name="' +
    name +
    '">' +
    opt(list) +
    "</select></label>"
  );
}
const amount = (label = "Amount (₹)", name = "amount", v = "") =>
  field(label, name, "number", 'min="0.01" max="9999999999.99" step="0.01"', v);
function empty(msg) {
  return '<p class="empty">' + msg + "</p>";
}
function allowanceView() {
  if (!data.allowance)
    return empty("Set your allowance and payday to calculate a daily limit.");
  const a = cycle(data.allowance, data.entries);
  return (
    '<div class="metrics">' +
    metric("Cycle allowance", money(cents(data.allowance.amount))) +
    metric("Remaining", money(a.remaining)) +
    metric("Daily limit", money(a.daily)) +
    "</div><p>Next allowance on " +
    dateText(a.next) +
    " · " +
    a.days +
    " days left</p><p>" +
    (a.remaining < 0
      ? "Over allowance by " + money(-a.remaining) + "."
      : money(a.spent) + " spent since " + dateText(a.start) + ".") +
    "</p>"
  );
}
const metric = (label, value, note = "") =>
  '<div class="metric"><small>' +
  label +
  "</small><strong>" +
  value +
  "</strong>" +
  (note ? "<small>" + note + "</small>" : "") +
  "</div>";
const panel = (title, body, action = "") =>
  '<section class="panel"><header><h2>' +
  title +
  "</h2>" +
  action +
  "</header>" +
  body +
  "</section>";
const progress = (v, t) =>
  '<progress max="100" value="' +
  Math.min(100, (100 * v) / t) +
  '"></progress>';
function budgetRows(m) {
  const budgets = data.budgets.filter((b) => b.month_key === month);
  return budgets.length
    ? budgets
        .map((b) => {
          const limit = cents(b.amount),
            used =
              b.category === "Overall"
                ? m.expenses
                : m.groups.find((g) => g.category === b.category)?.value || 0;
          return (
            '<article class="item"><div class="between"><b>' +
            esc(b.category) +
            "</b><small>" +
            money(used) +
            " / " +
            money(limit) +
            "</small></div>" +
            progress(used, limit) +
            "<small>" +
            (used >= limit
              ? used === limit
                ? "Limit reached"
                : "Over by " + money(used - limit)
              : (used >= 0.8 * limit ? "Approaching limit · " : "") +
                money(limit - used) +
                " left") +
            "</small></article>"
          );
        })
        .join("")
    : empty(
        "No budgets for this month. Set an overall limit or choose a category.",
      );
}
function ledger(rows, editable = false) {
  if (!rows.length) return empty("No matching transactions.");
  return (
    '<div class="ledger">' +
    rows
      .map(
        (e) =>
          '<div class="row"><span class="symbol ' +
          e.kind +
          '">' +
          icon(e.kind) +
          '</span><div class="detail"><b>' +
          esc(e.title) +
          "</b><small>" +
          esc(e.category) +
          " · " +
          dateText(e.booked) +
          '</small></div><b class="' +
          e.kind +
          '">' +
          (e.kind === "income" ? "+" : "−") +
          money(cents(e.amount)) +
          "</b>" +
          (editable
            ? '<span class="rowActions">' +
              btn("Edit", "edit-" + e.id) +
              btn("Delete", "delete-" + e.id) +
              "</span>"
            : "") +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
function filtered() {
  return data.entries.filter(
    (e) =>
      (!filters.kind || e.kind === filters.kind) &&
      (!filters.category || e.category === filters.category) &&
      (!filters.date || e.booked === filters.date) &&
      (e.title + " " + e.category)
        .toLowerCase()
        .includes(filters.query.toLowerCase()),
  );
}
function view() {
  const m = monthly(data.entries, month);
  if (page === "Overview") {
    const totalIncome = sum(data.entries.filter((e) => e.kind === "income"));
    const totalExpenses = sum(data.entries.filter((e) => e.kind === "expense"));
    const balance = totalIncome - totalExpenses;
    const budget = data.budgets.find(
      (b) => b.month_key === month && b.category === "Overall",
    );
    return (
      '<div class="stats"><section class="balance"><div class="orb"></div><small>ALL-TIME BALANCE</small><strong>' +
      money(balance) +
      "</strong><span>Personal wallet · INR</span></section>" +
      metric(
        "Monthly income",
        money(m.income),
        "All time · " + money(totalIncome),
      ) +
      metric(
        "Monthly expenses",
        money(m.expenses),
        "All time · " + money(totalExpenses),
      ) +
      metric(
        "Budget remaining",
        budget ? money(cents(budget.amount) - m.expenses) : "Unset",
      ) +
      "</div>" +
      '<div class="twocol">' +
      panel(
        "Daily cash flow",
        m.rows.length
          ? '<div class="chart"><canvas id="flow" aria-label="Daily income and expenses"></canvas></div>'
          : empty("Your daily chart appears after your first transaction."),
      ) +
      panel(
        "Spending mix",
        m.groups.length
          ? '<div class="chart"><canvas id="mix" aria-label="Spending by category"></canvas></div>'
          : empty("Add an expense to see the category breakdown."),
      ) +
      "</div>" +
      panel(
        "Recent transactions",
        ledger(data.entries.slice(0, 5)),
        btn("View all →", "all", "link"),
      ) +
      (!data.entries.length ? btn("Load practice transactions", "demo") : "")
    );
  }
  if (page === "Transactions")
    return panel(
      "Transaction history",
      '<div class="filters"><label>Search<input id="query" type="search" placeholder="Description or category" value="' +
        esc(filters.query) +
        '"></label>' +
        '<label>Type<select id="kind"><option value="">All types</option>' +
        opt(["income", "expense"]) +
        '</select></label><label>Category<select id="category"><option value="">All categories</option>' +
        opt([...new Set([...categories.income, ...categories.expense])]) +
        '</select></label><label>Date<input type="date" id="date" value="' +
        esc(filters.date) +
        '"></label></div><div id="results">' +
        ledger(filtered(), true) +
        "</div>",
      btn("Export CSV", "csv"),
    );
  if (page === "Budgets")
    return panel(
      "Monthly spending limits",
      budgetRows(m),
      btn("Set limit", "budget", "primary"),
    );
  if (page === "Pocket money")
    return panel(
      "Allowance cycle",
      allowanceView(),
      btn("Set allowance", "allowance", "primary"),
    );
  if (page === "Insights")
    return panel(
      "Monthly spending review",
      '<ol class="insights">' +
        insights(data.entries, month)
          .map((s) => "<li>" + esc(s) + "</li>")
          .join("") +
        "</ol>",
    );
  if (page === "Savings goals")
    return panel(
      "Your goals",
      data.goals.length
        ? data.goals
            .map(
              (g) =>
                '<article class="item"><div class="between"><b>' +
                esc(g.title) +
                "</b><small>" +
                money(cents(g.saved)) +
                " of " +
                money(cents(g.target)) +
                "</small></div>" +
                progress(cents(g.saved), cents(g.target)) +
                '<div class="between"><small>' +
                money(cents(g.target) - cents(g.saved)) +
                " remaining</small>" +
                (cents(g.saved) < cents(g.target)
                  ? btn("Add savings", "deposit-" + g.id)
                  : "Completed") +
                "</div></article>",
            )
            .join("")
        : empty("Give your first savings goal a name and target."),
      btn("New goal", "goal", "primary"),
    );
  return panel(
    "Shared expenses",
    data.bills.length
      ? data.bills
          .map(
            (b) =>
              '<article class="item"><div class="between"><b>' +
              esc(b.title) +
              "</b><b>" +
              money(cents(b.amount)) +
              "</b></div>" +
              data.shares
                .filter((s) => s.bill_id === b.id)
                .map(
                  (s) =>
                    '<div class="share"><span>' +
                    esc(s.friend) +
                    "</span><span>" +
                    money(cents(s.amount)) +
                    "</span>" +
                    btn(
                      s.settled ? "Settled ✓" : "Pending",
                      "settle-" + s.id,
                      s.settled ? "settled" : "quiet",
                    ) +
                    "</div>",
                )
                .join("") +
              "</article>",
          )
          .join("")
      : empty(
          "Add a bill and everyone sharing it to calculate their contributions.",
        ),
    btn("Split a bill", "bill", "primary"),
  );
}
function draw() {
  charts.forEach((c) => c.destroy());
  charts = [];
  root.innerHTML =
    '<div class="shell"><aside>' +
    logo +
    '<nav aria-label="Main navigation">' +
    pages
      .map(
        (p) =>
          '<button class="nav ' +
          (p === page ? "active" : "") +
          '" data-page="' +
          p +
          '">' +
          icon(p) +
          p +
          "</button>",
      )
      .join("") +
    '</nav><div class="sidefoot">' +
    btn(icon("theme") + " Switch theme", "theme", "nav") +
    btn(icon("logout") + " Sign out", "logout", "nav") +
    '</div></aside><main><header class="top"><div>' +
    btn(icon("menu") + " Menu", "menu", "mobile quiet") +
    "<span>Workspace <em>/</em> " +
    page +
    '</span></div><span class="avatar">' +
    esc(session.name.slice(0, 1).toUpperCase()) +
    '</span></header><div class="heading"><div><p class="eyebrow">PERSONAL FINANCE</p><h1>' +
    page +
    '</h1></div><div class="actions">' +
    (["Overview", "Budgets", "Insights"].includes(page)
      ? '<input aria-label="Reporting month" id="period" type="month" min="1000-01" max="9999-12" value="' +
        month +
        '">'
      : "") +
    btn(icon("plus") + " Transaction", "entry", "primary") +
    "</div></div>" +
    view() +
    "</main></div>";
  if (page === "Transactions")
    for (const k of ["kind", "category"])
      document.getElementById(k).value = filters[k];
  if (page === "Overview") drawCharts();
}
function drawCharts() {
  const flow = document.querySelector("#flow"),
    mix = document.querySelector("#mix");
  if (!flow && !mix) return;
  if (!window.Chart) {
    tell("Chart.js could not load. Refresh to retry.");
    return;
  }
  const m = monthly(data.entries, month),
    ink = getComputedStyle(document.body).getPropertyValue("--muted").trim();
  Chart.defaults.color = ink;
  const days = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  const labels = Array.from({ length: days }, (_, i) => i + 1);
  if (flow)
    charts.push(
      new Chart(flow, {
        type: "bar",
        data: {
          labels,
          datasets: ["income", "expense"].map((kind, i) => ({
            label: i ? "Expenses (₹)" : "Income (₹)",
            data: labels.map(
              (d) =>
                sum(
                  m.rows.filter(
                    (e) => e.kind === kind && Number(e.booked.slice(-2)) === d,
                  ),
                ) / 100,
            ),
            backgroundColor: i ? "#a291ff" : "#53c7bb",
            borderRadius: 4,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { x: { grid: { display: false } }, y: { beginAtZero: true } },
        },
      }),
    );
  if (mix)
    charts.push(
      new Chart(mix, {
        type: "doughnut",
        data: {
          labels: m.groups.map((g) => g.category),
          datasets: [
            {
              data: m.groups.map((g) => g.value / 100),
              backgroundColor: [
                "#9886ff",
                "#55c9b9",
                "#7098ff",
                "#f0b367",
                "#da89bd",
                "#72b9d2",
                "#babbe4",
              ],
              borderWidth: 0,
            },
          ],
        },
        options: {
          cutout: "72%",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: "right" } },
        },
      }),
    );
}
async function refresh() {
  data = await api("overview");
  draw();
}
async function start() {
  session = await api("session");
  if (session.name) await refresh();
  else auth();
}
function modal(title, body, act, label = "Save") {
  dialog.innerHTML =
    '<form id="modalForm" data-submit="' +
    act +
    '"><header><h2>' +
    title +
    "</h2>" +
    btn("Close", "close") +
    "</header>" +
    body +
    '<p role="alert" class="error"></p><button class="primary">' +
    label +
    "</button></form>";
  dialog.showModal();
}
function entryForm(e) {
  const kind = e?.kind || "expense";
  modal(
    e ? "Edit transaction" : "New transaction",
    select("Type", "kind", ["expense", "income"]) +
      field("Description", "title", "text", 'maxlength="100"', e?.title) +
      amount("Amount (₹)", "amount", e?.amount) +
      select("Category", "category", categories[kind]) +
      field(
        "Date",
        "booked",
        "date",
        'min="1000-01-01" max="' + today() + '"',
        e?.booked || today(),
      ),
    "entry" + (e ? "-" + e.id : ""),
  );
  const f = dialog.querySelector("form");
  f.elements.kind.value = kind;
  if (e) f.elements.category.value = e.category;
  f.elements.kind.onchange = () =>
    (f.elements.category.innerHTML = opt(categories[f.elements.kind.value]));
}
function exportCsv() {
  const url = URL.createObjectURL(
    new Blob([csv(filtered())], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "SpendWise-transactions.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
async function action(act) {
  const [name, id] = act.split("-");
  switch (name) {
    case "switch":
      register = !register;
      auth();
      break;
    case "theme":
      document.documentElement.dataset.theme =
        document.documentElement.dataset.theme === "light" ? "dark" : "light";
      localStorage.setItem("sw-theme", document.documentElement.dataset.theme);
      draw();
      break;
    case "menu":
      document.querySelector(".shell").classList.toggle("open");
      break;
    case "all":
      page = "Transactions";
      draw();
      break;
    case "close":
      dialog.close();
      break;
    case "logout":
      await api("logout", "POST");
      page = pages[0];
      month = today().slice(0, 7);
      filters = { query: "", kind: "", category: "", date: "" };
      register = false;
      await start();
      break;
    case "csv":
      exportCsv();
      break;
    case "entry":
      entryForm();
      break;
    case "edit":
      entryForm(data.entries.find((e) => e.id == id));
      break;
    case "delete":
      modal(
        "Delete transaction?",
        "<p>" +
          esc(data.entries.find((e) => e.id == id).title) +
          " will be removed from your history.</p>",
        act,
        "Delete",
      );
      break;
    case "demo":
      modal(
        "Load practice transactions?",
        "<p>This adds five labelled demo entries to your empty ledger. Use a separate practice account.</p>",
        act,
        "Load demo",
      );
      break;
    case "budget":
      modal(
        "Set monthly limit",
        field("Month", "month", "month", "", month) +
          select("Category", "category", ["Overall", ...categories.expense]) +
          amount(),
        act,
      );
      break;
    case "allowance":
      modal(
        "Set allowance",
        amount("Monthly allowance (₹)", "amount", data.allowance?.amount) +
          field(
            "Payday each month",
            "payday",
            "number",
            'min="1" max="31"',
            data.allowance?.payday || 1,
          ) +
          "<small>Short months use their last day. Record allowance income separately when received.</small>",
        act,
      );
      break;
    case "goal":
      modal(
        "New savings goal",
        field("Goal name", "title", "text", 'maxlength="100"') +
          amount("Target (₹)", "target"),
        act,
      );
      break;
    case "deposit":
      modal(
        "Record savings",
        amount() +
          "<small>Records progress toward this goal. Your wallet balance changes only through transactions.</small>",
        act,
      );
      break;
    case "bill":
      modal(
        "Split a bill",
        field("Description", "title", "text", 'maxlength="100"') +
          amount("Bill total (₹)") +
          field(
            "Participants, separated by commas",
            "friends",
            "text",
            'placeholder="You, Riya, Arun"',
          ) +
          "<small>Include yourself if you share this expense. Enter your own expense separately in the ledger.</small>",
        act,
      );
      break;
    case "settle": {
      const s = data.shares.find((s) => s.id == id);
      await api("shares/" + id, "PUT", { settled: !s.settled });
      await refresh();
      break;
    }
  }
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b || busy) return;
  if (b.dataset.page) {
    page = b.dataset.page;
    draw();
    return;
  }
  if (!b.dataset.act) return;
  busy = true;
  try {
    await action(b.dataset.act);
  } catch (err) {
    tell(err.message);
  } finally {
    busy = false;
  }
});
document.addEventListener("input", (e) => {
  if (page === "Transactions" && Object.hasOwn(filters, e.target.id)) {
    filters[e.target.id] = e.target.value;
    document.querySelector("#results").innerHTML = ledger(filtered(), true);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "period" && /^\d{4}-\d{2}$/.test(e.target.value)) {
    month = e.target.value;
    draw();
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  const f = e.target,
    values = Object.fromEntries(new FormData(f)),
    button = e.submitter;
  if (button) button.disabled = true;
  try {
    if (f.id === "authform") {
      if (register) await api("register", "POST", values);
      await api(
        "login",
        "POST",
        new URLSearchParams({ email: values.email, password: values.password }),
      );
      await start();
      return;
    }
    const [name, id] = f.dataset.submit.split("-");
    switch (name) {
      case "entry":
        await api(
          id ? "entries/" + id : "entries",
          id ? "PUT" : "POST",
          values,
        );
        break;
      case "delete":
        await api("entries/" + id, "DELETE");
        break;
      case "demo":
        await api("demo", "POST");
        break;
      case "budget":
        await api("budgets", "PUT", values);
        month = values.month;
        break;
      case "allowance":
        await api("allowance", "PUT", values);
        break;
      case "goal":
        await api("goals", "POST", values);
        break;
      case "deposit":
        await api("goals/" + id + "/deposits", "POST", values);
        break;
      case "bill":
        await api("bills", "POST", {
          ...values,
          friends: values.friends.split(",").map((s) => s.trim()),
        });
        break;
    }
    dialog.close();
    await refresh();
    tell("Saved.");
  } catch (err) {
    const msg = f.querySelector(".error");
    if (f.isConnected && msg) msg.textContent = err.message;
    else tell(err.message);
  } finally {
    busy = false;
    if (button) button.disabled = false;
  }
});
start().catch((err) => {
  root.textContent =
    "Unable to open SpendWise. Refresh to retry. " + err.message;
});
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
