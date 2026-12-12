# ADR-0001 本地运行时

状态：已采用，仅限本机演示。

页面用 Astro 5 和 TypeScript，不引入 React 或 StyleX。接口用 Node.js 24 的 `node:http`，开发时直接运行 TypeScript，构建后运行 `tsc` 输出。包管理器是 npm workspaces。

这是为了在本机复现闭环而选的最小组合，不是设计文件指定的唯一运行时。
