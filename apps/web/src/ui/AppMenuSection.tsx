import React, { useEffect, useMemo, useState } from "react";

type AppMenuOptionDoc = {
  _id: string;
  kind: "milk" | "temp" | "flavor";
  label: string;
  active: boolean;
  sortOrder: number;
  extraPrice: number;
};


type AppMenuChoice = {
  label: string;
  extraPrice: number;
};

type AppMenuOptions = {
  milk?: { enabled: boolean; choices: AppMenuChoice[] };
  temp?: { enabled: boolean; choices: AppMenuChoice[] };
  flavors?: { enabled: boolean; choices: AppMenuChoice[]; multiple?: boolean };
};

type AppMenuItem = {
  _id: string;
  title: string;
  description?: string;
  category?: string;
  price?: number;
  imageUrl?: string;
  active?: boolean;
  options?: AppMenuOptions; // ✅ NUEVO
  createdAt?: string;
  updatedAt?: string;
};

/*const MILK_CHOICES = ["Entera", "Light", "Deslactosada", "Almendra", "Avena"] as const;
const TEMP_CHOICES = ["Caliente", "Frío"] as const;
const FLAVOR_CHOICES = [
  "Vainilla",
  "Chocolate",
  "Fresa",
  "Oreo",
  "Moka",
  "Caramelo",
  "Mazapán",
  "Plátano",
] as const;
*/
const API = import.meta.env.VITE_API_URL;
const POS_KEY = import.meta.env.VITE_POS_API_KEY;

// 👇 si tu backend usa otra ruta, cambia esto:
const BASE = `${API}/api/app-menu`;

/*function isHttpUrl(s: string) {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}*/

function toDisplayUrl(p: AppMenuItem) {
  if (!p.imageUrl) return "";
  return /^https?:\/\//i.test(p.imageUrl) ? p.imageUrl : `${API}${p.imageUrl}`;
}

async function uploadAppMenuImage(file: File) {
  const fd = new FormData();
  fd.append("image", file);

  const res = await fetch(`${API}/api/uploads/promo-image`, {
    method: "POST",
    headers: { "x-api-key": POS_KEY },
    body: fd,
  });

  const raw = await res.text(); // 👈 siempre captura respuesta
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch {}

  if (!res.ok) {
    throw new Error(data?.detail || data?.error || raw || `HTTP ${res.status}`);
  }
  if (!data?.imageUrl) throw new Error("UPLOAD_NO_URL");
  return data.imageUrl as string;
}

function setLocalPreviewFromFile(file: File, setPreview: (s: string) => void) {
  const url = URL.createObjectURL(file);
  setPreview(url);
}

const APP_CATEGORIES = ["Bebidas", "Desayunos", "Comidas", "Postres", "General"] as const;
type AppCategory = (typeof APP_CATEGORIES)[number];

