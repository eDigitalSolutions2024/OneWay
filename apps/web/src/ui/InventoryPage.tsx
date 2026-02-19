// apps/web/src/pages/InventoryPage.tsx
import React, { useEffect, useMemo,  useRef, useState } from 'react'
import InventorySuppliesTab from './InventorySuppliesTab'
import InventoryEntriesTab from '../pages/InventoryEntriesTab'

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000'
const CATEGORIES = ['Bebidas', 'Desayunos', 'Comidas', 'Postres', 'General'] as const
const ADMIN_PIN = '1313' // puedes mover a ENV y solo mostrar leyenda

type RecipeItem = { itemId?: string; name: string; qty: number; unit?: string }

type RecipeResolved = {
  itemId?: string
  name: string
  qty: number
  unit?: string
  linked?: boolean
  linkedStock?: number | null
  linkedMin?: number | null
}


type Product = {
  _id: string
  name: string
  category: string
  price: number
  stock: number
  minStock: number
  maxStock: number
  showInMenu?: boolean
  ingredients?: RecipeItem[]
  recipeResolved?: RecipeResolved[] // (si tu backend sigue devolviendo este nombre)
  ingredientsResolved?: any[]       // (si también lo devuelves, opcional)

  buildable?: number
  bottlenecks?: { productId?: string; reach: number }[]

  reorder?: boolean
  _dirty?: boolean
  _saving?: boolean
}

type InventoryItem = {
  _id: string
  name: string
  unit: string
  stockQty: number
  minStockQty: number
  avgCost?: number
  category?: string
  active?: boolean
}

type SortKey = 'name' | 'category' | 'price' | 'stock' | 'minStock' | 'maxStock'

