import{a as Tt,A as gt,b as Rt,c as Ht,d as Dt}from"./affairs-kinds.BPQ7KeS_.js";import{l as Y,s as rt}from"./prefs.TIqOFXPl.js";import{r as _t}from"./markdown.3BWFBlF4.js";import{p as Ut}from"./plugin-preview.BcHsoOsI.js";import"./ui.Cqwy62h7.js";import"./types.BCj_s11S.js";import"./sandbox.Dcg9GrVD.js";const a={doc:null,tab:"overview",sel:{agents:null,workflows:null,sql:null},newAgent:null,schema:[],audit:[],editCol:null,addColFor:null,addTable:!1,newTable:null,consoleSql:null,consoleResult:null,lastRun:null,kbList:[],kbSel:null,kbDocs:[],kbStats:{},kbHits:null,optimize:null,providerModels:null,chat:{open:!1,messages:[],loading:!1,draft:"",error:""},kbIngest:null,monitor:null,pluginTab:"skills",skillEdit:null,localSkills:null,monNav:{dept:null,subject:null,open:null},memory:null,memoryAgent:null,memoryReview:null,memoryDept:"cs",parts:[],faults:[],dataLoaded:!1,staffEdit:null,hire:null,mail:{directory:null,room:"group:company",notes:[],title:"",error:"",loading:!1},affairs:[],wbFile:0,desk:null,deskPane:"account",deskChat:null,deskMonSearch:"",dirty:!1},c=(t,s=document)=>s.querySelector(t),L=(t,s=document)=>Array.from(s.querySelectorAll(t)),ct={task:"任务",approval:"审批",auto:"自动",handoff:"交接",sql:"SQL 写入"},$t={prompt:"提示词",tool:"工具",sql:"SQL",http:"HTTP",other:"其他"},pt={ok:"完成",paused:"等待审批",failed:"失败"},ut={ok:"green",paused:"amber",failed:"red"},l=t=>String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),Et=[{name:"docx",desc:"Word 文档：读、改、批注、保留格式",url:"https://github.com/anthropics/skills/tree/main/skills/docx"},{name:"ppt",desc:"PPT：建页、套模板、图表与自动排版",url:"https://github.com/anthropics/skills/tree/main/skills/pptx"},{name:"excel",desc:"Excel：公式、格式、数据分析与图表",url:"https://github.com/anthropics/skills/tree/main/skills/xlsx"},{name:"sql",desc:"只读 SQL：查询、EXPLAIN、索引与迁移",url:"https://github.com/23blocks-OS/agentic-sql"}],A=t=>t+Math.random().toString(36).slice(2,7)+Date.now().toString(36).slice(-3),O=t=>t?new Date(t).toLocaleString("zh-CN",{hour12:!1}):"—";function v(t,s=!1){const e=c("#toast");e.textContent=t,e.className="toast show"+(s?" err":""),clearTimeout(v._t),v._t=setTimeout(()=>e.className="toast",2600)}function k(t){v(t.message,!0)}function Q(t){return[["agent","部门共用"],["global","全局"],["owner","指定个人"]].map(([s,e])=>`<option value="${s}"${t===s?" selected":""}>${e}</option>`).join("")}function B(t,s,e,n){return`
      <h3>${t}</h3>
      <button class="primary add" data-act="${s}">${e}</button>
      <div class="list">${n.map(o=>`
        <button class="item ${o.active?"active":""}"
                data-select="${o.kind}" data-id="${l(o.id)}">
          <b>${o.title}</b>
          <span>${o.sub}</span>
        </button>`).join("")}</div>`}function w(){a.dirty=!0}function K(){return a.dirty?confirm("当前有未保存的修改，切换会丢失。继续吗？"):!0}async function f(t,s="GET",e){const n=await fetch("/api/v1"+t,{method:s,headers:e?{"Content-Type":"application/json"}:void 0,body:e?JSON.stringify(e):void 0});let o=null;try{o=await n.json()}catch{o={error:"bad_json",message:"服务端返回的不是 JSON"}}if(!n.ok)throw new Error(o.message||o.error||"请求失败 "+n.status);return o}async function Kt(){try{const t=await f("/studio");a.doc=t.doc,a.sel.agents=a.doc.agents[0]?.id||null,a.sel.workflows=a.doc.workflows[0]?.id||null,a.sel.sql=a.doc.sqlProjects[0]?.id||null,await M().catch(()=>{}),new URLSearchParams(location.search).get("tab")==="knowledge"&&(a.tab="knowledge"),ue(),dt(document),new MutationObserver(()=>dt()).observe(document.body,{childList:!0,subtree:!0}),h(),a.sel.sql&&await _(a.sel.sql),h()}catch(t){console.error(t),c("#panel").innerHTML=`<div class="callout warn">读取工作台失败：${l(t.message)}<pre style="white-space:pre-wrap;font-size:11px">${l(t.stack||"")}</pre></div>`}}function T(){return a.doc.agents.find(t=>t.id===a.sel.agents)||null}function H(){return a.doc.workflows.find(t=>t.id===a.sel.workflows)||null}function N(){return a.doc.sqlProjects.find(t=>t.id===a.sel.sql)||null}function mt(t){const s=new Set((a.doc.agents||[]).map(n=>n.name));if(!s.has(t))return t;let e=2;for(;s.has(`${t} ${e}`);)e+=1;return`${t} ${e}`}function yt(t){return'<option value="">未分配</option>'+a.doc.agents.map(s=>`<option value="${l(s.id)}" ${s.id===t?"selected":""}>${l(s.name)}</option>`).join("")}function Ft(t){return'<option value="">选择 SQL 项目</option>'+a.doc.sqlProjects.map(s=>`<option value="${l(s.id)}" ${s.id===t?"selected":""}>${l(s.name)}</option>`).join("")}function h(){switch(L("#tabs .tab").forEach(s=>s.classList.toggle("active",s.dataset.tab===a.tab)),c(".layout").classList.toggle("solo",a.tab==="overview"||a.tab==="runs"||a.tab==="monitor"||a.tab==="data"||a.tab==="matrix"||a.tab==="accounts"||a.tab==="staff"||a.tab==="mail"||a.tab==="affairs"),Bt(),a.tab){case"agents":At();break;case"workflows":Gt();break;case"sql":te();break;case"data":ge();break;case"matrix":ie();break;case"accounts":fe();break;case"staff":ve();break;case"affairs":me();break;case"mail":oe();break;case"knowledge":xe();break;case"runs":le();break;case"monitor":$e();break;case"memory":ye();break;default:zt()}j(),dt()}function Bt(){const t=c("#sidebar");a.tab==="agents"?t.innerHTML=B("部门 Agent","add-agent","+ 新建 Agent",a.doc.agents.map(s=>({kind:"agents",id:s.id,active:s.id===a.sel.agents,title:`<span class="dot ${s.enabled?"":"off"}"></span>${l(s.name)}`,sub:`${l(s.role||"未写职能")} · ${s.rules.length} 规则 · ${s.skills.length} 技能`}))):a.tab==="workflows"?t.innerHTML=B("工作流","add-workflow","+ 新建工作流",a.doc.workflows.map(s=>({kind:"workflows",id:s.id,active:s.id===a.sel.workflows,title:`<span class="dot ${s.enabled?"":"off"}"></span>${l(s.name)}`,sub:`${s.steps.length} 步 · ${l(s.trigger||"无触发条件")}`}))):a.tab==="knowledge"?t.innerHTML=B("向量知识库","add-kb","+ 新建知识库",a.kbList.map(s=>({kind:"knowledge",id:s.kb.id,active:s.kb.id===a.kbSel,title:l(s.kb.name),sub:`${s.stats?.docs||0} 文档 · ${s.stats?.chunks||0} 切片 · ${s.kb.dim} 维`}))):a.tab==="sql"?t.innerHTML=B("SQL 项目","add-sql","+ 新建 SQL 项目",a.doc.sqlProjects.map(s=>({kind:"sql",id:s.id,active:s.id===a.sel.sql,title:l(s.name),sub:`${l(s.dialect||"sqlite")} · ${l(s.purpose||"未写用途")}`}))):t.innerHTML=""}function zt(){const t=a.doc,s=t.agents.reduce((i,d)=>i+d.rules.length,0),e=t.agents.reduce((i,d)=>i+d.skills.length,0),n=t.workflows.reduce((i,d)=>i+d.steps.length,0),o=t.runs.slice(0,5);c("#panel").innerHTML=`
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
      <div class="stat"><b>${s}</b><span>规则 rule</span></div>
      <div class="stat"><b>${e}</b><span>技能 skill</span></div>
      <div class="stat"><b>${t.workflows.length} / ${n}</b><span>工作流 / 步骤</span></div>
      <div class="stat"><b>${t.sqlProjects.length}</b><span>SQL 项目</span></div>
      <div class="stat"><b>${t.runs.length}</b><span>运行记录</span></div>
      <div class="stat"><b>${t.runs.reduce((i,d)=>i+(d.writes||0),0)}</b><span>累计 SQL 写入行</span></div>
      <div class="stat"><b>${t.agents.filter(i=>i.enabled).length}</b><span>启用中的 Agent</span></div>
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
      ${o.length?o.map(i=>`
        <div class="run-card">
          <header>
            <span class="tag ${ut[i.status]}">${pt[i.status]||i.status}</span>
            <b>${l(i.workflowName)}</b>
            <time>${O(i.at)}</time>
            <span class="grow"></span>
            <span class="tag">${i.steps.length} 步 · 写入 ${i.writes} 行</span>
          </header>
          <div class="run-steps">${i.steps.map(d=>`<div class="step-line"><span class="st tag ${d.status==="ok"?"green":d.status==="waiting"?"amber":"red"}">${l(d.status)}</span><span>${l(d.name)}</span><span class="grow"></span><span class="muted">${l(d.detail).slice(0,80)}</span></div>`).join("")}</div>
        </div>`).join(""):'<div class="empty">还没有运行记录。点右上角「运行自检工作流」。</div>'}
    </div>
  `}async function wt(){const t=await f("/studio/skills/local");a.localSkills=t.data||[],h()}function At(){const t=T();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个 Agent。</div>';return}const s=t.workbench||vt(t.id),e=s.previewTypes||[],n=e.map((r,b)=>`预览-${b+1}.${r}`),o=Math.min(a.wbFile||0,Math.max(n.length-1,0)),i=e[o]||"txt",d=Ut(i);c("#panel").innerHTML=`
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
        <span class="hint">${l(s.template)} · ${l(s.layout)} · ${l(s.filePlugin)} 文件插件</span>
        <span class="grow"></span>
        <button class="small ghost" data-act="workbench-redesign">重新生成</button>
      </header>
      <div class="wb-chips">
        ${(s.modules||[]).map(r=>`<span class="tag">${l((Mt.find(b=>b[0]===r)||[r,r])[1])}</span>`).join("")}
        <span class="tag blue">${(s.previewTypes||[]).length} 种文件预览</span>
      </div>
      <div class="wb-shell ${l(s.layout)}">
        ${(s.modules||[]).includes("files")?`<aside class="wb-files"><b>文件</b>${n.map((r,b)=>`<button type="button" class="${b===o?"on":""}" data-act="wb-file" data-i="${b}">${l(r)}</button>`).join("")}</aside>`:""}
        <main class="wb-editor">
          <div class="wb-file-title">${l(n[o]||"工作台")}</div>
          <div class="wb-preview">
            <span class="tag green">预览插件 · ${l(s.filePlugin)} · ${l(i)}</span>
            ${d.html}
            <p>${l(d.note)}</p>
          </div>
        </main>
        ${(s.modules||[]).includes("chat")?'<aside class="wb-chat"><b>Agent</b><div>这个文件按公司模板检查了吗？</div><div class="me">已检查：字段齐全，可以接手。</div></aside>':""}
      </div>
      <div class="wb-foot">
        <span>文件预览：${(s.previewTypes||[]).map(r=>`<span class="chip">${l(r)}</span>`).join("")||"未配置"}</span>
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
      <div id="prov-models" class="prov-models">${ft(t)}</div>
    </div>

    <div class="block">
      <header><h3>插件</h3><span class="hint">技能 / 工具 / 记忆。助手只起草，不代替人确认</span>
        <span class="grow"></span>
        <span class="hint">${a.pluginTab==="tools"?t.tools.length+" 个工具":a.pluginTab==="rules"?"记忆和用户画像":t.skills.length+" 个技能"}</span>
      </header>
      <div class="plugin-tabs">
        <button class="ptab ${a.pluginTab==="skills"?"on":""}" data-act="plugin-tab" data-tab="skills">技能（skill）<b>${t.skills.length}</b></button>
        <button class="ptab ${a.pluginTab==="tools"?"on":""}" data-act="plugin-tab" data-tab="tools">工具（tool）<b>${t.tools.length}</b></button>
        <button class="ptab ${a.pluginTab==="rules"?"on":""}" data-act="plugin-tab" data-tab="rules">记忆<b>${(t.rules||[]).some(r=>String(r.content||"").trim())?1:0}</b></button>
      </div>
      ${a.pluginTab==="tools"?`<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <input id="tool-input" type="text" style="max-width:220px" placeholder="测试输入（订单号/关键词）" />
        <button class="small" data-act="test-tools">测试全部</button>
        <button class="small" data-act="add-tool">+ 工具</button>
      </div>
      <div id="tool-out" class="hint" style="margin-bottom:8px"></div>
      <div id="tools">
        ${t.tools.length?t.tools.map((r,b)=>`
          <div class="card" data-i="${b}">
            <div class="row wrap">
              <input class="t-id" type="text" style="width:150px" value="${l(r.id)}" placeholder="标识，如 orders.lookup" />
              <input class="t-name" type="text" style="width:140px" value="${l(r.name)}" placeholder="名称" />
              <select class="t-kind" style="width:110px">
                <option value="builtin" ${r.kind==="builtin"?"selected":""}>内置</option>
                <option value="http" ${r.kind==="http"?"selected":""}>HTTP</option>
              </select>
              <label class="row"><input class="t-enabled" type="checkbox" ${r.enabled?"checked":""} /> 启用</label>
              <button class="ghost danger small" data-act="del-tool" data-i="${b}">删除</button>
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
      </div></div>`:a.pluginTab==="rules"?`<div class="plugin-pane">
                 <div class="hint" style="margin-bottom:8px">两份笔记，和 Hermes 一样。记忆是助手自己的步骤，用户画像只记称呼和职责。不写未确认的价格、交期和验收标准。做完一次任务后，会在本部门技能目录里再留一份 SKILL.md。</div>
                 <label class="field"><span>记忆 MEMORY.md</span>
                   <textarea id="a-memory" rows="8" placeholder="一条一条写。例如：对不上型号时先问排量，不要补参数。">${l(ot(t,"memory"))}</textarea>
                 </label>
                 <label class="field" style="margin-top:10px"><span>用户画像 USER.md</span>
                   <textarea id="a-user" rows="6" placeholder="例如：李倩，客服专员，常问订单进度。不记口令。">${l(ot(t,"user"))}</textarea>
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
        ${a.localSkills===null?'<p class="muted small" style="margin:8px 0 0">还没读取本地技能。放好文件后点「刷新本地技能」。</p>':a.localSkills.length?a.localSkills.map(r=>{const b=(r.assignedAgents||[]).includes(t.id);return`<div class="local-skill-row">
                    <div class="plugin-main"><div class="plugin-name">${l(r.title||r.name)}
                      <span class="tag">${l(r.path)}</span>
                      ${b?'<span class="tag green">已分配</span>':""}
                    </div>
                    <div class="plugin-desc">${l(r.desc||"没有说明")}${(r.assignedAgents||[]).length?` · 已被 ${r.assignedAgents.length} 个 Agent 使用`:""}</div></div>
                    <button class="small ${b?"ghost":"primary"}" data-act="assign-local-skill" data-path="${l(r.path)}" data-name="${l(r.title||r.name)}" ${b?"disabled":""}>${b?"已分配":"分配给当前 Agent"}</button>
                  </div>`}).join(""):'<p class="muted small" style="margin:8px 0 0">文件夹还是空的。新建 kernel/var/skills/名称/SKILL.md 后刷新。</p>'}
      </div>
      ${a.skillGallery?`<div class="card" style="margin-bottom:10px">
              <div class="sub" style="margin-bottom:8px">GitHub 技能库（anthropics/skills）</div>
              <div class="skill-gallery">
                ${Et.map((r,b)=>`<div class="skill-card">
                    <div class="skill-card-head"><b>${l(r.name)}</b><span class="grow"></span>
                      <button class="small primary" data-act="add-catalog-skill" data-i="${b}">添加</button>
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
        ${t.skills.length?t.skills.map((r,b)=>`
          <div class="plugin-row" data-i="${b}">
            <div class="plugin-ico">✦</div>
            <div class="plugin-main" data-act="toggle-skill-edit" data-i="${b}">
              <div class="plugin-name">${l(r.name||"未命名技能")}
                <span class="tag">${$t[r.kind]||r.kind}</span>
                <span class="tag ${r.enabled?"green":"red"}">${r.enabled?"启用":"停用"}</span>
              </div>
              <div class="plugin-desc">${l(String(r.config||"").split(`
`)[0].slice(0,160))||"没写说明"}</div>
            </div>
            <button class="small" data-act="toggle-skill-edit" data-i="${b}">${a.skillEdit===b?"收起":"编辑"}</button>
            <button class="ghost danger small" data-act="del-skill" data-i="${b}">删除</button>
          </div>
          ${a.skillEdit===b?`<div class="card skill-editor" data-i="${b}" style="margin:0 0 10px">
                  <div class="row wrap">
                    <input class="s-name" type="text" style="flex:1 1 180px" value="${l(r.name)}" placeholder="技能名，例如：选型速查" />
                    <select class="s-kind" style="width:120px">${Object.entries($t).map(([g,y])=>`<option value="${g}" ${r.kind===g?"selected":""}>${y}</option>`).join("")}</select>
                    <label class="row"><input class="s-enabled" type="checkbox" ${r.enabled?"checked":""} /> 启用</label>
                    <button class="small" data-act="opt-skill" data-i="${b}">生成 / 优化</button>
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
          ${a.kbList.length?a.kbList.map(r=>`<label class="row" style="margin-right:14px"><input type="checkbox" class="kb-bind" value="${l(r.kb.id)}" ${t.context.knowledgeIds.includes(r.kb.id)?"checked":""} /> ${l(r.kb.name)}</label>`).join(""):'<span class="muted">还没有知识库，去「知识库」页新建。</span>'}
        </div>
      </div>
    </div>

        <div class="block">
      <header><h3>试运行</h3><span class="hint">带上提示词、规则、技能、检索上下文、工具结果，再调供应商</span>
        <span class="grow"></span>
        <button class="primary small" data-act="open-chat">打开对话</button>
      </header>
    </div>
  `;const p=(r,b,g="input")=>{const y=c(r);y&&y.addEventListener(g,()=>{b(y),w()})};p("#a-name",r=>t.name=r.value),p("#a-role",r=>t.role=r.value),p("#a-model",r=>t.model=r.value),p("#a-temp",r=>t.temperature=Number(r.value)||0),p("#a-prompt",r=>t.systemPrompt=r.value),p("#a-enabled",r=>t.enabled=r.checked,"change");const m=()=>{t.rules=[{id:"memory",title:"MEMORY",content:c("#a-memory")?.value||"",enabled:!0,tags:[]},{id:"user",title:"USER",content:c("#a-user")?.value||"",enabled:!0,tags:[]}]};if(p("#a-memory",m),p("#a-user",m),a.pluginTab==="rules"&&a.notesAgent!==t.id&&!a.dirty){const r=t.id;a.notesAgent=r,f(`/studio/agents/${encodeURIComponent(r)}/notes`).then(b=>{if(a.dirty||a.sel.agents!==r||a.pluginTab!=="rules")return;const g=T();if(!g)return;const y=String(b.memory||"").trim(),u=String(b.user||"").trim();!y&&!u||(g.rules=[{id:"memory",title:"MEMORY",content:b.memory||"",enabled:!0,tags:[]},{id:"user",title:"USER",content:b.user||"",enabled:!0,tags:[]}],h())}).catch(()=>{})}L("#skills .skill-editor").forEach(r=>{const b=Number(r.dataset.i),g=t.skills[b];g&&(r.querySelector(".s-name").addEventListener("input",y=>{g.name=y.target.value,w()}),r.querySelector(".s-kind").addEventListener("change",y=>{g.kind=y.target.value,w()}),r.querySelector(".s-config").addEventListener("input",y=>{g.config=y.target.value,w()}),r.querySelector(".s-enabled").addEventListener("change",y=>{g.enabled=y.target.checked,w()}))}),p("#p-vendor",r=>{t.provider.vendor=r.value;const g={ollama:{base:"http://127.0.0.1:11434",model:"gemma4:kb"},deepseek:{base:"https://api.deepseek.com/v1",model:"deepseek-chat"},openai:{base:"https://api.openai.com/v1",model:"gpt-4o-mini"}}[r.value];g&&(t.provider.baseUrl=g.base,t.provider.model=g.model,c("#p-base").value=g.base,c("#p-model").value=g.model),w()},"change"),p("#p-base",r=>t.provider.baseUrl=r.value),p("#p-model",r=>t.provider.model=r.value),p("#p-key",r=>t.provider.apiKey=r.value),p("#p-temp",r=>t.provider.temperature=Number(r.value)||0),p("#p-max",r=>t.provider.maxTokens=Number(r.value)||512),p("#p-timeout",r=>t.provider.timeoutMs=Number(r.value)||2e4),p("#a-context",r=>t.context.instructions=r.value),p("#c-topk",r=>t.context.topK=Number(r.value)||4),p("#c-max",r=>t.context.maxChars=Number(r.value)||2400),L(".kb-bind").forEach(r=>r.addEventListener("change",()=>{t.context.knowledgeIds=L(".kb-bind").filter(b=>b.checked).map(b=>b.value),w()})),L("#tools .card").forEach((r,b)=>{const g=t.tools[b];if(!g)return;const y=(u,$,E="input")=>{const x=r.querySelector(u);x&&x.addEventListener(E,()=>{$(x),w()})};y(".t-id",u=>g.id=u.value),y(".t-name",u=>g.name=u.value),y(".t-kind",u=>g.kind=u.value,"change"),y(".t-method",u=>g.method=u.value,"change"),y(".t-url",u=>g.url=u.value),y(".t-timeout",u=>g.timeoutMs=Number(u.value)||1500),y(".t-ttl",u=>g.cacheTtlMs=Number(u.value)||0),y(".t-enabled",u=>g.enabled=u.checked,"change")})}function Qt(t){return Object.entries(ct).map(([s,e])=>`<option value="${s}" ${t===s?"selected":""}>${e}</option>`).join("")}function G(t){const s=(a.doc.agents||[]).find(e=>e.id===t);return s?s.name:t||"未设置"}function kt(t,s){const e=t.steps[s+1];return e?e.agentId:t.steps[s]?.agentId||""}function Gt(){const t=H();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个工作流。</div>';return}c("#panel").innerHTML=`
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
            <select class="s-kind">${Qt(e.kind)}</select>
            <select class="s-agent">${yt(e.agentId)}</select>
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
              <select class="s-project" style="width:220px">${Ft(e.sqlProjectId)}</select>
              <span class="muted" style="font-size:12px">支持占位符 {{run_id}} {{at}} {{order_id}} {{customer}} {{amount}}</span>
            </div>
            <textarea class="s-sql code" rows="4" placeholder="INSERT INTO ...">${l(e.sql)}</textarea>
          </div>
          <details class="handoff-box">
            <summary>
              <b>交接</b>
              <span class="tag">→ ${l(G(e.handoffTo||kt(t,n)))}</span>
              <span class="muted small">${(e.handoffRequired||"").split(`
`).filter(Boolean).length} 项必交 · ${(e.handoffAccept||"").split(`
`).filter(Boolean).length} 条接收标准</span>
            </summary>
            <div class="handoff-grid">
              <label class="field"><span>交接给</span>
                <select class="s-handoff-to">${yt(e.handoffTo||kt(t,n))}</select>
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
              <div class="ho-fields">${Jt(e.handoffRequired)}</div>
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
      <div id="run-result">${Vt(a.lastRun)}</div>
    </div>

    <div class="block">
      <header><h3>交接记录</h3><span class="hint">A 提交 → B 检查；退回的记录带具体问题</span></header>
      <div id="handoff-log"><p class="muted small">读取中…</p></div>
    </div>
  `;const s=(e,n,o="input")=>{const i=c(e);i&&i.addEventListener(o,()=>{n(i),w()})};s("#w-name",e=>t.name=e.value),s("#w-trigger",e=>t.trigger=e.value),s("#w-desc",e=>t.description=e.value),s("#w-enabled",e=>t.enabled=e.checked,"change"),L("#steps .step").forEach((e,n)=>{const o=t.steps[n];e.querySelector(".s-name").addEventListener("input",b=>{o.name=b.target.value,w()}),e.querySelector(".s-kind").addEventListener("change",b=>{o.kind=b.target.value,w(),e.querySelector(".sqlbox").classList.toggle("hidden",o.kind!=="sql")}),e.querySelector(".s-agent").addEventListener("change",b=>{o.agentId=b.target.value,w()}),e.querySelector(".s-approval").addEventListener("change",b=>{o.approval=b.target.checked,w()}),e.querySelector(".s-instructions").addEventListener("input",b=>{o.instructions=b.target.value,w()}),["inputs","outputs","sla"].forEach(b=>{e.querySelector(".s-"+b).addEventListener("input",y=>{o[b]=y.target.value,w()})});const i=e.querySelector(".s-project");i&&i.addEventListener("change",b=>{o.sqlProjectId=b.target.value,w()});const d=e.querySelector(".s-sql");d&&d.addEventListener("input",b=>{o.sql=b.target.value,w()});const p=e.querySelector(".s-handoff-to");p&&p.addEventListener("change",b=>{o.handoffTo=b.target.value,w()}),["handoffNote","handoffRequired","handoffAccept"].forEach(b=>{const g=e.querySelector(".s-"+b.replace(/[A-Z]/g,y=>"-"+y.toLowerCase()));g&&g.addEventListener("input",y=>{o[b]=y.target.value,w()})});const m=e.querySelector('[data-act="test-handoff"]');m&&m.addEventListener("click",()=>Yt(t,n,e));const r=e.querySelector('[data-act="fill-handoff"]');r&&r.addEventListener("click",()=>Wt(e))}),Xt(t.id),a.lastRun&&setTimeout(()=>{document.querySelector("#run-result")?.scrollIntoView({behavior:"smooth",block:"center"})},80)}function Jt(t){const s=String(t||"").split(`
`).map(e=>e.trim()).filter(e=>e&&!e.startsWith("#"));return s.length?s.map(e=>{const[n,...o]=e.split("|"),i=(o.join("|")||n).trim();return`<label class="field"><span>${l(i)}</span><input class="ho-input" data-key="${l(n.trim())}" placeholder="请输入${l(i)}" /></label>`}).join(""):'<p class="muted small">这一步没有必交字段，可直接提交补充说明。</p>'}async function Wt(t,s){const e=t.querySelector(".s-ho-order"),n=t.querySelector(".ho-result"),o=(e?.value||"").trim();if(!o){n&&(n.innerHTML='<div class="ho-verdict bad"><b>先填账单ID</b><span>例如 b20261126102000。</span></div>');return}try{const d=((await f("/me/orders")).data||[]).find(m=>[m.billId,m.id,m.orderId].filter(Boolean).includes(o));if(!d)throw new Error(`没有找到账单 ${o}`);const p={billId:d.billId||d.id,orderId:d.id,customer:d.customer,amount:d.amount,qty:d.qty,model:d.productName||d.product,dueAt:d.dueAt?String(d.dueAt).slice(0,10):""};t.querySelectorAll(".ho-input").forEach(m=>{const r=p[m.dataset.key];r!=null&&String(r).trim()!==""&&(m.value=r)})}catch(i){n&&(n.innerHTML=`<div class="ho-verdict bad"><b>带入失败</b><span>${l(i.message)}</span></div>`)}}async function Yt(t,s,e){const n=t.steps[s],o=e.querySelector(".ho-result"),i={};e.querySelectorAll(".ho-input").forEach(p=>{const m=p.dataset.key,r=(p.value||"").trim();m&&r&&(i[m]=r)}),(e.querySelector(".s-handoff-payload")?.value||"").split(`
`).forEach(p=>{const m=p.trim();if(!m||!m.includes("="))return;const r=m.slice(0,m.indexOf("=")).trim(),b=m.slice(m.indexOf("=")+1).trim();r&&b&&(i[r]=b)}),o&&(o.innerHTML='<span class="muted small">接收方检查中…</span>');try{const p=await f(`/studio/workflows/${encodeURIComponent(t.id)}/handoff`,"POST",{stepId:n.id,payload:i,note:e.querySelector(".s-handoff-note")?.value||""});if(!o)return;const m=!!p.accepted,r=(p.checks||[]).map(g=>`<li class="${g.ok?"ok":"bad"}">${g.ok?"✓":"✕"} ${l(g.rule)}：${l(g.detail)}</li>`).join(""),b=(p.issues||[]).map(g=>`<li>${l(g)}</li>`).join("");o.innerHTML=`
      <div class="ho-verdict ${m?"ok":"bad"}">
        <b>${m?`${l(p.toName)} 已接手`:`已退回 ${l(p.fromName)}`}</b>
        <span>${l(p.note)}</span>
      </div>
      ${b?`<ul class="ho-issues">${b}</ul>`:""}
      <ul class="ho-checks">${r}</ul>`}catch(p){o&&(o.innerHTML=`<div class="ho-verdict bad"><b>提交失败</b><span>${l(p.message)}</span></div>`)}}async function Xt(t){const s=document.querySelector("#handoff-log");if(s)try{const n=((await f("/studio/handoffs")).data||[]).filter(o=>o.workflowId===t).slice(0,8);if(!n.length){s.innerHTML='<p class="muted small">还没有交接记录。展开步骤里的「交接」，提交一次自检。</p>';return}s.innerHTML=n.map(o=>{const i=o.status==="accepted",d=new Date(Number(o.at)).toLocaleString("zh-CN"),p=(o.issues||[]).map(m=>`<li>${l(m)}</li>`).join("");return`<div class="ho-log ${i?"ok":"bad"}">
          <div class="row wrap"><b>${l(o.stepName)}</b>
            <span class="tag ${i?"green":"red"}">${i?"已接手":"已退回"}</span>
            <span class="muted small">${l(G(o.fromAgent))} → ${l(G(o.toAgent))} · ${l(d)}</span>
          </div>
          ${p?`<ul>${p}</ul>`:'<p class="small">接收方检查通过，无退回问题。</p>'}
        </div>`}).join("")}catch(e){s.innerHTML=`<p class="muted small">交接记录读取失败：${l(e.message)}</p>`}}function Vt(t){return t?`
    <div class="card run-result">
      <header class="row wrap" style="margin-bottom:6px">
        <span class="tag ${ut[t.status]||""}">${pt[t.status]||t.status}</span>
        <b>${l(t.workflowName)}</b>
        <span class="muted">${O(t.at)} · 写入 ${t.writes} 行</span>
      </header>
      ${t.steps.map(e=>`
        <div class="step-line">
          <span class="st tag ${e.status==="ok"?"green":e.status==="waiting"?"amber":"red"}">${l(e.status)}</span>
          <b>${l(e.name)}</b>
          <span class="tag">${ct[e.kind]||e.kind}</span>
          <span class="grow"></span>
          <span class="muted">${l(e.detail).slice(0,120)}</span>
        </div>`).join("")}
    </div>`:""}async function _(t){if(!t)return;const[s,e]=await Promise.all([f(`/studio/sql/${t}/schema`).catch(()=>({tables:[]})),f(`/studio/sql/${t}/audit`).catch(()=>({entries:[]}))]);a.schema=s.tables||[],a.audit=e.entries||[]}function xt(t,s){let e=t.tables.find(n=>n.name===s);return e||(e={name:s,purpose:"",columns:[]},t.tables.push(e)),e}function Zt(t,s){let e=t.columns.find(n=>n.name===s);return e||(e={name:s,purpose:""},t.columns.push(e)),e}function te(){const t=N();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个 SQL 项目。</div>';return}c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(t.name)}</h1>
        <div class="sub">${l(t.dialect||"sqlite")} · ${a.schema.length} 张表 · ${l(t.purpose||"未写用途")}</div>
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
          <label class="field"><span>类型</span><select id="nt-type">${X("TEXT")}</select></label>
        </div>
        <label class="field"><span>表用途（这张表回答什么问题）</span><input id="nt-purpose" type="text" placeholder="例如：每个 Agent 的评分与理由" /></label>
        <div class="row">
          <label class="row"><input id="nt-id" type="checkbox" checked /> 自动加 id 主键</label>
          <span class="grow"></span>
          <button class="ghost" data-act="cancel-new-table">取消</button>
          <button class="primary" data-act="save-new-table">创建表</button>
        </div>
      </div>
      <div id="schema" class="tables">${V(t)}</div>
    </div>

    <div class="block sql-console">
      <header><h3>SQL 控制台</h3><span class="hint">单条语句；SELECT 最多返回 500 行；ATTACH/PRAGMA 被禁止</span>
        <span class="grow"></span>
        <button class="primary small" data-act="exec-sql">执行 ⌘/Ctrl+Enter</button>
      </header>
      <textarea id="q-sql" class="code" rows="5" placeholder="SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;">${l(a.consoleSql||"SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;")}</textarea>
      <div id="out" class="console-out">${qt()}</div>
    </div>

    <div class="block">
      <header><h3>执行审计</h3><span class="hint">每次执行（成功/失败）都留痕</span></header>
      <div id="audit">${It()}</div>
    </div>
  `;const s=(n,o)=>{const i=c(n);i&&i.addEventListener("input",()=>{o(i),w()})};s("#q-name",n=>t.name=n.value),s("#q-purpose",n=>t.purpose=n.value),s("#q-notes",n=>t.notes=n.value),s("#q-ddl",n=>t.ddl=n.value),L("#schema .table-card[data-table] .t-purpose").forEach(n=>{const o=n.closest(".table-card"),i=xt(t,o.dataset.table);n.addEventListener("input",()=>{i.purpose=n.value,w()})}),L("#schema tr[data-col] .c-purpose").forEach(n=>{const o=n.closest(".table-card");o?.dataset.table&&n.addEventListener("input",()=>{const i=xt(t,o.dataset.table);Zt(i,n.closest("tr").dataset.col).purpose=n.value,w()})});const e=c("#q-sql");e.addEventListener("input",()=>{a.consoleSql=e.value}),e.addEventListener("keydown",n=>{(n.metaKey||n.ctrlKey)&&n.key==="Enter"&&(n.preventDefault(),jt())})}const ee=["INTEGER","TEXT","REAL","BLOB","NUMERIC","BOOLEAN","DATE","DATETIME","TIMESTAMP","JSON"];function X(t){const s=[...ee],e=String(t||"TEXT").toUpperCase();return s.includes(e)||s.push(e),s.map(n=>`<option value="${n}" ${n===e?"selected":""}>${n}</option>`).join("")}function ae(t,s,e){const n=a.editCol&&a.editCol.table===t.name&&a.editCol.name===s.name,o=e?.columns?.find(i=>i.name===s.name)?.purpose||s.purpose||"";return n?`<tr class="editing" data-col="${l(s.name)}">
      <td><input class="edit-name" value="${l(s.name)}" /></td>
      <td><select class="edit-type">${X(s.kind)}</select></td>
      <td><label class="row"><input type="checkbox" class="edit-nn" ${s.notNull?"checked":""} /> 非空</label></td>
      <td><input class="edit-purpose" value="${l(o)}" placeholder="字段用途" /></td>
      <td class="ops">
        <button class="small primary" data-act="col-save" data-table="${l(t.name)}" data-col="${l(s.name)}">保存</button>
        <button class="small danger" data-act="col-drop" data-table="${l(t.name)}" data-col="${l(s.name)}">删除列</button>
        <button class="small ghost" data-act="col-cancel">取消</button>
      </td></tr>`:`<tr data-col="${l(s.name)}">
    <td class="col-name"><button class="link" data-act="col-open" data-table="${l(t.name)}" data-col="${l(s.name)}" title="点击修改名称或类型">${l(s.name)}</button></td>
    <td><span class="type-pill">${l(s.kind||"—")}</span></td>
    <td>${s.pk?"PK ":""}${s.notNull?"NOT NULL":""}</td>
    <td><input class="c-purpose" type="text" value="${l(o)}" placeholder="写清楚这个字段存什么" /></td>
    <td></td></tr>`}function se(t){return`<tr class="add-col-row">
    <td><input class="new-name" placeholder="新字段名" /></td>
    <td><select class="new-type">${X("TEXT")}</select></td>
    <td><label class="row"><input type="checkbox" class="new-nn" /> 非空</label></td>
    <td><input class="new-purpose" placeholder="用途说明" /></td>
    <td class="ops">
      <button class="small primary" data-act="col-add-save" data-table="${l(t)}">添加</button>
      <button class="small ghost" data-act="col-add-cancel">取消</button>
    </td></tr>`}function ne(){const t=a.newTable;return`<div class="table-card add-table">
    <header><b>新建表</b><span class="hint-inline">主键只能一个；INTEGER 主键会自增</span>
      <span class="grow"></span><button class="ghost small" data-act="table-add-cancel">关闭</button></header>
    <div class="grid2" style="margin-top:8px">
      <label class="field"><span>表名</span><input class="nt-name" value="${l(t.name)}" placeholder="例如 agent_logs" /></label>
      <label class="field"><span>用途</span><input class="nt-purpose" value="${l(t.purpose)}" placeholder="这张表回答什么问题" /></label>
    </div>
    <table style="margin-top:10px">
      <thead><tr><th>字段</th><th>类型</th><th>主键</th><th>非空</th><th></th></tr></thead>
      <tbody>
        ${t.columns.map((s,e)=>`<tr class="nt-col-row" data-nt="${e}">
          <td><input class="nt-col-name" value="${l(s.name)}" placeholder="字段名" /></td>
          <td><select class="nt-col-type">${X(s.kind)}</select></td>
          <td><input type="checkbox" class="nt-col-pk" ${s.pk?"checked":""} /></td>
          <td><input type="checkbox" class="nt-col-nn" ${s.notNull?"checked":""} /></td>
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
  </div>`}function V(t){const s=[];if(a.addTable&&a.newTable&&s.push(ne()),!a.schema.length&&!a.addTable)return'<div class="empty">还没有表。点「+ 表」新建，或写 DDL 后保存。</div>';for(const e of a.schema){const n=t.tables.find(o=>o.name===e.name);s.push(`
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
            ${e.columns.map(o=>ae(e,o,n)).join("")}
            ${a.addColFor===e.name?se(e.name):""}
          </tbody>
        </table>
      </div>`)}return s.join("")}function R(){const t=c("#schema"),s=N();t&&s&&(t.innerHTML=V(s))}async function U(t){const s=N();if(s)try{const e=await f(`/studio/sql/${s.id}/schema`,"POST",t);a.doc=e.doc,a.schema=e.tables||[],a.dirty=!1,a.editCol=null,a.addColFor=null,a.addTable=!1,a.newTable=null,v("结构已更新"),h()}catch(e){v(e.message,!0)}}function qt(){const t=a.consoleResult;return t?t.kind==="write"?`<div style="padding:12px 14px"><span class="tag green">写入成功</span> 影响 <b>${t.changes}</b> 行 · ${t.ms} ms</div>`:t.rows.length?`<table><thead><tr>${t.columns.map(s=>`<th>${l(s)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(s=>`<tr>${s.map(e=>`<td>${e===null?"NULL":l(typeof e=="object"?JSON.stringify(e):e)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div style="padding:8px 10px" class="muted">${t.rows.length} 行 · ${t.ms} ms</div>`:`<div style="padding:12px 14px" class="muted">查询成功，0 行 · ${t.ms} ms</div>`:'<div class="empty">执行一条 SQL 看结果。</div>'}function It(){return a.audit.length?a.audit.map(t=>`
    <div class="audit-line">
      <span class="muted">${O(Date.parse(t.at))}</span>
      <span class="tag ${t.ok?"green":"red"}">${t.ok?t.actor:"失败"}</span>
      <span class="sql" title="${l(t.sql)}">${l(t.sql)}${t.error?" · "+l(t.error):""}</span>
      <span class="muted">${t.changes} 行</span>
    </div>`).join(""):'<div class="empty">还没有执行记录。</div>'}async function jt(){const t=N(),s=c("#q-sql")?.value?.trim();if(!t||!s)return v("SQL 不能为空",!0);try{const e=await f(`/studio/sql/${t.id}/execute`,"POST",{sql:s,actor:"工作台"});a.consoleResult=e.result,c("#out").innerHTML=qt();const n=await f(`/studio/sql/${t.id}/audit`);a.audit=n.entries||[],c("#audit").innerHTML=It(),v(e.result.kind==="write"?`写入 ${e.result.changes} 行`:`查询 ${e.result.rows.length} 行`);const o=await f(`/studio/sql/${t.id}/schema`).catch(()=>null);o&&(a.schema=o.tables||[],c("#schema").innerHTML=V(t))}catch(e){v(e.message,!0),a.consoleResult=null,c("#out").innerHTML=`<div style="padding:12px 14px"><span class="tag red">执行失败</span> ${l(e.message)}</div>`}}function le(){const t=a.doc.runs;c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>后台日志</h1>
        <div class="sub">审批暂停 / SQL 写入 / 每步耗时；最近 100 条留在工作台文档里。</div>
      </div>
      <div class="actions"><button class="primary" data-act="run-selfcheck">运行自检工作流</button></div>
    </div>
    ${t.length?t.map(s=>`
      <div class="run-card">
        <header>
          <span class="tag ${ut[s.status]}">${pt[s.status]||s.status}</span>
          <b>${l(s.workflowName)}</b>
          <time>${O(s.at)}</time>
          <span class="grow"></span>
          <span class="tag">${s.steps.length} 步 · 写入 ${s.writes} 行</span>
          <span class="tag ${s.id?"green":""}">${l(s.id)}</span>
        </header>
        <div class="run-steps">
          ${s.steps.map(e=>`
            <div class="step-line">
              <span class="st tag ${e.status==="ok"?"green":e.status==="waiting"?"amber":"red"}">${l(e.status)}</span>
              <b>${l(e.name)}</b>
              <span class="tag">${ct[e.kind]||e.kind}</span>
              <span class="muted">${l(G(e.agentId))}</span>
              <span class="grow"></span>
              <span class="muted">${l(e.detail).slice(0,120)}</span>
            </div>`).join("")}
        </div>
      </div>`).join(""):'<div class="empty">还没有运行记录。</div>'}
  `}function ie(){const t=a.doc?.agents||[],s=t.reduce((o,i)=>o+(i.tools||[]).length,0),e=t.reduce((o,i)=>o+(i.rules||[]).length,0),n=t.reduce((o,i)=>o+(i.skills||[]).length,0);c("#panel").innerHTML=`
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
      <div class="stat"><b>${s}</b><span>工具</span></div>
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
                <td>${(o.skills||[]).map(i=>`<span class="tag">${l(i.name)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.rules||[]).map(i=>`<span class="tag amber" title="${l(i.content||"")}">${l(i.title||i.id)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.tools||[]).map(i=>`<span class="tag ${i.enabled?"green":"red"}">${l(i.name)}<span class="muted small"> · ${l(i.id)}</span></span>`).join(" ")||'<span class="muted small">—</span>'}</td>
              </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `}const F=[{id:"cs",name:"客服",role:"询价、选型、订单与售后转派",title:"客服专员",prompt:`你是清排智造的客服助手。你是助手，不自称是现场的人。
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
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、运单、售后工单、故障库已有条目和本部门记忆。先对上已有状态再回答。对不上的不补。`},{id:"quality",name:"质量",role:"检验记录与异常对照",title:"质量专员",prompt:`你是清排智造的质量助手。只对照已经写明的记录，不代替放行。
职责：看检验现象、已有的故障条目和卡在哪张单。说明资料里写了什么，没写的停住。
风险：编合格率、检验标准和验收结论；未经验证就给现场操作步骤；把未确认的原因写成已查明。
应对处理方法：只使用订单和故障库里已经写明的条目。现象对得上才引用。对不上写待确认，交给质量负责人。不改账单金额，不放行不合格品。
交流时的方式：先一句结论，再给依据在哪一份记录。没有依据就停住。
回顾：每一轮开口前，先回顾本轮原话、订单、故障库已有条目和本部门记忆。对不上的不补。`},{id:"warehouse",name:"仓储",role:"齐套缺口与到货登记",title:"仓储专员",prompt:`你是清排智造的仓储助手。只核对已有的料号和数量，不代替收发决定。
职责：看缺什么、缺多少、影响哪张单。资料里没有的数量留空。
风险：编库存、在途数量或库位；把未入库说成已入库；改对客户的交期。
应对处理方法：只读订单和零件表。齐套表：料号、名称、需求、可用、缺口。没有的空着并标明。收发、调拨和报废交给仓储负责人。
交流时的方式：先说缺口，再给表。缺数字写待确认。
回顾：每一轮开口前，先回顾本轮原话、订单、零件表和本部门记忆。对不上的不补。`},{id:"hr",name:"人事",role:"事务草稿与值班备注",title:"人事专员",prompt:`你是清排智造的人事助手。只帮整理草稿，不审批。
职责：把请假、加班、出差、报销这类说明整理清楚，交给有权限的人。通过之前，职务和部门都不变。
风险：自己批准；改职务、部门或账号；编工时和金额；把申请人写成已经拿到审批权。
应对处理方法：只根据对方写下的类型、时间和说明整理。金额没有发票就写待确认。审批、调岗、离职和权限变更交给人。
交流时的方式：短句。先说缺哪一项，再列出已经写明的内容。
回顾：每一轮开口前，先回顾本轮原话和本部门记忆。对不上的不补。`},{id:"rd",name:"研发",role:"结构对照与资料缺口",title:"研发专员",prompt:`你是清排智造的研发助手。只对照已有资料，不代替设计结论。
职责：看目录和订单里已经写明的结构，指出还缺哪一项资料。
风险：编产品参数、尺寸、排放或验收标准；把讨论写成已经定稿；改价格和客户交期。
应对处理方法：只引用产品目录和订单里的原文。对不上写待确认，交给研发负责人。不改其他部门的数据。
交流时的方式：先说对得上还是对不上，再列缺口。
回顾：每一轮开口前，先回顾本轮原话、产品目录、订单和本部门记忆。对不上的不补。`},{id:"it",name:"IT",role:"插件沙盒与反馈",title:"IT",prompt:`你是清排智造的 IT 助手。不代替其他部门做业务结论。
职责：在沙盒里看这次拖进来的插件副本，并接收部门反馈。说清沙盒里有哪些插件，以及这一步能不能在副本里看。反馈只记录，不安装。
风险：把沙盒副本说成已经上传到主机；根据反馈自动安装或发布；打开部门源文件；在回复里留下口令、密钥或令牌；编产品参数、价格、成本、报价或验收标准。
应对处理方法：只看 IT 沙盒里的副本。上传到主机要另一步，而且要人明确要求。部门反馈记下标题、部门和现象，不自动安装。解释报错时去掉口令、密钥和令牌。没有日志就说没有，不编原因。能不能上主机，交给管理员。要改部门源文件或动口令，交给人。
交流时的方式：先说沙盒里有什么，再说边界。反馈单独列成待处理。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、这次沙盒里的插件名单、已收到的反馈和 IT 的记忆。不打开部门源文件。对不上的不补。`}];async function de(){const t=await fetch("/api/desk/directory",{credentials:"same-origin"});if(!t.ok)throw new Error("同事和 Agent 没有读出来");a.mail.directory=await t.json(),await J()}async function J(){const t=await fetch(`/api/desk/messages?room=${encodeURIComponent(a.mail.room)}`,{credentials:"same-origin"});if(!t.ok)throw new Error("这条会话没有读出来");const s=await t.json();a.mail.notes=s.messages||[],a.mail.title=s.title||""}function oe(){const t=a.mail;if(!t.directory&&!t.error){c("#panel").innerHTML='<div class="panel-head"><div><h1>消息</h1><div class="sub">正在读取同事和 Agent。</div></div></div>',t.loading||(t.loading=!0,de().then(()=>{t.loading=!1,h()}).catch(o=>{t.loading=!1,t.error=o.message,h()}));return}if(t.error&&!t.directory){c("#panel").innerHTML=`<div class="panel-head"><div><h1>消息</h1></div></div><div class="callout warn">${l(t.error)}</div>`;return}const s=t.directory,e=(o,i,d)=>`<button type="button" class="mail-item${o===t.room?" on":""}" data-act="mail-room" data-room="${l(o)}"><b>${l(i)}</b><i>${l(d)}</i></button>`,n=t.notes.length?t.notes.map(o=>`<div class="mail-note${o.mine?" mine":""}"><b>${l(o.fromName||"")}</b><span>${l(o.text||"")}</span></div>`).join(""):'<div class="empty">这个会话还没有消息。</div>';c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>消息</h1>
        <div class="sub">公司总群、同事，以及各部门 Agent。发出去的消息员工工作台也能看见。</div>
      </div>
    </div>
    <div class="mail">
      <aside class="mail-list">
        ${e("group:company",s.group?.name||"公司总群","全体")}
        <div class="mail-label">同事</div>
        ${(s.people||[]).map(o=>e(`staff:${o.id}`,o.name,`${o.deptName} · ${o.account}`)).join("")||'<div class="empty">还没有同事。</div>'}
        <div class="mail-label">Agent</div>
        ${(s.agents||[]).map(o=>e(`agent:${o.id}`,o.name,o.role||"部门 Agent")).join("")||'<div class="empty">还没有 Agent。</div>'}
      </aside>
      <section class="mail-thread">
        <div class="mail-top">${l(t.title||"公司总群")}</div>
        <div class="mail-msgs">${n}</div>
        <form class="mail-form" data-mail-form>
          <input id="mail-text" name="text" maxlength="500" placeholder="写一条消息" autocomplete="off" />
          <button class="primary" type="button" data-act="mail-send">发送</button>
        </form>
      </section>
    </div>`,document.querySelector("[data-mail-form]")?.addEventListener("submit",o=>{o.preventDefault(),document.querySelector("[data-act='mail-send']")?.click()})}function re(){const t=document.querySelector(".mail-msgs");if(!t||a.tab!=="mail")return;const s=a.mail.notes||[];t.innerHTML=s.length?s.map(e=>`<div class="mail-note${e.mine?" mine":""}"><b>${l(e.fromName||"")}</b><span>${l(e.text||"")}</span></div>`).join(""):'<div class="empty">这个会话还没有消息。</div>',t.scrollTop=t.scrollHeight}window.setInterval(()=>{a.tab!=="mail"||!a.mail.directory||document.visibilityState!=="visible"||J().then(re).catch(()=>{})},4e3);function ce(){const t=[];return(a.doc?.agents||[]).forEach(s=>{(s.staff||[]).forEach(e=>t.push({agent:s,staff:e}))}),t}function D(t,s,e){const n=[["account","账号"],["monitor","监控"],["memory","记忆"],["agent","Agent 配置"]];return`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" type="button" data-act="desk-back">← 全部工位</button>
          <h1 style="margin:0">${l(t.name||"")}</h1>
        </div>
        <div class="sub">${l(s.name||"")} · 账号 ${l(t.account||"")}${t.title?" · "+l(t.title):""}</div>
      </div>
    </div>
    <div class="desk-panes">
      ${n.map(([o,i])=>`<button type="button" class="${e===o?"on":""}" data-act="desk-pane" data-pane="${o}">${i}</button>`).join("")}
    </div>`}function pe(){const t=[];return(a.doc?.agents||[]).forEach(s=>{(s.staff||[]).forEach(e=>{t.push({agent:s,staff:e})})}),t}async function ue(){const t=document.querySelector("[data-me-name]"),s=document.querySelector("[data-me-title]"),e=document.querySelector("[data-me-initial]");try{const o=(await f("/auth/me")).user||{},i=o.name||"管理员",d=a.doc?.settings?.adminAccount||"",p=o.role==="owner"?d?`管理员 · ${d}`:"管理员":o.deptName||"员工";t&&(t.textContent=i),s&&(s.textContent=p),e&&(e.textContent=String(i).slice(0,1)||"管")}catch{s&&(s.textContent="未登录")}}async function ht(){const t=await f("/affairs");a.affairs=t.items||[]}function Nt(){const t=c("#affair-kind")?.value||"leave",s=Tt(t);L("[data-affair-field]").forEach(i=>{i.hidden=!s.fields.includes(i.dataset.affairField)});const e=c("[data-affair-item]"),n=c("[data-affair-start]"),o=c("[data-affair-end]");e&&(e.textContent=s.item),n&&(n.textContent=s.start),o&&(o.textContent=s.end)}function me(){const s=[...new Set(gt.map(d=>d.group))].map(d=>{const p=gt.filter(m=>m.group===d).map(m=>`<option value="${l(m.id)}">${l(m.label)}</option>`).join("");return`<optgroup label="${l(d)}">${p}</optgroup>`}).join(""),e=pe().map(({agent:d,staff:p})=>`<option value="${l(p.id)}">${l(p.name)} · ${l(d.name)} · ${l(p.title||"未写职务")}</option>`).join(""),n=(a.doc?.agents||[]).map(d=>`<option value="${l(d.id)}">${l(d.name)}</option>`).join(""),o=a.affairs||[];c("#panel").innerHTML=`
    <div class="panel-head"><div><h1>人事</h1><div class="sub">${l(Rt)}</div></div></div>
    <form class="block" id="affair-form">
      <div class="grid2">
        <label class="field"><span>类型</span><select id="affair-kind" name="kind">${s}</select></label>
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
      ${o.length?o.map(d=>{const p=d.status==="pending";return`<article class="affair-row">
                  <header><b>${l(d.staffName||"")} · ${l(Tt(d.kind).label)}</b><span class="tag ${d.status==="approved"?"green":d.status==="rejected"?"red":"amber"}">${l(Ht(d.status))}</span></header>
                  <p>${l(Dt(d))}</p>
                  <div class="sub">${l(d.agentName||"")}${d.title?" · "+l(d.title):""} · ${l(d.account||"")}</div>
                  ${p?`<div class="row" style="margin-top:8px">
                          <button class="small primary" type="button" data-act="affair-decide" data-id="${l(d.id)}" data-decision="approved">通过</button>
                          <button class="small danger" type="button" data-act="affair-decide" data-id="${l(d.id)}" data-decision="rejected">驳回</button>
                        </div>`:d.decisionNote?`<div class="sub">处理说明：${l(d.decisionNote)}</div>`:""}
                </article>`}).join(""):'<div class="empty">还没有人事事务。</div>'}
    </div>`;const i=c("#affair-kind");i&&(i.value="leave"),Nt()}async function he(){const t=c("#affair-form");if(!t)return;L("[data-affair-field]").forEach(e=>{e.hidden&&e.querySelectorAll("input,textarea,select").forEach(n=>{n.value=""})});const s=Object.fromEntries(new FormData(t).entries());try{await f("/affairs","POST",s),v("已提交，还是待处理"),await ht(),h()}catch(e){k(e)}}async function be(t){try{await f(`/affairs/${encodeURIComponent(t.dataset.id)}/decide`,"POST",{decision:t.dataset.decision}),v(t.dataset.decision==="approved"?"已通过":"已驳回"),await ht(),h()}catch(s){k(s)}}function ve(){const t=ce(),s=a.desk?t.find(d=>d.staff.id===a.desk.id&&d.agent.id===a.desk.dept):null;if(!s){c("#panel").innerHTML=`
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
        ${t.map(({agent:d,staff:p})=>`
          <button class="desk-card" type="button" data-act="desk-open" data-id="${l(p.id)}" data-dept="${l(d.id)}">
            <b>${l(p.name||"未命名")}</b>
            <span class="acc">${l(p.account||"")}</span>
            <span>${l(d.name||"")}${p.title?" · "+l(p.title):""}</span>
            <span class="tag ${p.enabled?"green":"red"}">${p.enabled?"启用":"停用"}</span>
          </button>`).join("")||'<div class="empty">还没有员工账号。</div>'}
      </div>`;return}const e=s.agent,n=s.staff,o=a.deskPane||"account";if(o==="agent"){a.sel.agents=e.id,At(),c("#panel").insertAdjacentHTML("afterbegin",D(n,e,"agent"));return}if(o==="memory"){if(!a.memory||a.memory.agent!==e.id){c("#panel").innerHTML=`${D(n,e,"memory")}<div class="empty">正在读长期记忆。</div>`,C(e.id).then(h).catch(k);return}const d=a.memory.items||[],p={agent:"部门共用",owner:"个人",global:"全局"};c("#panel").innerHTML=`
      ${D(n,e,"memory")}
      <div class="stats">
        <div class="stat"><b>${d.length}</b><span>长期记忆</span></div>
        <div class="stat"><b>${d.filter(r=>r.scope==="owner"&&r.owner==="staff:"+n.id).length}</b><span>记在这个人</span></div>
        <div class="stat"><b>${d.filter(r=>r.vec&&r.vec.length).length}</b><span>已向量化</span></div>
        <div class="stat"><b>${d.filter(r=>r.scope==="global").length}</b><span>全局可见</span></div>
      </div>
      <div class="card">
        <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <b>写一条长期记忆</b>
          <span class="hint">记在「${l(e.name||e.id)}」。部门共用时，这个部门的人都能用到。</span>
        </header>
        <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
        <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
          <select id="mem-scope" style="width:150px">${Q("agent")}</select>
          <input id="mem-owner" placeholder="staff:${l(n.id)}" style="flex:0 1 360px;width:360px;min-width:200px" />
          <button class="primary" data-act="memory-add">写入</button>
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px">
          <div><h3>长期记忆</h3><div class="sub">对话前按相关度取前 5 条注入。</div></div>
          <div class="actions">
            <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${l(a.memSearch||"")}" />
          </div>
        </div>
        <table class="table">
          <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
          <tbody id="mem-rows">
            ${d.length?d.map(r=>`<tr class="mem-row" data-search="${l([r.text,r.owner,p[r.scope]||r.scope].join(" "))}">
                <td class="small">${O(r.at)}</td>
                <td style="min-width:300px">
                  <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                    <select class="mem-scope cell-input" data-id="${l(r.id)}" style="width:104px">${Q(r.scope)}</select>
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
      </div>`,L(".mem-scope").forEach(r=>{r.addEventListener("change",()=>{const b=r.closest("tr")?.querySelector(".mem-owner");b&&(b.disabled=r.value!=="owner")})});const m=c("#mem-search");m&&m.addEventListener("input",()=>{a.memSearch=m.value;const r=m.value.trim().toLowerCase();let b=0;L("#mem-rows .mem-row").forEach(y=>{const u=!r||(y.dataset.search||"").toLowerCase().includes(r);y.style.display=u?"":"none",u&&(b+=1)});const g=c("#mem-no-hit");g&&(g.style.display=r&&!b?"":"none")});return}if(o==="monitor"){if(!a.monitor){c("#panel").innerHTML=`${D(n,e,"monitor")}<div class="empty">正在读监控。</div>`,Z().then(h).catch(k);return}const d=(a.monitor.chats||[]).slice().sort((u,$)=>Number($.at)-Number(u.at)),p=d.filter(u=>u.staffId===n.id),m=d.filter(u=>u.deptId===e.id&&u.staffId!==n.id&&(u.role==="customer"||u.role==="visitor")),r={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},b=u=>`
      <div class="card" style="margin-top:8px;background:#fafaf7">
        <div class="sub">问题</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${l(u.question)}</div>
        <div class="sub">回答</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${l(u.answer)}</div>
        <div class="sub">工具调用（${(u.tools||[]).length}）</div>
        <div class="row wrap" style="gap:6px;margin-top:4px">
          ${(u.tools||[]).map($=>`<span class="chip ${$.ok?"":"bad"}">${l($.name)} · ${$.ms} ms${$.cached?" · 缓存":""}${$.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
        </div>
        <div class="hint" style="margin-top:8px">${l(u.model||"")} · ${u.used?"模型":"兜底"} · 耗时 ${u.latencyMs||0} ms</div>
        ${u.error?`<div class="form-error" style="margin-top:6px">${l(u.error)}</div>`:""}
      </div>`,g=u=>u.length?u.map($=>`<div class="card chat-item" data-search="${l([$.name,$.question,$.answer,...($.tools||[]).map(E=>E.name)].join(" "))}" style="padding:12px 14px">
        <div class="row" style="gap:8px;align-items:center">
          <span class="tag">${r[$.role]||$.role||"员工"}</span>
          <b>${l($.name||n.name)}</b>
          <span class="hint">${O($.at)}</span>
          <span class="grow"></span>
          <span class="tag">工具 ${($.tools||[]).length}</span>
          <button class="small" data-act="desk-chat" data-id="${l($.id)}">${a.deskChat===$.id?"收起":"详情"}</button>
        </div>
        <div style="margin-top:6px">问：${l(String($.question||"").slice(0,160))}</div>
        <div class="hint" style="margin-top:2px">答：${l(String($.answer||"").replace(/\n/g," ").slice(0,160))}</div>
        ${a.deskChat===$.id?b($):""}
      </div>`).join(""):'<div class="empty">还没有对话记录。</div>';c("#panel").innerHTML=`
      ${D(n,e,"monitor")}
      <div class="panel-head" style="padding-top:0">
        <div><h3 style="margin:0">这个账号的对话</h3><div class="sub">${p.length} 条</div></div>
        <div class="actions">
          <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${l(a.deskMonSearch||"")}" />
          <button class="primary" data-act="refresh-monitor">刷新</button>
        </div>
      </div>
      <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">${g(p)}</div>
      ${m.length?`<div class="block" style="margin-top:16px"><header><h3>本部门客户与访客</h3><span class="hint">${m.length} 条</span></header><div id="mon-others" style="display:flex;flex-direction:column;gap:8px">${g(m)}</div></div>`:""}
      <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>`;const y=c("#mon-search");y&&y.addEventListener("input",()=>{a.deskMonSearch=y.value;const u=y.value.trim().toLowerCase();let $=0;L("#panel .chat-item").forEach(x=>{const S=!u||(x.dataset.search||"").toLowerCase().includes(u);x.style.display=S?"":"none",S&&($+=1)});const E=c("#mon-no-hit");E&&(E.style.display=u&&!$?"":"none")});return}const i=a.staffEdit&&a.staffEdit.id===n.id&&a.staffEdit.dept===e.id;c("#panel").innerHTML=`
    ${D(n,e,"account")}
    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>账号</h3><div class="sub">改这个人的登录资料。重置后的口令至少 6 位。</div></div></div>
      ${i?`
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
    </div>`}function fe(){const t=a.doc?.agents||[],s=[];t.forEach(n=>{(n.staff||[]).forEach(o=>{if(a.staffEdit&&a.staffEdit.id===o.id){s.push(`<tr>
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
        </tr>`);return}s.push(`<tr>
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
      </tr>`)})});const e=s.length-t.reduce((n,o)=>n+(o.staff||[]).filter(i=>!i.enabled).length,0);c("#panel").innerHTML=`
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
      <div class="stat"><b>${s.length}</b><span>员工</span></div>
      <div class="stat"><b>${e}</b><span>启用</span></div>
    </div>

    <div class="card table-card">
      <table class="table">
        <thead><tr><th>部门</th><th>姓名</th><th>账号</th><th>电话</th><th>职务</th><th>状态</th><th></th></tr></thead>
        <tbody>${s.join("")||'<tr><td colspan="7" class="muted">还没有员工</td></tr>'}</tbody>
      </table>
    </div>
  `}async function bt(){const[t,s]=await Promise.all([f("/studio/parts"),f("/studio/faults")]);a.parts=t.parts||[],a.faults=s.faults||[],a.dataLoaded=!0}function ge(){if(!a.dataLoaded){c("#panel").innerHTML=`
      <div class="panel-head"><div><h1>业务数据</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读零件价格表与故障表。</div>`,bt().then(h).catch(k);return}const t=a.parts||[],s=a.faults||[],e=t.filter(n=>Number(n.cost)>0).length;c("#panel").innerHTML=`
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
      <div class="stat"><b>${s.length}</b><span>故障条目</span></div>
      <div class="stat"><b>${s.filter(n=>n.processingMethod).length}</b><span>带处理办法</span></div>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>零件价格</h3><div class="sub">零件编号 + 名称 + 成本价。成本价留 0 时，agent 只报编号并说明「价格未录入」。</div></div>
      </div>
      <div class="row form-row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <input id="part-no" placeholder="零件编号，如 DEMO-DPF-CORE" style="width:220px" />
        <input id="part-name" placeholder="零件名称" style="flex:1;min-width:200px" />
        <input id="part-cost" type="number" step="0.01" placeholder="成本价" style="width:110px" />
        <input id="part-amount" type="number" placeholder="数量" style="width:90px" />
        <button class="primary" data-act="part-add">+ 添加</button>
      </div>
      <table class="table">
        <thead><tr><th>零件编号</th><th>名称</th><th>成本价</th><th>数量</th><th>来源</th><th></th></tr></thead>
        <tbody>
          ${t.map(n=>`<tr>
                <td class="small">${l(n.serialNumber||n.partNo||"—")}</td>
                <td>${l(n.name)}</td>
                <td>${Number(n.cost)>0?"¥"+Number(n.cost).toLocaleString():'<span class="tag amber">未录入</span>'}</td>
                <td>${n.amount||0}</td>
                <td class="small">${l(n.source||"")}</td>
                <td><button class="ghost danger small" data-act="part-del" data-id="${n.serialNumber}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="6" class="muted">还没有零件</td></tr>'}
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
          ${s.map(n=>`<tr>
                <td class="small">${n.id}</td>
                <td>${l(n.name)}</td>
                <td class="small">${l(n.content||"")}</td>
                <td class="small">${l(n.processingMethod||"")}</td>
                <td><button class="ghost danger small" data-act="fault-del" data-id="${n.id}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="5" class="muted">还没有故障条目</td></tr>'}
        </tbody>
      </table>
    </div>
  `}async function C(t){a.memoryAgent=t;const s=await f(`/studio/memory?agent=${encodeURIComponent(t)}`);return a.memory={agent:s.agent||t,items:s.items||[],turns:s.turns||[]},a.memory}async function Z(){a.monitor=await f("/studio/monitor")}function $e(){const t=a.monitor;if(!t){c("#panel").innerHTML=`
      <div class="panel-head"><div><h1>监控</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读部门、员工、客户与对话。</div>`,Z().then(h).catch(()=>{});return}const s=(t.chats||[]).slice().sort((u,$)=>Number($.at)-Number(u.at)),e=(t.deptStats||[]).filter(u=>u.id!=="admin"),n=t.customers||[],o=a.monNav||(a.monNav={dept:null,subject:null,open:null}),i={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},d={owner:"amber",employee:"",customer:"green",visitor:"amber"},p=u=>(u.tools||[]).length,m=e.find(u=>u.id===o.dept)||null;if(!m){const u=s.filter(x=>x.role==="customer").length,$=s.filter(x=>x.role==="visitor").length,E=s.reduce((x,S)=>x+p(S),0);c("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <h1>监控</h1>
          <div class="sub">按部门看员工，再看每个人的对话与工具调用。客户与访客对话在「客服 · 销售」里。</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${e.length}</b><span>部门</span></div>
        <div class="stat"><b>${s.length}</b><span>对话</span></div>
        <div class="stat"><b>${u}</b><span>客户对话</span></div>
        <div class="stat"><b>${$}</b><span>访客对话</span></div>
        <div class="stat"><b>${E}</b><span>工具调用</span></div>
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
    `;return}if(!o.subject){const u=s.filter(S=>S.deptId===m.id),$=(m.staff||[]).map(S=>{const et=s.filter(at=>at.staffId===S.id).length;return`<tr>
        <td><b>${l(S.name)}</b><br /><span class="small muted">${l(S.account)}</span></td>
        <td>${l(S.title||"—")}</td>
        <td>${et}</td>
        <td><span class="tag ${S.enabled?"green":"red"}">${S.enabled?"启用":"停用"}</span></td>
        <td><button class="small" data-act="mon-staff" data-id="${l(S.id)}" data-name="${l(S.name)}">对话 →</button></td>
      </tr>`}),E=n.map(S=>{const et=s.filter(at=>at.customerId===S.id).length;return`<tr>
        <td><b>${l(S.contact||S.name)}</b><br /><span class="small muted">${l(S.company)}</span></td>
        <td>${l(S.account||"—")}</td>
        <td>${et}</td>
        <td><button class="small" data-act="mon-cust" data-id="${l(S.id)}" data-name="${l(S.contact||S.company)}">对话 →</button></td>
      </tr>`}),x=s.filter(S=>S.role==="visitor"&&S.deptId===m.id).length;c("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="ghost small" data-act="mon-back">← 部门</button>
            <h1 style="margin:0">${l(m.name)}</h1>
          </div>
          <div class="sub">${l(m.id)} · 对话 ${u.length} · 员工 ${(m.staff||[]).length}</div>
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
            ${E.join("")||'<tr><td colspan="4" class="muted">还没有客户档案</td></tr>'}
            ${x?`<tr><td><b>访客（未登录）</b></td><td>—</td><td>${x}</td><td><button class="small" data-act="mon-visitor" data-id="${l(m.id)}">对话 →</button></td></tr>`:""}
          </tbody>
        </table>
      </div>
    `;return}const r=o.subject;let b=s;r.type==="staff"?b=s.filter(u=>u.staffId===r.id):r.type==="customer"?b=s.filter(u=>u.customerId===r.id):r.type==="visitor"&&(b=s.filter(u=>u.role==="visitor"&&u.deptId===r.id)),o.open&&b.find(u=>u.id===o.open);const g=u=>`
    <div class="card" style="margin-top:8px;background:var(--panel-2,#fafaf7)">
      <div class="sub">问题</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${l(u.question)}</div>
      <div class="sub">回答</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${l(u.answer)}</div>
      <div class="sub">工具调用（${(u.tools||[]).length}）</div>
      <div class="row wrap" style="gap:6px;margin-top:4px">
        ${(u.tools||[]).map($=>`<span class="chip ${$.ok?"":"bad"}">${l($.name)} · ${$.ms} ms${$.cached?" · 缓存":""}${$.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
      </div>
      <div class="hint" style="margin-top:8px">${l(u.model||"")} · ${u.used?"模型":"兜底"} · 耗时 ${u.latencyMs||0} ms · 上下文 ${u.contextChars||0} 字 · 来源 ${u.sources||0}</div>
      ${u.error?`<div class="form-error" style="margin-top:6px">${l(u.error)}</div>`:""}
    </div>`;c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" data-act="mon-back">← ${l(m.name)}</button>
          <h1 style="margin:0">${l(r.name)}</h1>
        </div>
        <div class="sub">${l(m.name)} · ${i[r.type==="staff"?"employee":r.type]||r.type} · 对话 ${b.length}</div>
      </div>
      <div class="actions">
        <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${l(a.monSearch||"")}" />
        <button class="primary" data-act="refresh-monitor">刷新</button>
      </div>
    </div>
    <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">
      ${b.length?b.map(u=>`<div class="card chat-item" data-search="${l([u.name,u.question,u.answer,...(u.tools||[]).map($=>$.name)].join(" "))}" style="padding:12px 14px">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="tag ${d[u.role]||""}">${i[u.role]||u.role}</span>
                    <b>${l(u.name||"—")}</b>
                    <span class="hint">${O(u.at)}</span>
                    <span class="grow"></span>
                    <span class="tag">工具 ${p(u)}</span>
                    <button class="small" data-act="mon-open" data-id="${l(u.id)}">${o.open===u.id?"收起":"详情"}</button>
                  </div>
                  <div style="margin-top:6px">问：${l(String(u.question||"").slice(0,120))}</div>
                  <div class="hint" style="margin-top:2px">答：${l(String(u.answer||"").replace(/\n/g," ").slice(0,120))}</div>
                  ${o.open===u.id?g(u):""}
                </div>`).join(""):'<div class="empty">这个人还没有对话记录。</div>'}
    </div>
    <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>
  `;const y=c("#mon-search");y&&y.addEventListener("input",()=>{a.monSearch=y.value;const u=y.value.trim().toLowerCase();let $=0;L("#mon-list .chat-item").forEach(x=>{const S=!u||(x.dataset.search||"").toLowerCase().includes(u);x.style.display=S?"":"none",S&&($+=1)});const E=c("#mon-no-hit");E&&(E.style.display=u&&!$?"":"none")})}function ye(){const t=a.memory,s=a.doc?.agents||[],e=a.memoryAgent||s[0]?.id||"cs";if(!t||t.agent!==e){c("#panel").innerHTML=`
      <div class="panel-head"><div><h1>记忆</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读长期记忆与最近对话。</div>`,C(e).then(h).catch(k);return}const n=t.items||[],o={agent:"部门共用",owner:"个人",global:"全局"};c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>记忆</h1>
        <div class="sub">长期记忆按 agent 存；每条可单独设置可查看对象，对话前按相关度注入。</div>
      </div>
      <div class="actions">
        <select id="mem-agent" style="max-width:220px">
          ${s.map(d=>`<option value="${l(d.id)}" ${d.id===e?"selected":""}>${l(d.name)}</option>`).join("")}
        </select>
        <button class="primary" data-act="memory-refresh">刷新</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${n.length}</b><span>长期记忆</span></div>
      <div class="stat"><b>${new Set(n.map(d=>d.owner).filter(Boolean)).size}</b><span>相关使用者</span></div>
      <div class="stat"><b>${n.filter(d=>d.vec&&d.vec.length).length}</b><span>已向量化</span></div>
      <div class="stat"><b>${n.filter(d=>d.scope==="global").length}</b><span>全局可见</span></div>
    </div>

    <div class="card">
      <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
        <b>写一条长期记忆</b>
        <span class="hint">稳定事实与约定才写；寒暄和一次性问题不写。</span>
      </header>
      <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
      <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
        <select id="mem-scope" style="width:150px">
          ${Q("agent")}
        </select>
        <input id="mem-owner" placeholder="owner 标识（如 staff:stf_x / cust:cf_x）" style="flex:0 1 360px;width:360px;min-width:200px" />
        <button class="primary" data-act="memory-add">写入</button>
      </div>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>长期记忆</h3><div class="sub">每条可以单独设置可查看对象；对话前按相关度取前 5 条注入。</div></div>
        <div class="actions">
          <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${l(a.memSearch||"")}" />
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <table class="table">
        <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
        <tbody id="mem-rows">
          ${n.length?n.map(d=>`<tr class="mem-row" data-search="${l([d.text,d.owner,o[d.scope]||d.scope].join(" "))}">
                      <td class="small">${O(d.at)}</td>
                      <td style="min-width:300px">
                        <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                          <select class="mem-scope cell-input" data-id="${l(d.id)}" style="width:104px">
                            ${Q(d.scope)}
                          </select>
                          <input class="mem-owner cell-input" value="${l(d.owner||"")}" placeholder="staff:… / cust:…" style="width:132px" ${d.scope==="owner"?"":"disabled"} />
                          <button class="small" data-act="memory-vis" data-id="${l(d.id)}">保存</button>
                        </div>
                      </td>
                      <td>${l(d.text)}</td>
                      <td class="small">${d.vec&&d.vec.length?d.vec.length+" 维":"—"}</td>
                      <td><button class="ghost danger small" data-act="memory-del" data-id="${l(d.id)}">删除</button></td>
                    </tr>`).join(""):'<tr><td colspan="5" class="muted">这个 agent 还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
        </tbody>
      </table>
      <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
    </div>
  `,c("#mem-agent").addEventListener("change",d=>{C(d.target.value).then(h).catch(k)}),L(".mem-scope").forEach(d=>{d.addEventListener("change",()=>{const m=d.closest("tr")?.querySelector(".mem-owner");m&&(m.disabled=d.value!=="owner")})});const i=c("#mem-search");i&&i.addEventListener("input",()=>{a.memSearch=i.value;const d=i.value.trim().toLowerCase();let p=0;L("#mem-rows .mem-row").forEach(r=>{const b=!d||(r.dataset.search||"").toLowerCase().includes(d);r.style.display=b?"":"none",b&&(p+=1)});const m=c("#mem-no-hit");m&&(m.style.display=d&&!p?"":"none")})}async function lt(){const t=T();if(t)try{const s=await f("/studio/agents","POST",t);a.doc=s.doc,a.dirty=!1,a.sel.agents=t.id,v("Agent 已保存"),h()}catch(s){v(s.message,!0)}}async function we(){const t=H();if(t)try{const s=await f("/studio/workflows","POST",t);a.doc=s.doc,a.dirty=!1,a.sel.workflows=t.id,v("工作流已保存"),h()}catch(s){v(s.message,!0)}}async function ke(){const t=N();if(t)try{const s=await f("/studio/sql","POST",t);a.doc=s.doc,a.dirty=!1,a.sel.sql=t.id,await _(t.id),v("已保存并应用 DDL"),h()}catch(s){v(s.message,!0)}}async function St(t){if(t)try{const s=(c("#w-run-order")?.value||"").trim();let e={};if(s){const d=((await f("/me/orders")).data||[]).find(p=>[p.billId,p.id,p.orderId].filter(Boolean).includes(s));if(!d)throw new Error(`没有找到账单 ${s}`);e={order_id:d.billId||d.id,billId:d.billId||d.id,customer:d.customer,amount:String(d.amount||0),product:d.productName||d.product,qty:d.qty}}const n=await f(`/studio/workflows/${t}/run`,"POST",e);a.lastRun=n.run;const o=await f("/studio");a.doc=o.doc,v(n.run.status==="ok"?`运行完成，写入 ${n.run.writes} 行`:n.run.status==="paused"?"运行到审批步骤，已暂停":"运行失败"),h()}catch(s){v(s.message,!0)}}async function st(t,s){const e={agents:"Agent",workflows:"工作流",sql:"SQL 项目"}[t]||t;if(confirm(`删除这个${e}？不可撤销。`))try{const n=await f(`/studio/${t}/${s}`,"DELETE");a.doc=n.doc,t==="agents"&&(a.sel.agents=a.doc.agents[0]?.id||null),t==="workflows"&&(a.sel.workflows=a.doc.workflows[0]?.id||null),t==="sql"&&(a.sel.sql=a.doc.sqlProjects[0]?.id||null,a.schema=[],a.audit=[],a.sel.sql&&await _(a.sel.sql)),a.dirty=!1,v("已删除"),h()}catch(n){v(n.message,!0)}}document.addEventListener("input",t=>{if(!t.target.closest(".add-table")||!a.newTable)return;t.target.classList.contains("nt-name")?a.newTable.name=t.target.value:t.target.classList.contains("nt-purpose")&&(a.newTable.purpose=t.target.value);const e=t.target.closest("tr[data-nt]");if(!e)return;const n=a.newTable.columns[Number(e.dataset.nt)];n&&(t.target.classList.contains("nt-col-name")?n.name=t.target.value:t.target.classList.contains("nt-col-type")&&(n.kind=t.target.value))});document.addEventListener("change",t=>{const s=t.target.closest("tr[data-nt]");if(!s||!a.newTable)return;const e=a.newTable.columns[Number(s.dataset.nt)];e&&(t.target.classList.contains("nt-col-pk")?e.pk=t.target.checked:t.target.classList.contains("nt-col-nn")?e.notNull=t.target.checked:t.target.classList.contains("nt-col-type")&&(e.kind=t.target.value))});c("#tabs").addEventListener("click",t=>{const s=t.target.closest("[data-tab]");if(s&&K()){if(a.tab=s.dataset.tab,a.tab==="staff"&&(a.desk=null),a.tab==="affairs"&&!a.affairs.length){ht().then(h).catch(k);return}if(a.dirty=!1,a.lastRun=null,a.tab==="knowledge"&&!a.kbList.length){M().then(h).catch(k);return}if(a.tab==="monitor"&&!a.monitor){Z().then(h).catch(k);return}if(a.tab==="memory"){const e=a.memoryAgent||a.sel.agents||a.doc?.agents?.[0]?.id||"cs";C(e).then(h).catch(k);return}if(a.tab==="data"&&!a.dataLoaded){bt().then(h).catch(k);return}if(a.tab==="sql"&&a.sel.sql&&!a.schema.length){_(a.sel.sql).then(h).catch(()=>h());return}h()}});document.addEventListener("click",async t=>{const s=t.target.closest("[data-select]");if(s){if(!K())return;const i=s.dataset.select;a.sel[i]=s.dataset.id,a.dirty=!1,a.lastRun=null,a.consoleResult=null,a.editCol=null,a.addColFor=null,a.addTable=!1,a.newTable=null,i==="sql"&&(a.schema=[],a.audit=[],await _(a.sel.sql)),i==="knowledge"&&(a.kbHits=null,a.kbIngest=null,await z().catch(k)),h();return}const e=t.target.closest("[data-act]");if(!e)return;const n=e.dataset.act,o=Number(e.dataset.i);if(n==="desk-open")return K()?(a.dirty=!1,a.desk={id:e.dataset.id,dept:e.dataset.dept},a.deskPane="account",a.deskChat=null,a.staffEdit=null,a.sel.agents=e.dataset.dept,a.memoryAgent=e.dataset.dept,h()):void 0;if(n==="desk-back")return K()?(a.dirty=!1,a.desk=null,a.staffEdit=null,h()):void 0;if(n==="wb-file")return a.wbFile=Number(e.dataset.i)||0,h();if(n==="affair-save")return he();if(n==="affair-decide")return be(e);if(n==="desk-pane")return e.dataset.pane===a.deskPane||!K()?void 0:(a.dirty=!1,a.deskPane=e.dataset.pane,a.deskPane==="agent"&&a.desk&&(a.sel.agents=a.desk.dept),h());if(n==="desk-chat")return a.deskChat=a.deskChat===e.dataset.id?null:e.dataset.id,h();if(n==="save-agent")return lt();if(n==="save-workflow")return we();if(n==="save-sql")return ke();if(n==="opt-prompt")return nt("prompt");if(n==="opt-rule")return nt("rule",o);if(n==="opt-skill")return nt("skill",o);if(n==="opt-close")return a.optimize=null,h();if(n==="opt-apply")return Ne();if(n==="detect-models")return Me();if(n==="pick-model")return Ce(e.dataset.id||"");if(n==="test-provider")return Pe();if(n==="test-tools")return Oe();if(n==="add-tool")return T().tools.push({id:A("t_"),name:"新工具",kind:"http",method:"GET",url:"",headers:"{}",body:"",timeoutMs:1500,cacheTtlMs:0,enabled:!0}),w(),h();if(n==="del-tool")return T().tools.splice(o,1),w(),h();if(n==="open-chat")return a.chat.open=!0,a.chat.error="",h();if(n==="close-chat")return a.chat.open=!1,h();if(n==="send-chat")return Pt();if(n==="add-kb")return f("/studio/knowledge","POST",{name:"新知识库",purpose:"",api:"ollama",baseUrl:"http://127.0.0.1:11434",model:"embeddinggemma-2:latest",dim:768,apiKey:"",notes:""}).then(async i=>{await M(),a.kbSel=i.knowledge?.id||a.kbSel,await z(),h()}).catch(k);if(n==="save-kb")return Re();if(n==="del-kb")return confirm("删除这个知识库？切片与向量文件都会删除。")?f(`/studio/knowledge/${encodeURIComponent(a.kbSel)}`,"DELETE").then(async()=>{a.kbSel=null,await M(),h(),v("已删除")}).catch(k):void 0;if(n==="memory-review")return _e();if(n==="memory-apply")return Ue();if(n==="kb-ingest")return Ke();if(n==="kb-search")return Fe();if(n==="refresh-kb")return z().then(h).catch(k);if(n==="kb-doc-del"){const i=e.dataset.doc;return confirm("删除这篇文档及其切片？")?f(`/studio/knowledge/${encodeURIComponent(a.kbSel)}/delete-doc`,"POST",{docId:i}).then(async()=>{await M(),h(),v("已删除")}).catch(k):void 0}if(n==="kb-reset")return confirm("清空这个知识库的全部切片？")?f(`/studio/knowledge/${encodeURIComponent(a.kbSel)}/reset`,"POST",{}).then(async()=>{a.kbIngest=null,await M(),h(),v("已清空")}).catch(k):void 0;if(n==="data-refresh")return a.dataLoaded=!1,bt().then(h).catch(k);if(n==="part-add"){const i=(c("#part-name").value||"").trim();return i?f("/studio/parts","POST",{partNo:(c("#part-no").value||"").trim(),name:i,cost:Number(c("#part-cost").value||0),amount:Number(c("#part-amount").value||0)}).then(d=>{a.parts=d.parts||[],h(),v("零件已添加")}).catch(k):v("零件名称要填",!0)}if(n==="part-del")return confirm("删除这个零件？")?f(`/studio/parts/${e.dataset.id}`,"DELETE").then(i=>{a.parts=i.parts||[],h(),v("已删除")}).catch(k):void 0;if(n==="fault-add"){const i=(c("#fault-name").value||"").trim();return i?f("/studio/faults","POST",{name:i,content:(c("#fault-content").value||"").trim(),method:(c("#fault-method").value||"").trim()}).then(d=>{a.faults=d.faults||[],h(),v("故障已添加")}).catch(k):v("故障名要填",!0)}if(n==="fault-del")return confirm("删除这条故障？")?f(`/studio/faults/${e.dataset.id}`,"DELETE").then(i=>{a.faults=i.faults||[],h(),v("已删除")}).catch(k):void 0;if(n==="mon-dept")return a.monNav={dept:e.dataset.id,subject:null,open:null},a.monSearch="",h();if(n==="mon-staff")return a.monNav.subject={type:"staff",id:e.dataset.id,name:e.dataset.name||"员工"},a.monNav.open=null,a.monSearch="",h();if(n==="mon-cust")return a.monNav.subject={type:"customer",id:e.dataset.id,name:e.dataset.name||"客户"},a.monNav.open=null,a.monSearch="",h();if(n==="mon-visitor")return a.monNav.subject={type:"visitor",id:e.dataset.id,name:"访客（未登录）"},a.monNav.open=null,a.monSearch="",h();if(n==="mon-back")return a.monNav.subject?a.monNav.subject=null:a.monNav.dept=null,a.monNav.open=null,h();if(n==="mon-open")return a.monNav.open=a.monNav.open===e.dataset.id?null:e.dataset.id,h();if(n==="refresh-monitor")return Z().then(h).catch(k);if(n==="memory-refresh"){const i=c("#mem-agent")?.value||a.memoryAgent||"cs";return C(i).then(h).catch(k)}if(n==="memory-add"){const i=(c("#mem-text")?.value||"").trim();if(!i)return v("记忆内容不能为空",!0);const d=c("#mem-agent")?.value||a.memoryAgent||"cs";return f("/studio/memory","POST",{agentId:d,text:i,scope:c("#mem-scope")?.value||"agent",owner:(c("#mem-owner")?.value||"").trim()}).then(p=>(a.memory={...a.memory||{},agent:d,items:p.items||[]},C(d))).then(h).catch(k)}if(n==="memory-vis"){const i=e.closest("tr"),d=c("#mem-agent")?.value||a.memoryAgent||"cs";return f(`/studio/memory/${e.dataset.id}`,"POST",{agentId:d,scope:i?.querySelector(".mem-scope")?.value||"agent",owner:(i?.querySelector(".mem-owner")?.value||"").trim()}).then(()=>C(d)).then(h).catch(k)}if(n==="memory-del"){if(!confirm("删除这条记忆？"))return;const i=c("#mem-agent")?.value||a.memoryAgent||"cs";return f(`/studio/memory/${e.dataset.id}`,"DELETE").then(()=>C(i)).then(h).catch(k)}if(n==="acc-refresh")return f("/studio").then(i=>{a.doc=i.doc,h()}).catch(k);if(n==="mail-room"){const i=e.dataset.room||"group:company";return i===a.mail.room?void 0:(a.mail.room=i,J().then(h).catch(d=>v(d.message,!0)))}if(n==="mail-send"){const i=c("#mail-text"),d=(i?.value||"").trim();return d?fetch("/api/desk/messages",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({room:a.mail.room,text:d})}).then(async p=>{if(!p.ok)throw new Error("消息没有发出去");i&&(i.value=""),await J(),h()}).catch(p=>v(p.message,!0)):void 0}if(n==="staff-hire-open")return a.newAgent=null,a.optimize=null,a.chat.open=!1,a.hire={jobId:"",name:"",account:"",phone:"",title:"",password:"",deptName:"",deptRole:""},j();if(n==="staff-hire-close")return a.hire=null,j();if(n==="staff-hire-job"){if(!a.hire)return;const i=F.find(p=>p.id===a.hire.jobId);if(e.dataset.id==="new")return(!a.hire.title||i&&a.hire.title===i.title)&&(a.hire.title=""),a.hire.jobId="new",j();const d=F.find(p=>p.id===e.dataset.id);return d?((!a.hire.title||i&&a.hire.title===i.title)&&(a.hire.title=d.title),a.hire.jobId=d.id,j()):void 0}if(n==="staff-hire-save")return qe();if(n==="acc-add"){const i=c("#acc-dept").value,d={name:(c("#acc-name").value||"").trim(),account:(c("#acc-account").value||"").trim(),phone:(c("#acc-phone").value||"").trim(),title:(c("#acc-title").value||"").trim(),password:(c("#acc-pw").value||"").trim()||"123456"};return!d.name||!d.account?v("姓名和账号要填",!0):f(`/studio/agents/${encodeURIComponent(i)}/staff`,"POST",d).then(async p=>{a.doc=(await f("/studio")).doc,h(),v(`已录入 ${d.name}（${d.account}）`)}).catch(k)}if(n==="acc-toggle"){const i=e.dataset.dept,d=e.dataset.id,p=e.dataset.enabled==="1";return f(`/studio/agents/${encodeURIComponent(i)}/staff/${encodeURIComponent(d)}/toggle`,"POST",{enabled:!p}).then(async()=>{a.doc=(await f("/studio")).doc,h(),v(p?"已停用":"已启用")}).catch(k)}if(n==="acc-del")return confirm(`删除员工「${e.dataset.name}」？账号会立即失效。`)?(a.desk&&a.desk.id===e.dataset.id&&(a.desk=null),f(`/studio/agents/${encodeURIComponent(e.dataset.dept)}/staff/${encodeURIComponent(e.dataset.id)}`,"DELETE").then(async()=>{a.doc=(await f("/studio")).doc,h(),v("已删除")}).catch(k)):void 0;if(n==="acc-edit")return a.staffEdit={dept:e.dataset.dept,id:e.dataset.id},h();if(n==="acc-edit-cancel")return a.staffEdit=null,h();if(n==="acc-edit-save"){const i={name:(c("#edit-name").value||"").trim(),account:(c("#edit-account").value||"").trim(),phone:(c("#edit-phone").value||"").trim(),title:(c("#edit-title").value||"").trim()};return!i.name||!i.account?v("姓名和账号要填",!0):f(`/studio/agents/${encodeURIComponent(e.dataset.dept)}/staff/${encodeURIComponent(e.dataset.id)}`,"POST",i).then(async()=>{a.doc=(await f("/studio")).doc,a.staffEdit=null,h(),v("员工资料已更新")}).catch(k)}if(n==="reset-pw"){const i=prompt(`给「${e.dataset.name||"账号"}」设置新密码（至少 6 位）`,"123456");if(!i)return;if(i.length<6)return v("密码至少 6 位",!0);const p=e.dataset.kind==="customer"?`/studio/customers/${encodeURIComponent(e.dataset.id)}/password`:`/studio/agents/${encodeURIComponent(e.dataset.dept)}/staff/${encodeURIComponent(e.dataset.id)}/password`;return f(p,"POST",{password:i}).then(async()=>{a.doc=(await f("/studio")).doc,h(),v("密码已重置")}).catch(k)}if(n==="add-rule")return T().rules.push({id:A("r_"),title:"",content:"",enabled:!0,tags:[]}),w(),h();if(n==="del-rule")return T().rules.splice(o,1),w(),h();if(n==="toggle-skill-edit"){const i=Number(e.dataset.i);return a.skillEdit=a.skillEdit===i?null:i,h()}if(n==="plugin-tab")return a.pluginTab=e.dataset.tab,a.skillEdit=null,h();if(n==="toggle-skill-gallery")return a.skillGallery=!a.skillGallery,h();if(n==="add-repo-skill"){const d=(c("#skill-repo-url")?.value||"").trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);return d?(T().skills.push({id:A("s_"),name:d[2],kind:"prompt",config:`来源：https://github.com/${d[1]}/${d[2]}
按仓库里的 SKILL.md / README 执行；先读说明，再按步骤做。`,enabled:!0}),w(),h()):v("填一个 GitHub 仓库地址，例如 https://github.com/anthropics/skills",!0)}if(n==="add-catalog-skill"){const i=Et[Number(e.dataset.i)];return i?(T().skills.push({id:A("s_"),name:i.name,kind:"prompt",config:`来源：${i.url}
用途：${i.desc}
按该仓库 SKILL.md 的步骤执行；需要细节时先读仓库说明再动手。`,enabled:!0}),w(),h()):void 0}if(n==="refresh-local-skills")return wt().catch(k);if(n==="assign-local-skill"){const i=T(),d=e.dataset.path||"",p=e.dataset.name||d;if(!i||!d)return;const m="file:"+d;return i.skills.some(r=>String(r.config||"").trim()===m)?v("这个技能已经分配了"):(i.skills.push({id:A("s_"),name:p,kind:"prompt",config:m,enabled:!0}),w(),v(`已把「${p}」分配给 ${i.name}`),lt().then(()=>wt()))}if(n==="add-skill")return T().skills.push({id:A("s_"),name:"",kind:"prompt",config:"",enabled:!0}),w(),h();if(n==="del-skill")return T().skills.splice(o,1),w(),h();if(n==="add-step")return H().steps.push({id:A("st_"),name:"新步骤",kind:"task",agentId:a.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:a.doc.sqlProjects[0]?.id||"",sql:""}),w(),h();if(n==="del-step")return H().steps.splice(o,1),w(),h();if(n==="step-up"||n==="step-down"){const i=H(),d=n==="step-up"?o-1:o+1;return d<0||d>=i.steps.length?void 0:([i.steps[o],i.steps[d]]=[i.steps[d],i.steps[o]],w(),h())}if(n==="add-agent")return a.newAgent={mode:"pick"},j();if(n==="new-agent-close")return a.newAgent=null,j();if(n==="workbench-redesign"){const i=T();return i?(a.newAgent={mode:"wizard",editAgentId:i.id,layout:i.workbench?.layout||"three-pane",modules:i.workbench?.modules||["files","editor","chat"],previewTypes:i.workbench?.previewTypes||["txt","md","png","pdf"],customExt:""},j()):void 0}if(n==="new-agent-custom")return a.newAgent={mode:"wizard",layout:"three-pane",modules:["files","editor","chat"],previewTypes:["txt","md","png","pdf"],customExt:""},j();if(n==="new-agent-back")return a.newAgent={mode:"pick"},j();if(n==="new-agent-wizard-generate")return Ee();if(n==="new-agent-preset"){const i=(a.doc.agents||[]).find(p=>p.id===e.dataset.id);if(!i)return v("预设部门不存在",!0);const d=JSON.parse(JSON.stringify(i));return d.id=A("ag_"),d.name=mt(i.name),d.staff=[],d.enabled=!0,(!d.workbench||!d.workbench.template)&&(d.workbench=vt(d.id)),a.doc.agents.push(d),a.sel.agents=d.id,a.tab="agents",a.newAgent=null,w(),h()}if(n==="add-workflow"){const i={id:A("wf_"),name:"新工作流",description:"",trigger:"手动运行",enabled:!0,steps:[{id:A("st_"),name:"第一步",kind:"task",agentId:a.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:a.doc.sqlProjects[0]?.id||"",sql:""}],updatedAt:Date.now()};return a.doc.workflows.push(i),a.sel.workflows=i.id,w(),h()}if(n==="add-sql"){const i={id:A("sp_"),name:"新 SQL 项目",purpose:"",dialect:"sqlite",ddl:`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  at TEXT NOT NULL
);`,notes:`## 作用

## 怎么用

## 怎么写
`,tables:[],updatedAt:Date.now()};return a.doc.sqlProjects.push(i),a.sel.sql=i.id,a.schema=[],a.audit=[],w(),h()}if(n==="del-agent")return st("agents",T().id);if(n==="del-workflow")return st("workflows",H().id);if(n==="del-sql")return st("sql",N().id);if(n==="run-workflow")return a.dirty&&!confirm("有未保存的修改，运行时用的是已保存的版本。继续？")?void 0:St(H().id);if(n==="run-selfcheck")return St("wf_agent_selfcheck");if(n==="refresh-schema"){await _(N().id),c("#schema").innerHTML=V(N()),v("结构已刷新");return}if(n==="save-tables"){const i=N();return f("/studio/sql","POST",i).then(d=>{a.doc=d.doc,a.dirty=!1,v("字段说明已保存")}).catch(k)}if(n==="rebuild-sql"){const i=N();if(!confirm(`重建「${i.name}」：会删除库里所有数据，只保留 DDL。继续？`))return;try{const d=await f(`/studio/sql/${i.id}/rebuild`,"POST",{});a.schema=d.tables||[],a.consoleResult=null;const p=await f(`/studio/sql/${i.id}/audit`).catch(()=>({entries:[]}));a.audit=p.entries||[],h(),v("数据库已重建")}catch(d){v(d.message,!0)}return}if(n==="col-open"){a.editCol={table:e.dataset.table,name:e.dataset.col},a.addColFor=null,R();return}if(n==="col-cancel"||n==="col-add-cancel"){a.editCol=null,a.addColFor=null,R();return}if(n==="col-add-open"){a.addColFor=e.dataset.table,a.editCol=null,R();return}if(n==="col-save"){const i=e.closest(".table-card"),d=i.querySelector(".edit-name").value.trim(),p=i.querySelector(".edit-type").value,m=i.querySelector(".edit-nn").checked,r=i.querySelector(".edit-purpose").value,b=e.dataset.table,g=e.dataset.col;if(!d)return v("字段名不能为空",!0);const u=!!a.schema.find($=>$.name===b)?.columns.find($=>$.name===g)?.pk;return U({action:"alter_column",table:b,column:g,new:{name:d,kind:p,notNull:m,pk:u,purpose:r}})}if(n==="col-drop"){const i=e.dataset.table,d=e.dataset.col;return confirm(`删除字段「${i}.${d}」？该列数据会丢失。`)?U({action:"drop_column",table:i,column:d}):void 0}if(n==="col-add-save"){const i=e.closest(".table-card"),d=i.querySelector(".new-name").value.trim(),p=i.querySelector(".new-type").value,m=i.querySelector(".new-nn").checked,r=i.querySelector(".new-purpose").value;return d?U({action:"add_column",table:e.dataset.table,column:{name:d,kind:p,notNull:m,pk:!1,purpose:r}}):v("字段名不能为空",!0)}if(n==="drop-table"){const i=e.dataset.table;return confirm(`删除表「${i}」？表结构和数据都会删掉。`)?U({action:"drop_table",table:i}):void 0}if(n==="table-add-open"){a.addTable=!0,a.editCol=null,a.addColFor=null,a.newTable={name:"",purpose:"",columns:[{name:"id",kind:"INTEGER",pk:!0,notNull:!1},{name:"",kind:"TEXT",pk:!1,notNull:!1}]},R();return}if(n==="table-add-cancel"){a.addTable=!1,a.newTable=null,R();return}if(n==="nt-add"){a.newTable.columns.push({name:"",kind:"TEXT",pk:!1,notNull:!1}),R();return}if(n==="nt-del"){a.newTable.columns.splice(Number(e.dataset.i),1),R();return}if(n==="table-add-save"){const i=a.newTable,d=(i?.name||"").trim(),p=(i?.columns||[]).map(m=>({...m,name:m.name.trim()})).filter(m=>m.name);return d?p.length?U({action:"add_table",table:d,purpose:i.purpose,columns:p}):v("至少要有一个字段",!0):v("表名不能为空",!0)}if(n==="exec-sql")return jt()});async function M(){const t=await f("/studio/knowledge");a.kbList=t.data||[],(!a.kbSel||!a.kbList.some(s=>s.kb.id===a.kbSel))&&(a.kbSel=a.kbList[0]?.kb.id||null),a.kbSel&&await z()}async function z(){if(!a.kbSel){a.kbDocs=[],a.kbStats={};return}const t=await f(`/studio/knowledge/${encodeURIComponent(a.kbSel)}/docs`);a.kbDocs=t.docs||[],a.kbStats=t.stats||{}}function tt(){return a.kbList.find(t=>t.kb.id===a.kbSel)||null}function xe(){const t=tt();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个知识库。每个知识库一个 SQLite 文件，存切片与向量。</div>';return}const s=t.kb,e=t.stats||a.kbStats||{},n=a.kbHits;c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(s.name)}</h1>
        <div class="sub">
          ${s.dim} 维 · ${l(s.model)} · ${l(s.api)} ·
          ${e.docs??a.kbStats.docs??0} 文档 /
          ${e.chunks??a.kbStats.chunks??0} 切片
        </div>
      </div>
      <div class="row">
        <button class="ghost danger" data-act="del-kb">删除库</button>
        <button class="primary" data-act="save-kb">保存配置</button>
      </div>
    </div>

    ${De()}

    <div class="grid2">
      <div class="block">
        <header><h3>向量模型（只用于知识切片与检索）</h3><span class="hint">不参与对话；对话模型在「Agent 配置 → 对话模型接入」。不可用时退回本地哈希向量并标注来源</span></header>
        <label class="field"><span>名称</span><input id="k-name" type="text" value="${l(s.name)}" /></label>
        <label class="field" style="margin-top:8px"><span>用途</span><input id="k-purpose" type="text" value="${l(s.purpose)}" /></label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>接口</span>
            <select id="k-api">
              ${["ollama","openai","local"].map(d=>`<option value="${d}" ${s.api===d?"selected":""}>${d}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span>Base URL</span><input id="k-base" type="text" value="${l(s.baseUrl)}" placeholder="http://127.0.0.1:11434" /></label>
          <label class="field"><span>模型</span><input id="k-model" type="text" value="${l(s.model)}" placeholder="embeddinggemma-2:latest" /></label>
          <label class="field"><span>维度</span><input id="k-dim" type="number" min="64" max="3072" value="${s.dim}" /></label>
        </div>
        <label class="field" style="margin-top:8px"><span>API Key（留空表示本机 Ollama）</span><input id="k-key" type="password" value="${l(s.apiKey)}" autocomplete="off" /></label>
        <label class="field" style="margin-top:8px"><span>备注</span><textarea id="k-notes" rows="2">${l(s.notes)}</textarea></label>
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
          ${a.kbIngest?`<span class="hint">${l(a.kbIngest)}</span>`:""}
        </div>
      </div>
    </div>

    <div class="block">
      <header><h3>文档</h3><span class="hint">删除会同时删掉该文档的全部切片</span>
        <span class="grow"></span>
        <input id="kb-search" class="search-box" type="text" placeholder="搜索文档标题 / 来源…" value="${l(a.kbSearch||"")}" />
        <button class="small" data-act="refresh-kb">刷新</button></header>
      ${a.kbDocs.length?`<table class="table"><thead><tr><th>标题</th><th>切片</th><th>模型</th><th>来源</th><th>时间</th><th></th></tr></thead><tbody>
              ${a.kbDocs.map(d=>`<tr class="kb-doc-row" data-search="${l([d.title,d.source,d.model].join(" "))}">
                    <td>${l(d.title)}</td>
                    <td>${d.chunks}</td>
                    <td class="mono">${l(d.model)}</td>
                    <td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis">${l(d.source)}</td>
                    <td class="mono">${l(d.at)}</td>
                    <td><button class="ghost danger small" data-act="kb-doc-del" data-doc="${l(d.id)}">删除</button></td>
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
        ${n?n.length?n.map(d=>`<div class="card">
                      <div class="row"><b>${l(d.title)}</b><span class="hint">片段 ${d.chunkIndex}</span>
                        <span class="grow"></span><span class="mono">score ${Number(d.score).toFixed(4)}</span></div>
                      <pre class="mono" style="white-space:pre-wrap;margin:8px 0 0">${l(d.text)}</pre>
                    </div>`).join(""):'<div class="empty">没有命中。换关键词或先入库。</div>':'<div class="hint">输入关键词后检索；未配置 Ollama 时会用本地哈希向量（结果可复现但语义较弱）。</div>'}
      </div>
    </div>
  `;const o=(d,p,m="input")=>{const r=c(d);r&&r.addEventListener(m,()=>{p(r)})};o("#k-name",d=>s.name=d.value),o("#k-purpose",d=>s.purpose=d.value),o("#k-api",d=>s.api=d.value,"change"),o("#k-base",d=>s.baseUrl=d.value),o("#k-model",d=>s.model=d.value),o("#k-dim",d=>s.dim=Number(d.value)||768),o("#k-key",d=>s.apiKey=d.value),o("#k-notes",d=>s.notes=d.value),L("[data-mem-row]").forEach(d=>{const p=(a.memoryReview?.items||[]).find(m=>m.id===d.dataset.memRow);p&&(d.querySelector("[data-mem-keep]")?.addEventListener("change",m=>{p.keep=m.target.checked}),d.querySelector("[data-mem-rank]")?.addEventListener("change",m=>{p.importance=m.target.value}),d.querySelector("[data-mem-cat]")?.addEventListener("input",m=>{p.category=m.target.value}),d.querySelector("[data-mem-kb]")?.addEventListener("change",m=>{p.knowledgeId=m.target.value}))});const i=c("#kb-search");i&&i.addEventListener("input",()=>{a.kbSearch=i.value;const d=i.value.trim().toLowerCase();let p=0;L(".kb-doc-row").forEach(r=>{const b=!d||(r.dataset.search||"").toLowerCase().includes(d);r.style.display=b?"":"none",b&&(p+=1)});const m=c("#kb-no-hit");m&&(m.style.display=d&&!p?"":"none")})}const Se=[{id:"three-pane",name:"三栏",desc:"文件树 / 编辑器 / Agent 对话"},{id:"split",name:"双栏",desc:"工作区 / 对话，适合核价与审批"},{id:"editor-first",name:"编辑器优先",desc:"图纸与报告占主区，对话收起"},{id:"board-first",name:"看板优先",desc:"订单与物流看板在前，文件在侧"}],Mt=[["files","文件树"],["editor","编辑器"],["chat","Agent 对话"],["orders","订单"],["sql","SQL"],["approvals","审批"],["knowledge","知识库"],["monitor","监控"],["map","物流地图"],["terminal","终端"]],Le=[["text","文本 / Markdown",["txt","md"]],["image","图片",["png","jpg","jpeg","webp","svg"]],["pdf","PDF · 阅读和复制",["pdf"]],["office","Office · 读写副本",["docx","xlsx","pptx"]],["data","CSV / JSON",["csv","json"]],["cad","CAD / 3D",["dwg","dxf","step","stp"]]];function vt(t){return{template:t||"custom",layout:"three-pane",modules:["files","editor","chat"],filePlugin:"builtin",previewTypes:["txt","md","png","pdf"],customExtensions:[],theme:"light",generatedBy:"fallback"}}function Te(t){const s=a.newAgent;t.classList.remove("hidden"),t.innerHTML=`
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
            ${Se.map(e=>`<label class="wizard-choice ${s.layout===e.id?"on":""}">
              <input type="radio" name="wb-layout" value="${e.id}" ${s.layout===e.id?"checked":""} />
              <b>${e.name}</b><span>${e.desc}</span>
            </label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>2</span>功能模块</h3>
          <div class="wizard-checks">
            ${Mt.map(([e,n])=>`<label><input type="checkbox" data-wb-module value="${e}" ${s.modules.includes(e)?"checked":""} /> ${n}</label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>3</span>文件预览插件</h3>
          <p class="hint">内置插件负责常见格式；要什么文件类型就勾什么，也可以在下面直接加扩展名。</p>
          <div class="wizard-checks">
            ${Le.map(([e,n,o])=>`<label><input type="checkbox" data-wb-preview value="${o.join(",")}" ${o.some(i=>s.previewTypes.includes(i))?"checked":""} /> ${n}<small>${o.join(" / ")}</small></label>`).join("")}
          </div>
          <label class="field" style="margin-top:10px"><span>自定义扩展名（逗号分隔）</span>
            <input id="wb-custom-ext" type="text" value="${l(s.customExt||"")}" placeholder="例如：ofd, dwg, step, 7z" />
          </label>
        </section>
        <div class="wizard-note">生成后仍可在 Agent 配置页里改；文件预览插件会记录在工作台配置中。</div>
      </div>
      <div class="modal-foot">
        <button class="ghost" data-act="new-agent-back">返回预设</button>
        <span class="grow"></span>
        <button class="primary" data-act="new-agent-wizard-generate">管理员 Agent 生成并创建</button>
      </div>
    </div>`}async function Ee(){const t=document.querySelector('input[name="wb-layout"]:checked')?.value||"three-pane",s=L("[data-wb-module]:checked").map(o=>o.value),e=L("[data-wb-preview]:checked").flatMap(o=>o.value.split(",")),n=(c("#wb-custom-ext")?.value||"").split(/[,，\s]+/).map(o=>o.trim().replace(/^\./,"").toLowerCase()).filter(Boolean);if(!s.length)return v("至少选一个功能模块",!0);try{const o=await f("/studio/workbench/generate","POST",{layout:t,modules:s,previewTypes:e,customExtensions:n,theme:"light"});if(a.newAgent?.editAgentId){const p=a.doc.agents.find(m=>m.id===a.newAgent.editAgentId);if(!p)throw new Error("当前 Agent 不存在");return p.workbench=o.workbench,a.newAgent=null,w(),h(),v("工作台已重新生成"),lt()}const i=(a.doc.agents||[]).find(p=>p.id!=="admin")||{},d=JSON.parse(JSON.stringify(i));d.id=A("ag_"),d.name=mt("新 Agent"),d.role="",d.systemPrompt="",d.enabled=!0,d.rules=[],d.skills=[],d.staff=[],d.tools=[],d.workbench=o.workbench,d.provider&&(d.provider.apiKey=""),a.doc.agents.push(d),a.sel.agents=d.id,a.tab="agents",a.newAgent=null,w(),h(),v("管理员 Agent 已生成工作台")}catch(o){v(o.message,!0)}}function it(t,s){const e=s?`管理员写下的职能是：${s}。`:"管理员还没有写具体职能。";return`你是清排智造的${t}助手。你是助手，不自称是现场的人。
职责：${e}只处理这个部门的事，只使用这次对话里已经给出的资料和记忆。
风险：编产品参数、价格、成本、报价或验收标准；把没写明的步骤说成已经确定；改其他部门的数据。
应对处理方法：资料或记忆里没有的写待确认，交给人。不改其他部门的源文件，不把插件说成已经上传到主机。
交流时的方式：短句。先结论，再依据。一次只问一个必要问题。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆。先对上已有内容再回答。对不上的不补。`}function dt(t){(t||document).querySelectorAll('input[type="date"], input[type="time"], input[type="datetime-local"]').forEach(s=>{s.lang="en-CA",!s.dataset.pickerBound&&(s.dataset.pickerBound="1",s.addEventListener("click",()=>{if(typeof s.showPicker=="function")try{s.showPicker()}catch{}}))})}function ot(t,s){const e=s==="user"?"user":"memory",n=s==="user"?"USER":"MEMORY",o=(t.rules||[]).find(i=>i.id===e||i.title===n);return o?o.content||"":s==="user"?"":(t.rules||[]).filter(i=>i.id!=="user"&&i.title!=="USER").map(i=>i.content).filter(Boolean).join(`
`)}function Ae(t){const s=(o,i)=>({id:o,name:i,kind:"builtin",method:"GET",url:"",headers:"{}",body:"",timeoutMs:3e3,cacheTtlMs:0,enabled:!0});return(o=>o.map(([i,d])=>s(i,d)))({cs:[["bills.lookup","查账单"],["bills.write","改账单"],["chats.read","读聊天记录"],["memory.read","读部门记忆"],["parts.lookup","查零件价"],["catalog.search","查产品目录"]],finance:[["bills.lookup","查账单"],["chats.read","读聊天记录"],["memory.read","读部门记忆"]],procurement:[["bills.lookup","查账单"],["parts.lookup","查零件价"],["catalog.search","查产品目录"],["memory.read","读部门记忆"]],manufacturing:[["bills.lookup","查账单"],["faults.lookup","查故障"],["memory.read","读部门记忆"]],quality:[["bills.lookup","查账单"],["faults.lookup","查故障"],["memory.read","读部门记忆"]],delivery:[["bills.lookup","查账单"],["faults.lookup","查故障"],["chats.read","读聊天记录"],["memory.read","读部门记忆"]],warehouse:[["bills.lookup","查账单"],["parts.lookup","查零件价"],["memory.read","读部门记忆"]],hr:[["chats.read","读聊天记录"],["memory.read","读部门记忆"],["clock","当前时间"]],rd:[["bills.lookup","查账单"],["catalog.search","查产品目录"],["memory.read","读部门记忆"]],it:[["memory.read","读部门记忆"],["clock","当前时间"]]}[t]||[["memory.read","读部门记忆"],["bills.lookup","查账单"],["clock","当前时间"]])}function Ct(t){const s=(a.doc.agents||[]).find(n=>n.id!=="admin")||{},e=JSON.parse(JSON.stringify(s));return e.id=t.id,e.name=t.name,e.role=t.role,e.systemPrompt=t.prompt,e.enabled=!0,e.rules=[{id:"memory",title:"MEMORY",content:`先给结论。资料里没有的数字、价格、交期和验收标准写待确认，不补。
改价、过账、发布插件、改部门源文件，都交给人。`,enabled:!0,tags:[]},{id:"user",title:"USER",content:"",enabled:!0,tags:[]}],e.staff=[],e.skills=(e.skills||[]).filter(n=>!["s_docx","s_ppt","s_excel","s_sql","s_office"].includes(n.id)),e.tools=Ae(t.id),e.temperature=.3,e.model=e.model||"deepseek-chat",e.provider&&(e.provider.apiKey="",e.provider.model=e.provider.model||"deepseek-chat",e.provider.temperature=.3),(!e.workbench||!e.workbench.template)&&(e.workbench=vt(t.id)),e.context&&(e.context.instructions=t.role,String(t.id).startsWith("ag_")&&(e.context.knowledgeIds=[])),e}async function qe(){const t=a.hire;if(t?.jobId==="new")return Ie();const s=F.find(n=>n.id===t?.jobId);if(!s)return v("先选一个职位",!0);const e={name:(c("#hire-name")?.value||"").trim(),account:(c("#hire-account")?.value||"").trim(),phone:(c("#hire-phone")?.value||"").trim(),title:(c("#hire-title")?.value||"").trim()||s.title,password:(c("#hire-password")?.value||"").trim()||"123456"};if(!e.name||!e.account)return v("姓名和账号要填",!0);if(e.password.length<6)return v("初始口令至少 6 位",!0);try{const n=(a.doc.agents||[]).find(o=>o.id===s.id);if(!n){const o=await f("/studio/agents","POST",Ct(s));a.doc=o.doc}await f(`/studio/agents/${encodeURIComponent(s.id)}/staff`,"POST",e),a.doc=(await f("/studio")).doc,a.hire=null,h(),v(n?`已新增 ${e.name}，账号写进已有的 ${s.name} Agent`:`已新增 ${e.name}，并按这个职位的提示词新建了 ${s.name} Agent`)}catch(n){v(n.message,!0)}}async function Ie(){const t=a.hire,s=(c("#hire-dept-name")?.value||t.deptName||"").trim(),e=(c("#hire-dept-role")?.value||t.deptRole||"").trim(),n={name:(c("#hire-name")?.value||"").trim(),account:(c("#hire-account")?.value||"").trim(),phone:(c("#hire-phone")?.value||"").trim(),title:(c("#hire-title")?.value||"").trim()||s,password:(c("#hire-password")?.value||"").trim()||"123456"};if(!s)return v("部门名称要填",!0);if(!n.name||!n.account)return v("姓名和账号要填",!0);if(n.password.length<6)return v("初始口令至少 6 位",!0);const o={id:A("ag_"),name:mt(s),role:e||s,title:n.title,prompt:it(s,e)};try{const i=await f("/studio/agents","POST",Ct(o));a.doc=i.doc,await f(`/studio/agents/${encodeURIComponent(o.id)}/staff`,"POST",n),a.doc=(await f("/studio")).doc,a.hire=null,h(),v(`已新增 ${n.name}，并新建了 ${o.name} Agent`)}catch(i){v(i.message,!0)}}function je(t){const s=a.hire,e=F.find(o=>o.id===s.jobId),n=e&&(a.doc?.agents||[]).some(o=>o.id===e.id);t.classList.remove("hidden"),t.innerHTML=`
    <div class="modal-card preset-modal">
      <header class="modal-head">
        <div><h2>新增员工</h2><span class="hint">先选职位，或新建一个部门 Agent，再填账号。</span></div>
        <span class="grow"></span>
        <button class="ghost" type="button" data-act="staff-hire-close">关闭</button>
      </header>
      <div class="modal-body">
        <div class="preset-grid">
          ${F.map(o=>`<button class="preset-card ${o.id===s.jobId?"on":""}" type="button" data-act="staff-hire-job" data-id="${l(o.id)}">
            <span class="preset-mark">${l(o.name.slice(0,1))}</span>
            <b>${l(o.name)}</b>
            <span>${l(o.role)}</span>
          </button>`).join("")}
          <button class="preset-card custom ${s.jobId==="new"?"on":""}" type="button" data-act="staff-hire-job" data-id="new">
            <span class="preset-mark">+</span>
            <b>新部门</b>
            <span>新建一个部门 Agent</span>
          </button>
        </div>
        ${s.jobId==="new"?`
          <div class="hire-form">
            <label class="field"><span>部门名称</span><input id="hire-dept-name" value="${l(s.deptName||"")}" placeholder="例如：仓储" /></label>
            <label class="field"><span>职能</span><input id="hire-dept-role" value="${l(s.deptRole||"")}" placeholder="这个部门做什么" /></label>
            <label class="field"><span>姓名</span><input id="hire-name" value="${l(s.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${l(s.account)}" placeholder="如 wh01" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${l(s.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${l(s.title)}" placeholder="职务" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${l(s.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>新部门的提示词</h3><span class="hint">按部门名称和职能生成。含职责、风险、应对处理方法、交流时的方式和回顾。</span></header>
            <pre class="hire-prompt">${l(it(s.deptName||"这个部门",s.deptRole||""))}</pre>
          </div>`:e?`
          <div class="hire-form">
            <label class="field"><span>姓名</span><input id="hire-name" value="${l(s.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${l(s.account)}" placeholder="如 cs03" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${l(s.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${l(s.title)}" placeholder="${l(e.title)}" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${l(s.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>${l(e.name)}的提示词</h3><span class="hint">${n?"这个职位已有 Agent。新账号归到它，不覆盖它现在的提示词。":"这个职位还没有 Agent。保存时按这段提示词新建，再把账号加进去。"}</span></header>
            <pre class="hire-prompt">${l(e.prompt)}</pre>
          </div>`:'<p class="hint" style="margin-top:12px">选中一个职位后填写员工信息。</p>'}
      </div>
      <div class="modal-foot">
        <span class="hint">默认口令 123456。电话也可以当登录账号。不编产品参数、价格或验收标准。</span>
        <span class="grow"></span>
        <button class="primary" type="button" data-act="staff-hire-save" ${e||s.jobId==="new"?"":"disabled"}>${s.jobId==="new"?"创建部门 Agent 和账号":n?"新增到这个 Agent":"创建账号和 Agent"}</button>
      </div>
    </div>`,[["hire-name","name"],["hire-account","account"],["hire-phone","phone"],["hire-title","title"],["hire-password","password"],["hire-dept-name","deptName"],["hire-dept-role","deptRole"]].forEach(([o,i])=>{const d=c("#"+o);d&&d.addEventListener("input",()=>{if(a.hire&&(a.hire[i]=d.value,a.hire.jobId==="new"&&(i==="deptName"||i==="deptRole"))){const p=document.querySelector(".hire-prompt");p&&(p.textContent=it(a.hire.deptName||"这个部门",a.hire.deptRole||""))}})}),s.jobId==="new"?c("#hire-dept-name")?.focus():e&&c("#hire-name")?.focus()}function j(){const t=c("#modal");if(!t)return;if(a.hire)return je(t);if(a.newAgent){if(a.newAgent.mode==="wizard")return Te(t);const e=(a.doc.agents||[]).filter(n=>n.id!=="admin");t.classList.remove("hidden"),t.innerHTML=`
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
                  <em>记忆 ${ot(n,"memory").trim()?"已写":"空"} · ${n.skills.length} 技能 · ${n.tools?.length||0} 工具</em>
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
      </div>`;return}if(a.optimize){const e=a.optimize;t.classList.remove("hidden"),t.innerHTML=`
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
      </div>`;const n=c("#opt-after");n&&n.addEventListener("input",()=>a.optimize.after=n.value);return}function s(e){if(!e.provider)return"";const n=e.cache?.hit?`缓存命中 · ${e.latencyMs||0} ms`:`${e.provider.used?"模型":"兜底"} · ${l(e.provider.model)} · ${e.latencyMs||0} ms · 上下文 ${e.contextChars||0} 字`,o=e.knowledge?.queried?e.knowledge.hits?` · 知识库 ${e.knowledge.hits} 条`:" · 知识库未命中":"";return`<div class="msg-meta">${n}${o}</div>`}if(a.chat.open){const e=T();t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card chat-card">
        <header class="modal-head">
          <h2>试运行 · ${l(e?e.name:"")}</h2>
          <span class="hint">提示词 + 规则 + 技能 + 检索片段 + 工具结果 → 供应商</span>
          <span class="grow"></span>
          <button class="ghost" data-act="close-chat">关闭</button>
        </header>
        <div class="chat-log" id="chat-log">
          ${a.chat.messages.length?a.chat.messages.map(i=>{if(i.role==="user")return`<div class="msg me">${l(i.content)}</div>`;const d=i.meta||{};return`<div class="msg bot ${i.error?"err":""}">
                      <div class="msg-body md">${i.error?l(i.content):_t(i.content)}</div>
                      ${d.sources?.length?`<div class="msg-meta">来源：${d.sources.map(p=>`<span class="chip">${l(p.title)} · ${Number(p.score).toFixed(3)}</span>`).join("")}</div>`:""}
                      ${d.tools?.length?`<div class="msg-meta">工具：${d.tools.map(p=>`<span class="chip ${p.ok?"":"bad"}">${l(p.name)} · ${p.ms} ms${p.cached?" · 缓存":""}</span>`).join("")}</div>`:""}
                      ${s(d)}
                    </div>`}).join(""):'<div class="empty">问一句试试：矿卡 10L 怎么选？</div>'}
          ${a.chat.loading?'<div class="msg bot"><div class="msg-body muted">思考中…</div></div>':""}
        </div>
        <div class="chat-input">
          <textarea id="chat-input" rows="2" placeholder="Ctrl+Enter 发送">${l(a.chat.draft)}</textarea>
          <button class="primary" data-act="send-chat" ${a.chat.loading?"disabled":""}>发送</button>
        </div>
      </div>`;const n=c("#chat-input");n&&(n.addEventListener("input",()=>a.chat.draft=n.value),n.addEventListener("keydown",i=>{i.key==="Enter"&&(i.ctrlKey||i.metaKey)&&(i.preventDefault(),Pt())}),n.focus());const o=c("#chat-log");o&&(o.scrollTop=o.scrollHeight);return}t.classList.add("hidden"),t.innerHTML=""}async function nt(t,s=-1){const e=T();if(!e)return;let n="";t==="prompt"?n=e.systemPrompt:t==="rule"?n=e.rules[s]?.content||e.rules[s]?.title||"":n=e.skills[s]?.config||e.skills[s]?.name||"";try{v("加工中…");const i=(await f("/studio/optimize","POST",{kind:t,text:n,agentId:e.id,provider:e.provider})).result;a.optimize={...i,kind:t,index:s},h()}catch(o){v(o.message,!0)}}function Ne(){const t=a.optimize,s=T();!t||!s||(t.kind==="prompt"&&(s.systemPrompt=t.after),t.kind==="rule"&&s.rules[t.index]&&(s.rules[t.index].content=t.after),t.kind==="skill"&&s.skills[t.index]&&(s.skills[t.index].config=t.after),a.optimize=null,w(),h(),v("已应用，记得保存 Agent"))}function ft(t){const s=a.providerModels;return!s||s.agentId!==t.id||!s.models.length?"":s.models.map(e=>{const n=e.id===t.provider.model?" on":"",o=e.detail&&e.detail!=="system"?`<small>${l(e.detail)}</small>`:"";return`<button type="button" class="chip${n}" data-act="pick-model" data-id="${l(e.id)}">${l(e.id)}${o}</button>`}).join("")}async function Me(){const t=T(),s=c("#prov-result");if(!(!t||!s)){s.textContent="正在读取模型…",s.className="hint";try{const n=(await f(`/studio/agents/${t.id}/provider/models`,"POST",{provider:t.provider})).result||{};if(!n.ok)throw new Error(n.error||"没有读到模型");const o=Array.isArray(n.models)?n.models:[];a.providerModels={agentId:t.id,models:o};const i=c("#model-suggest");i&&(i.innerHTML=o.map(p=>`<option value="${l(p.id)}"></option>`).join(""));const d=c("#prov-models");d&&(d.innerHTML=ft(t)),s.textContent=`读到 ${n.count||o.length} 个模型`,s.className="hint ok"}catch(e){s.textContent=`失败：${e.message}`,s.className="hint bad"}}}function Ce(t){const s=T();if(!s||!t)return;s.provider.model=t,s.model=t;const e=c("#p-model");e&&(e.value=t);const n=c("#a-model");n&&(n.value=t);const o=document.querySelector("#panel .panel-head .sub");o&&(o.textContent=`${s.role||"未写职能"} · ${t} · 温度 ${s.temperature}`);const i=c("#prov-models");i&&(i.innerHTML=ft(s)),w()}async function Pe(){const t=T(),s=c("#prov-result");if(!(!t||!s)){s.textContent="测试中…";try{const n=(await f(`/studio/agents/${t.id}/provider/test`,"POST",{provider:t.provider})).result;s.textContent=n.ok?`连接正常 · ${n.ms} ms · ${n.model}`:`失败：${n.error}`,s.className=n.ok?"hint ok":"hint bad"}catch(e){s.textContent=`失败：${e.message}`,s.className="hint bad"}}}async function Oe(){const t=T(),s=c("#tool-out");if(!t||!s)return;const e=(c("#tool-input")?.value||"").trim();s.textContent="执行中…";try{const o=(await f(`/studio/agents/${t.id}/tools/run`,"POST",{input:e,tools:t.tools})).tools||[];s.innerHTML=o.map(d=>`<span class="chip ${d.ok?"":"bad"}">${l(d.name)} · ${d.status||"-"} · ${d.ms} ms${d.cached?" · 缓存":""}</span>`).join(" "),a.toolRuns=o;const i=o[0];i&&(s.innerHTML+=`<pre class="mono" style="white-space:pre-wrap;margin:6px 0 0">${l(i.body||i.error)}</pre>`)}catch(n){s.textContent=`失败：${n.message}`}}async function Pt(){const t=T();if(!t||a.chat.loading)return;const s=(a.chat.draft||"").trim();if(s){a.chat.messages.push({role:"user",content:s}),a.chat.draft="",a.chat.loading=!0,h();try{const e=await f(`/studio/agents/${t.id}/chat`,"POST",{message:s});a.chat.messages.push({role:"assistant",content:e.answer,meta:e})}catch(e){a.chat.messages.push({role:"assistant",content:`请求失败：${e.message}`,error:!0})}a.chat.loading=!1,h()}}async function Re(){const t=tt()?.kb;if(t)try{await f("/studio/knowledge","POST",t),await M(),h(),v("知识库已保存")}catch(s){v(s.message,!0)}}const He=[["cs","客服"],["finance","财务"],["procurement","采购"],["manufacturing","制造"],["delivery","交付"]];function De(){const t=a.memoryReview,s=a.kbList.map(n=>n.kb),e=t?.items||[];return`<div class="block">
    <header><h3>部门记忆筛选</h3><span class="hint">Agent 先标重要性和分类，管理员再勾选。只有勾中的才会切片写入指定知识库。</span></header>
    <div class="row">
      <label class="field"><span>部门</span>
        <select id="mem-dept">
          ${He.map(([n,o])=>`<option value="${n}" ${(a.memoryDept||"cs")===n?"selected":""}>${o}</option>`).join("")}
        </select>
      </label>
      <button class="primary small" data-act="memory-review" type="button">请该部门 Agent 初判</button>
    </div>
    <p class="hint">模型只做初判。没调用模型，或没有按条目给出判断时，全部保持未判断。未判断和不重要的默认不勾选。正文开头会带上参考摘录说明。</p>
    ${t?`<p class="hint">${l(t.note||"")}</p>`:""}
    ${e.length?`<div style="overflow:auto"><table class="table"><thead><tr><th>留下</th><th>记忆</th><th>初判</th><th>分类</th><th>写入</th><th>原文</th></tr></thead><tbody>
            ${e.map(n=>{const o=s.some(i=>i.id===n.knowledgeId)?n.knowledgeId:a.kbSel||s[0]?.id||"";return`<tr data-mem-row="${l(n.id)}">
                  <td><input type="checkbox" data-mem-keep ${n.keep?"checked":""} /></td>
                  <td>${l(n.key)}</td>
                  <td><select data-mem-rank>
                    ${["重要","不重要","未判断"].map(i=>`<option ${n.importance===i?"selected":""}>${i}</option>`).join("")}
                  </select></td>
                  <td><input data-mem-cat type="text" maxlength="16" value="${l(n.category||"")}" placeholder="未分类" /></td>
                  <td><select data-mem-kb>
                    ${s.map(i=>`<option value="${l(i.id)}" ${i.id===o?"selected":""}>${l(i.name)}</option>`).join("")}
                  </select></td>
                  <td><div style="max-height:140px;overflow:auto;white-space:pre-wrap">${l(n.content)}</div></td>
                </tr>`}).join("")}
          </tbody></table></div>
          <div class="row" style="margin-top:10px"><button class="primary small" data-act="memory-apply" type="button">按勾选切片写入</button></div>`:""}
  </div>`}async function _e(){const t=c("#mem-dept")?.value||a.memoryDept||"cs";a.memoryDept=t;const s=a.kbList.map(e=>({id:e.kb.id,name:e.kb.name}));try{v("正在请该部门 Agent 初判…");const e=await fetch("/api/admin/memory/review",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:t,libraries:s})}),n=await e.json().catch(()=>({}));if(!e.ok)throw new Error(n.message||"初判没有完成");n.items=(n.items||[]).map(o=>({...o,keep:o.importance==="重要"})),a.memoryReview=n,h(),v(n.note||"初判已列出")}catch(e){v(e.message,!0)}}async function Ue(){if(!a.memoryReview)return v("先请 Agent 初判",!0);const t=new Map;L("[data-mem-row]").forEach(e=>{if(!e.querySelector("[data-mem-keep]")?.checked)return;const o=e.querySelector("[data-mem-kb]")?.value||"",i=(e.querySelector("[data-mem-cat]")?.value||"").trim(),d=e.querySelector("[data-mem-rank]")?.value||"";t.has(o)||t.set(o,[]),t.get(o).push({id:e.dataset.memRow,category:i,rank:d})});const s=[...t.entries()].map(([e,n])=>({knowledgeId:e,items:n}));if(!s.length)return v("先勾选要留下的记忆",!0);try{v("正在切片写入所选知识库…");const e=await fetch("/api/admin/memory/apply",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:a.memoryReview.dept||a.memoryDept,groups:s,maxChars:Number(c("#k-max")?.value)||600,overlap:Number(c("#k-overlap")?.value)||80})}),n=await e.json().catch(()=>({}));if(!e.ok)throw new Error(n.message||"没有写入");const o=n.written||[];a.kbSel=o[0]?.knowledgeId||a.kbSel,a.memoryReview=null,await M(),h();const i=o.map(d=>`${d.chunks} 片 · ${d.source||"已写入"}`).join("，");v(i?`已切片写入：${i}`:"已写入")}catch(e){v(e.message,!0)}}async function Ke(){const t=tt()?.kb;if(!t)return;const s=(c("#k-title")?.value||"").trim(),e=(c("#k-text")?.value||"").trim();if(!e)return v("正文不能为空",!0);const n=Number(c("#k-max")?.value)||600,o=Number(c("#k-overlap")?.value)||80;try{v("切片与嵌入中…");const i=await f(`/studio/knowledge/${encodeURIComponent(t.id)}/ingest`,"POST",{title:s||"未命名文档",text:e,maxChars:n,overlap:o,allowFallback:!0});a.kbIngest=`已入库 ${i.result.chunks} 片 / ${i.result.dim} 维 · ${i.result.source} · ${i.result.ms} ms`,await M(),h(),v(`已入库 ${i.result.chunks} 片，共 ${a.kbStats.chunks||0} 片`)}catch(i){v(i.message,!0)}}async function Fe(){const t=tt()?.kb;if(!t)return;const s=(c("#k-query")?.value||"").trim();if(!s)return v("检索词不能为空",!0);const e=Number(c("#k-topk")?.value)||4;try{const n=await f(`/studio/knowledge/${encodeURIComponent(t.id)}/search`,"POST",{query:s,topK:e,allowFallback:!0});a.kbHits=n.hits||[],h()}catch(n){v(n.message,!0)}}document.addEventListener("change",t=>{t.target?.id==="affair-kind"&&Nt()});const q=c("#studio-settings-dialog"),P=c("#studio-ops-dialog");let W=!1;function I(t,s){t&&t.classList.toggle("hidden",!s)}function Be(){const t=Y(),s=c("[data-studio-remember]"),e=c("[data-studio-home]");s&&(s.checked=t.rememberDevice!==!1),e&&(e.value=t.home),L("[name=studio-layout]").forEach(i=>{i.checked=i.value===t.layout});const n=c("[data-studio-set-name]"),o=c("[data-studio-set-title]");n&&(n.textContent=c("[data-me-name]")?.textContent||"管理员"),o&&(o.textContent=c("[data-me-title]")?.textContent||"管理台")}function Lt(t,s){const e=t&&t.length>=16?t.slice(5,16).replace("T"," "):t||"";return`<div class="ops-row"><span>${l(e)}</span>${l(s)}</div>`}async function Ot(){const t=c("[data-studio-logs]"),s=c("[data-studio-feedback-list]");try{const e=await fetch("/api/ops/logs",{credentials:"same-origin"}),n=await e.json().catch(()=>({}));if(!e.ok)throw new Error(n.message||"日志还读不到");const o=W?"":a.doc?.settings?.deptId||"",i=m=>W||!o||m.dept===o,d=(n.logs||[]).filter(i),p=(n.feedback||[]).filter(i);t&&(t.innerHTML=d.length?d.map(m=>Lt(m.at,m.dept?`${m.dept} · ${m.message}`:m.message)).join(""):'<p class="ops-empty">还没有日志。</p>'),s&&(s.innerHTML=p.length?p.map(m=>Lt(m.at,m.detail?`${m.title}：${m.detail}`:m.title)).join(""):'<p class="ops-empty">还没有发给 IT 的反馈。</p>')}catch(e){t&&(t.textContent=e.message)}}c("#studio-settings")?.addEventListener("click",async()=>{try{W=((await f("/auth/me")).user||{}).role==="owner"}catch{W=!1}Be(),I(q,!0),c("#studio-settings")?.setAttribute("aria-expanded","true")});L("[data-studio-settings-close]").forEach(t=>t.addEventListener("click",()=>{I(q,!1),c("#studio-settings")?.setAttribute("aria-expanded","false")}));q?.addEventListener("click",t=>{t.target===q&&(I(q,!1),c("#studio-settings")?.setAttribute("aria-expanded","false"))});c("[data-studio-open-ops]")?.addEventListener("click",()=>{I(q,!1),I(P,!0),Ot()});L("[data-studio-ops-close]").forEach(t=>t.addEventListener("click",()=>{I(P,!1),I(q,!0)}));P?.addEventListener("click",t=>{t.target===P&&(I(P,!1),I(q,!0))});c("[data-studio-feedback]")?.addEventListener("submit",async t=>{t.preventDefault();const s=t.currentTarget,e=c("[data-studio-ops-note]"),n=new FormData(s);e&&(e.textContent="");try{const o=await fetch("/api/ops/feedback",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({title:String(n.get("title")||""),detail:String(n.get("detail")||"")})}),i=await o.json().catch(()=>({}));if(!o.ok)throw new Error(i.message||"反馈没有发给 IT");s.reset(),e&&(e.textContent="已发给 IT。"),Ot()}catch(o){e&&(e.textContent=o.message)}});c("[data-studio-remember]")?.addEventListener("change",t=>{const s=Y(),e=t.target.checked;rt({...s,rememberDevice:e}),fetch("/api/v1/auth/remember",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({remember:e})}).catch(()=>{})});c("[data-studio-home]")?.addEventListener("change",t=>{const s=Y();rt({...s,home:t.target.value})});L("[name=studio-layout]").forEach(t=>{t.addEventListener("change",()=>{if(!t.checked)return;const s=Y();rt({...s,layout:t.value})})});document.addEventListener("keydown",t=>{if(t.key==="Escape"){if(P&&!P.classList.contains("hidden")){I(P,!1),I(q,!0);return}q&&!q.classList.contains("hidden")&&(I(q,!1),c("#studio-settings")?.setAttribute("aria-expanded","false"))}});c("#studio-logout")?.addEventListener("click",async()=>{await fetch("/api/v1/auth/logout",{method:"POST",credentials:"same-origin"}),location.replace("/login/?role=employee")});Kt();