function mapLabelsToChoices(
  labels: string[],
  catalog: AppMenuOptionDoc[]
): AppMenuChoice[] {
  const seen = new Set<string>();

  return labels
    .map((label) => String(label || "").trim())
    .filter(Boolean)
    .filter((label) => {
      const key = label.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((label) => {
      const found = catalog.find((o) => o.label === label);
      return {
        label,
        extraPrice: Number(found?.extraPrice ?? 0),
      };
    });
}
function toggleChoice(
  setter: React.Dispatch<React.SetStateAction<string[]>>,
  value: string
) {
  setter((prev) =>
    prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]
  );
}

export default function AppMenuSection() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<AppMenuItem[]>([]);
  const [q, setQ] = useState("");

  // ----- Crear -----
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [title, setTitle] = useState("");
 
  const [price, setPrice] = useState<number | "">("");
  const [description, setDescription] = useState("");
 const [createFile, setCreateFile] = useState<File | null>(null);
const [createPreview, setCreatePreview] = useState("");
const [createUploading, setCreateUploading] = useState(false);
const [createUploadedUrl, setCreateUploadedUrl] = useState("");
  const [active, setActive] = useState(true);

  // ----- Editar -----
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState("");
  const [category, setCategory] = useState<AppCategory>("Comidas");
const [editCategory, setEditCategory] = useState<AppCategory>("Comidas");

  
  const [editPrice, setEditPrice] = useState<number | "">("");
  const [editDescription, setEditDescription] = useState("");
  const [editActive, setEditActive] = useState(true);


const [editFile, setEditFile] = useState<File | null>(null);
const [editPreview, setEditPreview] = useState("");
const [editUploading, setEditUploading] = useState(false);
const [editUploadedUrl, setEditUploadedUrl] = useState("");
const [editCurrentUrl, setEditCurrentUrl] = useState("");

const [createMilkEnabled, setCreateMilkEnabled] = useState(false);
const [createMilkChoices, setCreateMilkChoices] = useState<string[]>([]);

const [createTempEnabled, setCreateTempEnabled] = useState(false);
const [createTempChoices, setCreateTempChoices] = useState<string[]>([]);

const [editMilkEnabled, setEditMilkEnabled] = useState(false);
const [editMilkChoices, setEditMilkChoices] = useState<string[]>([]);

const [editTempEnabled, setEditTempEnabled] = useState(false);
const [editTempChoices, setEditTempChoices] = useState<string[]>([]);

const [createFlavorsEnabled, setCreateFlavorsEnabled] = useState(false);
const [createFlavorChoices, setCreateFlavorChoices] = useState<string[]>([]);
const [createFlavorsMultiple, setCreateFlavorsMultiple] = useState(false);

const [editFlavorsEnabled, setEditFlavorsEnabled] = useState(false);
const [editFlavorChoices, setEditFlavorChoices] = useState<string[]>([]);
const [editFlavorsMultiple, setEditFlavorsMultiple] = useState(false);
  

const [milkCatalog, setMilkCatalog] = useState<AppMenuOptionDoc[]>([]);
const [tempCatalog, setTempCatalog] = useState<AppMenuOptionDoc[]>([]);
const [flavorCatalog, setFlavorCatalog] = useState<AppMenuOptionDoc[]>([]);


const [catalogOpen, setCatalogOpen] = useState(false);
const [catalogKind, setCatalogKind] = useState<"milk" | "temp" | "flavor">("milk");
const [catalogLabel, setCatalogLabel] = useState("");
const [catalogSaving, setCatalogSaving] = useState(false);

const [catalogExtraPrice, setCatalogExtraPrice] = useState<number | "">("");

  async function fetchMenu() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(BASE, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ([]));
      if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
      setItems([]);
      setError("No se pudo cargar el menú de la app.");
    } finally {
      setLoading(false);
    }
  }


  async function fetchCatalog() {
  try {
    const headers: Record<string, string> = {};
    if (POS_KEY) headers["x-api-key"] = String(POS_KEY);

    const [milkRes, tempRes, flavorRes] = await Promise.all([
      fetch(`${API}/api/app-menu-options?kind=milk&active=true`, { headers, cache: "no-store" }),
      fetch(`${API}/api/app-menu-options?kind=temp&active=true`, { headers, cache: "no-store" }),
      fetch(`${API}/api/app-menu-options?kind=flavor&active=true`, { headers, cache: "no-store" }),
    ]);

    const milk = await milkRes.json().catch(() => []);
    const temp = await tempRes.json().catch(() => []);
    const flav = await flavorRes.json().catch(() => []);

    setMilkCatalog(Array.isArray(milk) ? milk : []);
    setTempCatalog(Array.isArray(temp) ? temp : []);
    setFlavorCatalog(Array.isArray(flav) ? flav : []);
  } catch (e) {
    console.error(e);
    setMilkCatalog([]);
    setTempCatalog([]);
    setFlavorCatalog([]);
  }
}

