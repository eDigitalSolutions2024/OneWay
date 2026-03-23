// apps/api/src/models/Table.ts
import { Schema } from 'mongoose'
import { getAtlasConn, getLocalConn } from '../db/connections.js'

const tableSchema = new Schema({
  name: { type: String, required: true, unique: true },
  status: { type: String, enum: ['free', 'open', 'closed'], default: 'free' },
  type: { type: String, enum: ['normal', 'evento', 'administrativo', 'virtual'], default: 'normal' },
  currentOrderId: { type: Schema.Types.ObjectId, ref: 'Order' }
}, { timestamps: true })

export function LocalTableModel() {
  const conn = getLocalConn()
  return conn.models.Table ?? conn.model('Table', tableSchema)
}

export function AtlasTableModel() {
  const conn = getAtlasConn()
  return conn.models.Table ?? conn.model('Table', tableSchema)
}