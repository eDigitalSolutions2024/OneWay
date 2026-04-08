// apps/web/src/pages/CortePage.tsx
import React, { useEffect, useMemo, useState } from "react";
import { DENOMS, recalcTotals, BreakdownItem } from "../utils/cash";

/* ───────────────────── Helpers de fecha/rango ───────────────────── */
type DailyRow = {
  day: string; // "YYYY-MM-DD" (día civil)
  total: number;
  efectivo: number;
  tarjeta: number;
  transferencia: number;
};

const d2 = (d: Date) => d.toISOString().slice(0, 10); // YYYY-MM-DD (UTC)

function startOfWeekSunday(d = new Date()) {
  const x = new Date(d);
  const day = x.getUTCDay(); // 0 = domingo
  x.setUTCDate(x.getUTCDate() - day);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}
function endOfWeekFriday(d = new Date()) {
  const s = startOfWeekSunday(d);
  const x = new Date(s);
  x.setUTCDate(s.getUTCDate() + 5); // viernes
  x.setUTCHours(23, 59, 59, 999);
  return x;
}

// Mostrar "YYYY-MM-DD" sin tocar timezone del navegador
const dayLabel = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map((n) => Number(n));
  return `${d}/${m}/${y}`;
};

type ExternalExpense = {
  _id?: string;
  date: string; // YYYY-MM-DD
  concepto: string;
  monto: number;
  notes?: string;
};

const todayYMD = () => new Date().toISOString().slice(0, 10);

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

const fmt = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

