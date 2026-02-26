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

function toDisplayUrl(p: Promo) {
  if (!p.imageUrl) return "";
  return /^https?:\/\//i.test(p.imageUrl) ? p.imageUrl : `${API}${p.imageUrl}`;
}

async function uploadPromoImage(file: File) {
  const fd = new FormData();
  fd.append("image", file);

  const res = await fetch(`${API}/api/uploads/promo-image`, {
    method: "POST",
    headers: {
      // ✅ mismo header que usas en /api/promos (ajusta si requirePosKey usa otro)
      "x-api-key": POS_KEY,
    },
    body: fd,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.error || `HTTP ${res.status}`);
  if (!(data as any)?.imageUrl) throw new Error("UPLOAD_NO_URL");
  return (data as any).imageUrl as string; // URL pública absoluta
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
  const [active, setActive] = useState(true);

  // ✅ Imagen (crear)
  const [createFile, setCreateFile] = useState<File | null>(null);
  const [createPreview, setCreatePreview] = useState<string>("");
  const [createUploading, setCreateUploading] = useState(false);
  const [createUploadedUrl, setCreateUploadedUrl] = useState<string>("");

  // ----- Editar promo -----
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState("");
  const [editTag, setEditTag] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editActive, setEditActive] = useState(true);

  // ✅ Imagen (editar)
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editPreview, setEditPreview] = useState<string>("");
  const [editUploading, setEditUploading] = useState(false);
  const [editUploadedUrl, setEditUploadedUrl] = useState<string>(""); // lo que subimos nuevo
  const [editCurrentUrl, setEditCurrentUrl] = useState<string>(""); // lo que trae la promo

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

  // ===== Helpers preview file =====
  function setLocalPreviewFromFile(file: File, setPreview: (s: string) => void) {
    const url = URL.createObjectURL(file);
    setPreview(url);
  }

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

  async function handleUploadCreateImage() {
    if (!createFile) return alert("Selecciona una imagen primero.");
    setCreateUploading(true);
    try {
      const url = await uploadPromoImage(createFile);
      setCreateUploadedUrl(url);
      // ✅ si ya está en servidor, podemos mostrar preview desde la URL final
      setCreatePreview(url);
    } catch (e: any) {
      console.error(e);
      alert(`No se pudo subir la imagen: ${e?.message || "Error"}`);
    } finally {
      setCreateUploading(false);
    }
  }

  async function handleUploadEditImage() {
    if (!editFile) return alert("Selecciona una imagen primero.");
    setEditUploading(true);
    try {
      const url = await uploadPromoImage(editFile);
      setEditUploadedUrl(url);
      setEditPreview(url);
    } catch (e: any) {
      console.error(e);
      alert(`No se pudo subir la imagen: ${e?.message || "Error"}`);
    } finally {
      setEditUploading(false);
    }
  }

  async function createPromo() {
    if (!title.trim()) return alert("Título es requerido.");

    // ✅ Usamos la URL subida (si existe). Si no subieron, se guarda sin imagen.
    const finalImageUrl = createUploadedUrl || undefined;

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
          imageUrl: finalImageUrl,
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
      clearCreateImage();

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

    // ✅ Imagen actual guardada
    setEditCurrentUrl(p.imageUrl || "");
    setEditPreview(p.imageUrl ? toDisplayUrl(p) : "");

    // ✅ limpiar selección/subida nueva
    clearEditImageSelection();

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

    setEditCurrentUrl("");
    clearEditImageSelection();
  }

  async function saveEdit() {
    if (!editId) return;
    if (!editTitle.trim()) return alert("Título es requerido.");

    setEditing(true);
    try {
      const patch: any = {
        title: editTitle.trim(),
        tag: editTag.trim() || undefined,
        description: editDescription.trim() || undefined,
        active: editActive,
      };

      // ✅ lógica imagen:
      // - Si subiste nueva -> usar editUploadedUrl
      // - Si NO subiste nueva -> conservar editCurrentUrl
      // - Si el usuario quitó la imagen -> editCurrentUrl="" y no hay editUploadedUrl => se manda undefined (borra)
      const nextImageUrl =
        editUploadedUrl
          ? editUploadedUrl
          : (editCurrentUrl.trim() ? editCurrentUrl.trim() : undefined);

      patch.imageUrl = nextImageUrl;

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

            {/* ✅ SUBIR IMAGEN */}
            <div className="md:col-span-2">
              <label className="text-sm font-medium">Imagen</label>

              <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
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

  // preview local inmediato
  setLocalPreviewFromFile(f, setCreatePreview);

  // ✅ auto-subir
  setCreateUploading(true);
  try {
    const url = await uploadPromoImage(f);
    setCreateUploadedUrl(url);
    setCreatePreview(url); // ya con la URL final
  } catch (err: any) {
    console.error(err);
    alert(`No se pudo subir la imagen: ${err?.message || "Error"}`);
  } finally {
    setCreateUploading(false);
  }
}}
                />

                <button
                  type="button"
                  onClick={handleUploadCreateImage}
                  className="rounded-xl border px-3 py-2 text-sm disabled:opacity-50"
                  disabled={creating || createUploading || !createFile}
                  title="Sube la imagen al servidor y genera la URL"
                >
                  {createUploading ? "Subiendo..." : "Subir imagen"}
                </button>

                <button
                  type="button"
                  onClick={clearCreateImage}
                  className="rounded-xl border px-3 py-2 text-sm disabled:opacity-50"
                  disabled={creating || createUploading}
                  title="Quitar selección/imagen"
                >
                  Quitar
                </button>
              </div>

              {createPreview ? (
                <img
                  src={createPreview}
                  alt="preview"
                  className="mt-3 h-40 w-full rounded-xl object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="mt-1 text-xs text-gray-500">
                  Selecciona una imagen y presiona “Subir imagen”.
                </div>
              )}

              {createUploadedUrl ? (
                <div className="mt-2 text-xs text-emerald-700">
                  ✅ Imagen subida.
                </div>
              ) : null}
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

            {/* ✅ SUBIR/REEMPLAZAR IMAGEN */}
            <div className="md:col-span-2">
              <label className="text-sm font-medium">Imagen</label>

              <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="file"
                  accept="image/*"
                  disabled={editing || editUploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setEditFile(f);
                    setEditUploadedUrl("");
                    if (f) setLocalPreviewFromFile(f, setEditPreview);
                  }}
                />

                <button
                  type="button"
                  onClick={handleUploadEditImage}
                  className="rounded-xl border px-3 py-2 text-sm disabled:opacity-50"
                  disabled={editing || editUploading || !editFile}
                  title="Sube la imagen al servidor y reemplaza la URL"
                >
                  {editUploading ? "Subiendo..." : "Subir y reemplazar"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    // ✅ quitar imagen (deja sin imagen al guardar)
                    setEditCurrentUrl("");
                    clearEditImageSelection();
                    setEditPreview("");
                  }}
                  className="rounded-xl border px-3 py-2 text-sm disabled:opacity-50"
                  disabled={editing || editUploading}
                  title="Quitar la imagen de esta promo"
                >
                  Quitar imagen
                </button>
              </div>

              {editPreview ? (
                <img
                  src={editPreview}
                  alt="preview"
                  className="mt-3 h-40 w-full rounded-xl object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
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