async function createCatalogOption() {
  const label = catalogLabel.trim();
  if (!label) return alert("Escribe un nombre para la opción.");

  setCatalogSaving(true);
  try {
    const res = await fetch(`${API}/api/app-menu-options`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": String(POS_KEY || ""),
      },
      body: JSON.stringify({
        kind: catalogKind,
        label,
        active: true,
        sortOrder: 0,
        extraPrice: catalogExtraPrice === "" ? 0 : Number(catalogExtraPrice),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

    setCatalogLabel("");
    setCatalogExtraPrice("");
    await fetchCatalog();
  } catch (e: any) {
    console.error(e);
    alert(`No se pudo crear la opción: ${e?.message || "Error"}`);
  } finally {
    setCatalogSaving(false);
  }
}

async function disableCatalogOption(id: string) {
  try {
    const res = await fetch(`${API}/api/app-menu-options/${id}`, {
      method: "DELETE",
      headers: {
        "x-api-key": String(POS_KEY || ""),
      },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

    await fetchCatalog();
  } catch (e: any) {
    console.error(e);
    alert(`No se pudo desactivar la opción: ${e?.message || "Error"}`);
  }
}


async function updateCatalogOption(
  id: string,
  patch: { label?: string; extraPrice?: number; active?: boolean; sortOrder?: number }
) {
  try {
    const res = await fetch(`${API}/api/app-menu-options/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": String(POS_KEY || ""),
      },
      body: JSON.stringify(patch),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

    await fetchCatalog();
  } catch (e: any) {
    console.error(e);
    alert(`No se pudo actualizar la opción: ${e?.message || "Error"}`);
  }
}

  useEffect(() => {
    fetchMenu();
    fetchCatalog();
  }, []);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter((x) => {
      return (
        (x.title || "").toLowerCase().includes(t) ||
        (x.description || "").toLowerCase().includes(t) ||
        (x.category || "").toLowerCase().includes(t)
      );
    });
  }, [items, q]);

  function clearCreateImage() {
  setCreateFile(null);
  setCreatePreview("");
  setCreateUploadedUrl("");
}

function clearEditImageSelection() {
  setEditFile(null);
  setEditPreview("");
  setEditUploadedUrl("");
}


  async function createItem() {
  if (!title.trim()) return alert("Título es requerido.");
    if (createFlavorsEnabled && createFlavorChoices.length === 0)
  return alert("Selecciona al menos un sabor.");

  if (createUploading) return alert("Espera a que termine de subir la imagen.");
  if (createFile && !createUploadedUrl) return alert("Seleccionaste imagen pero no se subió.");

  const p = price === "" ? undefined : Number(price);
  if (p != null && (!Number.isFinite(p) || p < 0)) return alert("Precio inválido.");

  const finalImageUrl = createUploadedUrl || undefined;


  // ✅ options solo para Bebidas
if (category === "Bebidas") {
  if (createMilkEnabled && createMilkChoices.length === 0)
    return alert("Selecciona al menos un tipo de leche.");
  if (createTempEnabled && createTempChoices.length === 0)
    return alert("Selecciona al menos una opción de temperatura.");
}

const options: AppMenuOptions = {
  ...(category === "Bebidas"
    ? {
        milk: {
          enabled: createMilkEnabled,
          choices: mapLabelsToChoices(createMilkChoices, milkCatalog),
        },
        temp: {
          enabled: createTempEnabled,
          choices: mapLabelsToChoices(createTempChoices, tempCatalog),
        },
      }
    : {}),
  flavors: {
    enabled: createFlavorsEnabled,
    choices: mapLabelsToChoices(createFlavorChoices, flavorCatalog),
    multiple: createFlavorsMultiple,
  },
};

// si NO hay nada habilitado, no mandes options
const hasAnyOptionEnabled =
  (options.milk?.enabled || false) ||
  (options.temp?.enabled || false) ||
  (options.flavors?.enabled || false);

const finalOptions = hasAnyOptionEnabled ? options : undefined;


  setCreating(true);
  try {
    const res = await fetch(BASE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": String(POS_KEY || ""),
      },
      body: JSON.stringify({
        title: title.trim(),
        category: category.trim() || undefined,
        price: p,
        description: description.trim() || undefined,
        imageUrl: finalImageUrl,
        active,
        options: finalOptions,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

    // limpiar
    setTitle("");
    setCategory("Comidas");
    setPrice("");
    setDescription("");
    setActive(true);
    clearCreateImage();
    setCreateMilkEnabled(false);
setCreateMilkChoices(["Entera"]);
setCreateTempEnabled(false);
setCreateTempChoices(["Caliente", "Frío"]);
setCreateFlavorsEnabled(false);
setCreateFlavorChoices([]);
setCreateFlavorsMultiple(false);
    setCreateOpen(false);
    await fetchMenu();
  } catch (e: any) {
    console.error(e);
    alert(`No se pudo crear: ${e?.message || "Error"}`);
  } finally {
    setCreating(false);
  }
}

  function normalizeCat(raw?: string): AppCategory {
  const v = String(raw || "").trim().toLowerCase();
  if (["comida", "comidas"].includes(v)) return "Comidas";
  if (["bebida", "bebidas"].includes(v)) return "Bebidas";
  if (["desayuno", "desayunos"].includes(v)) return "Desayunos";
  if (["postre", "postres"].includes(v)) return "Postres";
  return "General";
}

function openEdit(p: AppMenuItem) {
  setEditId(p._id);
  setEditTitle(p.title || "");

  const cat = normalizeCat(p.category);
  setEditCategory(cat);

  const opt = p.options || {};

  // ✅ Sabores (aplica para cualquier categoría)
 
  setEditFlavorsEnabled(!!opt.flavors?.enabled);
setEditFlavorChoices(
  Array.isArray(opt.flavors?.choices)
    ? opt.flavors!.choices.map((c: any) =>
        typeof c === "string" ? c : c.label
      )
    : []
);
setEditFlavorsMultiple(!!opt.flavors?.multiple);

  // ✅ Opciones de bebida
  if (cat === "Bebidas") {
    setEditMilkEnabled(!!opt.milk?.enabled);
setEditMilkChoices(
  Array.isArray(opt.milk?.choices)
    ? opt.milk!.choices.map((c: any) =>
        typeof c === "string" ? c : c.label
      )
    : []
);

setEditTempEnabled(!!opt.temp?.enabled);
setEditTempChoices(
  Array.isArray(opt.temp?.choices)
    ? opt.temp!.choices.map((c: any) =>
        typeof c === "string" ? c : c.label
      )
    : ["Caliente", "Frío"]
);
  } else {
    setEditMilkEnabled(false);
    setEditMilkChoices([]);
    setEditTempEnabled(false);
    setEditTempChoices([]);
  }

  setEditPrice(Number.isFinite(Number(p.price)) ? Number(p.price) : "");
  setEditDescription(p.description || "");
  setEditActive(p.active !== false);

  setEditCurrentUrl(p.imageUrl || "");
  setEditPreview(p.imageUrl ? toDisplayUrl(p) : "");

  clearEditImageSelection();

  setEditOpen(true);
  setCreateOpen(false);
}

  function closeEdit() {
  setEditOpen(false);
  setEditId(null);
  setEditTitle("");
  setEditCategory("Comidas");
  setEditPrice("");
  setEditDescription("");
  setEditActive(true);
setEditFlavorsEnabled(false);
setEditFlavorChoices([]);
setEditFlavorsMultiple(false);
  setEditCurrentUrl("");
  clearEditImageSelection();
  setEditMilkEnabled(false);
setEditMilkChoices([]);
setEditTempEnabled(false);
setEditTempChoices([]);
}

  async function saveEdit() {
  if (!editId) return;
  if (!editTitle.trim()) return alert("Título es requerido.");
  if (editUploading) return alert("Espera a que termine de subir la imagen.");

  const p = editPrice === "" ? undefined : Number(editPrice);
  if (p != null && (!Number.isFinite(p) || p < 0)) return alert("Precio inválido.");

  setEditing(true);
  try {
    const patch: any = {
      title: editTitle.trim(),
      category: editCategory.trim() || undefined,
      price: p,
      description: editDescription.trim() || undefined,
      active: editActive,
    };



if (editFlavorsEnabled && editFlavorChoices.length === 0)
  return alert("Selecciona al menos un sabor.");


if (editCategory === "Bebidas") {
  if (editMilkEnabled && editMilkChoices.length === 0)
    return alert("Selecciona al menos un tipo de leche.");

  if (editTempEnabled && editTempChoices.length === 0)
    return alert("Selecciona al menos una opción de temperatura.");
}


patch.options = {
  ...(editCategory === "Bebidas"
    ? {
        milk: {
          enabled: editMilkEnabled,
          choices: mapLabelsToChoices(editMilkChoices, milkCatalog),
        },
        temp: {
          enabled: editTempEnabled,
          choices: mapLabelsToChoices(editTempChoices, tempCatalog),
        },
      }
    : {}),
  flavors: {
    enabled: editFlavorsEnabled,
    choices: mapLabelsToChoices(editFlavorChoices, flavorCatalog),
    multiple: editFlavorsMultiple,
  },
};

// si nada está habilitado, bórralo
const hasAny =
  (patch.options.milk?.enabled || false) ||
  (patch.options.temp?.enabled || false) ||
  (patch.options.flavors?.enabled || false);

if (!hasAny) patch.options = undefined;

    const nextImageUrl =
      editUploadedUrl ? editUploadedUrl : (editCurrentUrl.trim() ? editCurrentUrl.trim() : undefined);

    patch.imageUrl = nextImageUrl;

    const res = await fetch(`${BASE}/${editId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": String(POS_KEY || ""),
      },
      body: JSON.stringify(patch),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

    await fetchMenu();
    closeEdit();
  } catch (e: any) {
    console.error(e);
    alert(`No se pudo actualizar: ${e?.message || "Error"}`);
  } finally {
    setEditing(false);
  }
}

  async function disableItem(id: string) {
    if (!window.confirm("¿Eliminar/Desactivar este item?")) return;
    try {
      const res = await fetch(`${BASE}/${id}`, {
        method: "DELETE",
        headers: { "x-api-key": String(POS_KEY || "") },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);
      await fetchMenu();
    } catch (e: any) {
      console.error(e);
      alert(`No se pudo eliminar: ${e?.message || "Error"}`);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Menú App (Ordena y recoge)</h2>
          <div className="text-sm text-gray-500">Este menú lo consumirá LondonBuddy.</div>
        </div>

        <div className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar item…"
            className="w-full rounded border p-2 sm:w-72"
          />

          <button
            onClick={() => setCreateOpen((s) => !s)}
            className="rounded-xl border px-3 py-2"
          >
            {createOpen ? "Cerrar" : "Nuevo platillo"}
          </button>

          <button
            onClick={fetchMenu}
            className="rounded-xl bg-black px-3 py-2 text-white"
            disabled={loading}
          >
            {loading ? "Cargando..." : "Actualizar"}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{error}</div>
      )}

      <div className="mb-2 text-sm text-gray-600">
        Registros: <b>{filtered.length}</b>
      </div>

      {/* ✅ Crear */}
      {createOpen && (
        <div className="mb-4 rounded-2xl border bg-white p-4 shadow-sm">
          <div className="mb-3 text-base font-semibold">Crear platillo</div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Título *</label>
              <input
                className="mt-1 w-full rounded border p-2"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Latte vainilla"
                disabled={creating}
              />
            </div>

            <div>
  <label className="text-sm font-medium">Categoría</label>
  <select
    className="mt-1 w-full rounded border p-2"
    value={category}
    onChange={(e) => {
  const next = e.target.value as AppCategory;
  setCategory(next);

  // reset “Opciones para Bebida” cuando cambias de categoría
  if (next !== "Bebidas") {
    setCreateMilkEnabled(false);
    setCreateMilkChoices(["Entera"]);
    setCreateTempEnabled(false);
    setCreateTempChoices(["Caliente", "Frío"]);
  }
}}
    disabled={creating}
  >
    {APP_CATEGORIES.map((c) => (
      <option key={c} value={c}>{c}</option>
    ))}
  </select>
</div>

{category === "Bebidas" && (
  <div className="md:col-span-2 rounded-xl border p-3">
    <div className="mb-2 text-sm font-semibold">Opciones para Bebida</div>

    {/* Leche */}
    <div className="mb-3">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={createMilkEnabled}
          onChange={(e) => setCreateMilkEnabled(e.target.checked)}
          disabled={creating}
        />
        Pedir tipo de leche
      </label>

      {createMilkEnabled && (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {milkCatalog.map((o) => (
  <label key={o._id} className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={createMilkChoices.includes(o.label)}
      onChange={() => toggleChoice(setCreateMilkChoices, o.label)}
      disabled={creating}
    />
    {o.label}
  </label>
))}
        </div>
      )}
    </div>

    {/* Temp */}
    <div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={createTempEnabled}
          onChange={(e) => setCreateTempEnabled(e.target.checked)}
          disabled={creating}
        />
        Pedir caliente / frío
      </label>

      {createTempEnabled && (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tempCatalog.map((o) => (
  <label key={o._id} className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={createTempChoices.includes(o.label)}
onChange={() => toggleChoice(setCreateTempChoices, o.label)}
      disabled={creating}
    />
    {o.label}
  </label>
))}
        </div>
      )}
    </div>
  </div>
)}

{/* ✅ Sabores (aplica para cualquier categoría) */}
<div className="md:col-span-2 rounded-xl border p-3">
  <div className="mb-2 text-sm font-semibold">Sabores</div>

  <label className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={createFlavorsEnabled}
      onChange={(e) => setCreateFlavorsEnabled(e.target.checked)}
      disabled={creating}
    />
    Pedir sabor
  </label>

  {createFlavorsEnabled && (
    <>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={createFlavorsMultiple}
          onChange={(e) => setCreateFlavorsMultiple(e.target.checked)}
          disabled={creating}
        />
        Permitir más de un sabor
      </label>

      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {flavorCatalog.map((o) => (
  <label key={o._id} className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={createFlavorChoices.includes(o.label)}
onChange={() => toggleChoice(setCreateFlavorChoices, o.label)}
      disabled={creating}
    />
    {o.label}
  </label>
))}
      </div>
    </>
  )}
</div>


            <div>
              <label className="text-sm font-medium">Precio</label>
              <input
                type="number"
                min={0}
                className="mt-1 w-full rounded border p-2"
                value={price}
                onChange={(e) => setPrice(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder="Ej. 65"
                disabled={creating}
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-sm font-medium">Descripción</label>
              <textarea
                className="mt-1 w-full rounded border p-2"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Espresso doble con leche y vainilla."
                disabled={creating}
              />
            </div>

            <div className="md:col-span-2">
  <label className="text-sm font-medium">Imagen</label>

  <input
    type="file"
    accept="image/*"
    disabled={creating || createUploading}
    onChange={async (e) => {
      const f = e.target.files?.[0] || null;
      setCreateFile(f);
      setCreateUploadedUrl("");

      if (!f) {
        setCreatePreview("");
        return;
      }

      setLocalPreviewFromFile(f, setCreatePreview);

      setCreateUploading(true);
      try {
        const url = await uploadAppMenuImage(f);
        setCreateUploadedUrl(url);
        setCreatePreview(url);
      } catch (err: any) {
        console.error(err);
        alert(`No se pudo subir la imagen: ${err?.message || "Error"}`);
      } finally {
        setCreateUploading(false);
      }
    }}
  />

  {createPreview ? (
    <img src={createPreview} alt="preview" className="mt-3 h-40 w-full rounded-xl object-cover" />
  ) : (
    <div className="mt-1 text-xs text-gray-500">Selecciona una imagen.</div>
  )}

  {createUploadedUrl ? (
    <div className="mt-2 text-xs text-emerald-700">✅ Imagen subida.</div>
  ) : null}
</div>

            <div className="flex items-center gap-2">
              <input
                id="appmenu-active"
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                disabled={creating}
              />
              <label htmlFor="appmenu-active" className="text-sm">
                Activo
              </label>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              onClick={createItem}
              className="rounded-xl bg-black px-4 py-2 text-white disabled:opacity-50"
              disabled={creating}
            >
              {creating ? "Creando..." : "Guardar platillo"}
            </button>

            <button
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border px-4 py-2"
              disabled={creating}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* ✅ Editar */}
      {editOpen && (
        <div className="mb-4 rounded-2xl border bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="text-base font-semibold">Editar platillo</div>
            <button onClick={closeEdit} className="rounded-xl border px-3 py-1.5 text-sm">
              Cerrar
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Título *</label>
              <input
                className="mt-1 w-full rounded border p-2"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                disabled={editing}
              />
            </div>

            <div>
  <label className="text-sm font-medium">Categoría</label>
  <select
    className="mt-1 w-full rounded border p-2"
    value={editCategory}
    onChange={(e) => {
  const next = e.target.value as AppCategory;
  setEditCategory(next);

  if (next !== "Bebidas") {
    setEditMilkEnabled(false);
    setEditMilkChoices([]);
    setEditTempEnabled(false);
    setEditTempChoices([]);
  } else {
    // defaults al volver a Bebidas (opcional pero recomendado)
    if (editTempChoices.length === 0) setEditTempChoices(["Caliente", "Frío"]);
  }
}}
    disabled={editing}
  >
    {APP_CATEGORIES.map((c) => (
      <option key={c} value={c}>{c}</option>
    ))}
  </select>
</div>

{editCategory === "Bebidas" && (
  <div className="md:col-span-2 rounded-xl border p-3">
    <div className="mb-2 text-sm font-semibold">Opciones para Bebida</div>

    {/* Leche */}
    <div className="mb-3">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={editMilkEnabled}
          onChange={(e) => setEditMilkEnabled(e.target.checked)}
          disabled={editing}
        />
        Pedir tipo de leche
      </label>

      {editMilkEnabled && (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {milkCatalog.map((o) => (
  <label key={o._id} className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={editMilkChoices.includes(o.label)}
      onChange={() => toggleChoice(setEditMilkChoices, o.label)}
      disabled={editing}
    />
    {o.label}
  </label>
))}
        </div>
      )}
    </div>

    {/* Temp */}
    <div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={editTempEnabled}
          onChange={(e) => setEditTempEnabled(e.target.checked)}
          disabled={editing}
        />
        Pedir caliente / frío
      </label>

      {editTempEnabled && (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tempCatalog.map((o) => (
  <label key={o._id} className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={editTempChoices.includes(o.label)}
      onChange={() => toggleChoice(setEditTempChoices, o.label)}
      disabled={editing}
    />
    {o.label}
  </label>
))}
        </div>
      )}
    </div>
  </div>
)}

{/* ✅ Sabores (aplica para cualquier categoría) */}
<div className="md:col-span-2 rounded-xl border p-3">
  <div className="mb-2 text-sm font-semibold">Sabores</div>

  <label className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={editFlavorsEnabled}
      onChange={(e) => setEditFlavorsEnabled(e.target.checked)}
      disabled={editing}
    />
    Pedir sabor
  </label>

  {editFlavorsEnabled && (
    <>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={editFlavorsMultiple}
          onChange={(e) => setEditFlavorsMultiple(e.target.checked)}
          disabled={editing}
        />
        Permitir más de un sabor
      </label>

      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {flavorCatalog.map((o) => (
  <label key={o._id} className="flex items-center gap-2 text-sm">
    <input
      type="checkbox"
      checked={editFlavorChoices.includes(o.label)}
      onChange={() => toggleChoice(setEditFlavorChoices, o.label)}
      disabled={editing}
    />
    {o.label}
  </label>
))}
      </div>
    </>
  )}
</div>


            <div>
              <label className="text-sm font-medium">Precio</label>
              <input
                type="number"
                min={0}
                className="mt-1 w-full rounded border p-2"
                value={editPrice}
                onChange={(e) =>
                  setEditPrice(e.target.value === "" ? "" : Number(e.target.value))
                }
                disabled={editing}
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-sm font-medium">Descripción</label>
              <textarea
                className="mt-1 w-full rounded border p-2"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                disabled={editing}
              />
            </div>

            <div className="md:col-span-2">
  <label className="text-sm font-medium">Imagen</label>

  <input
    type="file"
    accept="image/*"
    disabled={editing || editUploading}
    onChange={async (e) => {
      const f = e.target.files?.[0] || null;
      setEditFile(f);
      setEditUploadedUrl("");

      if (!f) return;

      setLocalPreviewFromFile(f, setEditPreview);

      setEditUploading(true);
      try {
        const url = await uploadAppMenuImage(f);
        setEditUploadedUrl(url);
        setEditPreview(url);
      } catch (err: any) {
        console.error(err);
        alert(`No se pudo subir la imagen: ${err?.message || "Error"}`);
      } finally {
        setEditUploading(false);
      }
    }}
  />

  <button
    type="button"
    className="mt-2 rounded-xl border px-3 py-2 text-sm disabled:opacity-50"
    disabled={editing || editUploading}
    onClick={() => {
      setEditCurrentUrl("");
      clearEditImageSelection();
      setEditPreview("");
    }}
  >
    Quitar imagen
  </button>

  {editPreview ? (
    <img src={editPreview} alt="preview" className="mt-3 h-40 w-full rounded-xl object-cover" />
  ) : (
    <div className="mt-1 text-xs text-gray-500">Sin imagen</div>
  )}

  {editUploadedUrl ? (
    <div className="mt-2 text-xs text-emerald-700">
      ✅ Imagen nueva subida (se guardará al dar “Guardar cambios”).
    </div>
  ) : null}
</div>

            <div className="flex items-center gap-2">
              <input
                id="appmenu-edit-active"
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                disabled={editing}
              />
              <label htmlFor="appmenu-edit-active" className="text-sm">
                Activo
              </label>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              onClick={saveEdit}
              className="rounded-xl bg-black px-4 py-2 text-white disabled:opacity-50"
              disabled={editing}
            >
              {editing ? "Guardando..." : "Guardar cambios"}
            </button>

            <button onClick={closeEdit} className="rounded-xl border px-4 py-2" disabled={editing}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* ✅ Lista */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((p) => (
          <div key={p._id} className="rounded-2xl border bg-white p-3 shadow-sm">
            {p.imageUrl ? (
              <img
                src={toDisplayUrl(p)}
                alt={p.title}
                className="mb-2 h-36 w-full rounded-xl object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none";
                }}
              />
            ) : null}

            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold">{p.title}</div>
              <span
                className={[
                  "rounded px-2 py-0.5 text-xs font-semibold",
                  p.active === false ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700",
                ].join(" ")}
              >
                {p.active === false ? "INACTIVO" : "ACTIVO"}
              </span>
            </div>

            {p.category ? (
              <div className="mt-1 inline-flex rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                {p.category}
              </div>
            ) : null}

            {Number.isFinite(Number(p.price)) ? (
              <div className="mt-2 text-sm font-semibold">${Number(p.price).toFixed(2)}</div>
            ) : null}

            {p.description ? (
              <div className="mt-2 text-sm text-gray-700">{p.description}</div>
            ) : (
              <div className="mt-2 text-sm text-gray-400">Sin descripción</div>
            )}

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                onClick={() => openEdit(p)}
                className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                Editar
              </button>

              <button
                onClick={() => disableItem(p._id)}
                className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                Eliminar
              </button>
            </div>
          </div>
        ))}

        {!loading && filtered.length === 0 && (
          <div className="rounded-xl border p-4 text-sm text-gray-500 sm:col-span-2 lg:col-span-3">
            No hay items en el menú.
          </div>
        )}
      </div>


      <div className="mb-4 rounded-2xl border bg-white p-4 shadow-sm">
  <div className="mb-3 flex items-center justify-between gap-2">
    <div className="text-base font-semibold">Catálogo de opciones</div>
    <button
      type="button"
      onClick={() => setCatalogOpen((s) => !s)}
      className="rounded-xl border px-3 py-2 text-sm"
    >
      {catalogOpen ? "Cerrar catálogo" : "Gestionar catálogo"}
    </button>
  </div>

  {catalogOpen && (
    <>
      <div className="grid gap-3 md:grid-cols-4">
  <div>
    <label className="text-sm font-medium">Tipo</label>
    <select
      className="mt-1 w-full rounded border p-2"
      value={catalogKind}
      onChange={(e) =>
        setCatalogKind(e.target.value as "milk" | "temp" | "flavor")
      }
      disabled={catalogSaving}
    >
      <option value="milk">Leche</option>
      <option value="temp">Temperatura</option>
      <option value="flavor">Sabor</option>
    </select>
  </div>

  <div>
    <label className="text-sm font-medium">Nombre de la opción</label>
    <input
      className="mt-1 w-full rounded border p-2"
      value={catalogLabel}
      onChange={(e) => setCatalogLabel(e.target.value)}
      placeholder="Ej. Almendra, Frío, Vainilla..."
      disabled={catalogSaving}
    />
  </div>

  <div>
    <label className="text-sm font-medium">Costo extra</label>
    <input
      type="number"
      min={0}
      step="0.01"
      className="mt-1 w-full rounded border p-2"
      value={catalogExtraPrice}
      onChange={(e) =>
        setCatalogExtraPrice(e.target.value === "" ? "" : Number(e.target.value))
      }
      placeholder="0"
      disabled={catalogSaving}
    />
  </div>

  <div className="flex items-end">
    <button
      type="button"
      onClick={createCatalogOption}
      className="w-full rounded-xl bg-black px-4 py-2 text-white disabled:opacity-50"
      disabled={catalogSaving}
    >
      {catalogSaving ? "Guardando..." : "Agregar"}
    </button>
  </div>
</div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div>
          <div className="mb-2 text-sm font-semibold">Leches</div>
          <div className="space-y-2">
            {milkCatalog.map((o) => (
              <div
                key={o._id}
                className="flex items-center justify-between rounded border p-2 text-sm"
              >
                <div>
  <div>{o.label}</div>
  <div className="text-xs text-gray-500">
    Extra: ${Number(o.extraPrice || 0).toFixed(2)}
  </div>
</div>
                <button
                  type="button"
                  onClick={() => disableCatalogOption(o._id)}
                  className="rounded border px-2 py-1 text-xs"
                >
                  Desactivar
                </button>
              </div>
            ))}
            {milkCatalog.length === 0 && (
              <div className="text-xs text-gray-500">Sin opciones.</div>
            )}
          </div>
        </div>

        <div>
          <div className="mb-2 text-sm font-semibold">Temperaturas</div>
          <div className="space-y-2">
            {tempCatalog.map((o) => (
              <div
                key={o._id}
                className="flex items-center justify-between rounded border p-2 text-sm"
              >
                <div>
  <div>{o.label}</div>
  <div className="text-xs text-gray-500">
    Extra: ${Number(o.extraPrice || 0).toFixed(2)}
  </div>
</div>
                <button
                  type="button"
                  onClick={() => disableCatalogOption(o._id)}
                  className="rounded border px-2 py-1 text-xs"
                >
                  Desactivar
                </button>
              </div>
            ))}
            {tempCatalog.length === 0 && (
              <div className="text-xs text-gray-500">Sin opciones.</div>
            )}
          </div>
        </div>

        <div>
          <div className="mb-2 text-sm font-semibold">Sabores</div>
          <div className="space-y-2">
            {flavorCatalog.map((o) => (
              <div
                key={o._id}
                className="flex items-center justify-between rounded border p-2 text-sm"
              >
                <div>
  <div>{o.label}</div>
  <div className="text-xs text-gray-500">
    Extra: ${Number(o.extraPrice || 0).toFixed(2)}
  </div>
</div>
                <button
                  type="button"
                  onClick={() => disableCatalogOption(o._id)}
                  className="rounded border px-2 py-1 text-xs"
                >
                  Desactivar
                </button>
              </div>
            ))}
            {flavorCatalog.length === 0 && (
              <div className="text-xs text-gray-500">Sin opciones.</div>
            )}
          </div>
        </div>
      </div>
    </>
  )}
</div>
    </section>
  );
}
