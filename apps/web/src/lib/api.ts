// 不再在接口 401 时自动跳回登录页：那会让登录成功后的页面因单个接口失败而闪退。
// 需要重新登录时，由用户主动点「退出登录」。
export async function kernelApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch("/api/v1" + path, {
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    ...init,
  });
  if (res.status === 401) {
    throw new Error("登录状态已失效，请重新登录");
  }
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`);
  return body as T;
}
