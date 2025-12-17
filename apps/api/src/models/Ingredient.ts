import { Schema, model } from 'mongoose';


const ingredientSchema = new Schema({
name: { type: String, required: true, unique: true },
stock: { qty: { type: Number, default: 0 }, unit: { type: String, default: 'g' } },
minStock: { type: Number, default: 0 },
avgCost: { type: Number, default: 0 }
}, { timestamps: true });


export default model('Ingredient', ingredientSchema);