export default function InventoryPage() {
  const [list, setList] = useState<Product[]>([])
  const [tab, setTab] = useState<'productos' | 'insumos' | 'entradas'>('productos')
  const [loading, setLoading] = useState(false)

  // form alta
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>('General')
  const [price, setPrice] = useState<string>('')

  // labels (stock / min / max con título)
  const [stock, setStock] = useState<string>('0')
  const [minStock, setMinStock] = useState<string>('0')
  const [maxStock, setMaxStock] = useState<string>('0')
  const [showInMenu, setShowInMenu] = useState<boolean>(true)

  // receta (alta)
  const [recipe, setRecipe] = useState<RecipeItem[]>([])
  const addRecipeRow = () => setRecipe(r => [...r, { name: '', qty: 1, unit: '' }])
  const updateRecipe = (i: number, patch: Partial<RecipeItem>) =>
    setRecipe(r => r.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))
  const removeRecipe = (i: number) => setRecipe(r => r.filter((_, idx) => idx !== i))

  // filtros / orden
  const [q, setQ] = useState('')
  const [filterCat, setFilterCat] = useState<string>('TODAS')
  const [onlyReorder, setOnlyReorder] = useState(false)
  const [onlyHidden, setOnlyHidden] = useState(false) // 👈 solo insumos (ocultos del menú)
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  // modales
  const [recipeTarget, setRecipeTarget] = useState<Product | null>(null)
  const [stockTarget, setStockTarget] = useState<Product | null>(null)

  // expandibles de insumos
  const [openInsumos, setOpenInsumos] = useState<Set<string>>(new Set())

  const [insumos, setInsumos] = useState<InventoryItem[]>([])


  async function fetchInsumos() {
    try {
      const r = await fetch(`${API}/inventory/insumos`)
      const data = await r.json()
      setInsumos((data || []).filter((x: any) => x?.active !== false))
    } catch (e) {
      console.error(e)
      // no alert para no molestar, pero si quieres lo ponemos
    }
  }

  function toggleInsumos(id: string) {
    setOpenInsumos(prev => {
      const s = new Set(prev)
      if (s.has(id)) s.delete(id)
      else s.add(id)
      return s
    })
  }
  async function exportLowStockCSVFromAPI() {
    try {
      const r = await fetch(`${API}/inventory/low-stock/export`);
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        alert(data?.error || 'No se pudo generar el CSV');
        return;
      }

      const blob = await r.blob();
      // intentar usar el nombre del archivo del header
      const disp = r.headers.get('Content-Disposition') || '';
      let filename = 'reorden.csv';
      const m = /filename\*?=(?:UTF-8'')?["']?([^"';\n]+)["']?/i.exec(disp);
      if (m) filename = decodeURIComponent(m[1]);

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert('Error de red al descargar el CSV');
    }
  }

  async function fetchProducts() {
    setLoading(true)
    try {
      const r = await fetch(`${API}/inventory/products`)
      const data = await r.json()
      setList((data || []).map((p: Product) => ({ ...p, _dirty: false, _saving: false })))
    } catch (e) {
      console.error(e)
      alert('No se pudo cargar inventario')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { 
    fetchProducts() 
    fetchInsumos()
  }, [])

  async function createProduct(e: React.FormEvent) {
    e.preventDefault()
    try {
      const payload = {
        name,
        category,
        price: Number(price || 0),
        stock: Number(stock || 0),
        minStock: Number(minStock || 0),
        maxStock: Number(maxStock || 0),
        showInMenu,

        // ✅ unificado: receta siempre en ingredients
        ingredients: recipe
          .filter(i => i.itemId && Number(i.qty) > 0)
          .map(i => ({
            itemId: i.itemId,
            qty: Number(i.qty),
            // opcional (si tu backend lo ignora no pasa nada)
            unit: (i.unit || '').trim(),
            name: (i.name || '').trim(),
          })),
      }


      const r = await fetch(`${API}/inventory/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      const data = await r.json()
      if (!r.ok) return alert(data?.error || 'No se pudo crear el producto')

      // reset form
      setName(''); setCategory('General'); setPrice(''); setStock('0'); setMinStock('0'); setMaxStock('0'); setRecipe([])
      setShowInMenu(true)

      // add to table
      setList(prev => [{ ...data, _dirty: false, _saving: false }, ...prev])

      // refrescar menú de ORDEN
      window.dispatchEvent(new CustomEvent('menu:refresh'))
    } catch (e) {
      console.error(e)
      alert('Error al crear producto')
    }
  }

  // ---------- edición inline ----------
  function patchRowLocal(id: string, patch: Partial<Product>) {
    setList(prev => prev.map(p => p._id === id ? { ...p, ...patch, _dirty: true } : p))
  }

  async function saveRow(id: string) {
    setList(prev => prev.map(p => p._id === id ? { ...p, _saving: true } : p))
    try {
      const row = list.find(p => p._id === id)
      if (!row) return

      const payload = {
        name: row.name,
        category: row.category,
        price: Number(row.price) || 0,
        minStock: Number(row.minStock) || 0,
        maxStock: Number(row.maxStock) || 0,
        showInMenu: row.showInMenu !== false
      }

      const r = await fetch(`${API}/inventory/products/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
      const data = await r.json()
      if (!r.ok) {
        console.error(data)
        alert(data?.error || 'No se pudo guardar cambios')
        setList(prev => prev.map(p => p._id === id ? { ...p, _saving: false } : p))
        return
      }

      setList(prev => prev.map(p =>
        p._id === id ? { ...p, ...data, _dirty: false, _saving: false } : p
      ))

      window.dispatchEvent(new CustomEvent('menu:refresh'))
    } catch (e) {
      console.error(e)
      alert('Error guardando cambios')
      setList(prev => prev.map(p => p._id === id ? { ...p, _saving: false } : p))
    }
  }

  const lowStock = useMemo(() => list.filter(p => (p.stock ?? 0) <= (p.minStock ?? 0)), [list])

  const filteredSorted = useMemo(() => {
    let arr = [...list]

    // filtro búsqueda
    const qn = q.trim().toLowerCase()
    if (qn) {
      arr = arr.filter(p =>
        p.name.toLowerCase().includes(qn) ||
        (p.category || '').toLowerCase().includes(qn)
      )
    }

    // filtro categoría
    if (filterCat !== 'TODAS') {
      arr = arr.filter(p => (p.category || '') === filterCat)
    }

    // solo reorden
    if (onlyReorder) {
      arr = arr.filter(p => (p.stock ?? 0) <= (p.minStock ?? 0))
    }

    // solo ocultos (insumos)
    if (onlyHidden) {
      arr = arr.filter(p => p.showInMenu === false)
    }

    // ordenar
    arr.sort((a: any, b: any) => {
      const A = a[sortKey] ?? ''
      const B = b[sortKey] ?? ''
      const cmp = (typeof A === 'string' ? A.localeCompare(B) : A - B)
      return sortDir === 'asc' ? cmp : -cmp
    })

    return arr
  }, [list, q, filterCat, onlyReorder, onlyHidden, sortKey, sortDir])

  // ===== Modales =====
function RecipeModal({ product, onClose }: { product: Product, onClose: () => void }) {
  // util para buscar sin tildes
  const norm = (s: string) =>
    String(s || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();

  // estado de filas (igual que ya tenías)
 const [rows, setRows] = useState<RecipeItem[]>(
  (Array.isArray((product as any).ingredientsResolved) && (product as any).ingredientsResolved.length
    ? (product as any).ingredientsResolved.map((r: any) => ({
        itemId: String(r.itemId || ''),
        name: r.name || '',
        qty: Number(r.qty || 1),
        unit: r.unit || '',
      }))
    : [{ itemId: undefined, name: '', qty: 1, unit: '' }]
  )
);


  const add = () => setRows(r => [...r, { name: '', qty: 1, unit: '' }]);
  const upd = (i: number, patch: Partial<RecipeItem>) =>
    setRows(r => r.map((x, idx) => idx === i ? { ...x, ...patch } : x));
  const del = (i: number) => setRows(r => r.filter((_, idx) => idx !== i));

  // refs para enfocar "Cantidad" al seleccionar insumo
  const qtyRefs = useRef<(HTMLInputElement | null)[]>([]);

  // --- Combobox con búsqueda dentro del dropdown ---
  function PickProductSelect({
    value,
    onPick,
  }: {
    value?: string; // aquí será itemId del insumo
    onPick: (iid?: string, nameOverride?: string) => void;
  }) {
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState("");
    const [sort, setSort] = useState<"asc" | "desc">("asc");
    const [onlyActive, setOnlyActive] = useState(true); // opcional: mostrar solo activos
    const wrapRef = useRef<HTMLDivElement>(null);

    // cerrar al click fuera
    useEffect(() => {
      const onDoc = (e: MouseEvent) => {
        if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
      };
      document.addEventListener("mousedown", onDoc);
      return () => document.removeEventListener("mousedown", onDoc);
    }, []);

    const options = useMemo(() => {
      let arr = [...insumos];

      // (opcional) solo activos
      if (onlyActive) arr = arr.filter((x) => x?.active !== false);

      if (q.trim()) {
        const nq = norm(q);
        arr = arr.filter(
          (x) => norm(x.name).includes(nq) || norm(x.category || "").includes(nq)
        );
      }

      arr.sort((a, b) =>
        sort === "asc"
          ? String(a.name).localeCompare(String(b.name))
          : String(b.name).localeCompare(String(a.name))
      );

      return arr;
    }, [insumos, q, onlyActive, sort]);

    const selName = value ? insumos.find((x) => x._id === value)?.name || "" : "";

    function pick(iid?: string) {
      if (!iid) {
        onPick(undefined, "");
      } else {
        const found = insumos.find((x) => x._id === iid);
        onPick(iid, found?.name || "");
      }
      // reset del filtro y cerrar
      setQ("");
      setOpen(false);
    }

    return (
      <div className="relative" ref={wrapRef}>
        <button
          type="button"
          className="w-full rounded border p-2 text-left bg-white"
          onClick={() => setOpen((o) => !o)}
        >
          {selName || "(Selecciona insumo)"}
          <span className="float-right opacity-60">▾</span>
        </button>

        {open && (
          <div className="absolute z-50 mt-1 w-full rounded-lg border bg-white p-2 shadow-xl">
            <div className="mb-2 flex items-center gap-2">
              <input
                className="flex-1 rounded border p-2 text-sm"
                placeholder="Buscar insumo…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoFocus
              />

              <label className="inline-flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={onlyActive}
                  onChange={(e) => setOnlyActive(e.target.checked)}
                />
                Activos
              </label>

              <button
                type="button"
                className="rounded border px-2 py-1 text-xs"
                title="Orden A–Z / Z–A"
                onClick={() => setSort((s) => (s === "asc" ? "desc" : "asc"))}
              >
                {sort === "asc" ? "↑ A–Z" : "↓ Z–A"}
              </button>
            </div>

            <div className="max-h-60 overflow-auto rounded border" role="listbox" aria-label="Opciones">
              <div
                className="cursor-pointer px-2 py-1 text-sm hover:bg-gray-100"
                onClick={() => pick(undefined)}
              >
                (Sin insumo)
              </div>

              {options.map((x) => (
                <div
                  key={x._id}
                  className="cursor-pointer px-2 py-1 text-sm hover:bg-gray-100"
                  onClick={() => pick(x._id)}
                >
                  {x.name}
                  <span className="text-xs text-gray-500">
                    {" "}
                    • {x.unit}
                    {typeof x.stockQty === "number" ? ` • stock: ${x.stockQty}` : ""}
                  </span>
                </div>
              ))}

              {options.length === 0 && (
                <div className="px-2 py-2 text-sm text-gray-500">Sin resultados</div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }


  async function save() {
    try {
      const payload = {
        ingredients: rows
          .filter(i => i.itemId && Number(i.qty) > 0)
          .map(i => ({
            itemId: i.itemId,
            qty: Number(i.qty),
          })),
      };

      const r = await fetch(`${API}/inventory/products/${product._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await r.json();
      if (!r.ok) return alert(data?.error || 'No se pudo guardar receta');
      await fetchProducts();
      onClose();
    } catch (e) {
      console.error(e);
      alert('Error guardando receta');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-3xl rounded-2xl bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Receta de: {product.name}</h3>
          <button className="btn-ghost" onClick={onClose}>Cerrar</button>
        </div>

        <div className="space-y-2">
          {rows.map((row, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-12">
              {/* ⬇️ SELECT con búsqueda/orden */}
              <div className="md:col-span-4">
                <PickProductSelect
                  value={row.itemId}
                  onPick={(iid, pickedName) => {
                    // al seleccionar un insumo, también ponemos la unidad default del insumo
                    const unit = iid ? (insumos.find(x => x._id === iid)?.unit || row.unit) : row.unit;
                    upd(i, { itemId: iid, name: iid ? (pickedName || row.name) : row.name, unit });
                    setTimeout(() => qtyRefs.current[i]?.focus(), 0);
                  }}
                />

              </div>

              {/* Nombre libre */}
              <input
                className="md:col-span-4 rounded border p-2"
                placeholder="Nombre del insumo"
                value={row.name}
                onChange={e => upd(i, { name: e.target.value })}
              />

              {/* Cantidad */}
              <input
                ref={el => (qtyRefs.current[i] = el)}
                className="md:col-span-2 rounded border p-2"
                type="number" step="0.01" min="0"
                placeholder="Cantidad"
                value={row.qty}
                onChange={e => upd(i, { qty: Number(e.target.value) })}
              />

              {/* Unidad */}
              <input
                className="md:col-span-1 rounded border p-2"
                placeholder="Unidad"
                value={row.unit || ''}
                onChange={e => upd(i, { unit: e.target.value })}
              />
              <button className="md:col-span-1 btn-ghost" onClick={() => del(i)}>Quitar</button>
            </div>
          ))}
          <button className="btn-ghost" onClick={add}>+ Agregar insumo</button>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" onClick={save}>Guardar receta</button>
        </div>
      </div>
    </div>
  );
}



  function StockModal({ product, onClose }: { product: Product, onClose: () => void }) {
    const [pin, setPin] = useState('')
    const [abs, setAbs] = useState<number | ''>(product.stock ?? 0)

    async function save() {
      if (!pin) return alert('Ingresa el PIN de administrador')
      try {
        const payload: any = { pin }
        if (abs !== '' && !Number.isNaN(Number(abs))) payload.absolute = Number(abs)
        else return alert('Cantidad inválida')

        const r = await fetch(`${API}/inventory/products/${product._id}/stock`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
        const data = await r.json()
        if (!r.ok) return alert(data?.error || 'No se pudo ajustar el stock')

        setList(prev => prev.map(p => p._id === product._id ? { ...p, ...data } : p))
        onClose()
      } catch (e) {
        console.error(e)
        alert('Error ajustando stock')
      }
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
        <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-semibold">Ajustar stock — {product.name}</h3>
            <button className="btn-ghost" onClick={onClose}>Cerrar</button>
          </div>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-gray-600">PIN de administrador</label>
              <input
                type="password"
                className="mt-1 w-full rounded border p-2"
                placeholder="****"
                value={pin}
                onChange={e => setPin(e.target.value)}
              />
              {/*<div className="text-xs text-gray-500 mt-1">Usa {ADMIN_PIN} por ahora.</div>*/}
            </div>
            <div>
              <label className="text-xs text-gray-600">Nuevo stock absoluto</label>
              <input
                type="number" min={0}
                className="mt-1 w-full rounded border p-2"
                value={abs}
                onChange={e => setAbs(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn-ghost" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary" onClick={save}>Guardar</button>
          </div>
        </div>
      </div>
    )
  }

  // Mini-tabla de insumos por producto (usa recipeResolved del backend)
  function InsumosRow({ p }: { p: Product }) {
    const rows = (p.ingredientsResolved as any[]) || p.recipeResolved || []
    const total = Number.isFinite(p.buildable) ? p.buildable : 0
    const cuello = (p.bottlenecks && p.bottlenecks.length) ? p.bottlenecks[0].reach : undefined

    if (!rows.length) {
      return (
        <div className="rounded-lg border p-3 text-sm text-gray-600">
          Este producto no tiene receta registrada.
        </div>
      )
    }

    return (
      <div className="rounded-lg border p-3">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-600">
                <th className="py-1">Insumo</th>
                <th className="py-1 text-right">Qty x venta</th>
                <th className="py-1">Unidad</th>
                <th className="py-1 text-right">Stock insumo</th>
                <th className="py-1 text-right">Alcance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const linked = !!r.linked
                const stk = linked ? (r.linkedStock ?? 0) : undefined
                const reach = linked && r.qty > 0 ? Math.floor((stk || 0) / r.qty) : undefined
                const warnLow = linked && typeof stk === 'number' && typeof r.linkedMin === 'number' && stk <= (r.linkedMin || 0)
                return (
                  <tr key={i} className="border-t">
                    <td className="py-1">
                      {r.name}
                      {!linked && <span className="ml-2 rounded bg-gray-200 px-2 py-0.5 text-[10px] text-gray-700">no vinculado</span>}
                      {warnLow && <span className="ml-2 rounded bg-yellow-100 px-2 py-0.5 text-[10px] text-yellow-800">reorden</span>}
                    </td>
                    <td className="py-1 text-right">{r.qty}</td>
                    <td className="py-1">{r.unit || ''}</td>
                    <td className="py-1 text-right">{linked ? (stk ?? 0) : '—'}</td>
                    <td className="py-1 text-right">{linked ? (reach ?? 0) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-2 text-sm">
          <strong>Alcance total:</strong>{' '}
          {total}
          {typeof cuello === 'number' && (
            <span className="ml-2 text-gray-500">(cuello de botella: {cuello})</span>
          )}
        </div>
      </div>
    )
  }

  return (


    <div className="card p-4">
      <h2 className="mb-3 text-xl font-semibold">Inventario</h2>

            {/* Tabs */}
            <div className="mb-4 flex gap-2">
              <button
                type="button"
                className={`rounded-lg border px-3 py-2 text-sm ${
                  tab === 'productos' ? 'bg-black text-white' : 'bg-white'
                }`}
                onClick={() => setTab('productos')}
              >
                Productos
              </button>

              <button
                type="button"
                className={`rounded-lg border px-3 py-2 text-sm ${
                  tab === 'insumos' ? 'bg-black text-white' : 'bg-white'
                }`}
                onClick={() => setTab('insumos')}
              >
                Insumos
              </button>

              <button 
                type="button" 
                className={`rounded-lg border px-3 py-2 text-sm 
                  ${tab === 'entradas' ? 'bg-black text-white' : 'bg-white'
                }`} 
                onClick={() => setTab('entradas')}>
                  Entradas
              </button>

            </div>

            


            {tab === 'productos' && (
              <>
                {/* Filtros / búsqueda / orden */}
                <div className="mb-4 grid gap-2 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <input
                      className="w-full rounded-lg border p-2"
                      placeholder="Buscar por nombre o categoría…"
                      value={q}
                      onChange={e => setQ(e.target.value)}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <select
                      className="w-full rounded-lg border p-2"
                      value={filterCat}
                      onChange={e => setFilterCat(e.target.value)}
                    >
                      <option value="TODAS">Todas las categorías</option>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="md:col-span-2 flex items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input id="onlyReorder" type="checkbox" checked={onlyReorder} onChange={e => setOnlyReorder(e.target.checked)} />
                      Solo reorden
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input id="onlyHidden" type="checkbox" checked={onlyHidden} onChange={e => setOnlyHidden(e.target.checked)} />
                      Solo insumos (ocultos)
                    </label>
                  </div>
                  
                  <div className="md:col-span-3 flex gap-2">
                    <select className="w-full rounded-lg border p-2" value={sortKey} onChange={e => setSortKey(e.target.value as SortKey)}>
                      <option value="name">Ordenar por: Nombre</option>
                      <option value="category">Categoría</option>
                      <option value="price">Precio</option>
                      <option value="stock">Stock</option>
                      <option value="minStock">Mínimo</option>
                      <option value="maxStock">Máximo</option>
                    </select>
                    <button
                      className="rounded border px-3"
                      title="Cambiar dirección"
                      onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}
                    >
                      {sortDir === 'asc' ? '↑' : '↓'}
                    </button>
                  </div>
                </div>

                {/* Alta */}
                <form onSubmit={createProduct} className="grid gap-3 md:grid-cols-12 mb-6">
                  <div className="md:col-span-3">
                    <label className="text-xs font-medium text-gray-600">Nombre</label>
                    <input className="mt-1 w-full rounded-lg border p-2" value={name} onChange={e => setName(e.target.value)} required />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-gray-600">Categoría</label>
                    <select className="mt-1 w-full rounded-lg border p-2" value={category} onChange={e => setCategory(e.target.value)}>
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-gray-600">Precio</label>
                    <input type="number" min="0" step="0.01" className="mt-1 w-full rounded-lg border p-2"
                          value={price} onChange={e => setPrice(e.target.value)} required />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-gray-600">Stock inicial</label>
                    <input type="number" min="0" className="mt-1 w-full rounded-lg border p-2"
                          value={stock} onChange={e => setStock(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-600">Mínimo</label>
                    <input type="number" min="0" className="mt-1 w-full rounded-lg border p-2"
                          value={minStock} onChange={e => setMinStock(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-600">Máximo</label>
                    <input type="number" min="0" className="mt-1 w-full rounded-lg border p-2"
                          value={maxStock} onChange={e => setMaxStock(e.target.value)} />
                  </div>

                  {/* Mostrar en menú */}
                  <div className="md:col-span-2 flex items-end">
                    <label className="inline-flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={showInMenu} onChange={e => setShowInMenu(e.target.checked)} />
                      Mostrar en menú
                    </label>
                  </div>

                  <div className="md:col-span-12">
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-gray-600">Receta (insumos del producto)</label>
                      <button type="button" className="btn-ghost" onClick={addRecipeRow}>+ Agregar insumo</button>
                    </div>

                    {recipe.length === 0 && (
                      <div className="rounded-lg border p-3 text-sm text-gray-500">Sin insumos. (opcional)</div>
                    )}

                    {recipe.map((row, i) => (
                      <div key={i} className="mb-2 grid gap-2 md:grid-cols-12">
                        <select
                          className="md:col-span-4 rounded-lg border p-2"
                          value={row.itemId || ''}
                          onChange={e => {
                            const iid = e.target.value || undefined
                            const found = insumos.find(x => x._id === iid)

                            // al elegir un insumo: setea itemId, nombre y unidad por defecto
                            updateRecipe(i, {
                              itemId: iid,
                              name: iid && found ? found.name : row.name,
                              unit: iid && found ? found.unit : row.unit,
                            })
                          }}
                        >
                          <option value="">(Selecciona insumo)</option>
                          {insumos.map(x => (
                            <option key={x._id} value={x._id}>
                              {x.name} {x.unit ? `• ${x.unit}` : ''}
                            </option>
                          ))}
                        </select>

                        <input className="md:col-span-4 rounded-lg border p-2" placeholder="Insumo (ej. Pan)"
                              value={row.name} onChange={e => updateRecipe(i, { name: e.target.value })} />
                        <input className="md:col-span-2 rounded-lg border p-2" placeholder="Cantidad" type="number" min="0" step="0.01"
                              value={row.qty} onChange={e => updateRecipe(i, { qty: Number(e.target.value) })} />
                        <input className="md:col-span-1 rounded-lg border p-2" placeholder="Unidad (pz, g, ml)"
                              value={row.unit || ''} onChange={e => updateRecipe(i, { unit: e.target.value })} />
                        <button type="button" className="md:col-span-1 btn-ghost" onClick={() => removeRecipe(i)}>Quitar</button>
                      </div>
                    ))}
                  </div>

                  <div className="md:col-span-2">
                    <button className="btn btn-primary w-full mt-2 md:mt-6">Guardar</button>
                  </div>
                </form>

                {/* Alertas */}
                {lowStock.length > 0 && (
                  <div className="mb-4 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm">
                    <strong>Reorden:</strong> {lowStock.length} producto(s) con existencias en o por debajo del mínimo.
                  </div>
                )}
                {/* Exportar (CSV desde el servidor) */}
                <div className="mb-3 flex items-center gap-2">
                  <button
                    className="btn btn-ghost"
                    onClick={exportLowStockCSVFromAPI}
                    title="Descarga un CSV con todos los productos en reorden"
                  >
                    Exportar reorden (Excel)
                  </button>
                  <span className="text-xs text-gray-500">Generado por el servidor</span>
                </div>

                {/* Tabla */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-600">
                        <th className="py-2">Producto</th>
                        <th className="py-2">Categoría</th>
                        <th className="py-2">Precio</th>
                        <th className="py-2">Stock</th>
                        <th className="py-2">Mín.</th>
                        <th className="py-2">Máx.</th>
                        <th className="py-2">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading && <tr><td colSpan={7} className="py-3">Cargando…</td></tr>}
                      {!loading && filteredSorted.length === 0 && <tr><td colSpan={7} className="py-3">Sin productos.</td></tr>}
                      {filteredSorted.map(p => (
                        <React.Fragment key={p._id}>
                          <tr className="border-t align-middle">
                            {/* Nombre editable */}
                            <td className="py-2">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  className="rounded border px-2 py-0.5"
                                  title="Ver insumos"
                                  onClick={() => toggleInsumos(p._id)}
                                >
                                  {openInsumos.has(p._id) ? '−' : '+'}
                                </button>
                                <input
                                  className="w-full rounded border px-2 py-1"
                                  value={p.name}
                                  onChange={(e) => patchRowLocal(p._id, { name: e.target.value })}
                                  onBlur={() => p._dirty && saveRow(p._id)}
                                />
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                {p.reorder && (
                                  <span className="rounded bg-yellow-100 px-2 py-0.5 text-xs text-yellow-800">Reorden</span>
                                )}
                                {Number.isFinite(p.buildable) && (
                                  <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                                    Alcance total: {p.buildable}
                                  </span>
                                )}
                                {p._saving && <span className="text-xs text-gray-500">Guardando…</span>}
                                {p._dirty && !p._saving && <span className="text-xs text-amber-600">Sin guardar</span>}
                              </div>
                            </td>

                            {/* Categoría editable */}
                            <td className="py-2">
                              <select
                                className="rounded border px-2 py-1"
                                value={p.category || ''}
                                onChange={(e) => patchRowLocal(p._id, { category: e.target.value })}
                                onBlur={() => p._dirty && saveRow(p._id)}
                              >
                                <option value="">(Sin categoría)</option>
                                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                              </select>
                            </td>

                            {/* Precio editable */}
                            <td className="py-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="w-28 rounded border px-2 py-1 text-right"
                                value={Number(p.price ?? 0)}
                                onChange={(e) => patchRowLocal(p._id, { price: e.target.value === '' ? 0 : Number(e.target.value) })}
                                onBlur={() => p._dirty && saveRow(p._id)}
                              />
                            </td>

                            {/* STOCK solo lectura (ajuste vía modal) */}
                            <td className="py-2">
                              <input
                                type="number"
                                value={p.stock}
                                readOnly
                                className="w-24 rounded border px-2 py-1 bg-gray-50 text-gray-700"
                                title="El stock se actualiza automáticamente al cobrar"
                              />
                            </td>

                            {/* Min / Max editables */}
                            <td className="py-2">
                              <input
                                type="number"
                                min="0"
                                className="w-20 rounded border px-2 py-1"
                                value={Number(p.minStock ?? 0)}
                                onChange={(e) => patchRowLocal(p._id, { minStock: e.target.value === '' ? 0 : Number(e.target.value) })}
                                onBlur={() => p._dirty && saveRow(p._id)}
                              />
                            </td>

                            <td className="py-2">
                              <input
                                type="number"
                                min="0"
                                className="w-20 rounded border px-2 py-1"
                                value={Number(p.maxStock ?? 0)}
                                onChange={(e) => patchRowLocal(p._id, { maxStock: e.target.value === '' ? 0 : Number(e.target.value) })}
                                onBlur={() => p._dirty && saveRow(p._id)}
                              />
                            </td>

                            {/* Acciones: Receta / Ajustar stock / Menú */}
                            <td className="py-2">
                              <div className="flex flex-wrap items-center gap-3">
                                <button className="rounded border px-2 py-1" onClick={() => setRecipeTarget(p)}>
                                  Receta
                                </button>
                                <button
                                  className="rounded border px-2 py-1"
                                  onClick={() => setStockTarget(p)}
                                  title="Ajustar stock con PIN"
                                >
                                  Ajustar stock
                                </button>

                                <label className="inline-flex items-center gap-1 text-xs">
                                  <input
                                    type="checkbox"
                                    checked={p.showInMenu !== false}
                                    onChange={(e)=>patchRowLocal(p._id,{ showInMenu: e.target.checked })}
                                    onBlur={()=>p._dirty && saveRow(p._id)}
                                  />
                                  Menú
                                </label>
                              </div>
                            </td>
                          </tr>

                          {/* Fila expandible de insumos */}
                          {openInsumos.has(p._id) && (
                            <tr>
                              <td colSpan={7} className="bg-gray-50 p-3">
                                <InsumosRow p={p} />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Modales */}
                {recipeTarget && <RecipeModal product={recipeTarget} onClose={() => setRecipeTarget(null)} />}
                {stockTarget && <StockModal product={stockTarget} onClose={() => setStockTarget(null)} />}

              </>
            )}    

                  {tab === 'insumos' && <InventorySuppliesTab onChanged={fetchInsumos}/>}

                  {tab === 'entradas' && <InventoryEntriesTab onChanged={fetchInsumos} />}

    </div>


  )
}
