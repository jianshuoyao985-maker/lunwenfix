/* Conservative OOXML edits. Only word/document.xml is replaced in the ZIP. */
"use strict";
window.LunwenFormatter = (() => {
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const M='http://schemas.openxmlformats.org/officeDocument/2006/math';
  const MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const ORDER={
    pPr:'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'.split(' '),
    rPr:'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange'.split(' '),
    tbl:'tblPr tblGrid tr'.split(' '),
    tr:'tblPrEx trPr tc'.split(' '),
    tc:'tcPr p tbl'.split(' '),
    tblPr:'tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize tblW jc tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook tblCaption tblDescription tblPrChange'.split(' '),
    tcPr:'cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap tcMar textDirection tcFitText vAlign hideMark headers tcPrChange'.split(' '),
    trPr:'cnfStyle divId gridBefore gridAfter wBefore wAfter cantSplit trHeight tblHeader tblCellSpacing jc hidden ins del trPrChange'.split(' '),
    tblBorders:'top left start bottom right end insideH insideV'.split(' '),
    tcBorders:'top left start bottom right end insideH insideV tl2br tr2bl'.split(' '),
    sectPr:'headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings sectPrChange'.split(' ')
  };
  const all=(node,name,ns=W)=>Array.from(node.getElementsByTagNameNS(ns,name));
  const direct=(node,name)=>node && Array.from(node.children).find(n=>n.namespaceURI===W&&n.localName===name);
  const attr=(node,name)=>node?.getAttributeNS(W,name);
  const set=(node,values)=>{for (const [k,v] of Object.entries(values)) node.setAttributeNS(W,'w:'+k,String(v));};
  const remove=(node,names)=>names.forEach(k=>node.removeAttributeNS(W,k));
  function ancestor(node,name) {for(let p=node.parentElement;p;p=p.parentElement)if(p.namespaceURI===W&&p.localName===name)return p;return null;}
  function ensure(parent,name) {
    let node=direct(parent,name);if(node)return node;
    node=parent.ownerDocument.createElementNS(W,'w:'+name);
    if ((name==='pPr'&&parent.localName==='p')||(name==='rPr'&&parent.localName==='r')) parent.insertBefore(node,parent.firstChild);
    else {
      const order=ORDER[parent.localName]||[],rank=order.indexOf(name);
      parent.insertBefore(node,Array.from(parent.children).find(n=>n.namespaceURI===W&&order.indexOf(n.localName)>rank)||null);
    }
    return node;
  }
  function xml(text) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('不支持含自定义 XML 实体的文档。');
    const doc=new DOMParser().parseFromString(text,'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Word 结构损坏，请用 Word 另存为 .docx 后重试。');
    return doc;
  }
  function checkZip(bytes) {
    // Inspect the central directory before decompression; reject ZIP64 and encrypted files.
    const view=new DataView(bytes);let end=-1;
    for (let i=view.byteLength-22;i>=Math.max(0,view.byteLength-65557);i--) {
      if(view.getUint32(i,true)===0x06054b50 && i+22+view.getUint16(i+20,true)===view.byteLength){end=i;break;}
    }
    if(end<0)throw new Error('这不是有效的 .docx 文件，请用 Word 另存为 .docx。');
    const count=view.getUint16(end+10,true),offset=view.getUint32(end+16,true),cdSize=view.getUint32(end+12,true);
    if(view.getUint16(end+4,true)||view.getUint16(end+6,true)||view.getUint16(end+8,true)!==count||count>5000||offset+cdSize!==end)throw new Error('文档压缩结构不受支持，或包含过多文件。');
    let pos=offset,total=0;const names=new Set(),decode=new TextDecoder();
    for(let i=0;i<count;i++) {
      if(pos+46>end||view.getUint32(pos,true)!==0x02014b50)throw new Error('Word 压缩目录损坏。');
      if(view.getUint16(pos+8,true)&1)throw new Error('请先移除 Word 文件密码。');
      const size=view.getUint32(pos+24,true),n=view.getUint16(pos+28,true),extra=view.getUint16(pos+30,true),comment=view.getUint16(pos+32,true);
      if(pos+46+n+extra+comment>end)throw new Error('Word 压缩目录损坏。');
      const name=decode.decode(new Uint8Array(bytes,pos+46,n));
      if(names.has(name)||name.includes('..')||name.startsWith('/')||name.includes('\\'))throw new Error('Word 文件内部路径异常。');
      if(/vbaproject/i.test(name))throw new Error('请将含宏的文件另存为不含宏的 .docx。');
      names.add(name);total+=size;
      if(size===0xffffffff||total>150*1024*1024||(/\.xml$/i.test(name)&&size>12*1024*1024))throw new Error('文档解压后过大，请压缩图片或拆分文档后重试。');
      pos+=46+n+extra+comment;
    }
    if(pos!==end||!names.has('word/document.xml')||!names.has('[Content_Types].xml'))throw new Error('这不是完整的 Word 文档。');
  }
  function fingerprint(root) {
    const clone=root.cloneNode(true);
    for(const node of [...all(clone,'pPr'),...all(clone,'rPr')]) {
      const sect=direct(node,'sectPr');if(sect)node.parentNode.insertBefore(sect.cloneNode(true),node);
      node.remove();
    }
    for(const sect of all(clone,'sectPr')) for(const prop of Array.from(sect.children)) if(prop.namespaceURI===W&&['pgSz','pgMar'].includes(prop.localName))prop.remove();
    function tree(node) {
      if(node.nodeType!==1)return [node.nodeType,node.nodeValue];
      return [node.namespaceURI,node.localName,Array.from(node.attributes).filter(a=>a.namespaceURI!=='http://www.w3.org/2000/xmlns/').map(a=>[a.namespaceURI,a.localName,a.value]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),Array.from(node.childNodes).map(tree)];
    }
    return JSON.stringify(tree(clone));
  }
  function stylesIndex(text) {
    if(!text)return new Map();const doc=xml(text),styles=new Map();
    styles.defaults=direct(doc.documentElement,'docDefaults');
    for(const s of all(doc,'style')) styles.set(attr(s,'styleId'),{node:s,name:attr(direct(s,'name'),'val')||'',base:attr(direct(s,'basedOn'),'val'),outline:attr(direct(direct(s,'pPr'),'outlineLvl'),'val'),numbered:!!direct(direct(s,'pPr'),'numPr')});
    return styles;
  }
  function styleInfo(p,styles) {
    const ppr=direct(p,'pPr'),outline=attr(direct(ppr,'outlineLvl'),'val');
    if (/^[3-8]$/.test(outline)) return {kind:'protected',numbered:false};
    let kind=['0','1','2'].includes(outline)?'heading'+(Number(outline)+1):null;
    let sid=attr(direct(ppr,'pStyle'),'val'),numbered=!!direct(ppr,'numPr');const visited=new Set();
    while(sid&&!visited.has(sid)) {
      visited.add(sid);const info=styles.get(sid)||{},name=info.name||sid;numbered ||= !!info.numbered;
      if(/^TOC|目录|table of contents|^(Title|Subtitle|标题|副标题)$/i.test(name))return {kind:'protected',numbered};
      if (/(?:heading|标题)\s*(?:[4-9]|\d{2,})/i.test(name) || /^[3-8]$/.test(info.outline))return {kind:'protected',numbered};
      const m=name.match(/(?:heading|标题)\s*([123])\b/i);
      if(!kind && m)kind='heading'+m[1];
      if(!kind && ['0','1','2'].includes(info.outline))kind='heading'+(Number(info.outline)+1);
      sid=info.base;
    }
    return {kind,numbered};
  }
  function classify(text,info,region) {
    if(info.kind==='protected')return ['protected',region];
    // 静态目录条目（点线/省略号 + 页码）不参与重排，避免破坏目录。
    if(/^\d{1,2}(?:[.．]\d{1,2}){3,}(?:\s|[、\u3400-\u9fff])/.test(text) && text.length<=70 && !/[。！？；]/.test(text))return ['protected',region];
    if(/^.{0,70}(?:\.{3,}|…{2,})\s*\d{1,4}\s*$/.test(text))return ['protected',region];
    const compact=text.replace(/\s+/g,'');
    if(/^(Abstract|英文摘要)$/i.test(compact))return ['heading1','englishAbstract'];
    if(/^(摘要|中文摘要)$/.test(compact))return ['heading1','abstract'];
    if(/^(Abstract|英文摘要)\s*[:：]/i.test(text))return ['englishAbstract','englishAbstract'];
    if(/^(摘要|中文摘要)\s*[:：]/.test(text))return ['abstract','abstract'];
    if(/^(参考文献|References)$/i.test(compact))return ['heading1','reference'];
    if(/^(致谢|附录[A-Z一二三四五0-9]*|目录)$/i.test(compact))return [compact==='目录'?'protected':'heading1','body'];
    if(/^(关键词|关键字|Key\s*words)\s*[:：]/i.test(text))return ['keyword','body'];
    if(info.kind)return [info.kind,'body'];
    // A bracketed number in the running text is often a citation, not a bibliography entry.
    if(/^\s*\[\d+\]/.test(text)) {
      const tail=text.replace(/^\s*\[\d+\]\s*/,'');
      if(region==='reference' || /\[[JMDCRSNPEZ](?:\/OL)?\]/i.test(tail) ||
        (/^\s*\[\d+\]\s+\S/.test(text) && !/^(?:指出|说明|显示|认为|表明|提出|研究|发现|中|的|给出|证明|和|与|是|亦|对|所|可)|[。！？；]$/.test(tail)))
        return ['reference',region];
      return [region,region];
    }
    if(text.length<140 && !/[。！？；]$/.test(text) && !/^(?:图|表)\s*\d+(?:[.．-]\d+)*\s*(?:所示|显示|表明|说明|可知|展示|中|的|为|给出)/.test(text)) {
      if(/^(图|Fig(?:ure)?\.?)\s*\d+/i.test(text))return ['caption',region];
      if(/^(表|Table)\s*\d+/i.test(text))return ['tableCaption',region];
    }
    if(text.length<=70&&!/[。！？；]/.test(text)) {
      if(/^第[一二三四五六七八九十百0-9]+[章节]\s*\S/.test(text)||/^[一二三四五六七八九十]+[、．.]\s*\S/.test(text))return ['heading1','body'];
      const m=text.match(/^([1-9]\d?(?:[.．]\d{1,2}){0,2})(?:[、.．]?\s+|(?<=[.．]\d{1,2})(?=[\u3400-\u9fff]))(\S.*)$/);
      if(m&&!/^(?:[%％\d.．]|年|月|日|元|个|倍|万|亿|毫米|厘米|米|公斤|千克|小时|分钟|秒|个百分点|以上|以下|左右|至|到|[a-z]{1,3}\b)/i.test(m[2])&&!/[，,；;：:]/.test(m[2]))
        return ['heading'+m[1].split(/[.．]/).length,'body'];
    }
    return [region,region];
  }
  function formatRun(rpr,style) {
    if (style.font || style.latin_font) {
      const fonts=ensure(rpr,'rFonts');
      if (style.font) {
        remove(fonts,['eastAsiaTheme']);
        set(fonts,{eastAsia:style.font});
      }
      if (style.latin_font) {
        remove(fonts,['asciiTheme','hAnsiTheme','cstheme','csTheme']);
        set(fonts,{ascii:style.latin_font,hAnsi:style.latin_font,cs:style.latin_font});
      }
    }
    if (style.size) for (const tag of ['sz','szCs']) set(ensure(rpr,tag),{val:Math.round(style.size*2)});
    if ('bold' in style) for (const tag of ['b','bCs']) set(ensure(rpr,tag),{val:style.bold?'1':'0'});
  }
  function formatParagraph(p,style,full,heading) {
    const ppr=ensure(p,'pPr');
    if (style.align) set(ensure(ppr,'jc'),{val:style.align});
    if (full && heading) set(ensure(ppr,'keepNext'),{val:'1'});
    if (style.line) {
      set(ensure(ppr,'snapToGrid'),{val:'0'});
      set(ensure(ppr,'spacing'),{line:Math.round(style.line.value*(style.line.mode==='multiple'?240:20)),lineRule:style.line.mode==='multiple'?'auto':style.line.mode});
    }
    for (const side of ['before','after']) {
      const space=style['space_'+side];
      if (space===undefined) continue;
      const spacing=ensure(ppr,'spacing');
      if (full) set(ensure(ppr,'contextualSpacing'),{val:'0'});
      remove(spacing,[side+'Lines',side+'Autospacing']);
      set(spacing,{[side]:Math.round(space*20)});
    }
    if ('hanging' in style || 'first_line' in style) {
      const ind=ensure(ppr,'ind');
      remove(ind,['firstLine','hanging','firstLineChars','hangingChars']);
      // Character units respect the original size when no point size was requested.
      if ('hanging' in style) {
        const chars=Math.round(style.hanging*100);
        remove(ind,['left','leftChars','start','startChars']);
        set(ind,{leftChars:chars,hangingChars:chars});
        if (style.size) {
          const width=Math.round(style.hanging*style.size*20);
          set(ind,{left:width,hanging:width});
        }
      } else {
        set(ind,{firstLineChars:Math.round(style.first_line*100)});
        if (style.size) set(ind,{firstLine:Math.round(style.first_line*style.size*20)});
      }
    }
    if (style.font || style.latin_font || style.size || 'bold' in style) {
      formatRun(ensure(ppr,'rPr'),style);
      for(const run of all(p,'r'))if(ancestor(run,'p')===p)formatRun(ensure(run,'rPr'),style);
    }
  }
  /* 封面保守识别：仅当前 30 段反复出现学校/学院/学号等关键词，且能找到摘要或章节起点时才启用。 */
  function coverBoundary(plain) {
    const head=plain.slice(0,30),hits=head.filter(t=>t&&/大学|学院|学号|指导教师|专业|姓名|答辩|毕业论文|毕业设计/.test(t)).length;
    if(hits<3)return 0;
    const end=plain.findIndex((t,i)=>i<40&&/^(摘\s*要|Abstract|中文摘要|英文摘要|目\s*录|第[一二三四五六七八九十0-9]+章|\d+(?:\.\d+)*\s+\S)/i.test(t));
    // 只有明确找到摘要/目录/章节起点时才启用封面保护，避免误伤正文开头。
    return end>0?end:0;
  }
  const memoryError = error => error && (error instanceof RangeError || /memory|allocation|out of memory|内存/i.test(String(error.message||error)));
  async function readDocument(file,onProgress=()=>{}) {
    if(!/\.docx$/i.test(file.name))throw new Error('本机处理支持 .docx。请先在 Word / WPS 中将旧版 .doc 另存为 .docx，再上传。');
    if(!file.size||file.size>40*1024*1024)throw new Error('请选择非空且不超过 40 MB 的 .docx 文件。');
    onProgress('正在本机读取文档…',3);
    let bytes;try{bytes=await file.arrayBuffer();}catch(error){
      if(memoryError(error))throw new Error('浏览器内存不足，无法读取该文件。请关闭其他标签页、拆分文档或更换浏览器后重试。');
      throw new Error('读取文件失败，请确认文件未损坏并重新选择。');
    }
    checkZip(bytes);onProgress('正在检查文档结构…',8);
    let zip;try{zip=await JSZip.loadAsync(bytes);}catch(_){throw new Error('文档压缩包损坏，或使用了不支持的加密方式。');}
    const contentTypes=xml(await zip.file('[Content_Types].xml').async('string'));
    if(Array.from(contentTypes.getElementsByTagNameNS('*','Override')).some(n=>/macroEnabled/i.test(n.getAttribute('ContentType')||'')))throw new Error('请先将含宏文件另存为普通 .docx。');
    onProgress('正在解析 Word 正文…',14);
    const doc=xml(await zip.file('word/document.xml').async('string')),root=doc.documentElement;
    if(root.namespaceURI!==W||root.localName!=='document')throw new Error('暂不支持 Strict OOXML，请在 Word 中另存为普通 .docx。');
    const body=direct(root,'body');if(!body)throw new Error('文档缺少正文。');
    return {zip,doc,root,body};
  }

  // Read explicit Word properties only. Missing values stay unselected instead
  // of being filled in from LunwenFix's own defaults.
  function readProperties(ppr,rpr) {
    const style={};
    const number=(node,key)=>{
      const value=attr(node,key);
      return value!=null && /^\d+$/.test(value) ? Number(value) : NaN;
    };
    const fonts=direct(rpr,'rFonts');
    const font=attr(fonts,'eastAsia'), latin=attr(fonts,'ascii')||attr(fonts,'hAnsi');
    const usable=value=>value?.trim() && value.length<=64 && !/[<>\x00-\x1f]/.test(value);
    if(usable(font)) style.font=font.trim();
    if(usable(latin)) style.latin_font=latin.trim();
    const size=number(direct(rpr,'sz'),'val')/2;
    if(size>=5 && size<=72) style.size=size;
    const bold=direct(rpr,'b');
    if(bold) style.bold=!/^(?:0|off|false)$/i.test(attr(bold,'val'));
    const align=attr(direct(ppr,'jc'),'val');
    if(['left','right','center','both'].includes(align)) style.align=align;
    const spacing=direct(ppr,'spacing');
    const line=number(spacing,'line'), mode=attr(spacing,'lineRule')||'auto';
    if(mode==='auto' && line>=120 && line<=1200) style.line={mode:'multiple',value:Math.round(line/240*1000)/1000};
    if(['exact','atLeast'].includes(mode) && line>=100 && line<=2000) style.line={mode,value:line/20};
    for(const side of ['before','after']) {
      const gap=number(spacing,side)/20;
      if(gap>=0 && gap<=100 && !attr(spacing,side+'Lines') && !/^(1|true|on)$/.test(attr(spacing,side+'Autospacing'))) style['space_'+side]=gap;
    }
    const ind=direct(ppr,'ind'), chars=number(ind,'firstLineChars')/100;
    if(chars>=0 && chars<=10) style.first_line=chars;
    else if(number(ind,'firstLine')===0) style.first_line=0;
    return style;
  }
  async function extractTemplate(file) {
    const {zip,body}=await readDocument(file);
    const engine=window.LunwenRules, rules=engine.defaults();
    const source=zip.file('word/styles.xml');
    const styles=stylesIndex(source && await source.async('string'));
    const named={},cache=new Map();
    let normal;
    for(const [id,entry] of styles) {
      if(attr(entry.node,'type')!=='paragraph')continue;
      const name=entry.name||id;
      if(attr(entry.node,'default')==='1' || /^(Normal|正文)$/i.test(name)) normal=id;
      const heading=name.match(/^(?:heading|标题)\s*([123])$/i);
      if(heading) named['heading'+heading[1]]=id;
      if(/^(Body Text|正文文本)$/i.test(name)) named.body=id;
    }
    named.body ||= normal;
    function inherited(id) {
      if(cache.has(id))return cache.get(id);
      const visited=new Set(), chain=[];
      for(let sid=id;styles.has(sid)&&!visited.has(sid)&&visited.size<32;sid=styles.get(sid).base) {
        visited.add(sid);
        const node=styles.get(sid).node;
        chain.unshift(readProperties(direct(node,'pPr'),direct(node,'rPr')));
      }
      const result=Object.assign({},...chain);
      cache.set(id,result);
      return result;
    }
    const samples={body:[],heading1:[],heading2:[],heading3:[]};
    const paragraphs=all(body,'p');
    const plain=paragraphs.map(p=>all(p,'t').filter(t=>ancestor(t,'p')===p).map(t=>t.textContent).join('').trim());
    let region='body', fieldDepth=0;
    for(let i=coverBoundary(plain);i<paragraphs.length;i++) {
      if(i && i%200===0)await new Promise(resolve=>setTimeout(resolve,0));
      const p=paragraphs[i], text=plain[i];
      const fields=all(p,'fldChar'), inField=fieldDepth>0 || fields.length;
      for(const f of fields)fieldDepth=Math.max(0,fieldDepth+(attr(f,'fldCharType')==='begin'?1:attr(f,'fldCharType')==='end'?-1:0));
      if(!text || inField || ancestor(p,'tc') || ancestor(p,'txbxContent') ||
         ['fldSimple','drawing','pict','object','ins','del'].some(k=>all(p,k).length) || all(p,'oMath',M).length)continue;
      const info=styleInfo(p,styles);
      let kind;
      [kind,region]=classify(text,info,region);
      if(!Object.hasOwn(samples,kind) || (kind==='body' && info.numbered))continue;
      const ppr=direct(p,'pPr'), sid=attr(direct(ppr,'pStyle'),'val')||normal;
      // Prefer the longest text run so an opening bullet or initial does not set the font.
      let longest=0,rpr;
      for(const run of all(p,'r')) {
        const len=direct(run,'t')?.textContent.trim().length||0;
        if(len>longest) {longest=len;rpr=direct(run,'rPr');}
      }
      const directStyle=readProperties(ppr,rpr);
      const style={...inherited(sid),...directStyle};
      const indent=direct(ppr,'ind');
      if(indent && (attr(indent,'hanging')!=null || attr(indent,'hangingChars')!=null))delete style.first_line;
      else if(indent && attr(indent,'firstLine')!=null && !('first_line' in directStyle)) {
        const chars=Number(attr(indent,'firstLine'))/(20*style.size);
        if(chars>=0 && chars<=10) style.first_line=Math.round(chars*100)/100;
        else delete style.first_line;
      }
      samples[kind].push(style);
    }
    // A property is included only when a strict majority of the sampled
    // paragraphs agree. Never combine different page margins across sections.
    for(const [scope,group] of Object.entries(samples)) {
      if(!group.length && named[scope])group.push(inherited(named[scope]));
      const patch={};
      for(const key of Object.keys(rules.sections[scope])) {
        const counts=new Map();
        for(const sample of group) {
          if(!(key in sample))continue;
          const value=JSON.stringify(sample[key]), count=(counts.get(value)||0)+1;
          if(count>group.length/2) {patch[key]=sample[key];break;}
          counts.set(value,count);
        }
      }
      if(Object.keys(patch).length) {
        Object.assign(rules.sections[scope],patch);
        engine.selectFields(rules,scope,patch);
      }
    }
    const sections=all(body,'sectPr').filter(s=>!ancestor(s,'sectPrChange')&&!ancestor(s,'pPrChange'));
    const page={};
    for(const side of sides) {
      const values=sections.map(s=>Number(attr(direct(s,'pgMar'),side)??NaN));
      const min=['header','footer','gutter'].includes(side)?0:0.5;
      const cm=Math.round(values[0]*2.54/1440*100)/100;
      if(cm>=min && cm<=6 && values.every(v=>v===values[0]))page[side+'_cm']=cm;
    }
    if(sections.length && sections.every(s=>{
      const size=direct(s,'pgSz'), w=Number(attr(size,'w')),h=Number(attr(size,'h'));
      return Math.abs(Math.min(w,h)-11906)<=5 && Math.abs(Math.max(w,h)-16838)<=5;
    }))page.paper='A4';
    if(Object.keys(page).length) {Object.assign(rules.page,page);engine.selectFields(rules,'page',page);}
    if(!engine.summary(rules).some(row=>row.active))throw new Error('未找到明确的正文、标题或页面设置，请直接粘贴学校的格式要求。');
    return engine.validate(rules);
  }
  // School specifications describe rules in text, unlike a specimen's own styles.
  async function readGuidelines(file) {
    let raw='';
    if(/\.txt$/i.test(file.name)) {
      if(file.size>128*1024)throw new Error('文本过长，请只粘贴相关规范，最多 6000 字。');
      try {raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
      catch {throw new Error('请将规范另存为 UTF-8 文本后再试。');}
    } else if(/\.docx$/i.test(file.name)) {
      const {body}=await readDocument(file);
      const lines=[];
      let lastRow,fieldDepth=0;
      for(const p of all(body,'p')) {
        const fields=all(p,'fldChar'),skip=fieldDepth || fields.length;
        for(const f of fields)fieldDepth=Math.max(0,fieldDepth+(attr(f,'fldCharType')==='begin'?1:attr(f,'fldCharType')==='end'?-1:0));
        if(skip || ancestor(p,'del') || ancestor(p,'txbxContent') || all(p,'fldSimple').length ||
           /^TOC/i.test(attr(direct(direct(p,'pPr'),'pStyle'),'val')||''))continue;
        const line=all(p,'t').filter(t=>ancestor(t,'p')===p && !ancestor(t,'del')).map(t=>t.textContent).join('').trim();
        if(!line)continue;
        const row=ancestor(p,'tr');
        if(row && row===lastRow)lines[lines.length-1]+=' '+line;
        else lines.push(line);
        lastRow=row;
      }
      raw=lines.join('\n');
    } else throw new Error('请选择 .docx 规范文件或 UTF-8 .txt 文本。');
    raw=raw.replace(/\r\n?/g,'\n').trim();
    if(!raw || /[\u0000-\u0008]/.test(raw))throw new Error('未读到可用的规范文字，请复制文字后粘贴。');
    if(raw.length>6000)throw new Error('规范超过 6000 字，请只粘贴与排版要求有关的段落。');
    return raw;
  }

  // Keep captions with their objects using paragraph properties. Separate, explicit
  // layout choices for simple images and tables are handled by layout.js.
  const WP='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
  function linkedLayout(p,i,plain,field,pageBreak) {
    if(field || pageBreak || ancestor(p,'tc') || ancestor(p,'txbxContent') || direct(direct(p,'pPr'),'sectPr') ||
      ['ins','del','object','pict'].some(k=>all(p,k).length) || all(p,'oMath',M).length)return null;
    const next=p.nextElementSibling;
    if(next?.namespaceURI!==W)return null;
    if(!plain[i] && next.localName==='p' && /^(图|Fig(?:ure)?\.?)\s*\d+/i.test(plain[i+1]||'') &&
       all(p,'drawing').length===1 && all(p,'inline',WP).length===1 && !all(p,'anchor',WP).length)
      return '图片与图题';
    if(next.localName==='tbl' && plain[i].length<140 && !all(p,'drawing').length &&
       /^(?:表|Table)\s*\d+/i.test(plain[i]) && !/[。！？；]$/.test(plain[i]))return '表题与表格';
    return null;
  }
  const sides=['top','bottom','left','right','header','footer','gutter'];
  // The same walk classifies and protects paragraphs for both inspection and editing.
  async function processDocument(file,inputRules,onProgress=()=>{},selection=null,inspectOnly=false,options={}) {
    const rules=window.LunwenRules.validate(inputRules);
    const {zip,doc,root,body}=await readDocument(file,onProgress);
    const before=inspectOnly?null:fingerprint(root),styles=stylesIndex(zip.file('word/styles.xml')?await zip.file('word/styles.xml').async('string'):null);
    const patches=Object.fromEntries(Object.keys(rules.sections).map(k=>[k,window.LunwenRules.effective(rules,k)]));
    const page=window.LunwenRules.effective(rules,'page');
    const formatted={},preserved={},count=(obj,key)=>obj[key]=(obj[key]||0)+1;
    const paragraphs=all(body,'p');
    const textOf=p=>all(p,'t').filter(t=>ancestor(t,'p')===p).map(t=>t.textContent).join('').trim();
    const plain=paragraphs.map(textOf),coverEnd=coverBoundary(plain);
    const sections=all(body,'sectPr').filter(s=>!ancestor(s,'sectPrChange')&&!ancestor(s,'pPrChange'));
    const audit=inspectOnly?window.LunwenAudit.create({all,direct,ancestor,attr,readProperties,M,styles,sections,paragraphs,plain,body,coverEnd,page,rules}):null;
    const selected=(prefix,patch)=>selection ? Object.fromEntries(Object.entries(patch).filter(([key])=>selection.has(prefix+':'+key))) : patch;
    const layoutContext={all,direct,ancestor,attr,set,ensure,remove,xml,W,WP,zip,sections,body,paragraphs,plain,coverEnd,page,selection,options,styles,
      blocked:new Set(),headings:new Set()};
    const skip=(i,reason)=>{count(preserved,reason);audit?.exclude(i,reason);};
    let region='body',fieldDepth=0;
    for(let i=0;i<paragraphs.length;i++) {
      if(i%80===0){
        const percent=20+Math.round(i/Math.max(1,paragraphs.length)*62);
        onProgress((inspectOnly?'正在检查第 ':'正在整理第 ')+(i+1)+' / '+paragraphs.length+' 段…',percent);
        await new Promise(r=>setTimeout(r,0)); // 让出主线程，降低浏览器卡顿
      }
      const p=paragraphs[i],text=plain[i];
      const fields=all(p,'fldChar');const isField=fieldDepth>0||fields.length||all(p,'fldSimple').length;
      for(const f of fields)fieldDepth=Math.max(0,fieldDepth+(attr(f,'fldCharType')==='begin'?1:attr(f,'fldCharType')==='end'?-1:0));
      const pageBreak=all(p,'br').some(br=>attr(br,'type')==='page');
      const objectParagraph=isField||['drawing','pict','object','ins','del'].some(k=>all(p,k).length)||all(p,'oMath',M).length||all(p,'oMathPara',M).length||ancestor(p,'txbxContent');
      if(isField || ancestor(p,'ins') || ancestor(p,'del') || ancestor(p,'txbxContent') ||
        ['ins','del','moveFrom','moveTo','object','pict','pPrChange','rPrChange'].some(k=>all(p,k).length) ||
        all(p,'oMath',M).length || all(p,'oMathPara',M).length)layoutContext.blocked.add(i);
      audit?.observe(p,i,isField,pageBreak);
      const linkId='p'+i+':keepNext';
      let linked=false;
      if(i>=coverEnd && !layoutContext.blocked.has(i) && (audit || selection?.has(linkId)) && (!text || (p.nextElementSibling?.localName==='tbl' && styleInfo(p,styles).kind!=='protected'))) {
        const link=linkedLayout(p,i,plain,isField,pageBreak);
        if(link && audit)audit.linked(p,i,linkId,link);
        if(link && selection?.has(linkId)) {
          set(ensure(ensure(p,'pPr'),'keepNext'),{val:'1'});
          linked=true;
          if(!text){count(formatted,'imageLayout');continue;}
        }
      }
      if(!text){
        if(objectParagraph) skip(i,'图片、公式或域段落');
        else count(preserved,pageBreak?'分页符':'空段');
        continue;
      }
      if(i<coverEnd){
        skip(i,'封面或前置信息');
        continue;
      }
      if(objectParagraph || layoutContext.blocked.has(i)){
        const reason=isField?'域代码或交叉引用':all(p,'drawing').length?'图文混排':all(p,'oMath',M).length?'公式段落':'修订或其他对象';
        skip(i,reason);
        continue;
      }
      const info=styleInfo(p,styles);let kind;
      if(ancestor(p,'tc'))kind='table';
      else {
        const previous=region;
        [kind,region]=classify(text,info,region);
        const override=options.kinds?.get(i);
        if(kind!=='protected' && !info.numbered && Object.hasOwn(rules.sections,override) && override!=='table') {
          kind=override;region=previous;
        }
      }
      if(kind==='protected'){
        skip(i,'目录、封面标题或其他受保护标题');
        continue;
      }
      if(kind==='body'&&info.numbered){
        skip(i,'自动编号列表');
        continue;
      }
      if(kind.startsWith('heading') && !pageBreak && !direct(direct(p,'pPr'),'sectPr'))layoutContext.headings.add(i);
      if(audit) {audit.paragraph(p,i,kind,info,patches[kind]);continue;}
      const style=selected('p'+i,patches[kind]);
      if(!Object.keys(style).length){
        if(linked)count(formatted,kind);
        else count(preserved,'保留原格式');
        continue;
      }
      formatParagraph(p,style,!selection && rules.mode==='full',kind.startsWith('heading'));count(formatted,kind);
    }
    if(audit) {
      await window.LunwenLayout.process(layoutContext,audit);
      const report=await audit.finish(zip,xml);
      onProgress('体检完成。',100);
      return report;
    }
    let pageSections=0;
    for(const [index,sect] of sections.entries()) {
      const settings=selected('s'+index,page);
      if(!Object.keys(settings).length)continue;
      pageSections++;
      for(const k of sides)if(k+'_cm' in settings)
        set(ensure(sect,'pgMar'),{[k]:Math.round(settings[k+'_cm']*1440/2.54)});
      if(settings.paper==='A4'){
        const size=ensure(sect,'pgSz'),landscape=attr(size,'orient')==='landscape';
        set(size,{w:landscape?16838:11906,h:landscape?11906:16838});
      }
    }
    onProgress('正在校验正文结构…',86);
    if(before!==fingerprint(root))throw new Error('正文结构校验未通过，已停止输出，请保留原稿。');
    const layout=selection?await window.LunwenLayout.process(layoutContext,null):[];
    const output=new XMLSerializer().serializeToString(doc);
    if((layout.length?fingerprint(root):before)!==fingerprint(xml(output).documentElement))throw new Error('文件回读校验未通过，已停止输出。');
    zip.file('word/document.xml',output,{createFolders:false});
    onProgress('正在打包排版文件…',90);
    let blob;
    try {
      blob=await zip.generateAsync({type:'blob',mimeType:MIME,compression:'DEFLATE',compressionOptions:{level:6}},meta=>{
        onProgress('正在打包排版文件…',90+Math.round((meta.percent||0)*0.1));
      });
    } catch(error) {
      if(memoryError(error))throw new Error('浏览器内存不足，打包失败。请关闭其他标签页、压缩论文图片、拆分文档或更换浏览器后重试。');
      throw new Error('生成 Word 文件失败，请重试或更换浏览器。');
    }
    onProgress('处理完成。',100);
    const notes=['正文内容结构校验通过。其他文件部件保留。',coverEnd?'已跳过识别到的封面和前置信息，请核对版式。':'未确认封面范围，请在 Word 或 WPS 中核对首页。'];
    if (formatted.reference) notes.push('参考文献仅处理段落排版，未核验著录内容。');
    return {blob,name:file.name.replace(/\.docx$/i,'')+'_格式整理.docx',original_name:file.name,created_at:Date.now(),expires_at:Date.now()+86400000,
      report:{content_unchanged:true,formatted,preserved,layout,pageSections,coverDetected:coverEnd>0,rules,notes}};
  }
  const format=(file,rules,progress,selection,options)=>processDocument(file,rules,progress,selection,false,options);
  const inspect=(file,rules,progress,options)=>processDocument(file,rules,progress,null,true,options);
  return {format,inspect,extractTemplate,readGuidelines,MIME};
})();
