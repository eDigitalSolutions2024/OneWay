import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import productsRouter from "./routes/products.js";
import authRoutes from './routes/auth';
import menuRoutes from './routes/menu';
import tableRoutes from './routes/tables';
import orderRoutes from './routes/orders';
import inventoryRoutes from './routes/inventory';
import customerRoutes from './routes/customers';
import cashSessionsRouter from './routes/cashSessions'; // rutas de corte
import devicesRouter from "./routes/devices"; // <- .js
import cleanupRoutes from './routes/cleanup'
import reportsRoutes from './routes/reports';
import externalExpenses from "./routes/external-expenses";
import promosRoutes from "./routes/promos";
import uploadsRoutes from "./routes/uploads";
import pointsRoutes from "./routes/points";
import appMenu from "./routes/appMenu";
import appMenuOptionsRouter from "./routes/appMenuOptions";
const app = express();

// ✅ CORS para Vite (puerto 5173). Agrega más orígenes si usas otros hosts.
// ✅ CORS para LAN
app.use(cors({
  origin(origin, cb) {
    const ok = !origin
      || /^http:\/\/localhost(:\d+)?$/i.test(origin)
      || /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/i.test(origin);
    cb(null, ok);
  },
  credentials: true,
}))


app.use(helmet({crossOriginResourcePolicy: { policy: "cross-origin" },}));
app.use(helmet.crossOriginResourcePolicy({ policy: "cross-origin" }));
app.use(express.json());

// ✅ Variables de entorno
const HOST = process.env.HOST || '0.0.0.0'
const PORT: number = Number(process.env.PORT) || 4000
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/oneway';
console.log('ENV PORT =', process.env.PORT);
console.log('ENV HOST =', process.env.HOST);


mongoose
  .connect(MONGO_URI)
  .then(() => console.log("✅ MongoDB (LOCAL) conectado"))
  .catch((err) => {
    console.error("❌ Error conectando Mongo local:", err);
  });

// ✅ Healthcheck
app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/auth', authRoutes);
app.use('/menu', menuRoutes);
app.use('/tables', tableRoutes);
app.use('/orders', orderRoutes);
app.use('/inventory', inventoryRoutes);
app.use('/customers', customerRoutes);
app.use("/products", productsRouter);
app.use('/cash-sessions', cashSessionsRouter);
app.use('/cashSessions', cashSessionsRouter);
app.use("/devices", devicesRouter);
app.use('/cleanup', cleanupRoutes);
app.use("/external-expenses", externalExpenses);
app.use('/reports', reportsRoutes);
app.use("/uploads", express.static(path.resolve(__dirname, "../uploads")));
app.use('/api/uploads', uploadsRoutes);
app.use("/api/points", pointsRoutes);
app.use('/api/promos', promosRoutes);
app.use("/api/app-menu", appMenu);
app.use("/api/app-menu-options", appMenuOptionsRouter);

const api = express.Router();
api.use('/auth', authRoutes);
api.use('/menu', menuRoutes);
api.use('/tables', tableRoutes);
api.use('/orders', orderRoutes);
api.use('/inventory', inventoryRoutes);
api.use('/customers', customerRoutes);
api.use('/cash-sessions', cashSessionsRouter);
app.use('/api', api);


// ✅ Arranque
app.listen(PORT, HOST, () => {
  console.log(`POS escuchando en http://${HOST}:${PORT}`)
})
