"use strict";
// The template file and browser storage share one format. Neither contains the
// source document, file name, conversation, or the text pasted into the editor.
globalThis.LunwenPersonalTemplates = (() => {
  const engine = globalThis.LunwenRules;
  const prefix = 'lunwenfix:school:v1:';
  const format = 'lunwenfix.school-template';
  const maxBytes = 64 * 1024;
  const localId = /^personal-[a-f0-9]{32}$/;
  const invalidFile = () => new Error('无法识别模板，请选择从论文 Fix 导出的模板 JSON 文件。');
  const levels=['专科','本科','硕士','博士','通用','硕士 / 博士','专科 / 本科'];
  const category=item=>item.level||levels.slice(0,4).filter(value=>item.variant?.includes(value)).join(' / ')||'通用';
  const displayName = item => [item.name,item.personal&&!item.variant?.includes(category(item))?category(item):'',item.variant].filter(Boolean).join(' · ');
  const identity = item => JSON.stringify([item.name,category(item),item.variant].map(value =>
    value.normalize('NFKC').replace(/\s/g,'').toLowerCase()));
  function cleanLabel(input, limit, field) {
    if (typeof input !== 'string' || input.length > limit || /[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(input)) {
      throw new Error(field+'应为不超过 '+limit+' 字的普通文本。');
    }
    return input.trim().replace(/\s+/g,' ');
  }
  function validate({name,variant='',level,rules}) {
    name = cleanLabel(name,60,'学校名称');
    if (!name) throw new Error('请填写学校名称。');
    variant = cleanLabel(variant,40,'版本说明');
    rules = engine.validate(rules);
    if (!engine.summary(rules).some(row=>row.active)) throw new Error('请至少设置一项需要调整的格式。');
    if (level!==undefined&&!levels.includes(level)) throw new Error('模板类别无效。');
    return {format,version:1,name,variant,...(level?{level}:{}),rules};
  }
  function decode(text) {
    if (typeof text!=='string' || text.length>maxBytes || new TextEncoder().encode(text).length>maxBytes) throw invalidFile();
    let data;
    try {data=JSON.parse(text.replace(/^\uFEFF/,''));} catch (_) {throw invalidFile();}
    if (data?.format!==format || data.version!==1 || !data.rules?.mode ||
        Object.keys(data).some(k=>!['format','version','name','variant','level','rules'].includes(k))) throw invalidFile();
    return validate(data);
  }
  function createId() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return 'personal-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  function entry(id,raw) {
    const data=decode(raw);
    return {id,personal:true,name:data.name,variant:data.variant,level:data.level,revision:raw,create:()=>engine.validate(data.rules)};
  }
  function encode(item) {
    return JSON.stringify(validate({name:item.name,variant:item.variant,level:item.level,rules:item.create()}),null,2);
  }
  function compile(base,text) {
    if (!text.trim()) return {rules:engine.validate(base),warnings:[]};
    const result=engine.parse(text,base);
    if (!result.changes.length) throw new Error('未识别到可应用的设置，请写明排版位置和格式，例如“正文宋体小四，1.5 倍行距”。');
    return {rules:result.rules,warnings:result.warnings};
  }
  // A blank manual field means "leave this property in the original document".
  // Keep the parsed rule set intact so clearing an override can restore it.
  function adjust(base,edits) {
    const rules=engine.validate(base);
    for (const [scope,changes] of Object.entries(edits)) {
      const page=scope==='page';
      if (!page && !Object.hasOwn(engine.labels,scope)) throw new Error('无法识别设置对象。');
      const style=page?rules.page:rules.sections[scope];
      const active=engine.effective(rules,scope);
      if (rules.mode==='full' && !page && (!style.enabled ||
          Object.entries(changes).some(([key,value])=>value===null && key in active))) {
        // Full mode would reapply a cleared field or enable unrelated table defaults.
        const selected={};
        for (const id of [...Object.keys(engine.labels),'page']) {
          selected[id]=Object.keys(engine.effective(rules,id));
        }
        rules.mode='selected';
        rules.selected=selected;
      }
      for (const [key,value] of Object.entries(changes)) {
        if (!Object.hasOwn(style,key) || key==='enabled' || (scope==='reference' && key==='first_line')) {
          throw new Error('此格式项不可调整。');
        }
        if (value===null) {
          if (page) style[key]=key==='paper'?'keep':null;
          if (rules.selected[scope]) rules.selected[scope]=rules.selected[scope].filter(k=>k!==key);
        } else {
          if (!page) style.enabled=true;
          style[key]=value;
          engine.selectFields(rules,scope,{[key]:value});
        }
      }
    }
    return engine.validate(rules);
  }
  // One key per template keeps edits to unrelated templates independent across tabs.
  function open(getStorage=()=>globalThis.localStorage) {
    const unavailable='此浏览器无法读取本机模板。请允许网站使用本地存储，或换用普通浏览窗口。';
    function list() {
      const items=[];
      let warning='';
      try {
        const storage=getStorage();
        for (let i=0;i<storage.length;i++) {
          const key=storage.key(i);
          if (!key?.startsWith(prefix)) continue;
          const id=key.slice(prefix.length);
          if (!localId.test(id)) continue;
          const raw=storage.getItem(key);
          try {items.push(entry(id,raw));}
          catch (_) {warning='部分本机模板无法读取，已跳过。其他模板仍可使用。';}
        }
      } catch (_) {return {items:[],warning:unavailable,unavailable:true};}
      items.sort((a,b)=>displayName(a).localeCompare(displayName(b),'zh-CN'));
      return {items,warning,unavailable:false};
    }
    function write(id,previous,value) {
      if (!localId.test(id)) throw new Error('只能修改自己的模板。');
      let storage,current;
      try {storage=getStorage();current=storage.getItem(prefix+id);}
      catch (_) {throw new Error(unavailable);}
      if (current!==previous) throw new Error('此模板已在其他页面更改或删除，请重新打开模板库后再试。');
      try {
        if (value===null) storage.removeItem(prefix+id);
        else storage.setItem(prefix+id,value);
      } catch (_) {
        throw new Error('无法更新本机模板，请检查浏览器存储权限和剩余空间。');
      }
    }
    function save(draft,previous=null) {
      const data=validate(draft);
      const current=list();
      if (current.unavailable) throw new Error(unavailable);
      if (current.items.some(item=>item.id!==previous?.id && identity(item)===identity(data))) {
        throw new Error('已有同名模板，请更换版本说明，或返回模板库编辑原模板。');
      }
      const id=previous?previous.id:createId();
      const raw=JSON.stringify(data);
      const item=entry(id,raw);
      write(id,previous ? previous.revision : null,raw);
      return item;
    }
    return {list,save,remove:item=>write(item.id,item.revision,null)};
  }
  return {open,compile,adjust,encode,decode,displayName,category,prefix,maxBytes};
})();
if (typeof module!=='undefined') module.exports=globalThis.LunwenPersonalTemplates;
