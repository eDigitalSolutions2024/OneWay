import React, { useEffect, useMemo, useState } from "react";

const API_BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:4000";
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

type PinMode = "edit" | "delete";

function PinModal({
  title,
  onClose,
  onConfirm,
}: {
  title: string;
  onClose: () => void;
  onConfirm: (pin: string) => void;
}) {
  const [pin, setPin] = useState("");

  function confirm() {
    if (!pin) return alert("Ingresa el PIN de administrador");
    onConfirm(pin);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button className="btn-ghost" onClick={onClose}>
            Cerrar
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-gray-600">PIN de administrador</label>
            <input
              type="password"
              className="mt-1 w-full rounded border p-2"
              placeholder="****"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={confirm}>
            Continuar
          </button>
        </div>
      </div>
    </div>
  );
}

export default function InventorySuppliesTab({
  onChanged,
}: {
  onChanged?: () => void;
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

  // ✅ PIN gating
  const [pinTarget, setPinTarget] = useState<Supply | null>(null);
  const [pinMode, setPinMode] = useState<PinMode>("edit");
  const [pinValue, setPinValue] = useState<string>("");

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

  function closePin() {
    setPinTarget(null);
    setPinValue("");
  }

  function requestPin(mode: PinMode, s: Supply) {
    setPinMode(mode);
    setPinTarget(s);
    setPinValue(""); // se llena al confirmar
  }

  function beginEditWithPin(s: Supply, pin: string) {
    setPinValue(pin);
    setEdit(s);
    setForm({
      name: s.name,
      unit: s.unit,
      stockQty: String(s.stockQty ?? 0),
      minStockQty: String(s.minStockQty ?? 0),
      avgCost: String(s.avgCost ?? 0),
    });
  }

  async function submit() {
    const nm = form.name.trim();
    if (!nm) return alert("Nombre requerido");

    const isEdit = !!edit;

    const payload: any = {
      name: nm,
      unit: form.unit || "g",
      stockQty: Number(form.stockQty || 0),
      minStockQty: Number(form.minStockQty || 0),
      avgCost: Number(form.avgCost || 0),
      active: true,
    };

    // ✅ si es edición, requiere PIN
    if (isEdit) {
      if (!pinValue) return alert("Falta PIN de administrador (vuelve a editar)");
      payload.pin = pinValue;
    }

    try {
      const url = isEdit ? `${INSUMOS_URL}/${edit!._id}` : INSUMOS_URL;
      const method = isEdit ? "PUT" : "POST";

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

      await fetchSupplies();
      onChanged?.();
      resetForm();
      setPinValue(""); // ✅ limpiar pin después de guardar
    } catch (e) {
      console.error(e);
      alert("Error guardando insumo");
    }
  }

  async function removeWithPin(id: string, name: string, pin: string) {
    try {
      const r = await fetch(`${INSUMOS_URL}/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });

      const data = await r.json().catch(() => null);

      if (!r.ok) {
        console.error("DELETE insumo error:", data);
        alert(data?.error || "No se pudo eliminar el insumo");
        return;
      }

      await fetchSupplies();
      onChanged?.();

      // si estabas editando ese insumo, resetea
      if (edit?._id === id) {
        resetForm();
        setPinValue("");
      }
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
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            resetForm();
            setPinValue("");
          }}
        >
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

        {edit && (
          <div className="mb-2 text-xs text-gray-500">
            * Esta edición requiere PIN. (Se pidió al presionar “Editar”.)
          </div>
        )}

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

          {/*<div className="md:col-span-2">
            <label className="text-xs text-gray-600">Costo prom.</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              step="0.01"
              value={form.avgCost}
              onChange={(e) => setForm((v) => ({ ...v, avgCost: e.target.value }))}
            />
          </div>*/}

          <div className="md:col-span-12 flex gap-2">
            <button type="button" className="btn btn-primary" onClick={submit}>
              {edit ? "Guardar cambios" : "Guardar insumo"}
            </button>

            {edit && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  resetForm();
                  setPinValue("");
                }}
              >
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
              {/*<th className="py-2 text-right">Costo</th>*/}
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
                {/*<td className="py-2 text-right">${Number(s.avgCost || 0).toFixed(2)}</td>*/}
                <td className="py-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="rounded border px-2 py-1"
                      onClick={() => requestPin("edit", s)}
                    >
                      Editar
                    </button>

                    <button
                      className="rounded border px-2 py-1 text-red-600"
                      onClick={() => {
                        if (!confirm(`¿Eliminar "${s.name}"?`)) return;
                        requestPin("delete", s);
                      }}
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

      {/* ✅ Modal PIN */}
      {pinTarget && (
        <PinModal
          title={
            pinMode === "edit"
              ? `PIN de administrador — Editar: ${pinTarget.name}`
              : `PIN de administrador — Eliminar: ${pinTarget.name}`
          }
          onClose={closePin}
          onConfirm={(pin) => {
            const t = pinTarget;
            const mode = pinMode;
            closePin();

            if (!t) return;

            if (mode === "edit") {
              // abre edición solo si pin ok (backend lo validará al guardar)
              beginEditWithPin(t, pin);
            } else {
              // eliminar con pin
              removeWithPin(t._id, t.name, pin);
            }
          }}
        />
      )}
    </div>
  );
}
