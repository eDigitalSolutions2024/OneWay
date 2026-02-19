import { Schema, model } from 'mongoose';

export const CATEGORIES = ['Bebidas', 'Desayunos', 'Comidas', 'Postres', 'General'] as const;


const modifierOption = new Schema({ 
  name: String, 
  priceDelta: { 
    type: Number, default: 0 
  } }, 
  {_id:false});

const modifier = new Schema({ 
  name: String, 
  options: [modifierOption] 
}, 
{_id:false});

//const recipeLine = new Schema({ ingredientId: { type: Schema.Types.ObjectId, ref: 'Ingredient' }, qty: Number, unit: String }, {_id:false});

 
const recipeItemSchema = new Schema(
  {
    // NUEVO: si apuntas a otro producto como insumo, podremos leer su stock real.
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: false },
    name: { type: String, required: true, trim: true }, // sigue como fallback/etiqueta
    qty:  { type: Number, required: true, min: 0.0001 },
    unit: { type: String, default: '' },
  },
  { _id: false }
);

const ingredientLineSchema = new Schema(
  {
    itemId: { type: Schema.Types.ObjectId, ref: "InventoryItem", required: true },
    qty: { type: Number, required: true, min: 0.0001 },
  },
  { _id: false}
);


const productSchema = new Schema({
  name: { type: String, required: true, trim: true },
  category: { type: String, index: true },
  price: { type: Number, required: true },
  // Inventario
  stock: { type: Number, default: 0, min: 0 },
  minStock: { type: Number, default: 0, min: 0 },  // punto de reorden
  maxStock: { type: Number, default: 0, min: 0 },
  sku: String,
  modifiers: [modifier],
  // Receta (para “consumibles”, futura salida de insumos)
  recipe: { type: [recipeItemSchema], default: [] },
  ingredients: { type: [ingredientLineSchema], default: [] },

  showInMenu: { type: Boolean, default: true },   // 👈 NUEVO
  printerGroup: { type: String, enum: ['COCINA','BAR','NONE'], default: 'COCINA' }
}, { timestamps: true });

export default model('Product', productSchema);