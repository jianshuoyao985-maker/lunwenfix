"use strict";
// Inspect stored OOXML values. Never infer a rendered page number or write document text to a report.
window.LunwenAudit = (() => {
  const fields={font:'中文字体',latin_font:'西文字体',size:'字号',bold:'字重',line:'行距',first_line:'首行缩进',hanging:'悬挂缩进',
    align:'对齐方式',space_before:'段前',space_after:'段后',paper:'纸张',top_cm:'上边距',bottom_cm:'下边距',
    left_cm:'左边距',right_cm:'右边距',header_cm:'页眉距顶端',footer_cm:'页脚距底端',gutter_cm:'装订线'};
  const fonts={simsun:'宋体',simhei:'黑体',kaiti:'楷体',fangsong:'仿宋','microsoft yahei':'微软雅黑',dengxian:'等线'};
  const canonical=v=>typeof v==='string'?(fonts[v.toLowerCase()]||v.toLowerCase()):v;
  const fmt=n=>Number(n.toFixed(3));
  function label(key,v) {
    if(v==null)return '未明确';
    if(key==='line')return v.mode==='multiple'?fmt(v.value)+' 倍':(v.mode==='exact'?'固定 ':'最小 ')+fmt(v.value)+' 磅';
    if(key==='align')return ({left:'左对齐',right:'右对齐',center:'居中',both:'两端对齐'})[v]||v;
    if(key==='bold')return v?'加粗':'不加粗';
    if(typeof v==='number')return fmt(v)+(key.endsWith('_cm')?' cm':/first_line|hanging/.test(key)?' 字符':' 磅');
    return v;
  }
  function matches(key,a,b) {
    if(a==null)return false;
    if(key==='line')return a.mode===b.mode && Math.abs(a.value-b.value)<(a.mode==='multiple'?0.0026:0.026);
    if(typeof a==='number')return Math.abs(a-b)<(key.endsWith('_cm')?0.01:key==='size'?0.001:0.026);
    return canonical(a)===canonical(b);
  }
  function create({all,direct,ancestor,attr,readProperties,M,styles,sections,paragraphs,plain,body,coverEnd,page,rules}) {
    const R=window.LunwenRules, WP='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
    const rows=R.summary(rules).filter(r=>r.active);
    const items=[],passed=new Set(),seen=new Set(),bookmarks=new Set(all(body,'bookmarkStart').map(n=>attr(n,'name')));
    // Paragraph excerpts and style snapshots stay in memory only and never enter JSON/TXT reports.
    const previews=new Map(),observed=new Map(),excluded={},categories=new Map(),checked=new Set(),referenceLocations=new Map();
    let hasTocField=false,tocIndex=-1,hasReferenceHeading=false,priorBreak=false;
    const counts={issue:0,unknown:0,review:0,pass:0}, labels={...R.labels,page:'页面'};
    let section=0,chapter='',previousLevel=0,lastRef=0,empty=0,hasToc=false,hasAbstract=false,hasKeywords=false;
    const refs=new Set(),citations=new Map(),numbers=new Map(),tables=new Map(),widths=[];
    const number=(node,key)=>{
      const v=attr(node,key);
      return v!=null && /^-?\d+$/.test(v)?Number(v):undefined;
    };
    const location=i=>(chapter?chapter+' · ':'')+'第 '+(i+1)+' 段';
    function paraIndex(where) {
      const n=where.match(/第 (\d+) 段$/);
      return n?Number(n[1])-1:null;
    }
    function review(where,group,title,hint,index=paraIndex(where)) {
      items.push({state:'review',where,group,title,hint,index});
      counts.review++;
    }
    function exclude(i,reason) {
      if(!plain[i])return;
      excluded[reason]=(excluded[reason]||0)+1;
      if(items.at(-1)?.index!==i || /域代码/.test(reason))
        review(location(i),'跳过的段落',reason,'整段保留，没有参与常规格式检查。请在 Word 中单独核对。',i);
    }
    function optional(row,done) {
      if(done){passed.add(row.id);if(row.measured)observed.set(row.id,row.measured);return;}
      items.push({...row,state:'unknown',optional:true});counts.unknown++;
    }
    function compare(id,where,scope,key,current,target,uncertain=false) {
      const values=Array.isArray(current)?current:[current];
      if(!values.length)return;
      const index=paraIndex(where);
      if(index!=null)checked.add(index);
      if(!categories.has(scope))categories.set(scope,{label:labels[scope],pass:0,issue:0,unknown:0});
      const totals=categories.get(scope);
      const known=values.filter(v=>v!=null);
      if(!uncertain && known.length===values.length && known.every(v=>matches(key,v,target))) {
        counts.pass++;totals.pass++;passed.add(id);return;
      }
      const state=uncertain || known.length!==values.length?'unknown':'issue';
      const unique=[...new Set(values.map(v=>label(key,v)))];
      const before=unique.slice(0,3).join(' / ')+(unique.length>3?' 等':'');
      totals[state]++;
      items.push({id,state,where,index,group:labels[scope],title:fields[key],before,target:label(key,target),
        hint:uncertain?'含局部样式或特殊排版，手动选中会统一该段对应属性。':state==='unknown'?'无法确认继承值，手动选中可明确写入此项。':''});
      counts[state]++;
    }
    const normal=[...styles].find(([,s])=>attr(s.node,'type')==='paragraph' && /^(1|true|on)$/.test(attr(s.node,'default')))?.[0];
    const defaults=styles.defaults;
    const cache=new Map();
    function read(ppr,rpr) {
      const rec=readProperties(ppr,rpr), fonts=direct(rpr,'rFonts');
      // A theme can override an explicit fallback. Don't guess a locally installed font.
      if(attr(fonts,'eastAsiaTheme')) rec.font=null;
      if(attr(fonts,'asciiTheme') || attr(fonts,'hAnsiTheme')) rec.latin_font=null;
      for(const [node,key] of [[direct(rpr,'sz'),'size'],[direct(ppr,'jc'),'align']])
        if(node && !(key in rec))rec[key]=null;
      const spacing=direct(ppr,'spacing');
      for(const [attribute,key] of [['before','space_before'],['after','space_after'],['line','line']])
        if([attribute,attribute+'Lines',attribute+'Autospacing'].some(a=>attr(spacing,a)!=null) && !(key in rec))rec[key]=null;
      const ind=direct(ppr,'ind');
      for(const side of ['firstLine','hanging']) {
        const chars=number(ind,side+'Chars'),twips=number(ind,side);
        if(chars!=null || twips!=null)rec.indent={side,chars,twips};
      }
      return rec;
    }
    const fallback=read(direct(direct(defaults,'pPrDefault'),'pPr'),direct(direct(defaults,'rPrDefault'),'rPr'));
    function inherited(id) {
      if(!id)return {};
      if(cache.has(id))return cache.get(id);
      const origin=id,chain=[],visited=new Set();
      while(styles.has(id) && !visited.has(id) && visited.size<32) {
        visited.add(id);
        const entry=styles.get(id);
        chain.unshift(read(direct(entry.node,'pPr'),direct(entry.node,'rPr')));
        id=entry.base;
      }
      const result=Object.assign({},...chain);
      cache.set(origin,result);
      return result;
    }
    for(const [index,s] of sections.entries()) {
      const size=direct(s,'pgSz'),mar=direct(s,'pgMar'),w=number(size,'w'),h=number(size,'h');
      const where='第 '+(index+1)+' 节';
      widths.push(w-number(mar,'left')-number(mar,'right')-(number(mar,'gutter')||0));
      for(const [key,target] of Object.entries(page)) {
        let value;
        if(key==='paper') {
          if(w&&h)value=Math.abs(Math.min(w,h)-11906)<=5 && Math.abs(Math.max(w,h)-16838)<=5?'A4':
            Math.round(w*25.4/1440)+' × '+Math.round(h*25.4/1440)+' mm';
        } else {
          const n=number(mar,key.slice(0,-3));
          if(n!=null)value=Number((n*2.54/1440).toFixed(2));
        }
        compare('s'+index+':'+key,where,'page',key,value,target,typeof value==='number' && value<0);
      }
      const type=attr(direct(s,'type'),'val'),num=number(direct(s,'pgNumType'),'start');
      if(type==='evenPage'||type==='oddPage')review(where,'分页与页码','奇偶页分节','此节可能产生空白页，请在打印预览中确认。');
      if(num!=null)review(where,'分页与页码','本节从 '+num+' 重新编号','核对封面、摘要与正文的起始页码。');
      if(index && !direct(s,'footerReference'))review(where,'分页与页码','未单独指定页脚','检查是否需要沿用上一节的页脚与页码。');
      if(number(mar,'footer')>number(mar,'bottom') || number(mar,'header')>number(mar,'top'))
        review(where,'分页与页码','页眉或页脚距离超过对应边距','请检查页眉页脚是否与正文重叠。');
    }
    if(!sections.length && Object.keys(page).length)review('全文','页面','文档未提供分节设置','请在 Word 中核对纸张、页边距及页脚距离。');
    function observe(p,i,inField,pageBreak) {
      const where=location(i),text=plain[i],pr=direct(p,'pPr');
      previews.set(i,{text:text.slice(0,360),truncated:text.length>360});
      const width=widths[section];
      if(direct(pr,'sectPr')===sections[section] && sections[section])section++;
      if(i<coverEnd || ancestor(p,'txbxContent'))return;
      const table=ancestor(p,'tbl');
      if(table && !tables.has(table)) {
        const title='第 '+(tables.size+1)+' 个表格 · 第 '+(i+1)+' 段';
        tables.set(table,tables.size+1);
        const pref=direct(direct(table,'tblPr'),'tblW');
        const cols=Array.from(direct(table,'tblGrid')?.children||[]);
        const grid=cols.reduce((n,c)=>n+(number(c,'w')||0),0);
        if((width>0 && (grid>width+20 || (attr(pref,'type')==='dxa' && number(pref,'w')>width+20))) ||
           (attr(pref,'type')==='pct' && number(pref,'w')>5000))
          review(title,'表格','表格可能超出版心','检查表格宽度，必要时在 Word 中选择“根据窗口自动调整表格”。');
        if(all(table,'vMerge').length || all(table,'gridSpan').length || ancestor(table,'tbl'))
          review(title,'表格','存在合并单元格或嵌套表格','核对跨页断行、表头和合并区域的边框。');
        if(all(table,'tr').length>4 && !all(table,'tblHeader').length)
          review(title,'表格','未发现重复标题行','若跨页，确认首行是否需要在每页重复。');
      }
      const anchors=all(p,'anchor',WP),inline=all(p,'inline',WP);
      if(anchors.length || all(p,'pict').length)review(where,'图片与题注','浮动图片或旧版图形','分页后可能偏移。核对锚点与环绕方式，普通插图可考虑改为嵌入型。');
      if([...anchors,...inline].some(n=>width>0 && Number(all(n,'extent',WP)[0]?.getAttribute('cx'))>width*635+12700))
        review(where,'图片与题注','图片宽度超过本节版心','建议锁定纵横比后缩小到版心以内。');
      const math=all(p,'oMath',M).length || all(p,'oMathPara',M).length;
      if(math)review(where,'公式',attr(direct(pr,'spacing'),'lineRule')==='exact'?'固定行距可能裁切公式':'含公式对象','已保护公式段落，请核对上下标、行距和公式编号。');
      if(all(p,'ins').length || all(p,'del').length)review(where,'修订','存在修订标记','已跳过此段，请在定稿时核对修订。');
      const instructions=[all(p,'instrText').map(t=>t.textContent).join(''),...all(p,'fldSimple').map(n=>attr(n,'instr'))].join(' ');
      if(/\bTOC\b/i.test(instructions) || /^目\s*录$/.test(text)) {
        hasToc=true;hasTocField||=/\bTOC\b/i.test(instructions);if(tocIndex<0)tocIndex=i;
      }
      if(/^(?:参考\s*文献|References)$/i.test(text))hasReferenceHeading=true;
      if(/\bTOC\b/i.test(instructions) && !/\\[otu]\b/i.test(instructions))review(where,'标题与目录','目录域未明确标题来源','核对目录选项中的样式、显示级别与实际标题。');
      if(/ZOTERO|ENDNOTE|CSL_CITATION/i.test(instructions))review(where,'引用与文献','文献管理器域','保留原域代码，请在文献管理器中更新引用。');
      for(const m of instructions.matchAll(/\b(?:REF|PAGEREF)\s+"?([^\s"\\]+)/gi))
        if(!bookmarks.has(m[1]))review(where,'引用与文献','未找到交叉引用书签','请在 Word 中检查引用目标，再更新域。');
      if(/错误[!！].*(引用源|书签)|Error! (Reference source|Bookmark)/i.test(text))
        review(where,'引用与文献','疑似失效的交叉引用','重新指定引用目标，更新域并核对结果。');
      if(inField || table || math || anchors.length || inline.length) {empty=0;return;}
      const forced=direct(pr,'pageBreakBefore');
      if((priorBreak && (pageBreak || (forced && !/^(0|off|false)$/.test(attr(forced,'val'))))) || all(p,'br').filter(b=>attr(b,'type')==='page').length>1)
        review(where,'分页与页码','分页设置叠加，可能出现空白页','在 Word 打开显示编辑标记，核对前一段分页符和本段的段前分页。');
      priorBreak=pageBreak || priorBreak && !text;
      if(pageBreak)review(where,'分页与页码','手动分页符','请确认与段前分页或分节符叠加后没有多余空白页。');
      empty=text || pageBreak || direct(pr,'sectPr')?0:empty+1;
      if(empty===2)review(where,'段落与空白','连续空段','检查是否用空行控制版面，优先使用段前、段后间距。');
      if(/^(?:[ \u3000]{2,}|\t)/.test(all(p,'t')[0]?.textContent||'') || direct(direct(p,'r'),'tab'))
        review(where,'段落与空白','段首有空格或制表符','可能与首行缩进叠加。为保留原文，未删除字符。');
    }
    function paragraph(p,i,kind,info,patch) {
      const text=plain[i],pr=direct(p,'pPr'),table=ancestor(p,'tbl');
      if(kind==='heading1') {
        const number=text.match(/^第[一二三四五六七八九十百0-9]+章|^\d{1,2}(?=[.、]?\s)/)?.[0];
        const sectionName=text.replace(/\s/g,'').match(/^(?:摘要|中文摘要|英文摘要|Abstract|参考文献|References|致谢|附录)$/i)?.[0];
        chapter=sectionName || (number?(number.startsWith('第')?number:'第 '+number+' 章'):'一级标题所在段 '+(i+1));
      }
      const where=(table?'表 '+tables.get(table)+' · ':'')+location(i);
      seen.add(kind);
      if(/^heading/.test(kind)) {
        const level=Number(kind.at(-1));
        if(level>previousLevel+1)review(where,'标题与目录','标题层级疑似跳级','核对上一层标题是否缺失或未正确使用标题样式。');
        previousLevel=level;
        if(!info.kind)review(where,'标题与目录','按文字识别的标题','请确认标题层级和大纲级别，避免自动目录漏项。');
        const n=text.match(/^(\d+(?:[.．]\d+){0,2})(?:[、.．]?\s|(?=[\u3400-\u9fff]))/);
        if(n && info.numbered)review(where,'标题与目录','同时含手动与自动编号','请检查标题是否显示重复编号。');
        if(n) {
          const parts=n[1].split(/[.．]/),last=Number(parts.pop()),prefix=parts.join('.');
          if(numbers.has(prefix) && numbers.get(prefix)+1!==last)
            review(where,'标题与目录','标题编号疑似重复或不连续','核对章节顺序和多级列表设置。');
          numbers.set(prefix,last);
        }
      }
      if(kind==='abstract' || kind==='englishAbstract')hasAbstract=true;
      if(kind==='keyword')hasKeywords=true;
      if(kind==='reference') {
        const n=Number(text.match(/^\[(\d+)\]/)?.[1]);
        if(n) {
          if(n!==lastRef+1 || refs.has(n))review(where,'引用与文献','文献编号不连续或重复','请核对方括号编号和正文引用顺序。');
          refs.add(n);lastRef=n;referenceLocations.set(n,where);
        }
      } else if(kind==='body') {
        for(const match of text.matchAll(/[\[［](\d{1,5}(?:\s*[-–—,，、]\s*\d{1,5})*)[\]］]/g)) {
          for(const part of match[1].split(/[,，、]/)) {
            const [lo,hi=lo]=part.split(/[-–—]/).map(Number);
            if(hi<lo || hi-lo>100) {review(where,'引用与文献','引用序号范围需确认','检查起止序号和连接符。');continue;}
            for(let n=lo;n<=hi;n++)if(!citations.has(n))citations.set(n,where);
          }
        }
      }
      if(kind==='caption' && !all(paragraphs[i-1]||p,'drawing').length && !all(paragraphs[i-1]||p,'pict').length)
        review(where,'图片与题注','图题上方未见相邻图片','检查图题是否与对应图片在同一页。');
      if(kind==='tableCaption' && !ancestor(paragraphs[i+1]||p,'tbl'))
        review(where,'表格','表题下方未见相邻表格','核对表题与表格的位置。');
      const preview=previews.get(i);
      if(preview)Object.assign(preview,{kind,editable:!info.numbered && !table,patch});
      const base={...fallback,...inherited(attr(direct(pr,'pStyle'),'val')||normal),...read(pr,null)};
      const runs=[];
      for(const r of all(p,'r')) {
        const t=all(r,'t').map(n=>n.textContent).join('');
        if(!t.trim())continue;
        const rp=direct(r,'rPr'),char=attr(direct(rp,'rStyle'),'val');
        runs.push({t,style:{...base,...inherited(char),...read(null,rp)},special:!!(direct(rp,'vertAlign')||ancestor(r,'hyperlink')||char)});
      }
      const ind=base.indent;
      if(ind) {
        const sizes=new Set(runs.map(r=>r.style.size));
        const size=sizes.size===1?runs[0].style.size:null;
        const v=ind.chars!=null?ind.chars/100:ind.twips===0?0:size?ind.twips/(20*size):null;
        base.first_line=ind.side==='firstLine'?v:v===0?0:null;
        base.hanging=ind.side==='hanging'?v:v===0?0:null;
      }
      if(preview)preview.style={...base,...runs[0]?.style,first_line:base.first_line,hanging:base.hanging};
      for(const [key,target] of Object.entries(patch)) {
        let current=base[key],uncertain=false;
        if(['font','latin_font','size','bold'].includes(key)) {
          const relevant=runs.filter(({t})=>key==='font'?/[\u2E80-\u9FFF\uF900-\uFAFF\uFF01-\uFF60]/.test(t):key==='latin_font'?/[a-zA-Z0-9]/.test(t):true);
          current=relevant.map(r=>r.style[key]);
          const mixed=new Set(current.map(canonical)).size>1;
          uncertain=(relevant.some(r=>r.special) || (mixed && key==='bold')) && current.some(v=>!matches(key,v,target));
        }
        compare('p'+i+':'+key,where,kind,key,current,target,uncertain);
      }
    }
    async function finish(zip,xml) {
      if(hasToc)review('目录','标题与目录',hasTocField?'目录需在最终排版后更新':'仅识别到目录标题，未找到可更新的目录域',hasTocField?'请在 Word 中更新整个目录，并核对实际页码。':'核对目录是否为手工输入，必要时按标题样式重新插入自动目录。',tocIndex);
      if(hasAbstract && !hasKeywords)review('摘要','摘要与关键词','未识别到关键词行','检查中英文关键词、分隔符和标签。');
      if(citations.size && !refs.size && !hasReferenceHeading)review('全文','引用与文献','正文有引用，未识别到文末参考文献','核对文末条目及标注方式。文献管理器域不参与普通编号匹配。');
      if(citations.size)for(const [n,where] of referenceLocations)if(!citations.has(n))
        review(where,'引用与文献','未发现对应的普通文本引用 ['+n+']','请核对是否使用引用域或其他标注方式，勿直接删除文献。');
      if(refs.size)for(const [n,where] of citations)
        if(!refs.has(n))review(where,'引用与文献','未匹配到文献编号 ['+n+']','仅匹配普通方括号数字，请核对自动编号、文献域和文末条目。');
      const footers=zip.file(/^word\/footer[^/]*\.xml$/i);
      if(footers.length) {
        let pageField=false;
        for(const footer of footers) {
          const root=xml(await footer.async('string'));
          const instr=[...all(root,'instrText').map(t=>t.textContent),...all(root,'fldSimple').map(t=>attr(t,'instr'))].join(' ');
          if(/\bPAGE\b/i.test(instr)){pageField=true;break;}
        }
        review('页脚','分页与页码',pageField?'检测到自动页码域':'页脚中未识别到自动页码域','页脚内容已保留。请核对首页、奇偶页和各节的编号连续性。');
      }
      const report={items,passed,counts,paragraphs:paragraphs.length,sections:sections.length,rows,
        coverage:{text:plain.filter(Boolean).length,checked:checked.size,excluded,categories:[...categories.values()]},
        missing:rows.filter(r=>r.scope==='page'?!sections.length:!seen.has(r.scope)).map(r=>r.label)};
      Object.defineProperties(report,{previews:{value:previews},observed:{value:observed}});
      return report;
    }
    function linked(p,i,id,title) {
      const keep=direct(direct(p,'pPr'),'keepNext');
      if(keep && !/^(?:0|off|false)$/i.test(attr(keep,'val'))) {passed.add(id);return;}
      items.push({id,state:'unknown',index:i,optional:true,where:location(i),group:title.startsWith('图片')?'图片与题注':'表格',title,
        before:keep?'允许分开':'未单独设置',target:'与下段同页',
        hint:'可选排版建议。尽量避免分页后分离，实际效果取决于页内剩余空间。'});
      counts.unknown++;
    }
    return {observe,paragraph,linked,finish,exclude,review,optional};
  }
  function compareReports(before,after,selection) {
    const remaining=new Map(after.items.filter(r=>r.id).map(r=>[r.id,r]));
    const changes=before.items.filter(r=>selection.has(r.id)).map(r=>({
      ...r,verified:after.passed.has(r.id),after:after.passed.has(r.id)?after.observed?.get(r.id)||r.target:remaining.get(r.id)?.before||'无法确认'
    }));
    return {changes,verified:changes.filter(c=>c.verified).length,before:before.counts,after:after.counts,
      pending:after.items,missing:after.missing,rows:before.rows,coverage:after.coverage};
  }
  return {create,compareReports};
})();
