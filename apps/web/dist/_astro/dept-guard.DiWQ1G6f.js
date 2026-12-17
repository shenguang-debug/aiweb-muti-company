import{e as a}from"./ui.DwFZoBur.js";import{a as d}from"./store.CPDaY1ER.js";function l(s){return`<div class="ocard">
  <div class="oid"><span>${a(s.order)}</span><span>${a(s.badge)}</span></div>
  <div class="cust">${a(s.customer)}</div>
  <div class="prod">${a(s.product)}</div>
  <div class="amtx"><div class="amt">${a(s.metaLeft)}</div><div class="qty">${a(s.metaRight)}</div></div>
  <div class="card-foot">
    <a class="btn sm" href="${a(s.href)}">${a(s.linkLabel)}</a>
  </div>
</div>`}function v(s){return`<div class="ap">
  <div class="ap-top">
    <span class="ap-type">${a(s.type)}</span>
    <div class="ap-title">
      <b>${a(s.title)}</b>
      <div class="sub">${a(s.sub)}</div>
    </div>
    <div class="ap-amt"><b>${a(s.amount)}</b><span>${a(s.amountSub)}</span></div>
  </div>
  <div class="ap-need">${a(s.need)}</div>
  <div class="ap-basis">
${s.basis.map(t=>`    <li>${a(t)}</li>`).join(`
`)}
  </div>
  <div class="ap-foot">
    <a class="btn sm" href="${a(s.href)}">${a(s.linkLabel)}</a>
  </div>
</div>`}const o=document.querySelector("[data-dept-guard]"),i=o?.dataset.deptGuard,e=d.get();i&&e?.role==="employee"&&e.deptId&&e.deptId!==i&&location.replace("/workspace/agent/?id="+encodeURIComponent(e.deptId));export{v as e,l as o};
