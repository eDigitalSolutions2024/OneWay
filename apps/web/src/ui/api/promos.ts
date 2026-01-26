// apps/web/src/ui/api/promos.ts
import api from "./axios";

export type Promo = {
  _id: string;
  title: string;
  description?: string;
  tag?: string;
  imageUrl?: string;
  active: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

const POS_KEY = import.meta.env.VITE_POS_API_KEY || "";

const hdr = () => ({
  "x-api-key": POS_KEY,
});

export async function listPromos(all = false) {
  const { data } = await api.get<Promo[]>(`/api/promos${all ? "?all=1" : ""}`);
  return data;
}

export async function createPromo(payload: Partial<Promo>) {
  const { data } = await api.post<Promo>(`/api/promos`, payload, { headers: hdr() });
  return data;
}

export async function updatePromo(id: string, patch: Partial<Promo>) {
  const { data } = await api.put<Promo>(`/api/promos/${id}`, patch, { headers: hdr() });
  return data;
}

export async function disablePromo(id: string) {
  const { data } = await api.delete(`/api/promos/${id}`, { headers: hdr() });
  return data;
}
