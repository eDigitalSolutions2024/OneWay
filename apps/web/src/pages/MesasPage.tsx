// src/pages/MesasPage.tsx
import React, { useEffect, useState } from 'react'
import { UtensilsCrossed, Loader2, Plus, Trash2, X } from 'lucide-react'
import MesaForm from '../ui/MesaForm'
import axios from '../ui/api/axios' // usa la misma instancia que en el form

const ADMIN_KEY = 'London1213'
const API = import.meta.env.VITE_API_URL || 'http://localhost:4000'

type Table = { _id: string; name: string; status: string; currentOrderId?: string }
type Props = { openOrderFor: (table: Table) => void }

export default function MesasPage({ openOrderFor }: Props) {
  const [tables, setTables] = useState<Table[]>([])
  const [loading, setLoading] = useState(false)
  const [showMesaForm, setShowMesaForm] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Modal de borrado (sin prompts del navegador)
  const [deleteDialog, setDeleteDialog] = useState<{
    open: boolean
    table: Table | null
    key: string
    error: string | null
    loading: boolean
  }>({ open: false, table: null, key: '', error: null, loading: false })

  async function fetchTables() {
    try {
      setLoading(true)
      const r = await fetch(`${API}/tables`)
      if (!r.ok) throw new Error(`Error al obtener /tables: ${r.status}`)
      const data = await r.json()
      setTables(data)
    } catch (error) {
      console.error('Error al cargar mesas:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchTables() }, [])

  useEffect(() => {
    if (!showMesaForm) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowMesaForm(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showMesaForm])

  function openDeleteDialog(t: Table) {
    setDeleteDialog({ open: true, table: t, key: '', error: null, loading: false })
  }
  function closeDeleteDialog() {
    setDeleteDialog({ open: false, table: null, key: '', error: null, loading: false })
  }

  async function confirmDelete() {
    if (!deleteDialog.table) return
    if (deleteDialog.key !== ADMIN_KEY) {
      setDeleteDialog(s => ({ ...s, error: 'Clave incorrecta.' }))
      return
    }
    try {
      setDeletingId(deleteDialog.table._id)
      setDeleteDialog(s => ({ ...s, loading: true, error: null }))

      // 1) intenta /tables/:id
      try {
        await axios.delete(`/tables/${deleteDialog.table._id}`)
      } catch (err: any) {
        // 2) si devuelve 404, intenta /api/tables/:id (algunos backends cuelgan aquí)
        if (err?.response?.status === 404) {
          await axios.delete(`/api/tables/${deleteDialog.table._id}`)
        } else {
          throw err
        }
      }

      // Actualización optimista y resincroniza
      setTables(prev => prev.filter(x => x._id !== deleteDialog.table!._id))
      closeDeleteDialog()
      fetchTables()
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'No se pudo eliminar la mesa.'
      console.error('DELETE falló:', err)
      setDeleteDialog(s => ({ ...s, error: msg }))
    } finally {
      setDeletingId(null)
      setDeleteDialog(s => ({ ...s, loading: false }))
    }
  }

  const totalOpen = tables.filter(t => t.status === 'open').length
  const totalFree = tables.filter(t => ['libre', 'free'].includes(t.status)).length
  const totalBusy = tables.filter(t => ['ocupada', 'reservado', 'evento'].includes(t.status)).length

  return (
    <>
      {/* Panel principal */}
      <section className="bg-white border border-gray-200 rounded-2xl shadow-soft p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Mesas</h2>
            <p className="mt-1 text-sm text-gray-500">
              {totalOpen} abiertas · {totalFree} libres · {totalBusy} ocupadas / reservadas
            </p>
          </div>
          {loading && (
            <div className="inline-flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando…
            </div>
          )}
        </div>

        {/* Grid de mesas */}
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[...tables]
            .sort((a, b) => {
              const numA = parseInt(a.name.replace(/\D/g, '')) || 0
              const numB = parseInt(b.name.replace(/\D/g, '')) || 0
              return numA - numB
            })
            .map((t) => {
              const statusStyles: Record<string, { card: string; badge: string; icon: string; ring: string }> = {
                libre:     { card:'bg-gray-50 border-gray-200 hover:border-gray-300',           badge:'bg-gray-100 text-gray-600',   icon:'text-gray-400',   ring:'focus:ring-gray-300' },
                free:      { card:'bg-gray-50 border-gray-200 hover:border-gray-300',           badge:'bg-gray-100 text-gray-600',   icon:'text-gray-400',   ring:'focus:ring-gray-300' },
                open:      { card:'bg-green-50 border-green-300 hover:border-green-400',        badge:'bg-green-100 text-green-700', icon:'text-green-600',  ring:'focus:ring-green-300' },
                ocupada:   { card:'bg-yellow-50 border-yellow-300 hover:border-yellow-400',     badge:'bg-yellow-100 text-yellow-700',icon:'text-yellow-600', ring:'focus:ring-yellow-300' },
                evento:    { card:'bg-blue-50 border-blue-300 hover:border-blue-400',           badge:'bg-blue-100 text-blue-700',   icon:'text-blue-600',   ring:'focus:ring-blue-300' },
                reservado: { card:'bg-purple-50 border-purple-300 hover:border-purple-400',     badge:'bg-purple-100 text-purple-700',icon:'text-purple-600', ring:'focus:ring-purple-300' },
              }
              const s = statusStyles[t.status] || statusStyles['libre']

             return (
                <div
                  key={t._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openOrderFor(t)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') openOrderFor(t);
                  }}
                  className={[
                    'group text-left rounded-2xl border p-4 transition-shadow duration-200 cursor-pointer',
                    'hover:shadow-md focus:outline-none focus:ring-2',
                    s.card, s.ring,
                  ].join(' ')}
                  aria-label={`Abrir ${t.name}`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-lg font-bold text-gray-800">{t.name}</div>
                      <div className="mt-1">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${s.badge}`}>
                          {t.status}
                        </span>
                      </div>
                      {t.status === 'open' && (
                        <div className="mt-3 rounded-lg bg-white/70 p-2 text-[11px] font-medium text-gray-600 shadow-sm ring-1 ring-gray-200">
                          Orden: {t.currentOrderId?.slice(-6) ?? '—'}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <UtensilsCrossed className={`h-5 w-5 transition-colors ${s.icon} group-hover:text-brand-700`} />
                      <button
                        title="Eliminar mesa"
                        aria-label={`Eliminar ${t.name}`}
                        onClick={(e) => { e.stopPropagation(); openDeleteDialog(t); }} // <- evita propagar al contenedor
                        disabled={deletingId === t._id}
                        className={[
                          "rounded-lg border p-1.5 transition",
                          "border-red-200 text-red-600 hover:bg-red-50",
                          "sm:opacity-0 sm:group-hover:opacity-100",
                          deletingId === t._id ? "opacity-100 cursor-wait" : ""
                        ].join(" ")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
        </div>
      </section>

      {/* Modal crear mesa */}
      {showMesaForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowMesaForm(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="absolute right-3 top-2 rounded-md px-2 text-xl font-bold text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
              onClick={() => setShowMesaForm(false)}
              aria-label="Cerrar"
            >
              ×
            </button>

            <MesaForm
              onSuccess={() => {
                setShowMesaForm(false)
                fetchTables()
              }}
            />
          </div>
        </div>
      )}

      {/* Modal eliminar (clave admin) */}
      {deleteDialog.open && deleteDialog.table && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeDeleteDialog}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              confirmDelete()
            }}
            className="relative w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="absolute right-3 top-2 rounded-md p-1 text-gray-500 hover:bg-gray-100"
              onClick={closeDeleteDialog}
              type="button"
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-semibold">Eliminar mesa</h3>
            <p className="mt-1 text-sm text-gray-600">
              Vas a eliminar <strong>{deleteDialog.table.name}</strong>. Esta acción no se puede deshacer.
            </p>

            <label className="mt-4 block text-sm font-medium">Clave de administrador</label>
            <input
              type="password"
              value={deleteDialog.key}
              onChange={(e) => setDeleteDialog(s => ({ ...s, key: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-200"
              placeholder="••••••••••"
            />

            {deleteDialog.error && (
              <p className="mt-2 text-sm text-red-600">{deleteDialog.error}</p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="submit" // 👈 ahora Enter ejecuta confirmDelete
                disabled={deleteDialog.loading}
                className="inline-flex flex-1 items-center justify-center rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleteDialog.loading ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
              <button
                type="button"
                onClick={closeDeleteDialog}
                className="rounded-lg border border-gray-300 px-4 py-2 font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}


      {/* FAB */}
      <button
        onClick={() => setShowMesaForm(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg transition hover:bg-brand-800 focus:outline-none focus:ring-4 focus:ring-brand-300"
        title="Agregar mesa"
        aria-label="Agregar mesa"
      >
        <Plus className="h-6 w-6" />
      </button>
    </>
  )
}
