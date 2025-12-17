import mongoose from 'mongoose';
import Product from './models/Product.js';
import Table from './models/Table.js';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/londoncafe';

(async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Conectado a MongoDB');

    const tableCount = await Table.countDocuments();
    if (tableCount === 0) {
      const tables = Array.from({ length: 12 }, (_, i) => ({ name: `Mesa ${i + 1}` }));
      await Table.insertMany(tables);
      console.log('🍽️ Mesas insertadas');
    } else {
      console.log('✅ Las mesas ya existen, se omite la inserción');
    }

    const productCount = await Product.countDocuments();
    if (productCount === 0) {
      await Product.create([
        { name: 'Americano 12oz', category: 'Café', price: 35, printerGroup: 'COCINA' },
        { name: 'Latte 12oz', category: 'Café', price: 48, printerGroup: 'COCINA', recipe: [{ ingredientId: null, qty: 18, unit: 'g' }, { ingredientId: null, qty: 200, unit: 'ml' }] },
        { name: 'Panini', category: 'Comida', price: 79, printerGroup: 'COCINA' }
      ]);
      console.log('🍽️ Productos insertados');
    } else {
      console.log('✅ Los productos ya existen, se omite la inserción');
    }

    console.log('🌱 Seeding terminado');
    await mongoose.disconnect();
    console.log('❎ Desconectado de MongoDB');
  } catch (err) {
    console.error('❌ Error durante el seeding:', err);
    process.exit(1);
  }
})();
