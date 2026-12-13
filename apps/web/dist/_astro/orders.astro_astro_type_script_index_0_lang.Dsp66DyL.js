import{s as F,a as R,c as l,f as Z}from"./store.BA2rpFCa.js";import{S as P,s as I,a as D,d as C,t as G}from"./types.BCj_s11S.js";import{k as u}from"./api.Cg9UgtAf.js";import{a as r,e as s,d as K,q as Q,t as v,s as V}from"./ui.Cqwy62h7.js";const o=F.load(),A=R.get();let y=[],w=[],z=[],J="",N="";const h=r("[data-board]"),H=r("[data-result-count]"),S=r("[data-mask]"),$=r("[data-order-modal]"),U=$?.querySelector(".modal-card")??null,c=r("[data-drawer]"),f=r("[data-owner-filter]"),M=r("[data-nav-ap-badge]"),W={amber:"#d8a23f",blue:"#5b93cf",violet:"#9a83cf",red:"#cf7168",green:"#5fa17f"};f&&(f.innerHTML='<option value="">全部</option>'+l.agentList(o).map(t=>`<option value="${s(t.id)}">${s(t.short||t.name)}</option>`).join(""),f.addEventListener("change",()=>{N=f.value,O()}));function O(){if(!h)return;const t=J.trim().toLowerCase(),n=y.filter(a=>N&&a.owner!==N?!1:t?a.id.toLowerCase().includes(t)||a.customer.toLowerCase().includes(t)||a.productName.toLowerCase().includes(t)||(a.scenario||"").toLowerCase().includes(t):!0);H&&(H.textContent=`${n.length} / ${y.length} 单`),h.innerHTML=P.map(a=>{const i=n.filter(d=>d.status===a.id);return`<section class="col" aria-label="${a.name}">
      <div class="col-head">
        <span class="dot" style="background:${W[a.tone]}"></span>
        <b>${a.name}</b>
        <span class="n">${i.length}</span>
        <span class="sum"></span>
      </div>
      <div class="col-body">
        ${i.length?i.map(d=>`<button class="ocard" type="button" data-order-id="${d.id}">
            <div class="oid">${d.id}<span>${I(d.createdAt)}</span></div>
            <div class="cust">${s(d.customer)}</div>
            <div class="prod">${s(d.productName)} · ${s(d.scenario)}</div>
            <div class="amtx"><span class="amt">待财务确认</span><span class="qty">${d.qty} 套</span></div>
            ${d.risk?`<div class="risk"><svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>${s(d.risk)}</div>`:""}
            <div class="card-foot">
              <span class="who"><i class="av" style="background:${l.agent(o,d.owner).soft};color:${l.agent(o,d.owner).color};width:19px;height:19px;font-size:9.5px;border-radius:6px">${l.agent(o,d.owner).initial}</i>${s(l.agent(o,d.owner).short)}</span>
              <span class="due">${I(d.dueAt)} 交</span>
            </div>
          </button>`).join(""):'<div class="col-empty">暂无订单</div>'}
      </div>
    </section>`}).join("")}function X(t){const n=Z.index(o,t.stageId);return o.flow.map((a,i)=>{let d="";t.status==="done"||n>=0&&i<n?d="done":i===n&&(d="now");const p=l.agent(o,a.owner);return`<div class="pipe-step ${d}">
        <span class="pipe-dot">${d==="done"?'<svg width="8" height="8" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3"><path d="m4 10 4 4 8-8"/></svg>':""}</span>
        <div class="pipe-body">
          <b>${s(a.name)}</b>
          <i>${s(p.short)} · ${D(a.status).name}${a.approval?" · 需审批":""}</i>
          ${i===n&&t.status!=="done"?'<div class="meta">当前环节</div>':""}
        </div>
      </div>`}).join("")}function Y(t){const n=w.find(e=>e.orderId===t.id&&e.status==="pending"),a=z.filter(e=>e.orderId===t.id).slice(0,4),i=(t.docs||[]).length?t.docs.map(e=>`<div class="doc-row"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 2.5h6l4 4v11H5z"/><path d="M11 2.5v4h4"/></svg>${s(e.name)}<span>${s(e.kind)}</span></div>`).join(""):'<div class="small faint">暂无单据</div>',d=(t.shipments||[]).length?t.shipments.map(e=>`<div class="ship-card" style="margin-bottom:8px">
        <b>${s(e.carrier)} · ${s(e.status)}</b>
        <div class="row"><span>运单号</span><strong>${s(e.no)}</strong></div>
        <div class="row"><span>预计到达</span><span>${s(e.eta)}</span></div>
      </div>`).join(""):"",p=[...t.events||[]].reverse().map((e,E)=>`<div class="tl ${E===0?"now":""}">
      <span class="tl-dot"></span>
      <div class="tl-body"><b>${s(e.title)}</b>${e.note?`<p>${s(e.note)}</p>`:""}<span>${s(e.by)} · ${C(e.at)}</span></div>
    </div>`).join("");return`<div class="drawer-head">
    <div class="d-head">
      <div>
        <h2>${s(t.customer)}</h2>
        <div class="sub"><span class="mono">${t.id}</span> · ${s(t.productName)} · ${t.qty} 套 · ${s(t.source==="portal"?"客户门户建单":"内部建单")}</div>
      </div>
      ${V(t.status)}
      <button class="icon-btn" type="button" data-close-drawer aria-label="关闭"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
    </div>
    <div class="d-amount">
      <div><span>订单金额</span><b>待财务确认</b></div>
      <span>单价待财务确认 · 交期待确认</span>
    </div>
  </div>
  <div class="drawer-body">
    ${n?`<div class="risk" style="background:var(--amber-soft);color:var(--amber);padding:9px 11px;border-radius:8px;font-size:12px;display:flex;gap:6px;align-items:center">
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>
            待审批 ${n.id} · ${s(n.title)}，通过后才能进入下一环节
          </div>`:""}
    <div class="d-sec">
      <h4>流程进度 <span>${s(l.agent(o,t.owner).name)} 负责</span></h4>
      <div class="pipe">${X(t)}</div>
    </div>
    <div class="d-sec">
      <h4>订单信息</h4>
      <dl class="kv">
        <dt>客户</dt><dd>${s(t.customer)}</dd>
        <dt>联系人</dt><dd>${s(t.contact)}<br /><span class="faint">${s(t.phone)}</span></dd>
        <dt>产品</dt><dd>${s(t.productName)}<br /><span class="mono">${s(t.product)}</span></dd>
        <dt>数量</dt><dd>${t.qty} 套</dd>
        <dt>工况</dt><dd>${s(t.scenario)}</dd>
        <dt>排量</dt><dd>${s(t.displacement)}</dd>
        <dt>建单</dt><dd>${C(t.createdAt)}</dd>
        <dt>付款</dt><dd>${t.paidAt?C(t.paidAt)+" 到账":"未到账"}</dd>
      </dl>
      ${t.risk?`<div class="small" style="margin-top:10px;color:var(--amber)">风险：${s(t.risk)}</div>`:""}
    </div>
    <div class="d-sec">
      <h4>最近交接</h4>
      ${a.length?a.map(e=>`<div class="a2a-row" style="padding:8px 0;border-top:1px solid #f0f2ec">
          <div class="a2a-main"><div class="top-line"><b>${s(l.agent(o,e.from).short)}</b><span>→</span><b>${s(l.agent(o,e.to).short)}</b><span class="topic">${s(e.topic)}</span></div><p>${s(e.summary)}</p></div>
          <span class="a2a-time">${G(e.at)}</span></div>`).join(""):'<div class="small faint">还没有交接记录</div>'}
    </div>
    <div class="d-sec">
      <h4>事件记录</h4>
      <div class="timeline">${p||'<div class="small faint">暂无事件</div>'}</div>
    </div>
    <div class="d-sec">
      <h4>单据与物流</h4>
      ${d}
      <div class="doc-list">${i}</div>
    </div>
  </div>
  <div class="drawer-actions">
    <button class="btn primary" type="button" data-advance ${t.status==="done"?"disabled":""}>推进到下一环节</button>
    <select class="select" data-status-select aria-label="更新订单状态">
      ${P.map(e=>`<option value="${e.id}" ${e.id===t.status?"selected":""}>${e.name}</option>`).join("")}
    </select>
    <button class="btn" type="button" data-status-apply>更新状态</button>
  </div>`}async function k(){const[t,n,a]=await Promise.all([u("/orders"),u("/approvals").catch(()=>({data:[]})),u("/state").catch(()=>({events:[]}))]);y=t.data||[],w=n.data||[],z=a.events||[],M&&(M.textContent=String(w.length),M.hidden=w.length===0),O()}function L(t){const n=y.find(a=>a.id===t);!n||!c||(c.innerHTML=Y(n),c.classList.add("is-on"),c.setAttribute("aria-hidden","false"),S?.classList.add("is-on"),c.querySelector("[data-close-drawer]")?.addEventListener("click",b),c.querySelector("[data-advance]")?.addEventListener("click",async()=>{try{const a=await u(`/orders/${encodeURIComponent(t)}/advance`,{method:"POST",body:JSON.stringify({by:A?.name??"员工"})});v(a.message,a.ok?"ok":"warn"),await k(),a.ok&&L(t)}catch(a){v(a.message,"bad")}}),c.querySelector("[data-status-apply]")?.addEventListener("click",async()=>{const a=c.querySelector("[data-status-select]");if(a)try{await u(`/orders/${encodeURIComponent(t)}/status`,{method:"POST",body:JSON.stringify({status:a.value,by:A?.name??"员工"})}),await k(),L(t),v(`状态已更新为「${D(a.value).name}」`)}catch(i){v(i.message,"bad")}}))}function b(){$?.classList.remove("is-on"),U?.classList.remove("is-on"),$?.setAttribute("aria-hidden","true"),c?.classList.remove("is-on"),c?.setAttribute("aria-hidden","true"),S?.classList.remove("is-on")}h?.addEventListener("click",t=>{const n=t.target.closest("[data-order-id]");n&&L(n.dataset.orderId)});r("[data-search]")?.addEventListener("input",K(t=>{J=t.target.value,O()},120));const x=r('input[name="price"]'),_=r('input[name="qty"]'),B=r("[data-amount-preview]"),m=r("[data-order-form]");function q(){Number(x?.value||0),Number(_?.value||0),B&&(B.textContent="待财务确认")}x?.addEventListener("input",q);_?.addEventListener("input",q);q();r("[data-sku]")?.addEventListener("change",t=>{const n=t.target.selectedOptions[0];x&&n?.dataset.price&&(x.value=n.dataset.price),q()});r("[data-new-order]")?.addEventListener("click",()=>{$?.classList.add("is-on"),U?.classList.add("is-on"),$?.setAttribute("aria-hidden","false"),S?.classList.add("is-on"),m?.querySelector('input[name="scenario"]')?.focus()});Q("[data-modal-close]").forEach(t=>t.addEventListener("click",b));S?.addEventListener("click",b);document.addEventListener("keydown",t=>{t.key==="Escape"&&b()});m?.addEventListener("submit",async t=>{t.preventDefault();const n=new FormData(m),a=String(n.get("customer")),i=m.querySelector('[name="customer"]')?.selectedOptions[0],d=String(n.get("sku")),p=m.querySelector('[name="sku"]')?.selectedOptions[0],e=Math.max(1,Math.min(999,Number(n.get("qty")||1))),E=Math.max(1,Number(n.get("price")||0)),T=String(n.get("scenario")||"").trim(),j=String(n.get("note")||"").trim();if(!(!i||!p))try{const g=await u("/orders",{method:"POST",body:JSON.stringify({customer:i.dataset.name??i.textContent??"",customer_id:a,contact:i.dataset.contact??"",phone:i.dataset.phone??"",sku:d,product_name:p.dataset.name??d,qty:e,unit_price:E,scenario:T+(j?` · ${j}`:""),displacement:T.match(/\d+(\.\d+)?\s*[Ll升]/)?.[0]??"待补充",source:"workspace",by:A?.name??"员工"})});b(),await k(),L(g.id),v(`已建立订单 ${g.id}`)}catch(g){v(g.message,"bad")}});k().catch(t=>{h&&(h.innerHTML=`<div class="empty panel"><b>读取订单失败</b><span>${s(t.message)}</span></div>`)});
