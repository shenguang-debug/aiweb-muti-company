import{a as v,s as f}from"./store.mpfwNvfM.js";import{a as c,e as a}from"./ui.DaFME96y.js";import"./types.DdI2_wW3.js";const m={cs:{soft:"#f6ecdd",color:"#9a6a2a"},finance:{soft:"#e9f1eb",color:"#2a5b46"},procurement:{soft:"#eceaf5",color:"#5b4b9a"},manufacturing:{soft:"#e7eef8",color:"#335e91"},delivery:{soft:"#f8e9e6",color:"#9a4438"}},p=s=>m[s]??{soft:"#eef1ee",color:"#40564a"},o=c("[data-cards]"),i=c("[data-api-index]");async function l(s){const n=await fetch(s,{credentials:"same-origin"});if(!n.ok)throw new Error(`${s} ${n.status}`);return await n.json()}function g(s){const n=p(s.id);return`<article class="agent-card">
    <div class="ac-top">
      <span class="av" style="background:${n.soft};color:${n.color}">${a((s.short||s.name).slice(0,1))}</span>
      <div><h3>${a(s.name)}</h3><div class="ac-role">${a(s.role)} · ${a(s.sla)}</div></div>
    </div>
    <p>${a(s.purpose)}</p>
    <div class="ac-api">POST /api/v1/agents/${a(s.id)}/chat</div>
    <div class="ac-foot">
      <span class="tag">${s.skills?.length??0} 个技能</span>
      <span class="tag">${s.datasets?.length??0} 个数据源</span>
      <a class="btn sm" href="/workspace/agent/?id=${encodeURIComponent(s.id)}">打开工作台</a>
    </div>
  </article>`}function $(s){const n=p(s.id);return`<div class="api-row">
    <span class="who"><i class="av" style="background:${n.soft};color:${n.color}">${a((s.short||s.name).slice(0,1))}</i>${a(s.name)}</span>
    <code>POST /api/v1/agents/${a(s.id)}/chat · GET /api/v1/agents/${a(s.id)}/orders · POST /api/v1/agents/${a(s.id)}/handoff</code>
    <span class="acts"><a class="btn sm ghost" href="/workspace/agent/?id=${encodeURIComponent(s.id)}#api">文档与试用</a></span>
  </div>`}async function u(){if(!o||!i)return;const s=(await l("/api/v1/agents")).data||[];if(!s.length){o.innerHTML='<div class="empty"><b>没有可见部门</b><span>当前账号没有可访问的部门 Agent。</span></div>',i.innerHTML='<div class="empty"><b>没有可见接口</b><span>当前账号没有可访问的部门 Agent。</span></div>';return}const n=await Promise.all(s.map(async t=>{try{return await l(`/api/v1/agents/${encodeURIComponent(t.id)}`)}catch{return{...t,purpose:t.role,skills:[],datasets:[]}}}));o.innerHTML=n.map(g).join(""),i.innerHTML=n.map($).join("")}async function h(){const s=c("[data-custom-section]"),n=c("[data-custom-cards]"),t=v.get(),r=t?.role==="employee"?t.deptId:void 0,d=f.load().custom.filter(e=>e.enabled&&(!r||e.id===r));!s||!n||!d.length||(s.hidden=!1,n.innerHTML=d.map(e=>`<article class="agent-card">
      <div class="ac-top">
        <span class="av" style="background:${e.soft};color:${e.color}">${a(e.initial)}</span>
        <div><h3>${a(e.name)}</h3><div class="ac-role">${a(e.role)} · 自定义部门</div></div>
      </div>
      <p>${a(e.purpose)}</p>
      <div class="ac-api">POST /api/v1/agents/${a(e.id)}/chat</div>
      <div class="ac-foot">
        <span class="tag">自定义</span>
        <a class="btn sm" href="/workspace/agent/?id=${encodeURIComponent(e.id)}">打开工作台</a>
      </div>
    </article>`).join(""))}u().catch(s=>{console.error("[agents] load failed",s),o&&(o.innerHTML='<div class="empty"><b>加载失败</b><span>请刷新页面，或确认后端网关是否在线。</span></div>'),i&&(i.innerHTML='<div class="empty"><b>加载失败</b><span>没有读到当前账号可访问的接口。</span></div>')});h();
