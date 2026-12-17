/* 客户中心：用户资料、现有订单、话题式对话（附件 / 订单表单 / 转人工） */
import { renderMarkdown } from "../../lib/markdown";

(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "¥" + Number(n || 0).toLocaleString("zh-CN");
  const pad = (n) => String(n).padStart(2, "0");
  const day = (ms) => {
    if (!ms) return "—";
    const d = new Date(Number(ms));
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const when = (ms) => {
    if (!ms) return "—";
    const d = new Date(Number(ms));
    if (isNaN(d.getTime())) return "—";
    const y = d.getFullYear() === new Date().getFullYear() ? "" : `${d.getFullYear()}-`;
    return `${y}${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  function toast(msg, bad) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.className = "toast"), 2600);
  }

  async function get(path) {
    const res = await fetch(path);
    if (res.status === 401) {
      location.replace("/login?next=/customer/");
      throw new Error("未登录");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
  }

  async function post(path, body) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    if (res.status === 401) {
      location.replace("/login?next=/customer/");
      throw new Error("未登录");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
  }

  let profile = {};
  let folders = [];
  let folderOrders = [];
  let folderName = "";
  let topics = [];
  let currentTopicId = "";
  let messages = [];
  let mode = "ai";
  let holderName = "";
  let sending = false;
  let uploading = false;
  let catalog = [];

  async function boot() {
    try {
      const data = await get("/api/v1/me/overview");
      const c = (profile = data.customer || {});
      const u = data.user || {};
      $("brand").textContent = data.company || "清排智造";
      document.title = `${c.company || "客户中心"} · ${data.company || ""}`;
      $("who-name").textContent = `${c.contact || u.name} · ${c.company || ""}`;
      $("who-org").textContent = "客户中心";
      $("cust-company").textContent = c.company || "";
      $("cust-contact").textContent = `${c.contact || ""}${c.phone ? " · " + c.phone : ""}`;
      $("avatar").textContent = (c.company || "客").slice(0, 1);
      $("cust-account").textContent = c.account || "—";
      $("cust-contact-line").textContent = c.contact || "—";
      $("cust-phone-line").textContent = c.phone || "—";
      $("cust-email-line").textContent = c.email || "—";
      $("cust-address-line").textContent = c.address || "—";
      $("edit-contact").value = c.contact || "";
      $("edit-phone").value = c.phone || "";
      $("edit-email").value = c.email || "";
      $("edit-address").value = c.address || "";
      $("cust-facts").innerHTML = `
        <div class="person"><b>联系人</b><span>${esc(c.contact || "")}</span></div>
        <div class="person"><b>电话</b><span>${esc(c.phone || "")}</span></div>
        <div class="person"><b>邮箱</b><span>${esc(c.email || "—")}</span></div>
        <div class="person"><b>账号</b><span>${esc(c.account || "")}</span></div>`;
      folders = c.folders || [];
      $("folders").innerHTML = folders.length
        ? folders.map((f, i) => `<button class="folder-btn" type="button" data-folder="${i}" data-name="${esc(f)}">${esc(f)}</button>`).join("")
        : '<span class="small muted">还没有文件夹</span>';
      $("folders").onclick = (event) => {
        const button = event.target.closest("[data-folder]");
        if (!button) return;
        openFolder(folders[Number(button.dataset.folder)], button);
      };

      loadSuggests();
      await loadTopics();
      await loadOrders();
    } catch (e) {
      toast(e.message, true);
    }
  }

  function loadSuggests() {
    const picks = ["我这批订单到哪一步了？", "10L 箱式侧抽的清灰周期？", "合同和报价单放在哪个文件夹？"];
    $("suggests").innerHTML = picks.map((p) => `<button class="suggest" type="button" data-q="${esc(p)}">${esc(p)}</button>`).join("");
    $("suggests")
      .querySelectorAll("[data-q]")
      .forEach((b) => b.addEventListener("click", () => send(b.dataset.q)));
  }

  /* ------------------------------------------------ 资料文件夹（可点击） */
  function openFolder(name, button) {
    document.querySelectorAll(".folder-btn").forEach((el) => el.classList.toggle("on", el === button));
    folderName = name || "";
    renderFolder();
  }

  function refreshFolder() {
    if (!folderName) return;
    const button = [...document.querySelectorAll(".folder-btn")].find((el) => el.dataset.name === folderName) || null;
    if (button) document.querySelectorAll(".folder-btn").forEach((el) => el.classList.toggle("on", el === button));
    renderFolder();
  }

  function renderFolder() {
    if (!folderName) return;
    const view = $("folder-view");
    view.hidden = false;
    const cards = folderCards(folderName);
    view.innerHTML =
      `<p class="small muted folder-title">${esc(folderName)}</p>` +
      (cards.length ? cards.join("") : `<p class="small muted" style="margin:0">${esc(folderName)}里还没有文件。</p>`);
  }

  function folderCards(name) {
    if (name.includes("订单")) {
      return folderOrders.map(
        (o) =>
          `<button class="file-row" type="button" data-order="${esc(o.id || "")}"><b>${esc(o.id || "")} ${esc(o.productName || "")}</b><span>${esc(o.stageName || "")} · ${esc(o.statusLabel || o.status || "")}</span><span class="go">查看订单进度 →</span></button>`
      );
    }
    if (name.includes("售后")) {
      return folderOrders.flatMap((o) =>
        (o.workOrders || []).map(
          (w) =>
            `<button class="file-row" type="button" data-order="${esc(o.id || "")}"><b>${esc(o.id || "")} ${esc(o.productName || "")}</b><span>${esc(w.status || "")}${w.processContent || w.remark ? " · " + esc(String(w.processContent || w.remark).slice(0, 40)) : ""}${w.acceptedBy ? " · 接单人 " + esc(w.acceptedBy) : ""}${w.repairer ? " · 维修人 " + esc(w.repairer) : ""}</span><span class="go">查看订单进度 →</span></button>`
        )
      );
    }
    if (name.includes("沟通")) {
      return [...topics]
        .sort((a, b) => (b.lastAt || b.at || 0) - (a.lastAt || a.at || 0))
        .map(
          (t) =>
            `<button class="file-row" type="button" data-topic="${esc(t.id || "")}"><b>${esc(t.title || "新话题")}</b><span>${
              t.count ? `${t.count} 条消息 · ${esc(String(t.preview || "").slice(0, 40))}` : "还没有消息"
            }</span><span class="go">打开这个话题 →</span></button>`
        );
    }
    return [];
  }

  function focusOrder(id) {
    const card = [...document.querySelectorAll("[data-order-card]")].find((el) => el.dataset.orderCard === id);
    if (!card) {
      toast("现有订单里没有找到这张单", true);
      return;
    }
    card.querySelectorAll("details").forEach((d) => (d.open = true));
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("flash");
    clearTimeout(focusOrder._t);
    focusOrder._t = setTimeout(() => card.classList.remove("flash"), 1800);
  }

  $("folder-view").addEventListener("click", async (event) => {
    const orderBtn = event.target.closest("[data-order]");
    if (orderBtn) {
      focusOrder(orderBtn.dataset.order || "");
      return;
    }
    const topicBtn = event.target.closest("[data-topic]");
    if (topicBtn) {
      await openTopic(topicBtn.dataset.topic || "");
      $("chat-card").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  /* ------------------------------------------------ 账单与订单 */
  async function loadOrders() {
    const data = await get("/api/v1/me/orders");
    const list = data.data || [];
    folderOrders = list;
    if (!list.length) {
      $("bills").innerHTML = '<p class="small muted" style="margin:0">还没有账单。</p>';
      $("orders").innerHTML = '<p class="small muted" style="margin:0">名下暂时没有在办订单。可以在对话里点「＋ → 填写订单信息」提交一张。</p>';
      refreshFolder();
      return;
    }
    renderBills(list);
    $("orders").innerHTML = list
      .map(
        (o) => `
      <div class="order" data-order-card="${esc(o.id || "")}">
        <div class="top"><b>${esc(o.productName || "")}</b><span class="status ${o.status === "done" ? "done" : o.risk ? "warn" : ""}">${esc(o.statusLabel || o.status)}</span></div>
        <div class="sub">${esc(o.id)} · ${o.qty} 套 · ${money(o.amount)} · 定金 ${money(o.deposit || 0)} · 尾款 ${money(o.balance != null ? o.balance : Math.max(0, Number(o.amount || 0) - Number(o.deposit || 0)))}</div>
        <div class="bar"><i style="width:${Math.max(2, Math.min(100, Number(o.progress) || 0))}%"></i></div>
        <div class="sub">${esc(o.stageName || "")} · 进度 ${o.progress}% · 交期 ${day(o.dueAt)}${o.acceptedBy ? ` · 接单人 ${esc(o.acceptedBy)}` : ""}${o.servedBy ? ` · 服务人 ${esc(o.servedBy)}` : ""}</div>
        ${
          (o.events || []).length
            ? `<details><summary>看进度记录</summary><ul class="events">${o.events.map((e) => `<li>${day(e.at)} ${esc(e.title)}</li>`).join("")}</ul></details>`
            : ""
        }
        ${
          (o.workOrders || []).length
            ? `<details><summary>售后工单 ${o.workOrders.length}</summary><ul class="events">${o.workOrders
                .map((w) => {
                  const lock = w.lockedPart && w.lockedPart.partNo
                    ? `<br><span class="small muted">锁定零件：<span class="mono">${esc(w.lockedPart.partNo)}</span> ${esc(w.lockedPart.name || "")}</span>`
                    : "";
                  const handlers = [
                    w.acceptedBy ? `接单人：${esc(w.acceptedBy)}` : "",
                    w.repairer ? `维修人：${esc(w.repairer)}` : "",
                    w.service ? `提供的服务：${esc(w.service)}` : "",
                  ].filter(Boolean);
                  const who = handlers.length ? `<br><span class="small muted">${handlers.join(" · ")}</span>` : "";
                  return `<li>${esc(w.status)} · ${esc(w.processContent || w.remark || "")}${lock}${who}</li>`;
                })
                .join("")}</ul></details>`
            : ""
        }
      </div>`
      )
      .join("");
    refreshFolder();
  }

  function renderBills(list) {
    $("bills").innerHTML = list
      .map((o) => {
        const amount = Number(o.amount || 0);
        const deposit = Number(o.deposit || 0);
        const balance = Number(o.balance != null ? o.balance : Math.max(0, amount - deposit));
        const paid = o.status === "paid" || o.status === "done" || o.progress >= 100;
        return `<div class="bill-row">
          <div class="bill-main"><b>${esc(o.id || o.billId || "")}</b><span>${esc(o.productName || "")} · ${esc(o.statusLabel || o.status || "")}</span></div>
          <div class="bill-money"><b>${money(amount)}</b><span>定金 ${money(deposit)} · ${paid ? "已结清" : "待付 " + money(balance)}</span></div>
        </div>`;
      })
      .join("");
  }

  /* ------------------------------------------------ 话题式对话 */
  function currentTopic() {
    return topics.find((t) => t.id === currentTopicId) || null;
  }

  function applyTopicMeta(topic, list) {
    if (topic && topic.id) {
      let row = topics.find((t) => t.id === topic.id);
      if (!row) {
        row = { ...topic, count: 0, preview: "", lastAt: topic.at || 0 };
        topics.unshift(row);
      } else {
        row.title = topic.title || row.title;
        row.at = topic.at || row.at;
      }
      const top = list[list.length - 1];
      row.count = list.length;
      row.lastAt = top ? top.at : row.at;
      row.preview = top ? String(top.text || "") : "";
    }
    refreshFolder();
  }

  async function loadTopics() {
    const data = await get("/api/v1/me/topics");
    topics = data.topics || [];
    mode = data.mode || "ai";
    holderName = data.holderName || "";
    if (!topics.length) {
      const created = await post("/api/v1/me/topics", {});
      if (created.topic) topics = [{ ...created.topic, count: 0, preview: "", lastAt: created.topic.at || 0 }];
      currentTopicId = (created.topic && created.topic.id) || "";
      messages = [];
      mode = created.mode || "ai";
      holderName = created.holderName || "";
      renderAll();
      return;
    }
    const pick = topics.some((t) => t.id === currentTopicId) ? currentTopicId : topics[0].id;
    await openTopic(pick, true);
  }

  async function openTopic(id, silent) {
    if (!id) return;
    try {
      const data = await get(`/api/v1/me/topics/${encodeURIComponent(id)}`);
      currentTopicId = id;
      messages = data.messages || [];
      mode = data.mode || "ai";
      holderName = data.holderName || "";
      applyTopicMeta(data.topic, messages);
      renderAll();
    } catch (e) {
      if (!silent) toast(e.message, true);
    }
  }

  async function refreshCurrent() {
    if (!currentTopicId) return;
    try {
      const data = await get(`/api/v1/me/topics/${encodeURIComponent(currentTopicId)}`);
      messages = data.messages || [];
      mode = data.mode || "ai";
      holderName = data.holderName || "";
      applyTopicMeta(data.topic, messages);
      const listed = await get("/api/v1/me/topics").catch(() => null);
      if (listed && listed.topics) {
        topics = listed.topics;
        mode = listed.mode || mode;
        holderName = listed.holderName || holderName;
      }
      renderAll();
    } catch (_) {}
  }

  async function newTopic(silent) {
    const current = currentTopic();
    if (current && !current.count && !messages.length && current.title === "新话题") {
      if (!silent) toast("当前已经是新话题，直接提问就行");
      $("msg").focus();
      return;
    }
    try {
      const data = await post("/api/v1/me/topics", {});
      const topic = data.topic || {};
      if (topic.id) topics.unshift({ ...topic, count: 0, preview: "", lastAt: topic.at || 0 });
      currentTopicId = topic.id || "";
      messages = [];
      mode = data.mode || "ai";
      holderName = data.holderName || "";
      refreshFolder();
      renderAll();
      $("msg").focus();
    } catch (e) {
      if (!silent) toast(e.message, true);
    }
  }

  function renderAll() {
    renderTopics();
    renderTopicName();
    renderStatus();
    renderMessages();
  }

  function renderTopics() {
    const rows = [...topics].sort((a, b) => (b.lastAt || b.at || 0) - (a.lastAt || a.at || 0));
    if (!rows.length) {
      $("history").innerHTML = '<p class="small muted" style="margin:0">还没有记录。你在下面问一句就会留在这里。</p>';
      return;
    }
    $("history").innerHTML = rows
      .map(
        (t) => `<button class="topic-item${t.id === currentTopicId ? " on" : ""}" type="button" data-topic="${esc(t.id || "")}">
          <span class="topic-top"><b>${esc(t.title || "新话题")}</b><time>${esc(when(t.lastAt || t.at))}</time></span>
          <span class="topic-sub">${t.count ? `${t.count} 条消息 · ${esc(String(t.preview || "").slice(0, 42))}` : "还没有消息，点开继续问"}</span>
        </button>`
      )
      .join("");
  }

  $("history").addEventListener("click", (event) => {
    const item = event.target.closest("[data-topic]");
    if (!item) return;
    openTopic(item.dataset.topic || "");
  });

  function renderTopicName() {
    const t = currentTopic();
    $("topic-name").textContent = t ? `话题 · ${t.title || "新话题"}` : "新话题";
  }

  function renderStatus() {
    const box = $("chat-status");
    const btn = $("human-btn");
    if (mode === "human") {
      box.hidden = false;
      box.className = "chat-status human";
      box.textContent = `人工客服${holderName ? " " + holderName : ""}已接入，助手先不回复。`;
    } else if (mode === "waiting") {
      box.hidden = false;
      box.className = "chat-status";
      box.textContent = "已转人工，等待客服接入。助手先不回复，可以继续在这里留言。";
    } else {
      box.hidden = true;
      box.textContent = "";
      box.className = "chat-status";
    }
    btn.disabled = mode !== "ai";
    btn.title = mode === "ai" ? "转给人工客服同事" : mode === "waiting" ? "已转人工，等待客服接入" : "人工客服已接入";
  }

  function filesHtml(files) {
    if (!files || !files.length) return "";
    return (
      `<div class="files">` +
      files
        .map((f) => {
          if (f.kind === "order") {
            return `<div class="attach-order"><b>${esc(f.name || "")}</b><span class="mono">${esc(f.id || "")}</span><span>${esc(f.detail || "")}</span></div>`;
          }
          if (f.kind === "image") {
            return `<img class="attach-pic" src="/api/v1/portal/files/${encodeURIComponent(f.id || "")}" alt="${esc(f.name || "图片")}" />`;
          }
          return `<a class="attach-file" href="/api/v1/portal/files/${encodeURIComponent(f.id || "")}" target="_blank" rel="noopener">${esc(f.name || "文件")}</a>`;
        })
        .join("") +
      `</div>`
    );
  }

  function visibleText(m, files) {
    const raw = String(m.text || "").trim();
    if (!raw) return "";
    if (!files.length) return raw;
    if (/^（(图片|文件|附件)）$/.test(raw)) return "";
    if (files.some((f) => f.kind !== "order" && (raw === `（图片 ${f.name}）` || raw === `（文件 ${f.name}）`))) return "";
    return raw;
  }

  function bubbleFor(m) {
    const mine = m.from === "customer";
    const human = m.from === "staff";
    const files = Array.isArray(m.files) ? m.files : [];
    const div = document.createElement("div");
    div.className = "msg " + (mine ? "user" : "bot");
    const text = visibleText(m, files);
    let html = "";
    if (text) html += mine ? esc(text).replace(/\n/g, "<br />") : `<div class="md">${renderMarkdown(text)}</div>`;
    html += filesHtml(files);
    const who = mine ? "我" : human ? (m.name ? `人工客服 · ${m.name}` : "人工客服") : "客服助手";
    const time = m.at ? new Date(Number(m.at)).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "";
    html += `<div class="msg-who">${esc(who)}${time ? " · " + esc(time) : ""}</div>`;
    div.innerHTML = html;
    return div;
  }

  function emptyChatText() {
    if (mode === "human") return "人工客服已接入，直接在这里说就行。";
    if (mode === "waiting") return "已转人工，等待客服接入。也可以先在这里留言。";
    return "问选型、工况、交期、资料位置都可以。也可以点「＋」上传图片、文件，或填写订单信息。";
  }

  function renderMessages() {
    const log = $("chat-log");
    log.innerHTML = "";
    if (!messages.length) {
      const empty = document.createElement("div");
      empty.className = "chat-empty";
      empty.id = "chat-empty";
      empty.textContent = emptyChatText();
      log.appendChild(empty);
      return;
    }
    messages.forEach((m) => log.appendChild(bubbleFor(m)));
    log.scrollTop = log.scrollHeight;
  }

  function transferHuman() {
    if (mode !== "ai") {
      toast(mode === "waiting" ? "已经转人工了，正在等客服接入" : "人工客服已接入，直接在这里说就行");
      return;
    }
    void send("转人工");
  }

  async function send(text, files) {
    const q = (text != null ? text : $("msg").value).trim();
    const atts = files || [];
    if (!q && !atts.length) return;
    if (sending) return;
    if (!currentTopicId) await newTopic(true);
    if (!currentTopicId) return;
    sending = true;
    $("send").disabled = true;
    if (text == null) $("msg").value = "";
    const log = $("chat-log");
    const empty = $("chat-empty");
    if (empty) empty.remove();
    log.appendChild(bubbleFor({ from: "customer", at: Date.now(), name: profile.contact || "", text: q, files: atts }));
    const pending = document.createElement("div");
    pending.className = "msg bot";
    pending.innerHTML = '<span class="muted small">…</span>';
    log.appendChild(pending);
    log.scrollTop = log.scrollHeight;
    const fallback = atts.some((f) => f.kind === "image") ? "（图片）" : atts.length ? "（文件）" : "";
    try {
      const res = await fetch("/api/v1/me/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: q || fallback,
          topicId: currentTopicId,
          attachments: atts.map((f) => ({ id: f.id, kind: f.kind, name: f.name })),
        }),
      });
      if (res.status === 401) {
        location.replace("/login?next=/customer/");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "客服暂时不可用");
      await refreshCurrent();
      const demand = data && data.demand;
      if (data && data.discarded) toast("与清排业务无关的消息已忽略");
      else if (demand && demand.intent === "order") await openOrderForm(demand.draft || {}, true);
      else if (demand && demand.intent === "work_order") await openWorkForm(demand.draft || {}, true);
    } catch (e) {
      pending.innerHTML = `<span class="err">${esc(e.message)}</span>`;
      if (text == null && q) $("msg").value = q;
      toast(e.message, true);
    } finally {
      sending = false;
      $("send").disabled = false;
      $("msg").focus();
    }
  }

  /* ------------------------------------------------ 附件：＋ / 图片 / 文件 / 订单 / 转人工 */
  function closeAttach() {
    $("attach-bar").hidden = true;
    $("plus").classList.remove("on");
  }

  $("plus").addEventListener("click", () => {
    const bar = $("attach-bar");
    bar.hidden = !bar.hidden;
    $("plus").classList.toggle("on", !bar.hidden);
  });

  $("attach-bar").addEventListener("click", (event) => {
    const button = event.target.closest("[data-a]");
    if (!button) return;
    const kind = button.dataset.a;
    closeAttach();
    if (kind === "human") {
      transferHuman();
      return;
    }
    if (kind === "order") {
      void openOrderForm();
      return;
    }
    if (kind === "work") {
      void openWorkForm();
      return;
    }
    const pick = $("file-pick");
    if (kind === "image") {
      pick.accept = "image/png,image/jpeg,image/webp,image/gif";
      pick.dataset.kind = "image";
    } else {
      pick.accept = ".pdf,.txt,.md,.csv,.json";
      pick.dataset.kind = "file";
    }
    pick.value = "";
    pick.click();
  });

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("读不到这个文件"));
      reader.readAsDataURL(file);
    });
  }

  $("file-pick").addEventListener("change", async () => {
    const pick = $("file-pick");
    const file = pick.files && pick.files[0];
    const kind = pick.dataset.kind === "image" ? "image" : "file";
    pick.value = "";
    if (!file || uploading) return;
    if (file.size > 1500000) {
      toast("单份附件不能超过 1.5 MB", true);
      return;
    }
    uploading = true;
    try {
      const dataUrl = await readFile(file);
      const saved = await post("/api/v1/portal/files", { name: file.name, data: dataUrl });
      if (!saved.id) throw new Error("附件没有保存成功");
      await send(kind === "image" ? "" : "", [{ id: String(saved.id), name: String(saved.name || file.name), kind }]);
    } catch (e) {
      toast(e.message, true);
    } finally {
      uploading = false;
    }
  });

  /* ------------------------------------------------ 图片预览 */
  $("chat-log").addEventListener("dblclick", (event) => {
    const img = event.target.closest("img.attach-pic");
    if (!img) return;
    const box = $("lightbox");
    const view = box.querySelector("img");
    view.src = img.src;
    view.alt = img.alt || "";
    box.hidden = false;
  });
  $("lightbox-close").addEventListener("click", () => {
    $("lightbox").hidden = true;
  });
  $("lightbox").addEventListener("click", (event) => {
    if (event.target === $("lightbox")) $("lightbox").hidden = true;
  });

  /* ------------------------------------------------ 填写订单信息 */
  async function ensureCatalog() {
    if (catalog.length) return catalog;
    const res = await fetch("/api/v1/public/catalog");
    const data = await res.json().catch(() => ({}));
    catalog = (data.products || []).map((p) => ({ sku: p.sku, name: p.name, alias: p.alias || "", price: p.price }));
    return catalog;
  }

  function skuOptionsHtml(list) {
    return list
      .map((p) => `<option value="${esc(p.sku)}">${esc(p.name)}${p.alias ? " · " + esc(p.alias) : ""}</option>`)
      .join("");
  }

  function highlightMissing(form, ids) {
    form.querySelectorAll(".need").forEach((el) => el.classList.remove("need"));
    (ids || []).forEach((id) => {
      const el = $(id);
      if (el) el.classList.add("need");
    });
  }

  async function openOrderForm(prefill, fromDemand) {
    const mask = $("order-mask");
    mask.hidden = false;
    $("order-err").classList.remove("show");
    const hint = $("order-hint");
    const p = prefill || null;
    // 联系人 / 电话 / 交付地属于用户资料，交给浏览器自动填充，不用档案或 AI 预填
    try {
      const list = await ensureCatalog();
      const sel = $("order-sku");
      if (!sel.options.length && list.length) sel.innerHTML = skuOptionsHtml(list);
      if (p) {
        if (p.sku && list.some((x) => x.sku === p.sku)) sel.value = p.sku;
        $("order-qty").value = Number(p.qty) > 0 ? String(Math.max(1, Math.min(999, Number(p.qty)))) : "";
        if (p.scenario) $("order-scenario").value = p.scenario;
        if (p.place) $("order-place").value = p.place;
        if (p.note) $("order-note").value = p.note;
        const filled = Array.isArray(p.filled) ? p.filled : [];
        const missing = Array.isArray(p.missing) ? p.missing : [];
        if (fromDemand) {
          hint.hidden = false;
          hint.className = "modal-hint" + (missing.length ? " warn" : "");
          hint.textContent =
            (filled.length ? `已按你的需求预填：${filled.join("、")}。` : "已打开订单页，请填写你的需求。") +
            (missing.length ? `还差：${missing.join("、")}，请补充后提交。` : "请核对后补充联系人、电话并提交。");
        } else {
          hint.hidden = true;
        }
        const needMap = { "产品": "order-sku", "数量": "order-qty", "车型 / 排量": "order-scenario", "交付地": "order-place" };
        highlightMissing($("order-form"), missing.map((m) => needMap[m]).filter(Boolean));
        (Number(p.qty) > 0 ? $("order-contact") : $("order-qty")).focus();
      } else {
        hint.hidden = true;
        highlightMissing($("order-form"), []);
        $("order-qty").focus();
      }
    } catch (_) {}
  }

  function closeOrderForm() {
    $("order-mask").hidden = true;
  }

  $("order-close").addEventListener("click", closeOrderForm);
  $("order-cancel").addEventListener("click", closeOrderForm);
  $("order-mask").addEventListener("click", (event) => {
    if (event.target === $("order-mask")) closeOrderForm();
  });
  $("order-to-work").addEventListener("click", () => {
    const prefill = { sku: $("order-sku").value };
    closeOrderForm();
    void openWorkForm(prefill);
  });

  /* ------------------------------------------------ 创建售后工单 */
  function fillBillOptions(selectedId, label) {
    const sel = $("wo-bill");
    const opts = ['<option value="">请选择要报修的订单</option>'];
    folderOrders.forEach((o) => {
      opts.push(
        `<option value="${esc(o.id || "")}">${esc(o.id || "")} · ${esc(o.productName || "")}${o.statusLabel ? " · " + esc(o.statusLabel) : ""}</option>`
      );
    });
    if (selectedId && !folderOrders.some((o) => (o.id || "") === selectedId)) {
      opts.push(`<option value="${esc(selectedId)}">${esc(label || selectedId)}</option>`);
    }
    sel.innerHTML = opts.join("");
    sel.required = folderOrders.length > 0;
    if (selectedId) sel.value = selectedId;
  }

  let lockSeq = 0;
  let lockTimer = 0;

  async function refreshLockPreview() {
    const hint = $("wo-lock-hint");
    if (!hint) return;
    const billId = $("wo-bill").value;
    if (!billId) {
      hint.hidden = true;
      return;
    }
    const seq = ++lockSeq;
    try {
      const data = await post("/api/v1/after-sales/locate", {
        billId,
        symptom: $("wo-symptom").value.trim(),
      });
      if (seq !== lockSeq) return;
      const order = data.order || {};
      const p = data.lockedPart;
      hint.hidden = false;
      hint.textContent = p
        ? `订单 ${order.id || billId} · ${order.productName || ""}（${order.sku || ""}）→ 将锁定零件 ${p.partNo} ${p.name || ""}`
        : `订单 ${order.id || billId} · ${order.productName || ""}（${order.sku || ""}）· 填写故障现象后按订单 BOM 自动锁定零件`;
    } catch (_) {
      if (seq !== lockSeq) return;
      hint.hidden = false;
      hint.textContent = "选择订单后按故障现象自动锁定零件；无法匹配时由交付人工确认。";
    }
  }

  function scheduleLockPreview() {
    clearTimeout(lockTimer);
    lockTimer = setTimeout(() => void refreshLockPreview(), 260);
  }

  $("wo-bill").addEventListener("change", () => void refreshLockPreview());
  $("wo-symptom").addEventListener("input", scheduleLockPreview);

  async function openWorkForm(prefill, fromDemand) {
    const mask = $("wo-mask");
    mask.hidden = false;
    $("wo-err").classList.remove("show");
    const hint = $("wo-hint");
    const p = prefill || null;
    if (fromDemand && p) {
      const filled = Array.isArray(p.filled) ? p.filled : [];
      const missing = Array.isArray(p.missing) ? p.missing : [];
      hint.hidden = false;
      hint.className = "modal-hint" + (missing.length ? " warn" : "");
      hint.textContent =
        (filled.length ? `已按你的描述预填：${filled.join("、")}。` : "已打开报修工单，请填写故障现象。") +
        (missing.length ? `还差：${missing.join("、")}，请补充后提交。` : "请核对后补充联系人、电话并提交。");
    } else {
      hint.hidden = true;
    }
    try {
      const list = await ensureCatalog();
      const sel = $("wo-sku");
      if (!sel.options.length && list.length) sel.innerHTML = skuOptionsHtml(list);
      const draft = p || {};
      if (draft.sku && list.some((x) => x.sku === draft.sku)) sel.value = draft.sku;
      fillBillOptions(draft.billId || "", draft.billLabel || "");
      if (!draft.billId && folderOrders.length === 1 && !fromDemand) $("wo-bill").value = folderOrders[0].id || "";
      if (draft.symptom) $("wo-symptom").value = draft.symptom;
      $("wo-urgency").value = draft.urgency === "紧急" ? "紧急" : "普通";
      const extra = [draft.expectTime ? `期望：${draft.expectTime}` : "", draft.address ? `地址：${draft.address}` : "", draft.remark || ""]
        .filter(Boolean)
        .join("；");
      if (extra) $("wo-note").value = extra;
      const need = (draft.missing || []).includes("关联订单") && folderOrders.length ? ["wo-bill"] : [];
      highlightMissing($("wo-form"), need);
      void refreshLockPreview();
      (draft.symptom ? $("wo-contact") : $("wo-symptom")).focus();
    } catch (_) {}
  }

  function closeWorkForm() {
    $("wo-mask").hidden = true;
    lockSeq += 1;
    const hint = $("wo-lock-hint");
    if (hint) hint.hidden = true;
  }

  $("wo-close").addEventListener("click", closeWorkForm);
  $("wo-cancel").addEventListener("click", closeWorkForm);
  $("wo-mask").addEventListener("click", (event) => {
    if (event.target === $("wo-mask")) closeWorkForm();
  });

  $("wo-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const err = $("wo-err");
    err.classList.remove("show");
    const fail = (message) => {
      err.textContent = message;
      err.classList.add("show");
    };
    const sku = $("wo-sku").value;
    const product = catalog.find((p) => p.sku === sku);
    const billId = $("wo-bill").value;
    const symptom = $("wo-symptom").value.trim();
    const urgency = $("wo-urgency").value === "紧急" ? "紧急" : "普通";
    const note = $("wo-note").value.trim();
    const contact = $("wo-contact").value.trim();
    const phone = $("wo-phone").value.trim();
    if (!product) return fail("先选一个产品");
    if (folderOrders.length && !billId) return fail("请选择要报修的订单");
    if (!symptom) return fail("请填写故障现象");
    if (!contact) return fail("请填写联系人");
    if (!/^[0-9+\-\s]{6,20}$/.test(phone)) return fail("请填写联系电话");
    const btn = $("wo-submit");
    btn.disabled = true;
    try {
      const data = await post("/api/v1/work-orders", {
        billId,
        sku: product.sku,
        productName: product.name,
        processContent: symptom,
        urgency,
        contact,
        phone,
        remark: note,
        source: "portal",
      });
      const woId = String(data.workOrderId || (data.workOrder && data.workOrder.orderId) || "");
      if (!woId) throw new Error("服务端没有返回工单号");
      const locked = data.workOrder && data.workOrder.lockedPart;
      const lockText = locked && locked.partNo ? `，锁定零件 ${locked.partNo} ${locked.name || ""}` : "";
      closeWorkForm();
      $("wo-form").reset();
      $("wo-hint").hidden = true;
      highlightMissing($("wo-form"), []);
      toast(`工单 ${woId} 已提交${lockText}，交付同事会联系确认`);
      await loadOrders();
      const order = billId ? folderOrders.find((o) => (o.id || "") === billId) : null;
      const productName = (order && order.productName) || product.name;
      const atts = billId
        ? [{ id: billId, name: productName, kind: "order", detail: `售后工单 ${woId} · 待受理${locked && locked.partNo ? " · 锁定 " + locked.partNo : ""}` }]
        : [];
      await send(`工单跟进：已提交工单 ${woId}${billId ? "（订单 " + billId + "）" : ""}，${productName}，现象：${symptom.slice(0, 60)}${lockText}。`, atts);
    } catch (e) {
      fail(e.message);
    } finally {
      btn.disabled = false;
    }
  });

  $("order-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const err = $("order-err");
    err.classList.remove("show");
    const sku = $("order-sku").value;
    const product = catalog.find((p) => p.sku === sku);
    const qty = Math.max(1, Math.min(999, Number($("order-qty").value || 1)));
    const scenario = $("order-scenario").value.trim();
    const place = $("order-place").value.trim();
    const contact = $("order-contact").value.trim();
    const phone = $("order-phone").value.trim();
    const note = $("order-note").value.trim();
    const fail = (message) => {
      err.textContent = message;
      err.classList.add("show");
    };
    if (!product) return fail("先选一个产品");
    if (!contact) return fail("请填写联系人");
    if (!/^[0-9+\-\s]{6,20}$/.test(phone)) return fail("请填写联系电话");
    const btn = $("order-submit");
    btn.disabled = true;
    try {
      const remark = [scenario, place ? `交付地：${place}` : "", note].filter(Boolean).join("；");
      const order = await post("/api/v1/orders", {
        customer: profile.company || "",
        customer_id: profile.id || "",
        contact,
        phone,
        sku: product.sku,
        product_name: product.name,
        qty,
        scenario: remark || "客户中心提交，工况待补充",
        displacement: (scenario.match(/\d+(\.\d+)?\s*[Ll升]/) || [""])[0] || "",
        source: "portal",
        by: "客户中心",
      });
      const orderId = String(order.id || order.billId || "");
      if (!orderId) throw new Error("服务端没有返回单号");
      closeOrderForm();
      $("order-form").reset();
      $("order-qty").value = "10";
      toast(`订单 ${orderId} 已提交，等待财务核价`);
      await loadOrders();
      await send(`订单跟进：已提交订单 ${orderId}，${product.name} ${qty} 套${place ? "，交付地 " + place : ""}。`, [
        { id: orderId, name: product.name, kind: "order", detail: `${qty} 套 · 待支付` },
      ]);
    } catch (e) {
      fail(e.message);
    } finally {
      btn.disabled = false;
    }
  });

  /* ------------------------------------------------ 新建话题 / 转人工 按钮 */
  $("new-topic").addEventListener("click", () => newTopic());
  $("new-topic-2").addEventListener("click", () => newTopic());
  $("human-btn").addEventListener("click", transferHuman);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    $("lightbox").hidden = true;
    closeOrderForm();
    closeWorkForm();
    closeAttach();
  });

  $("send").addEventListener("click", () => send());
  $("msg").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });

  /* ------------------------------------------------ 拉取人工客服回复 */
  window.setInterval(async () => {
    if (document.hidden || sending || uploading || !currentTopicId) return;
    try {
      const data = await get(`/api/v1/me/topics/${encodeURIComponent(currentTopicId)}`);
      const next = data.messages || [];
      const nextMode = data.mode || "ai";
      const nextHolder = data.holderName || "";
      if (JSON.stringify(next) === JSON.stringify(messages) && nextMode === mode && nextHolder === holderName) return;
      messages = next;
      mode = nextMode;
      holderName = nextHolder;
      applyTopicMeta(data.topic, messages);
      const listed = await get("/api/v1/me/topics").catch(() => null);
      if (listed && listed.topics) {
        topics = listed.topics;
        mode = listed.mode || mode;
        holderName = listed.holderName || holderName;
      }
      renderAll();
    } catch (_) {}
  }, 5000);

  /* ------------------------------------------------ 我的资料 / 密码 / 注销 */
  $("pwd-btn").addEventListener("click", () => {
    $("pwd-box").hidden = !$("pwd-box").hidden;
  });
  $("pwd-cancel").addEventListener("click", () => {
    $("pwd-box").hidden = true;
    $("pwd-err").classList.remove("show");
  });
  $("pwd-save").addEventListener("click", async () => {
    $("pwd-err").classList.remove("show");
    try {
      await post("/api/v1/me/password", { current: $("pwd-cur").value, newPassword: $("pwd-new").value });
      $("pwd-box").hidden = true;
      $("pwd-cur").value = "";
      $("pwd-new").value = "";
      toast("密码已更新");
    } catch (e) {
      const el = $("pwd-err");
      el.textContent = e.message;
      el.classList.add("show");
    }
  });

  $("edit-btn").addEventListener("click", () => {
    $("edit-box").hidden = false;
    $("profile-view").hidden = true;
  });
  $("edit-cancel").addEventListener("click", () => {
    $("edit-box").hidden = true;
    $("profile-view").hidden = false;
    $("edit-err").classList.remove("show");
  });
  $("edit-save").addEventListener("click", async () => {
    const err = $("edit-err");
    err.classList.remove("show");
    const body = {
      contact: $("edit-contact").value,
      phone: $("edit-phone").value,
      email: $("edit-email").value,
      address: $("edit-address").value,
    };
    try {
      const data = await post("/api/v1/me/profile", body);
      const p = data.profile || {};
      profile.contact = p.contact || profile.contact;
      profile.phone = p.phone || profile.phone;
      profile.email = p.email || "";
      profile.address = p.address || "";
      $("cust-contact-line").textContent = p.contact || "—";
      $("cust-phone-line").textContent = p.phone || "—";
      $("cust-email-line").textContent = p.email || "—";
      $("cust-address-line").textContent = p.address || "—";
      $("cust-contact").textContent = `${p.contact || ""}${p.phone ? " · " + p.phone : ""}`;
      $("who-name").textContent = `${p.contact || ""} · ${p.company || ""}`;
      $("edit-box").hidden = true;
      $("profile-view").hidden = false;
      toast("资料已更新");
    } catch (e) {
      err.textContent = e.message;
      err.classList.add("show");
    }
  });

  $("cancel-btn").addEventListener("click", () => {
    $("cancel-box").hidden = false;
  });
  $("cancel-abort").addEventListener("click", () => {
    $("cancel-box").hidden = true;
    $("cancel-pwd").value = "";
    $("cancel-err").classList.remove("show");
  });
  $("cancel-confirm").addEventListener("click", async () => {
    const err = $("cancel-err");
    err.classList.remove("show");
    if (!confirm("确认注销账号？注销后不能登录，历史账单仍会保留。")) return;
    try {
      await post("/api/v1/me/cancel", { password: $("cancel-pwd").value });
      alert("账号已注销。");
      location.replace("/login");
    } catch (e) {
      err.textContent = e.message;
      err.classList.add("show");
    }
  });

  $("logout").addEventListener("click", async () => {
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
    } catch (_) {}
    try { localStorage.removeItem("qp.session.v1"); } catch (_) {}
    location.replace("/login");
  });

  boot();
})();
