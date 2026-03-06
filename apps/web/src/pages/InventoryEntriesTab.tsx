import React, { useEffect, useMemo, useState } from "react";

const API_BASE = (import.meta as any).env?.VITE_API_URL || "http://localhost:4000";
const INSUMOS_URL = `${API_BASE}/inventory/insumos`;

const ENTRIES_URL = `${API_BASE}/inventory/insumos/entry`;

const ENTRIES_HISTORY_URL = `${API_BASE}/inventory/insumos/entries`;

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

type EntryRow = {
    itemId: string;
    name: string;
    unit: string;
    qty: number;
    unitCost: number;
};

type EntryHistoryRow = {
    _id: string;
    itemId: string;
    name: string;
    unit: string;
    qty: number;
    subtotal: number;
    ref?: string;
    by?: string;
    at: string | Date;
};

export default function InventoryEntriesTab({
    onChanged,
}:{
    onChanged?: () => void;
}) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [supplies, setSupplies] = useState<Supply[]>([]);

    const [itemId, setItemId] = useState<string>("");
    const [qty, setQty] = useState<string>("");
    const [unitCost, setUnitCost] = useState<string>("");

    const [rows, setRows] = useState<EntryRow[]>([]);

    const [historyLoading, setHistoryLoading] = useState(false);
    const [history, setHistory] = useState<EntryHistoryRow[]>([]);

    
    async function fetchEntriesHistory() {
        setHistoryLoading(true);
        try {
            const r = await fetch(`${ENTRIES_HISTORY_URL}?limit=50`);
            const data = await r.json().catch(() => null);

            if (!r.ok) {
            console.error("GET entries history error:", data);
            // no alert para no molestar, pero si quieres sí
            return;
            }
            if (!Array.isArray(data)) {
            console.error("GET entries history devolvió algo raro:", data);
            return;
            }
            setHistory(data);
        } catch (e) {
            console.error(e);
        } finally {
            setHistoryLoading(false);
        }
    }

    async function fetchSupplies() {
        setLoading(true);
        try {
            const r = await fetch(INSUMOS_URL);
            const data = await r.json ().catch(() => null);
            
            if (!r.ok) {
                console.error("GET insumos eror: ", data);
                alert(data?.error || "No se puedieron cargar los insumos perrito nooob");
                return;
            }
            if (!Array.isArray(data)) {
                console.error("GET insumos eror: ", data);
                alert("El servidor no devolvio una lista de insumos");
                return;
            }

            setSupplies((data || []).filter((x: any) => x?.active !== false));
        } catch (e) {
            console.error(e);
            alert("Error cargando insumos perrito mensito bnoparanada :(")
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => { 
        fetchSupplies();
        fetchEntriesHistory();
     }, []);

    const selected = useMemo(
        () => supplies.find((s) => s._id === itemId),
        [supplies, itemId]
    );

    function resetDraft() {
        setItemId("");
        setQty("");
        setUnitCost("");
    }

    function addRow() {
        if (!itemId) return alert("Selecciona un insumo");
        const q = Number(qty);
        const c = Number(unitCost || 1);

        if (!Number.isFinite(q) || q <= 0) return alert("Cantidad invalida");
        if (!Number.isFinite(c) || c <= 0) return alert("Costo unitario invalido");

        const s = supplies.find((x) => x._id === itemId);
        if (!s) return alert("Insumo invalido (recarga la lista");

        setRows((prev) => [
            ...prev,
            {
                itemId: s._id,
                name: s.name,
                unit: s.unit,
                qty: +q.toFixed(4),
                unitCost: +c.toFixed(4),
            },
        ]);

        resetDraft();
    }

    function removeRow(idx: number) {
        setRows((prev) => prev.filter((_, i) => i !== idx));
    }

    const totals = useMemo(() => {
        const totalItems = rows.length;
        const totalQty = rows.reduce((a, r) => a + Number(r.qty || 0), 0);
        const totalCost = rows.reduce((a, r) => a + Number(r.qty || 0) * Number(r.unitCost || 0), 0);
        return {
            totalItems,
            totalQty: +totalQty.toFixed(4),
            totalCost: +totalCost.toFixed(2),
        };
    }, [rows]);

    async function commit() {
        if(rows.length === 0) return alert("Agrega al menos un renglon");

        setSaving(true);
        try{
            const payload = {
                entries: rows.map((r) => ({
                    itemId: r.itemId,
                    qty: Number(r.qty),
                    unitCost: Number(r.unitCost),
                })),
            };

            const r = await fetch(ENTRIES_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const data = await r.json().catch(() => null);

            if (!r.ok) {
                console.error("POST entry error:", data);
                alert(data?.error || "No se pudo registrar la entrada (falta backend)");
                return;
            }

            setRows([]);
            resetDraft();

            await fetchSupplies();
            await fetchEntriesHistory();
            onChanged?.();

            alert("Entrada registrada =)");
        } catch (e) {
            console.error(e);
            alert("Error al registrar la entrada we");
        } finally {
            setSaving(false);
        }
    }

    const previewNextStock = 
    selected && qty && Number(qty) > 0
    ? (Number(selected.stockQty || 0) + Number(qty)).toFixed(4)
    : null;

    return(
            <div className="rounded-2xl border bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Entradas de Insumos</h3>
                    <div className="flex items-center gap-2">
                    {loading && <span className="text-xs text-gray-500">Cargando insumos…</span>}
                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={fetchSupplies}
                        disabled={loading}
                        title="Refrescar lista"
                    >
                        Refrescar
                    </button>
                    </div>
                </div>

                {/* Form draft */}
                <div className="mb-4 rounded-xl border p-3">
                    <div className="mb-2 text-sm font-semibold">Agregar renglón</div>

                    <div className="grid gap-2 md:grid-cols-12 items-end">
                    <div className="md:col-span-6">
                        <label className="text-xs text-gray-600">Insumo</label>
                        <select
                        className="mt-1 w-full rounded border p-2"
                        value={itemId}
                        onChange={(e) => setItemId(e.target.value)}
                        >
                        <option value="">(Selecciona insumo)</option>
                        {supplies.map((s) => (
                            <option key={s._id} value={s._id}>
                            {s.name} {s.unit ? `• ${s.unit}` : ""}{" "}
                            {typeof s.stockQty === "number" ? `• stock: ${s.stockQty}` : ""}
                            </option>
                        ))}
                        </select>
                        {selected && (
                        <div className="mt-1 text-xs text-gray-500">
                            Stock actual: <b>{selected.stockQty}</b> {selected.unit}{" "}
                            {previewNextStock ? (
                            <>
                                → Stock después: <b>{previewNextStock}</b> {selected.unit}
                            </>
                            ) : null}
                        </div>
                        )}
                    </div>

                    <div className="md:col-span-3">
                        <label className="text-xs text-gray-600">Cantidad</label>
                        <input
                        className="mt-1 w-full rounded border p-2"
                        type="number"
                        step="0.01"
                        min="0"
                        value={qty}
                        onChange={(e) => setQty(e.target.value)}
                        placeholder="Ej. 2.5"
                        />
                    </div>

                    {/*<div className="md:col-span-3">
                        <label className="text-xs text-gray-600">Costo unitario</label>
                        <input
                        className="mt-1 w-full rounded border p-2"
                        type="number"
                        step="0.01"
                        min="0"
                        value={unitCost}
                        onChange={(e) => setUnitCost(e.target.value)}
                        placeholder="Ej. 35.00"
                        />
                    </div>*/}

                    <div className="md:col-span-12 flex gap-2">
                        <button type="button" className="btn btn-primary" onClick={addRow}>
                        + Agregar
                        </button>
                        <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                            setRows([]);
                            resetDraft();
                        }}
                        disabled={rows.length === 0 && !itemId && !qty && !unitCost}
                        >
                        Limpiar
                        </button>
                    </div>
                    </div>
                </div>

                {/* Tabla de renglones */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm">
                    <b>{totals.totalItems}</b> renglón(es) • Cantidad total: <b>{totals.totalQty}</b> • Costo total:{" "}
                    <b>${totals.totalCost.toFixed(2)}</b>
                    </div>
                    <button
                    type="button"
                    className="btn btn-primary"
                    onClick={commit}
                    disabled={saving || rows.length === 0}
                    title="Registrar entrada en almacén"
                    >
                    {saving ? "Guardando…" : "Confirmar entrada"}
                    </button>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                    <thead>
                        <tr className="text-left text-gray-600">
                        <th className="py-2">Insumo</th>
                        <th className="py-2">Unidad</th>
                        <th className="py-2 text-right">Cantidad</th>
                        {/*<th className="py-2 text-right">Costo unit.</th>*/}
                        <th className="py-2 text-right">Subtotal</th>
                        <th className="py-2">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 && (
                        <tr>
                            <td colSpan={6} className="py-3 text-gray-500">
                            Aún no agregas renglones.
                            </td>
                        </tr>
                        )}

                        {rows.map((r, i) => {
                        const sub = Number(r.qty) * Number(r.unitCost);
                        return (
                            <tr key={`${r.itemId}-${i}`} className="border-t">
                            <td className="py-2">
                                <div className="font-medium">{r.name}</div>
                            </td>
                            <td className="py-2">{r.unit}</td>
                            <td className="py-2 text-right">{r.qty}</td>
                            <td className="py-2 text-right">${Number(r.unitCost).toFixed(2)}</td>
                            <td className="py-2 text-right">${sub.toFixed(2)}</td>
                            <td className="py-2">
                                <button
                                type="button"
                                className="rounded border px-2 py-1 text-red-600"
                                onClick={() => removeRow(i)}
                                >
                                Quitar
                                </button>
                            </td>
                            </tr>
                        );
                        })}
                    </tbody>
                    </table>
                </div>

                {/* Historial */}
                <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between">
                        <h4 className="text-sm font-semibold">Historial de entradas</h4>
                        <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={fetchEntriesHistory}
                        disabled={historyLoading}
                        >
                        {historyLoading ? "Cargando…" : "Refrescar historial"}
                        </button>
                    </div>

                    <div className="overflow-x-auto rounded-lg border">
                        <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-gray-600">
                            <th className="py-2 px-2">Fecha</th>
                            <th className="py-2 px-2">Insumo</th>
                            <th className="py-2 px-2">Unidad</th>
                            <th className="py-2 px-2 text-right">Qty</th>
                            {/*<th className="py-2 px-2 text-right">Costo</th>
                            <th className="py-2 px-2 text-right">Subtotal</th>
                            <th className="py-2 px-2">Ref</th>*/}
                            </tr>
                        </thead>
                        <tbody>
                            {history.length === 0 && (
                            <tr>
                                <td colSpan={7} className="py-3 px-2 text-gray-500">
                                {historyLoading ? "Cargando…" : "Aún no hay entradas registradas."}
                                </td>
                            </tr>
                            )}

                            {history.map((h) => (
                            <tr key={h._id} className="border-t">
                                <td className="py-2 px-2 whitespace-nowrap">
                                {new Date(h.at).toLocaleString()}
                                </td>
                                <td className="py-2 px-2">
                                <div className="font-medium">{h.name}</div>
                                </td>
                                <td className="py-2 px-2">{h.unit}</td>
                                <td className="py-2 px-2 text-right">{Number(h.qty).toFixed(4)}</td>
                                {/*<td className="py-2 px-2 text-right">${Number(h.subtotal || 0).toFixed(2)}</td>
                                <td className="py-2 px-2">{h.ref || ""}</td>*/}
                            </tr>
                            ))}
                        </tbody>
                        </table>
                    </div>
                </div>

                <div className="mt-3 text-xs text-gray-500">
                    Nota: este tab registrará entradas en el almacén de insumos. La salida se descuenta automáticamente al vender
                    (cuando cobras la orden).
                </div>
            </div>
    );
}