import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export async function fetchHealthStatus() {
  const response = await apiClient.get('/health');
  return response.data;
}

export async function fetchSystemOverview() {
  const response = await apiClient.get('/system/overview');
  return response.data;
}
