import { api } from './api.mjs';
import { json } from './http.mjs';

export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await api(request, env.DB);
    } catch (error) {
      console.error(error);
      return json({ error: '잠시 후 다시 시도해 주세요.' }, 500);
    }
  },
};
