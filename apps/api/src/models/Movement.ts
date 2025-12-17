import { Schema, model } from 'mongoose';


const movementSchema = new Schema({
ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient', required: true },
type: { type: String, enum: ['in','out'], required: true },
qty: { type: Number, required: true },
unit: { type: String, default: 'g' },
ref: { type: String },
at: { type: Date, default: Date.now },
by: { type: String }
});


export default model('Movement', movementSchema);