/* ───────────────────── Helpers numéricos ───────────────────── */
function num(v: any) {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

/**
 * Igual que en el BACK:
 * - Usa grandTotal si existe
 * - si no, subtotal + tax + tip
 *
 * Si NO quieres incluir tip en corte:
 *   const grand = grandTotal > 0 ? grandTotal : (subtotal + tax)
 */
function getOrderGrandTotal(o: any) {
  const subtotal = num(o?.totals?.subtotal);
  const tax = num(o?.totals?.tax);
  const tip = num(o?.totals?.tip);
  const grandTotal = num(o?.totals?.grandTotal);
  const grand = grandTotal > 0 ? grandTotal : subtotal + tax + tip;
  return +grand.toFixed(2);
}

/* ─────────────────────── Tipos de sesión ────────────────────────── */
type CashSession = {
  _id: string;
  status: "open" | "closed";
  openingFloat: number;
  openingBreakdown: BreakdownItem[];
  openedAt: string;
  closedAt?: string;
  closingCashCount?: number;
  declared?: { tarjeta?: number; transferencia?: number };
  gastos?: { concepto: string; monto: number }[];
  totals?: {
    gross: number;
    byMethod: { efectivo: number; tarjeta: number; transferencia: number };
    orders: {
      tableName?: string;
      table?: { name?: string };
      tableId?: string;
      orderId: string;
      amount: number;
      paidAt: string;
      method?: string;
    }[];
  };
};

type Summary =
  | {
      gross: number;
      byMethod: { efectivo: number; tarjeta: number; transferencia: number };
      orders: {
        tableName?: string;
        table?: { name?: string };
        tableId?: string;
        orderId: string;
        amount: number;
        paidAt: string;
        method?: string;
      }[];
    }
  | null;

/* ─────────── Tipos para fallback desde órdenes ─────────── */
type Payment = {
  method: "Efectivo" | "Tarjeta" | "Transferencia";
  amount: number;
  paidAt?: string;
};
type OrderDoc = {
  paidAt?: string;
  totals?: { subtotal: number; tax: number; tip?: number; grandTotal?: number };
  payments?: Payment[];
};

const mkItems = (values: number[]) =>
  values.map((v) => ({ value: v, qty: 0, total: 0 } as BreakdownItem));

/* ─────────────────── Helpers de red ─────────────────── */
async function getJSON<T = any>(paths: string[]): Promise<T | null> {
  for (const p of paths) {
    try {
      const r = await fetch(p);
      if (r.ok) return (await r.json()) as T;
    } catch {}
  }
  return null;
}
async function postJSON<T = any>(
  paths: string[],
  body: any
): Promise<{ ok: boolean; data?: T; status?: number; text?: string }> {
  for (const p of paths) {
    try {
      const r = await fetch(p, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (r.ok) return { ok: true, data: (await r.json()) as T };
      const text = await r.text();
      return { ok: false, status: r.status, text };
    } catch {}
  }
  return { ok: false, status: 0, text: "Network error" };
}

/* ─────────────────── Componente principal ─────────────────── */
export default function CortePage() {
  const [current, setCurrent] = useState<CashSession | null>(null);
  const [summary, setSummary] = useState<Summary>(null);

  // ---------- INICIO DE TURNO ----------
  const [startBills, setStartBills] = useState<BreakdownItem[]>(mkItems(DENOMS.billetes));
  const [startCoins, setStartCoins] = useState<BreakdownItem[]>(mkItems(DENOMS.monedas));
  const startTotal = useMemo(
    () => recalcTotals([...startBills, ...startCoins]).sum,
    [startBills, startCoins]
  );

  // ---------- CIERRE DE TURNO ----------
  const [closeBills, setCloseBills] = useState<BreakdownItem[]>(mkItems(DENOMS.billetes));
  const [closeCoins, setCloseCoins] = useState<BreakdownItem[]>(mkItems(DENOMS.monedas));
  const closingCash = useMemo(
    () => recalcTotals([...closeBills, ...closeCoins]).sum,
    [closeBills, closeCoins]
  );

  // ───── Gastos Externos (no afectan el corte) ─────
  const [extDate, setExtDate] = useState<string>(todayYMD());
  const [extList, setExtList] = useState<ExternalExpense[]>([]);
  const [extNuevo, setExtNuevo] = useState<ExternalExpense>({
    date: todayYMD(),
    concepto: "",
    monto: 0,
  });

  async function loadExternalExpenses(day = extDate) {
    try {
      const r = await fetch(`${API}/external-expenses?start=${day}&end=${day}`);
      const data: ExternalExpense[] = r.ok ? await r.json() : [];
      setExtList(Array.isArray(data) ? data : []);
    } catch {
      setExtList([]);
    }
  }
  useEffect(() => {
    loadExternalExpenses();
  }, [extDate]);

  /* ─────────── GASTOS (con autosave por sesión) ─────────── */
  type Gasto = { concepto: string; monto: number };
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const gastosKey = (sessionId?: string) => (sessionId ? `corte.gastos.${sessionId}` : "");

  useEffect(() => {
    if (!current?._id) return;
    try {
      const raw = localStorage.getItem(gastosKey(current._id));
      setGastos(raw ? JSON.parse(raw) : []);
    } catch {
      setGastos([]);
    }
  }, [current?._id]);

  useEffect(() => {
    if (!current?._id) return;
    try {
      localStorage.setItem(gastosKey(current._id), JSON.stringify(gastos));
    } catch {}
  }, [gastos, current?._id]);

  function addGasto() {
    setGastos((prev) => [...prev, { concepto: "", monto: 0 }]);
  }
  function updateGasto(i: number, patch: Partial<Gasto>) {
    setGastos((prev) => prev.map((g, idx) => (idx === i ? { ...g, ...patch } : g)));
  }
  function removeGasto(i: number) {
    setGastos((prev) => prev.filter((_, idx) => idx !== i));
  }
  const totalGastos = useMemo(
    () => gastos.reduce((a, g) => a + (Number(g.monto) || 0), 0),
    [gastos]
  );

  const [declaredCard, setDeclaredCard] = useState<number>(0);
  const [declaredTransfer, setDeclaredTransfer] = useState<number>(0);

  // ---------- Historial protegido ----------
  const [showHistorial, setShowHistorial] = useState(false);
  const [pwd, setPwd] = useState("");
  function handlePwdCheck() {
    if (pwd === "Nahomiliam2013") setShowHistorial(true);
    else alert("Contraseña incorrecta");
  }

  // ---------- Historial por rango ----------
  const [from, setFrom] = useState<string>(d2(startOfWeekSunday()));
  const [to, setTo] = useState<string>(d2(endOfWeekFriday()));
  const [daily, setDaily] = useState<DailyRow[]>([]);
  const [loadingDaily, setLoadingDaily] = useState(false);

  async function addExternal() {
    const body = {
      date: extNuevo.date || extDate,
      concepto: (extNuevo.concepto || "").trim(),
      monto: Number(extNuevo.monto) || 0,
      notes: (extNuevo.notes || "").trim() || undefined,
    };
    if (!body.concepto) return alert("Escribe un concepto");
    const res = await fetch(`${API}/external-expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return alert("No se pudo guardar el gasto externo");
    setExtNuevo({ date: extDate, concepto: "", monto: 0 });
    loadExternalExpenses();
  }

  async function removeExternal(id?: string) {
    if (!id) return;
    if (!confirm("¿Eliminar gasto externo?")) return;
    await fetch(`${API}/external-expenses/${id}`, { method: "DELETE" });
    loadExternalExpenses();
  }

  async function loadDaily() {
    if (!from || !to) return;
    setLoadingDaily(true);
    try {
      const r = await fetch(`${API}/reports/daily?start=${from}&end=${to}`);
      const data: DailyRow[] = r.ok ? await r.json() : [];
      setDaily(Array.isArray(data) ? data : []);
    } catch {
      setDaily([]);
    } finally {
      setLoadingDaily(false);
    }
  }
  useEffect(() => {
    loadDaily();
  }, [from, to]);

  // Cargar sesión abierta (si hay)
  useEffect(() => {
    (async () => {
      const s = await getJSON<CashSession>([`${API}/cash-sessions/current`, `${API}/cashSessions/current`]);
      setCurrent(s || null);
    })();
  }, []);

  async function reloadSession() {
    const prevId = current?._id; // ✅ evita usar current ya “viejo”
    const s = await getJSON<CashSession>([`${API}/cash-sessions/current`, `${API}/cashSessions/current`]);

    setCurrent(s || null);
    setSummary(null);
    setCloseBills(mkItems(DENOMS.billetes));
    setCloseCoins(mkItems(DENOMS.monedas));
    setDeclaredCard(0);
    setDeclaredTransfer(0);

    try {
      if (prevId) localStorage.removeItem(gastosKey(prevId));
    } catch {}
    setGastos([]);
  }

  useEffect(() => {
    const onRefresh = () => {
      reloadSession();
      loadDaily();
      loadExternalExpenses();
    };

    window.addEventListener("corte:refresh", onRefresh as any);
    return () => window.removeEventListener("corte:refresh", onRefresh as any);
  }, [extDate, from, to, current?._id]); // deps seguras

  useEffect(() => {
    if (!current) {
      setStartBills(mkItems(DENOMS.billetes));
      setStartCoins(mkItems(DENOMS.monedas));
    }
  }, [current]);



  // ✅ Fallback: calcular summary desde /orders (FIX: ya no usa solo subtotal)
  async function computeSummaryFallback(sessionOpenedAtISO: string): Promise<Summary> {
    try {
      const r = await fetch(`${API}/orders?status=paid`);
      if (!r.ok) return null;

      const arr: OrderDoc[] = await r.json();
      const start = new Date(sessionOpenedAtISO).getTime();

      let gross = 0, efectivo = 0, tarjeta = 0, transferencia = 0;

      for (const o of arr) {
        const paidAtMS = o.paidAt ? new Date(o.paidAt).getTime() : 0;
        if (!paidAtMS || paidAtMS < start) continue;

        const paysInRange = (Array.isArray(o.payments) ? o.payments : []).filter(
          (p) => p?.paidAt && new Date(p.paidAt).getTime() >= start
        );

        const payments = paysInRange.length
          ? paysInRange
          : [
              {
                method: "Efectivo" as const,
                amount: getOrderGrandTotal(o), // ✅ FIX
                paidAt: o.paidAt,
              },
            ];

        for (const p of payments) {
          const amt = num(p.amount);
          gross += amt;

          const m = String(p.method || "").toLowerCase();
          if (m.includes("efect")) efectivo += amt;
          else if (m.includes("tarj")) tarjeta += amt;
          else if (m.includes("trans")) transferencia += amt;
        }
      }

      return {
        gross: +gross.toFixed(2),
        byMethod: {
          efectivo: +efectivo.toFixed(2),
          tarjeta: +tarjeta.toFixed(2),
          transferencia: +transferencia.toFixed(2),
        },
        orders: [],
      };
    } catch {
      return null;
    }
  }

  // Cargar resumen en vivo si hay sesión abierta
  useEffect(() => {
    if (!current?._id || current.status !== "open") return;

    const fetchSummary = async () => {
      let s = await getJSON<Summary>([`${API}/cash-sessions/current/summary`, `${API}/cashSessions/current/summary`]);
      if (!s || typeof (s as any).gross !== "number") {
        s = await computeSummaryFallback(current.openedAt);
      }
      setSummary(s);

      if (s) {
        setDeclaredCard((prev) => (prev ? prev : s.byMethod.tarjeta));
        setDeclaredTransfer((prev) => (prev ? prev : s.byMethod.transferencia));
      }
    };

    fetchSummary();
    const id = setInterval(fetchSummary, 15000);
    return () => clearInterval(id);
  }, [current?._id, current?.status, current?.openedAt]);

  function onChangeQty(
    setter: React.Dispatch<React.SetStateAction<BreakdownItem[]>>,
    idx: number,
    val: number
  ) {
    setter((prev) => {
      const next = [...prev];
      const qty = Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
      next[idx] = { ...next[idx], qty, total: +(next[idx].value * qty).toFixed(2) };
      return next;
    });
  }

  /* ───────────────────── Acciones ───────────────────── */
  async function startShift() {
    const body = {
      openingBreakdown: recalcTotals([...startBills, ...startCoins]).items,
      openingFloat: startTotal,
    };

    const res = await postJSON<CashSession>([`${API}/cash-sessions/start`, `${API}/cashSessions/start`], body);
    if (!res.ok) {
      alert(`No se pudo iniciar el turno (HTTP ${res.status}).\n${(res.text || "").slice(0, 200)}`);
      return;
    }

    setCurrent(res.data!);
    setCloseBills(mkItems(DENOMS.billetes));
    setCloseCoins(mkItems(DENOMS.monedas));
    setDeclaredCard(0);
    setDeclaredTransfer(0);
  }

  const opening = Number(current?.openingFloat || 0);
  const gross = Number(summary?.gross || 0);
  const expected = +(opening + gross - totalGastos).toFixed(2);
  const counted = +(closingCash + Number(declaredCard || 0) + Number(declaredTransfer || 0)).toFixed(2);
  const diff = +(counted - expected).toFixed(2);

  async function closeShift() {
    if (!current?._id) return;

    const body = {
      closingBreakdown: recalcTotals([...closeBills, ...closeCoins]).items,
      closingCashCount: closingCash,
      declared: { tarjeta: declaredCard, transferencia: declaredTransfer },
      gastos,
    };

    const res = await postJSON<CashSession>(
      [`${API}/cash-sessions/${current._id}/close`, `${API}/cashSessions/${current._id}/close`],
      body
    );

    if (!res.ok) {
      alert(`No se pudo cerrar el turno (HTTP ${res.status}).\n${(res.text || "").slice(0, 200)}`);
      return;
    }

    try {
      localStorage.removeItem(gastosKey(current._id));
    } catch {}
    setGastos([]);

    setCurrent(res.data!);
  }

  /* ─────────── Helpers de ticket ─────────── */
  function safeTableName(o: any) {
    return o?.tableName || o?.table?.name || (typeof o?.tableId === "string" ? `Mesa ${o.tableId.slice(-4)}` : "—");
  }

  function printTicketFromSession(sess: CashSession) {
    if (!sess?.totals) return;
    const w = window.open("", "PRINT", "height=600,width=420");
    if (!w) return;

    const t = sess.totals;

    const rows = (t.orders || [])
      .map(
        (o) =>
          `<tr><td>${safeTableName(o)}</td><td>${new Date(o.paidAt).toLocaleTimeString()}</td><td style="text-align:right">${fmt(
            o.amount
          )}</td></tr>`
      )
      .join("");

    const printedGastos = (sess.gastos || []) as { concepto: string; monto: number }[];
    const gastosRows = (printedGastos || [])
      .map(
        (g) =>
          `<tr><td colspan="2">${(g.concepto || "").toString().trim() || "Gasto"}</td><td class="right">-${fmt(
            Number(g.monto) || 0
          )}</td></tr>`
      )
      .join("");

    const totalGastosTicket = (printedGastos || []).reduce((a, g) => a + (Number(g.monto) || 0), 0);

    const openingT = Number(sess.openingFloat || 0);
    const grossT = Number(t.gross || 0);
    const expectedT = openingT + grossT - totalGastosTicket;
    const contadoT =
      Number(sess.closingCashCount || 0) + Number(t.byMethod?.tarjeta || 0) + Number(t.byMethod?.transferencia || 0);
    const diffT = contadoT - expectedT;

    w.document.write(`
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Corte</title>
        <style>
          body{font-family:ui-sans-serif,system-ui; padding:10px}
          h2,h3{margin:6px 0}
          table{width:100%; font-size:12px; border-collapse:collapse}
          td{padding:4px 0; border-bottom:1px dashed #ddd}
          .right{text-align:right}
          .muted{color:#555}
        </style>
      </head>
      <body>
        <h2>LondonCafé POS</h2>
        <h3>Corte de caja</h3>
        <p><b>Apertura:</b> ${new Date(sess.openedAt).toLocaleString()}<br/>
           <b>Cierre:</b> ${sess.closedAt ? new Date(sess.closedAt).toLocaleString() : "-"}</p>

        <p><b>Inicio de caja:</b> ${fmt(openingT)}</p>

        <h3>Ventas del turno</h3>
        <table>
          <thead><tr><td>Mesa</td><td>Hora</td><td class="right">Importe</td></tr></thead>
          <tbody>${rows || "<tr><td colspan='3'>Sin ventas</td></tr>"}</tbody>
        </table>

        <p class="muted"><b>Total ventas:</b> ${fmt(t.gross || 0)}</p>
        <p class="muted"><b>Por método:</b><br/>
           Efectivo: ${fmt(t.byMethod?.efectivo || 0)}<br/>
           Tarjeta: ${fmt(t.byMethod?.tarjeta || 0)}<br/>
           Transferencia: ${fmt(t.byMethod?.transferencia || 0)}</p>

        ${
          printedGastos && printedGastos.length > 0
            ? `
        <h3>Gastos de Caja</h3>
        <table>
          <thead><tr><td>Concepto</td><td></td><td class="right">Monto</td></tr></thead>
          <tbody>${gastosRows}</tbody>
          <tfoot><tr><td colspan="2"><b>Total gastos</b></td><td class="right"><b>${fmt(totalGastosTicket)}</b></td></tr></tfoot>
        </table>`
            : ""
        }

        <h3>Resumen</h3>
        <p>
          Esperado = Inicio + Venta - Gastos: <b>${fmt(expectedT)}</b><br/>
          Contado = Efectivo + Tarjeta + Transf.: <b>${fmt(contadoT)}</b><br/>
          Diferencia: <b>${fmt(diffT)}</b>
        </p>

        <p><b>Efectivo contado al cierre:</b> ${fmt(sess.closingCashCount || 0)}</p>

        <script>window.print(); setTimeout(()=>window.close(), 300);</script>
      </body>
      </html>
    `);
    w.document.close();
  }

  function resetInicio() {
    setStartBills(mkItems(DENOMS.billetes));
    setStartCoins(mkItems(DENOMS.monedas));
  }


  function printTicket() {
    if (!current?.totals) return;

    printTicketFromSession(current);

    setTimeout(() => {
      // ✅ volver a pantalla de inicio
      setCurrent(null);
      setSummary(null);

      // ✅ limpiar inputs del INICIO (que se queden en 0)
      resetInicio();

      // (opcional) limpiar también cierre por si acaso
      setCloseBills(mkItems(DENOMS.billetes));
      setCloseCoins(mkItems(DENOMS.monedas));
      setDeclaredCard(0);
      setDeclaredTransfer(0);

      // opcional: refrescar tablas
      loadDaily();
      loadExternalExpenses();
    }, 400);
  }



  async function reprintForDay(day: string) {
  console.log("[reprintForDay] day =", day);
  console.log("[reprintForDay] API =", API);

  const urls = [
    `${API}/cash-sessions/by-day?day=${day}`,
    `${API}/cashSessions/by-day?day=${day}`,
    `${API}/cash-sessions/byDay?day=${day}`,
    `${API}/cashSessions/byDay?day=${day}`,
    `${API}/cash-sessions/date/${day}`,
    `${API}/cashSessions/date/${day}`,
  ];

  console.log("[reprintForDay] urls =", urls);

  const sessAny = await getJSON<any>(urls);

  console.log("[reprintForDay] sessAny =", sessAny);

  if (!sessAny) {
    alert(`No encontré el corte de ese día: ${day}`);
    return;
  }

  let sess: CashSession | null = null;
  if (Array.isArray(sessAny)) {
    sess = (sessAny as CashSession[]).find((s) => s.status === "closed") || sessAny[0];
  } else {
    sess = sessAny as CashSession;
  }

  console.log("[reprintForDay] sess =", sess);

  if (!sess?.totals) {
    alert("El corte de ese día no tiene totales disponibles.");
    return;
  }

  printTicketFromSession(sess);
}

  const renderCol = (
    title: string,
    items: BreakdownItem[],
    setter: React.Dispatch<React.SetStateAction<BreakdownItem[]>>
  ) => (
    <div>
      <div className="mb-2 text-sm font-medium text-gray-700">{title}</div>
      <div className="space-y-2">
        {items.map((it, idx) => (
          <div key={it.value} className="flex items-center justify-between gap-2 rounded border px-2 py-1">
            <span className="w-16">${it.value}</span>
            <input
              type="number"
              min={0}
              value={it.qty || 0}
              onChange={(e) => onChangeQty(setter, idx, Number(e.target.value))}
              className="w-16 rounded border px-2 py-1 text-right"
            />
            <span className="w-24 text-right">{fmt(it.value * (it.qty || 0))}</span>
          </div>
        ))}
      </div>
    </div>
  );

  /* ───────────────────── Render ───────────────────── */
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Corte de caja</h1>

      {/* SIN TURNO: Inicio de día */}
      {!current && (
        <>
          {/*<div className="rounded-2xl bg-white p-4 shadow">
            <div className="text-sm text-gray-600">Inicio de día (calculado a partir del conteo):</div>
            <div className="text-xl font-semibold">{fmt(startTotal)}</div>
            <div className="text-xs text-gray-500 mt-1">* Ya no es necesario escribirlo manualmente.</div>
          </div>*/}

          <div className="rounded-2xl bg-white p-4 shadow">
            <h3 className="mb-3 text-lg font-semibold">Conteo de caja - Inicio</h3>
            <div className="grid gap-4 md:grid-cols-2">
              {renderCol("Billetes", startBills, setStartBills)}
              {renderCol("Monedas", startCoins, setStartCoins)}
            </div>
            <div className="mt-3 text-right text-base font-bold">Total contado: {fmt(startTotal)}</div>
            <div className="mt-4">
              <button
                onClick={startShift}
                className="rounded-2xl bg-black px-4 py-2 font-semibold text-white hover:opacity-90"
              >
                Iniciar turno
              </button>
            </div>
          </div>
        </>
      )}

      {/* TURNO ABIERTO */}
      {current && current.status === "open" && (
        <>
          {/*<div className="rounded-2xl bg-white p-4 shadow">
            <div className="text-sm text-gray-600">Totales acumulados del turno</div>
            <div className="mt-1 text-xl font-semibold">TOTAL VENTA: {fmt(summary?.gross || 0)}</div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3 text-sm">
              <div>Por método:</div>
              <div>
                Efectivo: <b>{fmt(summary?.byMethod.efectivo || 0)}</b>
              </div>
              <div>
                Tarjeta: <b>{fmt(summary?.byMethod.tarjeta || 0)}</b>
              </div>
              <div>
                Transferencia: <b>{fmt(summary?.byMethod.transferencia || 0)}</b>
              </div>
            </div>
          </div>*/}

          <div className="rounded-2xl bg-white p-4 shadow">
            <h3 className="mb-3 text-lg font-semibold">Corte de turno (calculado a partir del conteo)</h3>

            <div className="grid gap-4 md:grid-cols-2">
              {renderCol("Billetes", closeBills, setCloseBills)}
              {renderCol("Monedas", closeCoins, setCloseCoins)}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium">Pagos con tarjeta (declarado)</label>
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full rounded border p-2"
                  value={declaredCard}
                  onChange={(e) => setDeclaredCard(Number(e.target.value || 0))}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Transferencias (declarado)</label>
                <input
                  type="number"
                  min={0}
                  className="mt-1 w-full rounded border p-2"
                  value={declaredTransfer}
                  onChange={(e) => setDeclaredTransfer(Number(e.target.value || 0))}
                />
              </div>
            </div>

            <div className="mt-3 text-right font-semibold">Efectivo contado: {fmt(closingCash)}</div>

            {/* GASTOS */}
            <div className="rounded-2xl bg-white p-4 shadow mt-6">
              <h3 className="mb-3 text-lg font-semibold">Gastos de caja</h3>

              {gastos.length === 0 && <div className="text-sm text-gray-500 mb-2">No hay gastos registrados.</div>}

              {gastos.map((g, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 mb-2 items-center">
                  <input
                    type="text"
                    placeholder="Concepto"
                    value={g.concepto}
                    onChange={(e) => updateGasto(i, { concepto: e.target.value })}
                    className="col-span-7 rounded border p-2"
                  />
                  <input
                    type="number"
                    min={0}
                    value={g.monto}
                    onChange={(e) => updateGasto(i, { monto: Number(e.target.value) })}
                    className="col-span-3 rounded border p-2 text-right"
                  />
                  <button
                    type="button"
                    onClick={() => removeGasto(i)}
                    className="col-span-2 text-red-600 hover:text-red-800"
                  >
                    Quitar
                  </button>
                </div>
              ))}

              <div className="flex justify-between items-center mt-2">
                <button type="button" onClick={addGasto} className="rounded bg-gray-200 px-3 py-1 hover:bg-gray-300">
                  + Agregar gasto
                </button>
                <div className="font-semibold">Total gastos: {fmt(totalGastos)}</div>
              </div>
            </div>

            {/* GASTOS EXTERNOS (no afectan corte) */}
            <div className="rounded-2xl bg-white p-4 shadow">
              <h3 className="mb-3 text-lg font-semibold">Gastos externos</h3>

              <div className="mb-3 flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-sm font-medium">Día</label>
                  <input
                    type="date"
                    value={extDate}
                    onChange={(e) => {
                      setExtDate(e.target.value);
                      setExtNuevo((x) => ({ ...x, date: e.target.value }));
                    }}
                    className="mt-1 rounded border p-2"
                  />
                </div>

                <div className="grow">
                  <label className="text-sm font-medium">Concepto</label>
                  <input
                    type="text"
                    value={extNuevo.concepto}
                    onChange={(e) => setExtNuevo((x) => ({ ...x, concepto: e.target.value }))}
                    className="mt-1 w-full rounded border p-2"
                    placeholder="Ej. Luz, proveedor, etc."
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Monto</label>
                  <input
                    type="number"
                    min={0}
                    value={extNuevo.monto}
                    onChange={(e) => setExtNuevo((x) => ({ ...x, monto: Number(e.target.value) }))}
                    className="mt-1 w-40 rounded border p-2 text-right"
                  />
                </div>

                <button type="button" onClick={addExternal} className="rounded bg-gray-900 px-4 py-2 font-semibold text-white">
                  Agregar
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-600">
                      <th className="py-2">Fecha</th>
                      <th className="py-2">Concepto</th>
                      <th className="py-2 text-right">Monto</th>
                      <th className="py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {extList.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-2">
                          Sin gastos para el día.
                        </td>
                      </tr>
                    )}
                    {extList.map((g) => (
                      <tr key={g._id} className="border-t">
                        <td className="py-2">{(g.date || extDate).slice(0, 10)}</td>
                        <td className="py-2">{g.concepto}</td>
                        <td className="py-2 text-right">{fmt(Number(g.monto) || 0)}</td>
                        <td className="py-2 text-right">
                          <button onClick={() => removeExternal(g._id)} className="text-red-600 hover:text-red-800">
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {extList.length > 0 && (
                    <tfoot>
                      <tr className="border-t font-semibold">
                        <td colSpan={2} className="py-2 text-right">
                          Total del día:
                        </td>
                        <td className="py-2 text-right">
                          {fmt(extList.reduce((a, x) => a + (Number(x.monto) || 0), 0))}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              <div className="mt-2 text-xs text-gray-500">
                * Los gastos externos no se descuentan del corte. Servirán para reportes/exportación.
              </div>
            </div>

            {/*<div className="mt-4 rounded-lg border bg-gray-50 p-3 text-sm">
              <div className="grid gap-1 sm:grid-cols-2">
                <div>
                  Inicio de caja: <b>{fmt(opening)}</b>
                </div>
                <div>
                  Total venta: <b>{fmt(gross)}</b>
                </div>
                <div>
                  Gastos de caja: <b>-{fmt(totalGastos)}</b>
                </div>
                <div>
                  Esperado = Inicio + Venta - Gastos de caja: <b>{fmt(expected)}</b>
                </div>
                <div>
                  Contado = Efectivo + Tarjeta + Transf.: <b>{fmt(counted)}</b>
                </div>
              </div>
              <div className={`mt-2 ${diff === 0 ? "text-green-700" : "text-red-700"} font-bold`}>
                Diferencia: {fmt(diff)}
              </div>
            </div>*/}

            <div className="mt-4 flex gap-2">
              <button onClick={closeShift} className="rounded-2xl bg-black px-4 py-2 font-semibold text-white hover:opacity-90">
                Cerrar turno
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow">
            <div className="text-sm text-gray-600">Turno abierto el</div>
            <div className="font-semibold">{new Date(current.openedAt).toLocaleString()}</div>
            <div className="mt-1 text-sm">
              Inicio registrado: <b>{fmt(current.openingFloat || 0)}</b>
            </div>
          </div>
        </>
      )}

      {/* TURNO CERRADO */}
      {current && current.status === "closed" && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white p-4 shadow">
            <div className="text-lg font-semibold">Turno cerrado</div>
            <div>Apertura: {new Date(current.openedAt).toLocaleString()}</div>
            <div>Cierre: {current.closedAt ? new Date(current.closedAt).toLocaleString() : "-"}</div>
            {/*<div className="mt-2">
              Total ventas: <b>{fmt(current.totals?.gross || 0)}</b>
            </div>
            <div className="text-sm">
              Efectivo: {fmt(current.totals?.byMethod.efectivo || 0)} · Tarjeta:{" "}
              {fmt(current.totals?.byMethod.tarjeta || 0)} · Transferencia:{" "}
              {fmt(current.totals?.byMethod.transferencia || 0)}
            </div>*/}
          </div>

          <button onClick={printTicket} className="rounded-2xl bg-gray-900 px-4 py-2 font-semibold text-white">
            Imprimir corte
          </button>
        </div>
      )}

      {/* HISTORIAL POR RANGO */}
      <div className="rounded-2xl bg-white p-4 shadow">
        <div className="mb-3 flex items-end gap-3">
          <div>
            <div className="text-sm font-medium">Historial por rango</div>
            <div className="text-xs text-gray-500">Domingo a Viernes (o el rango que elijas)</div>
          </div>
        </div>

        {!showHistorial ? (
          <div className="space-y-3">
            <input
              type="password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              placeholder="Contraseña"
              className="rounded border p-2 w-64"
            />
            <button onClick={handlePwdCheck} className="ml-2 rounded bg-black text-white px-4 py-2">
              Acceder
            </button>
          </div>
        ) : (
          <>
            <div className="ml-auto mb-3 flex items-center gap-2">
              <label className="text-sm">De:</label>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded border p-2" />
              <label className="text-sm">a:</label>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded border p-2" />
              <button onClick={loadDaily} className="rounded bg-black px-3 py-2 text-white">
                Consultar
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-600">
                    <th className="py-2">Día</th>
                    <th className="py-2 text-right">Efectivo</th>
                    <th className="py-2 text-right">Tarjeta</th>
                    <th className="py-2 text-right">Transferencia</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingDaily && (
                    <tr>
                      <td colSpan={5} className="py-3">
                        Cargando…
                      </td>
                    </tr>
                  )}
                  {!loadingDaily && daily.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-3">
                        Sin datos para el rango.
                      </td>
                    </tr>
                  )}
                  {daily.map((row) => (
                    <tr key={row.day} className="border-t">
                      <td className="py-2">{dayLabel(row.day)}</td>
                      <td className="py-2 text-right">{fmt(row.efectivo)}</td>
                      <td className="py-2 text-right">{fmt(row.tarjeta)}</td>
                      <td className="py-2 text-right">{fmt(row.transferencia)}</td>
                      <td className="py-2 text-right font-semibold">
                        {fmt(row.total)}
                        <button
                          title="Reimprimir ticket de este día"
                          onClick={() => reprintForDay(row.day)}
                          className="ml-2 inline-flex items-center rounded border px-2 py-0.5 text-xs hover:bg-gray-100"
                        >
                          Imprimir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>

                {daily.length > 0 && (
                  <tfoot>
                    <tr className="border-t font-semibold">
                      <td className="py-2 text-right">Total rango:</td>
                      <td className="py-2 text-right">{fmt(daily.reduce((a, x) => a + (x.efectivo || 0), 0))}</td>
                      <td className="py-2 text-right">{fmt(daily.reduce((a, x) => a + (x.tarjeta || 0), 0))}</td>
                      <td className="py-2 text-right">
                        {fmt(daily.reduce((a, x) => a + (x.transferencia || 0), 0))}
                      </td>
                      <td className="py-2 text-right">{fmt(daily.reduce((a, x) => a + (x.total || 0), 0))}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
