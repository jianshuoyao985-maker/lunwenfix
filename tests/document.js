'use strict';
// Open document.html in a browser. Only synthetic documents are used.
const log=document.getElementById('log');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const xml=source=>new DOMParser().parseFromString(source,'application/xml');
const first=(node,name)=>node.getElementsByTagNameNS(W,name)[0];
const attr=(node,name,key)=>first(node,name)?.getAttributeNS(W,key);
const str=node=>new XMLSerializer().serializeToString(node);
const unzip=async file=>JSZip.loadAsync(await file.arrayBuffer());
const part=zip=>zip.file('word/document.xml').async('string');
const paragraphs=doc=>Array.from(doc.getElementsByTagNameNS(W,'p'));
let passed=0;
function check(ok,description) {
  if (!ok) throw new Error(description);
  log.textContent+='\n通过  '+description;
  passed++;
}
async function run() {
  const sample=await LunwenSample.create();
  const school=await LunwenFormatter.extractTemplate(sample);
  const bodyStyle=LunwenRules.effective(school,'body');
  check(school.mode==='selected' && bodyStyle.font==='宋体' && bodyStyle.size===12 && bodyStyle.line.value===1.5 && bodyStyle.first_line===2,'样文提取正文命名样式和缩进');
  check(LunwenRules.effective(school,'heading1').align==='center' && LunwenRules.effective(school,'heading3').size===12 && LunwenRules.effective(school,'heading2').latin_font==='Times New Roman','提取标题层级及继承的西文字体');
  check(school.page.top_cm===2.54 && school.page.left_cm===3.17 && school.page.paper==='A4','提取统一页边距和 A4 纸张');
  check(!JSON.stringify(school).includes('协作学习') && !JSON.stringify(school).includes(sample.name),'提取的模板不包含文件名和正文');
  const source=await unzip(sample);
  const simple=text=>'<w:p><w:r><w:t>'+text+'</w:t></w:r></w:p>';
  const body=[
    '<w:p><w:pPr><w:spacing w:before="100" w:after="240" w:line="480" w:lineRule="auto"/><w:ind w:firstLine="400"/><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:rFonts w:eastAsia="宋体" w:ascii="Arial" w:hAnsiTheme="minorHAnsi"/><w:b/><w:sz w:val="32"/></w:rPr><w:t>原始正文 ABC</w:t></w:r></w:p>',
    simple('第一章 引言'), simple('摘要'), simple('中文段落'), simple('Abstract'), simple('English paragraph'),
    simple('图 1 实验结果'), simple('表 1 样本数据'), simple('[1] 文献记录'),
    '<w:p><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p>',
    '<w:p><w:r><w:t>保留修订</w:t></w:r><w:ins><w:r><w:t>示例</w:t></w:r></w:ins></w:p>',
    '<w:tbl><w:tr><w:tc>'+simple('单元格')+'</w:tc></w:tr></w:tbl>',
    '<w:sectPr><w:pgMar w:left="800" w:top="900" w:bottom="1000" w:right="700"/></w:sectPr>'
  ].join('');
  const inputXml='<w:document xmlns:w="'+W+'"><w:body>'+body+'</w:body></w:document>';
  source.file('word/document.xml',inputXml);
  const file=new File([await source.generateAsync({type:'blob'})],'测试.docx');
  const extracted=await LunwenFormatter.extractTemplate(file);
  const direct=LunwenRules.effective(extracted,'body');
  check(direct.size===16 && direct.bold && direct.align==='right' && direct.line.value===2,'段落直接设置优先于样式');
  check(!LunwenRules.effective(extracted,'page').paper && !Object.keys(LunwenRules.effective(extracted,'table')).length,'不添加样文没有设置的纸张或表格规则');
  const sparse=new JSZip();
  sparse.file('[Content_Types].xml',await source.file('[Content_Types].xml').async('string'));
  sparse.file('word/document.xml','<w:document xmlns:w="'+W+'"><w:body><w:p><w:pPr><w:sectPr><w:pgMar w:left="1100" w:right="1440"/></w:sectPr></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t>第一段文字。</w:t></w:r></w:p><w:p><w:r><w:rPr><w:sz w:val="24"/></w:rPr><w:t>第二段文字。</w:t></w:r></w:p><w:sectPr><w:pgMar w:left="1500" w:right="1440"/></w:sectPr></w:body></w:document>');
  const mixed=await LunwenFormatter.extractTemplate(new File([await sparse.generateAsync({type:'blob'})],'分节.docx'));
  check(!('size' in LunwenRules.effective(mixed,'body')) && !('left_cm' in LunwenRules.effective(mixed,'page')) && mixed.page.right_cm===2.54,'冲突的字号和跨节不一致的边距不写入模板');
  let rejected=false;
  try {await LunwenFormatter.extractTemplate(new File(['invalid'],'无效.docx'));} catch (_) {rejected=true;}
  check(rejected,'提取样文也会检查 Word 文件结构');
  async function format(text) {
    const result=await LunwenFormatter.format(file,LunwenRules.parse(text).rules);
    const zip=await unzip(result.blob), doc=xml(await part(zip));
    return {result,zip,doc,ps:paragraphs(doc)};
  }
  const original=xml(inputXml), before=paragraphs(original);
  const {ps,doc,zip,result}=await format('只把正文改成楷体，其他保持不变');
  const p=ps[0];
  check(attr(first(p,'r'),'rFonts','eastAsia')==='楷体','写入指定的中文字体');
  check(attr(p,'spacing','line')==='480' && attr(p,'ind','firstLine')==='400' && attr(p,'jc','val')==='right','保留原行距、缩进、对齐');
  check(attr(first(p,'r'),'sz','val')==='32' && first(p,'b') && attr(first(p,'r'),'rFonts','ascii')==='Arial' && attr(first(p,'r'),'rFonts','hAnsiTheme')==='minorHAnsi','保留字号、粗体、西文字体及主题');
  check(ps.slice(1).every((item,i)=>str(item)===str(before[i+1])),'标题、摘要、图表、修订、域与表格原样保留');
  check(str(first(doc,'sectPr'))===str(first(original,'sectPr')),'不改页面设置');
  check((await zip.file('word/styles.xml').async('string'))===(await source.file('word/styles.xml').async('string')),'样式文件原样保留');
  check(result.report.formatted.body===1 && Object.keys(result.report.formatted).length===1 && result.report.pageSections===0,'报告统计实际处理范围');
  const b=await format('中文摘要小四，英文摘要五号，图题宋体，表题黑体，参考文献悬挂缩进1字符，页边距左3厘米');
  check(attr(b.ps[3],'sz','val')==='24' && attr(b.ps[5],'sz','val')==='21','中英文摘要分别写入');
  check(attr(b.ps[6],'rFonts','eastAsia')==='宋体' && attr(b.ps[7],'rFonts','eastAsia')==='黑体','图题与表题分别写入');
  check(attr(b.ps[8],'ind','hangingChars')==='100' && !first(b.ps[8],'sz'),'自定义悬挂缩进不改字号');
  check(attr(b.doc,'pgMar','left')==='1701' && attr(b.doc,'pgMar','top')==='900' && b.result.report.pageSections===1,'只改左页边距');
  const c=await format('正文段后6磅');
  check(attr(c.ps[0],'spacing','after')==='120' && attr(c.ps[0],'spacing','before')==='100' && attr(c.ps[0],'spacing','line')==='480','只改段后间距');
  const full=LunwenRules.defaults();full.mode='full';
  const output=await LunwenFormatter.format(sample,full);
  check(output.report.coverDetected && output.report.formatted.heading1 && output.report.formatted.reference===4,'内置论文全篇排版、封面识别和参考文献计数');
  const spec=LunwenRules.parse('正文楷体小四，1.5倍行距，英文用Times New Roman；页边距左3厘米，页脚距底端1.6厘米').rules;
  const scan=await LunwenFormatter.inspect(file,spec);
  const finding=id=>scan.items.find(r=>r.id===id);
  check(finding('p0:font')?.state==='issue' && finding('p0:line')?.before==='2 倍' && finding('s0:left_cm')?.state==='issue','体检定位到具体段落、分节和原始值');
  check(finding('s0:footer_cm')?.state==='unknown' && !scan.items.some(r=>/^p(9|10):/.test(r.id)),'未知页脚距离不误报，域与修订段落受保护');
  check(!JSON.stringify(scan).includes('原始正文'),'报告不携带论文原文');
  const pick=new Set(['p0:font','s0:footer_cm']);
  const selected=await LunwenFormatter.format(file,spec,undefined,pick);
  const outFile=new File([selected.blob],'复检.docx');
  const updated=xml(await part(await unzip(outFile))),changed=paragraphs(updated)[0];
  check(attr(changed,'rFonts','eastAsia')==='楷体' && attr(changed,'spacing','line')==='480' && attr(changed,'sz','val')==='32' && attr(updated,'pgMar','left')==='800' && attr(updated,'pgMar','footer')==='907','选择性修复只写入勾选的段落属性和页脚距离');
  const recheck=await LunwenFormatter.inspect(outFile,spec);
  const comparison=LunwenAudit.compareReports(scan,recheck,pick);
  check(comparison.verified===2 && comparison.pending.some(r=>r.id==='p0:line') && comparison.changes.length===2,'复检确认选中项，未选问题仍在报告中');
  const pageSample=LunwenRules.effective(await LunwenFormatter.extractTemplate(outFile),'page');
  check(pageSample.footer_cm===1.6 && !('gutter_cm' in pageSample) && !('header_cm' in pageSample),'样文提取明确的页脚距离，不补写缺失的装订线和页眉');
  const specDoc=new JSZip();
  specDoc.file('[Content_Types].xml',await source.file('[Content_Types].xml').async('string'));
  const make=async content=>{
    specDoc.file('word/document.xml','<w:document xmlns:w="'+W+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>'+content+'</w:body></w:document>');
    return new File([await specDoc.generateAsync({type:'blob'})],'规范.docx');
  };
  const guide=await make(simple('一级标题黑体三号')+'<w:tbl><w:tr><w:tc>'+simple('正文')+'</w:tc><w:tc>'+simple('宋体小四')+'</w:tc></w:tr></w:tbl>');
  const words=await LunwenFormatter.readGuidelines(guide);
  check(words==='一级标题黑体三号\n正文 宋体小四' && LunwenRules.parse(words).rules.sections.heading1.size===16,'读取规范正文和表格行的文字，与样文提取区分');
  let tooLong=false;
  try {await LunwenFormatter.readGuidelines(new File(['字'.repeat(6001)],'规范.txt'));} catch {tooLong=true;}
  check(tooLong,'长规范提示用户选择相关段落，不静默截断');
  const emptyRules=LunwenRules.defaults();
  const structural=await make(simple('目录')+simple('第1章 引言')+simple('1.1.1 跳级标题')+
    '<w:p><w:r><w:drawing><wp:anchor><wp:extent cx="9000000"/></wp:anchor></w:drawing></w:r></w:p>'+
    '<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="12999"/></w:tblPr><w:tr><w:tc>'+simple('保留表格')+'</w:tc></w:tr></w:tbl>'+
    '<w:p><w:fldSimple w:instr="REF MissingBookmark"/></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:left="1200" w:right="1200"/><w:pgNumType w:start="1"/></w:sectPr>');
  const structuralScan=await LunwenFormatter.inspect(structural,emptyRules);
  check(!structuralScan.counts.issue && ['浮动图片','图片宽度','表格可能','交叉引用','重新编号','跳级','更新'].every(k=>structuralScan.items.some(r=>r.title.includes(k))),'无标准时仅提示图片、宽表、域、分节、标题与目录风险');
  const laidOut=await make('<w:p><w:r><w:drawing><wp:inline><wp:extent cx="2000000"/></wp:inline></w:drawing></w:r></w:p>'+
    simple('图 1 样例')+simple('表 1 样例')+'<w:tbl><w:tr><w:tc>'+simple('表内文字')+'</w:tc></w:tr></w:tbl>');
  const links=await LunwenFormatter.inspect(laidOut,emptyRules);
  check(links.items.filter(r=>r.state==='unknown' && r.id.endsWith(':keepNext')).length===2 && links.counts.issue===0,'图片与图题、表题与表格同页建议需要用户主动选择');
  const keepOnly=new Set(['p0:keepNext']);
  const kept=await LunwenFormatter.format(laidOut,emptyRules,undefined,keepOnly);
  const keptFile=new File([kept.blob],'同页.docx');
  const keptDoc=xml(await part(await unzip(keptFile)));
  const keptScan=await LunwenFormatter.inspect(keptFile,emptyRules);
  check(keptScan.passed.has('p0:keepNext') && !first(paragraphs(keptDoc)[2],'keepNext') &&
    keptDoc.getElementsByTagNameNS('*','extent')[0].getAttribute('cx')==='2000000','只写入所选同页属性，图片尺寸和其他题注保持不动');
  const inherit=await LunwenFormatter.inspect(sample,LunwenRules.parse('正文宋体小四').rules);
  check(inherit.counts.pass>0 && !inherit.counts.issue,'体检解析 Word 的默认和继承样式');
  const container=document.createElement('section');
  LunwenDownloads.renderLocal(container,output);
  check(container.querySelector('.checklist-adjusted').textContent.includes('参考文献 · 4 段') && !container.querySelector('.checklist-adjusted').textContent.includes('图题') && container.querySelector('.checklist-preserved').textContent.includes('图题 · 未匹配'),'零命中的配置不计入已处理清单');
  for (const link of container.querySelectorAll('a[download]')) URL.revokeObjectURL(link.href);
  log.textContent+='\n全部通过 '+passed+' 项';
  log.dataset.state='pass';
}
run().catch(error=>{log.textContent+='\n失败  '+error.stack;log.dataset.state='fail';});
