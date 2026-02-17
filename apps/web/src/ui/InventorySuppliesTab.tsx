import React, { useEffect, useMemo, useState } from "react";

const API_BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:4000";
// Si tu backend está montado en /inventory, usa esto:
// const INSUMOS_URL = `${API_BASE}/inventory/insumos`;
const INSUMOS_URL = `${API_BASE}/inventory/insumos`;

type Supply = {
  _id: string;
  name: string;
  unit: string;
  stockQty: number;
  minStockQty: number;
  avgCost?: number;
  category?: string;
  active?: boolean;
};

function supplyReorder(s: Supply) {
  return (s.stockQty ?? 0) <= (s.minStockQty ?? 0);
}

export default function InventorySuppliesTab({
  onChanged,
}: {
  onChanged?: () => void; // ✅ para avisarle al InventoryPage que refresque
}) {
  const [loading, setLoading] = useState(false);
  const [supplies, setSupplies] = useState<Supply[]>([]);

  // filtros
  const [q, setQ] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);

  // form
  const [edit, setEdit] = useState<Supply | null>(null);
  const [form, setForm] = useState({
    name: "",
    unit: "g",
    stockQty: "0",
    minStockQty: "0",
    avgCost: "0",
  });

  async function fetchSupplies() {
    setLoading(true);
    try {
      const r = await fetch(INSUMOS_URL);
      const data = await r.json().catch(() => null);

      if (!r.ok) {
        console.error("GET insumos error:", data);
        alert(data?.error || "No se pudieron cargar los insumos");
        return;
      }

      if (!Array.isArray(data)) {
        console.error("GET insumos devolvió algo raro:", data);
        alert("El servidor no devolvió una lista de insumos");
        return;
      }

      setSupplies(data.filter((x: any) => x?.active !== false));
    } catch (e) {
      console.error(e);
      alert("Error cargando insumos");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSupplies();
  }, []);

  function resetForm() {
    setEdit(null);
    setForm({ name: "", unit: "g", stockQty: "0", minStockQty: "0", avgCost: "0" });
  }

  async function submit() {
    const nm = form.name.trim();
    if (!nm) return alert("Nombre requerido");

    const payload = {
      name: nm,
      unit: form.unit || "g",
      stockQty: Number(form.stockQty || 0),
      minStockQty: Number(form.minStockQty || 0),
      avgCost: Number(form.avgCost || 0),
      active: true,
    };

    try {
      const url = edit ? `${INSUMOS_URL}/${edit._id}` : INSUMOS_URL;
      const method = edit ? "PUT" : "POST";

      const r = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await r.json().catch(() => null);

      if (!r.ok) {
        console.error(`${method} insumo error:`, data);
        alert(data?.error || "No se pudo guardar el insumo");
        return;
      }

      // ✅ refrescar desde DB
      await fetchSupplies();

      // ✅ avisar al InventoryPage para que refresque su lista (para el modal receta)
      onChanged?.();

      resetForm();
    } catch (e) {
      console.error(e);
      alert("Error guardando insumo");
    }
  }

  async function remove(id: string, name: string) {
    if (!confirm(`¿Eliminar "${name}"?`)) return;

    try {
      const r = await fetch(`${INSUMOS_URL}/${id}`, { method: "DELETE" });
      const data = await r.json().catch(() => null);

      if (!r.ok) {
        console.error("DELETE insumo error:", data);
        alert(data?.error || "No se pudo eliminar el insumo");
        return;
      }

      await fetchSupplies();
      onChanged?.();
    } catch (e) {
      console.error(e);
      alert("Error eliminando insumo");
    }
  }

  const filtered = useMemo(() => {
    let arr = [...supplies];
    const qn = q.trim().toLowerCase();
    if (qn) arr = arr.filter((s) => String(s.name || "").toLowerCase().includes(qn));
    if (onlyLow) arr = arr.filter(supplyReorder);
    arr.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    return arr;
  }, [supplies, q, onlyLow]);

  return (
    <div className="rounded-2xl border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Insumos</h3>
        <button type="button" className="btn btn-primary" onClick={resetForm}>
          + Nuevo insumo
        </button>
      </div>

      {/* Filtros */}
      <div className="mb-4 grid gap-2 md:grid-cols-12">
        <div className="md:col-span-6">
          <input
            className="w-full rounded-lg border p-2"
            placeholder="Buscar insumo…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="md:col-span-6 flex items-center gap-4">
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />
            Solo bajo stock
          </label>
          {loading && <span className="text-xs text-gray-500">Cargando…</span>}
        </div>
      </div>

      {/* Form */}
      <div className="mb-5 rounded-xl border p-3">
        <div className="mb-2 text-sm font-semibold">{edit ? `Editar: ${edit.name}` : "Nuevo insumo"}</div>

        <div className="grid gap-2 md:grid-cols-12 items-end">
          <div className="md:col-span-4">
            <label className="text-xs text-gray-600">Nombre</label>
            <input
              className="mt-1 w-full rounded border p-2"
              value={form.name}
              onChange={(e) => setForm((v) => ({ ...v, name: e.target.value }))}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs text-gray-600">Unidad</label>
            <select
              className="mt-1 w-full rounded border p-2"
              value={form.unit}
              onChange={(e) => setForm((v) => ({ ...v, unit: e.target.value }))}
            >
              <option value="g">g</option>
              <option value="ml">ml</option>
              <option value="pz">pz</option>
              <option value="porc">porción</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="text-xs text-gray-600">Stock</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              step="0.01"
              value={form.stockQty}
              onChange={(e) => setForm((v) => ({ ...v, stockQty: e.target.value }))}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs text-gray-600">Mínimo</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              step="0.01"
              value={form.minStockQty}
              onChange={(e) => setForm((v) => ({ ...v, minStockQty: e.target.value }))}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs text-gray-600">Costo prom.</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              step="0.01"
              value={form.avgCost}
              onChange={(e) => setForm((v) => ({ ...v, avgCost: e.target.value }))}
            />
          </div>

          <div className="md:col-span-12 flex gap-2">
            <button type="button" className="btn btn-primary" onClick={submit}>
              {edit ? "Guardar cambios" : "Guardar insumo"}
            </button>

            {edit && (
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Cancelar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-600">
              <th className="py-2">Insumo</th>
              <th className="py-2">Unidad</th>
              <th className="py-2 text-right">Stock</th>
              <th className="py-2 text-right">Mín.</th>
              <th className="py-2 text-right">Costo</th>
              <th className="py-2">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-3 text-gray-500">
                  Sin insumos.
                </td>
              </tr>
            )}

            {filtered.map((s) => (
              <tr key={s._id} className="border-t">
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <div className="font-medium">{s.name}</div>
                    {supplyReorder(s) && (
                      <span className="rounded bg-yellow-100 px-2 py-0.5 text-xs text-yellow-800">
                        Reorden
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2">{s.unit}</td>
                <td className="py-2 text-right">{s.stockQty}</td>
                <td className="py-2 text-right">{s.minStockQty}</td>
                <td className="py-2 text-right">${Number(s.avgCost || 0).toFixed(2)}</td>
                <td className="py-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="rounded border px-2 py-1"
                      onClick={() => {
                        setEdit(s);
                        setForm({
                          name: s.name,
                          unit: s.unit,
                          stockQty: String(s.stockQty ?? 0),
                          minStockQty: String(s.minStockQty ?? 0),
                          avgCost: String(s.avgCost ?? 0),
                        });
                      }}
                    >
                      Editar
                    </button>

                    <button
                      className="rounded border px-2 py-1 text-red-600"
                      onClick={() => remove(s._id, s.name)}
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
