const e={doc:null,tab:"overview",sel:{agents:null,workflows:null,sql:null},newAgent:null,schema:[],audit:[],editCol:null,addColFor:null,addTable:!1,newTable:null,consoleSql:null,consoleResult:null,lastRun:null,kbList:[],kbSel:null,kbDocs:[],kbStats:{},kbHits:null,optimize:null,chat:{open:!1,messages:[],loading:!1,draft:"",error:""},kbIngest:null,monitor:null,pluginTab:"skills",skillEdit:null,localSkills:null,monNav:{dept:null,subject:null,open:null},memory:null,memoryAgent:null,parts:[],faults:[],dataLoaded:!1,staffEdit:null,dirty:!1},r=(t,s=document)=>s.querySelector(t),S=(t,s=document)=>Array.from(s.querySelectorAll(t)),X={task:"任务",approval:"审批",auto:"自动",handoff:"交接",sql:"SQL 写入"},tt={prompt:"提示词",tool:"工具",sql:"SQL",http:"HTTP",other:"其他"},J={ok:"完成",paused:"等待审批",failed:"失败"},Y={ok:"green",paused:"amber",failed:"red"},d=t=>String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),it=[{name:"docx",desc:"Word 文档：读、改、批注、保留格式",url:"https://github.com/anthropics/skills/tree/main/skills/docx"},{name:"ppt",desc:"PPT：建页、套模板、图表与自动排版",url:"https://github.com/anthropics/skills/tree/main/skills/pptx"},{name:"excel",desc:"Excel：公式、格式、数据分析与图表",url:"https://github.com/anthropics/skills/tree/main/skills/xlsx"},{name:"sql",desc:"只读 SQL：查询、EXPLAIN、索引与迁移",url:"https://github.com/23blocks-OS/agentic-sql"}],E=t=>t+Math.random().toString(36).slice(2,7)+Date.now().toString(36).slice(-3),M=t=>t?new Date(t).toLocaleString("zh-CN",{hour12:!1}):"—";function m(t,s=!1){const n=r("#toast");n.textContent=t,n.className="toast show"+(s?" err":""),clearTimeout(m._t),m._t=setTimeout(()=>n.className="toast",2600)}function $(t){m(t.message,!0)}function et(t){return[["agent","部门共用"],["global","全局"],["owner","指定个人"]].map(([s,n])=>`<option value="${s}"${t===s?" selected":""}>${n}</option>`).join("")}function H(t,s,n,l){return`
      <h3>${t}</h3>
      <button class="primary add" data-act="${s}">${n}</button>
      <div class="list">${l.map(o=>`
        <button class="item ${o.active?"active":""}"
                data-select="${o.kind}" data-id="${d(o.id)}">
          <b>${o.title}</b>
          <span>${o.sub}</span>
        </button>`).join("")}</div>`}function g(){e.dirty=!0}function ot(){return e.dirty?confirm("当前有未保存的修改，切换会丢失。继续吗？"):!0}async function b(t,s="GET",n){const l=await fetch("/api/v1"+t,{method:s,headers:n?{"Content-Type":"application/json"}:void 0,body:n?JSON.stringify(n):void 0});let o=null;try{o=await l.json()}catch{o={error:"bad_json",message:"服务端返回的不是 JSON"}}if(!l.ok)throw new Error(o.message||o.error||"请求失败 "+l.status);return o}async function vt(){try{const t=await fetch("/api/v1/health").then(s=>s.json());r("#health").innerHTML=`<b>●</b> SQLite · ${d(t.version)} · ${d(t.accel_backend||"").slice(0,18)}…`}catch{r("#health").textContent="内核未连接"}try{const t=await b("/studio");e.doc=t.doc,e.sel.agents=e.doc.agents[0]?.id||null,e.sel.workflows=e.doc.workflows[0]?.id||null,e.sel.sql=e.doc.sqlProjects[0]?.id||null,await A().catch(()=>{}),u(),e.sel.sql&&await O(e.sel.sql),u()}catch(t){console.error(t),r("#panel").innerHTML=`<div class="callout warn">读取工作台失败：${d(t.message)}<pre style="white-space:pre-wrap;font-size:11px">${d(t.stack||"")}</pre></div>`}}function x(){return e.doc.agents.find(t=>t.id===e.sel.agents)||null}function N(){return e.doc.workflows.find(t=>t.id===e.sel.workflows)||null}function q(){return e.doc.sqlProjects.find(t=>t.id===e.sel.sql)||null}function ct(t){const s=new Set((e.doc.agents||[]).map(l=>l.name));if(!s.has(t))return t;let n=2;for(;s.has(`${t} ${n}`);)n+=1;return`${t} ${n}`}function at(t){return'<option value="">未分配</option>'+e.doc.agents.map(s=>`<option value="${d(s.id)}" ${s.id===t?"selected":""}>${d(s.name)}</option>`).join("")}function ft(t){return'<option value="">选择 SQL 项目</option>'+e.doc.sqlProjects.map(s=>`<option value="${d(s.id)}" ${s.id===t?"selected":""}>${d(s.name)}</option>`).join("")}function u(){switch(S("#tabs .tab").forEach(s=>s.classList.toggle("active",s.dataset.tab===e.tab)),r(".layout").classList.toggle("solo",e.tab==="overview"||e.tab==="runs"||e.tab==="monitor"||e.tab==="data"||e.tab==="matrix"||e.tab==="accounts"),gt(),e.tab){case"agents":wt();break;case"workflows":kt();break;case"sql":At();break;case"data":Rt();break;case"matrix":Ot();break;case"accounts":Mt();break;case"knowledge":Ut();break;case"runs":Ct();break;case"monitor":Ht();break;case"memory":Dt();break;default:$t()}C()}function gt(){const t=r("#sidebar");e.tab==="agents"?t.innerHTML=H("部门 Agent","add-agent","+ 新建 Agent",e.doc.agents.map(s=>({kind:"agents",id:s.id,active:s.id===e.sel.agents,title:`<span class="dot ${s.enabled?"":"off"}"></span>${d(s.name)}`,sub:`${d(s.role||"未写职能")} · ${s.rules.length} 规则 · ${s.skills.length} 技能`}))):e.tab==="workflows"?t.innerHTML=H("工作流","add-workflow","+ 新建工作流",e.doc.workflows.map(s=>({kind:"workflows",id:s.id,active:s.id===e.sel.workflows,title:`<span class="dot ${s.enabled?"":"off"}"></span>${d(s.name)}`,sub:`${s.steps.length} 步 · ${d(s.trigger||"无触发条件")}`}))):e.tab==="knowledge"?t.innerHTML=H("向量知识库","add-kb","+ 新建知识库",e.kbList.map(s=>({kind:"knowledge",id:s.kb.id,active:s.kb.id===e.kbSel,title:d(s.kb.name),sub:`${s.stats?.docs||0} 文档 · ${s.stats?.chunks||0} 切片 · ${s.kb.dim} 维`}))):e.tab==="sql"?t.innerHTML=H("SQL 项目","add-sql","+ 新建 SQL 项目",e.doc.sqlProjects.map(s=>({kind:"sql",id:s.id,active:s.id===e.sel.sql,title:d(s.name),sub:`${d(s.dialect||"sqlite")} · ${d(s.purpose||"未写用途")}`}))):t.innerHTML=""}function $t(){const t=e.doc,s=t.agents.reduce((a,i)=>a+i.rules.length,0),n=t.agents.reduce((a,i)=>a+i.skills.length,0),l=t.workflows.reduce((a,i)=>a+i.steps.length,0),o=t.runs.slice(0,5);r("#panel").innerHTML=`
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
      <div class="stat"><b>${n}</b><span>技能 skill</span></div>
      <div class="stat"><b>${t.workflows.length} / ${l}</b><span>工作流 / 步骤</span></div>
      <div class="stat"><b>${t.sqlProjects.length}</b><span>SQL 项目</span></div>
      <div class="stat"><b>${t.runs.length}</b><span>运行记录</span></div>
      <div class="stat"><b>${t.runs.reduce((a,i)=>a+(i.writes||0),0)}</b><span>累计 SQL 写入行</span></div>
      <div class="stat"><b>${t.agents.filter(a=>a.enabled).length}</b><span>启用中的 Agent</span></div>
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
      ${o.length?o.map(a=>`
        <div class="run-card">
          <header>
            <span class="tag ${Y[a.status]}">${J[a.status]||a.status}</span>
            <b>${d(a.workflowName)}</b>
            <time>${M(a.at)}</time>
            <span class="grow"></span>
            <span class="tag">${a.steps.length} 步 · 写入 ${a.writes} 行</span>
          </header>
          <div class="run-steps">${a.steps.map(i=>`<div class="step-line"><span class="st tag ${i.status==="ok"?"green":i.status==="waiting"?"amber":"red"}">${d(i.status)}</span><span>${d(i.name)}</span><span class="grow"></span><span class="muted">${d(i.detail).slice(0,80)}</span></div>`).join("")}</div>
        </div>`).join(""):'<div class="empty">还没有运行记录。点右上角「运行自检工作流」。</div>'}
    </div>
  `}async function st(){const t=await b("/studio/skills/local");e.localSkills=t.data||[],u()}function wt(){const t=x();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个 Agent。</div>';return}const s=t.workbench||ht(t.id),n=(s.previewTypes||[]).slice(0,8),l=n.map((a,i)=>`报价单-${i+1}.${a}`);r("#panel").innerHTML=`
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
        <span class="hint">${d(s.template)} · ${d(s.layout)} · ${d(s.filePlugin)} 文件插件</span>
        <span class="grow"></span>
        <button class="small ghost" data-act="workbench-redesign">重新生成</button>
      </header>
      <div class="wb-chips">
        ${(s.modules||[]).map(a=>`<span class="tag">${d((mt.find(i=>i[0]===a)||[a,a])[1])}</span>`).join("")}
        <span class="tag blue">${(s.previewTypes||[]).length} 种文件预览</span>
      </div>
      <div class="wb-shell ${d(s.layout)}">
        ${(s.modules||[]).includes("files")?`<aside class="wb-files"><b>文件</b>${l.map((a,i)=>`<div class="${i===0?"on":""}">${d(a)}</div>`).join("")}</aside>`:""}
        <main class="wb-editor">
          <div class="wb-file-title">${d(l[0]||"工作台")}</div>
          <div class="wb-preview">
            <span class="tag green">预览插件 · ${d(s.filePlugin)}</span>
            <b>${d(n[0]||"txt")}</b>
            <p>${(s.modules||[]).includes("editor")?"编辑器与文件预览已按工作台配置装载。":"该工作台未启用编辑器，仅保留文件与对话。"}</p>
          </div>
        </main>
        ${(s.modules||[]).includes("chat")?'<aside class="wb-chat"><b>Agent</b><div>这个文件按公司模板检查了吗？</div><div class="me">已检查：字段齐全，可以接手。</div></aside>':""}
      </div>
      <div class="wb-foot">
        <span>文件预览：${(s.previewTypes||[]).map(a=>`<span class="chip">${d(a)}</span>`).join("")||"未配置"}</span>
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
        <button class="ptab ${e.pluginTab==="rules"?"on":""}" data-act="plugin-tab" data-tab="rules">规则（rule）<b>${(t.rules||[]).some(a=>String(a.content||"").trim())?1:0}</b></button>
      </div>
      ${e.pluginTab==="tools"?`<div class="plugin-pane"><div class="row wrap" style="margin-bottom:8px;gap:8px">
        <input id="tool-input" type="text" style="max-width:220px" placeholder="测试输入（订单号/关键词）" />
        <button class="small" data-act="test-tools">测试全部</button>
        <button class="small" data-act="add-tool">+ 工具</button>
      </div>
      <div id="tool-out" class="hint" style="margin-bottom:8px"></div>
      <div id="tools">
        ${t.tools.length?t.tools.map((a,i)=>`
          <div class="card" data-i="${i}">
            <div class="row wrap">
              <input class="t-id" type="text" style="width:150px" value="${d(a.id)}" placeholder="标识，如 orders.lookup" />
              <input class="t-name" type="text" style="width:140px" value="${d(a.name)}" placeholder="名称" />
              <select class="t-kind" style="width:110px">
                <option value="builtin" ${a.kind==="builtin"?"selected":""}>内置</option>
                <option value="http" ${a.kind==="http"?"selected":""}>HTTP</option>
              </select>
              <label class="row"><input class="t-enabled" type="checkbox" ${a.enabled?"checked":""} /> 启用</label>
              <button class="ghost danger small" data-act="del-tool" data-i="${i}">删除</button>
            </div>
            <div class="grid3" style="margin-top:8px">
              <label class="field"><span>方法（仅 HTTP）</span>
                <select class="t-method" ${a.kind==="builtin"?"disabled":""}>
                  ${["GET","POST","PUT","DELETE"].map(c=>`<option value="${c}" ${a.method===c?"selected":""}>${c}</option>`).join("")}
                </select>
              </label>
              <label class="field"><span>URL / 内置标识</span><input class="t-url" type="text" ${a.kind==="builtin"?"readonly":""} value="${d(a.url)}" placeholder="内置：orders.lookup / catalog.search / clock；HTTP：https://..." /></label>
              <label class="field"><span>超时 ms / 缓存 ms</span>
                <div class="row"><input class="t-timeout" type="number" min="200" max="10000" value="${a.timeoutMs}" /><input class="t-ttl" type="number" min="0" max="600000" value="${a.cacheTtlMs}" /></div>
              </label>
            </div>
          </div>`).join(""):'<div class="empty">还没有工具。内置工具：orders.lookup / catalog.search / clock。</div>'}
      </div></div>`:e.pluginTab==="rules"?`<div class="plugin-pane">
                 <div class="hint" style="margin-bottom:8px">整段写，一行一条也行；保存时作为一段硬约束，不再拆成小卡片</div>
                 <textarea id="a-rules" rows="12" placeholder="一行一条，例如：
报价必须带清灰工时
毛利低于 18% 必须走审批
不承诺库存外的交期">${d((t.rules||[]).map(a=>a.content).filter(Boolean).join(`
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
        ${e.localSkills===null?'<p class="muted small" style="margin:8px 0 0">还没读取本地技能。放好文件后点「刷新本地技能」。</p>':e.localSkills.length?e.localSkills.map(a=>{const i=(a.assignedAgents||[]).includes(t.id);return`<div class="local-skill-row">
                    <div class="plugin-main"><div class="plugin-name">${d(a.title||a.name)}
                      <span class="tag">${d(a.path)}</span>
                      ${i?'<span class="tag green">已分配</span>':""}
                    </div>
                    <div class="plugin-desc">${d(a.desc||"没有说明")}${(a.assignedAgents||[]).length?` · 已被 ${a.assignedAgents.length} 个 Agent 使用`:""}</div></div>
                    <button class="small ${i?"ghost":"primary"}" data-act="assign-local-skill" data-path="${d(a.path)}" data-name="${d(a.title||a.name)}" ${i?"disabled":""}>${i?"已分配":"分配给当前 Agent"}</button>
                  </div>`}).join(""):'<p class="muted small" style="margin:8px 0 0">文件夹还是空的。新建 kernel/var/skills/名称/SKILL.md 后刷新。</p>'}
      </div>
      ${e.skillGallery?`<div class="card" style="margin-bottom:10px">
              <div class="sub" style="margin-bottom:8px">GitHub 技能库（anthropics/skills）</div>
              <div class="skill-gallery">
                ${it.map((a,i)=>`<div class="skill-card">
                    <div class="skill-card-head"><b>${d(a.name)}</b><span class="grow"></span>
                      <button class="small primary" data-act="add-catalog-skill" data-i="${i}">添加</button>
                    </div>
                    <div class="skill-card-desc">${d(a.desc)}</div>
                    <a class="skill-card-src" href="${d(a.url)}" target="_blank" rel="noopener" title="${d(a.url)}">GitHub ↗</a>
                  </div>`).join("")}
              </div>
              <div class="row wrap" style="margin-top:10px;gap:8px">
                <input id="skill-repo-url" type="text" style="flex:1;min-width:280px" placeholder="或粘贴 GitHub 仓库地址：https://github.com/owner/repo" />
                <button class="small" data-act="add-repo-skill">从链接添加</button>
              </div>
            </div>`:""}
      <div id="skills" class="plugin-list">
        ${t.skills.length?t.skills.map((a,i)=>`
          <div class="plugin-row" data-i="${i}">
            <div class="plugin-ico">✦</div>
            <div class="plugin-main" data-act="toggle-skill-edit" data-i="${i}">
              <div class="plugin-name">${d(a.name||"未命名技能")}
                <span class="tag">${tt[a.kind]||a.kind}</span>
                <span class="tag ${a.enabled?"green":"red"}">${a.enabled?"启用":"停用"}</span>
              </div>
              <div class="plugin-desc">${d(String(a.config||"").split(`
`)[0].slice(0,160))||"没写说明"}</div>
            </div>
            <button class="small" data-act="toggle-skill-edit" data-i="${i}">${e.skillEdit===i?"收起":"编辑"}</button>
            <button class="ghost danger small" data-act="del-skill" data-i="${i}">删除</button>
          </div>
          ${e.skillEdit===i?`<div class="card skill-editor" data-i="${i}" style="margin:0 0 10px">
                  <div class="row wrap">
                    <input class="s-name" type="text" style="flex:1 1 180px" value="${d(a.name)}" placeholder="技能名，例如：选型速查" />
                    <select class="s-kind" style="width:120px">${Object.entries(tt).map(([c,p])=>`<option value="${c}" ${a.kind===c?"selected":""}>${p}</option>`).join("")}</select>
                    <label class="row"><input class="s-enabled" type="checkbox" ${a.enabled?"checked":""} /> 启用</label>
                    <button class="small" data-act="opt-skill" data-i="${i}">生成 / 优化</button>
                  </div>
                  <textarea class="s-config" rows="4" style="margin-top:8px" placeholder="本地技能写 file:sql/SKILL.md；纯提示词直接写怎么用：输入 → 输出">${d(a.config)}</textarea>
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
          ${e.kbList.length?e.kbList.map(a=>`<label class="row" style="margin-right:14px"><input type="checkbox" class="kb-bind" value="${d(a.kb.id)}" ${t.context.knowledgeIds.includes(a.kb.id)?"checked":""} /> ${d(a.kb.name)}</label>`).join(""):'<span class="muted">还没有知识库，去「知识库」页新建。</span>'}
        </div>
      </div>
    </div>

        <div class="block">
      <header><h3>试运行</h3><span class="hint">带上提示词、规则、技能、检索上下文、工具结果，再调供应商</span>
        <span class="grow"></span>
        <button class="primary small" data-act="open-chat">打开对话</button>
      </header>
    </div>
  `;const o=(a,i,c="input")=>{const p=r(a);p&&p.addEventListener(c,()=>{i(p),g()})};o("#a-name",a=>t.name=a.value),o("#a-role",a=>t.role=a.value),o("#a-model",a=>t.model=a.value),o("#a-temp",a=>t.temperature=Number(a.value)||0),o("#a-prompt",a=>t.systemPrompt=a.value),o("#a-enabled",a=>t.enabled=a.checked,"change"),o("#a-rules",a=>{const i=a.value;if(!i.trim()){t.rules=[];return}const c=t.rules[0]||{id:"r_main",title:"规则",enabled:!0,tags:[]};t.rules=[{...c,title:c.title||"规则",enabled:!0,content:i}]}),S("#skills .skill-editor").forEach(a=>{const i=Number(a.dataset.i),c=t.skills[i];c&&(a.querySelector(".s-name").addEventListener("input",p=>{c.name=p.target.value,g()}),a.querySelector(".s-kind").addEventListener("change",p=>{c.kind=p.target.value,g()}),a.querySelector(".s-config").addEventListener("input",p=>{c.config=p.target.value,g()}),a.querySelector(".s-enabled").addEventListener("change",p=>{c.enabled=p.target.checked,g()}))}),o("#p-vendor",a=>{t.provider.vendor=a.value;const c={ollama:{base:"http://127.0.0.1:11434",model:"gemma4:kb"},deepseek:{base:"https://api.deepseek.com/v1",model:"deepseek-chat"},openai:{base:"https://api.openai.com/v1",model:"gpt-4o-mini"}}[a.value];c&&(t.provider.baseUrl=c.base,t.provider.model=c.model,r("#p-base").value=c.base,r("#p-model").value=c.model),g()},"change"),o("#p-base",a=>t.provider.baseUrl=a.value),o("#p-model",a=>t.provider.model=a.value),o("#p-key",a=>t.provider.apiKey=a.value),o("#p-temp",a=>t.provider.temperature=Number(a.value)||0),o("#p-max",a=>t.provider.maxTokens=Number(a.value)||512),o("#p-timeout",a=>t.provider.timeoutMs=Number(a.value)||2e4),o("#a-context",a=>t.context.instructions=a.value),o("#c-topk",a=>t.context.topK=Number(a.value)||4),o("#c-max",a=>t.context.maxChars=Number(a.value)||2400),S(".kb-bind").forEach(a=>a.addEventListener("change",()=>{t.context.knowledgeIds=S(".kb-bind").filter(i=>i.checked).map(i=>i.value),g()})),S("#tools .card").forEach((a,i)=>{const c=t.tools[i];if(!c)return;const p=(h,f,L="input")=>{const T=a.querySelector(h);T&&T.addEventListener(L,()=>{f(T),g()})};p(".t-id",h=>c.id=h.value),p(".t-name",h=>c.name=h.value),p(".t-kind",h=>c.kind=h.value,"change"),p(".t-method",h=>c.method=h.value,"change"),p(".t-url",h=>c.url=h.value),p(".t-timeout",h=>c.timeoutMs=Number(h.value)||1500),p(".t-ttl",h=>c.cacheTtlMs=Number(h.value)||0),p(".t-enabled",h=>c.enabled=h.checked,"change")})}function yt(t){return Object.entries(X).map(([s,n])=>`<option value="${s}" ${t===s?"selected":""}>${n}</option>`).join("")}function _(t){const s=(e.doc.agents||[]).find(n=>n.id===t);return s?s.name:t||"未设置"}function nt(t,s){const n=t.steps[s+1];return n?n.agentId:t.steps[s]?.agentId||""}function kt(){const t=N();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个工作流。</div>';return}r("#panel").innerHTML=`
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
        ${t.steps.map((n,l)=>`
        <div class="card step" data-i="${l}">
          <div class="step-head">
            <span class="idx">${l+1}</span>
            <input class="s-name" type="text" value="${d(n.name)}" placeholder="步骤名" />
            <select class="s-kind">${yt(n.kind)}</select>
            <select class="s-agent">${at(n.agentId)}</select>
            <label class="row"><input class="s-approval" type="checkbox" ${n.approval?"checked":""} /> 需审批</label>
            <span class="grow"></span>
            <button class="ghost small" data-act="step-up" data-i="${l}" ${l===0?"disabled":""}>↑</button>
            <button class="ghost small" data-act="step-down" data-i="${l}" ${l===t.steps.length-1?"disabled":""}>↓</button>
            <button class="ghost danger small" data-act="del-step" data-i="${l}">删除</button>
          </div>
          <textarea class="s-instructions" rows="2" style="margin-top:8px" placeholder="工作内容：这一步具体做什么、边界在哪">${d(n.instructions)}</textarea>
          <div class="grid3" style="margin-top:8px">
            <label class="field"><span>输入</span><input class="s-inputs" type="text" value="${d(n.inputs)}" /></label>
            <label class="field"><span>输出</span><input class="s-outputs" type="text" value="${d(n.outputs)}" /></label>
            <label class="field"><span>SLA</span><input class="s-sla" type="text" value="${d(n.sla)}" /></label>
          </div>
          <div class="sqlbox ${n.kind==="sql"?"":"hidden"}">
            <div class="row wrap" style="margin-bottom:8px">
              <span class="tag blue">Agent 写入</span>
              <select class="s-project" style="width:220px">${ft(n.sqlProjectId)}</select>
              <span class="muted" style="font-size:12px">支持占位符 {{run_id}} {{at}} {{order_id}} {{customer}} {{amount}}</span>
            </div>
            <textarea class="s-sql code" rows="4" placeholder="INSERT INTO ...">${d(n.sql)}</textarea>
          </div>
          <details class="handoff-box">
            <summary>
              <b>交接</b>
              <span class="tag">→ ${d(_(n.handoffTo||nt(t,l)))}</span>
              <span class="muted small">${(n.handoffRequired||"").split(`
`).filter(Boolean).length} 项必交 · ${(n.handoffAccept||"").split(`
`).filter(Boolean).length} 条接收标准</span>
            </summary>
            <div class="handoff-grid">
              <label class="field"><span>交接给</span>
                <select class="s-handoff-to">${at(n.handoffTo||nt(t,l))}</select>
              </label>
              <label class="field"><span>交接说明</span>
                <input class="s-handoff-note" type="text" value="${d(n.handoffNote)}" placeholder="为什么交、交完下一步做什么" />
              </label>
              <label class="field"><span>A 必须提交（每行：key|中文名）</span>
                <textarea class="s-handoff-required" rows="4" placeholder="customer|客户
model|机型
displacement|排量">${d(n.handoffRequired)}</textarea>
              </label>
              <label class="field"><span>B 接收标准（每行：key / key>0 / key=值 / key~包含）</span>
                <textarea class="s-handoff-accept" rows="4" placeholder="customer
model
displacement>0">${d(n.handoffAccept)}</textarea>
              </label>
            </div>
            <div class="handoff-test">
              <div class="row wrap" style="margin-bottom:6px">
                <span class="small muted">交接自检：按 A 的必交内容填，B 按标准自动检查。</span>
                <span class="grow"></span>
                <button class="small primary" data-act="test-handoff" data-i="${l}">提交给接收方检查</button>
              </div>
              <div class="ho-fields">${xt(n.handoffRequired)}</div>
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
      <div id="run-result">${Et(e.lastRun)}</div>
    </div>

    <div class="block">
      <header><h3>交接记录</h3><span class="hint">A 提交 → B 检查；退回的记录带具体问题</span></header>
      <div id="handoff-log"><p class="muted small">读取中…</p></div>
    </div>
  `;const s=(n,l,o="input")=>{const a=r(n);a&&a.addEventListener(o,()=>{l(a),g()})};s("#w-name",n=>t.name=n.value),s("#w-trigger",n=>t.trigger=n.value),s("#w-desc",n=>t.description=n.value),s("#w-enabled",n=>t.enabled=n.checked,"change"),S("#steps .step").forEach((n,l)=>{const o=t.steps[l];n.querySelector(".s-name").addEventListener("input",f=>{o.name=f.target.value,g()}),n.querySelector(".s-kind").addEventListener("change",f=>{o.kind=f.target.value,g(),n.querySelector(".sqlbox").classList.toggle("hidden",o.kind!=="sql")}),n.querySelector(".s-agent").addEventListener("change",f=>{o.agentId=f.target.value,g()}),n.querySelector(".s-approval").addEventListener("change",f=>{o.approval=f.target.checked,g()}),n.querySelector(".s-instructions").addEventListener("input",f=>{o.instructions=f.target.value,g()}),["inputs","outputs","sla"].forEach(f=>{n.querySelector(".s-"+f).addEventListener("input",T=>{o[f]=T.target.value,g()})});const a=n.querySelector(".s-project");a&&a.addEventListener("change",f=>{o.sqlProjectId=f.target.value,g()});const i=n.querySelector(".s-sql");i&&i.addEventListener("input",f=>{o.sql=f.target.value,g()});const c=n.querySelector(".s-handoff-to");c&&c.addEventListener("change",f=>{o.handoffTo=f.target.value,g()}),["handoffNote","handoffRequired","handoffAccept"].forEach(f=>{const L=n.querySelector(".s-"+f.replace(/[A-Z]/g,T=>"-"+T.toLowerCase()));L&&L.addEventListener("input",T=>{o[f]=T.target.value,g()})});const p=n.querySelector('[data-act="test-handoff"]');p&&p.addEventListener("click",()=>Tt(t,l,n));const h=n.querySelector('[data-act="fill-handoff"]');h&&h.addEventListener("click",()=>Lt(n))}),St(t.id),e.lastRun&&setTimeout(()=>{document.querySelector("#run-result")?.scrollIntoView({behavior:"smooth",block:"center"})},80)}function xt(t){const s=String(t||"").split(`
`).map(n=>n.trim()).filter(n=>n&&!n.startsWith("#"));return s.length?s.map(n=>{const[l,...o]=n.split("|"),a=(o.join("|")||l).trim();return`<label class="field"><span>${d(a)}</span><input class="ho-input" data-key="${d(l.trim())}" placeholder="请输入${d(a)}" /></label>`}).join(""):'<p class="muted small">这一步没有必交字段，可直接提交补充说明。</p>'}async function Lt(t,s){const n=t.querySelector(".s-ho-order"),l=t.querySelector(".ho-result"),o=(n?.value||"").trim();if(!o){l&&(l.innerHTML='<div class="ho-verdict bad"><b>先填账单ID</b><span>例如 b20261126102000。</span></div>');return}try{const i=((await b("/me/orders")).data||[]).find(p=>[p.billId,p.id,p.orderId].filter(Boolean).includes(o));if(!i)throw new Error(`没有找到账单 ${o}`);const c={billId:i.billId||i.id,orderId:i.id,customer:i.customer,amount:i.amount,qty:i.qty,model:i.productName||i.product,dueAt:i.dueAt?String(i.dueAt).slice(0,10):""};t.querySelectorAll(".ho-input").forEach(p=>{const h=c[p.dataset.key];h!=null&&String(h).trim()!==""&&(p.value=h)})}catch(a){l&&(l.innerHTML=`<div class="ho-verdict bad"><b>带入失败</b><span>${d(a.message)}</span></div>`)}}async function Tt(t,s,n){const l=t.steps[s],o=n.querySelector(".ho-result"),a={};n.querySelectorAll(".ho-input").forEach(c=>{const p=c.dataset.key,h=(c.value||"").trim();p&&h&&(a[p]=h)}),(n.querySelector(".s-handoff-payload")?.value||"").split(`
`).forEach(c=>{const p=c.trim();if(!p||!p.includes("="))return;const h=p.slice(0,p.indexOf("=")).trim(),f=p.slice(p.indexOf("=")+1).trim();h&&f&&(a[h]=f)}),o&&(o.innerHTML='<span class="muted small">接收方检查中…</span>');try{const c=await b(`/studio/workflows/${encodeURIComponent(t.id)}/handoff`,"POST",{stepId:l.id,payload:a,note:n.querySelector(".s-handoff-note")?.value||""});if(!o)return;const p=!!c.accepted,h=(c.checks||[]).map(L=>`<li class="${L.ok?"ok":"bad"}">${L.ok?"✓":"✕"} ${d(L.rule)}：${d(L.detail)}</li>`).join(""),f=(c.issues||[]).map(L=>`<li>${d(L)}</li>`).join("");o.innerHTML=`
      <div class="ho-verdict ${p?"ok":"bad"}">
        <b>${p?`${d(c.toName)} 已接手`:`已退回 ${d(c.fromName)}`}</b>
        <span>${d(c.note)}</span>
      </div>
      ${f?`<ul class="ho-issues">${f}</ul>`:""}
      <ul class="ho-checks">${h}</ul>`}catch(c){o&&(o.innerHTML=`<div class="ho-verdict bad"><b>提交失败</b><span>${d(c.message)}</span></div>`)}}async function St(t){const s=document.querySelector("#handoff-log");if(s)try{const l=((await b("/studio/handoffs")).data||[]).filter(o=>o.workflowId===t).slice(0,8);if(!l.length){s.innerHTML='<p class="muted small">还没有交接记录。展开步骤里的「交接」，提交一次自检。</p>';return}s.innerHTML=l.map(o=>{const a=o.status==="accepted",i=new Date(Number(o.at)).toLocaleString("zh-CN"),c=(o.issues||[]).map(p=>`<li>${d(p)}</li>`).join("");return`<div class="ho-log ${a?"ok":"bad"}">
          <div class="row wrap"><b>${d(o.stepName)}</b>
            <span class="tag ${a?"green":"red"}">${a?"已接手":"已退回"}</span>
            <span class="muted small">${d(_(o.fromAgent))} → ${d(_(o.toAgent))} · ${d(i)}</span>
          </div>
          ${c?`<ul>${c}</ul>`:'<p class="small">接收方检查通过，无退回问题。</p>'}
        </div>`}).join("")}catch(n){s.innerHTML=`<p class="muted small">交接记录读取失败：${d(n.message)}</p>`}}function Et(t){return t?`
    <div class="card run-result">
      <header class="row wrap" style="margin-bottom:6px">
        <span class="tag ${Y[t.status]||""}">${J[t.status]||t.status}</span>
        <b>${d(t.workflowName)}</b>
        <span class="muted">${M(t.at)} · 写入 ${t.writes} 行</span>
      </header>
      ${t.steps.map(n=>`
        <div class="step-line">
          <span class="st tag ${n.status==="ok"?"green":n.status==="waiting"?"amber":"red"}">${d(n.status)}</span>
          <b>${d(n.name)}</b>
          <span class="tag">${X[n.kind]||n.kind}</span>
          <span class="grow"></span>
          <span class="muted">${d(n.detail).slice(0,120)}</span>
        </div>`).join("")}
    </div>`:""}async function O(t){if(!t)return;const[s,n]=await Promise.all([b(`/studio/sql/${t}/schema`).catch(()=>({tables:[]})),b(`/studio/sql/${t}/audit`).catch(()=>({entries:[]}))]);e.schema=s.tables||[],e.audit=n.entries||[]}function lt(t,s){let n=t.tables.find(l=>l.name===s);return n||(n={name:s,purpose:"",columns:[]},t.tables.push(n)),n}function qt(t,s){let n=t.columns.find(l=>l.name===s);return n||(n={name:s,purpose:""},t.columns.push(n)),n}function At(){const t=q();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个 SQL 项目。</div>';return}r("#panel").innerHTML=`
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
          <label class="field"><span>类型</span><select id="nt-type">${K("TEXT")}</select></label>
        </div>
        <label class="field"><span>表用途（这张表回答什么问题）</span><input id="nt-purpose" type="text" placeholder="例如：每个 Agent 的评分与理由" /></label>
        <div class="row">
          <label class="row"><input id="nt-id" type="checkbox" checked /> 自动加 id 主键</label>
          <span class="grow"></span>
          <button class="ghost" data-act="cancel-new-table">取消</button>
          <button class="primary" data-act="save-new-table">创建表</button>
        </div>
      </div>
      <div id="schema" class="tables">${U(t)}</div>
    </div>

    <div class="block sql-console">
      <header><h3>SQL 控制台</h3><span class="hint">单条语句；SELECT 最多返回 500 行；ATTACH/PRAGMA 被禁止</span>
        <span class="grow"></span>
        <button class="primary small" data-act="exec-sql">执行 ⌘/Ctrl+Enter</button>
      </header>
      <textarea id="q-sql" class="code" rows="5" placeholder="SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;">${d(e.consoleSql||"SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;")}</textarea>
      <div id="out" class="console-out">${rt()}</div>
    </div>

    <div class="block">
      <header><h3>执行审计</h3><span class="hint">每次执行（成功/失败）都留痕</span></header>
      <div id="audit">${pt()}</div>
    </div>
  `;const s=(l,o)=>{const a=r(l);a&&a.addEventListener("input",()=>{o(a),g()})};s("#q-name",l=>t.name=l.value),s("#q-purpose",l=>t.purpose=l.value),s("#q-notes",l=>t.notes=l.value),s("#q-ddl",l=>t.ddl=l.value),S("#schema .table-card[data-table] .t-purpose").forEach(l=>{const o=l.closest(".table-card"),a=lt(t,o.dataset.table);l.addEventListener("input",()=>{a.purpose=l.value,g()})}),S("#schema tr[data-col] .c-purpose").forEach(l=>{const o=l.closest(".table-card");o?.dataset.table&&l.addEventListener("input",()=>{const a=lt(t,o.dataset.table);qt(a,l.closest("tr").dataset.col).purpose=l.value,g()})});const n=r("#q-sql");n.addEventListener("input",()=>{e.consoleSql=n.value}),n.addEventListener("keydown",l=>{(l.metaKey||l.ctrlKey)&&l.key==="Enter"&&(l.preventDefault(),ut())})}const It=["INTEGER","TEXT","REAL","BLOB","NUMERIC","BOOLEAN","DATE","DATETIME","TIMESTAMP","JSON"];function K(t){const s=[...It],n=String(t||"TEXT").toUpperCase();return s.includes(n)||s.push(n),s.map(l=>`<option value="${l}" ${l===n?"selected":""}>${l}</option>`).join("")}function Nt(t,s,n){const l=e.editCol&&e.editCol.table===t.name&&e.editCol.name===s.name,o=n?.columns?.find(a=>a.name===s.name)?.purpose||s.purpose||"";return l?`<tr class="editing" data-col="${d(s.name)}">
      <td><input class="edit-name" value="${d(s.name)}" /></td>
      <td><select class="edit-type">${K(s.kind)}</select></td>
      <td><label class="row"><input type="checkbox" class="edit-nn" ${s.notNull?"checked":""} /> 非空</label></td>
      <td><input class="edit-purpose" value="${d(o)}" placeholder="字段用途" /></td>
      <td class="ops">
        <button class="small primary" data-act="col-save" data-table="${d(t.name)}" data-col="${d(s.name)}">保存</button>
        <button class="small danger" data-act="col-drop" data-table="${d(t.name)}" data-col="${d(s.name)}">删除列</button>
        <button class="small ghost" data-act="col-cancel">取消</button>
      </td></tr>`:`<tr data-col="${d(s.name)}">
    <td class="col-name"><button class="link" data-act="col-open" data-table="${d(t.name)}" data-col="${d(s.name)}" title="点击修改名称或类型">${d(s.name)}</button></td>
    <td><span class="type-pill">${d(s.kind||"—")}</span></td>
    <td>${s.pk?"PK ":""}${s.notNull?"NOT NULL":""}</td>
    <td><input class="c-purpose" type="text" value="${d(o)}" placeholder="写清楚这个字段存什么" /></td>
    <td></td></tr>`}function jt(t){return`<tr class="add-col-row">
    <td><input class="new-name" placeholder="新字段名" /></td>
    <td><select class="new-type">${K("TEXT")}</select></td>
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
        ${t.columns.map((s,n)=>`<tr class="nt-col-row" data-nt="${n}">
          <td><input class="nt-col-name" value="${d(s.name)}" placeholder="字段名" /></td>
          <td><select class="nt-col-type">${K(s.kind)}</select></td>
          <td><input type="checkbox" class="nt-col-pk" ${s.pk?"checked":""} /></td>
          <td><input type="checkbox" class="nt-col-nn" ${s.notNull?"checked":""} /></td>
          <td><button class="ghost small" data-act="nt-del" data-i="${n}">×</button></td>
        </tr>`).join("")}
      </tbody>
    </table>
    <div class="row" style="margin-top:10px">
      <button class="small" data-act="nt-add">+ 字段</button>
      <span class="grow"></span>
      <button class="small ghost" data-act="table-add-cancel">取消</button>
      <button class="small primary" data-act="table-add-save">创建表</button>
    </div>
  </div>`}function U(t){const s=[];if(e.addTable&&e.newTable&&s.push(Pt()),!e.schema.length&&!e.addTable)return'<div class="empty">还没有表。点「+ 表」新建，或写 DDL 后保存。</div>';for(const n of e.schema){const l=t.tables.find(o=>o.name===n.name);s.push(`
      <div class="table-card" data-table="${d(n.name)}">
        <header>
          <b>${d(n.name)}</b><span>${n.rows} 行</span>
          <span class="grow"></span>
          <button class="small" data-act="col-add-open" data-table="${d(n.name)}">+ 列</button>
          <button class="small danger" data-act="drop-table" data-table="${d(n.name)}">删除表</button>
        </header>
        <input class="t-purpose" type="text" value="${d(l?.purpose||n.purpose||"")}" placeholder="这张表做什么用" style="margin-bottom:6px" />
        <table>
          <thead><tr><th>字段</th><th>类型</th><th>约束</th><th>用途</th><th></th></tr></thead>
          <tbody>
            ${n.columns.map(o=>Nt(n,o,l)).join("")}
            ${e.addColFor===n.name?jt(n.name):""}
          </tbody>
        </table>
      </div>`)}return s.join("")}function I(){const t=r("#schema"),s=q();t&&s&&(t.innerHTML=U(s))}async function R(t){const s=q();if(s)try{const n=await b(`/studio/sql/${s.id}/schema`,"POST",t);e.doc=n.doc,e.schema=n.tables||[],e.dirty=!1,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,m("结构已更新"),u()}catch(n){m(n.message,!0)}}function rt(){const t=e.consoleResult;return t?t.kind==="write"?`<div style="padding:12px 14px"><span class="tag green">写入成功</span> 影响 <b>${t.changes}</b> 行 · ${t.ms} ms</div>`:t.rows.length?`<table><thead><tr>${t.columns.map(s=>`<th>${d(s)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(s=>`<tr>${s.map(n=>`<td>${n===null?"NULL":d(typeof n=="object"?JSON.stringify(n):n)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div style="padding:8px 10px" class="muted">${t.rows.length} 行 · ${t.ms} ms</div>`:`<div style="padding:12px 14px" class="muted">查询成功，0 行 · ${t.ms} ms</div>`:'<div class="empty">执行一条 SQL 看结果。</div>'}function pt(){return e.audit.length?e.audit.map(t=>`
    <div class="audit-line">
      <span class="muted">${M(Date.parse(t.at))}</span>
      <span class="tag ${t.ok?"green":"red"}">${t.ok?t.actor:"失败"}</span>
      <span class="sql" title="${d(t.sql)}">${d(t.sql)}${t.error?" · "+d(t.error):""}</span>
      <span class="muted">${t.changes} 行</span>
    </div>`).join(""):'<div class="empty">还没有执行记录。</div>'}async function ut(){const t=q(),s=r("#q-sql")?.value?.trim();if(!t||!s)return m("SQL 不能为空",!0);try{const n=await b(`/studio/sql/${t.id}/execute`,"POST",{sql:s,actor:"工作台"});e.consoleResult=n.result,r("#out").innerHTML=rt();const l=await b(`/studio/sql/${t.id}/audit`);e.audit=l.entries||[],r("#audit").innerHTML=pt(),m(n.result.kind==="write"?`写入 ${n.result.changes} 行`:`查询 ${n.result.rows.length} 行`);const o=await b(`/studio/sql/${t.id}/schema`).catch(()=>null);o&&(e.schema=o.tables||[],r("#schema").innerHTML=U(t))}catch(n){m(n.message,!0),e.consoleResult=null,r("#out").innerHTML=`<div style="padding:12px 14px"><span class="tag red">执行失败</span> ${d(n.message)}</div>`}}function Ct(){const t=e.doc.runs;r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>运行记录</h1>
        <div class="sub">审批暂停 / SQL 写入 / 每步耗时；最近 100 条留在工作台文档里。</div>
      </div>
      <div class="actions"><button class="primary" data-act="run-selfcheck">运行自检工作流</button></div>
    </div>
    ${t.length?t.map(s=>`
      <div class="run-card">
        <header>
          <span class="tag ${Y[s.status]}">${J[s.status]||s.status}</span>
          <b>${d(s.workflowName)}</b>
          <time>${M(s.at)}</time>
          <span class="grow"></span>
          <span class="tag">${s.steps.length} 步 · 写入 ${s.writes} 行</span>
          <span class="tag ${s.id?"green":""}">${d(s.id)}</span>
        </header>
        <div class="run-steps">
          ${s.steps.map(n=>`
            <div class="step-line">
              <span class="st tag ${n.status==="ok"?"green":n.status==="waiting"?"amber":"red"}">${d(n.status)}</span>
              <b>${d(n.name)}</b>
              <span class="tag">${X[n.kind]||n.kind}</span>
              <span class="muted">${d(_(n.agentId))}</span>
              <span class="grow"></span>
              <span class="muted">${d(n.detail).slice(0,120)}</span>
            </div>`).join("")}
        </div>
      </div>`).join(""):'<div class="empty">还没有运行记录。</div>'}
  `}function Ot(){const t=e.doc?.agents||[],s=t.reduce((o,a)=>o+(a.tools||[]).length,0),n=t.reduce((o,a)=>o+(a.rules||[]).length,0),l=t.reduce((o,a)=>o+(a.skills||[]).length,0);r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>能力总览</h1>
        <div class="sub">把每个 agent 的技能、规则、工具摊开看；改配置去「Agent 配置」，这里只读。</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>Agent</span></div>
      <div class="stat"><b>${l}</b><span>技能</span></div>
      <div class="stat"><b>${n}</b><span>规则</span></div>
      <div class="stat"><b>${s}</b><span>工具</span></div>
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
                <td>${(o.skills||[]).map(a=>`<span class="tag">${d(a.name)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.rules||[]).map(a=>`<span class="tag amber" title="${d(a.content||"")}">${d(a.title||a.id)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.tools||[]).map(a=>`<span class="tag ${a.enabled?"green":"red"}">${d(a.name)}<span class="muted small"> · ${d(a.id)}</span></span>`).join(" ")||'<span class="muted small">—</span>'}</td>
              </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `}function Mt(){const t=e.doc?.agents||[],s=[];t.forEach(l=>{(l.staff||[]).forEach(o=>{if(e.staffEdit&&e.staffEdit.id===o.id){s.push(`<tr>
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
        </tr>`);return}s.push(`<tr>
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
      </tr>`)})});const n=s.length-t.reduce((l,o)=>l+(o.staff||[]).filter(a=>!a.enabled).length,0);r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>账号</h1>
        <div class="sub">员工账号按部门归口；新员工默认口令 123456，首次登录后自己改。客户账号在客户档案里。</div>
      </div>
      <div class="actions"><button class="primary" data-act="acc-refresh">刷新</button></div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>部门</span></div>
      <div class="stat"><b>${s.length}</b><span>员工</span></div>
      <div class="stat"><b>${n}</b><span>启用</span></div>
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
        <tbody>${s.join("")||'<tr><td colspan="7" class="muted">还没有员工</td></tr>'}</tbody>
      </table>
    </div>
  `}async function V(){const[t,s]=await Promise.all([b("/studio/parts"),b("/studio/faults")]);e.parts=t.parts||[],e.faults=s.faults||[],e.dataLoaded=!0}function Rt(){if(!e.dataLoaded){r("#panel").innerHTML=`
      <div class="panel-head"><div><h1>业务数据</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读零件价格表与故障表。</div>`,V().then(u).catch($);return}const t=e.parts||[],s=e.faults||[],n=t.filter(l=>Number(l.cost)>0).length;r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>业务数据</h1>
        <div class="sub">零件价格与故障处理直接来自 SQL 项目「零件价格表单」「故障表」；agent 用同一份数据回答，改完立即生效。</div>
      </div>
      <div class="actions"><button class="primary" data-act="data-refresh">刷新</button></div>
    </div>

    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>零件</span></div>
      <div class="stat"><b>${n}</b><span>已录成本价</span></div>
      <div class="stat"><b>${s.length}</b><span>故障条目</span></div>
      <div class="stat"><b>${s.filter(l=>l.processingMethod).length}</b><span>带处理办法</span></div>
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
          ${s.map(l=>`<tr>
                <td class="small">${l.id}</td>
                <td>${d(l.name)}</td>
                <td class="small">${d(l.content||"")}</td>
                <td class="small">${d(l.processingMethod||"")}</td>
                <td><button class="ghost danger small" data-act="fault-del" data-id="${l.id}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="5" class="muted">还没有故障条目</td></tr>'}
        </tbody>
      </table>
    </div>
  `}async function j(t){e.memoryAgent=t;const s=await b(`/studio/memory?agent=${encodeURIComponent(t)}`);return e.memory={agent:s.agent||t,items:s.items||[],turns:s.turns||[]},e.memory}async function Z(){e.monitor=await b("/studio/monitor")}function Ht(){const t=e.monitor;if(!t){r("#panel").innerHTML=`
      <div class="panel-head"><div><h1>监控</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读部门、员工、客户与对话。</div>`,Z().then(u).catch(()=>{});return}const s=(t.chats||[]).slice().sort((v,k)=>Number(k.at)-Number(v.at)),n=(t.deptStats||[]).filter(v=>v.id!=="admin"),l=t.customers||[],o=e.monNav||(e.monNav={dept:null,subject:null,open:null}),a={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},i={owner:"amber",employee:"",customer:"green",visitor:"amber"},c=v=>(v.tools||[]).length,p=n.find(v=>v.id===o.dept)||null;if(!p){const v=s.filter(y=>y.role==="customer").length,k=s.filter(y=>y.role==="visitor").length,P=s.reduce((y,w)=>y+c(w),0);r("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <h1>监控</h1>
          <div class="sub">按部门看员工，再看每个人的对话与工具调用。客户与访客对话在「客服 · 销售」里。</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${n.length}</b><span>部门</span></div>
        <div class="stat"><b>${s.length}</b><span>对话</span></div>
        <div class="stat"><b>${v}</b><span>客户对话</span></div>
        <div class="stat"><b>${k}</b><span>访客对话</span></div>
        <div class="stat"><b>${P}</b><span>工具调用</span></div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>部门</h3><div class="sub">点部门进入员工列表。</div></div></div>
        <table class="table">
          <thead><tr><th>部门</th><th>Agent</th><th>员工</th><th>订单</th><th>平均进度</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${n.map(y=>`<tr>
                  <td><b>${d(y.name)}</b><br /><span class="small muted">${d(y.id)}</span></td>
                  <td><span class="tag ${y.enabled?"green":"red"}">${y.enabled?"启用":"停用"}</span></td>
                  <td>${(y.staff||[]).length}</td>
                  <td>${y.orders}${y.done?` <span class="small muted">/ 完成 ${y.done}</span>`:""}</td>
                  <td>${y.avgProgress}%</td>
                  <td>${y.chats}</td>
                  <td><button class="small" data-act="mon-dept" data-id="${d(y.id)}">查看 →</button></td>
                </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;return}if(!o.subject){const v=s.filter(w=>w.deptId===p.id),k=(p.staff||[]).map(w=>{const B=s.filter(Q=>Q.staffId===w.id).length;return`<tr>
        <td><b>${d(w.name)}</b><br /><span class="small muted">${d(w.account)}</span></td>
        <td>${d(w.title||"—")}</td>
        <td>${B}</td>
        <td><span class="tag ${w.enabled?"green":"red"}">${w.enabled?"启用":"停用"}</span></td>
        <td><button class="small" data-act="mon-staff" data-id="${d(w.id)}" data-name="${d(w.name)}">对话 →</button></td>
      </tr>`}),P=l.map(w=>{const B=s.filter(Q=>Q.customerId===w.id).length;return`<tr>
        <td><b>${d(w.contact||w.name)}</b><br /><span class="small muted">${d(w.company)}</span></td>
        <td>${d(w.account||"—")}</td>
        <td>${B}</td>
        <td><button class="small" data-act="mon-cust" data-id="${d(w.id)}" data-name="${d(w.contact||w.company)}">对话 →</button></td>
      </tr>`}),y=s.filter(w=>w.role==="visitor"&&w.deptId===p.id).length;r("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="ghost small" data-act="mon-back">← 部门</button>
            <h1 style="margin:0">${d(p.name)}</h1>
          </div>
          <div class="sub">${d(p.id)} · 对话 ${v.length} · 员工 ${(p.staff||[]).length}</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>员工</h3><div class="sub">点员工看他和 agent 的对话与工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>员工</th><th>职务</th><th>对话</th><th>状态</th><th></th></tr></thead>
          <tbody>${k.join("")||'<tr><td colspan="5" class="muted">这个部门还没有员工</td></tr>'}</tbody>
        </table>
      </div>

      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>客户与访客</h3><div class="sub">客户直接和客服 agent 的对话也在这里，可看到工具调用。</div></div></div>
        <table class="table">
          <thead><tr><th>客户</th><th>账号</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${P.join("")||'<tr><td colspan="4" class="muted">还没有客户档案</td></tr>'}
            ${y?`<tr><td><b>访客（未登录）</b></td><td>—</td><td>${y}</td><td><button class="small" data-act="mon-visitor" data-id="${d(p.id)}">对话 →</button></td></tr>`:""}
          </tbody>
        </table>
      </div>
    `;return}const h=o.subject;let f=s;h.type==="staff"?f=s.filter(v=>v.staffId===h.id):h.type==="customer"?f=s.filter(v=>v.customerId===h.id):h.type==="visitor"&&(f=s.filter(v=>v.role==="visitor"&&v.deptId===h.id)),o.open&&f.find(v=>v.id===o.open);const L=v=>`
    <div class="card" style="margin-top:8px;background:var(--panel-2,#fafaf7)">
      <div class="sub">问题</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${d(v.question)}</div>
      <div class="sub">回答</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${d(v.answer)}</div>
      <div class="sub">工具调用（${(v.tools||[]).length}）</div>
      <div class="row wrap" style="gap:6px;margin-top:4px">
        ${(v.tools||[]).map(k=>`<span class="chip ${k.ok?"":"bad"}">${d(k.name)} · ${k.ms} ms${k.cached?" · 缓存":""}${k.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
      </div>
      <div class="hint" style="margin-top:8px">${d(v.model||"")} · ${v.used?"模型":"兜底"} · 耗时 ${v.latencyMs||0} ms · 上下文 ${v.contextChars||0} 字 · 来源 ${v.sources||0}</div>
      ${v.error?`<div class="form-error" style="margin-top:6px">${d(v.error)}</div>`:""}
    </div>`;r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" data-act="mon-back">← ${d(p.name)}</button>
          <h1 style="margin:0">${d(h.name)}</h1>
        </div>
        <div class="sub">${d(p.name)} · ${a[h.type==="staff"?"employee":h.type]||h.type} · 对话 ${f.length}</div>
      </div>
      <div class="actions">
        <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${d(e.monSearch||"")}" />
        <button class="primary" data-act="refresh-monitor">刷新</button>
      </div>
    </div>
    <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">
      ${f.length?f.map(v=>`<div class="card chat-item" data-search="${d([v.name,v.question,v.answer,...(v.tools||[]).map(k=>k.name)].join(" "))}" style="padding:12px 14px">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="tag ${i[v.role]||""}">${a[v.role]||v.role}</span>
                    <b>${d(v.name||"—")}</b>
                    <span class="hint">${M(v.at)}</span>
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
  `;const T=r("#mon-search");T&&T.addEventListener("input",()=>{e.monSearch=T.value;const v=T.value.trim().toLowerCase();let k=0;S("#mon-list .chat-item").forEach(y=>{const w=!v||(y.dataset.search||"").toLowerCase().includes(v);y.style.display=w?"":"none",w&&(k+=1)});const P=r("#mon-no-hit");P&&(P.style.display=v&&!k?"":"none")})}function Dt(){const t=e.memory,s=e.doc?.agents||[],n=e.memoryAgent||s[0]?.id||"cs";if(!t||t.agent!==n){r("#panel").innerHTML=`
      <div class="panel-head"><div><h1>记忆</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读长期记忆与最近对话。</div>`,j(n).then(u).catch($);return}const l=t.items||[],o={agent:"部门共用",owner:"个人",global:"全局"};r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>记忆</h1>
        <div class="sub">长期记忆按 agent 存；每条可单独设置可查看对象，对话前按相关度注入。</div>
      </div>
      <div class="actions">
        <select id="mem-agent" style="max-width:220px">
          ${s.map(i=>`<option value="${d(i.id)}" ${i.id===n?"selected":""}>${d(i.name)}</option>`).join("")}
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
          ${et("agent")}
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
                      <td class="small">${M(i.at)}</td>
                      <td style="min-width:300px">
                        <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                          <select class="mem-scope cell-input" data-id="${d(i.id)}" style="width:104px">
                            ${et(i.scope)}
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
  `,r("#mem-agent").addEventListener("change",i=>{j(i.target.value).then(u).catch($)}),S(".mem-scope").forEach(i=>{i.addEventListener("change",()=>{const p=i.closest("tr")?.querySelector(".mem-owner");p&&(p.disabled=i.value!=="owner")})});const a=r("#mem-search");a&&a.addEventListener("input",()=>{e.memSearch=a.value;const i=a.value.trim().toLowerCase();let c=0;S("#mem-rows .mem-row").forEach(h=>{const f=!i||(h.dataset.search||"").toLowerCase().includes(i);h.style.display=f?"":"none",f&&(c+=1)});const p=r("#mem-no-hit");p&&(p.style.display=i&&!c?"":"none")})}async function W(){const t=x();if(t)try{const s=await b("/studio/agents","POST",t);e.doc=s.doc,e.dirty=!1,e.sel.agents=t.id,m("Agent 已保存"),u()}catch(s){m(s.message,!0)}}async function _t(){const t=N();if(t)try{const s=await b("/studio/workflows","POST",t);e.doc=s.doc,e.dirty=!1,e.sel.workflows=t.id,m("工作流已保存"),u()}catch(s){m(s.message,!0)}}async function Kt(){const t=q();if(t)try{const s=await b("/studio/sql","POST",t);e.doc=s.doc,e.dirty=!1,e.sel.sql=t.id,await O(t.id),m("已保存并应用 DDL"),u()}catch(s){m(s.message,!0)}}async function dt(t){if(t)try{const s=(r("#w-run-order")?.value||"").trim();let n={};if(s){const i=((await b("/me/orders")).data||[]).find(c=>[c.billId,c.id,c.orderId].filter(Boolean).includes(s));if(!i)throw new Error(`没有找到账单 ${s}`);n={order_id:i.billId||i.id,billId:i.billId||i.id,customer:i.customer,amount:String(i.amount||0),product:i.productName||i.product,qty:i.qty}}const l=await b(`/studio/workflows/${t}/run`,"POST",n);e.lastRun=l.run;const o=await b("/studio");e.doc=o.doc,m(l.run.status==="ok"?`运行完成，写入 ${l.run.writes} 行`:l.run.status==="paused"?"运行到审批步骤，已暂停":"运行失败"),u()}catch(s){m(s.message,!0)}}async function F(t,s){const n={agents:"Agent",workflows:"工作流",sql:"SQL 项目"}[t]||t;if(confirm(`删除这个${n}？不可撤销。`))try{const l=await b(`/studio/${t}/${s}`,"DELETE");e.doc=l.doc,t==="agents"&&(e.sel.agents=e.doc.agents[0]?.id||null),t==="workflows"&&(e.sel.workflows=e.doc.workflows[0]?.id||null),t==="sql"&&(e.sel.sql=e.doc.sqlProjects[0]?.id||null,e.schema=[],e.audit=[],e.sel.sql&&await O(e.sel.sql)),e.dirty=!1,m("已删除"),u()}catch(l){m(l.message,!0)}}document.addEventListener("input",t=>{if(!t.target.closest(".add-table")||!e.newTable)return;t.target.classList.contains("nt-name")?e.newTable.name=t.target.value:t.target.classList.contains("nt-purpose")&&(e.newTable.purpose=t.target.value);const n=t.target.closest("tr[data-nt]");if(!n)return;const l=e.newTable.columns[Number(n.dataset.nt)];l&&(t.target.classList.contains("nt-col-name")?l.name=t.target.value:t.target.classList.contains("nt-col-type")&&(l.kind=t.target.value))});document.addEventListener("change",t=>{const s=t.target.closest("tr[data-nt]");if(!s||!e.newTable)return;const n=e.newTable.columns[Number(s.dataset.nt)];n&&(t.target.classList.contains("nt-col-pk")?n.pk=t.target.checked:t.target.classList.contains("nt-col-nn")?n.notNull=t.target.checked:t.target.classList.contains("nt-col-type")&&(n.kind=t.target.value))});r("#tabs").addEventListener("click",t=>{const s=t.target.closest("[data-tab]");if(s&&ot()){if(e.tab=s.dataset.tab,e.dirty=!1,e.lastRun=null,e.tab==="knowledge"&&!e.kbList.length){A().then(u).catch($);return}if(e.tab==="monitor"&&!e.monitor){Z().then(u).catch($);return}if(e.tab==="memory"){const n=e.memoryAgent||e.sel.agents||e.doc?.agents?.[0]?.id||"cs";j(n).then(u).catch($);return}if(e.tab==="data"&&!e.dataLoaded){V().then(u).catch($);return}if(e.tab==="sql"&&e.sel.sql&&!e.schema.length){O(e.sel.sql).then(u).catch(()=>u());return}u()}});document.addEventListener("click",async t=>{const s=t.target.closest("[data-select]");if(s){if(!ot())return;const a=s.dataset.select;e.sel[a]=s.dataset.id,e.dirty=!1,e.lastRun=null,e.consoleResult=null,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,a==="sql"&&(e.schema=[],e.audit=[],await O(e.sel.sql)),a==="knowledge"&&(e.kbHits=null,e.kbIngest=null,await D().catch($)),u();return}const n=t.target.closest("[data-act]");if(!n)return;const l=n.dataset.act,o=Number(n.dataset.i);if(l==="save-agent")return W();if(l==="save-workflow")return _t();if(l==="save-sql")return Kt();if(l==="opt-prompt")return G("prompt");if(l==="opt-rule")return G("rule",o);if(l==="opt-skill")return G("skill",o);if(l==="opt-close")return e.optimize=null,u();if(l==="opt-apply")return Gt();if(l==="test-provider")return Wt();if(l==="test-tools")return Xt();if(l==="add-tool")return x().tools.push({id:E("t_"),name:"新工具",kind:"http",method:"GET",url:"",headers:"{}",body:"",timeoutMs:1500,cacheTtlMs:0,enabled:!0}),g(),u();if(l==="del-tool")return x().tools.splice(o,1),g(),u();if(l==="open-chat")return e.chat.open=!0,e.chat.error="",u();if(l==="close-chat")return e.chat.open=!1,u();if(l==="send-chat")return bt();if(l==="add-kb")return b("/studio/knowledge","POST",{name:"新知识库",purpose:"",api:"ollama",baseUrl:"http://127.0.0.1:11434",model:"embeddinggemma-2:latest",dim:768,apiKey:"",notes:""}).then(async a=>{await A(),e.kbSel=a.knowledge?.id||e.kbSel,await D(),u()}).catch($);if(l==="save-kb")return Jt();if(l==="del-kb")return confirm("删除这个知识库？切片与向量文件都会删除。")?b(`/studio/knowledge/${encodeURIComponent(e.kbSel)}`,"DELETE").then(async()=>{e.kbSel=null,await A(),u(),m("已删除")}).catch($):void 0;if(l==="kb-ingest")return Yt();if(l==="kb-search")return Vt();if(l==="refresh-kb")return D().then(u).catch($);if(l==="kb-doc-del"){const a=n.dataset.doc;return confirm("删除这篇文档及其切片？")?b(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/delete-doc`,"POST",{docId:a}).then(async()=>{await A(),u(),m("已删除")}).catch($):void 0}if(l==="kb-reset")return confirm("清空这个知识库的全部切片？")?b(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/reset`,"POST",{}).then(async()=>{e.kbIngest=null,await A(),u(),m("已清空")}).catch($):void 0;if(l==="data-refresh")return e.dataLoaded=!1,V().then(u).catch($);if(l==="part-add"){const a=(r("#part-name").value||"").trim();return a?b("/studio/parts","POST",{partNo:(r("#part-no").value||"").trim(),name:a,cost:Number(r("#part-cost").value||0),amount:Number(r("#part-amount").value||0)}).then(i=>{e.parts=i.parts||[],u(),m("零件已添加")}).catch($):m("零件名称要填",!0)}if(l==="part-del")return confirm("删除这个零件？")?b(`/studio/parts/${n.dataset.id}`,"DELETE").then(a=>{e.parts=a.parts||[],u(),m("已删除")}).catch($):void 0;if(l==="fault-add"){const a=(r("#fault-name").value||"").trim();return a?b("/studio/faults","POST",{name:a,content:(r("#fault-content").value||"").trim(),method:(r("#fault-method").value||"").trim()}).then(i=>{e.faults=i.faults||[],u(),m("故障已添加")}).catch($):m("故障名要填",!0)}if(l==="fault-del")return confirm("删除这条故障？")?b(`/studio/faults/${n.dataset.id}`,"DELETE").then(a=>{e.faults=a.faults||[],u(),m("已删除")}).catch($):void 0;if(l==="mon-dept")return e.monNav={dept:n.dataset.id,subject:null,open:null},e.monSearch="",u();if(l==="mon-staff")return e.monNav.subject={type:"staff",id:n.dataset.id,name:n.dataset.name||"员工"},e.monNav.open=null,e.monSearch="",u();if(l==="mon-cust")return e.monNav.subject={type:"customer",id:n.dataset.id,name:n.dataset.name||"客户"},e.monNav.open=null,e.monSearch="",u();if(l==="mon-visitor")return e.monNav.subject={type:"visitor",id:n.dataset.id,name:"访客（未登录）"},e.monNav.open=null,e.monSearch="",u();if(l==="mon-back")return e.monNav.subject?e.monNav.subject=null:e.monNav.dept=null,e.monNav.open=null,u();if(l==="mon-open")return e.monNav.open=e.monNav.open===n.dataset.id?null:n.dataset.id,u();if(l==="refresh-monitor")return Z().then(u).catch($);if(l==="memory-refresh"){const a=r("#mem-agent")?.value||e.memoryAgent||"cs";return j(a).then(u).catch($)}if(l==="memory-add"){const a=(r("#mem-text")?.value||"").trim();if(!a)return m("记忆内容不能为空",!0);const i=r("#mem-agent")?.value||e.memoryAgent||"cs";return b("/studio/memory","POST",{agentId:i,text:a,scope:r("#mem-scope")?.value||"agent",owner:(r("#mem-owner")?.value||"").trim()}).then(c=>(e.memory={...e.memory||{},agent:i,items:c.items||[]},j(i))).then(u).catch($)}if(l==="memory-vis"){const a=n.closest("tr"),i=r("#mem-agent")?.value||e.memoryAgent||"cs";return b(`/studio/memory/${n.dataset.id}`,"POST",{agentId:i,scope:a?.querySelector(".mem-scope")?.value||"agent",owner:(a?.querySelector(".mem-owner")?.value||"").trim()}).then(()=>j(i)).then(u).catch($)}if(l==="memory-del"){if(!confirm("删除这条记忆？"))return;const a=r("#mem-agent")?.value||e.memoryAgent||"cs";return b(`/studio/memory/${n.dataset.id}`,"DELETE").then(()=>j(a)).then(u).catch($)}if(l==="acc-refresh")return b("/studio").then(a=>{e.doc=a.doc,u()}).catch($);if(l==="acc-add"){const a=r("#acc-dept").value,i={name:(r("#acc-name").value||"").trim(),account:(r("#acc-account").value||"").trim(),phone:(r("#acc-phone").value||"").trim(),title:(r("#acc-title").value||"").trim(),password:(r("#acc-pw").value||"").trim()||"123456"};return!i.name||!i.account?m("姓名和账号要填",!0):b(`/studio/agents/${encodeURIComponent(a)}/staff`,"POST",i).then(async c=>{e.doc=(await b("/studio")).doc,u(),m(`已录入 ${i.name}（${i.account}）`)}).catch($)}if(l==="acc-toggle"){const a=n.dataset.dept,i=n.dataset.id,c=n.dataset.enabled==="1";return b(`/studio/agents/${encodeURIComponent(a)}/staff/${encodeURIComponent(i)}/toggle`,"POST",{enabled:!c}).then(async()=>{e.doc=(await b("/studio")).doc,u(),m(c?"已停用":"已启用")}).catch($)}if(l==="acc-del")return confirm(`删除员工「${n.dataset.name}」？账号会立即失效。`)?b(`/studio/agents/${encodeURIComponent(n.dataset.dept)}/staff/${encodeURIComponent(n.dataset.id)}`,"DELETE").then(async()=>{e.doc=(await b("/studio")).doc,u(),m("已删除")}).catch($):void 0;if(l==="acc-edit")return e.staffEdit={dept:n.dataset.dept,id:n.dataset.id},u();if(l==="acc-edit-cancel")return e.staffEdit=null,u();if(l==="acc-edit-save"){const a={name:(r("#edit-name").value||"").trim(),account:(r("#edit-account").value||"").trim(),phone:(r("#edit-phone").value||"").trim(),title:(r("#edit-title").value||"").trim()};return!a.name||!a.account?m("姓名和账号要填",!0):b(`/studio/agents/${encodeURIComponent(n.dataset.dept)}/staff/${encodeURIComponent(n.dataset.id)}`,"POST",a).then(async()=>{e.doc=(await b("/studio")).doc,e.staffEdit=null,u(),m("员工资料已更新")}).catch($)}if(l==="reset-pw"){const a=prompt(`给「${n.dataset.name||"账号"}」设置新密码（至少 6 位）`,"123456");if(!a)return;if(a.length<6)return m("密码至少 6 位",!0);const c=n.dataset.kind==="customer"?`/studio/customers/${encodeURIComponent(n.dataset.id)}/password`:`/studio/agents/${encodeURIComponent(n.dataset.dept)}/staff/${encodeURIComponent(n.dataset.id)}/password`;return b(c,"POST",{password:a}).then(async()=>{e.doc=(await b("/studio")).doc,u(),m("密码已重置")}).catch($)}if(l==="add-rule")return x().rules.push({id:E("r_"),title:"",content:"",enabled:!0,tags:[]}),g(),u();if(l==="del-rule")return x().rules.splice(o,1),g(),u();if(l==="toggle-skill-edit"){const a=Number(n.dataset.i);return e.skillEdit=e.skillEdit===a?null:a,u()}if(l==="plugin-tab")return e.pluginTab=n.dataset.tab,e.skillEdit=null,u();if(l==="toggle-skill-gallery")return e.skillGallery=!e.skillGallery,u();if(l==="add-repo-skill"){const i=(r("#skill-repo-url")?.value||"").trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);return i?(x().skills.push({id:E("s_"),name:i[2],kind:"prompt",config:`来源：https://github.com/${i[1]}/${i[2]}
按仓库里的 SKILL.md / README 执行；先读说明，再按步骤做。`,enabled:!0}),g(),u()):m("填一个 GitHub 仓库地址，例如 https://github.com/anthropics/skills",!0)}if(l==="add-catalog-skill"){const a=it[Number(n.dataset.i)];return a?(x().skills.push({id:E("s_"),name:a.name,kind:"prompt",config:`来源：${a.url}
用途：${a.desc}
按该仓库 SKILL.md 的步骤执行；需要细节时先读仓库说明再动手。`,enabled:!0}),g(),u()):void 0}if(l==="refresh-local-skills")return st().catch($);if(l==="assign-local-skill"){const a=x(),i=n.dataset.path||"",c=n.dataset.name||i;if(!a||!i)return;const p="file:"+i;return a.skills.some(h=>String(h.config||"").trim()===p)?m("这个技能已经分配了"):(a.skills.push({id:E("s_"),name:c,kind:"prompt",config:p,enabled:!0}),g(),m(`已把「${c}」分配给 ${a.name}`),W().then(()=>st()))}if(l==="add-skill")return x().skills.push({id:E("s_"),name:"",kind:"prompt",config:"",enabled:!0}),g(),u();if(l==="del-skill")return x().skills.splice(o,1),g(),u();if(l==="add-step")return N().steps.push({id:E("st_"),name:"新步骤",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}),g(),u();if(l==="del-step")return N().steps.splice(o,1),g(),u();if(l==="step-up"||l==="step-down"){const a=N(),i=l==="step-up"?o-1:o+1;return i<0||i>=a.steps.length?void 0:([a.steps[o],a.steps[i]]=[a.steps[i],a.steps[o]],g(),u())}if(l==="add-agent")return e.newAgent={mode:"pick"},C();if(l==="new-agent-close")return e.newAgent=null,C();if(l==="workbench-redesign"){const a=x();return a?(e.newAgent={mode:"wizard",editAgentId:a.id,layout:a.workbench?.layout||"three-pane",modules:a.workbench?.modules||["files","editor","chat"],previewTypes:a.workbench?.previewTypes||["txt","md","png","pdf"],customExt:""},C()):void 0}if(l==="new-agent-custom")return e.newAgent={mode:"wizard",layout:"three-pane",modules:["files","editor","chat"],previewTypes:["txt","md","png","pdf"],customExt:""},C();if(l==="new-agent-back")return e.newAgent={mode:"pick"},C();if(l==="new-agent-wizard-generate")return Ft();if(l==="new-agent-preset"){const a=(e.doc.agents||[]).find(c=>c.id===n.dataset.id);if(!a)return m("预设部门不存在",!0);const i=JSON.parse(JSON.stringify(a));return i.id=E("ag_"),i.name=ct(a.name),i.staff=[],i.enabled=!0,(!i.workbench||!i.workbench.template)&&(i.workbench=ht(i.id)),e.doc.agents.push(i),e.sel.agents=i.id,e.tab="agents",e.newAgent=null,g(),u()}if(l==="add-workflow"){const a={id:E("wf_"),name:"新工作流",description:"",trigger:"手动运行",enabled:!0,steps:[{id:E("st_"),name:"第一步",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}],updatedAt:Date.now()};return e.doc.workflows.push(a),e.sel.workflows=a.id,g(),u()}if(l==="add-sql"){const a={id:E("sp_"),name:"新 SQL 项目",purpose:"",dialect:"sqlite",ddl:`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  at TEXT NOT NULL
);`,notes:`## 作用

## 怎么用

## 怎么写
`,tables:[],updatedAt:Date.now()};return e.doc.sqlProjects.push(a),e.sel.sql=a.id,e.schema=[],e.audit=[],g(),u()}if(l==="del-agent")return F("agents",x().id);if(l==="del-workflow")return F("workflows",N().id);if(l==="del-sql")return F("sql",q().id);if(l==="run-workflow")return e.dirty&&!confirm("有未保存的修改，运行时用的是已保存的版本。继续？")?void 0:dt(N().id);if(l==="run-selfcheck")return dt("wf_agent_selfcheck");if(l==="refresh-schema"){await O(q().id),r("#schema").innerHTML=U(q()),m("结构已刷新");return}if(l==="save-tables"){const a=q();return b("/studio/sql","POST",a).then(i=>{e.doc=i.doc,e.dirty=!1,m("字段说明已保存")}).catch($)}if(l==="rebuild-sql"){const a=q();if(!confirm(`重建「${a.name}」：会删除库里所有数据，只保留 DDL。继续？`))return;try{const i=await b(`/studio/sql/${a.id}/rebuild`,"POST",{});e.schema=i.tables||[],e.consoleResult=null;const c=await b(`/studio/sql/${a.id}/audit`).catch(()=>({entries:[]}));e.audit=c.entries||[],u(),m("数据库已重建")}catch(i){m(i.message,!0)}return}if(l==="col-open"){e.editCol={table:n.dataset.table,name:n.dataset.col},e.addColFor=null,I();return}if(l==="col-cancel"||l==="col-add-cancel"){e.editCol=null,e.addColFor=null,I();return}if(l==="col-add-open"){e.addColFor=n.dataset.table,e.editCol=null,I();return}if(l==="col-save"){const a=n.closest(".table-card"),i=a.querySelector(".edit-name").value.trim(),c=a.querySelector(".edit-type").value,p=a.querySelector(".edit-nn").checked,h=a.querySelector(".edit-purpose").value,f=n.dataset.table,L=n.dataset.col;if(!i)return m("字段名不能为空",!0);const v=!!e.schema.find(k=>k.name===f)?.columns.find(k=>k.name===L)?.pk;return R({action:"alter_column",table:f,column:L,new:{name:i,kind:c,notNull:p,pk:v,purpose:h}})}if(l==="col-drop"){const a=n.dataset.table,i=n.dataset.col;return confirm(`删除字段「${a}.${i}」？该列数据会丢失。`)?R({action:"drop_column",table:a,column:i}):void 0}if(l==="col-add-save"){const a=n.closest(".table-card"),i=a.querySelector(".new-name").value.trim(),c=a.querySelector(".new-type").value,p=a.querySelector(".new-nn").checked,h=a.querySelector(".new-purpose").value;return i?R({action:"add_column",table:n.dataset.table,column:{name:i,kind:c,notNull:p,pk:!1,purpose:h}}):m("字段名不能为空",!0)}if(l==="drop-table"){const a=n.dataset.table;return confirm(`删除表「${a}」？表结构和数据都会删掉。`)?R({action:"drop_table",table:a}):void 0}if(l==="table-add-open"){e.addTable=!0,e.editCol=null,e.addColFor=null,e.newTable={name:"",purpose:"",columns:[{name:"id",kind:"INTEGER",pk:!0,notNull:!1},{name:"",kind:"TEXT",pk:!1,notNull:!1}]},I();return}if(l==="table-add-cancel"){e.addTable=!1,e.newTable=null,I();return}if(l==="nt-add"){e.newTable.columns.push({name:"",kind:"TEXT",pk:!1,notNull:!1}),I();return}if(l==="nt-del"){e.newTable.columns.splice(Number(n.dataset.i),1),I();return}if(l==="table-add-save"){const a=e.newTable,i=(a?.name||"").trim(),c=(a?.columns||[]).map(p=>({...p,name:p.name.trim()})).filter(p=>p.name);return i?c.length?R({action:"add_table",table:i,purpose:a.purpose,columns:c}):m("至少要有一个字段",!0):m("表名不能为空",!0)}if(l==="exec-sql")return ut()});async function A(){const t=await b("/studio/knowledge");e.kbList=t.data||[],(!e.kbSel||!e.kbList.some(s=>s.kb.id===e.kbSel))&&(e.kbSel=e.kbList[0]?.kb.id||null),e.kbSel&&await D()}async function D(){if(!e.kbSel){e.kbDocs=[],e.kbStats={};return}const t=await b(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/docs`);e.kbDocs=t.docs||[],e.kbStats=t.stats||{}}function z(){return e.kbList.find(t=>t.kb.id===e.kbSel)||null}function Ut(){const t=z();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个知识库。每个知识库一个 SQLite 文件，存切片与向量。</div>';return}const s=t.kb,n=t.stats||e.kbStats||{},l=e.kbHits;r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${d(s.name)}</h1>
        <div class="sub">
          ${s.dim} 维 · ${d(s.model)} · ${d(s.api)} ·
          ${n.docs??e.kbStats.docs??0} 文档 /
          ${n.chunks??e.kbStats.chunks??0} 切片
        </div>
      </div>
      <div class="row">
        <button class="ghost danger" data-act="del-kb">删除库</button>
        <button class="primary" data-act="save-kb">保存配置</button>
      </div>
    </div>

    <div class="grid2">
      <div class="block">
        <header><h3>向量模型（只用于知识切片与检索）</h3><span class="hint">不参与对话；对话模型在「Agent 配置 → 对话模型接入」。不可用时退回本地哈希向量并标注来源</span></header>
        <label class="field"><span>名称</span><input id="k-name" type="text" value="${d(s.name)}" /></label>
        <label class="field" style="margin-top:8px"><span>用途</span><input id="k-purpose" type="text" value="${d(s.purpose)}" /></label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>接口</span>
            <select id="k-api">
              ${["ollama","openai","local"].map(i=>`<option value="${i}" ${s.api===i?"selected":""}>${i}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span>Base URL</span><input id="k-base" type="text" value="${d(s.baseUrl)}" placeholder="http://127.0.0.1:11434" /></label>
          <label class="field"><span>模型</span><input id="k-model" type="text" value="${d(s.model)}" placeholder="embeddinggemma-2:latest" /></label>
          <label class="field"><span>维度</span><input id="k-dim" type="number" min="64" max="3072" value="${s.dim}" /></label>
        </div>
        <label class="field" style="margin-top:8px"><span>API Key（留空表示本机 Ollama）</span><input id="k-key" type="password" value="${d(s.apiKey)}" autocomplete="off" /></label>
        <label class="field" style="margin-top:8px"><span>备注</span><textarea id="k-notes" rows="2">${d(s.notes)}</textarea></label>
        <div class="row" style="margin-top:10px">
          <button class="small danger" data-act="kb-reset">清空向量库</button>
          <span class="hint">${d(n.path||"")}</span>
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
  `;const o=(i,c,p="input")=>{const h=r(i);h&&h.addEventListener(p,()=>{c(h)})};o("#k-name",i=>s.name=i.value),o("#k-purpose",i=>s.purpose=i.value),o("#k-api",i=>s.api=i.value,"change"),o("#k-base",i=>s.baseUrl=i.value),o("#k-model",i=>s.model=i.value),o("#k-dim",i=>s.dim=Number(i.value)||768),o("#k-key",i=>s.apiKey=i.value),o("#k-notes",i=>s.notes=i.value);const a=r("#kb-search");a&&a.addEventListener("input",()=>{e.kbSearch=a.value;const i=a.value.trim().toLowerCase();let c=0;S(".kb-doc-row").forEach(h=>{const f=!i||(h.dataset.search||"").toLowerCase().includes(i);h.style.display=f?"":"none",f&&(c+=1)});const p=r("#kb-no-hit");p&&(p.style.display=i&&!c?"":"none")})}const zt=[{id:"three-pane",name:"三栏",desc:"文件树 / 编辑器 / Agent 对话"},{id:"split",name:"双栏",desc:"工作区 / 对话，适合核价与审批"},{id:"editor-first",name:"编辑器优先",desc:"图纸与报告占主区，对话收起"},{id:"board-first",name:"看板优先",desc:"订单与物流看板在前，文件在侧"}],mt=[["files","文件树"],["editor","编辑器"],["chat","Agent 对话"],["orders","订单"],["sql","SQL"],["approvals","审批"],["knowledge","知识库"],["monitor","监控"],["map","物流地图"],["terminal","终端"]],Bt=[["text","文本 / Markdown",["txt","md"]],["image","图片",["png","jpg","jpeg","webp","svg"]],["pdf","PDF · 阅读和复制",["pdf"]],["office","Office · 读写副本",["docx","xlsx","pptx"]],["data","CSV / JSON",["csv","json"]],["cad","CAD / 3D",["dwg","dxf","step","stp"]]];function ht(t){return{template:t||"custom",layout:"three-pane",modules:["files","editor","chat"],filePlugin:"builtin",previewTypes:["txt","md","png","pdf"],customExtensions:[],theme:"light",generatedBy:"fallback"}}function Qt(t){const s=e.newAgent;t.classList.remove("hidden"),t.innerHTML=`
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
            ${zt.map(n=>`<label class="wizard-choice ${s.layout===n.id?"on":""}">
              <input type="radio" name="wb-layout" value="${n.id}" ${s.layout===n.id?"checked":""} />
              <b>${n.name}</b><span>${n.desc}</span>
            </label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>2</span>功能模块</h3>
          <div class="wizard-checks">
            ${mt.map(([n,l])=>`<label><input type="checkbox" data-wb-module value="${n}" ${s.modules.includes(n)?"checked":""} /> ${l}</label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>3</span>文件预览插件</h3>
          <p class="hint">内置插件负责常见格式；要什么文件类型就勾什么，也可以在下面直接加扩展名。</p>
          <div class="wizard-checks">
            ${Bt.map(([n,l,o])=>`<label><input type="checkbox" data-wb-preview value="${o.join(",")}" ${o.some(a=>s.previewTypes.includes(a))?"checked":""} /> ${l}<small>${o.join(" / ")}</small></label>`).join("")}
          </div>
          <label class="field" style="margin-top:10px"><span>自定义扩展名（逗号分隔）</span>
            <input id="wb-custom-ext" type="text" value="${d(s.customExt||"")}" placeholder="例如：ofd, dwg, step, 7z" />
          </label>
        </section>
        <div class="wizard-note">生成后仍可在 Agent 配置页里改；文件预览插件会记录在工作台配置中。</div>
      </div>
      <div class="modal-foot">
        <button class="ghost" data-act="new-agent-back">返回预设</button>
        <span class="grow"></span>
        <button class="primary" data-act="new-agent-wizard-generate">管理员 Agent 生成并创建</button>
      </div>
    </div>`}async function Ft(){const t=document.querySelector('input[name="wb-layout"]:checked')?.value||"three-pane",s=S("[data-wb-module]:checked").map(o=>o.value),n=S("[data-wb-preview]:checked").flatMap(o=>o.value.split(",")),l=(r("#wb-custom-ext")?.value||"").split(/[,，\s]+/).map(o=>o.trim().replace(/^\./,"").toLowerCase()).filter(Boolean);if(!s.length)return m("至少选一个功能模块",!0);try{const o=await b("/studio/workbench/generate","POST",{layout:t,modules:s,previewTypes:n,customExtensions:l,theme:"light"});if(e.newAgent?.editAgentId){const c=e.doc.agents.find(p=>p.id===e.newAgent.editAgentId);if(!c)throw new Error("当前 Agent 不存在");return c.workbench=o.workbench,e.newAgent=null,g(),u(),m("工作台已重新生成"),W()}const a=(e.doc.agents||[]).find(c=>c.id!=="admin")||{},i=JSON.parse(JSON.stringify(a));i.id=E("ag_"),i.name=ct("新 Agent"),i.role="",i.systemPrompt="",i.enabled=!0,i.rules=[],i.skills=[],i.staff=[],i.tools=[],i.workbench=o.workbench,i.provider&&(i.provider.apiKey=""),e.doc.agents.push(i),e.sel.agents=i.id,e.tab="agents",e.newAgent=null,g(),u(),m("管理员 Agent 已生成工作台")}catch(o){m(o.message,!0)}}function C(){const t=r("#modal");if(t){if(e.newAgent){if(e.newAgent.mode==="wizard")return Qt(t);const s=(e.doc.agents||[]).filter(n=>n.id!=="admin");t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card preset-modal">
        <header class="modal-head">
          <div><h2>新建 Agent</h2><span class="hint">先选一个部门预设，或从空白 Agent 开始</span></div>
          <span class="grow"></span>
          <button class="ghost" data-act="new-agent-close">关闭</button>
        </header>
        <div class="modal-body">
          <div class="preset-grid">
            ${s.map(n=>`<button class="preset-card" data-act="new-agent-preset" data-id="${d(n.id)}" type="button">
                  <span class="preset-mark">${d((n.name||"A").slice(0,1))}</span>
                  <b>${d(n.name)}</b>
                  <span>${d(n.role||"未写职能")}</span>
                  <em>${n.rules.length} 规则 · ${n.skills.length} 技能 · ${n.tools?.length||0} 工具</em>
                  <small>工作台：${d(n.workbench?.layout||"三栏")} · ${(n.workbench?.modules||[]).length||0} 个模块 · ${(n.workbench?.previewTypes||[]).length||0} 种预览</small>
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
      </div>`;return}if(e.optimize){const s=e.optimize;t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card">
        <header class="modal-head">
          <h2>加工结果 · ${s.kind==="rule"?"规则":s.kind==="skill"?"技能":"提示词"}</h2>
          <span class="hint">${d(s.provider)} · ${s.ms} ms · 评分 ${s.scoreBefore} → ${s.scoreAfter}</span>
          <span class="grow"></span>
          <button class="ghost" data-act="opt-close">关闭</button>
          <button class="primary" data-act="opt-apply">应用到表单</button>
        </header>
        <div class="modal-body grid2">
          <div class="block"><header><h3>原文</h3></header><pre class="mono opt-pre">${d(s.before||"（空）")}</pre></div>
          <div class="block"><header><h3>加工后（可再改）</h3></header>
            <textarea id="opt-after" class="opt-after" rows="16">${d(s.after)}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          ${s.notes.map(l=>`<span class="chip">${d(l)}</span>`).join("")}
        </div>
      </div>`;const n=r("#opt-after");n&&n.addEventListener("input",()=>e.optimize.after=n.value);return}if(e.chat.open){const s=x();t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card chat-card">
        <header class="modal-head">
          <h2>试运行 · ${d(s?s.name:"")}</h2>
          <span class="hint">提示词 + 规则 + 技能 + 检索片段 + 工具结果 → 供应商</span>
          <span class="grow"></span>
          <button class="ghost" data-act="close-chat">关闭</button>
        </header>
        <div class="chat-log" id="chat-log">
          ${e.chat.messages.length?e.chat.messages.map(o=>{if(o.role==="user")return`<div class="msg me">${d(o.content)}</div>`;const a=o.meta||{};return`<div class="msg bot ${o.error?"err":""}">
                      <div class="msg-body">${d(o.content)}</div>
                      ${a.sources?.length?`<div class="msg-meta">来源：${a.sources.map(i=>`<span class="chip">${d(i.title)} · ${Number(i.score).toFixed(3)}</span>`).join("")}</div>`:""}
                      ${a.tools?.length?`<div class="msg-meta">工具：${a.tools.map(i=>`<span class="chip ${i.ok?"":"bad"}">${d(i.name)} · ${i.ms} ms${i.cached?" · 缓存":""}</span>`).join("")}</div>`:""}
                      ${a.provider?`<div class="msg-meta">${a.provider.used?"模型":"兜底"} · ${d(a.provider.model)} · ${a.latencyMs||0} ms · 上下文 ${a.contextChars||0} 字</div>`:""}
                    </div>`}).join(""):'<div class="empty">问一句试试：矿卡 10L 怎么选？</div>'}
          ${e.chat.loading?'<div class="msg bot"><div class="msg-body muted">思考中…</div></div>':""}
        </div>
        <div class="chat-input">
          <textarea id="chat-input" rows="2" placeholder="Ctrl+Enter 发送">${d(e.chat.draft)}</textarea>
          <button class="primary" data-act="send-chat" ${e.chat.loading?"disabled":""}>发送</button>
        </div>
      </div>`;const n=r("#chat-input");n&&(n.addEventListener("input",()=>e.chat.draft=n.value),n.addEventListener("keydown",o=>{o.key==="Enter"&&(o.ctrlKey||o.metaKey)&&(o.preventDefault(),bt())}),n.focus());const l=r("#chat-log");l&&(l.scrollTop=l.scrollHeight);return}t.classList.add("hidden"),t.innerHTML=""}}async function G(t,s=-1){const n=x();if(!n)return;let l="";t==="prompt"?l=n.systemPrompt:t==="rule"?l=n.rules[s]?.content||n.rules[s]?.title||"":l=n.skills[s]?.config||n.skills[s]?.name||"";try{m("加工中…");const a=(await b("/studio/optimize","POST",{kind:t,text:l,agentId:n.id,provider:n.provider})).result;e.optimize={...a,kind:t,index:s},u()}catch(o){m(o.message,!0)}}function Gt(){const t=e.optimize,s=x();!t||!s||(t.kind==="prompt"&&(s.systemPrompt=t.after),t.kind==="rule"&&s.rules[t.index]&&(s.rules[t.index].content=t.after),t.kind==="skill"&&s.skills[t.index]&&(s.skills[t.index].config=t.after),e.optimize=null,g(),u(),m("已应用，记得保存 Agent"))}async function Wt(){const t=x(),s=r("#prov-result");if(!(!t||!s)){s.textContent="测试中…";try{const l=(await b(`/studio/agents/${t.id}/provider/test`,"POST",{provider:t.provider})).result;s.textContent=l.ok?`连接正常 · ${l.ms} ms · ${l.model}`:`失败：${l.error}`,s.className=l.ok?"hint ok":"hint bad"}catch(n){s.textContent=`失败：${n.message}`,s.className="hint bad"}}}async function Xt(){const t=x(),s=r("#tool-out");if(!t||!s)return;const n=(r("#tool-input")?.value||"").trim();s.textContent="执行中…";try{const o=(await b(`/studio/agents/${t.id}/tools/run`,"POST",{input:n,tools:t.tools})).tools||[];s.innerHTML=o.map(i=>`<span class="chip ${i.ok?"":"bad"}">${d(i.name)} · ${i.status||"-"} · ${i.ms} ms${i.cached?" · 缓存":""}</span>`).join(" "),e.toolRuns=o;const a=o[0];a&&(s.innerHTML+=`<pre class="mono" style="white-space:pre-wrap;margin:6px 0 0">${d(a.body||a.error)}</pre>`)}catch(l){s.textContent=`失败：${l.message}`}}async function bt(){const t=x();if(!t||e.chat.loading)return;const s=(e.chat.draft||"").trim();if(s){e.chat.messages.push({role:"user",content:s}),e.chat.draft="",e.chat.loading=!0,u();try{const n=await b(`/studio/agents/${t.id}/chat`,"POST",{message:s});e.chat.messages.push({role:"assistant",content:n.answer,meta:n})}catch(n){e.chat.messages.push({role:"assistant",content:`请求失败：${n.message}`,error:!0})}e.chat.loading=!1,u()}}async function Jt(){const t=z()?.kb;if(t)try{await b("/studio/knowledge","POST",t),await A(),u(),m("知识库已保存")}catch(s){m(s.message,!0)}}async function Yt(){const t=z()?.kb;if(!t)return;const s=(r("#k-title")?.value||"").trim(),n=(r("#k-text")?.value||"").trim();if(!n)return m("正文不能为空",!0);const l=Number(r("#k-max")?.value)||600,o=Number(r("#k-overlap")?.value)||80;try{m("切片与嵌入中…");const a=await b(`/studio/knowledge/${encodeURIComponent(t.id)}/ingest`,"POST",{title:s||"未命名文档",text:n,maxChars:l,overlap:o,allowFallback:!0});e.kbIngest=`已入库 ${a.result.chunks} 片 / ${a.result.dim} 维 · ${a.result.source} · ${a.result.ms} ms`,await A(),u(),m(`已入库 ${a.result.chunks} 片，共 ${e.kbStats.chunks||0} 片`)}catch(a){m(a.message,!0)}}async function Vt(){const t=z()?.kb;if(!t)return;const s=(r("#k-query")?.value||"").trim();if(!s)return m("检索词不能为空",!0);const n=Number(r("#k-topk")?.value)||4;try{const l=await b(`/studio/knowledge/${encodeURIComponent(t.id)}/search`,"POST",{query:s,topK:n,allowFallback:!0});e.kbHits=l.hits||[],u()}catch(l){m(l.message,!0)}}vt();
