/**
 * 清排插件清单（manifest registry）。
 *
 * 这里只实现 VS Code 扩展机制里我们真正需要的部分：
 * 声明式贡献点 + 启用状态 + 能力边界。
 * 没有扩展宿主、没有任意网络/shell，也不是把 VS Code 的插件生态搬过来。
 */
export type ExtensionManifest = {
  id: string;
  name: string;
  publisher: 'qingpai';
  version: string;
  description: string;
  icon: string;
  accent?: string;
  activationEvents: string[];
  capabilities: {
    network: boolean;
    shell: boolean;
    filesystem: 'none' | 'workspace-read';
  };
  contributes: {
    commands?: { command: string; title: string }[];
    previewers?: { id: string; extensions: string[] }[];
  };
  /** 公司市场统一上架，部门只能启用/停用 */
  market: 'company';
};

export const EXTENSION_STORAGE_KEY = 'qp.extensions.v1';

export const EXTENSIONS: ExtensionManifest[] = [
  {
    id: 'qingpai.markdown',
    name: 'Markdown / 代码预览',
    publisher: 'qingpai',
    version: '1.0.0',
    description: 'GFM 全格式渲染与代码分栏；只读工作区文件。',
    icon: 'T',
    activationEvents: ['onLanguage:markdown', 'onCommand:markdown.openPreview'],
    capabilities: { network: false, shell: false, filesystem: 'workspace-read' },
    contributes: {
      commands: [{ command: 'markdown.openPreview', title: '打开 Markdown 预览' }],
      previewers: [{ id: 'markdown', extensions: ['.md', '.markdown'] }],
    },
    market: 'company',
  },
  {
    id: 'qingpai.sql',
    name: 'SQL 数据浏览器',
    publisher: 'qingpai',
    version: '1.0.0',
    description: '内置 SQLite 订单 / 零件 / 故障只读浏览，写操作走宿主 API。',
    icon: 'SQL',
    accent: '#e3b341',
    activationEvents: ['onCommand:sql.open', 'onLanguage:sql'],
    capabilities: { network: false, shell: false, filesystem: 'workspace-read' },
    contributes: {
      commands: [{ command: 'sql.open', title: '打开 SQL 数据浏览器' }],
      previewers: [{ id: 'sql', extensions: ['.db', '.sqlite'] }],
    },
    market: 'company',
  },
  {
    id: 'qingpai.office',
    name: 'Office 文档预览',
    publisher: 'qingpai',
    version: '1.0.0',
    description: 'Word / Excel / PPT / 公式预览，Rust OOXML 解析，不调用外部程序。',
    icon: 'O',
    activationEvents: ['onLanguage:office'],
    capabilities: { network: false, shell: false, filesystem: 'workspace-read' },
    contributes: {
      previewers: [{ id: 'office', extensions: ['.docx', '.xlsx', '.pptx'] }],
    },
    market: 'company',
  },
  {
    id: 'qingpai.code',
    name: '代码 / 多语言预览',
    publisher: 'qingpai',
    version: '1.0.0',
    description: 'Rust / Python / TS / SQL / JSON / YAML / C++ 文本预览。',
    icon: '⌘',
    accent: '#8b949e',
    activationEvents: ['onLanguage:code'],
    capabilities: { network: false, shell: false, filesystem: 'workspace-read' },
    contributes: {
      previewers: [{ id: 'code', extensions: ['.rs', '.py', '.ts', '.json', '.yaml', '.cpp'] }],
    },
    market: 'company',
  },
  {
    id: 'qingpai.cad',
    name: 'CAD / STEP 预览',
    publisher: 'qingpai',
    version: '1.0.0',
    description: '图纸与三维模型缩略图；只读本地工作区。',
    icon: 'C',
    activationEvents: ['onLanguage:cad'],
    capabilities: { network: false, shell: false, filesystem: 'workspace-read' },
    contributes: {
      previewers: [{ id: 'cad', extensions: ['.step', '.stp'] }],
    },
    market: 'company',
  },
];

export function extensionEnabled(id: string): boolean {
  try {
    const raw = localStorage.getItem(EXTENSION_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    return map[id] !== false;
  } catch {
    return true;
  }
}

export function setExtensionEnabled(id: string, enabled: boolean): void {
  let map: Record<string, boolean> = {};
  try {
    const raw = localStorage.getItem(EXTENSION_STORAGE_KEY);
    map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    map = {};
  }
  map[id] = enabled;
  localStorage.setItem(EXTENSION_STORAGE_KEY, JSON.stringify(map));
}
