const e={doc:null,tab:"overview",sel:{agents:null,workflows:null,sql:null},newAgent:null,schema:[],audit:[],editCol:null,addColFor:null,addTable:!1,newTable:null,consoleSql:null,consoleResult:null,lastRun:null,kbList:[],kbSel:null,kbDocs:[],kbStats:{},kbHits:null,optimize:null,chat:{open:!1,messages:[],loading:!1,draft:"",error:""},kbIngest:null,monitor:null,pluginTab:"skills",skillEdit:null,localSkills:null,monNav:{dept:null,subject:null,open:null},memory:null,memoryAgent:null,parts:[],faults:[],dataLoaded:!1,staffEdit:null,desk:null,deskPane:"account",deskChat:null,deskMonSearch:"",dirty:!1},r=(t,n=document)=>n.querySelector(t),E=(t,n=document)=>Array.from(n.querySelectorAll(t)),Z={task:"任务",approval:"审批",auto:"自动",handoff:"交接",sql:"SQL 写入"},st={prompt:"提示词",tool:"工具",sql:"SQL",http:"HTTP",other:"其他"},tt={ok:"完成",paused:"等待审批",failed:"失败"},et={ok:"green",paused:"amber",failed:"red"},l=t=>String(t??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),ct=[{name:"docx",desc:"Word 文档：读、改、批注、保留格式",url:"https://github.com/anthropics/skills/tree/main/skills/docx"},{name:"ppt",desc:"PPT：建页、套模板、图表与自动排版",url:"https://github.com/anthropics/skills/tree/main/skills/pptx"},{name:"excel",desc:"Excel：公式、格式、数据分析与图表",url:"https://github.com/anthropics/skills/tree/main/skills/xlsx"},{name:"sql",desc:"只读 SQL：查询、EXPLAIN、索引与迁移",url:"https://github.com/23blocks-OS/agentic-sql"}],q=t=>t+Math.random().toString(36).slice(2,7)+Date.now().toString(36).slice(-3),j=t=>t?new Date(t).toLocaleString("zh-CN",{hour12:!1}):"—";function v(t,n=!1){const s=r("#toast");s.textContent=t,s.className="toast show"+(n?" err":""),clearTimeout(v._t),v._t=setTimeout(()=>s.className="toast",2600)}function w(t){v(t.message,!0)}function z(t){return[["agent","部门共用"],["global","全局"],["owner","指定个人"]].map(([n,s])=>`<option value="${n}"${t===n?" selected":""}>${s}</option>`).join("")}function K(t,n,s,d){return`
      <h3>${t}</h3>
      <button class="primary add" data-act="${n}">${s}</button>
      <div class="list">${d.map(o=>`
        <button class="item ${o.active?"active":""}"
                data-select="${o.kind}" data-id="${l(o.id)}">
          <b>${o.title}</b>
          <span>${o.sub}</span>
        </button>`).join("")}</div>`}function $(){e.dirty=!0}function _(){return e.dirty?confirm("当前有未保存的修改，切换会丢失。继续吗？"):!0}async function f(t,n="GET",s){const d=await fetch("/api/v1"+t,{method:n,headers:s?{"Content-Type":"application/json"}:void 0,body:s?JSON.stringify(s):void 0});let o=null;try{o=await d.json()}catch{o={error:"bad_json",message:"服务端返回的不是 JSON"}}if(!d.ok)throw new Error(o.message||o.error||"请求失败 "+d.status);return o}async function gt(){try{const t=await fetch("/api/v1/health").then(n=>n.json());r("#health").innerHTML=`<b>●</b> SQLite · ${l(t.version)} · ${l(t.accel_backend||"").slice(0,18)}…`}catch{r("#health").textContent="内核未连接"}try{const t=await f("/studio");e.doc=t.doc,e.sel.agents=e.doc.agents[0]?.id||null,e.sel.workflows=e.doc.workflows[0]?.id||null,e.sel.sql=e.doc.sqlProjects[0]?.id||null,await N().catch(()=>{}),u(),e.sel.sql&&await R(e.sel.sql),u()}catch(t){console.error(t),r("#panel").innerHTML=`<div class="callout warn">读取工作台失败：${l(t.message)}<pre style="white-space:pre-wrap;font-size:11px">${l(t.stack||"")}</pre></div>`}}function S(){return e.doc.agents.find(t=>t.id===e.sel.agents)||null}function P(){return e.doc.workflows.find(t=>t.id===e.sel.workflows)||null}function A(){return e.doc.sqlProjects.find(t=>t.id===e.sel.sql)||null}function rt(t){const n=new Set((e.doc.agents||[]).map(d=>d.name));if(!n.has(t))return t;let s=2;for(;n.has(`${t} ${s}`);)s+=1;return`${t} ${s}`}function nt(t){return'<option value="">未分配</option>'+e.doc.agents.map(n=>`<option value="${l(n.id)}" ${n.id===t?"selected":""}>${l(n.name)}</option>`).join("")}function $t(t){return'<option value="">选择 SQL 项目</option>'+e.doc.sqlProjects.map(n=>`<option value="${l(n.id)}" ${n.id===t?"selected":""}>${l(n.name)}</option>`).join("")}function u(){switch(E("#tabs .tab").forEach(n=>n.classList.toggle("active",n.dataset.tab===e.tab)),r(".layout").classList.toggle("solo",e.tab==="overview"||e.tab==="runs"||e.tab==="monitor"||e.tab==="data"||e.tab==="matrix"||e.tab==="accounts"||e.tab==="staff"),yt(),e.tab){case"agents":pt();break;case"workflows":xt();break;case"sql":It();break;case"data":_t();break;case"matrix":Ot();break;case"accounts":Dt();break;case"staff":Rt();break;case"knowledge":Qt();break;case"runs":Mt();break;case"monitor":Kt();break;case"memory":Ut();break;default:wt()}H()}function yt(){const t=r("#sidebar");e.tab==="agents"?t.innerHTML=K("部门 Agent","add-agent","+ 新建 Agent",e.doc.agents.map(n=>({kind:"agents",id:n.id,active:n.id===e.sel.agents,title:`<span class="dot ${n.enabled?"":"off"}"></span>${l(n.name)}`,sub:`${l(n.role||"未写职能")} · ${n.rules.length} 规则 · ${n.skills.length} 技能`}))):e.tab==="workflows"?t.innerHTML=K("工作流","add-workflow","+ 新建工作流",e.doc.workflows.map(n=>({kind:"workflows",id:n.id,active:n.id===e.sel.workflows,title:`<span class="dot ${n.enabled?"":"off"}"></span>${l(n.name)}`,sub:`${n.steps.length} 步 · ${l(n.trigger||"无触发条件")}`}))):e.tab==="knowledge"?t.innerHTML=K("向量知识库","add-kb","+ 新建知识库",e.kbList.map(n=>({kind:"knowledge",id:n.kb.id,active:n.kb.id===e.kbSel,title:l(n.kb.name),sub:`${n.stats?.docs||0} 文档 · ${n.stats?.chunks||0} 切片 · ${n.kb.dim} 维`}))):e.tab==="sql"?t.innerHTML=K("SQL 项目","add-sql","+ 新建 SQL 项目",e.doc.sqlProjects.map(n=>({kind:"sql",id:n.id,active:n.id===e.sel.sql,title:l(n.name),sub:`${l(n.dialect||"sqlite")} · ${l(n.purpose||"未写用途")}`}))):t.innerHTML=""}function wt(){const t=e.doc,n=t.agents.reduce((a,i)=>a+i.rules.length,0),s=t.agents.reduce((a,i)=>a+i.skills.length,0),d=t.workflows.reduce((a,i)=>a+i.steps.length,0),o=t.runs.slice(0,5);r("#panel").innerHTML=`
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
      <div class="stat"><b>${s}</b><span>技能 skill</span></div>
      <div class="stat"><b>${t.workflows.length} / ${d}</b><span>工作流 / 步骤</span></div>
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
            <span class="tag ${et[a.status]}">${tt[a.status]||a.status}</span>
            <b>${l(a.workflowName)}</b>
            <time>${j(a.at)}</time>
            <span class="grow"></span>
            <span class="tag">${a.steps.length} 步 · 写入 ${a.writes} 行</span>
          </header>
          <div class="run-steps">${a.steps.map(i=>`<div class="step-line"><span class="st tag ${i.status==="ok"?"green":i.status==="waiting"?"amber":"red"}">${l(i.status)}</span><span>${l(i.name)}</span><span class="grow"></span><span class="muted">${l(i.detail).slice(0,80)}</span></div>`).join("")}</div>
        </div>`).join(""):'<div class="empty">还没有运行记录。点右上角「运行自检工作流」。</div>'}
    </div>
  `}async function lt(){const t=await f("/studio/skills/local");e.localSkills=t.data||[],u()}function pt(){const t=S();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个 Agent。</div>';return}const n=t.workbench||vt(t.id),s=(n.previewTypes||[]).slice(0,8),d=s.map((a,i)=>`报价单-${i+1}.${a}`);r("#panel").innerHTML=`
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
        <span class="hint">${l(n.template)} · ${l(n.layout)} · ${l(n.filePlugin)} 文件插件</span>
        <span class="grow"></span>
        <button class="small ghost" data-act="workbench-redesign">重新生成</button>
      </header>
      <div class="wb-chips">
        ${(n.modules||[]).map(a=>`<span class="tag">${l((bt.find(i=>i[0]===a)||[a,a])[1])}</span>`).join("")}
        <span class="tag blue">${(n.previewTypes||[]).length} 种文件预览</span>
      </div>
      <div class="wb-shell ${l(n.layout)}">
        ${(n.modules||[]).includes("files")?`<aside class="wb-files"><b>文件</b>${d.map((a,i)=>`<div class="${i===0?"on":""}">${l(a)}</div>`).join("")}</aside>`:""}
        <main class="wb-editor">
          <div class="wb-file-title">${l(d[0]||"工作台")}</div>
          <div class="wb-preview">
            <span class="tag green">预览插件 · ${l(n.filePlugin)}</span>
            <b>${l(s[0]||"txt")}</b>
            <p>${(n.modules||[]).includes("editor")?"编辑器与文件预览已按工作台配置装载。":"该工作台未启用编辑器，仅保留文件与对话。"}</p>
          </div>
        </main>
        ${(n.modules||[]).includes("chat")?'<aside class="wb-chat"><b>Agent</b><div>这个文件按公司模板检查了吗？</div><div class="me">已检查：字段齐全，可以接手。</div></aside>':""}
      </div>
      <div class="wb-foot">
        <span>文件预览：${(n.previewTypes||[]).map(a=>`<span class="chip">${l(a)}</span>`).join("")||"未配置"}</span>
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
              <input class="t-id" type="text" style="width:150px" value="${l(a.id)}" placeholder="标识，如 orders.lookup" />
              <input class="t-name" type="text" style="width:140px" value="${l(a.name)}" placeholder="名称" />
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
              <label class="field"><span>URL / 内置标识</span><input class="t-url" type="text" ${a.kind==="builtin"?"readonly":""} value="${l(a.url)}" placeholder="内置：orders.lookup / catalog.search / clock；HTTP：https://..." /></label>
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
不承诺库存外的交期">${l((t.rules||[]).map(a=>a.content).filter(Boolean).join(`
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
                    <div class="plugin-main"><div class="plugin-name">${l(a.title||a.name)}
                      <span class="tag">${l(a.path)}</span>
                      ${i?'<span class="tag green">已分配</span>':""}
                    </div>
                    <div class="plugin-desc">${l(a.desc||"没有说明")}${(a.assignedAgents||[]).length?` · 已被 ${a.assignedAgents.length} 个 Agent 使用`:""}</div></div>
                    <button class="small ${i?"ghost":"primary"}" data-act="assign-local-skill" data-path="${l(a.path)}" data-name="${l(a.title||a.name)}" ${i?"disabled":""}>${i?"已分配":"分配给当前 Agent"}</button>
                  </div>`}).join(""):'<p class="muted small" style="margin:8px 0 0">文件夹还是空的。新建 kernel/var/skills/名称/SKILL.md 后刷新。</p>'}
      </div>
      ${e.skillGallery?`<div class="card" style="margin-bottom:10px">
              <div class="sub" style="margin-bottom:8px">GitHub 技能库（anthropics/skills）</div>
              <div class="skill-gallery">
                ${ct.map((a,i)=>`<div class="skill-card">
                    <div class="skill-card-head"><b>${l(a.name)}</b><span class="grow"></span>
                      <button class="small primary" data-act="add-catalog-skill" data-i="${i}">添加</button>
                    </div>
                    <div class="skill-card-desc">${l(a.desc)}</div>
                    <a class="skill-card-src" href="${l(a.url)}" target="_blank" rel="noopener" title="${l(a.url)}">GitHub ↗</a>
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
              <div class="plugin-name">${l(a.name||"未命名技能")}
                <span class="tag">${st[a.kind]||a.kind}</span>
                <span class="tag ${a.enabled?"green":"red"}">${a.enabled?"启用":"停用"}</span>
              </div>
              <div class="plugin-desc">${l(String(a.config||"").split(`
`)[0].slice(0,160))||"没写说明"}</div>
            </div>
            <button class="small" data-act="toggle-skill-edit" data-i="${i}">${e.skillEdit===i?"收起":"编辑"}</button>
            <button class="ghost danger small" data-act="del-skill" data-i="${i}">删除</button>
          </div>
          ${e.skillEdit===i?`<div class="card skill-editor" data-i="${i}" style="margin:0 0 10px">
                  <div class="row wrap">
                    <input class="s-name" type="text" style="flex:1 1 180px" value="${l(a.name)}" placeholder="技能名，例如：选型速查" />
                    <select class="s-kind" style="width:120px">${Object.entries(st).map(([c,p])=>`<option value="${c}" ${a.kind===c?"selected":""}>${p}</option>`).join("")}</select>
                    <label class="row"><input class="s-enabled" type="checkbox" ${a.enabled?"checked":""} /> 启用</label>
                    <button class="small" data-act="opt-skill" data-i="${i}">生成 / 优化</button>
                  </div>
                  <textarea class="s-config" rows="4" style="margin-top:8px" placeholder="本地技能写 file:sql/SKILL.md；纯提示词直接写怎么用：输入 → 输出">${l(a.config)}</textarea>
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
          ${e.kbList.length?e.kbList.map(a=>`<label class="row" style="margin-right:14px"><input type="checkbox" class="kb-bind" value="${l(a.kb.id)}" ${t.context.knowledgeIds.includes(a.kb.id)?"checked":""} /> ${l(a.kb.name)}</label>`).join(""):'<span class="muted">还没有知识库，去「知识库」页新建。</span>'}
        </div>
      </div>
    </div>

        <div class="block">
      <header><h3>试运行</h3><span class="hint">带上提示词、规则、技能、检索上下文、工具结果，再调供应商</span>
        <span class="grow"></span>
        <button class="primary small" data-act="open-chat">打开对话</button>
      </header>
    </div>
  `;const o=(a,i,c="input")=>{const p=r(a);p&&p.addEventListener(c,()=>{i(p),$()})};o("#a-name",a=>t.name=a.value),o("#a-role",a=>t.role=a.value),o("#a-model",a=>t.model=a.value),o("#a-temp",a=>t.temperature=Number(a.value)||0),o("#a-prompt",a=>t.systemPrompt=a.value),o("#a-enabled",a=>t.enabled=a.checked,"change"),o("#a-rules",a=>{const i=a.value;if(!i.trim()){t.rules=[];return}const c=t.rules[0]||{id:"r_main",title:"规则",enabled:!0,tags:[]};t.rules=[{...c,title:c.title||"规则",enabled:!0,content:i}]}),E("#skills .skill-editor").forEach(a=>{const i=Number(a.dataset.i),c=t.skills[i];c&&(a.querySelector(".s-name").addEventListener("input",p=>{c.name=p.target.value,$()}),a.querySelector(".s-kind").addEventListener("change",p=>{c.kind=p.target.value,$()}),a.querySelector(".s-config").addEventListener("input",p=>{c.config=p.target.value,$()}),a.querySelector(".s-enabled").addEventListener("change",p=>{c.enabled=p.target.checked,$()}))}),o("#p-vendor",a=>{t.provider.vendor=a.value;const c={ollama:{base:"http://127.0.0.1:11434",model:"gemma4:kb"},deepseek:{base:"https://api.deepseek.com/v1",model:"deepseek-chat"},openai:{base:"https://api.openai.com/v1",model:"gpt-4o-mini"}}[a.value];c&&(t.provider.baseUrl=c.base,t.provider.model=c.model,r("#p-base").value=c.base,r("#p-model").value=c.model),$()},"change"),o("#p-base",a=>t.provider.baseUrl=a.value),o("#p-model",a=>t.provider.model=a.value),o("#p-key",a=>t.provider.apiKey=a.value),o("#p-temp",a=>t.provider.temperature=Number(a.value)||0),o("#p-max",a=>t.provider.maxTokens=Number(a.value)||512),o("#p-timeout",a=>t.provider.timeoutMs=Number(a.value)||2e4),o("#a-context",a=>t.context.instructions=a.value),o("#c-topk",a=>t.context.topK=Number(a.value)||4),o("#c-max",a=>t.context.maxChars=Number(a.value)||2400),E(".kb-bind").forEach(a=>a.addEventListener("change",()=>{t.context.knowledgeIds=E(".kb-bind").filter(i=>i.checked).map(i=>i.value),$()})),E("#tools .card").forEach((a,i)=>{const c=t.tools[i];if(!c)return;const p=(h,m,L="input")=>{const T=a.querySelector(h);T&&T.addEventListener(L,()=>{m(T),$()})};p(".t-id",h=>c.id=h.value),p(".t-name",h=>c.name=h.value),p(".t-kind",h=>c.kind=h.value,"change"),p(".t-method",h=>c.method=h.value,"change"),p(".t-url",h=>c.url=h.value),p(".t-timeout",h=>c.timeoutMs=Number(h.value)||1500),p(".t-ttl",h=>c.cacheTtlMs=Number(h.value)||0),p(".t-enabled",h=>c.enabled=h.checked,"change")})}function kt(t){return Object.entries(Z).map(([n,s])=>`<option value="${n}" ${t===n?"selected":""}>${s}</option>`).join("")}function B(t){const n=(e.doc.agents||[]).find(s=>s.id===t);return n?n.name:t||"未设置"}function dt(t,n){const s=t.steps[n+1];return s?s.agentId:t.steps[n]?.agentId||""}function xt(){const t=P();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个工作流。</div>';return}r("#panel").innerHTML=`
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
        ${t.steps.map((s,d)=>`
        <div class="card step" data-i="${d}">
          <div class="step-head">
            <span class="idx">${d+1}</span>
            <input class="s-name" type="text" value="${l(s.name)}" placeholder="步骤名" />
            <select class="s-kind">${kt(s.kind)}</select>
            <select class="s-agent">${nt(s.agentId)}</select>
            <label class="row"><input class="s-approval" type="checkbox" ${s.approval?"checked":""} /> 需审批</label>
            <span class="grow"></span>
            <button class="ghost small" data-act="step-up" data-i="${d}" ${d===0?"disabled":""}>↑</button>
            <button class="ghost small" data-act="step-down" data-i="${d}" ${d===t.steps.length-1?"disabled":""}>↓</button>
            <button class="ghost danger small" data-act="del-step" data-i="${d}">删除</button>
          </div>
          <textarea class="s-instructions" rows="2" style="margin-top:8px" placeholder="工作内容：这一步具体做什么、边界在哪">${l(s.instructions)}</textarea>
          <div class="grid3" style="margin-top:8px">
            <label class="field"><span>输入</span><input class="s-inputs" type="text" value="${l(s.inputs)}" /></label>
            <label class="field"><span>输出</span><input class="s-outputs" type="text" value="${l(s.outputs)}" /></label>
            <label class="field"><span>SLA</span><input class="s-sla" type="text" value="${l(s.sla)}" /></label>
          </div>
          <div class="sqlbox ${s.kind==="sql"?"":"hidden"}">
            <div class="row wrap" style="margin-bottom:8px">
              <span class="tag blue">Agent 写入</span>
              <select class="s-project" style="width:220px">${$t(s.sqlProjectId)}</select>
              <span class="muted" style="font-size:12px">支持占位符 {{run_id}} {{at}} {{order_id}} {{customer}} {{amount}}</span>
            </div>
            <textarea class="s-sql code" rows="4" placeholder="INSERT INTO ...">${l(s.sql)}</textarea>
          </div>
          <details class="handoff-box">
            <summary>
              <b>交接</b>
              <span class="tag">→ ${l(B(s.handoffTo||dt(t,d)))}</span>
              <span class="muted small">${(s.handoffRequired||"").split(`
`).filter(Boolean).length} 项必交 · ${(s.handoffAccept||"").split(`
`).filter(Boolean).length} 条接收标准</span>
            </summary>
            <div class="handoff-grid">
              <label class="field"><span>交接给</span>
                <select class="s-handoff-to">${nt(s.handoffTo||dt(t,d))}</select>
              </label>
              <label class="field"><span>交接说明</span>
                <input class="s-handoff-note" type="text" value="${l(s.handoffNote)}" placeholder="为什么交、交完下一步做什么" />
              </label>
              <label class="field"><span>A 必须提交（每行：key|中文名）</span>
                <textarea class="s-handoff-required" rows="4" placeholder="customer|客户
model|机型
displacement|排量">${l(s.handoffRequired)}</textarea>
              </label>
              <label class="field"><span>B 接收标准（每行：key / key>0 / key=值 / key~包含）</span>
                <textarea class="s-handoff-accept" rows="4" placeholder="customer
model
displacement>0">${l(s.handoffAccept)}</textarea>
              </label>
            </div>
            <div class="handoff-test">
              <div class="row wrap" style="margin-bottom:6px">
                <span class="small muted">交接自检：按 A 的必交内容填，B 按标准自动检查。</span>
                <span class="grow"></span>
                <button class="small primary" data-act="test-handoff" data-i="${d}">提交给接收方检查</button>
              </div>
              <div class="ho-fields">${Lt(s.handoffRequired)}</div>
              <div class="row wrap" style="margin-top:8px">
                <input class="s-ho-order" type="text" placeholder="可选：填账单ID，从任意订单带入客户/金额" />
                <button class="small" data-act="fill-handoff" data-i="${d}" type="button">从订单带入</button>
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
  `;const n=(s,d,o="input")=>{const a=r(s);a&&a.addEventListener(o,()=>{d(a),$()})};n("#w-name",s=>t.name=s.value),n("#w-trigger",s=>t.trigger=s.value),n("#w-desc",s=>t.description=s.value),n("#w-enabled",s=>t.enabled=s.checked,"change"),E("#steps .step").forEach((s,d)=>{const o=t.steps[d];s.querySelector(".s-name").addEventListener("input",m=>{o.name=m.target.value,$()}),s.querySelector(".s-kind").addEventListener("change",m=>{o.kind=m.target.value,$(),s.querySelector(".sqlbox").classList.toggle("hidden",o.kind!=="sql")}),s.querySelector(".s-agent").addEventListener("change",m=>{o.agentId=m.target.value,$()}),s.querySelector(".s-approval").addEventListener("change",m=>{o.approval=m.target.checked,$()}),s.querySelector(".s-instructions").addEventListener("input",m=>{o.instructions=m.target.value,$()}),["inputs","outputs","sla"].forEach(m=>{s.querySelector(".s-"+m).addEventListener("input",T=>{o[m]=T.target.value,$()})});const a=s.querySelector(".s-project");a&&a.addEventListener("change",m=>{o.sqlProjectId=m.target.value,$()});const i=s.querySelector(".s-sql");i&&i.addEventListener("input",m=>{o.sql=m.target.value,$()});const c=s.querySelector(".s-handoff-to");c&&c.addEventListener("change",m=>{o.handoffTo=m.target.value,$()}),["handoffNote","handoffRequired","handoffAccept"].forEach(m=>{const L=s.querySelector(".s-"+m.replace(/[A-Z]/g,T=>"-"+T.toLowerCase()));L&&L.addEventListener("input",T=>{o[m]=T.target.value,$()})});const p=s.querySelector('[data-act="test-handoff"]');p&&p.addEventListener("click",()=>St(t,d,s));const h=s.querySelector('[data-act="fill-handoff"]');h&&h.addEventListener("click",()=>Tt(s))}),Et(t.id),e.lastRun&&setTimeout(()=>{document.querySelector("#run-result")?.scrollIntoView({behavior:"smooth",block:"center"})},80)}function Lt(t){const n=String(t||"").split(`
`).map(s=>s.trim()).filter(s=>s&&!s.startsWith("#"));return n.length?n.map(s=>{const[d,...o]=s.split("|"),a=(o.join("|")||d).trim();return`<label class="field"><span>${l(a)}</span><input class="ho-input" data-key="${l(d.trim())}" placeholder="请输入${l(a)}" /></label>`}).join(""):'<p class="muted small">这一步没有必交字段，可直接提交补充说明。</p>'}async function Tt(t,n){const s=t.querySelector(".s-ho-order"),d=t.querySelector(".ho-result"),o=(s?.value||"").trim();if(!o){d&&(d.innerHTML='<div class="ho-verdict bad"><b>先填账单ID</b><span>例如 b20261126102000。</span></div>');return}try{const i=((await f("/me/orders")).data||[]).find(p=>[p.billId,p.id,p.orderId].filter(Boolean).includes(o));if(!i)throw new Error(`没有找到账单 ${o}`);const c={billId:i.billId||i.id,orderId:i.id,customer:i.customer,amount:i.amount,qty:i.qty,model:i.productName||i.product,dueAt:i.dueAt?String(i.dueAt).slice(0,10):""};t.querySelectorAll(".ho-input").forEach(p=>{const h=c[p.dataset.key];h!=null&&String(h).trim()!==""&&(p.value=h)})}catch(a){d&&(d.innerHTML=`<div class="ho-verdict bad"><b>带入失败</b><span>${l(a.message)}</span></div>`)}}async function St(t,n,s){const d=t.steps[n],o=s.querySelector(".ho-result"),a={};s.querySelectorAll(".ho-input").forEach(c=>{const p=c.dataset.key,h=(c.value||"").trim();p&&h&&(a[p]=h)}),(s.querySelector(".s-handoff-payload")?.value||"").split(`
`).forEach(c=>{const p=c.trim();if(!p||!p.includes("="))return;const h=p.slice(0,p.indexOf("=")).trim(),m=p.slice(p.indexOf("=")+1).trim();h&&m&&(a[h]=m)}),o&&(o.innerHTML='<span class="muted small">接收方检查中…</span>');try{const c=await f(`/studio/workflows/${encodeURIComponent(t.id)}/handoff`,"POST",{stepId:d.id,payload:a,note:s.querySelector(".s-handoff-note")?.value||""});if(!o)return;const p=!!c.accepted,h=(c.checks||[]).map(L=>`<li class="${L.ok?"ok":"bad"}">${L.ok?"✓":"✕"} ${l(L.rule)}：${l(L.detail)}</li>`).join(""),m=(c.issues||[]).map(L=>`<li>${l(L)}</li>`).join("");o.innerHTML=`
      <div class="ho-verdict ${p?"ok":"bad"}">
        <b>${p?`${l(c.toName)} 已接手`:`已退回 ${l(c.fromName)}`}</b>
        <span>${l(c.note)}</span>
      </div>
      ${m?`<ul class="ho-issues">${m}</ul>`:""}
      <ul class="ho-checks">${h}</ul>`}catch(c){o&&(o.innerHTML=`<div class="ho-verdict bad"><b>提交失败</b><span>${l(c.message)}</span></div>`)}}async function Et(t){const n=document.querySelector("#handoff-log");if(n)try{const d=((await f("/studio/handoffs")).data||[]).filter(o=>o.workflowId===t).slice(0,8);if(!d.length){n.innerHTML='<p class="muted small">还没有交接记录。展开步骤里的「交接」，提交一次自检。</p>';return}n.innerHTML=d.map(o=>{const a=o.status==="accepted",i=new Date(Number(o.at)).toLocaleString("zh-CN"),c=(o.issues||[]).map(p=>`<li>${l(p)}</li>`).join("");return`<div class="ho-log ${a?"ok":"bad"}">
          <div class="row wrap"><b>${l(o.stepName)}</b>
            <span class="tag ${a?"green":"red"}">${a?"已接手":"已退回"}</span>
            <span class="muted small">${l(B(o.fromAgent))} → ${l(B(o.toAgent))} · ${l(i)}</span>
          </div>
          ${c?`<ul>${c}</ul>`:'<p class="small">接收方检查通过，无退回问题。</p>'}
        </div>`}).join("")}catch(s){n.innerHTML=`<p class="muted small">交接记录读取失败：${l(s.message)}</p>`}}function qt(t){return t?`
    <div class="card run-result">
      <header class="row wrap" style="margin-bottom:6px">
        <span class="tag ${et[t.status]||""}">${tt[t.status]||t.status}</span>
        <b>${l(t.workflowName)}</b>
        <span class="muted">${j(t.at)} · 写入 ${t.writes} 行</span>
      </header>
      ${t.steps.map(s=>`
        <div class="step-line">
          <span class="st tag ${s.status==="ok"?"green":s.status==="waiting"?"amber":"red"}">${l(s.status)}</span>
          <b>${l(s.name)}</b>
          <span class="tag">${Z[s.kind]||s.kind}</span>
          <span class="grow"></span>
          <span class="muted">${l(s.detail).slice(0,120)}</span>
        </div>`).join("")}
    </div>`:""}async function R(t){if(!t)return;const[n,s]=await Promise.all([f(`/studio/sql/${t}/schema`).catch(()=>({tables:[]})),f(`/studio/sql/${t}/audit`).catch(()=>({entries:[]}))]);e.schema=n.tables||[],e.audit=s.entries||[]}function it(t,n){let s=t.tables.find(d=>d.name===n);return s||(s={name:n,purpose:"",columns:[]},t.tables.push(s)),s}function At(t,n){let s=t.columns.find(d=>d.name===n);return s||(s={name:n,purpose:""},t.columns.push(s)),s}function It(){const t=A();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个 SQL 项目。</div>';return}r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(t.name)}</h1>
        <div class="sub">${l(t.dialect||"sqlite")} · ${e.schema.length} 张表 · ${l(t.purpose||"未写用途")}</div>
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
      <textarea id="q-sql" class="code" rows="5" placeholder="SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;">${l(e.consoleSql||"SELECT * FROM agent_runs ORDER BY started_at DESC LIMIT 20;")}</textarea>
      <div id="out" class="console-out">${ut()}</div>
    </div>

    <div class="block">
      <header><h3>执行审计</h3><span class="hint">每次执行（成功/失败）都留痕</span></header>
      <div id="audit">${mt()}</div>
    </div>
  `;const n=(d,o)=>{const a=r(d);a&&a.addEventListener("input",()=>{o(a),$()})};n("#q-name",d=>t.name=d.value),n("#q-purpose",d=>t.purpose=d.value),n("#q-notes",d=>t.notes=d.value),n("#q-ddl",d=>t.ddl=d.value),E("#schema .table-card[data-table] .t-purpose").forEach(d=>{const o=d.closest(".table-card"),a=it(t,o.dataset.table);d.addEventListener("input",()=>{a.purpose=d.value,$()})}),E("#schema tr[data-col] .c-purpose").forEach(d=>{const o=d.closest(".table-card");o?.dataset.table&&d.addEventListener("input",()=>{const a=it(t,o.dataset.table);At(a,d.closest("tr").dataset.col).purpose=d.value,$()})});const s=r("#q-sql");s.addEventListener("input",()=>{e.consoleSql=s.value}),s.addEventListener("keydown",d=>{(d.metaKey||d.ctrlKey)&&d.key==="Enter"&&(d.preventDefault(),ht())})}const Nt=["INTEGER","TEXT","REAL","BLOB","NUMERIC","BOOLEAN","DATE","DATETIME","TIMESTAMP","JSON"];function Q(t){const n=[...Nt],s=String(t||"TEXT").toUpperCase();return n.includes(s)||n.push(s),n.map(d=>`<option value="${d}" ${d===s?"selected":""}>${d}</option>`).join("")}function jt(t,n,s){const d=e.editCol&&e.editCol.table===t.name&&e.editCol.name===n.name,o=s?.columns?.find(a=>a.name===n.name)?.purpose||n.purpose||"";return d?`<tr class="editing" data-col="${l(n.name)}">
      <td><input class="edit-name" value="${l(n.name)}" /></td>
      <td><select class="edit-type">${Q(n.kind)}</select></td>
      <td><label class="row"><input type="checkbox" class="edit-nn" ${n.notNull?"checked":""} /> 非空</label></td>
      <td><input class="edit-purpose" value="${l(o)}" placeholder="字段用途" /></td>
      <td class="ops">
        <button class="small primary" data-act="col-save" data-table="${l(t.name)}" data-col="${l(n.name)}">保存</button>
        <button class="small danger" data-act="col-drop" data-table="${l(t.name)}" data-col="${l(n.name)}">删除列</button>
        <button class="small ghost" data-act="col-cancel">取消</button>
      </td></tr>`:`<tr data-col="${l(n.name)}">
    <td class="col-name"><button class="link" data-act="col-open" data-table="${l(t.name)}" data-col="${l(n.name)}" title="点击修改名称或类型">${l(n.name)}</button></td>
    <td><span class="type-pill">${l(n.kind||"—")}</span></td>
    <td>${n.pk?"PK ":""}${n.notNull?"NOT NULL":""}</td>
    <td><input class="c-purpose" type="text" value="${l(o)}" placeholder="写清楚这个字段存什么" /></td>
    <td></td></tr>`}function Ct(t){return`<tr class="add-col-row">
    <td><input class="new-name" placeholder="新字段名" /></td>
    <td><select class="new-type">${Q("TEXT")}</select></td>
    <td><label class="row"><input type="checkbox" class="new-nn" /> 非空</label></td>
    <td><input class="new-purpose" placeholder="用途说明" /></td>
    <td class="ops">
      <button class="small primary" data-act="col-add-save" data-table="${l(t)}">添加</button>
      <button class="small ghost" data-act="col-add-cancel">取消</button>
    </td></tr>`}function Pt(){const t=e.newTable;return`<div class="table-card add-table">
    <header><b>新建表</b><span class="hint-inline">主键只能一个；INTEGER 主键会自增</span>
      <span class="grow"></span><button class="ghost small" data-act="table-add-cancel">关闭</button></header>
    <div class="grid2" style="margin-top:8px">
      <label class="field"><span>表名</span><input class="nt-name" value="${l(t.name)}" placeholder="例如 agent_logs" /></label>
      <label class="field"><span>用途</span><input class="nt-purpose" value="${l(t.purpose)}" placeholder="这张表回答什么问题" /></label>
    </div>
    <table style="margin-top:10px">
      <thead><tr><th>字段</th><th>类型</th><th>主键</th><th>非空</th><th></th></tr></thead>
      <tbody>
        ${t.columns.map((n,s)=>`<tr class="nt-col-row" data-nt="${s}">
          <td><input class="nt-col-name" value="${l(n.name)}" placeholder="字段名" /></td>
          <td><select class="nt-col-type">${Q(n.kind)}</select></td>
          <td><input type="checkbox" class="nt-col-pk" ${n.pk?"checked":""} /></td>
          <td><input type="checkbox" class="nt-col-nn" ${n.notNull?"checked":""} /></td>
          <td><button class="ghost small" data-act="nt-del" data-i="${s}">×</button></td>
        </tr>`).join("")}
      </tbody>
    </table>
    <div class="row" style="margin-top:10px">
      <button class="small" data-act="nt-add">+ 字段</button>
      <span class="grow"></span>
      <button class="small ghost" data-act="table-add-cancel">取消</button>
      <button class="small primary" data-act="table-add-save">创建表</button>
    </div>
  </div>`}function F(t){const n=[];if(e.addTable&&e.newTable&&n.push(Pt()),!e.schema.length&&!e.addTable)return'<div class="empty">还没有表。点「+ 表」新建，或写 DDL 后保存。</div>';for(const s of e.schema){const d=t.tables.find(o=>o.name===s.name);n.push(`
      <div class="table-card" data-table="${l(s.name)}">
        <header>
          <b>${l(s.name)}</b><span>${s.rows} 行</span>
          <span class="grow"></span>
          <button class="small" data-act="col-add-open" data-table="${l(s.name)}">+ 列</button>
          <button class="small danger" data-act="drop-table" data-table="${l(s.name)}">删除表</button>
        </header>
        <input class="t-purpose" type="text" value="${l(d?.purpose||s.purpose||"")}" placeholder="这张表做什么用" style="margin-bottom:6px" />
        <table>
          <thead><tr><th>字段</th><th>类型</th><th>约束</th><th>用途</th><th></th></tr></thead>
          <tbody>
            ${s.columns.map(o=>jt(s,o,d)).join("")}
            ${e.addColFor===s.name?Ct(s.name):""}
          </tbody>
        </table>
      </div>`)}return n.join("")}function C(){const t=r("#schema"),n=A();t&&n&&(t.innerHTML=F(n))}async function D(t){const n=A();if(n)try{const s=await f(`/studio/sql/${n.id}/schema`,"POST",t);e.doc=s.doc,e.schema=s.tables||[],e.dirty=!1,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,v("结构已更新"),u()}catch(s){v(s.message,!0)}}function ut(){const t=e.consoleResult;return t?t.kind==="write"?`<div style="padding:12px 14px"><span class="tag green">写入成功</span> 影响 <b>${t.changes}</b> 行 · ${t.ms} ms</div>`:t.rows.length?`<table><thead><tr>${t.columns.map(n=>`<th>${l(n)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(n=>`<tr>${n.map(s=>`<td>${s===null?"NULL":l(typeof s=="object"?JSON.stringify(s):s)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div style="padding:8px 10px" class="muted">${t.rows.length} 行 · ${t.ms} ms</div>`:`<div style="padding:12px 14px" class="muted">查询成功，0 行 · ${t.ms} ms</div>`:'<div class="empty">执行一条 SQL 看结果。</div>'}function mt(){return e.audit.length?e.audit.map(t=>`
    <div class="audit-line">
      <span class="muted">${j(Date.parse(t.at))}</span>
      <span class="tag ${t.ok?"green":"red"}">${t.ok?t.actor:"失败"}</span>
      <span class="sql" title="${l(t.sql)}">${l(t.sql)}${t.error?" · "+l(t.error):""}</span>
      <span class="muted">${t.changes} 行</span>
    </div>`).join(""):'<div class="empty">还没有执行记录。</div>'}async function ht(){const t=A(),n=r("#q-sql")?.value?.trim();if(!t||!n)return v("SQL 不能为空",!0);try{const s=await f(`/studio/sql/${t.id}/execute`,"POST",{sql:n,actor:"工作台"});e.consoleResult=s.result,r("#out").innerHTML=ut();const d=await f(`/studio/sql/${t.id}/audit`);e.audit=d.entries||[],r("#audit").innerHTML=mt(),v(s.result.kind==="write"?`写入 ${s.result.changes} 行`:`查询 ${s.result.rows.length} 行`);const o=await f(`/studio/sql/${t.id}/schema`).catch(()=>null);o&&(e.schema=o.tables||[],r("#schema").innerHTML=F(t))}catch(s){v(s.message,!0),e.consoleResult=null,r("#out").innerHTML=`<div style="padding:12px 14px"><span class="tag red">执行失败</span> ${l(s.message)}</div>`}}function Mt(){const t=e.doc.runs;r("#panel").innerHTML=`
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
          <b>${l(n.workflowName)}</b>
          <time>${j(n.at)}</time>
          <span class="grow"></span>
          <span class="tag">${n.steps.length} 步 · 写入 ${n.writes} 行</span>
          <span class="tag ${n.id?"green":""}">${l(n.id)}</span>
        </header>
        <div class="run-steps">
          ${n.steps.map(s=>`
            <div class="step-line">
              <span class="st tag ${s.status==="ok"?"green":s.status==="waiting"?"amber":"red"}">${l(s.status)}</span>
              <b>${l(s.name)}</b>
              <span class="tag">${Z[s.kind]||s.kind}</span>
              <span class="muted">${l(B(s.agentId))}</span>
              <span class="grow"></span>
              <span class="muted">${l(s.detail).slice(0,120)}</span>
            </div>`).join("")}
        </div>
      </div>`).join(""):'<div class="empty">还没有运行记录。</div>'}
  `}function Ot(){const t=e.doc?.agents||[],n=t.reduce((o,a)=>o+(a.tools||[]).length,0),s=t.reduce((o,a)=>o+(a.rules||[]).length,0),d=t.reduce((o,a)=>o+(a.skills||[]).length,0);r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>能力总览</h1>
        <div class="sub">把每个 agent 的技能、规则、工具摊开看；改配置去「Agent 配置」，这里只读。</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>Agent</span></div>
      <div class="stat"><b>${d}</b><span>技能</span></div>
      <div class="stat"><b>${s}</b><span>规则</span></div>
      <div class="stat"><b>${n}</b><span>工具</span></div>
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
                <td>${(o.skills||[]).map(a=>`<span class="tag">${l(a.name)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.rules||[]).map(a=>`<span class="tag amber" title="${l(a.content||"")}">${l(a.title||a.id)}</span>`).join(" ")||'<span class="muted small">—</span>'}</td>
                <td>${(o.tools||[]).map(a=>`<span class="tag ${a.enabled?"green":"red"}">${l(a.name)}<span class="muted small"> · ${l(a.id)}</span></span>`).join(" ")||'<span class="muted small">—</span>'}</td>
              </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `}function Ht(){const t=[];return(e.doc?.agents||[]).forEach(n=>{(n.staff||[]).forEach(s=>t.push({agent:n,staff:s}))}),t}function O(t,n,s){const d=[["account","账号"],["monitor","监控"],["memory","记忆"],["agent","Agent 配置"]];return`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" type="button" data-act="desk-back">← 全部工位</button>
          <h1 style="margin:0">${l(t.name||"")}</h1>
        </div>
        <div class="sub">${l(n.name||"")} · 账号 ${l(t.account||"")}${t.title?" · "+l(t.title):""}</div>
      </div>
    </div>
    <div class="desk-panes">
      ${d.map(([o,a])=>`<button type="button" class="${s===o?"on":""}" data-act="desk-pane" data-pane="${o}">${a}</button>`).join("")}
    </div>`}function Rt(){const t=e.doc?.agents||[],n=Ht(),s=e.desk?n.find(c=>c.staff.id===e.desk.id&&c.agent.id===e.desk.dept):null;if(!s){r("#panel").innerHTML=`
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
            ${t.map(c=>`<option value="${l(c.id)}">${l(c.name)}</option>`).join("")}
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
        ${n.map(({agent:c,staff:p})=>`
          <button class="desk-card" type="button" data-act="desk-open" data-id="${l(p.id)}" data-dept="${l(c.id)}">
            <b>${l(p.name||"未命名")}</b>
            <span class="acc">${l(p.account||"")}</span>
            <span>${l(c.name||"")}${p.title?" · "+l(p.title):""}</span>
            <span class="tag ${p.enabled?"green":"red"}">${p.enabled?"启用":"停用"}</span>
          </button>`).join("")||'<div class="empty">还没有员工账号。</div>'}
      </div>`;return}const d=s.agent,o=s.staff,a=e.deskPane||"account";if(a==="agent"){e.sel.agents=d.id,pt(),r("#panel").insertAdjacentHTML("afterbegin",O(o,d,"agent"));return}if(a==="memory"){if(!e.memory||e.memory.agent!==d.id){r("#panel").innerHTML=`${O(o,d,"memory")}<div class="empty">正在读长期记忆。</div>`,I(d.id).then(u).catch(w);return}const c=e.memory.items||[],p={agent:"部门共用",owner:"个人",global:"全局"};r("#panel").innerHTML=`
      ${O(o,d,"memory")}
      <div class="stats">
        <div class="stat"><b>${c.length}</b><span>长期记忆</span></div>
        <div class="stat"><b>${c.filter(m=>m.scope==="owner"&&m.owner==="staff:"+o.id).length}</b><span>记在这个人</span></div>
        <div class="stat"><b>${c.filter(m=>m.vec&&m.vec.length).length}</b><span>已向量化</span></div>
        <div class="stat"><b>${c.filter(m=>m.scope==="global").length}</b><span>全局可见</span></div>
      </div>
      <div class="card">
        <header style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <b>写一条长期记忆</b>
          <span class="hint">记在「${l(d.name||d.id)}」。部门共用时，这个部门的人都能用到。</span>
        </header>
        <textarea id="mem-text" rows="3" style="width:100%" placeholder="例如：矿卡客户只推箱式侧抽，报价必须带清灰工时。"></textarea>
        <div class="row form-row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
          <select id="mem-scope" style="width:150px">${z("agent")}</select>
          <input id="mem-owner" placeholder="staff:${l(o.id)}" style="flex:0 1 360px;width:360px;min-width:200px" />
          <button class="primary" data-act="memory-add">写入</button>
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px">
          <div><h3>长期记忆</h3><div class="sub">对话前按相关度取前 5 条注入。</div></div>
          <div class="actions">
            <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${l(e.memSearch||"")}" />
          </div>
        </div>
        <table class="table">
          <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
          <tbody id="mem-rows">
            ${c.length?c.map(m=>`<tr class="mem-row" data-search="${l([m.text,m.owner,p[m.scope]||m.scope].join(" "))}">
                <td class="small">${j(m.at)}</td>
                <td style="min-width:300px">
                  <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                    <select class="mem-scope cell-input" data-id="${l(m.id)}" style="width:104px">${z(m.scope)}</select>
                    <input class="mem-owner cell-input" value="${l(m.owner||"")}" placeholder="staff:${l(o.id)}" style="width:132px" ${m.scope==="owner"?"":"disabled"} />
                    <button class="small" data-act="memory-vis" data-id="${l(m.id)}">保存</button>
                  </div>
                </td>
                <td>${l(m.text)}</td>
                <td class="small">${m.vec&&m.vec.length?m.vec.length+" 维":"—"}</td>
                <td><button class="ghost danger small" data-act="memory-del" data-id="${l(m.id)}">删除</button></td>
              </tr>`).join(""):'<tr><td colspan="5" class="muted">这个部门还没有长期记忆。员工说「记住…」会自动写一条。</td></tr>'}
          </tbody>
        </table>
        <div id="mem-no-hit" class="hint" style="display:none;padding-top:8px">没有匹配的记忆。</div>
      </div>`,E(".mem-scope").forEach(m=>{m.addEventListener("change",()=>{const L=m.closest("tr")?.querySelector(".mem-owner");L&&(L.disabled=m.value!=="owner")})});const h=r("#mem-search");h&&h.addEventListener("input",()=>{e.memSearch=h.value;const m=h.value.trim().toLowerCase();let L=0;E("#mem-rows .mem-row").forEach(b=>{const g=!m||(b.dataset.search||"").toLowerCase().includes(m);b.style.display=g?"":"none",g&&(L+=1)});const T=r("#mem-no-hit");T&&(T.style.display=m&&!L?"":"none")});return}if(a==="monitor"){if(!e.monitor){r("#panel").innerHTML=`${O(o,d,"monitor")}<div class="empty">正在读监控。</div>`,G().then(u).catch(w);return}const c=(e.monitor.chats||[]).slice().sort((g,y)=>Number(y.at)-Number(g.at)),p=c.filter(g=>g.staffId===o.id),h=c.filter(g=>g.deptId===d.id&&g.staffId!==o.id&&(g.role==="customer"||g.role==="visitor")),m={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},L=g=>`
      <div class="card" style="margin-top:8px;background:#fafaf7">
        <div class="sub">问题</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${l(g.question)}</div>
        <div class="sub">回答</div>
        <div style="white-space:pre-wrap;margin:4px 0 10px">${l(g.answer)}</div>
        <div class="sub">工具调用（${(g.tools||[]).length}）</div>
        <div class="row wrap" style="gap:6px;margin-top:4px">
          ${(g.tools||[]).map(y=>`<span class="chip ${y.ok?"":"bad"}">${l(y.name)} · ${y.ms} ms${y.cached?" · 缓存":""}${y.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
        </div>
        <div class="hint" style="margin-top:8px">${l(g.model||"")} · ${g.used?"模型":"兜底"} · 耗时 ${g.latencyMs||0} ms</div>
        ${g.error?`<div class="form-error" style="margin-top:6px">${l(g.error)}</div>`:""}
      </div>`,T=g=>g.length?g.map(y=>`<div class="card chat-item" data-search="${l([y.name,y.question,y.answer,...(y.tools||[]).map(x=>x.name)].join(" "))}" style="padding:12px 14px">
        <div class="row" style="gap:8px;align-items:center">
          <span class="tag">${m[y.role]||y.role||"员工"}</span>
          <b>${l(y.name||o.name)}</b>
          <span class="hint">${j(y.at)}</span>
          <span class="grow"></span>
          <span class="tag">工具 ${(y.tools||[]).length}</span>
          <button class="small" data-act="desk-chat" data-id="${l(y.id)}">${e.deskChat===y.id?"收起":"详情"}</button>
        </div>
        <div style="margin-top:6px">问：${l(String(y.question||"").slice(0,160))}</div>
        <div class="hint" style="margin-top:2px">答：${l(String(y.answer||"").replace(/\n/g," ").slice(0,160))}</div>
        ${e.deskChat===y.id?L(y):""}
      </div>`).join(""):'<div class="empty">还没有对话记录。</div>';r("#panel").innerHTML=`
      ${O(o,d,"monitor")}
      <div class="panel-head" style="padding-top:0">
        <div><h3 style="margin:0">这个账号的对话</h3><div class="sub">${p.length} 条</div></div>
        <div class="actions">
          <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${l(e.deskMonSearch||"")}" />
          <button class="primary" data-act="refresh-monitor">刷新</button>
        </div>
      </div>
      <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">${T(p)}</div>
      ${h.length?`<div class="block" style="margin-top:16px"><header><h3>本部门客户与访客</h3><span class="hint">${h.length} 条</span></header><div id="mon-others" style="display:flex;flex-direction:column;gap:8px">${T(h)}</div></div>`:""}
      <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>`;const b=r("#mon-search");b&&b.addEventListener("input",()=>{e.deskMonSearch=b.value;const g=b.value.trim().toLowerCase();let y=0;E("#panel .chat-item").forEach(k=>{const M=!g||(k.dataset.search||"").toLowerCase().includes(g);k.style.display=M?"":"none",M&&(y+=1)});const x=r("#mon-no-hit");x&&(x.style.display=g&&!y?"":"none")});return}const i=e.staffEdit&&e.staffEdit.id===o.id&&e.staffEdit.dept===d.id;r("#panel").innerHTML=`
    ${O(o,d,"account")}
    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>账号</h3><div class="sub">改这个人的登录资料。重置后的口令至少 6 位。</div></div></div>
      ${i?`
        <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
          <input class="cell-input" id="edit-name" value="${l(o.name)}" placeholder="姓名" style="width:140px" />
          <input class="cell-input" id="edit-account" value="${l(o.account)}" placeholder="账号" style="width:140px" />
          <input class="cell-input" id="edit-phone" value="${l(o.phone||"")}" placeholder="电话" style="width:150px" />
          <input class="cell-input" id="edit-title" value="${l(o.title||"")}" placeholder="职务" style="width:120px" />
          <button class="primary small" data-act="acc-edit-save" data-dept="${l(d.id)}" data-id="${l(o.id)}">保存</button>
          <button class="ghost small" data-act="acc-edit-cancel">取消</button>
        </div>`:`
        <div class="stats">
          <div class="stat"><b>${l(o.account||"—")}</b><span>登录账号</span></div>
          <div class="stat"><b>${l(o.phone||"—")}</b><span>电话</span></div>
          <div class="stat"><b>${l(o.title||"—")}</b><span>职务</span></div>
          <div class="stat"><b>${o.enabled?"启用":"停用"}</b><span>状态</span></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="small" data-act="acc-edit" data-dept="${l(d.id)}" data-id="${l(o.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${l(d.id)}" data-id="${l(o.id)}" data-name="${l(o.name)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${l(d.id)}" data-id="${l(o.id)}" data-enabled="${o.enabled?"1":"0"}">${o.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${l(d.id)}" data-id="${l(o.id)}" data-name="${l(o.name)}">删除</button>
        </div>`}
    </div>`}function Dt(){const t=e.doc?.agents||[],n=[];t.forEach(d=>{(d.staff||[]).forEach(o=>{if(e.staffEdit&&e.staffEdit.id===o.id){n.push(`<tr>
          <td>${l(d.name)}</td>
          <td><input class="cell-input" id="edit-name" value="${l(o.name)}" style="width:110px" /></td>
          <td><input class="cell-input" id="edit-account" value="${l(o.account)}" style="width:120px" /></td>
          <td><input class="cell-input" id="edit-phone" value="${l(o.phone||"")}" style="width:130px" /></td>
          <td><input class="cell-input" id="edit-title" value="${l(o.title||"")}" style="width:110px" /></td>
          <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
          <td>
            <button class="primary small" data-act="acc-edit-save" data-dept="${l(d.id)}" data-id="${l(o.id)}">保存</button>
            <button class="ghost small" data-act="acc-edit-cancel">取消</button>
          </td>
        </tr>`);return}n.push(`<tr>
        <td>${l(d.name)}</td>
        <td>${l(o.name)}</td>
        <td class="small">${l(o.account)}</td>
        <td class="small">${l(o.phone||"")}</td>
        <td class="small">${l(o.title||"")}</td>
        <td><span class="tag ${o.enabled?"green":"red"}">${o.enabled?"启用":"停用"}</span></td>
        <td>
          <button class="small" data-act="acc-edit" data-dept="${l(d.id)}" data-id="${l(o.id)}">编辑</button>
          <button class="small" data-act="reset-pw" data-kind="staff" data-dept="${l(d.id)}" data-id="${l(o.id)}">重置密码</button>
          <button class="ghost small" data-act="acc-toggle" data-dept="${l(d.id)}" data-id="${l(o.id)}" data-enabled="${o.enabled?"1":"0"}">${o.enabled?"停用":"启用"}</button>
          <button class="ghost danger small" data-act="acc-del" data-dept="${l(d.id)}" data-id="${l(o.id)}" data-name="${l(o.name)}">删除</button>
        </td>
      </tr>`)})});const s=n.length-t.reduce((d,o)=>d+(o.staff||[]).filter(a=>!a.enabled).length,0);r("#panel").innerHTML=`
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
      <div class="stat"><b>${s}</b><span>启用</span></div>
    </div>

    <div class="card">
      <div class="panel-head" style="padding:0 0 12px"><div><h3>录入员工</h3><div class="sub">账号用于登录，电话也可当账号；保存后立即写入账号库。</div></div></div>
      <div class="row form-inline" style="gap:8px;flex-wrap:wrap;align-items:center">
        <select id="acc-dept" style="width:170px">
          ${t.map(d=>`<option value="${l(d.id)}">${l(d.name)}</option>`).join("")}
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
  `}async function at(){const[t,n]=await Promise.all([f("/studio/parts"),f("/studio/faults")]);e.parts=t.parts||[],e.faults=n.faults||[],e.dataLoaded=!0}function _t(){if(!e.dataLoaded){r("#panel").innerHTML=`
      <div class="panel-head"><div><h1>业务数据</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读零件价格表与故障表。</div>`,at().then(u).catch(w);return}const t=e.parts||[],n=e.faults||[],s=t.filter(d=>Number(d.cost)>0).length;r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>业务数据</h1>
        <div class="sub">零件价格与故障处理直接来自 SQL 项目「零件价格表单」「故障表」；agent 用同一份数据回答，改完立即生效。</div>
      </div>
      <div class="actions"><button class="primary" data-act="data-refresh">刷新</button></div>
    </div>

    <div class="stats">
      <div class="stat"><b>${t.length}</b><span>零件</span></div>
      <div class="stat"><b>${s}</b><span>已录成本价</span></div>
      <div class="stat"><b>${n.length}</b><span>故障条目</span></div>
      <div class="stat"><b>${n.filter(d=>d.processingMethod).length}</b><span>带处理办法</span></div>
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
          ${t.map(d=>`<tr>
                <td class="small">${l(d.serialNumber||d.partNo||"—")}</td>
                <td>${l(d.name)}</td>
                <td>${Number(d.cost)>0?"¥"+Number(d.cost).toLocaleString():'<span class="tag amber">未录入</span>'}</td>
                <td>${d.amount||0}</td>
                <td class="small">${l(d.source||"")}</td>
                <td><button class="ghost danger small" data-act="part-del" data-id="${d.serialNumber}">删除</button></td>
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
          ${n.map(d=>`<tr>
                <td class="small">${d.id}</td>
                <td>${l(d.name)}</td>
                <td class="small">${l(d.content||"")}</td>
                <td class="small">${l(d.processingMethod||"")}</td>
                <td><button class="ghost danger small" data-act="fault-del" data-id="${d.id}">删除</button></td>
              </tr>`).join("")||'<tr><td colspan="5" class="muted">还没有故障条目</td></tr>'}
        </tbody>
      </table>
    </div>
  `}async function I(t){e.memoryAgent=t;const n=await f(`/studio/memory?agent=${encodeURIComponent(t)}`);return e.memory={agent:n.agent||t,items:n.items||[],turns:n.turns||[]},e.memory}async function G(){e.monitor=await f("/studio/monitor")}function Kt(){const t=e.monitor;if(!t){r("#panel").innerHTML=`
      <div class="panel-head"><div><h1>监控</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读部门、员工、客户与对话。</div>`,G().then(u).catch(()=>{});return}const n=(t.chats||[]).slice().sort((b,g)=>Number(g.at)-Number(b.at)),s=(t.deptStats||[]).filter(b=>b.id!=="admin"),d=t.customers||[],o=e.monNav||(e.monNav={dept:null,subject:null,open:null}),a={owner:"管理员",employee:"员工",customer:"客户",visitor:"访客"},i={owner:"amber",employee:"",customer:"green",visitor:"amber"},c=b=>(b.tools||[]).length,p=s.find(b=>b.id===o.dept)||null;if(!p){const b=n.filter(x=>x.role==="customer").length,g=n.filter(x=>x.role==="visitor").length,y=n.reduce((x,k)=>x+c(k),0);r("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <h1>监控</h1>
          <div class="sub">按部门看员工，再看每个人的对话与工具调用。客户与访客对话在「客服 · 销售」里。</div>
        </div>
        <div class="actions"><button class="primary" data-act="refresh-monitor">刷新</button></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${s.length}</b><span>部门</span></div>
        <div class="stat"><b>${n.length}</b><span>对话</span></div>
        <div class="stat"><b>${b}</b><span>客户对话</span></div>
        <div class="stat"><b>${g}</b><span>访客对话</span></div>
        <div class="stat"><b>${y}</b><span>工具调用</span></div>
      </div>
      <div class="card table-card">
        <div class="panel-head" style="padding:0 0 12px"><div><h3>部门</h3><div class="sub">点部门进入员工列表。</div></div></div>
        <table class="table">
          <thead><tr><th>部门</th><th>Agent</th><th>员工</th><th>订单</th><th>平均进度</th><th>对话</th><th></th></tr></thead>
          <tbody>
            ${s.map(x=>`<tr>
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
    `;return}if(!o.subject){const b=n.filter(k=>k.deptId===p.id),g=(p.staff||[]).map(k=>{const M=n.filter(X=>X.staffId===k.id).length;return`<tr>
        <td><b>${l(k.name)}</b><br /><span class="small muted">${l(k.account)}</span></td>
        <td>${l(k.title||"—")}</td>
        <td>${M}</td>
        <td><span class="tag ${k.enabled?"green":"red"}">${k.enabled?"启用":"停用"}</span></td>
        <td><button class="small" data-act="mon-staff" data-id="${l(k.id)}" data-name="${l(k.name)}">对话 →</button></td>
      </tr>`}),y=d.map(k=>{const M=n.filter(X=>X.customerId===k.id).length;return`<tr>
        <td><b>${l(k.contact||k.name)}</b><br /><span class="small muted">${l(k.company)}</span></td>
        <td>${l(k.account||"—")}</td>
        <td>${M}</td>
        <td><button class="small" data-act="mon-cust" data-id="${l(k.id)}" data-name="${l(k.contact||k.company)}">对话 →</button></td>
      </tr>`}),x=n.filter(k=>k.role==="visitor"&&k.deptId===p.id).length;r("#panel").innerHTML=`
      <div class="panel-head">
        <div>
          <div class="row" style="gap:8px;align-items:center">
            <button class="ghost small" data-act="mon-back">← 部门</button>
            <h1 style="margin:0">${l(p.name)}</h1>
          </div>
          <div class="sub">${l(p.id)} · 对话 ${b.length} · 员工 ${(p.staff||[]).length}</div>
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
            ${y.join("")||'<tr><td colspan="4" class="muted">还没有客户档案</td></tr>'}
            ${x?`<tr><td><b>访客（未登录）</b></td><td>—</td><td>${x}</td><td><button class="small" data-act="mon-visitor" data-id="${l(p.id)}">对话 →</button></td></tr>`:""}
          </tbody>
        </table>
      </div>
    `;return}const h=o.subject;let m=n;h.type==="staff"?m=n.filter(b=>b.staffId===h.id):h.type==="customer"?m=n.filter(b=>b.customerId===h.id):h.type==="visitor"&&(m=n.filter(b=>b.role==="visitor"&&b.deptId===h.id)),o.open&&m.find(b=>b.id===o.open);const L=b=>`
    <div class="card" style="margin-top:8px;background:var(--panel-2,#fafaf7)">
      <div class="sub">问题</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${l(b.question)}</div>
      <div class="sub">回答</div>
      <div style="white-space:pre-wrap;margin:4px 0 10px">${l(b.answer)}</div>
      <div class="sub">工具调用（${(b.tools||[]).length}）</div>
      <div class="row wrap" style="gap:6px;margin-top:4px">
        ${(b.tools||[]).map(g=>`<span class="chip ${g.ok?"":"bad"}">${l(g.name)} · ${g.ms} ms${g.cached?" · 缓存":""}${g.ok?"":" · 失败"}</span>`).join("")||'<span class="muted small">这次没有调用工具</span>'}
      </div>
      <div class="hint" style="margin-top:8px">${l(b.model||"")} · ${b.used?"模型":"兜底"} · 耗时 ${b.latencyMs||0} ms · 上下文 ${b.contextChars||0} 字 · 来源 ${b.sources||0}</div>
      ${b.error?`<div class="form-error" style="margin-top:6px">${l(b.error)}</div>`:""}
    </div>`;r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <div class="row" style="gap:8px;align-items:center">
          <button class="ghost small" data-act="mon-back">← ${l(p.name)}</button>
          <h1 style="margin:0">${l(h.name)}</h1>
        </div>
        <div class="sub">${l(p.name)} · ${a[h.type==="staff"?"employee":h.type]||h.type} · 对话 ${m.length}</div>
      </div>
      <div class="actions">
        <input id="mon-search" class="search-box" type="text" placeholder="搜索问题 / 回答 / 工具…" value="${l(e.monSearch||"")}" />
        <button class="primary" data-act="refresh-monitor">刷新</button>
      </div>
    </div>
    <div id="mon-list" style="display:flex;flex-direction:column;gap:8px">
      ${m.length?m.map(b=>`<div class="card chat-item" data-search="${l([b.name,b.question,b.answer,...(b.tools||[]).map(g=>g.name)].join(" "))}" style="padding:12px 14px">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="tag ${i[b.role]||""}">${a[b.role]||b.role}</span>
                    <b>${l(b.name||"—")}</b>
                    <span class="hint">${j(b.at)}</span>
                    <span class="grow"></span>
                    <span class="tag">工具 ${c(b)}</span>
                    <button class="small" data-act="mon-open" data-id="${l(b.id)}">${o.open===b.id?"收起":"详情"}</button>
                  </div>
                  <div style="margin-top:6px">问：${l(String(b.question||"").slice(0,120))}</div>
                  <div class="hint" style="margin-top:2px">答：${l(String(b.answer||"").replace(/\n/g," ").slice(0,120))}</div>
                  ${o.open===b.id?L(b):""}
                </div>`).join(""):'<div class="empty">这个人还没有对话记录。</div>'}
    </div>
    <div id="mon-no-hit" class="empty" style="display:none">没有匹配的对话。</div>
  `;const T=r("#mon-search");T&&T.addEventListener("input",()=>{e.monSearch=T.value;const b=T.value.trim().toLowerCase();let g=0;E("#mon-list .chat-item").forEach(x=>{const k=!b||(x.dataset.search||"").toLowerCase().includes(b);x.style.display=k?"":"none",k&&(g+=1)});const y=r("#mon-no-hit");y&&(y.style.display=b&&!g?"":"none")})}function Ut(){const t=e.memory,n=e.doc?.agents||[],s=e.memoryAgent||n[0]?.id||"cs";if(!t||t.agent!==s){r("#panel").innerHTML=`
      <div class="panel-head"><div><h1>记忆</h1><div class="sub">读取中…</div></div></div>
      <div class="empty">正在读长期记忆与最近对话。</div>`,I(s).then(u).catch(w);return}const d=t.items||[],o={agent:"部门共用",owner:"个人",global:"全局"};r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>记忆</h1>
        <div class="sub">长期记忆按 agent 存；每条可单独设置可查看对象，对话前按相关度注入。</div>
      </div>
      <div class="actions">
        <select id="mem-agent" style="max-width:220px">
          ${n.map(i=>`<option value="${l(i.id)}" ${i.id===s?"selected":""}>${l(i.name)}</option>`).join("")}
        </select>
        <button class="primary" data-act="memory-refresh">刷新</button>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><b>${d.length}</b><span>长期记忆</span></div>
      <div class="stat"><b>${new Set(d.map(i=>i.owner).filter(Boolean)).size}</b><span>相关使用者</span></div>
      <div class="stat"><b>${d.filter(i=>i.vec&&i.vec.length).length}</b><span>已向量化</span></div>
      <div class="stat"><b>${d.filter(i=>i.scope==="global").length}</b><span>全局可见</span></div>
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
          <input id="mem-search" class="search-box" type="text" placeholder="搜索记忆内容 / owner…" value="${l(e.memSearch||"")}" />
          <button class="small" data-act="memory-refresh">刷新</button>
        </div>
      </div>
      <table class="table">
        <thead><tr><th>时间</th><th>可查看对象</th><th>内容</th><th>向量</th><th></th></tr></thead>
        <tbody id="mem-rows">
          ${d.length?d.map(i=>`<tr class="mem-row" data-search="${l([i.text,i.owner,o[i.scope]||i.scope].join(" "))}">
                      <td class="small">${j(i.at)}</td>
                      <td style="min-width:300px">
                        <div class="row cell-row" style="gap:6px;flex-wrap:nowrap">
                          <select class="mem-scope cell-input" data-id="${l(i.id)}" style="width:104px">
                            ${z(i.scope)}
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
  `,r("#mem-agent").addEventListener("change",i=>{I(i.target.value).then(u).catch(w)}),E(".mem-scope").forEach(i=>{i.addEventListener("change",()=>{const p=i.closest("tr")?.querySelector(".mem-owner");p&&(p.disabled=i.value!=="owner")})});const a=r("#mem-search");a&&a.addEventListener("input",()=>{e.memSearch=a.value;const i=a.value.trim().toLowerCase();let c=0;E("#mem-rows .mem-row").forEach(h=>{const m=!i||(h.dataset.search||"").toLowerCase().includes(i);h.style.display=m?"":"none",m&&(c+=1)});const p=r("#mem-no-hit");p&&(p.style.display=i&&!c?"":"none")})}async function V(){const t=S();if(t)try{const n=await f("/studio/agents","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.agents=t.id,v("Agent 已保存"),u()}catch(n){v(n.message,!0)}}async function zt(){const t=P();if(t)try{const n=await f("/studio/workflows","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.workflows=t.id,v("工作流已保存"),u()}catch(n){v(n.message,!0)}}async function Bt(){const t=A();if(t)try{const n=await f("/studio/sql","POST",t);e.doc=n.doc,e.dirty=!1,e.sel.sql=t.id,await R(t.id),v("已保存并应用 DDL"),u()}catch(n){v(n.message,!0)}}async function ot(t){if(t)try{const n=(r("#w-run-order")?.value||"").trim();let s={};if(n){const i=((await f("/me/orders")).data||[]).find(c=>[c.billId,c.id,c.orderId].filter(Boolean).includes(n));if(!i)throw new Error(`没有找到账单 ${n}`);s={order_id:i.billId||i.id,billId:i.billId||i.id,customer:i.customer,amount:String(i.amount||0),product:i.productName||i.product,qty:i.qty}}const d=await f(`/studio/workflows/${t}/run`,"POST",s);e.lastRun=d.run;const o=await f("/studio");e.doc=o.doc,v(d.run.status==="ok"?`运行完成，写入 ${d.run.writes} 行`:d.run.status==="paused"?"运行到审批步骤，已暂停":"运行失败"),u()}catch(n){v(n.message,!0)}}async function J(t,n){const s={agents:"Agent",workflows:"工作流",sql:"SQL 项目"}[t]||t;if(confirm(`删除这个${s}？不可撤销。`))try{const d=await f(`/studio/${t}/${n}`,"DELETE");e.doc=d.doc,t==="agents"&&(e.sel.agents=e.doc.agents[0]?.id||null),t==="workflows"&&(e.sel.workflows=e.doc.workflows[0]?.id||null),t==="sql"&&(e.sel.sql=e.doc.sqlProjects[0]?.id||null,e.schema=[],e.audit=[],e.sel.sql&&await R(e.sel.sql)),e.dirty=!1,v("已删除"),u()}catch(d){v(d.message,!0)}}document.addEventListener("input",t=>{if(!t.target.closest(".add-table")||!e.newTable)return;t.target.classList.contains("nt-name")?e.newTable.name=t.target.value:t.target.classList.contains("nt-purpose")&&(e.newTable.purpose=t.target.value);const s=t.target.closest("tr[data-nt]");if(!s)return;const d=e.newTable.columns[Number(s.dataset.nt)];d&&(t.target.classList.contains("nt-col-name")?d.name=t.target.value:t.target.classList.contains("nt-col-type")&&(d.kind=t.target.value))});document.addEventListener("change",t=>{const n=t.target.closest("tr[data-nt]");if(!n||!e.newTable)return;const s=e.newTable.columns[Number(n.dataset.nt)];s&&(t.target.classList.contains("nt-col-pk")?s.pk=t.target.checked:t.target.classList.contains("nt-col-nn")?s.notNull=t.target.checked:t.target.classList.contains("nt-col-type")&&(s.kind=t.target.value))});r("#tabs").addEventListener("click",t=>{const n=t.target.closest("[data-tab]");if(n&&_()){if(e.tab=n.dataset.tab,e.tab==="staff"&&(e.desk=null),e.dirty=!1,e.lastRun=null,e.tab==="knowledge"&&!e.kbList.length){N().then(u).catch(w);return}if(e.tab==="monitor"&&!e.monitor){G().then(u).catch(w);return}if(e.tab==="memory"){const s=e.memoryAgent||e.sel.agents||e.doc?.agents?.[0]?.id||"cs";I(s).then(u).catch(w);return}if(e.tab==="data"&&!e.dataLoaded){at().then(u).catch(w);return}if(e.tab==="sql"&&e.sel.sql&&!e.schema.length){R(e.sel.sql).then(u).catch(()=>u());return}u()}});document.addEventListener("click",async t=>{const n=t.target.closest("[data-select]");if(n){if(!_())return;const a=n.dataset.select;e.sel[a]=n.dataset.id,e.dirty=!1,e.lastRun=null,e.consoleResult=null,e.editCol=null,e.addColFor=null,e.addTable=!1,e.newTable=null,a==="sql"&&(e.schema=[],e.audit=[],await R(e.sel.sql)),a==="knowledge"&&(e.kbHits=null,e.kbIngest=null,await U().catch(w)),u();return}const s=t.target.closest("[data-act]");if(!s)return;const d=s.dataset.act,o=Number(s.dataset.i);if(d==="desk-open")return _()?(e.dirty=!1,e.desk={id:s.dataset.id,dept:s.dataset.dept},e.deskPane="account",e.deskChat=null,e.staffEdit=null,e.sel.agents=s.dataset.dept,e.memoryAgent=s.dataset.dept,u()):void 0;if(d==="desk-back")return _()?(e.dirty=!1,e.desk=null,e.staffEdit=null,u()):void 0;if(d==="desk-pane")return s.dataset.pane===e.deskPane||!_()?void 0:(e.dirty=!1,e.deskPane=s.dataset.pane,e.deskPane==="agent"&&e.desk&&(e.sel.agents=e.desk.dept),u());if(d==="desk-chat")return e.deskChat=e.deskChat===s.dataset.id?null:s.dataset.id,u();if(d==="save-agent")return V();if(d==="save-workflow")return zt();if(d==="save-sql")return Bt();if(d==="opt-prompt")return Y("prompt");if(d==="opt-rule")return Y("rule",o);if(d==="opt-skill")return Y("skill",o);if(d==="opt-close")return e.optimize=null,u();if(d==="opt-apply")return Jt();if(d==="test-provider")return Yt();if(d==="test-tools")return Vt();if(d==="add-tool")return S().tools.push({id:q("t_"),name:"新工具",kind:"http",method:"GET",url:"",headers:"{}",body:"",timeoutMs:1500,cacheTtlMs:0,enabled:!0}),$(),u();if(d==="del-tool")return S().tools.splice(o,1),$(),u();if(d==="open-chat")return e.chat.open=!0,e.chat.error="",u();if(d==="close-chat")return e.chat.open=!1,u();if(d==="send-chat")return ft();if(d==="add-kb")return f("/studio/knowledge","POST",{name:"新知识库",purpose:"",api:"ollama",baseUrl:"http://127.0.0.1:11434",model:"embeddinggemma-2:latest",dim:768,apiKey:"",notes:""}).then(async a=>{await N(),e.kbSel=a.knowledge?.id||e.kbSel,await U(),u()}).catch(w);if(d==="save-kb")return Zt();if(d==="del-kb")return confirm("删除这个知识库？切片与向量文件都会删除。")?f(`/studio/knowledge/${encodeURIComponent(e.kbSel)}`,"DELETE").then(async()=>{e.kbSel=null,await N(),u(),v("已删除")}).catch(w):void 0;if(d==="kb-ingest")return te();if(d==="kb-search")return ee();if(d==="refresh-kb")return U().then(u).catch(w);if(d==="kb-doc-del"){const a=s.dataset.doc;return confirm("删除这篇文档及其切片？")?f(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/delete-doc`,"POST",{docId:a}).then(async()=>{await N(),u(),v("已删除")}).catch(w):void 0}if(d==="kb-reset")return confirm("清空这个知识库的全部切片？")?f(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/reset`,"POST",{}).then(async()=>{e.kbIngest=null,await N(),u(),v("已清空")}).catch(w):void 0;if(d==="data-refresh")return e.dataLoaded=!1,at().then(u).catch(w);if(d==="part-add"){const a=(r("#part-name").value||"").trim();return a?f("/studio/parts","POST",{partNo:(r("#part-no").value||"").trim(),name:a,cost:Number(r("#part-cost").value||0),amount:Number(r("#part-amount").value||0)}).then(i=>{e.parts=i.parts||[],u(),v("零件已添加")}).catch(w):v("零件名称要填",!0)}if(d==="part-del")return confirm("删除这个零件？")?f(`/studio/parts/${s.dataset.id}`,"DELETE").then(a=>{e.parts=a.parts||[],u(),v("已删除")}).catch(w):void 0;if(d==="fault-add"){const a=(r("#fault-name").value||"").trim();return a?f("/studio/faults","POST",{name:a,content:(r("#fault-content").value||"").trim(),method:(r("#fault-method").value||"").trim()}).then(i=>{e.faults=i.faults||[],u(),v("故障已添加")}).catch(w):v("故障名要填",!0)}if(d==="fault-del")return confirm("删除这条故障？")?f(`/studio/faults/${s.dataset.id}`,"DELETE").then(a=>{e.faults=a.faults||[],u(),v("已删除")}).catch(w):void 0;if(d==="mon-dept")return e.monNav={dept:s.dataset.id,subject:null,open:null},e.monSearch="",u();if(d==="mon-staff")return e.monNav.subject={type:"staff",id:s.dataset.id,name:s.dataset.name||"员工"},e.monNav.open=null,e.monSearch="",u();if(d==="mon-cust")return e.monNav.subject={type:"customer",id:s.dataset.id,name:s.dataset.name||"客户"},e.monNav.open=null,e.monSearch="",u();if(d==="mon-visitor")return e.monNav.subject={type:"visitor",id:s.dataset.id,name:"访客（未登录）"},e.monNav.open=null,e.monSearch="",u();if(d==="mon-back")return e.monNav.subject?e.monNav.subject=null:e.monNav.dept=null,e.monNav.open=null,u();if(d==="mon-open")return e.monNav.open=e.monNav.open===s.dataset.id?null:s.dataset.id,u();if(d==="refresh-monitor")return G().then(u).catch(w);if(d==="memory-refresh"){const a=r("#mem-agent")?.value||e.memoryAgent||"cs";return I(a).then(u).catch(w)}if(d==="memory-add"){const a=(r("#mem-text")?.value||"").trim();if(!a)return v("记忆内容不能为空",!0);const i=r("#mem-agent")?.value||e.memoryAgent||"cs";return f("/studio/memory","POST",{agentId:i,text:a,scope:r("#mem-scope")?.value||"agent",owner:(r("#mem-owner")?.value||"").trim()}).then(c=>(e.memory={...e.memory||{},agent:i,items:c.items||[]},I(i))).then(u).catch(w)}if(d==="memory-vis"){const a=s.closest("tr"),i=r("#mem-agent")?.value||e.memoryAgent||"cs";return f(`/studio/memory/${s.dataset.id}`,"POST",{agentId:i,scope:a?.querySelector(".mem-scope")?.value||"agent",owner:(a?.querySelector(".mem-owner")?.value||"").trim()}).then(()=>I(i)).then(u).catch(w)}if(d==="memory-del"){if(!confirm("删除这条记忆？"))return;const a=r("#mem-agent")?.value||e.memoryAgent||"cs";return f(`/studio/memory/${s.dataset.id}`,"DELETE").then(()=>I(a)).then(u).catch(w)}if(d==="acc-refresh")return f("/studio").then(a=>{e.doc=a.doc,u()}).catch(w);if(d==="acc-add"){const a=r("#acc-dept").value,i={name:(r("#acc-name").value||"").trim(),account:(r("#acc-account").value||"").trim(),phone:(r("#acc-phone").value||"").trim(),title:(r("#acc-title").value||"").trim(),password:(r("#acc-pw").value||"").trim()||"123456"};return!i.name||!i.account?v("姓名和账号要填",!0):f(`/studio/agents/${encodeURIComponent(a)}/staff`,"POST",i).then(async c=>{e.doc=(await f("/studio")).doc,u(),v(`已录入 ${i.name}（${i.account}）`)}).catch(w)}if(d==="acc-toggle"){const a=s.dataset.dept,i=s.dataset.id,c=s.dataset.enabled==="1";return f(`/studio/agents/${encodeURIComponent(a)}/staff/${encodeURIComponent(i)}/toggle`,"POST",{enabled:!c}).then(async()=>{e.doc=(await f("/studio")).doc,u(),v(c?"已停用":"已启用")}).catch(w)}if(d==="acc-del")return confirm(`删除员工「${s.dataset.name}」？账号会立即失效。`)?(e.desk&&e.desk.id===s.dataset.id&&(e.desk=null),f(`/studio/agents/${encodeURIComponent(s.dataset.dept)}/staff/${encodeURIComponent(s.dataset.id)}`,"DELETE").then(async()=>{e.doc=(await f("/studio")).doc,u(),v("已删除")}).catch(w)):void 0;if(d==="acc-edit")return e.staffEdit={dept:s.dataset.dept,id:s.dataset.id},u();if(d==="acc-edit-cancel")return e.staffEdit=null,u();if(d==="acc-edit-save"){const a={name:(r("#edit-name").value||"").trim(),account:(r("#edit-account").value||"").trim(),phone:(r("#edit-phone").value||"").trim(),title:(r("#edit-title").value||"").trim()};return!a.name||!a.account?v("姓名和账号要填",!0):f(`/studio/agents/${encodeURIComponent(s.dataset.dept)}/staff/${encodeURIComponent(s.dataset.id)}`,"POST",a).then(async()=>{e.doc=(await f("/studio")).doc,e.staffEdit=null,u(),v("员工资料已更新")}).catch(w)}if(d==="reset-pw"){const a=prompt(`给「${s.dataset.name||"账号"}」设置新密码（至少 6 位）`,"123456");if(!a)return;if(a.length<6)return v("密码至少 6 位",!0);const c=s.dataset.kind==="customer"?`/studio/customers/${encodeURIComponent(s.dataset.id)}/password`:`/studio/agents/${encodeURIComponent(s.dataset.dept)}/staff/${encodeURIComponent(s.dataset.id)}/password`;return f(c,"POST",{password:a}).then(async()=>{e.doc=(await f("/studio")).doc,u(),v("密码已重置")}).catch(w)}if(d==="add-rule")return S().rules.push({id:q("r_"),title:"",content:"",enabled:!0,tags:[]}),$(),u();if(d==="del-rule")return S().rules.splice(o,1),$(),u();if(d==="toggle-skill-edit"){const a=Number(s.dataset.i);return e.skillEdit=e.skillEdit===a?null:a,u()}if(d==="plugin-tab")return e.pluginTab=s.dataset.tab,e.skillEdit=null,u();if(d==="toggle-skill-gallery")return e.skillGallery=!e.skillGallery,u();if(d==="add-repo-skill"){const i=(r("#skill-repo-url")?.value||"").trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);return i?(S().skills.push({id:q("s_"),name:i[2],kind:"prompt",config:`来源：https://github.com/${i[1]}/${i[2]}
按仓库里的 SKILL.md / README 执行；先读说明，再按步骤做。`,enabled:!0}),$(),u()):v("填一个 GitHub 仓库地址，例如 https://github.com/anthropics/skills",!0)}if(d==="add-catalog-skill"){const a=ct[Number(s.dataset.i)];return a?(S().skills.push({id:q("s_"),name:a.name,kind:"prompt",config:`来源：${a.url}
用途：${a.desc}
按该仓库 SKILL.md 的步骤执行；需要细节时先读仓库说明再动手。`,enabled:!0}),$(),u()):void 0}if(d==="refresh-local-skills")return lt().catch(w);if(d==="assign-local-skill"){const a=S(),i=s.dataset.path||"",c=s.dataset.name||i;if(!a||!i)return;const p="file:"+i;return a.skills.some(h=>String(h.config||"").trim()===p)?v("这个技能已经分配了"):(a.skills.push({id:q("s_"),name:c,kind:"prompt",config:p,enabled:!0}),$(),v(`已把「${c}」分配给 ${a.name}`),V().then(()=>lt()))}if(d==="add-skill")return S().skills.push({id:q("s_"),name:"",kind:"prompt",config:"",enabled:!0}),$(),u();if(d==="del-skill")return S().skills.splice(o,1),$(),u();if(d==="add-step")return P().steps.push({id:q("st_"),name:"新步骤",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}),$(),u();if(d==="del-step")return P().steps.splice(o,1),$(),u();if(d==="step-up"||d==="step-down"){const a=P(),i=d==="step-up"?o-1:o+1;return i<0||i>=a.steps.length?void 0:([a.steps[o],a.steps[i]]=[a.steps[i],a.steps[o]],$(),u())}if(d==="add-agent")return e.newAgent={mode:"pick"},H();if(d==="new-agent-close")return e.newAgent=null,H();if(d==="workbench-redesign"){const a=S();return a?(e.newAgent={mode:"wizard",editAgentId:a.id,layout:a.workbench?.layout||"three-pane",modules:a.workbench?.modules||["files","editor","chat"],previewTypes:a.workbench?.previewTypes||["txt","md","png","pdf"],customExt:""},H()):void 0}if(d==="new-agent-custom")return e.newAgent={mode:"wizard",layout:"three-pane",modules:["files","editor","chat"],previewTypes:["txt","md","png","pdf"],customExt:""},H();if(d==="new-agent-back")return e.newAgent={mode:"pick"},H();if(d==="new-agent-wizard-generate")return Xt();if(d==="new-agent-preset"){const a=(e.doc.agents||[]).find(c=>c.id===s.dataset.id);if(!a)return v("预设部门不存在",!0);const i=JSON.parse(JSON.stringify(a));return i.id=q("ag_"),i.name=rt(a.name),i.staff=[],i.enabled=!0,(!i.workbench||!i.workbench.template)&&(i.workbench=vt(i.id)),e.doc.agents.push(i),e.sel.agents=i.id,e.tab="agents",e.newAgent=null,$(),u()}if(d==="add-workflow"){const a={id:q("wf_"),name:"新工作流",description:"",trigger:"手动运行",enabled:!0,steps:[{id:q("st_"),name:"第一步",kind:"task",agentId:e.doc.agents[0]?.id||"",instructions:"",inputs:"",outputs:"",approval:!1,sla:"",enabled:!0,sqlProjectId:e.doc.sqlProjects[0]?.id||"",sql:""}],updatedAt:Date.now()};return e.doc.workflows.push(a),e.sel.workflows=a.id,$(),u()}if(d==="add-sql"){const a={id:q("sp_"),name:"新 SQL 项目",purpose:"",dialect:"sqlite",ddl:`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  body TEXT NOT NULL,
  at TEXT NOT NULL
);`,notes:`## 作用

## 怎么用

## 怎么写
`,tables:[],updatedAt:Date.now()};return e.doc.sqlProjects.push(a),e.sel.sql=a.id,e.schema=[],e.audit=[],$(),u()}if(d==="del-agent")return J("agents",S().id);if(d==="del-workflow")return J("workflows",P().id);if(d==="del-sql")return J("sql",A().id);if(d==="run-workflow")return e.dirty&&!confirm("有未保存的修改，运行时用的是已保存的版本。继续？")?void 0:ot(P().id);if(d==="run-selfcheck")return ot("wf_agent_selfcheck");if(d==="refresh-schema"){await R(A().id),r("#schema").innerHTML=F(A()),v("结构已刷新");return}if(d==="save-tables"){const a=A();return f("/studio/sql","POST",a).then(i=>{e.doc=i.doc,e.dirty=!1,v("字段说明已保存")}).catch(w)}if(d==="rebuild-sql"){const a=A();if(!confirm(`重建「${a.name}」：会删除库里所有数据，只保留 DDL。继续？`))return;try{const i=await f(`/studio/sql/${a.id}/rebuild`,"POST",{});e.schema=i.tables||[],e.consoleResult=null;const c=await f(`/studio/sql/${a.id}/audit`).catch(()=>({entries:[]}));e.audit=c.entries||[],u(),v("数据库已重建")}catch(i){v(i.message,!0)}return}if(d==="col-open"){e.editCol={table:s.dataset.table,name:s.dataset.col},e.addColFor=null,C();return}if(d==="col-cancel"||d==="col-add-cancel"){e.editCol=null,e.addColFor=null,C();return}if(d==="col-add-open"){e.addColFor=s.dataset.table,e.editCol=null,C();return}if(d==="col-save"){const a=s.closest(".table-card"),i=a.querySelector(".edit-name").value.trim(),c=a.querySelector(".edit-type").value,p=a.querySelector(".edit-nn").checked,h=a.querySelector(".edit-purpose").value,m=s.dataset.table,L=s.dataset.col;if(!i)return v("字段名不能为空",!0);const b=!!e.schema.find(g=>g.name===m)?.columns.find(g=>g.name===L)?.pk;return D({action:"alter_column",table:m,column:L,new:{name:i,kind:c,notNull:p,pk:b,purpose:h}})}if(d==="col-drop"){const a=s.dataset.table,i=s.dataset.col;return confirm(`删除字段「${a}.${i}」？该列数据会丢失。`)?D({action:"drop_column",table:a,column:i}):void 0}if(d==="col-add-save"){const a=s.closest(".table-card"),i=a.querySelector(".new-name").value.trim(),c=a.querySelector(".new-type").value,p=a.querySelector(".new-nn").checked,h=a.querySelector(".new-purpose").value;return i?D({action:"add_column",table:s.dataset.table,column:{name:i,kind:c,notNull:p,pk:!1,purpose:h}}):v("字段名不能为空",!0)}if(d==="drop-table"){const a=s.dataset.table;return confirm(`删除表「${a}」？表结构和数据都会删掉。`)?D({action:"drop_table",table:a}):void 0}if(d==="table-add-open"){e.addTable=!0,e.editCol=null,e.addColFor=null,e.newTable={name:"",purpose:"",columns:[{name:"id",kind:"INTEGER",pk:!0,notNull:!1},{name:"",kind:"TEXT",pk:!1,notNull:!1}]},C();return}if(d==="table-add-cancel"){e.addTable=!1,e.newTable=null,C();return}if(d==="nt-add"){e.newTable.columns.push({name:"",kind:"TEXT",pk:!1,notNull:!1}),C();return}if(d==="nt-del"){e.newTable.columns.splice(Number(s.dataset.i),1),C();return}if(d==="table-add-save"){const a=e.newTable,i=(a?.name||"").trim(),c=(a?.columns||[]).map(p=>({...p,name:p.name.trim()})).filter(p=>p.name);return i?c.length?D({action:"add_table",table:i,purpose:a.purpose,columns:c}):v("至少要有一个字段",!0):v("表名不能为空",!0)}if(d==="exec-sql")return ht()});async function N(){const t=await f("/studio/knowledge");e.kbList=t.data||[],(!e.kbSel||!e.kbList.some(n=>n.kb.id===e.kbSel))&&(e.kbSel=e.kbList[0]?.kb.id||null),e.kbSel&&await U()}async function U(){if(!e.kbSel){e.kbDocs=[],e.kbStats={};return}const t=await f(`/studio/knowledge/${encodeURIComponent(e.kbSel)}/docs`);e.kbDocs=t.docs||[],e.kbStats=t.stats||{}}function W(){return e.kbList.find(t=>t.kb.id===e.kbSel)||null}function Qt(){const t=W();if(!t){r("#panel").innerHTML='<div class="empty">左侧新建一个知识库。每个知识库一个 SQLite 文件，存切片与向量。</div>';return}const n=t.kb,s=t.stats||e.kbStats||{},d=e.kbHits;r("#panel").innerHTML=`
    <div class="panel-head">
      <div>
        <h1>${l(n.name)}</h1>
        <div class="sub">
          ${n.dim} 维 · ${l(n.model)} · ${l(n.api)} ·
          ${s.docs??e.kbStats.docs??0} 文档 /
          ${s.chunks??e.kbStats.chunks??0} 切片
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
        <label class="field"><span>名称</span><input id="k-name" type="text" value="${l(n.name)}" /></label>
        <label class="field" style="margin-top:8px"><span>用途</span><input id="k-purpose" type="text" value="${l(n.purpose)}" /></label>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>接口</span>
            <select id="k-api">
              ${["ollama","openai","local"].map(i=>`<option value="${i}" ${n.api===i?"selected":""}>${i}</option>`).join("")}
            </select>
          </label>
          <label class="field"><span>Base URL</span><input id="k-base" type="text" value="${l(n.baseUrl)}" placeholder="http://127.0.0.1:11434" /></label>
          <label class="field"><span>模型</span><input id="k-model" type="text" value="${l(n.model)}" placeholder="embeddinggemma-2:latest" /></label>
          <label class="field"><span>维度</span><input id="k-dim" type="number" min="64" max="3072" value="${n.dim}" /></label>
        </div>
        <label class="field" style="margin-top:8px"><span>API Key（留空表示本机 Ollama）</span><input id="k-key" type="password" value="${l(n.apiKey)}" autocomplete="off" /></label>
        <label class="field" style="margin-top:8px"><span>备注</span><textarea id="k-notes" rows="2">${l(n.notes)}</textarea></label>
        <div class="row" style="margin-top:10px">
          <button class="small danger" data-act="kb-reset">清空向量库</button>
          <span class="hint">${l(s.path||"")}</span>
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
          ${e.kbIngest?`<span class="hint">${l(e.kbIngest)}</span>`:""}
        </div>
      </div>
    </div>

    <div class="block">
      <header><h3>文档</h3><span class="hint">删除会同时删掉该文档的全部切片</span>
        <span class="grow"></span>
        <input id="kb-search" class="search-box" type="text" placeholder="搜索文档标题 / 来源…" value="${l(e.kbSearch||"")}" />
        <button class="small" data-act="refresh-kb">刷新</button></header>
      ${e.kbDocs.length?`<table class="table"><thead><tr><th>标题</th><th>切片</th><th>模型</th><th>来源</th><th>时间</th><th></th></tr></thead><tbody>
              ${e.kbDocs.map(i=>`<tr class="kb-doc-row" data-search="${l([i.title,i.source,i.model].join(" "))}">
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
        ${d?d.length?d.map(i=>`<div class="card">
                      <div class="row"><b>${l(i.title)}</b><span class="hint">片段 ${i.chunkIndex}</span>
                        <span class="grow"></span><span class="mono">score ${Number(i.score).toFixed(4)}</span></div>
                      <pre class="mono" style="white-space:pre-wrap;margin:8px 0 0">${l(i.text)}</pre>
                    </div>`).join(""):'<div class="empty">没有命中。换关键词或先入库。</div>':'<div class="hint">输入关键词后检索；未配置 Ollama 时会用本地哈希向量（结果可复现但语义较弱）。</div>'}
      </div>
    </div>
  `;const o=(i,c,p="input")=>{const h=r(i);h&&h.addEventListener(p,()=>{c(h)})};o("#k-name",i=>n.name=i.value),o("#k-purpose",i=>n.purpose=i.value),o("#k-api",i=>n.api=i.value,"change"),o("#k-base",i=>n.baseUrl=i.value),o("#k-model",i=>n.model=i.value),o("#k-dim",i=>n.dim=Number(i.value)||768),o("#k-key",i=>n.apiKey=i.value),o("#k-notes",i=>n.notes=i.value);const a=r("#kb-search");a&&a.addEventListener("input",()=>{e.kbSearch=a.value;const i=a.value.trim().toLowerCase();let c=0;E(".kb-doc-row").forEach(h=>{const m=!i||(h.dataset.search||"").toLowerCase().includes(i);h.style.display=m?"":"none",m&&(c+=1)});const p=r("#kb-no-hit");p&&(p.style.display=i&&!c?"":"none")})}const Ft=[{id:"three-pane",name:"三栏",desc:"文件树 / 编辑器 / Agent 对话"},{id:"split",name:"双栏",desc:"工作区 / 对话，适合核价与审批"},{id:"editor-first",name:"编辑器优先",desc:"图纸与报告占主区，对话收起"},{id:"board-first",name:"看板优先",desc:"订单与物流看板在前，文件在侧"}],bt=[["files","文件树"],["editor","编辑器"],["chat","Agent 对话"],["orders","订单"],["sql","SQL"],["approvals","审批"],["knowledge","知识库"],["monitor","监控"],["map","物流地图"],["terminal","终端"]],Gt=[["text","文本 / Markdown",["txt","md"]],["image","图片",["png","jpg","jpeg","webp","svg"]],["pdf","PDF · 阅读和复制",["pdf"]],["office","Office · 读写副本",["docx","xlsx","pptx"]],["data","CSV / JSON",["csv","json"]],["cad","CAD / 3D",["dwg","dxf","step","stp"]]];function vt(t){return{template:t||"custom",layout:"three-pane",modules:["files","editor","chat"],filePlugin:"builtin",previewTypes:["txt","md","png","pdf"],customExtensions:[],theme:"light",generatedBy:"fallback"}}function Wt(t){const n=e.newAgent;t.classList.remove("hidden"),t.innerHTML=`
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
            ${Ft.map(s=>`<label class="wizard-choice ${n.layout===s.id?"on":""}">
              <input type="radio" name="wb-layout" value="${s.id}" ${n.layout===s.id?"checked":""} />
              <b>${s.name}</b><span>${s.desc}</span>
            </label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>2</span>功能模块</h3>
          <div class="wizard-checks">
            ${bt.map(([s,d])=>`<label><input type="checkbox" data-wb-module value="${s}" ${n.modules.includes(s)?"checked":""} /> ${d}</label>`).join("")}
          </div>
        </section>
        <section class="wizard-section">
          <h3><span>3</span>文件预览插件</h3>
          <p class="hint">内置插件负责常见格式；要什么文件类型就勾什么，也可以在下面直接加扩展名。</p>
          <div class="wizard-checks">
            ${Gt.map(([s,d,o])=>`<label><input type="checkbox" data-wb-preview value="${o.join(",")}" ${o.some(a=>n.previewTypes.includes(a))?"checked":""} /> ${d}<small>${o.join(" / ")}</small></label>`).join("")}
          </div>
          <label class="field" style="margin-top:10px"><span>自定义扩展名（逗号分隔）</span>
            <input id="wb-custom-ext" type="text" value="${l(n.customExt||"")}" placeholder="例如：ofd, dwg, step, 7z" />
          </label>
        </section>
        <div class="wizard-note">生成后仍可在 Agent 配置页里改；文件预览插件会记录在工作台配置中。</div>
      </div>
      <div class="modal-foot">
        <button class="ghost" data-act="new-agent-back">返回预设</button>
        <span class="grow"></span>
        <button class="primary" data-act="new-agent-wizard-generate">管理员 Agent 生成并创建</button>
      </div>
    </div>`}async function Xt(){const t=document.querySelector('input[name="wb-layout"]:checked')?.value||"three-pane",n=E("[data-wb-module]:checked").map(o=>o.value),s=E("[data-wb-preview]:checked").flatMap(o=>o.value.split(",")),d=(r("#wb-custom-ext")?.value||"").split(/[,，\s]+/).map(o=>o.trim().replace(/^\./,"").toLowerCase()).filter(Boolean);if(!n.length)return v("至少选一个功能模块",!0);try{const o=await f("/studio/workbench/generate","POST",{layout:t,modules:n,previewTypes:s,customExtensions:d,theme:"light"});if(e.newAgent?.editAgentId){const c=e.doc.agents.find(p=>p.id===e.newAgent.editAgentId);if(!c)throw new Error("当前 Agent 不存在");return c.workbench=o.workbench,e.newAgent=null,$(),u(),v("工作台已重新生成"),V()}const a=(e.doc.agents||[]).find(c=>c.id!=="admin")||{},i=JSON.parse(JSON.stringify(a));i.id=q("ag_"),i.name=rt("新 Agent"),i.role="",i.systemPrompt="",i.enabled=!0,i.rules=[],i.skills=[],i.staff=[],i.tools=[],i.workbench=o.workbench,i.provider&&(i.provider.apiKey=""),e.doc.agents.push(i),e.sel.agents=i.id,e.tab="agents",e.newAgent=null,$(),u(),v("管理员 Agent 已生成工作台")}catch(o){v(o.message,!0)}}function H(){const t=r("#modal");if(t){if(e.newAgent){if(e.newAgent.mode==="wizard")return Wt(t);const n=(e.doc.agents||[]).filter(s=>s.id!=="admin");t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card preset-modal">
        <header class="modal-head">
          <div><h2>新建 Agent</h2><span class="hint">先选一个部门预设，或从空白 Agent 开始</span></div>
          <span class="grow"></span>
          <button class="ghost" data-act="new-agent-close">关闭</button>
        </header>
        <div class="modal-body">
          <div class="preset-grid">
            ${n.map(s=>`<button class="preset-card" data-act="new-agent-preset" data-id="${l(s.id)}" type="button">
                  <span class="preset-mark">${l((s.name||"A").slice(0,1))}</span>
                  <b>${l(s.name)}</b>
                  <span>${l(s.role||"未写职能")}</span>
                  <em>${s.rules.length} 规则 · ${s.skills.length} 技能 · ${s.tools?.length||0} 工具</em>
                  <small>工作台：${l(s.workbench?.layout||"三栏")} · ${(s.workbench?.modules||[]).length||0} 个模块 · ${(s.workbench?.previewTypes||[]).length||0} 种预览</small>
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
          <span class="hint">${l(n.provider)} · ${n.ms} ms · 评分 ${n.scoreBefore} → ${n.scoreAfter}</span>
          <span class="grow"></span>
          <button class="ghost" data-act="opt-close">关闭</button>
          <button class="primary" data-act="opt-apply">应用到表单</button>
        </header>
        <div class="modal-body grid2">
          <div class="block"><header><h3>原文</h3></header><pre class="mono opt-pre">${l(n.before||"（空）")}</pre></div>
          <div class="block"><header><h3>加工后（可再改）</h3></header>
            <textarea id="opt-after" class="opt-after" rows="16">${l(n.after)}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          ${n.notes.map(d=>`<span class="chip">${l(d)}</span>`).join("")}
        </div>
      </div>`;const s=r("#opt-after");s&&s.addEventListener("input",()=>e.optimize.after=s.value);return}if(e.chat.open){const n=S();t.classList.remove("hidden"),t.innerHTML=`
      <div class="modal-card chat-card">
        <header class="modal-head">
          <h2>试运行 · ${l(n?n.name:"")}</h2>
          <span class="hint">提示词 + 规则 + 技能 + 检索片段 + 工具结果 → 供应商</span>
          <span class="grow"></span>
          <button class="ghost" data-act="close-chat">关闭</button>
        </header>
        <div class="chat-log" id="chat-log">
          ${e.chat.messages.length?e.chat.messages.map(o=>{if(o.role==="user")return`<div class="msg me">${l(o.content)}</div>`;const a=o.meta||{};return`<div class="msg bot ${o.error?"err":""}">
                      <div class="msg-body">${l(o.content)}</div>
                      ${a.sources?.length?`<div class="msg-meta">来源：${a.sources.map(i=>`<span class="chip">${l(i.title)} · ${Number(i.score).toFixed(3)}</span>`).join("")}</div>`:""}
                      ${a.tools?.length?`<div class="msg-meta">工具：${a.tools.map(i=>`<span class="chip ${i.ok?"":"bad"}">${l(i.name)} · ${i.ms} ms${i.cached?" · 缓存":""}</span>`).join("")}</div>`:""}
                      ${a.provider?`<div class="msg-meta">${a.provider.used?"模型":"兜底"} · ${l(a.provider.model)} · ${a.latencyMs||0} ms · 上下文 ${a.contextChars||0} 字</div>`:""}
                    </div>`}).join(""):'<div class="empty">问一句试试：矿卡 10L 怎么选？</div>'}
          ${e.chat.loading?'<div class="msg bot"><div class="msg-body muted">思考中…</div></div>':""}
        </div>
        <div class="chat-input">
          <textarea id="chat-input" rows="2" placeholder="Ctrl+Enter 发送">${l(e.chat.draft)}</textarea>
          <button class="primary" data-act="send-chat" ${e.chat.loading?"disabled":""}>发送</button>
        </div>
      </div>`;const s=r("#chat-input");s&&(s.addEventListener("input",()=>e.chat.draft=s.value),s.addEventListener("keydown",o=>{o.key==="Enter"&&(o.ctrlKey||o.metaKey)&&(o.preventDefault(),ft())}),s.focus());const d=r("#chat-log");d&&(d.scrollTop=d.scrollHeight);return}t.classList.add("hidden"),t.innerHTML=""}}async function Y(t,n=-1){const s=S();if(!s)return;let d="";t==="prompt"?d=s.systemPrompt:t==="rule"?d=s.rules[n]?.content||s.rules[n]?.title||"":d=s.skills[n]?.config||s.skills[n]?.name||"";try{v("加工中…");const a=(await f("/studio/optimize","POST",{kind:t,text:d,agentId:s.id,provider:s.provider})).result;e.optimize={...a,kind:t,index:n},u()}catch(o){v(o.message,!0)}}function Jt(){const t=e.optimize,n=S();!t||!n||(t.kind==="prompt"&&(n.systemPrompt=t.after),t.kind==="rule"&&n.rules[t.index]&&(n.rules[t.index].content=t.after),t.kind==="skill"&&n.skills[t.index]&&(n.skills[t.index].config=t.after),e.optimize=null,$(),u(),v("已应用，记得保存 Agent"))}async function Yt(){const t=S(),n=r("#prov-result");if(!(!t||!n)){n.textContent="测试中…";try{const d=(await f(`/studio/agents/${t.id}/provider/test`,"POST",{provider:t.provider})).result;n.textContent=d.ok?`连接正常 · ${d.ms} ms · ${d.model}`:`失败：${d.error}`,n.className=d.ok?"hint ok":"hint bad"}catch(s){n.textContent=`失败：${s.message}`,n.className="hint bad"}}}async function Vt(){const t=S(),n=r("#tool-out");if(!t||!n)return;const s=(r("#tool-input")?.value||"").trim();n.textContent="执行中…";try{const o=(await f(`/studio/agents/${t.id}/tools/run`,"POST",{input:s,tools:t.tools})).tools||[];n.innerHTML=o.map(i=>`<span class="chip ${i.ok?"":"bad"}">${l(i.name)} · ${i.status||"-"} · ${i.ms} ms${i.cached?" · 缓存":""}</span>`).join(" "),e.toolRuns=o;const a=o[0];a&&(n.innerHTML+=`<pre class="mono" style="white-space:pre-wrap;margin:6px 0 0">${l(a.body||a.error)}</pre>`)}catch(d){n.textContent=`失败：${d.message}`}}async function ft(){const t=S();if(!t||e.chat.loading)return;const n=(e.chat.draft||"").trim();if(n){e.chat.messages.push({role:"user",content:n}),e.chat.draft="",e.chat.loading=!0,u();try{const s=await f(`/studio/agents/${t.id}/chat`,"POST",{message:n});e.chat.messages.push({role:"assistant",content:s.answer,meta:s})}catch(s){e.chat.messages.push({role:"assistant",content:`请求失败：${s.message}`,error:!0})}e.chat.loading=!1,u()}}async function Zt(){const t=W()?.kb;if(t)try{await f("/studio/knowledge","POST",t),await N(),u(),v("知识库已保存")}catch(n){v(n.message,!0)}}async function te(){const t=W()?.kb;if(!t)return;const n=(r("#k-title")?.value||"").trim(),s=(r("#k-text")?.value||"").trim();if(!s)return v("正文不能为空",!0);const d=Number(r("#k-max")?.value)||600,o=Number(r("#k-overlap")?.value)||80;try{v("切片与嵌入中…");const a=await f(`/studio/knowledge/${encodeURIComponent(t.id)}/ingest`,"POST",{title:n||"未命名文档",text:s,maxChars:d,overlap:o,allowFallback:!0});e.kbIngest=`已入库 ${a.result.chunks} 片 / ${a.result.dim} 维 · ${a.result.source} · ${a.result.ms} ms`,await N(),u(),v(`已入库 ${a.result.chunks} 片，共 ${e.kbStats.chunks||0} 片`)}catch(a){v(a.message,!0)}}async function ee(){const t=W()?.kb;if(!t)return;const n=(r("#k-query")?.value||"").trim();if(!n)return v("检索词不能为空",!0);const s=Number(r("#k-topk")?.value)||4;try{const d=await f(`/studio/knowledge/${encodeURIComponent(t.id)}/search`,"POST",{query:n,topK:s,allowFallback:!0});e.kbHits=d.hits||[],u()}catch(d){v(d.message,!0)}}gt();
