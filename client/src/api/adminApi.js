import { apiClient } from './client.js';

export const adminApi = {
  async getAnalytics(params = {}) {
    const { data } = await apiClient.get('/admin/analytics', { params });
    return data;
  },
};
