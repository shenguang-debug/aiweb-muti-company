import{s as X,a as Y,c as v,f as B}from"./store.CPDaY1ER.js";import{S as tt,s as J,d as j,t as at,a as st}from"./types.BBPki6gx.js";import{k as f}from"./api.DbJTmCnx.js";import{a as o,e as a,d as et,q as nt,t as l,s as dt}from"./ui.DwFZoBur.js";const r=X.load(),$=Y.get();let C=[],I=[],F=[],_=[],Z="",P="";const L=o("[data-board]"),R=o("[data-result-count]"),A=o("[data-mask]"),S=o("[data-order-modal]"),W=S?.querySelector(".modal-card")??null,p=o("[data-drawer]"),E=o("[data-owner-filter]"),T=o("[data-nav-ap-badge]"),it={amber:"#d8a23f",blue:"#5b93cf",violet:"#9a83cf",red:"#cf7168",green:"#5fa17f"};E&&(E.innerHTML='<option value="">全部</option>'+v.agentList(r).map(t=>`<option value="${a(t.id)}">${a(t.short||t.name)}</option>`).join(""),E.addEventListener("change",()=>{P=E.value,H()}));function H(){if(!L)return;const t=Z.trim().toLowerCase(),e=C.filter(s=>P&&s.owner!==P?!1:t?s.id.toLowerCase().includes(t)||s.customer.toLowerCase().includes(t)||s.productName.toLowerCase().includes(t)||(s.scenario||"").toLowerCase().includes(t):!0);R&&(R.textContent=`${e.length} / ${C.length} 单`),L.innerHTML=tt.map(s=>{const d=e.filter(i=>i.status===s.id);return`<section class="col" aria-label="${s.name}">
      <div class="col-head">
        <span class="dot" style="background:${it[s.tone]}"></span>
        <b>${s.name}</b>
        <span class="n">${d.length}</span>
        <span class="sum"></span>
      </div>
      <div class="col-body">
        ${d.length?d.map(i=>`<button class="ocard" type="button" data-order-id="${i.id}">
            <div class="oid">${i.id}<span>${J(i.createdAt)}</span></div>
            <div class="cust">${a(i.customer)}</div>
            <div class="prod">${a(i.productName)} · ${a(i.scenario)}</div>
            <div class="amtx"><span class="amt">待财务确认</span><span class="qty">${i.qty} 套</span></div>
            ${i.risk?`<div class="risk"><svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>${a(i.risk)}</div>`:""}
            <div class="card-foot">
              <span class="who"><i class="av" style="background:${v.agent(r,i.owner).soft};color:${v.agent(r,i.owner).color};width:19px;height:19px;font-size:9.5px;border-radius:6px">${v.agent(r,i.owner).initial}</i>${a(v.agent(r,i.owner).short)}</span>
              <span class="due">${J(i.dueAt)} 交</span>
            </div>
          </button>`).join(""):'<div class="col-empty">暂无订单</div>'}
      </div>
    </section>`}).join("")}function rt(t){const e=B.index(r,t.stageId);return r.flow.map((s,d)=>{let i="";t.status==="done"||e>=0&&d<e?i="done":d===e&&(i="now");const u=v.agent(r,s.owner);return`<div class="pipe-step ${i}">
        <span class="pipe-dot">${i==="done"?'<svg width="8" height="8" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3"><path d="m4 10 4 4 8-8"/></svg>':""}</span>
        <div class="pipe-body">
          <b>${a(s.name)}</b>
          <i>${a(u.short)} · ${st(s.status).name}${s.approval?" · 需审批":""}</i>
          ${d===e&&t.status!=="done"?'<div class="meta">当前环节</div>':""}
        </div>
      </div>`}).join("")}function ot(t){const e=new Set;for(const d of _)d.name&&e.add(d.name);t.repairer&&e.add(t.repairer);const s=[...e];return s.length?'<option value="">选择维修人</option>'+s.map(d=>`<option value="${a(d)}"${d===t.repairer?" selected":""}>${a(d)}</option>`).join(""):'<option value="">暂无员工可选</option>'}function ct(t){if(t.status==="已完成")return"";const e=a(t.orderId);return`<div class="wo-actions" data-wo-box="${e}" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center;padding:8px;background:#fafbf7;border-radius:8px">
    <select data-wo-repairer style="padding:4px 6px;border:1px solid #dfe3d8;border-radius:6px;font-size:12px">${ot(t)}</select>
    <input data-wo-service value="${a(t.service||"")}" placeholder="提供的服务，例如：清灰、更换 DPF 滤芯" style="flex:1;min-width:160px;padding:4px 6px;border:1px solid #dfe3d8;border-radius:6px;font-size:12px" />
    ${t.acceptedBy?"":`<button class="btn ghost small" type="button" data-wo-action="accept" data-wo-id="${e}">受理</button>`}
    <button class="btn ghost small" type="button" data-wo-action="assign" data-wo-id="${e}">派工维修</button>
    <button class="btn primary small" type="button" data-wo-action="complete" data-wo-id="${e}">完成维修</button>
  </div>`}function lt(t){const e=I.find(n=>n.orderId===t.id&&n.status==="pending"),s=F.filter(n=>n.orderId===t.id).slice(0,4),d=t.workOrders||[],i=!$?.deptId||$.deptId==="delivery"||$.deptId==="tech",u=d.length?d.map(n=>{const y=n.lockedPart||null,z=(n.relatedParts||[]).map(D=>`<span class="mono">${a(String(D.partNo||""))}</span> ${a(String(D.name||""))}`).join("、");return`<div style="padding:8px 0;border-top:1px solid #f0f2ec">
            <b>${a(String(n.status||"待受理"))}</b> <span class="mono small faint">${a(String(n.orderId||""))}</span>
            <div class="small" style="margin-top:4px">接单人：<b>${a(n.acceptedBy||"待接单")}</b> · 维修人：<b>${a(n.repairer||"未派工")}</b></div>
            <p class="small" style="margin:4px 0 0">故障现象：${a(String(n.processContent||""))}</p>
            <div class="small" style="margin-top:2px">提供的服务：${n.service?a(n.service):'<span class="faint">待记录</span>'}</div>
            ${y&&y.partNo?`<div class="small" style="margin-top:4px">锁定零件：<span class="mono">${a(String(y.partNo))}</span> ${a(String(y.name||""))}</div>`:'<div class="small faint" style="margin-top:4px">未锁定具体零件，待交付人工判定</div>'}
            ${z?`<div class="small faint" style="margin-top:2px">相关候选：${z}</div>`:""}
            ${i?ct(n):""}
          </div>`}).join(""):'<div class="small faint">暂无售后工单</div>',c=(t.docs||[]).length?t.docs.map(n=>`<div class="doc-row"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 2.5h6l4 4v11H5z"/><path d="M11 2.5v4h4"/></svg>${a(n.name)}<span>${a(n.kind)}</span></div>`).join(""):'<div class="small faint">暂无单据</div>',g=(t.shipments||[]).length?t.shipments.map(n=>`<div class="ship-card" style="margin-bottom:8px">
        <b>${a(n.carrier)} · ${a(n.status)}</b>
        <div class="row"><span>运单号</span><strong>${a(n.no)}</strong></div>
        <div class="row"><span>预计到达</span><span>${a(n.eta)}</span></div>
      </div>`).join(""):"",m=[...t.events||[]].reverse().map((n,y)=>`<div class="tl ${y===0?"now":""}">
      <span class="tl-dot"></span>
      <div class="tl-body"><b>${a(n.title)}</b>${n.note?`<p>${a(n.note)}</p>`:""}<span>${a(n.by)} · ${j(n.at)}</span></div>
    </div>`).join(""),h=B.stage(r,t.stageId),b=!$?.deptId||(h?.owner??t.owner)===$.deptId,N=!B.next(r,t.stageId),K=b&&N&&t.status==="ready",Q=N?t.status==="done"?"物流已收货，订单已交付完成":t.status==="aftersales"?"订单售后中，由交付部门跟进":"物流显示已收货后，由交付确认完成交付":"订单状态随部门流程自动更新",V=b?`${N?"":`<button class="btn primary" type="button" data-advance ${t.status==="done"?"disabled":""}>推进到下一环节</button>`}
    ${K?'<button class="btn primary" type="button" data-received>确认已收货</button>':""}
    <span class="small faint">${Q}</span>`:`<span class="small faint">当前环节由${a(v.agent(r,h?.owner??t.owner).short)}处理，仅可查看</span>`;return`<div class="drawer-head">
    <div class="d-head">
      <div>
        <h2>${a(t.customer)}</h2>
        <div class="sub"><span class="mono">${t.id}</span> · ${a(t.productName)} · ${t.qty} 套 · ${a(t.source==="portal"?"客户门户建单":"内部建单")}</div>
      </div>
      ${dt(t.status)}
      <button class="icon-btn" type="button" data-close-drawer aria-label="关闭"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
    </div>
    <div class="d-amount">
      <div><span>订单金额</span><b>待财务确认</b></div>
      <span>单价待财务确认 · 交期待确认</span>
    </div>
  </div>
  <div class="drawer-body">
    ${e?`<div class="risk" style="background:var(--amber-soft);color:var(--amber);padding:9px 11px;border-radius:8px;font-size:12px;display:flex;gap:6px;align-items:center">
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>
            待审批 ${e.id} · ${a(e.title)}，通过后才能进入下一环节
          </div>`:""}
    <div class="d-sec">
      <h4>流程进度 <span>${a(v.agent(r,t.owner).name)} 负责</span></h4>
      <div class="pipe">${rt(t)}</div>
    </div>
    <div class="d-sec">
      <h4>订单信息</h4>
      <dl class="kv">
        <dt>客户</dt><dd>${a(t.customer)}</dd>
        <dt>联系人</dt><dd>${a(t.contact)}<br /><span class="faint">${a(t.phone)}</span></dd>
        <dt>产品</dt><dd>${a(t.productName)}<br /><span class="mono">${a(t.product)}</span></dd>
        <dt>数量</dt><dd>${t.qty} 套</dd>
        <dt>工况</dt><dd>${a(t.scenario)}</dd>
        <dt>排量</dt><dd>${a(t.displacement)}</dd>
        <dt>接单人</dt><dd>${a(t.acceptedBy||"待接单")}</dd>
        <dt>服务人</dt><dd>${a(t.servedBy||"—")}</dd>
        <dt>建单</dt><dd>${j(t.createdAt)}</dd>
        <dt>付款</dt><dd>${t.paidAt?j(t.paidAt)+" 到账":"未到账"}</dd>
      </dl>
      ${t.risk?`<div class="small" style="margin-top:10px;color:var(--amber)">风险：${a(t.risk)}</div>`:""}
    </div>
    <div class="d-sec">
      <h4>售后工单</h4>
      ${u}
    </div>
    <div class="d-sec">
      <h4>最近交接</h4>
      ${s.length?s.map(n=>`<div class="a2a-row" style="padding:8px 0;border-top:1px solid #f0f2ec">
          <div class="a2a-main"><div class="top-line"><b>${a(v.agent(r,n.from).short)}</b><span>→</span><b>${a(v.agent(r,n.to).short)}</b><span class="topic">${a(n.topic)}</span></div><p>${a(n.summary)}</p></div>
          <span class="a2a-time">${at(n.at)}</span></div>`).join(""):'<div class="small faint">还没有交接记录</div>'}
    </div>
    <div class="d-sec">
      <h4>事件记录</h4>
      <div class="timeline">${m||'<div class="small faint">暂无事件</div>'}</div>
    </div>
    <div class="d-sec">
      <h4>单据与物流</h4>
      ${g}
      <div class="doc-list">${c}</div>
    </div>
  </div>
  <div class="drawer-actions">${V}</div>`}async function x(){const[t,e,s,d]=await Promise.all([f("/orders?scope=all"),f("/approvals").catch(()=>({data:[]})),f("/state").catch(()=>({events:[]})),f("/staff").catch(()=>({data:[]}))]);C=t.data||[],I=e.data||[],F=s.events||[],_=d.data||[],T&&(T.textContent=String(I.length),T.hidden=I.length===0),H()}function k(t){const e=C.find(s=>s.id===t);!e||!p||(p.innerHTML=lt(e),p.classList.add("is-on"),p.setAttribute("aria-hidden","false"),A?.classList.add("is-on"),p.querySelector("[data-close-drawer]")?.addEventListener("click",q),p.querySelector("[data-advance]")?.addEventListener("click",async()=>{try{const s=await f(`/orders/${encodeURIComponent(t)}/advance`,{method:"POST",body:JSON.stringify({by:$?.name??"员工"})});l(s.message,s.ok?"ok":"warn"),await x(),s.ok&&k(t)}catch(s){l(s.message,"bad")}}),p.querySelector("[data-received]")?.addEventListener("click",async()=>{try{await f(`/orders/${encodeURIComponent(t)}/received`,{method:"POST",body:JSON.stringify({by:$?.name??"交付"})}),await x(),k(t),l("物流显示已收货，订单已转为「完成交付」")}catch(s){l(s.message,"bad")}}),p.querySelectorAll("[data-wo-action]").forEach(s=>{s.addEventListener("click",async()=>{const d=s.dataset.woAction||"",i=s.dataset.woId||"",u=s.closest("[data-wo-box]"),c=u?.querySelector("[data-wo-repairer]")?.value.trim()||"",g=u?.querySelector("[data-wo-service]")?.value.trim()||"";if(d==="assign"&&!c){l("请选择去维修的人","warn");return}if(d==="complete"&&!g){l("请填写提供的服务","warn");return}const m={action:d};d==="assign"&&c&&(m.repairer=c),d==="complete"&&c&&(m.repairer=c),g&&(m.service=g);try{await f(`/work-orders/${encodeURIComponent(i)}`,{method:"POST",body:JSON.stringify(m)}),await x(),k(t),l(d==="accept"?`已受理工单 ${i}`:d==="assign"?`已派工给 ${c}`:`工单 ${i} 已完成，已记录提供的服务`)}catch(h){l(h.message,"bad")}})}))}function q(){S?.classList.remove("is-on"),W?.classList.remove("is-on"),S?.setAttribute("aria-hidden","true"),p?.classList.remove("is-on"),p?.setAttribute("aria-hidden","true"),A?.classList.remove("is-on")}L?.addEventListener("click",t=>{const e=t.target.closest("[data-order-id]");e&&k(e.dataset.orderId)});o("[data-search]")?.addEventListener("input",et(t=>{Z=t.target.value,H()},120));const O=o('input[name="price"]'),G=o('input[name="qty"]'),U=o("[data-amount-preview]"),w=o("[data-order-form]");function M(){Number(O?.value||0),Number(G?.value||0),U&&(U.textContent="待财务确认")}O?.addEventListener("input",M);G?.addEventListener("input",M);M();o("[data-sku]")?.addEventListener("change",t=>{const e=t.target.selectedOptions[0];O&&e?.dataset.price&&(O.value=e.dataset.price),M()});o("[data-new-order]")?.addEventListener("click",()=>{S?.classList.add("is-on"),W?.classList.add("is-on"),S?.setAttribute("aria-hidden","false"),A?.classList.add("is-on"),w?.querySelector('input[name="scenario"]')?.focus()});nt("[data-modal-close]").forEach(t=>t.addEventListener("click",q));A?.addEventListener("click",q);document.addEventListener("keydown",t=>{t.key==="Escape"&&q()});w?.addEventListener("submit",async t=>{t.preventDefault();const e=new FormData(w),s=String(e.get("customer")),d=w.querySelector('[name="customer"]')?.selectedOptions[0],i=String(e.get("sku")),u=w.querySelector('[name="sku"]')?.selectedOptions[0],c=Math.max(1,Math.min(999,Number(e.get("qty")||1))),g=Math.max(1,Number(e.get("price")||0)),m=String(e.get("scenario")||"").trim(),h=String(e.get("note")||"").trim();if(!(!d||!u))try{const b=await f("/orders",{method:"POST",body:JSON.stringify({customer:d.dataset.name??d.textContent??"",customer_id:s,contact:d.dataset.contact??"",phone:d.dataset.phone??"",sku:i,product_name:u.dataset.name??i,qty:c,unit_price:g,scenario:m+(h?` · ${h}`:""),displacement:m.match(/\d+(\.\d+)?\s*[Ll升]/)?.[0]??"待补充",source:"workspace",by:$?.name??"员工"})});q(),await x(),k(b.id),l(`已建立订单 ${b.id}`)}catch(b){l(b.message,"bad")}});x().catch(t=>{L&&(L.innerHTML=`<div class="empty panel"><b>读取订单失败</b><span>${a(t.message)}</span></div>`)});
