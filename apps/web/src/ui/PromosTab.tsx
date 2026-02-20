// apps/web/src/ui/PromosTab.tsx
import React, { useEffect, useMemo, useState } from "react";
import AppMenuSection from "./AppMenuSection";
type Promo = {
  _id: string;
  title: string;
  description?: string;
  tag?: string;
  imageUrl?: string;
  active?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

const API = import.meta.env.VITE_API_URL; // ej: http://localhost:4000
const POS_KEY = import.meta.env.VITE_POS_API_KEY; // ej: papusito123

function isHttpUrl(s: string) {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function toDisplayUrl(p: Promo) {
  if (!p.imageUrl) return "";
  return /^https?:\/\//i.test(p.imageUrl) ? p.imageUrl : `${API}${p.imageUrl}`;
}

export default function PromosTab() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Promo[]>([]);
  const [q, setQ] = useState("");

  // ----- Crear promo -----
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imagePreview, setImagePreview] = useState<string>("");
  const [active, setActive] = useState(true);

  // ----- Editar promo -----
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState("");
  const [editTag, setEditTag] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editActive, setEditActive] = useState(true);

  const [editImageUrlInput, setEditImageUrlInput] = useState("");
  const [editImagePreview, setEditImagePreview] = useState<string>("");

  async function fetchPromos() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/api/promos`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);
      setItems(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error(e);
      setItems([]);
      setError("No se pudieron cargar las promociones.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPromos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter((p) => {
      const a = (p.title || "").toLowerCase();
      const b = (p.description || "").toLowerCase();
      const c = (p.tag || "").toLowerCase();
      return a.includes(t) || b.includes(t) || c.includes(t);
    });
  }, [items, q]);

  async function createPromo() {
    if (!title.trim()) return alert("Título es requerido.");

    const url = imageUrlInput.trim();
    if (url && !isHttpUrl(url)) {
      return alert("La URL de imagen no es válida (debe iniciar con http/https).");
    }

    setCreating(true);
    try {
      const res = await fetch(`${API}/api/promos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": POS_KEY,
        },
        body: JSON.stringify({
          title: title.trim(),
          tag: tag.trim() || undefined,
          description: description.trim() || undefined,
          imageUrl: url || undefined,
          active,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

      // limpiar
      setTitle("");
      setTag("");
      setDescription("");
      setActive(true);

      setImageUrlInput("");
      setImagePreview("");

      setCreateOpen(false);
      await fetchPromos();
    } catch (e: any) {
      console.error(e);
      alert(`No se pudo crear: ${e?.message || "Error"}`);
    } finally {
      setCreating(false);
    }
  }

  async function disablePromo(id: string) {
    try {
      const res = await fetch(`${API}/api/promos/${id}`, {
        method: "DELETE",
        headers: { "x-api-key": POS_KEY },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

      await fetchPromos();
    } catch (e: any) {
      console.error(e);
      alert(`No se pudo eliminar: ${e?.message || "Error"}`);
    }
  }

  function openEdit(p: Promo) {
    setEditId(p._id);
    setEditTitle(p.title || "");
    setEditTag(p.tag || "");
    setEditDescription(p.description || "");
    setEditActive(p.active !== false);

    // input = lo que está guardado (puede ser http o /uploads/..)
    setEditImageUrlInput(p.imageUrl || "");

    // preview = lo que se ve (si es /uploads, lo convertimos a URL completa)
    setEditImagePreview(toDisplayUrl(p));

    setEditOpen(true);
    setCreateOpen(false);
  }

  function closeEdit() {
    setEditOpen(false);
    setEditId(null);
    setEditTitle("");
    setEditTag("");
    setEditDescription("");
    setEditActive(true);
    setEditImageUrlInput("");
    setEditImagePreview("");
  }

  async function saveEdit() {
    if (!editId) return;
    if (!editTitle.trim()) return alert("Título es requerido.");

    const url = editImageUrlInput.trim();
    if (url && !isHttpUrl(url)) {
      // OJO: esto asume que SOLO aceptamos URLs http/https.
      // Si quieres permitir también rutas internas tipo /uploads/..., dímelo y lo ajusto.
      return alert("La URL de imagen no es válida (debe iniciar con http/https).");
    }

    setEditing(true);
    try {
      const patch: any = {
        title: editTitle.trim(),
        tag: editTag.trim() || undefined,
        description: editDescription.trim() || undefined,
        active: editActive,
      };

      // ✅ comportamiento: si borras la URL, se borra la imagen
      patch.imageUrl = url || undefined;

      const res = await fetch(`${API}/api/promos/${editId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": POS_KEY,
        },
        body: JSON.stringify(patch),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);

      await fetchPromos();
      closeEdit();
    } catch (e: any) {
      console.error(e);
      alert(`No se pudo actualizar: ${e?.message || "Error"}`);
    } finally {
      setEditing(false);
    }
  }

  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Promociones</h2>
        </div>

        <div className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar promo…"
            className="w-full rounded border p-2 sm:w-72"
          />

          <button
            onClick={() => setCreateOpen((s) => !s)}
            className="rounded-xl border px-3 py-2"
          >
            {createOpen ? "Cerrar" : "Nueva promo"}
          </button>

          <button
            onClick={fetchPromos}
            className="rounded-xl bg-black px-3 py-2 text-white"
            disabled={loading}
          >
            {loading ? "Cargando..." : "Actualizar"}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-2 text-sm text-gray-600">
        Registros: <b>{filtered.length}</b>
      </div>

      {createOpen && (
        <div className="mb-4 rounded-2xl border bg-white p-4 shadow-sm">
          <div className="mb-3 text-base font-semibold">Crear promoción</div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Título *</label>
              <input
                className="mt-1 w-full rounded border p-2"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. 2x1 en Lattes"
                disabled={creating}
              />
            </div>

            {/* Tag opcional
            <div>
              <label className="text-sm font-medium">Tag</label>
              <input
                className="mt-1 w-full rounded border p-2"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Ej. Martes / Combo"
                disabled={creating}
              />
            </div>
            */}

            <div className="md:col-span-2">
              <label className="text-sm font-medium">Descripción</label>
              <textarea
                className="mt-1 w-full rounded border p-2"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Todos los martes de 5pm a 7pm."
                disabled={creating}
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-sm font-medium">Imagen (URL)</label>

              <input
                type="url"
                className="mt-1 w-full rounded border p-2"
                placeholder="https://.../imagen.jpg"
                value={imageUrlInput}
                onChange={(e) => {
                  const v = e.target.value;
                  setImageUrlInput(v);
                  setImagePreview(v.trim());
                }}
                disabled={creating}
              />

              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="preview"
                  className="mt-3 h-40 w-full rounded-xl object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="mt-1 text-xs text-gray-500">
                  Pega una URL pública (http/https).
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="promo-active"
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                disabled={creating}
              />
              <label htmlFor="promo-active" className="text-sm">
                Activa
              </label>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              onClick={createPromo}
              className="rounded-xl bg-black px-4 py-2 text-white disabled:opacity-50"
              disabled={creating}
            >
              {creating ? "Creando..." : "Guardar promo"}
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

      {editOpen && (
        <div className="mb-4 rounded-2xl border bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="text-base font-semibold">Editar promoción</div>
            <button
              onClick={closeEdit}
              className="rounded-xl border px-3 py-1.5 text-sm"
              disabled={editing}
            >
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
                placeholder="Ej. 2x1 en Lattes"
                disabled={editing}
              />
            </div>

            {/* Tag opcional
            <div>
              <label className="text-sm font-medium">Tag</label>
              <input
                className="mt-1 w-full rounded border p-2"
                value={editTag}
                onChange={(e) => setEditTag(e.target.value)}
                placeholder="Ej. Martes / Combo"
                disabled={editing}
              />
            </div>
            */}

            <div className="md:col-span-2">
              <label className="text-sm font-medium">Descripción</label>
              <textarea
                className="mt-1 w-full rounded border p-2"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Ej. Todos los martes de 5pm a 7pm."
                disabled={editing}
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-sm font-medium">Imagen (URL)</label>

              <input
                type="url"
                className="mt-1 w-full rounded border p-2"
                placeholder="https://.../imagen.jpg"
                value={editImageUrlInput}
                onChange={(e) => {
                  const v = e.target.value;
                  setEditImageUrlInput(v);
                  setEditImagePreview(v.trim());
                }}
                disabled={editing}
              />

              {editImagePreview ? (
                <img
                  src={editImagePreview}
                  alt="preview"
                  className="mt-3 h-40 w-full rounded-xl object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="mt-1 text-xs text-gray-500">Sin imagen</div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="promo-edit-active"
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                disabled={editing}
              />
              <label htmlFor="promo-edit-active" className="text-sm">
                Activa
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

            <button
              onClick={closeEdit}
              className="rounded-xl border px-4 py-2"
              disabled={editing}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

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
                  p.active === false
                    ? "bg-red-50 text-red-700"
                    : "bg-emerald-50 text-emerald-700",
                ].join(" ")}
              >
                {p.active === false ? "INACTIVA" : "ACTIVA"}
              </span>
            </div>

            {p.tag ? (
              <div className="mt-1 inline-flex rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                {p.tag}
              </div>
            ) : null}

            {p.description ? (
              <div className="mt-2 text-sm text-gray-700">{p.description}</div>
            ) : (
              <div className="mt-2 text-sm text-gray-400">Sin descripción</div>
            )}

            <div className="mt-3 text-xs text-gray-500">
              {p.createdAt ? (
                <>Creada: {new Date(p.createdAt).toLocaleString()}</>
              ) : (
                <>ID: {p._id}</>
              )}
            </div>

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                onClick={() => openEdit(p)}
                className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50"
                title="Editar promo"
              >
                Editar
              </button>

              <button
                onClick={() => disablePromo(p._id)}
                className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50"
                title="Desactivar promo"
              >
                Eliminar
              </button>
            </div>
          </div>
        ))}

        {!loading && filtered.length === 0 && (
          <div className="rounded-xl border p-4 text-sm text-gray-500 sm:col-span-2 lg:col-span-3">
            No hay promociones.
          </div>
        )}
      </div>

      
<AppMenuSection />
    </section>
  );
}
