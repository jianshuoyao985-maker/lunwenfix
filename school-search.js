"use strict";
// All matching happens locally. A person's own template can share a known school's aliases.
globalThis.LunwenSchoolSearch=(()=>{
  const normalize=value=>String(value||'').normalize('NFKC').toLowerCase()
    .replace(/(20\d\d)(?:年|届|版)/gu,'$1').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const compact=value=>normalize(value).replaceAll(' ','');
  const categories=['专科','本科','硕士','博士','通用'];
  function levelsOf(item){
    const values=categories.filter(level=>(item.level||item.variant||'').includes(level));
    return values.length?values:['通用'];
  }
  function index(items) {
    const known=new Map(items.filter(item=>!item.personal).map(item=>[compact(item.name),item]));
    return items.map(item=>{
      const name=compact(item.name), variant=compact(item.variant);
      const school=known.get(name)||item;
      const region=school.region||'';
      const aliases=(school.aliases||[]).map(compact);
      const levels=levelsOf(item);
      const terms=[variant,region,item.personal?'我的模板':'内置模板',...levels];
      if(levels.includes('硕士')&&levels.includes('博士'))terms.push('硕博','博硕');
      if(levels.includes('硕士')||levels.includes('博士'))terms.push('研究生');
      if(levels.includes('本科'))terms.push('学士');
      if(levels.includes('专科'))terms.push('大专','高职');
      return {item,name,aliases,region,levels,terms:terms.filter(Boolean)};
    });
  }
  // A query may contain several fields in any order, with or without spaces.
  // Split a joined query only at known names, aliases or metadata, never into arbitrary characters.
  function matchWord(record,word,memo=new Map()) {
    if(memo.has(word))return memo.get(word);
    const {name,aliases,terms}=record;
    if(name===word||aliases.includes(word))return 100;
    if(name.startsWith(word))return 80;
    if(name.includes(word)||aliases.some(a=>a.startsWith(word)))return 60;
    if(terms.some(t=>t.includes(word)))return 40;
    memo.set(word,0);
    for(const key of [name,...aliases,...terms]){
      if(key.length<2||word.length-key.length<2)continue;
      if(word.startsWith(key)&&matchWord(record,word.slice(key.length),memo))return 90;
      if(word.endsWith(key)&&matchWord(record,word.slice(0,-key.length),memo))return 90;
    }
    return 0;
  }
  function find(records,query='',level='',region='',origin=''){
    const words=normalize(query).split(' ').filter(Boolean);
    const results=[];
    for(const record of records){
      if(region&&record.region!==region)continue;
      if(level&&!record.levels.includes(level))continue;
      if(origin&&Boolean(record.item.personal)!==(origin==='我的模板'))continue;
      let score=0;
      if(words.every(word=>{
        const rank=matchWord(record,word);
        score+=rank;
        return rank>0;
      }))results.push({item:record.item,score});
    }
    return results.sort((a,b)=>b.score-a.score).map(result=>result.item);
  }

  // One picker powers both the workbench dialog and the standalone template page.
  function mount(root,picker,onSelect) {
    const $=selector=>root.querySelector(selector);
    const search=$('input[type="search"]'), origin=$('[data-origin]'), region=$('[data-region]');
    const group=$('.catalog-levels');
    const category=()=>group.querySelector('[aria-pressed="true"]').value;
    function setCategory(value){
      for(const button of group.children)button.setAttribute('aria-pressed',String(button.value===value));
    }
    const reset=$('[data-reset]'), status=$('[role="status"]'), results=$('[data-results]');
    const fallback=picker.closest('label');
    let records=[],matches=[];
    const label=item=>{
      const degree=levelsOf(item).join(' / ');
      return [item.name,!item.variant?.includes(degree)&&degree,item.variant].filter(Boolean).join(' · ');
    };
    function select(id,focus=false) {
      const item=matches.find(s=>s.id===id);
      picker.value=item?.id||'';
      for(const button of results.children){
        const active=button.value===id;
        button.setAttribute('aria-pressed',String(active));
        button.tabIndex=active?0:-1;
        if(active&&focus)button.focus();
      }
      onSelect(item);
    }
    function render(preferred) {
      const filtering=Boolean(search.value.trim()||category()||region.value||origin?.value);
      matches=find(records,search.value,category(),region.value,origin?.value);
      const found=matches.length>0;
      reset.hidden=!filtering;
      results.hidden=!filtering||!found;
      fallback.hidden=filtering||!found;
      picker.replaceChildren();
      results.replaceChildren();
      const schools=new Set(matches.filter(s=>!s.general).map(s=>compact(s.name))).size;
      status.textContent=found?(schools?schools+' 所学校 · ':'')+matches.length+' 个模板':'未找到匹配模板。换个关键词或清除筛选。';
      const options=document.createDocumentFragment(), buttons=document.createDocumentFragment();
      for(const item of matches){
        options.append(new Option((item.personal?'我的模板 · ':'')+label(item),item.id));
        if(!filtering)continue;
        const button=document.createElement('button'), title=document.createElement('strong'), meta=document.createElement('span');
        button.type='button';button.value=item.id;
        title.textContent=item.name;
        const badge=document.createElement('span');
        badge.className='degree-badge';
        badge.textContent=levelsOf(item).join(' / ');
        const detail=(item.variant||'').split(' · ').filter(t=>t!==badge.textContent).join(' · ');
        meta.textContent=[item.personal?'我的模板':item.region,detail].filter(Boolean).join(' · ');
        button.append(title,badge,meta);
        buttons.append(button);
      }
      picker.append(options);
      results.append(buttons);
      results.scrollTop=0;
      const chosen=matches.find(item=>item.id===preferred)||matches[0];
      select(chosen?.id);
    }
    function resetFilters(){
      search.value=region.value='';
      if(origin)origin.value='';
      setCategory('');
    }
    function refresh(items,preferred) {
      records=index(items);
      const provinces=[...new Set(records.map(r=>r.region).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
      region.replaceChildren(new Option('全部地区',''),...provinces.map(p=>new Option(p,p)));
      resetFilters();
      render(preferred);
    }
    function clear() {
      resetFilters();
      render(picker.value);
      search.focus();
    }
    reset.addEventListener('click',clear);
    search.addEventListener('input',e=>{if(!e.isComposing)render();});
    search.addEventListener('compositionend',()=>render());
    for(const control of [origin,region])control?.addEventListener('change',()=>render());
    group.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(!button)return;
      setCategory(button.value);
      render();
    });
    picker.addEventListener('change',()=>select(picker.value));
    results.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(button)select(button.value);
    });
    root.addEventListener('keydown',event=>{
      if(event.isComposing||event.keyCode===229)return;
      const key=event.key,typing=event.target===search;
      if(key==='Escape'&&!reset.hidden){
        event.preventDefault();
        clear();
        return;
      }
      if(results.hidden||(!typing&&!results.contains(event.target)))return;
      if(!['ArrowUp','ArrowDown'].includes(key)&&!(typing&&key==='Enter'))return;
      event.preventDefault();
      const step=typing?0:key==='ArrowUp'?-1:1;
      const i=Math.min(matches.length-1,Math.max(0,picker.selectedIndex+step));
      select(matches[i].id,true);
    });
    return {refresh,category};
  }
  return {index,find,mount,levelsOf};
})();
if(typeof module!=='undefined')module.exports=globalThis.LunwenSchoolSearch;
