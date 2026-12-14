/* 首次进入：欢迎 → 五步向导 → 提交初始化 */
(() => {
  const $ = (id) => document.getElementById(id);
  const S = {
    step: 1,
    preview: null,
    agents: [],      // {id,name,role,enabled,staff:[]}
    custom: [],      // 自定义部门名
    newStaff: [],    // {deptId,name,account,title,phone,password}
    workflows: [],
    folders: [],
    customers: [],
  };
  const steps = [
    ["公司与管理员", "先给公司起个名字，确认管理员账号。"],
    ["部门", "决定哪些部门先上智能体；不够就自己加。"],
    ["员工", "每个部门放人，账号就是登录名。"],
    ["流程与资料", "工作流、数据库、客户文件夹框架一次配好。"],
    ["完成", "重设管理员密码，立刻进入建设台。"],
  ];

  /* ------------------------------------------------ 基础 */
  function toast(msg, bad) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.className = "toast"), 2600);
  }
  function fail(msg) {
    const e = $("err");
    e.textContent = msg;
    e.classList.add("show");
    e.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function clearFail() {
    $("err").classList.remove("show");
  }
  async function api(path, opts) {
    const res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...opts,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok) {
      const err = new Error((data && (data.message || data.error)) || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ------------------------------------------------ 载入预览 */
  async function boot() {
    try {
      const st = await api("/api/v1/setup/status");
      if (st.setup) {
        location.replace("/login");
        return;
      }
      if (st.company) $("wiz-company").textContent = st.company;
      const p = await api("/api/v1/setup/preview");
      S.preview = p;
      S.agents = (p.agents || []).map((a) => ({ ...a, enabled: a.enabled !== false }));
      S.workflows = (p.workflows || []).map((w) => ({ ...w, enabled: w.enabled !== false }));
      S.folders = [...(p.defaultFolders || [])];
      S.customers = (p.customers || []).map((c) => ({
        name: c.name || "",
        contact: c.contact || "",
        phone: c.phone || "",
        account: c.account || "",
        password: "",
      }));
      if (!S.customers.length) S.customers.push({ name: "", contact: "", phone: "", account: "", password: "" });
      if (p.project) {
        $("proj-name").value = p.project.name || "";
        $("proj-purpose").value = p.project.purpose || "";
      }
      renderDepts();
      renderWf();
      renderFolders();
      renderCustomers();
    } catch (e) {
      fail("读取初始化信息失败：" + e.message);
    }
  }

  /* ------------------------------------------------ 第 2 步：部门 */
  function renderDepts() {
    const box = $("dept-checks");
    box.innerHTML =
      S.agents
        .map(
          (a, i) => `
      <label class="check">
        <input type="checkbox" data-dept="${i}" ${a.enabled ? "checked" : ""} />
        <div><b>${esc(a.name)}</b><span>${esc(a.role || "部门")} · 现有 ${a.staff ? a.staff.length : 0} 人${a.enabled ? "" : " · 种子部门"}</span></div>
      </label>`
        )
        .join("") +
      S.custom
        .map(
          (name, i) => `
      <label class="check">
        <input type="checkbox" data-custom="${i}" checked />
        <div><b>${esc(name)}</b><span>自定义部门 · 待创建</span></div>
      </label>`
        )
        .join("");
    box.querySelectorAll("input[data-dept]").forEach((el) => {
      el.addEventListener("change", () => {
        S.agents[+el.dataset.dept].enabled = el.checked;
        renderStaff();
        updateSummary();
      });
    });
    box.querySelectorAll("input[data-custom]").forEach((el) => {
      el.addEventListener("change", () => {
        if (!el.checked) {
          S.custom.splice(+el.dataset.custom, 1);
          renderDepts();
          renderStaff();
        }
      });
    });
  }

  /* ------------------------------------------------ 第 3 步：员工 */
  function renderStaff() {
    const enabled = S.agents.filter((a) => a.enabled);
    const box = $("staff-groups");
    if (!enabled.length) {
      box.innerHTML = '<p class="muted small">还没有启用任何部门，回上一步选一个。</p>';
      return;
    }
    box.innerHTML = enabled
      .map((a) => {
        const existing = (a.staff || [])
          .map((s) => `<span class="chip">${esc(s.name)} · ${esc(s.account)}</span>`)
          .join("");
        const rows = S.newStaff
          .map((s, idx) => (s.deptId === a.id ? staffRow(s, idx) : ""))
          .join("");
        return `
        <div class="row-head"><h3>${esc(a.name)}</h3><span class="muted">${esc(a.role || "")}</span></div>
        ${existing ? `<div class="chips" style="margin-bottom:10px">${existing}</div>` : '<p class="small muted" style="margin:0 0 10px">这个部门还没有员工账号。</p>'}
        <div data-staff-list="${esc(a.id)}">${rows}</div>
        <button class="btn ghost small" type="button" data-add-staff="${esc(a.id)}">+ 给 ${esc(a.name)} 加员工</button>`;
      })
      .join("");
    box.querySelectorAll("[data-add-staff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        S.newStaff.push({ deptId: btn.dataset.addStaff, name: "", account: "", title: "", phone: "", password: "123456" });
        renderStaff();
      });
    });
    box.querySelectorAll("[data-staff-idx]").forEach((el) => {
      el.addEventListener("input", () => {
        const i = +el.dataset.staffIdx;
        S.newStaff[i][el.dataset.field] = el.value;
      });
    });
    box.querySelectorAll("[data-del-staff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        S.newStaff.splice(+btn.dataset.delStaff, 1);
        renderStaff();
      });
    });
  }

  function staffRow(s, idx) {
    return `
    <div class="staff-row">
      <input data-staff-idx="${idx}" data-field="name" placeholder="姓名" value="${esc(s.name)}" />
      <input data-staff-idx="${idx}" data-field="account" placeholder="账号（登录名）" value="${esc(s.account)}" />
      <input data-staff-idx="${idx}" data-field="title" placeholder="职务" value="${esc(s.title)}" />
      <input data-staff-idx="${idx}" data-field="phone" placeholder="手机号" value="${esc(s.phone)}" />
      <button class="icon-btn" type="button" data-del-staff="${idx}" title="移除">×</button>
    </div>`;
  }

  /* ------------------------------------------------ 第 4 步 */
  function renderWf() {
    $("wf-checks").innerHTML = S.workflows
      .map(
        (w, i) => `
      <label class="check">
        <input type="checkbox" data-wf="${i}" ${w.enabled ? "checked" : ""} />
        <div><b>${esc(w.name)}</b><span>${w.steps || 0} 个阶段 · ${w.enabled ? "启用" : "停用"}</span></div>
      </label>`
      )
      .join("");
    $("wf-checks")
      .querySelectorAll("input[data-wf]")
      .forEach((el) =>
        el.addEventListener("change", () => {
          S.workflows[+el.dataset.wf].enabled = el.checked;
        })
      );
  }

  function renderFolders() {
    $("folders").innerHTML = S.folders
      .map(
        (f, i) => `<span class="chip">${esc(f)}<button type="button" data-del-folder="${i}" title="移除">×</button></span>`
      )
      .join("");
    $("folders")
      .querySelectorAll("[data-del-folder]")
      .forEach((btn) =>
        btn.addEventListener("click", () => {
          S.folders.splice(+btn.dataset.delFolder, 1);
          renderFolders();
        })
      );
  }

  function renderCustomers() {
    $("cust-rows").innerHTML = S.customers
      .map(
        (c, i) => `
      <div class="cust-row">
        <input data-cust="${i}" data-field="name" placeholder="客户名称" value="${esc(c.name)}" />
        <input data-cust="${i}" data-field="contact" placeholder="联系人" value="${esc(c.contact)}" />
        <input data-cust="${i}" data-field="phone" placeholder="电话" value="${esc(c.phone)}" />
        <input data-cust="${i}" data-field="account" placeholder="登录账号（空=自动）" value="${esc(c.account)}" />
        <input data-cust="${i}" data-field="password" placeholder="初始密码 123456" value="${esc(c.password)}" />
        <button class="icon-btn" type="button" data-del-cust="${i}" title="移除">×</button>
      </div>`
      )
      .join("");
    $("cust-rows")
      .querySelectorAll("[data-cust]")
      .forEach((el) =>
        el.addEventListener("input", () => {
          S.customers[+el.dataset.cust][el.dataset.field] = el.value;
        })
      );
    $("cust-rows")
      .querySelectorAll("[data-del-cust]")
      .forEach((btn) =>
        btn.addEventListener("click", () => {
          S.customers.splice(+btn.dataset.delCust, 1);
          if (!S.customers.length) S.customers.push({ name: "", contact: "", phone: "", account: "", password: "" });
          renderCustomers();
        })
      );
  }

  /* ------------------------------------------------ 导航 */
  function renderRail() {
    $("rail").innerHTML = steps
      .map((s, i) => {
        const n = i + 1;
        const cls = n < S.step ? "done" : n === S.step ? "active" : "";
        return `<li class="${cls}"><i>${n < S.step ? "✓" : n}</i><span>${s[0]}</span></li>`;
      })
      .join("");
    $("step-count").textContent = `第 ${S.step} / ${steps.length} 步`;
    $("step-title").textContent = steps[S.step - 1][0];
    $("step-sub").textContent = steps[S.step - 1][1];
    $("back").hidden = S.step === 1;
    $("next").textContent = S.step === steps.length ? "完成初始化" : "下一步";
    for (let i = 1; i <= 5; i++) $("s" + i).hidden = i !== S.step;
  }

  function validate(step) {
    if (step === 1) {
      if (!$("company").value.trim()) return "公司名称别空着";
      const acc = $("admin-account").value.trim();
      if (acc.length < 3 || /\s/.test(acc)) return "管理员账号 3–32 位，不能有空格";
    }
    if (step === 2) {
      if (!S.agents.some((a) => a.enabled)) return "至少启用一个部门";
    }
    if (step === 3) {
      for (const s of S.newStaff) {
        if (!s.name.trim() && !s.account.trim()) continue;
        if (!s.name.trim() || !s.account.trim()) return "员工的姓名和账号都要填";
        if ((s.password || "123456").length < 6) return "员工初始密码至少 6 位";
      }
    }
    if (step === 4) {
      if (!$("proj-name").value.trim()) return "给数据库项目起个名字";
      if (!S.folders.length) return "客户文件夹至少留一个";
      for (const c of S.customers) {
        if (!c.name.trim() && (c.contact.trim() || c.phone.trim())) return "客户名称要填上";
      }
    }
    if (step === 5) {
      const pwd = $("pwd").value;
      if (pwd.length < 6) return "密码至少 6 位";
      if (pwd !== $("pwd2").value) return "两次输入的密码不一致";
    }
    return "";
  }

  function updateSummary() {
    if (S.step !== 5) return;
    const depts = S.agents.filter((a) => a.enabled).length + S.custom.length;
    const staff = S.newStaff.filter((s) => s.name.trim() && s.account.trim()).length;
    const wf = S.workflows.filter((w) => w.enabled).length;
    const cust = S.customers.filter((c) => c.name.trim()).length;
    $("summary").innerHTML = `
      <div><b>${depts}</b><span>部门</span></div>
      <div><b>${staff}</b><span>新员工账号</span></div>
      <div><b>${wf}</b><span>启用工作流</span></div>
      <div><b>${cust}</b><span>客户 / ${S.folders.length} 个文件夹</span></div>`;
  }

  async function submit() {
    const btn = $("next");
    btn.disabled = true;
    btn.textContent = "正在初始化…";
    clearFail();
    try {
      const staff = S.newStaff
        .filter((s) => s.name.trim() && s.account.trim())
        .map((s) => ({
          deptId: s.deptId,
          name: s.name.trim(),
          account: s.account.trim(),
          title: s.title.trim(),
          phone: s.phone.trim(),
          password: (s.password || "123456").trim(),
        }));
      const body = {
        company: $("company").value.trim(),
        adminAccount: $("admin-account").value.trim(),
        password: $("pwd").value,
        agents: [
          ...S.agents.map((a) => ({ id: a.id, enabled: a.enabled, customName: "" })),
          ...S.custom.map((name) => ({ id: "", enabled: true, customName: name })),
        ],
        staff,
        workflows: S.workflows.map((w) => ({ id: w.id, enabled: w.enabled })),
        projectName: $("proj-name").value.trim(),
        projectPurpose: $("proj-purpose").value.trim(),
        customers: S.customers
          .filter((c) => c.name.trim())
          .map((c) => ({
            name: c.name.trim(),
            contact: c.contact.trim(),
            phone: c.phone.trim(),
            account: c.account.trim(),
            password: c.password.trim(),
          })),
        folders: S.folders,
      };
      const data = await api("/api/v1/setup/apply", { method: "POST", body: JSON.stringify(body) });
      toast("初始化完成，正在进入建设台…");
      setTimeout(() => location.replace(data.redirect || "/workspace/admin/"), 450);
    } catch (e) {
      fail(e.message);
      btn.disabled = false;
      btn.textContent = "完成初始化";
    }
  }

  /* ------------------------------------------------ 事件 */
  $("start").addEventListener("click", () => {
    $("hero").hidden = true;
    $("wizard").hidden = false;
    renderRail();
    renderStaff();
    window.scrollTo(0, 0);
  });

  $("next").addEventListener("click", () => {
    if (S.step === steps.length) return submit();
    const msg = validate(S.step);
    if (msg) return fail(msg);
    clearFail();
    S.step++;
    renderRail();
    if (S.step === 5) updateSummary();
    if (S.step === 3) renderStaff();
  });

  $("back").addEventListener("click", () => {
    if (S.step > 1) {
      S.step--;
      renderRail();
    }
  });

  $("add-dept").addEventListener("click", () => {
    const name = $("custom-dept").value.trim();
    if (!name) return toast("先写部门名", true);
    if (S.custom.includes(name) || S.agents.some((a) => a.name === name)) return toast("这个部门已经有了", true);
    S.custom.push(name);
    $("custom-dept").value = "";
    renderDepts();
    renderStaff();
  });

  $("add-folder").addEventListener("click", () => {
    const name = $("new-folder").value.trim();
    if (!name) return;
    if (!S.folders.includes(name)) S.folders.push(name);
    $("new-folder").value = "";
    renderFolders();
  });

  $("add-cust").addEventListener("click", () => {
    S.customers.push({ name: "", contact: "", phone: "", account: "", password: "" });
    renderCustomers();
  });

  [$("company"), $("admin-account")].forEach((el) =>
    el.addEventListener("input", () => {
      if (el.id === "company") $("wiz-company").textContent = el.value || "清排智造";
    })
  );

  boot();
})();
