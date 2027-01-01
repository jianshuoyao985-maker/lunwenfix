const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const base=path.resolve(__dirname,'..');
const text=file=>fs.readFileSync(path.resolve(base,file),'utf8');
const pages=fs.readdirSync(base).filter(s=>s.endsWith('.html'));
const files=[...pages,'tests/document.html'];
const urls=Array.from(text('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1]);
test('公开页面有唯一规范链接与站点地图条目，测试页不进入搜索结果',()=>{
  const seen=new Set();
  for(const file of pages){
    const html=text(file);
    const canonical=html.match(/rel="canonical"\s+href="([^"]+)"/)?.[1];
    assert.ok(canonical?.startsWith('https://lunwenfix.online/'),file);
    assert.ok(!seen.has(canonical),file);seen.add(canonical);
    assert.ok(urls.includes(canonical),file);
    assert.match(html,/<html lang="zh-CN">/);
    assert.match(html,/<meta name="viewport"/);
    assert.match(html,/<meta name="description"/);
  }
  assert.deepEqual(seen,new Set(urls));
  assert.match(text('tests/document.html'),/name="robots" content="noindex"/);
});
test('页面资源、锚点与控件指向存在的文件或标识，每页 id 唯一',()=>{
  for(const file of files){
    const html=text(file);
    const ids=Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
    assert.equal(ids.length,new Set(ids).size,file+' 存在重复 id');
    // Hidden panels receive their headings when the browser builds a real report.
    if(file==='index.html')for(const script of ['audit-ui.js','downloads.js']){
      for(const match of text(script).matchAll(/\.id\s*=\s*['"](auditTitle|resultTitle)['"]/g))ids.push(match[1]);
    }
    for(const m of html.matchAll(/\s(href|src|for|aria-controls|aria-labelledby|aria-describedby)="([^"]+)"/g)){
      const [,type,value]=m;
      if(type==='src')assert.ok(!/^https?:|^\/\//.test(value),file+' 存在远程资源');
      if(!['href','src'].includes(type)){
        for(const id of value.split(/\s+/))assert.ok(ids.includes(id),file+' → '+id);
      }else if(value.startsWith('#'))assert.ok(ids.includes(value.slice(1)),file+' → '+value);
      else if(value.startsWith('./')||value.startsWith('../')){
        const dest=path.resolve(base,path.dirname(file),value.split(/[?#]/)[0]);
        assert.ok(fs.existsSync(dest),file+' → '+dest);
        if(value.includes('#'))assert.ok(text(dest).includes('id="'+value.split('#')[1]+'"'),file+' → '+value);
      }
    }
  }
});
test('工作台和手机底栏的五个步骤一致，专项链接提供实际工作台入口',()=>{
  const index=text('index.html');
  assert.deepEqual(Array.from(index.matchAll(/data-stage="(\d+)"/g),m=>+m[1]),[1,2,3,4,5,1,2,3,4,5]);
  const guides=pages.filter(f=>text(f).includes('<body data-tool='));
  assert.equal(guides.length,7);
  for(const file of guides){
    const html=text(file);
    const tool=html.match(/<body data-tool="(\w+)"/)[1];
    assert.ok(html.includes('href="./index.html?tool='+tool+'"'),file);
    assert.ok(index.includes('href="./'+file+'"'),file);
  }
  assert.match(text('config.js'),/LUNWENFIX_API_BASE\s*=\s*""/);
});

test('工作台与模板页提供相同的搜索入口和五种类别，个人模板也能标注类别',()=>{
  const labels=['专科','本科','硕士','博士','通用'];
  for(const file of ['index.html','school-templates.html']){
    const html=text(file);
    assert.match(html,/id="schoolSearch" type="search"/);
    assert.match(html,/id="schoolMatches" role="status"/);
    const group=html.match(/id="schoolLevel"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    assert.ok(group,file);
    assert.deepEqual(Array.from(group.matchAll(/<button[^>]*value="([^"]*)"[^>]*>/g),m=>m[1]),['',...labels]);
    const scripts=Array.from(html.matchAll(/<script src="\.\/([^?"]+)/g),m=>m[1]);
    const main=scripts.indexOf(file==='index.html'?'school-library.js':'guides.js');
    assert.ok(main>0);
    for(const dependency of ['school-templates.js','school-search.js']){
      assert.ok(scripts.includes(dependency)&&scripts.indexOf(dependency)<main,file+' 缺少 '+dependency);
    }
  }
  const form=text('index.html').match(/id="customSchoolLevel"[^>]*>([\s\S]*?)<\/select>/)?.[1];
  for(const label of labels)assert.ok(form?.includes('>'+label+'</option>'),label);
});
