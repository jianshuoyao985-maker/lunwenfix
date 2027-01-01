"use strict";
window.LunwenAuditUI = (() => {
  const stateNames={issue:'明确差异',unknown:'待确认',review:'手动核对'};
  const el=(...args)=>window.LunwenDownloads.el(...args);
  function button(text,action,cls='text-button') {
    const n=el('button',text,cls);n.type='button';n.addEventListener('click',action);return n;
  }
  const summary=c=>'符合 '+c.pass+' 项，明确差异 '+c.issue+' 项，待确认 '+c.unknown+' 项，手动核对 '+c.review+' 项';
  const description=r=>[r.where,r.group+' · '+r.title,r.id?r.before+' → '+r.target:'',r.hint].filter(Boolean).join('　');
  function download(data,name) {
    const after=!!data.changes;
    const lines=['论文 Fix · '+(after?'修复与复检报告':'格式体检报告'),'',
      '按文档内的段落和分节定位，段落序号含空段、表格。未模拟 Word 实际分页。','',
      '检查标准',...data.rows.map(r=>r.label+'　'+r.value)];
    if(data.coverage) {
      const {text,checked,excluded,categories}=data.coverage;
      lines.push('','比较范围　'+checked+' / '+text+' 个非空段落',...categories.map(r=>r.label+'　符合 '+r.pass+'，差异 '+r.issue+'，待确认 '+r.unknown),
        ...Object.entries(excluded).map(([reason,n])=>'跳过　'+reason+' '+n+' 段'));
    }
    if(!data.rows.length)lines.push('未设置格式标准，仅检查文档结构。');
    if(data.missing.length)lines.push('未找到可检查段落的类别　'+data.missing.join('、'));
    if(after) {
      lines.push('','修复前　'+summary(data.before),'复检后　'+summary(data.after),
        '','选择 '+data.changes.length+' 项，复检符合 '+data.verified+' 项',
        ...data.changes.map(r=>[r.where,r.group+' · '+r.title,r.before+' → '+r.after,'目标 '+r.target,r.verified?'符合':'待核对'].join('　')));
    } else lines.push('','体检结果　'+summary(data.counts));
    for(const [key,title] of Object.entries(stateNames)) {
      const rows=(after?data.pending:data.items).filter(r=>r.state===key);
      if(rows.length)lines.push('',(after?'复检 · ':'')+title+'（'+rows.length+'）',...rows.map(description));
    }
    lines.push('','本报告仅依据文档格式信息和结构生成，请在 Word 或 WPS 中核对最终版面。');
    const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
    const link=el('a');link.href=url;link.download=name.replace(/\.docx$/i,'')+(after?'_复检报告.txt':'_格式体检.txt');
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function coverageBox(coverage,missing=[]) {
    const box=el('section',null,'coverage-box'),known=coverage.categories.reduce((n,r)=>n+r.pass+r.issue,0);
    const passed=coverage.categories.reduce((n,r)=>n+r.pass,0),skipped=Object.values(coverage.excluded).reduce((a,b)=>a+b,0);
    const percent=known?Math.floor(passed*100/known):null;
    const metric=el('div',null,'coverage-metric');
    metric.append(el('strong',known?percent+'%':'—'),el('span',known?'已确认项符合率':'暂不计分'));
    const story=el('div',null,'coverage-story');
    story.append(el('strong',known?passed+' / '+known+' 项明确符合':'没有可直接比较的格式值'),
      el('p','共 '+coverage.text+' 个非空段落，'+coverage.checked+' 段参与格式比较，'+skipped+' 段受保护。未配置、待确认和版面建议不计入符合率。','small-note'));
    const more=el('details',null,'coverage-more');
    more.append(el('summary','查看各类检查范围'));
    const list=el('ul');
    for(const cat of coverage.categories)list.append(el('li',cat.label+'　符合 '+cat.pass+' · 差异 '+cat.issue+' · 待确认 '+cat.unknown));
    for(const [reason,n] of Object.entries(coverage.excluded))list.append(el('li',reason+'　跳过 '+n+' 段'));
    if(missing.length)list.append(el('li','未匹配　'+missing.join('、')));
    if(!list.children.length)list.append(el('li','尚无可比较的格式项，请先设置规范。'));
    more.append(list,el('p','一段文字可比较多项属性。符合率只反映可确认的属性，学校要求与最终分页请另行核对。','small-note'));
    story.append(more);box.append(metric,story);return box;
  }
  function comparison(container,data,name,actions={}) {
    const box=el('section',null,'audit-compare');
    box.append(el('h3','修复前后对比'),el('p','所选 '+data.changes.length+' 项中，复检符合 '+data.verified+' 项。明确差异从 '+data.before.issue+' 项变为 '+data.after.issue+' 项。'));
    if(data.coverage)box.append(coverageBox(data.coverage,data.missing));
    if(data.verified!==data.changes.length || data.missing.length)
      box.append(el('p','仍有无法验证或未匹配的项目，请查看详情并在 Word 中核对。','warning-line'));
    const list=el('ul',null,'compare-list');
    let cursor=0;
    const more=button('查看更多',next);
    function next() {
      for(const row of data.changes.slice(cursor,cursor+8)) {
        const li=el('li');
        li.append(el('span',row.where+' · '+row.group+' · '+row.title),el('strong',row.before+' → '+row.after),
          el('span',row.verified?'复检符合':'仍待核对，目标 '+row.target,row.verified?'verified':'warning-line'));
        const links=el('div',null,'compare-links');
        if(actions.preview && row.index!=null)links.append(button('查看对比',()=>actions.preview(row.index)));
        if(actions.omit)links.append(button('撤销此项',()=>actions.omit(row.id)));
        if(links.children.length)li.append(links);
        list.append(li);
      }
      cursor+=8;more.hidden=cursor>=data.changes.length;
    }
    next();
    box.append(list,more,el('p','已回读新文件。另有 '+data.after.unknown+' 项待确认或可选、'+data.after.review+' 项需手动核对。'+(actions.omit?'撤销后请重新确认生成。':''),'small-note'),
      button('下载复检报告 .txt',()=>download(data,name),'button outline'));
    container.append(box);
  }
  function mount(panel,onFix,hooks) {
    let data,selected,filter,group,page,busy=false,apply,refresh,confirming=false;
    const preview=(i,after)=>window.LunwenPreview.show(data,i,selected,after?null:hooks.classify,hooks.kinds,after);
    const selectionChanged=()=>{hooks.changed();refresh?.();};
    function clear() {
      window.LunwenPreview.close();data=null;selected=null;apply=null;refresh=null;confirming=false;
      panel.hidden=true;panel.replaceChildren();
    }
    function render(report,name) {
      clear();data=report;
      const choices=report.items.filter(r=>r.state==='issue').map(r=>r.id);
      selected=new Set(choices);page=0;group='';
      const categories={issue:'明确差异',unknown:'待确认',layout:'图表与分页',review:'手动核对'};
      const state=r=>r.optional?'layout':r.state;
      const totals=Object.fromEntries(Object.keys(categories).map(key=>[key,report.items.filter(r=>state(r)===key).length]));
      filter=Object.keys(categories).find(k=>totals[k]) || 'issue';
      panel.hidden=false;
      const head=el('div',null,'audit-head'),title=el('h2','论文格式体检');
      title.id='auditTitle';
      head.append(title,button('下载体检报告 .txt',()=>download(report,name)));
      const overview=el('div',null,'audit-overview');
      overview.append(coverageBox(report.coverage,report.missing));
      const note=report.rows.length?'已检查 '+report.rows.length+' 类格式 · '+report.paragraphs+' 段 · '+report.sections+' 节，段落编号含空段和表格。':
        '本次只检查文档结构。选择学校模板或输入要求后，才能比较字体、字号和页边距等具体格式。';
      overview.append(el('p',note,'audit-intro'));
      if(!report.rows.length)overview.append(button('设置格式标准',()=>hooks.stage(2),'button outline'));
      if(report.missing.length)overview.append(el('p','未找到可检查的类别　'+report.missing.join('、'),'warning-line'));
      const locator=el('div',null,'paragraph-locator'),input=el('input');input.type='number';input.min=1;input.max=report.paragraphs;
      input.placeholder='段落序号';input.setAttribute('aria-label','输入段落序号');
      const locate=()=>{
        if(!report.previews.has(+input.value-1)){input.setCustomValidity('请输入现有的段落序号');input.reportValidity();return;}
        input.setCustomValidity('');preview(+input.value-1);
      };
      input.oninput=()=>input.setCustomValidity('');
      input.onkeydown=e=>{if(e.key==='Enter')locate();};
      locator.append(input,button('定位段落',locate));
      overview.append(locator);panel.append(head,overview);
      const tabs=el('div',null,'audit-tabs'),toolbar=el('div',null,'audit-toolbar'),list=el('div',null,'audit-items');
      const select=el('select',null,'rule-select');select.setAttribute('aria-label','筛选格式类别');
      const pager=el('div',null,'audit-pager'),notice=el('p','','small-note');
      const actions=el('div',null,'audit-actions'),chosen=el('span');
      const back=button('返回修复选项',()=>{actions.scrollIntoView({block:'center'});apply.focus({preventScroll:true});});
      chosen.setAttribute('role','status');
      function count() {
        chosen.textContent='已选 '+selected.size+' 项';
        apply.textContent=confirming?'确认并生成新文档':'下一步，确认修复';
        apply.disabled=!selected.size||busy;
        hooks.count(selected.size);
      }
      apply=button('',()=>{
        if(!selected.size||busy)return;
        if(!confirming){hooks.stage(4);return;}
        // Freeze each selected page-number target so reinspection does not propose the opposite value.
        const plan=new Map();
        for(const row of report.items)if(row.control && selected.has(row.id)){
          const {section,key,value}=row.control;
          plan.set(section,{...plan.get(section),[key]:value});
        }
        onFix(new Set(selected),report,{kinds:hooks.kinds,pageNumbers:plan});
      },'button');
      apply.id='repairSelected';
      const reset=button('仅选明确差异',()=>{selected=new Set(choices);selectionChanged();});
      const none=button('清空选择',()=>{selected.clear();selectionChanged();});
      const returnBtn=button('返回体检',()=>hooks.stage(3));
      actions.append(chosen,reset,none,returnBtn,apply);
      const scopeBtn=button('',()=>{
        const rows=visible().filter(r=>r.id);
        const all=rows.every(r=>selected.has(r.id));
        for(const r of rows)all?selected.delete(r.id):selected.add(r.id);
        selectionChanged();
      });
      function visible() {return report.items.filter(r=>(confirming?selected.has(r.id):state(r)===filter) && (!group||group===r.group));}
      function toggleLabel() {
        const rows=visible();
        scopeBtn.hidden=confirming||filter==='review'||filter==='layout'||!rows.length;
        scopeBtn.textContent=rows.every(r=>selected.has(r.id))?'取消本组':'选择本组';
      }
      function showPage(n) {page=n;update();toolbar.scrollIntoView({block:'start'});}
      function pageControl(row,r,check) {
        const {section,key,value}=r.control;
        const box=el('div',null,'number-choice');
        const updateValue=v=>{
          r.target=key==='fmt'?window.LunwenLayout.formats[v]:v==='continue'?'续前节':String(v);
          r.control.value=v;check.checked=true;selected.add(r.id);hooks.changed();count();
          row.querySelector('.audit-delta strong').textContent=r.target;
        };
        const dropdown=el('select',null,'rule-select');dropdown.setAttribute('aria-label',r.where+' '+r.title);
        if(key==='fmt'){
          for(const [v,label] of Object.entries(window.LunwenLayout.formats))dropdown.add(new Option(label,v));
          dropdown.value=value;dropdown.onchange=()=>updateValue(dropdown.value);box.append(dropdown);
        }else{
          const n=el('input');n.type='number';n.min=1;n.max=9999;n.value=value==='continue'?1:value;n.setAttribute('aria-label','起始页码');
          dropdown.add(new Option('续前节','continue'));dropdown.add(new Option('指定起始页码','start'));
          dropdown.value=value==='continue'?'continue':'start';n.hidden=dropdown.value==='continue';
          dropdown.onchange=()=>{n.hidden=dropdown.value==='continue';updateValue(n.hidden?'continue':n.value);};
          n.onchange=()=>{if(!n.value || !n.checkValidity()){n.value='1';}updateValue(n.value);};
          box.append(dropdown,n);
        }
        row.append(box);
      }
      function update() {
        overview.hidden=tabs.hidden=confirming;
        reset.hidden=none.hidden=confirming;returnBtn.hidden=!confirming;
        actions.hidden=!confirming && !(report.counts.issue+report.counts.unknown);
        title.textContent=confirming?'确认本次修复':'论文格式体检';
        panel.dataset.confirm=String(confirming);
        for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.state===filter));
        const rows=visible(),size=16;
        page=Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1));
        list.replaceChildren();pager.replaceChildren();
        notice.textContent=confirming?'下方只显示已选项目。点击移除可保留该项原样，确认后将从原稿生成并复检。':
          filter==='issue'?(totals.issue?'已选中明确差异。可查看段落、取消单项，或按类别批量选择。':'当前没有明确差异。请同时核对覆盖范围和待确认项。'):
          filter==='unknown'?'继承值不明或含局部样式，默认保留。选中后将明确写入对应格式。':
          filter==='layout'?'这些操作可能改变版面，需要逐项选择。只对符合条件的简单对象提供调整。':'仅提示需手动核对的内容。复杂对象和引用域保留原样。';
        if(!rows.length)list.append(el('p',confirming?'本组已无选项，可返回体检重新选择。':'此类别暂未发现项目。','small-note'));
        for(const r of rows.slice(page*size,(page+1)*size)) {
          const row=el('div',null,'audit-row');let check;
          if(r.id && !confirming) {
            check=el('input');check.type='checkbox';check.checked=selected.has(r.id);check.dataset.issue=r.id;
            check.setAttribute('aria-label',r.where+' '+r.title);
            check.id='issue-'+r.id.replace(':','-');
            check.addEventListener('change',()=>{check.checked?selected.add(r.id):selected.delete(r.id);hooks.changed();count();toggleLabel();});
            row.append(check);
          }
          const detail=el(check?'label':'div',null,'audit-detail');
          if(check)detail.htmlFor=check.id;
          detail.append(el('small',r.where+' · '+r.group),el('strong',r.title));
          if(r.hint)detail.append(el('span',r.hint,'audit-hint'));
          row.append(detail);
          if(r.id) {
            const delta=el('span',null,'audit-delta');
            delta.append(el('span',r.before),el('span',' → '),el('strong',r.target));
            row.append(delta);
          }
          const links=el('div',null,'row-controls');
          if(r.index!=null && report.previews.has(r.index))links.append(button('定位预览',()=>preview(r.index)));
          if(confirming)links.append(button('移除',()=>{selected.delete(r.id);selectionChanged();}));
          if(links.children.length)row.append(links);
          if(!confirming && r.control)pageControl(row,r,check);
          list.append(row);
        }
        if(rows.length>size) {
          const prev=button('上一页',()=>showPage(page-1)),next=button('下一页',()=>showPage(page+1));
          prev.disabled=page===0;next.disabled=(page+1)*size>=rows.length;
          pager.append(prev,el('span',(page+1)+' / '+Math.ceil(rows.length)),next);
        }
        back.hidden=rows.length<=5 || actions.hidden;
        toggleLabel();count();
      }
      function regroup() {
        group='';page=0;
        select.replaceChildren(new Option('全部类别',''));
        for(const value of new Set(visible().map(r=>r.group)))select.add(new Option(value,value));
        update();
      }
      for(const [key,label] of Object.entries(categories)) {
        const tab=button(label+' '+totals[key],()=>{filter=key;regroup();},'audit-tab');
        tab.dataset.state=key;tabs.append(tab);
      }
      select.addEventListener('change',()=>{group=select.value;page=0;update();});
      toolbar.append(select,scopeBtn);
      panel.append(tabs,notice,actions);
      const progress=el('p','','action-status');progress.id='repairStatus';progress.setAttribute('role','status');panel.append(progress,toolbar,list,pager,back);
      refresh=(mode,focus)=>{
        if(focus && totals[focus])filter=focus;
        const topic=focus && report.items.find(r=>r.group===focus && r.optional) || (focus && report.items.find(r=>r.group===focus));
        if(topic)filter=state(topic);
        if(typeof mode==='boolean' && (confirming!==mode||focus)){
          confirming=mode;regroup();
          if(topic){select.value=focus;group=focus;update();}
        }
        else update();
      };
      regroup();
    }
    return {render,clear,preview,get current(){return data;},get count(){return selected?.size||0;},
      omit(id){selected?.delete(id);selectionChanged();hooks.stage(selected.size?4:3);},
      show(confirm,focus){if(data)refresh(confirm,focus);},
      setBusy(value){
        busy=value;
        if(apply)apply.disabled=busy||!selected.size;
        panel.querySelectorAll('.audit-items,.audit-actions,.audit-toolbar,.audit-tabs,.audit-pager,.paragraph-locator').forEach(node=>node.inert=busy);
      }};
  }
  return {mount,comparison};
})();
