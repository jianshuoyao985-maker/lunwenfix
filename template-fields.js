"use strict";
// One field editor serves both the workspace and the school template dialog.
window.LunwenTemplateFields = (onChange) => {
  const $=id=>document.getElementById(id);
  const R=window.LunwenRules, panel=$('manualSchool'), group=$('manualScope'), grid=$('manualFields');
  const labels={body:'正文',page:'页面与页边距',...R.labels};
  for (const [key,label] of Object.entries(labels)) group.add(new Option(label,key));
  let changes={},base=R.defaults(),scope='body';
  function count() {
    const total=Object.values(changes).reduce((n,x)=>n+Object.keys(x).length,0);
    $('manualCount').textContent=total?'已调整 '+total+' 项':'';
    $('manualReset').hidden=!Object.keys(changes[scope]||{}).length;
    for(const opt of group.options) opt.textContent=labels[opt.value]+(Object.keys(changes[opt.value]||{}).length?' · 已调':'');
  }
  function change(key,value) {
    (changes[scope] ||= {})[key]=value;
    count(); onChange();
  }
  function row(label,key,node) {
    const wrap=document.createElement('label');
    node.id='manual-'+key;node.dataset.field=key;
    wrap.append(label,node);grid.append(wrap);
    return node;
  }
  function select(label,key,value,options,callback) {
    const box=row(label,key,document.createElement('select'));
    box.add(new Option('保留原格式',''));
    for(const [id,title] of options) box.add(new Option(title,String(id)));
    box.value=value??'';
    box.addEventListener('change',()=>callback(box.value||null));
    return box;
  }
  function input(label,key,value,range,suggestions=[],callback=v=>change(key,v)) {
    const box=row(label,key,document.createElement('input'));
    box.placeholder='保留原格式';
    if(range) {
      box.type='number';box.inputMode='decimal';
      [box.min,box.max,box.step]=range;
    } else {box.type='text';box.maxLength=64;}
    box.value=value??'';
    if(suggestions.length) {
      const options=document.createElement('datalist');
      options.id=box.id+'-list';
      for(const [val,title] of suggestions) options.append(new Option(title,val));
      box.setAttribute('list',options.id);box.after(options);
    }
    box.addEventListener('input',()=>callback(box.value.trim()===''?null:range?box.valueAsNumber:box.value.trim()));
    return box;
  }
  function draw() {
    grid.replaceChildren();count();
    const values={...R.effective(base,scope),...changes[scope]};
    const pick=(label,key,options)=>select(label,key,values[key],options,v=>change(key,v));
    if(scope==='page') {
      pick('纸张','paper',[['A4','A4']]);
      for(const [key,label] of [['top','上边距'],['bottom','下边距'],['left','左边距'],['right','右边距'],['header','页眉距顶端'],['footer','页脚距底端'],['gutter','装订线']]) {
        const k=key+'_cm';
        input(label+'（cm）',k,values[k],[['header','footer','gutter'].includes(key)?0:0.5,6,0.01]);
      }
      return;
    }
    const fonts=names=>names.map(n=>[n,n]);
    input('中文字体','font',values.font,null,fonts(['宋体','黑体','楷体','仿宋','微软雅黑','华文中宋','等线']));
    input('西文字体','latin_font',values.latin_font,null,fonts(['Times New Roman','Arial','Calibri','Cambria']));
    input('字号（磅）','size',values.size,[5,72,0.5],[[9,'小五'],[10.5,'五号'],[12,'小四'],[14,'四号'],[15,'小三'],[16,'三号'],[18,'小二'],[22,'二号'],[24,'小一'],[26,'一号']]);
    select('字重','bold',values.bold,[['true','加粗'],['false','不加粗']],v=>change('bold',v===null?null:v==='true'));
    const mode=select('行距类型','lineMode',values.line?.mode,[['multiple','倍数'],['exact','固定值'],['atLeast','最小值']],v=>{
      change('line',v?{mode:v,value:v==='multiple'?1.5:20}:null);
      draw();$('manual-lineMode').focus({preventScroll:true});
    });
    const multiple=mode.value==='multiple';
    const line=input(multiple?'行距（倍）':'行距（磅）','line',values.line?.value,multiple?[0.5,5,'any']:[5,100,'any'],[],v=>change('line',v===null?null:{mode:mode.value,value:v}));
    line.disabled=!mode.value;
    line.required=!line.disabled;
    pick('对齐方式','align',[['both','两端对齐'],['left','左对齐'],['center','居中'],['right','右对齐']]);
    if(scope==='reference') input('悬挂缩进（字符）','hanging',values.hanging,[0,10,0.01]);
    else input('首行缩进（字符）','first_line',values.first_line,[0,10,0.01]);
    input('段前（磅）','space_before',values.space_before,[0,100,'any']);
    input('段后（磅）','space_after',values.space_after,[0,100,'any']);
  }
  function invalid() {
    return Array.from(grid.querySelectorAll('input')).find(box=>!box.validity.valid || (box.type==='text' && /[<>]/.test(box.value)));
  }
  group.addEventListener('change',()=>{
    const field=invalid();
    if(field){group.value=scope;field.focus();field.reportValidity();return;}
    scope=group.value;draw();
  });
  $('manualReset').addEventListener('click',()=>{
    delete changes[scope];draw();onChange();group.focus({preventScroll:true});
  });
  panel.addEventListener('toggle',()=>{
    if(panel.open)panel.querySelector('summary').scrollIntoView({block:'start'});
  });
  return {
    reset(){
      changes={};scope='body';group.value=scope;panel.open=false;
      grid.replaceChildren();$('manualError').hidden=true;count();
    },
    apply(parsed,refresh) {
      base=parsed;
      if(refresh)draw();
      const field=invalid();
      const error=$('manualError');
      error.hidden=!field;
      if(field) {
        const title=field.parentElement.firstChild.textContent;
        error.textContent=title+(field.type==='number'?'请输入 '+field.min+' 到 '+field.max+' 之间的有效数值。':'请填写有效字体名称。');
        throw new Error(error.textContent);
      }
      return window.LunwenPersonalTemplates.adjust(parsed,changes);
    },
    focusError(){
      const field=invalid();
      if(!field)return false;
      panel.open=true;field.focus();field.scrollIntoView({block:'center'});return true;
    }
  };
};
