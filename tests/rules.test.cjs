const {test} = require('node:test');
const assert = require('node:assert/strict');
const R = require('../rules.js');
const schools = require('../school-templates.js');
test('学校模板编号唯一，每次都生成独立且有效的全篇配置', () => {
  assert.equal(new Set(schools.map(item=>item.id)).size,schools.length);
  for (const school of schools) {
    const first=school.create(), second=school.create();
    assert.deepEqual(R.validate(first),first);
    assert.equal(first.mode,'full');
    first.sections.body.line.value=3;
    first.page.left_cm=6;
    assert.deepEqual(second,school.create());
  }
});
test('上海师范大学参考模板保留首版排版参数，支持继续修改', () => {
  const template=schools.find(item=>item.id==='shnu').create();
  assert.equal(template.sections.body.font,'宋体');
  assert.equal(template.sections.body.size,12);
  assert.deepEqual(template.sections.body.line,{mode:'multiple',value:1.5});
  assert.equal(template.sections.body.first_line,2);
  assert.deepEqual([1,2,3].map(n=>template.sections['heading'+n].size),[16,14,12]);
  assert.deepEqual(template.page,{paper:'keep',top_cm:2.54,bottom_cm:2.54,left_cm:3.17,right_cm:3.17,header_cm:null,footer_cm:null,gutter_cm:null});
  const changed=R.parse('正文改为楷体',template).rules;
  assert.equal(R.effective(changed,'body').font,'楷体');
  assert.equal(R.effective(changed,'heading1').size,16);
  assert.equal(R.effective(changed,'page').left_cm,3.17);
  assert.equal(template.sections.body.font,'宋体');
});
const patch = (text, scope, rules) => R.effective(R.parse(text,rules).rules,scope);

test('默认不写入任何属性，全篇模式保留原有默认排版', () => {
  const r=R.defaults();
  assert.ok(R.summary(r).every(row=>!row.active));
  r.mode='full';
  assert.equal(R.effective(r,'body').size,12);
  assert.equal(R.effective(r,'page').left_cm,3.17);
  assert.deepEqual(R.effective(r,'table'),{});
});
test('只修改字体会取消之前的其他指定项，也不会修改页边距', () => {
  const previous=R.parse('一级标题黑体，正文小四，页边距3cm').rules;
  const r=R.parse('只把正文改成楷体，其他保持不变',previous).rules;
  assert.deepEqual(R.effective(r,'body'),{font:'楷体'});
  assert.deepEqual(R.summary(r).filter(row=>row.active).map(row=>row.scope),['body']);
  assert.equal(R.effective(previous,'body').size,12);
});
test('摘要和题注分别设置', () => {
  const r=R.parse('中文摘要宋体小四，英文摘要 Times New Roman 五号；图题宋体五号，表题黑体小四').rules;
  assert.deepEqual(R.effective(r,'abstract'),{font:'宋体',size:12});
  assert.deepEqual(R.effective(r,'englishAbstract'),{latin_font:'Times New Roman',size:10.5});
  assert.deepEqual(R.effective(r,'caption'),{font:'宋体',size:10.5});
  assert.deepEqual(R.effective(r,'tableCaption'),{font:'黑体',size:12});
  assert.equal(patch('图表题注居中','tableCaption').align,'center');
});
test('悬挂缩进支持指定值，无法执行时有提示', () => {
  assert.deepEqual(patch('参考文献悬挂缩进 1 字符','reference'),{hanging:1});
  assert.equal(patch('参考文献按 GB/T 7714，悬挂缩进 1.5 字符','reference').hanging,1.5);
  assert.ok(R.parse('正文悬挂缩进2字符').warnings.length);
  assert.throws(()=>R.parse('参考文献悬挂缩进12字符'));
});
test('只设置一侧边距，其他三侧不修改', () => {
  assert.deepEqual(patch('页边距左 30mm','page'),{left_cm:3});
  assert.deepEqual(patch('页边距上下2.5厘米，左右3厘米。','page'),{top_cm:2.5,bottom_cm:2.5,left_cm:3,right_cm:3});
});
test('追加、取消和重复要求', () => {
  const r=R.parse('正文楷体，行距2倍').rules;
  assert.deepEqual(patch('正文行距保持不变','body',r),{font:'楷体'});
  assert.equal(patch('正文首行缩进2个字','body',r).line.value,2);
  assert.ok(R.parse('正文宋体，正文楷体').warnings.length);
});
test('不支持的标题和页码不会误改正文或其他标题', () => {
  const r=R.parse('四级标题黑体，页码居中');
  assert.equal(r.changes.length,0);
  assert.ok(r.warnings.length>=2);
});
test('旧版分享链接保持全篇模式，新版保留精确范围', () => {
  const old=R.defaults();
  delete old.mode; delete old.selected; delete old.sections.englishAbstract;
  delete old.sections.tableCaption; delete old.sections.reference.hanging;
  const restored=R.validate(old);
  assert.equal(restored.mode,'full');
  assert.deepEqual(restored.sections.tableCaption,restored.sections.caption);
  const current=R.parse('图题居中').rules;
  assert.deepEqual(R.validate(JSON.parse(JSON.stringify(current))),current);
  current.selected.caption.push('unexpected');
  assert.throws(()=>R.validate(current));
});

test('页眉页脚距离、装订线与旧模板兼容，不调整内容',()=>{
  const old=R.defaults();
  for(const key of ['header_cm','footer_cm','gutter_cm'])delete old.page[key];
  assert.deepEqual(R.validate(old),R.defaults());
  const response=R.parse('页眉距顶端1.5厘米，页脚距底端18毫米，装订线0.5厘米',old);
  assert.deepEqual(R.effective(response.rules,'page'),{header_cm:1.5,footer_cm:1.8,gutter_cm:0.5});
  assert.equal(response.warnings.length,0);
  assert.throws(()=>R.parse('装订线7厘米',old));
  assert.ok(R.parse('页脚居中',old).warnings.length);
});
