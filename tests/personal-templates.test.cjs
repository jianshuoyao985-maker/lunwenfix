const {test}=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../rules.js');
const schools=require('../school-templates.js');
const personal=require('../personal-templates.js');

function storage() {
  const entries=new Map();
  return {
    get length(){return entries.size;},
    key:index=>Array.from(entries.keys())[index],
    getItem:key=>entries.get(key)??null,
    setItem:(key,value)=>entries.set(key,value),
    removeItem:key=>entries.delete(key)
  };
}
function setup() {
  const db=storage();
  const store=personal.open(()=>db);
  const draft={
    name:'测试大学',variant:'2026 本科',
    rules:engine.parse('正文小四，行距1.5倍，一级标题黑体三号，页边距左3厘米').rules
  };
  return {db,store,draft};
}

test('空白起步只写明示属性，复制模板时保持原始配置独立',()=>{
  const a=personal.compile(engine.defaults(),'正文楷体，页边距下 2.7 厘米');
  assert.deepEqual(engine.effective(a.rules,'body'),{font:'楷体'});
  assert.deepEqual(engine.effective(a.rules,'page'),{bottom_cm:2.7});
  const builtIn=schools.find(s=>s.id==='shnu-business-202610').create(), b=personal.compile(builtIn,'正文改为仿宋');
  assert.equal(b.rules.mode,'selected');
  assert.equal(b.rules.sections.body.font,'仿宋');
  assert.equal(builtIn.sections.body.font,'宋体');
  assert.notEqual(personal.compile(builtIn,'').rules,builtIn);
});
test('保存、重读、编辑和删除不会修改工作台或内置模板',()=>{
  const {db,store,draft}=setup();
  const first=store.save(draft);
  assert.ok(first.id.startsWith('personal-'));
  const loaded=personal.open(()=>db).list().items[0];
  assert.deepEqual(loaded.create(),draft.rules);
  loaded.create().sections.body.font='仿宋';
  assert.equal(loaded.create().sections.body.font,'宋体');
  const updated=store.save({...draft,variant:'研究生'},loaded);
  assert.equal(updated.id,first.id);
  assert.equal(store.list().items.length,1);
  assert.equal(store.list().items[0].variant,'研究生');
  assert.throws(()=>store.remove(schools[0]),/只能修改自己的模板/);
  assert.throws(()=>store.save(draft,schools[0]),/只能修改自己的模板/);
  store.remove(updated);
  assert.equal(store.list().items.length,0);
  assert.equal(schools[0].name,'上海师范大学');
});
test('相同学校可分版本，重复名称不会覆盖，其他站点数据不受影响',()=>{
  const {db,store,draft}=setup();
  db.setItem('unrelated','existing');
  const first=store.save(draft);
  const second=store.save({...draft,variant:'2026 硕士'});
  assert.throws(()=>store.save({...draft,name:' 测 试大学 ',variant:'２０２６本科'}),/同名/);
  assert.throws(()=>store.save(draft,second),/同名/);
  assert.equal(store.list().items.length,2);
  store.remove(first);
  assert.equal(store.list().items[0].id,second.id);
  assert.equal(db.getItem('unrelated'),'existing');
});
test('导出与重新导入只包含允许的模板字段',()=>{
  const {db,store,draft}=setup();
  const local=store.save({...draft,file:'稿件.docx',messages:['学校原始要求'],body:'私人内容'});
  const text=personal.encode(local);
  assert.doesNotMatch(text,/稿件|私人内容|学校原始要求|personal-/);
  assert.doesNotMatch(db.getItem(personal.prefix+local.id),/稿件|私人内容|学校原始要求/);
  const imported=personal.decode('\uFEFF'+text);
  const copy=setup().store.save(imported);
  assert.deepEqual(copy.create(),draft.rules);
  assert.notEqual(copy.id,local.id);
  assert.equal(personal.displayName(copy),'测试大学 · 2026 本科');
});
test('拦截空名称、过长版本、无效格式、损坏文件和不支持的版本',()=>{
  const {store,draft}=setup();
  assert.throws(()=>store.save({...draft,name:'  '}),/学校名称/);
  assert.throws(()=>store.save({...draft,variant:'过长'.repeat(25)}),/版本说明/);
  assert.throws(()=>store.save({...draft,rules:engine.defaults()}),/至少/);
  assert.throws(()=>personal.compile(draft.rules,'请帮我处理'),/未识别/);
  assert.ok(personal.compile(draft.rules,'正文宋体，页码居中').warnings.length);
  const valid=JSON.parse(personal.encode(store.save(draft)));
  for (const file of ['null','{}','bad','x'.repeat(65537),JSON.stringify({...valid,version:5}),
      JSON.stringify({...valid,rules:{}}),JSON.stringify({...valid,name:'<tag>'}),
      JSON.stringify({...valid,rules:{...valid.rules,selected:{body:['other']}}}),
      JSON.stringify({...valid,extra:'unsupported'})]) {
    assert.throws(()=>personal.decode(file));
  }
  valid.rules.sections.body.size=-1;
  assert.throws(()=>personal.decode(JSON.stringify(valid)));
  assert.equal(store.list().items.length,1);
});
test('损坏旧条目不影响读取其他模板，写入失败不会冒充成功',()=>{
  const {db,store,draft}=setup();
  const item=store.save(draft);
  db.setItem(personal.prefix+'personal-'+'a'.repeat(32),'invalid');
  assert.ok(store.list().warning);
  assert.equal(store.list().items.length,1);
  db.setItem=()=>{throw Error('QuotaExceededError');};
  assert.throws(()=>store.save({...draft,variant:'新版本'},item),/剩余空间/);
  assert.equal(store.list().items[0].variant,'2026 本科');
  const blocked=personal.open(()=>{throw Error('StorageUnavailable');});
  assert.equal(blocked.list().unavailable,true);
  assert.throws(()=>blocked.save(draft),/本地存储/);
});
test('跨标签页编辑和删除时发现冲突，不静默覆盖',()=>{
  const {db,store,draft}=setup();
  const first=store.save(draft), other=personal.open(()=>db);
  const updated=other.save({...draft,variant:'新版本'},other.list().items[0]);
  assert.throws(()=>store.save(draft,first),/其他页面/);
  assert.throws(()=>store.remove(first),/其他页面/);
  other.remove(updated);
  assert.throws(()=>store.save(draft,updated),/其他页面/);
  assert.equal(store.list().items.length,0);
});

