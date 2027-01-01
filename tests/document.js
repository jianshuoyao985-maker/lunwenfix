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
  const tricky=await make(simple('1.1研究背景')+simple('1.2.3研究方法')+simple('[1]指出该方法存在局限。')+simple('1.2亿元的投入')+
    simple('1.5%的受访者')+simple('图1显示数据变化。')+simple('研究可见[1-3]')+simple('参考文献')+simple('[1] 张某. 文献[J].')+simple('[3] 李某. 文献[J].')+
    '<w:p><w:r><w:t>含交叉引用的正文</w:t></w:r><w:fldSimple w:instr="REF test"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p>'+
    '<w:p><w:r><w:br w:type="page"/><w:br w:type="page"/></w:r></w:p>'+
    '<w:sectPr><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>');
  const trickyRules=LunwenRules.parse('正文宋体，二级标题黑体，三级标题楷体，参考文献悬挂缩进2字符，页边距上、下2.5厘米，左、右3厘米。').rules;
  const tr=await LunwenFormatter.inspect(tricky,trickyRules);
  check(tr.previews.get(0).kind==='heading2' && tr.previews.get(1).kind==='heading3' && [2,3,4,5].every(i=>tr.previews.get(i).kind==='body'),'无空格多级标题、段首引文、小数与计量单位分别识别');
  check(tr.items.some(x=>x.title.includes('文献编号 [2]')) && tr.items.some(x=>x.title.includes('分页设置叠加')),'定位引用区间缺号和连续分页符');
  check(tr.coverage.excluded['域代码或交叉引用']===1 && tr.items.some(r=>r.index===10 && r.group==='跳过的段落') && !JSON.stringify(tr).includes('含交叉引用的正文'),'域段落单列保护范围，报告不导出预览原文');
  const opts={kinds:new Map([[0,'body']])};
  const reclassified=await LunwenFormatter.inspect(tricky,trickyRules,undefined,opts);
  check(reclassified.items.some(r=>r.id==='p0:font' && r.target==='宋体') && reclassified.previews.get(1).kind==='heading3','人工纠正只对选中段落生效');
  const marginSelection=new Set(tr.items.filter(r=>r.id?.startsWith('s0:')).map(r=>r.id));
  const margins=await LunwenFormatter.format(tricky,trickyRules,undefined,marginSelection);
  const marginFile=new File([margins.blob],'页边距.docx');
  const marginDoc=xml(await part(await unzip(marginFile)));
  check(['top','bottom','left','right'].map(k=>attr(marginDoc,'pgMar',k)).join(',')==='1417,1417,1701,1701' && marginSelection.size===4,'四向边距配置写入实际 Word XML');
  const marginAfter=await LunwenFormatter.inspect(marginFile,trickyRules);
  check(LunwenAudit.compareReports(tr,marginAfter,marginSelection).verified===4 && marginAfter.coverage.excluded['域代码或交叉引用']===1,'复检验证四侧值，保留未检查范围');
  const demo=await LunwenSample.createDemo(),demoRules=LunwenSample.demoRules(),demoZip=await unzip(demo);
  const demoScan=await LunwenFormatter.inspect(demo,demoRules);
  check(demoScan.counts.issue>=6 && demoScan.items.some(r=>r.id==='p13:font' && r.before==='楷体'),'示例文档带有真实可修复差异');
  const selectedLayout=new Set(['img0:inline','img0:fit','tbl0:fit','tbl0:header','tbl0:rows','tbl0:threeLines','s0:numStart','s0:numFmt','p14:headingKeep']);
  check([...selectedLayout].every(id=>demoScan.items.some(r=>r.id===id && r.optional && r.state==='unknown')),'图片、三线表、页码和同页均按对象单独选择');
  const layoutOpts={pageNumbers:new Map([[0,{fmt:'lowerRoman',start:3}]])};
  const applied=await LunwenFormatter.format(demo,demoRules,undefined,selectedLayout,layoutOpts);
  const layoutFile=new File([applied.blob],'跨页示例.docx'),layoutZip=await unzip(layoutFile),layoutDoc=xml(await part(layoutZip));
  const layoutAfter=await LunwenFormatter.inspect(layoutFile,demoRules,undefined,layoutOpts);
  const wpExtent=layoutDoc.getElementsByTagNameNS('*','extent')[0];
  check(!layoutDoc.getElementsByTagNameNS('*','anchor').length && layoutDoc.getElementsByTagNameNS('*','inline').length===1 && +wpExtent.getAttribute('cx')===8312*635 && Math.abs(+wpExtent.getAttribute('cy')/+wpExtent.getAttribute('cx')-31/110)<0.00001,'浮动图转嵌入并按实际版心等比缩小');
  check(attr(layoutDoc,'tblW','w')==='8312' && attr(layoutDoc,'gridCol','w')==='4156' && attr(layoutDoc,'tcW','w')==='4156' && first(layoutDoc,'tblHeader') && layoutDoc.getElementsByTagNameNS(W,'cantSplit').length===4,'表格列网格与单元格宽度一致、重复表头和禁止跨页断行');
  check(attr(first(layoutDoc,'tblBorders'),'top','sz')==='12' && attr(first(layoutDoc,'tcBorders'),'bottom','sz')==='8' && attr(first(layoutDoc,'tblBorders'),'insideV','val')==='nil','三线表仅设置所选表格边线');
  check(attr(layoutDoc,'pgNumType','fmt')==='lowerRoman' && attr(layoutDoc,'pgNumType','start')==='3' && attr(paragraphs(layoutDoc)[14],'keepNext','val')==='1','按节修改页码和标题同页');
  check((await demoZip.file('word/footer1.xml').async('string'))===(await layoutZip.file('word/footer1.xml').async('string')) &&
    (await demoZip.file('word/media/example.png').async('base64'))===(await layoutZip.file('word/media/example.png').async('base64')) &&
    Array.from(xml(await part(demoZip)).getElementsByTagNameNS(W,'t'),t=>t.textContent).join('|')===Array.from(layoutDoc.getElementsByTagNameNS(W,'t'),t=>t.textContent).join('|'),'图片文件、页脚内容和全文字符原样保留');
  check([...selectedLayout].every(id=>layoutAfter.passed.has(id)),'逐项回读图表、页面与分页选择');
  const complex=await make((await part(demoZip)).split('<w:body>')[1].split('</w:body>')[0].replace('<w:tcPr>','<w:tcPr><w:gridSpan w:val="2"/>').replace('behindDoc="0"','behindDoc="1"').replaceAll('r:embed=','xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed=').replace('<w:footerReference w:type="default" r:id="rIdFooter"/>',''));
  const guarded=await LunwenFormatter.inspect(complex,emptyRules);
  check(!guarded.items.some(r=>/^(tbl0|img0):|:numFmt/.test(r.id)),'合并单元格、衬于文字下方的图和无页码域的节不开放几何修改');
  const untouched=await LunwenFormatter.format(demo,demoRules);
  const untouchedDoc=xml(await part(await unzip(untouched.blob)));
  check(untouchedDoc.getElementsByTagNameNS('*','anchor').length===1 && attr(untouchedDoc,'tblW','w')==='10600' && !first(untouchedDoc,'pgNumType'),'常规排版不自动改动图片锚点、表格宽度或页码');
  // Physical dimensions are checked against the output section, including selectively applied margins.
  const resizing=new Set(['s0:left_cm','s0:right_cm','img0:fit','tbl0:fit']);
  const resized=await LunwenFormatter.format(demo,demoRules,undefined,resizing);
  const actualSize=await LunwenFormatter.inspect(new File([resized.blob],'版心.docx'),demoRules,undefined,{recheck:true});
  const sizes=LunwenAudit.compareReports(demoScan,actualSize,resizing);
  check(sizes.verified===4 && sizes.changes.filter(r=>r.id.endsWith(':fit')).every(r=>r.after==='15 cm'),'复检从新文档回读图片与表格实际尺寸，采用用户选中的边距');
  const multiple=new JSZip(),baseSection='<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440"/>';
  const relNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  multiple.file('[Content_Types].xml',await demoZip.file('[Content_Types].xml').async('string'));
  multiple.file('word/_rels/document.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="first" Type="'+relNS+'/footer" Target="footer1.xml"/><Relationship Id="last" Type="'+relNS+'/footer" Target="footer2.xml"/></Relationships>');
  multiple.file('word/footer1.xml','<w:ftr xmlns:w="'+W+'"><w:p><w:r><w:instrText> PAGE </w:instrText></w:r></w:p></w:ftr>');
  multiple.file('word/footer2.xml','<w:ftr xmlns:w="'+W+'"><w:p><w:fldSimple w:instr=" NUMPAGES "/></w:p></w:ftr>');
  const sect=(id,extra='')=>'<w:sectPr>'+(id?'<w:footerReference w:type="default" r:id="'+id+'"/>':'')+baseSection+extra+'</w:sectPr>';
  const breakAt=pr=>'<w:p><w:pPr>'+pr+'</w:pPr></w:p>';
  multiple.file('word/document.xml','<w:document xmlns:w="'+W+'" xmlns:r="'+relNS+'"><w:body>'+simple('摘要')+breakAt(sect('first'))+simple('第一章 绪论')+breakAt(sect('','<w:pgNumType w:fmt="upperRoman" w:start="5"/>'))+simple('附录')+sect('last')+'</w:body></w:document>');
  const multi=new File([await multiple.generateAsync({type:'blob'})],'分节页码.docx');
  const sectionsScan=await LunwenFormatter.inspect(multi,emptyRules);
  check(sectionsScan.items.some(r=>r.id==='s0:numFmt') && sectionsScan.items.some(r=>r.id==='s1:numFmt') && !sectionsScan.items.some(r=>r.id==='s2:numFmt'),'页码建议遵循页脚继承关系，排除仅有 NUMPAGES 的节');
  const pickNumber=new Set(['s1:numFmt','s1:numStart']),plan={pageNumbers:new Map([[1,{fmt:'decimal',start:'continue'}]])};
  const numberFile=await LunwenFormatter.format(multi,emptyRules,undefined,pickNumber,plan);
  const numbered=xml(await part(await unzip(numberFile.blob))),pageTypes=numbered.getElementsByTagNameNS(W,'pgNumType');
  check(pageTypes.length===1 && attr(numbered,'pgNumType','fmt')==='decimal' && !pageTypes[0].hasAttributeNS(W,'start'),'只调整所选分节编号样式，续前节移除重启值');
  const numAfter=await LunwenFormatter.inspect(new File([numberFile.blob],'连续页码.docx'),emptyRules,undefined,plan);
  check(LunwenAudit.compareReports(sectionsScan,numAfter,pickNumber).verified===2,'页码复检使用生成时确认的目标，重新编号和续前节分别判断');
  const partial=await make(simple('正文段落。')+'<w:p><w:r><w:t>嵌有域的段落</w:t></w:r><w:fldSimple w:instr="REF A"/></w:p>'+simple('目录'));
  const protectedScan=await LunwenFormatter.inspect(partial,LunwenRules.parse('正文宋体，一级标题黑体，页面A4').rules);
  check(protectedScan.coverage.text===3 && protectedScan.coverage.checked===1 && protectedScan.missing.includes('页面') && protectedScan.missing.includes('一级标题') && !protectedScan.counts.pass,'未匹配类别、继承值不明和受保护内容不冒充通过');
  check(!JSON.stringify(protectedScan).includes('嵌有域的段落') && !JSON.stringify(sizes).includes('协作学习'),'体检与修复对比 JSON 均不含预览摘录');
  const container=document.createElement('section');
  LunwenDownloads.renderLocal(container,output);
  check(container.querySelector('.checklist-adjusted').textContent.includes('参考文献 · 4 段') && !container.querySelector('.checklist-adjusted').textContent.includes('图题') && container.querySelector('.checklist-preserved').textContent.includes('图题 · 未匹配'),'零命中的配置不计入已处理清单');
  for (const link of container.querySelectorAll('a[download]')) URL.revokeObjectURL(link.href);
  // Round-trip all public presets through the real OOXML writer using a synthetic document.
  for(const preset of LunwenSchools){
    const config=preset.create(), body=LunwenRules.effective(config,'body');
    const page=LunwenRules.effective(config,'page');
    const output=await LunwenFormatter.format(file,config);
    const saved=xml(await part(await unzip(output.blob))), paragraphsOut=paragraphs(saved);
    const equal=(actual,expected,key)=>{
      if(actual!==expected)throw new Error(preset.id+' '+key+' 实际 '+actual+'，期望 '+expected);
    };
    equal(paragraphsOut.map(p=>p.textContent).join('|'),before.map(p=>p.textContent).join('|'),'正文');
    const firstRun=first(paragraphsOut[0],'r'), para=paragraphsOut[0];
    equal(attr(firstRun,'rFonts','eastAsia'),body.font||'宋体','中文字体');
    equal(attr(firstRun,'rFonts','ascii'),body.latin_font||'Arial','西文字体');
    equal(attr(firstRun,'sz','val'),String(body.size?body.size*2:32),'字号');
    const multiple=body.line?.mode==='multiple';
    equal(attr(para,'spacing','line'),String(body.line?Math.round(body.line.value*(multiple?240:20)):480),'行距');
    equal(attr(para,'spacing','lineRule'),multiple?'auto':body.line?.mode||'auto','行距类型');
    for(const key of ['top','bottom','left','right','header','footer','gutter']){
      const cm=page[key+'_cm'];
      const expected=cm==null?attr(original,'pgMar',key):String(Math.round(cm*1440/2.54));
      equal(attr(saved,'pgMar',key),expected,key);
    }
  }
  check(true,'全部 '+LunwenSchools.length+' 个内置模板已生成并回读，检查正文、字体、字号、行距和页面参数');
  log.textContent+='\n全部通过 '+passed+' 项';
  log.dataset.state='pass';
}
run().catch(error=>{log.textContent+='\n失败  '+error.stack;log.dataset.state='fail';});
