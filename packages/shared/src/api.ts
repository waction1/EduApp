/** API client for web (HttpOnly cookies + CSRF) and native (bearer tokens in SecureStore). */
export interface TokenStore {
  get(): Promise<string | null>;
  set(refreshToken: string | null): Promise<void>;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface ApiOptions {
  baseUrl: string;
  mode: "web" | "mobile";
  store?: TokenStore;
  readCookie?: (name: string) => string;
  fetcher?: typeof fetch;
}

export function createApi({ baseUrl, mode, store, readCookie, fetcher }: ApiOptions) {
  let access: string | null = null;
  let refreshing: Promise<boolean> | null = null;
  const send = fetcher ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function raw(path: string, method: string, body?: unknown): Promise<Response> {
    const headers: Record<string, string> = {};
    const multipart = typeof FormData !== "undefined" && body instanceof FormData;
    if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";
    if (mode === "mobile") {
      headers["X-Client"] = "mobile";
      if (access) headers.Authorization = `Bearer ${access}`;
    } else if (method !== "GET") {
      headers["X-CSRF-Token"] = readCookie?.("csrf") ?? "";
    }
    try {
      return await send(`${baseUrl}/api${path}`, {
        method, headers, credentials: mode === "web" ? "include" : "omit",
        body: body === undefined ? undefined : multipart ? (body as FormData) : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, "ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کنید");
    }
  }

  async function keepTokens(data: { access_token?: string; refresh_token?: string }) {
    if (mode !== "mobile" || !data.access_token) return;
    access = data.access_token;
    await store?.set(data.refresh_token ?? null);
  }

  /** Single-flight: refresh tokens rotate, so two parallel refreshes would revoke the session. */
  function refresh(): Promise<boolean> {
    // Browser tabs share one refresh cookie, so they also need to take turns.
    const locks = (globalThis.navigator as { locks?: { request<T>(name: string, run: () => Promise<T>): Promise<T> } } | undefined)?.locks;
    refreshing ??= (mode === "web" && locks ? locks.request("danesh.refresh", rotate) : rotate()).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function rotate(): Promise<boolean> {
    const token = mode === "mobile" ? await store?.get() : null;
    if (mode === "mobile" && !token) return false;
    const response = await raw("/auth/refresh", "POST", token ? { refresh_token: token } : {});
    if (!response.ok) {
      if (response.status === 401) await store?.set(null);
      return false;
    }
    await keepTokens(await response.json());
    return true;
  }

  async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    let response = await raw(path, method, body);
    const isLogin = path === "/auth/login" || path === "/auth/register";
    if (response.status === 401 && !isLogin && (await refresh())) response = await raw(path, method, body);
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, data?.detail ?? "خطای سرور");
    if (isLogin || path === "/auth/password") await keepTokens(data);
    return data as T;
  }

  async function logout() {
    const token = mode === "mobile" ? await store?.get() : null;
    await request("/auth/logout", "POST", token ? { refresh_token: token } : {});
    access = null;
    await store?.set(null);
  }

  return { request, logout, refresh, accessToken: () => access, baseUrl };
}
export type Api = ReturnType<typeof createApi>;
