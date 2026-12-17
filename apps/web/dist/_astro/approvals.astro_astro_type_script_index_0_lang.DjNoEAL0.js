import{s as x,a as P,c as F}from"./store.DdDZRUhF.js";import{A as f,t as q,m as B,d as _}from"./types.MJyFkpzQ.js";import{k as p}from"./api.DbJTmCnx.js";import{a as i,t as v,q as u,e as s}from"./ui.ZVxQO3sG.js";import{b as D,A,a as I,c as U,d as J}from"./affairs-kinds.BPQ7KeS_.js";const k={always:"始终允许",ask:"每次询问",never:"从不允许"},K="「允许」只在本轮剩余时间内对这类请求生效，不只是这一条；「始终允许」从现在起一直生效，直到在设置里改回「每次询问」。",l=x.load(),V=P.get(),W=["credit","po","release","ship"],m=i("[data-pending-list]"),$=i("[data-decided-list]"),h=i("[data-policy-list]"),j=i("[data-policy-note]"),T=i("[data-pending-count]"),g=i("[data-nav-ap-badge]");let d=[],L=[],O=new Map;function z(t){return F.agent(l,t)?.name??t??"—"}function S(t,a=!1){const e=O.get(t.orderId),n=l.policy[t.type],o=!a&&n==="never";return`<article class="ap ${a?"is-done":""}" data-ap="${t.id}">
    <div class="ap-top">
      <span class="ap-type">${f[t.type]}</span>
      <div class="ap-title">
        <b>${s(t.title)}</b>
        <div class="sub"><span class="mono">${t.orderId}</span> · ${s(e?.customer??"订单不存在")} · ${s(z(t.requester))} 提交 · ${q(t.at)}</div>
      </div>
      <div class="ap-amt"><b>${t.amount?B(t.amount):"—"}</b><span>${t.amount?"涉及金额":"无数额"}</span></div>
    </div>
    <div class="ap-need">${s(t.need)}</div>
    ${t.route?`<div class="ap-route small">分流受理：<b>${s(t.route.name)}</b> · <span class="faint">${s(t.route.rule)}</span></div>`:""}
    <ul class="ap-basis">${(t.basis||[]).map(r=>`<li>${s(r)}</li>`).join("")}</ul>
    ${t.risk?`<div class="ap-risk">
            <div class="ap-risk-head">
              <span class="tag ${t.risk.tierId==="low"?"green":t.risk.tierId==="medium"?"amber":"red"}">风险 ${s(t.risk.tier)} · ${t.risk.score}/100</span>
              <span class="faint small">AI 辅助评估：只给依据与建议，不审批、不驳回、不动资金</span>
            </div>
            <div class="small">${s(t.risk.suggestion)}</div>
            <details class="small"><summary>评分依据（六维度 · 100 分制）</summary>
              <ul>${t.risk.dimensions.map(r=>`<li>${s(r.name)}（权重 ${r.weight}）→ ${r.points} 分 · ${s(r.status)}${r.evidence?.length?`：${r.evidence.map(s).join("；")}`:""}</li>`).join("")}</ul>
              <p class="faint">${s(t.risk.note)}</p>
            </details>
          </div>`:""}
    ${a?`<div class="ap-decided">
            ${t.status==="approved"?'<span class="pill pill-green"><i></i>已通过</span>':'<span class="pill pill-red"><i></i>已驳回</span>'}
            <span>${t.decidedAt?_(t.decidedAt):""} · 已处理</span>
            ${t.note?`<span class="faint">备注：${s(t.note)}</span>`:""}
          </div>`:`<div class="ap-foot">
            <input class="input note" placeholder="审批意见（可选）" data-note="${t.id}" ${o?"disabled":""} />
            <span class="tag" title="当前策略">${k[n]}</span>
            <button class="btn sm danger" type="button" data-reject="${t.id}">驳回</button>
            <button class="btn sm primary" type="button" data-approve="${t.id}" ${o?'disabled title="「从不允许」已锁定通过"':""}>通过</button>
          </div>`}
  </article>`}function M(){h&&(h.innerHTML=W.map(t=>`<div class="policy-row">
        <b>${f[t]}</b>
        <div class="seg mini" role="group" aria-label="${f[t]}权限">
          ${["always","ask","never"].map(a=>`<button type="button" class="${l.policy[t]===a?"on":""}" data-policy-type="${t}" data-mode="${a}">${k[a]}</button>`).join("")}
        </div>
      </div>`).join(""),j&&(j.textContent=K))}function G(){T&&(T.textContent=String(d.length)),g&&(g.textContent=String(d.length),g.hidden=d.length===0),m&&(m.innerHTML=d.length?d.map(t=>S(t)).join(""):'<div class="empty panel"><b>审批已清空</b><span>新的信用复核、采购付款与转段申请会自动出现在这里。</span></div>'),$&&($.innerHTML=L.length?L.map(t=>S(t,!0)).join(""):'<div class="empty"><span>还没有处理记录</span></div>'),M()}async function N(){try{const[t,a]=await Promise.all([p("/approvals"),p("/orders").catch(()=>({data:[]}))]);d=t.data||[],L=t.recent||[],O=new Map((a.data||[]).map(e=>[e.id,e])),G()}catch(t){m&&(m.innerHTML=`<div class="empty panel"><b>读取失败</b><span>${s(t.message)}</span></div>`),$&&($.innerHTML="")}}async function Q(t,a){const e=d.find(r=>r.id===t);if(!e)return;const n=l.policy[e.type];if(a==="approved"&&n==="never"){v("「从不允许」已锁定通过，先改策略再批。","warn");return}if(a==="approved"&&n==="ask"&&!window.confirm(`当前「${f[e.type]}」策略是「每次询问」。确认通过 ${e.id}？`)||a==="rejected"&&!window.confirm(`确认驳回 ${e.id}？`))return;const o=i(`[data-note="${t}"]`)?.value??"";try{await p(`/approvals/${encodeURIComponent(t)}/decide`,{method:"POST",body:JSON.stringify({decision:a,by:V?.name??"员工",note:o})}),v(a==="approved"?`${e.id} 已通过，订单进入下一环节`:`${e.id} 已驳回`,a==="approved"?"ok":"warn"),await N()}catch(r){v(r.message,"bad")}}m?.addEventListener("click",t=>{const a=t.target,e=a.closest("[data-approve]"),n=a.closest("[data-reject]"),o=e?.dataset.approve??n?.dataset.reject;o&&Q(o,e?"approved":"rejected")});h?.addEventListener("click",t=>{const a=t.target.closest("[data-policy-type]");if(!a)return;const e=a.dataset.policyType,n=a.dataset.mode;l.policy[e]=n,x.save(l),M(),v(`${f[e]} 权限改为「${k[n]}」`)});N();const H=u("[data-ap-tab]");function R(t){H.forEach(a=>{const e=a.dataset.apTab===t;a.classList.toggle("on",e),a.setAttribute("aria-selected",e?"true":"false")}),u("[data-ap-pane]").forEach(a=>{a.hidden=a.dataset.apPane!==t})}H.forEach(t=>{t.addEventListener("click",()=>{const a=t.dataset.apTab||"approvals";R(a);const e=new URL(location.href);a==="approvals"?e.searchParams.delete("tab"):e.searchParams.set("tab",a),history.replaceState(null,"",e.pathname+e.search)})});R(new URLSearchParams(location.search).get("tab")==="affairs"?"affairs":"approvals");const b=P.get(),y=!!(b&&b.role==="employee"&&!b.deptId);if(y){const t=i("[data-affair-form]");t&&(t.hidden=!0);const a=i("[data-affair-admin-note]");a&&(a.hidden=!1);const e=i("[data-affair-heading]");e&&(e.textContent="人事事务（管理员可直接处理）")}const C=i("[data-affair-note]");C&&(C.textContent=D);const c=i("[data-affair-kind]");if(c){const t=[...new Set(A.map(a=>a.group))];c.innerHTML=t.map(a=>{const e=A.filter(n=>n.group===a).map(n=>`<option value="${s(n.id)}">${s(n.label)}</option>`).join("");return`<optgroup label="${s(a)}">${e}</optgroup>`}).join(""),c.value="leave"}function E(){const t=I(c?.value||"leave");u("[data-affair-field]").forEach(o=>{o.hidden=!t.fields.includes(o.dataset.affairField||"")});const a=i("[data-affair-start]"),e=i("[data-affair-end]"),n=i("[data-affair-item]");a&&(a.textContent=t.start),e&&(e.textContent=t.end),n&&(n.textContent=t.item)}c?.addEventListener("change",E);E();u('.affair-form input[type="date"], .affair-form input[type="time"], .affair-form input[type="datetime-local"]').forEach(t=>{t.addEventListener("click",()=>{if(typeof t.showPicker=="function")try{t.showPicker()}catch{}})});async function X(){const t=i("[data-affair-agents]");if(t)try{const a=await p("/agents"),e=t.value;t.innerHTML='<option value="">不换部门</option>'+(a.data||[]).map(n=>`<option value="${s(n.id)}">${s(n.name)}</option>`).join(""),t.value=e}catch{}}function Y(t){const a=i("[data-affair-list]");a&&(a.innerHTML=t.length?t.map(e=>{const n=y&&e.status==="pending"?`<div class="affair-actions">
                  <button class="btn sm primary" type="button" data-affair-decide="${s(e.id)}" data-decision="approved">通过</button>
                  <button class="btn sm danger" type="button" data-affair-decide="${s(e.id)}" data-decision="rejected">驳回</button>
                </div>`:"";return`<article class="affair-row">
            <header><b>${y&&e.staffName?s(e.staffName)+" · ":""}${s(I(e.kind).label)}</b><span class="tag">${s(U(e.status))}</span></header>
            <p>${s(J(e))}</p>
            <span class="small faint">${s(e.agentName||"")}${e.title?" · "+s(e.title):""}</span>
            ${n}
          </article>`}).join(""):'<div class="empty">还没有提交。</div>')}async function w(){const t=await p("/affairs");Y(t.items||[])}i("[data-affair-form]")?.addEventListener("submit",async t=>{t.preventDefault();const a=t.currentTarget,e=i("[data-affair-msg]");u("[data-affair-field]").forEach(o=>{o.hidden&&o.querySelectorAll("input,textarea,select").forEach(r=>{r.value=""})});const n=Object.fromEntries(new FormData(a).entries());try{await p("/affairs",{method:"POST",body:JSON.stringify(n)}),e&&(e.textContent="已提交，等管理员处理。"),a.reset(),c&&(c.value="leave"),E(),await w()}catch(o){e&&(e.textContent=o instanceof Error?o.message:"提交失败")}});i("[data-affair-list]")?.addEventListener("click",async t=>{const a=t.target.closest("[data-affair-decide]");if(!a||!y)return;const e=a.dataset.decision;if(!(e!=="approved"&&e!=="rejected")&&window.confirm(e==="approved"?"确认通过这条人事申请？":"确认驳回这条人事申请？"))try{await p(`/affairs/${encodeURIComponent(a.dataset.affairDecide||"")}/decide`,{method:"POST",body:JSON.stringify({decision:e})});const n=i("[data-affair-msg]");n&&(n.textContent=""),await w()}catch(n){const o=i("[data-affair-msg]");o&&(o.textContent=n instanceof Error?n.message:"处理失败")}});X();w().catch(t=>{const a=i("[data-affair-list]");a&&(a.textContent=t instanceof Error?t.message:"读取失败")});
