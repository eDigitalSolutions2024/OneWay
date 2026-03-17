// apps/api/src/models/AppMenuItem.ts
import { Schema } from "mongoose";
import { getConnForPromos } from "../db/connections.js"; // ✅ usa la misma conn de Atlas que promos

export const APP_MENU_CATEGORIES = [
  "Bebidas",
  "Desayunos",
  "Comidas",
  "Postres",
  "General",
] as const;

const optionChoiceSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    extraPrice: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const drinkOptionsSchema = new Schema(
  {
    milk: {
      enabled: { type: Boolean, default: false },
      choices: { type: [optionChoiceSchema], default: [] },
    },
    temp: {
      enabled: { type: Boolean, default: false },
      choices: { type: [optionChoiceSchema], default: [] },
    },
    flavors: {
      enabled: { type: Boolean, default: false },
      choices: { type: [optionChoiceSchema], default: [] },
      multiple: { type: Boolean, default: false },
    },
  },
  { _id: false }
);

const appMenuItemSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },

    price: { type: Number, required: true, min: 0 },

    category: {
      type: String,
      enum: APP_MENU_CATEGORIES,
      default: "General",
      index: true,
    },

    imageUrl: { type: String, trim: true, default: "" },
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0, index: true },

    options: { type: drinkOptionsSchema, default: undefined },
  },
  { timestamps: true }
);

appMenuItemSchema.index({ active: 1, category: 1, sortOrder: 1, title: 1 });

// ✅ MISMO PATRÓN QUE PROMO
export function AppMenuItemModel() {
  const conn = getConnForPromos(); // (Atlas)
  return conn.models.AppMenuItem ?? conn.model("AppMenuItem", appMenuItemSchema);
}
