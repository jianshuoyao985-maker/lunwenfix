"use strict";
// Each school owns its values. Changes to the generic presets must not change a saved template.
globalThis.LunwenSchools = (() => {
  // Only explicitly sourced properties are included. No missing values inherit a generic preset.
  const multiple=value=>({mode:'multiple',value});
  const heading=(size,align='left',font='黑体')=>({font,size,align,first_line:0});
  const latin='Times New Roman';
  function entry(id,name,variant,source,note,spec) {
    const level=['专科','本科','硕士','博士','通用'].filter(key=>variant.includes(key)).join(' / ');
    if(!level)throw new Error('未标明模板类别 '+id);
    return {id,name,variant,level,source,note,verified:source?'2027-01-01':null,version:1,create(){
      const engine=globalThis.LunwenRules,rules=engine.defaults();
      for(const [scope,patch] of Object.entries(spec)){
        const target=scope==='page'?rules.page:rules.sections[scope];
        Object.assign(target,JSON.parse(JSON.stringify(patch)));
        if(scope!=='page')target.enabled=true;
        engine.selectFields(rules,scope,patch);
      }
      return engine.validate(rules);
    }};
  }
  const englishHeading=size=>({latin_font:latin,size,bold:true,align:'left'});
  const caption={font:'黑体',size:10.5,align:'center',line:multiple(1)};
  const zHeading=(size,align='left')=>({...heading(size,align),line:multiple(1.5),space_before:0,space_after:align==='center'?12:0});
  const catalog = [
    entry('shnu-english-2025','上海师范大学','外国语学院 · 英语本科 · 2025 修订',
      'https://waiyu.shnu.edu.cn/_upload/article/files/9b/b8/6ea620224f26b687a04c2e62f9eb/1200d566-ea78-43e1-a59d-c23881576d37.pdf',
      '按第七、八节及文献要求提取。正文标题左对齐，文献取消悬挂缩进。请另核摘要标题、章间空行和英文夹注。',{
      body:{latin_font:latin,size:12,line:multiple(1.5)},heading1:englishHeading(16),heading2:englishHeading(14),heading3:englishHeading(12),
      reference:{latin_font:latin,size:12,hanging:0}
    }),
    entry('nwsuaf-grad-2024','西北农林科技大学','硕士 / 博士 · 2024 指导意见',
      'https://yjshy.nwsuaf.edu.cn/xwgl/xwsy/xwlwxzgf/8ae4dda6e6be4ac6895f509d84bc68c3.htm',
      '按研究生院附件整理，工作台一至三级分别对应章、1.1 和 1.1.1。双面打印、四级及以下标题和奇偶页页眉请另核。',{
      body:{size:12,line:{mode:'exact',value:20},space_before:0,space_after:0},
      abstract:{font:'宋体',size:12,align:'both'},englishAbstract:{latin_font:latin,size:12,align:'both'},
      heading1:{font:'黑体',size:16,align:'center'},heading2:heading(15),heading3:heading(14),
      caption:{size:10.5,align:'center'},tableCaption:{size:10.5,align:'center'},
      reference:{font:'宋体',latin_font:latin,size:10.5,line:{mode:'exact',value:16},space_before:3,space_after:0},
      page:{paper:'A4',top_cm:3,bottom_cm:2.5,left_cm:2.6,right_cm:2.6,gutter_cm:0,header_cm:2,footer_cm:1.75}
    }),
    entry('sxu-undergrad-2025','山西大学','本科 · 2025 教务处参考',
      'https://jwc.sxu.edu.cn/sjjx/sxsx/8d559ab053f44007a326526909772f29.htm',
      '教务处打印与装订参考。内外侧边距、文档网格和装订要求请按学院备案规范设置。',{
      body:{font:'宋体',size:10.5},heading1:{font:'黑体',size:10.5},heading2:{font:'楷体',size:10.5},
      reference:{font:'宋体',size:10.5},page:{paper:'A4',top_cm:2.5,bottom_cm:2.5}
    }),
    entry('zjjc-undergrad-2026','张家界学院','本科 · 2026 公开文件',
      'https://jxkyc.zjjc.edu.cn/m99/zdwj/20261008/67587.html',
      '提取正文、标题、图表题名、参考文献和主要页面参数。摘要标题、章节另起页及三线表需单独确认。',{
      body:{font:'宋体',latin_font:latin,size:12,line:multiple(1.25),first_line:2,space_before:0,space_after:0},
      heading1:zHeading(15,'center'),heading2:zHeading(14),heading3:zHeading(12),
      caption,tableCaption:caption,reference:{font:'宋体',size:12,hanging:0,line:multiple(1.25),space_before:0,space_after:0},
      page:{paper:'A4',top_cm:3,bottom_cm:2.5,left_cm:2.5,right_cm:2.5,header_cm:1.5}
    })
  ];
  // Shared constructors specify only these fields. A missing property always stays untouched.
  const exact=value=>({mode:'exact',value});
  const song=(size,extra={})=>({font:'宋体',size,...extra});
  const hei=(size,extra={})=>({font:'黑体',size,...extra});
  const western=(size,extra={})=>({latin_font:latin,size,...extra});
  const margins=(top_cm,bottom_cm,left_cm,right_cm)=>({top_cm,bottom_cm,left_cm,right_cm});
  const a4=(top,bottom,left,right,extra={})=>({paper:'A4',...margins(top,bottom,left,right),...extra});
  const space=(space_before,space_after)=>({space_before,space_after});
  function school(name,region,aliases,variants=[]) {
    const info={region,aliases:aliases.split(' ')};
    for (const item of catalog) if(item.name===name)Object.assign(item,info);
    for (const [id,variant,source,note,spec] of variants) {
      catalog.push({...entry(id,name,variant,source,note,spec),...info});
    }
  }
  school('上海师范大学','上海','上师大 上海师大 SHNU',[
    ['shnu-business-202610','商学院 · 本科 · 2026 年 10 月更新',
      'https://sfb.shnu.edu.cn/e2/fc/c15136a844540/page.htm',
      '按商学院格式要求提取。请另核每章分节、奇偶页页眉、标题段距及表格边框。',{
        body:song(12,{latin_font:latin,align:'both',line:multiple(1.5)}),
        abstract:song(14,{align:'both',line:multiple(1.5)}),englishAbstract:western(14,{align:'both',line:exact(22)}),
        keyword:song(14),heading1:song(15,{align:'center',bold:true}),
        heading2:song(14,{align:'left',bold:true}),heading3:song(12,{first_line:2,bold:true}),
        caption:song(12,{align:'center',bold:true}),tableCaption:song(12,{align:'center',bold:true}),
        reference:{font:'仿宋',size:10.5,line:multiple(1.5)},
        page:a4(2.54,2.54,3.17,3.17,{gutter_cm:0,header_cm:1.5,footer_cm:1.75})
      }]
  ]);
  school('西北农林科技大学','陕西','西农 西北农林 西北农大 NWAFU NWSUAF');
  school('山西大学','山西','山大 SXU');
  school('张家界学院','湖南','张院 ZJJC');

  school('北京大学','北京','北大 PKU',[
    ['pku-grad-guide','硕士 / 博士 · 研究生院写作指南',
      'https://grs.pku.edu.cn/docs/2019-05/20190524160158375113.pdf',
      '研究生院硕博下载区所列指南的编写日期为 2014 年 5 月。按第 1 章提取正文与版面，封面请使用研究生院另发的 2024 格式模板。',{
        body:song(12,{latin_font:latin,align:'both',first_line:2,line:exact(20),...space(0,0)}),
        heading1:hei(16,{align:'center',line:multiple(1),...space(24,18)}),
        heading2:hei(14,{align:'left',line:exact(20),...space(24,6)}),
        heading3:hei(13,{align:'left',line:exact(20),...space(12,6)}),
        abstract:song(12,{align:'both',first_line:2,line:exact(20),...space(0,0)}),
        englishAbstract:western(12,{align:'both',line:exact(20),...space(0,0)}),
        caption:song(11,{align:'center',line:multiple(1),...space(6,12)}),
        tableCaption:song(11,{align:'center',line:multiple(1),...space(12,6)}),
        reference:song(10.5,{latin_font:latin,line:exact(16),...space(3,0)}),
        page:a4(3,2.5,2.6,2.6,{gutter_cm:0,header_cm:2,footer_cm:1.75})
      }]
  ]);

  school('上海交通大学','上海','上海交大 上交大 上交 SJTU',[
    ['sjtu-grad-2025-regular','硕士 / 博士 · 2025 指南 · 正文小四',
      'https://gs.sjtu.edu.cn/post/detail/Z3MzNDA0',
      '校方允许小四和五号两种正文字号。此版本选用小四，行距、图表编号及封面请按学院要求确认。',{
        body:song(12,{latin_font:latin}),
        heading1:hei(16,{bold:true}),heading2:hei(14,{bold:true}),heading3:hei(12,{bold:true}),
        page:{paper:'A4'}
      }],
    ['sjtu-grad-2025-small','硕士 / 博士 · 2025 指南 · 正文五号',
      'https://gs.sjtu.edu.cn/post/detail/Z3MzNDA0',
      '校方允许小四和五号两种正文字号。此版本选用五号，行距、图表编号及封面请按学院要求确认。',{
        body:song(10.5,{latin_font:latin}),
        heading1:hei(16,{bold:true}),heading2:hei(14,{bold:true}),heading3:hei(12,{bold:true}),
        page:{paper:'A4'}
      }]
  ]);


  school('苏州工业园区职业技术学院','江苏','苏州园区职院 苏州园区职业技术学院 苏州工业园区职院 IVT',[
    ['ivt-adult-2027','成人高等教育 · 专科 · 2027 届',
      'https://jxjy.ivt.edu.cn/info/1066/1521.htm',
      '按通知第二部分提取。请确认左侧装订、页眉题名、页脚页码及图表编号。',{
        body:song(10.5),heading1:song(14),heading2:song(12),heading3:song(10.5),
        reference:song(10.5),page:{paper:'A4',gutter_cm:1.5}
      }]
  ]);
  school('四川工商职业技术学院','四川','四川工商职院 四川工商职业学院 SCTBC',[
    ['sctbc-light-2026','轻工工程学院 · 专科 · 2026 年 7 月发布',
      'https://qggc.sctbc.edu.cn/info/1216/3281.htm',
      '按学院公布的文章格式提取。摘要要求整段左缩进，需在 Word 中核对。',{
        body:song(12,{line:multiple(1.5)}),abstract:song(12,{line:multiple(1.5)}),
        heading1:song(12,{bold:true,line:multiple(1.5)}),heading2:song(12,{bold:true,line:multiple(1.5)}),
        heading3:song(12,{line:multiple(1.5)}),caption:song(9,{align:'center'}),tableCaption:song(9,{align:'center'}),
        reference:song(9,{align:'left'}),page:a4(2.5,2.5,2.5,2.5,{header_cm:1.5,footer_cm:1.5})
      }]
  ]);
  school('北京师范大学','北京','北师大 北京师大 BNU',[
    ['bnu-undergrad-2027','本科 · 2027 届手册',
      'https://jwb.bnu.edu.cn/pygc/sjjx/bksbylw/ea468d00512f4cd4ac2eb7b8dca5fbe3.htm',
      '见附件 1 手册中的写作规范，PDF 第 19 页。标题段前段后各半行、双面打印及左侧装订请另核。',{
        body:song(12,{line:exact(20)}),abstract:song(14,{line:exact(20)}),
        englishAbstract:western(14,{line:multiple(1)}),keyword:song(14),
        heading1:hei(16,{bold:true}),heading2:hei(15,{bold:true}),heading3:hei(14,{bold:true}),
        reference:song(10.5,{line:exact(16)}),page:a4(2.5,2,2.5,2)
      }]
  ]);
  school('中山大学','广东','中大 中山大学 SYSU',[
    ['sysu-undergrad-2027','本科 · 2027 届写作与印制规范',
      'https://seit.sysu.edu.cn/article/3111',
      '按电子与信息工程学院 2027 届通知所附校级规范提取。该学院另要求使用 LaTeX 模板，Word 参数仅供核对。',{
        body:song(12,{line:multiple(1.5)}),heading1:hei(16,{align:'center'}),heading2:hei(14,{align:'left'}),
        heading3:song(12,{align:'left',first_line:2,bold:true}),abstract:song(12),englishAbstract:western(12),
        reference:song(10.5),caption:song(10.5),tableCaption:song(10.5),page:a4(2.5,2,3,3)
      }]
  ]);
  school('南京航空航天大学','江苏','南航 南京航大 NUAA',[
    ['nuaa-undergrad-202603','本科 · 2026 年 3 月修订',
      'https://aao.nuaa.edu.cn/2024/0621/c19620a347622/page.htm',
      '按教务处撰写规范的排版说明整理。内外侧等宽，另核镜像页边距、每页 45 行网格和文献悬挂 0.75 厘米。',{
        body:song(12,{latin_font:latin,line:multiple(1.5),first_line:2}),
        heading1:hei(15,{align:'center'}),heading2:heading(14),heading3:heading(12),
        caption,tableCaption:caption,reference:song(10.5,{line:multiple(1)}),
        page:a4(2.5,2,2,2,{gutter_cm:0.5})
      }]
  ]);
  school('广州华立学院','广东','广州华立 华立学院 华立',[
    ['huali-undergrad-2027','本科 · 2027 届',
      'https://www.hualixy.edu.cn/jwc/sjjx/bylwgl/content_84675',
      '按教务处通知附件 2 整理。标题对应章、节、条，段距以行为单位，需另行核对。',{
        body:song(12,{line:multiple(1.25),first_line:2,...space(0,0)}),
        heading1:hei(18,{align:'left',line:multiple(1.25),bold:true}),
        heading2:hei(15,{align:'left',line:multiple(1.25)}),heading3:hei(14,{align:'left',line:multiple(1.25)}),
        page:margins(3,2.5,3,2.5)
      }]
  ]);
  school('对外经济贸易大学','北京','对外经贸 贸大 外经贸 UIBE',[
    ['uibe-undergrad-2025','本科 · 2025 修订',
      'https://xxgk.uibe.edu.cn/xfjs/xfjs2/xzgfzd/c41a7d0cc7964a1c9416a67598a4d653.htm',
      '依据第六章排版要求。标题对应章、一级节、二级节。请另核标题半行段距、页眉清除及文献悬挂距离。',{
        body:song(12,{latin_font:latin,align:'both',line:exact(22),first_line:2,...space(0,0)}),
        heading1:hei(16,{bold:true,align:'center',line:multiple(4)}),heading2:hei(14,{line:exact(22)}),
        heading3:hei(12,{line:exact(22),first_line:2}),
        abstract:song(12,{line:exact(22),first_line:2}),englishAbstract:western(12,{line:exact(22),first_line:2}),
        caption:song(10.5,{align:'center',line:multiple(1),...space(0,0)}),
        tableCaption:song(10.5,{align:'center',line:multiple(1),...space(0,0)}),
        reference:song(12,{line:exact(20)}),page:a4(3.6,3.6,3.1,3.1,{gutter_cm:0})
      }]
  ]);

  school('中国农业大学','北京','中农 中国农大 CAU',[
    ['cau-grad-2026','硕士 / 博士 · 2026 年 1 月施行',
      'https://mba.cau.edu.cn/module/download/downfile.jsp?classid=0&filename=b749aee7e48b488dad60d8656ee550f1.pdf',
      '研究生院 2025 年修订版。按开本、正文及图表条款提取。章标题段距、三线表线宽和著者出版年制请另核。',{
        body:song(12,{latin_font:latin,line:exact(20)}),heading1:hei(16,{align:'center'}),
        heading2:hei(14,{align:'left'}),heading3:hei(12,{align:'left'}),
        caption:hei(10.5,{align:'center'}),tableCaption:hei(10.5,{align:'center'}),
        page:a4(3,2.5,3,2.5,{header_cm:2.3,footer_cm:1.8})
      }]
  ]);
  school('贵州大学','贵州','贵大 GZU',[
    ['gzu-grad-202609','硕士 / 博士 · 2026 年 9 月施行',
      'https://gs.gzu.edu.cn/2026/0309/c11824a265403/page.htm',
      '据研究生院通知附件第 18 页字体字号表整理。学位论文封面、详细摘要、答辩委员会名单和学院补充要求需另核。',{
        body:song(10.5),heading1:hei(12),heading2:hei(10.5),caption:hei(9),tableCaption:hei(9),
        reference:song(9),page:{paper:'A4'}
      }]
  ]);
  school('北京体育大学','北京','北体大 北体 BSU',[
    ['bsu-grad-2026','硕士 / 博士 · 2026 年 1 月启用',
      'https://grs.bsu.edu.cn/cyxz/11439.htm',
      '按学位办公室 2025 年 12 月修订的排版说明提取。含公式段落可另调行距，请核对盲审版、篇眉和标题间距。',{
        body:song(12,{latin_font:latin,align:'both',first_line:2,line:multiple(1.5),...space(0,0)}),
        heading1:hei(22,{align:'left',bold:true,line:multiple(1)}),heading2:hei(16,{align:'left',bold:true,line:multiple(1)}),
        heading3:hei(14,{align:'left',bold:true,line:multiple(1)}),
        abstract:song(12,{line:multiple(1.5),...space(0,0)}),englishAbstract:western(12,{line:multiple(1.5),...space(0,0)}),
        caption:song(10.5,{align:'center',line:multiple(1),...space(0,0)}),
        tableCaption:song(10.5,{align:'center',line:multiple(1),...space(0,0)}),
        reference:song(10.5,{latin_font:latin,line:multiple(1),...space(0,0)}),
        page:a4(3.8,3.8,3.2,3.2,{header_cm:3,footer_cm:3,gutter_cm:0})
      }]
  ]);
  const hduCore={
    body:song(12,{latin_font:latin,line:exact(20)}),page:a4(3,2,3,2,{gutter_cm:1})
  };
  school('杭州电子科技大学','浙江','杭电 杭电科 HDU',[
    ['hdu-management-2027','继续教育学院 · 管理、法学、会计、经济类 · 本科 · 2027 届',
      'https://con.hdu.edu.cn/2026/1013/c12585a301404/page.htm',
      '按专业模板第 2 项对应的管理类等样文整理。各章另起页，标题按行设置段前段后，需在 Word 中核对。',{
        ...hduCore,heading1:hei(16,{align:'center'}),heading2:hei(14,{first_line:2}),heading3:hei(12,{first_line:2}),
        englishAbstract:western(12)
      }],
    ['hdu-cs-2027','继续教育学院 · 计算机类 · 本科 · 2027 届',
      'https://con.hdu.edu.cn/2026/1013/c12585a301404/page.htm',
      '仅提取计算机类样文明确标注的正文和页面参数。请按附件复核标题、代码段和分页。',hduCore]
  ]);

  // Product preset kept separate from university records and from their school count.
  catalog.push({...entry('general-body','基础正文排版','通用 · 中文论文',null,
    '论文 Fix 提供的起始设置，仅调整正文。请按学校要求补充标题、参考文献和页边距。',{
      body:song(12,{latin_font:latin,first_line:2,line:multiple(1.5),align:'both'})
    }),general:true,aliases:['通用排版','基础模板','中文正文']});

  // The graduate school publishes separate files by discipline. Keep the date of the
  // specific attachment rather than the date on which the index page was first created.
  const scnuSource='https://yjsy.scnu.edu.cn/a/20240716/9359.html';
  const scnuPage={...margins(2.5,2.5,2.5,2.5),header_cm:1.5,footer_cm:1.5};
  const scnuSpacing={line:multiple(1.5),...space(0,0)};
  const scnuBody=song(12,{latin_font:latin,first_line:2,align:'both',...scnuSpacing});
  const scnuCaption=hei(12,{align:'center'});
  const scnuBase={
    body:scnuBody,heading1:hei(18,{align:'center'}),heading2:heading(15),heading3:heading(14),
    caption:scnuCaption,tableCaption:scnuCaption,page:scnuPage
  };
  const scnuBusiness={
    ...scnuBase,
    ...Object.fromEntries(['body','heading1','heading2','heading3','caption','tableCaption']
      .map(key=>[key,{...scnuBase[key],bold:false}])),
    page:{...scnuPage,paper:'A4',gutter_cm:1}
  };
  const scnuForeign={
    body:western(12,{align:'both',...scnuSpacing}),heading1:western(18,{bold:true}),
    heading2:western(15,{bold:true}),heading3:western(14,{bold:true}),
    caption:western(12,{bold:true,align:'center'}),tableCaption:western(12,{bold:true,align:'center'}),page:scnuPage
  };
  const scnuJapanese={
    body:{font:'MS Mincho',size:12,first_line:1,align:'both',...scnuSpacing},
    heading1:{font:'MS Gothic',size:18,align:'center'},heading2:heading(15,'left','MS Gothic'),heading3:heading(14,'left','MS Gothic'),
    caption:{font:'MS Gothic',size:12,align:'center'},tableCaption:{font:'MS Gothic',size:12,align:'center'},page:scnuPage
  };
  const scnuNotes='按学科附件的字体、字号及页面设置整理。请另核奇偶页页眉、封面及引文体例。';
  const foreignNote='西文字体及行距按该方向规范。首行缩进按外文字母宽度或英寸指定，请在 Word 中另核缩进和标题大小写。';
  const businessNote='正文及标题等指定项按本学科不加粗，装订线 1 厘米。请另核表中文字行距、页眉与参考文献体例。';
  const both='硕士 / 博士';
  const discipline=(code,title,degree=both,date='07-10',spec=scnuBase,note=scnuNotes)=>[
    'scnu-'+code, title+' · '+degree+' · 2026-'+date,scnuSource,note,spec
  ];
  school('华南师范大学','广东','华南师大 华师 SCNU',[
    discipline('0101','0101 哲学'),
    discipline('0201','0201 理论经济学',both,'09-11',scnuBusiness,businessNote),
    discipline('0202','0202 应用经济学',both,'09-11',scnuBusiness,businessNote),
    discipline('0301','0301 法学','硕士','11-09'),
    discipline('0302','0302 政治学','硕士'),
    discipline('0305','0305 马克思主义理论'),
    discipline('0401','0401 教育学',both,'07-15',{
      ...scnuBase,reference:song(12,{latin_font:latin,align:'left',hanging:2,line:multiple(1.5)})
    },'按教育学一级学科规范整理。访谈实录、引文、附录和参考文献交叉引用请另核。'),
    discipline('040102','040102 课程与教学论（英语）',both,'07-20',scnuForeign,foreignNote),
    discipline('0402','0402 心理学'),
    discipline('0403','0403 体育学'),
    discipline('0501','0501 中国语言文学',both,'12-28',{
      ...scnuBase,heading2:hei(15,{align:'center'}),heading3:hei(14)
    },'依 12 月更新的中文学科附件。二级标题居中，三级标题要求整段左缩进两个字符，请在 Word 中另核。'),
    discipline('050201-lit','050201 英语语言文学（文学方向）',both,'07-20',scnuForeign,foreignNote),
    discipline('050201-ling','050201 英语语言文学（语言学方向）',both,'07-20',scnuForeign,foreignNote),
    discipline('050202','050202 俄语语言文学',both,'07-20',scnuForeign,foreignNote),
    discipline('050203','050203 法语语言文学',both,'07-20',scnuForeign,foreignNote),
    discipline('050205','050205 日语语言文学',both,'07-20',scnuJapanese,
      '日文正文和标题分别使用 MS Mincho 和 MS Gothic。请确认本机字体、日文标点和页眉。'),
    discipline('050211','050211 外国语言学及应用语言学',both,'07-20',scnuForeign,foreignNote),
    discipline('0503','0503 新闻传播学'),
    discipline('0602','0602 中国史'),
    discipline('0603','0603 世界史'),
    discipline('0701','0701 数学'),
    discipline('0702','0702 物理学'),
    discipline('0703','0703 化学'),
    discipline('0705','0705 地理学'),
    discipline('0710','0710 生物学'),
    discipline('0713','0713 生态学'),
    discipline('0803','0803 光学工程','硕士'),
    discipline('0805','0805 材料科学与工程'),
    discipline('0809','0809 电子科学与技术'),
    discipline('0812','0812 计算机科学与技术'),
    discipline('0830','0830 环境科学与工程',both,'07-10',{
      ...scnuBase,heading1:hei(18,{align:'center',bold:true,line:multiple(1.5)})
    },'请另核一级标题段前两行、段后一行半，参考文献部分起停用页眉。'),
    discipline('0835','0835 软件工程'),
    discipline('0908','0908 水产'),
    discipline('1007','1007 药学'),
    discipline('1202','1202 工商管理学','硕士','09-15',scnuBusiness,businessNote),
    discipline('1204','1204 公共管理学'),
    discipline('1205','1205 信息资源管理','硕士','09-15',scnuBusiness,businessNote),
    discipline('1301','1301 艺术学'),
    discipline('1401','1401 集成电路科学与工程')
  ]);

  const fduCore={body:song(12,{latin_font:latin,line:exact(20)}),page:{paper:'A4'}};
  const fduCaption=song(11,{latin_font:latin,align:'center',line:multiple(1),...space(6,12)});
  school('复旦大学','上海','复旦 FDU',[
    ['fdu-grad-202606','硕士 / 博士 · 2026 年 6 月修订',
      'https://gs.fudan.edu.cn/_t221/2806/list.htm',
      '按研究生院所列 2026.06 版第二部分提取。文件要求使用 Word 默认页面设置，保留原边距并请核对本机默认值。',fduCore],
    ['fdu-life-2026','生命科学学院 · 硕士 / 博士 · 2026 自查清单',
      'https://life.fudan.edu.cn/_upload/article/files/17/b6/ddc186614d449b46e7923c82e688/d1e5b62a-2ba7-41e8-aaca-414f30682989.pdf',
      '按学院自查清单及 2026 校级规范整理。分级标题行距为最小值，图表题名的中英文对照需单独核对。',{
        ...fduCore,heading1:hei(16,{bold:true,align:'center',line:{mode:'atLeast',value:20},...space(24,18)}),
        heading2:hei(14,{bold:true,align:'left',line:{mode:'atLeast',value:18},...space(24,6)}),
        heading3:hei(12,{bold:true,align:'left',line:{mode:'atLeast',value:16},...space(12,6)}),
        caption:fduCaption,tableCaption:fduCaption
      }]
  ]);
  const nkuCore={
    body:song(12,{latin_font:latin,align:'both',line:exact(20),first_line:2,...space(0,0)}),
    abstract:song(12,{line:exact(20),...space(0,0)}),englishAbstract:western(12,{line:exact(20),...space(0,0)}),
    caption:song(10.5,{align:'center',line:multiple(1),...space(6,12)}),
    tableCaption:song(10.5,{align:'center',line:multiple(1),...space(6,6)}),
    reference:song(10.5,{latin_font:latin,line:exact(16),...space(0,0)}),
    page:a4(3.8,3.8,3.2,3.2,{header_cm:3,footer_cm:3,gutter_cm:0})
  };
  const nku=(align)=>({
    ...nkuCore,heading1:hei(16,{align,bold:true,line:multiple(1),...space(24,18)}),
    heading2:hei(14,{align,bold:true,line:multiple(1),...space(24,6)}),
    heading3:hei(13,{...(align==='left'?{align}:{}),line:multiple(1),...space(12,6)})
  });
  school('南开大学','天津','南开 NKU',[
    ['master','硕士','https://phil.nankai.edu.cn/_upload/article/files/b9/ab/17eafdda48a392de93e6369a13f5/4a42cbda-7edd-4ae0-bddd-f0c800f9f0f1.docx'],['doctor','博士','https://phil.nankai.edu.cn/_upload/article/files/b9/ab/17eafdda48a392de93e6369a13f5/7643f92f-1d2f-469e-a0dc-401732554c70.docx']
  ].flatMap(([code,degree,source])=>[
    ['nku-'+code+'-1',degree+' · 2026 版 · 模式一',source,
      '按第 4 章模式一提取，章、节标题居左。请另核封面、本学科规定的编号模式和含公式段落。',nku('left')],
    ['nku-'+code+'-2',degree+' · 2026 版 · 模式二',source,
      '按第 4 章模式二提取，章、节标题居中。三级标题的整段左缩进两个汉字需在 Word 内设置。',nku('center')]
  ]));
  school('河南医药大学','河南','河医药 新乡医学院 HAMU',[
    ['hamu-forensics-202603','法医学院 · 硕士 · 2026 年 3 月修订',
      'https://www.hamu.edu.cn/fyxx/info/1040/2291.htm',
      '按法医学院指南整理。请单独确认页眉题名、章节占行、表内文字及文献编号。',{
        body:song(12,{line:multiple(1.5),first_line:2}),heading1:heading(15),heading2:heading(14),
        englishAbstract:western(12),reference:song(10.5,{latin_font:latin}),
        page:a4(3.5,3.5,3,2.5,{header_cm:2.2,footer_cm:2.2})
      }]
  ]);
  school('安徽师范大学','安徽','安徽师大 安师大 AHNU',[
    ['ahnu-law-adult-2025','法学院 · 成教专升本 · 本科 · 2025 级',
      'https://law.ahnu.edu.cn/info/1261/42856.htm',
      '按 2026 年 9 月公布的本届附件整理，适用于 2027 年提交的本届论文。请另核标题空行、摘要标签和引文上标。',{
        body:{font:'仿宋',latin_font:latin,size:12,line:multiple(1)},heading1:hei(14,{align:'center',bold:true}),
        abstract:{font:'仿宋',size:12},keyword:{font:'仿宋',size:12},reference:song(10.5,{line:multiple(1)})
      }]
  ]);
  school('陕西师范大学','陕西','陕师大 陕西师大 SNNU',[
    ['snnu-academic-2023','学术学位 · 硕士 / 博士 · 2023 修订',
      'https://newyjs.snnu.edu.cn/info/1030/6410.htm',
      '按研究生院现行学术学位规范第一章整理。专业学位以本专业教指委要求为准。标题段距、另起页和文档网格请另核。',{
        body:song(12,{latin_font:latin,line:exact(20),...space(0,0)}),
        heading1:hei(16,{align:'center'}),heading2:heading(15),heading3:heading(14),
        caption:song(10.5,{latin_font:latin,align:'center'}),tableCaption:song(10.5,{latin_font:latin,align:'center'}),
        page:a4(3.6,2.5,3,3,{gutter_cm:0,header_cm:2.8,footer_cm:2})
      }]
  ]);
  school('天津工业大学','天津','天工大 天工 TJPU TGU',[
    ['tiangong-grad-2021','硕士 / 博士 · 2021 修订 · 2026 年 5 月发布',
      'https://ce.tiangong.edu.cn/2026/0527/c8566a115228/page.htm',
      '经济与管理学院 2026 年公布、研究生院目录所列的统一格式规定。按第十六条提取。大标题与各级标题的可选段距需另核。',{
        body:song(12,{line:exact(20)}),
        heading1:hei(14,{line:exact(20)}),heading2:hei(14,{line:exact(20)}),heading3:hei(12,{line:exact(20)}),
        reference:song(12,{line:exact(17),space_before:3}),page:a4(2.54,2.54,3.17,3.17)
      }]
  ]);
  school('上海海事大学','上海','上海海事 上海事 SMU SHMTU',[
    ['shmtu-economics-grad','经济管理学院 · 硕士 / 博士 · 研究生撰写规范',
      'https://sem.shmtu.edu.cn/gs/lwzxgs/list.htm',
      '按学院学位论文撰写格式栏目第 4、9、10 条提取。另核封面、详细摘要、章间空行和分页。',{
        body:song(12,{align:'both'}),heading1:hei(16,{align:'center'}),
        heading2:hei(12,{align:'left'}),heading3:hei(12,{align:'left'}),page:a4(2.7,3,3,2.5)
      }]
  ]);

  school('内蒙古工业大学','内蒙古','内工大 内蒙古工大 IMUT',[
    ['imut-economics-2026','经济管理学院 · 本科 · 2026 年 3 月发布',
      'https://jgxy.imut.edu.cn/info/1072/6863.htm',
      '限学院本科及双学位，按修订版的正文、摘要和打印要求提取。请另核各章分页和关键词标识。',{
        body:song(12,{line:exact(22)}),heading1:hei(18,{align:'center'}),
        abstract:song(12,{line:exact(22)}),englishAbstract:western(12),keyword:song(12,{line:exact(22)}),
        reference:song(12,{latin_font:latin,line:exact(22)}),page:a4(3,2.5,3,2.5)
      }]
  ]);
  school('山西大同大学','山西','同大 大同大学 大同大 SXDTU',[
    ['sxdtu-continuing-2027','继续教育 · 非医学专业 · 本科 · 2027 届',
      'https://jxjy.sxdtdx.edu.cn/news-show-816.html',
      '限通知列明的非医学专业。取自附件 1 的打印和摘要要求，含图表段落的行距、目录与页码请手动核对。',{
        body:{line:exact(22)},abstract:song(12),keyword:song(12),page:a4(2.5,2.5,3,2.5,{header_cm:1.5,footer_cm:1.5})
      }]
  ]);
  const ecutCore={
    body:song(12,{first_line:2,line:multiple(1.25)}),abstract:song(12),englishAbstract:western(12),
    keyword:song(12),heading1:hei(15,{first_line:2}),heading2:hei(14,{first_line:2}),
    page:a4(2.8,2.5,2.5,2.5,{gutter_cm:0.5,header_cm:1.6,footer_cm:1.5})
  };
  school('东华理工大学','江西','东华理工 东理 ECUT',[
    ['ecut-continuing-science-2026','继续教育 · 理工科 · 本科 · 2026 修订',
      'https://jxjy.ecut.edu.cn/_upload/article/files/ba/33/9f11f15f4b54bfd6ea2eb90b00a7/c6a65eb3-2046-46fd-ace8-c825b230ce22.pdf#page=11',
      '按正文和表 2-1 整理。第三级标题使用黑体，章节编号及每章另起页请对照专业样文。',{
        ...ecutCore,heading3:hei(12,{first_line:2})
      }],
    ['ecut-continuing-humanities-2026','继续教育 · 文法经管师范类 · 本科 · 2026 修订',
      'https://jxjy.ecut.edu.cn/_upload/article/files/ba/33/9f11f15f4b54bfd6ea2eb90b00a7/c6a65eb3-2046-46fd-ace8-c825b230ce22.pdf#page=11',
      '按正文和表 2-2 整理。第三级标题使用宋体，章名及序号样式请对照专业样文。',{
        ...ecutCore,heading3:song(12,{first_line:2})
      }]
  ]);

  const ustcText=song(12,{latin_font:latin,line:exact(20),...space(0,0)});
  const ustcCaption=song(11,{latin_font:latin,bold:true,align:'center',line:multiple(1),...space(6,0)});
  school('中国科学技术大学','安徽','中科大 中国科大 USTC',[
    ['ustc-grad-202611','硕士 / 博士 · 2026 年 11 月版',
      'https://gradschool.ustc.edu.cn/column/65',
      '按研究生院 Word 模板的撰写和印制要求整理。请另核公式段落行距、对称页边距、章级页眉与分节页码。',{
        body:{...ustcText,align:'both',first_line:2},
        heading1:hei(16,{latin_font:'Arial',align:'center',line:multiple(1),...space(24,18)}),
        heading2:hei(14,{latin_font:'Arial',align:'left',line:exact(20),...space(24,6)}),
        heading3:hei(13,{latin_font:'Arial',align:'left',line:exact(20),...space(12,6)}),
        caption:ustcCaption,tableCaption:ustcCaption,reference:{...ustcText,size:10.5},
        page:a4(2.54,2.54,3.17,3.17,{gutter_cm:0,header_cm:1.5,footer_cm:1.75})
      }]
  ]);
  const jhunText=song(12,{latin_font:latin,line:exact(20),align:'both'});
  const jhunCaption={font:'楷体',latin_font:latin,size:10.5,align:'center'};
  const jhunBase={
    body:{...jhunText,first_line:2},abstract:jhunText,englishAbstract:western(12,{line:exact(20),align:'both'}),
    heading1:hei(16,{latin_font:latin,bold:true,align:'center',line:exact(20),...space(18,12)}),
    caption:jhunCaption,tableCaption:jhunCaption,page:{...margins(2.54,2.54,2.6,2.6),gutter_cm:0}
  };
  const jhunSection=song(14,{latin_font:latin,first_line:0,...space(10,8)});
  const jhunNumbered={...jhunBase,heading2:jhunSection,heading3:{...jhunSection,size:12}};
  school('江汉大学','湖北','江大 江汉 JHUN',[
    ['jhun-science-2026','理工类 · 硕士 / 博士 · 2026 版','https://gs.jhun.edu.cn/0c/52/c5970a134226/page.htm',
      '按研究生院第 3 项附件的理工类样例整理。请另核章前引言、公式编号、三线表与续表。',jhunNumbered],
    ['jhun-medicine-2026','医学类 · 硕士 / 博士 · 2026 版','https://gs.jhun.edu.cn/0c/52/c5970a134226/page.htm',
      '按研究生院第 3 项附件的医学类样例整理。请另核符号说明、缩略语表及图表编号。',jhunNumbered],
    ['jhun-languages-2026','外语类 · 硕士 / 博士 · 2026 版','https://gs.jhun.edu.cn/0c/52/c5970a134226/page.htm',
      '按研究生院第 3 项附件的外语类样例整理。请另核英文标题大小写、图表清单与全文连续编号。',jhunNumbered],
    ['jhun-humanities-2026','人文社科类 · 硕士 / 博士 · 2026 版','https://gs.jhun.edu.cn/0c/52/c5970a134226/page.htm',
      '按研究生院第 3 项附件的人文社科类样例整理。节标题有不同写法，保留二三级标题和正文缩进，请另核脚注。',{
        ...jhunBase,body:jhunText
      }]
  ]);
  school('华东师范大学','上海','华东师大 华师大 ECNU',[
    ['ecnu-grad-guide','硕士 / 博士 · 研究生院基本格式要求（2016 年发布）','https://yjsy.ecnu.edu.cn/10/67/c42087a69735/page.psp',
      '按研究生院现行公开基本要求整理。页边距只写明采用 Word 默认值，未强制设置。请另核院系细则及专业学位专项要求。',{
        body:song(12,{line:exact(25)}),heading1:hei(16,{bold:true}),
        heading2:hei(14,{bold:true}),heading3:hei(12,{bold:true}),page:{paper:'A4'}
      }]
  ]);

  const jljyText=song(12,{latin_font:latin,first_line:2,line:exact(20)});
  const jljyBase={
    body:jljyText,abstract:jljyText,caption:song(10.5,{align:'center'}),
    tableCaption:song(10.5),page:a4(2.5,2.5,2.5,2.2)
  };
  school('吉林交通职业技术学院','吉林','吉林交通职院 吉林交院 吉林交职 JLJY',[
    ['jljy-science','理工类 · 专科 · 教务处撰写规范（2015 年发布）','https://jwct.jljy.edu.cn/info/1056/1233.htm',
      '依据教务处实践教学管理栏目所列规范。章名居中，节和条顶格。请另核分章图表编号、公式和本系封面。',{
        ...jljyBase,heading1:hei(18,{align:'center'}),heading2:heading(15),heading3:heading(14),
        tableCaption:song(10.5,{align:'center'})
      }],
    ['jljy-humanities','文管类 · 专科 · 教务处撰写规范（2015 年发布）','https://jwct.jljy.edu.cn/info/1056/1233.htm',
      '依据教务处文管类层次示例。请另核标题之间的过渡段、图表连续编号和本系封面。',{
        ...jljyBase,heading1:hei(18,{first_line:2}),heading2:hei(15,{first_line:2}),heading3:hei(14,{first_line:2})
      }]
  ]);
  school('安徽林业职业技术学院','安徽','安徽林职 安徽林业职院 AHLYXY',[
    ['ahlyxy-management','经济与管理系 · 专科 · 试行规范（2019 年发布）','https://www.ahlyxy.edu.cn/jjyglx/info/1151/1124.htm',
      '按经济与管理系资料下载栏的撰写规范第 3 节提取。请另核统一封面、二三级标题和参考文献顺序。',{
        body:song(12),heading1:hei(14),reference:song(10.5),page:a4(2,2,2,2.5)
      }]
  ]);
  return catalog;
})();
if (typeof module!=='undefined') module.exports=globalThis.LunwenSchools;
