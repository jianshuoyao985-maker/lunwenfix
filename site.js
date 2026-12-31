/* 全站通用交互：启动视图切换、导航当前页标记、手机端底部使用窗口。
 * 与论文处理逻辑解耦，可被 index.html / privacy.html / disclaimer.html 共用。
 */
"use strict";
(() => {
  const $ = id => document.getElementById(id);

  const compliance = $('complianceBanner');
  if (compliance) {
    const message = $('complianceMessage'), compact = $('complianceCompact'), toggle = $('complianceToggle');
    const updateScrollPadding = () => {
      const height = Math.ceil(compliance.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--compliance-height', height + 'px');
    };
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      const collapsed = !message.hidden;
      message.hidden = collapsed;
      compact.hidden = !collapsed;
      compliance.classList.toggle('is-collapsed', collapsed);
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.textContent = collapsed ? '展开' : '收起';
      updateScrollPadding();
    });
    updateScrollPadding();
    if (window.ResizeObserver) new ResizeObserver(updateScrollPadding).observe(compliance);
    else window.addEventListener('resize', updateScrollPadding);
  }

  /* ---------- 启动开始界面 → 工具主界面（单页双视图，无路由） ---------- */
  const launch = $('launchView'), app = $('appView'), start = $('startJourney');
  const mobileTabs = $('mobileTabs');
  const visualViewport = window.visualViewport;
  function dockMobileTabs() {
    if (!visualViewport || mobileTabs.hidden || visualViewport.height <= 0) return;
    // Safari 的固定定位边界和实际可见区域可能不同。
    const bottom = (visualViewport.offsetTop + visualViewport.height) + 'px';
    if (mobileTabs.style.getPropertyValue('--mobile-viewport-bottom') === bottom) return;
    mobileTabs.style.setProperty('--mobile-viewport-bottom', bottom);
    mobileTabs.classList.add('visual-viewport-dock');
  }
  function showApp() {
    if (!launch || !app || !app.hidden) return;
    setMenu(false);
    markSection('#uploadPanel');
    launch.hidden = true;
    app.hidden = false;
    app.classList.add('view-entering');
    document.body.classList.add('tool-active');
    const skip = document.querySelector('.skip-link');
    if (skip) skip.setAttribute('href', '#mainContent');
    window.scrollTo(0, 0);
    app.querySelector('.intro h1').focus({preventScroll: true});
    if (mobileTabs) {
      window.LunwenMobileTabs?.setActive('uploadPanel');
      mobileTabs.hidden = false;
      dockMobileTabs();
    }
  }
  if (start) start.addEventListener('click', showApp);
  // 首次访问 / 刷新始终回到启动页，并回到顶部，避免浏览器恢复上次滚动位置。
  if (launch && app) {
    window.scrollTo(0, 0);
    window.addEventListener('pageshow', event => {if (event.persisted) window.scrollTo(0, 0);});
  }

  const nav=$('mainNav'), menu=$('toggleNav');
  const mobileHeader=window.matchMedia('(max-width: 880px)');
  function setMenu(open) {
    if (!menu || (menu.getAttribute('aria-expanded')==='true')===open) return;
    menu.setAttribute('aria-expanded',String(open));
    menu.setAttribute('aria-label',open?'关闭导航':'打开导航');
    menu.querySelector('use').setAttribute('href',open?'#icon-close-nav':'#icon-menu');
    nav.classList.toggle('is-open',open);
  }
  function markSection(target) {
    if (!nav) return;
    for(const link of nav.querySelectorAll('a')) {
      if(link.getAttribute('href')===target)link.setAttribute('aria-current',target==='./'?'page':'location');
      else link.removeAttribute('aria-current');
    }
  }
  function showHome() {
    if (!launch || !app) return;
    setMenu(false);
    if (!app.hidden) {
      app.hidden=true;launch.hidden=false;
      document.body.classList.remove('tool-active');
      app.classList.remove('view-entering');
      if(mobileTabs)mobileTabs.hidden=true;
      document.querySelector('.skip-link').setAttribute('href','#launchMain');
    }
    markSection('./');
    window.scrollTo(0,0);
    $('launchMain').focus({preventScroll:true});
  }
  function jumpTo(section) {
    const target=$(section);
    if(!target)return;
    const title=target.querySelector('h2,summary')||target;
    if(title.tagName!=='SUMMARY')title.tabIndex=-1;
    title.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    markSection('#'+section);
    window.LunwenMobileTabs?.setActive(section);
  }
  if (launch && app && nav) {
    menu.addEventListener('click',()=>{
      const open=menu.getAttribute('aria-expanded')!=='true';
      setMenu(open);
      if(open)Array.from(nav.querySelectorAll('a')).find(a=>a.getClientRects().length)?.focus({preventScroll:true});
    });
    mobileHeader.addEventListener('change',()=>setMenu(false));
    document.addEventListener('click',event=>{
      if (!event.target.closest('.main-header'))setMenu(false);
    });
    document.addEventListener('focusin',event=>{
      if (!event.target.closest('.main-header'))setMenu(false);
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape' && menu.getAttribute('aria-expanded')==='true'){
        setMenu(false);menu.focus();
      }
    });
    document.querySelectorAll('[data-home]').forEach(entry=>entry.addEventListener('click',event=>{
      if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      event.preventDefault();showHome();
    }));
    nav.addEventListener('click',event=>{
      const link=event.target.closest('a');
      if(!link)return;
      setMenu(false);
      const href=link.getAttribute('href');
      if(href.startsWith('#')) {event.preventDefault();jumpTo(href.slice(1));}
    });
    document.querySelectorAll('[data-step]').forEach(entry=>entry.addEventListener('click',()=>{
      showApp();jumpTo(entry.dataset.step);
    }));
    $('supportEntry').addEventListener('click',()=>{
      showApp();$('capabilityCard').open=true;jumpTo('capabilityCard');
    });
    const feedback=$('feedbackDialog'), email=$('feedbackEmail'), status=$('feedbackStatus');
    // Set the address and mail link together so edge HTML rewriting cannot separate them.
    email.value='1821123540@qq.com';
    $('writeFeedback').href='mailto:'+email.value+'?subject='+encodeURIComponent('论文 Fix 测试反馈');
    $('feedbackEntry').addEventListener('click',()=>{
      setMenu(false);
      status.textContent='';
      feedback.showModal();
    });
    $('closeFeedback').addEventListener('click',()=>feedback.close());
    email.addEventListener('click',()=>email.select());
    $('copyFeedback').addEventListener('click',async()=>{
      try {
        await navigator.clipboard.writeText(email.value);
        status.textContent='邮箱地址已复制。';
      } catch {
        if(!feedback.open)return;
        email.focus();email.select();
        status.textContent='已选中邮箱地址，请长按或使用复制快捷键。';
      }
    });
    const preview=$('formatPreview'),front=$('showPreview'),back=$('closePreview');
    function flip(open) {
      front.setAttribute('aria-expanded',String(open));
      front.parentElement.classList.add('has-turned');
      front.hidden=open;preview.hidden=!open;
      (open?back:front).focus({preventScroll:true});
    }
    front.addEventListener('click',()=>flip(true));
    back.addEventListener('click',()=>flip(false));
    preview.addEventListener('keydown',event=>{if(event.key==='Escape')flip(false);});
  }

  /* ---------- 导航当前页标记 ---------- */
  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  document.querySelectorAll('.topnav a, .footer-links a').forEach(link => {
    const href = (link.getAttribute('href') || '').split('#')[0];
    if(!href)return;
    const target = (href.split('/').pop() || 'index.html').toLowerCase();
    const current = target === page || (page === '' && target === 'index.html');
    if (current) link.setAttribute('aria-current', 'page');
  });

  /* ---------- 手机端专用使用窗口：底部步骤导航 ---------- */
  if (mobileTabs) {
    if (visualViewport) {
      let frame = 0;
      const requestDock = () => {
        if (frame || mobileTabs.hidden) return;
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          dockMobileTabs();
        });
      };
      visualViewport.addEventListener('resize', requestDock);
      visualViewport.addEventListener('scroll', requestDock, {passive:true});
      window.addEventListener('scroll', requestDock, {passive:true});
      window.addEventListener('resize', requestDock);
      window.addEventListener('pageshow', requestDock);
    }
    const buttons = Array.from(mobileTabs.querySelectorAll('[data-mobile-target]'));
    const mobileRun = $('mobileRun'), run = $('inspect') || $('run');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const setActive = targetId => {
      if(!app.hidden && ['uploadPanel','chatPanel','formatPanel'].includes(targetId))markSection('#'+targetId);
      if (mobileRun) {
        if (targetId==='auditPanel')mobileRun.setAttribute('aria-current','true');
        else mobileRun.removeAttribute('aria-current');
      }
      buttons.forEach(button => {
        const active = button.dataset.mobileTarget === targetId;
        button.classList.toggle('is-active', active);
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
    };
    const go = targetId => {
      const target = document.getElementById(targetId);
      if (!target) return;
      if (target.hidden) {
        if (targetId === 'result') {
          setActive('formatPanel');
          const anchor = $('run') || $('formatPanel');
          if (anchor) anchor.scrollIntoView({behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center'});
          const status = $('status');
          if (status) {
            status.textContent = '还没有生成结果，请先确认格式并点击“生成排版文件”。';
            status.classList.remove('error');
          }
        }
        return;
      }
      const heading = target.querySelector('h2');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({preventScroll: true});
      }
      target.scrollIntoView({behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start'});
      setActive(targetId);
    };
    buttons.forEach(button => button.addEventListener('click', () => go(button.dataset.mobileTarget)));
    if (mobileRun && run) {
      const syncRun = () => {
        mobileRun.disabled = run.disabled;
        const busy = /正在整理|正在体检/.test(run.textContent);
        const label = mobileRun.querySelector('.mobile-tab-label');
        if (label) label.textContent = busy ? '处理中' : run.id==='inspect'?'体检':'生成';
        mobileRun.classList.toggle('is-active', busy);
      };
      new MutationObserver(syncRun).observe(run, {attributes:true, childList:true, subtree:true, characterData:true});
      syncRun();
      mobileRun.addEventListener('click', () => {
        if(mobileRun.disabled)return;
        if($('auditPanel') && !$('auditPanel').hidden && !$('message').value.trim())go('auditPanel');
        else run.click();
      });
    }
    const result = $('result');
    if (result) new MutationObserver(() => {if (!result.hidden) setActive('result');}).observe(result, {attributes:true, attributeFilter:['hidden']});
    // 供论文处理逻辑在生成完成后同步手机端底栏状态。
    window.LunwenMobileTabs = {setActive};
  }

  /* ---------- 文档损坏等未捕获异常的统一友好提示 ---------- */
  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason && (event.reason.message || String(event.reason));
    if (reason && /memory|allocation|out of memory/i.test(reason)) {
      event.preventDefault();
      const status = $('status');
      if (status) {
        status.textContent = '浏览器内存不足，处理已中止。请关闭其他标签页、拆分文档或更换浏览器后重试。';
        status.classList.add('error');
      }
    }
  });
})();
