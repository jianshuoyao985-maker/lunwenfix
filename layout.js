"use strict";
// Every geometric change needs its own choice. Doing a general format pass never enables these.
window.LunwenLayout=(()=>{
  const A='http://schemas.openxmlformats.org/drawingml/2006/main';
  const P='http://schemas.openxmlformats.org/drawingml/2006/picture';
  const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const MC='http://schemas.openxmlformats.org/markup-compatibility/2006';
  const formats={decimal:'阿拉伯数字',upperRoman:'大写罗马数字',lowerRoman:'小写罗马数字'};
  const cm=twips=>Number((twips*2.54/1440).toFixed(2))+' cm';
  const on=v=>v!=null && !/^(0|false|off)$/i.test(v);
  const children=(node,key,ns)=>Array.from(node?.children||[]).filter(c=>c.namespaceURI===ns&&c.localName===key);
  const child=(node,key,ns)=>children(node,key,ns)[0];
  const positive=v=>Number.isFinite(+v) && +v>0;
  const fmtName=key=>formats[key]||'其他编号';
  // Only expose numbering where a real, related PAGE field is present. A footer part
  // elsewhere in the ZIP does not establish that it is used by this section.
  async function pageFields({zip,xml,all,sections,attr,W}) {
    const rels=zip.file('word/_rels/document.xml.rels');
    const result=new Set();
    if(!rels || !sections.length)return result;
    const parts=new Map(),valid=new Set();
    for(const r of xml(await rels.async('string')).documentElement.children){
      if(!/\/(?:header|footer)$/.test(r.getAttribute('Type')) || r.getAttribute('TargetMode')==='External')continue;
      const name=(r.getAttribute('Target')||'').replace(/^\/?word\//,'');
      if(!/^(?:header|footer)[^/]*\.xml$/i.test(name))continue;
      const file=zip.file('word/'+name);
      if(!file)continue;
      if(!parts.has(name)){
        const doc=xml(await file.async('string'));
        const codes=[all(doc,'instrText').map(n=>n.textContent).join(''),...all(doc,'fldSimple').map(n=>attr(n,'instr'))];
        parts.set(name,codes.some(s=>/(?:^|\s)PAGE(?:\s|\\|$)/i.test(s||'')));
      }
      if(parts.get(name))valid.add(r.getAttribute('Id'));
    }
    let active=new Map();
    for(const [i,sect] of sections.entries()) {
      for(const tag of ['headerReference','footerReference']) {
        for(const ref of children(sect,tag,W))active.set(tag+':'+(attr(ref,'type')||'default'),valid.has(ref.getAttributeNS(R,'id')));
      }
      if([...active.values()].some(Boolean))result.add(i);
    }
    return result;
  }
  async function process(ctx,audit) {
    const {all,direct,ancestor,attr,set,ensure,remove,W,WP,body,sections,paragraphs,coverEnd,blocked,headings,selection,options,page}=ctx;
    const applied=[],indexOf=new Map(paragraphs.map((p,i)=>[p,i]));
    if(!audit && ![...selection].some(id=>/^(?:img|tbl)\d+:|:num(?:Fmt|Start)$|:headingKeep$/.test(id)))return applied;
    // Independent content guard for the opt-in layout edits, including instructions,
    // image relationships, text order, table structure, bookmarks and stored field results.
    const signature=()=>JSON.stringify(Array.from(body.getElementsByTagName('*')).flatMap(n=>{
      if(n.namespaceURI===W && /^(p|r|tc|tr|tbl|br|tab|fldChar|fldSimple|bookmarkStart|bookmarkEnd|hyperlink|instrText|drawing|t|delText|object|footnoteReference|endnoteReference)$/.test(n.localName))
        return [[n.localName,n.children.length?null:n.textContent,Array.from(n.attributes).map(a=>a.value)]];
      if(n.namespaceURI===A && n.localName==='blip')return [[n.getAttributeNS(R,'embed'),n.getAttributeNS(R,'link')]];
      if(n.localName==='t')return [[n.namespaceURI,n.textContent]];
      return [];
    }));
    const before=audit?null:signature();
    const flag=(node,name)=>!!direct(node,name) && on(attr(direct(node,name),'val')??'1');
    function offer(row,done,change) {
      if(audit){audit.optional(row,done);return;}
      if(!selection.has(row.id) || done)return;
      change();
      applied.push({id:row.id,where:row.where,title:row.title,target:row.target});
    }
    const sectionByP=[];
    let s=0;
    paragraphs.forEach((p,i)=>{
      sectionByP[i]=s;
      if(sections[s] && direct(direct(p,'pPr'),'sectPr')===sections[s])s++;
    });
    function available(i,p) {
      const sect=sections[sectionByP[i]];
      if(!sect || Number(attr(direct(sect,'cols'),'num'))>1 || all(sect,'col').length>1)return 0;
      const margin=direct(sect,'pgMar'),size=direct(sect,'pgSz');
      const side=(k,projected)=>projected && page[k+'_cm']!=null ? Math.round(page[k+'_cm']*1440/2.54) : Number(attr(margin,k)??(k==='gutter'?0:NaN));
      function width(projected){
        const paperWidth=projected && page.paper==='A4' ? (attr(size,'orient')==='landscape'?16838:11906):Number(attr(size,'w'));
        return paperWidth-side('left',projected)-side('right',projected)-side('gutter',projected);
      }
      let widthNow=width(false);
      if(audit && !options.recheck && width(true)>0)widthNow=Math.min(widthNow,width(true));
      const ind=direct(direct(p,'pPr'),'ind');
      if(ind) {
        if(['leftChars','rightChars','startChars','endChars','firstLineChars'].some(k=>attr(ind,k)!=null))return 0;
        for(const key of ['left','right','start','end','firstLine'])widthNow-=Math.max(0,Number(attr(ind,key)));
      }
      return widthNow>560?Math.floor(widthNow):0;
    }
    function inheritsKeep(pr){
      if(direct(pr,'keepNext'))return flag(pr,'keepNext');
      let sid=attr(direct(pr,'pStyle'),'val');
      const seen=new Set();
      while(sid && !seen.has(sid) && ctx.styles.has(sid)){
        seen.add(sid);
        const entry=ctx.styles.get(sid),parent=direct(entry.node,'pPr');
        if(direct(parent,'keepNext'))return flag(parent,'keepNext');
        sid=entry.base;
      }
      return false;
    }
    for(const i of headings) {
      const p=paragraphs[i],pr=direct(p,'pPr'),next=p.nextElementSibling;
      if(!next || !['p','tbl'].includes(next.localName) || flag(direct(next,'pPr'),'pageBreakBefore'))continue;
      offer({id:'p'+i+':headingKeep',index:i,where:'第 '+(i+1)+' 段',group:'标题与目录',title:'标题与下段同页',
        before:'未单独启用',target:'与下段同页',hint:'减少页尾孤立标题。请在打印预览中检查最终位置。'},
        inheritsKeep(pr),()=>set(ensure(ensure(p,'pPr'),'keepNext'),{val:1}));
    }
    let pictureNumber=0;
    for(const drawing of all(body,'drawing')) {
      const n=++pictureNumber,p=ancestor(drawing,'p'),i=indexOf.get(p);
      if(i==null || i<coverEnd || blocked.has(i) || ancestor(p,'tbl') || ancestor(p,'txbxContent') ||
        all(p,'drawing').length!==1 || all(p,'AlternateContent',MC).length || all(p,'br').length)continue;
      const anchor=child(drawing,'anchor',WP),node=anchor||child(drawing,'inline',WP);
      if(!node || drawing.children.length!==1 || on(node.getAttribute('behindDoc')) || on(node.getAttribute('hidden')) || on(node.getAttribute('locked')))continue;
      const pic=all(node,'pic',P),graphic=child(node,'graphic',A),desc=child(node,'docPr',WP),extent=child(node,'extent',WP);
      if(pic.length!==1 || !graphic || !desc || !extent || on(desc.getAttribute('hidden')) || all(node,'AlternateContent',MC).length)continue;
      const blip=all(pic[0],'blip',A)[0],xfrm=all(pic[0],'xfrm',A)[0],ext=child(xfrm,'ext',A);
      if(!blip?.getAttributeNS(R,'embed') || blip.getAttributeNS(R,'link') || Number(xfrm?.getAttribute('rot')||0))continue;
      const cx=Number(extent.getAttribute('cx')),cy=Number(extent.getAttribute('cy'));
      if(!positive(cx)||!positive(cy))continue;
      const where='图 '+n+' · 第 '+(i+1)+' 段',id='img'+(n-1)+':',group='图片与题注';
      const max=available(i,p)*635;
      if(max && ext && positive(ext.getAttribute('cx')) && positive(ext.getAttribute('cy'))) {
        offer({id:id+'fit',index:i,where,group,title:'图片等比缩到版心内',before:cm(cx/635),measured:cm(cx/635),target:'适配所选版心',
          hint:'按所在节和选定边距计算，仅缩小。保留图像文件和纵横比，生成后请复核裁剪及清晰度。'},cx<=max,()=>{
            const factor=max/cx;
            for(const box of [extent,ext])for(const k of ['cx','cy'])box.setAttribute(k,String(Math.max(1,Math.round(Number(box.getAttribute(k))*factor))));
          });
      }
      if(ctx.plain[i] || all(p,'tab').length || all(p,'fldChar').length)continue;
      offer({id:id+'inline',index:i,where,group,title:'浮动图片转嵌入型',before:'浮动环绕',target:'随所在段落排列',
        hint:'原有环绕和浮动位置会移除，可能改变分页。适用于独占一段的普通插图。'},!anchor,()=>{
          const inline=node.ownerDocument.createElementNS(WP,'wp:inline');
          for(const part of [extent,child(node,'effectExtent',WP),desc,child(node,'cNvGraphicFramePr',WP),graphic])if(part)inline.append(part);
          node.replaceWith(inline);
        });
    }
    for(const [n,table] of all(body,'tbl').entries()) {
      const ps=all(table,'p'),i=indexOf.get(ps[0]),pr=direct(table,'tblPr'),grid=children(direct(table,'tblGrid'),'gridCol',W);
      if(i==null || i<coverEnd || ancestor(table,'tbl') || ancestor(table,'txbxContent') || !pr ||
        ps.some(p=>blocked.has(indexOf.get(p))) || ['tbl','vMerge','gridSpan','hMerge','gridBefore','gridAfter','tblpPr','tblPrChange','tblGridChange','tblPrEx','trPrChange','tcPrChange','sdt','drawing','sectPr','noWrap','tcFitText'].some(k=>all(table,k).length))continue;
      const rows=children(table,'tr',W),cells=rows.map(row=>children(row,'tc',W));
      if(!rows.length || !cells[0].length || cells.some(r=>r.length!==cells[0].length) || rows.length!==all(table,'tr').length)continue;
      const where='表 '+(n+1)+' · 第 '+(i+1)+' 段',id='tbl'+n+':',group='表格';
      const spacing=Number(attr(direct(pr,'tblCellSpacing'),'w'));
      const indent=direct(pr,'tblInd'),max=available(i)-Math.max(0,Number(attr(indent,'w')||0));
      const widths=grid.map(c=>Number(attr(c,'w'))),total=widths.reduce((a,b)=>a+b,0),preferred=direct(pr,'tblW');
      const exceeds=total>max || (attr(preferred,'type')==='dxa' && Number(attr(preferred,'w'))>max) ||
        (attr(preferred,'type')==='pct' && Number(attr(preferred,'w'))>5000);
      if(max>560 && !spacing && grid.length===cells[0].length && widths.every(positive) &&
        (!indent || attr(indent,'type')==='dxa') && widths.every(w=>w*max/total>=100)) {
        offer({id:id+'fit',index:i,where,group,title:'宽表按比例适配版心',before:cm(Math.max(total,attr(preferred,'type')==='dxa'?+attr(preferred,'w'):0)),
          measured:cm(total),target:'适配所选版心',hint:'同步表格、列网格和单元格宽度，使用固定列宽。长文本可能换行。'},!exceeds,()=>{
          const width=Math.min(max,total),sizes=widths.map(w=>Math.floor(w*width/total));
          sizes[sizes.length-1]+=width-sizes.reduce((a,b)=>a+b,0);
          set(ensure(pr,'tblW'),{w:width,type:'dxa'});set(ensure(pr,'tblLayout'),{type:'fixed'});
          grid.forEach((col,j)=>set(col,{w:sizes[j]}));
          for(const row of cells)row.forEach((cell,j)=>set(ensure(ensure(cell,'tcPr'),'tcW'),{w:sizes[j],type:'dxa'}));
        });
      }
      if(rows.length>=2 && !rows.slice(1).some(r=>flag(direct(r,'trPr'),'tblHeader'))) {
        offer({id:id+'header',index:i,where,group,title:'跨页重复首行表头',before:'未启用',target:'重复首行',
          hint:'请先确认第一行是表头。手动分页时 Word 可能不重复。'},flag(direct(rows[0],'trPr'),'tblHeader'),
          ()=>set(ensure(ensure(rows[0],'trPr'),'tblHeader'),{val:1}));
      }
      offer({id:id+'rows',index:i,where,group,title:'尽量保持整行同页',before:'部分行允许跨页',target:'不跨页断行',
        hint:'按行设置，较高的行可能被移到下一页。'},rows.every(r=>flag(direct(r,'trPr'),'cantSplit')),
        ()=>rows.forEach(r=>set(ensure(ensure(r,'trPr'),'cantSplit'),{val:1})));
      if(rows.length<2 || cells[0].length<2 || spacing || all(table,'tl2br').length || all(table,'tr2bl').length)continue;
      const sides=['top','left','bottom','right','insideH','insideV'];
      const edges=(k,r)=>r==null?(['top','bottom'].includes(k)?12:0):
        (k==='top' && r===0 || k==='bottom' && r===rows.length-1?12:k==='bottom' && r===0?8:0);
      const correct=(b,r)=>sides.every(k=>{
        const v=direct(b,k),size=edges(k,r);
        return size?attr(v,'val')==='single' && +attr(v,'sz')===size:attr(v,'val')==='nil';
      });
      const changed=correct(direct(pr,'tblBorders'),null) && cells.every((row,r)=>row.every(c=>correct(direct(direct(c,'tcPr'),'tcBorders'),r)));
      offer({id:id+'threeLines',index:i,where,group,title:'改为三线表',before:'原有边框',target:'顶底 1.5 磅，表头下 1 磅',
        hint:'覆盖这张表的原边框。仅用于第一行为表头的规则表格，保留底色和文字。'},changed,()=>{
        function borders(parent,key,r) {
          const b=ensure(parent,key);
          for(const k of ['start','end'])direct(b,k)?.remove();
          for(const k of sides){
            const edge=ensure(b,k),size=edges(k,r);
            remove(edge,['color','sz','space','themeColor','themeTint','themeShade','frame','shadow']);
            set(edge,size?{val:'single',sz:size,color:'000000',space:0}:{val:'nil'});
          }
        }
        borders(pr,'tblBorders',null);
        cells.forEach((row,r)=>row.forEach(c=>borders(ensure(c,'tcPr'),'tcBorders',r)));
      });
    }
    for(const i of await pageFields(ctx)) {
      const sect=sections[i],num=direct(sect,'pgNumType'),fmt=attr(num,'fmt')||'decimal',start=attr(num,'start')??'continue';
      const id='s'+i+':',where='第 '+(i+1)+' 节',group='分页与页码';
      if(direct(sect,'sectPrChange') || attr(num,'chapStyle') || !Object.hasOwn(formats,fmt))continue;
      const plan=options.pageNumbers?.get(i)||{};
      const targetFmt=plan.fmt||(fmt==='decimal'?'upperRoman':'decimal');
      const targetStart=String(plan.start??(start==='1'?'continue':'1'));
      if(!Object.hasOwn(formats,targetFmt) || !(targetStart==='continue'||/^[1-9]\d{0,3}$/.test(targetStart)))throw Error('页码设置无效，请输入 1–9999 或选择续前节。');
      const hint='只设置本节的页码属性，页眉页脚内容保持原样。页码域自带的格式可能覆盖此设置。';
      offer({id:id+'numFmt',where,group,title:'本节页码样式',before:fmtName(fmt),target:fmtName(targetFmt),hint,
        control:{section:i,key:'fmt',value:targetFmt}},fmt===targetFmt,()=>set(ensure(sect,'pgNumType'),{fmt:targetFmt}));
      offer({id:id+'numStart',where,group,title:'本节起始页码',before:start==='continue'?'续前节':start,target:targetStart==='continue'?'续前节':targetStart,hint,
        control:{section:i,key:'start',value:targetStart}},start===targetStart,()=>{
          if(targetStart==='continue')remove(ensure(sect,'pgNumType'),['start']);
          else set(ensure(sect,'pgNumType'),{start:targetStart});
        });
    }
    if(!audit && before!==signature())throw Error('版面调整后的正文、域或图片关系发生变化，已停止生成文件。');
    return applied;
  }
  return {process,formats};
})();
