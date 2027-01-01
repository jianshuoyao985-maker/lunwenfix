"use strict";
// Each school owns its values. Changes to the generic presets must not change a saved template.
globalThis.LunwenSchools = (() => {
  function shnu() {
    const paragraph = (options = {}) => ({
      enabled:true, font:'宋体', latin_font:'Times New Roman', size:12, align:'both',
      bold:null, line:{mode:'multiple', value:1.5}, first_line:2, space_before:0, space_after:0,
      ...options
    });
    const heading = (size, align, before) => paragraph({
      font:'黑体', size, bold:true, align, first_line:0, space_before:before, space_after:6
    });
    const small = (options = {}) => paragraph({
      size:10.5, line:{mode:'multiple', value:1}, first_line:0, align:'center', ...options
    });
    return {
      mode:'full', selected:{},
      sections:{
        body:paragraph(), heading1:heading(16,'center',12), heading2:heading(14,'left',6),
        heading3:heading(12,'left',6), abstract:paragraph(), englishAbstract:paragraph(),
        reference:small({align:'left', hanging:2}), caption:small(), tableCaption:small(),
        keyword:paragraph({align:'left', first_line:0}), table:small({enabled:false, align:'left'})
      },
      page:{paper:'keep', top_cm:2.54, bottom_cm:2.54, left_cm:3.17, right_cm:3.17, header_cm:null, footer_cm:null, gutter_cm:null}
    };
  }

  // Only explicitly sourced properties are included. No missing values inherit a generic preset.
  const multiple=value=>({mode:'multiple',value});
  const heading=(size,align='left',font='黑体')=>({font,size,align,first_line:0});
  const latin='Times New Roman';
  function entry(id,name,variant,source,note,spec) {
    return {id,name,variant,source,note,version:1,create(){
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
    {id:'shnu',name:'上海师范大学',variant:'原版参考参数',version:1,create:shnu,
      note:'保留首版用户提供的参数，未核实学院、年份或校方出处。请与当年学院文件核对。'},
    entry('shnu-english-2025','上海师范大学','外国语学院 · 英语本科 · 2025 修订',
      'https://waiyu.shnu.edu.cn/_upload/article/files/9b/b8/6ea620224f26b687a04c2e62f9eb/1200d566-ea78-43e1-a59d-c23881576d37.pdf',
      '按第七、八节及文献要求提取。正文标题左对齐，文献取消悬挂缩进。请另核摘要标题、章间空行和英文夹注。',{
      body:{latin_font:latin,size:12,line:multiple(1.5)},heading1:englishHeading(16),heading2:englishHeading(14),heading3:englishHeading(12),
      reference:{latin_font:latin,size:12,hanging:0}
    }),
    entry('scnu-master','华南师范大学','硕士 · 2024 公开文件',
      'https://statics.scnu.edu.cn/pics/zhx/2024/0605/1717559104371826.pdf#page=8',
      '提取第 2.2、2.3 节中的文字和页眉页脚距离。请另核行距、页眉文字和摘要页码。',{
      body:{font:'宋体',latin_font:latin,size:12,first_line:2,align:'both'},
      heading1:{font:'黑体',size:18,align:'center'},heading2:heading(15),heading3:heading(14),
      caption:{font:'黑体',size:12,align:'center'},tableCaption:{font:'黑体',size:12,align:'center'},
      page:{header_cm:1.5,footer_cm:1.5}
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
    entry('lntu-law-2024','辽宁工程技术大学','公共管理与法学院 · 本科 · 2024',
      'https://gfxy.lntu.edu.cn/info/1222/2157.htm',
      '限该学院 2024 版。按正文层级、题注与版面条款提取。标题段前段后以行为单位，需在 Word 中另核。',{
      heading1:heading(18),heading2:heading(15),heading3:heading(14),
      caption:{font:'宋体',size:10.5,align:'center'},tableCaption:{font:'宋体',size:10.5,align:'center'},
      page:{paper:'A4',top_cm:2.5,bottom_cm:2.5,left_cm:2.5,right_cm:2,header_cm:1.5,footer_cm:1.75}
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
  return catalog;
})();
if (typeof module!=='undefined') module.exports=globalThis.LunwenSchools;
