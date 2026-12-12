const LOOPBACK = new Set(["127.0.0.1", "::1"]);
export function assertLoopbackHost(host) {
    if (!LOOPBACK.has(host)) {
        throw new Error("开发服务只能绑定 127.0.0.1 或 ::1");
    }
}
