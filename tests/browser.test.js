'use strict';
/*
 * Install Playwright in a temporary directory or use an existing installation.
 * CHROMIUM_PATH selects a local Chromium binary; no production site is used.
 */
const assert=require('node:assert/strict');
const {before,after,test}=require('node:test');
const fs=require('node:fs/promises');
const {createServer}=require('node:http');
const path=require('node:path');
const {chromium,devices}=require('playwright');
const JSZip=require('../jszip.min.js');

const root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
let browser,server,url;
before(async()=>{
  server=createServer(async(req,res)=>{
    const loc=new URL(req.url,'http://localhost').pathname;
    const file=path.resolve(root,'.'+(loc==='/'?'/index.html':loc));
    if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
    try {
      const content=await fs.readFile(file);
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(content);
    }catch(_){res.writeHead(404).end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  url='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
});
after(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});

async function opened(t,opts) {
  const ctx=await browser.newContext(opts);
  t.after(()=>ctx.close());
  const page=await ctx.newPage();
  const pageErrors=[],external=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  await page.route('**/*',route=>{
    const href=route.request().url();
    if(href.startsWith(url+'/'))return route.continue();
    external.push(href);return route.abort();
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  t.after(()=>{assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);});
  return page;
}
const get=(page,id)=>page.locator('#'+id);
async function request(page,text){
  await get(page,'message').fill(text); await get(page,'send').click();
  await page.waitForFunction(()=>document.getElementById('message').value==='');
}
async function formatAndDownload(page){
  await get(page,'run').click();
  await page.getByRole('heading',{name:'排版副本已生成'}).waitFor();
  const download=page.waitForEvent('download');
  await page.getByRole('link',{name:'下载 Word 文档 ↓'}).click();
  return fs.readFile(await (await download).path());
}
async function fixture(page,opts={}) {
  const bytes=await page.evaluate(async({audit,comments})=>{
    const original=await LunwenSample.create({audit});
    const zip=await JSZip.loadAsync(await original.arrayBuffer());
    if(comments) {
      const xml=await zip.file('word/document.xml').async('string');
      const marked=xml.replace('<w:t xml:space="preserve">随着信息技术','<w:rPr><w:rFonts w:eastAsia="黑体"/><w:sz w:val="32"/></w:rPr><w:t xml:space="preserve">随着信息技术');
      const track='<w:p><w:ins w:id="1"><w:r><w:t>修订后的文字</w:t></w:r></w:ins></w:p>';
      zip.file('word/document.xml',marked.replace('<w:sectPr>',track+'<w:sectPr>'));
    }
    return Array.from(await zip.generateAsync({type:'uint8array',compression:'DEFLATE'}));
  },opts);
  const buffer=Buffer.from(bytes);
  await get(page,'file').setInputFiles({name:'仅测试_论文.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer});
  return buffer;
}
async function docState(page,buffer) {
  const pack=await JSZip.loadAsync(buffer);
  return page.evaluate(text=>{
    const xml=new DOMParser().parseFromString(text,'application/xml');
    const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const items=(node,k)=>Array.from(node.getElementsByTagNameNS(w,k));
    const serialize=node=>new XMLSerializer().serializeToString(node);
    return {
      margins:Object.fromEntries(Array.from(items(xml,'pgMar')[0].attributes).map(a=>[a.localName,a.value])),
      ps:items(xml,'p').map(p=>{
        const read=(k,a)=>items(p,k).at(-1)?.getAttributeNS(w,a);
        return {text:items(p,'t').map(x=>x.textContent).join(''),serialized:serialize(p),exact:read('spacing','lineRule'),line:read('spacing','line'),size:read('sz','val'),font:read('rFonts','eastAsia')};
      })
    };
  },await pack.file('word/document.xml').async('string'));
}

test('desktop: homepage sample check is read-only and issue excerpts are available',async(t)=>{
  const page=await opened(t,{viewport:{width:1320,height:900},reducedMotion:'reduce'});
  await get(page,'previewCheck').click();
  await page.getByRole('heading',{name:'交稿检查报告'}).waitFor();
  await page.getByRole('heading',{name:'引用 [9] 未找到同号文献'}).waitFor();
  await page.getByRole('heading',{name:'图 1 编号疑似重复'}).waitFor();
  await page.getByRole('heading',{name:'可能还留有占位文字'}).waitFor();
  await page.getByText('查看摘录（1 处，最多列出 5 处）',{exact:true}).first().click();
  assert.ok((await get(page,'result').textContent()).includes('对照实验中使用的协作学习框架'));
  assert.equal(await page.getByRole('link',{name:'下载 Word 文档 ↓'}).count(),0);
  assert.equal(await get(page,'keepResult').isChecked(),false);
  if(process.env.LUNWENFIX_SCREENSHOTS) await page.screenshot({path:process.env.LUNWENFIX_SCREENSHOTS+'/桌面_检查报告.png',fullPage:true});
});
test('download: body line change leaves bibliography, heading, fonts, page margins and text intact',async(t)=>{
  const page=await opened(t);
  await get(page,'startJourney').click();
  const source=await fixture(page,{audit:false,comments:true});
  const before=await docState(page,source);
  assert.equal(await get(page,'run').isDisabled(),true);
  await request(page,'只把正文行距改成固定值22磅，其他格式全部保持原样。');
  const output=await formatAndDownload(page);
  const after=await docState(page,output);
  assert.deepEqual(after.margins,before.margins);
  assert.deepEqual(after.ps.map(p=>p.text),before.ps.map(p=>p.text));
  for(const text of ['第一章 绪论','[1] ', '修订后的文字']) {
    const x=doc=>doc.ps.find(p=>p.text.startsWith(text)).serialized;
    assert.equal(x(after),x(before));
  }
  const changed=after.ps.find(p=>p.text.startsWith('随着'));
  assert.equal(changed.line,'440');assert.equal(changed.exact,'exact');
  assert.equal(changed.font,'黑体');assert.equal(changed.size,'32');
  const changes=await get(page,'result').locator('.checklist-adjusted').textContent();
  assert.match(changes,/正文/);assert.match(changes,/行距/);assert.doesNotMatch(changes,/参考文献|字号|字体|页面|图题/);
  const [zBefore,zAfter]=await Promise.all([JSZip.loadAsync(source),JSZip.loadAsync(output)]);
  for(const name of Object.keys(zBefore.files).filter(i=>i!=='word/document.xml'&&!zBefore.files[i].dir))
    assert.equal(await zBefore.file(name).async('string'),await zAfter.file(name).async('string'));
  await get(page,'checkOnly').click();
  await page.getByRole('heading',{name:'文档中可能还有批注或修订'}).waitFor();
});
test('download: grouped margins and separate figure/table caption values round trip',async(t)=>{
  const page=await opened(t);
  await get(page,'startJourney').click();
  await fixture(page,{audit:true});
  await request(page,'图题用五号宋体居中，表题用小四号黑体居中。页边距：上、下各2.5厘米，左3厘米，右2厘米。');
  const after=await docState(page,await formatAndDownload(page));
  assert.deepEqual([after.margins.top,after.margins.bottom,after.margins.left,after.margins.right],['1417','1417','1701','1134']);
  assert.deepEqual(after.ps.filter(p=>p.text.startsWith('图 1')).map(p=>[p.font,p.size]),[['宋体','21'],['宋体','21']]);
  assert.deepEqual(after.ps.filter(p=>p.text.startsWith('表 1')).map(p=>[p.font,p.size]),[['黑体','24']]);
  const report=await get(page,'result').locator('.checklist-adjusted').textContent();
  for(const field of ['图题','表题','上边距','下边距','左边距','右边距']) assert.ok(report.includes(field),field);
});
test('mobile viewport: use the existing bottom toolbar for a real report, without horizontal overflow',async(t)=>{
  const page=await opened(t,{...devices['iPhone 13'],reducedMotion:'reduce'});
  await get(page,'startJourney').click();
  await get(page,'loadSample').click();
  await get(page,'mobileRun').click();
  await page.getByRole('heading',{name:'交稿检查报告'}).waitFor();
  assert.equal(await page.locator('[data-mobile-target="result"]').getAttribute('aria-current'),'true');
  const width=await page.evaluate(()=>({viewport:innerWidth,doc:document.documentElement.scrollWidth}));
  assert.ok(width.doc<=width.viewport+1,JSON.stringify(width));
  if(process.env.LUNWENFIX_SCREENSHOTS) await page.screenshot({path:process.env.LUNWENFIX_SCREENSHOTS+'/手机_检查报告.png',fullPage:false});
});
