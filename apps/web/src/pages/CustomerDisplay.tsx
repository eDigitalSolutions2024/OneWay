import React, { useEffect, useMemo, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const DISPLAY_KEY = "customer_display_state";
const money = (n: number) =>
  (Number(n) || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN" });

type Order = {
  _id: string;
  serviceType?: "dine-in" | "takeaway";
  customerName?: string;
  items: { nameSnapshot?: string; name?: string; unitPrice?: number; qty?: number }[];
  totals?: { subtotal?: number; tax?: number; tip?: number; grandTotal?: number };
};

export default function CustomerDisplay() {
  const [tableId, setTableId] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number>(Date.now());

  // 1) Encontrar la mesa "Para Llevar"
  useEffect(() => {
    fetch(`${API}/tables`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: any[]) => {
        const t = list.find((t) => /llevar/i.test(String(t?.name || "")));
        if (t?._id) setTableId(String(t._id));
      })
      .catch(() => {});
  }, []);

  // 2) Poll de la orden abierta de esa mesa
  useEffect(() => {
    if (!tableId) return;

    const load = async () => {
      try {
        const r = await fetch(`${API}/orders?tableId=${tableId}&status=open`);
        const arr: Order[] = (await r.json()) || [];
        // Toma la más reciente y filtra por takeaway si viene el flag
        const o =
          arr.find((o) => o.serviceType === "takeaway") ||
          arr[0] ||
          null;
        setOrder(o || null);
        setUpdatedAt(Date.now());
      } catch {
        /* noop */
      }
    };

    load();
    const id = setInterval(load, 2000);
    return () => clearInterval(id);
  }, [tableId]);

  // 3) Fallback: escuchar cambios en localStorage (refresco inmediato)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== DISPLAY_KEY || !e.newValue) return;
      try {
        const payload = JSON.parse(e.newValue);
        // Solo aceptamos si es para la mesa "Para Llevar"
        if (/llevar/i.test(String(payload?.tableName || ""))) {
          // Convertimos a forma parecida a Order para pintar igual
          const fromDisplay: Order = {
            _id: "display",
            serviceType: "takeaway",
            customerName: payload?.customerName,
            items:
              payload?.items?.map((it: any) => ({
                nameSnapshot: it.name,
                unitPrice: it.unitPrice,
                qty: it.qty,
              })) || [],
            totals: payload?.totals || {},
          };
          setOrder(fromDisplay);
          setUpdatedAt(Date.now());
        }
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Items (agrupar por nombre por si vienen repetidos)
  const rows = useMemo(() => {
    const items = order?.items || [];
    const map = new Map<string, { name: string; qty: number; unitPrice: number }>();
    for (const it of items) {
      const name = String(it.nameSnapshot || it.name || "Producto");
      const qty = Number(it.qty || 0);
      const unitPrice = Number(it.unitPrice || 0);
      const prev = map.get(name);
      if (prev) {
        prev.qty += qty;
      } else {
        map.set(name, { name, qty, unitPrice });
      }
    }
    return Array.from(map.values());
  }, [order]);

  // Totales
  const subtotal = Number(order?.totals?.subtotal || 0);
  const tax = Number(order?.totals?.tax || 0);
  const tip = Number(order?.totals?.tip || 0);
  const grand = Number(
    order?.totals?.grandTotal ??
      subtotal + tax + tip
  );

  return (
    <div className="min-h-screen bg-black text-white p-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-1 text-3xl font-bold">Tu pedido</div>

        <div className="mb-4 text-right text-sm text-white/70">
          Última actualización: {new Date(updatedAt).toLocaleTimeString()}
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="mb-3 text-xl font-semibold">Para Llevar</div>

          {order?.customerName && (
            <div className="mb-3 text-lg">
              Cliente: <b>{order.customerName}</b>
            </div>
          )}

          {!rows.length ? (
            <div className="py-8 text-center text-white/70">Esperando pedido…</div>
          ) : (
            <>
              <div className="divide-y divide-white/10">
                {rows.map((it, i) => (
                  <div key={i} className="flex items-center justify-between py-2">
                    <div className="flex items-center gap-3">
                      <span className="w-10 text-center text-lg">{it.qty}×</span>
                      <span className="text-lg">{it.name}</span>
                    </div>
                    <div className="text-lg font-semibold">
                      {money(it.qty * it.unitPrice)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid gap-y-1 text-lg">
                <div className="flex justify-between">
                  <span className="text-white/70">Subtotal</span>
                  <span>{money(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/70">IVA 16%</span>
                  <span>{money(tax)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/70">Propina</span>
                  <span>{money(tip)}</span>
                </div>
                <div className="mt-1 flex justify-between text-2xl font-bold">
                  <span>Total</span>
                  <span>{money(grand)}</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
