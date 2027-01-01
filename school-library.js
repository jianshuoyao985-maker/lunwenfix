"use strict";
// Drafts remain separate from the workspace until the user applies a template.
window.LunwenSchoolLibrary = ({getState,onApply,onCatalogChange}) => {
  const $=id=>document.getElementById(id);
  const engine=window.LunwenRules, personal=window.LunwenPersonalTemplates;
  const store=personal.open(), builtins=window.LunwenSchools;
  const modal=$('schoolDialog'), picker=$('schoolSelect'), form=$('schoolForm');
  const source=$('schoolSource'), text=$('schoolText'), content=$('schoolContent');
  const name=$('customSchoolName'), variant=$('customSchoolVariant'), degree=$('customSchoolLevel');
  const buttons=document.querySelectorAll('[data-school-library]');
  let catalog=[], previous=null, bases=new Map(), mode='browse', readSerial=0;
  const manual=window.LunwenTemplateFields(()=>{
    $('acceptSchoolWarnings').checked=false;
    renderDraft();
  });
  const find=id=>catalog.find(item=>item.id===id);
  const current=()=>find(picker.value);
  const label=personal.displayName;
  const scope=rules=>rules.mode==='selected'?'仅修改指定项':'全篇统一排版';
  const activeRows=rules=>engine.summary(rules).filter(row=>row.active);
  function feedback(message='',error=false) {
    $('libraryFeedback').hidden=!message;
    $('libraryFeedback').textContent=message;
    $('libraryFeedback').classList.toggle('is-error',error);
    if (message) content.scrollTop=0;
  }
  const search=$('schoolSearch');
  const finder=window.LunwenSchoolSearch.mount($('catalogSearch'),picker,school=>{
    feedback();
    $('catalogMatch').hidden=!school;
    $('applySchool').disabled=!school;
    $('newSchoolFromSearch').hidden=Boolean(school)||!search.value.trim();
    if(school)preview();
    else $('schoolApplyHint').textContent='请调整筛选条件或新增模板。';
  });
  $('contributeTemplate').href='mailto:1821123540@qq.com?subject='+encodeURIComponent('论文 Fix 学校模板建议')+
    '&body='+encodeURIComponent('学校及学院　\n学历或专业　\n适用年份　\n校方公开规范链接　\n需要特别核对的格式　\n\n请勿附上论文、学号等个人信息。');
  function refresh(preferred) {
    const {items,warning}=store.list();
    catalog=[...builtins,...items];
    finder.refresh(catalog,preferred||'shnu-business-202610');
    $('libraryWarning').hidden=!warning;
    $('libraryWarning').textContent=warning;
  }
  function view(next,title) {
    mode=next;
    $('schoolTitle').textContent=title;
    $('schoolBrowser').hidden=next!=='browse';
    form.hidden=next!=='edit';
    $('schoolRemove').hidden=next!=='remove';
    $('schoolApplyBar').hidden=next!=='browse';
    $('schoolEditBar').hidden=next==='browse';
    $('useDraft').hidden=$('saveSchool').hidden=next!=='edit';
    $('confirmRemoveSchool').hidden=next!=='remove';
    $('schoolEditNote').hidden=next!=='edit';
    content.scrollTop=0;
  }
  function appendRow(list,title,value) {
    const term=document.createElement('dt'), desc=document.createElement('dd');
    term.textContent=title;
    desc.textContent=value;
    list.append(term,desc);
  }
  function preview() {
    const school=current(), template=engine.validate(school.create());
    const highlights=$('schoolHighlights'), details=$('schoolRules');
    const rows=engine.summary(template);
    highlights.replaceChildren(); details.replaceChildren();
    $('schoolName').textContent=school.name;
    $('schoolDegree').textContent=personal.category(school);
    $('schoolTag').textContent=school.personal?'我的模板':school.source?'据校方规范整理':'基础排版';
    const detail=school.variant.split(' · ').filter(part=>part!==personal.category(school)).join(' · ');
    $('schoolDescription').textContent=school.personal
      ? [detail,scope(template)].filter(Boolean).join(' · ')
      : [detail,school.note].filter(Boolean).join(' · ');
    $('sourceEntry').hidden=!school.source;
    $('sourceLink').removeAttribute('href');
    if(school.source){
      $('sourceLink').href=school.source;
      $('sourceVersion').textContent=school.verified+' 核对 · 请以学院最新要求为准';
    }
    $('personalActions').hidden=!school.personal;
    $('schoolApplyHint').textContent=scope(template)+' · 应用后可撤回';
    $('schoolDraft').hidden=!getState().pending;
    for (const row of rows) appendRow(details,row.label,row.value);
    const active=rows.filter(row=>row.active);
    for (const row of active.slice(0,3)) appendRow(highlights,row.label,row.value);
    if (active.length>3) appendRow(highlights,'其他设置','另有 '+(active.length-3)+' 类，展开下方完整设置查看。');
    $('schoolDetails').open=false;
  }
  function clearDraft() {
    readSerial++;
    setReading(false);
    previous=null;
    bases.clear();
    form.reset();
    manual.reset();
    $('guidelineStatus').hidden=true;
    $('schoolFormError').hidden=true;
    $('schoolReview').hidden=true;
    $('schoolUnrecognized').replaceChildren();
    $('schoolPreview').replaceChildren();
    wordFeedback();
  }
  function browse(preferred,message='') {
    clearDraft();
    refresh(preferred);
    view('browse','学校模板库');
    feedback(message);
  }
  function open(useCurrent=false,requestedId=null) {
    if(!modal.showModal)return;
    const {schoolId}=getState();
    const requested=requestedId&&builtins.find(item=>item.id===requestedId);
    browse(requested?.id||schoolId||picker.value);
    if(requestedId&&!requested){
      const prompt=new Option('请重新选择学校及版本','',true,true);
      prompt.disabled=true;
      picker.prepend(prompt);
      picker.value='';
      $('catalogMatch').hidden=true;
      $('applySchool').disabled=true;
      $('schoolApplyHint').textContent='请选择可用的模板。';
      feedback('链接中的模板已下架或不存在，请按学校和类别重新选择。',true);
    }
    modal.showModal();
    if (useCurrent) edit('current');
  }
  function showError(message='',field) {
    const error=$('schoolFormError');
    error.hidden=!message;
    error.textContent=message;
    for (const input of [name,variant,text]) {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-errormessage');
    }
    if (!message) return;
    const anchor=field===name || field===variant ? form.querySelector('.school-identity') : $('schoolTextHint');
    anchor.after(error);
    if (field) {
      field.setAttribute('aria-invalid','true');
      field.setAttribute('aria-errormessage',error.id);
      field.focus();
    }
    error.scrollIntoView({block:'nearest'});
  }
  function renderDraft(refreshFields=false) {
    const previewList=$('schoolPreview');
    const blank=source.value==='blank';
    if (!$('chooseSchoolWord').disabled) wordFeedback(source.value==='word'
      ? '已提取样文中常见的正文、标题或页面设置。文字说明不会自动转为规则，请核对下方预览。' : '');
    $('schoolTextLabel').textContent=blank?'学校格式要求':'补充或调整格式（选填）';
    $('schoolTextHint').textContent=blank
      ? '只修改写明的格式。请粘贴格式规范，勿粘贴论文正文。'
      : source.value==='current' && getState().pending
        ? '当前设置不包含工作台里未发送的要求。需要补充时，请在这里填写。'
        : '留空沿用起始设置。可输入“正文改为楷体”等要求继续调整。';
    previewList.replaceChildren();
    previewList.hidden=true;
    $('schoolReview').hidden=true;
    $('schoolUnrecognized').replaceChildren();
    showError();
    try {
      const draft=personal.compile(bases.get(source.value),text.value);
      draft.rules=manual.apply(draft.rules,refreshFields);
      const active=activeRows(draft.rules);
      $('schoolPreviewCount').textContent=active.length
        ? scope(draft.rules)+' · '+active.length+' 类格式'
        : '填写格式要求后，这里会显示识别结果。';
      for (const row of active) appendRow(previewList,row.label,row.value);
      previewList.hidden=!active.length;
      $('schoolReview').hidden=!draft.warnings.length;
      for (const warning of draft.warnings) {
        const p=document.createElement('p');
        p.textContent=warning;
        $('schoolUnrecognized').append(p);
      }
      return draft;
    } catch (error) {
      $('schoolPreviewCount').textContent=error.message;
      return {error};
    }
  }
  function edit(action,imported) {
    clearDraft();
    const selected=current(), working=getState().rules;
    previous=action==='edit'?selected:null;
    const initial=imported||previous;
    const title=previous?'编辑学校模板':imported?'导入学校模板':'添加学校模板';
    view('edit',title);
    $('saveSchool').textContent=previous?'保存修改':'保存模板';
    name.value=initial?.name||'';
    variant.value=initial?.variant||'';
    const filter=finder.category();
    const active=action==='current'&&find(getState().schoolId);
    degree.value=initial?personal.category(initial):active?personal.category(active):filter||'通用';
    if(!degree.value)degree.value='通用';
    source.replaceChildren();
    const addBase=(key,title,rules)=>{
      bases.set(key,engine.validate(rules));
      source.add(new Option(title,key));
    };
    if (initial) addBase('saved',previous?'沿用已保存的设置':'使用导入的设置',imported?imported.rules:previous.create());
    addBase('blank','从空白开始 · 仅修改指定项',engine.defaults());
    if (activeRows(working).length) addBase('current','工作台当前设置 · '+scope(working),working);
    if (!initial && selected) addBase('copy','复制「'+label(selected)+'」',selected.create());
    source.value=initial?'saved':action==='current' && bases.has('current')?'current':'blank';
    renderDraft(true);
    name.focus({preventScroll:true});
  }
  function save(event,once=false) {
    event.preventDefault();
    if ($('saveSchool').disabled) return;
    const draft=renderDraft();
    if (!once && !name.value.trim()) return showError('请填写学校名称。',name);
    if (draft.error && manual.focusError()) return;
    if (draft.error) return showError(draft.error.message,text);
    if (!activeRows(draft.rules).length) return showError('请至少设置一项需要调整的格式。',text);
    if (draft.warnings.length && !$('acceptSchoolWarnings').checked) {
      $('acceptSchoolWarnings').focus();
      return;
    }
    try {
      if (once) {
        modal.close();
        onApply({id:null,name:'本次格式设置',temporary:true,create:()=>draft.rules});
        return;
      }
      const item=store.save({name:name.value,variant:variant.value,level:degree.value,rules:draft.rules},previous);
      browse(item.id,'已保存到此浏览器，点击下方按钮即可应用。');
      onCatalogChange();
      $('applySchool').focus({preventScroll:true});
    } catch (error) {
      showError(error.message,/版本|同名/.test(error.message)?variant:/学校名称/.test(error.message)?name:null);
    }
  }
  function setReading(reading) {
    $('chooseSchoolWord').disabled=reading;
    $('useDraft').disabled=$('chooseGuidelines').disabled=$('saveSchool').disabled=reading;
    text.disabled=reading;
    source.disabled=reading;
  }
  function wordFeedback(message='',error=false) {
    const note=$('wordFeedback');
    note.hidden=!message;
    note.textContent=message;
    note.classList.toggle('is-error',error);
  }
  async function readGuidelines() {
    const input=$('guidelineFile'), file=input.files[0], note=$('guidelineStatus');
    input.value='';
    if(!file)return;
    const serial=++readSerial;
    setReading(true);
    note.hidden=false;note.classList.remove('is-error');
    note.textContent='正在本机读取规范文字…';
    try {
      const raw=await window.LunwenFormatter.readGuidelines(file);
      if (serial!==readSerial || !modal.open || mode!=='edit')return;
      const joined=[text.value.trim(),raw].filter(Boolean).join('\n');
      if(joined.length>6000)throw new Error('合并后超过 6000 字，请删减已有内容或只粘贴相关段落。');
      text.value=joined;
      recompute();
      note.textContent='已追加 '+raw.length+' 字。请核对文字、未识别项和格式预览，图片中的文字未读取。';
    } catch(error) {
      if(serial!==readSerial)return;
      note.classList.add('is-error');note.textContent=error.message;
    } finally {if(serial===readSerial)setReading(false);}
  }
  async function readWord() {
    const file=$('schoolWord').files[0];
    $('schoolWord').value='';
    if (!file) return;
    const serial=++readSerial;
    setReading(true);
    wordFeedback('正在本机读取样文格式…');
    try {
      const extracted=await window.LunwenFormatter.extractTemplate(file);
      if (serial!==readSerial || !modal.open || mode!=='edit') return;
      if (!bases.has('word')) source.add(new Option('Word 样文 · 仅使用提取到的格式','word'));
      bases.set('word',extracted);
      source.value='word';
      setReading(false);
      recompute();
    } catch (error) {
      if (serial===readSerial) wordFeedback('未更改起始设置。'+error.message,true);
    } finally {
      if (serial===readSerial) setReading(false);
    }
  }
  async function importFile() {
    const file=$('schoolFile').files[0];
    $('schoolFile').value='';
    if (!file) return;
    const serial=++readSerial;
    try {
      if (!/\.json$/i.test(file.name) || file.size>personal.maxBytes) throw new Error('请选择不超过 64 KB 的模板 JSON 文件。');
      const data=personal.decode(await file.text());
      if (serial===readSerial && modal.open && mode==='browse') edit('import',data);
    } catch (error) {
      if (serial===readSerial && modal.open && mode==='browse') feedback(error.message,true);
    }
  }
  function exportFile() {
    const item=current();
    if (!item?.personal) return;
    const blob=new Blob([personal.encode(item)],{type:'application/json'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='论文Fix-'+label(item).replace(/[\\/:*?"<>|]/g,'-')+'.json';
    document.body.append(link);
    link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    feedback('已请求下载模板 JSON 文件，可用「导入 JSON」在其他浏览器中添加。');
  }
  function confirmRemove() {
    const item=previous;
    try {
      store.remove(item);
      browse(null,'已从此浏览器删除「'+label(item)+'」。');
      onCatalogChange();
      $('addSchool').focus({preventScroll:true});
    } catch (error) {
      browse(item.id);
      feedback(error.message,true);
    }
  }
  for (const button of buttons) button.addEventListener('click',()=>open());
  $('openStandard').addEventListener('click',()=>{
    open(true);
    $('schoolTitle').textContent='导入规范与手动设置';
    $('chooseGuidelines').focus({preventScroll:true});
  });
  $('useDraft').addEventListener('click',event=>save(event,true));
  $('chooseGuidelines').addEventListener('click',()=>$('guidelineFile').click());
  $('guidelineFile').addEventListener('change',readGuidelines);
  $('saveCurrentTemplate').addEventListener('click',()=>open(true));
  $('closeSchool').addEventListener('click',()=>modal.close());
  modal.addEventListener('close',()=>{if (!modal.open) clearDraft();});
  $('newSchoolFromSearch').addEventListener('click',()=>{
    const query=search.value.trim();
    edit('new');
    name.value=query.slice(0,name.maxLength);
    name.select();
  });
  $('addSchool').addEventListener('click',()=>edit('new'));
  $('editSchool').addEventListener('click',()=>edit('edit'));
  $('importSchool').addEventListener('click',()=>$('schoolFile').click());
  $('schoolFile').addEventListener('change',importFile);
  $('chooseSchoolWord').addEventListener('click',()=>$('schoolWord').click());
  $('schoolWord').addEventListener('change',readWord);
  $('exportSchool').addEventListener('click',exportFile);
  $('deleteSchool').addEventListener('click',()=>{
    previous=current();
    $('removeSchoolName').textContent='删除「'+label(previous)+'」？';
    view('remove','删除学校模板');
    $('cancelSchool').focus();
  });
  $('confirmRemoveSchool').addEventListener('click',confirmRemove);
  $('cancelSchool').addEventListener('click',()=>{
    browse(picker.value);
    $('addSchool').focus({preventScroll:true});
  });
  const recompute=()=>{$('acceptSchoolWarnings').checked=false;renderDraft(true);};
  for (const field of [name,variant]) field.addEventListener('input',()=>{
    if (field.hasAttribute('aria-invalid')) showError();
  });
  source.addEventListener('change',()=>{
    if(source.value==='copy'&&current())degree.value=personal.category(current());
    recompute();
  });
  text.addEventListener('input',event=>{if(!event.isComposing)recompute();});
  text.addEventListener('compositionend',recompute);
  form.addEventListener('submit',save);
  $('applySchool').addEventListener('click',()=>{
    const item=current();
    if (!item) return;
    modal.close();
    onApply(item);
  });
  window.addEventListener('storage',event=>{
    if (event.key!==null && !event.key.startsWith(personal.prefix)) return;
    if (modal.open && mode==='browse') browse(picker.value,'其他页面更新了模板库，已刷新。');
    else refresh(picker.value);
    onCatalogChange();
  });
  refresh();
  return {
    find,
    openPublic:id=>open(false,id),
    setDisabled(disabled,canSave) {
      for (const button of buttons) {
        button.hidden=!modal.showModal;
        button.disabled=disabled;
      }
      $('openStandard').disabled=disabled || !modal.showModal;
      $('saveCurrentTemplate').hidden=!canSave || !modal.showModal;
      $('saveCurrentTemplate').disabled=disabled;
    }
  };
};
