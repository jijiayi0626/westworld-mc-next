import { reactive } from "vue";
import { api, ApiError } from "@/lib/api";

export interface Me {
  id: number;
  username: string;
  email: string;
  role: string;
  status: string;
  avatar: string | null;
  bio: string;
  points: number;
  qq: string;
  discord: string;
  created_at: string;
  last_login_at: string | null;
  last_login_ip: string;
  mc_username: string | null;
  mc_uuid: string | null;
}

interface AuthState {
  user: Me | null;
  loading: boolean;
  error: string | null;
}

const state = reactive<AuthState>({ user: null, loading: true, error: null });

export async function refresh(): Promise<Me | null> {
  try {
    // 游客返回 data:null（可选登录态探测），不再以 401 报错呈现
    const me = await api<Me | null>("/user/me");
    state.user = me ?? null;
    state.error = null;
    return state.user;
  } catch (e) {
    state.user = null;
    if (e instanceof ApiError && e.status === 401) {
      state.error = null;
      return null;
    }
    const message = e instanceof Error ? e.message : "获取登录状态失败";
    state.error = message;
    throw e instanceof Error ? e : new Error(message);
  } finally {
    state.loading = false;
  }
}

export async function login(account: string, password: string): Promise<void> {
  await api("/auth/login", { method: "POST", body: JSON.stringify({ account, password }) });
  await refresh();
}

export async function register(username: string, email: string, password: string): Promise<void> {
  await api("/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email, password }),
  });
  await refresh();
}

export async function logout(): Promise<void> {
  try {
    await api("/auth/logout", { method: "POST" });
  } catch {
    /* 忽略，前端无论如何都清除本地态 */
  }
  state.user = null;
}

/** 全局只保留一份鉴权状态，页面通过 useAuth() 读取 */
export function useAuth() {
  return { state, refresh, login, register, logout };
}

/** 应用启动时调用一次 */
export function initAuth(): void {
  void refresh().catch(() => {});
  window.addEventListener("auth:unauthorized", () => {
    state.user = null;
    if (window.location.pathname !== "/login") {
      window.location.href = "/login";
    }
  });
}
