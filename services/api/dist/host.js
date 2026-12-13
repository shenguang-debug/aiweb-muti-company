import os from "node:os";
const LOOPBACK = new Set(["127.0.0.1", "::1"]);
const SKIP_ADAPTER = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|tailscale|loopback|bluetooth|npcap|zerotier|singbox|clash/i;
export function assertLoopbackHost(host) {
    if (!LOOPBACK.has(host)) {
        throw new Error("开发服务只能绑定 127.0.0.1 或 ::1");
    }
}
export function isPrivateIpv4(host) {
    const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (!match)
        return false;
    const parts = match.slice(1).map(Number);
    if (parts.some((part) => part > 255))
        return false;
    const [a, b] = parts;
    if (a === 10)
        return true;
    if (a === 192 && b === 168)
        return true;
    if (a === 172 && b >= 16 && b <= 31)
        return true;
    return false;
}
export function assertBindHost(host) {
    if (LOOPBACK.has(host) || isPrivateIpv4(host))
        return;
    throw new Error("开发服务只能绑定 127.0.0.1、::1 或本机局域网地址");
}
export function lanIpv4() {
    const found = [];
    for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
        if (SKIP_ADAPTER.test(name))
            continue;
        for (const addr of addrs ?? []) {
            const family = addr.family;
            const v4 = family === "IPv4" || family === 4;
            if (!v4 || addr.internal || !isPrivateIpv4(addr.address))
                continue;
            found.push({ name, address: addr.address });
        }
    }
    found.sort((left, right) => rank(left.name) - rank(right.name));
    return found[0]?.address ?? null;
}
function rank(name) {
    if (/wi-?fi|wlan|wireless/i.test(name))
        return 0;
    if (/以太网|ethernet/i.test(name))
        return 1;
    return 2;
}
