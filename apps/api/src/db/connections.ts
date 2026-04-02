// src/db/connections.ts
import mongoose from "mongoose";

export let atlasConn: mongoose.Connection | null = null;

export async function initAtlas(uri?: string) {
  if (!uri) {
    console.log("⚠️ MONGO_URI_ATLAS no definido, Promos NO usarán Atlas");
    atlasConn = null;
    return null;
  }

  try {
    const conn = mongoose.createConnection(uri, {
      serverSelectionTimeoutMS: 5000,
    });

    conn.on("connected", () => console.log("✅ MongoDB (ATLAS) conectado"));
    conn.on("error", (e) => console.log("❌ ATLAS error:", e));
    conn.on("disconnected", () => console.log("⚠️ ATLAS desconectado"));

    await conn.asPromise();

    atlasConn = conn;
    return atlasConn;
  } catch (e) {
    console.log("⚠️ No se pudo conectar a Atlas");
    atlasConn = null;
    throw e;
  }
}

export function getConnForPromos() {
  if (atlasConn && atlasConn.readyState === 1) {
    return atlasConn;
  }
  return mongoose.connection;
}

// ✅ conexión LOCAL (la principal)
export function getLocalConn() {
  return mongoose.connection;
}

// ✅ OBLIGA Atlas conectado
export function getAtlasConn() {
  if (!atlasConn || atlasConn.readyState !== 1) {
    throw new Error("ATLAS_CONN_NOT_AVAILABLE");
  }
  return atlasConn;
}