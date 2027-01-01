const {test}=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../rules.js');
const catalog=require('../school-templates.js');
const search=require('../school-search.js');
const index=search.index(catalog);
const ids=(...args)=>search.find(index,...args).map(item=>item.id);
const settings=(id,key)=>engine.effective(catalog.find(item=>item.id===id).create(),key);

test('全部公开模板标注类别，个人模板之外只列出现行校方条目和明确区分的通用设置',()=>{
  const seen=new Set();
  const levels=['专科','本科','硕士','博士','通用'];
  for(const item of catalog){
    const label=item.name+' · '+item.variant;
    assert.ok(!seen.has(label),label);
    seen.add(label);
    assert.equal(search.levelsOf(item).join(' / '),item.level,label);
    if(item.general){
      assert.equal(item.source,null);
      assert.equal(item.level,'通用');
    }else{
      assert.ok(item.region&&item.aliases.length,label);
      assert.match(item.source,/^https:\/\/[\w.-]+\.edu\.cn\//);
      assert.notEqual(item.level,'通用');
      assert.doesNotMatch(label,/历史参考|原版参考|未核实/);
    }
    for(const level of levels)assert.equal(ids('',level).includes(item.id),item.level.includes(level),label);
  }
  for(const level of levels)assert.ok(ids('',level).length>0,level);
  for(const legacy of ['shnu','scnu-master'])assert.ok(!ids('').includes(legacy));
  assert.deepEqual(ids('','通用'),['general-body']);
});

test('组合搜索支持常用简称、全半角、英文缩写、学科代码、地区与年份',()=>{
  assert.deepEqual(ids('  ＳＨＮＵ　商学院   ２０２６年 '),['shnu-business-202610']);
  assert.deepEqual(ids('上师大商学院'),ids('上海师大 商学院'));
  assert.deepEqual(ids('北大硕士'),ids('pKu 硕士'));
  assert.ok(ids('北大硕士').includes('pku-grad-guide'));
  assert.deepEqual(ids('华南师大 0812 博士'),['scnu-0812']);
  assert.deepEqual(ids('SCNU 计算机','硕士','广东'),['scnu-0812']);
  assert.deepEqual(ids('SCNU 计算机','硕士','上海'),[]);
  assert.deepEqual(ids('华师大'),['ecnu-grad-guide']);
  assert.deepEqual(ids('中科大硕士'),['ustc-grad-202611']);
  assert.deepEqual(ids('江汉大学 人文社科 博士'),['jhun-humanities-2026']);
  assert.deepEqual(ids('2027届 高职'),ids('2027','专科'));
  assert.ok(ids('大专').includes('ivt-adult-2027'));
  assert.deepEqual(ids('吉林交通 文管','专科'),['jljy-humanities']);
  assert.equal(settings('jljy-science','heading1').align,'center');
  assert.equal(settings('ahlyxy-management','page').right_cm,2.5);
  assert.ok(ids('复旦 生命').includes('fdu-life-2026'));
  assert.deepEqual(ids('[] ＳＪＴＵ　硕博'),ids('上海交大','博士'));
  assert.deepEqual(ids('未收录的学校 2035'),[]);
  assert.deepEqual(ids('北大'.repeat(49)+'错'),[]);
});

test('本机模板继承同名学校的简称与地区，类别和来源可以同时筛选',()=>{
  const personal={id:'mine',personal:true,name:'上海师范大学',variant:'历史系 2027',level:'博士'};
  const old={id:'old',personal:true,name:'自建学校',variant:'硕士 2024'};
  const generic={id:'free',personal:true,name:'自建学校',variant:'无版本'};
  const data=search.index([...catalog,personal,old,generic]);
  const find=(...args)=>search.find(data,...args).map(r=>r.id);
  assert.deepEqual(find('上师大','博士','上海','我的模板'),['mine']);
  assert.deepEqual(find('','硕士','','我的模板'),['old']);
  assert.deepEqual(find('','通用','','我的模板'),['free']);
  assert.deepEqual(find('','博士','上海','内置模板'),ids('','博士','上海'));
  assert.deepEqual(find('历史系','本科','','我的模板'),[]);
});

test('同校只在适用学科和学位下展示，校方可选写法与不同学科的参数互不串用',()=>{
  assert.deepEqual(ids('华南师范 0301','博士'),[]);
  assert.deepEqual(ids('华南师范 0301','硕士'),['scnu-0301']);
  assert.deepEqual(ids('华南师范 光学工程','博士'),[]);
  assert.equal(settings('scnu-0501','heading2').align,'center');
  assert.equal(settings('scnu-0701','heading2').align,'left');
  assert.equal(settings('scnu-0201','page').gutter_cm,1);
  assert.equal(settings('scnu-0701','page').gutter_cm,undefined);
  assert.equal(settings('scnu-050205','body').font,'MS Mincho');
  assert.equal(settings('scnu-050201-lit','body').first_line,undefined);
  assert.equal(settings('sjtu-grad-2025-regular','body').size,12);
  assert.equal(settings('sjtu-grad-2025-small','body').size,10.5);
  assert.deepEqual(ids('南开','博士'),['nku-doctor-1','nku-doctor-2']);
  assert.equal(settings('nku-doctor-1','heading1').align,'left');
  assert.equal(settings('nku-master-2','heading1').align,'center');
  assert.deepEqual(settings('general-body','page'),{});
  assert.equal(settings('ustc-grad-202611','heading3').size,13);
  assert.equal(settings('ustc-grad-202611','heading1').latin_font,'Arial');
  assert.equal(settings('ustc-grad-202611','page').left_cm,3.17);
  assert.equal(settings('jhun-medicine-2026','heading2').size,14);
  assert.equal(settings('jhun-humanities-2026','heading2').size,undefined);
  assert.equal(settings('jhun-humanities-2026','body').first_line,undefined);
  assert.equal(settings('ecnu-grad-guide','page').top_cm,undefined);
  assert.equal(settings('bnu-undergrad-2027','page').right_cm,2);
  assert.equal(settings('ivt-adult-2027','page').gutter_cm,1.5);
});

test('每条校方模板都能按校名、简称及其所属地区和类别找回',()=>{
  for(const entry of catalog.filter(item=>!item.general)){
    const school=entry.name;
    for(const level of search.levelsOf(entry)){
      for(const query of [school,...entry.aliases]){
        assert.ok(ids(query,level,entry.region,'内置模板').includes(entry.id),entry.id+' '+query);
      }
    }
  }
});
