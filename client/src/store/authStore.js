import { create } from "zustand";
import { login as apiLogin, logout as apiLogout, fetchMe, getAuthToken } from "../lib/api";
import { ROLE_RANK } from "../lib/constants";

export const useAuthStore = create((set, get) => ({
  user: null,
  isInitializing: true,
  isLoggingIn: false,
  loginError: null,

  async initialize() {
    if (!getAuthToken()) {
      set({ isInitializing: false, user: null });
      return;
    }
    const user = await fetchMe();
    set({ user, isInitializing: false });
  },

  async login(email, password) {
    set({ isLoggingIn: true, loginError: null });
    try {
      const user = await apiLogin(email, password);
      set({ user, isLoggingIn: false });
      return user;
    } catch (error) {
      set({ loginError: error.message, isLoggingIn: false });
      throw error;
    }
  },

  logout() {
    apiLogout();
    set({ user: null });
  },

  hasRole(minRole) {
    const user = get().user;
    if (!user) return false;
    return (ROLE_RANK[user.role] || 0) >= (ROLE_RANK[minRole] || 0);
  },
}));
