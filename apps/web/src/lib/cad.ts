export type CadModel = {
  kind: "2d" | "3d" | "empty" | "binary";
  note: string;
  lines: Array<[[number, number], [number, number]]>;
  circles: Array<{ x: number; y: number; r: number }>;
  points: Array<[number, number, number]>;
  edges: Array<[[number, number, number], [number, number, number]]>;
};

const EMPTY: CadModel = { kind: "empty", note: "这份副本里没有可画的图元。", lines: [], circles: [], points: [], edges: [] };

export function readCad(name: string, text: string): CadModel {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!text.trim()) return { ...EMPTY, note: "订单只登记了文件名，副本里还没有几何。" };
  if (ext === "dwg" || text.startsWith("AC10")) {
    const version = text.slice(0, 6);
    return { ...EMPTY, kind: "binary", note: `二进制 DWG${version.startsWith("AC10") ? `（${version}）` : ""}只识别文件头，不把二进制猜成尺寸。请用 DXF 或 STEP。` };
  }
  if (ext === "dxf" || text.includes("SECTION")) return readDxf(text);
  if (ext === "step" || ext === "stp" || text.includes("ISO-10303-21")) return readStep(text);
  return EMPTY;
}

function readDxf(text: string): CadModel {
  const lines = text.split(/\r?\n/);
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i].trim(), lines[i + 1].trim()]);
  const model: CadModel = { kind: "2d", note: "DXF 图元来自文件本身。", lines: [], circles: [], points: [], edges: [] };
  let entity = "";
  let bag: Record<string, number> = {};
  const flush = () => {
    if (entity === "LINE" && num(bag, "10") && num(bag, "20") && num(bag, "11") && num(bag, "21")) {
      model.lines.push([[bag["10"], bag["20"]], [bag["11"], bag["21"]]]);
    }
    if (entity === "CIRCLE" && num(bag, "10") && num(bag, "20") && num(bag, "40")) {
      model.circles.push({ x: bag["10"], y: bag["20"], r: bag["40"] });
    }
    entity = "";
    bag = {};
  };
  for (const [code, value] of pairs) {
    if (code === "0") {
      flush();
      entity = value;
      continue;
    }
    if (!entity) continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) bag[code] = parsed;
  }
  flush();
  if (!model.lines.length && !model.circles.length) return { ...EMPTY, note: "DXF 里没有 LINE 或 CIRCLE。" };
  return model;
}

function num(bag: Record<string, number>, code: string): boolean {
  return Number.isFinite(bag[code]);
}

function readStep(text: string): CadModel {
  const points = new Map<string, [number, number, number]>();
  const vertex = new Map<string, string>();
  const edges: CadModel["edges"] = [];
  const pointRe = /#(\d+)\s*=\s*CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*([-+0-9.eE]+)\s*,\s*([-+0-9.eE]+)\s*,\s*([-+0-9.eE]+)\s*\)/g;
  for (const match of text.matchAll(pointRe)) {
    points.set(match[1], [Number(match[2]), Number(match[3]), Number(match[4])]);
  }
  const vertexRe = /#(\d+)\s*=\s*VERTEX_POINT\s*\(\s*'[^']*'\s*,\s*#(\d+)/g;
  for (const match of text.matchAll(vertexRe)) vertex.set(match[1], match[2]);
  const edgeRe = /EDGE_CURVE\s*\(\s*'[^']*'\s*,\s*#(\d+)\s*,\s*#(\d+)/g;
  for (const match of text.matchAll(edgeRe)) {
    const a = points.get(vertex.get(match[1]) ?? "");
    const b = points.get(vertex.get(match[2]) ?? "");
    if (a && b) edges.push([a, b]);
  }
  const cloud = [...points.values()];
  if (!cloud.length) return { ...EMPTY, note: "STEP 里没有 CARTESIAN_POINT。" };
  return {
    kind: "3d",
    note: edges.length ? "三维线来自文件里的点和边。外框只是这些点的范围，不是产品尺寸。" : "文件里只有点。外框只是这些点的范围，不是产品尺寸。",
    lines: [],
    circles: [],
    points: cloud,
    edges,
  };
}

