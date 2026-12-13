# 参与修改

1. 不要把服务绑到 `0.0.0.0`。局域网只听本机当前的私有地址。
2. 不要把演示数字写成已确认的报价、成本或验收标准。
3. 部门记忆只追加版本，不覆盖旧记录，也不自动并进公司知识。
4. Skill 不执行，也不授予权限。固定插件不能从反馈表单里新增。
5. 改完网页后运行 `npm run build -w @platform/web`，改完接口后运行 `npm run build -w @platform/api`，再用 `npm test` 看 Node 测试。

## 本机启动

已经开着 PowerShell 时，在仓库根目录执行：

```powershell
.\scripts\start-all.ps1
```

整行都要有，不要只粘贴后面的参数。浏览器打开 <http://127.0.0.1:4310>。内核只听 `[::1]:4310`，网页进程再把 `/api/v1` 转过去。

## 局域网启动

两台电脑先连同一个 WiFi。当前窗口如果已经在 `scripts` 目录里，执行：

```powershell
.\start-lan.ps1
```

在仓库根目录则执行：

```powershell
.\scripts\start-lan.ps1
```

`-ExecutionPolicy` 不是一条独立命令。只有再开一个 `powershell.exe` 时才把它写在前面，而且要从仓库根目录：

```powershell
powershell.exe -ExecutionPolicy Bypass -File .\scripts\start-lan.ps1
```

脚本做三件事：

- 抓当前上网卡上的私有地址，优先 WiFi，其次以太网。只认 `10`、`192.168` 和 `172.16`–`172.31`。虚拟网卡、Wsl、Docker 会跳过。
- 内核继续只绑 `[::1]:4310`。网页除了 `127.0.0.1:4310`，再加听刚才抓到的那一个地址，例如 `http://192.168.1.4:4310`。
- 把局域网地址复制到剪贴板，并打印出来。

另一台电脑打开打印出来的那个地址。不要改成 `0.0.0.0`，也不要把内核暴露到局域网。地址随这次联网变化，以终端里那一行为准。

Windows 若弹出防火墙，只允许专用网络。弹窗没出现、另一台又打不开时，到「Windows 安全中心 → 防火墙 → 允许应用通过防火墙」，给这次的 `node.exe` 勾上专用网络。

`scripts/lan.ps1` 是同一份脚本的入口，参数原样交给 `scripts/start-lan.ps1`。
