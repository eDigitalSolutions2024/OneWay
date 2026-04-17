// apps/web/src/ui/App.tsx
  
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CreditCard, Wallet, Banknote, Lock, Trash2 } from "lucide-react";
import { MesasPage, CortePage } from "../pages";
import Header from "./Header";
import InventoryPage from "./InventoryPage";
import { qzOpenDrawerAuto } from "../utils/qz";
import ReportesTab from "./ReportesTab";
import PromosTab from "./PromosTab";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

/* ---------- Tipos ---------- */
type Table = {
  _id: string;
  name: string;
  status: string;
  currentOrderId?: string;

  // nuevos
  type?: "physical" | "virtual";
  serviceMode?: "dine-in" | "takeaway" | "pickup";
  onlineOrder?: boolean;
  customerName?: string;
  customerPhone?: string;
  reference?: string;
};


type Order = {
  _id: string;
  tableId: string;
  status: "open" | "sent_to_kitchen" | "paid";
  items: any[];
  totals?: {
    subtotal: number;
    tax: number;
    tip: number;
    grandTotal: number;
    // Compatibilidad por si ya guardas descuento en backend
    discountAmount?: number;
    discountRate?: number;
    discountKind?: "employee" | string;
    discountName?: string;
  };
  tipRate?: number;
  customerName?: string;
  serviceType?: "dine-in" | "takeaway";
};
type Line = {
  _id?: string;
  productId?: string;
  name: string;
  unitPrice: number;
  qty: number;
  modifiersApplied?: { name?: string; priceDelta?: number }[];
  notes?: string;
  milkType?: MilkType | null;
  temp?: TempType | null;
  /** Sólo UI: mostrar/ocultar editor de nota */
  _showNotes?: boolean;
};
type PayMethod = "Efectivo" | "Tarjeta" | "Transferencia" | "Mixto";
type Tab = "mesas" | "orden" | "cobro" | "inventario" | "clientes" | "corte" | "reportes" | "promos";
type MilkType = "entera" | "deslactosada" | "soya" | "almendra" | "coco";
type TempType = "caliente" | "frio";