export function paintCad(canvas: HTMLCanvasElement, model: CadModel): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.clientWidth || 640;
  const height = 360;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#12201a";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#d7efe4";
  ctx.fillStyle = "#eaf6ef";
  ctx.lineWidth = 1.4;
  if (model.kind === "2d") paint2d(ctx, model, width, height);
  if (model.kind === "3d") paint3d(ctx, canvas, model, width, height);
}

function paint2d(ctx: CanvasRenderingContext2D, model: CadModel, width: number, height: number): void {
  const xs = model.lines.flatMap((line) => [line[0][0], line[1][0]]).concat(model.circles.flatMap((circle) => [circle.x - circle.r, circle.x + circle.r]));
  const ys = model.lines.flatMap((line) => [line[0][1], line[1][1]]).concat(model.circles.flatMap((circle) => [circle.y - circle.r, circle.y + circle.r]));
  if (!xs.length || !ys.length) return;
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const scale = (Math.min(width, height) - 48) / span;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const map = (x: number, y: number): [number, number] => [width / 2 + (x - cx) * scale, height / 2 - (y - cy) * scale];
  ctx.beginPath();
  for (const line of model.lines) {
    const a = map(line[0][0], line[0][1]);
    const b = map(line[1][0], line[1][1]);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }
  ctx.stroke();
  for (const circle of model.circles) {
    const center = map(circle.x, circle.y);
    ctx.beginPath();
    ctx.arc(center[0], center[1], Math.abs(circle.r) * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function paint3d(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, model: CadModel, width: number, height: number): void {
  const yaw = Number(canvas.dataset.yaw || "0.6");
  const pitch = Number(canvas.dataset.pitch || "0.4");
  const pts = model.points;
  const project = (p: [number, number, number]): [number, number] => {
    const x = p[0] * Math.cos(yaw) - p[2] * Math.sin(yaw);
    const z = p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw);
    const y = p[1] * Math.cos(pitch) - z * Math.sin(pitch);
    return [x, y];
  };
  const flat = pts.map(project);
  const xs = flat.map((p) => p[0]);
  const ys = flat.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1);
  const scale = (Math.min(width, height) - 48) / span;
  const ox = (Math.min(...xs) + Math.max(...xs)) / 2;
  const oy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const map = (p: [number, number, number]): [number, number] => {
    const q = project(p);
    return [width / 2 + (q[0] - ox) * scale, height / 2 - (q[1] - oy) * scale];
  };
  ctx.beginPath();
  const segments = model.edges.length ? model.edges : boxEdges(pts);
  for (const edge of segments) {
    const a = map(edge[0]);
    const b = map(edge[1]);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
  }
  ctx.stroke();
  ctx.fillStyle = "#8fd0b4";
  for (const point of pts) {
    const dot = map(point);
    ctx.fillRect(dot[0] - 1.5, dot[1] - 1.5, 3, 3);
  }
}

function boxEdges(points: Array<[number, number, number]>): CadModel["edges"] {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const point of points) {
    for (let i = 0; i < 3; i += 1) {
      min[i] = Math.min(min[i], point[i]);
      max[i] = Math.max(max[i], point[i]);
    }
  }
  const corners: Array<[number, number, number]> = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) corners.push([x, y, z]);
  const edges: CadModel["edges"] = [];
  for (let i = 0; i < corners.length; i += 1) {
    for (let j = i + 1; j < corners.length; j += 1) {
      const diff = corners[i].filter((value, index) => value !== corners[j][index]).length;
      if (diff === 1) edges.push([corners[i], corners[j]]);
    }
  }
  return edges;
}

export function bindCadRotate(canvas: HTMLCanvasElement, redraw: () => void): void {
  if (canvas.dataset.bound === "1") return;
  canvas.dataset.bound = "1";
  canvas.dataset.yaw = "0.6";
  canvas.dataset.pitch = "0.4";
  let lastX = 0;
  let lastY = 0;
  let drag = false;
  canvas.addEventListener("pointerdown", (event) => {
    drag = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointerup", () => {
    drag = false;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const yaw = Number(canvas.dataset.yaw || "0") + (event.clientX - lastX) * 0.01;
    const pitch = Math.max(-1.2, Math.min(1.2, Number(canvas.dataset.pitch || "0") + (event.clientY - lastY) * 0.01));
    canvas.dataset.yaw = String(yaw);
    canvas.dataset.pitch = String(pitch);
    lastX = event.clientX;
    lastY = event.clientY;
    redraw();
  });
}
