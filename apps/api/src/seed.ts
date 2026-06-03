// apps/api/src/seed.ts
import "dotenv/config";
import mongoose from "mongoose";
import Product from "./models/Product.js";
import { LocalTableModel } from "./models/Table.js";

const APP_MODE = (process.env.APP_MODE || "full").toLowerCase();
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/londoncafe";

(async () => {
  try {
    // ✅ En AWS (puente promos) NO se siembra nada del POS
    if (APP_MODE === "bridge") {
      console.log("APP_MODE=bridge → seed NO aplica (solo puente promos). Saliendo.");
      process.exit(0);
    }

    // ✅ Seed solo para Mongo LOCAL (POS)
    if (!MONGO_URI.startsWith("mongodb")) {
      throw new Error("MONGO_URI inválido para seed (debe iniciar con mongodb://)");
    }

    await mongoose.connect(MONGO_URI);
    const Table = LocalTableModel();
    console.log("✅ Conectado a MongoDB (LOCAL) para seeding");

    // -----------------------------
    // Seed de mesas
    // -----------------------------
    const tableCount = await Table.countDocuments();
    if (tableCount === 0) {
      const tables = Array.from({ length: 12 }, (_, i) => ({ name: `Mesa ${i + 1}` }));
      await Table.insertMany(tables);
      console.log("🍽️ Mesas insertadas");
    } else {
      console.log("✅ Las mesas ya existen, se omite la inserción");
    }

    // -----------------------------
    // Seed de productos
    // -----------------------------
    const productCount = await Product.countDocuments();
    if (productCount === 0) {
      await Product.create([
        { name: "Americano 12oz", category: "Café", price: 35, printerGroup: "COCINA" },
        {
          name: "Latte 12oz",
          category: "Café",
          price: 48,
          printerGroup: "COCINA",
          recipe: [
            { ingredientId: null, qty: 18, unit: "g" },
            { ingredientId: null, qty: 200, unit: "ml" },
          ],
        },
        { name: "Panini", category: "Comida", price: 79, printerGroup: "COCINA" },
      ]);
      console.log("🍽️ Productos insertados");
    } else {
      console.log("✅ Los productos ya existen, se omite la inserción");
    }

    console.log("🌱 Seeding terminado");

    await mongoose.disconnect();
    console.log("❎ Desconectado de MongoDB");
    process.exit(0);
  } catch (err) {
    console.error("❌ Error durante el seeding:", err);
    try {
      await mongoose.disconnect();
    } catch {}
    process.exit(1);
  }
})();