test('手动覆盖和清空单项不影响全篇模式下的其他值，也不修改来源模板',()=>{
  const orig={...engine.defaults(),mode:'full'};
  const out=personal.adjust(orig,{body:{font:'楷体',line:null},page:{footer_cm:1.2},table:{size:11}});
  assert.equal(out.mode,'selected');
  assert.equal(engine.effective(out,'body').font,'楷体');
  assert.ok(!('line' in engine.effective(out,'body')));
  assert.deepEqual(engine.effective(out,'table'),{size:11});
  assert.equal(engine.effective(out,'page').footer_cm,1.2);
  assert.deepEqual(engine.effective(out,'reference'),engine.effective(orig,'reference'));
  assert.deepEqual(orig,{...engine.defaults(),mode:'full'});
});

test('个人模板保留类别，同校同名可分学历，同一类别不会静默覆盖',()=>{
  const {store,draft}=setup();
  const values={...draft,variant:'2027 届'};
  const first=store.save({...values,level:'专科'});
  const second=store.save({...values,level:'本科'});
  assert.notEqual(first.id,second.id);
  assert.equal(personal.decode(personal.encode(first)).level,'专科');
  assert.match(personal.displayName(second),/本科/);
  assert.throws(()=>store.save({...values,level:'本科'}),/同名/);
  assert.throws(()=>store.save({...values,level:'错误字符'}),/类别/);
  const legacy=store.save(draft);
  assert.equal(personal.category(legacy),'本科');
  assert.equal(personal.category({variant:'初版'}),'通用');
  assert.equal(personal.category({variant:'硕士与博士'}),'硕士 / 博士');
  assert.equal(personal.category({variant:'专科升本科',level:'本科'}),'本科');
  assert.throws(()=>personal.decode(JSON.stringify({...JSON.parse(personal.encode(first)),level:['博士']})));
});
