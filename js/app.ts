// Portfolio Tracker frontend
// Talks to the local PHP proxy (api/*.php) — never calls Twelve Data or holds
// the API key directly, so there's no CORS issue and no key exposed to users.

type Exchange = "NSE" | "BSE" | "US";

interface Holding {
  id: string;
  symbol: string;
  exchange: Exchange;
  quantity: number;
  buyPrice: number;
  buyDate: string;
}

interface PriceInfo {
  price: number;
  prevClose: number;
}

interface ChartPoint {
  date: string;
  close: number;
}

interface RangeOption {
  key: string;
  label: string;
  interval: string;
  outputsize: number;
}

declare const Chart: any;

const REFRESH_MS = 90000;
const RANGES: RangeOption[] = [
  { key: "1M", label: "1M", interval: "1day", outputsize: 30 },
  { key: "3M", label: "3M", interval: "1day", outputsize: 90 },
  { key: "6M", label: "6M", interval: "1day", outputsize: 180 },
  { key: "1Y", label: "1Y", interval: "1day", outputsize: 252 },
];

let holdings: Holding[] = JSON.parse(localStorage.getItem("pt_holdings") || "[]");
let prices: Record<string, PriceInfo> = {};
let fxRate: number | null = null;
let expandedId: string | null = null;
let chartRange = "3M";
let chartInstance: any = null;
const chartCache: Record<string, ChartPoint[]> = {};

function fmtINR(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);
}

