import{a as A}from"./store.SYVK35LB.js";import{s as g,b as L,S as x,d as u}from"./types.BCj_s11S.js";import{a as v,s as f,e,t as T}from"./ui.Cqwy62h7.js";const p=A.get();(!p||p.role!=="customer")&&location.replace("/login/?role=customer&next="+encodeURIComponent(location.pathname+location.search));const d=v("[data-order-list]"),l=v("[data-detail]"),h=v("[data-order-count]");let n=[],o=null;const $=new URLSearchParams(location.search).get("no");async function M(){try{const s=await fetch("/api/v1/me/orders",{credentials:"same-origin"});if(s.status===401){location.replace("/login/?role=customer&next="+encodeURIComponent(location.pathname));return}n=((await s.json()).data||[]).map(t=>({id:String(t.billId||t.id||""),customer:String(t.customer||""),customerId:p?.id??"",contact:String(t.contact||""),phone:String(t.phone||""),product:String(t.product||""),productName:String(t.productName||""),qty:Number(t.qty||0),amount:Number(t.amount||0),unitPrice:Number(t.unitPrice||0),scenario:String(t.remark||""),displacement:"",status:String(t.status||"unpaid"),stageId:"",progress:Number(t.progress||0),createdAt:Number(t.createdAt||0),dueAt:Number(t.dueAt||0),owner:"cs",source:"portal",events:[],shipments:[],docs:[],stageName:String(t.stageName||"")})),n.sort((t,c)=>c.createdAt-t.createdAt),o=n.find(t=>t.id===$)?.id??n[0]?.id??null,!n.length&&$&&T("这个账号下没有这个单号","warn"),b(),y()}catch(s){d&&(d.innerHTML=`<div class="ol-empty">读取订单失败：${e(s.message)}</div>`)}}function b(){if(d){if(h&&(h.textContent=`${n.length} 单`),!n.length){d.innerHTML='<div class="ol-empty">还没有订单。<br /><a href="/service/" style="color:var(--green)">去问客服，或下单 →</a></div>';return}d.innerHTML=n.map(s=>`<button type="button" class="ol-item ${s.id===o?"on":""}" data-order="${s.id}">
      <div class="ol-top"><span class="oid">${s.id}</span>${f(s.status)}</div>
      <b>${e(s.productName)} · ${s.qty} 套</b>
      <div class="meta"><span>金额待财务确认</span><span>${g(s.createdAt)} 建单</span></div>
    </button>`).join("")}}function y(){if(!l)return;const s=n.find(a=>a.id===o);if(!s){l.innerHTML='<div class="empty" style="padding:64px 24px"><b>还没有订单</b><span>在在线客服里说「我要下单」，填一张表就能建单。</span><a class="btn" href="/service/" style="margin-top:8px">去在线客服</a></div>';return}const i=L(s.status),t=x.map((a,r)=>{const m=[...s.events].reverse().find(N=>N.status===a.id);return`<div class="td-step ${r<i||s.status==="done"?"done":r===i?"now":""}">
      <span class="dot"></span>
      <b>${a.name}</b>
      <i>${m?u(m.at).slice(0,5):r===i?"进行中":"待更新"}</i>
    </div>`}).join(""),c=[...s.events].reverse().map((a,r)=>`<div class="tl ${r===0?"now":""}">
      <span class="tl-dot"></span>
      <div class="tl-body"><b>${e(a.title)}</b>${a.note?`<p>${e(a.note)}</p>`:""}<span>${e(a.by)} · ${u(a.at)}</span></div>
    </div>`).join(""),S=s.shipments.length?s.shipments.map(a=>`<div class="ship-card" style="margin-bottom:8px"><b>${e(a.carrier)}</b>
        <div class="row"><span>运单号</span><strong>${e(a.no)}</strong></div>
        <div class="row"><span>状态</span><span>${e(a.status)}</span></div>
        <div class="row"><span>预计到达</span><span>${e(a.eta)}</span></div></div>`).join(""):'<div class="small faint">还没有发运信息。下线质检后会同步承运商与运单号。</div>',w=s.docs.length?s.docs.map(a=>`<a href="#" onclick="return false"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 2.5h6l4 4v11H5z"/><path d="M11 2.5v4h4"/></svg>${e(a.name)}<span>${e(a.kind)}</span></a>`).join(""):'<div class="small faint">暂无单据。</div>';l.innerHTML=`<div class="td-head">
    <div class="td-top">
      <span class="oid">${s.id}</span>
      ${f(s.status)}
      <span class="tag">${s.source==="portal"?"门户建单":"内部建单"}</span>
    </div>
    <h2>${e(s.productName)} · ${s.qty} 套</h2>
    <div class="sub">${e(s.customer)} · ${e(s.scenario)} · 编号 ${e(s.product)}</div>
    <div class="td-meta">
      <div><span>订单金额</span><b>待财务确认</b></div>
      <div><span>单价</span><b>待财务确认</b></div>
      <div><span>建单日期</span><b>${g(s.createdAt)}</b></div>
      <div><span>预计交付</span><b>待确认</b></div>
      <div><span>当前环节</span><b>${e(s.stageName||"处理中")}</b></div>
    </div>
  </div>
  <div class="td-steps">${t}</div>
  <div class="td-body">
    <div class="td-sec">
      <h4>进度记录</h4>
      <div class="timeline">${c}</div>
    </div>
    <div class="td-sec">
      <h4>物流</h4>
      ${S}
      <h4 style="margin-top:18px">单据</h4>
      <div class="td-docs">${w}</div>
    </div>
  </div>
  <div class="td-cta">
    <a class="btn primary" href="/service/${s.status==="aftersales"?"?channel=after":""}">联系${s.status==="aftersales"?"售后":"客服"}</a>
  </div>`}d?.addEventListener("click",s=>{const i=s.target.closest("[data-order]");if(!i)return;o=i.dataset.order;const t=new URL(location.href);t.searchParams.set("no",o),history.replaceState(null,"",t.toString()),b(),y()});M();
