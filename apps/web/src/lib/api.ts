export function sendToLogin(): void {
  location.replace("/login/?next=" + encodeURIComponent(location.pathname + location.search));
}

export async function kernelApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch("/api/v1" + path, {
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    ...init,
  });
  if (res.status === 401) {
    sendToLogin();
    throw new Error("未登录");
  }
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`);
  return body as T;
}
