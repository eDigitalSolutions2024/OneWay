import { Schema, model } from 'mongoose';

const tableSchema = new Schema({
  name: { type: String, required: true, unique: true },
  status: { type: String, enum: ['free', 'open', 'closed'], default: 'free' },
  type: { type: String, enum: ['normal', 'evento', 'administrativo', 'virtual'], default: 'normal' }, // <- nuevo campo
  currentOrderId: { type: Schema.Types.ObjectId, ref: 'Order' }
}, { timestamps: true });

export default model('Table', tableSchema);
