import { useState } from 'react'
import axios from './api/axios'
import React from 'react'

interface MesaFormProps {
  onSuccess?: () => void // se ejecuta después de guardar (cerrar modal + recargar mesas)
}

const MesaForm = ({ onSuccess }: MesaFormProps) => {
  const [name, setName] = useState('')
  const [type, setType] = useState<'normal' | 'evento' | 'administrativo'>('normal')
  const [status, setStatus] = useState<'free' | 'open' | 'closed'>('free')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Debes escribir un nombre para la mesa.')
      return
    }

    setLoading(true)
    setError(null)

    try {
      await axios.post('/tables', { name: name.trim(), type, status })

      // limpiar campos
      setName('')
      setType('normal')
      setStatus('free')

      // cerrar modal + refrescar lista
      onSuccess?.()
    } catch (err) {
      console.error(err)
      setError('Error al guardar la mesa. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 bg-white p-6 rounded-xl shadow-md max-w-md mx-auto"
    >
      <h2 className="text-xl font-bold">Crear nueva mesa</h2>

      <input
        type="text"
        placeholder="Nombre de la mesa"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full border p-2 rounded"
        required
      />

      <div>
        <label className="block mb-1 font-medium">Tipo de mesa</label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as any)}
          className="w-full border p-2 rounded"
        >
          <option value="normal">Normal</option>
          <option value="evento">Evento</option>
          <option value="administrativo">Administrativo</option>
        </select>
      </div>

      <div>
        <label className="block mb-1 font-medium">Estado</label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as any)}
          className="w-full border p-2 rounded"
        >
          <option value="free">Libre</option>
          <option value="open">Ocupada</option>
          <option value="closed">Cerrada</option>
        </select>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={loading}
        className="bg-brand-600 text-white px-4 py-2 rounded hover:bg-brand-700 disabled:opacity-60"
      >
        {loading ? 'Guardando...' : 'Guardar'}
      </button>
    </form>
  )
}

export default MesaForm
