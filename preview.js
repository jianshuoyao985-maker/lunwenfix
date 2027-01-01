"use strict";
window.LunwenPreview=(()=>{
  const el=(...args)=>window.LunwenDownloads.el(...args);
  const $=id=>document.getElementById(id);
  const dialog=$('previewDialog'),content=$('previewContent');
  $('closeParagraph').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>content.replaceChildren());
  const fonts=name=>'"'+String(name||'').replace(/["\\\r\n]/g,'')+'"';
  function sample(heading,paragraph,style) {
    const wrap=el('section',null,'preview-sheet');
    const p=el('p',paragraph.text+(paragraph.truncated?'…':''),'preview-text');
    const leading=style.line;
    Object.assign(p.style,{
      fontFamily:[style.latin_font && fonts(style.latin_font),style.font && fonts(style.font),'serif'].filter(Boolean).join(','),
      fontSize:(style.size||12)+'pt',fontWeight:style.bold?'700':'400',
      lineHeight:!leading?'1.5':leading.mode==='multiple'?String(leading.value):Math.max(leading.mode==='atLeast'?style.size||12:0,leading.value)+'pt',
      textIndent:(style.hanging?-style.hanging:style.first_line||0)+'em',paddingInlineStart:(style.hanging||0)+'em',
      textAlign:style.align==='both'?'justify':style.align||'left',
      marginTop:(style.space_before||0)+'pt',marginBottom:(style.space_after||0)+'pt'
    });
    wrap.append(el('h3',heading),p);
    return wrap;
  }
  function show(report,index,selected,onClassify,overrides,after) {
    if(!report?.previews?.has(index))return;
    const current=report.previews.get(index);
    content.replaceChildren();
    const label=window.LunwenRules.labels[current.kind];
    $('previewTitle').textContent='第 '+(index+1)+' 段 · '+(label||'受保护或空段');
    const controls=el('div',null,'preview-context');
    for(const at of [index-1,index+1]){
      const near=report.previews.get(at);
      if(!near?.text)continue;
      const btn=el('button',(at<index?'上一段　':'下一段　')+near.text.slice(0,45)+(near.text.length>45?'…':''),'text-button');
      btn.type='button';btn.onclick=()=>show(report,at,selected,onClassify,overrides,after);controls.append(btn);
    }
    const active=report.items.filter(r=>r.index===index && r.id && selected.has(r.id));
    const target={...current.style};
    for(const row of active) {
      const prop=row.id.split(':')[1];
      if(Object.hasOwn(current.patch||{},prop))target[prop]=current.patch[prop];
    }
    if(current.text) {
      const sheets=el('div',null,'preview-pair');
      sheets.append(sample('原稿',current,current.style||{}));
      if(current.kind)sheets.append(sample(after?'生成后 · 回读':'按已选项修复后',current,after?.previews.get(index)?.style||target));
      content.append(sheets);
    } else content.append(el('p','此段没有可预览的普通文本，请参考相邻段落和下方提示。'));
    const changes=el('ul',null,'preview-changes');
    for(const r of report.items.filter(r=>r.index===index)){
      const value=r.id?(selected.has(r.id)?'已选 · ':'保留 · ')+r.title+'　'+r.before+' → '+r.target:r.title;
      changes.append(el('li',value));
    }
    if(changes.children.length)content.append(changes);
    content.append(el('p','仅在本机显示段落摘录。按首个文字片段的字体和段落属性模拟，未明确的属性使用浏览器默认值。图片、表格和真实分页请在 Word 中核对。','small-note'));
    if(current.editable && onClassify) {
      const box=el('div',null,'preview-edit'),label=el('label','调整段落类别');
      const select=el('select',null,'rule-select');select.id='paragraphKind';label.htmlFor=select.id;
      select.add(new Option('自动识别',''));
      for(const [key,name] of Object.entries(window.LunwenRules.labels))if(key!=='table')select.add(new Option(name,key));
      select.value=overrides?.get(index)||'';
      const btn=el('button','更新并重新体检','button outline');btn.type='button';
      btn.onclick=()=>{dialog.close();onClassify(index,select.value);};
      box.append(label,select,btn);
      content.append(box,el('p','只调整这一段。重新体检会按新分类重建修复选择。','small-note'));
    }
    content.append(controls);
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  return {show,close(){if(dialog.open)dialog.close();content.replaceChildren();}};
})();
