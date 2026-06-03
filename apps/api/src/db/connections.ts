// src/db/connections.ts
import mongoose from "mongoose";

export function getLocalConn() {
  return mongoose.connection;
}

// Alias para compatibilidad — todo usa local
export const getAtlasConn = getLocalConn;
export const getConnForPromos = getLocalConn;