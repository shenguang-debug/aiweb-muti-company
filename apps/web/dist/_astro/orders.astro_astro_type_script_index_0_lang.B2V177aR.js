import{s as R,a as Z,c as p,f as G}from"./store.D8u46Nkk.js";import{S as D,m as h,s as N,a as z,d as M,t as K}from"./types.P4Fn_zrV.js";import{k as u}from"./api.Cg9UgtAf.js";import{a as r,e as s,d as Q,q as V,t as v,s as W}from"./ui.DQ9nL0Jv.js";const c=R.load(),O=Z.get();let k=[],y=[],J=[],U="",T="";const $=r("[data-board]"),P=r("[data-result-count]"),q=r("[data-mask]"),b=r("[data-order-modal]"),_=b?.querySelector(".modal-card")??null,l=r("[data-drawer]"),w=r("[data-owner-filter]"),A=r("[data-nav-ap-badge]"),X={amber:"#d8a23f",blue:"#5b93cf",violet:"#9a83cf",red:"#cf7168",green:"#5fa17f"};w&&(w.innerHTML='<option value="">全部</option>'+p.agentList(c).map(t=>`<option value="${s(t.id)}">${s(t.short||t.name)}</option>`).join(""),w.addEventListener("change",()=>{T=w.value,j()}));function j(){if(!$)return;const t=U.trim().toLowerCase(),n=k.filter(a=>T&&a.owner!==T?!1:t?a.id.toLowerCase().includes(t)||a.customer.toLowerCase().includes(t)||a.productName.toLowerCase().includes(t)||(a.scenario||"").toLowerCase().includes(t):!0);P&&(P.textContent=`${n.length} / ${k.length} 单`),$.innerHTML=D.map(a=>{const i=n.filter(d=>d.status===a.id),o=i.reduce((d,e)=>d+e.amount,0);return`<section class="col" aria-label="${a.name}">
      <div class="col-head">
        <span class="dot" style="background:${X[a.tone]}"></span>
        <b>${a.name}</b>
        <span class="n">${i.length}</span>
        <span class="sum">${i.length?h(o):""}</span>
      </div>
      <div class="col-body">
        ${i.length?i.map(d=>`<button class="ocard" type="button" data-order-id="${d.id}">
            <div class="oid">${d.id}<span>${N(d.createdAt)}</span></div>
            <div class="cust">${s(d.customer)}</div>
            <div class="prod">${s(d.productName)} · ${s(d.scenario)}</div>
            <div class="amtx"><span class="amt">${h(d.amount)}</span><span class="qty">${d.qty} 套</span></div>
            ${d.risk?`<div class="risk"><svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>${s(d.risk)}</div>`:""}
            <div class="card-foot">
              <span class="who"><i class="av" style="background:${p.agent(c,d.owner).soft};color:${p.agent(c,d.owner).color};width:19px;height:19px;font-size:9.5px;border-radius:6px">${p.agent(c,d.owner).initial}</i>${s(p.agent(c,d.owner).short)}</span>
              <span class="due">${N(d.dueAt)} 交</span>
            </div>
          </button>`).join(""):'<div class="col-empty">暂无订单</div>'}
      </div>
    </section>`}).join("")}function Y(t){const n=G.index(c,t.stageId);return c.flow.map((a,i)=>{let o="";t.status==="done"||n>=0&&i<n?o="done":i===n&&(o="now");const d=p.agent(c,a.owner);return`<div class="pipe-step ${o}">
        <span class="pipe-dot">${o==="done"?'<svg width="8" height="8" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3"><path d="m4 10 4 4 8-8"/></svg>':""}</span>
        <div class="pipe-body">
          <b>${s(a.name)}</b>
          <i>${s(d.short)} · ${z(a.status).name}${a.approval?" · 需审批":""}</i>
          ${i===n&&t.status!=="done"?'<div class="meta">当前环节</div>':""}
        </div>
      </div>`}).join("")}function tt(t){const n=y.find(e=>e.orderId===t.id&&e.status==="pending"),a=J.filter(e=>e.orderId===t.id).slice(0,4),i=(t.docs||[]).length?t.docs.map(e=>`<div class="doc-row"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 2.5h6l4 4v11H5z"/><path d="M11 2.5v4h4"/></svg>${s(e.name)}<span>${s(e.kind)}</span></div>`).join(""):'<div class="small faint">暂无单据</div>',o=(t.shipments||[]).length?t.shipments.map(e=>`<div class="ship-card" style="margin-bottom:8px">
        <b>${s(e.carrier)} · ${s(e.status)}</b>
        <div class="row"><span>运单号</span><strong>${s(e.no)}</strong></div>
        <div class="row"><span>预计到达</span><span>${s(e.eta)}</span></div>
      </div>`).join(""):"",d=[...t.events||[]].reverse().map((e,C)=>`<div class="tl ${C===0?"now":""}">
      <span class="tl-dot"></span>
      <div class="tl-body"><b>${s(e.title)}</b>${e.note?`<p>${s(e.note)}</p>`:""}<span>${s(e.by)} · ${M(e.at)}</span></div>
    </div>`).join("");return`<div class="drawer-head">
    <div class="d-head">
      <div>
        <h2>${s(t.customer)}</h2>
        <div class="sub"><span class="mono">${t.id}</span> · ${s(t.productName)} · ${t.qty} 套 · ${s(t.source==="portal"?"客户门户建单":"内部建单")}</div>
      </div>
      ${W(t.status)}
      <button class="icon-btn" type="button" data-close-drawer aria-label="关闭"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
    </div>
    <div class="d-amount">
      <div><span>订单金额</span><b>${h(t.amount)}</b></div>
      <span>单价 ${h(t.unitPrice)} · 交期 ${N(t.dueAt)}</span>
    </div>
  </div>
  <div class="drawer-body">
    ${n?`<div class="risk" style="background:var(--amber-soft);color:var(--amber);padding:9px 11px;border-radius:8px;font-size:12px;display:flex;gap:6px;align-items:center">
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 3.4 17 16H3L10 3.4Z"/><path d="M10 8v3.2M10 13.6h.01"/></svg>
            待审批 ${n.id} · ${s(n.title)}，通过后才能进入下一环节
          </div>`:""}
    <div class="d-sec">
      <h4>流程进度 <span>${s(p.agent(c,t.owner).name)} 负责</span></h4>
      <div class="pipe">${Y(t)}</div>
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
        <dt>建单</dt><dd>${M(t.createdAt)}</dd>
        <dt>付款</dt><dd>${t.paidAt?M(t.paidAt)+" 到账":"未到账"}</dd>
      </dl>
      ${t.risk?`<div class="small" style="margin-top:10px;color:var(--amber)">风险：${s(t.risk)}</div>`:""}
    </div>
    <div class="d-sec">
      <h4>最近交接</h4>
      ${a.length?a.map(e=>`<div class="a2a-row" style="padding:8px 0;border-top:1px solid #f0f2ec">
          <div class="a2a-main"><div class="top-line"><b>${s(p.agent(c,e.from).short)}</b><span>→</span><b>${s(p.agent(c,e.to).short)}</b><span class="topic">${s(e.topic)}</span></div><p>${s(e.summary)}</p></div>
          <span class="a2a-time">${K(e.at)}</span></div>`).join(""):'<div class="small faint">还没有交接记录</div>'}
    </div>
    <div class="d-sec">
      <h4>事件记录</h4>
      <div class="timeline">${d||'<div class="small faint">暂无事件</div>'}</div>
    </div>
    <div class="d-sec">
      <h4>单据与物流</h4>
      ${o}
      <div class="doc-list">${i}</div>
    </div>
  </div>
  <div class="drawer-actions">
    <button class="btn primary" type="button" data-advance ${t.status==="done"?"disabled":""}>推进到下一环节</button>
    <select class="select" data-status-select aria-label="更新订单状态">
      ${D.map(e=>`<option value="${e.id}" ${e.id===t.status?"selected":""}>${e.name}</option>`).join("")}
    </select>
    <button class="btn" type="button" data-status-apply>更新状态</button>
  </div>`}async function L(){const[t,n,a]=await Promise.all([u("/orders"),u("/approvals").catch(()=>({data:[]})),u("/state").catch(()=>({events:[]}))]);k=t.data||[],y=n.data||[],J=a.events||[],A&&(A.textContent=String(y.length),A.hidden=y.length===0),j()}function x(t){const n=k.find(a=>a.id===t);!n||!l||(l.innerHTML=tt(n),l.classList.add("is-on"),l.setAttribute("aria-hidden","false"),q?.classList.add("is-on"),l.querySelector("[data-close-drawer]")?.addEventListener("click",g),l.querySelector("[data-advance]")?.addEventListener("click",async()=>{try{const a=await u(`/orders/${encodeURIComponent(t)}/advance`,{method:"POST",body:JSON.stringify({by:O?.name??"员工"})});v(a.message,a.ok?"ok":"warn"),await L(),a.ok&&x(t)}catch(a){v(a.message,"bad")}}),l.querySelector("[data-status-apply]")?.addEventListener("click",async()=>{const a=l.querySelector("[data-status-select]");if(a)try{await u(`/orders/${encodeURIComponent(t)}/status`,{method:"POST",body:JSON.stringify({status:a.value,by:O?.name??"员工"})}),await L(),x(t),v(`状态已更新为「${z(a.value).name}」`)}catch(i){v(i.message,"bad")}}))}function g(){b?.classList.remove("is-on"),_?.classList.remove("is-on"),b?.setAttribute("aria-hidden","true"),l?.classList.remove("is-on"),l?.setAttribute("aria-hidden","true"),q?.classList.remove("is-on")}$?.addEventListener("click",t=>{const n=t.target.closest("[data-order-id]");n&&x(n.dataset.orderId)});r("[data-search]")?.addEventListener("input",Q(t=>{U=t.target.value,j()},120));const S=r('input[name="price"]'),F=r('input[name="qty"]'),B=r("[data-amount-preview]"),m=r("[data-order-form]");function E(){const t=Number(S?.value||0),n=Number(F?.value||0);B&&(B.textContent=h(t*n))}S?.addEventListener("input",E);F?.addEventListener("input",E);E();r("[data-sku]")?.addEventListener("change",t=>{const n=t.target.selectedOptions[0];S&&n?.dataset.price&&(S.value=n.dataset.price),E()});r("[data-new-order]")?.addEventListener("click",()=>{b?.classList.add("is-on"),_?.classList.add("is-on"),b?.setAttribute("aria-hidden","false"),q?.classList.add("is-on"),m?.querySelector('input[name="scenario"]')?.focus()});V("[data-modal-close]").forEach(t=>t.addEventListener("click",g));q?.addEventListener("click",g);document.addEventListener("keydown",t=>{t.key==="Escape"&&g()});m?.addEventListener("submit",async t=>{t.preventDefault();const n=new FormData(m),a=String(n.get("customer")),i=m.querySelector('[name="customer"]')?.selectedOptions[0],o=String(n.get("sku")),d=m.querySelector('[name="sku"]')?.selectedOptions[0],e=Math.max(1,Math.min(999,Number(n.get("qty")||1))),C=Math.max(1,Number(n.get("price")||0)),I=String(n.get("scenario")||"").trim(),H=String(n.get("note")||"").trim();if(!(!i||!d))try{const f=await u("/orders",{method:"POST",body:JSON.stringify({customer:i.dataset.name??i.textContent??"",customer_id:a,contact:i.dataset.contact??"",phone:i.dataset.phone??"",sku:o,product_name:d.dataset.name??o,qty:e,unit_price:C,scenario:I+(H?` · ${H}`:""),displacement:I.match(/\d+(\.\d+)?\s*[Ll升]/)?.[0]??"待补充",source:"workspace",by:O?.name??"员工"})});g(),await L(),x(f.id),v(`已建立订单 ${f.id}`)}catch(f){v(f.message,"bad")}});L().catch(t=>{$&&($.innerHTML=`<div class="empty panel"><b>读取订单失败</b><span>${s(t.message)}</span></div>`)});
