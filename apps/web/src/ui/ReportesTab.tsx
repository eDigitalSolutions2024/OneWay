// apps/web/src/ui/ReportesTab.tsx
import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx/xlsx.mjs";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const PASS = "1213"; // Solo como API key para el backend

console.log("API:", import.meta.env.VITE_API_URL);
console.log("KEY:", import.meta.env.VITE_POS_API_KEY);

/* ---------------------------- Types ---------------------------- */
type Row = {
  productId: string;
  name: string;
  soldQty: number;
  revenue?: number;
  currentStock: number;
  lastSaleAt?: string | null;
};

type Expense = {
  id: string;
  date: string; // ISO
  concepto: string;
  monto: number;
  source: "CAJA" | "EXTERNO";
  meta?: Record<string, any>;
};

/* ============================ Component ============================ */
export default function ReportesTab() {
  /* ---------- Estado común de fechas/busca ---------- */
  const [from, setFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState<string>(() => new Date().toISOString().slice(0, 10));

  /* ======================= REPORTE: VENTAS ======================= */
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  // filtros por encabezado (solo ID, producto y fecha)
  const [headerFilters, setHeaderFilters] = useState({
    productId: "",
    name: "",
    lastSaleAt: "",
  });

  // ordenamiento (clic en encabezados)
  const [sortConfig, setSortConfig] = useState<{
    key: "soldQty" | "currentStock" | "lastSaleAt" | null;
    direction: "asc" | "desc";
  }>({
    key: null,
    direction: "desc",
  });

  function handleSort(key: "soldQty" | "currentStock" | "lastSaleAt") {
    setSortConfig((prev) => {
      if (prev.key === key) {
        // si vuelves a hacer clic, invierte el orden
        return {
          key,
          direction: prev.direction === "asc" ? "desc" : "asc",
        };
      }
      // primer clic: de mayor a menor
      return { key, direction: "desc" };
    });
  }

  function sortLabel(
    base: string,
    key: "soldQty" | "currentStock" | "lastSaleAt"
  ) {
    return (
      <span className="inline-flex items-center gap-1">
        {base}
        {sortConfig.key !== key && (
          <span className="opacity-40 text-[10px]">⇅</span>
        )}
        {sortConfig.key === key && (
          <span className="text-[10px]">
            {sortConfig.direction === "asc" ? "▲" : "▼"}
          </span>
        )}
      </span>
    );
  }

  async function fetchReport() {
    setLoading(true);
    setError(null);
    try {
      const url = `${API}/reports/products?from=${from}&to=${to}`;
      const res = await fetch(url, { headers: { "x-api-key": PASS } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: Row[] = await res.json();
      setRows(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
      setError("No se pudo cargar el reporte.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  /* ======================= REPORTE: GASTOS ======================= */
  const [gxLoading, setGxLoading] = useState(false);
  const [gxError, setGxError] = useState<string | null>(null);
  const [gx, setGx] = useState<Expense[]>([]);
  const [gxQ, setGxQ] = useState("");
  const [gxOpen, setGxOpen] = useState(true);

  async function fetchExpenses() {
    setGxLoading(true);
    setGxError(null);
    try {
      const unified = `${API}/reports/expenses?from=${from}&to=${to}`;
      let ok = false;
      try {
        const res = await fetch(unified, { headers: { "x-api-key": PASS } });
        if (res.ok) {
          const data = await res.json();
          const cashArr: any[] = Array.isArray(data?.cash) ? data.cash : [];
          const extArr: any[] = Array.isArray(data?.external)
            ? data.external
            : [];
          const mapped: Expense[] = [
            ...cashArr.map((e) => ({
              id: String(
                e._id || e.id || `${e.date}-${e.concepto}-${e.monto}-CAJA`
              ),
              date: e.date || e.createdAt || e.updatedAt || "",
              concepto: e.concepto || e.reason || "Gasto de caja",
              monto: Number(e.monto || e.amount || 0),
              source: "CAJA" as const,
              meta: e,
            })),
            ...extArr.map((e) => ({
              id: String(
                e._id || e.id || `${e.date}-${e.concepto}-${e.monto}-EXTERNO`
              ),
              date: e.date || e.createdAt || e.updatedAt || "",
              concepto: e.concepto || e.reason || "Gasto externo",
              monto: Number(e.monto || e.amount || 0),
              source: "EXTERNO" as const,
              meta: e,
            })),
          ];
          mapped.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
          setGx(mapped);
          ok = true;
        }
      } catch {
        /* paso a fallback */
      }

      if (!ok) {
        const cashURL = `${API}/reports/cash-expenses?from=${from}&to=${to}`;
        const extURL = `${API}/reports/external-expenses?from=${from}&to=${to}`;

        const [rc, re] = await Promise.allSettled([
          fetch(cashURL, { headers: { "x-api-key": PASS } }),
          fetch(extURL, { headers: { "x-api-key": PASS } }),
        ]);

        const cashJson =
          rc.status === "fulfilled" && rc.value.ok ? await rc.value.json() : [];
        const extJson =
          re.status === "fulfilled" && re.value.ok ? await re.value.json() : [];

        const mapped: Expense[] = [
          ...((Array.isArray(cashJson) ? cashJson : []) as any[]).map((e) => ({
            id: String(
              e._id || e.id || `${e.date}-${e.concepto}-${e.monto}-CAJA`
            ),
            date: e.date || e.createdAt || e.updatedAt || "",
            concepto: e.concepto || e.reason || "Gasto de caja",
            monto: Number(e.monto || e.amount || 0),
            source: "CAJA" as const,
            meta: e,
          })),
          ...((Array.isArray(extJson) ? extJson : []) as any[]).map((e) => ({
            id: String(
              e._id || e.id || `${e.date}-${e.concepto}-${e.monto}-EXTERNO`
            ),
            date: e.date || e.createdAt || e.updatedAt || "",
            concepto: e.concepto || e.reason || "Gasto externo",
            monto: Number(e.monto || e.amount || 0),
            source: "EXTERNO" as const,
            meta: e,
          })),
        ];
        mapped.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
        setGx(mapped);
      }
    } catch (e) {
      console.error(e);
      setGx([]);
      setGxError("No se pudo cargar el reporte de gastos.");
    } finally {
      setGxLoading(false);
    }
  }

  // carga inicial
  useEffect(() => {
    fetchReport();
    fetchExpenses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ======================= MEMOS ======================= */
  const filtered = useMemo(() => {
    let result = [...rows];

    // filtro general (buscador de arriba)
    const t = q.trim().toLowerCase();
    if (t) {
      result = result.filter(
        (r) =>
          r.name.toLowerCase().includes(t) ||
          String(r.productId).toLowerCase().includes(t)
      );
    }

    // filtros por encabezado
    const hf = headerFilters;

    if (hf.productId.trim()) {
      const id = hf.productId.trim().toLowerCase();
      result = result.filter((r) =>
        String(r.productId).toLowerCase().includes(id)
      );
    }

    if (hf.name.trim()) {
      const name = hf.name.trim().toLowerCase();
      result = result.filter((r) => r.name.toLowerCase().includes(name));
    }

    if (hf.lastSaleAt.trim()) {
      const txt = hf.lastSaleAt.trim().toLowerCase();
      result = result.filter((r) =>
        (r.lastSaleAt
          ? new Date(r.lastSaleAt).toLocaleString().toLowerCase()
          : "-"
        ).includes(txt)
      );
    }

    // ORDENAMIENTO
    if (sortConfig.key) {
      const { key, direction } = sortConfig;
      const factor = direction === "asc" ? 1 : -1;

      result = [...result].sort((a, b) => {
        let av: number = 0;
        let bv: number = 0;

        if (key === "soldQty") {
          av = Number(a.soldQty) || 0;
          bv = Number(b.soldQty) || 0;
        } else if (key === "currentStock") {
          av = Number(a.currentStock) || 0;
          bv = Number(b.currentStock) || 0;
        } else if (key === "lastSaleAt") {
          av = a.lastSaleAt ? new Date(a.lastSaleAt).getTime() : 0;
          bv = b.lastSaleAt ? new Date(b.lastSaleAt).getTime() : 0;
        }

        if (av < bv) return -1 * factor;
        if (av > bv) return 1 * factor;
        return 0;
      });
    }

    return result;
  }, [rows, q, headerFilters, sortConfig]);

  const totalUnidades = useMemo(
    () => filtered.reduce((a, r) => a + (Number(r.soldQty) || 0), 0),
    [filtered]
  );

  const gxFiltered = useMemo(() => {
    const t = gxQ.trim().toLowerCase();
    if (!t) return gx;
    return gx.filter(
      (g) =>
        g.concepto.toLowerCase().includes(t) ||
        g.source.toLowerCase().includes(t)
    );
  }, [gxQ, gx]);

  const totalCaja = useMemo(
    () =>
      gxFiltered
        .filter((g) => g.source === "CAJA")
        .reduce((a, g) => a + (g.monto || 0), 0),
    [gxFiltered]
  );
  const totalExterno = useMemo(
    () =>
      gxFiltered
        .filter((g) => g.source === "EXTERNO")
        .reduce((a, g) => a + (g.monto || 0), 0),
    [gxFiltered]
  );
  const totalGastos = useMemo(
    () => totalCaja + totalExterno,
    [totalCaja, totalExterno]
  );

  /* ======================= EXPORTS ======================= */
  function exportarExcelVentas() {
    const data = filtered.map((r) => ({
      ID: r.productId,
      Producto: r.name,
      "Vendidos (unidades)": r.soldQty,
      "Stock actual": r.currentStock,
      "Última venta": r.lastSaleAt
        ? new Date(r.lastSaleAt).toLocaleString()
        : "",
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ventas");
    XLSX.writeFile(wb, `reporte_ventas_${from}_a_${to}.xlsx`);
  }

  function exportarExcelGastos() {
    const data = gxFiltered.map((g) => ({
      Fecha: g.date ? new Date(g.date).toLocaleString() : "",
      Concepto: g.concepto,
      "Monto ($)": g.monto,
      Origen: g.source,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Gastos");
    XLSX.writeFile(wb, `reporte_gastos_${from}_a_${to}.xlsx`);
  }

  /* ============================ UI ============================ */
  return (
    <section className="card p-4">
      {/* Header */}
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Reporte de productos vendidos</h2>
      </div>

      {/* Filtros comunes (fechas + acciones) */}
      <div className="mb-4 grid gap-2 sm:grid-cols-2 md:grid-cols-4">
        <div className="flex items-center gap-2">
          <label className="text-sm">De:</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full rounded border p-2"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm">A:</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full rounded border p-2"
          />
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => {
              fetchReport();
              fetchExpenses();
            }}
            className="rounded-xl bg-black px-3 py-2 text-white"
            disabled={loading || gxLoading}
          >
            {loading || gxLoading ? "Cargando..." : "Actualizar"}
          </button>

          {/* Toggle gastos */}
          <button
            onClick={() => setGxOpen((s) => !s)}
            className="rounded-xl border px-3 py-2"
          >
            {gxOpen ? "Ocultar gastos" : "Mostrar gastos"}
          </button>
        </div>
      </div>

      {/* ---- Reporte ventas ---- */}
      <div className="mb-6">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-gray-600">
            <span className="mr-4">
              Registros: <b>{filtered.length}</b>
            </span>
            <span className="mr-4">
              Unidades vendidas: <b>{totalUnidades}</b>
            </span>
          </div>
          <div className="flex gap-2">
            <input
              placeholder="Buscar producto…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full rounded border p-2 sm:w-64"
            />
            <button
              onClick={exportarExcelVentas}
              className="rounded-xl border px-3 py-2"
              disabled={!filtered.length}
            >
              Exportar a Excel
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-2 rounded bg-red-50 p-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full border text-sm">
            <thead className="bg-gray-50">
              <tr className="[&>th]:p-2 [&>th]:text-left [&>th]:font-medium">
                <th>ID</th>
                <th>Producto</th>
                <th
                  className="cursor-pointer select-none"
                  onClick={() => handleSort("soldQty")}
                >
                  {sortLabel("Vendidos", "soldQty")}
                </th>
                <th
                  className="cursor-pointer select-none"
                  onClick={() => handleSort("currentStock")}
                >
                  {sortLabel("Stock actual", "currentStock")}
                </th>
                <th
                  className="cursor-pointer select-none"
                  onClick={() => handleSort("lastSaleAt")}
                >
                  {sortLabel("Última venta", "lastSaleAt")}
                </th>
              </tr>
              {/* fila de filtros */}
              <tr className="[&>th]:p-1 [&>th]:text-left">
                <th>
                  <input
                    className="w-full rounded border px-1 py-0.5 text-xs"
                    placeholder="Filtrar ID"
                    value={headerFilters.productId}
                    onChange={(e) =>
                      setHeaderFilters((prev) => ({
                        ...prev,
                        productId: e.target.value,
                      }))
                    }
                  />
                </th>
                <th>
                  <input
                    className="w-full rounded border px-1 py-0.5 text-xs"
                    placeholder="Filtrar producto"
                    value={headerFilters.name}
                    onChange={(e) =>
                      setHeaderFilters((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                  />
                </th>
                <th />{/* Vendidos: solo orden */}
                <th />{/* Stock actual: solo orden */}
                <th>
                  <input
                    className="w-full rounded border px-1 py-0.5 text-xs"
                    placeholder="Fecha/hora"
                    value={headerFilters.lastSaleAt}
                    onChange={(e) =>
                      setHeaderFilters((prev) => ({
                        ...prev,
                        lastSaleAt: e.target.value,
                      }))
                    }
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.productId} className="border-t [&>td]:p-2">
                  <td className="opacity-70">{r.productId}</td>
                  <td className="font-medium">{r.name}</td>
                  <td>{r.soldQty}</td>
                  <td>{r.currentStock}</td>
                  <td>
                    {r.lastSaleAt
                      ? new Date(r.lastSaleAt).toLocaleString()
                      : "-"}
                  </td>
                </tr>
              ))}
              {!loading && !filtered.length && (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-gray-500">
                    Sin datos
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---- Reporte gastos ---- */}
      {gxOpen && (
        <div className="rounded-2xl bg-white p-4 shadow">
          <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="text-base font-semibold">
                Gastos (Caja & Externos)
              </div>
              <div className="text-xs text-gray-500">
                Rango: {from} a {to}
              </div>
            </div>
            <div className="flex gap-2">
              <input
                placeholder="Buscar (concepto u origen)…"
                value={gxQ}
                onChange={(e) => setGxQ(e.target.value)}
                className="w-full rounded border p-2 sm:w-64"
              />
              <button
                onClick={exportarExcelGastos}
                className="rounded-xl border px-3 py-2"
                disabled={!gxFiltered.length}
              >
                Exportar a Excel
              </button>
            </div>
          </div>

          <div className="mb-3 text-sm text-gray-600">
            <span className="mr-4">
              Registros: <b>{gxFiltered.length}</b>
            </span>
            <span className="mr-4">
              Caja: <b>${totalCaja.toFixed(2)}</b>
            </span>
            <span className="mr-4">
              Externos: <b>${totalExterno.toFixed(2)}</b>
            </span>
            <span>
              Total gastos: <b>${totalGastos.toFixed(2)}</b>
            </span>
          </div>

          {gxError && (
            <div className="mb-2 rounded bg-red-50 p-2 text-sm text-red-700">
              {gxError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full border text-sm">
              <thead className="bg-gray-50">
                <tr className="[&>th]:p-2 [&>th]:text-left [&>th]:font-medium">
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th>Origen</th>
                  <th className="text-right">Monto $</th>
                </tr>
              </thead>
              <tbody>
                {gxFiltered.map((g) => (
                  <tr key={g.id} className="border-t [&>td]:p-2">
                    <td className="whitespace-nowrap">
                      {g.date ? new Date(g.date).toLocaleString() : "-"}
                    </td>
                    <td className="font-medium">{g.concepto}</td>
                    <td>
                      <span
                        className={
                          g.source === "CAJA"
                            ? "rounded bg-emerald-50 px-2 py-0.5 text-emerald-700"
                            : "rounded bg-indigo-50 px-2 py-0.5 text-indigo-700"
                        }
                      >
                        {g.source}
                      </span>
                    </td>
                    <td className="text-right">
                      ${Number(g.monto || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
                {!gxLoading && !gxFiltered.length && (
                  <tr>
                    <td colSpan={4} className="p-4 text-center text-gray-500">
                      Sin datos
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