function fmtPct(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function quoteSymbol(h: Holding): string {
  return h.exchange === "NSE" || h.exchange === "BSE" ? `${h.symbol}:${h.exchange}` : h.symbol;
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function save(): void {
  localStorage.setItem("pt_holdings", JSON.stringify(holdings));
}

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

el<HTMLButtonElement>("toggleForm").onclick = () => {
  el("form").classList.toggle("open");
};

el<HTMLSelectElement>("fExchange").onchange = (e) => {
  const val = (e.target as HTMLSelectElement).value;
  el("priceLabel").textContent = `Buy price (${val === "US" ? "$" : "₹"})`;
};

el<HTMLButtonElement>("refreshBtn").onclick = refresh;

el<HTMLButtonElement>("addBtn").onclick = () => {
  const symbol = el<HTMLInputElement>("fSymbol").value.trim().toUpperCase();
  const exchange = el<HTMLSelectElement>("fExchange").value as Exchange;
  const quantity = parseFloat(el<HTMLInputElement>("fQty").value);
  const buyPrice = parseFloat(el<HTMLInputElement>("fPrice").value);
  const buyDate = el<HTMLInputElement>("fDate").value;
  if (!symbol || !quantity || !buyPrice || !buyDate) return;

  holdings.push({ id: uid(), symbol, exchange, quantity, buyPrice, buyDate });
  save();
  el("form").classList.remove("open");
  ["fSymbol", "fQty", "fPrice", "fDate"].forEach((id) => (el<HTMLInputElement>(id).value = ""));
  render();
  refresh();
};

function showError(msg: string | null): void {
  const box = el("errorBox");
  if (!msg) {
    box.style.display = "none";
    return;
  }
  box.textContent = msg;
  box.style.display = "block";
}

async function refresh(): Promise<void> {
  if (holdings.length === 0) {
    render();
    return;
  }
  el("statusText").textContent = "Refreshing…";
  showError(null);

  try {
    const symbols = [...new Set(holdings.map(quoteSymbol))];
    const needsFx = holdings.some((h) => h.exchange === "US");

    const quotePromise = fetch(`api/quote.php?symbol=${encodeURIComponent(symbols.join(","))}`).then((r) => r.json());
    const fxPromise = needsFx ? fetch(`api/fx.php`).then((r) => r.json()) : Promise.resolve(null);

    const [quoteRes, fxRes] = await Promise.all([quotePromise, fxPromise]);

    if (quoteRes && quoteRes.status === "error") {
      throw new Error(quoteRes.message || "Quote request failed");
    }

    const next: Record<string, PriceInfo> = {};
    if (symbols.length === 1) {
      if (quoteRes && !quoteRes.code) {
        next[symbols[0]] = { price: parseFloat(quoteRes.close), prevClose: parseFloat(quoteRes.previous_close) };
      }
    } else {
      for (const sym of symbols) {
        const q = quoteRes[sym];
        if (q && !q.code) {
          next[sym] = { price: parseFloat(q.close), prevClose: parseFloat(q.previous_close) };
        }
      }
    }
    prices = next;
    if (fxRes && fxRes.rate) fxRate = parseFloat(fxRes.rate);
    el("statusText").textContent = `Updated ${new Date().toLocaleTimeString("en-IN")}`;
  } catch (e: any) {
    showError(e.message || "Couldn't refresh prices. Check the PHP backend is running.");
    el("statusText").textContent = "Refresh failed";
  }
  render();
}

function nativePrice(h: Holding): number | null {
  const q = prices[quoteSymbol(h)];
  return q ? q.price : null;
}

function toINR(h: Holding, amount: number | null): number | null {
  if (amount === null || amount === undefined) return null;
  if (h.exchange === "US") return fxRate ? amount * fxRate : null;
  return amount;
}

interface Row extends Holding {
  cp: number | null;
  investedINR: number | null;
  currentINR: number | null;
  pnlINR: number | null;
  pnlPct: number | null;
}

function render(): void {
  el("emptyState").style.display = holdings.length ? "none" : "block";
  const listEl = el("list");
  listEl.innerHTML = "";

  let totalInvested = 0;
  let totalCurrent = 0;

  const rows: Row[] = holdings.map((h) => {
    const cp = nativePrice(h);
    const investedNative = h.quantity * h.buyPrice;
    const currentNative = cp !== null ? h.quantity * cp : null;
    const investedINR = toINR(h, investedNative);
    const currentINR = toINR(h, currentNative);
    const pnlINR = currentINR !== null && investedINR !== null ? currentINR - investedINR : null;
    const pnlPct = pnlINR !== null && investedINR ? (pnlINR / investedINR) * 100 : null;
    if (investedINR !== null) totalInvested += investedINR;
    if (currentINR !== null) totalCurrent += currentINR;
    return { ...h, cp, investedINR, currentINR, pnlINR, pnlPct };
  });

  const totalPnl = totalCurrent - totalInvested;
  const totalPnlPct = totalInvested ? (totalPnl / totalInvested) * 100 : null;
  el("totalValue").textContent = fmtINR(totalCurrent);
  const pnlEl = el("totalPnl");
  pnlEl.className = `total-pnl mono ${totalPnl >= 0 ? "gain" : "loss"}`;
  pnlEl.textContent = `${totalPnl >= 0 ? "▲" : "▼"} ${fmtINR(Math.abs(totalPnl))} (${fmtPct(totalPnlPct)})`;

  rows.forEach((r) => {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `
      <div class="row-main">
        <div><span class="sym">${r.symbol}</span><span class="badge">${r.exchange}</span></div>
        <div><div class="lbl">Qty</div><div class="val mono">${r.quantity}</div></div>
        <div><div class="lbl">Avg. buy</div><div class="val mono">${r.exchange === "US" ? "$" : "₹"}${r.buyPrice}</div></div>
        <div><div class="lbl">LTP</div><div class="val mono">${r.cp !== null ? (r.exchange === "US" ? `$${r.cp.toFixed(2)}` : `₹${r.cp.toFixed(2)}`) : "…"}</div></div>
        <div><div class="lbl">P&amp;L</div><div class="val mono ${r.pnlINR !== null && r.pnlINR >= 0 ? "gain" : "loss"}">${r.pnlINR !== null ? fmtINR(r.pnlINR) : "…"} ${r.pnlPct !== null ? `<span style="opacity:.75">(${fmtPct(r.pnlPct)})</span>` : ""}</div></div>
        <button class="del" aria-label="Remove ${r.symbol}">×</button>
      </div>
      <div class="expand ${expandedId === r.id ? "open" : ""}" id="expand-${r.id}">
        <div class="ranges">
          ${RANGES.map((rg) => `<button class="range-btn ${chartRange === rg.key ? "active" : ""}" data-range="${rg.key}">${rg.label}</button>`).join("")}
        </div>
        <div class="chart-msg" id="chart-msg-${r.id}" style="display:none; font-size:12px; color:var(--text-dim);"></div>
        <canvas id="chart-${r.id}"></canvas>
      </div>
    `;
    row.querySelector(".del")!.addEventListener("click", (e) => {
      e.stopPropagation();
      holdings = holdings.filter((x) => x.id !== r.id);
      save();
      render();
    });
    row.addEventListener("click", () => {
      expandedId = expandedId === r.id ? null : r.id;
      render();
      if (expandedId === r.id) loadChart(r);
    });
    row.querySelectorAll(".range-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        chartRange = (btn as HTMLElement).dataset.range!;
        render();
        loadChart(r);
      });
    });
    listEl.appendChild(row);
  });

  if (expandedId) {
    const h = holdings.find((x) => x.id === expandedId);
    const cached = chartCache[expandedId + chartRange];
    if (h && cached) drawChart(expandedId, cached);
  }
}

