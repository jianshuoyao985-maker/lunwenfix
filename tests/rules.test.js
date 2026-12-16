'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const rules=require('../rules.js');

test('safe startup preserves all Word properties',()=>{
  const config=rules.preserve();
  assert.equal(Object.values(config.sections).some(s=>s.enabled),false);
  assert.equal(config.page.top_cm,null);
  assert.deepEqual(rules.validate(config),config);
});
test('only change requested line spacing, even after a broad preset',()=>{
  const parsed=rules.parse('只把正文行距改成固定值22磅，其他格式全部保持原样。',rules.defaults());
  assert.deepEqual(parsed.rules.sections.body.fields,['line']);
  assert.equal(parsed.rules.sections.body.line.value,22);
  assert.equal(parsed.rules.sections.reference.enabled,false);
  assert.equal(parsed.rules.sections.heading1.enabled,false);
  assert.equal(parsed.rules.page.left_cm,null);
});
test('grouped margins set both sides and leave other margins untouched',()=>{
  const first=rules.parse('上、下各2.5厘米，左3厘米，右2厘米。');
  assert.deepEqual(first.rules.page,{paper:'keep',top_cm:2.5,bottom_cm:2.5,left_cm:3,right_cm:2});
  const second=rules.parse('页边距左边距 25 mm。');
  assert.equal(second.rules.page.left_cm,2.5);
  assert.equal(second.rules.page.right_cm,null);
  const third=rules.parse('页边距四周2.5厘米；右3厘米。');
  assert.equal(third.rules.page.right_cm,3);
  assert.equal(third.rules.page.top_cm,2.5);
});
test('figure and table caption rules do not overwrite one another',()=>{
  const p=rules.parse('图题用五号宋体居中，表题用小四号黑体居中。');
  assert.equal(p.rules.sections.figure_caption.size,10.5);
  assert.equal(p.rules.sections.figure_caption.font,'宋体');
  assert.equal(p.rules.sections.table_caption.size,12);
  assert.equal(p.rules.sections.table_caption.font,'黑体');
});
test('shared caption font can be used while position is marked as manual',()=>{
  const p=rules.parse('图题在图下，表题在表上，均为宋体五号。');
  assert.deepEqual(p.rules.sections.figure_caption.fields,['font','size']);
  assert.deepEqual(p.rules.sections.table_caption.fields,['font','size']);
  assert.equal(p.rules.sections.figure_caption.font,'宋体');
  assert.equal(p.rules.sections.table_caption.size,10.5);
  assert.equal(p.warnings.filter(w=>w.includes('不移动题注')).length,2);
});
test('legacy shared settings migrate their caption, precise edits stay out of optional legacy cloud pipeline',()=>{
  const full=rules.defaults(),legacy=rules.legacyForCloud(full);
  assert.ok(legacy.sections.caption);
  assert.deepEqual(rules.validate(legacy).sections.figure_caption,full.sections.figure_caption);
  const precise=rules.parse('图题用黑体五号。').rules;
  assert.equal(rules.legacyForCloud(precise),null);
});
test('bibliography font alone does not add hanging indent or claim complete GB/T compliance',()=>{
  const p=rules.parse('参考文献宋体五号。');
  assert.deepEqual(p.rules.sections.reference.fields,['font','size']);
  const manual=rules.parse('参考文献悬挂缩进2字符。');
  assert.deepEqual(manual.rules.sections.reference.fields,['hanging']);
  const constraints=rules.parse('摘要不超过300字，关键词3至5个。');
  assert.equal(constraints.changes.length,0);
  assert.equal(constraints.warnings.length,2);
});
