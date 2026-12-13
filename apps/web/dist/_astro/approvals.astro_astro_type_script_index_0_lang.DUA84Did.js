import{s as h,a as k,c as T}from"./store.BA2rpFCa.js";import{A as c,t as M,m as S,d as O}from"./types.BCj_s11S.js";import{k as $}from"./api.Cg9UgtAf.js";import{a as d,t as v,e as i}from"./ui.Cqwy62h7.js";const f={always:"始终允许",ask:"每次询问",never:"从不允许"},P="「允许」只在本轮剩余时间内对这类请求生效，不只是这一条；「始终允许」从现在起一直生效，直到在设置里改回「每次询问」。",p=h.load(),C=k.get(),H=["credit","po","release","ship"],l=d("[data-pending-list]"),m=d("[data-decided-list]"),y=d("[data-policy-list]"),g=d("[data-policy-note]"),L=d("[data-pending-count]"),u=d("[data-nav-ap-badge]");let o=[],b=[],j=new Map;function I(t){return T.agent(p,t)?.name??t??"—"}function w(t,e=!1){const a=j.get(t.orderId),n=p.policy[t.type],s=!e&&n==="never";return`<article class="ap ${e?"is-done":""}" data-ap="${t.id}">
    <div class="ap-top">
      <span class="ap-type">${c[t.type]}</span>
      <div class="ap-title">
        <b>${i(t.title)}</b>
        <div class="sub"><span class="mono">${t.orderId}</span> · ${i(a?.customer??"订单不存在")} · ${i(I(t.requester))} 提交 · ${M(t.at)}</div>
      </div>
      <div class="ap-amt"><b>${t.amount?S(t.amount):"—"}</b><span>${t.amount?"涉及金额":"无数额"}</span></div>
    </div>
    <div class="ap-need">${i(t.need)}</div>
    <ul class="ap-basis">${(t.basis||[]).map(r=>`<li>${i(r)}</li>`).join("")}</ul>
    ${e?`<div class="ap-decided">
            ${t.status==="approved"?'<span class="pill pill-green"><i></i>已通过</span>':'<span class="pill pill-red"><i></i>已驳回</span>'}
            <span>${t.decidedAt?O(t.decidedAt):""} · 已处理</span>
            ${t.note?`<span class="faint">备注：${i(t.note)}</span>`:""}
          </div>`:`<div class="ap-foot">
            <input class="input note" placeholder="审批意见（可选）" data-note="${t.id}" ${s?"disabled":""} />
            <span class="tag" title="当前策略">${f[n]}</span>
            <button class="btn sm danger" type="button" data-reject="${t.id}">驳回</button>
            <button class="btn sm primary" type="button" data-approve="${t.id}" ${s?'disabled title="「从不允许」已锁定通过"':""}>通过</button>
          </div>`}
  </article>`}function A(){y&&(y.innerHTML=H.map(t=>`<div class="policy-row">
        <b>${c[t]}</b>
        <div class="seg mini" role="group" aria-label="${c[t]}权限">
          ${["always","ask","never"].map(e=>`<button type="button" class="${p.policy[t]===e?"on":""}" data-policy-type="${t}" data-mode="${e}">${f[e]}</button>`).join("")}
        </div>
      </div>`).join(""),g&&(g.textContent=P))}function B(){L&&(L.textContent=String(o.length)),u&&(u.textContent=String(o.length),u.hidden=o.length===0),l&&(l.innerHTML=o.length?o.map(t=>w(t)).join(""):'<div class="empty panel"><b>审批已清空</b><span>新的信用复核、采购付款与转段申请会自动出现在这里。</span></div>'),m&&(m.innerHTML=b.length?b.map(t=>w(t,!0)).join(""):'<div class="empty"><span>还没有处理记录</span></div>'),A()}async function E(){try{const[t,e]=await Promise.all([$("/approvals"),$("/orders").catch(()=>({data:[]}))]);o=t.data||[],b=t.recent||[],j=new Map((e.data||[]).map(a=>[a.id,a])),B()}catch(t){l&&(l.innerHTML=`<div class="empty panel"><b>读取失败</b><span>${i(t.message)}</span></div>`),m&&(m.innerHTML="")}}async function N(t,e){const a=o.find(r=>r.id===t);if(!a)return;const n=p.policy[a.type];if(e==="approved"&&n==="never"){v("「从不允许」已锁定通过，先改策略再批。","warn");return}if(e==="approved"&&n==="ask"&&!window.confirm(`当前「${c[a.type]}」策略是「每次询问」。确认通过 ${a.id}？`)||e==="rejected"&&!window.confirm(`确认驳回 ${a.id}？`))return;const s=d(`[data-note="${t}"]`)?.value??"";try{await $(`/approvals/${encodeURIComponent(t)}/decide`,{method:"POST",body:JSON.stringify({decision:e,by:C?.name??"员工",note:s})}),v(e==="approved"?`${a.id} 已通过，订单进入下一环节`:`${a.id} 已驳回`,e==="approved"?"ok":"warn"),await E()}catch(r){v(r.message,"bad")}}l?.addEventListener("click",t=>{const e=t.target,a=e.closest("[data-approve]"),n=e.closest("[data-reject]"),s=a?.dataset.approve??n?.dataset.reject;s&&N(s,a?"approved":"rejected")});y?.addEventListener("click",t=>{const e=t.target.closest("[data-policy-type]");if(!e)return;const a=e.dataset.policyType,n=e.dataset.mode;p.policy[a]=n,h.save(p),A(),v(`${c[a]} 权限改为「${f[n]}」`)});E();
