const e={doc:null,tab:"overview",sel:{agents:null,workflows:null,sql:null},newAgent:null,schema:[],audit:[],editCol:null,addColFor:null,addTable:!1,newTable:null,consoleSql:null,consoleResult:null,lastRun:null,kbList:[],kbSel:null,kbDocs:[],kbStats:{},kbHits:null,optimize:null,chat:{open:!1,messages:[],loading:!1,draft:"",error:""},kbIngest:null,monitor:null,pluginTab:"skills",skillEdit:null,localSkills:null,monNav:{dept:null,subject:null,open:null},memory:null,memoryAgent:null,memoryReview:null,memoryDept:"cs",parts:[],faults:[],dataLoaded:!1,staffEdit:null,desk:null,deskPane:"account",deskChat:null,deskMonSearch:"",dirty:!1},p=(t,n=document)=>n.querySelector(t),E=(t,n=document)=>Array.from(n.querySelectorAll(t)),Z={task:"任务",approval:"审批",auto:"自动",handoff:"交接",sql:"SQL 写入"},st={prompt:"提示词",tool:"工具",sql:"SQL",http:"HTTP",other:"其他"},tt={ok:"完成",paused:"等待审批",failed:"失败"},et={ok:"green",paused:"amber",failed:"red"},d=t=>String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),ct=[{name:"docx",desc:"Word 文档：读、改、批注、保留格式",url:"https://github.com/anthropics/skills/tree/main/skills/docx"},{name:"ppt",desc:"PPT：建页、套模板、图表与自动排版",url:"https://github.com/anthropics/skills/tree/main/skills/pptx"},{name:"excel",desc:"Excel：公式、格式、数据分析与图表",url:"https://github.com/anthropics/skills/tree/main/skills/xlsx"},{name:"sql",desc:"只读 SQL：查询、EXPLAIN、索引与迁移",url:"https://github.com/23blocks-OS/agentic-sql"}],q=t=>t+Math.random().toString(36).slice(2,7)+Date.now().toString(36).slice(-3),N=t=>t?new Date(t).toLocaleString("zh-CN",{hour12:!1}):"—";function h(t,n=!1){const a=p("#toast");a.textContent=t,a.className="toast show"+(n?" err":""),clearTimeout(h._t),h._t=setTimeout(()=>a.className="toast",2600)}function w(t){h(t.message,!0)}function z(t){return[["agent","部门共用"],["global","全局"],["owner","指定个人"]].map(([n,a])=>`<option value="${n}"${t===n?" selected":""}>${a}</option>`).join("")}function K(t,n,a,l){return`
      <h3>${t}</h3>
      <button class="primary add" data-act="${n}">${a}</button>
      <div class="list">${l.map(o=>`
        <button class="item ${o.active?"active":""}"
                data-select="${o.kind}" data-id="${d(o.id)}">
          <b>${o.title}</b>
          <span>${o.sub}</span>
        </button>`).join("")}</div>`}function $(){e.dirty=!0}function _(){return e.dirty?confirm("当前有未保存的修改，切换会丢失。继续吗？"):!0}async function g(t,n="GET",a){const l=await fetch("/api/v1"+t,{method:n,headers:a?{"Content-Type":"application/json"}:void 0,body:a?JSON.stringify(a):void 0});let o=null;try{o=await l.json()}catch{o={error:"bad_json",message:"服务端返回的不是 JSON"}}if(!l.ok)throw new Error(o.message||o.error||"请求失败 "+l.status);return o}async function ft(){try{const t=await fetch("/api/v1/health").then(n=>n.json());p("#health").innerHTML=`<b>●</b> SQLite · ${d(t.version)} · ${d(t.accel_backend||"").slice(0,18)}…`}catch{p("#health").textContent="内核未连接"}try{const t=await g("/studio");e.doc=t.doc,e.sel.agents=e.doc.agents[0]?.id||null,e.sel.workflows=e.doc.workflows[0]?.id||null,e.sel.sql=e.doc.sqlProjects[0]?.id||null,await I().catch(()=>{}),new URLSearchParams(location.search).get("tab")==="knowledge"&&(e.tab="knowledge"),u(),e.sel.sql&&await H(e.sel.sql),u()}catch(t){console.error(t),p("#panel").innerHTML=`<div class="callout warn">读取工作台失败：${d(t.message)}<pre style="white-space:pre-wrap;font-size:11px">${d(t.stack||"")}</pre></div>`}}function T(){return e.doc.agents.find(t=>t.id===e.sel.agents)||null}function P(){return e.doc.workflows.find(t=>t.id===e.sel.workflows)||null}function A(){return e.doc.sqlProjects.find(t=>t.id===e.sel.sql)||null}function rt(t){const n=new Set((e.doc.agents||[]).map(l=>l.name));if(!n.has(t))return t;let a=2;for(;n.has(`${t} ${a}`);)a+=1;return`${t} ${a}`}function nt(t){return'<option value="">未分配</option>'+e.doc.agents.map(n=>`<option value="${d(n.id)}" ${n.id===t?"selected":""}>${d(n.name)}</option>`).join("")}function $t(t){return'<option value="">选择 SQL 项目</option>'+e.doc.sqlProjects.map(n=>`<option value="${d(n.id)}" ${n.id===t?"selected":""}>${d(n.name)}</option>`).join("")}function u(){switch(E("#tabs .tab").forEach(n=>n.classList.toggle("active",n.dataset.tab===e.tab)),p(".layout").classList.toggle("solo",e.tab==="overview"||e.tab==="runs"||e.tab==="monitor"||e.tab==="data"||e.tab==="matrix"||e.tab==="accounts"||e.tab==="staff"),yt(),e.tab){case"agents":pt();break;case"workflows":xt();break;case"sql":It();break;case"data":_t();break;case"matrix":Ot();break;case"accounts":Dt();break;case"staff":Ht();break;case"knowledge":Qt();break;case"runs":Mt();break;case"monitor":Kt();break;case"memory":Ut();break;default:wt()}R()}function yt(){const t=p("#sidebar");e.tab==="agents"?t.innerHTML=K("部门 Agent","add-agent","+ 新建 Agent",e.doc.agents.map(n=>({kind:"agents",id:n.id,active:n.id===e.sel.agents,title:`<span class="dot ${n.enabled?"":"off"}"></span>${d(n.name)}`,sub:`${d(n.role||"未写职能")} · ${n.rules.length} 规则 · ${n.skills.length} 技能`}))):e.tab==="workflows"?t.innerHTML=K("工作流","add-workflow","+ 新建工作流",e.doc.workflows.map(n=>({kind:"workflows",id:n.id,active:n.id===e.sel.workflows,title:`<span class="dot ${n.enabled?"":"off"}"></span>${d(n.name)}`,sub:`${n.steps.length} 步 · ${d(n.trigger||"无触发条件")}`}))):e.tab==="knowledge"?t.innerHTML=K("向量知识库","add-kb","+ 新建知识库",e.kbList.map(n=>({kind:"knowledge",id:n.kb.id,active:n.kb.id===e.kbSel,title:d(n.kb.name),sub:`${n.stats?.docs||0} 文档 · ${n.stats?.chunks||0} 切片 · ${n.kb.dim} 维`}))):e.tab==="sql"?t.innerHTML=K("SQL 项目","add-sql","+ 新建 SQL 项目",e.doc.sqlProjects.map(n=>({kind:"sql",id:n.id,active:n.id===e.sel.sql,title:d(n.name),sub:`${d(n.dialect||"sqlite")} · ${d(n.purpose||"未写用途")}`}))):t.innerHTML=""}function wt(){const t=e.doc,n=t.agents.reduce((s,i)=>s+i.rules.length,0),a=t.agents.reduce((s,i)=>s+i.skills.length,0),l=t.workflows.reduce((s,i)=>s+i.steps.length,0),o=t.runs.slice(0,5);p("#panel").innerHTML=`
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
      <div class="stat"><b>${t.workflows.length} / ${l}</b><span>工作流 / 步骤</span></div>
      <div class="stat"><b>${t.sqlProjects.length}</b><span>SQL 项目</span></div>
      <div class="stat"><b>${t.runs.length}</b><span>运行记录</span></div>
      <div class="stat"><b>${t.runs.reduce((s,i)=>s+(i.writes||0),0)}</b><span>累计 SQL 写入行</span></div>
      <div class="stat"><b>${t.agents.filter(s=>s.enabled).length}</b><span>启用中的 Agent</span></div>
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
      ${o.length?o.map(s=>`
        <div class="run-card">
          <header>
            <span class="tag ${et[s.status]}">${tt[s.status]||s.status}</span>
            <b>${d(s.workflowName)}</b>
            <time>${N(s.at)}</time>
            <span class="grow"></span>
            <span class="tag">${s.steps.length} 步 · 写入 ${s.writes} 行</span>
          </header>
          <div class="run-steps">${s.steps.map(i=>`<div class="step-line"><span class="st tag ${i.status==="ok"?"green":i.status==="waiting"?"amber":"red"}">${d(i.status)}</span><span>${d(i.name)}</span><span class="grow"></span><span class="muted">${d(i.detail).slice(0,80)}</span></div>`).join("")}</div>
        </div>`).join(""):'<div class="empty">还没有运行记录。点右上角「运行自检工作流」。</div>'}
    </div>
  `}async function lt(){const t=await g("/studio/skills/local");e.localSkills=t.data||[],u()}function pt(){const t=T();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个 Agent。</div>';return}const n=t.workbench||vt(t.id),a=(n.previewTypes||[]).slice(0,8),l=a.map((s,i)=>`报价单-${i+1}.${s}`);p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${d(t.name)}</h1>
        <div class="sub">${d(t.role||"未写职能")} · ${d(t.model)} · 温度 ${t.temperature}</div>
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
      <label class="field"><span>名称</span><input id="a-name" type="text" value="${d(t.name)}" /></label>
      <label class="field"><span>职能 / 角色（分配职能）</span><input id="a-role" type="text" value="${d(t.role)}" /></label>
      <label class="field"><span>模型</span><input id="a-model" type="text" value="${d(t.model)}" /></label>
      <label class="field"><span>温度（0–2）</span><input id="a-temp" type="number" step="0.1" min="0" max="2" value="${t.temperature}" /></label>
    </div>

          <label class="field" style="display:block;margin-top:14px"><span>系统提示词</span>
        <textarea id="a-prompt" rows="7">${d(t.systemPrompt)}</textarea>
      </label>
    </div>

    <div class="block">
      <header>
        <h3>文件工作台</h3>
        <span class="hint">${d(n.template)} · ${d(n.layout)} · ${d(n.filePlugin)} 文件插件</span>
        <span class="grow"></span>
        <button class="small ghost" data-act="workbench-redesign">重新生成</button>
      </header>
      <div class="wb-chips">
        ${(n.modules||[]).map(s=>`<span class="tag">${d((bt.find(i=>i[0]===s)||[s,s])[1])}</span>`).join("")}
        <span class="tag blue">${(n.previewTypes||[]).length} 种文件预览</span>
      </div>
      <div class="wb-shell ${d(n.layout)}">
        ${(n.modules||[]).includes("files")?`<aside class="wb-files"><b>文件</b>${l.map((s,i)=>`<div class="${i===0?"on":""}">${d(s)}</div>`).join("")}</aside>`:""}
        <main class="wb-editor">
          <div class="wb-file-title">${d(l[0]||"工作台")}</div>
          <div class="wb-preview">
            <span class="tag green">预览插件 · ${d(n.filePlugin)}</span>
            <b>${d(a[0]||"txt")}</b>
            <p>${(n.modules||[]).includes("editor")?"编辑器与文件预览已按工作台配置装载。":"该工作台未启用编辑器，仅保留文件与对话。"}</p>
          </div>
        </main>
        ${(n.modules||[]).includes("chat")?'<aside class="wb-chat"><b>Agent</b><div>这个文件按公司模板检查了吗？</div><div class="me">已检查：字段齐全，可以接手。</div></aside>':""}
      </div>
      <div class="wb-foot">
        <span>文件预览：${(n.previewTypes||[]).map(s=>`<span class="chip">${d(s)}</span>`).join("")||"未配置"}</span>
        <span class="muted small">要新格式？新建 Agent 时在向导里勾选或填写扩展名。</span>
      </div>
    </div>

    <div class="block">
      <header>
        <h3>供应商接入</h3>
        <span class="hint">本地 Ollama 或 OpenAI 兼容 API；密钥留空时读 STUDIO_API_KEY / DEEPSEEK_API_KEY / OPENAI_API_KEY</span>
        <span class="grow"></span>
        <span id="prov-result" class="hint"></span>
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
        <label class="field"><span>Base URL</span><input id="p-base" type="text" value="${d(t.provider.baseUrl)}" placeholder="http://127.0.0.1:11434 或 https://api.deepseek.com/v1" /></label>
        <label class="field"><span>模型名</span>
          <input id="p-model" type="text" value="${d(t.provider.model)}" list="model-suggest" placeholder="gemma4:kb / deepseek-chat / gpt-4o-mini" />
          <datalist id="model-suggest">
            <option value="gemma4:kb"></option>
            <option value="qwen2.5:7b"></option>
            <option value="deepseek-chat"></option>
            <option value="gpt-4o-mini"></option>
          </datalist>
        </label>
        <label class="field"><span>API Key（本地模型可留空）</span><input id="p-key" type="password" value="${d(t.provider.apiKey)}" autocomplete="off" placeholder="sk-…（留空读环境变量）" /></label>
        <label class="field"><span>温度</span><input id="p-temp" type="number" step="0.1" min="0" max="2" value="${t.provider.temperature}" /></label>
        <label class="field"><span>max tokens</span><input id="p-max" type="number" min="64" max="8192" value="${t.provider.maxTokens}" /></label>
        <label class="field"><span>超时（毫秒）</span><input id="p-timeout" type="number" min="2000" max="120000" value="${t.provider.timeoutMs}" /></label>
      </div>
      <div class="hint" style="margin-top:8px">
        这里只配置「对话模型」。向量模型（切片/检索用）在「知识库 → 向量模型」里单独配置，两者互不影响。
      </div>
    </div>

    <div class="block">
      <header><h3>插件</h3><span class="hint">技能 / 工具 / 规则统一归类，点标签切换</span>
        <span class="grow"></span>
        <span class="hint">${e.pluginTab==="tools"?t.tools.length+" 个工具":e.pluginTab==="rules"?"整段规则":t.skills.length+" 个技能"}</span>
      </header>
      <div class="plugin-tabs">
        <button class="ptab ${e.pluginTab==="skills"?"on":""}" data-act="plugin-tab" data-tab="skills">技能（skill）<b>${t.skills.length}</b></button>
        <button class="ptab ${e.pluginTab==="tools"?"on":""}" data-act="plugin-tab" data-tab="tools">工具（tool）<b>${t.tools.length}</b></button>
        <button class="ptab ${e.pluginTab==="rules"?"on":""}" data-act="plugin-tab" data-tab="rules">规则（rule）<b>${(t.rules||[]).some(s=>String(s.content||"").trim())?1:0}</b></button>
      </div>
      ${e.pluginTab==="tools"?`<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <input id="tool-input" type="text" style="max-width:220px" placeholder="测试输入（订单号/关键词）" />
        <button class="small" data-act="test-tools">测试全部</button>
        <button class="small" data-act="add-tool">+ 工具</button>
      </div>
      <div id="tool-out" class="hint" style="margin-bottom:8px"></div>
      <div id="tools">
        ${t.tools.length?t.tools.map((s,i)=>`
          <div class="card" data-i="${i}">
            <div class="row wrap">
              <input class="t-id" type="text" style="width:150px" value="${d(s.id)}" placeholder="标识，如 orders.lookup" />
              <input class="t-name" type="text" style="width:140px" value="${d(s.name)}" placeholder="名称" />
              <select class="t-kind" style="width:110px">
                <option value="builtin" ${s.kind==="builtin"?"selected":""}>内置</option>
                <option value="http" ${s.kind==="http"?"selected":""}>HTTP</option>
              </select>
              <label class="row"><input class="t-enabled" type="checkbox" ${s.enabled?"checked":""} /> 启用</label>
              <button class="ghost danger small" data-act="del-tool" data-i="${i}">删除</button>
            </div>
            <div class="grid3" style="margin-top:8px">
              <label class="field"><span>方法（仅 HTTP）</span>
                <select class="t-method" ${s.kind==="builtin"?"disabled":""}>
                  ${["GET","POST","PUT","DELETE"].map(c=>`<option value="${c}" ${s.method===c?"selected":""}>${c}</option>`).join("")}
                </select>
              </label>
              <label class="field"><span>URL / 内置标识</span><input class="t-url" type="text" ${s.kind==="builtin"?"readonly":""} value="${d(s.url)}" placeholder="内置：orders.lookup / catalog.search / clock；HTTP：https://..." /></label>
              <label class="field"><span>超时 ms / 缓存 ms</span>
                <div class="row"><input class="t-timeout" type="number" min="200" max="10000" value="${s.timeoutMs}" /><input class="t-ttl" type="number" min="0" max="600000" value="${s.cacheTtlMs}" /></div>
              </label>
            </div>
          </div>`).join(""):'<div class="empty">还没有工具。内置工具：orders.lookup / catalog.search / clock。</div>'}
      </div></div>`:e.pluginTab==="rules"?`<div class="plugin-pane">
                 <div class="hint" style="margin-bottom:8px">整段写，一行一条也行；保存时作为一段硬约束，不再拆成小卡片</div>
                 <textarea id="a-rules" rows="12" placeholder="一行一条，例如：
报价必须带清灰工时
毛利低于 18% 必须走审批
不承诺库存外的交期">${d((t.rules||[]).map(s=>s.content).filter(Boolean).join(`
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
        ${e.localSkills===null?'<p class="muted small" style="margin:8px 0 0">还没读取本地技能。放好文件后点「刷新本地技能」。</p>':e.localSkills.length?e.localSkills.map(s=>{const i=(s.assignedAgents||[]).includes(t.id);return`<div class="local-skill-row">
                    <div class="plugin-main"><div class="plugin-name">${d(s.title||s.name)}
                      <span class="tag">${d(s.path)}</span>
                      ${i?'<span class="tag green">已分配</span>':""}
                    </div>
                    <div class="plugin-desc">${d(s.desc||"没有说明")}${(s.assignedAgents||[]).length?` · 已被 ${s.assignedAgents.length} 个 Agent 使用`:""}</div></div>
                    <button class="small ${i?"ghost":"primary"}" data-act="assign-local-skill" data-path="${d(s.path)}" data-name="${d(s.title||s.name)}" ${i?"disabled":""}>${i?"已分配":"分配给当前 Agent"}</button>
                  </div>`}).join(""):'<p class="muted small" style="margin:8px 0 0">文件夹还是空的。新建 kernel/var/skills/名称/SKILL.md 后刷新。</p>'}
      </div>
      ${e.skillGallery?`<div class="card" style="margin-bottom:10px">
              <div class="sub" style="margin-bottom:8px">GitHub 技能库（anthropics/skills）</div>
              <div class="skill-gallery">
                ${ct.map((s,i)=>`<div class="skill-card">
                    <div class="skill-card-head"><b>${d(s.name)}</b><span class="grow"></span>
                      <button class="small primary" data-act="add-catalog-skill" data-i="${i}">添加</button>
                    </div>
                    <div class="skill-card-desc">${d(s.desc)}</div>
                    <a class="skill-card-src" href="${d(s.url)}" target="_blank" rel="noopener" title="${d(s.url)}">GitHub ↗</a>
                  </div>`).join("")}
              </div>
              <div class="row wrap" style="margin-top:10px;gap:8px">
                <input id="skill-repo-url" type="text" style="flex:1;min-width:280px" placeholder="或粘贴 GitHub 仓库地址：https://github.com/owner/repo" />
                <button class="small" data-act="add-repo-skill">从链接添加</button>
              </div>
            </div>`:""}
      <div id="skills" class="plugin-list">
        ${t.skills.length?t.skills.map((s,i)=>`
          <div class="plugin-row" data-i="${i}">
            <div class="plugin-ico">✦</div>
            <div class="plugin-main" data-act="toggle-skill-edit" data-i="${i}">
              <div class="plugin-name">${d(s.name||"未命名技能")}
                <span class="tag">${st[s.kind]||s.kind}</span>
                <span class="tag ${s.enabled?"green":"red"}">${s.enabled?"启用":"停用"}</span>
              </div>
              <div class="plugin-desc">${d(String(s.config||"").split(`
`)[0].slice(0,160))||"没写说明"}</div>
            </div>
            <button class="small" data-act="toggle-skill-edit" data-i="${i}">${e.skillEdit===i?"收起":"编辑"}</button>
            <button class="ghost danger small" data-act="del-skill" data-i="${i}">删除</button>
          </div>
          ${e.skillEdit===i?`<div class="card skill-editor" data-i="${i}" style="margin:0 0 10px">
                  <div class="row wrap">
                    <input class="s-name" type="text" style="flex:1 1 180px" value="${d(s.name)}" placeholder="技能名，例如：选型速查" />
                    <select class="s-kind" style="width:120px">${Object.entries(st).map(([c,r])=>`<option value="${c}" ${s.kind===c?"selected":""}>${r}</option>`).join("")}</select>
                    <label class="row"><input class="s-enabled" type="checkbox" ${s.enabled?"checked":""} /> 启用</label>
                    <button class="small" data-act="opt-skill" data-i="${i}">生成 / 优化</button>
                  </div>
                  <textarea class="s-config" rows="4" style="margin-top:8px" placeholder="本地技能写 file:sql/SKILL.md；纯提示词直接写怎么用：输入 → 输出">${d(s.config)}</textarea>
                </div>`:""}`).join(""):'<div class="empty">还没有技能。可从 GitHub 技能库添加，或点「+ 技能」手写。</div>'}
      </div>
      </div>`}
    </div>

    <div class="block">
      <header><h3>上下文</h3><span class="hint">额外口径 + 绑定知识库；试运行时按 topK 检索片段注入</span></header>
      <label class="field"><span>额外上下文</span>
        <textarea id="a-context" rows="3" placeholder="术语表、业务口径、联系人……">${d(t.context.instructions)}</textarea>
      </label>
      <div class="grid2" style="margin-top:10px">
        <label class="field"><span>检索 topK</span><input id="c-topk" type="number" min="1" max="20" value="${t.context.topK}" /></label>
        <label class="field"><span>注入上限（字符）</span><input id="c-max" type="number" min="200" max="20000" value="${t.context.maxChars}" /></label>
      </div>
      <div style="margin-top:10px">
        <span class="hint">绑定知识库</span>
        <div class="row wrap" style="margin-top:6px">
          ${e.kbList.length?e.kbList.map(s=>`<label class="row" style="margin-right:14px"><input type="checkbox" class="kb-bind" value="${d(s.kb.id)}" ${t.context.knowledgeIds.includes(s.kb.id)?"checked":""} /> ${d(s.kb.name)}</label>`).join(""):'<span class="muted">还没有知识库，去「知识库」页新建。</span>'}
        </div>
      </div>
    </div>

        <div class="block">
      <header><h3>试运行</h3><span class="hint">带上提示词、规则、技能、检索上下文、工具结果，再调供应商</span>
        <span class="grow"></span>
        <button class="primary small" data-act="open-chat">打开对话</button>
      </header>
    </div>
  `;const o=(s,i,c="input")=>{const r=p(s);r&&r.addEventListener(c,()=>{i(r),$()})};o("#a-name",s=>t.name=s.value),o("#a-role",s=>t.role=s.value),o("#a-model",s=>t.model=s.value),o("#a-temp",s=>t.temperature=Number(s.value)||0),o("#a-prompt",s=>t.systemPrompt=s.value),o("#a-enabled",s=>t.enabled=s.checked,"change"),o("#a-rules",s=>{const i=s.value;if(!i.trim()){t.rules=[];return}const c=t.rules[0]||{id:"r_main",title:"规则",enabled:!0,tags:[]};t.rules=[{...c,title:c.title||"规则",enabled:!0,content:i}]}),E("#skills .skill-editor").forEach(s=>{const i=Number(s.dataset.i),c=t.skills[i];c&&(s.querySelector(".s-name").addEventListener("input",r=>{c.name=r.target.value,$()}),s.querySelector(".s-kind").addEventListener("change",r=>{c.kind=r.target.value,$()}),s.querySelector(".s-config").addEventListener("input",r=>{c.config=r.target.value,$()}),s.querySelector(".s-enabled").addEventListener("change",r=>{c.enabled=r.target.checked,$()}))}),o("#p-vendor",s=>{t.provider.vendor=s.value;const c={ollama:{base:"http://127.0.0.1:11434",model:"gemma4:kb"},deepseek:{base:"https://api.deepseek.com/v1",model:"deepseek-chat"},openai:{base:"https://api.openai.com/v1",model:"gpt-4o-mini"}}[s.value];c&&(t.provider.baseUrl=c.base,t.provider.model=c.model,p("#p-base").value=c.base,p("#p-model").value=c.model),$()},"change"),o("#p-base",s=>t.provider.baseUrl=s.value),o("#p-model",s=>t.provider.model=s.value),o("#p-key",s=>t.provider.apiKey=s.value),o("#p-temp",s=>t.provider.temperature=Number(s.value)||0),o("#p-max",s=>t.provider.maxTokens=Number(s.value)||512),o("#p-timeout",s=>t.provider.timeoutMs=Number(s.value)||2e4),o("#a-context",s=>t.context.instructions=s.value),o("#c-topk",s=>t.context.topK=Number(s.value)||4),o("#c-max",s=>t.context.maxChars=Number(s.value)||2400),E(".kb-bind").forEach(s=>s.addEventListener("change",()=>{t.context.knowledgeIds=E(".kb-bind").filter(i=>i.checked).map(i=>i.value),$()})),E("#tools .card").forEach((s,i)=>{const c=t.tools[i];if(!c)return;const r=(b,m,L="input")=>{const S=s.querySelector(b);S&&S.addEventListener(L,()=>{m(S),$()})};r(".t-id",b=>c.id=b.value),r(".t-name",b=>c.name=b.value),r(".t-kind",b=>c.kind=b.value,"change"),r(".t-method",b=>c.method=b.value,"change"),r(".t-url",b=>c.url=b.value),r(".t-timeout",b=>c.timeoutMs=Number(b.value)||1500),r(".t-ttl",b=>c.cacheTtlMs=Number(b.value)||0),r(".t-enabled",b=>c.enabled=b.checked,"change")})}function kt(t){return Object.entries(Z).map(([n,a])=>`<option value="${n}" ${t===n?"selected":""}>${a}</option>`).join("")}function B(t){const n=(e.doc.agents||[]).find(a=>a.id===t);return n?n.name:t||"未设置"}function dt(t,n){const a=t.steps[n+1];return a?a.agentId:t.steps[n]?.agentId||""}function xt(){const t=P();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个工作流。</div>';return}p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${d(t.name)}</h1>
        <div class="sub">${t.steps.length} 步 · ${d(t.trigger||"无触发条件")}</div>
      </div>
      <div class="actions">
        <button class="ghost danger" data-act="del-workflow">删除</button>
        <button data-act="run-workflow">运行</button>
        <button class="primary" data-act="save-workflow">保存工作流</button>
      </div>
    </div>

    <div class="workflow-meta">
      <label class="field"><span>名称</span><input id="w-name" type="text" value="${d(t.name)}" /></label>
      <label class="field"><span>触发条件</span><input id="w-trigger" type="text" value="${d(t.trigger)}" placeholder="例如：门户新询价 / 手动运行" /></label>
      <label class="field"><span>说明</span><input id="w-desc" type="text" value="${d(t.description)}" /></label>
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
        ${t.steps.map((a,l)=>`
        <div class="card step" data-i="${l}">
          <div class="step-head">
            <span class="idx">${l+1}</span>
            <input class="s-name" type="text" value="${d(a.name)}" placeholder="步骤名" />
            <select class="s-kind">${kt(a.kind)}</select>
            <select class="s-agent">${nt(a.agentId)}</select>
            <label class="row"><input class="s-approval" type="checkbox" ${a.approval?"checked":""} /> 需审批</label>
            <span class="grow"></span>
            <button class="ghost small" data-act="step-up" data-i="${l}" ${l===0?"disabled":""}>↑</button>
            <button class="ghost small" data-act="step-down" data-i="${l}" ${l===t.steps.length-1?"disabled":""}>↓</button>
            <button class="ghost danger small" data-act="del-step" data-i="${l}">删除</button>
          </div>
          <textarea class="s-instructions" rows="2" style="margin-top:8px" placeholder="工作内容：这一步具体做什么、边界在哪">${d(a.instructions)}</textarea>
          <div class="grid3" style="margin-top:8px">
            <label class="field"><span>输入</span><input class="s-inputs" type="text" value="${d(a.inputs)}" /></label>
            <label class="field"><span>输出</span><input class="s-outputs" type="text" value="${d(a.outputs)}" /></label>
            <label class="field"><span>SLA</span><input class="s-sla" type="text" value="${d(a.sla)}" /></label>
          </div>
          <div class="sqlbox ${a.kind==="sql"?"":"hidden"}">
            <div class="row wrap" style="margin-bottom:8px">
              <span class="tag blue">Agent 写入</span>
              <select class="s-project" style="width:220px">${$t(a.sqlProjectId)}</select>
              <span class="muted" style="font-size:12px">支持占位符 {{run_id}} {{at}} {{order_id}} {{customer}} {{amount}}</span>
            </div>
            <textarea class="s-sql code" rows="4" placeholder="INSERT INTO ...">${d(a.sql)}</textarea>
          </div>
          <details class="handoff-box">
            <summary>
              <b>交接</b>
              <span class="tag">→ ${d(B(a.handoffTo||dt(t,l)))}</span>
              <span class="muted small">${(a.handoffRequired||"").split(`
`).filter(Boolean).length} 项必交 · ${(a.handoffAccept||"").split(`
`).filter(Boolean).length} 条接收标准</span>
            </summary>
            <div class="handoff-grid">
              <label class="field"><span>交接给</span>
                <select class="s-handoff-to">${nt(a.handoffTo||dt(t,l))}</select>
              </label>
              <label class="field"><span>交接说明</span>
                <input class="s-handoff-note" type="text" value="${d(a.handoffNote)}" placeholder="为什么交、交完下一步做什么" />
              </label>
              <label class="field"><span>A 必须提交（每行：key|中文名）</span>
                <textarea class="s-handoff-required" rows="4" placeholder="customer|客户
model|机型
displacement|排量">${d(a.handoffRequired)}</textarea>
              </label>
              <label class="field"><span>B 接收标准（每行：key / key>0 / key=值 / key~包含）</span>
                <textarea class="s-handoff-accept" rows="4" placeholder="customer
model
displacement>0">${d(a.handoffAccept)}</textarea>
              </label>
            </div>
            <div class="handoff-test">
              <div class="row wrap" style="margin-bottom:6px">
                <span class="small muted">交接自检：按 A 的必交内容填，B 按标准自动检查。</span>
                <span class="grow"></span>
                <button class="small primary" data-act="test-handoff" data-i="${l}">提交给接收方检查</button>
              </div>
              <div class="ho-fields">${Lt(a.handoffRequired)}</div>
              <div class="row wrap" style="margin-top:8px">
                <input class="s-ho-order" type="text" placeholder="可选：填账单ID，从任意订单带入客户/金额" />
                <button class="small" data-act="fill-handoff" data-i="${l}" type="button">从订单带入</button>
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
      <div id="run-result">${qt(e.lastRun)}</div>
    </div>

    <div class="block">
      <header><h3>交接记录</h3><span class="hint">A 提交 → B 检查；退回的记录带具体问题</span></header>
      <div id="handoff-log"><p class="muted small">读取中…</p></div>
    </div>
  `;const n=(a,l,o="input")=>{const s=p(a);s&&s.addEventListener(o,()=>{l(s),$()})};n("#w-name",a=>t.name=a.value),n("#w-trigger",a=>t.trigger=a.value),n("#w-desc",a=>t.description=a.value),n("#w-enabled",a=>t.enabled=a.checked,"change"),E("#steps .step").forEach((a,l)=>{const o=t.steps[l];a.querySelector(".s-name").addEventListener("input",m=>{o.name=m.target.value,$()}),a.querySelector(".s-kind").addEventListener("change",m=>{o.kind=m.target.value,$(),a.querySelector(".sqlbox").classList.toggle("hidden",o.kind!=="sql")}),a.querySelector(".s-agent").addEventListener("change",m=>{o.agentId=m.target.value,$()}),a.querySelector(".s-approval").addEventListener("change",m=>{o.approval=m.target.checked,$()}),a.querySelector(".s-instructions").addEventListener("input",m=>{o.instructions=m.target.value,$()}),["inputs","outputs","sla"].forEach(m=>{a.querySelector(".s-"+m).addEventListener("input",S=>{o[m]=S.target.value,$()})});const s=a.querySelector(".s-project");s&&s.addEventListener("change",m=>{o.sqlProjectId=m.target.value,$()});const i=a.querySelector(".s-sql");i&&i.addEventListener("input",m=>{o.sql=m.target.value,$()});const c=a.querySelector(".s-handoff-to");c&&c.addEventListener("change",m=>{o.handoffTo=m.target.value,$()}),["handoffNote","handoffRequired","handoffAccept"].forEach(m=>{const L=a.querySelector(".s-"+m.replace(/[A-Z]/g,S=>"-"+S.toLowerCase()));L&&L.addEventListener("input",S=>{o[m]=S.target.value,$()})});const r=a.querySelector('[data-act="test-handoff"]');r&&r.addEventListener("click",()=>Tt(t,l,a));const b=a.querySelector('[data-act="fill-handoff"]');b&&b.addEventListener("click",()=>St(a))}),Et(t.id),e.lastRun&&setTimeout(()=>{document.querySelector("#run-result")?.scrollIntoView({behavior:"smooth",block:"center"})},80)}function Lt(t){const n=String(t||"").split(`
`).map(a=>a.trim()).filter(a=>a&&!a.startsWith("#"));return n.length?n.map(a=>{const[l,...o]=a.split("|"),s=(o.join("|")||l).trim();return`<label class="field"><span>${d(s)}</span><input class="ho-input" data-key="${d(l.trim())}" placeholder="请输入${d(s)}" /></label>`}).join(""):'<p class="muted small">这一步没有必交字段，可直接提交补充说明。</p>'}async function St(t,n){const a=t.querySelector(".s-ho-order"),l=t.querySelector(".ho-result"),o=(a?.value||"").trim();if(!o){l&&(l.innerHTML='<div class="ho-verdict bad"><b>先填账单ID</b><span>例如 b20261126102000。</span></div>');return}try{const i=((await g("/me/orders")).data||[]).find(r=>[r.billId,r.id,r.orderId].filter(Boolean).includes(o));if(!i)throw new Error(`没有找到账单 ${o}`);const c={billId:i.billId||i.id,orderId:i.id,customer:i.customer,amount:i.amount,qty:i.qty,model:i.productName||i.product,dueAt:i.dueAt?String(i.dueAt).slice(0,10):""};t.querySelectorAll(".ho-input").forEach(r=>{const b=c[r.dataset.key];b!=null&&String(b).trim()!==""&&(r.value=b)})}catch(s){l&&(l.innerHTML=`<div class="ho-verdict bad"><b>带入失败</b><span>${d(s.message)}</span></div>`)}}async function Tt(t,n,a){const l=t.steps[n],o=a.querySelector(".ho-result"),s={};a.querySelectorAll(".ho-input").forEach(c=>{const r=c.dataset.key,b=(c.value||"").trim();r&&b&&(s[r]=b)}),(a.querySelector(".s-handoff-payload")?.value||"").split(`
`).forEach(c=>{const r=c.trim();if(!r||!r.includes("="))return;const b=r.slice(0,r.indexOf("=")).trim(),m=r.slice(r.indexOf("=")+1).trim();b&&m&&(s[b]=m)}),o&&(o.innerHTML='<span class="muted small">接收方检查中…</span>');try{const c=await g(`/studio/workflows/${encodeURIComponent(t.id)}/handoff`,"POST",{stepId:l.id,payload:s,note:a.querySelector(".s-handoff-note")?.value||""});if(!o)return;const r=!!c.accepted,b=(c.checks||[]).map(L=>`<li class="${L.ok?"ok":"bad"}">${L.ok?"✓":"✕"} ${d(L.rule)}：${d(L.detail)}</li>`).join(""),m=(c.issues||[]).map(L=>`<li>${d(L)}</li>`).join("");o.innerHTML=`
      <div class="ho-verdict ${r?"ok":"bad"}">
        <b>${r?`${d(c.toName)} 已接手`:`已退回 ${d(c.fromName)}`}</b>
        <span>${d(c.note)}</span>
      </div>
      ${m?`<ul class="ho-issues">${m}</ul>`:""}
      <ul class="ho-checks">${b}</ul>`}catch(c){o&&(o.innerHTML=`<div class="ho-verdict bad"><b>提交失败</b><span>${d(c.message)}</span></div>`)}}async function Et(t){const n=document.querySelector("#handoff-log");if(n)try{const l=((await g("/studio/handoffs")).data||[]).filter(o=>o.workflowId===t).slice(0,8);if(!l.length){n.innerHTML='<p class="muted small">还没有交接记录。展开步骤里的「交接」，提交一次自检。</p>';return}n.innerHTML=l.map(o=>{const s=o.status==="accepted",i=new Date(Number(o.at)).toLocaleString("zh-CN"),c=(o.issues||[]).map(r=>`<li>${d(r)}</li>`).join("");return`<div class="ho-log ${s?"ok":"bad"}">
          <div class="row wrap"><b>${d(o.stepName)}</b>
            <span class="tag ${s?"green":"red"}">${s?"已接手":"已退回"}</span>
            <span class="muted small">${d(B(o.fromAgent))} → ${d(B(o.toAgent))} · ${d(i)}</span>
          </div>
          ${c?`<ul>${c}</ul>`:'<p class="small">接收方检查通过，无退回问题。</p>'}
        </div>`}).join("")}catch(a){n.innerHTML=`<p class="muted small">交接记录读取失败：${d(a.message)}</p>`}}function qt(t){return t?`
    <div class="card run-result">
      <header class="row wrap" style="margin-bottom:6px">
        <span class="tag ${et[t.status]||""}">${tt[t.status]||t.status}</span>
        <b>${d(t.workflowName)}</b>
        <span class="muted">${N(t.at)} · 写入 ${t.writes} 行</span>
      </header>
      ${t.steps.map(a=>`
        <div class="step-line">
          <span class="st tag ${a.status==="ok"?"green":a.status==="waiting"?"amber":"red"}">${d(a.status)}</span>
          <b>${d(a.name)}</b>
          <span class="tag">${Z[a.kind]||a.kind}</span>
          <span class="grow"></span>
          <span class="muted">${d(a.detail).slice(0,120)}</span>
        </div>`).join("")}
    </div>`:""}async function H(t){if(!t)return;const[n,a]=await Promise.all([g(`/studio/sql/${t}/schema`).catch(()=>({tables:[]})),g(`/studio/sql/${t}/audit`).catch(()=>({entries:[]}))]);e.schema=n.tables||[],e.audit=a.entries||[]}function it(t,n){let a=t.tables.find(l=>l.name===n);return a||(a={name:n,purpose:"",columns:[]},t.tables.push(a)),a}function At(t,n){let a=t.columns.find(l=>l.name===n);return a||(a={name:n,purpose:""},t.columns.push(a)),a}function It(){const t=A();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个 SQL 项目。</div>';return}p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${d(t.name)}</h1>
        <div class="sub">${d(t.dialect||"sqlite")} · ${e.schema.length} 张表 · ${d(t.purpose||"未写用途")}</div>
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
      <label class="field"><span>名称</span><input id="q-name" type="text" value="${d(t.name)}" /></label>
      <label class="field"><span>用途（一句话）</span><input id="q-purpose" type="text" value="${d(t.purpose)}" /></label>
    </div>

    <div class="notes-grid" style="margin-top:14px">
      <label class="field"><span>使用说明：这个库的作用 / 怎么用 / 怎么写</span>
        <textarea id="q-notes" rows="14" placeholder="## 作用&#10;这个库存什么、谁在用。&#10;&#10;## 怎么用&#10;Agent 在什么场景查它、查之前要确认什么。&#10;&#10;## 怎么写&#10;新增/修改的字段规则、必填项、编号规则。&#10;&#10;## 注意&#10;权限、时间/金额单位、不要动的字段。">${d(t.notes)}</textarea>
      </label>
      <label class="field"><span>DDL（只放 CREATE TABLE IF NOT EXISTS；保存即应用）</span>
        <textarea id="q-ddl" class="code" rows="14">${d(t.ddl)}</textarea>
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
          <label class="field"><span>类型</span><select id="nt-type">${Q("TEXT")}</select></label>
        </div>
        <label class="field"><span>表用途（这张表回答什么问题）</span><input id="nt-purpose" type="text" placeholder="例如：每个 Agent 的评分与理由" /></label>
        <div class="row">
          <label class="row"><input id="nt-id" type="checkbox" checked /> 自动加 id 主键</label>
          <span class="grow"></span>
          <button class="ghost" data-act="cancel-new-table">取消</button>
          <button class="primary" data-act="save-new-table">创建表</button>
        </div>
      </div>
      <div id="schema" class="tables">${F(t)}</div>
    </div>

    <div class="block sql-console">
      <header><h3>SQL 控制台</h3><span class="hint">单条语句；SELECT 最多返回 500 行；ATTACH/PRAGMA 被禁止</span>
        <span class="grow"></span>
        <button class="primary small" data-act="exec-sql">执行 ⌘/Ctrl+Enter</button>
      </header>
      <textarea id="q-sql" class="code" rows="5" placeholder="SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;">${d(e.consoleSql||"SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;")}</textarea>
      <div id="out" class="console-out">${ut()}</div>
    </div>

    <div class="block">
      <header><h3>执行审计</h3><span class="hint">每次执行（成功/失败）都留痕</span></header>
      <div id="audit">${mt()}</div>
    </div>
  `;const n=(l,o)=>{const s=p(l);s&&s.addEventListener("input",()=>{o(s),$()})};n("#q-name",l=>t.name=l.value),n("#q-purpose",l=>t.purpose=l.value),n("#q-notes",l=>t.notes=l.value),n("#q-ddl",l=>t.ddl=l.value),E("#schema .table-card[data-table] .t-purpose").forEach(l=>{const o=l.closest(".table-card"),s=it(t,o.dataset.table);l.addEventListener("input",()=>{s.purpose=l.value,$()})}),E("#schema tr[data-col] .c-purpose").forEach(l=>{const o=l.closest(".table-card");o?.dataset.table&&l.addEventListener("input",()=>{const s=it(t,o.dataset.table);At(s,l.closest("tr").dataset.col).purpose=l.value,$()})});const a=p("#q-sql");a.addEventListener("input",()=>{e.consoleSql=a.value}),a.addEventListener("keydown",l=>{(l.metaKey||l.ctrlKey)&&l.key==="Enter"&&(l.preventDefault(),ht())})}const jt=["INTEGER","TEXT","REAL","BLOB","NUMERIC","BOOLEAN","DATE","DATETIME","TIMESTAMP","JSON"];function Q(t){const n=[...jt],a=String(t||"TEXT").toUpperCase();return n.includes(a)||n.push(a),n.map(l=>`<option value="${l}" ${l===a?"selected":""}>${l}</option>`).join("")}function Nt(t,n,a){const l=e.editCol&&e.editCol.table===t.name&&e.editCol.name===n.name,o=a?.columns?.find(s=>s.name===n.name)?.purpose||n.purpose||"";return l?`<tr class="editing" data-col="${d(n.name)}">
      <td><input class="edit-name" value="${d(n.name)}" /></td>
      <td><select class="edit-type">${Q(n.kind)}</select></td>
      <td><label class="row"><input type="checkbox" class="edit-nn" ${n.notNull?"checked":""} /> 非空</label></td>
      <td><input class="edit-purpose" value="${d(o)}" placeholder="字段用途" /></td>
      <td class="ops">
        <button class="small primary" data-act="col-save" data-table="${d(t.name)}" data-col="${d(n.name)}">保存</button>
        <button class="small danger" data-act="col-drop" data-table="${d(t.name)}" data-col="${d(n.name)}">删除列</button>
        <button class="small ghost" data-act="col-cancel">取消</button>
      </td></tr>`:`<tr data-col="${d(n.name)}">
    <td class="col-name"><button class="link" data-act="col-open" data-table="${d(t.name)}" data-col="${d(n.name)}" title="点击修改名称或类型">${d(n.name)}</button></td>
    <td><span class="type-pill">${d(n.kind||"—")}</span></td>
    <td>${n.pk?"PK ":""}${n.notNull?"NOT NULL":""}</td>
    <td><input class="c-purpose" type="text" value="${d(o)}" placeholder="写清楚这个字段存什么" /></td>
    <td></td></tr>`}function Ct(t){return`<tr class="add-col-row">
    <td><input class="new-name" placeholder="新字段名" /></td>
    <td><select class="new-type">${Q("TEXT")}</select></td>
    <td><label class="row"><input type="checkbox" class="new-nn" /> 非空</label></td>
    <td><input class="new-purpose" placeholder="用途说明" /></td>
    <td class="ops">
      <button class="small primary" data-act="col-add-save" data-table="${d(t)}">添加</button>
      <button class="small ghost" data-act="col-add-cancel">取消</button>
    </td></tr>`}function Pt(){const t=e.newTable;return`<div class="table-card add-table">
    <header><b>新建表</b><span class="hint-inline">主键只能一个；INTEGER 主键会自增</span>
      <span class="grow"></span><button class="ghost small" data-act="table-add-cancel">关闭</button></header>
    <div class="grid2" style="margin-top:8px">
      <label class="field"><span>表名</span><input class="nt-name" value="${d(t.name)}" placeholder="例如 agent_logs" /></label>
      <label class="field"><span>用途</span><input class="nt-purpose" value="${d(t.purpose)}" placeholder="这张表回答什么问题" /></label>
    </div>
    <table style="margin-top:10px">
      <thead><tr><th>字段</th><th>类型</th><th>主键</th><th>非空</th><th></th></tr></thead>
      <tbody>
        ${t.columns.map((n,a)=>`<tr class="nt-col-row" data-nt="${a}">
          <td><input class="nt-col-name" value="${d(n.name)}" placeholder="字段名" /></td>
          <td><select class="nt-col-type">${Q(n.kind)}</select></td>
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
  </div>`}function F(t){const n=[];if(e.addTable&&e.newTable&&n.push(Pt()),!e.schema.length&&!e.addTable)return'<div class="empty">还没有表。点「+ 表」新建，或写 DDL 后保存。</div>';for(const a of e.schema){const l=t.tables.find(o=>o.name===a.name);n.push(`
      <div class="table-card" data-table="${d(a.name)}">
        <header>
          <b>${d(a.name)}</b><span>${a.rows} 行</span>
          <span class="grow"></span>
          <button class="small" data-act="col-add-open" data-table="${d(a.name)}">+ 列</button>
          <button class="small danger" data-act="drop-table" data-table="${d(a.name)}">删除表</button>
        </header>
        <input class="t-purpose" type="text" value="${d(l?.purpose||a.purpose||"")}" placeholder="这张表做什么用" style="margin-bottom:6px" />
        <table>
          <thead><tr><th>字段</th><th>类型</th><th>约束</th><th>用途</th><th></th></tr></thead>
          <tbody>
            ${a.columns.map(o=>Nt(a,o,l)).join("")}
            ${e.addColFor===a.name?Ct(a.name):""}
          </tbody>
        </table>
      </div>`)}return n.join("")}function C(){const t=p("#schema"),n=A();t&&n&&(t.innerHTML=F(n))}async function D(t){const n=A();if(n)try{const a=await g(`/studio/sql/${n.id}/schema`,"POST",t);e.doc=a.doc,e.schema=a.tables||[],e.dirty=!1,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,h("结构已更新"),u()}catch(a){h(a.message,!0)}}function ut(){const t=e.consoleResult;return t?t.kind==="write"?`<div style="padding:12px 14px"><span class="tag green">写入成功</span> 影响 <b>${t.changes}</b> 行 · ${t.ms} ms</div>`:t.rows.length?`<table><thead><tr>${t.columns.map(n=>`<th>${d(n)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(n=>`<tr>${n.map(a=>`<td>${a===null?"NULL":d(typeof a=="object"?JSON.stringify(a):a)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div style="padding:8px 10px" class="muted">${t.rows.length} 行 · ${t.ms} ms</div>`:`<div style="padding:12px 14px" class="muted">查询成功，0 行 · ${t.ms} ms</div>`:'<div class="empty">执行一条 SQL 看结果。</div>'}function mt(){return e.audit.length?e.audit.map(t=>`
    <div class="audit-line">
      <span class="muted">${N(Date.parse(t.at))}</span>
      <span class="tag ${t.ok?"green":"red"}">${t.ok?t.actor:"失败"}</span>
      <span class="sql" title="${d(t.sql)}">${d(t.sql)}${t.error?" · "+d(t.error):""}</span>
      <span class="muted">${t.changes} 行</span>
    </div>`).join(""):'<div class="empty">还没有执行记录。</div>'}async function ht(){const t=A(),n=p("#q-sql")?.value?.trim();if(!t||!n)return h("SQL 不能为空",!0);try{const a=await g(`/studio/sql/${t.id}/execute`,"POST",{sql:n,actor:"工作台"});e.consoleResult=a.result,p("#out").innerHTML=ut();const l=await g(`/studio/sql/${t.id}/audit`);e.audit=l.entries||[],p("#audit").innerHTML=mt(),h(a.result.kind==="write"?`写入 ${a.result.changes} 行`:`查询 ${a.result.rows.length} 行`);const o=await g(`/studio/sql/${t.id}/schema`).catch(()=>null);o&&(e.schema=o.tables||[],p("#schema").innerHTML=F(t))}catch(a){h(a.message,!0),e.consoleResult=null,p("#out").innerHTML=`<div style="padding:12px 14px"><span class="tag red">执行失败</span> ${d(a.message)}</div>`}}function Mt(){const t=e.doc.runs;p("#panel").innerHTML=`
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
          <span class="tag ${et[n.status]}">${tt[n.status]||n.status}</span>
          <b>${d(n.workflowName)}</b>
          <time>${N(n.at)}</time>
          <span class="grow"></span>
          <span class="tag">${n.steps.length} 步 · 写入 ${n.writes} 行</span>
          <span class="tag ${n.id?"green":""}">${d(n.id)}</span>
        </header>
        <div class="run-steps">
          ${n.steps.map(a=>`
            <div class="step-line">
              <span class="st tag ${a.status==="ok"?"green":a.status==="waiting"?"amber":"red"}">${d(a.status)}</span>
              <b>${d(a.name)}</b>
              <span class="tag">${Z[a.kind]||a.kind}</span>
              <span class="muted">${d(B(a.agentId))}</span>
              <span class="grow"></span>
              <span class="muted">${d(a.detail).slice(0,120)}</span>
            </div>`).join("")}
        </div>
      </div>`).join(""):'<div class="empty">还没有运行记录。</div>'}
  `}function Ot(){const t=e.doc?.agents||[],n=t.reduce((o,s)=>o+(s.tools||[]).length,0),a=t.reduce((o,s)=>o+(s.rules||[]).length,0),l=t.reduce((o,s)=>o+(s.skills||[]).length,0);p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>能力总览</h1>
        <div class="sub">把每个 agent 的技能、规则、工具摊开看；改配置去「Agent 配置」，这里只读。</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>Agent</span></div>
      <div class="stat"><b>${l}</b><span>技能</span></div>
      <div class="stat"><b>${a}</b><span>规则</span></div>
      <div class="stat"><b>${n}</b><span>工具</span></div>
    </div>
    <div class="card table-card">
      <table class="table">
        <thead><tr><th>Agent</th><th>模型</th><th>技能</th><th>规则</th><th>工具</th></tr></thead>
        <tbody>
          ${t.map(o=>`<tr>
                <td>
                  <b>${d(o.name)}</b><br /><span class="small muted">${d(o.id)} · ${d(o.role||"")}</span>
                </td>
                <td class="small">${d(o.provider?.vendor||"")}<br />${d(o.provider?.model||o.model||"")}</td>
                <td>${(o.skills||[]).map(s=>`<span class="tag">${d(s.name)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.rules||[]).map(s=>`<span class="tag amber" title="${d(s.content||"")}">${d(s.title||s.id)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.tools||[]).map(s=>`<span class="tag ${s.enabled?"green":"red"}">${d(s.name)}<span class="muted small"> · ${d(s.id)}</span></span>`).join(" ")||'<span class="muted small">—</span>'}</td>
              </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `}function Rt(){const t=[];return(e.doc?.agents||[]).forEach(n=>{(n.staff||[]).forEach(a=>t.push({agent:n,staff:a}))}),t}function O(t,n,a){const l=[["account","账号"],["monitor","监控"],["memory","记忆"],["agent","Agent 配置"]];return`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" type="button" data-act="desk-back">← 全部工位</button>
          <h1 style="margin:0">${d(t.name||"")}</h1>
        </div>
        <div class="sub">${d(n.name||"")} · 账号 ${d(t.account||"")}${t.title?" · "+d(t.title):""}</div>
      </div>
    </div>
    <div class="desk-panes">
      ${l.map(([o,s])=>`<button type="button" class="${a===o?"on":""}" data-act="desk-pane" data-pane="${o}">${s}</button>`).join("")}
    </div>`}function Ht(){const t=e.doc?.agents||[],n=Rt(),a=e.desk?n.find(c=>c.staff.id===e.desk.id&&c.agent.id===e.desk.dept):null;if(!a){p("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <h1>员工</h1>
          <div class="sub">一个账号一个工位。点开后改这个人的账号，看监控和本部门记忆，并配置该部门 Agent。</div>
        </div>
        <div class="actions"><button class="primary" data-act="acc-refresh">刷新</button></div>
      </div>
      <div class="card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>录入员工</h3><div class="sub">账号用于登录，电话也可当账号；保存后立即写入账号库。默认口令 123456。</div></div></div>
        <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
          <select id="acc-dept" style="width:170px">
            ${t.map(c=>`<option value="${d(c.id)}">${d(c.name)}</option>`).join("")}
          </select>
          <input id="acc-name" placeholder="姓名" style="width:120px" />
          <input id="acc-account" placeholder="登录账号，如 cs03" style="width:150px" />
          <input id="acc-phone" placeholder="电话（也可登录）" style="width:150px" />
          <input id="acc-title" placeholder="职务" style="width:120px" />
          <input id="acc-pw" placeholder="初始口令（默认 123456）" style="width:180px" />
          <button class="primary" data-act="acc-add">+ 录入</button>
        </div>
      </div>
      <div class="desk-grid">
        ${n.map(({agent:c,staff:r})=>`
          <button class="desk-card" type="button" data-act="desk-open" data-id="${d(r.id)}" data-dept="${d(c.id)}">
            <b>${d(r.name||"未命名")}</b>
            <span class="acc">${d(r.account||"")}</span>
            <span>${d(c.name||"")}${r.title?" · "+d(r.title):""}</span>
            <span class="tag ${r.enabled?"green":"red"}">${r.enabled?"启用":"停用"}</span>
          </button>`).join("")||'<div class="empty">还没有员工账号。</div>'}
      </div>`;return}const l=a.agent,o=a.staff,s=e.deskPane||"account";if(s==="agent"){e.sel.agents=l.id,pt(),p("#panel").insertAdjacentHTML("afterbegin",O(o,l,"agent"));return}if(s==="memory"){if(!e.memory||e.memory.agent!==l.id){p("#panel").innerHTML=`${O(o,l,"memory")}<div class="empty">正在读长期记忆。</div>`,j(l.id).then(u).catch(w);return}const c=e.memory.items||[],r={agent:"部门共用",owner:"个人",global:"全局"};p("#panel").innerHTML=`
      ${O(o,l,"memory")}
      <div class="stats">
        <div class="stat"><b>${c.length}</b><span>长期记忆</span></div>
        <div class="stat"><b>${c.filter(m=>m.scope==="owner"&&m.owner==="staff:"+o.id).length}</b><span>记在这个人</span></div>
        <div class="stat"><b>${c.filter(m=>m.vec&&m.vec.length).length}</b><span>已向量化</span></div>
        <div class="stat"><b>${c.filter(m=>m.scope==="global").length}</b><span>全局可见</span></div>
      </div>
      <div class="card">
        <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <b>写一条长期记忆</b>
          <span class="hint">记在「${d(l.name||l.id)}」。部门共用时，这个部门的人都能用到。</span>
        </header>
        <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
        <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
          <select id="mem-scope" style="width:150px">${z("agent")}</select>
          <input id="mem-owner" placeholder="staff:${d(o.id)}" style="flex:0 1 360px;width:360px;min-width:200px" />
          <button class="primary" data-act="memory-add">写入</button>
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px">
          <div><h3>长期记忆</h3><div class="sub">对话前按相关度取前 5 条注入。</div></div>
          <div class="actions">
            <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${d(e.memSearch||"")}" />
          </div>
        </div>
        <table class="table">
          <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
          <tbody id="mem-rows">
            ${c.length?c.map(m=>`<tr class="mem-row" data-search="${d([m.text,m.owner,r[m.scope]||m.scope].join(" "))}">
                <td class="small">${N(m.at)}</td>
                <td style="min-width:300px">
                  <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                    <select class="mem-scope cell-input" data-id="${d(m.id)}" style="width:104px">${z(m.scope)}</select>
                    <input class="mem-owner cell-input" value="${d(m.owner||"")}" placeholder="staff:${d(o.id)}" style="width:132px" ${m.scope==="owner"?"":"disabled"} />
                    <button class="small" data-act="memory-vis" data-id="${d(m.id)}">保存</button>
                  </div>
                </td>
                <td>${d(m.text)}</td>
                <td class="small">${m.vec&&m.vec.length?m.vec.length+" 维":"—"}</td>
                <td><button class="ghost danger small" data-act="memory-del" data-id="${d(m.id)}">删除</button></td>
              </tr>`).join(""):'<tr><td colspan="5" class="muted">这个部门还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
          </tbody>
        </table>
        <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
      </div>`,E(".mem-scope").forEach(m=>{m.addEventListener("change",()=>{const L=m.closest("tr")?.querySelector(".mem-owner");L&&(L.disabled=m.value!=="owner")})});const b=p("#mem-search");b&&b.addEventListener("input",()=>{e.memSearch=b.value;const m=b.value.trim().toLowerCase();let L=0;E("#mem-rows .mem-row").forEach(v=>{const f=!m||(v.dataset.search||"").toLowerCase().includes(m);v.style.display=f?"":"none",f&&(L+=1)});const S=p("#mem-no-hit");S&&(S.style.display=m&&!L?"":"none")});return}if(s==="monitor"){if(!e.monitor){p("#panel").innerHTML=`${O(o,l,"monitor")}<div class="empty">正在读监控。</div>`,G().then(u).catch(w);return}const c=(e.monitor.chats||[]).slice().sort((f,y)=>Number(y.at)-Number(f.at)),r=c.filter(f=>f.staffId===o.id),b=c.filter(f=>f.deptId===l.id&&f.staffId!==o.id&&(f.role==="customer"||f.role==="visitor")),m={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},L=f=>`
      <div class="card" style="margin-top:8px;background:#fafaf7">
        <div class="sub">问题</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${d(f.question)}</div>
        <div class="sub">回答</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${d(f.answer)}</div>
        <div class="sub">工具调用（${(f.tools||[]).length}）</div>
        <div class="row wrap" style="gap:6px;margin-top:4px">
          ${(f.tools||[]).map(y=>`<span class="chip ${y.ok?"":"bad"}">${d(y.name)} · ${y.ms} ms${y.cached?" · 缓存":""}${y.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
        </div>
        <div class="hint" style="margin-top:8px">${d(f.model||"")} · ${f.used?"模型":"兜底"} · 耗时 ${f.latencyMs||0} ms</div>
        ${f.error?`<div class="form-error" style="margin-top:6px">${d(f.error)}</div>`:""}
      </div>`,S=f=>f.length?f.map(y=>`<div class="card chat-item" data-search="${d([y.name,y.question,y.answer,...(y.tools||[]).map(x=>x.name)].join(" "))}" style="padding:12px 14px">
        <div class="row" style="gap:8px;align-items:center">
          <span class="tag">${m[y.role]||y.role||"员工"}</span>
          <b>${d(y.name||o.name)}</b>
          <span class="hint">${N(y.at)}</span>
          <span class="grow"></span>
          <span class="tag">工具 ${(y.tools||[]).length}</span>
          <button class="small" data-act="desk-chat" data-id="${d(y.id)}">${e.deskChat===y.id?"收起":"详情"}</button>
        </div>
        <div style="margin-top:6px">问：${d(String(y.question||"").slice(0,160))}</div>
        <div class="hint" style="margin-top:2px">答：${d(String(y.answer||"").replace(/\n/g," ").slice(0,160))}</div>
        ${e.deskChat===y.id?L(y):""}
      </div>`).join(""):'<div class="empty">还没有对话记录。</div>';p("#panel").innerHTML=`
      ${O(o,l,"monitor")}
      <div class="panel-head" style="padding-top:0">
        <div><h3 style="margin:0">这个账号的对话</h3><div class="sub">${r.length} 条</div></div>
        <div class="actions">
          <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${d(e.deskMonSearch||"")}" />
          <button class="primary" data-act="refresh-monitor">刷新</button>
        </div>
      </div>
      <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">${S(r)}</div>
      ${b.length?`<div class="block" style="margin-top:16px"><header><h3>本部门客户与访客</h3><span class="hint">${b.length} 条</span></header><div id="mon-others" style="display:flex;flex-direction:column;gap:8px">${S(b)}</div></div>`:""}
      <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>`;const v=p("#mon-search");v&&v.addEventListener("input",()=>{e.deskMonSearch=v.value;const f=v.value.trim().toLowerCase();let y=0;E("#panel .chat-item").forEach(k=>{const M=!f||(k.dataset.search||"").toLowerCase().includes(f);k.style.display=M?"":"none",M&&(y+=1)});const x=p("#mon-no-hit");x&&(x.style.display=f&&!y?"":"none")});return}const i=e.staffEdit&&e.staffEdit.id===o.id&&e.staffEdit.dept===l.id;p("#panel").innerHTML=`
    ${O(o,l,"account")}
    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>账号</h3><div class="sub">改这个人的登录资料。重置后的口令至少 6 位。</div></div></div>
      ${i?`
        <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
          <input class="cell-input" id="edit-name" value="${d(o.name)}" placeholder="姓名" style="width:140px" />
          <input class="cell-input" id="edit-account" value="${d(o.account)}" placeholder="账号" style="width:140px" />
          <input class="cell-input" id="edit-phone" value="${d(o.phone||"")}" placeholder="电话" style="width:150px" />
          <input class="cell-input" id="edit-title" value="${d(o.title||"")}" placeholder="职务" style="width:120px" />
          <button class="primary small" data-act="acc-edit-save" data-dept="${d(l.id)}" data-id="${d(o.id)}">保存</button>
          <button class="ghost small" data-act="acc-edit-cancel">取消</button>
        </div>`:`
        <div class="stats">
          <div class="stat"><b>${d(o.account||"—")}</b><span>登录账号</span></div>
          <div class="stat"><b>${d(o.phone||"—")}</b><span>电话</span></div>
          <div class="stat"><b>${d(o.title||"—")}</b><span>职务</span></div>
          <div class="stat"><b>${o.enabled?"启用":"停用"}</b><span>状态</span></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="small" data-act="acc-edit" data-dept="${d(l.id)}" data-id="${d(o.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${d(l.id)}" data-id="${d(o.id)}" data-name="${d(o.name)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${d(l.id)}" data-id="${d(o.id)}" data-enabled="${o.enabled?"1":"0"}">${o.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${d(l.id)}" data-id="${d(o.id)}" data-name="${d(o.name)}">删除</button>
        </div>`}
    </div>`}function Dt(){const t=e.doc?.agents||[],n=[];t.forEach(l=>{(l.staff||[]).forEach(o=>{if(e.staffEdit&&e.staffEdit.id===o.id){n.push(`<tr>
          <td>${d(l.name)}</td>
          <td><input class="cell-input" id="edit-name" value="${d(o.name)}" style="width:110px" /></td>
          <td><input class="cell-input" id="edit-account" value="${d(o.account)}" style="width:120px" /></td>
          <td><input class="cell-input" id="edit-phone" value="${d(o.phone||"")}" style="width:130px" /></td>
          <td><input class="cell-input" id="edit-title" value="${d(o.title||"")}" style="width:110px" /></td>
          <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
          <td>
            <button class="primary small" data-act="acc-edit-save" data-dept="${d(l.id)}" data-id="${d(o.id)}">保存</button>
            <button class="ghost small" data-act="acc-edit-cancel">取消</button>
          </td>
        </tr>`);return}n.push(`<tr>
        <td>${d(l.name)}</td>
        <td>${d(o.name)}</td>
        <td class="small">${d(o.account)}</td>
        <td class="small">${d(o.phone||"")}</td>
        <td class="small">${d(o.title||"")}</td>
        <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
        <td>
          <button class="small" data-act="acc-edit" data-dept="${d(l.id)}" data-id="${d(o.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${d(l.id)}" data-id="${d(o.id)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${d(l.id)}" data-id="${d(o.id)}" data-enabled="${o.enabled?"1":"0"}">${o.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${d(l.id)}" data-id="${d(o.id)}" data-name="${d(o.name)}">删除</button>
        </td>
      </tr>`)})});const a=n.length-t.reduce((l,o)=>l+(o.staff||[]).filter(s=>!s.enabled).length,0);p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>账号</h1>
        <div class="sub">员工账号按部门归口；新员工默认口令 123456，首次登录后自己改。客户账号在客户档案里。</div>
      </div>
      <div class="actions"><button class="primary" data-act="acc-refresh">刷新</button></div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>部门</span></div>
      <div class="stat"><b>${n.length}</b><span>员工</span></div>
      <div class="stat"><b>${a}</b><span>启用</span></div>
    </div>

    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>录入员工</h3><div class="sub">账号用于登录，电话也可当账号；保存后立即写入账号库。</div></div></div>
      <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
        <select id="acc-dept" style="width:170px">
          ${t.map(l=>`<option value="${d(l.id)}">${d(l.name)}</option>`).join("")}
        </select>
        <input id="acc-name" placeholder="姓名" style="width:120px" />
        <input id="acc-account" placeholder="登录账号，如 cs03" style="width:150px" />
        <input id="acc-phone" placeholder="电话（也可登录）" style="width:150px" />
        <input id="acc-title" placeholder="职务" style="width:120px" />
        <input id="acc-pw" placeholder="初始口令（默认 123456）" style="width:180px" />
        <button class="primary" data-act="acc-add">+ 录入</button>
      </div>
    </div>

    <div class="card table-card">
      <table class="table">
        <thead><tr><th>部门</th><th>姓名</th><th>账号</th><th>电话</th><th>职务</th><th>状态</th><th></th></tr></thead>
        <tbody>${n.join("")||'<tr><td colspan="7" class="muted">还没有员工</td></tr>'}</tbody>
      </table>
    </div>
  `}async function at(){const[t,n]=await Promise.all([g("/studio/parts"),g("/studio/faults")]);e.parts=t.parts||[],e.faults=n.faults||[],e.dataLoaded=!0}function _t(){if(!e.dataLoaded){p("#panel").innerHTML=`
      <div class="panel-head"><div><h1>业务数据</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读零件价格表与故障表。</div>`,at().then(u).catch(w);return}const t=e.parts||[],n=e.faults||[],a=t.filter(l=>Number(l.cost)>0).length;p("#panel").innerHTML=`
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
      <div class="stat"><b>${n.filter(l=>l.processingMethod).length}</b><span>带处理办法</span></div>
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
          ${t.map(l=>`<tr>
                <td class="small">${d(l.serialNumber||l.partNo||"—")}</td>
                <td>${d(l.name)}</td>
                <td>${Number(l.cost)>0?"¥"+Number(l.cost).toLocaleString():'<span class="tag amber">未录入</span>'}</td>
                <td>${l.amount||0}</td>
                <td class="small">${d(l.source||"")}</td>
                <td><button class="ghost danger small" data-act="part-del" data-id="${l.serialNumber}">删除</button></td>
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
          ${n.map(l=>`<tr>
                <td class="small">${l.id}</td>
                <td>${d(l.name)}</td>
                <td class="small">${d(l.content||"")}</td>
                <td class="small">${d(l.processingMethod||"")}</td>
                <td><button class="ghost danger small" data-act="fault-del" data-id="${l.id}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="5" class="muted">还没有故障条目</td></tr>'}
        </tbody>
      </table>
    </div>
  `}async function j(t){e.memoryAgent=t;const n=await g(`/studio/memory?agent=${encodeURIComponent(t)}`);return e.memory={agent:n.agent||t,items:n.items||[],turns:n.turns||[]},e.memory}async function G(){e.monitor=await g("/studio/monitor")}function Kt(){const t=e.monitor;if(!t){p("#panel").innerHTML=`
      <div class="panel-head"><div><h1>监控</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读部门、员工、客户与对话。</div>`,G().then(u).catch(()=>{});return}const n=(t.chats||[]).slice().sort((v,f)=>Number(f.at)-Number(v.at)),a=(t.deptStats||[]).filter(v=>v.id!=="admin"),l=t.customers||[],o=e.monNav||(e.monNav={dept:null,subject:null,open:null}),s={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},i={owner:"amber",employee:"",customer:"green",visitor:"amber"},c=v=>(v.tools||[]).length,r=a.find(v=>v.id===o.dept)||null;if(!r){const v=n.filter(x=>x.role==="customer").length,f=n.filter(x=>x.role==="visitor").length,y=n.reduce((x,k)=>x+c(k),0);p("#panel").innerHTML=`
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
        <div class="stat"><b>${v}</b><span>客户对话</span></div>
        <div class="stat"><b>${f}</b><span>访客对话</span></div>
        <div class="stat"><b>${y}</b><span>工具调用</span></div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>部门</h3><div class="sub">点部门进入员工列表。</div></div></div>
        <table class="table">
          <thead><tr><th>部门</th><th>Agent</th><th>员工</th><th>订单</th><th>平均进度</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${a.map(x=>`<tr>
                  <td><b>${d(x.name)}</b><br /><span class="small muted">${d(x.id)}</span></td>
                  <td><span class="tag ${x.enabled?"green":"red"}">${x.enabled?"启用":"停用"}</span></td>
                  <td>${(x.staff||[]).length}</td>
                  <td>${x.orders}${x.done?` <span class="small muted">/ 完成 ${x.done}</span>`:""}</td>
                  <td>${x.avgProgress}%</td>
                  <td>${x.chats}</td>
                  <td><button class="small" data-act="mon-dept" data-id="${d(x.id)}">查看 →</button></td>
                </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;return}if(!o.subject){const v=n.filter(k=>k.deptId===r.id),f=(r.staff||[]).map(k=>{const M=n.filter(J=>J.staffId===k.id).length;return`<tr>
        <td><b>${d(k.name)}</b><br /><span class="small muted">${d(k.account)}</span></td>
        <td>${d(k.title||"—")}</td>
        <td>${M}</td>
        <td><span class="tag ${k.enabled?"green":"red"}">${k.enabled?"启用":"停用"}</span></td>
        <td><button class="small" data-act="mon-staff" data-id="${d(k.id)}" data-name="${d(k.name)}">对话 →</button></td>
      </tr>`}),y=l.map(k=>{const M=n.filter(J=>J.customerId===k.id).length;return`<tr>
        <td><b>${d(k.contact||k.name)}</b><br /><span class="small muted">${d(k.company)}</span></td>
        <td>${d(k.account||"—")}</td>
        <td>${M}</td>
        <td><button class="small" data-act="mon-cust" data-id="${d(k.id)}" data-name="${d(k.contact||k.company)}">对话 →</button></td>
      </tr>`}),x=n.filter(k=>k.role==="visitor"&&k.deptId===r.id).length;p("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="ghost small" data-act="mon-back">← 部门</button>
            <h1 style="margin:0">${d(r.name)}</h1>
          </div>
          <div class="sub">${d(r.id)} · 对话 ${v.length} · 员工 ${(r.staff||[]).length}</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>员工</h3><div class="sub">点员工看他和 agent 的对话与工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>员工</th><th>职务</th><th>对话</th><th>状态</th><th></th></tr></thead>
          <tbody>${f.join("")||'<tr><td colspan="5" class="muted">这个部门还没有员工</td></tr>'}</tbody>
        </table>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>客户与访客</h3><div class="sub">客户直接和客服 agent 的对话也在这里，可看到工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>客户</th><th>账号</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${y.join("")||'<tr><td colspan="4" class="muted">还没有客户档案</td></tr>'}
            ${x?`<tr><td><b>访客（未登录）</b></td><td>—</td><td>${x}</td><td><button class="small" data-act="mon-visitor" data-id="${d(r.id)}">对话 →</button></td></tr>`:""}
          </tbody>
        </table>
      </div>
    `;return}const b=o.subject;let m=n;b.type==="staff"?m=n.filter(v=>v.staffId===b.id):b.type==="customer"?m=n.filter(v=>v.customerId===b.id):b.type==="visitor"&&(m=n.filter(v=>v.role==="visitor"&&v.deptId===b.id)),o.open&&m.find(v=>v.id===o.open);const L=v=>`
    <div class="card" style="margin-top:8px;background:var(--panel-2,#fafaf7)">
      <div class="sub">问题</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${d(v.question)}</div>
      <div class="sub">回答</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${d(v.answer)}</div>
      <div class="sub">工具调用（${(v.tools||[]).length}）</div>
      <div class="row wrap" style="gap:6px;margin-top:4px">
        ${(v.tools||[]).map(f=>`<span class="chip ${f.ok?"":"bad"}">${d(f.name)} · ${f.ms} ms${f.cached?" · 缓存":""}${f.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
      </div>
      <div class="hint" style="margin-top:8px">${d(v.model||"")} · ${v.used?"模型":"兜底"} · 耗时 ${v.latencyMs||0} ms · 上下文 ${v.contextChars||0} 字 · 来源 ${v.sources||0}</div>
      ${v.error?`<div class="form-error" style="margin-top:6px">${d(v.error)}</div>`:""}
    </div>`;p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" data-act="mon-back">← ${d(r.name)}</button>
          <h1 style="margin:0">${d(b.name)}</h1>
        </div>
        <div class="sub">${d(r.name)} · ${s[b.type==="staff"?"employee":b.type]||b.type} · 对话 ${m.length}</div>
      </div>
      <div class="actions">
        <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${d(e.monSearch||"")}" />
        <button class="primary" data-act="refresh-monitor">刷新</button>
      </div>
    </div>
    <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">
      ${m.length?m.map(v=>`<div class="card chat-item" data-search="${d([v.name,v.question,v.answer,...(v.tools||[]).map(f=>f.name)].join(" "))}" style="padding:12px 14px">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="tag ${i[v.role]||""}">${s[v.role]||v.role}</span>
                    <b>${d(v.name||"—")}</b>
                    <span class="hint">${N(v.at)}</span>
                    <span class="grow"></span>
                    <span class="tag">工具 ${c(v)}</span>
                    <button class="small" data-act="mon-open" data-id="${d(v.id)}">${o.open===v.id?"收起":"详情"}</button>
                  </div>
                  <div style="margin-top:6px">问：${d(String(v.question||"").slice(0,120))}</div>
                  <div class="hint" style="margin-top:2px">答：${d(String(v.answer||"").replace(/\n/g," ").slice(0,120))}</div>
                  ${o.open===v.id?L(v):""}
                </div>`).join(""):'<div class="empty">这个人还没有对话记录。</div>'}
    </div>
    <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>
  `;const S=p("#mon-search");S&&S.addEventListener("input",()=>{e.monSearch=S.value;const v=S.value.trim().toLowerCase();let f=0;E("#mon-list .chat-item").forEach(x=>{const k=!v||(x.dataset.search||"").toLowerCase().includes(v);x.style.display=k?"":"none",k&&(f+=1)});const y=p("#mon-no-hit");y&&(y.style.display=v&&!f?"":"none")})}function Ut(){const t=e.memory,n=e.doc?.agents||[],a=e.memoryAgent||n[0]?.id||"cs";if(!t||t.agent!==a){p("#panel").innerHTML=`
      <div class="panel-head"><div><h1>记忆</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读长期记忆与最近对话。</div>`,j(a).then(u).catch(w);return}const l=t.items||[],o={agent:"部门共用",owner:"个人",global:"全局"};p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>记忆</h1>
        <div class="sub">长期记忆按 agent 存；每条可单独设置可查看对象，对话前按相关度注入。</div>
      </div>
      <div class="actions">
        <select id="mem-agent" style="max-width:220px">
          ${n.map(i=>`<option value="${d(i.id)}" ${i.id===a?"selected":""}>${d(i.name)}</option>`).join("")}
        </select>
        <button class="primary" data-act="memory-refresh">刷新</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${l.length}</b><span>长期记忆</span></div>
      <div class="stat"><b>${new Set(l.map(i=>i.owner).filter(Boolean)).size}</b><span>相关使用者</span></div>
      <div class="stat"><b>${l.filter(i=>i.vec&&i.vec.length).length}</b><span>已向量化</span></div>
      <div class="stat"><b>${l.filter(i=>i.scope==="global").length}</b><span>全局可见</span></div>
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
          <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${d(e.memSearch||"")}" />
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <table class="table">
        <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
        <tbody id="mem-rows">
          ${l.length?l.map(i=>`<tr class="mem-row" data-search="${d([i.text,i.owner,o[i.scope]||i.scope].join(" "))}">
                      <td class="small">${N(i.at)}</td>
                      <td style="min-width:300px">
                        <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                          <select class="mem-scope cell-input" data-id="${d(i.id)}" style="width:104px">
                            ${z(i.scope)}
                          </select>
                          <input class="mem-owner cell-input" value="${d(i.owner||"")}" placeholder="staff:… / cust:…" style="width:132px" ${i.scope==="owner"?"":"disabled"} />
                          <button class="small" data-act="memory-vis" data-id="${d(i.id)}">保存</button>
                        </div>
                      </td>
                      <td>${d(i.text)}</td>
                      <td class="small">${i.vec&&i.vec.length?i.vec.length+" 维":"—"}</td>
                      <td><button class="ghost danger small" data-act="memory-del" data-id="${d(i.id)}">删除</button></td>
                    </tr>`).join(""):'<tr><td colspan="5" class="muted">这个 agent 还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
        </tbody>
      </table>
      <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
    </div>
  `,p("#mem-agent").addEventListener("change",i=>{j(i.target.value).then(u).catch(w)}),E(".mem-scope").forEach(i=>{i.addEventListener("change",()=>{const r=i.closest("tr")?.querySelector(".mem-owner");r&&(r.disabled=i.value!=="owner")})});const s=p("#mem-search");s&&s.addEventListener("input",()=>{e.memSearch=s.value;const i=s.value.trim().toLowerCase();let c=0;E("#mem-rows .mem-row").forEach(b=>{const m=!i||(b.dataset.search||"").toLowerCase().includes(i);b.style.display=m?"":"none",m&&(c+=1)});const r=p("#mem-no-hit");r&&(r.style.display=i&&!c?"":"none")})}async function V(){const t=T();if(t)try{const n=await g("/studio/agents","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.agents=t.id,h("Agent 已保存"),u()}catch(n){h(n.message,!0)}}async function zt(){const t=P();if(t)try{const n=await g("/studio/workflows","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.workflows=t.id,h("工作流已保存"),u()}catch(n){h(n.message,!0)}}async function Bt(){const t=A();if(t)try{const n=await g("/studio/sql","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.sql=t.id,await H(t.id),h("已保存并应用 DDL"),u()}catch(n){h(n.message,!0)}}async function ot(t){if(t)try{const n=(p("#w-run-order")?.value||"").trim();let a={};if(n){const i=((await g("/me/orders")).data||[]).find(c=>[c.billId,c.id,c.orderId].filter(Boolean).includes(n));if(!i)throw new Error(`没有找到账单 ${n}`);a={order_id:i.billId||i.id,billId:i.billId||i.id,customer:i.customer,amount:String(i.amount||0),product:i.productName||i.product,qty:i.qty}}const l=await g(`/studio/workflows/${t}/run`,"POST",a);e.lastRun=l.run;const o=await g("/studio");e.doc=o.doc,h(l.run.status==="ok"?`运行完成，写入 ${l.run.writes} 行`:l.run.status==="paused"?"运行到审批步骤，已暂停":"运行失败"),u()}catch(n){h(n.message,!0)}}async function X(t,n){const a={agents:"Agent",workflows:"工作流",sql:"SQL 项目"}[t]||t;if(confirm(`删除这个${a}？不可撤销。`))try{const l=await g(`/studio/${t}/${n}`,"DELETE");e.doc=l.doc,t==="agents"&&(e.sel.agents=e.doc.agents[0]?.id||null),t==="workflows"&&(e.sel.workflows=e.doc.workflows[0]?.id||null),t==="sql"&&(e.sel.sql=e.doc.sqlProjects[0]?.id||null,e.schema=[],e.audit=[],e.sel.sql&&await H(e.sel.sql)),e.dirty=!1,h("已删除"),u()}catch(l){h(l.message,!0)}}document.addEventListener("input",t=>{if(!t.target.closest(".add-table")||!e.newTable)return;t.target.classList.contains("nt-name")?e.newTable.name=t.target.value:t.target.classList.contains("nt-purpose")&&(e.newTable.purpose=t.target.value);const a=t.target.closest("tr[data-nt]");if(!a)return;const l=e.newTable.columns[Number(a.dataset.nt)];l&&(t.target.classList.contains("nt-col-name")?l.name=t.target.value:t.target.classList.contains("nt-col-type")&&(l.kind=t.target.value))});document.addEventListener("change",t=>{const n=t.target.closest("tr[data-nt]");if(!n||!e.newTable)return;const a=e.newTable.columns[Number(n.dataset.nt)];a&&(t.target.classList.contains("nt-col-pk")?a.pk=t.target.checked:t.target.classList.contains("nt-col-nn")?a.notNull=t.target.checked:t.target.classList.contains("nt-col-type")&&(a.kind=t.target.value))});p("#tabs").addEventListener("click",t=>{const n=t.target.closest("[data-tab]");if(n&&_()){if(e.tab=n.dataset.tab,e.tab==="staff"&&(e.desk=null),e.dirty=!1,e.lastRun=null,e.tab==="knowledge"&&!e.kbList.length){I().then(u).catch(w);return}if(e.tab==="monitor"&&!e.monitor){G().then(u).catch(w);return}if(e.tab==="memory"){const a=e.memoryAgent||e.sel.agents||e.doc?.agents?.[0]?.id||"cs";j(a).then(u).catch(w);return}if(e.tab==="data"&&!e.dataLoaded){at().then(u).catch(w);return}if(e.tab==="sql"&&e.sel.sql&&!e.schema.length){H(e.sel.sql).then(u).catch(()=>u());return}u()}});document.addEventListener("click",async t=>{const n=t.target.closest("[data-select]");if(n){if(!_())return;const s=n.dataset.select;e.sel[s]=n.dataset.id,e.dirty=!1,e.lastRun=null,e.consoleResult=null,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,s==="sql"&&(e.schema=[],e.audit=[],await H(e.sel.sql)),s==="knowledge"&&(e.kbHits=null,e.kbIngest=null,await U().catch(w)),u();return}const a=t.target.closest("[data-act]");if(!a)return;const l=a.dataset.act,o=Number(a.dataset.i);if(l==="desk-open")return _()?(e.dirty=!1,e.desk={id:a.dataset.id,dept:a.dataset.dept},e.deskPane="account",e.deskChat=null,e.staffEdit=null,e.sel.agents=a.dataset.dept,e.memoryAgent=a.dataset.dept,u()):void 0;if(l==="desk-back")return _()?(e.dirty=!1,e.desk=null,e.staffEdit=null,u()):void 0;if(l==="desk-pane")return a.dataset.pane===e.deskPane||!_()?void 0:(e.dirty=!1,e.deskPane=a.dataset.pane,e.deskPane==="agent"&&e.desk&&(e.sel.agents=e.desk.dept),u());if(l==="desk-chat")return e.deskChat=e.deskChat===a.dataset.id?null:a.dataset.id,u();if(l==="save-agent")return V();if(l==="save-workflow")return zt();if(l==="save-sql")return Bt();if(l==="opt-prompt")return Y("prompt");if(l==="opt-rule")return Y("rule",o);if(l==="opt-skill")return Y("skill",o);if(l==="opt-close")return e.optimize=null,u();if(l==="opt-apply")return Xt();if(l==="test-provider")return Yt();if(l==="test-tools")return Vt();if(l==="add-tool")return T().tools.push({id:q("t_"),name:"新工具",kind:"http",method:"GET",url:"",headers:"{}",body:"",timeoutMs:1500,cacheTtlMs:0,enabled:!0}),$(),u();if(l==="del-tool")return T().tools.splice(o,1),$(),u();if(l==="open-chat")return e.chat.open=!0,e.chat.error="",u();if(l==="close-chat")return e.chat.open=!1,u();if(l==="send-chat")return gt();if(l==="add-kb")return g("/studio/knowledge","POST",{name:"新知识库",purpose:"",api:"ollama",baseUrl:"http://127.0.0.1:11434",model:"embeddinggemma-2:latest",dim:768,apiKey:"",notes:""}).then(async s=>{await I(),e.kbSel=s.knowledge?.id||e.kbSel,await U(),u()}).catch(w);if(l==="save-kb")return Zt();if(l==="del-kb")return confirm("删除这个知识库？切片与向量文件都会删除。")?g(`/studio/knowledge/${encodeURIComponent(e.kbSel)}`,"DELETE").then(async()=>{e.kbSel=null,await I(),u(),h("已删除")}).catch(w):void 0;if(l==="memory-review")return ae();if(l==="memory-apply")return se();if(l==="kb-ingest")return ne();if(l==="kb-search")return le();if(l==="refresh-kb")return U().then(u).catch(w);if(l==="kb-doc-del"){const s=a.dataset.doc;return confirm("删除这篇文档及其切片？")?g(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/delete-doc`,"POST",{docId:s}).then(async()=>{await I(),u(),h("已删除")}).catch(w):void 0}if(l==="kb-reset")return confirm("清空这个知识库的全部切片？")?g(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/reset`,"POST",{}).then(async()=>{e.kbIngest=null,await I(),u(),h("已清空")}).catch(w):void 0;if(l==="data-refresh")return e.dataLoaded=!1,at().then(u).catch(w);if(l==="part-add"){const s=(p("#part-name").value||"").trim();return s?g("/studio/parts","POST",{partNo:(p("#part-no").value||"").trim(),name:s,cost:Number(p("#part-cost").value||0),amount:Number(p("#part-amount").value||0)}).then(i=>{e.parts=i.parts||[],u(),h("零件已添加")}).catch(w):h("零件名称要填",!0)}if(l==="part-del")return confirm("删除这个零件？")?g(`/studio/parts/${a.dataset.id}`,"DELETE").then(s=>{e.parts=s.parts||[],u(),h("已删除")}).catch(w):void 0;if(l==="fault-add"){const s=(p("#fault-name").value||"").trim();return s?g("/studio/faults","POST",{name:s,content:(p("#fault-content").value||"").trim(),method:(p("#fault-method").value||"").trim()}).then(i=>{e.faults=i.faults||[],u(),h("故障已添加")}).catch(w):h("故障名要填",!0)}if(l==="fault-del")return confirm("删除这条故障？")?g(`/studio/faults/${a.dataset.id}`,"DELETE").then(s=>{e.faults=s.faults||[],u(),h("已删除")}).catch(w):void 0;if(l==="mon-dept")return e.monNav={dept:a.dataset.id,subject:null,open:null},e.monSearch="",u();if(l==="mon-staff")return e.monNav.subject={type:"staff",id:a.dataset.id,name:a.dataset.name||"员工"},e.monNav.open=null,e.monSearch="",u();if(l==="mon-cust")return e.monNav.subject={type:"customer",id:a.dataset.id,name:a.dataset.name||"客户"},e.monNav.open=null,e.monSearch="",u();if(l==="mon-visitor")return e.monNav.subject={type:"visitor",id:a.dataset.id,name:"访客（未登录）"},e.monNav.open=null,e.monSearch="",u();if(l==="mon-back")return e.monNav.subject?e.monNav.subject=null:e.monNav.dept=null,e.monNav.open=null,u();if(l==="mon-open")return e.monNav.open=e.monNav.open===a.dataset.id?null:a.dataset.id,u();if(l==="refresh-monitor")return G().then(u).catch(w);if(l==="memory-refresh"){const s=p("#mem-agent")?.value||e.memoryAgent||"cs";return j(s).then(u).catch(w)}if(l==="memory-add"){const s=(p("#mem-text")?.value||"").trim();if(!s)return h("记忆内容不能为空",!0);const i=p("#mem-agent")?.value||e.memoryAgent||"cs";return g("/studio/memory","POST",{agentId:i,text:s,scope:p("#mem-scope")?.value||"agent",owner:(p("#mem-owner")?.value||"").trim()}).then(c=>(e.memory={...e.memory||{},agent:i,items:c.items||[]},j(i))).then(u).catch(w)}if(l==="memory-vis"){const s=a.closest("tr"),i=p("#mem-agent")?.value||e.memoryAgent||"cs";return g(`/studio/memory/${a.dataset.id}`,"POST",{agentId:i,scope:s?.querySelector(".mem-scope")?.value||"agent",owner:(s?.querySelector(".mem-owner")?.value||"").trim()}).then(()=>j(i)).then(u).catch(w)}if(l==="memory-del"){if(!confirm("删除这条记忆？"))return;const s=p("#mem-agent")?.value||e.memoryAgent||"cs";return g(`/studio/memory/${a.dataset.id}`,"DELETE").then(()=>j(s)).then(u).catch(w)}if(l==="acc-refresh")return g("/studio").then(s=>{e.doc=s.doc,u()}).catch(w);if(l==="acc-add"){const s=p("#acc-dept").value,i={name:(p("#acc-name").value||"").trim(),account:(p("#acc-account").value||"").trim(),phone:(p("#acc-phone").value||"").trim(),title:(p("#acc-title").value||"").trim(),password:(p("#acc-pw").value||"").trim()||"123456"};return!i.name||!i.account?h("姓名和账号要填",!0):g(`/studio/agents/${encodeURIComponent(s)}/staff`,"POST",i).then(async c=>{e.doc=(await g("/studio")).doc,u(),h(`已录入 ${i.name}（${i.account}）`)}).catch(w)}if(l==="acc-toggle"){const s=a.dataset.dept,i=a.dataset.id,c=a.dataset.enabled==="1";return g(`/studio/agents/${encodeURIComponent(s)}/staff/${encodeURIComponent(i)}/toggle`,"POST",{enabled:!c}).then(async()=>{e.doc=(await g("/studio")).doc,u(),h(c?"已停用":"已启用")}).catch(w)}if(l==="acc-del")return confirm(`删除员工「${a.dataset.name}」？账号会立即失效。`)?(e.desk&&e.desk.id===a.dataset.id&&(e.desk=null),g(`/studio/agents/${encodeURIComponent(a.dataset.dept)}/staff/${encodeURIComponent(a.dataset.id)}`,"DELETE").then(async()=>{e.doc=(await g("/studio")).doc,u(),h("已删除")}).catch(w)):void 0;if(l==="acc-edit")return e.staffEdit={dept:a.dataset.dept,id:a.dataset.id},u();if(l==="acc-edit-cancel")return e.staffEdit=null,u();if(l==="acc-edit-save"){const s={name:(p("#edit-name").value||"").trim(),account:(p("#edit-account").value||"").trim(),phone:(p("#edit-phone").value||"").trim(),title:(p("#edit-title").value||"").trim()};return!s.name||!s.account?h("姓名和账号要填",!0):g(`/studio/agents/${encodeURIComponent(a.dataset.dept)}/staff/${encodeURIComponent(a.dataset.id)}`,"POST",s).then(async()=>{e.doc=(await g("/studio")).doc,e.staffEdit=null,u(),h("员工资料已更新")}).catch(w)}if(l==="reset-pw"){const s=prompt(`给「${a.dataset.name||"账号"}」设置新密码（至少 6 位）`,"123456");if(!s)return;if(s.length<6)return h("密码至少 6 位",!0);const c=a.dataset.kind==="customer"?`/studio/customers/${encodeURIComponent(a.dataset.id)}/password`:`/studio/agents/${encodeURIComponent(a.dataset.dept)}/staff/${encodeURIComponent(a.dataset.id)}/password`;return g(c,"POST",{password:s}).then(async()=>{e.doc=(await g("/studio")).doc,u(),h("密码已重置")}).catch(w)}if(l==="add-rule")return T().rules.push({id:q("r_"),title:"",content:"",enabled:!0,tags:[]}),$(),u();if(l==="del-rule")return T().rules.splice(o,1),$(),u();if(l==="toggle-skill-edit"){const s=Number(a.dataset.i);return e.skillEdit=e.skillEdit===s?null:s,u()}if(l==="plugin-tab")return e.pluginTab=a.dataset.tab,e.skillEdit=null,u();if(l==="toggle-skill-gallery")return e.skillGallery=!e.skillGallery,u();if(l==="add-repo-skill"){const i=(p("#skill-repo-url")?.value||"").trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);return i?(T().skills.push({id:q("s_"),name:i[2],kind:"prompt",config:`来源：https://github.com/${i[1]}/${i[2]}
按仓库里的 SKILL.md / README 执行；先读说明，再按步骤做。`,enabled:!0}),$(),u()):h("填一个 GitHub 仓库地址，例如 https://github.com/anthropics/skills",!0)}if(l==="add-catalog-skill"){const s=ct[Number(a.dataset.i)];return s?(T().skills.push({id:q("s_"),name:s.name,kind:"prompt",config:`来源：${s.url}
用途：${s.desc}
按该仓库 SKILL.md 的步骤执行；需要细节时先读仓库说明再动手。`,enabled:!0}),$(),u()):void 0}if(l==="refresh-local-skills")return lt().catch(w);if(l==="assign-local-skill"){const s=T(),i=a.dataset.path||"",c=a.dataset.name||i;if(!s||!i)return;const r="file:"+i;return s.skills.some(b=>String(b.config||"").trim()===r)?h("这个技能已经分配了"):(s.skills.push({id:q("s_"),name:c,kind:"prompt",config:r,enabled:!0}),$(),h(`已把「${c}」分配给 ${s.name}`),V().then(()=>lt()))}if(l==="add-skill")return T().skills.push({id:q("s_"),name:"",kind:"prompt",config:"",enabled:!0}),$(),u();if(l==="del-skill")return T().skills.splice(o,1),$(),u();if(l==="add-step")return P().steps.push({id:q("st_"),name:"新步骤",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}),$(),u();if(l==="del-step")return P().steps.splice(o,1),$(),u();if(l==="step-up"||l==="step-down"){const s=P(),i=l==="step-up"?o-1:o+1;return i<0||i>=s.steps.length?void 0:([s.steps[o],s.steps[i]]=[s.steps[i],s.steps[o]],$(),u())}if(l==="add-agent")return e.newAgent={mode:"pick"},R();if(l==="new-agent-close")return e.newAgent=null,R();if(l==="workbench-redesign"){const s=T();return s?(e.newAgent={mode:"wizard",editAgentId:s.id,layout:s.workbench?.layout||"three-pane",modules:s.workbench?.modules||["files","editor","chat"],previewTypes:s.workbench?.previewTypes||["txt","md","png","pdf"],customExt:""},R()):void 0}if(l==="new-agent-custom")return e.newAgent={mode:"wizard",layout:"three-pane",modules:["files","editor","chat"],previewTypes:["txt","md","png","pdf"],customExt:""},R();if(l==="new-agent-back")return e.newAgent={mode:"pick"},R();if(l==="new-agent-wizard-generate")return Jt();if(l==="new-agent-preset"){const s=(e.doc.agents||[]).find(c=>c.id===a.dataset.id);if(!s)return h("预设部门不存在",!0);const i=JSON.parse(JSON.stringify(s));return i.id=q("ag_"),i.name=rt(s.name),i.staff=[],i.enabled=!0,(!i.workbench||!i.workbench.template)&&(i.workbench=vt(i.id)),e.doc.agents.push(i),e.sel.agents=i.id,e.tab="agents",e.newAgent=null,$(),u()}if(l==="add-workflow"){const s={id:q("wf_"),name:"新工作流",description:"",trigger:"手动运行",enabled:!0,steps:[{id:q("st_"),name:"第一步",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}],updatedAt:Date.now()};return e.doc.workflows.push(s),e.sel.workflows=s.id,$(),u()}if(l==="add-sql"){const s={id:q("sp_"),name:"新 SQL 项目",purpose:"",dialect:"sqlite",ddl:`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  at TEXT NOT NULL
);`,notes:`## 作用

## 怎么用

## 怎么写
`,tables:[],updatedAt:Date.now()};return e.doc.sqlProjects.push(s),e.sel.sql=s.id,e.schema=[],e.audit=[],$(),u()}if(l==="del-agent")return X("agents",T().id);if(l==="del-workflow")return X("workflows",P().id);if(l==="del-sql")return X("sql",A().id);if(l==="run-workflow")return e.dirty&&!confirm("有未保存的修改，运行时用的是已保存的版本。继续？")?void 0:ot(P().id);if(l==="run-selfcheck")return ot("wf_agent_selfcheck");if(l==="refresh-schema"){await H(A().id),p("#schema").innerHTML=F(A()),h("结构已刷新");return}if(l==="save-tables"){const s=A();return g("/studio/sql","POST",s).then(i=>{e.doc=i.doc,e.dirty=!1,h("字段说明已保存")}).catch(w)}if(l==="rebuild-sql"){const s=A();if(!confirm(`重建「${s.name}」：会删除库里所有数据，只保留 DDL。继续？`))return;try{const i=await g(`/studio/sql/${s.id}/rebuild`,"POST",{});e.schema=i.tables||[],e.consoleResult=null;const c=await g(`/studio/sql/${s.id}/audit`).catch(()=>({entries:[]}));e.audit=c.entries||[],u(),h("数据库已重建")}catch(i){h(i.message,!0)}return}if(l==="col-open"){e.editCol={table:a.dataset.table,name:a.dataset.col},e.addColFor=null,C();return}if(l==="col-cancel"||l==="col-add-cancel"){e.editCol=null,e.addColFor=null,C();return}if(l==="col-add-open"){e.addColFor=a.dataset.table,e.editCol=null,C();return}if(l==="col-save"){const s=a.closest(".table-card"),i=s.querySelector(".edit-name").value.trim(),c=s.querySelector(".edit-type").value,r=s.querySelector(".edit-nn").checked,b=s.querySelector(".edit-purpose").value,m=a.dataset.table,L=a.dataset.col;if(!i)return h("字段名不能为空",!0);const v=!!e.schema.find(f=>f.name===m)?.columns.find(f=>f.name===L)?.pk;return D({action:"alter_column",table:m,column:L,new:{name:i,kind:c,notNull:r,pk:v,purpose:b}})}if(l==="col-drop"){const s=a.dataset.table,i=a.dataset.col;return confirm(`删除字段「${s}.${i}」？该列数据会丢失。`)?D({action:"drop_column",table:s,column:i}):void 0}if(l==="col-add-save"){const s=a.closest(".table-card"),i=s.querySelector(".new-name").value.trim(),c=s.querySelector(".new-type").value,r=s.querySelector(".new-nn").checked,b=s.querySelector(".new-purpose").value;return i?D({action:"add_column",table:a.dataset.table,column:{name:i,kind:c,notNull:r,pk:!1,purpose:b}}):h("字段名不能为空",!0)}if(l==="drop-table"){const s=a.dataset.table;return confirm(`删除表「${s}」？表结构和数据都会删掉。`)?D({action:"drop_table",table:s}):void 0}if(l==="table-add-open"){e.addTable=!0,e.editCol=null,e.addColFor=null,e.newTable={name:"",purpose:"",columns:[{name:"id",kind:"INTEGER",pk:!0,notNull:!1},{name:"",kind:"TEXT",pk:!1,notNull:!1}]},C();return}if(l==="table-add-cancel"){e.addTable=!1,e.newTable=null,C();return}if(l==="nt-add"){e.newTable.columns.push({name:"",kind:"TEXT",pk:!1,notNull:!1}),C();return}if(l==="nt-del"){e.newTable.columns.splice(Number(a.dataset.i),1),C();return}if(l==="table-add-save"){const s=e.newTable,i=(s?.name||"").trim(),c=(s?.columns||[]).map(r=>({...r,name:r.name.trim()})).filter(r=>r.name);return i?c.length?D({action:"add_table",table:i,purpose:s.purpose,columns:c}):h("至少要有一个字段",!0):h("表名不能为空",!0)}if(l==="exec-sql")return ht()});async function I(){const t=await g("/studio/knowledge");e.kbList=t.data||[],(!e.kbSel||!e.kbList.some(n=>n.kb.id===e.kbSel))&&(e.kbSel=e.kbList[0]?.kb.id||null),e.kbSel&&await U()}async function U(){if(!e.kbSel){e.kbDocs=[],e.kbStats={};return}const t=await g(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/docs`);e.kbDocs=t.docs||[],e.kbStats=t.stats||{}}function W(){return e.kbList.find(t=>t.kb.id===e.kbSel)||null}function Qt(){const t=W();if(!t){p("#panel").innerHTML='<div class="empty">左侧新建一个知识库。每个知识库一个 SQLite 文件，存切片与向量。</div>';return}const n=t.kb,a=t.stats||e.kbStats||{},l=e.kbHits;p("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${d(n.name)}</h1>
        <div class="sub">
          ${n.dim} 维 · ${d(n.model)} · ${d(n.api)} ·
          ${a.docs??e.kbStats.docs??0} 文档 /
          ${a.chunks??e.kbStats.chunks??0} 切片
        </div>
      </div>
      <div class="row">
        <button class="ghost danger" data-act="del-kb">删除库</button>
        <button class="primary" data-act="save-kb">保存配置</button>
      </div>
    </div>

    ${ee()}

    <div class="grid2">
      <div class="block">
        <header><h3>向量模型（只用于知识切片与检索）</h3><span class="hint">不参与对话；对话模型在「Agent 配置 → 对话模型接入」。不可用时退回本地哈希向量并标注来源</span></header>
        <label class="field"><span>名称</span><input id="k-name" type="text" value="${d(n.name)}" /></label>
        <label class="field" style="margin-top:8px"><span>用途</span><input id="k-purpose" type="text" value="${d(n.purpose)}" /></label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>接口</span>
            <select id="k-api">
              ${["ollama","openai","local"].map(i=>`<option value="${i}" ${n.api===i?"selected":""}>${i}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span>Base URL</span><input id="k-base" type="text" value="${d(n.baseUrl)}" placeholder="http://127.0.0.1:11434" /></label>
          <label class="field"><span>模型</span><input id="k-model" type="text" value="${d(n.model)}" placeholder="embeddinggemma-2:latest" /></label>
          <label class="field"><span>维度</span><input id="k-dim" type="number" min="64" max="3072" value="${n.dim}" /></label>
        </div>
        <label class="field" style="margin-top:8px"><span>API Key（留空表示本机 Ollama）</span><input id="k-key" type="password" value="${d(n.apiKey)}" autocomplete="off" /></label>
        <label class="field" style="margin-top:8px"><span>备注</span><textarea id="k-notes" rows="2">${d(n.notes)}</textarea></label>
        <div class="row" style="margin-top:10px">
          <button class="small danger" data-act="kb-reset">清空向量库</button>
          <span class="hint">${d(a.path||"")}</span>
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
          ${e.kbIngest?`<span class="hint">${d(e.kbIngest)}</span>`:""}
        </div>
      </div>
    </div>

    <div class="block">
      <header><h3>文档</h3><span class="hint">删除会同时删掉该文档的全部切片</span>
        <span class="grow"></span>
        <input id="kb-search" class="search-box" type="text" placeholder="搜索文档标题 / 来源…" value="${d(e.kbSearch||"")}" />
        <button class="small" data-act="refresh-kb">刷新</button></header>
      ${e.kbDocs.length?`<table class="table"><thead><tr><th>标题</th><th>切片</th><th>模型</th><th>来源</th><th>时间</th><th></th></tr></thead><tbody>
              ${e.kbDocs.map(i=>`<tr class="kb-doc-row" data-search="${d([i.title,i.source,i.model].join(" "))}">
                    <td>${d(i.title)}</td>
                    <td>${i.chunks}</td>
                    <td class="mono">${d(i.model)}</td>
                    <td class="mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis">${d(i.source)}</td>
                    <td class="mono">${d(i.at)}</td>
                    <td><button class="ghost danger small" data-act="kb-doc-del" data-doc="${d(i.id)}">删除</button></td>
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
        ${l?l.length?l.map(i=>`<div class="card">
                      <div class="row"><b>${d(i.title)}</b><span class="hint">片段 ${i.chunkIndex}</span>
                        <span class="grow"></span><span class="mono">score ${Number(i.score).toFixed(4)}</span></div>
                      <pre class="mono" style="white-space:pre-wrap;margin:8px 0 0">${d(i.text)}</pre>
                    </div>`).join(""):'<div class="empty">没有命中。换关键词或先入库。</div>':'<div class="hint">输入关键词后检索；未配置 Ollama 时会用本地哈希向量（结果可复现但语义较弱）。</div>'}
      </div>
    </div>
  `;const o=(i,c,r="input")=>{const b=p(i);b&&b.addEventListener(r,()=>{c(b)})};o("#k-name",i=>n.name=i.value),o("#k-purpose",i=>n.purpose=i.value),o("#k-api",i=>n.api=i.value,"change"),o("#k-base",i=>n.baseUrl=i.value),o("#k-model",i=>n.model=i.value),o("#k-dim",i=>n.dim=Number(i.value)||768),o("#k-key",i=>n.apiKey=i.value),o("#k-notes",i=>n.notes=i.value),E("[data-mem-row]").forEach(i=>{const c=(e.memoryReview?.items||[]).find(r=>r.id===i.dataset.memRow);c&&(i.querySelector("[data-mem-keep]")?.addEventListener("change",r=>{c.keep=r.target.checked}),i.querySelector("[data-mem-rank]")?.addEventListener("change",r=>{c.importance=r.target.value}),i.querySelector("[data-mem-cat]")?.addEventListener("input",r=>{c.category=r.target.value}),i.querySelector("[data-mem-kb]")?.addEventListener("change",r=>{c.knowledgeId=r.target.value}))});const s=p("#kb-search");s&&s.addEventListener("input",()=>{e.kbSearch=s.value;const i=s.value.trim().toLowerCase();let c=0;E(".kb-doc-row").forEach(b=>{const m=!i||(b.dataset.search||"").toLowerCase().includes(i);b.style.display=m?"":"none",m&&(c+=1)});const r=p("#kb-no-hit");r&&(r.style.display=i&&!c?"":"none")})}const Ft=[{id:"three-pane",name:"三栏",desc:"文件树 / 编辑器 / Agent 对话"},{id:"split",name:"双栏",desc:"工作区 / 对话，适合核价与审批"},{id:"editor-first",name:"编辑器优先",desc:"图纸与报告占主区，对话收起"},{id:"board-first",name:"看板优先",desc:"订单与物流看板在前，文件在侧"}],bt=[["files","文件树"],["editor","编辑器"],["chat","Agent 对话"],["orders","订单"],["sql","SQL"],["approvals","审批"],["knowledge","知识库"],["monitor","监控"],["map","物流地图"],["terminal","终端"]],Gt=[["text","文本 / Markdown",["txt","md"]],["image","图片",["png","jpg","jpeg","webp","svg"]],["pdf","PDF · 阅读和复制",["pdf"]],["office","Office · 读写副本",["docx","xlsx","pptx"]],["data","CSV / JSON",["csv","json"]],["cad","CAD / 3D",["dwg","dxf","step","stp"]]];function vt(t){return{template:t||"custom",layout:"three-pane",modules:["files","editor","chat"],filePlugin:"builtin",previewTypes:["txt","md","png","pdf"],customExtensions:[],theme:"light",generatedBy:"fallback"}}function Wt(t){const n=e.newAgent;t.classList.remove("hidden"),t.innerHTML=`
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
            ${Ft.map(a=>`<label class="wizard-choice ${n.layout===a.id?"on":""}">
              <input type="radio" name="wb-layout" value="${a.id}" ${n.layout===a.id?"checked":""} />
              <b>${a.name}</b><span>${a.desc}</span>
            </label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>2</span>功能模块</h3>
          <div class="wizard-checks">
            ${bt.map(([a,l])=>`<label><input type="checkbox" data-wb-module value="${a}" ${n.modules.includes(a)?"checked":""} /> ${l}</label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>3</span>文件预览插件</h3>
          <p class="hint">内置插件负责常见格式；要什么文件类型就勾什么，也可以在下面直接加扩展名。</p>
          <div class="wizard-checks">
            ${Gt.map(([a,l,o])=>`<label><input type="checkbox" data-wb-preview value="${o.join(",")}" ${o.some(s=>n.previewTypes.includes(s))?"checked":""} /> ${l}<small>${o.join(" / ")}</small></label>`).join("")}
          </div>
          <label class="field" style="margin-top:10px"><span>自定义扩展名（逗号分隔）</span>
            <input id="wb-custom-ext" type="text" value="${d(n.customExt||"")}" placeholder="例如：ofd, dwg, step, 7z" />
          </label>
        </section>
        <div class="wizard-note">生成后仍可在 Agent 配置页里改；文件预览插件会记录在工作台配置中。</div>
      </div>
      <div class="modal-foot">
        <button class="ghost" data-act="new-agent-back">返回预设</button>
        <span class="grow"></span>
        <button class="primary" data-act="new-agent-wizard-generate">管理员 Agent 生成并创建</button>
      </div>
    </div>`}async function Jt(){const t=document.querySelector('input[name="wb-layout"]:checked')?.value||"three-pane",n=E("[data-wb-module]:checked").map(o=>o.value),a=E("[data-wb-preview]:checked").flatMap(o=>o.value.split(",")),l=(p("#wb-custom-ext")?.value||"").split(/[,，\s]+/).map(o=>o.trim().replace(/^\./,"").toLowerCase()).filter(Boolean);if(!n.length)return h("至少选一个功能模块",!0);try{const o=await g("/studio/workbench/generate","POST",{layout:t,modules:n,previewTypes:a,customExtensions:l,theme:"light"});if(e.newAgent?.editAgentId){const c=e.doc.agents.find(r=>r.id===e.newAgent.editAgentId);if(!c)throw new Error("当前 Agent 不存在");return c.workbench=o.workbench,e.newAgent=null,$(),u(),h("工作台已重新生成"),V()}const s=(e.doc.agents||[]).find(c=>c.id!=="admin")||{},i=JSON.parse(JSON.stringify(s));i.id=q("ag_"),i.name=rt("新 Agent"),i.role="",i.systemPrompt="",i.enabled=!0,i.rules=[],i.skills=[],i.staff=[],i.tools=[],i.workbench=o.workbench,i.provider&&(i.provider.apiKey=""),e.doc.agents.push(i),e.sel.agents=i.id,e.tab="agents",e.newAgent=null,$(),u(),h("管理员 Agent 已生成工作台")}catch(o){h(o.message,!0)}}function R(){const t=p("#modal");if(t){if(e.newAgent){if(e.newAgent.mode==="wizard")return Wt(t);const n=(e.doc.agents||[]).filter(a=>a.id!=="admin");t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card preset-modal">
        <header class="modal-head">
          <div><h2>新建 Agent</h2><span class="hint">先选一个部门预设，或从空白 Agent 开始</span></div>
          <span class="grow"></span>
          <button class="ghost" data-act="new-agent-close">关闭</button>
        </header>
        <div class="modal-body">
          <div class="preset-grid">
            ${n.map(a=>`<button class="preset-card" data-act="new-agent-preset" data-id="${d(a.id)}" type="button">
                  <span class="preset-mark">${d((a.name||"A").slice(0,1))}</span>
                  <b>${d(a.name)}</b>
                  <span>${d(a.role||"未写职能")}</span>
                  <em>${a.rules.length} 规则 · ${a.skills.length} 技能 · ${a.tools?.length||0} 工具</em>
                  <small>工作台：${d(a.workbench?.layout||"三栏")} · ${(a.workbench?.modules||[]).length||0} 个模块 · ${(a.workbench?.previewTypes||[]).length||0} 种预览</small>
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
      </div>`;return}if(e.optimize){const n=e.optimize;t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card">
        <header class="modal-head">
          <h2>加工结果 · ${n.kind==="rule"?"规则":n.kind==="skill"?"技能":"提示词"}</h2>
          <span class="hint">${d(n.provider)} · ${n.ms} ms · 评分 ${n.scoreBefore} → ${n.scoreAfter}</span>
          <span class="grow"></span>
          <button class="ghost" data-act="opt-close">关闭</button>
          <button class="primary" data-act="opt-apply">应用到表单</button>
        </header>
        <div class="modal-body grid2">
          <div class="block"><header><h3>原文</h3></header><pre class="mono opt-pre">${d(n.before||"（空）")}</pre></div>
          <div class="block"><header><h3>加工后（可再改）</h3></header>
            <textarea id="opt-after" class="opt-after" rows="16">${d(n.after)}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          ${n.notes.map(l=>`<span class="chip">${d(l)}</span>`).join("")}
        </div>
      </div>`;const a=p("#opt-after");a&&a.addEventListener("input",()=>e.optimize.after=a.value);return}if(e.chat.open){const n=T();t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card chat-card">
        <header class="modal-head">
          <h2>试运行 · ${d(n?n.name:"")}</h2>
          <span class="hint">提示词 + 规则 + 技能 + 检索片段 + 工具结果 → 供应商</span>
          <span class="grow"></span>
          <button class="ghost" data-act="close-chat">关闭</button>
        </header>
        <div class="chat-log" id="chat-log">
          ${e.chat.messages.length?e.chat.messages.map(o=>{if(o.role==="user")return`<div class="msg me">${d(o.content)}</div>`;const s=o.meta||{};return`<div class="msg bot ${o.error?"err":""}">
                      <div class="msg-body">${d(o.content)}</div>
                      ${s.sources?.length?`<div class="msg-meta">来源：${s.sources.map(i=>`<span class="chip">${d(i.title)} · ${Number(i.score).toFixed(3)}</span>`).join("")}</div>`:""}
                      ${s.tools?.length?`<div class="msg-meta">工具：${s.tools.map(i=>`<span class="chip ${i.ok?"":"bad"}">${d(i.name)} · ${i.ms} ms${i.cached?" · 缓存":""}</span>`).join("")}</div>`:""}
                      ${s.provider?`<div class="msg-meta">${s.provider.used?"模型":"兜底"} · ${d(s.provider.model)} · ${s.latencyMs||0} ms · 上下文 ${s.contextChars||0} 字</div>`:""}
                    </div>`}).join(""):'<div class="empty">问一句试试：矿卡 10L 怎么选？</div>'}
          ${e.chat.loading?'<div class="msg bot"><div class="msg-body muted">思考中…</div></div>':""}
        </div>
        <div class="chat-input">
          <textarea id="chat-input" rows="2" placeholder="Ctrl+Enter 发送">${d(e.chat.draft)}</textarea>
          <button class="primary" data-act="send-chat" ${e.chat.loading?"disabled":""}>发送</button>
        </div>
      </div>`;const a=p("#chat-input");a&&(a.addEventListener("input",()=>e.chat.draft=a.value),a.addEventListener("keydown",o=>{o.key==="Enter"&&(o.ctrlKey||o.metaKey)&&(o.preventDefault(),gt())}),a.focus());const l=p("#chat-log");l&&(l.scrollTop=l.scrollHeight);return}t.classList.add("hidden"),t.innerHTML=""}}async function Y(t,n=-1){const a=T();if(!a)return;let l="";t==="prompt"?l=a.systemPrompt:t==="rule"?l=a.rules[n]?.content||a.rules[n]?.title||"":l=a.skills[n]?.config||a.skills[n]?.name||"";try{h("加工中…");const s=(await g("/studio/optimize","POST",{kind:t,text:l,agentId:a.id,provider:a.provider})).result;e.optimize={...s,kind:t,index:n},u()}catch(o){h(o.message,!0)}}function Xt(){const t=e.optimize,n=T();!t||!n||(t.kind==="prompt"&&(n.systemPrompt=t.after),t.kind==="rule"&&n.rules[t.index]&&(n.rules[t.index].content=t.after),t.kind==="skill"&&n.skills[t.index]&&(n.skills[t.index].config=t.after),e.optimize=null,$(),u(),h("已应用，记得保存 Agent"))}async function Yt(){const t=T(),n=p("#prov-result");if(!(!t||!n)){n.textContent="测试中…";try{const l=(await g(`/studio/agents/${t.id}/provider/test`,"POST",{provider:t.provider})).result;n.textContent=l.ok?`连接正常 · ${l.ms} ms · ${l.model}`:`失败：${l.error}`,n.className=l.ok?"hint ok":"hint bad"}catch(a){n.textContent=`失败：${a.message}`,n.className="hint bad"}}}async function Vt(){const t=T(),n=p("#tool-out");if(!t||!n)return;const a=(p("#tool-input")?.value||"").trim();n.textContent="执行中…";try{const o=(await g(`/studio/agents/${t.id}/tools/run`,"POST",{input:a,tools:t.tools})).tools||[];n.innerHTML=o.map(i=>`<span class="chip ${i.ok?"":"bad"}">${d(i.name)} · ${i.status||"-"} · ${i.ms} ms${i.cached?" · 缓存":""}</span>`).join(" "),e.toolRuns=o;const s=o[0];s&&(n.innerHTML+=`<pre class="mono" style="white-space:pre-wrap;margin:6px 0 0">${d(s.body||s.error)}</pre>`)}catch(l){n.textContent=`失败：${l.message}`}}async function gt(){const t=T();if(!t||e.chat.loading)return;const n=(e.chat.draft||"").trim();if(n){e.chat.messages.push({role:"user",content:n}),e.chat.draft="",e.chat.loading=!0,u();try{const a=await g(`/studio/agents/${t.id}/chat`,"POST",{message:n});e.chat.messages.push({role:"assistant",content:a.answer,meta:a})}catch(a){e.chat.messages.push({role:"assistant",content:`请求失败：${a.message}`,error:!0})}e.chat.loading=!1,u()}}async function Zt(){const t=W()?.kb;if(t)try{await g("/studio/knowledge","POST",t),await I(),u(),h("知识库已保存")}catch(n){h(n.message,!0)}}const te=[["cs","客服"],["finance","财务"],["procurement","采购"],["manufacturing","制造"],["delivery","交付"]];function ee(){const t=e.memoryReview,n=e.kbList.map(l=>l.kb),a=t?.items||[];return`<div class="block">
    <header><h3>部门记忆筛选</h3><span class="hint">Agent 先标重要性和分类，管理员再勾选。只有勾中的才会切片写入指定知识库。</span></header>
    <div class="row">
      <label class="field"><span>部门</span>
        <select id="mem-dept">
          ${te.map(([l,o])=>`<option value="${l}" ${(e.memoryDept||"cs")===l?"selected":""}>${o}</option>`).join("")}
        </select>
      </label>
      <button class="primary small" data-act="memory-review" type="button">请该部门 Agent 初判</button>
    </div>
    <p class="hint">模型只做初判。没调用模型，或没有按条目给出判断时，全部保持未判断。未判断和不重要的默认不勾选。正文开头会带上参考摘录说明。</p>
    ${t?`<p class="hint">${d(t.note||"")}</p>`:""}
    ${a.length?`<div style="overflow:auto"><table class="table"><thead><tr><th>留下</th><th>记忆</th><th>初判</th><th>分类</th><th>写入</th><th>原文</th></tr></thead><tbody>
            ${a.map(l=>{const o=n.some(s=>s.id===l.knowledgeId)?l.knowledgeId:e.kbSel||n[0]?.id||"";return`<tr data-mem-row="${d(l.id)}">
                  <td><input type="checkbox" data-mem-keep ${l.keep?"checked":""} /></td>
                  <td>${d(l.key)}</td>
                  <td><select data-mem-rank>
                    ${["重要","不重要","未判断"].map(s=>`<option ${l.importance===s?"selected":""}>${s}</option>`).join("")}
                  </select></td>
                  <td><input data-mem-cat type="text" maxlength="16" value="${d(l.category||"")}" placeholder="未分类" /></td>
                  <td><select data-mem-kb>
                    ${n.map(s=>`<option value="${d(s.id)}" ${s.id===o?"selected":""}>${d(s.name)}</option>`).join("")}
                  </select></td>
                  <td><div style="max-height:140px;overflow:auto;white-space:pre-wrap">${d(l.content)}</div></td>
                </tr>`}).join("")}
          </tbody></table></div>
          <div class="row" style="margin-top:10px"><button class="primary small" data-act="memory-apply" type="button">按勾选切片写入</button></div>`:""}
  </div>`}async function ae(){const t=p("#mem-dept")?.value||e.memoryDept||"cs";e.memoryDept=t;const n=e.kbList.map(a=>({id:a.kb.id,name:a.kb.name}));try{h("正在请该部门 Agent 初判…");const a=await fetch("/api/admin/memory/review",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:t,libraries:n})}),l=await a.json().catch(()=>({}));if(!a.ok)throw new Error(l.message||"初判没有完成");l.items=(l.items||[]).map(o=>({...o,keep:o.importance==="重要"})),e.memoryReview=l,u(),h(l.note||"初判已列出")}catch(a){h(a.message,!0)}}async function se(){if(!e.memoryReview)return h("先请 Agent 初判",!0);const t=new Map;E("[data-mem-row]").forEach(a=>{if(!a.querySelector("[data-mem-keep]")?.checked)return;const o=a.querySelector("[data-mem-kb]")?.value||"",s=(a.querySelector("[data-mem-cat]")?.value||"").trim(),i=a.querySelector("[data-mem-rank]")?.value||"";t.has(o)||t.set(o,[]),t.get(o).push({id:a.dataset.memRow,category:s,rank:i})});const n=[...t.entries()].map(([a,l])=>({knowledgeId:a,items:l}));if(!n.length)return h("先勾选要留下的记忆",!0);try{h("正在切片写入所选知识库…");const a=await fetch("/api/admin/memory/apply",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({dept:e.memoryReview.dept||e.memoryDept,groups:n,maxChars:Number(p("#k-max")?.value)||600,overlap:Number(p("#k-overlap")?.value)||80})}),l=await a.json().catch(()=>({}));if(!a.ok)throw new Error(l.message||"没有写入");const o=l.written||[];e.kbSel=o[0]?.knowledgeId||e.kbSel,e.memoryReview=null,await I(),u();const s=o.map(i=>`${i.chunks} 片 · ${i.source||"已写入"}`).join("，");h(s?`已切片写入：${s}`:"已写入")}catch(a){h(a.message,!0)}}async function ne(){const t=W()?.kb;if(!t)return;const n=(p("#k-title")?.value||"").trim(),a=(p("#k-text")?.value||"").trim();if(!a)return h("正文不能为空",!0);const l=Number(p("#k-max")?.value)||600,o=Number(p("#k-overlap")?.value)||80;try{h("切片与嵌入中…");const s=await g(`/studio/knowledge/${encodeURIComponent(t.id)}/ingest`,"POST",{title:n||"未命名文档",text:a,maxChars:l,overlap:o,allowFallback:!0});e.kbIngest=`已入库 ${s.result.chunks} 片 / ${s.result.dim} 维 · ${s.result.source} · ${s.result.ms} ms`,await I(),u(),h(`已入库 ${s.result.chunks} 片，共 ${e.kbStats.chunks||0} 片`)}catch(s){h(s.message,!0)}}async function le(){const t=W()?.kb;if(!t)return;const n=(p("#k-query")?.value||"").trim();if(!n)return h("检索词不能为空",!0);const a=Number(p("#k-topk")?.value)||4;try{const l=await g(`/studio/knowledge/${encodeURIComponent(t.id)}/search`,"POST",{query:n,topK:a,allowFallback:!0});e.kbHits=l.hits||[],u()}catch(l){h(l.message,!0)}}ft();
