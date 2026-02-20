import { Schema, model } from "mongoose";

export const APP_MENU_CATEGORIES = [
  "Bebidas",
  "Desayunos",
  "Comidas",
  "Postres",
  "General",
] as const;

const appMenuItemSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },

    // ✅ para la app tipo DidiFood
    price: { type: Number, required: true, min: 0 },

    category: {
      type: String,
      enum: APP_MENU_CATEGORIES,
      default: "General",
      index: true,
    },

    imageUrl: { type: String, trim: true, default: "" },

    // ✅ control de visibilidad
    active: { type: Boolean, default: true, index: true },

    // ✅ orden manual (0 primero). Si no lo usas, se queda 0.
    sortOrder: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

// ✅ índice útil para listar ya ordenado
appMenuItemSchema.index({ active: 1, category: 1, sortOrder: 1, title: 1 });

const AppMenuItem = model("AppMenuItem", appMenuItemSchema);
export default AppMenuItem;
