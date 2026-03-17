// apps/api/src/routes/cleanup.ts
import { Router } from 'express'
import { OrderModel } from "../models/Order.js";
import {TableModel} from '../models/Table.js'

const r = Router()

// (ya tienes /ghost-tables... lo dejamos)

// 🔎 Lista órdenes abiertas (para revisar antes de anular)
r.get('/open-orders', async (_req, res) => {
  const Order = OrderModel();
const Table = TableModel();
  const orders = await Order.aggregate([
    { $match: { status: { $in: ['open','sent_to_kitchen'] } } },
    {
      $lookup: {
        from: 'tables',
        localField: 'tableId',
        foreignField: '_id',
        as: 'table'
      }
    },
    { $unwind: { path: '$table', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        status: 1,
        'totals.subtotal': 1,
        itemsCount: { $size: '$items' },
        tableId: 1,
        tableName: '$table.name',
        createdAt: 1
      }
    },
    { $sort: { createdAt: -1 } }
  ])
  res.json(orders)
})

// ⚠️ Forzar anulación de órdenes abiertas (con o sin total) y liberar mesas
r.post('/void-open', async (req, res) => {
  const Order = OrderModel();
const Table = TableModel();
  try {
    const { password, tableIds = [], orderIds = [] } = req.body || {}
    if (password !== 'Nahomiliam2013') {
      return res.status(401).json({ error: 'Clave incorrecta' })
    }

    // Filtro base: abiertas
    const base: any = { status: { $in: ['open','sent_to_kitchen'] } }

    // Limitar por tablas / órdenes si mandas IDs
    if (Array.isArray(orderIds) && orderIds.length) {
      base._id = { $in: orderIds.map((id: string) => (id)) }
    }
    if (Array.isArray(tableIds) && tableIds.length) {
      base.tableId = { $in: tableIds.map((id: string) => (id)) }
    }

    const match = await Order.find(base, { _id: 1, tableId: 1 }).lean()
    if (!match.length) return res.json({ ok: true, affected: 0, released: 0 })

    const ids = match.map(m => m._id)
    const tIds = match.map(m => m.tableId).filter(Boolean)

    // 1) Anular
    const upd = await Order.updateMany(
      { _id: { $in: ids } },
      {
        $set: {
          status: 'void',
          voidedAt: new Date(),
          voidReason: 'admin-force'
        },
        $push: {
          history: { at: new Date(), action: 'void-order', by: 'admin' }
        }
      }
    )

    // 2) Liberar mesas
    const tablesUpd = await Table.updateMany(
      { _id: { $in: tIds } },
      { $set: { status: 'free' }, $unset: { currentOrderId: "" } }
    )

    res.json({
      ok: true,
      affected: upd.modifiedCount || 0,
      released: tablesUpd.modifiedCount || 0
    })
  } catch (e: any) {
    console.error('POST /cleanup/void-open error:', e)
    res.status(500).json({ error: 'void-open failed', details: e?.message })
  }
})

export default r
