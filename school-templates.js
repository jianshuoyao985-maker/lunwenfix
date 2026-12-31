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

  // 新增学校时注册唯一编号、名称和返回独立规则的函数。预览和应用共用同一套规则。
  const catalog = [
    {id:'shnu', name:'上海师范大学', create:shnu}
  ];
  return catalog;
})();
if (typeof module!=='undefined') module.exports=globalThis.LunwenSchools;