/* ---------- Pantalla cliente ---------- */
const DISPLAY_KEY = "customer_display_state";
const money = (n: number) =>
  (n || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN" });

/* =========================================================================
   PANTALLA DEL CLIENTE (http://localhost:5173/dashboard_cliente)
   ========================================================================= */
function CustomerDisplay() {
  type DisplayState = {
    ts: number;
    tableName?: string;
    items: { name: string; qty: number; unitPrice: number; total: number }[];
    totals: { subtotal: number; tax: number; tip: number; grandTotal: number };
    customerName?: string;
  } | null;

  const [state, setState] = useState<DisplayState>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DISPLAY_KEY);
      if (raw) setState(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DISPLAY_KEY && e.newValue) {
        try {
          setState(JSON.parse(e.newValue));
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <div className="mx-auto max-w-[900px] p-6">
      <div className="mb-4 text-3xl font-bold">Tu pedido</div>

      {!state || !state.items?.length ? (
        <div className="rounded-2xl border bg-white p-6 text-center text-gray-500">
          Esperando pedido…
        </div>
      ) : (
        <div className="rounded-2xl border bg-white p-6 shadow">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-xl font-semibold">
              {state.tableName || "Pedido"}
            </div>
            <div className="text-sm text-gray-500">
              Última actualización: {new Date(state.ts).toLocaleTimeString()}
            </div>
          </div>

          {state.customerName && (
            <div className="mb-3 text-base">
              Cliente: <span className="font-semibold">{state.customerName}</span>
            </div>
          )}

          <div className="divide-y">
            {state.items.map((it, i) => (
              <div key={i} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 text-center text-lg">{it.qty}×</span>
                  <span className="text-lg">{it.name}</span>
                </div>
                <div className="text-lg font-semibold">{money(it.total)}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-y-1 text-lg">
            <div className="mt-1 flex justify-between text-2xl font-bold">
              <span>Total</span>
              <span>{money(state.totals.subtotal)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================================
   APP DEL POS
   ========================================================================= */




   function StaffApp() {
  const [tab, setTab] = useState<Tab>("mesas");
  const [currentTable, setCurrentTable] = useState<Table | undefined>();
  const [menu, setMenu] = useState<any[]>([]);
  const [sendingKitchen, setSendingKitchen] = useState(false);
  const sendingKitchenRef = useRef(false); // ✅ candado inmediato (no depende del render)
  const [openOrders, setOpenOrders] = useState<Order[]>([]);
const onlineSeenRef = useRef<Set<string>>(new Set());
const onlineAudioRef = useRef<HTMLAudioElement | null>(null);
const onlineBootRef = useRef(false);


  useEffect(() => {
  const audio = new Audio("/sounds/new-online-order.mp3");
  audio.preload = "auto";
  audio.volume = 1;

  audio.addEventListener("canplaythrough", () => {
    console.log("[AUDIO] listo para reproducirse");
  });

  audio.addEventListener("error", (e) => {
    console.error("[AUDIO] error cargando archivo", e);
  });

  onlineAudioRef.current = audio;
}, []);




useEffect(() => {
  const onlineOrders = (openOrders || []).filter((o: any) => {
  return (
    (
      (o as any).channel === "online" ||
      (o as any).source === "app" ||
      (o as any).serviceType === "pickup" ||
      (o as any).serviceMode === "pickup"
    ) &&
    ["pending", "open", "sent_to_kitchen"].includes(o.status)
  );
});

  const currentIds = new Set(onlineOrders.map((o) => String(o._id)));
  const prevIds = onlineSeenRef.current;

  if (!onlineBootRef.current) {
    onlineSeenRef.current = currentIds;
    onlineBootRef.current = true;
    return;
  }

  const newIds = [...currentIds].filter((id) => !prevIds.has(id));

  if (newIds.length > 0) {
    const playAlert = async () => {
      try {
        if (onlineAudioRef.current) {
          onlineAudioRef.current.currentTime = 0;
          await onlineAudioRef.current.play();
        }
      } catch (err) {
        console.warn("No se pudo reproducir alerta de pedido online:", err);
      }
    };

    playAlert();
  }

  onlineSeenRef.current = currentIds;
}, [openOrders]);



const onlineOpenOrders = useMemo(() => {
  return (openOrders || []).filter((o: any) => {
    return (
      ((o as any).channel === "online" ||
        (o as any).source === "app" ||
        (o as any).serviceMode === "pickup" ||
        (o as any).tableName?.toLowerCase?.().includes("online")) &&
      ["pending", "open", "sent_to_kitchen"].includes(o.status)
    );
  });
}, [openOrders]);

const regularOpenOrders = useMemo(() => {
  return (openOrders || []).filter((o: any) => {
    return !(
      (o as any).channel === "online" ||
      (o as any).source === "app" ||
      (o as any).serviceMode === "pickup" ||
      (o as any).tableName?.toLowerCase?.().includes("online")
    );
  });
}, [openOrders]);



  // ✅ Listener global para cambiar de tab desde cualquier componente
  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<Tab>;
      if (!ev.detail) return;
      setTab(ev.detail);
    };

    window.addEventListener("tab:change", handler);
    return () => window.removeEventListener("tab:change", handler);
  }, []);




  // ✅ Vincular usuario por QR (POS)
const POS_API_KEY = import.meta.env.VITE_POS_API_KEY; // ponlo en .env del web
const [linkOpen, setLinkOpen] = useState(false);
const [qrInput, setQrInput] = useState("");
const [linkLoading, setLinkLoading] = useState(false);

type LinkedUser = any;

const [linkedUsersByOrder, setLinkedUsersByOrder] = useState<Record<string, LinkedUser>>({});
const linkedUser =
  currentTable?.currentOrderId ? linkedUsersByOrder[currentTable.currentOrderId] : null;

const [linkError, setLinkError] = useState<string>("");

const qrRef = useRef<HTMLInputElement>(null);

function openLinkModal() {
  setLinkError("");
  setQrInput("");
  setLinkOpen(true);
  requestAnimationFrame(() => qrRef.current?.focus());
}

function unlinkUser() {
  const orderId = currentTable?.currentOrderId;
  if (!orderId) return;

  setLinkedUsersByOrder((prev) => {
    const copy = { ...prev };
    delete copy[orderId];
    return copy;
  });

  setLinkError("");
  setQrInput("");
  setUseBuddyCoins(false);
setBuddyCoinsToRedeem("");
}


function extractQrValue(raw: string) {
  let s = String(raw || "").trim();

  // limpiar espacios
  s = s.replace(/\s+/g, "");

  // decode por si viene codificado
  try {
    s = decodeURIComponent(s);
  } catch {}

  // ✅ formato correcto
  if (s.startsWith("lc_user:")) return s;

  // 🔥 FORMATO ROTO DEL SCANNER (TU CASO)
  if (s.startsWith("lc?user>")) {
    return s.replace("lc?user>", "lc_user:");
  }

  // fallback: buscar dentro del string
  const idx1 = s.indexOf("lc_user:");
  if (idx1 >= 0) {
    return s.slice(idx1).split("&")[0].trim();
  }

  const idx2 = s.indexOf("lc?user>");
  if (idx2 >= 0) {
    return s
      .slice(idx2)
      .split("&")[0]
      .trim()
      .replace("lc?user>", "lc_user:");
  }

  return "";
}

async function submitQrLink(tokenFromInput?: string) {
  const qrValue = extractQrValue(tokenFromInput ?? qrInput);

  if (!qrValue) {
    setLinkError("No se detectó un QR válido.");
    requestAnimationFrame(() => qrRef.current?.focus());
    return;
  }

  setLinkLoading(true);
  setLinkError("");

  try {
    const r = await fetch(`${API}/api/points/pos/scan-qr`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": String(POS_API_KEY || ""),
      },
      body: JSON.stringify({ qrToken: qrValue }),
    });

    const data = await r.json().catch(() => null);

    if (!r.ok || !data?.ok) {
      const err = data?.error || data?.message || `HTTP_${r.status}`;
      throw new Error(err);
    }

    const orderId = currentTable?.currentOrderId;
    if (!orderId) throw new Error("NO_ORDER_SELECTED");

    setLinkedUsersByOrder((prev) => ({
      ...prev,
      [orderId]: data.user,
    }));

    setLinkOpen(false);
    setQrInput("");
  } catch (e: any) {
    setLinkError(
      e?.message === "QR_INVALID"
        ? "QR inválido."
        : `No se pudo vincular: ${e?.message || "Error"}`
    );
    requestAnimationFrame(() => qrRef.current?.focus());
  } finally {
    setLinkLoading(false);
  }
}


  // 🔎 Búsqueda rápida
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<
    "Todas" | "Comidas" | "Desayunos" | "Bebidas" | "Postres" | "General"
  >("Todas");
  
// dentro de StaffApp()
// 🔒 Turno (solo para bloquear Cobro)
const [shiftOpen, setShiftOpen] = useState<boolean>(false);
const [shiftLoading, setShiftLoading] = useState<boolean>(false);

async function checkShift() {
  setShiftLoading(true);
  try {
    const r = await fetch(`${API}/cash-sessions/current`);
    const s = r.ok ? await r.json() : null;
    setShiftOpen(!!s && s.status === "open");
  } catch {
    setShiftOpen(false);
  } finally {
    setShiftLoading(false);
  }
}

const searchRef = useRef<HTMLInputElement>(null);
function resetQuickSearch() {
  setQuery("");
  setCatFilter("Todas");          // quítalo si NO quieres resetear la categoría
  // opcional: mantener foco para seguir buscando rápido:
  requestAnimationFrame(() => searchRef.current?.focus());
}
function ensureShiftOrWarn(): boolean {
  if (shiftLoading) {
    alert("Validando turno…");
    return false;
  }
  if (!shiftOpen) {
    alert("Turno no iniciado. Ve a CORTE e inicia turno para poder cobrar.");
    return false;
  }
  return true;
}

  // 🔒 enviados a cocina (bloqueados)
  const [lockedItems, setLockedItems] = useState<Line[]>([]);
  // 📝 nuevos (editables)
  const [draftItems, setDraftItems] = useState<Line[]>([]);

  // Propina
  const [tipRate, setTipRate] = useState(0.1);
  const tipOpts = [0.1, 0.15, 0.2];

  //Tipo de leche
  const MILK_TYPES: { key: MilkType; label: string }[] =[
    { key: "entera", label: "Entera" },
    { key: "deslactosada", label: "Deslactosada" },
    { key: "soya", label: "Soya" },
    { key: "almendra", label: "Almendra" },
    { key: "coco", label: "Coco" },
  ];

  const MILK_UPCHARGE = 10;

  const PREMIUM_MILKS = new Set<MilkType>(["soya", "almendra", "coco"]);

  // Cobro
  
  const [payMethod, setPayMethod] = useState<PayMethod>("Efectivo");
  const [payTotals, setPayTotals] = useState<{ subtotal: number; tax: number }>({
    subtotal: 0,
    tax: 0,
  });


  // BuddyCoins
const [useBuddyCoins, setUseBuddyCoins] = useState(false);
const [buddyCoinsToRedeem, setBuddyCoinsToRedeem] = useState<number | "">("");


  // 🔻 Descuento de empleado (solo afecta subtotal; propina aparte)
  const [discountKind, setDiscountKind] = useState<"none" | "emp10"| "emp20" | "emp25">("none");
  const [discountRate, setDiscountRate] = useState<number>(0);
  const [employeeName, setEmployeeName] = useState<string>("");

  // Efectivo / tarjeta / transferencia
  const [cashGiven, setCashGiven] = useState<number | "">("");
  const [cardBank, setCardBank] = useState("");
  const [cardType, setCardType] = useState<"Débito" | "Crédito" | "">("");
  const [txPayer, setTxPayer] = useState("");
  const [txBank, setTxBank] = useState("");
  const [txAmount, setTxAmount] = useState<number | "">("");
  const [txRef, setTxRef] = useState("");
  // 💳+💵 Mixto (efectivo + tarjeta)
  const [cardAmount, setCardAmount] = useState<number | "">("");


  // anular (admin)
  const [voidIdx, setVoidIdx] = useState<number | null>(null);
  const [voidPass, setVoidPass] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voidLoading, setVoidLoading] = useState(false);

  /* ---------- TAKEAWAY: nombre del cliente ---------- */
  const [customerName, setCustomerName] = useState("");

const isOnlineOrder =
  !!currentTable?.onlineOrder ||
  currentTable?.serviceMode === "pickup" ||
  /online/i.test(currentTable?.name || "");

const isTakeaway =
  /llevar/i.test(currentTable?.name || "") ||
  currentTable?.serviceMode === "pickup";

  /* -------- utils -------- */
  const normalize = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();

  function lineTotal(it: Line) {
    const mods = (it.modifiersApplied || []).reduce((x, m) => x + (m.priceDelta || 0), 0);
    return ((it.unitPrice ?? 0) + mods) * it.qty;
  }
  function normalizeCategory(raw?: string) {
    const v = (raw || "").toLowerCase().trim();
    if (["desayuno", "desayunos", "breakfast"].includes(v)) return "Desayunos";
    if (["comida", "comidas", "lunch", "almuerzo", "cena", "dinner"].includes(v)) return "Comidas";
    if (["bebida", "bebidas", "drinks"].includes(v)) return "Bebidas";
    if (["postre", "postres", "dessert", "desserts"].includes(v)) return "Postres";
    return "General";
  }
  function isBeverageLine(it: Line) {
    const id = it.productId || it._id;
    const p = (menu || []).find((x: any) => String(x._id) === String(id));
    const cat = normalizeCategory(p?.category);
    return cat === "Bebidas";
  }
  function getCategoryOrderForNow(d = new Date()) {
    const h = d.getHours();
    const first = h < 12 ? "Desayunos" : "Comidas";
    const tail = ["Bebidas", "Postres", "General"];
    const restFirst = first === "Desayunos" ? "Comidas" : "Desayunos";
    return [first, restFirst, ...tail] as const;
  }

  /* -------- API -------- */
  async function fetchMenu() {
    const r = await fetch(`${API}/menu`);
    if (!r.ok) throw new Error(`Error /menu: ${r.status}`);
    return r.json();
  }
  async function purgeGhost() {
    if (!window.confirm("¿Seguro que deseas limpiar las mesas fantasma ($0.00)?")) return;
    try {
      const res = await fetch(`${API}/cleanup/ghost-tables`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: "Nahomiliam2013" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error al limpiar");
      alert(`Listo ✅ Mesas liberadas: ${data.tablesReleased}`);
      window.location.reload();
    } catch (e: any) {
      alert("Error: " + e.message);
    }
  }
  async function previewOpen() {
    const res = await fetch(`${API}/cleanup/open-orders`);
    const list = await res.json();
    console.table(list);
    alert(
      `Abiertas: ${list.length}\n` +
        list.map((o: any) => `${o.tableName || o.tableId} • $${o.totals.subtotal} • items: ${o.itemsCount}`).join("\n")
    );
  }

  async function forceVoidOpen() {
    const password = window.prompt("Ingresa la contraseña de administrador para anular órdenes:");
    if (!password) return;
    if (
      !window.confirm(
        "⚠️ Esto anulará TODAS las órdenes abiertas y liberará mesas.\n\n¿Seguro que quieres continuar?"
      )
    )
      return;

    try {
      const res = await fetch(`${API}/cleanup/void-open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Error");
      alert(`Listo ✅ Órdenes anuladas: ${data.affected}\nMesas liberadas: ${data.released}`);
      window.location.reload();
    } catch (e: any) {
      alert("Error: " + e.message);
    }
  }

  async function fetchOrder(id: string): Promise<Order> {
    const r = await fetch(`${API}/orders/${id}`);
    if (!r.ok) throw new Error(`Error /orders/${id}: ${r.status}`);
    return r.json();
  }
  async function fetchOpenOrders(): Promise<Order[]> {
    const r = await fetch(`${API}/orders?status=open`);
    if (!r.ok) throw new Error(`Error /orders?status=open: ${r.status}`);
    return r.json();
  }
  async function refreshOpenOrders() {
    try {
      const list = await fetchOpenOrders();
      setOpenOrders(list);
    } catch (e) {
      console.error(e);
    }
  }

  /* -------- Abrir cajón (manual desde Corte) -------- */
  async function openCashDrawer() {
    // ✅ ya no bloquea por turno
    // if (!ensureShiftOrWarn()) return;

    try {
      const ok = await qzOpenDrawerAuto();
      if (ok) {
        alert("Cajón abierto (QZ). 👍");
        return;
      }
      console.warn("[QZ] Ningún hex funcionó; usando fallback…");
    } catch (e: any) {
      console.warn("[QZ] no disponible:", e?.message || e);
    }

    try {
      const r = await fetch(`${API}/devices/cashdrawer/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "ui", reason: "manual" }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "No se pudo abrir por fallback.");
      alert("Cajón abierto. 👍");
    } catch (e: any) {
      alert(`No se pudo abrir el cajón.\n${e?.message || "Error desconocido"}`);
    }
  }

  /* -------- efectos -------- */
 useEffect(() => {
  fetchMenu().then(setMenu).catch((e) => console.error("Error al cargar menú:", e));
  refreshOpenOrders();

  const refresh = () => {
    fetchMenu().then(setMenu).catch((e) => console.error("Error refrescando menú:", e));
    refreshOpenOrders();
  };

  const intervalId = setInterval(() => {
    refreshOpenOrders();
  }, 5000);

  window.addEventListener("menu:refresh" as any, refresh);

  return () => {
    clearInterval(intervalId);
    window.removeEventListener("menu:refresh" as any, refresh);
  };
}, []);


  useEffect(() => {
    if (tab === "cobro") checkShift();
  }, [tab]);

  useEffect(() => {
  if (tab !== "cobro") return;
  const id = setInterval(checkShift, 15000);
  return () => clearInterval(id);
  }, [tab]);

  /* Reset nombre cliente al cambiar de mesa */
  useEffect(() => {
    if (!isTakeaway) setCustomerName("");
  }, [currentTable?._id, isTakeaway]);
    useEffect(() => {
        if (tab !== "orden") {
          resetQuickSearch();
        }
      }, [tab]);

    

  /* -------- derivados para el menú (filtro + agrupación) -------- */
 
const menuForUI = useMemo(() => {
  const q = normalize(query);
  return (menu || []).filter((p: any) => {
    // 👇 NUEVO: si viene false, no se muestra en el menú
    const visibleOk = p.showInMenu !== false;

    const cat = normalizeCategory(p.category);
    const catOk = catFilter === "Todas" || cat === catFilter;
    const nameOk = !q || normalize(p.name).includes(q);

    return visibleOk && catOk && nameOk;
  });
}, [menu, query, catFilter]);


  const groupedMenu = useMemo(() => {
    const groups: Record<string, any[]> = {};
    for (const p of menuForUI) {
      const cat = normalizeCategory(p.category);
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(p);
    }
    for (const k of Object.keys(groups)) {
      groups[k].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    }
    const order = getCategoryOrderForNow();
    return order
      .map((cat) => [cat, groups[cat] || []] as [string, any[]])
      .filter(([, items]) => items.length > 0);
  }, [menuForUI]);

  /* -------- totales (editor de orden) -------- */
  const totals = useMemo(() => {
    const all = [...lockedItems, ...draftItems];
    const subtotal = all.reduce((a, it) => a + lineTotal(it), 0);
    return { subtotal: +subtotal.toFixed(2), grandTotal: +subtotal.toFixed(2) };
  }, [lockedItems, draftItems]);

  /* -------- total a pagar (cobro) con descuento -------- */
  const discountAmount = useMemo(() => {
    const base = Number(payTotals.subtotal || 0);
    return +(base * discountRate).toFixed(2);
  }, [payTotals.subtotal, discountRate]);

  const discountedSubtotal = useMemo(() => {
    const base = Number(payTotals.subtotal || 0);
    return +(Math.max(0, base - discountAmount)).toFixed(2);
  }, [payTotals.subtotal, discountAmount]);

  const availableBuddyCoins = Number(linkedUser?.points || 0);

// máximo de coins que sí se pueden usar según el total actual
const maxBuddyCoinsByTotal = Math.floor(discountedSubtotal * 2);

// máximo real: lo que tiene el cliente vs lo que cubre el total
const maxBuddyCoinsUsable = Math.max(
  0,
  Math.min(availableBuddyCoins, maxBuddyCoinsByTotal)
);

const safeBuddyCoinsToRedeem = useMemo(() => {
  const raw = Number(buddyCoinsToRedeem || 0);
  if (!useBuddyCoins) return 0;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(Math.floor(raw), maxBuddyCoinsUsable);
}, [buddyCoinsToRedeem, useBuddyCoins, maxBuddyCoinsUsable]);

const buddyDiscountAmount = useMemo(() => {
  return +(safeBuddyCoinsToRedeem / 2).toFixed(2); // 200 BC = $100
}, [safeBuddyCoinsToRedeem]);

const totalDue = useMemo(() => {
  return +Math.max(0, discountedSubtotal - buddyDiscountAmount).toFixed(2);
}, [discountedSubtotal, buddyDiscountAmount]);
  
  const change = useMemo(() => {
    const cg = Number(cashGiven || 0);
    return Math.max(0, +(cg - totalDue).toFixed(2));
  }, [cashGiven, totalDue]);

  useEffect(() => {
    if (payMethod === "Transferencia") {
      setTxAmount(round2(totalDue));
    }
  }, [payMethod, totalDue]);

  /* -------- publicación pantalla cliente (para llevar) -------- */
  function publishToCustomerDisplay() {
    try {
      if (!isTakeaway) {
        localStorage.removeItem(DISPLAY_KEY);
        return;
      }
      const items = [...lockedItems, ...draftItems].map((it) => {
        const mods = (it.modifiersApplied || []).reduce((a, m) => a + (m.priceDelta || 0), 0);
        const total = +(((it.unitPrice ?? 0) + mods) * it.qty).toFixed(2);
        return { name: it.name, qty: it.qty, unitPrice: it.unitPrice ?? 0, total };
      });
      const payload = {
        ts: Date.now(),
        tableName: currentTable?.name,
        customerName: (customerName || "").trim(),
        items,
        totals,
        serviceType: "takeaway" as const,
      };
      localStorage.setItem(DISPLAY_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn("[display] publish error:", err);
    }
  }
  useEffect(() => {
    publishToCustomerDisplay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isTakeaway,
    customerName,
    currentTable?._id,
    currentTable?.name,
    lockedItems,
    draftItems,
    totals.subtotal,
    totals.grandTotal,
  ]);

  /* -------- mesas -> orden -------- */
  async function openOrderFor(t: Table) {
    setCurrentTable(t);
      // 👈 aquí
    setDraftItems([]);

    const _isTakeaway =
  /llevar/i.test(t?.name || "") ||
  t?.serviceMode === "pickup" ||
  !!t?.onlineOrder;

    if (t.currentOrderId) {
      try {
        const o = await fetchOrder(t.currentOrderId);

        console.log("ORDER DETAIL:", o);
console.log("ORDER DETAIL ITEMS:", o?.items);


        const mapped: Line[] = (o.items || []).map((it: any) => ({
  _id: it.productId || it._id,
  productId: it.productId || it._id,
  name: it.nameSnapshot || it.name || it.title || "Producto",
  unitPrice: Number(it.unitPrice ?? it.price ?? 0),
  qty: Number(it.qty || 1),
  modifiersApplied: it.modifiersApplied || [],
  notes: it.notes,
  milkType: it.milkType ?? null,
  temp: it.temp ?? null,
}));
        setLockedItems(mapped);
        if (o.tipRate != null) setTipRate(o.tipRate);
        setCustomerName(_isTakeaway ? o?.customerName || "" : "");
      } catch (e) {
        console.error("No se pudo cargar la orden previa:", e);
        setLockedItems([]);
        setCustomerName(_isTakeaway ? "" : "");
      }
    } else {
      setLockedItems([]);
      setCustomerName(_isTakeaway ? "" : "");
    }

    setTab("orden");
  }

  /* -------- anular (admin) -------- */
  async function confirmVoid() {
    if (voidIdx === null || !currentTable?.currentOrderId) return;
    setVoidLoading(true);
    setVoidError(null);
    try {
      const r = await fetch(`${API}/orders/${currentTable.currentOrderId}/void-item`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ index: voidIdx, password: voidPass }),
      });
      const data = await r.json();
      if (!r.ok) {
        setVoidError(data?.error || "No se pudo anular");
        setVoidLoading(false);
        return;
      }

      const updated: Line[] = (data.items || []).map((it: any) => ({
        _id: it.productId || it._id,
        productId: it.productId || it._id,
        name: it.nameSnapshot || it.name,
        unitPrice: Number(it.unitPrice) || 0,
        qty: Number(it.qty) || 1,
        modifiersApplied: it.modifiersApplied,
        notes: it.notes,
        milkType: it.milkType ?? null,
      }));
      setLockedItems(updated);

      setVoidIdx(null);
      setVoidPass("");
    } catch (e: any) {
      setVoidError(e?.message || "Error de red");
    } finally {
      setVoidLoading(false);
    }
  }

  /* -------- draft add/inc/dec/remove + notas -------- */
function addProductToDraft(p: any) {
  setDraftItems((prev) => {
    const idx = prev.findIndex((it) => it._id === p._id);
    if (idx >= 0) {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
      return copy;
    }
    return [
      ...prev,
      {
        _id: p._id,
        productId: p._id,
        name: p.name,
        unitPrice: p.price,
        qty: 1,
        notes: "",
        milkType: null,
        temp: null,
        _showNotes: false,
      },
    ];
  });

  // 🔽 limpia el buscador tras elegir un ítem
  resetQuickSearch();
}

  function incDraft(i: number) {
    setDraftItems((prev) => {
      const copy = [...prev];
      copy[i] = { ...copy[i], qty: copy[i].qty + 1 };
      return copy;
    });
  }
  function decDraft(i: number) {
    setDraftItems((prev) => {
      const copy = [...prev];
      const q = copy[i].qty - 1;
      if (q <= 0) copy.splice(i, 1);
      else copy[i] = { ...copy[i], qty: q };
      return copy;
    });
  }
  function toggleNotes(i: number) {
    setDraftItems((prev) => {
      const copy = [...prev];
      copy[i] = { ...copy[i], _showNotes: !copy[i]._showNotes };
      return copy;
    });
  }
  function updateNotes(i: number, value: string) {
    setDraftItems((prev) => {
      const copy = [...prev];
      copy[i] = { ...copy[i], notes: value };
      return copy;
    });
  }

  function updateMilkType(i: number, value: MilkType | null) {
    setDraftItems((prev) => {
      const copy = [...prev];
      const it = copy[i];

      // 1) limpia modifiers previos de leche
      const prevMods = Array.isArray(it.modifiersApplied) ? it.modifiersApplied : [];
      const modsNoMilk = prevMods.filter((m) => !String(m?.name || "").toLowerCase().startsWith("leche:"));

      // 2) si es premium, agrega el modifier de leche
      const nextMods = [...modsNoMilk];
      if (value && PREMIUM_MILKS.has(value)) {
        nextMods.push({
          name: `Leche: ${value}`,     // ej. "Leche: soya"
          priceDelta: MILK_UPCHARGE,   // 10
        });
      }

      copy[i] = {
        ...it,
        milkType: value,
        modifiersApplied: nextMods.length ? nextMods : undefined, // opcional
      };
      return copy;
    });
  }

  function updateTemp(i: number, value: TempType | null) {
  setDraftItems((prev) => {
    const copy = [...prev];
    copy[i] = { ...copy[i], temp: value };
    return copy;
  });
}

  /* -------- enviar a cocina -------- */
  async function sendToKitchen() {
    if (!currentTable) return;

    // ✅ candado inmediato (evita doble click aunque React no haya re-renderizado)
    if (sendingKitchenRef.current) return;

    if (draftItems.length === 0) {
      alert("No hay nuevos productos para enviar.");
      return;
    }

    sendingKitchenRef.current = true; // 🔒 se cierra AL INSTANTE
    setSendingKitchen(true);          // solo UI

    try {
      const payload: any = {
        tableId: currentTable._id,
        items: draftItems.map((it) => ({
          productId: it.productId || it._id,
          nameSnapshot: it.name,
          unitPrice: it.unitPrice ?? 0,
          qty: it.qty,
          modifiersApplied: it.modifiersApplied,
          notes: (it.notes || "").trim() || undefined,
          milkType: it.milkType || undefined,
          temp: it.temp || undefined,
        })),
        tipRate,
        customerName: isTakeaway ? (customerName || "").trim() : undefined,
serviceType: currentTable?.serviceMode === "pickup"
  ? "takeaway"
  : isTakeaway
  ? "takeaway"
  : "dine-in",
      };

      const r = await fetch(`${API}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data: Order = await r.json();
      if (!r.ok) throw new Error(`${(data as any)?.error || "Error"}: ${(data as any)?.details || r.status}`);

      const sendRes = await fetch(`${API}/orders/${data._id}/send`, { method: "POST" });
      let msg = "Comanda enviada a cocina.";
      if (sendRes.ok) {
        const body = await sendRes.json().catch(() => null);
        if (body?.skipped) msg = "Ya estaba enviada. No se reimprimió la comanda.";
      }

      setLockedItems((prev) => [...prev, ...draftItems.map((d) => ({ ...d, _showNotes: false }))]);
      setDraftItems([]);

      setCurrentTable((prev) =>
        prev ? { ...prev, currentOrderId: data._id, status: "open" } : prev
      );
      await refreshOpenOrders();

      alert(msg);
      setTab("mesas");
    } catch (error) {
      console.error("Error al enviar comanda:", error);
      alert("Error al enviar comanda.");
    } finally {
      sendingKitchenRef.current = false; // 🔓 se abre el candado SIEMPRE
      setSendingKitchen(false);
    }
  }

  /* -------- impresión de cuenta -------- */
async function handlePrintBill() {
   if (!ensureShiftOrWarn()) return;
  if (!currentTable?.currentOrderId) {
    alert("Selecciona una orden para imprimir la cuenta.");
    return;
  }
  try {
    // 👇 Enviamos el descuento seleccionado (preview) para que salga en el ticket
    const previewDiscount =
      discountRate > 0
        ? {
            kind: "employee",
            rate: discountRate,
            name: (employeeName || "").trim() || undefined,
            // el backend recalcula el amount desde el subtotal,
            // pero lo mandamos por claridad
            amount: +(Number(payTotals.subtotal || 0) * discountRate).toFixed(2),
          }
        : undefined;

    const r = await fetch(`${API}/orders/${currentTable.currentOrderId}/print`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ discount: previewDiscount }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error(data);
      return alert(data?.error || "No se pudo imprimir la cuenta.");
    }
    alert("Cuenta impresa. 👍");
    setDraftItems([]);
  } catch (err) {
    console.error(err);
    alert("Error de red al imprimir la cuenta.");
  }
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  /* -------- pago -------- */
  async function handlePay() {
    if (!ensureShiftOrWarn()) return;
    if (!currentTable?.currentOrderId) {
      alert("Selecciona una orden.");
      return;
    }

    try {
      const payments: any[] = [];

      if (payMethod === "Efectivo") {
        const cg = Number(cashGiven || 0);
        if (!Number.isFinite(cg) || cg <= 0) {
          alert("Ingresa el efectivo recibido.");
          return;
        }
        if (cg < totalDue) {
          alert(`El pago recibido (${money(cg)}) es menor al total (${money(totalDue)}).`);
          return;
        }
        payments.push({
          method: "Efectivo",
          amount: totalDue,
          cashGiven: cg,
          paidAt: new Date(),
          change: +(cg - totalDue).toFixed(2),
        });
      }

      if (payMethod === "Tarjeta") {
        if (!cardBank || !cardType || !txRef) {
          alert("Completa Banco, Tipo y Referencia.");
          return;
        }
        payments.push({
          method: "Tarjeta",
          amount: totalDue,
          bank: cardBank,
          cardType,
          reference: txRef,
        });
      }

      if (payMethod === "Transferencia") {
        const amt = round2(Number(txAmount || 0));
        const expected = round2(totalDue);

        if (!txPayer || !txBank || !txRef || !Number.isFinite(amt) || amt <= 0) {
          alert("Completa Titular, Banco y Referencia.");
          return;
        }

        if (amt !== expected) {
          alert(
            `El monto de la transferencia debe ser exacto.\nMonto esperado: ${money(expected)}`
          );
          return;
        }

        payments.push({
          method: "Transferencia",
          amount: expected,
          payerName: txPayer,
          bank: txBank,
          reference: txRef,
        });
      }

      // Adjunta descuento para backend (para ticket y corte)
      const discount =
        discountRate > 0
          ? {
              kind: "employee",
              rate: discountRate,
              name: (employeeName || "").trim() || undefined,
              amount: discountAmount,
            }
          : undefined;


          if (payMethod === "Mixto") {
  const cg = Number(cashGiven || 0);
  const ca = Number(cardAmount || 0);

  // Validaciones
  if (!Number.isFinite(cg) || cg < 0) {
    alert("Ingresa el efectivo recibido (>= 0).");
    return;
  }
  if (!Number.isFinite(ca) || ca <= 0) {
    alert("Ingresa el monto a tarjeta (> 0).");
    return;
  }
  if (!cardBank || !cardType || !txRef) {
    alert("Completa Banco, Tipo y Referencia para la tarjeta.");
    return;
  }

  // Lo que debe cubrirse con efectivo = total - tarjeta
  const efectivoNecesario = +(Math.max(0, totalDue - ca).toFixed(2));

  if (cg + ca < totalDue) {
    alert(
      `La suma efectivo (${money(cg)}) + tarjeta (${money(ca)}) es menor al total (${money(totalDue)}).`
    );
    return;
  }

  const cambio = +(Math.max(0, cg - efectivoNecesario).toFixed(2));

  // Registramos dos pagos
  payments.push({
    method: "Tarjeta",
    amount: +ca.toFixed(2),
    bank: cardBank,
    cardType,
    reference: txRef,
  });

  payments.push({
    method: "Efectivo",
    amount: efectivoNecesario, // solo lo que cubre el resto
    cashGiven: cg,
    change: cambio,
    paidAt: new Date(),
  });
}

const loyaltyUserId = linkedUser?._id || null;
const buddyCoinsRedeemed = useBuddyCoins ? safeBuddyCoinsToRedeem : 0;

const r = await fetch(`${API}/orders/${currentTable.currentOrderId}/pay`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    payments,
    discount,
    loyaltyUserId,
    buddyCoinsRedeemed,
  }),
});


      const data = await r.json();
      if (!r.ok) {
        console.error(data);
        alert(data?.error || "No se pudo procesar el pago.");
        return;
      }

      // Reset UI
const paidOrderId = currentTable?.currentOrderId; 
      // Reset UI
      setLockedItems([]);
      setDraftItems([]);

      // ✅ borra el usuario vinculado solo de esta orden
if (paidOrderId) {
  setLinkedUsersByOrder((prev) => {
    const copy = { ...prev };
    delete copy[paidOrderId];
    return copy;
  });
}
     
setLinkError("");
setQrInput("");
setLinkOpen(false);


      setCashGiven("");
      setCardBank("");
      setCardType("");
      setTxRef("");
      setTxPayer("");
      setTxBank("");
      setTxAmount("");
      setDiscountKind("none");
      setDiscountRate(0);
      setEmployeeName("");
      setCardAmount("");
      setUseBuddyCoins(false);
      setBuddyCoinsToRedeem("");

      setCurrentTable((prev) =>
        prev ? { ...prev, currentOrderId: undefined, status: "free" } : prev
      );
      await refreshOpenOrders();
      setTab("mesas");
      alert("Pago aplicado. Mesa liberada.");
      // apps/web/src/ui/App.tsx, al final de handlePay() cuando todo fue OK:
      window.dispatchEvent(new CustomEvent('menu:refresh'));

    } catch (err) {
      console.error(err);
      alert("Error de red al pagar.");
    }
  }



  async function handleDeliverOnlineOrder() {
  if (!currentTable?.currentOrderId) {
    alert("Selecciona un pedido online.");
    return;
  }

  try {
    const loyaltyUserId = linkedUser?._id || null;

    const r = await fetch(`${API}/orders/${currentTable.currentOrderId}/deliver`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ loyaltyUserId }),
    });

    const data = await r.json();

    if (!r.ok) {
      console.error(data);
      alert(data?.error || "No se pudo entregar el pedido.");
      return;
    }

    const deliveredOrderId = currentTable.currentOrderId;

    setLockedItems([]);
    setDraftItems([]);

    if (deliveredOrderId) {
      setLinkedUsersByOrder((prev) => {
        const copy = { ...prev };
        delete copy[deliveredOrderId];
        return copy;
      });
    }

    setLinkError("");
    setQrInput("");
    setLinkOpen(false);

    setCurrentTable((prev) =>
      prev ? { ...prev, currentOrderId: undefined, status: "free" } : prev
    );

    await refreshOpenOrders();
    setTab("mesas");

    const pts = Number(data?.pointsAwarded || 0);
    alert(
      pts > 0
        ? `Pedido entregado. BuddyCoins abonados: ${pts}`
        : "Pedido entregado."
    );
  } catch (err) {
    console.error(err);
    alert("Error de red al entregar pedido.");
  }
}


  /* -------- render POS -------- */
  return (
    <>
      <Header value={tab} onChange={setTab} />

      <main className="mx-auto max-w-[1200px] p-4">
        {/* Inventario */}
        {tab === "inventario" && <InventoryPage />}

        {/* Mesas */}
        {tab === "mesas" && (
  <div className="space-y-6">
    <MesasPage openOrderFor={openOrderFor} />

    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Pedidos en línea</h2>
          <p className="text-sm text-gray-500">
            Pedidos recibidos desde la app, separados de las mesas físicas.
          </p>
        </div>

        <div className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium">
          {onlineOpenOrders.length} activo(s)
        </div>
      </div>

      {onlineOpenOrders.length === 0 ? (
        <div className="rounded-xl border p-4 text-sm text-gray-500">
          No hay pedidos en línea activos.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {onlineOpenOrders.map((o: any) => (
            <button
              key={o._id}
              className="rounded-xl border bg-white p-4 text-left transition hover:shadow-md"
              onClick={async () => {
  try {
    const full = await fetchOrder(o._id);

    openOrderFor({
      _id: full.tableId,
      name: (o as any).tableName || `Online #${String(o._id).slice(-6)}`,
      status: "open",
      currentOrderId: full._id,
      type: "virtual",
      serviceMode: "pickup",
      onlineOrder: true,
      customerName: full.customerName,
    });

    const sendRes = await fetch(`${API}/orders/${full._id}/send`, {
      method: "POST",
    });

    const sendBody = await sendRes.json().catch(() => null);

    if (!sendRes.ok) {
      console.error("Error al imprimir comanda online:", sendBody || sendRes.status);
    } else if (sendBody?.skipped) {
      console.log("La comanda ya había sido impresa, no se reimprimió.");
    } else {
      console.log("Comanda online impresa al entrar a la mesa.");
    }

    await refreshOpenOrders();
  } catch (e) {
    console.error("Error abriendo pedido online:", e);
  }
}}
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="font-semibold">
                  {(o as any).tableName || `Online #${String(o._id).slice(-6)}`}
                </div>
                <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700">
                  {o.status}
                </span>
              </div>

              <div className="text-sm text-gray-600">
                Cliente: {o.customerName || "Sin nombre"}
              </div>

              <div className="mt-1 text-sm text-gray-600">
                Items: {o.items?.reduce((a: number, it: any) => a + (it.qty || 0), 0) ?? 0}
              </div>

              <div className="mt-1 text-sm font-medium">
                Total: {money(Number(o.totals?.subtotal || 0))}
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  </div>
)}

        {/* Orden */}
        {tab === "orden" && (
          <div className="grid gap-4 md:grid-cols-3">
            {/* Menú */}
            <section className="card p-4 md:col-span-2">
              <h2 className="mb-3 text-xl font-semibold">Menú</h2>

              {/* Búsqueda rápida */}
              <div className="mb-3 flex items-center gap-2">
                                  <input
                    ref={searchRef}
                    className="w-full rounded-lg border p-2"
                    placeholder="Buscar rápido… (ej. baguette, capuchino)"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />

                <select
                  className="rounded-lg border p-2"
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value as any)}
                  title="Filtrar categoría"
                >
                  <option value="Todas">Todas</option>
                  <option value="Comidas">Comidas</option>
                  <option value="Desayunos">Desayunos</option>
                  <option value="Bebidas">Bebidas</option>
                  <option value="Postres">Postres</option>
                  <option value="General">General</option>
                </select>
              </div>
              <div className="mb-2 text-sm text-gray-500">
                {menuForUI.length} resultado(s)
                {query ? ` para “${query}”` : ""}
                {catFilter !== "Todas" ? ` en ${catFilter}` : ""}
              </div>

              <div className="space-y-6">
                {groupedMenu.map(([cat, items]) => (
                  <section key={cat}>
                    <h3 className="mb-2 text-base font-semibold text-gray-700">{cat}</h3>
                    <div className="grid grid-auto-fit gap-3">
                      {items.map((p: any) => (
                        <button
                          key={p._id}
                          className="card p-3 hover:shadow-md"
                          onClick={() => addProductToDraft(p)}
                          title={p.category ? `Categoría: ${p.category}` : undefined}
                        >
                          <div className="font-semibold">{p.name}</div>
                          <div className="text-sm opacity-70">{money(p.price ?? 0)}</div>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
                {groupedMenu.length === 0 && (
                  <div className="rounded-xl border p-4 text-sm text-gray-500">
                    No hay productos disponibles.
                  </div>
                )}
              </div>
            </section>

            {/* Orden derecha */}
            <aside className="card p-4 md:sticky top-4 self-start">
  <div className="mb-3 flex items-center justify-between gap-2">
    <h2 className="text-xl font-semibold">
      {isOnlineOrder ? "Pedido en línea" : "Orden"} {currentTable?.name}
    </h2>
  </div>

  {isOnlineOrder && customerName && (
    <div className="mb-3 rounded-xl border bg-gray-50 p-3 text-sm">
      <div>
        Cliente: <span className="font-semibold">{customerName}</span>
      </div>
    </div>
  )}

                  






              {/* Sólo si es PARA LLEVAR pedimos el nombre */}
              {isTakeaway && !isOnlineOrder && (
  <div className="mb-3">
    <label className="text-sm font-medium">Nombre del cliente (para llevar)</label>
    <input
      className="mt-1 w-full rounded-lg border p-2"
      placeholder="Ej. Karla"
      value={customerName}
      onChange={(e) => setCustomerName(e.target.value)}
    />
  </div>
)}

              {/* Locked */}
              {lockedItems.length > 0 && (
                <>
                  <div className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    <Lock className="h-3.5 w-3.5" /> Ya enviado a cocina
                  </div>
                  <div className="mb-4 space-y-2">
                    {lockedItems.map((it, i) => (
                      <div
                        key={`locked-${i}`}
                        className="group flex items-center gap-2 rounded-xl border bg-gray-50 p-2"
                      >
                        <div className="w-6 text-center">{it.qty}</div>
                        <div className="flex-1">
                          <div className="font-medium">{it.name}</div>
                          <div className="text-xs opacity-70">{money(it.unitPrice ?? 0)} c/u</div>
                          {it.notes && (
                            <div className="mt-1 text-[11px] italic text-gray-600">
                              Nota: {it.notes}
                            </div>
                          )}

                          {(it as any).milkType && (
                            <div className="mt-1 text-[11px] text-gray-600">
                              Leche: {(it as any).milkType}
                              {(it as any).temp ? ` / ${((it as any).temp === "frio" ? "Frío" : "Caliente")}` : ""}
                            </div>
                          )}
                        </div>
                        <div className="mr-1 font-semibold">{money(lineTotal(it))}</div>

                        {currentTable?.currentOrderId && (
                          <button
                            className="p-1 text-red-600 opacity-0 transition hover:text-red-700 group-hover:opacity-100"
                            title="Anular ítem (admin)"
                            onClick={() => {
                              setVoidIdx(i);
                              setVoidPass("");
                              setVoidError(null);
                            }}
                          >
                            <Trash2 className="h-5 w-5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Draft */}
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Nuevos para enviar
              </div>
              <div className="max-h-[40vh] space-y-2 overflow-auto pr-2">
                {draftItems.length === 0 && (
                  <div className="rounded-xl border p-3 text-sm text-gray-500">
                    Agrega productos desde el menú para enviarlos a cocina.
                  </div>
                )}
                {draftItems.map((it, i) => (
                  <div key={`draft-${i}`} className="rounded-xl border p-2">
                    <div className="flex items-center gap-2">
                      <button className="btn-ghost px-2" onClick={() => decDraft(i)}>-</button>
                      <div className="w-6 text-center">{it.qty}</div>
                      <button className="btn-ghost px-2" onClick={() => incDraft(i)}>+</button>

                      <div className="flex-1">
                        <div className="font-medium">{it.name}</div>
                        <div className="text-xs opacity-70">
                          {money(it.unitPrice ?? 0)} c/u
                        </div>
                      </div>

                      <button
                        className="btn-ghost text-sm"
                        title="Agregar nota"
                        onClick={() => toggleNotes(i)}
                      >
                        📝 Nota
                      </button>

                      <div className="font-semibold">{money(lineTotal(it))}</div>
                    </div>

                    {it._showNotes && (
                      <div className="mt-2">
                        <input
                          className="w-full rounded-lg border p-2 text-sm"
                          placeholder="Ej. sin cebolla, poco picante, bebida sin hielo"
                          value={it.notes || ""}
                          onChange={(e) => updateNotes(i, e.target.value)}
                        />
                        <div className="mt-1 text-[11px] text-gray-500">
                          Esta nota se imprime en la comanda de este producto.
                        </div>
                      </div>
                    )}

                    {isBeverageLine(it) && (
                      <div className="mt-2 rounded-lg border bg-gray-50 p-2">
                        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                          Tipo de leche
                        </div>

                        <div className="mt-2 rounded-lg border bg-gray-50 p-2">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                              {MILK_TYPES.map((m) => {
                                const active = (it.milkType || null) === m.key;

                                // Letras: E D S A C
                                const short =
                                  m.key === "entera"
                                    ? "E"
                                    : m.key === "deslactosada"
                                    ? "D"
                                    : m.key === "soya"
                                    ? "S"
                                    : m.key === "almendra"
                                    ? "A"
                                    : "C";

                                return (
                                  <label
                                    key={m.key}
                                    className="inline-flex items-center gap-2 text-sm cursor-pointer select-none"
                                    title={m.label}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={active}
                                      onChange={() => updateMilkType(i, active ? null : m.key)}
                                      className="h-4 w-4 rounded border-gray-300"
                                    />
                                    <span className="font-semibold">{short}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>

                          <div className="mt-2 rounded-lg border bg-gray-50 p-2">
                            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                              Temperatura
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                              <label className="inline-flex items-center gap-2 text-sm cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={(it.temp || null) === "caliente"}
                                  onChange={() => updateTemp(i, it.temp === "caliente" ? null : "caliente")}
                                  className="h-4 w-4 rounded border-gray-300"
                                />
                                <span className="font-semibold">Caliente</span>
                              </label>

                              <label className="inline-flex items-center gap-2 text-sm cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={(it.temp || null) === "frio"}
                                  onChange={() => updateTemp(i, it.temp === "frio" ? null : "frio")}
                                  className="h-4 w-4 rounded border-gray-300"
                                />
                                <span className="font-semibold">Frío</span>
                              </label>
                            </div>
                          </div>

                      </div>
                    )}

                  </div>
                ))}
              </div>

              {/* Totales y acciones */}
              <div className="mt-4 space-y-2 border-t pt-4">
                <div className="flex items-center gap-2">
                  {tipOpts.map((t) => (
                    <button
                      key={t}
                      className={`tip-pill ${tipRate === t ? "active" : ""}`}
                      onClick={() => setTipRate(t)}
                    >
                      {Math.round(t * 100)}%
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-y-1 text-sm">
                  <div className="font-semibold">Total</div>
                  <div className="text-right font-semibold">{money(totals.grandTotal)}</div>
                </div>

                <div className="flex gap-2 pt-2">
  {isOnlineOrder ? (
    <button
      className="btn btn-primary flex-1"
      onClick={handleDeliverOnlineOrder}
      disabled={!currentTable?.currentOrderId}
      title="Marcar pedido como entregado"
    >
      Entregar pedido
    </button>
  ) : (
    <button
      className="btn btn-primary flex-1 disabled:opacity-50"
      onClick={sendToKitchen}
      disabled={draftItems.length === 0 || sendingKitchen}
      title={
        sendingKitchen
          ? "Enviando…"
          : draftItems.length
          ? "Enviar a cocina"
          : "No hay nuevos productos"
      }
    >
      {sendingKitchen ? "Enviando…" : "Enviar a cocina"}
    </button>
  )}

  <button className="btn btn-ghost" onClick={() => setTab("mesas")}>
    Cancelar
  </button>
</div>
              </div>
            </aside>
          </div>
        )}

        {/* Cobro */}
        {tab === "cobro" && (
          
          <section className="card p-4">
              {/* Overlay bloqueo */}
    {(!shiftOpen || shiftLoading) && (
      <div className="absolute inset-0 z-50 rounded-2xl bg-white/70 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow">
          <div className="text-xl font-bold">
            {shiftLoading ? "Validando turno…" : "Turno no iniciado"}
          </div>
          <p className="mt-2 text-sm text-gray-600">
            Para cobrar debes iniciar turno en <b>CORTE</b>.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              className="btn btn-primary"
              onClick={() => setTab("corte")}
              disabled={shiftLoading}
            >
              Ir a Corte
            </button>
            <button
              className="btn btn-ghost"
              onClick={checkShift}
              disabled={shiftLoading}
            >
              Reintentar
            </button>
          </div>
        </div>
      </div>
    )}
            <div className="mb-3 flex items-center justify-between gap-2">
  <h2 className="text-xl font-semibold">Cobro rápido</h2>

  <button
    className="btn btn-ghost"
    onClick={openLinkModal}
    disabled={!currentTable?.currentOrderId}
    title={!currentTable?.currentOrderId ? "Selecciona una orden para vincular" : "Vincular cliente con QR"}
  >
    Iniciar usuario
  </button>
</div>
{linkedUser && (
  <div className="mb-3 rounded-xl border bg-gray-50 p-3">
    <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
      Usuario vinculado
    </div>
    <div className="mt-1 flex items-center justify-between gap-2">
      <div>
        <div className="font-semibold">{linkedUser?.name || "Cliente"}</div>
        <div className="text-xs text-gray-600">
          @{linkedUser?.username || "—"} • {linkedUser?.email || ""}
        </div>
      </div>
      <button className="btn btn-ghost" onClick={unlinkUser} title="Desvincular">
        Quitar
      </button>
    </div>
  </div>
)}

            {currentTable?.currentOrderId ? (
              <div className="mb-3 inline-flex items-center gap-3 rounded-xl border bg-white px-4 py-3 shadow-sm">
                <div className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">
                  {currentTable?.name}
                </div>
                <div className="text-sm text-gray-600">
                  Subtotal (sin propina):{" "}
                  <span className="font-semibold">{money(payTotals.subtotal)}</span>
                </div>
              </div>
            ) : (
              <div className="mb-3 text-sm text-gray-500">
                Selecciona una orden de la lista para cobrar.
              </div>
            )}

            {/* Órdenes abiertas */}
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {regularOpenOrders.map((o) => {
                const totalSinPropina = Number(o.totals?.subtotal ?? 0);
                const isSelected = currentTable?.currentOrderId === o._id;

                return (
                  <button
                    key={o._id}
                    className={[
                      "rounded-xl border p-3 text-left transition hover:shadow-md",
                      isSelected ? "ring-brand-500 border-brand-300 bg-brand-50/40 ring-2" : "",
                    ].join(" ")}
                    onClick={async () => {
                      try {

                        
                        setLinkError("");
                        setQrInput("");
                          const full = await fetchOrder(o._id);
                        setCurrentTable({
                          _id: full.tableId,
                          name: (o as any).tableName || `Mesa ${String(o.tableId).slice(-4)}`,
                          status: full.status,
                          currentOrderId: full._id,
                        } as any);
                        setPayTotals({
                          subtotal: Number(full?.totals?.subtotal || 0),
                          tax: Number(full?.totals?.tax || 0),
                        });
                        // Reset método y descuento para no arrastrar valores
                        setPayMethod("Efectivo");
                        setDiscountKind("none");
                        setDiscountRate(0);
                        setEmployeeName("");
                        // Reset pagos
                        setCashGiven("");
                        setCardBank("");
                        setCardType("");
                        setTxRef("");
                        setTxPayer("");
                        setTxBank("");
                        setTxAmount("");
                        setUseBuddyCoins(false);
                        setBuddyCoinsToRedeem("");
                      } catch (e) {
                        console.error(e);
                      }
                    }}
                  >
                    <div className="font-semibold">
                      {(o as any).tableName || `Mesa ${String(o.tableId).slice(-4)}`}
                    </div>
                    <div className="text-sm opacity-70">
                      Items: {o.items?.reduce((a: number, it: any) => a + (it.qty || 0), 0) ?? 0}
                    </div>
                    <div className="text-sm">Subtotal: {money(totalSinPropina)}</div>

                    {currentTable?.currentOrderId === o._id && (
                      <button
                        className="btn btn-ghost mt-3 w-full"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePrintBill();
                        }}
                      >
                        Imprimir cuenta
                      </button>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Bloque: Descuento de empleado */}
            <div className="mb-4 rounded-xl border bg-gray-50 p-3">
              <div className="mb-2 text-sm font-semibold">Descuento</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className={`tip-pill ${discountKind === "none" ? "active" : ""}`}
                  onClick={() => {
                    setDiscountKind("none");
                    setDiscountRate(0);
                  }}
                >
                  0%
                </button>
                <button
                  className={`tip-pill ${discountKind === "emp10" ? "active" : ""}`}
                  onClick={() => {
                    setDiscountKind("emp10");
                    setDiscountRate(0.1);
                  }}
                >
                  10%
                </button>
                <button
                  className={`tip-pill ${discountKind === "emp20" ? "active" : ""}`}
                  onClick={() => {
                    setDiscountKind("emp20");
                    setDiscountRate(0.2);
                  }}
                >
                  20%
                </button>
                <button
                  className={`tip-pill ${discountKind === "emp25" ? "active" : ""}`}
                  onClick={() => {
                    setDiscountKind("emp25");
                    setDiscountRate(0.25);
                  }}
                >
                  25%
                </button>

                <input
                  className="ml-auto min-w-[220px] flex-1 rounded-lg border p-2 text-sm"
                  placeholder="Empleado (opcional)"
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                />
              </div>

              <div className="mt-3 grid grid-cols-2 text-sm">
                <div>Subtotal</div>
                <div className="text-right">{money(payTotals.subtotal)}</div>
                <div className="text-red-700">- Descuento {discountRate ? `(${Math.round(discountRate*100)}%)` : ""}</div>
                <div className="text-right text-red-700">- {money(discountAmount)}</div>
                <div className="font-semibold">Total con descuento</div>
                <div className="text-right font-semibold">{money(discountedSubtotal)}</div>
              </div>
            </div>

            {linkedUser && (
  <div className="mb-4 rounded-xl border bg-gray-50 p-3">
    <div className="mb-2 text-sm font-semibold">BuddyCoins</div>

    <div className="mb-3 text-sm text-gray-700">
      Disponibles: <span className="font-semibold">{availableBuddyCoins}</span>
      {" • "}
      Equivalen a: <span className="font-semibold">{money(availableBuddyCoins / 2)}</span>
    </div>

    <div className="flex flex-wrap items-center gap-3">
      <label className="inline-flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={useBuddyCoins}
          onChange={(e) => {
            const checked = e.target.checked;
            setUseBuddyCoins(checked);
            if (!checked) setBuddyCoinsToRedeem("");
          }}
        />
        <span>Usar BuddyCoins</span>
      </label>

      <input
        type="number"
        min={0}
        step={1}
        disabled={!useBuddyCoins || !linkedUser}
        className="w-44 rounded-lg border p-2 text-sm disabled:opacity-50"
        placeholder="Coins a usar"
        value={buddyCoinsToRedeem}
        onChange={(e) => {
          const val = e.target.value === "" ? "" : Number(e.target.value);
          setBuddyCoinsToRedeem(val);
        }}
      />

      <button
        type="button"
        className="btn btn-ghost"
        disabled={!useBuddyCoins || maxBuddyCoinsUsable <= 0}
        onClick={() => setBuddyCoinsToRedeem(maxBuddyCoinsUsable)}
      >
        Usar máximo
      </button>
    </div>

    <div className="mt-3 grid grid-cols-2 text-sm">
      <div>Máximo usable</div>
      <div className="text-right">{maxBuddyCoinsUsable} BC</div>

      <div>- Descuento BuddyCoins</div>
      <div className="text-right text-green-700">
        - {money(buddyDiscountAmount)}
      </div>

      <div className="font-semibold">Total final</div>
      <div className="text-right font-semibold">{money(totalDue)}</div>
    </div>
  </div>
)}

            {/* Selector método */}
            <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-4">
              <button
                className={`btn ${payMethod === "Efectivo" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setPayMethod("Efectivo")}
              >
                <Wallet className="mr-2" /> Efectivo
              </button>
              <button
                className={`btn ${payMethod === "Tarjeta" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setPayMethod("Tarjeta")}
              >
                <CreditCard className="mr-2" /> Tarjeta
              </button>
              <button
                className={`btn ${payMethod === "Transferencia" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => {
                  setPayMethod("Transferencia");
                  setTxAmount(round2(totalDue));
                }}
              >
                <Banknote className="mr-2" /> Transferencia
              </button>

              <button
                  className={`btn ${payMethod === "Mixto" ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => setPayMethod("Mixto")}
                >
                  <CreditCard className="mr-2" /> Mixto
                </button>


              {/* Total + Abrir cajón */}
              <div className="flex items-stretch gap-2">
                <div className="btn grow cursor-default">
                  Total a pagar: <span className="ml-2 font-semibold">{money(totalDue)}</span>
                </div>
                <button className="btn btn-ghost" onClick={() => openCashDrawer()}>
                  <Banknote className="mr-2" /> Abrir cajón
                </button>
              </div>
            </div>

            {/* Formularios por método */}
            {payMethod === "Efectivo" && (
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <label className="text-sm font-medium">Recibido</label>
                  <input
                    type="number"
                    min={0}
                    className="mt-1 w-full rounded-lg border p-2"
                    value={cashGiven}
                    onChange={(e) => setCashGiven(e.target.value === "" ? "" : Number(e.target.value))}
                  />
                </div>
                <div className="md:col-span-2 flex items-end">
                  <div className="rounded-lg bg-gray-50 px-4 py-3">
                    Cambio: <span className="font-semibold">{money(change)}</span>
                  </div>
                </div>
              </div>
            )}

            {payMethod === "Tarjeta" && (
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <label className="text-sm font-medium">Banco</label>
                  <input
                    className="mt-1 w-full rounded-lg border p-2"
                    value={cardBank}
                    onChange={(e) => setCardBank(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Tipo</label>
                  <select
                    className="mt-1 w-full rounded-lg border p-2"
                    value={cardType}
                    onChange={(e) => setCardType(e.target.value as any)}
                  >
                    <option value="">Selecciona…</option>
                    <option value="Débito">Débito</option>
                    <option value="Crédito">Crédito</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Referencia</label>
                  <input
                    className="mt-1 w-full rounded-lg border p-2"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                  />
                </div>
              </div>
            )}

            {payMethod === "Transferencia" && (
              <div className="grid gap-3 md:grid-cols-4">
                <div>
                  <label className="text-sm font-medium">Titular</label>
                  <input
                    className="mt-1 w-full rounded-lg border p-2"
                    value={txPayer}
                    onChange={(e) => setTxPayer(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Banco</label>
                  <input
                    className="mt-1 w-full rounded-lg border p-2"
                    value={txBank}
                    onChange={(e) => setTxBank(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Monto</label>
                  <input
                    type="number"
                    min={0}
                    className="mt-1 w-full rounded-lg border bg-gray-100 p-2 text-gray-700"
                    value={txAmount}
                    readOnly
                  />
                  <div className="mt-1 text-[11px] text-gray-500">
                    En transferencia el monto debe coincidir exactamente con el total.
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium">Referencia</label>
                  <input
                    className="mt-1 w-full rounded-lg border p-2"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                  />
                </div>
              </div>
            )}

            {payMethod === "Mixto" && (
                <div className="grid gap-3 md:grid-cols-4">
                  <div>
                    <label className="text-sm font-medium">Efectivo recibido</label>
                    <input
                      type="number"
                      min={0}
                      className="mt-1 w-full rounded-lg border p-2"
                      value={cashGiven}
                      onChange={(e) => setCashGiven(e.target.value === "" ? "" : Number(e.target.value))}
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Monto a tarjeta</label>
                    <input
                      type="number"
                      min={0}
                      className="mt-1 w-full rounded-lg border p-2"
                      value={cardAmount}
                      onChange={(e) => setCardAmount(e.target.value === "" ? "" : Number(e.target.value))}
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Banco</label>
                    <input
                      className="mt-1 w-full rounded-lg border p-2"
                      value={cardBank}
                      onChange={(e) => setCardBank(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Tipo</label>
                    <select
                      className="mt-1 w-full rounded-lg border p-2"
                      value={cardType}
                      onChange={(e) => setCardType(e.target.value as any)}
                    >
                      <option value="">Selecciona…</option>
                      <option value="Débito">Débito</option>
                      <option value="Crédito">Crédito</option>
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <label className="text-sm font-medium">Referencia</label>
                    <input
                      className="mt-1 w-full rounded-lg border p-2"
                      value={txRef}
                      onChange={(e) => setTxRef(e.target.value)}
                    />
                    {/* Resumen */}
                    <div className="mt-3 rounded-lg bg-gray-50 px-4 py-3 text-sm">
                      {(() => {
                        const cg = Number(cashGiven || 0);
                        const ca = Number(cardAmount || 0);
                        const faltante = +(Math.max(0, totalDue - ca)).toFixed(2);
                        const cambio = +(Math.max(0, cg - faltante)).toFixed(2);
                        const suma = +(cg + ca).toFixed(2);
                        return (
                          <div className="space-y-1">
                            <div>Total: <b>{money(totalDue)}</b></div>
                            <div>Recibido (efectivo + tarjeta): <b>{money(suma)}</b></div>
                            <div>Se cubre en efectivo: <b>{money(faltante)}</b></div>
                            <div>Cambio: <b>{money(cambio)}</b></div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}


            {/* Acciones */}
            <div className="mt-4 flex gap-2">
              <button
                className="btn btn-primary disabled:opacity-50"
                onClick={handlePay}
                disabled={!currentTable?.currentOrderId}
              >
                Aplicar pago
              </button>

              <button className="btn btn-ghost" onClick={() => setTab("mesas")}>
                Cancelar
              </button>

              <button className="btn btn-ghost ml-auto" onClick={() => openCashDrawer()}>
                <Banknote className="mr-2" /> Abrir cajón
              </button>

              <button
                onClick={purgeGhost}
                className="rounded bg-red-500 px-3 py-1 text-white hover:bg-red-600"
              >
                Limpiar mesas fantasma
              </button>
              <button
                onClick={forceVoidOpen}
                className="rounded bg-red-600 px-3 py-2 text-white hover:bg-red-700"
                title="Anula todas las órdenes abiertas (forzar) y libera mesas"
              >
                Anular abiertas (forzar)
              </button>
            </div>
          </section>
        )}

        {/* Clientes (placeholder) */}
        {tab === "clientes" && (
          <section className="card p-4">
            <h2 className="mb-3 text-xl font-semibold">Clientes</h2>
            <p className="opacity-70">MVP: alta y eventos desde API (UI por agregar).</p>
          </section>
        )}

        {/* Corte */}
        {tab === "corte" && (
          <>
            <CortePage />
            {/* Botón flotante para abrir cajón en Corte */}
            <button
              className="fixed bottom-6 right-6 btn btn-primary shadow-soft"
              onClick={() => openCashDrawer()}
              title="Abrir cajón de efectivo"
            >
              <Banknote className="mr-2" /> Abrir cajón
            </button>
          </>
        )}

        {tab === "reportes" && <ReportesTab />}

        {tab === "promos" && <PromosTab />}
      </main>

      {/* Modal anular ítem (admin) */}
      {voidIdx !== null && currentTable?.currentOrderId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setVoidIdx(null)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-2 text-lg font-semibold">Anular ítem</h3>
            <p className="mb-4 text-sm text-gray-600">
              Vas a anular <strong>{lockedItems[voidIdx]?.name}</strong>. Esta acción se registrará en el historial.
            </p>

            <label className="text-sm font-medium">Clave de administrador</label>
            <input
              type="password"
              className="mt-1 w-full rounded-lg border p-2"
              value={voidPass}
              onChange={(e) => setVoidPass(e.target.value)}
              placeholder="••••••••"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") confirmVoid();
              }}
            />
            {voidError && <div className="mt-2 text-sm text-red-600">{voidError}</div>}

            <div className="mt-4 flex gap-2">
              <button
                className="btn btn-primary flex-1 disabled:opacity-50"
                onClick={confirmVoid}
                disabled={voidLoading}
              >
                {voidLoading ? "Anulando…" : "Sí, anular"}
              </button>
              <button className="btn btn-ghost" onClick={() => setVoidIdx(null)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}


            {/* ✅ Modal: Iniciar usuario por QR */}
      {linkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !linkLoading && setLinkOpen(false)}
        >
          <div
            className="relative w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-2 text-lg font-semibold">Iniciar usuario</h3>
<p className="mb-4 text-sm text-gray-600">
  Escanea el QR del cliente. El scanner lo pegará aquí automáticamente.
</p>

<label className="text-sm font-medium">QR del cliente</label>
<input
  ref={qrRef}
  className="mt-1 w-full rounded-lg border p-2 text-sm"
  placeholder="(Escanea aquí)"
  value={qrInput}
  onChange={(e) => {
  let v = e.target.value;

  // 🔥 corregir en tiempo real lo que mete el scanner
  v = v.replace(/^lc\?user>/, "lc_user:");

  setQrInput(v);
}}
  autoFocus
  onKeyDown={(e) => {
    if (e.key === "Enter") submitQrLink();
  }}
  disabled={linkLoading}
/>

            {linkError && <div className="mt-2 text-sm text-red-600">{linkError}</div>}

            <div className="mt-4 flex gap-2">
              <button
                className="btn btn-primary flex-1 disabled:opacity-50"
                onClick={() => submitQrLink()}
                disabled={linkLoading || !qrInput.trim()}
              >
                {linkLoading ? "Vinculando…" : "Vincular"}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setLinkOpen(false)}
                disabled={linkLoading}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}

/* =========================================================================
   App principal: decide cuál pantalla mostrar según la URL
   ========================================================================= */
export default function App() {
  const path = typeof window !== "undefined" ? window.location.pathname : "/";
  const isClient = path.replace(/\/+$/, "") === "/dashboard_cliente";
  return isClient ? <CustomerDisplay /> : <StaffApp />;
}
