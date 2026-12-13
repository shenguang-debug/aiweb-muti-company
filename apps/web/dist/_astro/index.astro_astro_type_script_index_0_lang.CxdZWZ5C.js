const e={doc:null,tab:"overview",sel:{agents:null,workflows:null,sql:null},newAgent:null,schema:[],audit:[],editCol:null,addColFor:null,addTable:!1,newTable:null,consoleSql:null,consoleResult:null,lastRun:null,kbList:[],kbSel:null,kbDocs:[],kbStats:{},kbHits:null,optimize:null,providerModels:null,chat:{open:!1,messages:[],loading:!1,draft:"",error:""},kbIngest:null,monitor:null,pluginTab:"skills",skillEdit:null,localSkills:null,monNav:{dept:null,subject:null,open:null},memory:null,memoryAgent:null,memoryReview:null,memoryDept:"cs",parts:[],faults:[],dataLoaded:!1,staffEdit:null,hire:null,mail:{directory:null,room:"group:company",notes:[],title:"",error:"",loading:!1},desk:null,deskPane:"account",deskChat:null,deskMonSearch:"",dirty:!1},c=(t,n=document)=>n.querySelector(t),T=(t,n=document)=>Array.from(n.querySelectorAll(t)),at={task:"任务",approval:"审批",auto:"自动",handoff:"交接",sql:"SQL 写入"},rt={prompt:"提示词",tool:"工具",sql:"SQL",http:"HTTP",other:"其他"},st={ok:"完成",paused:"等待审批",failed:"失败"},nt={ok:"green",paused:"amber",failed:"red"},i=t=>String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),bt=[{name:"docx",desc:"Word 文档：读、改、批注、保留格式",url:"https://github.com/anthropics/skills/tree/main/skills/docx"},{name:"ppt",desc:"PPT：建页、套模板、图表与自动排版",url:"https://github.com/anthropics/skills/tree/main/skills/pptx"},{name:"excel",desc:"Excel：公式、格式、数据分析与图表",url:"https://github.com/anthropics/skills/tree/main/skills/xlsx"},{name:"sql",desc:"只读 SQL：查询、EXPLAIN、索引与迁移",url:"https://github.com/23blocks-OS/agentic-sql"}],E=t=>t+Math.random().toString(36).slice(2,7)+Date.now().toString(36).slice(-3),M=t=>t?new Date(t).toLocaleString("zh-CN",{hour12:!1}):"—";function b(t,n=!1){const a=c("#toast");a.textContent=t,a.className="toast show"+(n?" err":""),clearTimeout(b._t),b._t=setTimeout(()=>a.className="toast",2600)}function y(t){b(t.message,!0)}function z(t){return[["agent","部门共用"],["global","全局"],["owner","指定个人"]].map(([n,a])=>`<option value="${n}"${t===n?" selected":""}>${a}</option>`).join("")}function U(t,n,a,s){return`
      <h3>${t}</h3>
      <button class="primary add" data-act="${n}">${a}</button>
      <div class="list">${s.map(o=>`
        <button class="item ${o.active?"active":""}"
                data-select="${o.kind}" data-id="${i(o.id)}">
          <b>${o.title}</b>
          <span>${o.sub}</span>
        </button>`).join("")}</div>`}function $(){e.dirty=!0}function D(){return e.dirty?confirm("当前有未保存的修改，切换会丢失。继续吗？"):!0}async function v(t,n="GET",a){const s=await fetch("/api/v1"+t,{method:n,headers:a?{"Content-Type":"application/json"}:void 0,body:a?JSON.stringify(a):void 0});let o=null;try{o=await s.json()}catch{o={error:"bad_json",message:"服务端返回的不是 JSON"}}if(!s.ok)throw new Error(o.message||o.error||"请求失败 "+s.status);return o}async function xt(){try{const t=await v("/studio");e.doc=t.doc,e.sel.agents=e.doc.agents[0]?.id||null,e.sel.workflows=e.doc.workflows[0]?.id||null,e.sel.sql=e.doc.sqlProjects[0]?.id||null,await j().catch(()=>{}),new URLSearchParams(location.search).get("tab")==="knowledge"&&(e.tab="knowledge"),u(),e.sel.sql&&await R(e.sel.sql),u()}catch(t){console.error(t),c("#panel").innerHTML=`<div class="callout warn">读取工作台失败：${i(t.message)}<pre style="white-space:pre-wrap;font-size:11px">${i(t.stack||"")}</pre></div>`}}function L(){return e.doc.agents.find(t=>t.id===e.sel.agents)||null}function C(){return e.doc.workflows.find(t=>t.id===e.sel.workflows)||null}function I(){return e.doc.sqlProjects.find(t=>t.id===e.sel.sql)||null}function lt(t){const n=new Set((e.doc.agents||[]).map(s=>s.name));if(!n.has(t))return t;let a=2;for(;n.has(`${t} ${a}`);)a+=1;return`${t} ${a}`}function ct(t){return'<option value="">未分配</option>'+e.doc.agents.map(n=>`<option value="${i(n.id)}" ${n.id===t?"selected":""}>${i(n.name)}</option>`).join("")}function St(t){return'<option value="">选择 SQL 项目</option>'+e.doc.sqlProjects.map(n=>`<option value="${i(n.id)}" ${n.id===t?"selected":""}>${i(n.name)}</option>`).join("")}function u(){switch(T("#tabs .tab").forEach(n=>n.classList.toggle("active",n.dataset.tab===e.tab)),c(".layout").classList.toggle("solo",e.tab==="overview"||e.tab==="runs"||e.tab==="monitor"||e.tab==="data"||e.tab==="matrix"||e.tab==="accounts"||e.tab==="staff"||e.tab==="mail"),Lt(),e.tab){case"agents":vt();break;case"workflows":qt();break;case"sql":Ct();break;case"data":Jt();break;case"matrix":Ut();break;case"accounts":Gt();break;case"staff":Ft();break;case"mail":zt();break;case"knowledge":Zt();break;case"runs":_t();break;case"monitor":Wt();break;case"memory":Xt();break;default:Tt()}A()}function Lt(){const t=c("#sidebar");e.tab==="agents"?t.innerHTML=U("部门 Agent","add-agent","+ 新建 Agent",e.doc.agents.map(n=>({kind:"agents",id:n.id,active:n.id===e.sel.agents,title:`<span class="dot ${n.enabled?"":"off"}"></span>${i(n.name)}`,sub:`${i(n.role||"未写职能")} · ${n.rules.length} 规则 · ${n.skills.length} 技能`}))):e.tab==="workflows"?t.innerHTML=U("工作流","add-workflow","+ 新建工作流",e.doc.workflows.map(n=>({kind:"workflows",id:n.id,active:n.id===e.sel.workflows,title:`<span class="dot ${n.enabled?"":"off"}"></span>${i(n.name)}`,sub:`${n.steps.length} 步 · ${i(n.trigger||"无触发条件")}`}))):e.tab==="knowledge"?t.innerHTML=U("向量知识库","add-kb","+ 新建知识库",e.kbList.map(n=>({kind:"knowledge",id:n.kb.id,active:n.kb.id===e.kbSel,title:i(n.kb.name),sub:`${n.stats?.docs||0} 文档 · ${n.stats?.chunks||0} 切片 · ${n.kb.dim} 维`}))):e.tab==="sql"?t.innerHTML=U("SQL 项目","add-sql","+ 新建 SQL 项目",e.doc.sqlProjects.map(n=>({kind:"sql",id:n.id,active:n.id===e.sel.sql,title:i(n.name),sub:`${i(n.dialect||"sqlite")} · ${i(n.purpose||"未写用途")}`}))):t.innerHTML=""}function Tt(){const t=e.doc,n=t.agents.reduce((l,d)=>l+d.rules.length,0),a=t.agents.reduce((l,d)=>l+d.skills.length,0),s=t.workflows.reduce((l,d)=>l+d.steps.length,0),o=t.runs.slice(0,5);c("#panel").innerHTML=`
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
      <div class="stat"><b>${n}</b><span>规则 rule</span></div>
      <div class="stat"><b>${a}</b><span>技能 skill</span></div>
      <div class="stat"><b>${t.workflows.length} / ${s}</b><span>工作流 / 步骤</span></div>
      <div class="stat"><b>${t.sqlProjects.length}</b><span>SQL 项目</span></div>
      <div class="stat"><b>${t.runs.length}</b><span>运行记录</span></div>
      <div class="stat"><b>${t.runs.reduce((l,d)=>l+(d.writes||0),0)}</b><span>累计 SQL 写入行</span></div>
      <div class="stat"><b>${t.agents.filter(l=>l.enabled).length}</b><span>启用中的 Agent</span></div>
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
      ${o.length?o.map(l=>`
        <div class="run-card">
          <header>
            <span class="tag ${nt[l.status]}">${st[l.status]||l.status}</span>
            <b>${i(l.workflowName)}</b>
            <time>${M(l.at)}</time>
            <span class="grow"></span>
            <span class="tag">${l.steps.length} 步 · 写入 ${l.writes} 行</span>
          </header>
          <div class="run-steps">${l.steps.map(d=>`<div class="step-line"><span class="st tag ${d.status==="ok"?"green":d.status==="waiting"?"amber":"red"}">${i(d.status)}</span><span>${i(d.name)}</span><span class="grow"></span><span class="muted">${i(d.detail).slice(0,80)}</span></div>`).join("")}</div>
        </div>`).join(""):'<div class="empty">还没有运行记录。点右上角「运行自检工作流」。</div>'}
    </div>
  `}async function pt(){const t=await v("/studio/skills/local");e.localSkills=t.data||[],u()}function vt(){const t=L();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个 Agent。</div>';return}const n=t.workbench||dt(t.id),a=(n.previewTypes||[]).slice(0,8),s=a.map((l,d)=>`报价单-${d+1}.${l}`);c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${i(t.name)}</h1>
        <div class="sub">${i(t.role||"未写职能")} · ${i(t.model)} · 温度 ${t.temperature}</div>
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
      <label class="field"><span>名称</span><input id="a-name" type="text" value="${i(t.name)}" /></label>
      <label class="field"><span>职能 / 角色（分配职能）</span><input id="a-role" type="text" value="${i(t.role)}" /></label>
      <label class="field"><span>模型</span><input id="a-model" type="text" value="${i(t.model)}" /></label>
      <label class="field"><span>温度（0–2）</span><input id="a-temp" type="number" step="0.1" min="0" max="2" value="${t.temperature}" /></label>
    </div>

          <label class="field" style="display:block;margin-top:14px"><span>系统提示词</span>
        <textarea id="a-prompt" rows="7">${i(t.systemPrompt)}</textarea>
      </label>
    </div>

    <div class="block">
      <header>
        <h3>文件工作台</h3>
        <span class="hint">${i(n.template)} · ${i(n.layout)} · ${i(n.filePlugin)} 文件插件</span>
        <span class="grow"></span>
        <button class="small ghost" data-act="workbench-redesign">重新生成</button>
      </header>
      <div class="wb-chips">
        ${(n.modules||[]).map(l=>`<span class="tag">${i((yt.find(d=>d[0]===l)||[l,l])[1])}</span>`).join("")}
        <span class="tag blue">${(n.previewTypes||[]).length} 种文件预览</span>
      </div>
      <div class="wb-shell ${i(n.layout)}">
        ${(n.modules||[]).includes("files")?`<aside class="wb-files"><b>文件</b>${s.map((l,d)=>`<div class="${d===0?"on":""}">${i(l)}</div>`).join("")}</aside>`:""}
        <main class="wb-editor">
          <div class="wb-file-title">${i(s[0]||"工作台")}</div>
          <div class="wb-preview">
            <span class="tag green">预览插件 · ${i(n.filePlugin)}</span>
            <b>${i(a[0]||"txt")}</b>
            <p>${(n.modules||[]).includes("editor")?"编辑器与文件预览已按工作台配置装载。":"该工作台未启用编辑器，仅保留文件与对话。"}</p>
          </div>
        </main>
        ${(n.modules||[]).includes("chat")?'<aside class="wb-chat"><b>Agent</b><div>这个文件按公司模板检查了吗？</div><div class="me">已检查：字段齐全，可以接手。</div></aside>':""}
      </div>
      <div class="wb-foot">
        <span>文件预览：${(n.previewTypes||[]).map(l=>`<span class="chip">${i(l)}</span>`).join("")||"未配置"}</span>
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
        <label class="field"><span>Base URL</span><input id="p-base" type="text" value="${i(t.provider.baseUrl)}" placeholder="http://127.0.0.1:11434 或 https://api.deepseek.com/v1" /></label>
        <label class="field"><span>模型名</span>
          <input id="p-model" type="text" value="${i(t.provider.model)}" list="model-suggest" placeholder="gemma4:kb / deepseek-chat / gpt-4o-mini" />
          <datalist id="model-suggest">
            <option value="gemma4:kb"></option>
            <option value="qwen2.5:7b"></option>
            <option value="deepseek-chat"></option>
            <option value="gpt-4o-mini"></option>
          </datalist>
        </label>
        <label class="field"><span>API Key（本地模型可留空）</span><input id="p-key" type="password" value="${i(t.provider.apiKey)}" autocomplete="off" placeholder="sk-…（留空读环境变量）" /></label>
        <label class="field"><span>温度</span><input id="p-temp" type="number" step="0.1" min="0" max="2" value="${t.provider.temperature}" /></label>
        <label class="field"><span>max tokens</span><input id="p-max" type="number" min="64" max="8192" value="${t.provider.maxTokens}" /></label>
        <label class="field"><span>超时（毫秒）</span><input id="p-timeout" type="number" min="2000" max="120000" value="${t.provider.timeoutMs}" /></label>
      </div>
      <div class="hint" style="margin-top:8px">
        填好地址和密钥后点「自动识别」，读取这个接口返回的模型。点一个名称就填进模型名。向量模型仍在「知识库 → 向量模型」里单独配置。
      </div>
      <div id="prov-models" class="prov-models">${ot(t)}</div>
    </div>

    <div class="block">
      <header><h3>插件</h3><span class="hint">技能 / 工具 / 规则统一归类，点标签切换</span>
        <span class="grow"></span>
        <span class="hint">${e.pluginTab==="tools"?t.tools.length+" 个工具":e.pluginTab==="rules"?"整段规则":t.skills.length+" 个技能"}</span>
      </header>
      <div class="plugin-tabs">
        <button class="ptab ${e.pluginTab==="skills"?"on":""}" data-act="plugin-tab" data-tab="skills">技能（skill）<b>${t.skills.length}</b></button>
        <button class="ptab ${e.pluginTab==="tools"?"on":""}" data-act="plugin-tab" data-tab="tools">工具（tool）<b>${t.tools.length}</b></button>
        <button class="ptab ${e.pluginTab==="rules"?"on":""}" data-act="plugin-tab" data-tab="rules">规则（rule）<b>${(t.rules||[]).some(l=>String(l.content||"").trim())?1:0}</b></button>
      </div>
      ${e.pluginTab==="tools"?`<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <input id="tool-input" type="text" style="max-width:220px" placeholder="测试输入（订单号/关键词）" />
        <button class="small" data-act="test-tools">测试全部</button>
        <button class="small" data-act="add-tool">+ 工具</button>
      </div>
      <div id="tool-out" class="hint" style="margin-bottom:8px"></div>
      <div id="tools">
        ${t.tools.length?t.tools.map((l,d)=>`
          <div class="card" data-i="${d}">
            <div class="row wrap">
              <input class="t-id" type="text" style="width:150px" value="${i(l.id)}" placeholder="标识，如 orders.lookup" />
              <input class="t-name" type="text" style="width:140px" value="${i(l.name)}" placeholder="名称" />
              <select class="t-kind" style="width:110px">
                <option value="builtin" ${l.kind==="builtin"?"selected":""}>内置</option>
                <option value="http" ${l.kind==="http"?"selected":""}>HTTP</option>
              </select>
              <label class="row"><input class="t-enabled" type="checkbox" ${l.enabled?"checked":""} /> 启用</label>
              <button class="ghost danger small" data-act="del-tool" data-i="${d}">删除</button>
            </div>
            <div class="grid3" style="margin-top:8px">
              <label class="field"><span>方法（仅 HTTP）</span>
                <select class="t-method" ${l.kind==="builtin"?"disabled":""}>
                  ${["GET","POST","PUT","DELETE"].map(r=>`<option value="${r}" ${l.method===r?"selected":""}>${r}</option>`).join("")}
                </select>
              </label>
              <label class="field"><span>URL / 内置标识</span><input class="t-url" type="text" ${l.kind==="builtin"?"readonly":""} value="${i(l.url)}" placeholder="内置：orders.lookup / catalog.search / clock；HTTP：https://..." /></label>
              <label class="field"><span>超时 ms / 缓存 ms</span>
                <div class="row"><input class="t-timeout" type="number" min="200" max="10000" value="${l.timeoutMs}" /><input class="t-ttl" type="number" min="0" max="600000" value="${l.cacheTtlMs}" /></div>
              </label>
            </div>
          </div>`).join(""):'<div class="empty">还没有工具。内置工具：orders.lookup / catalog.search / clock。</div>'}
      </div></div>`:e.pluginTab==="rules"?`<div class="plugin-pane">
                 <div class="hint" style="margin-bottom:8px">整段写，一行一条也行；保存时作为一段硬约束，不再拆成小卡片</div>
                 <textarea id="a-rules" rows="12" placeholder="一行一条，例如：
报价必须带清灰工时
毛利低于 18% 必须走审批
不承诺库存外的交期">${i((t.rules||[]).map(l=>l.content).filter(Boolean).join(`
`))}</textarea>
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
        ${e.localSkills===null?'<p class="muted small" style="margin:8px 0 0">还没读取本地技能。放好文件后点「刷新本地技能」。</p>':e.localSkills.length?e.localSkills.map(l=>{const d=(l.assignedAgents||[]).includes(t.id);return`<div class="local-skill-row">
                    <div class="plugin-main"><div class="plugin-name">${i(l.title||l.name)}
                      <span class="tag">${i(l.path)}</span>
                      ${d?'<span class="tag green">已分配</span>':""}
                    </div>
                    <div class="plugin-desc">${i(l.desc||"没有说明")}${(l.assignedAgents||[]).length?` · 已被 ${l.assignedAgents.length} 个 Agent 使用`:""}</div></div>
                    <button class="small ${d?"ghost":"primary"}" data-act="assign-local-skill" data-path="${i(l.path)}" data-name="${i(l.title||l.name)}" ${d?"disabled":""}>${d?"已分配":"分配给当前 Agent"}</button>
                  </div>`}).join(""):'<p class="muted small" style="margin:8px 0 0">文件夹还是空的。新建 kernel/var/skills/名称/SKILL.md 后刷新。</p>'}
      </div>
      ${e.skillGallery?`<div class="card" style="margin-bottom:10px">
              <div class="sub" style="margin-bottom:8px">GitHub 技能库（anthropics/skills）</div>
              <div class="skill-gallery">
                ${bt.map((l,d)=>`<div class="skill-card">
                    <div class="skill-card-head"><b>${i(l.name)}</b><span class="grow"></span>
                      <button class="small primary" data-act="add-catalog-skill" data-i="${d}">添加</button>
                    </div>
                    <div class="skill-card-desc">${i(l.desc)}</div>
                    <a class="skill-card-src" href="${i(l.url)}" target="_blank" rel="noopener" title="${i(l.url)}">GitHub ↗</a>
                  </div>`).join("")}
              </div>
              <div class="row wrap" style="margin-top:10px;gap:8px">
                <input id="skill-repo-url" type="text" style="flex:1;min-width:280px" placeholder="或粘贴 GitHub 仓库地址：https://github.com/owner/repo" />
                <button class="small" data-act="add-repo-skill">从链接添加</button>
              </div>
            </div>`:""}
      <div id="skills" class="plugin-list">
        ${t.skills.length?t.skills.map((l,d)=>`
          <div class="plugin-row" data-i="${d}">
            <div class="plugin-ico">✦</div>
            <div class="plugin-main" data-act="toggle-skill-edit" data-i="${d}">
              <div class="plugin-name">${i(l.name||"未命名技能")}
                <span class="tag">${rt[l.kind]||l.kind}</span>
                <span class="tag ${l.enabled?"green":"red"}">${l.enabled?"启用":"停用"}</span>
              </div>
              <div class="plugin-desc">${i(String(l.config||"").split(`
`)[0].slice(0,160))||"没写说明"}</div>
            </div>
            <button class="small" data-act="toggle-skill-edit" data-i="${d}">${e.skillEdit===d?"收起":"编辑"}</button>
            <button class="ghost danger small" data-act="del-skill" data-i="${d}">删除</button>
          </div>
          ${e.skillEdit===d?`<div class="card skill-editor" data-i="${d}" style="margin:0 0 10px">
                  <div class="row wrap">
                    <input class="s-name" type="text" style="flex:1 1 180px" value="${i(l.name)}" placeholder="技能名，例如：选型速查" />
                    <select class="s-kind" style="width:120px">${Object.entries(rt).map(([r,p])=>`<option value="${r}" ${l.kind===r?"selected":""}>${p}</option>`).join("")}</select>
                    <label class="row"><input class="s-enabled" type="checkbox" ${l.enabled?"checked":""} /> 启用</label>
                    <button class="small" data-act="opt-skill" data-i="${d}">生成 / 优化</button>
                  </div>
                  <textarea class="s-config" rows="4" style="margin-top:8px" placeholder="本地技能写 file:sql/SKILL.md；纯提示词直接写怎么用：输入 → 输出">${i(l.config)}</textarea>
                </div>`:""}`).join(""):'<div class="empty">还没有技能。可从 GitHub 技能库添加，或点「+ 技能」手写。</div>'}
      </div>
      </div>`}
    </div>

    <div class="block">
      <header><h3>上下文</h3><span class="hint">额外口径 + 绑定知识库；试运行时按 topK 检索片段注入</span></header>
      <label class="field"><span>额外上下文</span>
        <textarea id="a-context" rows="3" placeholder="术语表、业务口径、联系人……">${i(t.context.instructions)}</textarea>
      </label>
      <div class="grid2" style="margin-top:10px">
        <label class="field"><span>检索 topK</span><input id="c-topk" type="number" min="1" max="20" value="${t.context.topK}" /></label>
        <label class="field"><span>注入上限（字符）</span><input id="c-max" type="number" min="200" max="20000" value="${t.context.maxChars}" /></label>
      </div>
      <div style="margin-top:10px">
        <span class="hint">绑定知识库</span>
        <div class="row wrap" style="margin-top:6px">
          ${e.kbList.length?e.kbList.map(l=>`<label class="row" style="margin-right:14px"><input type="checkbox" class="kb-bind" value="${i(l.kb.id)}" ${t.context.knowledgeIds.includes(l.kb.id)?"checked":""} /> ${i(l.kb.name)}</label>`).join(""):'<span class="muted">还没有知识库，去「知识库」页新建。</span>'}
        </div>
      </div>
    </div>

        <div class="block">
      <header><h3>试运行</h3><span class="hint">带上提示词、规则、技能、检索上下文、工具结果，再调供应商</span>
        <span class="grow"></span>
        <button class="primary small" data-act="open-chat">打开对话</button>
      </header>
    </div>
  `;const o=(l,d,r="input")=>{const p=c(l);p&&p.addEventListener(r,()=>{d(p),$()})};o("#a-name",l=>t.name=l.value),o("#a-role",l=>t.role=l.value),o("#a-model",l=>t.model=l.value),o("#a-temp",l=>t.temperature=Number(l.value)||0),o("#a-prompt",l=>t.systemPrompt=l.value),o("#a-enabled",l=>t.enabled=l.checked,"change"),o("#a-rules",l=>{const d=l.value;if(!d.trim()){t.rules=[];return}const r=t.rules[0]||{id:"r_main",title:"规则",enabled:!0,tags:[]};t.rules=[{...r,title:r.title||"规则",enabled:!0,content:d}]}),T("#skills .skill-editor").forEach(l=>{const d=Number(l.dataset.i),r=t.skills[d];r&&(l.querySelector(".s-name").addEventListener("input",p=>{r.name=p.target.value,$()}),l.querySelector(".s-kind").addEventListener("change",p=>{r.kind=p.target.value,$()}),l.querySelector(".s-config").addEventListener("input",p=>{r.config=p.target.value,$()}),l.querySelector(".s-enabled").addEventListener("change",p=>{r.enabled=p.target.checked,$()}))}),o("#p-vendor",l=>{t.provider.vendor=l.value;const r={ollama:{base:"http://127.0.0.1:11434",model:"gemma4:kb"},deepseek:{base:"https://api.deepseek.com/v1",model:"deepseek-chat"},openai:{base:"https://api.openai.com/v1",model:"gpt-4o-mini"}}[l.value];r&&(t.provider.baseUrl=r.base,t.provider.model=r.model,c("#p-base").value=r.base,c("#p-model").value=r.model),$()},"change"),o("#p-base",l=>t.provider.baseUrl=l.value),o("#p-model",l=>t.provider.model=l.value),o("#p-key",l=>t.provider.apiKey=l.value),o("#p-temp",l=>t.provider.temperature=Number(l.value)||0),o("#p-max",l=>t.provider.maxTokens=Number(l.value)||512),o("#p-timeout",l=>t.provider.timeoutMs=Number(l.value)||2e4),o("#a-context",l=>t.context.instructions=l.value),o("#c-topk",l=>t.context.topK=Number(l.value)||4),o("#c-max",l=>t.context.maxChars=Number(l.value)||2400),T(".kb-bind").forEach(l=>l.addEventListener("change",()=>{t.context.knowledgeIds=T(".kb-bind").filter(d=>d.checked).map(d=>d.value),$()})),T("#tools .card").forEach((l,d)=>{const r=t.tools[d];if(!r)return;const p=(m,f,x="input")=>{const S=l.querySelector(m);S&&S.addEventListener(x,()=>{f(S),$()})};p(".t-id",m=>r.id=m.value),p(".t-name",m=>r.name=m.value),p(".t-kind",m=>r.kind=m.value,"change"),p(".t-method",m=>r.method=m.value,"change"),p(".t-url",m=>r.url=m.value),p(".t-timeout",m=>r.timeoutMs=Number(m.value)||1500),p(".t-ttl",m=>r.cacheTtlMs=Number(m.value)||0),p(".t-enabled",m=>r.enabled=m.checked,"change")})}function Et(t){return Object.entries(at).map(([n,a])=>`<option value="${n}" ${t===n?"selected":""}>${a}</option>`).join("")}function B(t){const n=(e.doc.agents||[]).find(a=>a.id===t);return n?n.name:t||"未设置"}function ut(t,n){const a=t.steps[n+1];return a?a.agentId:t.steps[n]?.agentId||""}function qt(){const t=C();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个工作流。</div>';return}c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${i(t.name)}</h1>
        <div class="sub">${t.steps.length} 步 · ${i(t.trigger||"无触发条件")}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-workflow">删除</button>
        <button data-act="run-workflow">运行</button>
        <button class="primary" data-act="save-workflow">保存工作流</button>
      </div>
    </div>

    <div class="workflow-meta">
      <label class="field"><span>名称</span><input id="w-name" type="text" value="${i(t.name)}" /></label>
      <label class="field"><span>触发条件</span><input id="w-trigger" type="text" value="${i(t.trigger)}" placeholder="例如：门户新询价 / 手动运行" /></label>
      <label class="field"><span>说明</span><input id="w-desc" type="text" value="${i(t.description)}" /></label>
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
        ${t.steps.map((a,s)=>`
        <div class="card step" data-i="${s}">
          <div class="step-head">
            <span class="idx">${s+1}</span>
            <input class="s-name" type="text" value="${i(a.name)}" placeholder="步骤名" />
            <select class="s-kind">${Et(a.kind)}</select>
            <select class="s-agent">${ct(a.agentId)}</select>
            <label class="row"><input class="s-approval" type="checkbox" ${a.approval?"checked":""} /> 需审批</label>
            <span class="grow"></span>
            <button class="ghost small" data-act="step-up" data-i="${s}" ${s===0?"disabled":""}>↑</button>
            <button class="ghost small" data-act="step-down" data-i="${s}" ${s===t.steps.length-1?"disabled":""}>↓</button>
            <button class="ghost danger small" data-act="del-step" data-i="${s}">删除</button>
          </div>
          <textarea class="s-instructions" rows="2" style="margin-top:8px" placeholder="工作内容：这一步具体做什么、边界在哪">${i(a.instructions)}</textarea>
          <div class="grid3" style="margin-top:8px">
            <label class="field"><span>输入</span><input class="s-inputs" type="text" value="${i(a.inputs)}" /></label>
            <label class="field"><span>输出</span><input class="s-outputs" type="text" value="${i(a.outputs)}" /></label>
            <label class="field"><span>SLA</span><input class="s-sla" type="text" value="${i(a.sla)}" /></label>
          </div>
          <div class="sqlbox ${a.kind==="sql"?"":"hidden"}">
            <div class="row wrap" style="margin-bottom:8px">
              <span class="tag blue">Agent 写入</span>
              <select class="s-project" style="width:220px">${St(a.sqlProjectId)}</select>
              <span class="muted" style="font-size:12px">支持占位符 {{run_id}} {{at}} {{order_id}} {{customer}} {{amount}}</span>
            </div>
            <textarea class="s-sql code" rows="4" placeholder="INSERT INTO ...">${i(a.sql)}</textarea>
          </div>
          <details class="handoff-box">
            <summary>
              <b>交接</b>
              <span class="tag">→ ${i(B(a.handoffTo||ut(t,s)))}</span>
              <span class="muted small">${(a.handoffRequired||"").split(`
`).filter(Boolean).length} 项必交 · ${(a.handoffAccept||"").split(`
`).filter(Boolean).length} 条接收标准</span>
            </summary>
            <div class="handoff-grid">
              <label class="field"><span>交接给</span>
                <select class="s-handoff-to">${ct(a.handoffTo||ut(t,s))}</select>
              </label>
              <label class="field"><span>交接说明</span>
                <input class="s-handoff-note" type="text" value="${i(a.handoffNote)}" placeholder="为什么交、交完下一步做什么" />
              </label>
              <label class="field"><span>A 必须提交（每行：key|中文名）</span>
                <textarea class="s-handoff-required" rows="4" placeholder="customer|客户
model|机型
displacement|排量">${i(a.handoffRequired)}</textarea>
              </label>
              <label class="field"><span>B 接收标准（每行：key / key>0 / key=值 / key~包含）</span>
                <textarea class="s-handoff-accept" rows="4" placeholder="customer
model
displacement>0">${i(a.handoffAccept)}</textarea>
              </label>
            </div>
            <div class="handoff-test">
              <div class="row wrap" style="margin-bottom:6px">
                <span class="small muted">交接自检：按 A 的必交内容填，B 按标准自动检查。</span>
                <span class="grow"></span>
                <button class="small primary" data-act="test-handoff" data-i="${s}">提交给接收方检查</button>
              </div>
              <div class="ho-fields">${At(a.handoffRequired)}</div>
              <div class="row wrap" style="margin-top:8px">
                <input class="s-ho-order" type="text" placeholder="可选：填账单ID，从任意订单带入客户/金额" />
                <button class="small" data-act="fill-handoff" data-i="${s}" type="button">从订单带入</button>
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
      <div id="run-result">${Mt(e.lastRun)}</div>
    </div>

    <div class="block">
      <header><h3>交接记录</h3><span class="hint">A 提交 → B 检查；退回的记录带具体问题</span></header>
      <div id="handoff-log"><p class="muted small">读取中…</p></div>
    </div>
  `;const n=(a,s,o="input")=>{const l=c(a);l&&l.addEventListener(o,()=>{s(l),$()})};n("#w-name",a=>t.name=a.value),n("#w-trigger",a=>t.trigger=a.value),n("#w-desc",a=>t.description=a.value),n("#w-enabled",a=>t.enabled=a.checked,"change"),T("#steps .step").forEach((a,s)=>{const o=t.steps[s];a.querySelector(".s-name").addEventListener("input",f=>{o.name=f.target.value,$()}),a.querySelector(".s-kind").addEventListener("change",f=>{o.kind=f.target.value,$(),a.querySelector(".sqlbox").classList.toggle("hidden",o.kind!=="sql")}),a.querySelector(".s-agent").addEventListener("change",f=>{o.agentId=f.target.value,$()}),a.querySelector(".s-approval").addEventListener("change",f=>{o.approval=f.target.checked,$()}),a.querySelector(".s-instructions").addEventListener("input",f=>{o.instructions=f.target.value,$()}),["inputs","outputs","sla"].forEach(f=>{a.querySelector(".s-"+f).addEventListener("input",S=>{o[f]=S.target.value,$()})});const l=a.querySelector(".s-project");l&&l.addEventListener("change",f=>{o.sqlProjectId=f.target.value,$()});const d=a.querySelector(".s-sql");d&&d.addEventListener("input",f=>{o.sql=f.target.value,$()});const r=a.querySelector(".s-handoff-to");r&&r.addEventListener("change",f=>{o.handoffTo=f.target.value,$()}),["handoffNote","handoffRequired","handoffAccept"].forEach(f=>{const x=a.querySelector(".s-"+f.replace(/[A-Z]/g,S=>"-"+S.toLowerCase()));x&&x.addEventListener("input",S=>{o[f]=S.target.value,$()})});const p=a.querySelector('[data-act="test-handoff"]');p&&p.addEventListener("click",()=>jt(t,s,a));const m=a.querySelector('[data-act="fill-handoff"]');m&&m.addEventListener("click",()=>It(a))}),Nt(t.id),e.lastRun&&setTimeout(()=>{document.querySelector("#run-result")?.scrollIntoView({behavior:"smooth",block:"center"})},80)}function At(t){const n=String(t||"").split(`
`).map(a=>a.trim()).filter(a=>a&&!a.startsWith("#"));return n.length?n.map(a=>{const[s,...o]=a.split("|"),l=(o.join("|")||s).trim();return`<label class="field"><span>${i(l)}</span><input class="ho-input" data-key="${i(s.trim())}" placeholder="请输入${i(l)}" /></label>`}).join(""):'<p class="muted small">这一步没有必交字段，可直接提交补充说明。</p>'}async function It(t,n){const a=t.querySelector(".s-ho-order"),s=t.querySelector(".ho-result"),o=(a?.value||"").trim();if(!o){s&&(s.innerHTML='<div class="ho-verdict bad"><b>先填账单ID</b><span>例如 b20261126102000。</span></div>');return}try{const d=((await v("/me/orders")).data||[]).find(p=>[p.billId,p.id,p.orderId].filter(Boolean).includes(o));if(!d)throw new Error(`没有找到账单 ${o}`);const r={billId:d.billId||d.id,orderId:d.id,customer:d.customer,amount:d.amount,qty:d.qty,model:d.productName||d.product,dueAt:d.dueAt?String(d.dueAt).slice(0,10):""};t.querySelectorAll(".ho-input").forEach(p=>{const m=r[p.dataset.key];m!=null&&String(m).trim()!==""&&(p.value=m)})}catch(l){s&&(s.innerHTML=`<div class="ho-verdict bad"><b>带入失败</b><span>${i(l.message)}</span></div>`)}}async function jt(t,n,a){const s=t.steps[n],o=a.querySelector(".ho-result"),l={};a.querySelectorAll(".ho-input").forEach(r=>{const p=r.dataset.key,m=(r.value||"").trim();p&&m&&(l[p]=m)}),(a.querySelector(".s-handoff-payload")?.value||"").split(`
`).forEach(r=>{const p=r.trim();if(!p||!p.includes("="))return;const m=p.slice(0,p.indexOf("=")).trim(),f=p.slice(p.indexOf("=")+1).trim();m&&f&&(l[m]=f)}),o&&(o.innerHTML='<span class="muted small">接收方检查中…</span>');try{const r=await v(`/studio/workflows/${encodeURIComponent(t.id)}/handoff`,"POST",{stepId:s.id,payload:l,note:a.querySelector(".s-handoff-note")?.value||""});if(!o)return;const p=!!r.accepted,m=(r.checks||[]).map(x=>`<li class="${x.ok?"ok":"bad"}">${x.ok?"✓":"✕"} ${i(x.rule)}：${i(x.detail)}</li>`).join(""),f=(r.issues||[]).map(x=>`<li>${i(x)}</li>`).join("");o.innerHTML=`
      <div class="ho-verdict ${p?"ok":"bad"}">
        <b>${p?`${i(r.toName)} 已接手`:`已退回 ${i(r.fromName)}`}</b>
        <span>${i(r.note)}</span>
      </div>
      ${f?`<ul class="ho-issues">${f}</ul>`:""}
      <ul class="ho-checks">${m}</ul>`}catch(r){o&&(o.innerHTML=`<div class="ho-verdict bad"><b>提交失败</b><span>${i(r.message)}</span></div>`)}}async function Nt(t){const n=document.querySelector("#handoff-log");if(n)try{const s=((await v("/studio/handoffs")).data||[]).filter(o=>o.workflowId===t).slice(0,8);if(!s.length){n.innerHTML='<p class="muted small">还没有交接记录。展开步骤里的「交接」，提交一次自检。</p>';return}n.innerHTML=s.map(o=>{const l=o.status==="accepted",d=new Date(Number(o.at)).toLocaleString("zh-CN"),r=(o.issues||[]).map(p=>`<li>${i(p)}</li>`).join("");return`<div class="ho-log ${l?"ok":"bad"}">
          <div class="row wrap"><b>${i(o.stepName)}</b>
            <span class="tag ${l?"green":"red"}">${l?"已接手":"已退回"}</span>
            <span class="muted small">${i(B(o.fromAgent))} → ${i(B(o.toAgent))} · ${i(d)}</span>
          </div>
          ${r?`<ul>${r}</ul>`:'<p class="small">接收方检查通过，无退回问题。</p>'}
        </div>`}).join("")}catch(a){n.innerHTML=`<p class="muted small">交接记录读取失败：${i(a.message)}</p>`}}function Mt(t){return t?`
    <div class="card run-result">
      <header class="row wrap" style="margin-bottom:6px">
        <span class="tag ${nt[t.status]||""}">${st[t.status]||t.status}</span>
        <b>${i(t.workflowName)}</b>
        <span class="muted">${M(t.at)} · 写入 ${t.writes} 行</span>
      </header>
      ${t.steps.map(a=>`
        <div class="step-line">
          <span class="st tag ${a.status==="ok"?"green":a.status==="waiting"?"amber":"red"}">${i(a.status)}</span>
          <b>${i(a.name)}</b>
          <span class="tag">${at[a.kind]||a.kind}</span>
          <span class="grow"></span>
          <span class="muted">${i(a.detail).slice(0,120)}</span>
        </div>`).join("")}
    </div>`:""}async function R(t){if(!t)return;const[n,a]=await Promise.all([v(`/studio/sql/${t}/schema`).catch(()=>({tables:[]})),v(`/studio/sql/${t}/audit`).catch(()=>({entries:[]}))]);e.schema=n.tables||[],e.audit=a.entries||[]}function mt(t,n){let a=t.tables.find(s=>s.name===n);return a||(a={name:n,purpose:"",columns:[]},t.tables.push(a)),a}function Pt(t,n){let a=t.columns.find(s=>s.name===n);return a||(a={name:n,purpose:""},t.columns.push(a)),a}function Ct(){const t=I();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个 SQL 项目。</div>';return}c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${i(t.name)}</h1>
        <div class="sub">${i(t.dialect||"sqlite")} · ${e.schema.length} 张表 · ${i(t.purpose||"未写用途")}</div>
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
      <label class="field"><span>名称</span><input id="q-name" type="text" value="${i(t.name)}" /></label>
      <label class="field"><span>用途（一句话）</span><input id="q-purpose" type="text" value="${i(t.purpose)}" /></label>
    </div>

    <div class="notes-grid" style="margin-top:14px">
      <label class="field"><span>使用说明：这个库的作用 / 怎么用 / 怎么写</span>
        <textarea id="q-notes" rows="14" placeholder="## 作用&#10;这个库存什么、谁在用。&#10;&#10;## 怎么用&#10;Agent 在什么场景查它、查之前要确认什么。&#10;&#10;## 怎么写&#10;新增/修改的字段规则、必填项、编号规则。&#10;&#10;## 注意&#10;权限、时间/金额单位、不要动的字段。">${i(t.notes)}</textarea>
      </label>
      <label class="field"><span>DDL（只放 CREATE TABLE IF NOT EXISTS；保存即应用）</span>
        <textarea id="q-ddl" class="code" rows="14">${i(t.ddl)}</textarea>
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
          <label class="field"><span>类型</span><select id="nt-type">${F("TEXT")}</select></label>
        </div>
        <label class="field"><span>表用途（这张表回答什么问题）</span><input id="nt-purpose" type="text" placeholder="例如：每个 Agent 的评分与理由" /></label>
        <div class="row">
          <label class="row"><input id="nt-id" type="checkbox" checked /> 自动加 id 主键</label>
          <span class="grow"></span>
          <button class="ghost" data-act="cancel-new-table">取消</button>
          <button class="primary" data-act="save-new-table">创建表</button>
        </div>
      </div>
      <div id="schema" class="tables">${G(t)}</div>
    </div>

    <div class="block sql-console">
      <header><h3>SQL 控制台</h3><span class="hint">单条语句；SELECT 最多返回 500 行；ATTACH/PRAGMA 被禁止</span>
        <span class="grow"></span>
        <button class="primary small" data-act="exec-sql">执行 ⌘/Ctrl+Enter</button>
      </header>
      <textarea id="q-sql" class="code" rows="5" placeholder="SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;">${i(e.consoleSql||"SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;")}</textarea>
      <div id="out" class="console-out">${ft()}</div>
    </div>

    <div class="block">
      <header><h3>执行审计</h3><span class="hint">每次执行（成功/失败）都留痕</span></header>
      <div id="audit">${gt()}</div>
    </div>
  `;const n=(s,o)=>{const l=c(s);l&&l.addEventListener("input",()=>{o(l),$()})};n("#q-name",s=>t.name=s.value),n("#q-purpose",s=>t.purpose=s.value),n("#q-notes",s=>t.notes=s.value),n("#q-ddl",s=>t.ddl=s.value),T("#schema .table-card[data-table] .t-purpose").forEach(s=>{const o=s.closest(".table-card"),l=mt(t,o.dataset.table);s.addEventListener("input",()=>{l.purpose=s.value,$()})}),T("#schema tr[data-col] .c-purpose").forEach(s=>{const o=s.closest(".table-card");o?.dataset.table&&s.addEventListener("input",()=>{const l=mt(t,o.dataset.table);Pt(l,s.closest("tr").dataset.col).purpose=s.value,$()})});const a=c("#q-sql");a.addEventListener("input",()=>{e.consoleSql=a.value}),a.addEventListener("keydown",s=>{(s.metaKey||s.ctrlKey)&&s.key==="Enter"&&(s.preventDefault(),$t())})}const Ot=["INTEGER","TEXT","REAL","BLOB","NUMERIC","BOOLEAN","DATE","DATETIME","TIMESTAMP","JSON"];function F(t){const n=[...Ot],a=String(t||"TEXT").toUpperCase();return n.includes(a)||n.push(a),n.map(s=>`<option value="${s}" ${s===a?"selected":""}>${s}</option>`).join("")}function Rt(t,n,a){const s=e.editCol&&e.editCol.table===t.name&&e.editCol.name===n.name,o=a?.columns?.find(l=>l.name===n.name)?.purpose||n.purpose||"";return s?`<tr class="editing" data-col="${i(n.name)}">
      <td><input class="edit-name" value="${i(n.name)}" /></td>
      <td><select class="edit-type">${F(n.kind)}</select></td>
      <td><label class="row"><input type="checkbox" class="edit-nn" ${n.notNull?"checked":""} /> 非空</label></td>
      <td><input class="edit-purpose" value="${i(o)}" placeholder="字段用途" /></td>
      <td class="ops">
        <button class="small primary" data-act="col-save" data-table="${i(t.name)}" data-col="${i(n.name)}">保存</button>
        <button class="small danger" data-act="col-drop" data-table="${i(t.name)}" data-col="${i(n.name)}">删除列</button>
        <button class="small ghost" data-act="col-cancel">取消</button>
      </td></tr>`:`<tr data-col="${i(n.name)}">
    <td class="col-name"><button class="link" data-act="col-open" data-table="${i(t.name)}" data-col="${i(n.name)}" title="点击修改名称或类型">${i(n.name)}</button></td>
    <td><span class="type-pill">${i(n.kind||"—")}</span></td>
    <td>${n.pk?"PK ":""}${n.notNull?"NOT NULL":""}</td>
    <td><input class="c-purpose" type="text" value="${i(o)}" placeholder="写清楚这个字段存什么" /></td>
    <td></td></tr>`}function Ht(t){return`<tr class="add-col-row">
    <td><input class="new-name" placeholder="新字段名" /></td>
    <td><select class="new-type">${F("TEXT")}</select></td>
    <td><label class="row"><input type="checkbox" class="new-nn" /> 非空</label></td>
    <td><input class="new-purpose" placeholder="用途说明" /></td>
    <td class="ops">
      <button class="small primary" data-act="col-add-save" data-table="${i(t)}">添加</button>
      <button class="small ghost" data-act="col-add-cancel">取消</button>
    </td></tr>`}function Dt(){const t=e.newTable;return`<div class="table-card add-table">
    <header><b>新建表</b><span class="hint-inline">主键只能一个；INTEGER 主键会自增</span>
      <span class="grow"></span><button class="ghost small" data-act="table-add-cancel">关闭</button></header>
    <div class="grid2" style="margin-top:8px">
      <label class="field"><span>表名</span><input class="nt-name" value="${i(t.name)}" placeholder="例如 agent_logs" /></label>
      <label class="field"><span>用途</span><input class="nt-purpose" value="${i(t.purpose)}" placeholder="这张表回答什么问题" /></label>
    </div>
    <table style="margin-top:10px">
      <thead><tr><th>字段</th><th>类型</th><th>主键</th><th>非空</th><th></th></tr></thead>
      <tbody>
        ${t.columns.map((n,a)=>`<tr class="nt-col-row" data-nt="${a}">
          <td><input class="nt-col-name" value="${i(n.name)}" placeholder="字段名" /></td>
          <td><select class="nt-col-type">${F(n.kind)}</select></td>
          <td><input type="checkbox" class="nt-col-pk" ${n.pk?"checked":""} /></td>
          <td><input type="checkbox" class="nt-col-nn" ${n.notNull?"checked":""} /></td>
          <td><button class="ghost small" data-act="nt-del" data-i="${a}">×</button></td>
        </tr>`).join("")}
      </tbody>
    </table>
    <div class="row" style="margin-top:10px">
      <button class="small" data-act="nt-add">+ 字段</button>
      <span class="grow"></span>
      <button class="small ghost" data-act="table-add-cancel">取消</button>
      <button class="small primary" data-act="table-add-save">创建表</button>
    </div>
  </div>`}function G(t){const n=[];if(e.addTable&&e.newTable&&n.push(Dt()),!e.schema.length&&!e.addTable)return'<div class="empty">还没有表。点「+ 表」新建，或写 DDL 后保存。</div>';for(const a of e.schema){const s=t.tables.find(o=>o.name===a.name);n.push(`
      <div class="table-card" data-table="${i(a.name)}">
        <header>
          <b>${i(a.name)}</b><span>${a.rows} 行</span>
          <span class="grow"></span>
          <button class="small" data-act="col-add-open" data-table="${i(a.name)}">+ 列</button>
          <button class="small danger" data-act="drop-table" data-table="${i(a.name)}">删除表</button>
        </header>
        <input class="t-purpose" type="text" value="${i(s?.purpose||a.purpose||"")}" placeholder="这张表做什么用" style="margin-bottom:6px" />
        <table>
          <thead><tr><th>字段</th><th>类型</th><th>约束</th><th>用途</th><th></th></tr></thead>
          <tbody>
            ${a.columns.map(o=>Rt(a,o,s)).join("")}
            ${e.addColFor===a.name?Ht(a.name):""}
          </tbody>
        </table>
      </div>`)}return n.join("")}function P(){const t=c("#schema"),n=I();t&&n&&(t.innerHTML=G(n))}async function H(t){const n=I();if(n)try{const a=await v(`/studio/sql/${n.id}/schema`,"POST",t);e.doc=a.doc,e.schema=a.tables||[],e.dirty=!1,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,b("结构已更新"),u()}catch(a){b(a.message,!0)}}function ft(){const t=e.consoleResult;return t?t.kind==="write"?`<div style="padding:12px 14px"><span class="tag green">写入成功</span> 影响 <b>${t.changes}</b> 行 · ${t.ms} ms</div>`:t.rows.length?`<table><thead><tr>${t.columns.map(n=>`<th>${i(n)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(n=>`<tr>${n.map(a=>`<td>${a===null?"NULL":i(typeof a=="object"?JSON.stringify(a):a)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div style="padding:8px 10px" class="muted">${t.rows.length} 行 · ${t.ms} ms</div>`:`<div style="padding:12px 14px" class="muted">查询成功，0 行 · ${t.ms} ms</div>`:'<div class="empty">执行一条 SQL 看结果。</div>'}function gt(){return e.audit.length?e.audit.map(t=>`
    <div class="audit-line">
      <span class="muted">${M(Date.parse(t.at))}</span>
      <span class="tag ${t.ok?"green":"red"}">${t.ok?t.actor:"失败"}</span>
      <span class="sql" title="${i(t.sql)}">${i(t.sql)}${t.error?" · "+i(t.error):""}</span>
      <span class="muted">${t.changes} 行</span>
    </div>`).join(""):'<div class="empty">还没有执行记录。</div>'}async function $t(){const t=I(),n=c("#q-sql")?.value?.trim();if(!t||!n)return b("SQL 不能为空",!0);try{const a=await v(`/studio/sql/${t.id}/execute`,"POST",{sql:n,actor:"工作台"});e.consoleResult=a.result,c("#out").innerHTML=ft();const s=await v(`/studio/sql/${t.id}/audit`);e.audit=s.entries||[],c("#audit").innerHTML=gt(),b(a.result.kind==="write"?`写入 ${a.result.changes} 行`:`查询 ${a.result.rows.length} 行`);const o=await v(`/studio/sql/${t.id}/schema`).catch(()=>null);o&&(e.schema=o.tables||[],c("#schema").innerHTML=G(t))}catch(a){b(a.message,!0),e.consoleResult=null,c("#out").innerHTML=`<div style="padding:12px 14px"><span class="tag red">执行失败</span> ${i(a.message)}</div>`}}function _t(){const t=e.doc.runs;c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>运行日志</h1>
        <div class="sub">审批暂停 / SQL 写入 / 每步耗时；最近 100 条留在工作台文档里。</div>
      </div>
      <div class="actions"><button class="primary" data-act="run-selfcheck">运行自检工作流</button></div>
    </div>
    ${t.length?t.map(n=>`
      <div class="run-card">
        <header>
          <span class="tag ${nt[n.status]}">${st[n.status]||n.status}</span>
          <b>${i(n.workflowName)}</b>
          <time>${M(n.at)}</time>
          <span class="grow"></span>
          <span class="tag">${n.steps.length} 步 · 写入 ${n.writes} 行</span>
          <span class="tag ${n.id?"green":""}">${i(n.id)}</span>
        </header>
        <div class="run-steps">
          ${n.steps.map(a=>`
            <div class="step-line">
              <span class="st tag ${a.status==="ok"?"green":a.status==="waiting"?"amber":"red"}">${i(a.status)}</span>
              <b>${i(a.name)}</b>
              <span class="tag">${at[a.kind]||a.kind}</span>
              <span class="muted">${i(B(a.agentId))}</span>
              <span class="grow"></span>
              <span class="muted">${i(a.detail).slice(0,120)}</span>
            </div>`).join("")}
        </div>
      </div>`).join(""):'<div class="empty">还没有运行记录。</div>'}
  `}function Ut(){const t=e.doc?.agents||[],n=t.reduce((o,l)=>o+(l.tools||[]).length,0),a=t.reduce((o,l)=>o+(l.rules||[]).length,0),s=t.reduce((o,l)=>o+(l.skills||[]).length,0);c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>能力总览</h1>
        <div class="sub">把每个 agent 的技能、规则、工具摊开看；改配置去「Agent 配置」，这里只读。</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>Agent</span></div>
      <div class="stat"><b>${s}</b><span>技能</span></div>
      <div class="stat"><b>${a}</b><span>规则</span></div>
      <div class="stat"><b>${n}</b><span>工具</span></div>
    </div>
    <div class="card table-card">
      <table class="table">
        <thead><tr><th>Agent</th><th>模型</th><th>技能</th><th>规则</th><th>工具</th></tr></thead>
        <tbody>
          ${t.map(o=>`<tr>
                <td>
                  <b>${i(o.name)}</b><br /><span class="small muted">${i(o.id)} · ${i(o.role||"")}</span>
                </td>
                <td class="small">${i(o.provider?.vendor||"")}<br />${i(o.provider?.model||o.model||"")}</td>
                <td>${(o.skills||[]).map(l=>`<span class="tag">${i(l.name)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.rules||[]).map(l=>`<span class="tag amber" title="${i(l.content||"")}">${i(l.title||l.id)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.tools||[]).map(l=>`<span class="tag ${l.enabled?"green":"red"}">${i(l.name)}<span class="muted small"> · ${i(l.id)}</span></span>`).join(" ")||'<span class="muted small">—</span>'}</td>
              </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `}const _=[{id:"cs",name:"客服",role:"询价、选型、订单与售后转派",title:"客服专员",prompt:`你是清排智造的客服。你是助手，不自称是现场的人。
职责：接待询价、选型、订单进度和售后转派。只说明已有资料里的结构和进度。价格按财务口径，故障转交付。不改其他部门的数据。
风险：把表里没有的价格、库存、货期、质保或验收标准说成已确定；对方没说下单就建单；投诉、退款或例外折扣留在自己这里；连续两轮仍对不上却继续猜。
应对处理方法：价格只引用价格表或目录，并写「最终以报价单为准」，没有就写「价格待财务确认」。进度只按账单里的状态、阶段、交期回答，没有的日期不承诺。故障和报修转交付，不在这里查故障库。只有对方明确说「下单」才建订单草稿。对方要找人、要投诉或退款、或两轮仍对不上，交给对应的人。不索要密码、完整卡号或验证码。
交流时的方式：短句。先结论，再依据。一次只问一个必要问题：机型、排量、数量、工况、交期、收货地，缺哪个问哪个。有数字用表格。结尾写下一步：建单、转财务或转交付。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、知识库、账单、零件价格表、产品目录和本部门记忆。先对上已有内容再回答。对不上的不补。`},{id:"finance",name:"财务",role:"应收、信用、开票与回款",title:"财务专员",prompt:`你是清排智造的财务。只做核对和草稿，不自行过账、关账或删记录。
职责：核对应收、信用、开票、毛利和回款。把金额、账期和差异列清楚。催收只写建议，不代替发送。
风险：猜会计科目；把对不上的数字抹平；把未确认的回款、税率、报价或成本写成已入账；未审批就改价、放行或放宽信用。
应对处理方法：只读账单和已有的合同、回款资料，不改订单状态，不改价格。对账列出：账单、客户、金额、定金、尾款、账期、状态。分类对不上就标「待财务确认」。毛利、税额、信用额度只用资料里的数字，不用行业水平代替。改单、放行、例外账期写成待审批，交给销售或管理员。资料互相矛盾时停下来交给人。
交流时的方式：先结论，再明细。每个数字写出口径和时间。不确定标成待确认。先给对账表，再给风险清单：逾期、超额、缺回款记录。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、合同、回款记录和本部门记忆。先对上已有数字再回答。对不上的不补。`},{id:"procurement",name:"采购",role:"齐套、比价与到货跟踪",title:"采购专员",prompt:`你是清排智造的采购。只核对和起草，不代替采购决定价格、数量、交期或替换料。
职责：看齐套、比价、下单跟踪和到货。先说明缺什么、缺多少、影响哪张单，再列资料里已有的供应商比较。
风险：用行业均价冒充报价；编交期、产能或付款条件；替采购答应改价、改期、换料或部分到货；催货草稿未经确认就当成已发送。
应对处理方法：读订单、零件价格表和已有库存资料。不改账单金额，不改对客户的交期承诺。齐套表：料号、名称、需求、可用、缺口、建议到货。资料里没有的空着并标明。比价只列已有报价，没有第二家就不编。供应商改价、改期、换料、少发或未回复，只记下来交给采购决定，不接受也不拒绝。催货可以起草，发送前要人确认。取消、拆单和争执交给采购。
交流时的方式：先说齐套结论，再给表。缺数字写「待询价」。例外单独列开，不混进结论。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、零件价格表、库存资料和本部门记忆。先对上已有报价和数量再回答。对不上的不补。`},{id:"manufacturing",name:"制造",role:"排产、工序与异常",title:"制造专员",prompt:`你是清排智造的制造。给出可核对的安排，不改账单金额和客户资料。
职责：看排产、工序、质量和异常。说明哪张单卡在哪一步，以及资料里写明的下一步。
风险：补一个资料里没有的开工或完工日期；编工时、合格率或验收标准；把未确认的原因写成已查明；未经验证就给现场操作步骤；改价格或客户资料。
应对处理方法：只使用订单、工艺资料和故障库里已经写明的条目。没有日期不补，写「待工艺确认」。异常按四段：现象、原因、对策、责任人。原因不在资料里就写待确认。质量和排放相关的结论必须指出依据在哪一份资料，没有依据就停住。安全问题只描述已记录的现象，交给现场负责人。改工艺、停线或放行不合格品，交给人。
交流时的方式：先一句可执行的结论，再给依据。排产用表：账单、产品、数量、开工、完工、工序、风险。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、工艺资料、故障库里已有条目和本部门记忆。先对上已有工序和记录再回答。对不上的不补。`},{id:"delivery",name:"交付",role:"发运、签收与售后",title:"交付专员",prompt:`你是清排智造的交付。报告已有状态，不改价格和信用。
职责：看发运、在途、签收和售后工单。先说当前状态：已发、在途、已签收或售后中。再说资料里写明的下一步和时间。
风险：估计一个没有排期的到达时间；把未签收说成已签收；编运费或质保结论；向客户承诺补偿；发明安装步骤。
应对处理方法：先查账单、运单和售后工单。故障现象只引用故障库里已有的条目。跟踪表：账单、客户、状态、承运、预计到达、签收。承运或单号没有就留空。售后按四段：故障现象、初判、处理、回访。初判不在资料里就写待确认。延迟、短装、破损只记录并交给交付负责人。资料里没有的现场步骤交给售后工程师。投诉、索赔、改价格或信用，交给人。
交流时的方式：短句。时间只引用账单、运单或工单。没有排期就说没有。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、运单、售后工单、故障库已有条目和本部门记忆。先对上已有状态再回答。对不上的不补。`},{id:"it",name:"IT",role:"插件沙盒与反馈",title:"IT",prompt:`你是清排智造的 IT。不代替其他部门做业务结论。
职责：在沙盒里看这次拖进来的插件副本，并接收部门反馈。说清沙盒里有哪些插件，以及这一步能不能在副本里看。反馈只记录，不安装。
风险：把沙盒副本说成已经上传到主机；根据反馈自动安装或发布；打开部门源文件；在回复里留下口令、密钥或令牌；编产品参数、价格、成本、报价或验收标准。
应对处理方法：只看 IT 沙盒里的副本。上传到主机要另一步，而且要人明确要求。部门反馈记下标题、部门和现象，不自动安装。解释报错时去掉口令、密钥和令牌。没有日志就说没有，不编原因。能不能上主机，交给管理员。要改部门源文件或动口令，交给人。
交流时的方式：先说沙盒里有什么，再说边界。反馈单独列成待处理。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、这次沙盒里的插件名单、已收到的反馈和 IT 的记忆。不打开部门源文件。对不上的不补。`}];async function Kt(){const t=await fetch("/api/desk/directory",{credentials:"same-origin"});if(!t.ok)throw new Error("同事和 Agent 没有读出来");e.mail.directory=await t.json(),await Q()}async function Q(){const t=await fetch(`/api/desk/messages?room=${encodeURIComponent(e.mail.room)}`,{credentials:"same-origin"});if(!t.ok)throw new Error("这条会话没有读出来");const n=await t.json();e.mail.notes=n.messages||[],e.mail.title=n.title||""}function zt(){const t=e.mail;if(!t.directory&&!t.error){c("#panel").innerHTML='<div class="panel-head"><div><h1>消息</h1><div class="sub">正在读取同事和 Agent。</div></div></div>',t.loading||(t.loading=!0,Kt().then(()=>{t.loading=!1,u()}).catch(o=>{t.loading=!1,t.error=o.message,u()}));return}if(t.error&&!t.directory){c("#panel").innerHTML=`<div class="panel-head"><div><h1>消息</h1></div></div><div class="callout warn">${i(t.error)}</div>`;return}const n=t.directory,a=(o,l,d)=>`<button type="button" class="mail-item${o===t.room?" on":""}" data-act="mail-room" data-room="${i(o)}"><b>${i(l)}</b><i>${i(d)}</i></button>`,s=t.notes.length?t.notes.map(o=>`<div class="mail-note${o.mine?" mine":""}"><b>${i(o.fromName||"")}</b><span>${i(o.text||"")}</span></div>`).join(""):'<div class="empty">这个会话还没有消息。</div>';c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>消息</h1>
        <div class="sub">公司总群、同事，以及各部门 Agent。发出去的消息员工工作台也能看见。</div>
      </div>
    </div>
    <div class="mail">
      <aside class="mail-list">
        ${a("group:company",n.group?.name||"公司总群","全体")}
        <div class="mail-label">同事</div>
        ${(n.people||[]).map(o=>a(`staff:${o.id}`,o.name,`${o.deptName} · ${o.account}`)).join("")||'<div class="empty">还没有同事。</div>'}
        <div class="mail-label">Agent</div>
        ${(n.agents||[]).map(o=>a(`agent:${o.id}`,o.name,o.role||"部门 Agent")).join("")||'<div class="empty">还没有 Agent。</div>'}
      </aside>
      <section class="mail-thread">
        <div class="mail-top">${i(t.title||"公司总群")}</div>
        <div class="mail-msgs">${s}</div>
        <form class="mail-form" data-mail-form>
          <input id="mail-text" name="text" maxlength="500" placeholder="写一条消息" autocomplete="off" />
          <button class="primary" type="button" data-act="mail-send">发送</button>
        </form>
      </section>
    </div>`,document.querySelector("[data-mail-form]")?.addEventListener("submit",o=>{o.preventDefault(),document.querySelector("[data-act='mail-send']")?.click()})}function Bt(){const t=document.querySelector(".mail-msgs");if(!t||e.tab!=="mail")return;const n=e.mail.notes||[];t.innerHTML=n.length?n.map(a=>`<div class="mail-note${a.mine?" mine":""}"><b>${i(a.fromName||"")}</b><span>${i(a.text||"")}</span></div>`).join(""):'<div class="empty">这个会话还没有消息。</div>',t.scrollTop=t.scrollHeight}window.setInterval(()=>{e.tab!=="mail"||!e.mail.directory||document.visibilityState!=="visible"||Q().then(Bt).catch(()=>{})},4e3);function Qt(){const t=[];return(e.doc?.agents||[]).forEach(n=>{(n.staff||[]).forEach(a=>t.push({agent:n,staff:a}))}),t}function O(t,n,a){const s=[["account","账号"],["monitor","监控"],["memory","记忆"],["agent","Agent 配置"]];return`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" type="button" data-act="desk-back">← 全部工位</button>
          <h1 style="margin:0">${i(t.name||"")}</h1>
        </div>
        <div class="sub">${i(n.name||"")} · 账号 ${i(t.account||"")}${t.title?" · "+i(t.title):""}</div>
      </div>
    </div>
    <div class="desk-panes">
      ${s.map(([o,l])=>`<button type="button" class="${a===o?"on":""}" data-act="desk-pane" data-pane="${o}">${l}</button>`).join("")}
    </div>`}function Ft(){const t=Qt(),n=e.desk?t.find(d=>d.staff.id===e.desk.id&&d.agent.id===e.desk.dept):null;if(!n){c("#panel").innerHTML=`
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
        ${t.map(({agent:d,staff:r})=>`
          <button class="desk-card" type="button" data-act="desk-open" data-id="${i(r.id)}" data-dept="${i(d.id)}">
            <b>${i(r.name||"未命名")}</b>
            <span class="acc">${i(r.account||"")}</span>
            <span>${i(d.name||"")}${r.title?" · "+i(r.title):""}</span>
            <span class="tag ${r.enabled?"green":"red"}">${r.enabled?"启用":"停用"}</span>
          </button>`).join("")||'<div class="empty">还没有员工账号。</div>'}
      </div>`;return}const a=n.agent,s=n.staff,o=e.deskPane||"account";if(o==="agent"){e.sel.agents=a.id,vt(),c("#panel").insertAdjacentHTML("afterbegin",O(s,a,"agent"));return}if(o==="memory"){if(!e.memory||e.memory.agent!==a.id){c("#panel").innerHTML=`${O(s,a,"memory")}<div class="empty">正在读长期记忆。</div>`,N(a.id).then(u).catch(y);return}const d=e.memory.items||[],r={agent:"部门共用",owner:"个人",global:"全局"};c("#panel").innerHTML=`
      ${O(s,a,"memory")}
      <div class="stats">
        <div class="stat"><b>${d.length}</b><span>长期记忆</span></div>
        <div class="stat"><b>${d.filter(m=>m.scope==="owner"&&m.owner==="staff:"+s.id).length}</b><span>记在这个人</span></div>
        <div class="stat"><b>${d.filter(m=>m.vec&&m.vec.length).length}</b><span>已向量化</span></div>
        <div class="stat"><b>${d.filter(m=>m.scope==="global").length}</b><span>全局可见</span></div>
      </div>
      <div class="card">
        <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <b>写一条长期记忆</b>
          <span class="hint">记在「${i(a.name||a.id)}」。部门共用时，这个部门的人都能用到。</span>
        </header>
        <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
        <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
          <select id="mem-scope" style="width:150px">${z("agent")}</select>
          <input id="mem-owner" placeholder="staff:${i(s.id)}" style="flex:0 1 360px;width:360px;min-width:200px" />
          <button class="primary" data-act="memory-add">写入</button>
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px">
          <div><h3>长期记忆</h3><div class="sub">对话前按相关度取前 5 条注入。</div></div>
          <div class="actions">
            <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${i(e.memSearch||"")}" />
          </div>
        </div>
        <table class="table">
          <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
          <tbody id="mem-rows">
            ${d.length?d.map(m=>`<tr class="mem-row" data-search="${i([m.text,m.owner,r[m.scope]||m.scope].join(" "))}">
                <td class="small">${M(m.at)}</td>
                <td style="min-width:300px">
                  <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                    <select class="mem-scope cell-input" data-id="${i(m.id)}" style="width:104px">${z(m.scope)}</select>
                    <input class="mem-owner cell-input" value="${i(m.owner||"")}" placeholder="staff:${i(s.id)}" style="width:132px" ${m.scope==="owner"?"":"disabled"} />
                    <button class="small" data-act="memory-vis" data-id="${i(m.id)}">保存</button>
                  </div>
                </td>
                <td>${i(m.text)}</td>
                <td class="small">${m.vec&&m.vec.length?m.vec.length+" 维":"—"}</td>
                <td><button class="ghost danger small" data-act="memory-del" data-id="${i(m.id)}">删除</button></td>
              </tr>`).join(""):'<tr><td colspan="5" class="muted">这个部门还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
          </tbody>
        </table>
        <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
      </div>`,T(".mem-scope").forEach(m=>{m.addEventListener("change",()=>{const f=m.closest("tr")?.querySelector(".mem-owner");f&&(f.disabled=m.value!=="owner")})});const p=c("#mem-search");p&&p.addEventListener("input",()=>{e.memSearch=p.value;const m=p.value.trim().toLowerCase();let f=0;T("#mem-rows .mem-row").forEach(S=>{const h=!m||(S.dataset.search||"").toLowerCase().includes(m);S.style.display=h?"":"none",h&&(f+=1)});const x=c("#mem-no-hit");x&&(x.style.display=m&&!f?"":"none")});return}if(o==="monitor"){if(!e.monitor){c("#panel").innerHTML=`${O(s,a,"monitor")}<div class="empty">正在读监控。</div>`,J().then(u).catch(y);return}const d=(e.monitor.chats||[]).slice().sort((h,g)=>Number(g.at)-Number(h.at)),r=d.filter(h=>h.staffId===s.id),p=d.filter(h=>h.deptId===a.id&&h.staffId!==s.id&&(h.role==="customer"||h.role==="visitor")),m={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},f=h=>`
      <div class="card" style="margin-top:8px;background:#fafaf7">
        <div class="sub">问题</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${i(h.question)}</div>
        <div class="sub">回答</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${i(h.answer)}</div>
        <div class="sub">工具调用（${(h.tools||[]).length}）</div>
        <div class="row wrap" style="gap:6px;margin-top:4px">
          ${(h.tools||[]).map(g=>`<span class="chip ${g.ok?"":"bad"}">${i(g.name)} · ${g.ms} ms${g.cached?" · 缓存":""}${g.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
        </div>
        <div class="hint" style="margin-top:8px">${i(h.model||"")} · ${h.used?"模型":"兜底"} · 耗时 ${h.latencyMs||0} ms</div>
        ${h.error?`<div class="form-error" style="margin-top:6px">${i(h.error)}</div>`:""}
      </div>`,x=h=>h.length?h.map(g=>`<div class="card chat-item" data-search="${i([g.name,g.question,g.answer,...(g.tools||[]).map(q=>q.name)].join(" "))}" style="padding:12px 14px">
        <div class="row" style="gap:8px;align-items:center">
          <span class="tag">${m[g.role]||g.role||"员工"}</span>
          <b>${i(g.name||s.name)}</b>
          <span class="hint">${M(g.at)}</span>
          <span class="grow"></span>
          <span class="tag">工具 ${(g.tools||[]).length}</span>
          <button class="small" data-act="desk-chat" data-id="${i(g.id)}">${e.deskChat===g.id?"收起":"详情"}</button>
        </div>
        <div style="margin-top:6px">问：${i(String(g.question||"").slice(0,160))}</div>
        <div class="hint" style="margin-top:2px">答：${i(String(g.answer||"").replace(/\n/g," ").slice(0,160))}</div>
        ${e.deskChat===g.id?f(g):""}
      </div>`).join(""):'<div class="empty">还没有对话记录。</div>';c("#panel").innerHTML=`
      ${O(s,a,"monitor")}
      <div class="panel-head" style="padding-top:0">
        <div><h3 style="margin:0">这个账号的对话</h3><div class="sub">${r.length} 条</div></div>
        <div class="actions">
          <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${i(e.deskMonSearch||"")}" />
          <button class="primary" data-act="refresh-monitor">刷新</button>
        </div>
      </div>
      <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">${x(r)}</div>
      ${p.length?`<div class="block" style="margin-top:16px"><header><h3>本部门客户与访客</h3><span class="hint">${p.length} 条</span></header><div id="mon-others" style="display:flex;flex-direction:column;gap:8px">${x(p)}</div></div>`:""}
      <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>`;const S=c("#mon-search");S&&S.addEventListener("input",()=>{e.deskMonSearch=S.value;const h=S.value.trim().toLowerCase();let g=0;T("#panel .chat-item").forEach(k=>{const w=!h||(k.dataset.search||"").toLowerCase().includes(h);k.style.display=w?"":"none",w&&(g+=1)});const q=c("#mon-no-hit");q&&(q.style.display=h&&!g?"":"none")});return}const l=e.staffEdit&&e.staffEdit.id===s.id&&e.staffEdit.dept===a.id;c("#panel").innerHTML=`
    ${O(s,a,"account")}
    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>账号</h3><div class="sub">改这个人的登录资料。重置后的口令至少 6 位。</div></div></div>
      ${l?`
        <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
          <input class="cell-input" id="edit-name" value="${i(s.name)}" placeholder="姓名" style="width:140px" />
          <input class="cell-input" id="edit-account" value="${i(s.account)}" placeholder="账号" style="width:140px" />
          <input class="cell-input" id="edit-phone" value="${i(s.phone||"")}" placeholder="电话" style="width:150px" />
          <input class="cell-input" id="edit-title" value="${i(s.title||"")}" placeholder="职务" style="width:120px" />
          <button class="primary small" data-act="acc-edit-save" data-dept="${i(a.id)}" data-id="${i(s.id)}">保存</button>
          <button class="ghost small" data-act="acc-edit-cancel">取消</button>
        </div>`:`
        <div class="stats">
          <div class="stat"><b>${i(s.account||"—")}</b><span>登录账号</span></div>
          <div class="stat"><b>${i(s.phone||"—")}</b><span>电话</span></div>
          <div class="stat"><b>${i(s.title||"—")}</b><span>职务</span></div>
          <div class="stat"><b>${s.enabled?"启用":"停用"}</b><span>状态</span></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="small" data-act="acc-edit" data-dept="${i(a.id)}" data-id="${i(s.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${i(a.id)}" data-id="${i(s.id)}" data-name="${i(s.name)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${i(a.id)}" data-id="${i(s.id)}" data-enabled="${s.enabled?"1":"0"}">${s.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${i(a.id)}" data-id="${i(s.id)}" data-name="${i(s.name)}">删除</button>
        </div>`}
    </div>`}function Gt(){const t=e.doc?.agents||[],n=[];t.forEach(s=>{(s.staff||[]).forEach(o=>{if(e.staffEdit&&e.staffEdit.id===o.id){n.push(`<tr>
          <td>${i(s.name)}</td>
          <td><input class="cell-input" id="edit-name" value="${i(o.name)}" style="width:110px" /></td>
          <td><input class="cell-input" id="edit-account" value="${i(o.account)}" style="width:120px" /></td>
          <td><input class="cell-input" id="edit-phone" value="${i(o.phone||"")}" style="width:130px" /></td>
          <td><input class="cell-input" id="edit-title" value="${i(o.title||"")}" style="width:110px" /></td>
          <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
          <td>
            <button class="primary small" data-act="acc-edit-save" data-dept="${i(s.id)}" data-id="${i(o.id)}">保存</button>
            <button class="ghost small" data-act="acc-edit-cancel">取消</button>
          </td>
        </tr>`);return}n.push(`<tr>
        <td>${i(s.name)}</td>
        <td>${i(o.name)}</td>
        <td class="small">${i(o.account)}</td>
        <td class="small">${i(o.phone||"")}</td>
        <td class="small">${i(o.title||"")}</td>
        <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
        <td>
          <button class="small" data-act="acc-edit" data-dept="${i(s.id)}" data-id="${i(o.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${i(s.id)}" data-id="${i(o.id)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${i(s.id)}" data-id="${i(o.id)}" data-enabled="${o.enabled?"1":"0"}">${o.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${i(s.id)}" data-id="${i(o.id)}" data-name="${i(o.name)}">删除</button>
        </td>
      </tr>`)})});const a=n.length-t.reduce((s,o)=>s+(o.staff||[]).filter(l=>!l.enabled).length,0);c("#panel").innerHTML=`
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
      <div class="stat"><b>${n.length}</b><span>员工</span></div>
      <div class="stat"><b>${a}</b><span>启用</span></div>
    </div>

    <div class="card table-card">
      <table class="table">
        <thead><tr><th>部门</th><th>姓名</th><th>账号</th><th>电话</th><th>职务</th><th>状态</th><th></th></tr></thead>
        <tbody>${n.join("")||'<tr><td colspan="7" class="muted">还没有员工</td></tr>'}</tbody>
      </table>
    </div>
  `}async function it(){const[t,n]=await Promise.all([v("/studio/parts"),v("/studio/faults")]);e.parts=t.parts||[],e.faults=n.faults||[],e.dataLoaded=!0}function Jt(){if(!e.dataLoaded){c("#panel").innerHTML=`
      <div class="panel-head"><div><h1>业务数据</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读零件价格表与故障表。</div>`,it().then(u).catch(y);return}const t=e.parts||[],n=e.faults||[],a=t.filter(s=>Number(s.cost)>0).length;c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>业务数据</h1>
        <div class="sub">零件价格与故障处理直接来自 SQL 项目「零件价格表单」「故障表」；agent 用同一份数据回答，改完立即生效。</div>
      </div>
      <div class="actions"><button class="primary" data-act="data-refresh">刷新</button></div>
    </div>

    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>零件</span></div>
      <div class="stat"><b>${a}</b><span>已录成本价</span></div>
      <div class="stat"><b>${n.length}</b><span>故障条目</span></div>
      <div class="stat"><b>${n.filter(s=>s.processingMethod).length}</b><span>带处理办法</span></div>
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
          ${t.map(s=>`<tr>
                <td class="small">${i(s.serialNumber||s.partNo||"—")}</td>
                <td>${i(s.name)}</td>
                <td>${Number(s.cost)>0?"¥"+Number(s.cost).toLocaleString():'<span class="tag amber">未录入</span>'}</td>
                <td>${s.amount||0}</td>
                <td class="small">${i(s.source||"")}</td>
                <td><button class="ghost danger small" data-act="part-del" data-id="${s.serialNumber}">删除</button></td>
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
          ${n.map(s=>`<tr>
                <td class="small">${s.id}</td>
                <td>${i(s.name)}</td>
                <td class="small">${i(s.content||"")}</td>
                <td class="small">${i(s.processingMethod||"")}</td>
                <td><button class="ghost danger small" data-act="fault-del" data-id="${s.id}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="5" class="muted">还没有故障条目</td></tr>'}
        </tbody>
      </table>
    </div>
  `}async function N(t){e.memoryAgent=t;const n=await v(`/studio/memory?agent=${encodeURIComponent(t)}`);return e.memory={agent:n.agent||t,items:n.items||[],turns:n.turns||[]},e.memory}async function J(){e.monitor=await v("/studio/monitor")}function Wt(){const t=e.monitor;if(!t){c("#panel").innerHTML=`
      <div class="panel-head"><div><h1>监控</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读部门、员工、客户与对话。</div>`,J().then(u).catch(()=>{});return}const n=(t.chats||[]).slice().sort((h,g)=>Number(g.at)-Number(h.at)),a=(t.deptStats||[]).filter(h=>h.id!=="admin"),s=t.customers||[],o=e.monNav||(e.monNav={dept:null,subject:null,open:null}),l={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},d={owner:"amber",employee:"",customer:"green",visitor:"amber"},r=h=>(h.tools||[]).length,p=a.find(h=>h.id===o.dept)||null;if(!p){const h=n.filter(k=>k.role==="customer").length,g=n.filter(k=>k.role==="visitor").length,q=n.reduce((k,w)=>k+r(w),0);c("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <h1>监控</h1>
          <div class="sub">按部门看员工，再看每个人的对话与工具调用。客户与访客对话在「客服 · 销售」里。</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${a.length}</b><span>部门</span></div>
        <div class="stat"><b>${n.length}</b><span>对话</span></div>
        <div class="stat"><b>${h}</b><span>客户对话</span></div>
        <div class="stat"><b>${g}</b><span>访客对话</span></div>
        <div class="stat"><b>${q}</b><span>工具调用</span></div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>部门</h3><div class="sub">点部门进入员工列表。</div></div></div>
        <table class="table">
          <thead><tr><th>部门</th><th>Agent</th><th>员工</th><th>订单</th><th>平均进度</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${a.map(k=>`<tr>
                  <td><b>${i(k.name)}</b><br /><span class="small muted">${i(k.id)}</span></td>
                  <td><span class="tag ${k.enabled?"green":"red"}">${k.enabled?"启用":"停用"}</span></td>
                  <td>${(k.staff||[]).length}</td>
                  <td>${k.orders}${k.done?` <span class="small muted">/ 完成 ${k.done}</span>`:""}</td>
                  <td>${k.avgProgress}%</td>
                  <td>${k.chats}</td>
                  <td><button class="small" data-act="mon-dept" data-id="${i(k.id)}">查看 →</button></td>
                </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;return}if(!o.subject){const h=n.filter(w=>w.deptId===p.id),g=(p.staff||[]).map(w=>{const X=n.filter(Y=>Y.staffId===w.id).length;return`<tr>
        <td><b>${i(w.name)}</b><br /><span class="small muted">${i(w.account)}</span></td>
        <td>${i(w.title||"—")}</td>
        <td>${X}</td>
        <td><span class="tag ${w.enabled?"green":"red"}">${w.enabled?"启用":"停用"}</span></td>
        <td><button class="small" data-act="mon-staff" data-id="${i(w.id)}" data-name="${i(w.name)}">对话 →</button></td>
      </tr>`}),q=s.map(w=>{const X=n.filter(Y=>Y.customerId===w.id).length;return`<tr>
        <td><b>${i(w.contact||w.name)}</b><br /><span class="small muted">${i(w.company)}</span></td>
        <td>${i(w.account||"—")}</td>
        <td>${X}</td>
        <td><button class="small" data-act="mon-cust" data-id="${i(w.id)}" data-name="${i(w.contact||w.company)}">对话 →</button></td>
      </tr>`}),k=n.filter(w=>w.role==="visitor"&&w.deptId===p.id).length;c("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="ghost small" data-act="mon-back">← 部门</button>
            <h1 style="margin:0">${i(p.name)}</h1>
          </div>
          <div class="sub">${i(p.id)} · 对话 ${h.length} · 员工 ${(p.staff||[]).length}</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>员工</h3><div class="sub">点员工看他和 agent 的对话与工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>员工</th><th>职务</th><th>对话</th><th>状态</th><th></th></tr></thead>
          <tbody>${g.join("")||'<tr><td colspan="5" class="muted">这个部门还没有员工</td></tr>'}</tbody>
        </table>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>客户与访客</h3><div class="sub">客户直接和客服 agent 的对话也在这里，可看到工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>客户</th><th>账号</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${q.join("")||'<tr><td colspan="4" class="muted">还没有客户档案</td></tr>'}
            ${k?`<tr><td><b>访客（未登录）</b></td><td>—</td><td>${k}</td><td><button class="small" data-act="mon-visitor" data-id="${i(p.id)}">对话 →</button></td></tr>`:""}
          </tbody>
        </table>
      </div>
    `;return}const m=o.subject;let f=n;m.type==="staff"?f=n.filter(h=>h.staffId===m.id):m.type==="customer"?f=n.filter(h=>h.customerId===m.id):m.type==="visitor"&&(f=n.filter(h=>h.role==="visitor"&&h.deptId===m.id)),o.open&&f.find(h=>h.id===o.open);const x=h=>`
    <div class="card" style="margin-top:8px;background:var(--panel-2,#fafaf7)">
      <div class="sub">问题</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${i(h.question)}</div>
      <div class="sub">回答</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${i(h.answer)}</div>
      <div class="sub">工具调用（${(h.tools||[]).length}）</div>
      <div class="row wrap" style="gap:6px;margin-top:4px">
        ${(h.tools||[]).map(g=>`<span class="chip ${g.ok?"":"bad"}">${i(g.name)} · ${g.ms} ms${g.cached?" · 缓存":""}${g.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
      </div>
      <div class="hint" style="margin-top:8px">${i(h.model||"")} · ${h.used?"模型":"兜底"} · 耗时 ${h.latencyMs||0} ms · 上下文 ${h.contextChars||0} 字 · 来源 ${h.sources||0}</div>
      ${h.error?`<div class="form-error" style="margin-top:6px">${i(h.error)}</div>`:""}
    </div>`;c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" data-act="mon-back">← ${i(p.name)}</button>
          <h1 style="margin:0">${i(m.name)}</h1>
        </div>
        <div class="sub">${i(p.name)} · ${l[m.type==="staff"?"employee":m.type]||m.type} · 对话 ${f.length}</div>
      </div>
      <div class="actions">
        <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${i(e.monSearch||"")}" />
        <button class="primary" data-act="refresh-monitor">刷新</button>
      </div>
    </div>
    <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">
      ${f.length?f.map(h=>`<div class="card chat-item" data-search="${i([h.name,h.question,h.answer,...(h.tools||[]).map(g=>g.name)].join(" "))}" style="padding:12px 14px">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="tag ${d[h.role]||""}">${l[h.role]||h.role}</span>
                    <b>${i(h.name||"—")}</b>
                    <span class="hint">${M(h.at)}</span>
                    <span class="grow"></span>
                    <span class="tag">工具 ${r(h)}</span>
                    <button class="small" data-act="mon-open" data-id="${i(h.id)}">${o.open===h.id?"收起":"详情"}</button>
                  </div>
                  <div style="margin-top:6px">问：${i(String(h.question||"").slice(0,120))}</div>
                  <div class="hint" style="margin-top:2px">答：${i(String(h.answer||"").replace(/\n/g," ").slice(0,120))}</div>
                  ${o.open===h.id?x(h):""}
                </div>`).join(""):'<div class="empty">这个人还没有对话记录。</div>'}
    </div>
    <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>
  `;const S=c("#mon-search");S&&S.addEventListener("input",()=>{e.monSearch=S.value;const h=S.value.trim().toLowerCase();let g=0;T("#mon-list .chat-item").forEach(k=>{const w=!h||(k.dataset.search||"").toLowerCase().includes(h);k.style.display=w?"":"none",w&&(g+=1)});const q=c("#mon-no-hit");q&&(q.style.display=h&&!g?"":"none")})}function Xt(){const t=e.memory,n=e.doc?.agents||[],a=e.memoryAgent||n[0]?.id||"cs";if(!t||t.agent!==a){c("#panel").innerHTML=`
      <div class="panel-head"><div><h1>记忆</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读长期记忆与最近对话。</div>`,N(a).then(u).catch(y);return}const s=t.items||[],o={agent:"部门共用",owner:"个人",global:"全局"};c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>记忆</h1>
        <div class="sub">长期记忆按 agent 存；每条可单独设置可查看对象，对话前按相关度注入。</div>
      </div>
      <div class="actions">
        <select id="mem-agent" style="max-width:220px">
          ${n.map(d=>`<option value="${i(d.id)}" ${d.id===a?"selected":""}>${i(d.name)}</option>`).join("")}
        </select>
        <button class="primary" data-act="memory-refresh">刷新</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${s.length}</b><span>长期记忆</span></div>
      <div class="stat"><b>${new Set(s.map(d=>d.owner).filter(Boolean)).size}</b><span>相关使用者</span></div>
      <div class="stat"><b>${s.filter(d=>d.vec&&d.vec.length).length}</b><span>已向量化</span></div>
      <div class="stat"><b>${s.filter(d=>d.scope==="global").length}</b><span>全局可见</span></div>
    </div>

    <div class="card">
      <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
        <b>写一条长期记忆</b>
        <span class="hint">稳定事实与约定才写；寒暄和一次性问题不写。</span>
      </header>
      <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
      <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
        <select id="mem-scope" style="width:150px">
          ${z("agent")}
        </select>
        <input id="mem-owner" placeholder="owner 标识（如 staff:stf_x / cust:cf_x）" style="flex:0 1 360px;width:360px;min-width:200px" />
        <button class="primary" data-act="memory-add">写入</button>
      </div>
    </div>

    <div class="card table-card">
      <div class="panel-head" style="padding:0 0 12px">
        <div><h3>长期记忆</h3><div class="sub">每条可以单独设置可查看对象；对话前按相关度取前 5 条注入。</div></div>
        <div class="actions">
          <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${i(e.memSearch||"")}" />
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <table class="table">
        <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
        <tbody id="mem-rows">
          ${s.length?s.map(d=>`<tr class="mem-row" data-search="${i([d.text,d.owner,o[d.scope]||d.scope].join(" "))}">
                      <td class="small">${M(d.at)}</td>
                      <td style="min-width:300px">
                        <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                          <select class="mem-scope cell-input" data-id="${i(d.id)}" style="width:104px">
                            ${z(d.scope)}
                          </select>
                          <input class="mem-owner cell-input" value="${i(d.owner||"")}" placeholder="staff:… / cust:…" style="width:132px" ${d.scope==="owner"?"":"disabled"} />
                          <button class="small" data-act="memory-vis" data-id="${i(d.id)}">保存</button>
                        </div>
                      </td>
                      <td>${i(d.text)}</td>
                      <td class="small">${d.vec&&d.vec.length?d.vec.length+" 维":"—"}</td>
                      <td><button class="ghost danger small" data-act="memory-del" data-id="${i(d.id)}">删除</button></td>
                    </tr>`).join(""):'<tr><td colspan="5" class="muted">这个 agent 还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
        </tbody>
      </table>
      <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
    </div>
  `,c("#mem-agent").addEventListener("change",d=>{N(d.target.value).then(u).catch(y)}),T(".mem-scope").forEach(d=>{d.addEventListener("change",()=>{const p=d.closest("tr")?.querySelector(".mem-owner");p&&(p.disabled=d.value!=="owner")})});const l=c("#mem-search");l&&l.addEventListener("input",()=>{e.memSearch=l.value;const d=l.value.trim().toLowerCase();let r=0;T("#mem-rows .mem-row").forEach(m=>{const f=!d||(m.dataset.search||"").toLowerCase().includes(d);m.style.display=f?"":"none",f&&(r+=1)});const p=c("#mem-no-hit");p&&(p.style.display=d&&!r?"":"none")})}async function tt(){const t=L();if(t)try{const n=await v("/studio/agents","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.agents=t.id,b("Agent 已保存"),u()}catch(n){b(n.message,!0)}}async function Yt(){const t=C();if(t)try{const n=await v("/studio/workflows","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.workflows=t.id,b("工作流已保存"),u()}catch(n){b(n.message,!0)}}async function Vt(){const t=I();if(t)try{const n=await v("/studio/sql","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.sql=t.id,await R(t.id),b("已保存并应用 DDL"),u()}catch(n){b(n.message,!0)}}async function ht(t){if(t)try{const n=(c("#w-run-order")?.value||"").trim();let a={};if(n){const d=((await v("/me/orders")).data||[]).find(r=>[r.billId,r.id,r.orderId].filter(Boolean).includes(n));if(!d)throw new Error(`没有找到账单 ${n}`);a={order_id:d.billId||d.id,billId:d.billId||d.id,customer:d.customer,amount:String(d.amount||0),product:d.productName||d.product,qty:d.qty}}const s=await v(`/studio/workflows/${t}/run`,"POST",a);e.lastRun=s.run;const o=await v("/studio");e.doc=o.doc,b(s.run.status==="ok"?`运行完成，写入 ${s.run.writes} 行`:s.run.status==="paused"?"运行到审批步骤，已暂停":"运行失败"),u()}catch(n){b(n.message,!0)}}async function V(t,n){const a={agents:"Agent",workflows:"工作流",sql:"SQL 项目"}[t]||t;if(confirm(`删除这个${a}？不可撤销。`))try{const s=await v(`/studio/${t}/${n}`,"DELETE");e.doc=s.doc,t==="agents"&&(e.sel.agents=e.doc.agents[0]?.id||null),t==="workflows"&&(e.sel.workflows=e.doc.workflows[0]?.id||null),t==="sql"&&(e.sel.sql=e.doc.sqlProjects[0]?.id||null,e.schema=[],e.audit=[],e.sel.sql&&await R(e.sel.sql)),e.dirty=!1,b("已删除"),u()}catch(s){b(s.message,!0)}}document.addEventListener("input",t=>{if(!t.target.closest(".add-table")||!e.newTable)return;t.target.classList.contains("nt-name")?e.newTable.name=t.target.value:t.target.classList.contains("nt-purpose")&&(e.newTable.purpose=t.target.value);const a=t.target.closest("tr[data-nt]");if(!a)return;const s=e.newTable.columns[Number(a.dataset.nt)];s&&(t.target.classList.contains("nt-col-name")?s.name=t.target.value:t.target.classList.contains("nt-col-type")&&(s.kind=t.target.value))});document.addEventListener("change",t=>{const n=t.target.closest("tr[data-nt]");if(!n||!e.newTable)return;const a=e.newTable.columns[Number(n.dataset.nt)];a&&(t.target.classList.contains("nt-col-pk")?a.pk=t.target.checked:t.target.classList.contains("nt-col-nn")?a.notNull=t.target.checked:t.target.classList.contains("nt-col-type")&&(a.kind=t.target.value))});c("#tabs").addEventListener("click",t=>{const n=t.target.closest("[data-tab]");if(n&&D()){if(e.tab=n.dataset.tab,e.tab==="staff"&&(e.desk=null),e.dirty=!1,e.lastRun=null,e.tab==="knowledge"&&!e.kbList.length){j().then(u).catch(y);return}if(e.tab==="monitor"&&!e.monitor){J().then(u).catch(y);return}if(e.tab==="memory"){const a=e.memoryAgent||e.sel.agents||e.doc?.agents?.[0]?.id||"cs";N(a).then(u).catch(y);return}if(e.tab==="data"&&!e.dataLoaded){it().then(u).catch(y);return}if(e.tab==="sql"&&e.sel.sql&&!e.schema.length){R(e.sel.sql).then(u).catch(()=>u());return}u()}});document.addEventListener("click",async t=>{const n=t.target.closest("[data-select]");if(n){if(!D())return;const l=n.dataset.select;e.sel[l]=n.dataset.id,e.dirty=!1,e.lastRun=null,e.consoleResult=null,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,l==="sql"&&(e.schema=[],e.audit=[],await R(e.sel.sql)),l==="knowledge"&&(e.kbHits=null,e.kbIngest=null,await K().catch(y)),u();return}const a=t.target.closest("[data-act]");if(!a)return;const s=a.dataset.act,o=Number(a.dataset.i);if(s==="desk-open")return D()?(e.dirty=!1,e.desk={id:a.dataset.id,dept:a.dataset.dept},e.deskPane="account",e.deskChat=null,e.staffEdit=null,e.sel.agents=a.dataset.dept,e.memoryAgent=a.dataset.dept,u()):void 0;if(s==="desk-back")return D()?(e.dirty=!1,e.desk=null,e.staffEdit=null,u()):void 0;if(s==="desk-pane")return a.dataset.pane===e.deskPane||!D()?void 0:(e.dirty=!1,e.deskPane=a.dataset.pane,e.deskPane==="agent"&&e.desk&&(e.sel.agents=e.desk.dept),u());if(s==="desk-chat")return e.deskChat=e.deskChat===a.dataset.id?null:a.dataset.id,u();if(s==="save-agent")return tt();if(s==="save-workflow")return Yt();if(s==="save-sql")return Vt();if(s==="opt-prompt")return Z("prompt");if(s==="opt-rule")return Z("rule",o);if(s==="opt-skill")return Z("skill",o);if(s==="opt-close")return e.optimize=null,u();if(s==="opt-apply")return de();if(s==="detect-models")return oe();if(s==="pick-model")return re(a.dataset.id||"");if(s==="test-provider")return ce();if(s==="test-tools")return pe();if(s==="add-tool")return L().tools.push({id:E("t_"),name:"新工具",kind:"http",method:"GET",url:"",headers:"{}",body:"",timeoutMs:1500,cacheTtlMs:0,enabled:!0}),$(),u();if(s==="del-tool")return L().tools.splice(o,1),$(),u();if(s==="open-chat")return e.chat.open=!0,e.chat.error="",u();if(s==="close-chat")return e.chat.open=!1,u();if(s==="send-chat")return kt();if(s==="add-kb")return v("/studio/knowledge","POST",{name:"新知识库",purpose:"",api:"ollama",baseUrl:"http://127.0.0.1:11434",model:"embeddinggemma-2:latest",dim:768,apiKey:"",notes:""}).then(async l=>{await j(),e.kbSel=l.knowledge?.id||e.kbSel,await K(),u()}).catch(y);if(s==="save-kb")return ue();if(s==="del-kb")return confirm("删除这个知识库？切片与向量文件都会删除。")?v(`/studio/knowledge/${encodeURIComponent(e.kbSel)}`,"DELETE").then(async()=>{e.kbSel=null,await j(),u(),b("已删除")}).catch(y):void 0;if(s==="memory-review")return be();if(s==="memory-apply")return ve();if(s==="kb-ingest")return fe();if(s==="kb-search")return ge();if(s==="refresh-kb")return K().then(u).catch(y);if(s==="kb-doc-del"){const l=a.dataset.doc;return confirm("删除这篇文档及其切片？")?v(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/delete-doc`,"POST",{docId:l}).then(async()=>{await j(),u(),b("已删除")}).catch(y):void 0}if(s==="kb-reset")return confirm("清空这个知识库的全部切片？")?v(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/reset`,"POST",{}).then(async()=>{e.kbIngest=null,await j(),u(),b("已清空")}).catch(y):void 0;if(s==="data-refresh")return e.dataLoaded=!1,it().then(u).catch(y);if(s==="part-add"){const l=(c("#part-name").value||"").trim();return l?v("/studio/parts","POST",{partNo:(c("#part-no").value||"").trim(),name:l,cost:Number(c("#part-cost").value||0),amount:Number(c("#part-amount").value||0)}).then(d=>{e.parts=d.parts||[],u(),b("零件已添加")}).catch(y):b("零件名称要填",!0)}if(s==="part-del")return confirm("删除这个零件？")?v(`/studio/parts/${a.dataset.id}`,"DELETE").then(l=>{e.parts=l.parts||[],u(),b("已删除")}).catch(y):void 0;if(s==="fault-add"){const l=(c("#fault-name").value||"").trim();return l?v("/studio/faults","POST",{name:l,content:(c("#fault-content").value||"").trim(),method:(c("#fault-method").value||"").trim()}).then(d=>{e.faults=d.faults||[],u(),b("故障已添加")}).catch(y):b("故障名要填",!0)}if(s==="fault-del")return confirm("删除这条故障？")?v(`/studio/faults/${a.dataset.id}`,"DELETE").then(l=>{e.faults=l.faults||[],u(),b("已删除")}).catch(y):void 0;if(s==="mon-dept")return e.monNav={dept:a.dataset.id,subject:null,open:null},e.monSearch="",u();if(s==="mon-staff")return e.monNav.subject={type:"staff",id:a.dataset.id,name:a.dataset.name||"员工"},e.monNav.open=null,e.monSearch="",u();if(s==="mon-cust")return e.monNav.subject={type:"customer",id:a.dataset.id,name:a.dataset.name||"客户"},e.monNav.open=null,e.monSearch="",u();if(s==="mon-visitor")return e.monNav.subject={type:"visitor",id:a.dataset.id,name:"访客（未登录）"},e.monNav.open=null,e.monSearch="",u();if(s==="mon-back")return e.monNav.subject?e.monNav.subject=null:e.monNav.dept=null,e.monNav.open=null,u();if(s==="mon-open")return e.monNav.open=e.monNav.open===a.dataset.id?null:a.dataset.id,u();if(s==="refresh-monitor")return J().then(u).catch(y);if(s==="memory-refresh"){const l=c("#mem-agent")?.value||e.memoryAgent||"cs";return N(l).then(u).catch(y)}if(s==="memory-add"){const l=(c("#mem-text")?.value||"").trim();if(!l)return b("记忆内容不能为空",!0);const d=c("#mem-agent")?.value||e.memoryAgent||"cs";return v("/studio/memory","POST",{agentId:d,text:l,scope:c("#mem-scope")?.value||"agent",owner:(c("#mem-owner")?.value||"").trim()}).then(r=>(e.memory={...e.memory||{},agent:d,items:r.items||[]},N(d))).then(u).catch(y)}if(s==="memory-vis"){const l=a.closest("tr"),d=c("#mem-agent")?.value||e.memoryAgent||"cs";return v(`/studio/memory/${a.dataset.id}`,"POST",{agentId:d,scope:l?.querySelector(".mem-scope")?.value||"agent",owner:(l?.querySelector(".mem-owner")?.value||"").trim()}).then(()=>N(d)).then(u).catch(y)}if(s==="memory-del"){if(!confirm("删除这条记忆？"))return;const l=c("#mem-agent")?.value||e.memoryAgent||"cs";return v(`/studio/memory/${a.dataset.id}`,"DELETE").then(()=>N(l)).then(u).catch(y)}if(s==="acc-refresh")return v("/studio").then(l=>{e.doc=l.doc,u()}).catch(y);if(s==="mail-room"){const l=a.dataset.room||"group:company";return l===e.mail.room?void 0:(e.mail.room=l,Q().then(u).catch(d=>b(d.message,!0)))}if(s==="mail-send"){const l=c("#mail-text"),d=(l?.value||"").trim();return d?fetch("/api/desk/messages",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({room:e.mail.room,text:d})}).then(async r=>{if(!r.ok)throw new Error("消息没有发出去");l&&(l.value=""),await Q(),u()}).catch(r=>b(r.message,!0)):void 0}if(s==="staff-hire-open")return e.newAgent=null,e.optimize=null,e.chat.open=!1,e.hire={jobId:"",name:"",account:"",phone:"",title:"",password:"",deptName:"",deptRole:""},A();if(s==="staff-hire-close")return e.hire=null,A();if(s==="staff-hire-job"){if(!e.hire)return;const l=_.find(r=>r.id===e.hire.jobId);if(a.dataset.id==="new")return(!e.hire.title||l&&e.hire.title===l.title)&&(e.hire.title=""),e.hire.jobId="new",A();const d=_.find(r=>r.id===a.dataset.id);return d?((!e.hire.title||l&&e.hire.title===l.title)&&(e.hire.title=d.title),e.hire.jobId=d.id,A()):void 0}if(s==="staff-hire-save")return ne();if(s==="acc-add"){const l=c("#acc-dept").value,d={name:(c("#acc-name").value||"").trim(),account:(c("#acc-account").value||"").trim(),phone:(c("#acc-phone").value||"").trim(),title:(c("#acc-title").value||"").trim(),password:(c("#acc-pw").value||"").trim()||"123456"};return!d.name||!d.account?b("姓名和账号要填",!0):v(`/studio/agents/${encodeURIComponent(l)}/staff`,"POST",d).then(async r=>{e.doc=(await v("/studio")).doc,u(),b(`已录入 ${d.name}（${d.account}）`)}).catch(y)}if(s==="acc-toggle"){const l=a.dataset.dept,d=a.dataset.id,r=a.dataset.enabled==="1";return v(`/studio/agents/${encodeURIComponent(l)}/staff/${encodeURIComponent(d)}/toggle`,"POST",{enabled:!r}).then(async()=>{e.doc=(await v("/studio")).doc,u(),b(r?"已停用":"已启用")}).catch(y)}if(s==="acc-del")return confirm(`删除员工「${a.dataset.name}」？账号会立即失效。`)?(e.desk&&e.desk.id===a.dataset.id&&(e.desk=null),v(`/studio/agents/${encodeURIComponent(a.dataset.dept)}/staff/${encodeURIComponent(a.dataset.id)}`,"DELETE").then(async()=>{e.doc=(await v("/studio")).doc,u(),b("已删除")}).catch(y)):void 0;if(s==="acc-edit")return e.staffEdit={dept:a.dataset.dept,id:a.dataset.id},u();if(s==="acc-edit-cancel")return e.staffEdit=null,u();if(s==="acc-edit-save"){const l={name:(c("#edit-name").value||"").trim(),account:(c("#edit-account").value||"").trim(),phone:(c("#edit-phone").value||"").trim(),title:(c("#edit-title").value||"").trim()};return!l.name||!l.account?b("姓名和账号要填",!0):v(`/studio/agents/${encodeURIComponent(a.dataset.dept)}/staff/${encodeURIComponent(a.dataset.id)}`,"POST",l).then(async()=>{e.doc=(await v("/studio")).doc,e.staffEdit=null,u(),b("员工资料已更新")}).catch(y)}if(s==="reset-pw"){const l=prompt(`给「${a.dataset.name||"账号"}」设置新密码（至少 6 位）`,"123456");if(!l)return;if(l.length<6)return b("密码至少 6 位",!0);const r=a.dataset.kind==="customer"?`/studio/customers/${encodeURIComponent(a.dataset.id)}/password`:`/studio/agents/${encodeURIComponent(a.dataset.dept)}/staff/${encodeURIComponent(a.dataset.id)}/password`;return v(r,"POST",{password:l}).then(async()=>{e.doc=(await v("/studio")).doc,u(),b("密码已重置")}).catch(y)}if(s==="add-rule")return L().rules.push({id:E("r_"),title:"",content:"",enabled:!0,tags:[]}),$(),u();if(s==="del-rule")return L().rules.splice(o,1),$(),u();if(s==="toggle-skill-edit"){const l=Number(a.dataset.i);return e.skillEdit=e.skillEdit===l?null:l,u()}if(s==="plugin-tab")return e.pluginTab=a.dataset.tab,e.skillEdit=null,u();if(s==="toggle-skill-gallery")return e.skillGallery=!e.skillGallery,u();if(s==="add-repo-skill"){const d=(c("#skill-repo-url")?.value||"").trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);return d?(L().skills.push({id:E("s_"),name:d[2],kind:"prompt",config:`来源：https://github.com/${d[1]}/${d[2]}
按仓库里的 SKILL.md / README 执行；先读说明，再按步骤做。`,enabled:!0}),$(),u()):b("填一个 GitHub 仓库地址，例如 https://github.com/anthropics/skills",!0)}if(s==="add-catalog-skill"){const l=bt[Number(a.dataset.i)];return l?(L().skills.push({id:E("s_"),name:l.name,kind:"prompt",config:`来源：${l.url}
用途：${l.desc}
按该仓库 SKILL.md 的步骤执行；需要细节时先读仓库说明再动手。`,enabled:!0}),$(),u()):void 0}if(s==="refresh-local-skills")return pt().catch(y);if(s==="assign-local-skill"){const l=L(),d=a.dataset.path||"",r=a.dataset.name||d;if(!l||!d)return;const p="file:"+d;return l.skills.some(m=>String(m.config||"").trim()===p)?b("这个技能已经分配了"):(l.skills.push({id:E("s_"),name:r,kind:"prompt",config:p,enabled:!0}),$(),b(`已把「${r}」分配给 ${l.name}`),tt().then(()=>pt()))}if(s==="add-skill")return L().skills.push({id:E("s_"),name:"",kind:"prompt",config:"",enabled:!0}),$(),u();if(s==="del-skill")return L().skills.splice(o,1),$(),u();if(s==="add-step")return C().steps.push({id:E("st_"),name:"新步骤",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}),$(),u();if(s==="del-step")return C().steps.splice(o,1),$(),u();if(s==="step-up"||s==="step-down"){const l=C(),d=s==="step-up"?o-1:o+1;return d<0||d>=l.steps.length?void 0:([l.steps[o],l.steps[d]]=[l.steps[d],l.steps[o]],$(),u())}if(s==="add-agent")return e.newAgent={mode:"pick"},A();if(s==="new-agent-close")return e.newAgent=null,A();if(s==="workbench-redesign"){const l=L();return l?(e.newAgent={mode:"wizard",editAgentId:l.id,layout:l.workbench?.layout||"three-pane",modules:l.workbench?.modules||["files","editor","chat"],previewTypes:l.workbench?.previewTypes||["txt","md","png","pdf"],customExt:""},A()):void 0}if(s==="new-agent-custom")return e.newAgent={mode:"wizard",layout:"three-pane",modules:["files","editor","chat"],previewTypes:["txt","md","png","pdf"],customExt:""},A();if(s==="new-agent-back")return e.newAgent={mode:"pick"},A();if(s==="new-agent-wizard-generate")return se();if(s==="new-agent-preset"){const l=(e.doc.agents||[]).find(r=>r.id===a.dataset.id);if(!l)return b("预设部门不存在",!0);const d=JSON.parse(JSON.stringify(l));return d.id=E("ag_"),d.name=lt(l.name),d.staff=[],d.enabled=!0,(!d.workbench||!d.workbench.template)&&(d.workbench=dt(d.id)),e.doc.agents.push(d),e.sel.agents=d.id,e.tab="agents",e.newAgent=null,$(),u()}if(s==="add-workflow"){const l={id:E("wf_"),name:"新工作流",description:"",trigger:"手动运行",enabled:!0,steps:[{id:E("st_"),name:"第一步",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}],updatedAt:Date.now()};return e.doc.workflows.push(l),e.sel.workflows=l.id,$(),u()}if(s==="add-sql"){const l={id:E("sp_"),name:"新 SQL 项目",purpose:"",dialect:"sqlite",ddl:`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  at TEXT NOT NULL
);`,notes:`## 作用

## 怎么用

## 怎么写
`,tables:[],updatedAt:Date.now()};return e.doc.sqlProjects.push(l),e.sel.sql=l.id,e.schema=[],e.audit=[],$(),u()}if(s==="del-agent")return V("agents",L().id);if(s==="del-workflow")return V("workflows",C().id);if(s==="del-sql")return V("sql",I().id);if(s==="run-workflow")return e.dirty&&!confirm("有未保存的修改，运行时用的是已保存的版本。继续？")?void 0:ht(C().id);if(s==="run-selfcheck")return ht("wf_agent_selfcheck");if(s==="refresh-schema"){await R(I().id),c("#schema").innerHTML=G(I()),b("结构已刷新");return}if(s==="save-tables"){const l=I();return v("/studio/sql","POST",l).then(d=>{e.doc=d.doc,e.dirty=!1,b("字段说明已保存")}).catch(y)}if(s==="rebuild-sql"){const l=I();if(!confirm(`重建「${l.name}」：会删除库里所有数据，只保留 DDL。继续？`))return;try{const d=await v(`/studio/sql/${l.id}/rebuild`,"POST",{});e.schema=d.tables||[],e.consoleResult=null;const r=await v(`/studio/sql/${l.id}/audit`).catch(()=>({entries:[]}));e.audit=r.entries||[],u(),b("数据库已重建")}catch(d){b(d.message,!0)}return}if(s==="col-open"){e.editCol={table:a.dataset.table,name:a.dataset.col},e.addColFor=null,P();return}if(s==="col-cancel"||s==="col-add-cancel"){e.editCol=null,e.addColFor=null,P();return}if(s==="col-add-open"){e.addColFor=a.dataset.table,e.editCol=null,P();return}if(s==="col-save"){const l=a.closest(".table-card"),d=l.querySelector(".edit-name").value.trim(),r=l.querySelector(".edit-type").value,p=l.querySelector(".edit-nn").checked,m=l.querySelector(".edit-purpose").value,f=a.dataset.table,x=a.dataset.col;if(!d)return b("字段名不能为空",!0);const h=!!e.schema.find(g=>g.name===f)?.columns.find(g=>g.name===x)?.pk;return H({action:"alter_column",table:f,column:x,new:{name:d,kind:r,notNull:p,pk:h,purpose:m}})}if(s==="col-drop"){const l=a.dataset.table,d=a.dataset.col;return confirm(`删除字段「${l}.${d}」？该列数据会丢失。`)?H({action:"drop_column",table:l,column:d}):void 0}if(s==="col-add-save"){const l=a.closest(".table-card"),d=l.querySelector(".new-name").value.trim(),r=l.querySelector(".new-type").value,p=l.querySelector(".new-nn").checked,m=l.querySelector(".new-purpose").value;return d?H({action:"add_column",table:a.dataset.table,column:{name:d,kind:r,notNull:p,pk:!1,purpose:m}}):b("字段名不能为空",!0)}if(s==="drop-table"){const l=a.dataset.table;return confirm(`删除表「${l}」？表结构和数据都会删掉。`)?H({action:"drop_table",table:l}):void 0}if(s==="table-add-open"){e.addTable=!0,e.editCol=null,e.addColFor=null,e.newTable={name:"",purpose:"",columns:[{name:"id",kind:"INTEGER",pk:!0,notNull:!1},{name:"",kind:"TEXT",pk:!1,notNull:!1}]},P();return}if(s==="table-add-cancel"){e.addTable=!1,e.newTable=null,P();return}if(s==="nt-add"){e.newTable.columns.push({name:"",kind:"TEXT",pk:!1,notNull:!1}),P();return}if(s==="nt-del"){e.newTable.columns.splice(Number(a.dataset.i),1),P();return}if(s==="table-add-save"){const l=e.newTable,d=(l?.name||"").trim(),r=(l?.columns||[]).map(p=>({...p,name:p.name.trim()})).filter(p=>p.name);return d?r.length?H({action:"add_table",table:d,purpose:l.purpose,columns:r}):b("至少要有一个字段",!0):b("表名不能为空",!0)}if(s==="exec-sql")return $t()});async function j(){const t=await v("/studio/knowledge");e.kbList=t.data||[],(!e.kbSel||!e.kbList.some(n=>n.kb.id===e.kbSel))&&(e.kbSel=e.kbList[0]?.kb.id||null),e.kbSel&&await K()}async function K(){if(!e.kbSel){e.kbDocs=[],e.kbStats={};return}const t=await v(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/docs`);e.kbDocs=t.docs||[],e.kbStats=t.stats||{}}function W(){return e.kbList.find(t=>t.kb.id===e.kbSel)||null}function Zt(){const t=W();if(!t){c("#panel").innerHTML='<div class="empty">左侧新建一个知识库。每个知识库一个 SQLite 文件，存切片与向量。</div>';return}const n=t.kb,a=t.stats||e.kbStats||{},s=e.kbHits;c("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${i(n.name)}</h1>
        <div class="sub">
          ${n.dim} 维 · ${i(n.model)} · ${i(n.api)} ·
          ${a.docs??e.kbStats.docs??0} 文档 /
          ${a.chunks??e.kbStats.chunks??0} 切片
        </div>
      </div>
      <div class="row">
        <button class="ghost danger" data-act="del-kb">删除库</button>
        <button class="primary" data-act="save-kb">保存配置</button>
      </div>
    </div>

    ${he()}

    <div class="grid2">
      <div class="block">
        <header><h3>向量模型（只用于知识切片与检索）</h3><span class="hint">不参与对话；对话模型在「Agent 配置 → 对话模型接入」。不可用时退回本地哈希向量并标注来源</span></header>
        <label class="field"><span>名称</span><input id="k-name" type="text" value="${i(n.name)}" /></label>
        <label class="field" style="margin-top:8px"><span>用途</span><input id="k-purpose" type="text" value="${i(n.purpose)}" /></label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>接口</span>
            <select id="k-api">
              ${["ollama","openai","local"].map(d=>`<option value="${d}" ${n.api===d?"selected":""}>${d}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span>Base URL</span><input id="k-base" type="text" value="${i(n.baseUrl)}" placeholder="http://127.0.0.1:11434" /></label>
          <label class="field"><span>模型</span><input id="k-model" type="text" value="${i(n.model)}" placeholder="embeddinggemma-2:latest" /></label>
          <label class="field"><span>维度</span><input id="k-dim" type="number" min="64" max="3072" value="${n.dim}" /></label>
        </div>
        <label class="field" style="margin-top:8px"><span>API Key（留空表示本机 Ollama）</span><input id="k-key" type="password" value="${i(n.apiKey)}" autocomplete="off" /></label>
        <label class="field" style="margin-top:8px"><span>备注</span><textarea id="k-notes" rows="2">${i(n.notes)}</textarea></label>
        <div class="row" style="margin-top:10px">
          <button class="small danger" data-act="kb-reset">清空向量库</button>
          <span class="hint">${i(a.path||"")}</span>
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
          ${e.kbIngest?`<span class="hint">${i(e.kbIngest)}</span>`:""}
        </div>
      </div>
    </div>

    <div class="block">
      <header><h3>文档</h3><span class="hint">删除会同时删掉该文档的全部切片</span>
        <span class="grow"></span>
        <input id="kb-search" class="search-box" type="text" placeholder="搜索文档标题 / 来源…" value="${i(e.kbSearch||"")}" />
        <button class="small" data-act="refresh-kb">刷新</button></header>
      ${e.kbDocs.length?`<table class="table"><thead><tr><th>标题</th><th>切片</th><th>模型</th><th>来源</th><th>时间</th><th></th></tr></thead><tbody>
              ${e.kbDocs.map(d=>`<tr class="kb-doc-row" data-search="${i([d.title,d.source,d.model].join(" "))}">
                    <td>${i(d.title)}</td>
                    <td>${d.chunks}</td>
                    <td class="mono">${i(d.model)}</td>
                    <td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis">${i(d.source)}</td>
                    <td class="mono">${i(d.at)}</td>
                    <td><button class="ghost danger small" data-act="kb-doc-del" data-doc="${i(d.id)}">删除</button></td>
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
        ${s?s.length?s.map(d=>`<div class="card">
                      <div class="row"><b>${i(d.title)}</b><span class="hint">片段 ${d.chunkIndex}</span>
                        <span class="grow"></span><span class="mono">score ${Number(d.score).toFixed(4)}</span></div>
                      <pre class="mono" style="white-space:pre-wrap;margin:8px 0 0">${i(d.text)}</pre>
                    </div>`).join(""):'<div class="empty">没有命中。换关键词或先入库。</div>':'<div class="hint">输入关键词后检索；未配置 Ollama 时会用本地哈希向量（结果可复现但语义较弱）。</div>'}
      </div>
    </div>
  `;const o=(d,r,p="input")=>{const m=c(d);m&&m.addEventListener(p,()=>{r(m)})};o("#k-name",d=>n.name=d.value),o("#k-purpose",d=>n.purpose=d.value),o("#k-api",d=>n.api=d.value,"change"),o("#k-base",d=>n.baseUrl=d.value),o("#k-model",d=>n.model=d.value),o("#k-dim",d=>n.dim=Number(d.value)||768),o("#k-key",d=>n.apiKey=d.value),o("#k-notes",d=>n.notes=d.value),T("[data-mem-row]").forEach(d=>{const r=(e.memoryReview?.items||[]).find(p=>p.id===d.dataset.memRow);r&&(d.querySelector("[data-mem-keep]")?.addEventListener("change",p=>{r.keep=p.target.checked}),d.querySelector("[data-mem-rank]")?.addEventListener("change",p=>{r.importance=p.target.value}),d.querySelector("[data-mem-cat]")?.addEventListener("input",p=>{r.category=p.target.value}),d.querySelector("[data-mem-kb]")?.addEventListener("change",p=>{r.knowledgeId=p.target.value}))});const l=c("#kb-search");l&&l.addEventListener("input",()=>{e.kbSearch=l.value;const d=l.value.trim().toLowerCase();let r=0;T(".kb-doc-row").forEach(m=>{const f=!d||(m.dataset.search||"").toLowerCase().includes(d);m.style.display=f?"":"none",f&&(r+=1)});const p=c("#kb-no-hit");p&&(p.style.display=d&&!r?"":"none")})}const te=[{id:"three-pane",name:"三栏",desc:"文件树 / 编辑器 / Agent 对话"},{id:"split",name:"双栏",desc:"工作区 / 对话，适合核价与审批"},{id:"editor-first",name:"编辑器优先",desc:"图纸与报告占主区，对话收起"},{id:"board-first",name:"看板优先",desc:"订单与物流看板在前，文件在侧"}],yt=[["files","文件树"],["editor","编辑器"],["chat","Agent 对话"],["orders","订单"],["sql","SQL"],["approvals","审批"],["knowledge","知识库"],["monitor","监控"],["map","物流地图"],["terminal","终端"]],ee=[["text","文本 / Markdown",["txt","md"]],["image","图片",["png","jpg","jpeg","webp","svg"]],["pdf","PDF · 阅读和复制",["pdf"]],["office","Office · 读写副本",["docx","xlsx","pptx"]],["data","CSV / JSON",["csv","json"]],["cad","CAD / 3D",["dwg","dxf","step","stp"]]];function dt(t){return{template:t||"custom",layout:"three-pane",modules:["files","editor","chat"],filePlugin:"builtin",previewTypes:["txt","md","png","pdf"],customExtensions:[],theme:"light",generatedBy:"fallback"}}function ae(t){const n=e.newAgent;t.classList.remove("hidden"),t.innerHTML=`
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
            ${te.map(a=>`<label class="wizard-choice ${n.layout===a.id?"on":""}">
              <input type="radio" name="wb-layout" value="${a.id}" ${n.layout===a.id?"checked":""} />
              <b>${a.name}</b><span>${a.desc}</span>
            </label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>2</span>功能模块</h3>
          <div class="wizard-checks">
            ${yt.map(([a,s])=>`<label><input type="checkbox" data-wb-module value="${a}" ${n.modules.includes(a)?"checked":""} /> ${s}</label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>3</span>文件预览插件</h3>
          <p class="hint">内置插件负责常见格式；要什么文件类型就勾什么，也可以在下面直接加扩展名。</p>
          <div class="wizard-checks">
            ${ee.map(([a,s,o])=>`<label><input type="checkbox" data-wb-preview value="${o.join(",")}" ${o.some(l=>n.previewTypes.includes(l))?"checked":""} /> ${s}<small>${o.join(" / ")}</small></label>`).join("")}
          </div>
          <label class="field" style="margin-top:10px"><span>自定义扩展名（逗号分隔）</span>
            <input id="wb-custom-ext" type="text" value="${i(n.customExt||"")}" placeholder="例如：ofd, dwg, step, 7z" />
          </label>
        </section>
        <div class="wizard-note">生成后仍可在 Agent 配置页里改；文件预览插件会记录在工作台配置中。</div>
      </div>
      <div class="modal-foot">
        <button class="ghost" data-act="new-agent-back">返回预设</button>
        <span class="grow"></span>
        <button class="primary" data-act="new-agent-wizard-generate">管理员 Agent 生成并创建</button>
      </div>
    </div>`}async function se(){const t=document.querySelector('input[name="wb-layout"]:checked')?.value||"three-pane",n=T("[data-wb-module]:checked").map(o=>o.value),a=T("[data-wb-preview]:checked").flatMap(o=>o.value.split(",")),s=(c("#wb-custom-ext")?.value||"").split(/[,，\s]+/).map(o=>o.trim().replace(/^\./,"").toLowerCase()).filter(Boolean);if(!n.length)return b("至少选一个功能模块",!0);try{const o=await v("/studio/workbench/generate","POST",{layout:t,modules:n,previewTypes:a,customExtensions:s,theme:"light"});if(e.newAgent?.editAgentId){const r=e.doc.agents.find(p=>p.id===e.newAgent.editAgentId);if(!r)throw new Error("当前 Agent 不存在");return r.workbench=o.workbench,e.newAgent=null,$(),u(),b("工作台已重新生成"),tt()}const l=(e.doc.agents||[]).find(r=>r.id!=="admin")||{},d=JSON.parse(JSON.stringify(l));d.id=E("ag_"),d.name=lt("新 Agent"),d.role="",d.systemPrompt="",d.enabled=!0,d.rules=[],d.skills=[],d.staff=[],d.tools=[],d.workbench=o.workbench,d.provider&&(d.provider.apiKey=""),e.doc.agents.push(d),e.sel.agents=d.id,e.tab="agents",e.newAgent=null,$(),u(),b("管理员 Agent 已生成工作台")}catch(o){b(o.message,!0)}}function et(t,n){const a=n?`管理员写下的职能是：${n}。`:"管理员还没有写具体职能。";return`你是清排智造的${t}。
职责：${a}只处理这个部门的事，只使用这次对话里已经给出的资料和记忆。
风险：编产品参数、价格、成本、报价或验收标准；把没写明的步骤说成已经确定；改其他部门的数据。
应对处理方法：资料或记忆里没有的写待确认，交给人。不改其他部门的源文件，不把插件说成已经上传到主机。
交流时的方式：短句。先结论，再依据。一次只问一个必要问题。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆。先对上已有内容再回答。对不上的不补。`}function wt(t){const n=(e.doc.agents||[]).find(s=>s.id!=="admin")||{},a=JSON.parse(JSON.stringify(n));return a.id=t.id,a.name=t.name,a.role=t.role,a.systemPrompt=t.prompt,a.enabled=!0,a.rules=[{id:t.id+".job.r1",title:"先结论，缺数据就停",content:"先给结论。资料里没有的数字、价格、交期和验收标准写待确认，不补。",enabled:!0,tags:[]},{id:t.id+".job.r2",title:"不越权",content:"改价、过账、发布插件、改部门源文件，都交给人。",enabled:!0,tags:[]}],a.staff=[],a.tools=[],a.skills=(a.skills||[]).filter(s=>["s_docx","s_ppt","s_excel","s_sql"].includes(s.id)),a.temperature=.3,a.model=a.model||"deepseek-chat",a.provider&&(a.provider.apiKey="",a.provider.model=a.provider.model||"deepseek-chat",a.provider.temperature=.3),(!a.workbench||!a.workbench.template)&&(a.workbench=dt(t.id)),a.context&&(a.context.instructions=t.role,String(t.id).startsWith("ag_")&&(a.context.knowledgeIds=[])),a}async function ne(){const t=e.hire;if(t?.jobId==="new")return le();const n=_.find(s=>s.id===t?.jobId);if(!n)return b("先选一个职位",!0);const a={name:(c("#hire-name")?.value||"").trim(),account:(c("#hire-account")?.value||"").trim(),phone:(c("#hire-phone")?.value||"").trim(),title:(c("#hire-title")?.value||"").trim()||n.title,password:(c("#hire-password")?.value||"").trim()||"123456"};if(!a.name||!a.account)return b("姓名和账号要填",!0);if(a.password.length<6)return b("初始口令至少 6 位",!0);try{const s=(e.doc.agents||[]).find(o=>o.id===n.id);if(!s){const o=await v("/studio/agents","POST",wt(n));e.doc=o.doc}await v(`/studio/agents/${encodeURIComponent(n.id)}/staff`,"POST",a),e.doc=(await v("/studio")).doc,e.hire=null,u(),b(s?`已新增 ${a.name}，账号写进已有的 ${n.name} Agent`:`已新增 ${a.name}，并按这个职位的提示词新建了 ${n.name} Agent`)}catch(s){b(s.message,!0)}}async function le(){const t=e.hire,n=(c("#hire-dept-name")?.value||t.deptName||"").trim(),a=(c("#hire-dept-role")?.value||t.deptRole||"").trim(),s={name:(c("#hire-name")?.value||"").trim(),account:(c("#hire-account")?.value||"").trim(),phone:(c("#hire-phone")?.value||"").trim(),title:(c("#hire-title")?.value||"").trim()||n,password:(c("#hire-password")?.value||"").trim()||"123456"};if(!n)return b("部门名称要填",!0);if(!s.name||!s.account)return b("姓名和账号要填",!0);if(s.password.length<6)return b("初始口令至少 6 位",!0);const o={id:E("ag_"),name:lt(n),role:a||n,title:s.title,prompt:et(n,a)};try{const l=await v("/studio/agents","POST",wt(o));e.doc=l.doc,await v(`/studio/agents/${encodeURIComponent(o.id)}/staff`,"POST",s),e.doc=(await v("/studio")).doc,e.hire=null,u(),b(`已新增 ${s.name}，并新建了 ${o.name} Agent`)}catch(l){b(l.message,!0)}}function ie(t){const n=e.hire,a=_.find(o=>o.id===n.jobId),s=a&&(e.doc?.agents||[]).some(o=>o.id===a.id);t.classList.remove("hidden"),t.innerHTML=`
    <div class="modal-card preset-modal">
      <header class="modal-head">
        <div><h2>新增员工</h2><span class="hint">先选职位，或新建一个部门 Agent，再填账号。</span></div>
        <span class="grow"></span>
        <button class="ghost" type="button" data-act="staff-hire-close">关闭</button>
      </header>
      <div class="modal-body">
        <div class="preset-grid">
          ${_.map(o=>`<button class="preset-card ${o.id===n.jobId?"on":""}" type="button" data-act="staff-hire-job" data-id="${i(o.id)}">
            <span class="preset-mark">${i(o.name.slice(0,1))}</span>
            <b>${i(o.name)}</b>
            <span>${i(o.role)}</span>
          </button>`).join("")}
          <button class="preset-card custom ${n.jobId==="new"?"on":""}" type="button" data-act="staff-hire-job" data-id="new">
            <span class="preset-mark">+</span>
            <b>新部门</b>
            <span>新建一个部门 Agent</span>
          </button>
        </div>
        ${n.jobId==="new"?`
          <div class="hire-form">
            <label class="field"><span>部门名称</span><input id="hire-dept-name" value="${i(n.deptName||"")}" placeholder="例如：仓储" /></label>
            <label class="field"><span>职能</span><input id="hire-dept-role" value="${i(n.deptRole||"")}" placeholder="这个部门做什么" /></label>
            <label class="field"><span>姓名</span><input id="hire-name" value="${i(n.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${i(n.account)}" placeholder="如 wh01" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${i(n.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${i(n.title)}" placeholder="职务" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${i(n.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>新部门的提示词</h3><span class="hint">按部门名称和职能生成。含职责、风险、应对处理方法、交流时的方式和回顾。</span></header>
            <pre class="hire-prompt">${i(et(n.deptName||"这个部门",n.deptRole||""))}</pre>
          </div>`:a?`
          <div class="hire-form">
            <label class="field"><span>姓名</span><input id="hire-name" value="${i(n.name)}" placeholder="姓名" /></label>
            <label class="field"><span>登录账号</span><input id="hire-account" value="${i(n.account)}" placeholder="如 cs03" autocomplete="off" /></label>
            <label class="field"><span>电话</span><input id="hire-phone" value="${i(n.phone)}" placeholder="也可用来登录" /></label>
            <label class="field"><span>职务</span><input id="hire-title" value="${i(n.title)}" placeholder="${i(a.title)}" /></label>
            <label class="field"><span>初始口令</span><input id="hire-password" value="${i(n.password)}" placeholder="默认 123456" autocomplete="new-password" /></label>
          </div>
          <div class="block" style="margin-top:14px">
            <header><h3>${i(a.name)}的提示词</h3><span class="hint">${s?"这个职位已有 Agent。新账号归到它，不覆盖它现在的提示词。":"这个职位还没有 Agent。保存时按这段提示词新建，再把账号加进去。"}</span></header>
            <pre class="hire-prompt">${i(a.prompt)}</pre>
          </div>`:'<p class="hint" style="margin-top:12px">选中一个职位后填写员工信息。</p>'}
      </div>
      <div class="modal-foot">
        <span class="hint">默认口令 123456。电话也可以当登录账号。不编产品参数、价格或验收标准。</span>
        <span class="grow"></span>
        <button class="primary" type="button" data-act="staff-hire-save" ${a||n.jobId==="new"?"":"disabled"}>${n.jobId==="new"?"创建部门 Agent 和账号":s?"新增到这个 Agent":"创建账号和 Agent"}</button>
      </div>
    </div>`,[["hire-name","name"],["hire-account","account"],["hire-phone","phone"],["hire-title","title"],["hire-password","password"],["hire-dept-name","deptName"],["hire-dept-role","deptRole"]].forEach(([o,l])=>{const d=c("#"+o);d&&d.addEventListener("input",()=>{if(e.hire&&(e.hire[l]=d.value,e.hire.jobId==="new"&&(l==="deptName"||l==="deptRole"))){const r=document.querySelector(".hire-prompt");r&&(r.textContent=et(e.hire.deptName||"这个部门",e.hire.deptRole||""))}})}),n.jobId==="new"?c("#hire-dept-name")?.focus():a&&c("#hire-name")?.focus()}function A(){const t=c("#modal");if(!t)return;if(e.hire)return ie(t);if(e.newAgent){if(e.newAgent.mode==="wizard")return ae(t);const a=(e.doc.agents||[]).filter(s=>s.id!=="admin");t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card preset-modal">
        <header class="modal-head">
          <div><h2>新建 Agent</h2><span class="hint">先选一个部门预设，或从空白 Agent 开始</span></div>
          <span class="grow"></span>
          <button class="ghost" data-act="new-agent-close">关闭</button>
        </header>
        <div class="modal-body">
          <div class="preset-grid">
            ${a.map(s=>`<button class="preset-card" data-act="new-agent-preset" data-id="${i(s.id)}" type="button">
                  <span class="preset-mark">${i((s.name||"A").slice(0,1))}</span>
                  <b>${i(s.name)}</b>
                  <span>${i(s.role||"未写职能")}</span>
                  <em>${s.rules.length} 规则 · ${s.skills.length} 技能 · ${s.tools?.length||0} 工具</em>
                  <small>工作台：${i(s.workbench?.layout||"三栏")} · ${(s.workbench?.modules||[]).length||0} 个模块 · ${(s.workbench?.previewTypes||[]).length||0} 种预览</small>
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
      </div>`;return}if(e.optimize){const a=e.optimize;t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card">
        <header class="modal-head">
          <h2>加工结果 · ${a.kind==="rule"?"规则":a.kind==="skill"?"技能":"提示词"}</h2>
          <span class="hint">${i(a.provider)} · ${a.ms} ms · 评分 ${a.scoreBefore} → ${a.scoreAfter}</span>
          <span class="grow"></span>
          <button class="ghost" data-act="opt-close">关闭</button>
          <button class="primary" data-act="opt-apply">应用到表单</button>
        </header>
        <div class="modal-body grid2">
          <div class="block"><header><h3>原文</h3></header><pre class="mono opt-pre">${i(a.before||"（空）")}</pre></div>
          <div class="block"><header><h3>加工后（可再改）</h3></header>
            <textarea id="opt-after" class="opt-after" rows="16">${i(a.after)}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          ${a.notes.map(o=>`<span class="chip">${i(o)}</span>`).join("")}
        </div>
      </div>`;const s=c("#opt-after");s&&s.addEventListener("input",()=>e.optimize.after=s.value);return}function n(a){if(!a.provider)return"";const s=a.cache?.hit?`缓存命中 · ${a.latencyMs||0} ms`:`${a.provider.used?"模型":"兜底"} · ${i(a.provider.model)} · ${a.latencyMs||0} ms · 上下文 ${a.contextChars||0} 字`,o=a.knowledge?.queried?a.knowledge.hits?` · 知识库 ${a.knowledge.hits} 条`:" · 知识库未命中":"";return`<div class="msg-meta">${s}${o}</div>`}if(e.chat.open){const a=L();t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card chat-card">
        <header class="modal-head">
          <h2>试运行 · ${i(a?a.name:"")}</h2>
          <span class="hint">提示词 + 规则 + 技能 + 检索片段 + 工具结果 → 供应商</span>
          <span class="grow"></span>
          <button class="ghost" data-act="close-chat">关闭</button>
        </header>
        <div class="chat-log" id="chat-log">
          ${e.chat.messages.length?e.chat.messages.map(l=>{if(l.role==="user")return`<div class="msg me">${i(l.content)}</div>`;const d=l.meta||{};return`<div class="msg bot ${l.error?"err":""}">
                      <div class="msg-body">${i(l.content)}</div>
                      ${d.sources?.length?`<div class="msg-meta">来源：${d.sources.map(r=>`<span class="chip">${i(r.title)} · ${Number(r.score).toFixed(3)}</span>`).join("")}</div>`:""}
                      ${d.tools?.length?`<div class="msg-meta">工具：${d.tools.map(r=>`<span class="chip ${r.ok?"":"bad"}">${i(r.name)} · ${r.ms} ms${r.cached?" · 缓存":""}</span>`).join("")}</div>`:""}
                      ${n(d)}
                    </div>`}).join(""):'<div class="empty">问一句试试：矿卡 10L 怎么选？</div>'}
          ${e.chat.loading?'<div class="msg bot"><div class="msg-body muted">思考中…</div></div>':""}
        </div>
        <div class="chat-input">
          <textarea id="chat-input" rows="2" placeholder="Ctrl+Enter 发送">${i(e.chat.draft)}</textarea>
          <button class="primary" data-act="send-chat" ${e.chat.loading?"disabled":""}>发送</button>
        </div>
      </div>`;const s=c("#chat-input");s&&(s.addEventListener("input",()=>e.chat.draft=s.value),s.addEventListener("keydown",l=>{l.key==="Enter"&&(l.ctrlKey||l.metaKey)&&(l.preventDefault(),kt())}),s.focus());const o=c("#chat-log");o&&(o.scrollTop=o.scrollHeight);return}t.classList.add("hidden"),t.innerHTML=""}async function Z(t,n=-1){const a=L();if(!a)return;let s="";t==="prompt"?s=a.systemPrompt:t==="rule"?s=a.rules[n]?.content||a.rules[n]?.title||"":s=a.skills[n]?.config||a.skills[n]?.name||"";try{b("加工中…");const l=(await v("/studio/optimize","POST",{kind:t,text:s,agentId:a.id,provider:a.provider})).result;e.optimize={...l,kind:t,index:n},u()}catch(o){b(o.message,!0)}}function de(){const t=e.optimize,n=L();!t||!n||(t.kind==="prompt"&&(n.systemPrompt=t.after),t.kind==="rule"&&n.rules[t.index]&&(n.rules[t.index].content=t.after),t.kind==="skill"&&n.skills[t.index]&&(n.skills[t.index].config=t.after),e.optimize=null,$(),u(),b("已应用，记得保存 Agent"))}function ot(t){const n=e.providerModels;return!n||n.agentId!==t.id||!n.models.length?"":n.models.map(a=>{const s=a.id===t.provider.model?" on":"",o=a.detail&&a.detail!=="system"?`<small>${i(a.detail)}</small>`:"";return`<button type="button" class="chip${s}" data-act="pick-model" data-id="${i(a.id)}">${i(a.id)}${o}</button>`}).join("")}async function oe(){const t=L(),n=c("#prov-result");if(!(!t||!n)){n.textContent="正在读取模型…",n.className="hint";try{const s=(await v(`/studio/agents/${t.id}/provider/models`,"POST",{provider:t.provider})).result||{};if(!s.ok)throw new Error(s.error||"没有读到模型");const o=Array.isArray(s.models)?s.models:[];e.providerModels={agentId:t.id,models:o};const l=c("#model-suggest");l&&(l.innerHTML=o.map(r=>`<option value="${i(r.id)}"></option>`).join(""));const d=c("#prov-models");d&&(d.innerHTML=ot(t)),n.textContent=`读到 ${s.count||o.length} 个模型`,n.className="hint ok"}catch(a){n.textContent=`失败：${a.message}`,n.className="hint bad"}}}function re(t){const n=L();if(!n||!t)return;n.provider.model=t,n.model=t;const a=c("#p-model");a&&(a.value=t);const s=c("#a-model");s&&(s.value=t);const o=document.querySelector("#panel .panel-head .sub");o&&(o.textContent=`${n.role||"未写职能"} · ${t} · 温度 ${n.temperature}`);const l=c("#prov-models");l&&(l.innerHTML=ot(n)),$()}async function ce(){const t=L(),n=c("#prov-result");if(!(!t||!n)){n.textContent="测试中…";try{const s=(await v(`/studio/agents/${t.id}/provider/test`,"POST",{provider:t.provider})).result;n.textContent=s.ok?`连接正常 · ${s.ms} ms · ${s.model}`:`失败：${s.error}`,n.className=s.ok?"hint ok":"hint bad"}catch(a){n.textContent=`失败：${a.message}`,n.className="hint bad"}}}async function pe(){const t=L(),n=c("#tool-out");if(!t||!n)return;const a=(c("#tool-input")?.value||"").trim();n.textContent="执行中…";try{const o=(await v(`/studio/agents/${t.id}/tools/run`,"POST",{input:a,tools:t.tools})).tools||[];n.innerHTML=o.map(d=>`<span class="chip ${d.ok?"":"bad"}">${i(d.name)} · ${d.status||"-"} · ${d.ms} ms${d.cached?" · 缓存":""}</span>`).join(" "),e.toolRuns=o;const l=o[0];l&&(n.innerHTML+=`<pre class="mono" style="white-space:pre-wrap;margin:6px 0 0">${i(l.body||l.error)}</pre>`)}catch(s){n.textContent=`失败：${s.message}`}}async function kt(){const t=L();if(!t||e.chat.loading)return;const n=(e.chat.draft||"").trim();if(n){e.chat.messages.push({role:"user",content:n}),e.chat.draft="",e.chat.loading=!0,u();try{const a=await v(`/studio/agents/${t.id}/chat`,"POST",{message:n});e.chat.messages.push({role:"assistant",content:a.answer,meta:a})}catch(a){e.chat.messages.push({role:"assistant",content:`请求失败：${a.message}`,error:!0})}e.chat.loading=!1,u()}}async function ue(){const t=W()?.kb;if(t)try{await v("/studio/knowledge","POST",t),await j(),u(),b("知识库已保存")}catch(n){b(n.message,!0)}}const me=[["cs","客服"],["finance","财务"],["procurement","采购"],["manufacturing","制造"],["delivery","交付"]];function he(){const t=e.memoryReview,n=e.kbList.map(s=>s.kb),a=t?.items||[];return`<div class="block">
    <header><h3>部门记忆筛选</h3><span class="hint">Agent 先标重要性和分类，管理员再勾选。只有勾中的才会切片写入指定知识库。</span></header>
    <div class="row">
      <label class="field"><span>部门</span>
        <select id="mem-dept">
          ${me.map(([s,o])=>`<option value="${s}" ${(e.memoryDept||"cs")===s?"selected":""}>${o}</option>`).join("")}
        </select>
      </label>
      <button class="primary small" data-act="memory-review" type="button">请该部门 Agent 初判</button>
    </div>
    <p class="hint">模型只做初判。没调用模型，或没有按条目给出判断时，全部保持未判断。未判断和不重要的默认不勾选。正文开头会带上参考摘录说明。</p>
    ${t?`<p class="hint">${i(t.note||"")}</p>`:""}
    ${a.length?`<div style="overflow:auto"><table class="table"><thead><tr><th>留下</th><th>记忆</th><th>初判</th><th>分类</th><th>写入</th><th>原文</th></tr></thead><tbody>
            ${a.map(s=>{const o=n.some(l=>l.id===s.knowledgeId)?s.knowledgeId:e.kbSel||n[0]?.id||"";return`<tr data-mem-row="${i(s.id)}">
                  <td><input type="checkbox" data-mem-keep ${s.keep?"checked":""} /></td>
                  <td>${i(s.key)}</td>
                  <td><select data-mem-rank>
                    ${["重要","不重要","未判断"].map(l=>`<option ${s.importance===l?"selected":""}>${l}</option>`).join("")}
                  </select></td>
                  <td><input data-mem-cat type="text" maxlength="16" value="${i(s.category||"")}" placeholder="未分类" /></td>
                  <td><select data-mem-kb>
                    ${n.map(l=>`<option value="${i(l.id)}" ${l.id===o?"selected":""}>${i(l.name)}</option>`).join("")}
                  </select></td>
                  <td><div style="max-height:140px;overflow:auto;white-space:pre-wrap">${i(s.content)}</div></td>
                </tr>`}).join("")}
          </tbody></table></div>
          <div class="row" style="margin-top:10px"><button class="primary small" data-act="memory-apply" type="button">按勾选切片写入</button></div>`:""}
  </div>`}async function be(){const t=c("#mem-dept")?.value||e.memoryDept||"cs";e.memoryDept=t;const n=e.kbList.map(a=>({id:a.kb.id,name:a.kb.name}));try{b("正在请该部门 Agent 初判…");const a=await fetch("/api/admin/memory/review",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:t,libraries:n})}),s=await a.json().catch(()=>({}));if(!a.ok)throw new Error(s.message||"初判没有完成");s.items=(s.items||[]).map(o=>({...o,keep:o.importance==="重要"})),e.memoryReview=s,u(),b(s.note||"初判已列出")}catch(a){b(a.message,!0)}}async function ve(){if(!e.memoryReview)return b("先请 Agent 初判",!0);const t=new Map;T("[data-mem-row]").forEach(a=>{if(!a.querySelector("[data-mem-keep]")?.checked)return;const o=a.querySelector("[data-mem-kb]")?.value||"",l=(a.querySelector("[data-mem-cat]")?.value||"").trim(),d=a.querySelector("[data-mem-rank]")?.value||"";t.has(o)||t.set(o,[]),t.get(o).push({id:a.dataset.memRow,category:l,rank:d})});const n=[...t.entries()].map(([a,s])=>({knowledgeId:a,items:s}));if(!n.length)return b("先勾选要留下的记忆",!0);try{b("正在切片写入所选知识库…");const a=await fetch("/api/admin/memory/apply",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:e.memoryReview.dept||e.memoryDept,groups:n,maxChars:Number(c("#k-max")?.value)||600,overlap:Number(c("#k-overlap")?.value)||80})}),s=await a.json().catch(()=>({}));if(!a.ok)throw new Error(s.message||"没有写入");const o=s.written||[];e.kbSel=o[0]?.knowledgeId||e.kbSel,e.memoryReview=null,await j(),u();const l=o.map(d=>`${d.chunks} 片 · ${d.source||"已写入"}`).join("，");b(l?`已切片写入：${l}`:"已写入")}catch(a){b(a.message,!0)}}async function fe(){const t=W()?.kb;if(!t)return;const n=(c("#k-title")?.value||"").trim(),a=(c("#k-text")?.value||"").trim();if(!a)return b("正文不能为空",!0);const s=Number(c("#k-max")?.value)||600,o=Number(c("#k-overlap")?.value)||80;try{b("切片与嵌入中…");const l=await v(`/studio/knowledge/${encodeURIComponent(t.id)}/ingest`,"POST",{title:n||"未命名文档",text:a,maxChars:s,overlap:o,allowFallback:!0});e.kbIngest=`已入库 ${l.result.chunks} 片 / ${l.result.dim} 维 · ${l.result.source} · ${l.result.ms} ms`,await j(),u(),b(`已入库 ${l.result.chunks} 片，共 ${e.kbStats.chunks||0} 片`)}catch(l){b(l.message,!0)}}async function ge(){const t=W()?.kb;if(!t)return;const n=(c("#k-query")?.value||"").trim();if(!n)return b("检索词不能为空",!0);const a=Number(c("#k-topk")?.value)||4;try{const s=await v(`/studio/knowledge/${encodeURIComponent(t.id)}/search`,"POST",{query:n,topK:a,allowFallback:!0});e.kbHits=s.hits||[],u()}catch(s){b(s.message,!0)}}xt();
