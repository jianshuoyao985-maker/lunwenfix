"use strict";
(()=>{
  const $=id=>document.getElementById(id),tool=document.body.dataset.tool,link=$('useTool');
  const setLink=params=>{link.href='./index.html?'+new URLSearchParams({tool,...params});};
  if(tool==='margins'){
    const sides=[...document.querySelectorAll('[data-margin]')];
    function recalculate(){
      if(sides.some(s=>!s.value || !s.checkValidity())){
        $('widthOutput').textContent='请填写 0.5 到 6 厘米的边距。';link.removeAttribute('href');link.setAttribute('aria-disabled','true');return;
      }
      const [top,bottom,left,right]=sides.map(s=>Number(s.value));
      $('widthOutput').textContent='版心宽 '+Number((21-left-right).toFixed(2))+' cm，高 '+Number((29.7-top-bottom).toFixed(2))+' cm';
      $('bodyWidth').style.inset=[top/29.7,right/21,bottom/29.7,left/21].map(v=>v*100+'%').join(' ');
      link.removeAttribute('aria-disabled');setLink({top,bottom,left,right});
    }
    sides.forEach(s=>s.addEventListener('input',recalculate));recalculate();
  }else if(tool==='references'){
    function indent(){
      const value=Number($('chars').value);
      $('charsLabel').textContent=value+' 字符';
      $('referenceText').style.paddingLeft=value+'em';
      $('referenceText').style.textIndent=-value+'em';
      setLink({indent:value});
    }
    $('chars').addEventListener('input',indent);indent();
  }else if(tool==='images'||tool==='tables'){
    const btn=$('demoToggle');
    btn.addEventListener('click',()=>{
      const now=btn.getAttribute('aria-pressed')!=='true';
      btn.setAttribute('aria-pressed',String(now));
      document.body.classList.toggle('alternate');
      btn.textContent=tool==='images'?(now?'对比浮动图':'模拟嵌入型'):(now?'对比普通表格':'预览三线表');
    });
  }else if(tool==='schools'){
    const picker=$('schoolMini');
    const finder=window.LunwenSchoolSearch.mount($('catalogSearch'),picker,item=>{
      const list=$('miniRules');list.replaceChildren();
      $('miniPreview').hidden=!item;
      $('schoolSourceMini').removeAttribute('href');
      $('useSchool').removeAttribute('href');
      if(!item){setLink({});return;}
      $('miniTitle').textContent=[item.name,item.variant].join(' · ');
      $('miniNote').textContent=item.note;
      for(const r of window.LunwenRules.summary(item.create()).filter(r=>r.active).slice(0,3)){
        const dt=document.createElement('dt'),dd=document.createElement('dd');
        dt.textContent=r.label;dd.textContent=r.value;list.append(dt,dd);
      }
      $('schoolSourceMini').hidden=!item.source;
      if(item.source){
        $('schoolSourceMini').href=item.source;
        $('schoolSourceMini').textContent='查看校方原文 ↗（'+item.verified+' 核对）';
      }
      setLink({school:item.id});
      $('useSchool').href=link.href;
    });
    finder.refresh(window.LunwenSchools,'shnu-business-202610');
  }
})();
