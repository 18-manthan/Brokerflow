export const TOKEN_KEY = "hft_token";
export const LINK_BROKER_KEY = "hft_link_broker";
export const LOGIN_PATH = "/login";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function rolesFromToken(token?: string | null): string[] {
  const t = token ?? getToken();
  if (!t) return [];
  try {
    const payload = JSON.parse(atob(t.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")));
    return Array.isArray(payload.roles) ? payload.roles.map(String) : [];
  } catch {
    return [];
  }
}

export function isGuruRole(roles: string[]) {
  return roles.includes("GURU") || roles.includes("ADMIN");
}

export function isAdminRole(roles: string[]) {
  return roles.includes("ADMIN");
}
