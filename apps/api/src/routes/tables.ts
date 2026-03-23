import { Router } from 'express'
import { LocalTableModel, AtlasTableModel } from '../models/Table.js'

const r = Router()

const getLocalTable = () => LocalTableModel()
const getAtlasTable = () => AtlasTableModel()

// GET /tables
r.get('/', async (_req, res) => {
  try {
    const LocalTable = getLocalTable()

    const localTables = await LocalTable.find().sort({ name: 1 }).lean()

    let atlasTables: any[] = []
    try {
      const AtlasTable = getAtlasTable()
      atlasTables = await AtlasTable.find({ name: 'En línea', type: 'virtual' }).sort({ name: 1 }).lean()
    } catch (err) {
      console.warn('[TABLES] No se pudieron leer mesas de Atlas:', (err as any)?.message)
    }

    // unir sin duplicar por nombre
    const seen = new Set<string>()
    const merged = [...atlasTables, ...localTables].filter((t: any) => {
      const key = String(t?.name || '').trim().toLowerCase()
      if (!key) return false
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    res.json(merged)
  } catch (err) {
    console.error('Error fetching tables:', err)
    res.status(500).json({ error: 'Error fetching tables' })
  }
})

// POST /tables -> solo LOCAL
r.post('/', async (req, res) => {
  try {
    const Table = getLocalTable()
    const newTable = await Table.create(req.body)
    res.status(201).json(newTable)
  } catch (err) {
    console.error('Error creating table:', err)
    res.status(500).json({ error: 'Error creating table' })
  }
})

// DELETE /tables/:id -> solo LOCAL
r.delete('/:id', async (req, res) => {
  try {
    const Table = getLocalTable()
    const { id } = req.params
    const deleted = await Table.findByIdAndDelete(id)

    if (!deleted) {
      return res.status(404).json({ error: 'Mesa no encontrada' })
    }

    res.json({ message: 'Mesa eliminada correctamente', deleted })
  } catch (err) {
    console.error('Error deleting table:', err)
    res.status(500).json({ error: 'Error deleting table' })
  }
})

// PUT /tables/:id -> solo LOCAL
r.put('/:id', async (req, res) => {
  try {
    const Table = getLocalTable()
    const { id } = req.params
    const updated = await Table.findByIdAndUpdate(id, req.body, { new: true })

    if (!updated) {
      return res.status(404).json({ error: 'Mesa no encontrada' })
    }

    res.json(updated)
  } catch (err) {
    console.error('Error updating table:', err)
    res.status(500).json({ error: 'Error updating table' })
  }
})

export default r