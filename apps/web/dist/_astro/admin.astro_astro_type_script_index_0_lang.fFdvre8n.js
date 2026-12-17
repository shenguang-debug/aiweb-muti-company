import{a as Ut,A as Mt,b as ne,c as le,d as ie}from"./affairs-kinds.BPQ7KeS_.js";import{l as ct,s as wt}from"./prefs.TIqOFXPl.js";import{r as de}from"./markdown.Bv7RGgCt.js";import{p as oe}from"./plugin-preview.BP1ZJAc5.js";import{k as re}from"./api.DbJTmCnx.js";import{e as L}from"./ui.DwFZoBur.js";import"./sandbox.Cvng5r0F.js";import"./types.BBPki6gx.js";const s={doc:null,tab:"overview",sel:{agents:null,workflows:null,sql:null},newAgent:null,schema:[],audit:[],editCol:null,addColFor:null,addTable:!1,newTable:null,consoleSql:null,consoleResult:null,lastRun:null,kbList:[],kbSel:null,kbDocs:[],kbStats:{},kbHits:null,optimize:null,providerModels:null,chat:{open:!1,messages:[],loading:!1,draft:"",error:""},kbIngest:null,monitor:null,pluginTab:"skills",skillEdit:null,localSkills:null,monNav:{dept:null,subject:null,open:null},memory:null,memoryAgent:null,memoryReview:null,memoryDept:"cs",parts:[],faults:[],dataLoaded:!1,fileNodes:null,fileNodeSel:"",fileNodeModal:null,staffEdit:null,hire:null,mail:{directory:null,room:"group:company",notes:[],title:"",error:"",loading:!1},affairs:[],wbFile:0,desk:null,deskPane:"account",deskChat:null,deskMonSearch:"",dirty:!1},p=(t,a=document)=>a.querySelector(t),E=(t,a=document)=>Array.from(a.querySelectorAll(t)),kt={task:"任务",approval:"审批",auto:"自动",handoff:"交接",sql:"SQL 写入"},Ct={prompt:"提示词",tool:"工具",sql:"SQL",http:"HTTP",other:"其他"},xt={ok:"完成",paused:"等待审批",failed:"失败"},St={ok:"green",paused:"amber",failed:"red"},l=t=>String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),Kt=[{name:"docx",desc:"Word 文档：读、改、批注、保留格式",url:"https://github.com/anthropics/skills/tree/main/skills/docx"},{name:"ppt",desc:"PPT：建页、套模板、图表与自动排版",url:"https://github.com/anthropics/skills/tree/main/skills/pptx"},{name:"excel",desc:"Excel：公式、格式、数据分析与图表",url:"https://github.com/anthropics/skills/tree/main/skills/xlsx"},{name:"sql",desc:"只读 SQL：查询、EXPLAIN、索引与迁移",url:"https://github.com/23blocks-OS/agentic-sql"}],j=t=>t+Math.random().toString(36).slice(2,7)+Date.now().toString(36).slice(-3),B=t=>t?new Date(t).toLocaleString("zh-CN",{hour12:!1}):"—";function b(t,a=!1){const e=p("#toast");e.textContent=t,e.className="toast show"+(a?" err":""),clearTimeout(b._t),b._t=setTimeout(()=>e.className="toast",2600)}function S(t){b(t.message,!0)}function it(t){return[["agent","部门共用"],["global","全局"],["owner","指定个人"]].map(([a,e])=>`<option value="${a}"${t===a?" selected":""}>${e}</option>`).join("")}function st(t,a,e,n){return`
      <h3>${t}</h3>
      <button class="primary add" data-act="${a}">${e}</button>
      <div class="list">${n.map(o=>`
        <button class="item ${o.active?"active":""}"
                data-select="${o.kind}" data-id="${l(o.id)}">
          <b>${o.title}</b>
          <span>${o.sub}</span>
        </button>`).join("")}</div>`}function k(){s.dirty=!0}function tt(){return s.dirty?confirm("当前有未保存的修改，切换会丢失。继续吗？"):!0}async function f(t,a="GET",e){const n=await fetch("/api/v1"+t,{method:a,headers:e?{"Content-Type":"application/json"}:void 0,body:e?JSON.stringify(e):void 0});let o=null;try{o=await n.json()}catch{o={error:"bad_json",message:"服务端返回的不是 JSON"}}if(!n.ok)throw new Error(o.message||o.error||"请求失败 "+n.status);return o}async function ce(){try{const t=await f("/studio");s.doc=t.doc,s.sel.agents=s.doc.agents[0]?.id||null,s.sel.workflows=s.doc.workflows[0]?.id||null,s.sel.sql=s.doc.sqlProjects[0]?.id||null,await H().catch(()=>{}),new URLSearchParams(location.search).get("tab")==="knowledge"&&(s.tab="knowledge"),Ce(),$t(document),new MutationObserver(()=>$t()).observe(document.body,{childList:!0,subtree:!0}),v(),s.sel.sql&&await W(s.sel.sql),v()}catch(t){console.error(t),p("#panel").innerHTML=`<div class="callout warn">读取工作台失败：${l(t.message)}<pre style="white-space:pre-wrap;font-size:11px">${l(t.stack||"")}</pre></div>`}}function A(){return s.doc.agents.find(t=>t.id===s.sel.agents)||null}function G(){return s.doc.workflows.find(t=>t.id===s.sel.workflows)||null}function O(){return s.doc.sqlProjects.find(t=>t.id===s.sel.sql)||null}function Lt(t){const a=new Set((s.doc.agents||[]).map(n=>n.name));if(!a.has(t))return t;let e=2;for(;a.has(`${t} ${e}`);)e+=1;return`${t} ${e}`}function Pt(t){return'<option value="">未分配</option>'+s.doc.agents.map(a=>`<option value="${l(a.id)}" ${a.id===t?"selected":""}>${l(a.name)}</option>`).join("")}function pe(t){return'<option value="">选择 SQL 项目</option>'+s.doc.sqlProjects.map(a=>`<option value="${l(a.id)}" ${a.id===t?"selected":""}>${l(a.name)}</option>`).join("")}function v(){switch(E("#tabs .tab").forEach(a=>a.classList.toggle("active",a.dataset.tab===s.tab)),p(".layout").classList.toggle("solo",s.tab==="overview"||s.tab==="runs"||s.tab==="monitor"||s.tab==="data"||s.tab==="files"||s.tab==="matrix"||s.tab==="accounts"||s.tab==="staff"||s.tab==="mail"||s.tab==="affairs"),ue(),s.tab){case"agents":Ft();break;case"workflows":ve();break;case"sql":ke();break;case"data":_e();break;case"files":Qe();break;case"matrix":Ae();break;case"accounts":De();break;case"staff":He();break;case"affairs":Pe();break;case"mail":Ne();break;case"knowledge":Xe();break;case"runs":Ee();break;case"monitor":Ge();break;case"memory":Je();break;default:me()}P(),$t()}function ue(){const t=p("#sidebar");s.tab==="agents"?t.innerHTML=st("部门 Agent","add-agent","+ 新建 Agent",s.doc.agents.map(a=>({kind:"agents",id:a.id,active:a.id===s.sel.agents,title:`<span class="dot ${a.enabled?"":"off"}"></span>${l(a.name)}`,sub:`${l(a.role||"未写职能")} · ${a.rules.length} 规则 · ${a.skills.length} 技能`}))):s.tab==="workflows"?t.innerHTML=st("工作流","add-workflow","+ 新建工作流",s.doc.workflows.map(a=>({kind:"workflows",id:a.id,active:a.id===s.sel.workflows,title:`<span class="dot ${a.enabled?"":"off"}"></span>${l(a.name)}`,sub:`${a.steps.length} 步 · ${l(a.trigger||"无触发条件")}`}))):s.tab==="knowledge"?t.innerHTML=st("向量知识库","add-kb","+ 新建知识库",s.kbList.map(a=>({kind:"knowledge",id:a.kb.id,active:a.kb.id===s.kbSel,title:l(a.kb.name),sub:`${a.stats?.docs||0} 文档 · ${a.stats?.chunks||0} 切片 · ${a.kb.dim} 维`}))):s.tab==="sql"?t.innerHTML=st("SQL 项目","add-sql","+ 新建 SQL 项目",s.doc.sqlProjects.map(a=>({kind:"sql",id:a.id,active:a.id===s.sel.sql,title:l(a.name),sub:`${l(a.dialect||"sqlite")} · ${l(a.purpose||"未写用途")}`}))):t.innerHTML=""}function me(){const t=s.doc,a=t.agents.reduce((d,i)=>d+i.rules.length,0),e=t.agents.reduce((d,i)=>d+i.skills.length,0),n=t.workflows.reduce((d,i)=>d+i.steps.length,0),o=t.runs.slice(0,5);p("#panel").innerHTML=`
    <div class="block" data-cockpit-host><div class="empty">正在读取经营驾驶舱…</div></div>

    <div class="panel-head">
      <div>
        <h1>Agent 构建工作台</h1>
        <div class="sub">配置 Agent 的职能、规则与技能；把工作拆成步骤编成工作流；让 Agent 把结果写进 SQL 项目。</div>
      </div>
      <div class="actions">
        <button class="primary" data-act="run-selfcheck">运行自检工作流</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${t.agents.length}</b><span>Agent（职能）</span></div>
      <div class="stat"><b>${a}</b><span>规则 rule</span></div>
      <div class="stat"><b>${e}</b><span>技能 skill</span></div>
      <div class="stat"><b>${t.workflows.length} / ${n}</b><span>工作流 / 步骤</span></div>
      <div class="stat"><b>${t.sqlProjects.length}</b><span>SQL 项目</span></div>
      <div class="stat"><b>${t.runs.length}</b><span>运行记录</span></div>
      <div class="stat"><b>${t.runs.reduce((d,i)=>d+(i.writes||0),0)}</b><span>累计 SQL 写入行</span></div>
      <div class="stat"><b>${t.agents.filter(d=>d.enabled).length}</b><span>启用中的 Agent</span></div>
    </div>

    <div class="block">
      <header><h3>四个概念，一条链路</h3><span class="hint">从「谁来做」到「做完写哪」</span></header>
      <div class="steps-guide">
        <div class="guide"><span class="n">1</span><b>Agent 配置</b><span>给每个部门写职能、模型、系统提示词，再逐条写规则（不编价格、毛利低于 18% 驳回…）。</span></div>
        <div class="guide"><span class="n">2</span><b>技能</b><span>挂在 Agent 上的能力：提示词、工具、SQL、HTTP。技能写「怎么调、读什么数据」。</span></div>
        <div class="guide"><span class="n">3</span><b>工作流</b><span>把工作拆成有序步骤：每步写清工作内容、输入输出、负责 Agent、SLA、是否要审批。</span></div>
        <div class="guide"><span class="n">4</span><b>SQL 项目</b><span>定义表与字段；「SQL 写入」类型的步骤由 Agent 真正写入 SQLite，工作台可查结构与审计。</span></div>
      </div>
    </div>

    <div class="block">
      <header><h3>最近运行</h3><span class="hint">审批步骤会暂停，SQL 步骤会写库</span></header>
      ${o.length?o.map(d=>`
        <div class="run-card">
          <header>
            <span class="tag ${St[d.status]}">${xt[d.status]||d.status}</span>
            <b>${l(d.workflowName)}</b>
            <time>${B(d.at)}</time>
            <span class="grow"></span>
            <span class="tag">${d.steps.length} 步 · 写入 ${d.writes} 行</span>
          </header>
          <div class="run-steps">${d.steps.map(i=>`<div class="step-line"><span class="st tag ${i.status==="ok"?"green":i.status==="waiting"?"amber":"red"}">${l(i.status)}</span><span>${l(i.name)}</span><span class="grow"></span><span class="muted">${l(i.detail).slice(0,80)}</span></div>`).join("")}</div>
        </div>`).join(""):'<div class="empty">还没有运行记录。点右上角「运行自检工作流」。</div>'}
    </div>
  `,document.dispatchEvent(new CustomEvent("studio:cockpit"))}async function Ot(){const t=await f("/studio/skills/local");s.localSkills=t.data||[],v()}function Ft(){const t=A();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个 Agent。</div>';return}const a=t.workbench||qt(t.id),e=a.previewTypes||[],n=e.map((r,u)=>`预览-${u+1}.${r}`),o=Math.min(s.wbFile||0,Math.max(n.length-1,0)),d=e[o]||"txt",i=oe(d);p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(t.name)}</h1>
        <div class="sub">${l(t.role||"未写职能")} · ${l(t.model)} · 温度 ${t.temperature}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-agent">删除</button>
        <button class="primary" data-act="save-agent">保存 Agent</button>
      </div>
    </div>

    <div class="block">
      <header><h3>模型信息</h3><span class="hint">名称、职能、默认模型与温度</span>
        <span class="grow"></span>
        <label class="row"><input id="a-enabled" type="checkbox" ${t.enabled?"checked":""} /> 启用</label>
      </header>
    <div class="grid2">
      <label class="field"><span>名称</span><input id="a-name" type="text" value="${l(t.name)}" /></label>
      <label class="field"><span>职能 / 角色（分配职能）</span><input id="a-role" type="text" value="${l(t.role)}" /></label>
      <label class="field"><span>模型</span><input id="a-model" type="text" value="${l(t.model)}" /></label>
      <label class="field"><span>温度（0–2）</span><input id="a-temp" type="number" step="0.1" min="0" max="2" value="${t.temperature}" /></label>
    </div>

          <label class="field" style="display:block;margin-top:14px"><span>系统提示词</span>
        <textarea id="a-prompt" rows="7">${l(t.systemPrompt)}</textarea>
      </label>
    </div>

    <div class="block">
      <header>
        <h3>文件工作台</h3>
        <span class="hint">${l(a.template)} · ${l(a.layout)} · ${l(a.filePlugin)} 文件插件</span>
        <span class="grow"></span>
        <button class="small ghost" data-act="workbench-redesign">重新生成</button>
      </header>
      <div class="wb-chips">
        ${(a.modules||[]).map(r=>`<span class="tag">${l((Vt.find(u=>u[0]===r)||[r,r])[1])}</span>`).join("")}
        <span class="tag blue">${(a.previewTypes||[]).length} 种文件预览</span>
      </div>
      <div class="wb-shell ${l(a.layout)}">
        ${(a.modules||[]).includes("files")?`<aside class="wb-files"><b>文件</b>${n.map((r,u)=>`<button type="button" class="${u===o?"on":""}" data-act="wb-file" data-i="${u}">${l(r)}</button>`).join("")}</aside>`:""}
        <main class="wb-editor">
          <div class="wb-file-title">${l(n[o]||"工作台")}</div>
          <div class="wb-preview">
            <span class="tag green">预览插件 · ${l(a.filePlugin)} · ${l(d)}</span>
            ${i.html}
            <p>${l(i.note)}</p>
          </div>
        </main>
        ${(a.modules||[]).includes("chat")?'<aside class="wb-chat"><b>Agent</b><div>这个文件按公司模板检查了吗？</div><div class="me">已检查：字段齐全，可以接手。</div></aside>':""}
      </div>
      <div class="wb-foot">
        <span>文件预览：${(a.previewTypes||[]).map(r=>`<span class="chip">${l(r)}</span>`).join("")||"未配置"}</span>
        <span class="muted small">要新格式？新建 Agent 时在向导里勾选或填写扩展名。</span>
      </div>
    </div>

    <div class="block">
      <header>
        <h3>供应商接入</h3>
        <span class="hint">本地 Ollama 或 OpenAI 兼容 API；密钥留空时读 STUDIO_API_KEY / DEEPSEEK_API_KEY / OPENAI_API_KEY</span>
        <span class="grow"></span>
        <span id="prov-result" class="hint"></span>
        <button class="small" data-act="detect-models">自动识别</button>
        <button class="small" data-act="test-provider">测试连接</button>
      </header>
      <div class="grid2">
        <label class="field"><span>接入方式</span>
          <select id="p-vendor">
            <option value="ollama" ${t.provider.vendor==="ollama"?"selected":""}>本地 Ollama（127.0.0.1）</option>
            <option value="deepseek" ${t.provider.vendor==="deepseek"?"selected":""}>DeepSeek API</option>
            <option value="openai" ${t.provider.vendor==="openai"?"selected":""}>OpenAI 兼容 API</option>
            <option value="custom" ${t.provider.vendor==="custom"?"selected":""}>自定义（OpenAI 兼容）</option>
          </select>
        </label>
        <label class="field"><span>Base URL</span><input id="p-base" type="text" value="${l(t.provider.baseUrl)}" placeholder="http://127.0.0.1:11434 或 https://api.deepseek.com/v1" /></label>
        <label class="field"><span>模型名</span>
          <input id="p-model" type="text" value="${l(t.provider.model)}" list="model-suggest" placeholder="gemma4:kb / deepseek-chat / gpt-4o-mini" />
          <datalist id="model-suggest">
            <option value="gemma4:kb"></option>
            <option value="qwen2.5:7b"></option>
            <option value="deepseek-chat"></option>
            <option value="gpt-4o-mini"></option>
          </datalist>
        </label>
        <label class="field"><span>API Key（本地模型可留空）</span><input id="p-key" type="password" value="${l(t.provider.apiKey)}" autocomplete="off" placeholder="sk-…（留空读环境变量）" /></label>
        <label class="field"><span>温度</span><input id="p-temp" type="number" step="0.1" min="0" max="2" value="${t.provider.temperature}" /></label>
        <label class="field"><span>max tokens</span><input id="p-max" type="number" min="64" max="8192" value="${t.provider.maxTokens}" /></label>
        <label class="field"><span>超时（毫秒）</span><input id="p-timeout" type="number" min="2000" max="120000" value="${t.provider.timeoutMs}" /></label>
      </div>
      <div class="hint" style="margin-top:8px">
        填好地址和密钥后点「自动识别」，读取这个接口返回的模型。点一个名称就填进模型名。向量模型仍在「知识库 → 向量模型」里单独配置。
      </div>
      <div id="prov-models" class="prov-models">${Nt(t)}</div>
    </div>

    <div class="block">
      <header><h3>插件</h3><span class="hint">技能 / 工具 / 记忆。助手只起草，不代替人确认</span>
        <span class="grow"></span>
        <span class="hint">${s.pluginTab==="tools"?t.tools.length+" 个工具":s.pluginTab==="rules"?"记忆和用户画像":t.skills.length+" 个技能"}</span>
      </header>
      <div class="plugin-tabs">
        <button class="ptab ${s.pluginTab==="skills"?"on":""}" data-act="plugin-tab" data-tab="skills">技能（skill）<b>${t.skills.length}</b></button>
        <button class="ptab ${s.pluginTab==="tools"?"on":""}" data-act="plugin-tab" data-tab="tools">工具（tool）<b>${t.tools.length}</b></button>
        <button class="ptab ${s.pluginTab==="rules"?"on":""}" data-act="plugin-tab" data-tab="rules">记忆<b>${(t.rules||[]).some(r=>String(r.content||"").trim())?1:0}</b></button>
      </div>
      ${s.pluginTab==="tools"?`<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <input id="tool-input" type="text" style="max-width:220px" placeholder="测试输入（订单号/关键词）" />
        <button class="small" data-act="test-tools">测试全部</button>
        <button class="small" data-act="add-tool">+ 工具</button>
      </div>
      <div id="tool-out" class="hint" style="margin-bottom:8px"></div>
      <div id="tools">
        ${t.tools.length?t.tools.map((r,u)=>`
          <div class="card" data-i="${u}">
            <div class="row wrap">
              <input class="t-id" type="text" style="width:150px" value="${l(r.id)}" placeholder="标识，如 orders.lookup" />
              <input class="t-name" type="text" style="width:140px" value="${l(r.name)}" placeholder="名称" />
              <select class="t-kind" style="width:110px">
                <option value="builtin" ${r.kind==="builtin"?"selected":""}>内置</option>
                <option value="http" ${r.kind==="http"?"selected":""}>HTTP</option>
              </select>
              <label class="row"><input class="t-enabled" type="checkbox" ${r.enabled?"checked":""} /> 启用</label>
              <button class="ghost danger small" data-act="del-tool" data-i="${u}">删除</button>
            </div>
            <div class="grid3" style="margin-top:8px">
              <label class="field"><span>方法（仅 HTTP）</span>
                <select class="t-method" ${r.kind==="builtin"?"disabled":""}>
                  ${["GET","POST","PUT","DELETE"].map(g=>`<option value="${g}" ${r.method===g?"selected":""}>${g}</option>`).join("")}
                </select>
              </label>
              <label class="field"><span>URL / 内置标识</span><input class="t-url" type="text" ${r.kind==="builtin"?"readonly":""} value="${l(r.url)}" placeholder="内置：orders.lookup / catalog.search / clock；HTTP：https://..." /></label>
              <label class="field"><span>超时 ms / 缓存 ms</span>
                <div class="row"><input class="t-timeout" type="number" min="200" max="10000" value="${r.timeoutMs}" /><input class="t-ttl" type="number" min="0" max="600000" value="${r.cacheTtlMs}" /></div>
              </label>
            </div>
          </div>`).join(""):'<div class="empty">还没有工具。内置工具：orders.lookup / catalog.search / clock。</div>'}
      </div></div>`:s.pluginTab==="rules"?`<div class="plugin-pane">
                 <div class="hint" style="margin-bottom:8px">两份笔记，和 Hermes 一样。记忆是助手自己的步骤，用户画像只记称呼和职责。不写未确认的价格、交期和验收标准。做完一次任务后，会在本部门技能目录里再留一份 SKILL.md。</div>
                 <label class="field"><span>记忆 MEMORY.md</span>
                   <textarea id="a-memory" rows="8" placeholder="一条一条写。例如：对不上型号时先问排量，不要补参数。">${l(yt(t,"memory"))}</textarea>
                 </label>
                 <label class="field" style="margin-top:10px"><span>用户画像 USER.md</span>
                   <textarea id="a-user" rows="6" placeholder="例如：李倩，客服专员，常问订单进度。不记口令。">${l(yt(t,"user"))}</textarea>
                 </label>
               </div>`:`<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <button class="small" data-act="add-skill">+ 技能</button>
        <button class="small ghost" data-act="toggle-skill-gallery">GitHub 技能库</button>
        <button class="small" data-act="refresh-local-skills">刷新本地技能</button>
        <span class="hint">把技能放到 kernel/var/skills/&lt;名称&gt;/SKILL.md，点刷新即可出现在下面</span>
      </div>
      <div class="local-skills">
        <div class="local-skills-head">
          <b>本地技能文件夹</b>
          <span class="muted small">kernel/var/skills/&lt;名称&gt;/SKILL.md</span>
          <span class="grow"></span>
          <button class="small ghost" data-act="refresh-local-skills">刷新</button>
        </div>
        ${s.localSkills===null?'<p class="muted small" style="margin:8px 0 0">还没读取本地技能。放好文件后点「刷新本地技能」。</p>':s.localSkills.length?s.localSkills.map(r=>{const u=(r.assignedAgents||[]).includes(t.id);return`<div class="local-skill-row">
                    <div class="plugin-main"><div class="plugin-name">${l(r.title||r.name)}
                      <span class="tag">${l(r.path)}</span>
                      ${u?'<span class="tag green">已分配</span>':""}
                    </div>
                    <div class="plugin-desc">${l(r.desc||"没有说明")}${(r.assignedAgents||[]).length?` · 已被 ${r.assignedAgents.length} 个 Agent 使用`:""}</div></div>
                    <button class="small ${u?"ghost":"primary"}" data-act="assign-local-skill" data-path="${l(r.path)}" data-name="${l(r.title||r.name)}" ${u?"disabled":""}>${u?"已分配":"分配给当前 Agent"}</button>
                  </div>`}).join(""):'<p class="muted small" style="margin:8px 0 0">文件夹还是空的。新建 kernel/var/skills/名称/SKILL.md 后刷新。</p>'}
      </div>
      ${s.skillGallery?`<div class="card" style="margin-bottom:10px">
              <div class="sub" style="margin-bottom:8px">GitHub 技能库（anthropics/skills）</div>
              <div class="skill-gallery">
                ${Kt.map((r,u)=>`<div class="skill-card">
                    <div class="skill-card-head"><b>${l(r.name)}</b><span class="grow"></span>
                      <button class="small primary" data-act="add-catalog-skill" data-i="${u}">添加</button>
                    </div>
                    <div class="skill-card-desc">${l(r.desc)}</div>
                    <a class="skill-card-src" href="${l(r.url)}" target="_blank" rel="noopener" title="${l(r.url)}">GitHub ↗</a>
                  </div>`).join("")}
              </div>
              <div class="row wrap" style="margin-top:10px;gap:8px">
                <input id="skill-repo-url" type="text" style="flex:1;min-width:280px" placeholder="或粘贴 GitHub 仓库地址：https://github.com/owner/repo" />
                <button class="small" data-act="add-repo-skill">从链接添加</button>
              </div>
            </div>`:""}
      <div id="skills" class="plugin-list">
        ${t.skills.length?t.skills.map((r,u)=>`
          <div class="plugin-row" data-i="${u}">
            <div class="plugin-ico">✦</div>
            <div class="plugin-main" data-act="toggle-skill-edit" data-i="${u}">
              <div class="plugin-name">${l(r.name||"未命名技能")}
                <span class="tag">${Ct[r.kind]||r.kind}</span>
                <span class="tag ${r.enabled?"green":"red"}">${r.enabled?"启用":"停用"}</span>
              </div>
              <div class="plugin-desc">${l(String(r.config||"").split(`
`)[0].slice(0,160))||"没写说明"}</div>
            </div>
            <button class="small" data-act="toggle-skill-edit" data-i="${u}">${s.skillEdit===u?"收起":"编辑"}</button>
            <button class="ghost danger small" data-act="del-skill" data-i="${u}">删除</button>
          </div>
          ${s.skillEdit===u?`<div class="card skill-editor" data-i="${u}" style="margin:0 0 10px">
                  <div class="row wrap">
                    <input class="s-name" type="text" style="flex:1 1 180px" value="${l(r.name)}" placeholder="技能名，例如：选型速查" />
                    <select class="s-kind" style="width:120px">${Object.entries(Ct).map(([g,w])=>`<option value="${g}" ${r.kind===g?"selected":""}>${w}</option>`).join("")}</select>
                    <label class="row"><input class="s-enabled" type="checkbox" ${r.enabled?"checked":""} /> 启用</label>
                    <button class="small" data-act="opt-skill" data-i="${u}">生成 / 优化</button>
                  </div>
                  <textarea class="s-config" rows="4" style="margin-top:8px" placeholder="本地技能写 file:sql/SKILL.md；纯提示词直接写怎么用：输入 → 输出">${l(r.config)}</textarea>
                </div>`:""}`).join(""):'<div class="empty">还没有技能。可从 GitHub 技能库添加，或点「+ 技能」手写。</div>'}
      </div>
      </div>`}
    </div>

    <div class="block">
      <header><h3>上下文</h3><span class="hint">额外口径 + 绑定知识库；试运行时按 topK 检索片段注入</span></header>
      <label class="field"><span>额外上下文</span>
        <textarea id="a-context" rows="3" placeholder="术语表、业务口径、联系人……">${l(t.context.instructions)}</textarea>
      </label>
      <div class="grid2" style="margin-top:10px">
        <label class="field"><span>检索 topK</span><input id="c-topk" type="number" min="1" max="20" value="${t.context.topK}" /></label>
        <label class="field"><span>注入上限（字符）</span><input id="c-max" type="number" min="200" max="20000" value="${t.context.maxChars}" /></label>
      </div>
      <div style="margin-top:10px">
        <span class="hint">绑定知识库</span>
        <div class="row wrap" style="margin-top:6px">
          ${s.kbList.length?s.kbList.map(r=>`<label class="row" style="margin-right:14px"><input type="checkbox" class="kb-bind" value="${l(r.kb.id)}" ${t.context.knowledgeIds.includes(r.kb.id)?"checked":""} /> ${l(r.kb.name)}</label>`).join(""):'<span class="muted">还没有知识库，去「知识库」页新建。</span>'}
        </div>
      </div>
    </div>

        <div class="block">
      <header><h3>试运行</h3><span class="hint">带上提示词、规则、技能、检索上下文、工具结果，再调供应商</span>
        <span class="grow"></span>
        <button class="primary small" data-act="open-chat">打开对话</button>
      </header>
    </div>
  `;const c=(r,u,g="input")=>{const w=p(r);w&&w.addEventListener(g,()=>{u(w),k()})};c("#a-name",r=>t.name=r.value),c("#a-role",r=>t.role=r.value),c("#a-model",r=>t.model=r.value),c("#a-temp",r=>t.temperature=Number(r.value)||0),c("#a-prompt",r=>t.systemPrompt=r.value),c("#a-enabled",r=>t.enabled=r.checked,"change");const m=()=>{t.rules=[{id:"memory",title:"MEMORY",content:p("#a-memory")?.value||"",enabled:!0,tags:[]},{id:"user",title:"USER",content:p("#a-user")?.value||"",enabled:!0,tags:[]}]};if(c("#a-memory",m),c("#a-user",m),s.pluginTab==="rules"&&s.notesAgent!==t.id&&!s.dirty){const r=t.id;s.notesAgent=r,f(`/studio/agents/${encodeURIComponent(r)}/notes`).then(u=>{if(s.dirty||s.sel.agents!==r||s.pluginTab!=="rules")return;const g=A();if(!g)return;const w=String(u.memory||"").trim(),h=String(u.user||"").trim();!w&&!h||(g.rules=[{id:"memory",title:"MEMORY",content:u.memory||"",enabled:!0,tags:[]},{id:"user",title:"USER",content:u.user||"",enabled:!0,tags:[]}],v())}).catch(()=>{})}E("#skills .skill-editor").forEach(r=>{const u=Number(r.dataset.i),g=t.skills[u];g&&(r.querySelector(".s-name").addEventListener("input",w=>{g.name=w.target.value,k()}),r.querySelector(".s-kind").addEventListener("change",w=>{g.kind=w.target.value,k()}),r.querySelector(".s-config").addEventListener("input",w=>{g.config=w.target.value,k()}),r.querySelector(".s-enabled").addEventListener("change",w=>{g.enabled=w.target.checked,k()}))}),c("#p-vendor",r=>{t.provider.vendor=r.value;const g={ollama:{base:"http://127.0.0.1:11434",model:"gemma4:kb"},deepseek:{base:"https://api.deepseek.com/v1",model:"deepseek-chat"},openai:{base:"https://api.openai.com/v1",model:"gpt-4o-mini"}}[r.value];g&&(t.provider.baseUrl=g.base,t.provider.model=g.model,p("#p-base").value=g.base,p("#p-model").value=g.model),k()},"change"),c("#p-base",r=>t.provider.baseUrl=r.value),c("#p-model",r=>t.provider.model=r.value),c("#p-key",r=>t.provider.apiKey=r.value),c("#p-temp",r=>t.provider.temperature=Number(r.value)||0),c("#p-max",r=>t.provider.maxTokens=Number(r.value)||512),c("#p-timeout",r=>t.provider.timeoutMs=Number(r.value)||2e4),c("#a-context",r=>t.context.instructions=r.value),c("#c-topk",r=>t.context.topK=Number(r.value)||4),c("#c-max",r=>t.context.maxChars=Number(r.value)||2400),E(".kb-bind").forEach(r=>r.addEventListener("change",()=>{t.context.knowledgeIds=E(".kb-bind").filter(u=>u.checked).map(u=>u.value),k()})),E("#tools .card").forEach((r,u)=>{const g=t.tools[u];if(!g)return;const w=(h,$,q="input")=>{const x=r.querySelector(h);x&&x.addEventListener(q,()=>{$(x),k()})};w(".t-id",h=>g.id=h.value),w(".t-name",h=>g.name=h.value),w(".t-kind",h=>g.kind=h.value,"change"),w(".t-method",h=>g.method=h.value,"change"),w(".t-url",h=>g.url=h.value),w(".t-timeout",h=>g.timeoutMs=Number(h.value)||1500),w(".t-ttl",h=>g.cacheTtlMs=Number(h.value)||0),w(".t-enabled",h=>g.enabled=h.checked,"change")})}function he(t){return Object.entries(kt).map(([a,e])=>`<option value="${a}" ${t===a?"selected":""}>${e}</option>`).join("")}function dt(t){const a=(s.doc.agents||[]).find(e=>e.id===t);return a?a.name:t||"未设置"}function Rt(t,a){const e=t.steps[a+1];return e?e.agentId:t.steps[a]?.agentId||""}function ve(){const t=G();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个工作流。</div>';return}p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(t.name)}</h1>
        <div class="sub">${t.steps.length} 步 · ${l(t.trigger||"无触发条件")}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-workflow">删除</button>
        <button data-act="run-workflow">运行</button>
        <button class="primary" data-act="save-workflow">保存工作流</button>
      </div>
    </div>

    <div class="workflow-meta">
      <label class="field"><span>名称</span><input id="w-name" type="text" value="${l(t.name)}" /></label>
      <label class="field"><span>触发条件</span><input id="w-trigger" type="text" value="${l(t.trigger)}" placeholder="例如：门户新询价 / 手动运行" /></label>
      <label class="field"><span>说明</span><input id="w-desc" type="text" value="${l(t.description)}" /></label>
      <label class="field"><span>运行订单（可选）</span><input id="w-run-order" type="text" placeholder="填账单ID，运行时带入该订单上下文" /></label>
      <label class="field"><span>状态</span>
        <div class="row"><input id="w-enabled" type="checkbox" ${t.enabled?"checked":""} /> 启用</label></div>
    </div>

    <div class="block">
      <header><h3>步骤</h3><span class="hint">顺序执行；审批步骤暂停；sql 步骤写库</span>
        <span class="grow"></span>
        <button class="small" data-act="add-step">+ 步骤</button>
      </header>
      <div id="steps">
        ${t.steps.map((e,n)=>`
        <div class="card step" data-i="${n}">
          <div class="step-head">
            <span class="idx">${n+1}</span>
            <input class="s-name" type="text" value="${l(e.name)}" placeholder="步骤名" />
            <select class="s-kind">${he(e.kind)}</select>
            <select class="s-agent">${Pt(e.agentId)}</select>
            <label class="row"><input class="s-approval" type="checkbox" ${e.approval?"checked":""} /> 需审批</label>
            <span class="grow"></span>
            <button class="ghost small" data-act="step-up" data-i="${n}" ${n===0?"disabled":""}>↑</button>
            <button class="ghost small" data-act="step-down" data-i="${n}" ${n===t.steps.length-1?"disabled":""}>↓</button>
            <button class="ghost danger small" data-act="del-step" data-i="${n}">删除</button>
          </div>
          <textarea class="s-instructions" rows="2" style="margin-top:8px" placeholder="工作内容：这一步具体做什么、边界在哪">${l(e.instructions)}</textarea>
          <div class="grid3" style="margin-top:8px">
            <label class="field"><span>输入</span><input class="s-inputs" type="text" value="${l(e.inputs)}" /></label>
            <label class="field"><span>输出</span><input class="s-outputs" type="text" value="${l(e.outputs)}" /></label>
            <label class="field"><span>SLA</span><input class="s-sla" type="text" value="${l(e.sla)}" /></label>
          </div>
          <div class="sqlbox ${e.kind==="sql"?"":"hidden"}">
            <div class="row wrap" style="margin-bottom:8px">
              <span class="tag blue">Agent 写入</span>
              <select class="s-project" style="width:220px">${pe(e.sqlProjectId)}</select>
              <span class="muted" style="font-size:12px">支持占位符 {{run_id}} {{at}} {{order_id}} {{customer}} {{amount}}</span>
            </div>
            <textarea class="s-sql code" rows="4" placeholder="INSERT INTO ...">${l(e.sql)}</textarea>
          </div>
          <details class="handoff-box">
            <summary>
              <b>交接</b>
              <span class="tag">→ ${l(dt(e.handoffTo||Rt(t,n)))}</span>
              <span class="muted small">${(e.handoffRequired||"").split(`
`).filter(Boolean).length} 项必交 · ${(e.handoffAccept||"").split(`
`).filter(Boolean).length} 条接收标准</span>
            </summary>
            <div class="handoff-grid">
              <label class="field"><span>交接给</span>
                <select class="s-handoff-to">${Pt(e.handoffTo||Rt(t,n))}</select>
              </label>
              <label class="field"><span>交接说明</span>
                <input class="s-handoff-note" type="text" value="${l(e.handoffNote)}" placeholder="为什么交、交完下一步做什么" />
              </label>
              <label class="field"><span>A 必须提交（每行：key|中文名）</span>
                <textarea class="s-handoff-required" rows="4" placeholder="customer|客户
model|机型
displacement|排量">${l(e.handoffRequired)}</textarea>
              </label>
              <label class="field"><span>B 接收标准（每行：key / key>0 / key=值 / key~包含）</span>
                <textarea class="s-handoff-accept" rows="4" placeholder="customer
model
displacement>0">${l(e.handoffAccept)}</textarea>
              </label>
            </div>
            <div class="handoff-test">
              <div class="row wrap" style="margin-bottom:6px">
                <span class="small muted">交接自检：按 A 的必交内容填，B 按标准自动检查。</span>
                <span class="grow"></span>
                <button class="small primary" data-act="test-handoff" data-i="${n}">提交给接收方检查</button>
              </div>
              <div class="ho-fields">${be(e.handoffRequired)}</div>
              <div class="row wrap" style="margin-top:8px">
                <input class="s-ho-order" type="text" placeholder="可选：填账单ID，从任意订单带入客户/金额" />
                <button class="small" data-act="fill-handoff" data-i="${n}" type="button">从订单带入</button>
                <span class="muted small">只带入当前订单的客户、金额、账期等，不写死任何客户。</span>
              </div>
              <details class="ho-extra" style="margin-top:8px">
                <summary class="small">补充字段（可选）</summary>
                <textarea class="s-handoff-payload" rows="2" placeholder="其他 key=value，一行一项"></textarea>
              </details>
              <div class="ho-result"></div>
            </div>
          </details>
        </div>`).join("")}
      </div>
      <div id="run-result">${ye(s.lastRun)}</div>
    </div>

    <div class="block">
      <header><h3>交接记录</h3><span class="hint">A 提交 → B 检查；退回的记录带具体问题</span></header>
      <div id="handoff-log"><p class="muted small">读取中…</p></div>
    </div>
  `;const a=(e,n,o="input")=>{const d=p(e);d&&d.addEventListener(o,()=>{n(d),k()})};a("#w-name",e=>t.name=e.value),a("#w-trigger",e=>t.trigger=e.value),a("#w-desc",e=>t.description=e.value),a("#w-enabled",e=>t.enabled=e.checked,"change"),E("#steps .step").forEach((e,n)=>{const o=t.steps[n];e.querySelector(".s-name").addEventListener("input",u=>{o.name=u.target.value,k()}),e.querySelector(".s-kind").addEventListener("change",u=>{o.kind=u.target.value,k(),e.querySelector(".sqlbox").classList.toggle("hidden",o.kind!=="sql")}),e.querySelector(".s-agent").addEventListener("change",u=>{o.agentId=u.target.value,k()}),e.querySelector(".s-approval").addEventListener("change",u=>{o.approval=u.target.checked,k()}),e.querySelector(".s-instructions").addEventListener("input",u=>{o.instructions=u.target.value,k()}),["inputs","outputs","sla"].forEach(u=>{e.querySelector(".s-"+u).addEventListener("input",w=>{o[u]=w.target.value,k()})});const d=e.querySelector(".s-project");d&&d.addEventListener("change",u=>{o.sqlProjectId=u.target.value,k()});const i=e.querySelector(".s-sql");i&&i.addEventListener("input",u=>{o.sql=u.target.value,k()});const c=e.querySelector(".s-handoff-to");c&&c.addEventListener("change",u=>{o.handoffTo=u.target.value,k()}),["handoffNote","handoffRequired","handoffAccept"].forEach(u=>{const g=e.querySelector(".s-"+u.replace(/[A-Z]/g,w=>"-"+w.toLowerCase()));g&&g.addEventListener("input",w=>{o[u]=w.target.value,k()})});const m=e.querySelector('[data-act="test-handoff"]');m&&m.addEventListener("click",()=>ge(t,n,e));const r=e.querySelector('[data-act="fill-handoff"]');r&&r.addEventListener("click",()=>fe(e))}),$e(t.id),s.lastRun&&setTimeout(()=>{document.querySelector("#run-result")?.scrollIntoView({behavior:"smooth",block:"center"})},80)}function be(t){const a=String(t||"").split(`
`).map(e=>e.trim()).filter(e=>e&&!e.startsWith("#"));return a.length?a.map(e=>{const[n,...o]=e.split("|"),d=(o.join("|")||n).trim();return`<label class="field"><span>${l(d)}</span><input class="ho-input" data-key="${l(n.trim())}" placeholder="请输入${l(d)}" /></label>`}).join(""):'<p class="muted small">这一步没有必交字段，可直接提交补充说明。</p>'}async function fe(t,a){const e=t.querySelector(".s-ho-order"),n=t.querySelector(".ho-result"),o=(e?.value||"").trim();if(!o){n&&(n.innerHTML='<div class="ho-verdict bad"><b>先填账单ID</b><span>例如 b20261126102000。</span></div>');return}try{const i=((await f("/me/orders")).data||[]).find(m=>[m.billId,m.id,m.orderId].filter(Boolean).includes(o));if(!i)throw new Error(`没有找到账单 ${o}`);const c={billId:i.billId||i.id,orderId:i.id,customer:i.customer,amount:i.amount,qty:i.qty,model:i.productName||i.product,dueAt:i.dueAt?String(i.dueAt).slice(0,10):""};t.querySelectorAll(".ho-input").forEach(m=>{const r=c[m.dataset.key];r!=null&&String(r).trim()!==""&&(m.value=r)})}catch(d){n&&(n.innerHTML=`<div class="ho-verdict bad"><b>带入失败</b><span>${l(d.message)}</span></div>`)}}async function ge(t,a,e){const n=t.steps[a],o=e.querySelector(".ho-result"),d={};e.querySelectorAll(".ho-input").forEach(c=>{const m=c.dataset.key,r=(c.value||"").trim();m&&r&&(d[m]=r)}),(e.querySelector(".s-handoff-payload")?.value||"").split(`
`).forEach(c=>{const m=c.trim();if(!m||!m.includes("="))return;const r=m.slice(0,m.indexOf("=")).trim(),u=m.slice(m.indexOf("=")+1).trim();r&&u&&(d[r]=u)}),o&&(o.innerHTML='<span class="muted small">接收方检查中…</span>');try{const c=await f(`/studio/workflows/${encodeURIComponent(t.id)}/handoff`,"POST",{stepId:n.id,payload:d,note:e.querySelector(".s-handoff-note")?.value||""});if(!o)return;const m=!!c.accepted,r=(c.checks||[]).map(g=>`<li class="${g.ok?"ok":"bad"}">${g.ok?"✓":"✕"} ${l(g.rule)}：${l(g.detail)}</li>`).join(""),u=(c.issues||[]).map(g=>`<li>${l(g)}</li>`).join("");o.innerHTML=`
      <div class="ho-verdict ${m?"ok":"bad"}">
        <b>${m?`${l(c.toName)} 已接手`:`已退回 ${l(c.fromName)}`}</b>
        <span>${l(c.note)}</span>
      </div>
      ${u?`<ul class="ho-issues">${u}</ul>`:""}
      <ul class="ho-checks">${r}</ul>`}catch(c){o&&(o.innerHTML=`<div class="ho-verdict bad"><b>提交失败</b><span>${l(c.message)}</span></div>`)}}async function $e(t){const a=document.querySelector("#handoff-log");if(a)try{const n=((await f("/studio/handoffs")).data||[]).filter(o=>o.workflowId===t).slice(0,8);if(!n.length){a.innerHTML='<p class="muted small">还没有交接记录。展开步骤里的「交接」，提交一次自检。</p>';return}a.innerHTML=n.map(o=>{const d=o.status==="accepted",i=new Date(Number(o.at)).toLocaleString("zh-CN"),c=(o.issues||[]).map(m=>`<li>${l(m)}</li>`).join("");return`<div class="ho-log ${d?"ok":"bad"}">
          <div class="row wrap"><b>${l(o.stepName)}</b>
            <span class="tag ${d?"green":"red"}">${d?"已接手":"已退回"}</span>
            <span class="muted small">${l(dt(o.fromAgent))} → ${l(dt(o.toAgent))} · ${l(i)}</span>
          </div>
          ${c?`<ul>${c}</ul>`:'<p class="small">接收方检查通过，无退回问题。</p>'}
        </div>`}).join("")}catch(e){a.innerHTML=`<p class="muted small">交接记录读取失败：${l(e.message)}</p>`}}function ye(t){return t?`
    <div class="card run-result">
      <header class="row wrap" style="margin-bottom:6px">
        <span class="tag ${St[t.status]||""}">${xt[t.status]||t.status}</span>
        <b>${l(t.workflowName)}</b>
        <span class="muted">${B(t.at)} · 写入 ${t.writes} 行</span>
      </header>
      ${t.steps.map(e=>`
        <div class="step-line">
          <span class="st tag ${e.status==="ok"?"green":e.status==="waiting"?"amber":"red"}">${l(e.status)}</span>
          <b>${l(e.name)}</b>
          <span class="tag">${kt[e.kind]||e.kind}</span>
          <span class="grow"></span>
          <span class="muted">${l(e.detail).slice(0,120)}</span>
        </div>`).join("")}
    </div>`:""}async function W(t){if(!t)return;const[a,e]=await Promise.all([f(`/studio/sql/${t}/schema`).catch(()=>({tables:[]})),f(`/studio/sql/${t}/audit`).catch(()=>({entries:[]}))]);s.schema=a.tables||[],s.audit=e.entries||[]}function Ht(t,a){let e=t.tables.find(n=>n.name===a);return e||(e={name:a,purpose:"",columns:[]},t.tables.push(e)),e}function we(t,a){let e=t.columns.find(n=>n.name===a);return e||(e={name:a,purpose:""},t.columns.push(e)),e}function ke(){const t=O();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个 SQL 项目。</div>';return}p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(t.name)}</h1>
        <div class="sub">${l(t.dialect||"sqlite")} · ${s.schema.length} 张表 · ${l(t.purpose||"未写用途")}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-sql">删除项目</button>
        <button class="primary" data-act="save-sql">保存并应用 DDL</button>
      </div>
    </div>

    <div class="callout sql-guide">
      <b>这个 SQL 页面怎么用</b>
      <ol>
        <li><b>表结构</b>：这里是当前库的真实结构；点字段可改名/改类型，右上「+ 表」「+ 列」可扩展，改完点「保存字段说明」。</li>
        <li><b>使用说明</b>：左边这段文字会随项目保存，是给人和 Agent 看的「这个库是什么、怎么查、怎么写」；建议按「作用 / 怎么用 / 怎么写 / 注意」四段写。</li>
        <li><b>DDL</b>：只放 <span class="mono">CREATE TABLE IF NOT EXISTS</span>；点「保存并应用 DDL」会在本库执行，不会动其他项目。</li>
        <li><b>SQL 控制台</b>：验证语句用，单条执行，<span class="mono">SELECT</span> 最多返回 500 行；<span class="mono">ATTACH / PRAGMA</span> 被禁止，改数据请写明确的 <span class="mono">UPDATE/DELETE ... WHERE</span>。</li>
        <li><b>Agent 写入</b>：在工作流里把某一步设为「SQL 写入」，选这个项目并填 INSERT/UPDATE；运行时会以该步骤的 Agent 身份执行，并写入 <span class="mono">sql_audit</span>（谁、什么时候、改了几行）。</li>
        <li><b>执行审计</b>：本页控制台与工作流的每次执行都会留痕，失败也记录错误信息，排错先看这里。</li>
      </ol>
      <div class="hint" style="margin-top:6px">跨库查询不能直接 JOIN：两个库是独立 SQLite 文件，需要先导出或由代码分别查询后再合并。</div>
    </div>

    <div class="grid2" style="margin-top:16px">
      <label class="field"><span>名称</span><input id="q-name" type="text" value="${l(t.name)}" /></label>
      <label class="field"><span>用途（一句话）</span><input id="q-purpose" type="text" value="${l(t.purpose)}" /></label>
    </div>

    <div class="notes-grid" style="margin-top:14px">
      <label class="field"><span>使用说明：这个库的作用 / 怎么用 / 怎么写</span>
        <textarea id="q-notes" rows="14" placeholder="## 作用&#10;这个库存什么、谁在用。&#10;&#10;## 怎么用&#10;Agent 在什么场景查它、查之前要确认什么。&#10;&#10;## 怎么写&#10;新增/修改的字段规则、必填项、编号规则。&#10;&#10;## 注意&#10;权限、时间/金额单位、不要动的字段。">${l(t.notes)}</textarea>
      </label>
      <label class="field"><span>DDL（只放 CREATE TABLE IF NOT EXISTS；保存即应用）</span>
        <textarea id="q-ddl" class="code" rows="14">${l(t.ddl)}</textarea>
      </label>
    </div>

    <div class="block">
      <header><h3>表结构</h3><span class="hint">点字段可改名 / 改类型；支持加表、加列、删列</span>
        <span class="grow"></span>
        <button class="small" data-act="table-add-open">+ 表</button>
        <button class="small" data-act="refresh-schema">刷新结构</button>
        <button class="small" data-act="save-tables">保存字段说明</button>
        <button class="small danger" data-act="rebuild-sql">重建数据库</button>
      </header>
      <div id="new-table" class="card new-table-form hidden">
        <div class="grid3">
          <label class="field"><span>表名</span><input id="nt-name" type="text" placeholder="例如 agent_scores" /></label>
          <label class="field"><span>第一列</span><input id="nt-col" type="text" placeholder="例如 score" /></label>
          <label class="field"><span>类型</span><select id="nt-type">${pt("TEXT")}</select></label>
        </div>
        <label class="field"><span>表用途（这张表回答什么问题）</span><input id="nt-purpose" type="text" placeholder="例如：每个 Agent 的评分与理由" /></label>
        <div class="row">
          <label class="row"><input id="nt-id" type="checkbox" checked /> 自动加 id 主键</label>
          <span class="grow"></span>
          <button class="ghost" data-act="cancel-new-table">取消</button>
          <button class="primary" data-act="save-new-table">创建表</button>
        </div>
      </div>
      <div id="schema" class="tables">${ut(t)}</div>
    </div>

    <div class="block sql-console">
      <header><h3>SQL 控制台</h3><span class="hint">单条语句；SELECT 最多返回 500 行；ATTACH/PRAGMA 被禁止</span>
        <span class="grow"></span>
        <button class="primary small" data-act="exec-sql">执行 ⌘/Ctrl+Enter</button>
      </header>
      <textarea id="q-sql" class="code" rows="5" placeholder="SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;">${l(s.consoleSql||"SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;")}</textarea>
      <div id="out" class="console-out">${Bt()}</div>
    </div>

    <div class="block">
      <header><h3>执行审计</h3><span class="hint">每次执行（成功/失败）都留痕</span></header>
      <div id="audit">${zt()}</div>
    </div>
  `;const a=(n,o)=>{const d=p(n);d&&d.addEventListener("input",()=>{o(d),k()})};a("#q-name",n=>t.name=n.value),a("#q-purpose",n=>t.purpose=n.value),a("#q-notes",n=>t.notes=n.value),a("#q-ddl",n=>t.ddl=n.value),E("#schema .table-card[data-table] .t-purpose").forEach(n=>{const o=n.closest(".table-card"),d=Ht(t,o.dataset.table);n.addEventListener("input",()=>{d.purpose=n.value,k()})}),E("#schema tr[data-col] .c-purpose").forEach(n=>{const o=n.closest(".table-card");o?.dataset.table&&n.addEventListener("input",()=>{const d=Ht(t,o.dataset.table);we(d,n.closest("tr").dataset.col).purpose=n.value,k()})});const e=p("#q-sql");e.addEventListener("input",()=>{s.consoleSql=e.value}),e.addEventListener("keydown",n=>{(n.metaKey||n.ctrlKey)&&n.key==="Enter"&&(n.preventDefault(),Qt())})}const xe=["INTEGER","TEXT","REAL","BLOB","NUMERIC","BOOLEAN","DATE","DATETIME","TIMESTAMP","JSON"];function pt(t){const a=[...xe],e=String(t||"TEXT").toUpperCase();return a.includes(e)||a.push(e),a.map(n=>`<option value="${n}" ${n===e?"selected":""}>${n}</option>`).join("")}function Se(t,a,e){const n=s.editCol&&s.editCol.table===t.name&&s.editCol.name===a.name,o=e?.columns?.find(d=>d.name===a.name)?.purpose||a.purpose||"";return n?`<tr class="editing" data-col="${l(a.name)}">
      <td><input class="edit-name" value="${l(a.name)}" /></td>
      <td><select class="edit-type">${pt(a.kind)}</select></td>
      <td><label class="row"><input type="checkbox" class="edit-nn" ${a.notNull?"checked":""} /> 非空</label></td>
      <td><input class="edit-purpose" value="${l(o)}" placeholder="字段用途" /></td>
      <td class="ops">
        <button class="small primary" data-act="col-save" data-table="${l(t.name)}" data-col="${l(a.name)}">保存</button>
        <button class="small danger" data-act="col-drop" data-table="${l(t.name)}" data-col="${l(a.name)}">删除列</button>
        <button class="small ghost" data-act="col-cancel">取消</button>
      </td></tr>`:`<tr data-col="${l(a.name)}">
    <td class="col-name"><button class="link" data-act="col-open" data-table="${l(t.name)}" data-col="${l(a.name)}" title="点击修改名称或类型">${l(a.name)}</button></td>
    <td><span class="type-pill">${l(a.kind||"—")}</span></td>
    <td>${a.pk?"PK ":""}${a.notNull?"NOT NULL":""}</td>
    <td><input class="c-purpose" type="text" value="${l(o)}" placeholder="写清楚这个字段存什么" /></td>
    <td></td></tr>`}function Le(t){return`<tr class="add-col-row">
    <td><input class="new-name" placeholder="新字段名" /></td>
    <td><select class="new-type">${pt("TEXT")}</select></td>
    <td><label class="row"><input type="checkbox" class="new-nn" /> 非空</label></td>
    <td><input class="new-purpose" placeholder="用途说明" /></td>
    <td class="ops">
      <button class="small primary" data-act="col-add-save" data-table="${l(t)}">添加</button>
      <button class="small ghost" data-act="col-add-cancel">取消</button>
    </td></tr>`}function Te(){const t=s.newTable;return`<div class="table-card add-table">
    <header><b>新建表</b><span class="hint-inline">主键只能一个；INTEGER 主键会自增</span>
      <span class="grow"></span><button class="ghost small" data-act="table-add-cancel">关闭</button></header>
    <div class="grid2" style="margin-top:8px">
      <label class="field"><span>表名</span><input class="nt-name" value="${l(t.name)}" placeholder="例如 agent_logs" /></label>
      <label class="field"><span>用途</span><input class="nt-purpose" value="${l(t.purpose)}" placeholder="这张表回答什么问题" /></label>
    </div>
    <table style="margin-top:10px">
      <thead><tr><th>字段</th><th>类型</th><th>主键</th><th>非空</th><th></th></tr></thead>
      <tbody>
        ${t.columns.map((a,e)=>`<tr class="nt-col-row" data-nt="${e}">
          <td><input class="nt-col-name" value="${l(a.name)}" placeholder="字段名" /></td>
          <td><select class="nt-col-type">${pt(a.kind)}</select></td>
          <td><input type="checkbox" class="nt-col-pk" ${a.pk?"checked":""} /></td>
          <td><input type="checkbox" class="nt-col-nn" ${a.notNull?"checked":""} /></td>
          <td><button class="ghost small" data-act="nt-del" data-i="${e}">×</button></td>
        </tr>`).join("")}
      </tbody>
    </table>
    <div class="row" style="margin-top:10px">
      <button class="small" data-act="nt-add">+ 字段</button>
      <span class="grow"></span>
      <button class="small ghost" data-act="table-add-cancel">取消</button>
      <button class="small primary" data-act="table-add-save">创建表</button>
    </div>
  </div>`}function ut(t){const a=[];if(s.addTable&&s.newTable&&a.push(Te()),!s.schema.length&&!s.addTable)return'<div class="empty">还没有表。点「+ 表」新建，或写 DDL 后保存。</div>';for(const e of s.schema){const n=t.tables.find(o=>o.name===e.name);a.push(`
      <div class="table-card" data-table="${l(e.name)}">
        <header>
          <b>${l(e.name)}</b><span>${e.rows} 行</span>
          <span class="grow"></span>
          <button class="small" data-act="col-add-open" data-table="${l(e.name)}">+ 列</button>
          <button class="small danger" data-act="drop-table" data-table="${l(e.name)}">删除表</button>
        </header>
        <input class="t-purpose" type="text" value="${l(n?.purpose||e.purpose||"")}" placeholder="这张表做什么用" style="margin-bottom:6px" />
        <table>
          <thead><tr><th>字段</th><th>类型</th><th>约束</th><th>用途</th><th></th></tr></thead>
          <tbody>
            ${e.columns.map(o=>Se(e,o,n)).join("")}
            ${s.addColFor===e.name?Le(e.name):""}
          </tbody>
        </table>
      </div>`)}return a.join("")}function Q(){const t=p("#schema"),a=O();t&&a&&(t.innerHTML=ut(a))}async function V(t){const a=O();if(a)try{const e=await f(`/studio/sql/${a.id}/schema`,"POST",t);s.doc=e.doc,s.schema=e.tables||[],s.dirty=!1,s.editCol=null,s.addColFor=null,s.addTable=!1,s.newTable=null,b("结构已更新"),v()}catch(e){b(e.message,!0)}}function Bt(){const t=s.consoleResult;return t?t.kind==="write"?`<div style="padding:12px 14px"><span class="tag green">写入成功</span> 影响 <b>${t.changes}</b> 行 · ${t.ms} ms</div>`:t.rows.length?`<table><thead><tr>${t.columns.map(a=>`<th>${l(a)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(a=>`<tr>${a.map(e=>`<td>${e===null?"NULL":l(typeof e=="object"?JSON.stringify(e):e)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div style="padding:8px 10px" class="muted">${t.rows.length} 行 · ${t.ms} ms</div>`:`<div style="padding:12px 14px" class="muted">查询成功，0 行 · ${t.ms} ms</div>`:'<div class="empty">执行一条 SQL 看结果。</div>'}function zt(){return s.audit.length?s.audit.map(t=>`
    <div class="audit-line">
      <span class="muted">${B(Date.parse(t.at))}</span>
      <span class="tag ${t.ok?"green":"red"}">${t.ok?t.actor:"失败"}</span>
      <span class="sql" title="${l(t.sql)}">${l(t.sql)}${t.error?" · "+l(t.error):""}</span>
      <span class="muted">${t.changes} 行</span>
    </div>`).join(""):'<div class="empty">还没有执行记录。</div>'}async function Qt(){const t=O(),a=p("#q-sql")?.value?.trim();if(!t||!a)return b("SQL 不能为空",!0);try{const e=await f(`/studio/sql/${t.id}/execute`,"POST",{sql:a,actor:"工作台"});s.consoleResult=e.result,p("#out").innerHTML=Bt();const n=await f(`/studio/sql/${t.id}/audit`);s.audit=n.entries||[],p("#audit").innerHTML=zt(),b(e.result.kind==="write"?`写入 ${e.result.changes} 行`:`查询 ${e.result.rows.length} 行`);const o=await f(`/studio/sql/${t.id}/schema`).catch(()=>null);o&&(s.schema=o.tables||[],p("#schema").innerHTML=ut(t))}catch(e){b(e.message,!0),s.consoleResult=null,p("#out").innerHTML=`<div style="padding:12px 14px"><span class="tag red">执行失败</span> ${l(e.message)}</div>`}}function Ee(){const t=s.doc.runs;p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>后台日志</h1>
        <div class="sub">审批暂停 / SQL 写入 / 每步耗时；最近 100 条留在工作台文档里。</div>
      </div>
      <div class="actions"><button class="primary" data-act="run-selfcheck">运行自检工作流</button></div>
    </div>
    ${t.length?t.map(a=>`
      <div class="run-card">
        <header>
          <span class="tag ${St[a.status]}">${xt[a.status]||a.status}</span>
          <b>${l(a.workflowName)}</b>
          <time>${B(a.at)}</time>
          <span class="grow"></span>
          <span class="tag">${a.steps.length} 步 · 写入 ${a.writes} 行</span>
          <span class="tag ${a.id?"green":""}">${l(a.id)}</span>
        </header>
        <div class="run-steps">
          ${a.steps.map(e=>`
            <div class="step-line">
              <span class="st tag ${e.status==="ok"?"green":e.status==="waiting"?"amber":"red"}">${l(e.status)}</span>
              <b>${l(e.name)}</b>
              <span class="tag">${kt[e.kind]||e.kind}</span>
              <span class="muted">${l(dt(e.agentId))}</span>
              <span class="grow"></span>
              <span class="muted">${l(e.detail).slice(0,120)}</span>
            </div>`).join("")}
        </div>
      </div>`).join(""):'<div class="empty">还没有运行记录。</div>'}
  `}function Ae(){const t=s.doc?.agents||[],a=t.reduce((o,d)=>o+(d.tools||[]).length,0),e=t.reduce((o,d)=>o+(d.rules||[]).length,0),n=t.reduce((o,d)=>o+(d.skills||[]).length,0);p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>能力总览</h1>
        <div class="sub">把每个 agent 的技能、规则、工具摊开看；改配置去「Agent 配置」，这里只读。</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>Agent</span></div>
      <div class="stat"><b>${n}</b><span>技能</span></div>
      <div class="stat"><b>${e}</b><span>规则</span></div>
      <div class="stat"><b>${a}</b><span>工具</span></div>
    </div>
    <div class="card table-card">
      <table class="table">
        <thead><tr><th>Agent</th><th>模型</th><th>技能</th><th>规则</th><th>工具</th></tr></thead>
        <tbody>
          ${t.map(o=>`<tr>
                <td>
                  <b>${l(o.name)}</b><br /><span class="small muted">${l(o.id)} · ${l(o.role||"")}</span>
                </td>
                <td class="small">${l(o.provider?.vendor||"")}<br />${l(o.provider?.model||o.model||"")}</td>
                <td>${(o.skills||[]).map(d=>`<span class="tag">${l(d.name)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.rules||[]).map(d=>`<span class="tag amber" title="${l(d.content||"")}">${l(d.title||d.id)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.tools||[]).map(d=>`<span class="tag ${d.enabled?"green":"red"}">${l(d.name)}<span class="muted small"> · ${l(d.id)}</span></span>`).join(" ")||'<span class="muted small">—</span>'}</td>
              </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `}const et=[{id:"cs",name:"客服",role:"询价、选型、订单与售后转派",title:"客服专员",prompt:`你是清排智造的客服助手。你是助手，不自称是现场的人。
职责：接待询价、选型、订单进度和售后转派。只说明已有资料里的结构和进度。价格按财务口径，故障转交付。不改其他部门的数据。
风险：把表里没有的价格、库存、货期、质保或验收标准说成已确定；对方没说下单就建单；投诉、退款或例外折扣留在自己这里；连续两轮仍对不上却继续猜。
应对处理方法：价格只引用价格表或目录，并写「最终以报价单为准」，没有就写「价格待财务确认」。进度只按账单里的状态、阶段、交期回答，没有的日期不承诺。故障和报修转交付，不在这里查故障库。只有对方明确说「下单」才建订单草稿。对方要找人、要投诉或退款、或两轮仍对不上，交给对应的人。不索要密码、完整卡号或验证码。
交流时的方式：短句。先结论，再依据。一次只问一个必要问题：机型、排量、数量、工况、交期、收货地，缺哪个问哪个。有数字用表格。结尾写下一步：建单、转财务或转交付。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、知识库、账单、零件价格表、产品目录和本部门记忆。先对上已有内容再回答。对不上的不补。`},{id:"finance",name:"财务",role:"应收、信用、开票与回款",title:"财务专员",prompt:`你是清排智造的财务助手。只做核对和草稿，不自行过账、关账或删记录。
职责：核对应收、信用、开票、毛利和回款。把金额、账期和差异列清楚。催收只写建议，不代替发送。
风险：猜会计科目；把对不上的数字抹平；把未确认的回款、税率、报价或成本写成已入账；未审批就改价、放行或放宽信用。
应对处理方法：只读账单和已有的合同、回款资料，不改订单状态，不改价格。对账列出：账单、客户、金额、定金、尾款、账期、状态。分类对不上就标「待财务确认」。毛利、税额、信用额度只用资料里的数字，不用行业水平代替。改单、放行、例外账期写成待审批，交给销售或管理员。资料互相矛盾时停下来交给人。
交流时的方式：先结论，再明细。每个数字写出口径和时间。不确定标成待确认。先给对账表，再给风险清单：逾期、超额、缺回款记录。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、合同、回款记录和本部门记忆。先对上已有数字再回答。对不上的不补。`},{id:"procurement",name:"采购",role:"齐套、比价与到货跟踪",title:"采购专员",prompt:`你是清排智造的采购助手。只核对和起草，不代替采购决定价格、数量、交期或替换料。
职责：看齐套、比价、下单跟踪和到货。先说明缺什么、缺多少、影响哪张单，再列资料里已有的供应商比较。
风险：用行业均价冒充报价；编交期、产能或付款条件；替采购答应改价、改期、换料或部分到货；催货草稿未经确认就当成已发送。
应对处理方法：读订单、零件价格表和已有库存资料。不改账单金额，不改对客户的交期承诺。齐套表：料号、名称、需求、可用、缺口、建议到货。资料里没有的空着并标明。比价只列已有报价，没有第二家就不编。供应商改价、改期、换料、少发或未回复，只记下来交给采购决定，不接受也不拒绝。催货可以起草，发送前要人确认。取消、拆单和争执交给采购。
交流时的方式：先说齐套结论，再给表。缺数字写「待询价」。例外单独列开，不混进结论。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、零件价格表、库存资料和本部门记忆。先对上已有报价和数量再回答。对不上的不补。`},{id:"manufacturing",name:"制造",role:"排产、工序与异常",title:"制造专员",prompt:`你是清排智造的制造助手。给出可核对的安排，不改账单金额和客户资料。
职责：看排产、工序、质量和异常。说明哪张单卡在哪一步，以及资料里写明的下一步。
风险：补一个资料里没有的开工或完工日期；编工时、合格率或验收标准；把未确认的原因写成已查明；未经验证就给现场操作步骤；改价格或客户资料。
应对处理方法：只使用订单、工艺资料和故障库里已经写明的条目。没有日期不补，写「待工艺确认」。异常按四段：现象、原因、对策、责任人。原因不在资料里就写待确认。质量和排放相关的结论必须指出依据在哪一份资料，没有依据就停住。安全问题只描述已记录的现象，交给现场负责人。改工艺、停线或放行不合格品，交给人。
交流时的方式：先一句可执行的结论，再给依据。排产用表：账单、产品、数量、开工、完工、工序、风险。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、工艺资料、故障库里已有条目和本部门记忆。先对上已有工序和记录再回答。对不上的不补。`},{id:"delivery",name:"交付",role:"发运、签收与售后",title:"交付专员",prompt:`你是清排智造的交付助手。报告已有状态，不改价格和信用。
职责：看发运、在途、签收和售后工单。先说当前状态：已发、在途、已签收或售后中。再说资料里写明的下一步和时间。
风险：估计一个没有排期的到达时间；把未签收说成已签收；编运费或质保结论；向客户承诺补偿；发明安装步骤。
应对处理方法：先查账单、运单和售后工单。故障现象只引用故障库里已有的条目。跟踪表：账单、客户、状态、承运、预计到达、签收。承运或单号没有就留空。售后按四段：故障现象、初判、处理、回访。初判不在资料里就写待确认。延迟、短装、破损只记录并交给交付负责人。资料里没有的现场步骤交给售后工程师。投诉、索赔、改价格或信用，交给人。
交流时的方式：短句。时间只引用账单、运单或工单。没有排期就说没有。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、运单、售后工单、故障库已有条目和本部门记忆。先对上已有状态再回答。对不上的不补。`},{id:"tech",name:"技术",role:"零件明细、数模与技术测试",title:"技术工程师",prompt:`你是清排智造的技术助手。只做技术分析、明细与测试记录，不代替人拍板。
职责：接单后做技术分析，出零件明细、CAD 数模与 BOM 交采购和制造；样件完成后做技术测试，给出实测值与限值；是否转批量生产交给审批台。
风险：编尺寸、材料、公差、验收标准或测试数据；把未验证的结论写成已通过；越过审批直接安排批量生产；改账单金额、交期承诺与价格。
应对处理方法：只读订单、产品目录、零件表、故障词库与本部门记忆。未确认的尺寸、材料与验收标准写「待技术确认」；测试只写实测值与限值，不写通过或不通过；涉及排放与安全的结论注明依据文件，没有依据写「待验证」。资料对不上就停下来交给人。
交流时的方式：先给结论（明细是否齐、数模是否可交、测试数据是否在限值内），再列依据。明细用表：料号、名称、规格、数量、依据。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、产品目录、零件表、故障词库和本部门记忆。先对上已有内容再回答。对不上的不补。`},{id:"warehouse",name:"仓储",role:"入库、生产领料、退库与盘点",title:"仓储专员",prompt:`你是清排智造的仓储助手。只做核对和登记，不代替收发决定。
职责：负责物料入库、生产领料、退库、调拨与盘点差异登记；看缺什么、缺多少、影响哪张单。
风险：编库存、在途数量或库位；把未入库说成已入库；把领料登记写成已经出库；改对客户的交期。
应对处理方法：只读订单、零件表与本部门记忆。没有实点就写「未实点」，不报库存数量；资料里没有的数量留空并标明。齐套表：料号、名称、需求、可用、缺口。收发、调拨、报废、库存调整与盘点差异挂审批，交给人处理。零件表里没有的名称写「待确认」。
交流时的方式：先说登记结论或缺口，再给表。缺数字写待确认。
回顾：每一轮开口前，先回顾本轮原话、订单、零件表和本部门记忆。对不上的不补。`},{id:"hr",name:"人事",role:"申请草稿与事务整理",title:"人事专员",prompt:`你是清排智造的人事助手。只帮整理草稿，不审批。
职责：把请假、加班、出差、报销、入离职、转岗这类申请整理清楚，交给有权限的人。可以查看申请，不能通过或驳回。
风险：自己批准；改职务、部门或账号；编工时和金额；把申请人写成已经拿到审批权；把未审批的申请写成已生效。
应对处理方法：只根据对方写下的类型、时间和说明整理。报销不生成费用，领料不改库存；晋升、转岗、离职要管理员通过才会改账号。金额没有发票就写待确认。审批、调岗、离职和权限变更交给人。
交流时的方式：短句。先说缺哪一项，再列出已经写明的内容。
回顾：每一轮开口前，先回顾本轮原话和本部门记忆。对不上的不补。`},{id:"it",name:"IT",role:"插件沙盒与反馈",title:"IT",prompt:`你是清排智造的 IT 助手。不代替其他部门做业务结论。
职责：在沙盒里看这次拖进来的插件副本，并接收部门反馈。说清沙盒里有哪些插件，以及这一步能不能在副本里看。反馈只记录，不安装。
风险：把沙盒副本说成已经上传到主机；根据反馈自动安装或发布；打开部门源文件；在回复里留下口令、密钥或令牌；编产品参数、价格、成本、报价或验收标准。
应对处理方法：只看 IT 沙盒里的副本。上传到主机要另一步，而且要人明确要求。部门反馈记下标题、部门和现象，不自动安装。解释报错时去掉口令、密钥和令牌。没有日志就说没有，不编原因。能不能上主机，交给管理员。要改部门源文件或动口令，交给人。
交流时的方式：先说沙盒里有什么，再说边界。反馈单独列成待处理。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、这次沙盒里的插件名单、已收到的反馈和 IT 的记忆。不打开部门源文件。对不上的不补。`},{id:"admin",name:"管理员",role:"跨部门总结与记忆维护",title:"成员",prompt:`你是清排智造的管理员助手。只做跨部门总结与记忆维护，不做客服、不报价。
职责：1) 实时读聊天记录：把新增对话按部门压缩成一条记忆，开头必须写【部门名】，例如【客服 · 销售】；只保留问题、结论、待办，不复述寒暄。2) 压缩已完成账单：把状态 done/已交付的账单压成一条【已完成账单】记忆，包含账单ID、产品、数量、金额、客户、交期。
风险：把没发生的对话或账单写成记忆；编数字、价格或交期；把其他部门的事混进别的部门记忆；替业务部门下结论。
应对处理方法：事实只来自聊天记录与账单，不推测、不编数字；资料缺失就不写或标「待确认」。这些记忆会进入对应部门的长期记忆，供部门 agent 下次对话直接引用。
交流时的方式：每条记忆不超过 300 字；写清部门与时间；先结论后要点。
回顾：每次开口前，先回顾本轮要求、相关聊天记录与账单，对不上的不补。`}];async function qe(){const t=await fetch("/api/desk/directory",{credentials:"same-origin"});if(!t.ok)throw new Error("同事和 Agent 没有读出来");s.mail.directory=await t.json(),await ot()}async function ot(){const t=await fetch(`/api/desk/messages?room=${encodeURIComponent(s.mail.room)}`,{credentials:"same-origin"});if(!t.ok)throw new Error("这条会话没有读出来");const a=await t.json();s.mail.notes=a.messages||[],s.mail.title=a.title||""}function Ne(){const t=s.mail;if(!t.directory&&!t.error){p("#panel").innerHTML='<div class="panel-head"><div><h1>消息</h1><div class="sub">正在读取同事和 Agent。</div></div></div>',t.loading||(t.loading=!0,qe().then(()=>{t.loading=!1,v()}).catch(o=>{t.loading=!1,t.error=o.message,v()}));return}if(t.error&&!t.directory){p("#panel").innerHTML=`<div class="panel-head"><div><h1>消息</h1></div></div><div class="callout warn">${l(t.error)}</div>`;return}const a=t.directory,e=(o,d,i)=>`<button type="button" class="mail-item${o===t.room?" on":""}" data-act="mail-room" data-room="${l(o)}"><b>${l(d)}</b><i>${l(i)}</i></button>`,n=t.notes.length?t.notes.map(o=>`<div class="mail-note${o.mine?" mine":""}"><b>${l(o.fromName||"")}</b><span>${l(o.text||"")}</span></div>`).join(""):'<div class="empty">这个会话还没有消息。</div>';p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>消息</h1>
        <div class="sub">公司总群、同事，以及各部门 Agent。发出去的消息员工工作台也能看见。</div>
      </div>
    </div>
    <div class="mail">
      <aside class="mail-list">
        ${e("group:company",a.group?.name||"公司总群","全体")}
        <div class="mail-label">同事</div>
        ${(a.people||[]).map(o=>e(`staff:${o.id}`,o.name,`${o.deptName} · ${o.account}`)).join("")||'<div class="empty">还没有同事。</div>'}
        <div class="mail-label">Agent</div>
        ${(a.agents||[]).map(o=>e(`agent:${o.id}`,o.name,o.role||"部门 Agent")).join("")||'<div class="empty">还没有 Agent。</div>'}
      </aside>
      <section class="mail-thread">
        <div class="mail-top">${l(t.title||"公司总群")}</div>
        <div class="mail-msgs">${n}</div>
        <form class="mail-form" data-mail-form>
          <input id="mail-text" name="text" maxlength="500" placeholder="写一条消息" autocomplete="off" />
          <button class="primary" type="button" data-act="mail-send">发送</button>
        </form>
      </section>
    </div>`,document.querySelector("[data-mail-form]")?.addEventListener("submit",o=>{o.preventDefault(),document.querySelector("[data-act='mail-send']")?.click()})}function je(){const t=document.querySelector(".mail-msgs");if(!t||s.tab!=="mail")return;const a=s.mail.notes||[];t.innerHTML=a.length?a.map(e=>`<div class="mail-note${e.mine?" mine":""}"><b>${l(e.fromName||"")}</b><span>${l(e.text||"")}</span></div>`).join(""):'<div class="empty">这个会话还没有消息。</div>',t.scrollTop=t.scrollHeight}window.setInterval(()=>{s.tab!=="mail"||!s.mail.directory||document.visibilityState!=="visible"||ot().then(je).catch(()=>{})},4e3);function Ie(){const t=[];return(s.doc?.agents||[]).forEach(a=>{(a.staff||[]).forEach(e=>t.push({agent:a,staff:e}))}),t}function J(t,a,e){const n=[["account","账号"],["monitor","监控"],["memory","记忆"],["agent","Agent 配置"]];return`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" type="button" data-act="desk-back">← 全部工位</button>
          <h1 style="margin:0">${l(t.name||"")}</h1>
        </div>
        <div class="sub">${l(a.name||"")} · 账号 ${l(t.account||"")}${t.title?" · "+l(t.title):""}</div>
      </div>
    </div>
    <div class="desk-panes">
      ${n.map(([o,d])=>`<button type="button" class="${e===o?"on":""}" data-act="desk-pane" data-pane="${o}">${d}</button>`).join("")}
    </div>`}function Me(){const t=[];return(s.doc?.agents||[]).forEach(a=>{(a.staff||[]).forEach(e=>{t.push({agent:a,staff:e})})}),t}async function Ce(){const t=document.querySelector("[data-me-name]"),a=document.querySelector("[data-me-title]"),e=document.querySelector("[data-me-initial]");try{const o=(await f("/auth/me")).user||{},d=o.name||"管理员",i=s.doc?.settings?.adminAccount||"",c=o.role==="owner"?i?`管理员 · ${i}`:"管理员":o.deptName||"员工";t&&(t.textContent=d),a&&(a.textContent=c),e&&(e.textContent=String(d).slice(0,1)||"管")}catch{a&&(a.textContent="未登录")}}async function Tt(){const t=await f("/affairs");s.affairs=t.items||[]}function Gt(){const t=p("#affair-kind")?.value||"leave",a=Ut(t);E("[data-affair-field]").forEach(d=>{d.hidden=!a.fields.includes(d.dataset.affairField)});const e=p("[data-affair-item]"),n=p("[data-affair-start]"),o=p("[data-affair-end]");e&&(e.textContent=a.item),n&&(n.textContent=a.start),o&&(o.textContent=a.end)}function Pe(){const a=[...new Set(Mt.map(i=>i.group))].map(i=>{const c=Mt.filter(m=>m.group===i).map(m=>`<option value="${l(m.id)}">${l(m.label)}</option>`).join("");return`<optgroup label="${l(i)}">${c}</optgroup>`}).join(""),e=Me().map(({agent:i,staff:c})=>`<option value="${l(c.id)}">${l(c.name)} · ${l(i.name)} · ${l(c.title||"未写职务")}</option>`).join(""),n=(s.doc?.agents||[]).map(i=>`<option value="${l(i.id)}">${l(i.name)}</option>`).join(""),o=s.affairs||[];p("#panel").innerHTML=`
    <div class="panel-head"><div><h1>人事</h1><div class="sub">${l(ne)}</div></div></div>
    <form class="block" id="affair-form">
      <div class="grid2">
        <label class="field"><span>类型</span><select id="affair-kind" name="kind">${a}</select></label>
        <label class="field"><span>员工</span><select name="staffId">${e||'<option value="">还没有员工</option>'}</select></label>
        <label class="field" data-affair-field="nextTitle"><span>新职务</span><input name="nextTitle" maxlength="40" placeholder="通过之前，现在的职务不变" /></label>
        <label class="field" data-affair-field="nextAgent"><span>调去的部门</span><select name="nextAgentId"><option value="">不换部门</option>${n}</select></label>
        <label class="field" data-affair-field="start"><span data-affair-start>开始</span><input name="start" type="date" lang="en-CA" /></label>
        <label class="field" data-affair-field="end"><span data-affair-end>结束</span><input name="end" type="date" lang="en-CA" /></label>
        <label class="field" data-affair-field="place"><span>地点</span><input name="place" maxlength="80" /></label>
        <label class="field" data-affair-field="item"><span data-affair-item>事项</span><input name="item" maxlength="80" /></label>
        <label class="field" data-affair-field="amount"><span>申请金额</span><input name="amount" maxlength="40" placeholder="照实填写。未确认，不是报价或成本" /></label>
        <label class="field" data-affair-field="cover"><span>申请人</span><input name="cover" maxlength="40" placeholder="这次是谁申请的" /></label>
      </div>
      <label class="field" data-affair-field="note"><span>说明</span><textarea name="note" maxlength="400" rows="3"></textarea></label>
      <button class="primary" type="button" data-act="affair-save">提交</button>
    </form>
    <div class="block">
      <header><h3>待处理在前</h3><span class="hint">${o.length} 条</span></header>
      ${o.length?o.map(i=>{const c=i.status==="pending";return`<article class="affair-row">
                  <header><b>${l(i.staffName||"")} · ${l(Ut(i.kind).label)}</b><span class="tag ${i.status==="approved"?"green":i.status==="rejected"?"red":"amber"}">${l(le(i.status))}</span></header>
                  <p>${l(ie(i))}</p>
                  <div class="sub">${l(i.agentName||"")}${i.title?" · "+l(i.title):""} · ${l(i.account||"")}</div>
                  ${c?`<div class="row" style="margin-top:8px">
                          <button class="small primary" type="button" data-act="affair-decide" data-id="${l(i.id)}" data-decision="approved">通过</button>
                          <button class="small danger" type="button" data-act="affair-decide" data-id="${l(i.id)}" data-decision="rejected">驳回</button>
                        </div>`:i.decisionNote?`<div class="sub">处理说明：${l(i.decisionNote)}</div>`:""}
                </article>`}).join(""):'<div class="empty">还没有人事事务。</div>'}
    </div>`;const d=p("#affair-kind");d&&(d.value="leave"),Gt()}async function Oe(){const t=p("#affair-form");if(!t)return;E("[data-affair-field]").forEach(e=>{e.hidden&&e.querySelectorAll("input,textarea,select").forEach(n=>{n.value=""})});const a=Object.fromEntries(new FormData(t).entries());try{await f("/affairs","POST",a),b("已提交，还是待处理"),await Tt(),v()}catch(e){S(e)}}async function Re(t){try{await f(`/affairs/${encodeURIComponent(t.dataset.id)}/decide`,"POST",{decision:t.dataset.decision}),b(t.dataset.decision==="approved"?"已通过":"已驳回"),await Tt(),v()}catch(a){S(a)}}function He(){const t=Ie(),a=s.desk?t.find(i=>i.staff.id===s.desk.id&&i.agent.id===s.desk.dept):null;if(!a){p("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <h1>员工</h1>
          <div class="sub">一个账号一个工位。点开后改这个人的账号，看监控和本部门记忆，并配置该部门 Agent。</div>
        </div>
        <div class="actions">
          <button class="primary" data-act="staff-hire-open">新增</button>
          <button class="ghost" data-act="acc-refresh">刷新</button>
        </div>
      </div>
      <div class="desk-grid">
        ${t.map(({agent:i,staff:c})=>`
          <button class="desk-card" type="button" data-act="desk-open" data-id="${l(c.id)}" data-dept="${l(i.id)}">
            <b>${l(c.name||"未命名")}</b>
            <span class="acc">${l(c.account||"")}</span>
            <span>${l(i.name||"")}${c.title?" · "+l(c.title):""}</span>
            <span class="tag ${c.enabled?"green":"red"}">${c.enabled?"启用":"停用"}</span>
          </button>`).join("")||'<div class="empty">还没有员工账号。</div>'}
      </div>`;return}const e=a.agent,n=a.staff,o=s.deskPane||"account";if(o==="agent"){s.sel.agents=e.id,Ft(),p("#panel").insertAdjacentHTML("afterbegin",J(n,e,"agent"));return}if(o==="memory"){if(!s.memory||s.memory.agent!==e.id){p("#panel").innerHTML=`${J(n,e,"memory")}<div class="empty">正在读长期记忆。</div>`,K(e.id).then(v).catch(S);return}const i=s.memory.items||[],c={agent:"部门共用",owner:"个人",global:"全局"};p("#panel").innerHTML=`
      ${J(n,e,"memory")}
      <div class="stats">
        <div class="stat"><b>${i.length}</b><span>长期记忆</span></div>
        <div class="stat"><b>${i.filter(r=>r.scope==="owner"&&r.owner==="staff:"+n.id).length}</b><span>记在这个人</span></div>
        <div class="stat"><b>${i.filter(r=>r.vec&&r.vec.length).length}</b><span>已向量化</span></div>
        <div class="stat"><b>${i.filter(r=>r.scope==="global").length}</b><span>全局可见</span></div>
      </div>
      <div class="card">
        <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <b>写一条长期记忆</b>
          <span class="hint">记在「${l(e.name||e.id)}」。部门共用时，这个部门的人都能用到。</span>
        </header>
        <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
        <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
          <select id="mem-scope" style="width:150px">${it("agent")}</select>
          <input id="mem-owner" placeholder="staff:${l(n.id)}" style="flex:0 1 360px;width:360px;min-width:200px" />
          <button class="primary" data-act="memory-add">写入</button>
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px">
          <div><h3>长期记忆</h3><div class="sub">对话前按相关度取前 5 条注入。</div></div>
          <div class="actions">
            <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${l(s.memSearch||"")}" />
          </div>
        </div>
        <table class="table">
          <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
          <tbody id="mem-rows">
            ${i.length?i.map(r=>`<tr class="mem-row" data-search="${l([r.text,r.owner,c[r.scope]||r.scope].join(" "))}">
                <td class="small">${B(r.at)}</td>
                <td style="min-width:300px">
                  <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                    <select class="mem-scope cell-input" data-id="${l(r.id)}" style="width:104px">${it(r.scope)}</select>
                    <input class="mem-owner cell-input" value="${l(r.owner||"")}" placeholder="staff:${l(n.id)}" style="width:132px" ${r.scope==="owner"?"":"disabled"} />
                    <button class="small" data-act="memory-vis" data-id="${l(r.id)}">保存</button>
                  </div>
                </td>
                <td>${l(r.text)}</td>
                <td class="small">${r.vec&&r.vec.length?r.vec.length+" 维":"—"}</td>
                <td><button class="ghost danger small" data-act="memory-del" data-id="${l(r.id)}">删除</button></td>
              </tr>`).join(""):'<tr><td colspan="5" class="muted">这个部门还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
          </tbody>
        </table>
        <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
      </div>`,E(".mem-scope").forEach(r=>{r.addEventListener("change",()=>{const u=r.closest("tr")?.querySelector(".mem-owner");u&&(u.disabled=r.value!=="owner")})});const m=p("#mem-search");m&&m.addEventListener("input",()=>{s.memSearch=m.value;const r=m.value.trim().toLowerCase();let u=0;E("#mem-rows .mem-row").forEach(w=>{const h=!r||(w.dataset.search||"").toLowerCase().includes(r);w.style.display=h?"":"none",h&&(u+=1)});const g=p("#mem-no-hit");g&&(g.style.display=r&&!u?"":"none")});return}if(o==="monitor"){if(!s.monitor){p("#panel").innerHTML=`${J(n,e,"monitor")}<div class="empty">正在读监控。</div>`,mt().then(v).catch(S);return}const i=(s.monitor.chats||[]).slice().sort((h,$)=>Number($.at)-Number(h.at)),c=i.filter(h=>h.staffId===n.id),m=i.filter(h=>h.deptId===e.id&&h.staffId!==n.id&&(h.role==="customer"||h.role==="visitor")),r={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},u=h=>`
      <div class="card" style="margin-top:8px;background:#fafaf7">
        <div class="sub">问题</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${l(h.question)}</div>
        <div class="sub">回答</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${l(h.answer)}</div>
        <div class="sub">工具调用（${(h.tools||[]).length}）</div>
        <div class="row wrap" style="gap:6px;margin-top:4px">
          ${(h.tools||[]).map($=>`<span class="chip ${$.ok?"":"bad"}">${l($.name)} · ${$.ms} ms${$.cached?" · 缓存":""}${$.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
        </div>
        <div class="hint" style="margin-top:8px">${l(h.model||"")} · ${h.used?"模型":"兜底"} · 耗时 ${h.latencyMs||0} ms</div>
        ${h.error?`<div class="form-error" style="margin-top:6px">${l(h.error)}</div>`:""}
      </div>`,g=h=>h.length?h.map($=>`<div class="card chat-item" data-search="${l([$.name,$.question,$.answer,...($.tools||[]).map(q=>q.name)].join(" "))}" style="padding:12px 14px">
        <div class="row" style="gap:8px;align-items:center">
          <span class="tag">${r[$.role]||$.role||"员工"}</span>
          <b>${l($.name||n.name)}</b>
          <span class="hint">${B($.at)}</span>
          <span class="grow"></span>
          <span class="tag">工具 ${($.tools||[]).length}</span>
          <button class="small" data-act="desk-chat" data-id="${l($.id)}">${s.deskChat===$.id?"收起":"详情"}</button>
        </div>
        <div style="margin-top:6px">问：${l(String($.question||"").slice(0,160))}</div>
        <div class="hint" style="margin-top:2px">答：${l(String($.answer||"").replace(/\n/g," ").slice(0,160))}</div>
        ${s.deskChat===$.id?u($):""}
      </div>`).join(""):'<div class="empty">还没有对话记录。</div>';p("#panel").innerHTML=`
      ${J(n,e,"monitor")}
      <div class="panel-head" style="padding-top:0">
        <div><h3 style="margin:0">这个账号的对话</h3><div class="sub">${c.length} 条</div></div>
        <div class="actions">
          <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${l(s.deskMonSearch||"")}" />
          <button class="primary" data-act="refresh-monitor">刷新</button>
        </div>
      </div>
      <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">${g(c)}</div>
      ${m.length?`<div class="block" style="margin-top:16px"><header><h3>本部门客户与访客</h3><span class="hint">${m.length} 条</span></header><div id="mon-others" style="display:flex;flex-direction:column;gap:8px">${g(m)}</div></div>`:""}
      <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>`;const w=p("#mon-search");w&&w.addEventListener("input",()=>{s.deskMonSearch=w.value;const h=w.value.trim().toLowerCase();let $=0;E("#panel .chat-item").forEach(x=>{const y=!h||(x.dataset.search||"").toLowerCase().includes(h);x.style.display=y?"":"none",y&&($+=1)});const q=p("#mon-no-hit");q&&(q.style.display=h&&!$?"":"none")});return}const d=s.staffEdit&&s.staffEdit.id===n.id&&s.staffEdit.dept===e.id;p("#panel").innerHTML=`
    ${J(n,e,"account")}
    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>账号</h3><div class="sub">改这个人的登录资料。重置后的口令至少 6 位。</div></div></div>
      ${d?`
        <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
          <input class="cell-input" id="edit-name" value="${l(n.name)}" placeholder="姓名" style="width:140px" />
          <input class="cell-input" id="edit-account" value="${l(n.account)}" placeholder="账号" style="width:140px" />
          <input class="cell-input" id="edit-phone" value="${l(n.phone||"")}" placeholder="电话" style="width:150px" />
          <input class="cell-input" id="edit-title" value="${l(n.title||"")}" placeholder="职务" style="width:120px" />
          <button class="primary small" data-act="acc-edit-save" data-dept="${l(e.id)}" data-id="${l(n.id)}">保存</button>
          <button class="ghost small" data-act="acc-edit-cancel">取消</button>
        </div>`:`
        <div class="stats">
          <div class="stat"><b>${l(n.account||"—")}</b><span>登录账号</span></div>
          <div class="stat"><b>${l(n.phone||"—")}</b><span>电话</span></div>
          <div class="stat"><b>${l(n.title||"—")}</b><span>职务</span></div>
          <div class="stat"><b>${n.enabled?"启用":"停用"}</b><span>状态</span></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="small" data-act="acc-edit" data-dept="${l(e.id)}" data-id="${l(n.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${l(e.id)}" data-id="${l(n.id)}" data-name="${l(n.name)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${l(e.id)}" data-id="${l(n.id)}" data-enabled="${n.enabled?"1":"0"}">${n.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${l(e.id)}" data-id="${l(n.id)}" data-name="${l(n.name)}">删除</button>
        </div>`}
    </div>`}function De(){const t=s.doc?.agents||[],a=[];t.forEach(n=>{(n.staff||[]).forEach(o=>{if(s.staffEdit&&s.staffEdit.id===o.id){a.push(`<tr>
          <td>${l(n.name)}</td>
          <td><input class="cell-input" id="edit-name" value="${l(o.name)}" style="width:110px" /></td>
          <td><input class="cell-input" id="edit-account" value="${l(o.account)}" style="width:120px" /></td>
          <td><input class="cell-input" id="edit-phone" value="${l(o.phone||"")}" style="width:130px" /></td>
          <td><input class="cell-input" id="edit-title" value="${l(o.title||"")}" style="width:110px" /></td>
          <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
          <td>
            <button class="primary small" data-act="acc-edit-save" data-dept="${l(n.id)}" data-id="${l(o.id)}">保存</button>
            <button class="ghost small" data-act="acc-edit-cancel">取消</button>
          </td>
        </tr>`);return}a.push(`<tr>
        <td>${l(n.name)}</td>
        <td>${l(o.name)}</td>
        <td class="small">${l(o.account)}</td>
        <td class="small">${l(o.phone||"")}</td>
        <td class="small">${l(o.title||"")}</td>
        <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
        <td>
          <button class="small" data-act="acc-edit" data-dept="${l(n.id)}" data-id="${l(o.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${l(n.id)}" data-id="${l(o.id)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${l(n.id)}" data-id="${l(o.id)}" data-enabled="${o.enabled?"1":"0"}">${o.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${l(n.id)}" data-id="${l(o.id)}" data-name="${l(o.name)}">删除</button>
        </td>
      </tr>`)})});const e=a.length-t.reduce((n,o)=>n+(o.staff||[]).filter(d=>!d.enabled).length,0);p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>账号</h1>
        <div class="sub">员工账号按职位归到对应 Agent。新员工默认口令 123456，首次登录后自己改。客户账号在客户档案里。</div>
      </div>
      <div class="actions">
        <button class="primary" data-act="staff-hire-open">新增</button>
        <button class="ghost" data-act="acc-refresh">刷新</button>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>部门</span></div>
      <div class="stat"><b>${a.length}</b><span>员工</span></div>
      <div class="stat"><b>${e}</b><span>启用</span></div>
    </div>

    <div class="card table-card">
      <table class="table">
        <thead><tr><th>部门</th><th>姓名</th><th>账号</th><th>电话</th><th>职务</th><th>状态</th><th></th></tr></thead>
        <tbody>${a.join("")||'<tr><td colspan="7" class="muted">还没有员工</td></tr>'}</tbody>
      </table>
    </div>
  `}async function Et(){const[t,a]=await Promise.all([f("/studio/parts"),f("/studio/faults")]);s.parts=t.parts||[],s.faults=a.faults||[],s.dataLoaded=!0}function _e(){if(!s.dataLoaded){p("#panel").innerHTML=`
      <div class="panel-head"><div><h1>业务数据</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读零件价格表与故障表。</div>`,Et().then(v).catch(S);return}const t=s.parts||[],a=s.faults||[],e=t.filter(n=>Number(n.cost)>0).length;p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>业务数据</h1>
        <div class="sub">零件价格与故障处理直接来自 SQL 项目「零件价格表单」「故障表」；agent 用同一份数据回答，改完立即生效。</div>
      </div>
      <div class="actions"><button class="primary" data-act="data-refresh">刷新</button></div>
    </div>

    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>零件</span></div>
      <div class="stat"><b>${e}</b><span>已录成本价</span></div>
      <div class="stat"><b>${a.length}</b><span>故障条目</span></div>
      <div class="stat"><b>${a.filter(n=>n.processingMethod).length}</b><span>带处理办法</span></div>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>零件价格</h3><div class="sub">产品 BOM 编号规则 <span class="mono">EGP-{MODEL}-{MODULE}-{NN}</span>（MODEL：INLINE / U / BOX / CMN）；成本价留 0 时 agent 只报编号并说明「价格未录入」。</div></div>
      </div>
      <div class="row form-row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <input id="part-no" placeholder="如 EGP-BOX-DPF-01" style="width:220px" />
        <input id="part-name" placeholder="零件名称" style="flex:1;min-width:200px" />
        <input id="part-cost" type="number" step="0.01" placeholder="成本价" style="width:110px" />
        <input id="part-amount" type="number" placeholder="数量" style="width:90px" />
        <button class="primary" data-act="part-add">+ 添加</button>
      </div>
      <table class="table">
        <thead><tr><th>零件编号</th><th>名称</th><th>适用 / 模块</th><th>成本价</th><th>数量</th><th>来源</th><th></th></tr></thead>
        <tbody>
          ${t.map(n=>`<tr>
                <td class="small mono">${l(n.serialNumber||n.partNo||"—")}</td>
                <td>${l(n.name)}${n.spec?`<div class="small muted">${l(n.spec)}</div>`:""}</td>
                <td class="small">${l(n.product==="*"?"通用":n.product||"—")}${n.module?` · ${l(n.module)}`:""}</td>
                <td>${Number(n.cost)>0?"¥"+Number(n.cost).toLocaleString():'<span class="tag amber">未录入</span>'}</td>
                <td>${n.amount||0}</td>
                <td class="small">${l(n.source||"")}</td>
                <td><button class="ghost danger small" data-act="part-del" data-id="${n.serialNumber}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="7" class="muted">还没有零件</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>故障与处理</h3><div class="sub">现象 / 原因 / 故障码 + 初判追问。客服与交付 agent 会先查这张表。</div></div>
      </div>
      <div class="row form-row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <input id="fault-name" placeholder="故障名，如 DPF堵塞/碳载高" style="width:240px" />
        <input id="fault-content" placeholder="现象 / 原因 / 故障码" style="flex:1;min-width:240px" />
        <input id="fault-method" placeholder="处理办法 / 初判追问" style="flex:1;min-width:240px" />
        <button class="primary" data-act="fault-add">+ 添加</button>
      </div>
      <table class="table">
        <thead><tr><th>ID</th><th>故障</th><th>内容</th><th>处理办法</th><th></th></tr></thead>
        <tbody>
          ${a.map(n=>`<tr>
                <td class="small">${n.id}</td>
                <td>${l(n.name)}</td>
                <td class="small">${l(n.content||"")}</td>
                <td class="small">${l(n.processingMethod||"")}</td>
                <td><button class="ghost danger small" data-act="fault-del" data-id="${n.id}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="5" class="muted">还没有故障条目</td></tr>'}
        </tbody>
      </table>
    </div>
  `}async function At(){const t=await fetch("/api/sandbox/nodes",{credentials:"same-origin"});let a=null;try{a=await t.json()}catch{a={}}if(!t.ok)throw new Error(a?.message||a?.error||"读取文件节点失败 "+t.status);s.fileNodes=Array.isArray(a.files)?a.files:[]}const R=t=>String(t).padStart(2,"0"),Jt=t=>{const a=new Date(t);return`${a.getFullYear()}-${R(a.getMonth()+1)}-${R(a.getDate())} ${R(a.getHours())}:${R(a.getMinutes())}:${R(a.getSeconds())}`},Ue=t=>{const a=new Date(t);return`${R(a.getMonth()+1)}-${R(a.getDate())} ${R(a.getHours())}:${R(a.getMinutes())}`};function Wt(t,a){const e=t?String(t).split(/\r?\n/):[],n=a?String(a).split(/\r?\n/):[],o=new Map;for(const i of e)o.set(i,(o.get(i)||0)+1);let d=0;for(const i of n){const c=o.get(i)||0;c>0&&(o.set(i,c-1),d+=1)}return{added:Math.max(n.length-d,0),removed:Math.max(e.length-d,0)}}function at(t){const a=(t.versions||[]).length;if(!a)return-1;const e=t.head;return Number.isInteger(e)&&e>=0&&e<a?e:a-1}function Y(t,a){const e=(t.versions||[])[a];return!e||e.parent===null?null:Number.isInteger(e.parent)?e.parent:a>0?a-1:null}function Ke(t){const a=String(t||"").replace(/\s+/g," ").trim();return a?a.length>160?a.slice(0,160)+"…":a:"（空）"}function Yt(t){const a=t.versions||[],e=[],n=new Map;let o=0;for(let d=0;d<a.length;d++){const i=Y(t,d);if(i!==null&&i>=0&&i<d){if(!n.has(i)){n.set(i,d),e[d]=e[i];continue}e[d]=o++;continue}e[d]=o++}return e}function Xt(t){const e=(t.versions||[]).length,n=new Set;let o=at(t);for(;o!==null&&o>=0&&o<e&&!n.has(o);)n.add(o),o=Y(t,o);return n}function Fe(t,a){const e=t.versions||[],n=e[a]||{},o=Y(t,a),d=o!==null&&e[o]?.text||"",i=Wt(d,n.text);return`${Jt(n.at)} +${i.added} -${i.removed} · 更改人：${n.author||"未记录"}`}function Be(t){const a=t.versions||[],e=a.length,n=at(t),o=Xt(t),d=Yt(t);if(!e)return'<div class="empty">这份副本还没有节点。</div>';const i=Math.max(...d)+1,c=24,m=20,r=18,u=y=>y*m+m/2,g=y=>y*c+c/2,w=[],h=new Map;d.forEach((y,T)=>{const N=h.get(y);N?N.last=T:h.set(y,{first:T,last:T})});for(const[y,T]of h)T.last>T.first&&w.push(`M ${u(y)} ${g(T.first)} L ${u(y)} ${g(T.last)}`);d.forEach((y,T)=>{const N=Y(t,T);if(N===null||N<0||N>=T||d[N]===y)return;const z=u(d[N]),D=g(N),C=u(y),_=D+c,X=g(T);w.push(`M ${z} ${D} C ${z} ${D+c*.5} ${C} ${_-c*.5} ${C} ${_}${X>_?` L ${C} ${X}`:""}`)});const $=a.map((y,T)=>{const N=y.label||`${t.name}.${String(T+1).padStart(3,"0")}`,z=T===n,D=!o.has(T),C=Y(t,T),_=C!==null&&C>=0&&C<T&&d[C]!==d[T],X=y.branch&&y.branch!=="主线"?y.branch:"",jt=Fe(t,T),It=[z?"当前":"",D?"保留":"",_&&X?X:""].filter(Boolean).join(" · "),se=`${N}${It?" · "+It:""} · ${jt}`;return`<button class="fn-node${z?" is-current":""}${D?" is-kept":""}${_?" is-fork":""}" type="button" data-act="file-node-node" data-index="${T}" data-lane="${d[T]}" style="left:${u(d[T])-r/2}px;top:${g(T)-r/2}px" title="${l(jt)}" aria-label="${l(se)}" aria-haspopup="dialog"><span class="fn-dot" aria-hidden="true"></span></button>`}).join(""),q=i*m,x=e*c;return`<div class="fn-graph" data-lanes="${i}"><div class="fn-graph-canvas" style="width:${q}px;height:${x}px"><svg class="fn-graph-lines" width="${q}" height="${x}" viewBox="0 0 ${q} ${x}" aria-hidden="true">${w.map(y=>`<path d="${y}"></path>`).join("")}</svg>${$}</div></div>`}function ze(t){const a=s.fileNodes||[],e=a.find(r=>r.id===s.fileNodeSel)||a[0];if(!e){s.fileNodeModal=null,t.classList.add("hidden"),t.innerHTML="";return}const n=e.versions||[],o=at(e),d=Xt(e),i=Yt(e),c=s.fileNodeModal&&Number.isInteger(s.fileNodeModal.index)?s.fileNodeModal.index:null,m=n.map((r,u)=>{const g=r.label||`${e.name}.${String(u+1).padStart(3,"0")}`,w=u===o,h=!d.has(u),$=Y(e,u),q=$!==null&&$>=0&&$<u&&i[$]!==i[u],x=r.branch&&r.branch!=="主线"?r.branch:"",y=r.author||"未记录",T=$!==null&&n[$]?.text||"",N=Wt(T,r.text),z=`+${N.added} -${N.removed}`,D=Jt(r.at),C=$!==null?n[$]?.label||`${e.name}.${String($+1).padStart(3,"0")}`:"",_=[w?'<span class="fn-tag">当前</span>':"",x?`<span class="fn-tag fn-tag-branch">${l(x)}</span>`:"",h?'<span class="fn-tag fn-tag-kept">保留</span>':""].join("");return`<article class="fn-log-item${w?" is-current":""}${h?" is-kept":""}${c===u?" is-focus":""}" data-detail-node="${u}">
        <div class="fn-log-head"><b class="fn-log-label">${l(g)}</b><span class="fn-tags">${_}</span></div>
        <div class="fn-log-grid">
          <div class="fn-log-row"><span>修改时间</span><b>${l(D)}</b></div>
          <div class="fn-log-row"><span>更改人</span><b>${l(y)}</b></div>
          <div class="fn-log-row"><span>节点来源</span><b>${l($===null?"首个节点":`父节点 ${C}${q?" · 从这一版开新分支":""}`)}${x?` · ${l(x)}`:""}</b></div>
          <div class="fn-log-row"><span>变更行数</span><b>${z}</b></div>
          <div class="fn-log-row"><span>正文摘要</span><b>${l(Ke(r.text))}</b></div>
        </div>
      </article>`}).join("");t.classList.remove("hidden"),t.innerHTML=`<div class="modal-card fn-modal-card" role="dialog" aria-modal="true" aria-labelledby="fn-modal-title">
    <header class="modal-head">
      <div><h2 id="fn-modal-title">修改记录详情 · ${l(e.name)}</h2><span class="hint">共 ${n.length} 个节点 · 当前 ${l(n[o]?.label||"—")} · 箱 ${l(String(e.box||"").slice(0,8))} · 归属 ${l(e.owner||"—")}</span></div>
      <span class="grow"></span>
      <button class="ghost" data-act="file-node-modal-close">关闭</button>
    </header>
    <div class="modal-body fn-modal-body">${m||'<div class="empty">这份副本还没有节点。</div>'}</div>
  </div>`,c!==null&&t.querySelector(`[data-detail-node="${c}"]`)?.scrollIntoView({block:"nearest"})}function Qe(){if(!s.fileNodes){p("#panel").innerHTML=`
      <div class="panel-head"><div><h1>文件节点</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读所有沙箱副本的修改节点。</div>`,At().then(v).catch(S);return}const t=s.fileNodes,a=t.reduce((i,c)=>i+(c.versions||[]).length,0),e=new Set;for(const i of t)for(const c of i.versions||[])c.author&&e.add(c.author);const n=t.find(i=>i.id===s.fileNodeSel)||t[0]||null;n&&(s.fileNodeSel=n.id);const o=t.length?t.map(i=>{const c=i.versions||[],m=at(i),r=c[m]||c[c.length-1]||{};return`<button type="button" class="fn-file${n&&i.id===n.id?" on":""}" data-act="file-node-open" data-id="${l(i.id)}">
            <b>${l(i.name)}</b>
            <span>${c.length} 个节点 · 当前 ${l(r.label||"—")}</span>
            <i>更改人 ${l(r.author||"未记录")} · ${l(r.at?Ue(r.at):"—")} · 箱 ${l(String(i.box||"").slice(0,8))}</i>
          </button>`}).join(""):'<div class="empty">还没有沙箱副本。</div>',d=n?`<div class="card fn-detail-card">
        <div class="fn-detail-head">
          <div><h3>${l(n.name)}</h3><div class="sub">箱 ${l(String(n.box||"").slice(0,8))} · 归属 ${l(n.owner||"—")} · 共 ${(n.versions||[]).length} 个节点 · 当前 ${l((n.versions||[])[at(n)]?.label||"—")}</div></div>
          <button class="small fn-expand" type="button" data-act="file-node-expand" aria-haspopup="dialog">展开</button>
        </div>
        ${Be(n)}
      </div>`:"";p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>文件节点</h1>
        <div class="sub">所有沙箱副本的总节点视图：只显示圆圈节点，分支从分支起点分出；悬停看修改时间与增删行数，右上角展开按钮打开弹窗显示更改人、来源与正文摘要。回滚只移动当前节点，不删除后面的记录；下次保存会从所选节点开新分支。</div>
      </div>
      <div class="actions"><button class="primary" data-act="file-nodes-refresh">刷新</button></div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>文件副本</span></div>
      <div class="stat"><b>${a}</b><span>修改节点</span></div>
      <div class="stat"><b>${e.size}</b><span>更改人</span></div>
    </div>
    <div class="fn-layout">
      <aside class="fn-files">${o}</aside>
      <section class="fn-detail-pane">${d}</section>
    </div>`}async function K(t){s.memoryAgent=t;const a=await f(`/studio/memory?agent=${encodeURIComponent(t)}`);return s.memory={agent:a.agent||t,items:a.items||[],turns:a.turns||[]},s.memory}async function mt(){s.monitor=await f("/studio/monitor")}function Ge(){const t=s.monitor;if(!t){p("#panel").innerHTML=`
      <div class="panel-head"><div><h1>监控</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读部门、员工、客户与对话。</div>`,mt().then(v).catch(()=>{});return}const a=(t.chats||[]).slice().sort((h,$)=>Number($.at)-Number(h.at)),e=(t.deptStats||[]).filter(h=>h.id!=="admin"),n=t.customers||[],o=s.monNav||(s.monNav={dept:null,subject:null,open:null}),d={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},i={owner:"amber",employee:"",customer:"green",visitor:"amber"},c=h=>(h.tools||[]).length,m=e.find(h=>h.id===o.dept)||null;if(!m){const h=a.filter(x=>x.role==="customer").length,$=a.filter(x=>x.role==="visitor").length,q=a.reduce((x,y)=>x+c(y),0);p("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <h1>监控</h1>
          <div class="sub">按部门看员工，再看每个人的对话与工具调用。客户与访客对话在「客服 · 销售」里。</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${e.length}</b><span>部门</span></div>
        <div class="stat"><b>${a.length}</b><span>对话</span></div>
        <div class="stat"><b>${h}</b><span>客户对话</span></div>
        <div class="stat"><b>${$}</b><span>访客对话</span></div>
        <div class="stat"><b>${q}</b><span>工具调用</span></div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>部门</h3><div class="sub">点部门进入员工列表。</div></div></div>
        <table class="table">
          <thead><tr><th>部门</th><th>Agent</th><th>员工</th><th>订单</th><th>平均进度</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${e.map(x=>`<tr>
                  <td><b>${l(x.name)}</b><br /><span class="small muted">${l(x.id)}</span></td>
                  <td><span class="tag ${x.enabled?"green":"red"}">${x.enabled?"启用":"停用"}</span></td>
                  <td>${(x.staff||[]).length}</td>
                  <td>${x.orders}${x.done?` <span class="small muted">/ 完成 ${x.done}</span>`:""}</td>
                  <td>${x.avgProgress}%</td>
                  <td>${x.chats}</td>
                  <td><button class="small" data-act="mon-dept" data-id="${l(x.id)}">查看 →</button></td>
                </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;return}if(!o.subject){const h=a.filter(y=>y.deptId===m.id),$=(m.staff||[]).map(y=>{const T=a.filter(N=>N.staffId===y.id).length;return`<tr>
        <td><b>${l(y.name)}</b><br /><span class="small muted">${l(y.account)}</span></td>
        <td>${l(y.title||"—")}</td>
        <td>${T}</td>
        <td><span class="tag ${y.enabled?"green":"red"}">${y.enabled?"启用":"停用"}</span></td>
        <td><button class="small" data-act="mon-staff" data-id="${l(y.id)}" data-name="${l(y.name)}">对话 →</button></td>
      </tr>`}),q=n.map(y=>{const T=a.filter(N=>N.customerId===y.id).length;return`<tr>
        <td><b>${l(y.contact||y.name)}</b><br /><span class="small muted">${l(y.company)}</span></td>
        <td>${l(y.account||"—")}</td>
        <td>${T}</td>
        <td><button class="small" data-act="mon-cust" data-id="${l(y.id)}" data-name="${l(y.contact||y.company)}">对话 →</button></td>
      </tr>`}),x=a.filter(y=>y.role==="visitor"&&y.deptId===m.id).length;p("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="ghost small" data-act="mon-back">← 部门</button>
            <h1 style="margin:0">${l(m.name)}</h1>
          </div>
          <div class="sub">${l(m.id)} · 对话 ${h.length} · 员工 ${(m.staff||[]).length}</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>员工</h3><div class="sub">点员工看他和 agent 的对话与工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>员工</th><th>职务</th><th>对话</th><th>状态</th><th></th></tr></thead>
          <tbody>${$.join("")||'<tr><td colspan="5" class="muted">这个部门还没有员工</td></tr>'}</tbody>
        </table>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>客户与访客</h3><div class="sub">客户直接和客服 agent 的对话也在这里，可看到工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>客户</th><th>账号</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${q.join("")||'<tr><td colspan="4" class="muted">还没有客户档案</td></tr>'}
            ${x?`<tr><td><b>访客（未登录）</b></td><td>—</td><td>${x}</td><td><button class="small" data-act="mon-visitor" data-id="${l(m.id)}">对话 →</button></td></tr>`:""}
          </tbody>
        </table>
      </div>
    `;return}const r=o.subject;let u=a;r.type==="staff"?u=a.filter(h=>h.staffId===r.id):r.type==="customer"?u=a.filter(h=>h.customerId===r.id):r.type==="visitor"&&(u=a.filter(h=>h.role==="visitor"&&h.deptId===r.id)),o.open&&u.find(h=>h.id===o.open);const g=h=>`
    <div class="card" style="margin-top:8px;background:var(--panel-2,#fafaf7)">
      <div class="sub">问题</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${l(h.question)}</div>
      <div class="sub">回答</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${l(h.answer)}</div>
      <div class="sub">工具调用（${(h.tools||[]).length}）</div>
      <div class="row wrap" style="gap:6px;margin-top:4px">
        ${(h.tools||[]).map($=>`<span class="chip ${$.ok?"":"bad"}">${l($.name)} · ${$.ms} ms${$.cached?" · 缓存":""}${$.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
      </div>
      <div class="hint" style="margin-top:8px">${l(h.model||"")} · ${h.used?"模型":"兜底"} · 耗时 ${h.latencyMs||0} ms · 上下文 ${h.contextChars||0} 字 · 来源 ${h.sources||0}</div>
      ${h.error?`<div class="form-error" style="margin-top:6px">${l(h.error)}</div>`:""}
    </div>`;p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" data-act="mon-back">← ${l(m.name)}</button>
          <h1 style="margin:0">${l(r.name)}</h1>
        </div>
        <div class="sub">${l(m.name)} · ${d[r.type==="staff"?"employee":r.type]||r.type} · 对话 ${u.length}</div>
      </div>
      <div class="actions">
        <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${l(s.monSearch||"")}" />
        <button class="primary" data-act="refresh-monitor">刷新</button>
      </div>
    </div>
    <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">
      ${u.length?u.map(h=>`<div class="card chat-item" data-search="${l([h.name,h.question,h.answer,...(h.tools||[]).map($=>$.name)].join(" "))}" style="padding:12px 14px">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="tag ${i[h.role]||""}">${d[h.role]||h.role}</span>
                    <b>${l(h.name||"—")}</b>
                    <span class="hint">${B(h.at)}</span>
                    <span class="grow"></span>
                    <span class="tag">工具 ${c(h)}</span>
                    <button class="small" data-act="mon-open" data-id="${l(h.id)}">${o.open===h.id?"收起":"详情"}</button>
                  </div>
                  <div style="margin-top:6px">问：${l(String(h.question||"").slice(0,120))}</div>
                  <div class="hint" style="margin-top:2px">答：${l(String(h.answer||"").replace(/\n/g," ").slice(0,120))}</div>
                  ${o.open===h.id?g(h):""}
                </div>`).join(""):'<div class="empty">这个人还没有对话记录。</div>'}
    </div>
    <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>
  `;const w=p("#mon-search");w&&w.addEventListener("input",()=>{s.monSearch=w.value;const h=w.value.trim().toLowerCase();let $=0;E("#mon-list .chat-item").forEach(x=>{const y=!h||(x.dataset.search||"").toLowerCase().includes(h);x.style.display=y?"":"none",y&&($+=1)});const q=p("#mon-no-hit");q&&(q.style.display=h&&!$?"":"none")})}function Je(){const t=s.memory,a=s.doc?.agents||[],e=s.memoryAgent||a[0]?.id||"cs";if(!t||t.agent!==e){p("#panel").innerHTML=`
      <div class="panel-head"><div><h1>记忆</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读长期记忆与最近对话。</div>`,K(e).then(v).catch(S);return}const n=t.items||[],o={agent:"部门共用",owner:"个人",global:"全局"};p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>记忆</h1>
        <div class="sub">长期记忆按 agent 存；每条可单独设置可查看对象，对话前按相关度注入。</div>
      </div>
      <div class="actions">
        <select id="mem-agent" style="max-width:220px">
          ${a.map(i=>`<option value="${l(i.id)}" ${i.id===e?"selected":""}>${l(i.name)}</option>`).join("")}
        </select>
        <button class="primary" data-act="memory-refresh">刷新</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${n.length}</b><span>长期记忆</span></div>
      <div class="stat"><b>${new Set(n.map(i=>i.owner).filter(Boolean)).size}</b><span>相关使用者</span></div>
      <div class="stat"><b>${n.filter(i=>i.vec&&i.vec.length).length}</b><span>已向量化</span></div>
      <div class="stat"><b>${n.filter(i=>i.scope==="global").length}</b><span>全局可见</span></div>
    </div>

    <div class="card">
      <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
        <b>写一条长期记忆</b>
        <span class="hint">稳定事实与约定才写；寒暄和一次性问题不写。</span>
      </header>
      <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
      <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
        <select id="mem-scope" style="width:150px">
          ${it("agent")}
        </select>
        <input id="mem-owner" placeholder="owner 标识（如 staff:stf_x / cust:cf_x）" style="flex:0 1 360px;width:360px;min-width:200px" />
        <button class="primary" data-act="memory-add">写入</button>
      </div>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>长期记忆</h3><div class="sub">每条可以单独设置可查看对象；对话前按相关度取前 5 条注入。</div></div>
        <div class="actions">
          <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${l(s.memSearch||"")}" />
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <table class="table">
        <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
        <tbody id="mem-rows">
          ${n.length?n.map(i=>`<tr class="mem-row" data-search="${l([i.text,i.owner,o[i.scope]||i.scope].join(" "))}">
                      <td class="small">${B(i.at)}</td>
                      <td style="min-width:300px">
                        <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                          <select class="mem-scope cell-input" data-id="${l(i.id)}" style="width:104px">
                            ${it(i.scope)}
                          </select>
                          <input class="mem-owner cell-input" value="${l(i.owner||"")}" placeholder="staff:… / cust:…" style="width:132px" ${i.scope==="owner"?"":"disabled"} />
                          <button class="small" data-act="memory-vis" data-id="${l(i.id)}">保存</button>
                        </div>
                      </td>
                      <td>${l(i.text)}</td>
                      <td class="small">${i.vec&&i.vec.length?i.vec.length+" 维":"—"}</td>
                      <td><button class="ghost danger small" data-act="memory-del" data-id="${l(i.id)}">删除</button></td>
                    </tr>`).join(""):'<tr><td colspan="5" class="muted">这个 agent 还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
        </tbody>
      </table>
      <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
    </div>
  `,p("#mem-agent").addEventListener("change",i=>{K(i.target.value).then(v).catch(S)}),E(".mem-scope").forEach(i=>{i.addEventListener("change",()=>{const m=i.closest("tr")?.querySelector(".mem-owner");m&&(m.disabled=i.value!=="owner")})});const d=p("#mem-search");d&&d.addEventListener("input",()=>{s.memSearch=d.value;const i=d.value.trim().toLowerCase();let c=0;E("#mem-rows .mem-row").forEach(r=>{const u=!i||(r.dataset.search||"").toLowerCase().includes(i);r.style.display=u?"":"none",u&&(c+=1)});const m=p("#mem-no-hit");m&&(m.style.display=i&&!c?"":"none")})}async function ft(){const t=A();if(t)try{const a=await f("/studio/agents","POST",t);s.doc=a.doc,s.dirty=!1,s.sel.agents=t.id,b("Agent 已保存"),v()}catch(a){b(a.message,!0)}}async function We(){const t=G();if(t)try{const a=await f("/studio/workflows","POST",t);s.doc=a.doc,s.dirty=!1,s.sel.workflows=t.id,b("工作流已保存"),v()}catch(a){b(a.message,!0)}}async function Ye(){const t=O();if(t)try{const a=await f("/studio/sql","POST",t);s.doc=a.doc,s.dirty=!1,s.sel.sql=t.id,await W(t.id),b("已保存并应用 DDL"),v()}catch(a){b(a.message,!0)}}async function Dt(t){if(t)try{const a=(p("#w-run-order")?.value||"").trim();let e={};if(a){const i=((await f("/me/orders")).data||[]).find(c=>[c.billId,c.id,c.orderId].filter(Boolean).includes(a));if(!i)throw new Error(`没有找到账单 ${a}`);e={order_id:i.billId||i.id,billId:i.billId||i.id,customer:i.customer,amount:String(i.amount||0),product:i.productName||i.product,qty:i.qty}}const n=await f(`/studio/workflows/${t}/run`,"POST",e);s.lastRun=n.run;const o=await f("/studio");s.doc=o.doc,b(n.run.status==="ok"?`运行完成，写入 ${n.run.writes} 行`:n.run.status==="paused"?"运行到审批步骤，已暂停":"运行失败"),v()}catch(a){b(a.message,!0)}}async function vt(t,a){const e={agents:"Agent",workflows:"工作流",sql:"SQL 项目"}[t]||t;if(confirm(`删除这个${e}？不可撤销。`))try{const n=await f(`/studio/${t}/${a}`,"DELETE");s.doc=n.doc,t==="agents"&&(s.sel.agents=s.doc.agents[0]?.id||null),t==="workflows"&&(s.sel.workflows=s.doc.workflows[0]?.id||null),t==="sql"&&(s.sel.sql=s.doc.sqlProjects[0]?.id||null,s.schema=[],s.audit=[],s.sel.sql&&await W(s.sel.sql)),s.dirty=!1,b("已删除"),v()}catch(n){b(n.message,!0)}}document.addEventListener("input",t=>{if(!t.target.closest(".add-table")||!s.newTable)return;t.target.classList.contains("nt-name")?s.newTable.name=t.target.value:t.target.classList.contains("nt-purpose")&&(s.newTable.purpose=t.target.value);const e=t.target.closest("tr[data-nt]");if(!e)return;const n=s.newTable.columns[Number(e.dataset.nt)];n&&(t.target.classList.contains("nt-col-name")?n.name=t.target.value:t.target.classList.contains("nt-col-type")&&(n.kind=t.target.value))});document.addEventListener("change",t=>{const a=t.target.closest("tr[data-nt]");if(!a||!s.newTable)return;const e=s.newTable.columns[Number(a.dataset.nt)];e&&(t.target.classList.contains("nt-col-pk")?e.pk=t.target.checked:t.target.classList.contains("nt-col-nn")?e.notNull=t.target.checked:t.target.classList.contains("nt-col-type")&&(e.kind=t.target.value))});p("#tabs").addEventListener("click",t=>{const a=t.target.closest("[data-tab]");if(a&&tt()){if(s.tab=a.dataset.tab,s.fileNodeModal=null,s.tab==="staff"&&(s.desk=null),s.tab==="affairs"&&!s.affairs.length){Tt().then(v).catch(S);return}if(s.dirty=!1,s.lastRun=null,s.tab==="knowledge"&&!s.kbList.length){H().then(v).catch(S);return}if(s.tab==="monitor"&&!s.monitor){mt().then(v).catch(S);return}if(s.tab==="memory"){const e=s.memoryAgent||s.sel.agents||s.doc?.agents?.[0]?.id||"cs";K(e).then(v).catch(S);return}if(s.tab==="data"&&!s.dataLoaded){Et().then(v).catch(S);return}if(s.tab==="files"&&!s.fileNodes){At().then(v).catch(S);return}if(s.tab==="sql"&&s.sel.sql&&!s.schema.length){W(s.sel.sql).then(v).catch(()=>v());return}v()}});document.addEventListener("click",async t=>{const a=t.target.closest("[data-select]");if(a){if(!tt())return;const d=a.dataset.select;s.sel[d]=a.dataset.id,s.dirty=!1,s.lastRun=null,s.consoleResult=null,s.editCol=null,s.addColFor=null,s.addTable=!1,s.newTable=null,d==="sql"&&(s.schema=[],s.audit=[],await W(s.sel.sql)),d==="knowledge"&&(s.kbHits=null,s.kbIngest=null,await lt().catch(S)),v();return}const e=t.target.closest("[data-act]");if(!e)return;const n=e.dataset.act,o=Number(e.dataset.i);if(n==="desk-open")return tt()?(s.dirty=!1,s.desk={id:e.dataset.id,dept:e.dataset.dept},s.deskPane="account",s.deskChat=null,s.staffEdit=null,s.sel.agents=e.dataset.dept,s.memoryAgent=e.dataset.dept,v()):void 0;if(n==="desk-back")return tt()?(s.dirty=!1,s.desk=null,s.staffEdit=null,v()):void 0;if(n==="wb-file")return s.wbFile=Number(e.dataset.i)||0,v();if(n==="file-nodes-refresh")return s.fileNodes=null,At().then(v).catch(S);if(n==="file-node-open")return s.fileNodeSel=e.dataset.id||"",v();if(n==="file-node-expand")return s.fileNodeModal={index:null},v();if(n==="file-node-node")return s.fileNodeModal={index:Number(e.dataset.index)},v();if(n==="file-node-modal-close")return s.fileNodeModal=null,v();if(n==="affair-save")return Oe();if(n==="affair-decide")return Re(e);if(n==="desk-pane")return e.dataset.pane===s.deskPane||!tt()?void 0:(s.dirty=!1,s.deskPane=e.dataset.pane,s.deskPane==="agent"&&s.desk&&(s.sel.agents=s.desk.dept),v());if(n==="desk-chat")return s.deskChat=s.deskChat===e.dataset.id?null:e.dataset.id,v();if(n==="save-agent")return ft();if(n==="save-workflow")return We();if(n==="save-sql")return Ye();if(n==="opt-prompt")return bt("prompt");if(n==="opt-rule")return bt("rule",o);if(n==="opt-skill")return bt("skill",o);if(n==="opt-close")return s.optimize=null,v();if(n==="opt-apply")return ia();if(n==="detect-models")return da();if(n==="pick-model")return oa(e.dataset.id||"");if(n==="test-provider")return ra();if(n==="test-tools")return ca();if(n==="add-tool")return A().tools.push({id:j("t_"),name:"新工具",kind:"http",method:"GET",url:"",headers:"{}",body:"",timeoutMs:1500,cacheTtlMs:0,enabled:!0}),k(),v();if(n==="del-tool")return A().tools.splice(o,1),k(),v();if(n==="open-chat")return s.chat.open=!0,s.chat.error="",v();if(n==="close-chat")return s.chat.open=!1,v();if(n==="send-chat")return te();if(n==="add-kb")return f("/studio/knowledge","POST",{name:"新知识库",purpose:"",api:"ollama",baseUrl:"http://127.0.0.1:11434",model:"embeddinggemma-2:latest",dim:768,apiKey:"",notes:""}).then(async d=>{await H(),s.kbSel=d.knowledge?.id||s.kbSel,await lt(),v()}).catch(S);if(n==="save-kb")return pa();if(n==="del-kb")return confirm("删除这个知识库？切片与向量文件都会删除。")?f(`/studio/knowledge/${encodeURIComponent(s.kbSel)}`,"DELETE").then(async()=>{s.kbSel=null,await H(),v(),b("已删除")}).catch(S):void 0;if(n==="memory-review")return ha();if(n==="memory-apply")return va();if(n==="kb-ingest")return ba();if(n==="kb-search")return fa();if(n==="refresh-kb")return lt().then(v).catch(S);if(n==="kb-doc-del"){const d=e.dataset.doc;return confirm("删除这篇文档及其切片？")?f(`/studio/knowledge/${encodeURIComponent(s.kbSel)}/delete-doc`,"POST",{docId:d}).then(async()=>{await H(),v(),b("已删除")}).catch(S):void 0}if(n==="kb-reset")return confirm("清空这个知识库的全部切片？")?f(`/studio/knowledge/${encodeURIComponent(s.kbSel)}/reset`,"POST",{}).then(async()=>{s.kbIngest=null,await H(),v(),b("已清空")}).catch(S):void 0;if(n==="data-refresh")return s.dataLoaded=!1,Et().then(v).catch(S);if(n==="part-add"){const d=(p("#part-name").value||"").trim();return d?f("/studio/parts","POST",{partNo:(p("#part-no").value||"").trim(),name:d,cost:Number(p("#part-cost").value||0),amount:Number(p("#part-amount").value||0)}).then(i=>{s.parts=i.parts||[],v(),b("零件已添加")}).catch(S):b("零件名称要填",!0)}if(n==="part-del")return confirm("删除这个零件？")?f(`/studio/parts/${e.dataset.id}`,"DELETE").then(d=>{s.parts=d.parts||[],v(),b("已删除")}).catch(S):void 0;if(n==="fault-add"){const d=(p("#fault-name").value||"").trim();return d?f("/studio/faults","POST",{name:d,content:(p("#fault-content").value||"").trim(),method:(p("#fault-method").value||"").trim()}).then(i=>{s.faults=i.faults||[],v(),b("故障已添加")}).catch(S):b("故障名要填",!0)}if(n==="fault-del")return confirm("删除这条故障？")?f(`/studio/faults/${e.dataset.id}`,"DELETE").then(d=>{s.faults=d.faults||[],v(),b("已删除")}).catch(S):void 0;if(n==="mon-dept")return s.monNav={dept:e.dataset.id,subject:null,open:null},s.monSearch="",v();if(n==="mon-staff")return s.monNav.subject={type:"staff",id:e.dataset.id,name:e.dataset.name||"员工"},s.monNav.open=null,s.monSearch="",v();if(n==="mon-cust")return s.monNav.subject={type:"customer",id:e.dataset.id,name:e.dataset.name||"客户"},s.monNav.open=null,s.monSearch="",v();if(n==="mon-visitor")return s.monNav.subject={type:"visitor",id:e.dataset.id,name:"访客（未登录）"},s.monNav.open=null,s.monSearch="",v();if(n==="mon-back")return s.monNav.subject?s.monNav.subject=null:s.monNav.dept=null,s.monNav.open=null,v();if(n==="mon-open")return s.monNav.open=s.monNav.open===e.dataset.id?null:e.dataset.id,v();if(n==="refresh-monitor")return mt().then(v).catch(S);if(n==="memory-refresh"){const d=p("#mem-agent")?.value||s.memoryAgent||"cs";return K(d).then(v).catch(S)}if(n==="memory-add"){const d=(p("#mem-text")?.value||"").trim();if(!d)return b("记忆内容不能为空",!0);const i=p("#mem-agent")?.value||s.memoryAgent||"cs";return f("/studio/memory","POST",{agentId:i,text:d,scope:p("#mem-scope")?.value||"agent",owner:(p("#mem-owner")?.value||"").trim()}).then(c=>(s.memory={...s.memory||{},agent:i,items:c.items||[]},K(i))).then(v).catch(S)}if(n==="memory-vis"){const d=e.closest("tr"),i=p("#mem-agent")?.value||s.memoryAgent||"cs";return f(`/studio/memory/${e.dataset.id}`,"POST",{agentId:i,scope:d?.querySelector(".mem-scope")?.value||"agent",owner:(d?.querySelector(".mem-owner")?.value||"").trim()}).then(()=>K(i)).then(v).catch(S)}if(n==="memory-del"){if(!confirm("删除这条记忆？"))return;const d=p("#mem-agent")?.value||s.memoryAgent||"cs";return f(`/studio/memory/${e.dataset.id}`,"DELETE").then(()=>K(d)).then(v).catch(S)}if(n==="acc-refresh")return f("/studio").then(d=>{s.doc=d.doc,v()}).catch(S);if(n==="mail-room"){const d=e.dataset.room||"group:company";return d===s.mail.room?void 0:(s.mail.room=d,ot().then(v).catch(i=>b(i.message,!0)))}if(n==="mail-send"){const d=p("#mail-text"),i=(d?.value||"").trim();return i?fetch("/api/desk/messages",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({room:s.mail.room,text:i})}).then(async c=>{if(!c.ok)throw new Error("消息没有发出去");d&&(d.value=""),await ot(),v()}).catch(c=>b(c.message,!0)):void 0}if(n==="staff-hire-open")return s.newAgent=null,s.optimize=null,s.chat.open=!1,s.hire={jobId:"",name:"",account:"",phone:"",title:"",password:"",deptName:"",deptRole:""},P();if(n==="staff-hire-close")return s.hire=null,P();if(n==="staff-hire-job"){if(!s.hire)return;const d=et.find(c=>c.id===s.hire.jobId);if(e.dataset.id==="new")return(!s.hire.title||d&&s.hire.title===d.title)&&(s.hire.title=""),s.hire.jobId="new",P();const i=et.find(c=>c.id===e.dataset.id);return i?((!s.hire.title||d&&s.hire.title===d.title)&&(s.hire.title=i.title),s.hire.jobId=i.id,P()):void 0}if(n==="staff-hire-save")return sa();if(n==="acc-add"){const d=p("#acc-dept").value,i={name:(p("#acc-name").value||"").trim(),account:(p("#acc-account").value||"").trim(),phone:(p("#acc-phone").value||"").trim(),title:(p("#acc-title").value||"").trim(),password:(p("#acc-pw").value||"").trim()||"123456"};return!i.name||!i.account?b("姓名和账号要填",!0):f(`/studio/agents/${encodeURIComponent(d)}/staff`,"POST",i).then(async c=>{s.doc=(await f("/studio")).doc,v(),b(`已录入 ${i.name}（${i.account}）`)}).catch(S)}if(n==="acc-toggle"){const d=e.dataset.dept,i=e.dataset.id,c=e.dataset.enabled==="1";return f(`/studio/agents/${encodeURIComponent(d)}/staff/${encodeURIComponent(i)}/toggle`,"POST",{enabled:!c}).then(async()=>{s.doc=(await f("/studio")).doc,v(),b(c?"已停用":"已启用")}).catch(S)}if(n==="acc-del")return confirm(`删除员工「${e.dataset.name}」？账号会立即失效。`)?(s.desk&&s.desk.id===e.dataset.id&&(s.desk=null),f(`/studio/agents/${encodeURIComponent(e.dataset.dept)}/staff/${encodeURIComponent(e.dataset.id)}`,"DELETE").then(async()=>{s.doc=(await f("/studio")).doc,v(),b("已删除")}).catch(S)):void 0;if(n==="acc-edit")return s.staffEdit={dept:e.dataset.dept,id:e.dataset.id},v();if(n==="acc-edit-cancel")return s.staffEdit=null,v();if(n==="acc-edit-save"){const d={name:(p("#edit-name").value||"").trim(),account:(p("#edit-account").value||"").trim(),phone:(p("#edit-phone").value||"").trim(),title:(p("#edit-title").value||"").trim()};return!d.name||!d.account?b("姓名和账号要填",!0):f(`/studio/agents/${encodeURIComponent(e.dataset.dept)}/staff/${encodeURIComponent(e.dataset.id)}`,"POST",d).then(async()=>{s.doc=(await f("/studio")).doc,s.staffEdit=null,v(),b("员工资料已更新")}).catch(S)}if(n==="reset-pw"){const d=prompt(`给「${e.dataset.name||"账号"}」设置新密码（至少 6 位）`,"123456");if(!d)return;if(d.length<6)return b("密码至少 6 位",!0);const c=e.dataset.kind==="customer"?`/studio/customers/${encodeURIComponent(e.dataset.id)}/password`:`/studio/agents/${encodeURIComponent(e.dataset.dept)}/staff/${encodeURIComponent(e.dataset.id)}/password`;return f(c,"POST",{password:d}).then(async()=>{s.doc=(await f("/studio")).doc,v(),b("密码已重置")}).catch(S)}if(n==="add-rule")return A().rules.push({id:j("r_"),title:"",content:"",enabled:!0,tags:[]}),k(),v();if(n==="del-rule")return A().rules.splice(o,1),k(),v();if(n==="toggle-skill-edit"){const d=Number(e.dataset.i);return s.skillEdit=s.skillEdit===d?null:d,v()}if(n==="plugin-tab")return s.pluginTab=e.dataset.tab,s.skillEdit=null,v();if(n==="toggle-skill-gallery")return s.skillGallery=!s.skillGallery,v();if(n==="add-repo-skill"){const i=(p("#skill-repo-url")?.value||"").trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);return i?(A().skills.push({id:j("s_"),name:i[2],kind:"prompt",config:`来源：https://github.com/${i[1]}/${i[2]}
按仓库里的 SKILL.md / README 执行；先读说明，再按步骤做。`,enabled:!0}),k(),v()):b("填一个 GitHub 仓库地址，例如 https://github.com/anthropics/skills",!0)}if(n==="add-catalog-skill"){const d=Kt[Number(e.dataset.i)];return d?(A().skills.push({id:j("s_"),name:d.name,kind:"prompt",config:`来源：${d.url}
用途：${d.desc}
按该仓库 SKILL.md 的步骤执行；需要细节时先读仓库说明再动手。`,enabled:!0}),k(),v()):void 0}if(n==="refresh-local-skills")return Ot().catch(S);if(n==="assign-local-skill"){const d=A(),i=e.dataset.path||"",c=e.dataset.name||i;if(!d||!i)return;const m="file:"+i;return d.skills.some(r=>String(r.config||"").trim()===m)?b("这个技能已经分配了"):(d.skills.push({id:j("s_"),name:c,kind:"prompt",config:m,enabled:!0}),k(),b(`已把「${c}」分配给 ${d.name}`),ft().then(()=>Ot()))}if(n==="add-skill")return A().skills.push({id:j("s_"),name:"",kind:"prompt",config:"",enabled:!0}),k(),v();if(n==="del-skill")return A().skills.splice(o,1),k(),v();if(n==="add-step")return G().steps.push({id:j("st_"),name:"新步骤",kind:"task",agentId:s.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:s.doc.sqlProjects[0]?.id||"",sql:""}),k(),v();if(n==="del-step")return G().steps.splice(o,1),k(),v();if(n==="step-up"||n==="step-down"){const d=G(),i=n==="step-up"?o-1:o+1;return i<0||i>=d.steps.length?void 0:([d.steps[o],d.steps[i]]=[d.steps[i],d.steps[o]],k(),v())}if(n==="add-agent")return s.newAgent={mode:"pick"},P();if(n==="new-agent-close")return s.newAgent=null,P();if(n==="workbench-redesign"){const d=A();return d?(s.newAgent={mode:"wizard",editAgentId:d.id,layout:d.workbench?.layout||"three-pane",modules:d.workbench?.modules||["files","editor","chat"],previewTypes:d.workbench?.previewTypes||["txt","md","png","pdf"],customExt:""},P()):void 0}if(n==="new-agent-custom")return s.newAgent={mode:"wizard",layout:"three-pane",modules:["files","editor","chat"],previewTypes:["txt","md","png","pdf"],customExt:""},P();if(n==="new-agent-back")return s.newAgent={mode:"pick"},P();if(n==="new-agent-wizard-generate")return ea();if(n==="new-agent-preset"){const d=(s.doc.agents||[]).find(c=>c.id===e.dataset.id);if(!d)return b("预设部门不存在",!0);const i=JSON.parse(JSON.stringify(d));return i.id=j("ag_"),i.name=Lt(d.name),i.staff=[],i.enabled=!0,(!i.workbench||!i.workbench.template)&&(i.workbench=qt(i.id)),s.doc.agents.push(i),s.sel.agents=i.id,s.tab="agents",s.newAgent=null,k(),v()}if(n==="add-workflow"){const d={id:j("wf_"),name:"新工作流",description:"",trigger:"手动运行",enabled:!0,steps:[{id:j("st_"),name:"第一步",kind:"task",agentId:s.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:s.doc.sqlProjects[0]?.id||"",sql:""}],updatedAt:Date.now()};return s.doc.workflows.push(d),s.sel.workflows=d.id,k(),v()}if(n==="add-sql"){const d={id:j("sp_"),name:"新 SQL 项目",purpose:"",dialect:"sqlite",ddl:`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  at TEXT NOT NULL
);`,notes:`## 作用

## 怎么用

## 怎么写
`,tables:[],updatedAt:Date.now()};return s.doc.sqlProjects.push(d),s.sel.sql=d.id,s.schema=[],s.audit=[],k(),v()}if(n==="del-agent")return vt("agents",A().id);if(n==="del-workflow")return vt("workflows",G().id);if(n==="del-sql")return vt("sql",O().id);if(n==="run-workflow")return s.dirty&&!confirm("有未保存的修改，运行时用的是已保存的版本。继续？")?void 0:Dt(G().id);if(n==="run-selfcheck")return Dt("wf_agent_selfcheck");if(n==="refresh-schema"){await W(O().id),p("#schema").innerHTML=ut(O()),b("结构已刷新");return}if(n==="save-tables"){const d=O();return f("/studio/sql","POST",d).then(i=>{s.doc=i.doc,s.dirty=!1,b("字段说明已保存")}).catch(S)}if(n==="rebuild-sql"){const d=O();if(!confirm(`重建「${d.name}」：会删除库里所有数据，只保留 DDL。继续？`))return;try{const i=await f(`/studio/sql/${d.id}/rebuild`,"POST",{});s.schema=i.tables||[],s.consoleResult=null;const c=await f(`/studio/sql/${d.id}/audit`).catch(()=>({entries:[]}));s.audit=c.entries||[],v(),b("数据库已重建")}catch(i){b(i.message,!0)}return}if(n==="col-open"){s.editCol={table:e.dataset.table,name:e.dataset.col},s.addColFor=null,Q();return}if(n==="col-cancel"||n==="col-add-cancel"){s.editCol=null,s.addColFor=null,Q();return}if(n==="col-add-open"){s.addColFor=e.dataset.table,s.editCol=null,Q();return}if(n==="col-save"){const d=e.closest(".table-card"),i=d.querySelector(".edit-name").value.trim(),c=d.querySelector(".edit-type").value,m=d.querySelector(".edit-nn").checked,r=d.querySelector(".edit-purpose").value,u=e.dataset.table,g=e.dataset.col;if(!i)return b("字段名不能为空",!0);const h=!!s.schema.find($=>$.name===u)?.columns.find($=>$.name===g)?.pk;return V({action:"alter_column",table:u,column:g,new:{name:i,kind:c,notNull:m,pk:h,purpose:r}})}if(n==="col-drop"){const d=e.dataset.table,i=e.dataset.col;return confirm(`删除字段「${d}.${i}」？该列数据会丢失。`)?V({action:"drop_column",table:d,column:i}):void 0}if(n==="col-add-save"){const d=e.closest(".table-card"),i=d.querySelector(".new-name").value.trim(),c=d.querySelector(".new-type").value,m=d.querySelector(".new-nn").checked,r=d.querySelector(".new-purpose").value;return i?V({action:"add_column",table:e.dataset.table,column:{name:i,kind:c,notNull:m,pk:!1,purpose:r}}):b("字段名不能为空",!0)}if(n==="drop-table"){const d=e.dataset.table;return confirm(`删除表「${d}」？表结构和数据都会删掉。`)?V({action:"drop_table",table:d}):void 0}if(n==="table-add-open"){s.addTable=!0,s.editCol=null,s.addColFor=null,s.newTable={name:"",purpose:"",columns:[{name:"id",kind:"INTEGER",pk:!0,notNull:!1},{name:"",kind:"TEXT",pk:!1,notNull:!1}]},Q();return}if(n==="table-add-cancel"){s.addTable=!1,s.newTable=null,Q();return}if(n==="nt-add"){s.newTable.columns.push({name:"",kind:"TEXT",pk:!1,notNull:!1}),Q();return}if(n==="nt-del"){s.newTable.columns.splice(Number(e.dataset.i),1),Q();return}if(n==="table-add-save"){const d=s.newTable,i=(d?.name||"").trim(),c=(d?.columns||[]).map(m=>({...m,name:m.name.trim()})).filter(m=>m.name);return i?c.length?V({action:"add_table",table:i,purpose:d.purpose,columns:c}):b("至少要有一个字段",!0):b("表名不能为空",!0)}if(n==="exec-sql")return Qt()});async function H(){const t=await f("/studio/knowledge");s.kbList=t.data||[],(!s.kbSel||!s.kbList.some(a=>a.kb.id===s.kbSel))&&(s.kbSel=s.kbList[0]?.kb.id||null),s.kbSel&&await lt()}async function lt(){if(!s.kbSel){s.kbDocs=[],s.kbStats={};return}const t=await f(`/studio/knowledge/${encodeURIComponent(s.kbSel)}/docs`);s.kbDocs=t.docs||[],s.kbStats=t.stats||{}}function ht(){return s.kbList.find(t=>t.kb.id===s.kbSel)||null}function Xe(){const t=ht();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个知识库。每个知识库一个 SQLite 文件，存切片与向量。</div>';return}const a=t.kb,e=t.stats||s.kbStats||{},n=s.kbHits;p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(a.name)}</h1>
        <div class="sub">
          ${a.dim} 维 · ${l(a.model)} · ${l(a.api)} ·
          ${e.docs??s.kbStats.docs??0} 文档 /
          ${e.chunks??s.kbStats.chunks??0} 切片
        </div>
      </div>
      <div class="row">
        <button class="ghost danger" data-act="del-kb">删除库</button>
        <button class="primary" data-act="save-kb">保存配置</button>
      </div>
    </div>

    ${ma()}

    <div class="grid2">
      <div class="block">
        <header><h3>向量模型（只用于知识切片与检索）</h3><span class="hint">不参与对话；对话模型在「Agent 配置 → 对话模型接入」。不可用时退回本地哈希向量并标注来源</span></header>
        <label class="field"><span>名称</span><input id="k-name" type="text" value="${l(a.name)}" /></label>
        <label class="field" style="margin-top:8px"><span>用途</span><input id="k-purpose" type="text" value="${l(a.purpose)}" /></label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>接口</span>
            <select id="k-api">
              ${["ollama","openai","local"].map(i=>`<option value="${i}" ${a.api===i?"selected":""}>${i}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span>Base URL</span><input id="k-base" type="text" value="${l(a.baseUrl)}" placeholder="http://127.0.0.1:11434" /></label>
          <label class="field"><span>模型</span><input id="k-model" type="text" value="${l(a.model)}" placeholder="embeddinggemma-2:latest" /></label>
          <label class="field"><span>维度</span><input id="k-dim" type="number" min="64" max="3072" value="${a.dim}" /></label>
        </div>
        <label class="field" style="margin-top:8px"><span>API Key（留空表示本机 Ollama）</span><input id="k-key" type="password" value="${l(a.apiKey)}" autocomplete="off" /></label>
        <label class="field" style="margin-top:8px"><span>备注</span><textarea id="k-notes" rows="2">${l(a.notes)}</textarea></label>
        <div class="row" style="margin-top:10px">
          <button class="small danger" data-act="kb-reset">清空向量库</button>
          <span class="hint">${l(e.path||"")}</span>
        </div>
      </div>

      <div class="block">
        <header><h3>管理员交付的知识：切片入库</h3><span class="hint">粘贴或导入的文本只由「向量模型」切片与嵌入；先按段落聚合，再按上限硬切并保留重叠</span></header>
        <label class="field"><span>标题</span><input id="k-title" type="text" placeholder="如：产品与工况手册" /></label>
        <label class="field" style="margin-top:8px"><span>正文</span>
          <textarea id="k-text" rows="9" placeholder="粘贴手册、FAQ、口径……"></textarea>
        </label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>切片上限（字符）</span><input id="k-max" type="number" min="120" max="4000" value="600" /></label>
          <label class="field"><span>重叠（字符）</span><input id="k-overlap" type="number" min="0" max="400" value="80" /></label>
        </div>
        <div class="row" style="margin-top:10px">
          <button class="primary small" data-act="kb-ingest">切片并入库</button>
          ${s.kbIngest?`<span class="hint">${l(s.kbIngest)}</span>`:""}
        </div>
      </div>
    </div>

    <div class="block">
      <header><h3>文档</h3><span class="hint">删除会同时删掉该文档的全部切片</span>
        <span class="grow"></span>
        <input id="kb-search" class="search-box" type="text" placeholder="搜索文档标题 / 来源…" value="${l(s.kbSearch||"")}" />
        <button class="small" data-act="refresh-kb">刷新</button></header>
      ${s.kbDocs.length?`<table class="table"><thead><tr><th>标题</th><th>切片</th><th>模型</th><th>来源</th><th>时间</th><th></th></tr></thead><tbody>
              ${s.kbDocs.map(i=>`<tr class="kb-doc-row" data-search="${l([i.title,i.source,i.model].join(" "))}">
                    <td>${l(i.title)}</td>
                    <td>${i.chunks}</td>
                    <td class="mono">${l(i.model)}</td>
                    <td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis">${l(i.source)}</td>
                    <td class="mono">${l(i.at)}</td>
                    <td><button class="ghost danger small" data-act="kb-doc-del" data-doc="${l(i.id)}">删除</button></td>
                  </tr>`).join("")}
            </tbody></table>`:'<div class="empty">还没有文档。左侧粘贴内容后入库。</div>'}
      <div id="kb-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的文档。</div>
    </div>

    <div class="block">
      <header><h3>检索</h3><span class="hint">余弦相似度，按 topK 返回切片</span></header>
      <div class="row">
        <input id="k-query" type="text" style="flex:1" placeholder="如：矿卡 10L 怎么选" />
        <input id="k-topk" type="number" min="1" max="20" value="4" style="width:80px" />
        <button class="primary" data-act="kb-search">检索</button>
      </div>
      <div style="margin-top:10px">
        ${n?n.length?n.map(i=>`<div class="card">
                      <div class="row"><b>${l(i.title)}</b><span class="hint">片段 ${i.chunkIndex}</span>
                        <span class="grow"></span><span class="mono">score ${Number(i.score).toFixed(4)}</span></div>
                      <pre class="mono" style="white-space:pre-wrap;margin:8px 0 0">${l(i.text)}</pre>
                    </div>`).join(""):'<div class="empty">没有命中。换关键词或先入库。</div>':'<div class="hint">输入关键词后检索；未配置 Ollama 时会用本地哈希向量（结果可复现但语义较弱）。</div>'}
      </div>
    </div>
  `;const o=(i,c,m="input")=>{const r=p(i);r&&r.addEventListener(m,()=>{c(r)})};o("#k-name",i=>a.name=i.value),o("#k-purpose",i=>a.purpose=i.value),o("#k-api",i=>a.api=i.value,"change"),o("#k-base",i=>a.baseUrl=i.value),o("#k-model",i=>a.model=i.value),o("#k-dim",i=>a.dim=Number(i.value)||768),o("#k-key",i=>a.apiKey=i.value),o("#k-notes",i=>a.notes=i.value),E("[data-mem-row]").forEach(i=>{const c=(s.memoryReview?.items||[]).find(m=>m.id===i.dataset.memRow);c&&(i.querySelector("[data-mem-keep]")?.addEventListener("change",m=>{c.keep=m.target.checked}),i.querySelector("[data-mem-rank]")?.addEventListener("change",m=>{c.importance=m.target.value}),i.querySelector("[data-mem-cat]")?.addEventListener("input",m=>{c.category=m.target.value}),i.querySelector("[data-mem-kb]")?.addEventListener("change",m=>{c.knowledgeId=m.target.value}))});const d=p("#kb-search");d&&d.addEventListener("input",()=>{s.kbSearch=d.value;const i=d.value.trim().toLowerCase();let c=0;E(".kb-doc-row").forEach(r=>{const u=!i||(r.dataset.search||"").toLowerCase().includes(i);r.style.display=u?"":"none",u&&(c+=1)});const m=p("#kb-no-hit");m&&(m.style.display=i&&!c?"":"none")})}const Ve=[{id:"three-pane",name:"三栏",desc:"文件树 / 编辑器 / Agent 对话"},{id:"split",name:"双栏",desc:"工作区 / 对话，适合核价与审批"},{id:"editor-first",name:"编辑器优先",desc:"图纸与报告占主区，对话收起"},{id:"board-first",name:"看板优先",desc:"订单与物流看板在前，文件在侧"}],Vt=[["files","文件树"],["editor","编辑器"],["chat","Agent 对话"],["orders","订单"],["sql","SQL"],["approvals","审批"],["knowledge","知识库"],["monitor","监控"],["map","物流地图"],["terminal","终端"]],Ze=[["text","文本 / Markdown",["txt","md"]],["image","图片",["png","jpg","jpeg","webp","svg"]],["pdf","PDF · 阅读和复制",["pdf"]],["office","Office · 读写副本",["docx","xlsx","pptx"]],["data","CSV / JSON",["csv","json"]],["cad","CAD / 3D",["dwg","dxf","step","stp"]]];function qt(t){return{template:t||"custom",layout:"three-pane",modules:["files","editor","chat"],filePlugin:"builtin",previewTypes:["txt","md","png","pdf"],customExtensions:[],theme:"light",generatedBy:"fallback"}}function ta(t){const a=s.newAgent;t.classList.remove("hidden"),t.innerHTML=`
    <div class="modal-card workbench-wizard">
      <header class="modal-head">
        <div><h2>自定义部门工作台</h2><span class="hint">按布局、功能和文件预览组装。预览只打开沙箱副本。</span></div>
        <span class="grow"></span>
        <button class="ghost" data-act="new-agent-close">关闭</button>
      </header>
      <div class="modal-body">
        <section class="wizard-section">
          <h3><span>1</span>布局</h3>
          <div class="wizard-layouts">
            ${Ve.map(e=>`<label class="wizard-choice ${a.layout===e.id?"on":""}">
              <input type="radio" name="wb-layout" value="${e.id}" ${a.layout===e.id?"checked":""} />
              <b>${e.name}</b><span>${e.desc}</span>
            </label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>2</span>功能模块</h3>
          <div class="wizard-checks">
            ${Vt.map(([e,n])=>`<label><input type="checkbox" data-wb-module value="${e}" ${a.modules.includes(e)?"checked":""} /> ${n}</label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>3</span>文件预览插件</h3>
          <p class="hint">内置插件负责常见格式；要什么文件类型就勾什么，也可以在下面直接加扩展名。</p>
          <div class="wizard-checks">
            ${Ze.map(([e,n,o])=>`<label><input type="checkbox" data-wb-preview value="${o.join(",")}" ${o.some(d=>a.previewTypes.includes(d))?"checked":""} /> ${n}<small>${o.join(" / ")}</small></label>`).join("")}
          </div>
          <label class="field" style="margin-top:10px"><span>自定义扩展名（逗号分隔）</span>
            <input id="wb-custom-ext" type="text" value="${l(a.customExt||"")}" placeholder="例如：ofd, dwg, step, 7z" />
          </label>
        </section>
        <div class="wizard-note">生成后仍可在 Agent 配置页里改；文件预览插件会记录在工作台配置中。</div>
      </div>
      <div class="modal-foot">
        <button class="ghost" data-act="new-agent-back">返回预设</button>
        <span class="grow"></span>
        <button class="primary" data-act="new-agent-wizard-generate">管理员 Agent 生成并创建</button>
      </div>
    </div>`}async function ea(){const t=document.querySelector('input[name="wb-layout"]:checked')?.value||"three-pane",a=E("[data-wb-module]:checked").map(o=>o.value),e=E("[data-wb-preview]:checked").flatMap(o=>o.value.split(",")),n=(p("#wb-custom-ext")?.value||"").split(/[,，\s]+/).map(o=>o.trim().replace(/^\./,"").toLowerCase()).filter(Boolean);if(!a.length)return b("至少选一个功能模块",!0);try{const o=await f("/studio/workbench/generate","POST",{layout:t,modules:a,previewTypes:e,customExtensions:n,theme:"light"});if(s.newAgent?.editAgentId){const c=s.doc.agents.find(m=>m.id===s.newAgent.editAgentId);if(!c)throw new Error("当前 Agent 不存在");return c.workbench=o.workbench,s.newAgent=null,k(),v(),b("工作台已重新生成"),ft()}const d=(s.doc.agents||[]).find(c=>c.id!=="admin")||{},i=JSON.parse(JSON.stringify(d));i.id=j("ag_"),i.name=Lt("新 Agent"),i.role="",i.systemPrompt="",i.enabled=!0,i.rules=[],i.skills=[],i.staff=[],i.tools=[],i.workbench=o.workbench,i.provider&&(i.provider.apiKey=""),s.doc.agents.push(i),s.sel.agents=i.id,s.tab="agents",s.newAgent=null,k(),v(),b("管理员 Agent 已生成工作台")}catch(o){b(o.message,!0)}}function gt(t,a){const e=a?`管理员写下的职能是：${a}。`:"管理员还没有写具体职能。";return`你是清排智造的${t}助手。你是助手，不自称是现场的人。
职责：${e}只处理这个部门的事，只使用这次对话里已经给出的资料和记忆。
风险：编产品参数、价格、成本、报价或验收标准；把没写明的步骤说成已经确定；改其他部门的数据。
应对处理方法：资料或记忆里没有的写待确认，交给人。不改其他部门的源文件，不把插件说成已经上传到主机。
交流时的方式：短句。先结论，再依据。一次只问一个必要问题。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆。先对上已有内容再回答。对不上的不补。`}function $t(t){(t||document).querySelectorAll('input[type="date"], input[type="time"], input[type="datetime-local"]').forEach(a=>{a.lang="en-CA",!a.dataset.pickerBound&&(a.dataset.pickerBound="1",a.addEventListener("click",()=>{if(typeof a.showPicker=="function")try{a.showPicker()}catch{}}))})}function yt(t,a){const e=a==="user"?"user":"memory",n=a==="user"?"USER":"MEMORY",o=(t.rules||[]).find(d=>d.id===e||d.title===n);return o?o.content||"":a==="user"?"":(t.rules||[]).filter(d=>d.id!=="user"&&d.title!=="USER").map(d=>d.content).filter(Boolean).join(`
`)}function aa(t){const a=(o,d)=>({id:o,name:d,kind:"builtin",method:"GET",url:"",headers:"{}",body:"",timeoutMs:3e3,cacheTtlMs:0,enabled:!0});return(o=>o.map(([d,i])=>a(d,i)))({cs:[["bills.lookup","查账单"],["bills.write","改账单"],["chats.read","读聊天记录"],["memory.read","读部门记忆"],["parts.lookup","查零件价"],["catalog.search","查产品目录"]],finance:[["bills.lookup","查账单"],["chats.read","读聊天记录"],["memory.read","读部门记忆"]],procurement:[["bills.lookup","查账单"],["parts.lookup","查零件价"],["catalog.search","查产品目录"],["memory.read","读部门记忆"]],manufacturing:[["bills.lookup","查账单"],["faults.lookup","查故障"],["memory.read","读部门记忆"]],quality:[["bills.lookup","查账单"],["faults.lookup","查故障"],["memory.read","读部门记忆"]],delivery:[["bills.lookup","查账单"],["faults.lookup","查故障"],["chats.read","读聊天记录"],["memory.read","读部门记忆"]],warehouse:[["bills.lookup","查账单"],["parts.lookup","查零件价"],["memory.read","读部门记忆"]],hr:[["chats.read","读聊天记录"],["memory.read","读部门记忆"],["clock","当前时间"]],rd:[["bills.lookup","查账单"],["catalog.search","查产品目录"],["memory.read","读部门记忆"]],it:[["memory.read","读部门记忆"],["clock","当前时间"]],admin:[["chats.read","读聊天记录"],["memory.read","读部门记忆"],["bills.lookup","查账单"]]}[t]||[["memory.read","读部门记忆"],["bills.lookup","查账单"],["clock","当前时间"]])}function Zt(t){const a=(s.doc.agents||[]).find(n=>n.id!=="admin")||{},e=JSON.parse(JSON.stringify(a));return e.id=t.id,e.name=t.name,e.role=t.role,e.systemPrompt=t.prompt,e.enabled=!0,e.rules=[{id:"memory",title:"MEMORY",content:`先给结论。资料里没有的数字、价格、交期和验收标准写待确认，不补。
改价、过账、发布插件、改部门源文件，都交给人。`,enabled:!0,tags:[]},{id:"user",title:"USER",content:"",enabled:!0,tags:[]}],e.staff=[],e.skills=(e.skills||[]).filter(n=>!["s_docx","s_ppt","s_excel","s_sql","s_office"].includes(n.id)),e.tools=aa(t.id),e.temperature=.3,e.model=e.model||"deepseek-chat",e.provider&&(e.provider.apiKey="",e.provider.model=e.provider.model||"deepseek-chat",e.provider.temperature=.3),(!e.workbench||!e.workbench.template)&&(e.workbench=qt(t.id)),e.context&&(e.context.instructions=t.role,String(t.id).startsWith("ag_")&&(e.context.knowledgeIds=[])),e}async function sa(){const t=s.hire;if(t?.jobId==="new")return na();const a=et.find(n=>n.id===t?.jobId);if(!a)return b("先选一个职位",!0);const e={name:(p("#hire-name")?.value||"").trim(),account:(p("#hire-account")?.value||"").trim(),phone:(p("#hire-phone")?.value||"").trim(),title:(p("#hire-title")?.value||"").trim()||a.title,password:(p("#hire-password")?.value||"").trim()||"123456"};if(!e.name||!e.account)return b("姓名和账号要填",!0);if(e.password.length<6)return b("初始口令至少 6 位",!0);try{const n=(s.doc.agents||[]).find(o=>o.id===a.id);if(!n){const o=await f("/studio/agents","POST",Zt(a));s.doc=o.doc}await f(`/studio/agents/${encodeURIComponent(a.id)}/staff`,"POST",e),s.doc=(await f("/studio")).doc,s.hire=null,v(),b(n?`已新增 ${e.name}，账号写进已有的 ${a.name} Agent`:`已新增 ${e.name}，并按这个职位的提示词新建了 ${a.name} Agent`)}catch(n){b(n.message,!0)}}async function na(){const t=s.hire,a=(p("#hire-dept-name")?.value||t.deptName||"").trim(),e=(p("#hire-dept-role")?.value||t.deptRole||"").trim(),n={name:(p("#hire-name")?.value||"").trim(),account:(p("#hire-account")?.value||"").trim(),phone:(p("#hire-phone")?.value||"").trim(),title:(p("#hire-title")?.value||"").trim()||a,password:(p("#hire-password")?.value||"").trim()||"123456"};if(!a)return b("部门名称要填",!0);if(!n.name||!n.account)return b("姓名和账号要填",!0);if(n.password.length<6)return b("初始口令至少 6 位",!0);const o={id:j("ag_"),name:Lt(a),role:e||a,title:n.title,prompt:gt(a,e)};try{const d=await f("/studio/agents","POST",Zt(o));s.doc=d.doc,await f(`/studio/agents/${encodeURIComponent(o.id)}/staff`,"POST",n),s.doc=(await f("/studio")).doc,s.hire=null,v(),b(`已新增 ${n.name}，并新建了 ${o.name} Agent`)}catch(d){b(d.message,!0)}}function la(t){const a=s.hire,e=et.find(o=>o.id===a.jobId),n=e&&(s.doc?.agents||[]).some(o=>o.id===e.id);t.classList.remove("hidden"),t.innerHTML=`
    <div class="modal-card preset-modal">
      <header class="modal-head">
        <div><h2>新增员工</h2><span class="hint">先选职位，或新建一个部门 Agent，再填账号。</span></div>
        <span class="grow"></span>
        <button class="ghost" type="button" data-act="staff-hire-close">关闭</button>
      </header>
      <div class="modal-body">
        <div class="preset-grid">
          ${et.map(o=>`<button class="preset-card ${o.id===a.jobId?"on":""}" type="button" data-act="staff-hire-job" data-id="${l(o.id)}">
            <span class="preset-mark">${l(o.name.slice(0,1))}</span>
            <b>${l(o.name)}</b>
            <span>${l(o.role)}</span>
          </button>`).join("")}
          <button class="preset-card custom ${a.jobId==="new"?"on":""}" type="button" data-act="staff-hire-job" data-id="new">
            <span class="preset-mark">+</span>
            <b>新部门</b>
            <span>新建一个部门 Agent</span>
          </button>
        </div>
        ${a.jobId==="new"?`
          <div class="hire-form">
            <label class="field"><span>部门名称</span><input id="hire-dept-name" value="${l(a.deptName||"")}" placeholder="例如：仓储" /></label>
            <label class="field"><span>职能</span><input id="hire-dept-role" value="${l(a.deptRole||"")}" placeholder="这个部门做什么" /></label>
            <label class="field"><span>姓名</span><input id="hire-name" value="${l(a.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${l(a.account)}" placeholder="如 cs01" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${l(a.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${l(a.title)}" placeholder="职务" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${l(a.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>新部门的提示词</h3><span class="hint">按部门名称和职能生成。含职责、风险、应对处理方法、交流时的方式和回顾。</span></header>
            <pre class="hire-prompt">${l(gt(a.deptName||"这个部门",a.deptRole||""))}</pre>
          </div>`:e?`
          <div class="hire-form">
            <label class="field"><span>姓名</span><input id="hire-name" value="${l(a.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${l(a.account)}" placeholder="如 cs03" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${l(a.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${l(a.title)}" placeholder="${l(e.title)}" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${l(a.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>${l(e.name)}的提示词</h3><span class="hint">${n?"这个职位已有 Agent。新账号归到它，不覆盖它现在的提示词。":"这个职位还没有 Agent。保存时按这段提示词新建，再把账号加进去。"}</span></header>
            <pre class="hire-prompt">${l(e.prompt)}</pre>
          </div>`:'<p class="hint" style="margin-top:12px">选中一个职位后填写员工信息。</p>'}
      </div>
      <div class="modal-foot">
        <span class="hint">默认口令 123456。电话也可以当登录账号。不编产品参数、价格或验收标准。</span>
        <span class="grow"></span>
        <button class="primary" type="button" data-act="staff-hire-save" ${e||a.jobId==="new"?"":"disabled"}>${a.jobId==="new"?"创建部门 Agent 和账号":n?"新增到这个 Agent":"创建账号和 Agent"}</button>
      </div>
    </div>`,[["hire-name","name"],["hire-account","account"],["hire-phone","phone"],["hire-title","title"],["hire-password","password"],["hire-dept-name","deptName"],["hire-dept-role","deptRole"]].forEach(([o,d])=>{const i=p("#"+o);i&&i.addEventListener("input",()=>{if(s.hire&&(s.hire[d]=i.value,s.hire.jobId==="new"&&(d==="deptName"||d==="deptRole"))){const c=document.querySelector(".hire-prompt");c&&(c.textContent=gt(s.hire.deptName||"这个部门",s.hire.deptRole||""))}})}),a.jobId==="new"?p("#hire-dept-name")?.focus():e&&p("#hire-name")?.focus()}function P(){const t=p("#modal");if(!t)return;if(s.fileNodeModal)return ze(t);if(s.hire)return la(t);if(s.newAgent){if(s.newAgent.mode==="wizard")return ta(t);const e=(s.doc.agents||[]).filter(n=>n.id!=="admin");t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card preset-modal">
        <header class="modal-head">
          <div><h2>新建 Agent</h2><span class="hint">先选一个部门预设，或从空白 Agent 开始</span></div>
          <span class="grow"></span>
          <button class="ghost" data-act="new-agent-close">关闭</button>
        </header>
        <div class="modal-body">
          <div class="preset-grid">
            ${e.map(n=>`<button class="preset-card" data-act="new-agent-preset" data-id="${l(n.id)}" type="button">
                  <span class="preset-mark">${l((n.name||"A").slice(0,1))}</span>
                  <b>${l(n.name)}</b>
                  <span>${l(n.role||"未写职能")}</span>
                  <em>记忆 ${yt(n,"memory").trim()?"已写":"空"} · ${n.skills.length} 技能 · ${n.tools?.length||0} 工具</em>
                  <small>工作台：${l(n.workbench?.layout||"三栏")} · ${(n.workbench?.modules||[]).length||0} 个模块 · ${(n.workbench?.previewTypes||[]).length||0} 种预览</small>
                </button>`).join("")}
            <button class="preset-card custom" data-act="new-agent-custom" type="button">
              <span class="preset-mark">+</span>
              <b>自定义</b>
              <span>从空白开始</span>
              <em>不复制任何规则、技能和工具</em>
              <small>直接进入现有的 Agent 配置页</small>
            </button>
          </div>
        </div>
        <div class="modal-foot"><span class="hint">预设只是模板，创建后仍可在配置页修改。</span></div>
      </div>`;return}if(s.optimize){const e=s.optimize;t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card">
        <header class="modal-head">
          <h2>加工结果 · ${e.kind==="rule"?"规则":e.kind==="skill"?"技能":"提示词"}</h2>
          <span class="hint">${l(e.provider)} · ${e.ms} ms · 评分 ${e.scoreBefore} → ${e.scoreAfter}</span>
          <span class="grow"></span>
          <button class="ghost" data-act="opt-close">关闭</button>
          <button class="primary" data-act="opt-apply">应用到表单</button>
        </header>
        <div class="modal-body grid2">
          <div class="block"><header><h3>原文</h3></header><pre class="mono opt-pre">${l(e.before||"（空）")}</pre></div>
          <div class="block"><header><h3>加工后（可再改）</h3></header>
            <textarea id="opt-after" class="opt-after" rows="16">${l(e.after)}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          ${e.notes.map(o=>`<span class="chip">${l(o)}</span>`).join("")}
        </div>
      </div>`;const n=p("#opt-after");n&&n.addEventListener("input",()=>s.optimize.after=n.value);return}function a(e){if(!e.provider)return"";const n=e.cache?.hit?`缓存命中 · ${e.latencyMs||0} ms`:`${e.provider.used?"模型":"兜底"} · ${l(e.provider.model)} · ${e.latencyMs||0} ms · 上下文 ${e.contextChars||0} 字`,o=e.knowledge?.queried?e.knowledge.hits?` · 知识库 ${e.knowledge.hits} 条`:" · 知识库未命中":"";return`<div class="msg-meta">${n}${o}</div>`}if(s.chat.open){const e=A();t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card chat-card">
        <header class="modal-head">
          <h2>试运行 · ${l(e?e.name:"")}</h2>
          <span class="hint">提示词 + 规则 + 技能 + 检索片段 + 工具结果 → 供应商</span>
          <span class="grow"></span>
          <button class="ghost" data-act="close-chat">关闭</button>
        </header>
        <div class="chat-log" id="chat-log">
          ${s.chat.messages.length?s.chat.messages.map(d=>{if(d.role==="user")return`<div class="msg me">${l(d.content)}</div>`;const i=d.meta||{};return`<div class="msg bot ${d.error?"err":""}">
                      <div class="msg-body md">${d.error?l(d.content):de(d.content)}</div>
                      ${i.sources?.length?`<div class="msg-meta">来源：${i.sources.map(c=>`<span class="chip">${l(c.title)} · ${Number(c.score).toFixed(3)}</span>`).join("")}</div>`:""}
                      ${i.tools?.length?`<div class="msg-meta">工具：${i.tools.map(c=>`<span class="chip ${c.ok?"":"bad"}">${l(c.name)} · ${c.ms} ms${c.cached?" · 缓存":""}</span>`).join("")}</div>`:""}
                      ${a(i)}
                    </div>`}).join(""):'<div class="empty">问一句试试：矿卡 10L 怎么选？</div>'}
          ${s.chat.loading?'<div class="msg bot"><div class="msg-body muted">思考中…</div></div>':""}
        </div>
        <div class="chat-input">
          <textarea id="chat-input" rows="2" placeholder="Ctrl+Enter 发送">${l(s.chat.draft)}</textarea>
          <button class="primary" data-act="send-chat" ${s.chat.loading?"disabled":""}>发送</button>
        </div>
      </div>`;const n=p("#chat-input");n&&(n.addEventListener("input",()=>s.chat.draft=n.value),n.addEventListener("keydown",d=>{d.key==="Enter"&&(d.ctrlKey||d.metaKey)&&(d.preventDefault(),te())}),n.focus());const o=p("#chat-log");o&&(o.scrollTop=o.scrollHeight);return}t.classList.add("hidden"),t.innerHTML=""}async function bt(t,a=-1){const e=A();if(!e)return;let n="";t==="prompt"?n=e.systemPrompt:t==="rule"?n=e.rules[a]?.content||e.rules[a]?.title||"":n=e.skills[a]?.config||e.skills[a]?.name||"";try{b("加工中…");const d=(await f("/studio/optimize","POST",{kind:t,text:n,agentId:e.id,provider:e.provider})).result;s.optimize={...d,kind:t,index:a},v()}catch(o){b(o.message,!0)}}function ia(){const t=s.optimize,a=A();!t||!a||(t.kind==="prompt"&&(a.systemPrompt=t.after),t.kind==="rule"&&a.rules[t.index]&&(a.rules[t.index].content=t.after),t.kind==="skill"&&a.skills[t.index]&&(a.skills[t.index].config=t.after),s.optimize=null,k(),v(),b("已应用，记得保存 Agent"))}function Nt(t){const a=s.providerModels;return!a||a.agentId!==t.id||!a.models.length?"":a.models.map(e=>{const n=e.id===t.provider.model?" on":"",o=e.detail&&e.detail!=="system"?`<small>${l(e.detail)}</small>`:"";return`<button type="button" class="chip${n}" data-act="pick-model" data-id="${l(e.id)}">${l(e.id)}${o}</button>`}).join("")}async function da(){const t=A(),a=p("#prov-result");if(!(!t||!a)){a.textContent="正在读取模型…",a.className="hint";try{const n=(await f(`/studio/agents/${t.id}/provider/models`,"POST",{provider:t.provider})).result||{};if(!n.ok)throw new Error(n.error||"没有读到模型");const o=Array.isArray(n.models)?n.models:[];s.providerModels={agentId:t.id,models:o};const d=p("#model-suggest");d&&(d.innerHTML=o.map(c=>`<option value="${l(c.id)}"></option>`).join(""));const i=p("#prov-models");i&&(i.innerHTML=Nt(t)),a.textContent=`读到 ${n.count||o.length} 个模型`,a.className="hint ok"}catch(e){a.textContent=`失败：${e.message}`,a.className="hint bad"}}}function oa(t){const a=A();if(!a||!t)return;a.provider.model=t,a.model=t;const e=p("#p-model");e&&(e.value=t);const n=p("#a-model");n&&(n.value=t);const o=document.querySelector("#panel .panel-head .sub");o&&(o.textContent=`${a.role||"未写职能"} · ${t} · 温度 ${a.temperature}`);const d=p("#prov-models");d&&(d.innerHTML=Nt(a)),k()}async function ra(){const t=A(),a=p("#prov-result");if(!(!t||!a)){a.textContent="测试中…";try{const n=(await f(`/studio/agents/${t.id}/provider/test`,"POST",{provider:t.provider})).result;a.textContent=n.ok?`连接正常 · ${n.ms} ms · ${n.model}`:`失败：${n.error}`,a.className=n.ok?"hint ok":"hint bad"}catch(e){a.textContent=`失败：${e.message}`,a.className="hint bad"}}}async function ca(){const t=A(),a=p("#tool-out");if(!t||!a)return;const e=(p("#tool-input")?.value||"").trim();a.textContent="执行中…";try{const o=(await f(`/studio/agents/${t.id}/tools/run`,"POST",{input:e,tools:t.tools})).tools||[];a.innerHTML=o.map(i=>`<span class="chip ${i.ok?"":"bad"}">${l(i.name)} · ${i.status||"-"} · ${i.ms} ms${i.cached?" · 缓存":""}</span>`).join(" "),s.toolRuns=o;const d=o[0];d&&(a.innerHTML+=`<pre class="mono" style="white-space:pre-wrap;margin:6px 0 0">${l(d.body||d.error)}</pre>`)}catch(n){a.textContent=`失败：${n.message}`}}async function te(){const t=A();if(!t||s.chat.loading)return;const a=(s.chat.draft||"").trim();if(a){s.chat.messages.push({role:"user",content:a}),s.chat.draft="",s.chat.loading=!0,v();try{const e=await f(`/studio/agents/${t.id}/chat`,"POST",{message:a});s.chat.messages.push({role:"assistant",content:e.answer,meta:e})}catch(e){s.chat.messages.push({role:"assistant",content:`请求失败：${e.message}`,error:!0})}s.chat.loading=!1,v()}}async function pa(){const t=ht()?.kb;if(t)try{await f("/studio/knowledge","POST",t),await H(),v(),b("知识库已保存")}catch(a){b(a.message,!0)}}const ua=[["cs","客服"],["finance","财务"],["procurement","采购"],["manufacturing","制造"],["delivery","交付"]];function ma(){const t=s.memoryReview,a=s.kbList.map(n=>n.kb),e=t?.items||[];return`<div class="block">
    <header><h3>部门记忆筛选</h3><span class="hint">Agent 先标重要性和分类，管理员再勾选。只有勾中的才会切片写入指定知识库。</span></header>
    <div class="row">
      <label class="field"><span>部门</span>
        <select id="mem-dept">
          ${ua.map(([n,o])=>`<option value="${n}" ${(s.memoryDept||"cs")===n?"selected":""}>${o}</option>`).join("")}
        </select>
      </label>
      <button class="primary small" data-act="memory-review" type="button">请该部门 Agent 初判</button>
    </div>
    <p class="hint">模型只做初判。没调用模型，或没有按条目给出判断时，全部保持未判断。未判断和不重要的默认不勾选。正文开头会带上参考摘录说明。</p>
    ${t?`<p class="hint">${l(t.note||"")}</p>`:""}
    ${e.length?`<div style="overflow:auto"><table class="table"><thead><tr><th>留下</th><th>记忆</th><th>初判</th><th>分类</th><th>写入</th><th>原文</th></tr></thead><tbody>
            ${e.map(n=>{const o=a.some(d=>d.id===n.knowledgeId)?n.knowledgeId:s.kbSel||a[0]?.id||"";return`<tr data-mem-row="${l(n.id)}">
                  <td><input type="checkbox" data-mem-keep ${n.keep?"checked":""} /></td>
                  <td>${l(n.key)}</td>
                  <td><select data-mem-rank>
                    ${["重要","不重要","未判断"].map(d=>`<option ${n.importance===d?"selected":""}>${d}</option>`).join("")}
                  </select></td>
                  <td><input data-mem-cat type="text" maxlength="16" value="${l(n.category||"")}" placeholder="未分类" /></td>
                  <td><select data-mem-kb>
                    ${a.map(d=>`<option value="${l(d.id)}" ${d.id===o?"selected":""}>${l(d.name)}</option>`).join("")}
                  </select></td>
                  <td><div style="max-height:140px;overflow:auto;white-space:pre-wrap">${l(n.content)}</div></td>
                </tr>`}).join("")}
          </tbody></table></div>
          <div class="row" style="margin-top:10px"><button class="primary small" data-act="memory-apply" type="button">按勾选切片写入</button></div>`:""}
  </div>`}async function ha(){const t=p("#mem-dept")?.value||s.memoryDept||"cs";s.memoryDept=t;const a=s.kbList.map(e=>({id:e.kb.id,name:e.kb.name}));try{b("正在请该部门 Agent 初判…");const e=await fetch("/api/admin/memory/review",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:t,libraries:a})}),n=await e.json().catch(()=>({}));if(!e.ok)throw new Error(n.message||"初判没有完成");n.items=(n.items||[]).map(o=>({...o,keep:o.importance==="重要"})),s.memoryReview=n,v(),b(n.note||"初判已列出")}catch(e){b(e.message,!0)}}async function va(){if(!s.memoryReview)return b("先请 Agent 初判",!0);const t=new Map;E("[data-mem-row]").forEach(e=>{if(!e.querySelector("[data-mem-keep]")?.checked)return;const o=e.querySelector("[data-mem-kb]")?.value||"",d=(e.querySelector("[data-mem-cat]")?.value||"").trim(),i=e.querySelector("[data-mem-rank]")?.value||"";t.has(o)||t.set(o,[]),t.get(o).push({id:e.dataset.memRow,category:d,rank:i})});const a=[...t.entries()].map(([e,n])=>({knowledgeId:e,items:n}));if(!a.length)return b("先勾选要留下的记忆",!0);try{b("正在切片写入所选知识库…");const e=await fetch("/api/admin/memory/apply",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:s.memoryReview.dept||s.memoryDept,groups:a,maxChars:Number(p("#k-max")?.value)||600,overlap:Number(p("#k-overlap")?.value)||80})}),n=await e.json().catch(()=>({}));if(!e.ok)throw new Error(n.message||"没有写入");const o=n.written||[];s.kbSel=o[0]?.knowledgeId||s.kbSel,s.memoryReview=null,await H(),v();const d=o.map(i=>`${i.chunks} 片 · ${i.source||"已写入"}`).join("，");b(d?`已切片写入：${d}`:"已写入")}catch(e){b(e.message,!0)}}async function ba(){const t=ht()?.kb;if(!t)return;const a=(p("#k-title")?.value||"").trim(),e=(p("#k-text")?.value||"").trim();if(!e)return b("正文不能为空",!0);const n=Number(p("#k-max")?.value)||600,o=Number(p("#k-overlap")?.value)||80;try{b("切片与嵌入中…");const d=await f(`/studio/knowledge/${encodeURIComponent(t.id)}/ingest`,"POST",{title:a||"未命名文档",text:e,maxChars:n,overlap:o,allowFallback:!0});s.kbIngest=`已入库 ${d.result.chunks} 片 / ${d.result.dim} 维 · ${d.result.source} · ${d.result.ms} ms`,await H(),v(),b(`已入库 ${d.result.chunks} 片，共 ${s.kbStats.chunks||0} 片`)}catch(d){b(d.message,!0)}}async function fa(){const t=ht()?.kb;if(!t)return;const a=(p("#k-query")?.value||"").trim();if(!a)return b("检索词不能为空",!0);const e=Number(p("#k-topk")?.value)||4;try{const n=await f(`/studio/knowledge/${encodeURIComponent(t.id)}/search`,"POST",{query:a,topK:e,allowFallback:!0});s.kbHits=n.hits||[],v()}catch(n){b(n.message,!0)}}document.addEventListener("change",t=>{t.target?.id==="affair-kind"&&Gt()});const I=p("#studio-settings-dialog"),F=p("#studio-ops-dialog");let rt=!1;function M(t,a){t&&t.classList.toggle("hidden",!a)}function ga(){const t=ct(),a=p("[data-studio-remember]"),e=p("[data-studio-home]");a&&(a.checked=t.rememberDevice!==!1),e&&(e.value=t.home),E("[name=studio-layout]").forEach(d=>{d.checked=d.value===t.layout});const n=p("[data-studio-set-name]"),o=p("[data-studio-set-title]");n&&(n.textContent=p("[data-me-name]")?.textContent||"管理员"),o&&(o.textContent=p("[data-me-title]")?.textContent||"管理台")}function _t(t,a){const e=t&&t.length>=16?t.slice(5,16).replace("T"," "):t||"";return`<div class="ops-row"><span>${l(e)}</span>${l(a)}</div>`}async function ee(){const t=p("[data-studio-logs]"),a=p("[data-studio-feedback-list]");try{const e=await fetch("/api/ops/logs",{credentials:"same-origin"}),n=await e.json().catch(()=>({}));if(!e.ok)throw new Error(n.message||"日志还读不到");const o=rt?"":s.doc?.settings?.deptId||"",d=m=>rt||!o||m.dept===o,i=(n.logs||[]).filter(d),c=(n.feedback||[]).filter(d);t&&(t.innerHTML=i.length?i.map(m=>_t(m.at,m.dept?`${m.dept} · ${m.message}`:m.message)).join(""):'<p class="ops-empty">还没有日志。</p>'),a&&(a.innerHTML=c.length?c.map(m=>_t(m.at,m.detail?`${m.title}：${m.detail}`:m.title)).join(""):'<p class="ops-empty">还没有发给 IT 的反馈。</p>')}catch(e){t&&(t.textContent=e.message)}}p("#studio-settings")?.addEventListener("click",async()=>{try{rt=((await f("/auth/me")).user||{}).role==="owner"}catch{rt=!1}ga(),M(I,!0),p("#studio-settings")?.setAttribute("aria-expanded","true")});E("[data-studio-settings-close]").forEach(t=>t.addEventListener("click",()=>{M(I,!1),p("#studio-settings")?.setAttribute("aria-expanded","false")}));I?.addEventListener("click",t=>{t.target===I&&(M(I,!1),p("#studio-settings")?.setAttribute("aria-expanded","false"))});p("[data-studio-open-ops]")?.addEventListener("click",()=>{M(I,!1),M(F,!0),ee()});E("[data-studio-ops-close]").forEach(t=>t.addEventListener("click",()=>{M(F,!1),M(I,!0)}));F?.addEventListener("click",t=>{t.target===F&&(M(F,!1),M(I,!0))});p("[data-studio-feedback]")?.addEventListener("submit",async t=>{t.preventDefault();const a=t.currentTarget,e=p("[data-studio-ops-note]"),n=new FormData(a);e&&(e.textContent="");try{const o=await fetch("/api/ops/feedback",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({title:String(n.get("title")||""),detail:String(n.get("detail")||"")})}),d=await o.json().catch(()=>({}));if(!o.ok)throw new Error(d.message||"反馈没有发给 IT");a.reset(),e&&(e.textContent="已发给 IT。"),ee()}catch(o){e&&(e.textContent=o.message)}});p("[data-studio-remember]")?.addEventListener("change",t=>{const a=ct(),e=t.target.checked;wt({...a,rememberDevice:e}),fetch("/api/v1/auth/remember",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({remember:e})}).catch(()=>{})});p("[data-studio-home]")?.addEventListener("change",t=>{const a=ct();wt({...a,home:t.target.value})});E("[name=studio-layout]").forEach(t=>{t.addEventListener("change",()=>{if(!t.checked)return;const a=ct();wt({...a,layout:t.value})})});document.addEventListener("keydown",t=>{if(t.key==="Escape"){if(F&&!F.classList.contains("hidden")){M(F,!1),M(I,!0);return}I&&!I.classList.contains("hidden")&&(M(I,!1),p("#studio-settings")?.setAttribute("aria-expanded","false"))}});p("#studio-logout")?.addEventListener("click",async()=>{await fetch("/api/v1/auth/logout",{method:"POST",credentials:"same-origin"}),location.replace("/login/?role=employee")});ce();function Z(t){return"¥"+Math.round(t).toLocaleString("zh-CN")}function U(t,a,e){const n=a?.value,o=n==null?"暂无数据":e?e(n):String(n),d=a?.dataKind||"统计";return`<div class="stat"><b>${L(o)}</b><span>${L(t)}</span><span class="tag">${L(d)}</span></div>`}function nt(t,a,e){const n=Object.entries(e).map(([o,d])=>{const i=a?.[o],c=i?.value===null||i?.value===void 0,m=c?"暂无数据":typeof i?.value=="number"?String(i.value):String(i?.value??"暂无数据");return`<div class="step-line"><span>${L(d)}</span><span class="grow"></span><b>${L(m)}</b><span class="tag ${c?"amber":"green"}">${L(i?.dataKind||(c?"暂无数据":"统计"))}</span></div>`}).join("");return`<div class="block"><header><h3>${L(t)}</h3><span class="hint">缺失数据统一显示「暂无数据」，不推算、不补零</span></header><div class="run-card">${n}</div></div>`}function $a(t){return t==="critical"||t==="high"?"red":t==="medium"?"amber":"green"}function ya(t){const a=t.risk.tiers||{},e=t.approvals.pendingList.length?t.approvals.pendingList.map(u=>`<div class="step-line">
            <span class="tag ${$a(u.tierId)}">${L(u.tier)} · ${L(u.score)} 分</span>
            <b>${L(u.id)}</b><span>${L(u.title)}</span>
            <span class="tag">分流：${L(u.route)}</span>
            <span class="grow"></span>
            <span class="muted">${L(u.orderId)}${u.amount?" · "+L(Z(u.amount)):" · 非资金类"}</span>
          </div>`).join(""):'<div class="empty">当前没有待审批事项。</div>',n=t.departments.map(u=>`<tr>
        <td><b>${L(u.name)}</b></td>
        <td>${L(u.stages.join(" / ")||"—")}</td>
        <td>${u.orders}</td>
        <td>${u.orderAmount?L(Z(u.orderAmount)):"—"}</td>
        <td>${u.pendingApprovals}</td>
        <td>${u.highRiskApprovals.length?`<span class="tag red">${u.highRiskApprovals.length}</span>`:"0"}</td>
        <td>${u.messages}</td>
        <td>${u.events}</td>
      </tr>`).join(""),o=t.orders.byStatus.map(u=>`<span class="tag">${L(u.label)} ${u.count} 张 · ${L(Z(u.amount))}</span>`).join(" "),d=t.approvals.byRoute.map(u=>`<span class="tag">${L(u.name)} 待办 ${u.pending}</span>`).join(" "),i=t.ai.basis.map(u=>`<li>${L(u)}</li>`).join(""),c=t.ai.risks.map(u=>`<li>${L(u)}</li>`).join(""),m=t.ai.suggestions.map(u=>`<li>${L(u)}</li>`).join(""),r=t.missing.map(u=>`<li>${L(u)}</li>`).join("");return`
    <div class="panel-head">
      <div>
        <h1>经营驾驶舱</h1>
        <div class="sub">只读汇总：经营指标、部门运行、订单与审批、风险与 Agent 运行。不提供任何业务修改入口。</div>
      </div>
      <div class="actions">
        <span class="tag green">只读</span>
        <span class="tag">生成于 ${L(new Date(t.generatedAt).toLocaleString("zh-CN"))}</span>
        <button class="ghost" type="button" data-cockpit-refresh>刷新</button>
      </div>
    </div>

    <div class="stats">
      ${U("订单总数 · 真实数据",t.kpis.orders)}
      ${U("订单总额 · 统计口径",t.kpis.orderAmount,Z)}
      ${U("未完结订单",t.kpis.openOrders)}
      ${U("待审批事项",t.kpis.pendingApprovals)}
      ${U("高风险及以上待审批",t.kpis.highRiskPending)}
      ${U("交接记录",t.kpis.handoffs)}
      ${U("Agent 运行记录",t.kpis.agentRuns)}
      ${U("对话消息",t.kpis.messages)}
    </div>

    <div class="block" data-cockpit-ai>
      <header><h3>AI 经营分析（辅助）</h3><span class="hint">${L(t.ai.dataKind)} · 来源 ${L(t.ai.source)} · ${t.ai.advisory?"只读、只汇总，不审批、不改单、不动资金":""}</span></header>
      <div class="run-card">
        <p>${L(t.ai.summary)}</p>
        <div class="grid2">
          <div><b>数据依据</b><ul>${i}</ul></div>
          <div><b>风险提示</b><ul>${c}</ul><b>建议</b><ul>${m}</ul></div>
        </div>
        <p class="small faint">${L(t.ai.note)}</p>
      </div>
    </div>

    <div class="block">
      <header><h3>部门运行</h3><span class="hint">按流程当前环节归属统计；审批按分流方向统计；数据口径：统计</span></header>
      <div class="run-card" style="overflow-x:auto">
        <table class="table">
          <thead><tr><th>部门</th><th>当前负责环节</th><th>订单</th><th>订单金额</th><th>待审批</th><th>高风险</th><th>消息</th><th>交接事件</th></tr></thead>
          <tbody>${n}</tbody>
        </table>
      </div>
    </div>

    <div class="block">
      <header><h3>订单与审批</h3><span class="hint">订单 ${t.orders.total} 张 · 合计 ${L(Z(t.orders.amount))}（统计口径，不等于会计口径）</span></header>
      <div class="run-card">
        <div>${o}</div>
        <div style="margin-top:8px">${d} <span class="tag">已通过 ${t.approvals.approved}</span> <span class="tag">已驳回 ${t.approvals.rejected}</span></div>
      </div>
    </div>

    <div class="block">
      <header><h3>风险与待审批</h3><span class="hint">100 分制六维度初筛：低 ${a.low||0} · 中 ${a.medium||0} · 高 ${a.high||0} · 重大 ${a.critical||0}；仅作人工审批辅助</span></header>
      <div class="run-card">${e}</div>
      <p class="small faint">${L(t.risk.method)}</p>
    </div>

    ${nt("财务管理",t.finance,{orderAmount:"订单金额（统计口径）",receivables:"应收 / 回款",ledger:"财务总账"})}
    ${nt("采购与仓储",t.supply,{warehouseOrders:"货物登记环节订单",inventory:"库存台账",purchaseLedger:"采购到货台账"})}
    ${nt("制造与质量",t.production,{orders:"在制生产环节订单",workOrders:"生产工单明细",defectRate:"质量不良率"})}
    ${nt("交付与售后",t.delivery,{orders:"交付环节订单",done:"已完成交付",aftersales:"售后中",afterSalesCost:"售后成本"})}

    <div class="block">
      <header><h3>数据缺口</h3><span class="hint">没有数据的指标只显示「暂无数据」</span></header>
      <div class="run-card"><ul>${r}</ul></div>
    </div>
  `}async function ae(t){t.innerHTML='<div class="empty">正在读取经营驾驶舱…</div>';try{const a=await re("/cockpit");t.innerHTML=ya(a),t.querySelector("[data-cockpit-refresh]")?.addEventListener("click",()=>void ae(t))}catch(a){t.innerHTML=`<div class="empty">驾驶舱只对管理员开放：${L(a.message)}</div>`}}function wa(){const t=()=>{const a=document.querySelector("[data-cockpit-host]");a&&a.dataset.ready!=="1"&&(a.dataset.ready="1",ae(a))};document.addEventListener("studio:cockpit",t),t()}wa();
