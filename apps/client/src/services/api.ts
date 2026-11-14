import axios from 'axios';

// Same-origin by default: Vite proxies /api in development and Nginx does so in production.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
});
