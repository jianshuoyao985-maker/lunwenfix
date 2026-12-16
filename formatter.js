/* Conservative OOXML edits. Only word/document.xml is replaced in the ZIP. */
"use strict";
window.LunwenFormatter = (() => {
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const M='http://schemas.openxmlformats.org/officeDocument/2006/math';
  const MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const ORDER={
    pPr:'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'.split(' '),
    rPr:'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange'.split(' '),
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
    for(const s of all(doc,'style')) styles.set(attr(s,'styleId'),{name:attr(direct(s,'name'),'val')||'',base:attr(direct(s,'basedOn'),'val'),outline:attr(direct(direct(s,'pPr'),'outlineLvl'),'val'),numbered:!!direct(direct(s,'pPr'),'numPr')});
    return styles;
  }
  function styleInfo(p,styles) {
    const ppr=direct(p,'pPr'),outline=attr(direct(ppr,'outlineLvl'),'val');
    let kind=['0','1','2'].includes(outline)?'heading'+(Number(outline)+1):null;
    let sid=attr(direct(ppr,'pStyle'),'val'),numbered=!!direct(ppr,'numPr');const visited=new Set();
    while(sid&&!visited.has(sid)) {
      visited.add(sid);const info=styles.get(sid)||{},name=info.name||sid;numbered ||= !!info.numbered;
      if(/^TOC|目录|table of contents|^(Title|Subtitle|标题|副标题)$/i.test(name))return {kind:'protected',numbered};
      const m=name.match(/(?:heading|标题)\s*([123])/i);
      if(!kind && m)kind='heading'+m[1];
      if(!kind && ['0','1','2'].includes(info.outline))kind='heading'+(Number(info.outline)+1);
      sid=info.base;
    }
    return {kind,numbered};
  }
  function classify(text,info,region) {
    if(info.kind==='protected')return ['protected',region];
    // 静态目录条目（点线/省略号 + 页码）不参与重排，避免破坏目录。
    if(/^.{0,70}(?:\.{3,}|…{2,})\s*\d{1,4}\s*$/.test(text))return ['protected',region];
    const compact=text.replace(/\s+/g,'');
    if(/^(摘要|Abstract|中文摘要|英文摘要)$/i.test(compact))return ['heading1','abstract'];
    if(/^(参考文献|References)$/i.test(compact))return ['heading1','reference'];
    if(/^(致谢|附录[A-Z一二三四五0-9]*|目录)$/i.test(compact))return [compact==='目录'?'protected':'heading1','body'];
    if(/^(关键词|关键字|Key\s*words)\s*[:：]/i.test(text))return ['keyword','body'];
    if(info.kind)return [info.kind,'body'];
    const caption=captionInfo(text);
    if(caption)return [caption.scope,region];
    if(text.length<=70&&!/[。！？；]/.test(text)) {
      if(/^第[一二三四五六七八九十百0-9]+[章节]\s*\S/.test(text)||/^[一二三四五六七八九十]+[、．.]\s*\S/.test(text))return ['heading1','body'];
      const m=text.match(/^(\d{1,2}(?:[.．]\d{1,2}){0,2})(?:[、.]?\s+)(\S.+)$/);
      if(m&&!/^[%％\d]/.test(m[2]))return ['heading'+(m[1].split(/[.．]/).length),'body'];
    }
    return [region==='reference'?'reference':region==='abstract'?'abstract':'body',region];
  }
  function captionInfo(text) {
    const plain=text.normalize('NFKC');
    const m=plain.match(/^\s*(图|表|Fig(?:ure)?\.?|Table)\s*([A-Z]?\d+(?:\s*[-.．–]\s*\d+)*)(?:\s|[:：.、．]|(?=\p{Script=Han})|$)/iu);
    const tail=m&&plain.slice(m[0].length).trim();
    // Don't treat “图1显示……” or “Table 2 shows …” as captions.
    if(!m||plain.length>140||/^(?:所示|显示|表明|由此|展示了|中(?:的|有)|显示了|可见|可知|列出了|说明了|反映了|可看到|为例|是[^属]|shows?\b|illustrates?\b|presents?\b)/i.test(tail)) return null;
    return {scope:/^(图|fig)/i.test(m[1])?'figure_caption':'table_caption',id:m[2].replace(/\s+/g,'').replace(/[.．–]/g,'-').toUpperCase()};
  }
  function setChanged(node, values) {
    const diff=Object.fromEntries(Object.entries(values).filter(([k,v])=>attr(node,k)!==String(v)));
    if(!Object.keys(diff).length) return false;
    set(node,diff);return true;
  }
  function removeChanged(node, names) {
    const present=names.filter(k=>node.hasAttributeNS(W,k));
    if(!present.length) return false;
    remove(node,present);return true;
  }
  function formatRun(rpr,style,fields,changed) {
    if(fields.has('font')||fields.has('latin_font')) {
      const fonts=ensure(rpr,'rFonts');
      if(fields.has('font')) {
        const removed=removeChanged(fonts,['eastAsiaTheme']);
        if(setChanged(fonts,{eastAsia:style.font})||removed) changed.add('font');
      }
      if(fields.has('latin_font')) {
        const removed=removeChanged(fonts,['asciiTheme','hAnsiTheme','cstheme','csTheme']);
        if(setChanged(fonts,{ascii:style.latin_font,hAnsi:style.latin_font,cs:style.latin_font})||removed) changed.add('latin_font');
      }
    }
    if(fields.has('size')) {
      for(const tag of ['sz','szCs']) if(setChanged(ensure(rpr,tag),{val:Math.round(style.size*2)})) changed.add('size');
    }
    if(fields.has('bold')&&style.bold!==null) {
      for(const tag of ['b','bCs']) if(setChanged(ensure(rpr,tag),{val:style.bold?'1':'0'})) changed.add('bold');
    }
  }
  function formatParagraph(p,style) {
    const fields=new Set(style.fields),changed=new Set();
    if(fields.has('bold')&&style.bold===null) fields.delete('bold');
    if(!fields.size) return changed;
    const ppr=ensure(p,'pPr');
    if(fields.has('align')&&setChanged(ensure(ppr,'jc'),{val:style.align})) changed.add('align');
    if(fields.has('line')||fields.has('space_before')||fields.has('space_after')) {
      const spacing=ensure(ppr,'spacing');
      if(fields.has('line')) {
        const snap=setChanged(ensure(ppr,'snapToGrid'),{val:'0'});
        if(setChanged(spacing,{line:Math.round(style.line.value*(style.line.mode==='multiple'?240:20)),lineRule:style.line.mode==='multiple'?'auto':style.line.mode})||snap) changed.add('line');
      }
      const contextual=(fields.has('space_before')||fields.has('space_after'))&&setChanged(ensure(ppr,'contextualSpacing'),{val:'0'});
      for(const side of ['before','after']) if(fields.has('space_'+side)) {
        const removed=removeChanged(spacing,[side+'Lines',side+'Autospacing']);
        if(setChanged(spacing,{[side]:Math.round(style['space_'+side]*20)})||removed||contextual) changed.add('space_'+side);
      }
    }
    if(fields.has('first_line')||fields.has('hanging')) {
      const ind=ensure(ppr,'ind'),plainRun=all(p,'r').find(run=>ancestor(run,'p')===p);
      const sourceSize=Number(attr(direct(direct(ppr,'rPr'),'sz'),'val')||attr(direct(direct(plainRun,'rPr'),'sz'),'val'));
      const size=fields.has('size')?style.size:sourceSize>0?sourceSize/2:12;
      if(fields.has('hanging')) {
        const width=Math.round(2*size*20);
        const removed=removeChanged(ind,['firstLine','firstLineChars','start','startChars']);
        if(setChanged(ind,{left:width,leftChars:200,hanging:width,hangingChars:200})||removed) changed.add('hanging');
      } else {
        const removed=removeChanged(ind,['hanging','hangingChars']);
        if(setChanged(ind,{firstLine:Math.round(style.first_line*size*20),firstLineChars:Math.round(style.first_line*100)})||removed) changed.add('first_line');
      }
    }
    if(['font','latin_font','size','bold'].some(k=>fields.has(k))) {
      formatRun(ensure(ppr,'rPr'),style,fields,changed);
      for(const run of all(p,'r')) if(ancestor(run,'p')===p) formatRun(ensure(run,'rPr'),style,fields,changed);
    }
    return changed;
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
  async function openDocument(file,onProgress) {
    if(!/\.docx$/i.test(file.name))throw new Error('本机处理支持 .docx。请先在 Word / WPS 中将旧版 .doc 另存为 .docx。');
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
    const styles=stylesIndex(zip.file('word/styles.xml')?await zip.file('word/styles.xml').async('string'):null);
    return {zip,doc,root,body,styles,bytes};
  }

  async function walkDocument({body,styles},onProgress,verb,visit) {
    const paragraphs=all(body,'p'), plain=paragraphs.map(p=>all(p,'t').filter(t=>ancestor(t,'p')===p).map(t=>t.textContent).join('').trim());
    const coverEnd=coverBoundary(plain);
    let region='body',fieldDepth=0;
    for(let i=0;i<paragraphs.length;i++){
      if(i%25===0){
        onProgress('正在'+verb+'第 '+(i+1)+' / '+paragraphs.length+' 段…',20+Math.round(i/Math.max(1,paragraphs.length)*62));
        await new Promise(r=>setTimeout(r,0));
      }
      const p=paragraphs[i],text=plain[i], tc=!!ancestor(p,'tc');
      const descendants=k=>all(p,k).filter(n=>ancestor(n,'p')===p);
      const fields=descendants('fldChar'),isField=fieldDepth>0||!!fields.length||!!descendants('fldSimple').length;
      for(const f of fields) fieldDepth=Math.max(0,fieldDepth+(attr(f,'fldCharType')==='begin'?1:attr(f,'fldCharType')==='end'?-1:0));
      const notes=all(p,'ins').length||all(p,'del').length||all(p,'moveFrom').length||all(p,'moveTo').length||
        all(p,'pPrChange').length||all(p,'rPrChange').length||all(p,'commentRangeStart').length||all(p,'commentReference').length||
        !!ancestor(p,'ins')||!!ancestor(p,'del')||!!ancestor(p,'moveFrom')||!!ancestor(p,'moveTo');
      const objectParagraph=isField||['drawing','pict','object'].some(k=>all(p,k).length)||all(p,'oMath',M).length||all(p,'oMathPara',M).length||!!ancestor(p,'txbxContent');
      const info=styleInfo(p,styles);
      let kind=tc?'table':null;
      if(text && !kind && i>=coverEnd && !objectParagraph && !notes) [kind,region]=classify(text,info,region);
      const pageBreak=all(p,'br').some(br=>attr(br,'type')==='page');
      const preserve=i<coverEnd?'封面或前置信息':notes?'批注或修订段落':objectParagraph?'域、公式或图形段落':
        !text?(pageBreak?'分页段落':'空段落'):kind==='protected'?'目录或封面标题':kind==='body'&&info.numbered?'自动编号列表':null;
      visit({p,text,kind,region,index:i+1,preserve,notes:Boolean(notes),isField,tc});
    }
    return paragraphs.length;
  }

  async function format(file,inputRules,onProgress=()=>{}) {
    const rules=window.LunwenRules.validate(inputRules);
    const document=await openDocument(file,onProgress),{doc,zip,root,bytes}=document;
    const before=fingerprint(root),formatted={},preserved={},changes={paragraphs:{},page:{}};
    const count=(obj,key)=>obj[key]=(obj[key]||0)+1;
    await walkDocument(document,onProgress,'整理',({p,text,kind,preserve})=>{
      if(preserve){count(preserved,preserve);return;}
      const style=rules.sections[kind];
      if(!style?.enabled){count(preserved,'未指定修改的段落');return;}
      const updated=formatParagraph(p,style);
      if(!updated.size){count(preserved,'已是目标属性的段落');return;}
      count(formatted,kind);
      const scope=changes.paragraphs[kind]??={};
      for(const field of updated) count(scope,field);
    });
    const sections=all(root,'sectPr').filter(n=>n.parentElement===document.body || n.parentElement?.localName==='pPr');
    for(const sect of sections) {
      if(['top','bottom','left','right'].some(k=>rules.page[k+'_cm']!==null)) {
        const margins=ensure(sect,'pgMar');
        for(const k of ['top','bottom','left','right']) if(rules.page[k+'_cm']!==null &&
          setChanged(margins,{[k]:Math.round(rules.page[k+'_cm']*1440/2.54)})) count(changes.page,k+'_cm');
      }
      if(rules.page.paper==='A4'){
        const size=ensure(sect,'pgSz'),landscape=attr(size,'orient')==='landscape';
        if(setChanged(size,{w:landscape?16838:11906,h:landscape?11906:16838})) count(changes.page,'paper');
      }
    }
    onProgress('正在校验正文结构…',86);
    let blob=new Blob([bytes],{type:MIME});
    if(Object.keys(formatted).length||Object.keys(changes.page).length) {
      const output=new XMLSerializer().serializeToString(doc);
      if(before!==fingerprint(xml(output).documentElement))throw new Error('正文结构校验未通过，已停止输出，请保留原稿。');
      zip.file('word/document.xml',output,{createFolders:false});
      onProgress('正在打包排版文件…',90);
      try {
        blob=await zip.generateAsync({type:'blob',mimeType:MIME,compression:'DEFLATE',compressionOptions:{level:6}},meta=>{
          onProgress('正在打包排版文件…',90+Math.round((meta.percent||0)*0.1));
        });
      } catch(error) {
        if(memoryError(error))throw new Error('浏览器内存不足，打包失败。请关闭其他标签页、拆分文档或更换 Chrome / Edge 后重试。');
        throw new Error('生成 Word 文件失败，请重试或更换浏览器。');
      }
    }
    onProgress('处理完成。',100);
    const notes=['正文文本与结构校验通过；除 document.xml 外其他文件部件保留。','封面、目录、分节、复杂域和表格，请在 Word / WPS 中最后复核。'];
    if(changes.paragraphs.reference?.hanging) notes.push('本次只按指定要求设置悬挂缩进，不校验文献内容是否符合 GB/T 7714。');
    return {blob,name:file.name.replace(/\.docx$/i,'')+'_格式整理.docx',original_name:file.name,created_at:Date.now(),expires_at:Date.now()+86400000,report:{content_unchanged:true,formatted,preserved,changes,rules,notes}};
  }

  const auditLocation=({index,text})=>({index,snippet:text.replace(/\s+/g,' ').slice(0,66)});
  function citationNumbers(text) {
    const numbers=new Set();
    for(const {1:group} of text.normalize('NFKC').matchAll(/\[(\d{1,4}(?:\s*(?:[,，、;；\-–—~～]\s*)\d{1,4})*)\]/g)) {
      for(const entry of group.split(/[,，、;；]/)) {
        const [first,last]=entry.trim().split(/\s*[-–—~～]\s*/).map(Number);
        if(last==null) numbers.add(first);
        else if(last>=first&&last-first<=50) for(let n=first;n<=last;n++) numbers.add(n);
      }
    }
    return [...numbers].filter(n=>n>0);
  }
  async function inspect(file,onProgress=()=>{}) {
    const document=await openDocument(file,onProgress);
    let issueTotal=0;
    const issues=[], numberRefs=new Map(), citations=new Map(), captions=new Map(), flagged=[];
    const totals={count:0,references:0,fields:0,citations:0,captions:0,annotations:0};
    const add=(level,title,detail,locations=[])=>{issueTotal++;issues.push({level,title,detail,locations:locations.slice(0,5).map(auditLocation)});};
    let skipped=0;
    const touched=(map,key,item)=>{
      const bucket=map.get(key)||{count:0,items:[]};bucket.count++;
      if(bucket.items.length<5) bucket.items.push(item);
      map.set(key,bucket);
    };
    totals.count=await walkDocument(document,onProgress,'检查',item=>{
      const {text,kind,preserve,notes,isField}=item;
      if(!text&&!notes) return;
      if(notes) {
        totals.annotations++;
        if(flagged.length<5) flagged.push(item);
      }
      if(isField) totals.fields++;
      if(preserve && !['自动编号列表'].includes(preserve)) {skipped++;return;}
      if(/此处(?:插入|添加|补充)(?:图片|图表|表格|正文|资料)|(?:\bTODO\b|【待补充】|【占位】|待补充[:：])/i.test(text)) {
        if(issues.length>=70) issueTotal++;
        else add('review','可能还留有占位文字','请判断这段是否需要在交稿前删除或补齐。',[item]);
      }
      if(kind==='reference') {
        const label=text.normalize('NFKC').match(/^\s*\[(\d{1,4})\]/);
        if(label) {totals.references++;touched(numberRefs,Number(label[1]),item);}
        return;
      }
      if(kind==='figure_caption'||kind==='table_caption') {
        const label=captionInfo(text);
        if(label) {totals.captions++;touched(captions,label.scope+':'+label.id,item);}
      }
      if(['body','abstract','table','figure_caption','table_caption'].includes(kind)) for(const n of citationNumbers(text)) {
        totals.citations++;touched(citations,n,item);
      }
    });
    if(totals.annotations||document.zip.file('word/comments.xml')) {
      add('review','文档中可能还有批注或修订',totals.annotations?('在正文识别到 '+totals.annotations+' 个相关段落；如果学校要求净稿，请在 Word / WPS 检查。'):'发现批注部件；请在 Word / WPS 确认是否仍有可见批注。',flagged);
    }
    if(numberRefs.size) {
      for(const [n,hit] of citations) if(!numberRefs.has(n)) add('attention','引用 ['+n+'] 未找到同号文献','仅核对可识别的普通文本编号；脚注、自动域和其他引用格式需另查。',hit.items);
      for(const [n,hit] of numberRefs) if(hit.count>1) add('attention','参考文献 ['+n+'] 编号重复','文末有 '+hit.count+' 条条目使用同一编号，请在 Word 中核对。',hit.items);
    }
    for(const [key,hit] of captions) if(hit.count>1) {
      const [scope,id]=key.split(':');
      add('review',(scope==='figure_caption'?'图 ':'表 ')+id+' 编号疑似重复','识别到 '+hit.count+' 个同号题注。附录、自动题注和正文说明仍需人工确认。',hit.items);
    }
    const coverage=[];
    if(!numberRefs.size) coverage.push('未识别到带 [数字] 标签的文末条目，本次不判定引文是否缺失。');
    else if(!citations.size) coverage.push('正文未识别到普通文本的 [数字] 引文，无法核对引用是否齐全。');
    if(!captions.size) coverage.push('未识别到普通文本图题或表题，本次不判断题注编号。');
    if(totals.fields) coverage.push('有 '+totals.fields+' 个段落含 Word 域，自动目录、公式、域内引文及题注仍须在 Word / WPS 核对。');
    if(skipped) coverage.push('有 '+skipped+' 个段落因封面、域、图形、批注等原因未做正文规则核对。');
    coverage.push('尚不核验学校格式、作者年份制引文、三线表或最终分页；无提示不代表符合提交要求。');
    const display=issues.sort((a,b)=>Number(b.level==='attention')-Number(a.level==='attention')).slice(0,70);
    const report={original_name:file.name,totals,issues:display,truncated:issueTotal>display.length,coverage};
    onProgress('只读检查完成。',100);
    return report;
  }
  return {format,inspect,MIME};
})();
