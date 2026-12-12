const KEY = "qp.settings.v1";

export type DeskHome = "agent" | "files" | "plugins" | "memory" | "query";
export type DeskLayout = "split" | "focus" | "review";

export type Prefs = {
  home: DeskHome;
  layout: DeskLayout;
  /** 勾选后这台浏览器的登录 Cookie 保留 30 天。 */
  rememberDevice: boolean;
};

const HOMES = new Set<DeskHome>(["agent", "files", "plugins", "memory", "query"]);
const LAYOUTS = new Set<DeskLayout>(["split", "focus", "review"]);

export function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") as Partial<Prefs> | null;
    return {
      home: raw && HOMES.has(raw.home as DeskHome) ? (raw.home as DeskHome) : "agent",
      layout: raw && LAYOUTS.has(raw.layout as DeskLayout) ? (raw.layout as DeskLayout) : "split",
      rememberDevice: raw?.rememberDevice === false ? false : true,
    };
  } catch {
    return { home: "agent", layout: "split" };
  }
}

export function savePrefs(next: Prefs): void {
  localStorage.setItem(KEY, JSON.stringify(next));
  document.dispatchEvent(new CustomEvent("qp-settings"));
}