async function loadChart(h: Holding): Promise<void> {
  const cacheKey = h.id + chartRange;
  const range = RANGES.find((r) => r.key === chartRange)!;
  const msgEl = document.getElementById(`chart-msg-${h.id}`);
  const canvasEl = document.getElementById(`chart-${h.id}`) as HTMLCanvasElement | null;

  const showMsg = (text: string) => {
    if (msgEl) {
      msgEl.textContent = text;
      msgEl.style.display = "block";
    }
    if (canvasEl) canvasEl.style.display = "none";
  };
  const hideMsg = () => {
    if (msgEl) msgEl.style.display = "none";
    if (canvasEl) canvasEl.style.display = "block";
  };

  if (chartCache[cacheKey]) {
    hideMsg();
    drawChart(h.id, chartCache[cacheKey]);
    return;
  }

  showMsg("Loading chart…");
  try {
    const sym = quoteSymbol(h);
    const res = await fetch(
      `api/timeseries.php?symbol=${encodeURIComponent(sym)}&interval=${range.interval}&outputsize=${range.outputsize}`
    ).then((r) => r.json());

    console.log("timeseries response for", sym, res);

    if (res && res.status === "error") {
      showMsg(`Chart unavailable: ${res.message || "Twelve Data returned an error."}`);
      return;
    }
    if (!res || !res.values || res.values.length === 0) {
      showMsg("No chart data available for this symbol/range.");
      return;
    }

    const points: ChartPoint[] = [...res.values]
      .reverse()
      .map((v: any) => ({ date: v.datetime.slice(5), close: parseFloat(v.close) }));
    chartCache[cacheKey] = points;
    hideMsg();
    drawChart(h.id, points);
  } catch (e: any) {
    showMsg("Chart request failed — check your connection and try again.");
    console.error("Chart load error:", e);
  }
}

function drawChart(id: string, points: ChartPoint[]): void {
  const canvas = el<HTMLCanvasElement>(`chart-${id}`);
  if (!canvas) return;
  if (chartInstance) chartInstance.destroy();
  chartInstance = new Chart(canvas, {
    type: "line",
    data: {
      labels: points.map((p) => p.date),
      datasets: [{ data: points.map((p) => p.close), borderColor: "#d4af37", borderWidth: 1.75, pointRadius: 0, tension: 0.25 }],
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#8792a6", maxTicksLimit: 8 }, grid: { color: "#212c42" } },
        y: { ticks: { color: "#8792a6" }, grid: { color: "#212c42" } },
      },
    },
  });
}

render();
refresh();
setInterval(refresh, REFRESH_MS);
