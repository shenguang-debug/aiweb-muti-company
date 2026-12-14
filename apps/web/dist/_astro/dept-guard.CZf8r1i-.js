import{e as n}from"./ui.Cqwy62h7.js";import{a as t}from"./store.SYVK35LB.js";function l(s){return`<div class="ocard">
  <div class="oid"><span>`+n(s.order)+"</span><span>"+n(s.badge)+`</span></div>
  <div class="cust">`+n(s.customer)+`</div>
  <div class="prod">`+n(s.product)+`</div>
  <div class="amtx"><div class="amt">`+n(s.metaLeft)+'</div><div class="qty">'+n(s.metaRight)+`</div></div>
  <div class="card-foot">
    <a class="btn sm" href="`+n(s.href)+'">'+n(s.linkLabel)+`</a>
  </div>
</div>`}function v(s){return`<div class="ap">
  <div class="ap-top">
    <span class="ap-type">`+n(s.type)+`</span>
    <div class="ap-title">
      <b>`+n(s.title)+`</b>
      <div class="sub">`+n(s.sub)+`</div>
    </div>
    <div class="ap-amt"><b>`+n(s.amount)+"</b><span>"+n(s.amountSub)+`</span></div>
  </div>
  <div class="ap-need">`+n(s.need)+`</div>
  <div class="ap-basis">
`+s.basis.map(i=>"    <li>"+n(i)+`</li>
`).join("")+`  </div>
  <div class="ap-foot">
    <a class="btn sm" href="`+n(s.href)+'">'+n(s.linkLabel)+`</a>
  </div>
</div>`}const d=document.querySelector("[data-dept-guard]"),e=d?.dataset.deptGuard,a=t.get();e&&a?.role==="employee"&&a.deptId&&a.deptId!==e&&location.replace("/workspace/agent/?id="+encodeURIComponent(a.deptId));export{v as e,l as o};
