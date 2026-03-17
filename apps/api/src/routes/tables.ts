import { Router } from 'express'
import { TableModel } from '../models/Table.js'

const r = Router()
const getTable = () => TableModel()
// GET /tables
r.get('/', async (_req, res) => {
  try {
    const Table = getTable()
    const tables = await Table.find().sort({ name: 1 })
    res.json(tables)
  } catch (err) {
    console.error('Error fetching tables:', err)
    res.status(500).json({ error: 'Error fetching tables' })
  }
})

// POST /tables
r.post('/', async (req, res) => {
  try {
    const Table = getTable()
    const newTable = await Table.create(req.body)
    res.status(201).json(newTable)
  } catch (err) {
    console.error('Error creating table:', err)
    res.status(500).json({ error: 'Error creating table' })
  }
})

// DELETE /tables/:id
r.delete('/:id', async (req, res) => {
  try {
    const Table = getTable()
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

// OPCIONAL: PUT /tables/:id (para actualizar mesa)
r.put('/:id', async (req, res) => {
  try {
    const Table = getTable()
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
