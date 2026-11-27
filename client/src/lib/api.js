/**
 * API client — every call to the Express server goes through here.
 * Attaches the login token and turns error responses into thrown Errors
 * with the server's message, so screens can show it directly.
 */

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000/api";
const TOKEN_KEY = "driveline.authToken";

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage disabled — ignore
  }
}

function goToLogin() {
  if (typeof window === "undefined") return;
  const isFile = window.location.protocol === "file:";
  const onLogin = isFile
    ? window.location.hash.startsWith("#/login")
    : window.location.pathname === "/login";
  if (!onLogin) window.location.href = isFile ? "#/login" : "/login";
}

/**
 * @param {string} path      e.g. "/vehicles"
 * @param {{ method?: string, body?: any, query?: Record<string, any>, skipAuthRedirect?: boolean }} [options]
 */
export async function request(path, options = {}) {
  const { method = "GET", body, query, skipAuthRedirect } = options;
  let url = `${API_BASE}${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  const headers = {};
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Can't reach the server. Check that it is running (npm run dev).");
  }

  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !skipAuthRedirect) {
    setAuthToken(null);
    goToLogin();
  }
  if (!response.ok) {
    const error = new Error(data.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

// ---- Auth -----------------------------------------------------------------
export async function login(email, password) {
  const res = await request("/auth/login", {
    method: "POST",
    body: { email, password },
    skipAuthRedirect: true,
  });
  setAuthToken(res.data.token);
  return res.data.user;
}

export async function fetchMe() {
  if (!getAuthToken()) return null;
  try {
    return (await request("/auth/me")).data;
  } catch {
    return null;
  }
}

export function logout() {
  setAuthToken(null);
}

export async function changePassword(currentPassword, newPassword) {
  await request("/auth/change-password", {
    method: "POST",
    body: { currentPassword, newPassword },
    skipAuthRedirect: true,
  });
}

// ---- Vehicles -------------------------------------------------------------
export const listVehicles = async (query = {}) => (await request("/vehicles", { query })).data;
export const getVehicle = async (id) => (await request(`/vehicles/${id}`)).data;
export const getVehicleSummary = async () => (await request("/vehicles/summary")).data;
export const createVehicle = async (body) => (await request("/vehicles", { method: "POST", body })).data;
export const updateVehicle = async (id, body) => (await request(`/vehicles/${id}`, { method: "PUT", body })).data;
export const setVehicleStatus = async (id, status, note) =>
  (await request(`/vehicles/${id}/status`, { method: "PATCH", body: { status, note } })).data;
export const deleteVehicle = async (id) => request(`/vehicles/${id}`, { method: "DELETE" });

// ---- Vehicle types (categories) --------------------------------------------
export const listCategories = async () => (await request("/categories")).data;
export const createCategory = async (name) => (await request("/categories", { method: "POST", body: { name } })).data;
export const updateCategory = async (id, name) => (await request(`/categories/${id}`, { method: "PUT", body: { name } })).data;
export const deleteCategory = async (id) => request(`/categories/${id}`, { method: "DELETE" });

// ---- Customers ------------------------------------------------------------
export const listCustomers = async (search) => (await request("/customers", { query: { search } })).data;
export const getCustomer = async (id) => (await request(`/customers/${id}`)).data;
export const createCustomer = async (body) => (await request("/customers", { method: "POST", body })).data;
export const updateCustomer = async (id, body) => (await request(`/customers/${id}`, { method: "PUT", body })).data;
export const deleteCustomer = async (id) => request(`/customers/${id}`, { method: "DELETE" });

// ---- Sales ----------------------------------------------------------------
export const listSales = async (query = {}) => {
  const res = await request("/sales", { query });
  return { data: res.data, pagination: res.pagination };
};
export const getSale = async (id) => (await request(`/sales/${id}`)).data;
export const createSale = async (body) => (await request("/sales", { method: "POST", body })).data;
export const settleSale = async (id, reference) =>
  (await request(`/sales/${id}/settle`, { method: "POST", body: { reference } })).data;
export const cancelSale = async (id, reason) =>
  (await request(`/sales/${id}/cancel`, { method: "POST", body: { reason } })).data;

// ---- Dashboard / insights -------------------------------------------------
export const getDashboard = async () => (await request("/dashboard/overview")).data;
export const refreshInsight = async () => (await request("/insights/refresh", { method: "POST" })).data;

// ---- Settings ---------------------------------------------------------------
export const getDealerProfile = async () => (await request("/settings")).data;
export const saveDealerProfile = async (body) => (await request("/settings", { method: "PUT", body })).data;

// ---- Users (admin) ----------------------------------------------------------
export const listUsers = async () => (await request("/users")).data;
export const createUser = async (body) => (await request("/users", { method: "POST", body })).data;
export const updateUser = async (id, body) => (await request(`/users/${id}`, { method: "PUT", body })).data;
export const resetUserPassword = async (id, newPassword) =>
  request(`/users/${id}/reset-password`, { method: "POST", body: { newPassword } });
export const deleteUser = async (id) => request(`/users/${id}`, { method: "DELETE" });

// ---- System ---------------------------------------------------------------
export async function getServerHealth() {
  try {
    return await request("/health");
  } catch {
    return { status: "offline" };
  }
}

export async function printThermalReceipt(saleId) {
  return (await request("/hardware/print-receipt", { method: "POST", body: { saleId } })).data;
}
