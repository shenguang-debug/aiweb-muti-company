/* 客户中心：用户资料、现有订单、聊天记录 */
import { renderMarkdown } from "../../lib/markdown";

(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "¥" + Number(n || 0).toLocaleString("zh-CN");
  const day = (ms) => {
    if (!ms) return "—";
    const d = new Date(Number(ms));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  function toast(msg, bad) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.className = "toast"), 2400);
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

  async function boot() {
    try {
      const data = await get("/api/v1/me/overview");
      const c = data.customer || {};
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
      const folders = c.folders || [];
      $("folders").innerHTML = folders.length
        ? folders.map((f, i) => `<button class="folder-btn" type="button" data-folder="${i}">${esc(f)}</button>`).join("")
        : '<span class="small muted">还没有文件夹</span>';
      $("folders").onclick = (event) => {
        const button = event.target.closest("[data-folder]");
        if (!button) return;
        openFolder(folders[Number(button.dataset.folder)], button);
      };

      await loadOrders();
      await loadTurns();
      await loadHistory();
      loadSuggests();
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

  let folderOrders = [];
  let folderChats = [];

  function openFolder(name, button) {
    document.querySelectorAll(".folder-btn").forEach((el) => el.classList.toggle("on", el === button));
    const view = $("folder-view");
    view.hidden = false;
    const cards = folderCards(name);
    view.innerHTML = cards.length
      ? `<p class="small muted" style="margin:0 0 6px">${esc(name)}</p>` + cards.join("")
      : `<p class="small muted" style="margin:0">${esc(name)}里还没有文件。</p>`;
  }

  function folderCards(name) {
    if (name.includes("订单")) {
      return folderOrders.map(
        (o) => `<article><b>${esc(o.id || "")}</b><span>${esc(o.productName || "")} · ${esc(o.stageName || "")} · ${esc(o.statusLabel || o.status || "")}</span></article>`
      );
    }
    if (name.includes("售后")) {
      return folderOrders.flatMap((o) =>
        (o.workOrders || []).map(
          (w) => `<article><b>${esc(o.id || "")}</b><span>${esc(w.status || "")}${w.remark ? " · " + esc(w.remark) : ""}</span></article>`
        )
      );
    }
    if (name.includes("沟通")) {
      return folderChats.map(
        (c) => `<article><b>${esc(c.question || "")}</b><span>${esc(String(c.answer || "").split("（未调用模型：")[0]).slice(0, 160)}</span></article>`
      );
    }
    return [];
  }

  async function loadOrders() {
    const data = await get("/api/v1/me/orders");
    const list = data.data || [];
    folderOrders = list;
    if (!list.length) {
      $("bills").innerHTML = '<p class="small muted" style="margin:0">还没有账单。</p>';
      $("orders").innerHTML = '<p class="small muted" style="margin:0">名下暂时没有在办订单。有询价或新单，销售会在这里帮你建。</p>';
      return;
    }
    renderBills(list);
    $("orders").innerHTML = list
      .map(
        (o) => `
      <div class="order">
        <div class="top"><b>${esc(o.productName || "")}</b><span class="status ${o.status === "done" ? "done" : o.risk ? "warn" : ""}">${esc(o.statusLabel || o.status)}</span></div>
        <div class="sub">${esc(o.id)} · ${o.qty} 套 · ${money(o.amount)} · 定金 ${money(o.deposit || 0)} · 尾款 ${money(o.balance != null ? o.balance : Math.max(0, Number(o.amount || 0) - Number(o.deposit || 0)))}</div>
        <div class="bar"><i style="width:${Math.max(2, Math.min(100, Number(o.progress) || 0))}%"></i></div>
        <div class="sub">${esc(o.stageName || "")} · 进度 ${o.progress}% · 交期 ${day(o.dueAt)}</div>
        ${
          (o.events || []).length
            ? `<details><summary>看进度记录</summary><ul class="events">${o.events.map((e) => `<li>${day(e.at)} ${esc(e.title)}</li>`).join("")}</ul></details>`
            : ""
        }
        ${
          (o.workOrders || []).length
            ? `<details><summary>售后工单 ${o.workOrders.length}</summary><ul class="events">${o.workOrders
                .map((w) => `<li>${esc(w.status)} · ${esc(w.remark || w.depositContent || "")}</li>`)
                .join("")}</ul></details>`
            : ""
        }
      </div>`
      )
      .join("");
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

  async function loadTurns() {
    try {
      const data = await get("/api/v1/me/history?agent=cs");
      const turns = data.turns || [];
      if (!turns.length) return;
      $("chat-empty")?.remove();
      turns.forEach((t) =>
        bubble(t.role === "user" ? "user" : "bot", String(t.text).split("（未调用模型：")[0].trimEnd())
      );
    } catch (_) {}
  }

  async function loadHistory() {
    try {
      const data = await get("/api/v1/me/chats");
      const list = data.data || [];
      folderChats = list;
      if (!list.length) {
        $("history").innerHTML = '<p class="small muted" style="margin:0">还没有记录。你在下面问一句就会留在这里。</p>';
        return;
      }
      $("history").innerHTML = list
        .map(
          (c) => `
        <div class="history-item">
          <time>${new Date(Number(c.at)).toLocaleString("zh-CN")}</time>
          <div class="q">${esc(c.question)}</div>
          <div class="a">${esc((c.answer || "").split("（未调用模型：")[0]).slice(0, 220)}</div>
        </div>`
        )
        .join("");
    } catch (_) {}
  }

  function bubble(role, text) {
    $("chat-empty")?.remove();
    const div = document.createElement("div");
    div.className = "msg " + role;
    div.innerHTML = role === "user" ? esc(text).replace(/\n/g, "<br />") : `<div class="md">${renderMarkdown(text)}</div>`;
    $("chat-log").appendChild(div);
    $("chat-log").scrollTop = $("chat-log").scrollHeight;
    return div;
  }

  async function send(text) {
    const q = (text != null ? text : $("msg").value).trim();
    if (!q) return;
    $("msg").value = "";
    $("send").disabled = true;
    bubble("user", q);
    const pending = bubble("bot", "…");
    try {
      const res = await fetch("/api/v1/me/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "客服暂时不可用");
      const clean = String(data.answer || "").split("（未调用模型：")[0].trimEnd();
      const mem = data.memory && data.memory.longTermChars ? `<div class="meta"><span class="tag">长期记忆</span></div>` : "";
      pending.innerHTML = esc(clean).replace(/\n/g, "<br />") + mem;
      loadHistory();
    } catch (e) {
      pending.innerHTML = `<span class="err">${esc(e.message)}</span>`;
    } finally {
      $("send").disabled = false;
      $("msg").focus();
    }
  }

  $("send").addEventListener("click", () => send());
  $("msg").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });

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
      const res = await fetch("/api/v1/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current: $("pwd-cur").value, newPassword: $("pwd-new").value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "修改失败");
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
      const res = await fetch("/api/v1/me/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "保存失败");
      const p = data.profile || {};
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
      const res = await fetch("/api/v1/me/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: $("cancel-pwd").value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "注销失败");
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
