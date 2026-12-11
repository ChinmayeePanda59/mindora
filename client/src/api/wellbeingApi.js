import { apiClient } from './client.js';

export const wellbeingApi = {
  async submitCheckIn(payload) {
    const { data } = await apiClient.post('/checkins', payload);
    return data;
  },
  async getCheckIns(params = {}) {
    const { data } = await apiClient.get('/checkins', { params });
    return data;
  },
  async getTrends(params = {}) {
    const { data } = await apiClient.get('/checkins/trends', { params });
    return data;
  },
  async getAlerts() {
    const { data } = await apiClient.get('/checkins/alerts');
    return data;
  },
  async getWeeklyReflection() {
    const { data } = await apiClient.get('/checkins/weekly-reflection');
    return data;
  },
  async getActionPlans() {
    const { data } = await apiClient.get('/action-plans');
    return data;
  },
  async createActionPlan(payload) {
    const { data } = await apiClient.post('/action-plans', payload);
    return data;
  },
  async generateAiActionPlan(payload) {
    const { data } = await apiClient.post('/action-plans/generate', payload);
    return data;
  },
  async toggleActionStep(planId, stepId, completed) {
    const { data } = await apiClient.patch(`/action-plans/${planId}/steps/${stepId}`, {
      completed,
    });
    return data;
  },
  async addActionStep(planId, text) {
    const { data } = await apiClient.post(`/action-plans/${planId}/steps`, { text });
    return data;
  },
  async getResources(params = {}) {
    const { data } = await apiClient.get('/action-plans/resources', { params });
    return data;
  },
};
