const {test} = require('node:test');
const assert = require('node:assert/strict');
const R = require('../rules.js');
const schools = require('../school-templates.js');
test('学校模板编号唯一，每次生成独立有效的配置，公开来源仅启用明示属性', () => {
  assert.equal(new Set(schools.map(item=>item.id)).size,schools.length);
  for (const school of schools) {
    const first=school.create(), second=school.create();
    assert.deepEqual(R.validate(first),first);
    if(school.general)assert.equal(school.source,null);
    else {
      assert.match(school.source,/^https:\/\/[\w.-]+\.edu\.cn\//);
      assert.match(school.verified,/^20\d\d-\d\d-\d\d$/);
    }
    assert.equal(first.mode,'selected');
    assert.ok(R.summary(first).some(r=>r.active) && R.summary(first).some(r=>!r.active));
    first.sections.body.line.value=3;
    first.page.left_cm=6;
    assert.deepEqual(second,school.create());
  }
});
test('上海师范大学商学院沿用当前学院文件中的参数，编辑不影响原模板', () => {
  const template=schools.find(item=>item.id==='shnu-business-202610').create();
  assert.equal(R.effective(template,'body').font,'宋体');
  assert.equal(R.effective(template,'body').size,12);
  assert.deepEqual(R.effective(template,'body').line,{mode:'multiple',value:1.5});
  assert.equal(R.effective(template,'body').first_line,undefined);
  assert.deepEqual([1,2,3].map(n=>template.sections['heading'+n].size),[15,14,12]);
  assert.deepEqual(template.page,{paper:'A4',top_cm:2.54,bottom_cm:2.54,left_cm:3.17,right_cm:3.17,header_cm:1.5,footer_cm:1.75,gutter_cm:0});
  const changed=R.parse('正文改为楷体',template).rules;
  assert.equal(R.effective(changed,'body').font,'楷体');
  assert.equal(R.effective(changed,'heading1').size,15);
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

test('顿号并列、相邻方向、混合单位和分别指定的页边距',()=>{
  assert.deepEqual(patch('页边距：上、下2.5厘米，左、右3厘米。','page'),{top_cm:2.5,bottom_cm:2.5,left_cm:3,right_cm:3});
  assert.deepEqual(patch('上、下、左、右均为25毫米','page'),{top_cm:2.5,bottom_cm:2.5,left_cm:2.5,right_cm:2.5});
  assert.deepEqual(patch('上边距和下边距各 1 英寸，左侧与右侧均 3 cm','page'),{top_cm:2.54,bottom_cm:2.54,left_cm:3,right_cm:3});
  assert.deepEqual(patch('页边距上下分别为2.5和3cm','page'),{top_cm:2.5,bottom_cm:3});
  assert.deepEqual(patch('四周2.5cm，左边距3cm','page'),{top_cm:2.5,bottom_cm:2.5,left_cm:3,right_cm:2.5});
  const partial=R.parse('页边距上下分别为2.5厘米，左右3厘米');
  assert.ok(partial.warnings.length);
  assert.deepEqual(R.effective(partial.rules,'page'),{left_cm:3,right_cm:3});
});
test('受保护的复合词不会串入正文、各级标题或页面，单独提交不清空原有配置',()=>{
  const before=R.parse('正文楷体，二级标题三号').rules;
  const answer=R.parse('只改目录标题黑体三号居中，目录正文宋体小四。',before);
  assert.deepEqual(answer.rules,before);
  assert.equal(answer.changes.length,0);
  assert.ok(answer.warnings.length);
  const mixed=R.parse('封面标题黑体，目录正文楷体，正文小四。页脚页码居中');
  assert.deepEqual(mixed.rules.selected,{body:['size']});
  assert.deepEqual(patch('封面页边距2厘米，页眉距顶端1.5cm','page'),{header_cm:1.5});
  assert.deepEqual(patch('目录标题黑体，三号居中','body'),{});
});

test('院校条目区分页边距、英文本科、学位层次，不补齐来源缺项',()=>{
  const read=(id,scope)=>R.effective(schools.find(s=>s.id===id).create(),scope);
  assert.equal(read('shnu-english-2025','reference').hanging,0);
  assert.deepEqual(read('shnu-english-2025','page'),{});
  assert.equal(read('nwsuaf-grad-2024','body').font,undefined);
  assert.deepEqual(read('nwsuaf-grad-2024','body').line,{mode:'exact',value:20});
  assert.deepEqual(read('nwsuaf-grad-2024','reference').line,{mode:'exact',value:16});
  assert.equal(read('nwsuaf-grad-2024','reference').hanging,undefined);
  assert.equal(read('nwsuaf-grad-2024','page').footer_cm,1.75);
  assert.equal(read('zjjc-undergrad-2026','body').line.value,1.25);
  assert.equal(read('sxu-undergrad-2025','page').left_cm,undefined);
  assert.equal(read('scnu-0701','heading2').size,15);
});

test('页边距漏写单位或个别数值时明确提示，不把方向缺项当作全部读完',()=>{
  const incomplete=R.parse('页边距上、下2.5厘米，左、右3');
  assert.ok(incomplete.warnings.length);
  assert.deepEqual(R.effective(incomplete.rules,'page'),{top_cm:2.5,bottom_cm:2.5});
  const four=R.parse('上、下、左、右分别为2.5、2、3、2.5厘米');
  assert.deepEqual(R.effective(four.rules,'page'),{top_cm:2.5,bottom_cm:2,left_cm:3,right_cm:2.5});
  assert.equal(four.warnings.length,0);
  assert.ok(R.parse('正文宋体，左右边距分别为3cm、4cm').warnings.length===0);
  assert.deepEqual(patch('页边距上2.5cm下2.5cm左3cm右3cm','page'),{top_cm:2.5,bottom_cm:2.5,left_cm:3,right_cm:3});
});
test('标题的保护范围包含分隔空格、脚注、尾注和封面内正文',()=>{
  for(const text of ['目 录标题黑体三号','脚注正文小五宋体','封面页正文楷体','尾注标题黑体','图目录标题居中']){
    const r=R.parse(text);
    assert.ok(r.warnings.length,text);
    assert.equal(r.changes.length,0,text);
  }
  assert.deepEqual(patch('页脚距底端1.2厘米，正文首行缩进2字符','body'),{first_line:2});
});

test('分别指定支持逗号值列表，明确区分常规要求和逐对象操作',()=>{
  const directions=R.parse('页边距上、下、左、右分别为3cm，2.5cm，2.6cm，2.6cm，正文宋体。');
  assert.deepEqual(R.effective(directions.rules,'page'),{top_cm:3,bottom_cm:2.5,left_cm:2.6,right_cm:2.6});
  assert.deepEqual(R.effective(directions.rules,'body'),{font:'宋体'});
  const layout=R.parse('表格改为三线表，浮动图转为嵌入，页码改罗马数字。');
  assert.deepEqual(layout.changes,[]);
  assert.ok(layout.warnings.every(w=>w.includes('图表与分页')));
});
