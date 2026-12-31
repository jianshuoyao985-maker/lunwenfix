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
  function comparison(container,data,name) {
    const box=el('section',null,'audit-compare');
    box.append(el('h3','修复前后对比'),el('p','所选 '+data.changes.length+' 项中，复检符合 '+data.verified+' 项。明确差异从 '+data.before.issue+' 项变为 '+data.after.issue+' 项。'));
    const list=el('ul',null,'compare-list');
    let cursor=0;
    const more=button('查看更多',next);
    function next() {
      for(const row of data.changes.slice(cursor,cursor+10)) {
        const li=el('li');
        li.append(el('span',row.where+' · '+row.group+' · '+row.title),el('strong',row.before+' → '+row.after),
          el('span',row.verified?'复检符合':'仍待核对，目标 '+row.target,row.verified?'verified':'warning-line'));
        list.append(li);
      }
      cursor+=10;more.hidden=cursor>=data.changes.length;
    }
    next();
    box.append(list,more,el('p','复检读取了新文件中的格式值。另有 '+data.after.unknown+' 项待确认、'+data.after.review+' 项需手动核对，详见报告。','small-note'),
      button('下载复检报告 .txt',()=>download(data,name),'button outline'));
    container.append(box);
  }
  function mount(panel,onFix) {
    let data,selected,filter,group,page,busy=false,apply;
    function clear() {data=null;selected=null;apply=null;panel.hidden=true;panel.replaceChildren();}
    function render(report,name) {
      clear();data=report;
      const choices=report.items.filter(r=>r.state==='issue').map(r=>r.id);
      selected=new Set(choices);page=0;group='';
      filter=Object.keys(stateNames).find(k=>report.counts[k]) || 'issue';
      panel.hidden=false;
      const head=el('div',null,'audit-head'),title=el('h2','论文格式体检');
      title.id='auditTitle';
      head.append(title,button('下载体检报告 .txt',()=>download(report,name)));
      panel.append(head,el('p',name+' · '+report.paragraphs+' 段 · '+report.sections+' 节','small-note'));
      const note=report.rows.length?'按已设置的 '+report.rows.length+' 类格式检查，'+report.counts.pass+' 项符合。段落编号含空段和表格，最终分页请在 Word 中确认。':
        '未设置格式标准，本次检查文档结构。选择学校模板或输入要求后可比较具体格式。';
      panel.append(el('p',note,'audit-intro'));
      if(!report.rows.length)panel.append(button('设置格式标准',()=>document.getElementById('openStandard').click()));
      if(report.missing.length)panel.append(el('p','未找到可检查的段落　'+report.missing.join('、'),'small-note'));
      const tabs=el('div',null,'audit-tabs'),toolbar=el('div',null,'audit-toolbar'),list=el('div',null,'audit-items');
      const select=el('select',null,'rule-select');select.setAttribute('aria-label','筛选格式类别');
      const pager=el('div',null,'audit-pager'),notice=el('p','','small-note');
      const actions=el('div',null,'audit-actions'),chosen=el('span');
      const back=button('返回修复选项',()=>{actions.scrollIntoView({block:'center'});apply.focus({preventScroll:true});});
      back.hidden=true;
      chosen.setAttribute('role','status');
      function count() {
        chosen.textContent='已选 '+selected.size+' 项';
        const initial=selected.size===choices.length && choices.every(id=>selected.has(id));
        apply.textContent=initial?'一键修复':'修复所选';
        apply.disabled=!selected.size||busy;
      }
      apply=button('一键修复',()=>{if(selected.size && !busy)onFix(new Set(selected),report);},'button');
      apply.id='repairSelected';
      const reset=button('仅选明确差异',()=>{selected=new Set(choices);update();});
      const none=button('清空选择',()=>{selected.clear();update();});
      actions.append(chosen,reset,none,apply);
      actions.hidden=!(report.counts.issue+report.counts.unknown);
      const scopeBtn=button('',()=>{
        const rows=visible().filter(r=>r.id);
        const all=rows.every(r=>selected.has(r.id));
        for(const r of rows)all?selected.delete(r.id):selected.add(r.id);
        update();
      });
      function visible() {return report.items.filter(r=>r.state===filter && (!group||group===r.group));}
      function toggleLabel() {
        const rows=visible();
        scopeBtn.hidden=filter==='review'||!rows.length;
        scopeBtn.textContent=rows.every(r=>selected.has(r.id))?'取消本组':'选择本组';
      }
      function showPage(n) {
        page=n;update();
        tabs.scrollIntoView({block:'start'});
      }
      function update() {
        for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.state===filter));
        const rows=visible(),size=20;
        list.replaceChildren();pager.replaceChildren();
        notice.textContent=filter==='issue'?'默认选中明确差异。可取消单项或整组，修复会生成新文件。':
          filter==='unknown'?'继承值不明、含局部样式或需确认的版面建议，默认不改。选中后会写入对应格式。':'只提示风险，不会改写对象、文字、域或编号。';
        if(!rows.length)list.append(el('p','此类别未发现项目。','small-note'));
        for(const r of rows.slice(page*size,(page+1)*size)) {
          const row=el(r.id?'label':'div',null,'audit-row');
          if(r.id) {
            const check=el('input');check.type='checkbox';check.checked=selected.has(r.id);check.dataset.issue=r.id;
            check.addEventListener('change',()=>{check.checked?selected.add(r.id):selected.delete(r.id);count();toggleLabel();});
            row.append(check);
          }
          const detail=el('span',null,'audit-detail');
          detail.append(el('small',r.where+' · '+r.group),el('strong',r.title));
          if(r.hint)detail.append(el('span',r.hint,'audit-hint'));
          row.append(detail);
          if(r.id) {
            const delta=el('span',null,'audit-delta');
            delta.append(el('span',r.before),el('span',' → '),el('strong',r.target));
            row.append(delta);
          }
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
      for(const [key,label] of Object.entries(stateNames)) {
        const tab=button(label+' '+report.counts[key],()=>{filter=key;regroup();},'audit-tab');
        tab.dataset.state=key;tabs.append(tab);
      }
      select.addEventListener('change',()=>{group=select.value;page=0;update();});
      toolbar.append(select,scopeBtn);
      panel.append(tabs,notice,actions);
      const progress=el('p','','action-status');progress.id='repairStatus';progress.setAttribute('role','status');panel.append(progress,toolbar,list,pager,back);
      regroup();window.LunwenMobileTabs?.setActive('auditPanel');panel.focus({preventScroll:true});panel.scrollIntoView({block:'start'});
    }
    return {render,clear,get current(){return data;},setBusy(value){
      busy=value;
      if(apply)apply.disabled=busy||!selected.size;
      panel.querySelectorAll('.audit-items,.audit-actions,.audit-toolbar,.audit-tabs,.audit-pager').forEach(node=>node.inert=busy);
    }};
  }
  return {mount,comparison};
})();
