// apps/web/src/api/axios.ts
import axios from 'axios'

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://192.168.1.92:4000',
  withCredentials: true,
})

export default instance
