import { apiClient } from './client.js';

export const supportApi = {
  async createCase(payload) {
    const { data } = await apiClient.post('/cases', payload);
    return data;
  },
  async listCases(params = {}) {
    const { data } = await apiClient.get('/cases', { params });
    return data;
  },
  async getCase(id) {
    const { data } = await apiClient.get(`/cases/${id}`);
    return data;
  },
  async updateCaseStatus(id, payload) {
    const { data } = await apiClient.patch(`/cases/${id}/status`, payload);
    return data;
  },
  async listFollowUps(caseId) {
    const { data } = await apiClient.get(`/cases/${caseId}/followups`);
    return data;
  },
  async addFollowUp(caseId, payload) {
    const { data } = await apiClient.post(`/cases/${caseId}/followups`, payload);
    return data;
  },
  async submitFeedback(caseId, payload) {
    const { data } = await apiClient.post(`/cases/${caseId}/feedback`, payload);
    return data;
  },
  async escalateOverdue() {
    const { data } = await apiClient.post('/cases/escalate-overdue');
    return data;
  },
  async getStaffOptions() {
    const { data } = await apiClient.get('/appointments/staff-options');
    return data;
  },
  async createAppointment(payload) {
    const { data } = await apiClient.post('/appointments', payload);
    return data;
  },
  async listAppointments(params = {}) {
    const { data } = await apiClient.get('/appointments', { params });
    return data;
  },
  async updateAppointment(id, payload) {
    const { data } = await apiClient.patch(`/appointments/${id}`, payload);
    return data;
  },
};
