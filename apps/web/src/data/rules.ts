// 真实参数：取自原版 Grok Bot 0.78.5（Electron 主程序 resources/app.asar）。
// 每条的出处见 app/MECHANICS.md 与 app/mechanics.json 的 source 字段。
// 这里只放「原版真的这么规定」的数，不放演示编出来的业务数字。

export type PermissionMode = 'always' | 'ask' | 'never';

export const PERMISSION_LABELS: Record<PermissionMode, string> = {
  always: '始终允许',
  ask: '每次询问',
  never: '从不允许',
};

// 原版审批弹层原文（zh-CN i18n key HLxo6k）：
// 「允许」在本轮剩余时间内适用于每个请求，而不只是这一个。
// 「始终允许」从现在起都适用，直到你在设置中移除它。
export const ALLOW_SCOPE_NOTE =
  '「允许」只在本轮剩余时间内对这类请求生效，不只是这一条；「始终允许」从现在起一直生效，直到在设置里改回「每次询问」。';

export const LIMITS = {
  /** 工作位 / 部门标签，1..100 字符 */
  labelMaxLength: 100,
  /** 插件凭据名，最长 128 字符 */
  secretNameMaxLength: 128,
  /** 插件凭据值，最大 4 KiB */
  secretValueMaxKiB: 4,
  /** 自动审核规则最多 20 条 */
  autoReviewMaxEntries: 20,
  /** 绑定码 6 位数字 */
  bindingCodeLength: 6,
  /** 单次读取文件上限 2,000,000 字节 */
  readFileMaxBytes: 2_000_000,
  /** 单次编辑内容上限 150,000 字符 */
  editFileMaxChars: 150_000,
} as const;

/** 原版 HTTP 重试：最多 5 次，500ms 起，×2 退避，单次上限 30s，只重试 429/5xx。 */
export const RETRY = {
  maxRetries: 5,
  baseDelayMs: 500,
  factor: 2,
  maxDelayMs: 30_000,
  retryOn: [429, 500, 502, 503, 504],
} as const;

/** 第 attempt 次重试（从 1 起）前的等待毫秒数：min(500 * 2^(n-1), 30000)。 */
export const retryDelayMs = (attempt: number) =>
  Math.min(RETRY.baseDelayMs * Math.pow(RETRY.factor, Math.max(0, attempt - 1)), RETRY.maxDelayMs);

export const shouldRetryStatus = (status: number) =>
  (RETRY.retryOn as readonly number[]).includes(status);

export const utf8Bytes = (s: string) => new TextEncoder().encode(s).length;
