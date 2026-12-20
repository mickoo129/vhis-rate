/* 自願醫保保費規劃 — 介面 */
(function () {
  'use strict';
  const DATA = window.VHIS_DATA;
  const C = window.VHISCalc;
  const $ = (id) => document.getElementById(id);

  const DEFAULTS = { g: 'M', a: 30, p: 'supreme', o: 'advance-8000', s: 60, e: 90, br: 0.1, pr: 6, py: 5, inf: 0, m: 'annual', tax: '0', levy: 0, fm: 'plan', calc: 'need', ms: 2000, x: '', cons: 0, cd: 1.5 };
  const consOn = () => !!state.cons && state.pr > 0;
  const consRate = () => Math.max(0, Math.round((state.pr - state.cd) * 100) / 100);
  const planRateUsed = () => (consOn() ? consRate() : state.pr);
  // 分類顏色跟 MKPA 色盤：銀行儲蓄 1 藍、儲蓄計劃 6 金、自行繳付 7 灰藍；保費紅色係「要付錢」，保留
  const COLORS = { premium: '#b3261e', prep: '#6F7377', table: '#1D2B2A', bank: '#3072D4', plan: '#C29323' };

  // ---------- 格式 ----------
  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const money = (v) => 'HK$' + nf.format(Math.round(v));
  const pct = (v, d = 1) => (v * 100).toFixed(d).replace(/\.0+$/, '') + '%';
  const wan = (v) => {
    const a = Math.abs(v);
    if (a >= 10000) return '$' + (v / 10000).toFixed(a >= 1e6 ? 0 : a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '萬';
    return '$' + nf.format(v);
  };
  const dateZh = (iso) => {
    if (!iso) return '未知';
    const [y, m, d] = iso.split('-').map(Number);
    return `${y} 年 ${m} 月 ${d} 日`;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- 狀態（同步去網址，方便分享） ----------
  let state = readHash();
  // 一步步顯示供款柱（唔入網址；列印時全部顯示）
  const story = { bank: false, plan: false, delay: false };
  // 分享連結帶 show=1：客人自己打開時唔使逐格撳，一開就全部顯示
  const sharedOpen = () => new URLSearchParams(location.hash.slice(1)).get('show') === '1';
  if (sharedOpen()) story.bank = story.plan = story.delay = true;

  function readHash() {
    const s = { ...DEFAULTS };
    try {
      const q = new URLSearchParams(location.hash.slice(1));
      for (const k of Object.keys(DEFAULTS)) {
        if (!q.has(k)) continue;
        const v = q.get(k);
        s[k] = typeof DEFAULTS[k] === 'number' ? Number(v) : v;
      }
    } catch (e) { /* 用預設 */ }
    if (!DATA.products[s.p]) s.p = DEFAULTS.p;
    return s;
  }
  function writeHash() {
    const q = new URLSearchParams();
    for (const k of Object.keys(DEFAULTS)) q.set(k, state[k]);
    try { history.replaceState(null, '', '#' + q.toString()); } catch (e) { /* ignore */ }
  }

  const product = () => DATA.products[state.p];
  const MAX_PLANS = 3;
  // 加多嘅計劃：網址入面用「產品~選項,產品~選項」
  function extraList() {
    return String(state.x || '').split(',').filter(Boolean).map((t) => {
      const [productId, optionId] = t.split('~');
      const p = DATA.products[productId];
      if (!p) return null;
      return { productId, optionId: p.options.some((o) => o.id === optionId) ? optionId : p.options[0].id };
    }).filter(Boolean).slice(0, MAX_PLANS - 1);
  }
  const setExtra = (list) => { state.x = list.map((pl) => `${pl.productId}~${pl.optionId}`).join(','); };
  const allPlans = () => [{ productId: state.p, optionId: state.o }, ...extraList()];
  const maxAgeAll = () => Math.max(...allPlans().map((pl) => DATA.products[pl.productId].maxAge));
  const planName = (pl) => {
    const p = DATA.products[pl.productId];
    const o = p.options.find((x) => x.id === pl.optionId) || p.options[0];
    return `${p.short.split('（')[0]} · ${o.label}`;
  };
  function optionsHtml(p) {
    const groups = [];
    for (const o of p.options) {
      let g = groups.find((x) => x.name === o.group);
      if (!g) groups.push((g = { name: o.group, items: [] }));
      g.items.push(o);
    }
    return groups.length === 1
      ? groups[0].items.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join('')
      : groups.map((g) => `<optgroup label="${esc(g.name)}">${g.items.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join('')}</optgroup>`).join('');
  }
  const productsHtml = () => Object.entries(DATA.products).map(([id, p]) => `<option value="${id}">${esc(p.short)}</option>`).join('');

  function renderExtraPlans() {
    const list = extraList();
    $('planNo1').textContent = list.length ? '第 1 份計劃' : '計劃';
    $('extraPlans').innerHTML = list.map((pl, i) => `<div class="plan-box" data-i="${i}">
        <div class="plan-box__head"><span>第 ${i + 2} 份計劃</span><button type="button" class="plan-box__del" data-del="${i}" aria-label="移除第 ${i + 2} 份計劃">✕ 移除</button></div>
        <label class="field"><span class="label">產品</span><select data-k="p">${productsHtml()}</select></label>
        <label class="field"><span class="label">計劃選項</span><select data-k="o">${optionsHtml(DATA.products[pl.productId])}</select></label>
      </div>`).join('');
    $('extraPlans').querySelectorAll('.plan-box').forEach((box) => {
      const pl = list[Number(box.dataset.i)];
      box.querySelector('[data-k="p"]').value = pl.productId;
      box.querySelector('[data-k="o"]').value = pl.optionId;
    });
    $('addPlan').hidden = list.length >= MAX_PLANS - 1;
  }

  // ---------- 選單 ----------
  function fillAges(sel, from, to, value) {
    const max = maxAgeAll();
    let html = '';
    for (let a = from; a <= to; a++) html += `<option value="${a}">${a} 歲${a === max && max >= 121 ? '或以上' : ''}</option>`;
    sel.innerHTML = html;
    sel.value = String(Math.min(Math.max(value, from), to));
    return Number(sel.value);
  }

  function fillProducts() {
    $('product').innerHTML = productsHtml();
  }

  function fillOptions() {
    const p = product();
    $('option').innerHTML = optionsHtml(p);
    if (!p.options.some((o) => o.id === state.o)) state.o = p.options[0].id;
    $('option').value = state.o;
  }

  function syncAges() {
    const max = maxAgeAll();
    state.a = fillAges($('currentAge'), 0, max, state.a);
    state.s = fillAges($('startAge'), state.a, max, state.s);
    state.e = fillAges($('endAge'), state.s, max, state.e);
  }

  function rove() {
    document.querySelectorAll('[role=radiogroup]').forEach((g) => {
      const bs = [...g.querySelectorAll('[role=radio]')];
      const on = bs.find((b) => b.getAttribute('aria-checked') === 'true' && !b.disabled) || bs.find((b) => !b.disabled);
      bs.forEach((b) => (b.tabIndex = b === on ? 0 : -1));
    });
  }
  document.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('[role=radiogroup] [role=radio]');
    if (!b || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const bs = [...b.closest('[role=radiogroup]').querySelectorAll('[role=radio]:not([disabled])')];
    const i = bs.indexOf(b) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
    const nb = bs[(i + bs.length) % bs.length];
    e.preventDefault();
    const g = nb.closest('[role=radiogroup]');
    nb.click();
    // 撳完可能重畫咗掣（例如保守情景），揀返同一個值嘅掣嚟 focus
    const again = (g.isConnected ? g : document).querySelector(`[role=radio][data-value="${nb.dataset.value}"]`) || nb;
    again.focus();
  });

  function setSeg(id, value) {
    $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === value)));
  }

  function syncControls() {
    $('product').value = state.p;
    fillOptions();
    renderExtraPlans();
    syncAges();
    setSeg('genderSeg', state.g);
    setSeg('modeSeg', state.m);
    setSeg('calcSeg', state.calc);
    $('msWrap').hidden = state.calc !== 'fixed';
    if (document.activeElement !== $('monthlySaving')) $('monthlySaving').value = state.ms;
    $('ageRangeLabel').textContent = state.calc === 'fixed' ? '由幾歲開始用儲蓄交保費，目標支付至幾歲' : '想用儲蓄交保費的年齡';
    setSeg('delayTabs', state.fm);
    $('bankRate').value = state.br;
    $('planRate').value = state.pr;
    $('planYears').value = state.py;
    $('consDrop').value = state.cd;
    $('inflation').value = state.inf;
    $('taxRate').value = state.tax;
    $('levy').checked = !!state.levy;
    const p = product();
    const ids = [...new Set(allPlans().map((pl) => pl.productId))];
    const hint = [`保費表生效日期：${ids.map((id) => `${ids.length > 1 ? DATA.products[id].short.split('（')[0] + ' ' : ''}${dateZh(DATA.products[id].effective)}`).join('、')}`];
    if (p.maxIssueAge != null) hint.push(`投保年齡 0–${p.maxIssueAge} 歲，${p.maxIssueAge + 1} 歲或以上只適用於續保`);
    hint.push(ids.length > 1 ? '多份計劃的保費會逐年合併計算' : String(p.maxAgeNote || '').replace(/(\d)(歲)/g, '$1 $2').replace(/([\u4e00-\u9fff])(\d)/g, '$1 $2'));
    if (ids.some((id) => DATA.products[id].supplementary)) hint.push('晉逸是附加保障，需附加於其他醫保計劃；這裡只計附加保障本身的保費');
    $('productHint').textContent = hint.join('。') + '。';
    $('bankRateOut').textContent = pct(state.br / 100);
    $('planRateOut').textContent = pct(state.pr / 100);
    $('consDropOut').textContent = `−${state.cd}%`;
    // 保守情景掣（故事區同「要儲幾多」兩個位，同一個設定）
    const canCons = state.pr > 0;
    document.querySelectorAll('[data-cons]').forEach((seg) => {
      seg.innerHTML = `<button type="button" role="radio" data-value="0" aria-checked="${!consOn()}">假設 ${pct(state.pr / 100)}</button>`
        + `<button type="button" role="radio" data-value="1" aria-checked="${consOn()}" ${canCons ? '' : 'disabled title="假設回報已經是 0%"'}>保守情景 ${pct(consRate() / 100)}<span class="cons-d">（−${state.cd}%）</span></button>`;
    });
    $('consHint').hidden = !consOn();
    $('consHint').textContent = !consOn() ? '' : state.calc === 'fixed'
      ? `已開啟保守情景：儲蓄計劃按 ${pct(consRate() / 100)} 計（假設回報 ${pct(state.pr / 100)} 減 ${state.cd}%），看一下足夠支付至幾歲。`
      : `已開啟保守情景：每月供款仍按 ${pct(state.pr / 100)} 計，另外看一下回報減 ${state.cd}%（${pct(consRate() / 100)}）時足夠支付至幾歲。`;
    // 進階設定收埋時都見到而家用緊嘅數
    $('advSummary').textContent = `銀行 ${pct(state.br / 100)} · 儲蓄計劃 ${pct(state.pr / 100)}${consOn() ? `（保守 ${pct(consRate() / 100)}）` : ''}、供 ${state.py} 年 · 保費表每年額外加價 ${pct(state.inf / 100)} · ${C.PAYMENT_MODES[state.m].label}`;
    $('planYearsOut').textContent = `${state.py} 年`;
    $('inflationOut').textContent = pct(state.inf / 100);
  }

  // ---------- 事件 ----------
  let raf = 0;
  function changed() {
    syncControls();
    writeHash();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  }

  function bind() {
    $('product').addEventListener('change', (e) => { state.p = e.target.value; changed(); });
    $('option').addEventListener('change', (e) => { state.o = e.target.value; changed(); });
    $('addPlan').addEventListener('click', () => {
      const list = extraList();
      if (list.length >= MAX_PLANS - 1) return;
      const used = new Set(allPlans().map((pl) => pl.productId));
      const pid = ['lite', 'first', 'supreme', 'standard'].find((id) => !used.has(id)) || 'lite';
      list.push({ productId: pid, optionId: DATA.products[pid].options[0].id });
      setExtra(list);
      changed();
    });
    $('extraPlans').addEventListener('click', (e) => {
      const del = e.target.closest('[data-del]');
      if (!del) return;
      const list = extraList();
      list.splice(Number(del.dataset.del), 1);
      setExtra(list);
      changed();
    });
    $('extraPlans').addEventListener('change', (e) => {
      const box = e.target.closest('.plan-box');
      if (!box) return;
      const list = extraList();
      const pl = list[Number(box.dataset.i)];
      if (e.target.dataset.k === 'p') { pl.productId = e.target.value; pl.optionId = DATA.products[pl.productId].options[0].id; }
      else pl.optionId = e.target.value;
      setExtra(list);
      changed();
    });
    $('currentAge').addEventListener('change', (e) => {
      const old = state.a;
      state.a = Number(e.target.value);
      // 如果之前係即刻用儲蓄交，跟住一齊郁
      if (state.s === old) state.s = state.a;
      changed();
    });
    $('startAge').addEventListener('change', (e) => { state.s = Number(e.target.value); changed(); });
    $('endAge').addEventListener('change', (e) => { state.e = Number(e.target.value); changed(); });
    $('monthlySaving').addEventListener('input', (e) => { state.ms = Math.max(0, Number(e.target.value) || 0); changed(); });
    $('levy').addEventListener('change', (e) => { state.levy = e.target.checked ? 1 : 0; changed(); });
    $('taxRate').addEventListener('change', (e) => { state.tax = e.target.value; changed(); });
    for (const [id, key] of [['bankRate', 'br'], ['planRate', 'pr'], ['planYears', 'py'], ['inflation', 'inf'], ['consDrop', 'cd']]) {
      $(id).addEventListener('input', (e) => { state[key] = Number(e.target.value); changed(); });
    }
    for (const [id, key] of [['genderSeg', 'g'], ['modeSeg', 'm'], ['delayTabs', 'fm'], ['calcSeg', 'calc']]) {
      $(id).addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (key === 'calc' && b.dataset.value === 'fixed' && state.calc !== 'fixed' && lastR && lastR.plan.feasible) {
          state.ms = Math.max(100, Math.round(lastR.plan.monthly / 100) * 100); // 由「要儲多少」嘅答案開始，再自己加減
        }
        state[key] = b.dataset.value;
        changed();
      });
    }
    const newClient = () => {
      state = { ...DEFAULTS };
      story.bank = story.plan = story.delay = false;
      $('advBox').open = false;
      changed();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast('已清除設定，可以輸入新客人資料');
    };
    $('resetBtn').addEventListener('click', newClient);
    $('newClientBtn').addEventListener('click', newClient);
    $('printBtn').addEventListener('click', () => window.print());
    document.querySelectorAll('.step').forEach((btn) => btn.addEventListener('click', () => {
      const el = $(btn.dataset.for);
      if (btn.dataset.dir === '1') el.stepUp(); else el.stepDown();
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }));
    // 列印：圖表按 A4 闊度重新畫，印完還原
    const printW = 680;
    let storyBefore = null;
    window.addEventListener('beforeprint', () => {
      storyBefore = { ...story };
      printing = true;
      Object.assign(story, { bank: true, plan: true, delay: true });
      render();
      $('printMeta').textContent = `列印日期：${dateZh(new Date().toISOString().slice(0, 10))}　·　只供規劃參考，並非保險公司文件`;
      Object.values(charts).forEach((c) => c.resize(printW, Math.round(printW * (c.canvas.id === "premiumChart" ? (premiumLabels.some((x) => x.row === 'bottom') ? 0.4 : 0.34) : 0.32))));
    });
    window.addEventListener('afterprint', () => {
      printing = false;
      if (storyBefore) { Object.assign(story, storyBefore); storyBefore = null; render(); }
      Object.values(charts).forEach((c) => c.resize());
    });
    $('copyLink').addEventListener('click', copyLink);
    document.addEventListener('click', (e) => {
      const gf = e.target.closest('[data-goto-field]');
      if (gf) {
        const el = $(gf.dataset.gotoField);
        if (el) { el.closest('.field, .group').scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => el.focus({ preventScroll: true }), 400); }
        return;
      }
      if (e.target.closest('[data-goto-delay]')) {
        if (!story.delay) { story.delay = true; render(); }
        $('secDelay').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (e.target.closest('[data-goto-infl]')) {
        $('advBox').open = true;
        $('inflation').closest('.field').scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => $('inflation').focus({ preventScroll: true }), 400);
        return;
      }
      const btn = e.target.closest('[data-cons] button');
      if (!btn || btn.disabled) return;
      state.cons = Number(btn.dataset.value);
      changed();
    });
    $('story').addEventListener('click', (e) => {
      const all = e.target.closest('.story__all');
      if (all) {
        const on = !(story.bank && story.plan && story.delay);
        Object.assign(story, { bank: on, plan: on, delay: on });
        render();
        return;
      }
      const btn = e.target.closest('.story__btn');
      if (!btn || btn.disabled) return;
      story[btn.dataset.step] = !story[btn.dataset.step];
      render();
    });
    // 頂部第 2–4 格：未打開就撳一下打開（唔跳去下面），打開咗就跳去詳細內容
    document.querySelectorAll('.kpi[data-step]').forEach((tile) => tile.addEventListener('click', (e) => {
      const k = tile.dataset.step;
      const btn = document.querySelector(`.story__btn[data-step="${k}"]`);
      if (!story[k]) {
        e.preventDefault();
        if (btn && btn.disabled) return;
        story[k] = true;
        render();
      }
    }));
    // 頁內連結（頂部 4 格、「看結果」）：只捲去嗰個位置，唔改網址。
    // 網址 # 後面係成個方案嘅設定，如果俾 #secSave 呢類連結蓋咗，就會讀返預設值，客人資料全部重設。
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || e.defaultPrevented) return;
      const el = document.getElementById(a.getAttribute('href').slice(1));
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  // 分享呢個方案（MKPA 標準）：手機彈分享選單，電腦複製連結。網址 # 後面已經有全部設定，冇客人姓名。
  async function copyLink() {
    const url = location.href.split('#')[0] + location.hash + '&show=1';
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: document.title, url }); return; } catch (e) { return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('已複製連結，客人撳開會見到同一個方案');
    } catch (e) {
      window.prompt('複製呢條連結：', url);
    }
  }
  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
  }

  // ---------- 計算 ----------
  function inputs() {
    return {
      productId: state.p,
      extraPlans: extraList(),
      optionId: state.o,
      gender: state.g,
      currentAge: state.a,
      startAge: state.s,
      endAge: state.e,
      inflation: state.inf / 100,
      levy: state.levy ? 0.001 : 0,
      mode: state.m,
      bankRate: state.br / 100,
      planRate: (state.calc === 'fixed' ? planRateUsed() : state.pr) / 100, // 要儲幾多：供款照假設回報計，保守情景另外睇足夠支付至幾歲
      planYears: state.py,
      taxRate: Number(state.tax),
      calc: state.calc,
      monthlySaving: state.ms,
    };
  }

  let lastR = null; // 最近一次「要儲多少」嘅結果（轉去每月定額時用嚟填金額）
  function render() {
    const inp = inputs();
    const errs = C.validateInputs(DATA, inp);
    if (inp.calc === 'fixed' && !(inp.monthlySaving > 0)) errs.push('請輸入每月儲多少');
    if (errs.length) {
      $('errors').hidden = false;
      $('errors').innerHTML = `<ul>${errs.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`;
      $('resultBody').hidden = true;
      return;
    }
    let r;
    try {
      r = C.summarize(DATA, inp);
    } catch (e) {
      $('errors').hidden = false;
      $('errors').textContent = '計算出錯：' + e.message;
      $('resultBody').hidden = true;
      return;
    }
    r.cons = consCheck(inp, r);
    if (inp.calc !== 'fixed') lastR = r;
    $('errors').hidden = true;
    $('resultBody').hidden = false;
    renderCombo(inp, r);
    renderClient(inp, r);
    renderKpis(inp, r);
    renderFuture(inp, r);
    renderCompare(inp, r);
    renderDelay(inp, r);
    renderDetail(inp, r);
    renderAssumptions(inp, r);
    rove();
    announce(inp, r);
  }

  // 讀屏：只讀一句重點（唔好每次改設定就由頭讀晒成版結果）；停手 0.8 秒先讀
  let announceTimer = null;
  function announce(inp, r) {
    const reach = (x) => (x.feasible ? `支付至 ${reachText(x, maxAgeAll())}` : '不適用');
    let t = `${inp.startAge} 至 ${inp.endAge} 歲總保費 ${money(r.totalPayable)}。`;
    if (inp.calc === 'fixed') {
      t += `每月儲 ${money(inp.monthlySaving)}：銀行${reach(r.fixed[0].bank)}，儲蓄計劃${reach(r.fixed[0].plan)}。`;
    } else {
      if (r.bank.feasible) t += `銀行：${r.bank.depositFrom} 至 ${r.bank.depositTo} 歲每月要儲 ${money(r.bank.monthly)}。`;
      if (r.plan.feasible) t += `儲蓄計劃：${r.plan.depositFrom} 至 ${r.plan.depositTo} 歲每月要儲 ${money(r.plan.monthly)}。`;
    }
    $('premiumChart').setAttribute('aria-label', `逐年保費圖：${t}每年數字見下面「逐年保費明細」表。`);
    $('balanceChart').setAttribute('aria-label', '儲蓄戶口餘額圖：銀行與儲蓄計劃的戶口餘額隨年齡變化，每年數字見「逐年保費明細」表。');
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => { if ($('srStatus').textContent !== t) $('srStatus').textContent = t; }, 800);
  }

  // 遲儲嘅代價喺保守情景下：每月要由幾多加到幾多
  // 保守情景比較時，兩行都要寫明用咩回報計
  const planTagBase = (inp) => `儲蓄計劃（假設 ${pct(inp.planRate)}）`;
  const planTagCons = (inp, c) => `儲蓄計劃（保守 ${pct(c.rate)}，要支付至 ${inp.endAge} 歲）`;
  const consUp = (c, i) => { const a = c.scen[0], b = c.scen[i]; return a && b && a.feasible && b.feasible ? { a, b, up: b.monthly - a.monthly } : null; };
  // 保守情景（要儲幾多模式）：同樣每月供款，回報減 1.5% 足夠支付至幾歲；想交足要儲幾多
  function consCheck(inp, r) {
    if (!consOn() || inp.calc === 'fixed' || !r.plan.feasible) return null;
    const lo = { ...inp, planRate: consRate() / 100 };
    const fx = C.summarize(DATA, { ...lo, calc: 'fixed', monthlySaving: r.plan.monthly }).fixed[0].plan;
    const lowS = C.summarize(DATA, lo);
    // scen：保守情景下，每個開始年齡要每月儲幾多先交足（俾「遲儲嘅代價」用）
    return { rate: consRate() / 100, fx, need: lowS.plan, scen: lowS.scenarios.map((s) => s.plan) };
  }
  const consReach = (inp, c) => `同樣每月 ${money(c.fx.monthly)} 足夠支付至 <b class="${c.fx.reachesTarget ? 'good' : 'bad'}">${reachText(c.fx, maxAgeAll())}</b>（目標 ${inp.endAge} 歲）`;

  // 年齡升幅 + 額外加價 = 合共
  function ageGrowth(r, inp) {
    const n = inp.endAge - inp.currentAge;
    const a = r.rows[0].table, b = r.rows[r.rows.length - 1].table;
    return n > 0 && a > 0 ? Math.pow(b / a, 1 / n) - 1 : 0;
  }
  function renderCombo(inp, r) {
    const ag = ageGrowth(r, inp);
    const total = (1 + ag) * (1 + inp.inflation) - 1;
    const f = (v) => (v * 100).toFixed(1) + '%';
    $('inflationCombo').innerHTML = `<span>年齡升幅平均 <b>${f(ag)}</b></span><span>＋ 額外加價 <b>${f(inp.inflation)}</b></span><span class="combo__eq">≈ 合共每年 <b>${f(total)}</b></span>`;
  }

  const plansLabel = () => allPlans().map(planName).join(' ＋ ');
  const modeInfo = () => C.PAYMENT_MODES[state.m];

  function renderClient(inp, r) {
    const ps = allPlans().map((pl) => DATA.products[pl.productId]);
    const tags = [
      [`${ps.some((x) => x.gendered) ? (inp.gender === 'M' ? '男' : '女') + ' · ' : ''}現時 ${inp.currentAge} 歲`, 'currentAge'],
      // 多份計劃：每份一粒摘要，唔使擠喺同一粒入面分兩行
      ...allPlans().map((pl, i) => [(i ? '＋ ' : '') + planName(pl), i ? 'extraPlans' : 'product']),
      [inp.calc === 'fixed'
        ? `每月儲 ${money(inp.monthlySaving)} · 目標 ${inp.startAge}–${inp.endAge} 歲用儲蓄交保費`
        : `目標 ${inp.startAge}–${inp.endAge} 歲用儲蓄交保費（${r.coverYears} 年）`, inp.calc === 'fixed' ? 'monthlySaving' : 'startAge'],
    ];
    let warn = '';
    const issue = Math.min(...ps.map((x) => (x.maxIssueAge == null ? 999 : x.maxIssueAge)));
    if (issue < 999 && inp.currentAge > issue)
      warn = `<span class="tag tag--warn">${inp.currentAge} 歲只適用於續保，不可以新投保</span>`;
    // 撳一下跳返去改嗰個設定（手機特別有用）
    $('clientLine').innerHTML = tags.map(([t, id, html]) => `<button type="button" class="tag tag--go" data-goto-field="${id}" title="撳一下修改">${html ? t : esc(t)}</button>`).join('') + warn;
  }

  // 總保費旁邊講清楚有冇計醫療通脹（撳「調整」打開進階設定）
  // 總保費係用現行保費表逐年加埋：講明係今日嘅價錢，將來保費表調整後實際保費會唔同（生效日期只寫喺「計算假設」）
  const inflTag = (inp) => `<em class="infl-tag${inp.inflation > 0 ? ' infl-tag--on' : ''}">${inp.inflation > 0
    ? `按宏利現行保費表計算，另加每年 ${pct(inp.inflation)} 調整`
    : `按宏利現行保費表計算；將來保費表調整後，實際保費會不同`}<button type="button" class="infl-tag__go no-print" data-goto-infl>調整</button></em>`;

  // 短句分段：每段當一個整體換行，唔會淨係得最尾一兩個字跌落下一行
  const nw = (s) => `<span class="nw">${s}</span>`;

  function renderKpis(inp, r) {
    const now = r.now;
    const mode = modeInfo();
    // 1 總共要交幾多保費
    $('kTotal').innerHTML = money(r.totalPayable);
    const s1 = [nw(`${inp.startAge}–${inp.endAge} 歲，共 ${r.coverYears} 年`) + nw(inp.inflation > 0 ? `（按現行保費表，另加每年 ${pct(inp.inflation)} 調整）` : '（按現行保費表計算）')];
    s1.push(nw(`今年保費 <b>${money(now.payable)}</b>`) + nw(`（${state.m !== 'annual' ? `${mode.label}每期 ${money(now.perInstalment)}` : `約每月 ${money(now.payable / 12)}`}）`));
    if (inp.taxRate > 0) s1.push(`今年扣稅慳 ${money(r.tax.saved)}`);
    $('kTotalSub').innerHTML = s1.join('<br>');

    const f = focus(r);
    $('kBankTag').textContent = pct(inp.bankRate);
    $('kPlanTag').textContent = pct(inp.planRate) + (consOn() && inp.calc === 'fixed' ? ' 保守' : '');
    $('kBankTitle').textContent = inp.calc === 'fixed' ? '銀行支付至幾歲' : '銀行要如何儲';
    $('kPlanTitle').textContent = inp.calc === 'fixed' ? '儲蓄計劃支付至幾歲' : '儲蓄計劃要如何儲';
    if (inp.calc === 'fixed') return renderKpisFixed(inp, r, f);

    // 2 + 3 銀行 / 儲蓄計劃
    const b = r.bank, pl = r.plan;
    if (b.feasible) {
      $('kBank').innerHTML = `${money(b.monthly)}<small> / 月</small>`;
      $('kBankSub').innerHTML = `${nw(`儲 ${b.years} 年`)}${nw(`（${b.depositFrom}–${b.depositTo} 歲）`)}<br>${nw('總共付出')} ${nw(`<b>${money(b.totalOutlay)}</b>`)}`;
    } else {
      $('kBank').innerHTML = '<small>不適用</small>';
      $('kBankSub').innerHTML = '立即要用儲蓄交保費，<br>沒有時間預先儲錢';
    }
    $('kPlan').innerHTML = `${money(pl.monthly)}<small> / 月</small>`;
    const s3 = [nw(`供 ${pl.years} 年`) + nw(`（${pl.depositFrom}–${pl.depositTo} 歲）`), `${nw('總共付出')} ${nw(`<b>${money(pl.totalOutlay)}</b>`)}`];
    if (b.feasible) {
      const dm = b.monthly - pl.monthly, dy = b.years - pl.years, dt = b.totalOutlay - pl.totalOutlay;
      const parts = [];
      if (Math.abs(dm) > 0.5) parts.push(`每月${dm > 0 ? '少' : '多'} ${money(Math.abs(dm))}`);
      if (dy !== 0) parts.push(`${dy > 0 ? '少' : '多'}儲 ${Math.abs(dy)} 年`);
      if (Math.abs(dt) > 0.5) parts.push(dt > 0 ? `總共節省 ${money(dt)}` : `總共多付 ${money(-dt)}`);
      if (parts.length) s3.push(`<span class="${dt > 0 ? 'good' : 'bad'}">${parts.map((x, i) => nw(`${i === 0 ? '比銀行' : ''}${x}${i < parts.length - 1 ? '、' : ''}`)).join('')}</span>`);
    }
    if (r.cons) {
      const c = r.cons;
      s3.push(`<span class="${c.fx.reachesTarget ? 'good' : 'bad'}">${nw(`保守情景 ${pct(c.rate)}：`)}${nw(`${c.fx.reachesTarget ? '' : '只'}足夠支付至 ${reachText(c.fx, maxAgeAll())}`)}</span>`);
    }
    $('kPlanSub').innerHTML = s3.join('<br>');
    renderDelayKpi(inp, r);
    gateKpis(inp, r);
  }

  // 第 4 格：銀行同儲蓄計劃都計
  function renderDelayKpi(inp, r) {
    const fixed = inp.calc === 'fixed';
    const list = fixed ? r.fixed : r.scenarios;
    const s5 = list[1];
    const maxAge = maxAgeAll();
    const ks = s5 ? ['bank', 'plan'].filter((k) => s5[k].feasible && list[0][k].feasible) : [];
    if (!ks.length) {
      $('kDelayTag').textContent = '';
      $('kDelay').innerHTML = `${money(r.peak.payable)}<small> / 年</small>`;
      $('kDelaySub').innerHTML = `沒有時間再遲。完全不儲的話，${r.peak.age} 歲時每年要自行繳付（約每月 <b>${money(r.peak.payable / 12)}</b>）`;
      return;
    }
    $('kDelayTag').textContent = `遲 ${s5.delay} 年`;
    $('kDelay').innerHTML = `<div class="kd">${ks.map((k) => {
      const base = list[0][k], d = s5[k];
      const nm = k === 'bank' ? '銀行' : '儲蓄計劃';
      const v = fixed
        ? `${reachShort(base, maxAge)} → <b>${reachShort(d, maxAge)}</b><small> 歲</small>`
        : `$${nf.format(Math.round(base.monthly))} → <b>$${nf.format(Math.round(d.monthly))}</b><small> / 月</small>`;
      return `<div class="kd__row kd__row--${k}"><span>${nm}</span><span class="kd__v">${v}</span></div>`;
    }).join('')}</div>`;
    const cu = !fixed && r.cons && ks.includes('plan') ? consUp(r.cons, 1) : null;
    $('kDelaySub').innerHTML = (fixed
      ? nw(`${s5.age} 歲才開始儲蓄，`) + nw(`同樣每月 ${money(inp.monthlySaving)}，`) + nw('可支付至的年齡') + (consOn() ? nw(`（儲蓄計劃按保守 ${pct(inp.planRate)}）`) : '')
      : nw(`${s5.age} 歲才開始儲蓄，`) + nw('每月要儲的錢') + (cu ? nw(`（儲蓄計劃按假設 ${pct(inp.planRate)}）`) : ''))
      + (cu ? `<br><span class="bad">${nw(`${planTagCons(inp, r.cons)}：`)}${nw(`${money(cu.a.monthly)} → ${money(cu.b.monthly)}`)}</span>` : '');
  }

  // 未撳嘅步驟唔顯示數字
  function gateKpis(inp, r) {
    const hide = (id, step, hint) => {
      const tile = $(id).closest('.kpi');
      tile.classList.toggle('kpi--locked', !story[step]);
      tile.setAttribute('aria-expanded', String(!!story[step])); // 連結唔支援 aria-pressed
      if (!story[step]) {
        $(id).innerHTML = `<span class="kpi__reveal">${{ bank: '看銀行儲法 ①', plan: '看儲蓄計劃儲法 ②', delay: '看遲儲相差多少 ③' }[step]}</span>`;
        $(id + 'Sub').innerHTML = hint;
      }
    };
    const fixed = inp.calc === 'fixed';
    hide('kBank', 'bank', fixed ? `每月儲 ${money(inp.monthlySaving)} 存入銀行，足夠支付至幾歲？` : '存入銀行，每月要儲多少、儲多久？');
    hide('kPlan', 'plan', fixed ? `每月儲 ${money(inp.monthlySaving)} 存入儲蓄計劃，足夠支付至幾歲？` : '用儲蓄計劃，每月要儲多少、儲多久？');
    hide('kDelay', 'delay', '遲幾年才開始儲蓄，相差多少？');
  }

  function renderKpisFixed(inp, r, f) {
    const fx = f.fx;
    const maxAge = maxAgeAll();
    const one = (id, res, need) => {
      if (!res.feasible) { $(id).innerHTML = '<small>不適用</small>'; $(id + 'Sub').innerHTML = '立即要用儲蓄交保費，<br>沒有時間預先儲錢'; return; }
      $(id).innerHTML = res.runOutAge == null || res.lastPaidAge >= res.withdrawFrom
        ? `交到 ${reachShort(res, maxAge)}<small> 歲</small>` : '<small>連一年保費也不足以支付</small>';
      const t = [nw(`每月 ${money(res.monthly)} × ${res.years} 年，`) + nw(`${res.withdrawFrom} 歲起交保費`)];
      if (res.reachesTarget) t.push(nw(`✓ 足夠支付至 ${inp.endAge} 歲，`) + nw(`仍剩 <b>${money(res.leftoverAtTarget)}</b>`));
      else {
        t.push(nw(`${res.runOutAge}–${inp.endAge} 歲要自行繳付`) + ' ' + nw(`<b>${money(res.shortfall)}</b>`));
        if (need.feasible) t.push(nw(`如要支付至 ${inp.endAge} 歲，`) + nw(`每月要儲 ${money(need.monthly)}`));
      }
      $(id + 'Sub').innerHTML = t.join('<br>');
    };
    one('kBank', r.fixed[0].bank, r.bank);
    one('kPlan', r.fixed[0].plan, r.plan);
    // 同樣每月供款：儲蓄計劃比銀行少供幾多年、本金少幾多
    const fb = r.fixed[0].bank, fp = r.fixed[0].plan;
    if (fb.feasible && fp.feasible && fb.years > fp.years && fb.principal - fp.principal > 0.5) {
      const dpay = fb.reachesTarget && fp.reachesTarget ? 0 : fp.paidYears - fb.paidYears;
      $('kPlanSub').innerHTML += `<br><span class="good">${nw(`比銀行少供 ${fb.years - fp.years} 年、`)}${nw(`本金少 ${money(fb.principal - fp.principal)}${dpay ? '，' : ''}`)}${dpay > 0 ? nw(`多支付 ${dpay} 年`) : dpay < 0 ? nw(`可支付年期少 ${-dpay} 年`) : ''}</span>`;
    }

    renderDelayKpi(inp, r);
    gateKpis(inp, r);
  }

  // 主要展示方案（銀行冇儲錢時間就自動用儲蓄計劃）
  function focus(r) {
    const inp = inputs();
    let kind = state.fm === 'bank' ? 'bank' : 'plan';
    let note = '';
    if (!r[kind].feasible) { note = '沒有時間預先儲錢，銀行方案不適用'; kind = 'plan'; }
    const fx = r.fixed ? r.fixed[0][kind] : null;
    const label = kind === 'plan' ? `儲蓄計劃 ${pct(inp.planRate)}` : `銀行 ${pct(inp.bankRate)}`;
    return { kind, label, note, fx, name: kind === 'plan' ? '儲蓄計劃' : '銀行' };
  }

  // 定數模式：目標期總保費拆做「供款期內自行繳付 / 儲蓄支付 / 錢用完自行繳付」
  // 要儲多少模式開咗保守情景：儲蓄計劃用「同樣供款、回報減 1.5%」嘅結果（後面可能錢用完）
  function fixedSplit(inp, r, f) {
    const fx = inp.calc === 'fixed' ? f.fx : (f.kind === 'plan' && r.cons ? r.cons.fx : null);
    if (!fx || !fx.feasible) return null;
    const sumR = (a, b) => r.rows.filter((x) => x.age >= a && x.age <= b).reduce((t, x) => t + x.payable, 0);
    const bFrom = inp.startAge, bTo = Math.min(fx.withdrawFrom - 1, inp.endAge);
    const sFrom = Math.max(fx.withdrawFrom, inp.startAge);
    const sTo = Math.min(fx.runOutAge == null ? inp.endAge : fx.runOutAge - 1, inp.endAge);
    const oFrom = fx.runOutAge == null ? null : Math.max(fx.runOutAge, inp.startAge);
    const before = { from: bFrom, to: bTo, years: Math.max(bTo - bFrom + 1, 0), amount: fx.before };
    const save = { from: sFrom, to: sTo, years: Math.max(sTo - sFrom + 1, 0), amount: sTo >= sFrom ? sumR(sFrom, sTo) : 0 };
    const out = oFrom != null && oFrom <= inp.endAge
      ? { from: oFrom, to: inp.endAge, years: inp.endAge - oFrom + 1, amount: fx.shortfall }
      : { years: 0, amount: 0 };
    // 錢用完嗰年仍然夠交部分，計入儲蓄支付
    if (out.years > 0 && fx.partial > 0.5) save.amount += fx.partial;
    return { before, save, out };
  }

  // 每一歲由邊個交保費（跟主要展示方案）
  // 圖表用邊個方法講「邊個交」：只撳咗一個就跟嗰個；兩個都撳就跟主要展示方案；未撳就淨係講目標
  function chartFocus(r) {
    if (!story.bank && !story.plan) return null;
    const f = focus(r);
    let kind = f.kind;
    if (story.bank && !story.plan && r.bank.feasible) kind = 'bank';
    else if (story.plan && !story.bank) kind = 'plan';
    return { kind, name: kind === 'plan' ? '儲蓄計劃' : '銀行', fx: r.fixed ? r.fixed[0][kind] : null };
  }

  function payerMap(r, inp, ck = chartFocus(r)) {
    const f = ck;
    const m = {};
    for (const x of r.rows) {
      let who = 'self';
      if (x.age >= inp.startAge) {
        if (!f) who = 'target';
        else if (inp.calc === 'fixed' || (f.kind === 'plan' && r.cons)) {
          const fx = inp.calc === 'fixed' ? f.fx : r.cons.fx;
          if (fx && fx.feasible && x.age >= fx.withdrawFrom && (fx.runOutAge == null || x.age < fx.runOutAge)) who = 'save';
          else if (fx && fx.feasible && fx.runOutAge != null && x.age >= fx.runOutAge) who = 'out';
        } else {
          const res = r[f.kind];
          if (res.feasible && x.age >= res.withdrawFrom) who = 'save';
        }
      }
      m[x.age] = who;
    }
    return m;
  }
  function ranges(map, ages, who) {
    const out = [];
    for (const a of ages) {
      if (map[a] !== who) continue;
      const last = out[out.length - 1];
      if (last && last[1] === a - 1) last[1] = a; else out.push([a, a]);
    }
    return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
  }
  const reachShort = (fx, maxAge) => (fx.runOutAge == null ? `${maxAge}+` : `${fx.lastPaidAge}`);
  const reachText = (fx, maxAge) => (fx.runOutAge == null ? `${maxAge} 歲以上` : fx.lastPaidAge < fx.withdrawFrom ? '一年都不足' : `${fx.lastPaidAge} 歲`);

  // ---------- 圖表 ----------
  const charts = {};
  // 喺保費圖入面標示總保費
  let premiumLabels = [];
  const totalLabelPlugin = {
    id: 'totalLabel',
    afterDatasetsDraw(ch) {
      if (ch.canvas.id !== 'premiumChart' || !premiumLabels.length) return;
      const { ctx, chartArea, scales } = ch;
      const narrow = chartArea.width < 520;
      const fam = Chart.defaults.font.family;
      const rowH = narrow ? 50 : 58;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      const drawn = [];
      for (const L of premiumLabels) {
        if (narrow && L.row !== 0) continue; // 手機太窄，上面拆分條已經有（包括「錢用完」）
        // 標示用「60歲」，橫軸用「60 歲」（有空格），比對時唔理空格
        const ix = (s) => ch.data.labels.findIndex((l) => String(l).replace(/\s/g, '') === String(s).replace(/\s/g, ''));
        const x0 = scales.x.getPixelForValue(ix(L.from));
        const x1 = scales.x.getPixelForValue(ix(L.to));
        // 「錢用完」放喺灰色區底部，唔同上面「儲蓄計劃支付」爭位（之前撞埋就唔顯示）
        const top = L.row === 'bottom' ? chartArea.bottom - (narrow ? 44 : 48) : chartArea.top + 6 + L.row * rowH;
        ctx.font = `900 ${narrow ? 15 : 18}px ${fam}`;
        const tw = Math.max(ctx.measureText(L.value).width, (ctx.font = `500 ${narrow ? 11 : 12}px ${fam}`, ctx.measureText(L.title).width));
        // 有「錢用完」標示時，「儲蓄計劃支付」靠左（由開始年齡起），避免矮身嘅圖（例如列印）兩個上下撞埋
        const hasBottom = premiumLabels.some((x) => x.row === 'bottom');
        const want = L.row === 1 && hasBottom ? x0 + tw / 2 + 4 : L.row === 'bottom' ? Math.max((x0 + x1) / 2, chartArea.right - tw / 2 - 2) : (x0 + x1) / 2;
        const cx = Math.max(chartArea.left + tw / 2 + 2, Math.min(want, chartArea.right - tw / 2 - 2));
        // 同一行撞埋就唔畫
        if (drawn.some((d) => d.row === L.row && Math.abs(d.cx - cx) < (d.tw + tw) / 2 + 8)) continue;
        drawn.push({ row: L.row, cx, tw });
        ctx.strokeStyle = 'rgba(255,255,255,.95)';
        ctx.lineWidth = 4;
        ctx.font = `500 ${narrow ? 11 : 12}px ${fam}`;
        ctx.fillStyle = '#4a5468';
        ctx.strokeText(L.title, cx, top + (narrow ? 11 : 13));
        ctx.fillText(L.title, cx, top + (narrow ? 11 : 13));
        ctx.font = `900 ${narrow ? 15 : 18}px ${fam}`;
        ctx.fillStyle = L.color;
        ctx.strokeText(L.value, cx, top + (narrow ? 29 : 33));
        ctx.fillText(L.value, cx, top + (narrow ? 29 : 33));
        // 範圍線
        const ly = top + (narrow ? 37 : 42);
        ctx.strokeStyle = L.color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x0, ly); ctx.lineTo(x1, ly);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x0, ly - 4); ctx.lineTo(x0, ly + 4);
        ctx.moveTo(x1, ly - 4); ctx.lineTo(x1, ly + 4);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },
  };
  Chart.register(totalLabelPlugin);
  // 圖例同圖之間留少少位（唔好貼住下面個圖）
  Chart.register({
    id: 'legendGap',
    beforeInit(chart) {
      const lg = chart.legend;
      if (!lg) return;
      const fit = lg.fit;
      lg.fit = function () { fit.call(this); this.height += 10; };
    },
  });
  function chart(id, config) {
    if (charts[id]) {
      charts[id].data = config.data;
      charts[id].options = config.options;
      charts[id].update('none');
    } else {
      charts[id] = new Chart($(id), config);
    }
  }
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = '#4a5468';
  const baseOptions = (extra = {}) => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'top', align: 'start', labels: { boxWidth: 12, boxHeight: 12, usePointStyle: true } },
      tooltip: { callbacks: { label: (c) => (c.parsed.y == null ? null : `${c.dataset.label}：${money(c.parsed.y)}`) } },
    },
    scales: {
      x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 12 } },
      y: { beginAtZero: true, grid: { color: '#efece4' }, ticks: { callback: (v) => wan(v) } },
    },
    ...extra,
  });

  // 紅色斜紋（遲儲供款柱）
  let printing = false;
  const stripeCache = {};
  function stripes(kind) {
    if (stripeCache[kind]) return stripeCache[kind];
    // 遲儲：紅色斜紋（同第 4 部分一致），底色用返銀行藍／儲蓄計劃金分開兩者
    const delay = kind.startsWith('delay-');
    const base = delay ? kind.slice(6) : kind;
    const rgb = base === 'bank' ? '42,120,214' : '201,154,46';
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const x = c.getContext('2d');
    x.fillStyle = `rgba(${rgb},${delay ? '.45' : '.18'})`; x.fillRect(0, 0, 8, 8);
    x.strokeStyle = delay ? 'rgba(179,38,30,.95)' : `rgba(${rgb},.95)`; x.lineWidth = 2;
    x.beginPath(); x.moveTo(-2, 10); x.lineTo(10, -2); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(6, 10); x.lineTo(10, 6); x.stroke();
    stripeCache[kind] = x.createPattern(c, 'repeat');
    return stripeCache[kind];
  }
  // 遲儲睇邊個方法：撳咗邊個就睇邊個；兩個都未撳就兩個都睇
  function delayKinds(delayS) {
    let ks = ['bank', 'plan'].filter((k) => story[k]);
    if (!ks.length) ks = ['bank', 'plan'];
    return ks.filter((k) => delayS[k].feasible);
  }

  // 三個掣同埋每一步嘅講解
  function renderStory(inp, r, f, dep, delayS, canBank, canDelay) {
    const btns = $('story').querySelectorAll('.story__btn');
    btns.forEach((b) => {
      const k = b.dataset.step;
      b.disabled = (k === 'bank' && !canBank) || (k === 'delay' && !canDelay);
      b.setAttribute('aria-pressed', String(!!story[k] && !b.disabled));
    });
    $('storyDelayLabel').textContent = delayS ? `遲 ${delayS.delay} 年才開始儲` : '遲儲';
    $('storyAll').textContent = story.bank && story.plan && story.delay ? '全部收起' : '全部顯示';
    const maxAge = maxAgeAll();
    const fixed = inp.calc === 'fixed';
    const notes = [];
    const b = dep.bank, p = dep.plan;
    if (story.bank && canBank) {
      notes.push(['bank', '①', fixed
        ? `銀行 ${pct(inp.bankRate)}：${b.depositFrom}–${b.depositTo} 歲每月儲 <b>${money(b.monthly)}</b>，儲 ${b.years} 年，足夠支付至 <b>${reachText(b, maxAge)}</b>${b.reachesTarget ? '' : `，之後須自行繳付 ${money(b.shortfall)}`}。`
        : `銀行 ${pct(inp.bankRate)}：${b.depositFrom}–${b.depositTo} 歲每月要儲 <b>${money(b.monthly)}</b>，儲 ${b.years} 年，總共付出 <b>${money(b.totalOutlay)}</b>。`]);
    }
    if (story.plan) {
      let t = fixed
        ? `儲蓄計劃 ${pct(inp.planRate)}：${p.depositFrom}–${p.depositTo} 歲每月儲 <b>${money(p.monthly)}</b>，供 ${p.years} 年，足夠支付至 <b>${reachText(p, maxAge)}</b>${p.reachesTarget ? '' : `，之後須自行繳付 ${money(p.shortfall)}`}。`
        : `儲蓄計劃 ${pct(inp.planRate)}：${p.depositFrom}–${p.depositTo} 歲每月要儲 <b>${money(p.monthly)}</b>，供 ${p.years} 年，總共付出 <b>${money(p.totalOutlay)}</b>。`;
      // 等候期：供完款到開始提取之間，唔使再供，錢繼續滾存
      if (p.withdrawFrom - p.depositTo > 1) t += ` ${p.depositTo + 1}–${p.withdrawFrom - 1} 歲不用再供款，錢繼續滾存；${p.withdrawFrom} 歲起每年提取交保費。`;
      if (canBank) {
        if (fixed) {
          const dy = p.paidYears - b.paidYears;
          if (dy !== 0) t += ` 同樣每月 ${money(p.monthly)}，比銀行<b class="${dy > 0 ? 'good' : 'bad'}">${dy > 0 ? '多' : '少'}交 ${Math.abs(dy)} 年</b>保費。`;
        } else {
          const parts = [];
          const dm = b.monthly - p.monthly, dy = b.years - p.years, dt = b.totalOutlay - p.totalOutlay;
          if (Math.abs(dm) > 0.5) parts.push(`每月${dm > 0 ? '少' : '多'} ${money(Math.abs(dm))}`);
          if (dy !== 0) parts.push(`${dy > 0 ? '少' : '多'}儲 ${Math.abs(dy)} 年`);
          if (Math.abs(dt) > 0.5) parts.push(dt > 0 ? `總共節省 ${money(dt)}` : `總共多付 ${money(-dt)}`);
          if (parts.length) t += ` 比銀行<b class="${dt > 0 ? 'good' : 'bad'}">${parts.join('、')}</b>。`;
        }
      }
      if (!fixed && r.cons) {
        const c = r.cons;
        t += ` 保守情景（回報 ${pct(c.rate)}）：${consReach(inp, c)}。`;
      }
      if (p.withdrawFrom > inp.startAge) t += ` 要供滿才可以提取，${inp.startAge}–${p.withdrawFrom - 1} 歲保費仍然自行繳付。`;
      notes.push(['plan', '②', t]);
    }
    if (story.delay && canDelay) {
      const lines = delayKinds(delayS).map((k) => {
        const nm = k === 'bank' ? '銀行' : (!fixed && r.cons ? planTagBase(inp) : fixed && consOn() ? `儲蓄計劃（保守 ${pct(inp.planRate)}）` : '儲蓄計劃');
        const base = (fixed ? r.fixed : r.scenarios)[0][k];
        const d = delayS[k];
        if (fixed) {
          const lost = base.paidYears - d.paidYears;
          return `${nm}：同樣每月 ${money(d.monthly)}，由可支付至 ${reachText(base, maxAge)} 變成只足夠支付至 <b>${reachText(d, maxAge)}</b>${lost > 0 ? `（<b class="bad">少付 ${lost} 年</b>）` : ''}`;
        }
        const up = d.monthly - base.monthly;
        const cu = k === 'plan' && r.cons ? consUp(r.cons, 1) : null;
        return `${nm}：每月由 ${money(base.monthly)} 變 <b>${money(d.monthly)}</b>（<b class="bad">多 ${money(up)}，+${pct(up / base.monthly, 0)}</b>）`
          + (cu ? `<br>${planTagCons(inp, r.cons)}：每月由 ${money(cu.a.monthly)} 變 <b>${money(cu.b.monthly)}</b>（<b class="bad">多 ${money(cu.up)}</b>）` : '');
      });
      notes.push(['delay', '③', `遲 ${delayS.delay} 年（${delayS.age} 歲）才開始儲蓄：<br>${lines.join('<br>')}`]);
    }
    $('storyNotes').innerHTML = notes.length
      ? notes.map(([k, n, t]) => `<div class="story-note story-note--${k}"><span class="story-note__n">${n}</span><p>${t}</p></div>`).join('')
      : '<p class="hint story-empty no-print">按上面的按鈕，一步步在圖上加入供款柱。</p>';
  }

  // 幾份計劃：各佔總保費幾多
  const MIX_COLORS = ['#3072D4', '#D86F35', '#953CB3']; // MKPA 分類色盤 1–3
  function mixHtml(inp, r) {
    const plans = allPlans();
    if (plans.length < 2) return '';
    const cover = r.rows.filter((x) => x.covered);
    const tot = plans.map((pl, i) => cover.reduce((t, x) => t + x.parts[i], 0));
    const T = tot.reduce((a, b) => a + b, 0);
    return `<div class="mix">
      <div class="mix__bar">${tot.map((v, i) => `<span style="width:${(v / T) * 100}%;background:${MIX_COLORS[i]}"></span>`).join('')}</div>
      <div class="mix__items">${plans.map((pl, i) => `<div class="mix__item"><i style="background:${MIX_COLORS[i]}"></i><span>${esc(planName(pl))}</span><b>${money(tot[i])}</b><small>佔總保費 ${pct(tot[i] / T, 0)} · 今年 ${money(r.now.parts[i])}</small></div>`).join('')}</div>
    </div>`;
  }

  function renderFuture(inp, r) {
    const labels = r.rows.map((x) => `${x.age} 歲`);
    const f = focus(r);
    const ck = chartFocus(r);
    const pm = payerMap(r, inp, ck);
    const ageList = r.rows.map((x) => x.age);
    const mode = C.PAYMENT_MODES[inp.mode];
    const isSave = (i) => pm[ageList[i]] === 'save' || pm[ageList[i]] === 'target';
    const isOut = (i) => pm[ageList[i]] === 'out';
    const saveCol = COLORS.premium, selfCol = COLORS.prep, outCol = '#4b5563';
    const datasets = [{
      label: '全年保費', order: 1, data: r.rows.map((x) => x.payable), pointRadius: 0, borderWidth: 2.5, tension: 0.2, fill: true,
      borderColor: selfCol, backgroundColor: 'rgba(154,163,178,.14)',
      segment: {
        borderColor: (c) => (isSave(c.p1DataIndex) ? saveCol : selfCol), // 錢用完嗰段同「自行繳付」用同一隻灰（圖例合併做一粒）
        backgroundColor: (c) => (isSave(c.p1DataIndex) ? 'rgba(179,38,30,.12)' : 'rgba(154,163,178,.14)'),
      },
    }];
    const selfR = ranges(pm, ageList, 'self');
    const outR = ranges(pm, ageList, 'out');
    const saveR = ranges(pm, ageList, 'save');
    const targetR = ranges(pm, ageList, 'target');
    // 圖例用
    // 「60 歲前自行繳付」：開始用儲蓄交保費之前，保費本身都係自己交（唔係儲蓄唔夠要補）
    const firstSave = ageList.find((x) => pm[x] === 'save' || pm[x] === 'target');
    const selfBefore = selfR.length === 1 && firstSave != null && ageList.every((x) => pm[x] !== 'self' || x < firstSave);
    // 自行繳付合併做一粒灰點：開始用儲蓄前 +（如有）錢用完之後
    const selfTxt = selfR.length ? (selfBefore ? `${firstSave} 歲前自行繳付（${selfR[0]}歲）` : `自行繳付（${selfR.join('、')}歲）`) : '';
    const greyLabel = outR.length
      ? `自行繳付：${selfR.length ? `${selfR.join('、')}歲（${selfBefore ? `${firstSave} 歲前` : '未用儲蓄'}）、` : ''}${outR.join('、')}歲（錢用完）`
      : selfTxt;
    if (greyLabel) datasets.push({ rank: 1, label: greyLabel, data: [], borderColor: selfCol, backgroundColor: selfCol, legendOnly: true });
    if (saveR.length) datasets.push({ rank: 2, label: `由${ck.name}支付（${saveR.join('、')}歲）`, data: [], borderColor: saveCol, backgroundColor: saveCol, legendOnly: true });
    if (targetR.length) datasets.push({ rank: 2, label: `目標用儲蓄交（${targetR.join('、')}歲）`, data: [], borderColor: saveCol, backgroundColor: saveCol, legendOnly: true });
    if (inp.inflation > 0) {
      datasets.push({ rank: 6, label: '只計年齡升幅（未計額外加價）', data: r.rows.map((x) => x.table * mode.factor * mode.periods * (1 + inp.levy)), borderColor: COLORS.table, borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5, fill: false, tension: 0.2 });
    }
    // 供款柱：邊段時間儲錢、每年儲幾多（同保費用同一條金額軸）
    const dep = inp.calc === 'fixed' ? r.fixed[0] : r;
    const depBar = (res, nm, rate, col) => {
      if (!res || !res.feasible) return;
      datasets.push({
        type: 'bar', order: 2, deposit: true, monthly: res.monthly, rank: nm === '銀行' ? 4 : 5,
        label: `${nm} ${pct(rate)} 供款：每月 ${money(res.monthly)} × ${res.years} 年`,
        data: ageList.map((a) => (a >= res.depositFrom && a <= res.depositTo ? res.annual : null)),
        backgroundColor: col, borderRadius: 2, maxBarThickness: 14, categoryPercentage: 0.8, barPercentage: 0.9,
      });
    };
    const delayS = (inp.calc === 'fixed' ? r.fixed : r.scenarios)[1];
    const canBank = !!(dep.bank && dep.bank.feasible);
    const canDelay = !!(delayS && (delayS.bank.feasible || delayS.plan.feasible));
    if (story.bank && canBank) depBar(dep.bank, '銀行', inp.bankRate, 'rgba(42,120,214,.75)');
    if (story.plan) depBar(dep.plan, '儲蓄計劃', inp.planRate, 'rgba(201,154,46,.8)');
    // 列印時唔畫遲儲供款：第 4 部分有自己嘅圖，擺埋一齊會同銀行／儲蓄計劃條 bar 重疊
    if (story.delay && canDelay && !printing) {
      for (const k of delayKinds(delayS)) {
        const d = delayS[k];
        datasets.push({
          type: 'bar', order: 2, deposit: true, monthly: d.monthly, rank: 7,
          // 手機圖例太闊會截字，用短啲嘅寫法
          label: innerWidth < 560
            ? `遲 ${delayS.delay} 年（${k === 'bank' ? '銀行' : '儲蓄計劃'}）：每月 ${money(d.monthly)} × ${d.years} 年`
            : `遲 ${delayS.delay} 年才開始儲（${k === 'bank' ? '銀行' : '儲蓄計劃'}）供款：每月 ${money(d.monthly)} × ${d.years} 年`,
          data: ageList.map((a) => (a >= d.depositFrom && a <= d.depositTo ? d.annual : null)),
          backgroundColor: stripes('delay-' + k), borderColor: COLORS.premium, borderWidth: 1, borderRadius: 2, maxBarThickness: 14, categoryPercentage: 0.8, barPercentage: 0.9,
        });
      }
    }
    renderStory(inp, r, f, dep, delayS, canBank, canDelay);
    const opts = baseOptions();
    opts.plugins.legend.labels.filter = (item, d) => d.datasets[item.datasetIndex].label !== '全年保費';
    opts.plugins.legend.labels.sort = (x, y, d) => (d.datasets[x.datasetIndex].rank || 9) - (d.datasets[y.datasetIndex].rank || 9) || x.datasetIndex - y.datasetIndex;
    opts.plugins.tooltip.callbacks.label = (c) => {
      if (c.dataset.legendOnly || c.parsed.y == null) return null;
      if (c.dataset.deposit) return `${c.dataset.label.split(' 供款')[0]} 供款：每年 ${money(c.parsed.y)}（每月 ${money(c.dataset.monthly)}）`;
      if (c.dataset.label !== '全年保費') return `${c.dataset.label}：${money(c.parsed.y)}`;
      const who = pm[ageList[c.dataIndex]];
      const line = `全年保費：${money(c.parsed.y)}（${who === 'save' ? `由${ck.name}支付` : who === 'target' ? '目標用儲蓄交' : who === 'out' ? '儲蓄用完，自行繳付' : '自行繳付'}）`;
      const plans = allPlans();
      if (plans.length < 2) return line;
      const row = r.rows[c.dataIndex];
      return [line, ...plans.map((pl, i) => `  ${planName(pl)}：${money(row.parts[i])}`)];
    };
    premiumLabels = [{ from: `${inp.startAge}歲`, to: `${inp.endAge}歲`, title: `${inp.startAge}–${inp.endAge} 歲總保費（${r.coverYears} 年）`, value: money(r.totalPayable), color: COLORS.premium, row: 0 }];
    const split = ck ? fixedSplit(inp, r, ck) : null;
    const consTag = inp.calc !== 'fixed' && split ? `（保守 ${pct(r.cons.rate)}）` : '';
    if (split) {
      if (split.save.years > 0) premiumLabels.push({ from: `${split.save.from}歲`, to: `${split.save.to}歲`, title: `${ck.name}${consTag}支付 ${split.save.from}–${split.save.to} 歲（${split.save.years} 年）`, value: money(split.save.amount), color: COLORS.premium, row: 1 });
      if (split.out.years > 0) premiumLabels.push({ from: `${split.out.from}歲`, to: `${split.out.to}歲`, title: `錢用完要自付 ${split.out.from}–${split.out.to} 歲（${split.out.years} 年）`, value: money(split.out.amount), color: outCol, row: 'bottom' });
    }
    opts.layout = { padding: { top: 4 } };
    opts.scales.y.grace = split ? '55%' : '22%';
    chart('premiumChart', { type: 'line', data: { labels, datasets }, options: opts });

    // 總保費大字
    const avg = r.totalPayable / r.coverYears;
    const splitHtml = split ? (() => {
      const T = r.totalPayable;
      const seg = (cls, v) => (v > 0.5 ? `<span class="split__seg split__seg--${cls}" style="width:${(v / T) * 100}%"></span>` : '');
      const item = (cls, label, x) => (x.amount > 0.5 ? `<div class="split__item"><i class="split__dot split__dot--${cls}"></i><span>${label}</span><b>${money(x.amount)}</b><small>${x.years} 年 · 佔總保費 ${pct(x.amount / T, 0)}</small></div>` : '');
      return `<div class="split${consTag ? ' split--cons' : ''}">
        <div class="split__bar">${seg('before', split.before.amount)}${seg('save', split.save.amount)}${seg('out', split.out.amount)}</div>
        <div class="split__items">
          ${item('before', `${split.before.from}–${split.before.to} 歲供款期內自行繳付`, split.before)}
          ${item('save', `${split.save.from}–${split.save.to} 歲由${ck.name}${consTag}支付`, split.save)}
          ${item('out', `${split.out.from}–${split.out.to} 歲${consTag ? '保守情景下' : ''}錢用完，自行繳付`, split.out)}
        </div></div>`;
    })() : '';
    $('totalHero').innerHTML = `<div class="total-hero__main"><span>${inp.startAge}–${inp.endAge} 歲要交的保費，總共</span><b>${money(r.totalPayable)}</b>${inflTag(inp)}
        <small>共 ${r.coverYears} 年 · 平均每年 ${money(avg)} · 約每月 ${money(avg / 12)}</small></div>
      <div class="total-hero__facts">
        <div class="fact-now"><span>今年（${inp.currentAge} 歲）保費</span><b>${money(r.now.payable)}</b></div>
        <div class="fact-peak"><span>${r.peak.age} 歲時保費</span><b>${money(r.peak.payable)}</b><em>是現在的 ${(r.peak.payable / r.now.payable).toFixed(1)} 倍</em></div>
      </div>${mixHtml(inp, r)}${splitHtml}`;

    // 講清楚邊段邊個交
    const parts = [];
    const res = ck ? (inp.calc === 'fixed' ? ck.fx : r[ck.kind]) : null;
    if (!ck) {
      if (inp.startAge > inp.currentAge) parts.push(`${inp.currentAge}–${inp.startAge - 1} 歲保費自行繳付`);
      parts.push(`目標由 ${inp.startAge} 歲起用儲下的錢支付，直至 ${inp.endAge} 歲`);
    } else if (res && res.feasible) {
      if (inp.startAge > inp.currentAge) parts.push(`${inp.currentAge}–${inp.startAge - 1} 歲自行繳付，同時儲錢`);
      if (res.withdrawFrom > inp.startAge) parts.push(`${inp.startAge}–${Math.min(res.withdrawFrom - 1, inp.endAge)} 歲仍在${ck.name}供款期，未可以提取，保費都是自行繳付`);
      if (saveR.length) parts.push(`${saveR.join('、')} 歲由${ck.name}支付`);
      if (inp.calc === 'fixed' && res.runOutAge != null && res.runOutAge <= inp.endAge) parts.push(`${res.runOutAge} 歲起錢用完，要自行繳付`);
      const cf = inp.calc !== 'fixed' && ck.kind === 'plan' && r.cons ? r.cons.fx : null;
      if (cf && cf.runOutAge != null && cf.runOutAge <= inp.endAge) parts.push(`保守情景（回報 ${pct(r.cons.rate)}）下，${cf.runOutAge} 歲起錢用完，要自行繳付`);
    }
    $('futureSub').textContent = '';
    $('futureWho').textContent = parts.length ? parts.join('；') + '。' : '';

    const sub = [];
    if (inp.inflation > 0) sub.push(`當中 ${money(r.inflationExtra)} 來自保費表每年額外加價 ${pct(inp.inflation)}`);
    $('futureSub').textContent = sub.length ? sub.join('；') + '。' : '';

    const ages = [...new Set([inp.currentAge, 40, 50, 60, 65, 70, 75, 80, 85, 90, 95, 100, inp.endAge, r.peak.age])]
      .filter((a) => a >= inp.currentAge && a <= inp.endAge).sort((a, b) => a - b);
    $('growth').innerHTML = growthHtml(r, inp);
    $('milestones').innerHTML = ages.map((a) => {
      const row = r.rows.find((x) => x.age === a);
      const isNow = a === inp.currentAge;
      const x = isNow ? '現在' : `× ${(row.payable / r.now.payable).toFixed(1)}`;
      return `<div class="ms${isNow ? ' ms--now' : ''}"><div class="ms__age">${a} 歲${a === r.peak.age && !isNow ? ' · 最高' : ''}</div><div class="ms__v">${money(row.payable)}</div><div class="ms__x">${x}</div></div>`;
    }).join('');
  }

  function optCard(kind, res, inp, r, best, other) {
    const isBank = kind === 'bank';
    const name = isBank ? `銀行儲蓄 · ${pct(inp.bankRate)}` : `儲蓄計劃 · 假設 ${pct(inp.planRate)}`;
    if (!res.feasible) {
      return `<div class="opt opt--na"><div class="opt__name"><span>${name}</span></div><div class="opt__big">不適用</div><div class="opt__note">${isBank ? '開始年齡等於現時年齡，沒有時間預先儲錢。可以將「由幾歲開始用儲蓄交保費」調遲一些再看。' : esc(res.reason)}</div></div>`;
    }
    const big = `${money(res.monthly)}<small> / 月</small>`;
    const alt = `即每年 ${money(res.annual)}，供 ${res.years} 年`;
    const isBest = best === res;
    const badge = isBest ? '<span class="best">★ 較划算</span>' : '';
    const vs = ''; // 兩個方案嘅差距改為喺下面大格（gapHtml）顯示
    const rows = [
      ['供款期', `${res.depositFrom}–${res.depositTo} 歲（${res.years} 年）`],
      ['總本金', money(res.principal)],
      [isBank ? '利息替你支付了' : '回報替你支付了', money(res.interest), 'good'],
    ];
    if (res.outOfPocket > 0.5) rows.push(['需自行額外繳付的保費', money(res.outOfPocket), 'warn']);
    rows.push(['總共要付出', `<b>${money(res.totalOutlay)}</b>`]);
    let note = '';
    if (!isBank) {
      note = `供款期內假設不提取，${res.withdrawFrom} 歲起每年提取交保費。`;
      if (res.outOfPocket > 0.5) note += `${inp.startAge}–${res.withdrawFrom - 1} 歲到期的保費（${money(res.outOfPocket)}）要另外用現金交。`;
      note += '回報並非保證，以產品建議書為準。';
    } else {
      note = `${inp.startAge} 歲起每年由戶口提取當年保費，餘額繼續收息。前提：由開始儲錢到交完保費，期間一直不動用這筆錢。`;
    }
    return `<div class="opt opt--${kind}${isBest ? ' opt--best' : ''}"><div class="opt__name"><span>${name}</span>${badge}</div>
      <div class="opt__big">${big}</div><div class="opt__alt">${alt}</div>${vs}
      <dl>${rows.map(([k, v, c]) => `<dt>${k}</dt><dd class="${c || ''}">${v}</dd>`).join('')}</dl>
      ${!isBank && r.cons ? consBlock(inp, r.cons) : ''}<div class="opt__note">${note}</div></div>`;
  }
  function consBlock(inp, c) {
    const fx = c.fx;
    let t = `<b>保守情景（回報 ${pct(c.rate)}）</b>：${consReach(inp, c)}`;
    if (!fx.reachesTarget) t += `，${fx.runOutAge} 歲起儲蓄不足，之後共 <b>${money(fx.shortfall)}</b> 要自行繳付`;
    else if (fx.leftoverAtTarget > 0.5) t += `，${inp.endAge} 歲仍剩 ${money(fx.leftoverAtTarget)}`;
    t += '。';
    if (!fx.reachesTarget && c.need.feasible) t += `<br>如要在保守情景下支付至 ${inp.endAge} 歲：每月儲 <b>${money(c.need.monthly)}</b>（多 ${money(c.need.monthly - fx.monthly)}）。`;
    return `<div class="opt__cons">${t}</div>`;
  }

  const shownKinds = () => ['bank', 'plan'].filter((k) => story[k]);

  function renderCompare(inp, r) {
    $('secSave').hidden = !shownKinds().length;
    $('secDelay').hidden = !story.delay;
    $('totalTitle').textContent = inp.calc === 'fixed' ? '可支付至幾歲' : '總共要付出';
    if (inp.calc === 'fixed') return renderCompareFixed(inp, r);
    $('saveTitle').textContent = '要儲多少';
    $('saveSub').textContent = '用同一套計法：每月月初供款、按月複息；到期每年年初提取當年保費，最後剛好用完。★ 代表總共要付出的錢較少。';
    const show = shownKinds();
    const ok = show.map((k) => r[k]).filter((x) => x.feasible).sort((a, b) => a.totalOutlay - b.totalOutlay);
    const best = ok.length === 2 && ok[1].totalOutlay - ok[0].totalOutlay > 0.5 ? ok[0] : null;
    const saved = ok.length ? r.totalPayable - ok[0].totalOutlay : 0;
    const cards = { bank: optCard('bank', r.bank, inp, r, best, r.plan), plan: optCard('plan', r.plan, inp, r, best, r.bank) };
    const order = ['bank', 'plan'].filter((k) => show.includes(k));
    $('compare').classList.toggle('compare--one', order.length === 1);
    $('compare').innerHTML = order.map((k) => cards[k]).join('') + (order.length === 2 ? gapHtml(inp, r) : '') +
      `<div class="baseline">如果完全不預先儲：${inp.startAge}–${inp.endAge} 歲要自行繳付 <b>${money(r.totalPayable)}</b>。${ok.length && saved > 0 ? `預先儲最多可節省 ${money(saved)}（${pct(saved / r.totalPayable)}）。` : ''}</div>`;

    drawTotals(inp, r);
    drawBalance(inp, story.bank ? r.bank : null, story.plan ? (r.cons ? r.cons.fx : r.plan) : null, !!r.cons);
  }

  // 兩個方案嘅差距：三欄（銀行｜儲蓄計劃｜差距），一眼睇到爭幾遠
  const NAME = { bank: '銀行儲蓄', plan: '儲蓄計劃' };
  const gapCol = (kind, label, lines) => `<div class="gap__col gap__col--${kind}"><span class="gap__lbl">${label}</span>${lines.map((l, i) => i === 0 ? `<b class="gap__v">${l}</b>` : `<span>${l}</span>`).join('')}</div>`;
  const gapBox = (cols, diff, extras) => `<div class="gap">${cols.join('')}
      <div class="gap__col gap__col--diff"><span class="gap__lbl">${diff.label}</span><b class="gap__big">${diff.big}</b>${diff.lines.map((l) => `<span>${l}</span>`).join('')}</div>
      ${extras.filter(Boolean).join('')}</div>`;
  const yrsDiff = (d) => (d > 0 ? `少供 ${d} 年` : d < 0 ? `多供 ${-d} 年` : '');
  // 撳最底嗰句：打開「遲儲的代價」再捲過去
  const delayLink = (txt) => `<button type="button" class="gap__delay" data-goto-delay>${txt}<span class="no-print"> 看遲儲相差多少 →</span></button>`;

  function gapHtml(inp, r) {
    const b = r.bank, p = r.plan;
    if (!b.feasible || !p.feasible) return '';
    const diff = b.totalOutlay - p.totalOutlay;
    if (Math.abs(diff) < 1) return '';
    const [win, lose, wk, lk] = diff > 0 ? [p, b, 'plan', 'bank'] : [b, p, 'bank', 'plan'];
    const gap = Math.abs(diff);
    const col = (k, x) => gapCol(k, `${NAME[k]} · ${pct(k === 'bank' ? inp.bankRate : inp.planRate)}`,
      [`每月 ${money(x.monthly)} × ${x.years} 年`, `${x.depositFrom}–${x.depositTo} 歲供款`, `總共付出 ${money(x.totalOutlay)}`]);
    const lines = [`比${NAME[lk]}少 ${pct(gap / lose.totalOutlay, 0)}`];
    const more = [yrsDiff(lose.years - win.years), lose.monthly - win.monthly > 0.5 ? `每月少儲 ${money(lose.monthly - win.monthly)}` : ''].filter(Boolean);
    if (more.length) lines.push(more.join(' · '));
    let cons = '';
    if (wk === 'plan' && r.cons && r.cons.need.feasible) {
      const cg = b.totalOutlay - r.cons.need.totalOutlay;
      cons = cg > 0
        ? `<p class="gap__cons">即使回報減 ${state.cd}%（${pct(r.cons.rate)}），每月儲 ${money(r.cons.need.monthly)} 支付至 ${inp.endAge} 歲，總共仍比銀行儲蓄節省 <b>${money(cg)}</b>（少 ${pct(cg / b.totalOutlay, 0)}）。</p>`
        : `<p class="gap__cons">如果回報減 ${state.cd}%（${pct(r.cons.rate)}），儲蓄計劃總共要付出 ${money(r.cons.need.totalOutlay)}，不再比銀行儲蓄節省。</p>`;
    }
    const s5 = r.scenarios[1];
    const late = s5 && s5[wk].feasible ? delayLink(`越早開始越好：遲 ${s5.delay} 年才開始，${NAME[wk]}每月要多儲 <b>${money(s5[wk].monthly - win.monthly)}</b>。`) : '';
    return gapBox([col('bank', b), col('plan', p)], { label: `選擇${NAME[wk]}，總共節省`, big: money(gap), lines }, [cons, late]);
  }

  // 每月儲定數：同樣每月供款，比較供幾耐、本金幾多、支付到幾歲
  function gapHtmlFixed(inp, r, fb, fp) {
    if (!fb.feasible || !fp.feasible) return '';
    const maxAge = maxAgeAll();
    const col = (k, x) => gapCol(k, `${NAME[k]} · ${pct(k === 'bank' ? inp.bankRate : inp.planRate)}`,
      [`支付至 ${reachText(x, maxAge)}`, `每月 ${money(x.monthly)} × ${x.years} 年`, `本金 ${money(x.principal)}`]);
    const dy = fb.years - fp.years, dp = fb.principal - fp.principal, dpay = fp.paidYears - fb.paidYears;
    const both = fb.reachesTarget && fp.reachesTarget;
    let big, lines = [];
    if (dy > 0 && dp > 0.5) {
      big = `少供 ${dy} 年`;
      lines.push(`本金少 ${money(dp)}（少 ${pct(dp / fb.principal, 0)}）`);
    } else {
      big = dpay > 0 ? `多支付 ${dpay} 年` : dpay < 0 ? `少支付 ${-dpay} 年` : '支付年期相同';
      if (dy) lines.push(yrsDiff(dy));
    }
    if (both) {
      const d = (fp.leftoverAtTarget || 0) - (fb.leftoverAtTarget || 0);
      if (Math.abs(d) >= 1) lines.push(`到 ${inp.endAge} 歲${d > 0 ? '多' : '少'}剩 ${money(Math.abs(d))}`);
    } else if (dy > 0 && dp > 0.5) {
      lines.push(dpay > 0 ? `仍可多支付 ${dpay} 年保費` : dpay < 0 ? `可支付年期少 ${-dpay} 年` : '支付年期一樣');
    }
    const s5 = r.fixed[1];
    let late = '';
    if (s5 && s5.plan.feasible) {
      const head = `越早開始越好：遲 ${s5.delay} 年才開始，同樣每月儲 ${money(inp.monthlySaving)}，儲蓄計劃`;
      if (s5.plan.reachesTarget && fp.reachesTarget) {
        const less = (fp.leftoverAtTarget || 0) - (s5.plan.leftoverAtTarget || 0);
        if (less > 0.5) late = delayLink(`${head}到 ${inp.endAge} 歲剩餘少 <b>${money(less)}</b>。`);
      } else late = delayLink(`${head}只足夠支付至 <b>${reachText(s5.plan, maxAge)}</b>。`);
    }
    return gapBox([col('bank', fb), col('plan', fp)], { label: `同樣每月儲 ${money(inp.monthlySaving)}，儲蓄計劃`, big, lines }, [late]);
  }

  function drawTotals(inp, r) {
    // 總共要拎出嚟：橫條
    const tot = [
      { name: `銀行 ${pct(inp.bankRate)}`, kind: 'bank', v: r.bank.feasible ? r.bank.totalOutlay : null, sub: r.bank.feasible ? `每月 ${money(r.bank.monthly)} × ${r.bank.years} 年` : '沒有時間預先儲' },
      { name: `儲蓄計劃 ${pct(inp.planRate)}`, kind: 'plan', v: r.plan.totalOutlay, sub: `每月 ${money(r.plan.monthly)} × ${r.plan.years} 年${r.plan.outOfPocket > 0.5 ? ' ＋ 自行繳付部分保費' : ''}` },
      { name: '完全不儲', kind: 'none', v: r.totalPayable, sub: `${inp.startAge}–${inp.endAge} 歲全部自行繳付` },
    ];
    for (let i = tot.length - 1; i >= 0; i--) if (tot[i].kind !== 'none' && !story[tot[i].kind]) tot.splice(i, 1);
    const tmax = Math.max(...tot.map((x) => x.v || 0));
    const minV = Math.min(...tot.filter((x) => x.v != null).map((x) => x.v));
    $('totalBars').innerHTML = tot.map((x) => `<div class="hbar${x.v === minV ? ' hbar--best' : ''}">
        <div class="hbar__name"><b>${x.name}</b><span>${x.sub}</span></div>
        <div class="hbar__track">${x.v != null ? `<span class="bar bar--${x.kind}" style="width:${Math.max((x.v / tmax) * 100, 1)}%"></span>` : ''}</div>
        <div class="hbar__v">${x.v != null ? money(x.v) : '—'}${x.v === minV ? '<span>★ 最少</span>' : ''}</div>
      </div>`).join('');

  }

  function drawBalance(inp, bank, plan, cons = false) {
    const r = { bank, plan };
    const ages = [];
    for (let a = inp.currentAge; a <= inp.endAge; a++) ages.push(a);
    const series = (res) => {
      if (!res || !res.feasible) return ages.map(() => null);
      const m = new Map(res.balances.map((b) => [b.age, b.balance]));
      return ages.map((a) => (m.has(a) ? m.get(a) : null));
    };
    chart('balanceChart', {
      type: 'line',
      data: {
        labels: ages.map((a) => `${a} 歲`),
        datasets: [
          ...(r.bank ? [{ label: '銀行儲蓄餘額', data: series(r.bank), borderColor: COLORS.bank, backgroundColor: 'rgba(42,120,214,.08)', fill: true, pointRadius: 0, borderWidth: 2, tension: 0.2 }] : []),
          ...(r.plan ? [{ label: cons ? `儲蓄計劃餘額（保守情景 ${pct(consRate() / 100)}）` : '儲蓄計劃餘額', data: series(r.plan), borderColor: COLORS.plan, backgroundColor: 'rgba(201,154,46,.10)', fill: true, pointRadius: 0, borderWidth: 2, tension: 0.2 }] : []),
        ],
      },
      options: baseOptions(),
    });
  }

  function optCardFixed(kind, fx, inp, r, best) {
    const isBank = kind === 'bank';
    const name = isBank ? `銀行儲蓄 · ${pct(inp.bankRate)}` : `儲蓄計劃 · ${consOn() ? "保守情景" : "假設"} ${pct(inp.planRate)}`;
    if (!fx.feasible) {
      return `<div class="opt opt--na"><div class="opt__name"><span>${name}</span></div><div class="opt__big">不適用</div><div class="opt__note">立即要用儲蓄交保費，沒有時間預先儲錢。</div></div>`;
    }
    const maxAge = maxAgeAll();
    const isBest = best === fx;
    const big = fx.lastPaidAge >= fx.withdrawFrom || fx.runOutAge == null
      ? `<span class="${fx.reachesTarget ? 'ok' : 'short'}">交到 ${reachText(fx, maxAge)}</span>`
      : '<span class="short">連一年保費也不足以支付</span>';
    const rows = [
      ['供款', `每月 ${money(fx.monthly)} × ${fx.years} 年（${fx.depositFrom}–${fx.depositTo} 歲）`],
      ['總本金', money(fx.principal)],
      ['開始提取交保費', `${fx.withdrawFrom} 歲`],
      ['由儲蓄交了', `${fx.paidYears} 年保費`],
    ];
    if (fx.before > 0.5) rows.push(['供款期內要自行繳付', money(fx.before), 'warn']);
    if (fx.reachesTarget) rows.push([`交到 ${inp.endAge} 歲仍剩`, money(fx.leftoverAtTarget), 'good']);
    else rows.push([`${fx.runOutAge}–${inp.endAge} 歲要自行繳付`, money(fx.shortfall), 'warn']);
    const need = r[kind];
    const tip = !fx.reachesTarget && need.feasible ? `如要支付至 ${inp.endAge} 歲，每月要儲 <b>${money(need.monthly)}</b>（多 ${money(need.monthly - fx.monthly)}）。` : '';
    const note = (isBank ? `${fx.withdrawFrom} 歲起每年由戶口提取當年保費，餘額繼續收息。前提：由開始儲錢到交完保費，期間一直不動用這筆錢。` : `供款期內假設不提取，${fx.withdrawFrom} 歲起每年提取交保費，餘額繼續滾存。回報並非保證。`) + (fx.runOutAge != null ? ` ${fx.runOutAge} 歲那年只足夠支付 ${money(fx.partial)}。` : '');
    return `<div class="opt opt--${kind}${isBest ? ' opt--best' : ''}"><div class="opt__name"><span>${name}</span>${isBest ? '<span class="best">★ 可支付最久</span>' : ''}</div>
      <div class="opt__big">${big}</div><div class="opt__alt">目標：${inp.startAge}–${inp.endAge} 歲</div>
      <dl>${rows.map(([k, v, c]) => `<dt>${k}</dt><dd class="${c || ''}">${v}</dd>`).join('')}</dl>
      ${tip ? `<div class="opt__vs">${tip}</div>` : ''}
      <div class="opt__note">${note}</div></div>`;
  }

  function renderCompareFixed(inp, r) {
    const fb = r.fixed[0].bank, fp = r.fixed[0].plan;
    $('saveTitle').textContent = `每月儲 ${money(inp.monthlySaving)} 足夠支付至幾歲`;
    $('saveSub').textContent = '計及利息：每月月初供款、按月複息；到期每年年初提取當年保費，剩下的錢繼續滾存，直至用完。★ 代表可支付最久。';
    const show = shownKinds();
    const ok = [fb, fp].filter((x) => x.feasible).sort((a, b) => b.paidYears - a.paidYears || (b.leftoverAtTarget || 0) - (a.leftoverAtTarget || 0));
    const best = ok.length === 2 && (ok[0].paidYears > ok[1].paidYears || (ok[0].leftoverAtTarget || 0) - (ok[1].leftoverAtTarget || 0) > 1) ? ok[0] : null;
    const cards = { bank: optCardFixed('bank', fb, inp, r, show.length === 2 ? best : null), plan: optCardFixed('plan', fp, inp, r, show.length === 2 ? best : null) };
    const order = ['bank', 'plan'].filter((k) => show.includes(k));
    $('compare').classList.toggle('compare--one', order.length === 1);
    $('compare').innerHTML = order.map((k) => cards[k]).join('') + (order.length === 2 ? gapHtmlFixed(inp, r, fb, fp) : '') +
      `<div class="baseline">目標 ${inp.startAge}–${inp.endAge} 歲總保費 <b>${money(r.totalPayable)}</b>，${r.peak.age} 歲時一年要 ${money(r.peak.payable)}。</div>`;

    // 可支付至幾歲：橫條（以目標年數為 100%）
    const target = inp.endAge - inp.startAge + 1;
    const maxAge = maxAgeAll();
    const items = [
      { name: `銀行 ${pct(inp.bankRate)}`, kind: 'bank', fx: fb },
      { name: `儲蓄計劃 ${pct(inp.planRate)}`, kind: 'plan', fx: fp },
    ].filter((x) => show.includes(x.kind));
    $('totalBars').innerHTML = items.map((x) => {
      const fx = x.fx;
      if (!fx.feasible) return `<div class="hbar"><div class="hbar__name"><b>${x.name}</b><span>沒有時間預先儲</span></div><div class="hbar__track"></div><div class="hbar__v">—</div></div>`;
      const startOff = ((fx.withdrawFrom - inp.startAge) / target) * 100;
      const paidIn = Math.max(0, Math.min(fx.lastPaidAge, inp.endAge) - fx.withdrawFrom + 1);
      const w = (paidIn / target) * 100;
      return `<div class="hbar${best === fx ? ' hbar--best' : ''}">
        <div class="hbar__name"><b>${x.name}</b><span>每月 ${money(fx.monthly)} × ${fx.years} 年</span></div>
        <div class="hbar__track hbar__track--age"><span class="bar bar--gap" style="width:${Math.max(startOff, 0)}%"></span><span class="bar bar--${x.kind}" style="width:${w}%"></span></div>
        <div class="hbar__v">交到 ${reachText(fx, maxAge)}<span class="${fx.reachesTarget ? '' : 'miss'}">${fx.reachesTarget ? `✓ 足夠支付至 ${inp.endAge} 歲` : `之後自行繳付 ${money(fx.shortfall)}`}</span></div>
      </div>`;
    }).join('') + `<p class="hint">長條代表目標 ${inp.startAge}–${inp.endAge} 歲內，由儲蓄支付了多少年。</p>`;
    drawBalance(inp, story.bank ? fb : null, story.plan ? fp : null);
  }

  function renderDelayFixed(inp, r, f) {
    const k = f.kind;
    const maxAge = maxAgeAll();
    $('delaySub').textContent = `同樣每月儲 ${money(inp.monthlySaving)}，越遲開始，儲到的錢越少，可以交保費的年數就越短。`;
    $('keyBaseText').textContent = '可以由儲蓄交的年數';
    $('keyExtraText').textContent = '延遲後少付的年數';
    const base = r.fixed[0][k];
    const rows = r.fixed.filter((s) => s[k].feasible).map((s) => ({
      title: s.delay === 0 ? '現在開始' : `遲 ${s.delay} 年`, age: `${s.age} 歲開始儲`, fx: s[k], lost: base.paidYears - s[k].paidYears,
    }));
    const max = Math.max(...rows.map((x) => x.fx.paidYears), 1);
    const s5 = rows[1];
    const dl = s5 ? s5.title : '';
    const bothOk = s5 && base.reachesTarget && s5.fx.reachesTarget;
    const lead = s5
      ? (!bothOk && s5.lost > 0 ? `${dl}才開始儲蓄，由可支付至 <b class="calm">${reachText(base, maxAge)}</b> 變成只足夠支付至 <b>${reachText(s5.fx, maxAge)}</b>（少付 ${s5.lost} 年）` : `${dl}才開始儲蓄，到 ${inp.endAge} 歲剩餘金額由 <b class="calm">${money(base.leftoverAtTarget || 0)}</b> 變為 <b>${money(s5.fx.leftoverAtTarget || 0)}</b>`)
      : `${inp.startAge} 歲就要開始用儲蓄交保費，沒有時間再遲；如果不儲，就要如下全部自行繳付`;
    $('delayLead').innerHTML = `<span class="delay-lead__tag">${esc(f.label)}</span>${lead}${f.note ? `<span class="hint">（${f.note}）</span>` : ''}`;
    $('delayLadder').innerHTML = rows.map((x, i) => {
      const w = (x.fx.paidYears / max) * 100;
      const lw = (Math.max(x.lost, 0) / max) * 100;
      const detail = `本金 ${money(x.fx.principal)}，${x.fx.withdrawFrom} 歲起交 ${x.fx.paidYears} 年` + (x.fx.reachesTarget ? ` · 到 ${inp.endAge} 歲仍剩 ${money(x.fx.leftoverAtTarget)}` : ` · ${x.fx.runOutAge}–${inp.endAge} 歲要自行繳付 ${money(x.fx.shortfall)}`);
      return `<div class="rung${i === 0 ? ' rung--now' : ''}">
        <div class="rung__who"><b>${x.title}</b><span>${x.age}</span></div>
        <div class="rung__bar"><span class="bar bar--${k}" style="width:${w}%"></span><span class="bar bar--extra" style="width:${lw}%"></span></div>
        <div class="rung__num"><b>交到 ${reachText(x.fx, maxAge)}</b><span>${i === 0 ? (x.fx.runOutAge == null ? '錢用不全部' : `交 ${x.fx.paidYears} 年`) : x.fx.reachesTarget && base.reachesTarget ? `${inp.endAge} 歲剩錢少 ${money(base.leftoverAtTarget - x.fx.leftoverAtTarget)}` : x.lost > 0 ? `少付 ${x.lost} 年` : '一樣交到'}</span></div>
        <div class="rung__detail">${detail}</div>
      </div>`;
    }).join('');
  }

  function renderDelay(inp, r) {
    const f = focus(r);
    const k = f.kind;
    $('delayTabs').querySelector('[data-value="bank"]').disabled = !r.bank.feasible;
    setSeg('delayTabs', k);
    $('keyBase').className = `key key--${k}`;
    renderNoSave(inp, r);
    if (inp.calc === 'fixed') return renderDelayFixed(inp, r, f);
    $('delaySub').textContent = '同一筆保費，越遲開始儲，可以儲的時間越短，每月要儲的錢就越多。';
    $('keyBaseText').textContent = '現在開始每月要儲';
    $('keyExtraText').textContent = '遲了每月要多儲';
    const base = r.scenarios[0][k];
    const rows = r.scenarios.filter((s) => s[k].feasible).map((s) => ({
      title: s.delay === 0 ? '現在開始' : `遲 ${s.delay} 年`,
      age: `${s.age} 歲開始儲`,
      res: s[k],
      up: s[k].monthly - base.monthly,
      extraTotal: s[k].totalOutlay - base.totalOutlay,
    }));
    const max = Math.max(...rows.map((x) => x.res.monthly));

    const s5 = rows[1];
    const lead = s5
      ? `${s5.title}才開始儲蓄，每月要由 <b class="calm">${money(base.monthly)}</b> 加到 <b>${money(s5.res.monthly)}</b>（+${pct(s5.up / base.monthly, 0)}）`
      : `${inp.startAge} 歲就要開始用儲蓄交保費，沒有時間再遲；如果不儲，就要如下全部自行繳付`;
    const showCons = k === 'plan' && r.cons;
    const cu5 = showCons && s5 ? consUp(r.cons, 1) : null;
    const consLead = cu5 ? `<span class="delay-cons">${planTagCons(inp, r.cons)}：每月要由 <b>${money(cu5.a.monthly)}</b> 加到 <b>${money(cu5.b.monthly)}</b>（每月多 ${money(cu5.up)}）</span>` : '';
    $('delayLead').innerHTML = `<span class="delay-lead__tag">${esc(f.label)}</span>${lead}${f.note ? `<span class="hint">（${f.note}）</span>` : ''}${consLead}`;

    $('delayLadder').innerHTML = rows.map((x, i) => {
      const baseW = (base.monthly / max) * 100;
      const extraW = (Math.max(x.up, 0) / max) * 100;
      const detail = `供 ${x.res.years} 年（${x.res.depositFrom}–${x.res.depositTo} 歲）· 總共付出 ${money(x.res.totalOutlay)}` +
        (i > 0 && x.extraTotal > 1000 ? `（多 ${money(x.extraTotal)}）` : '') +
        (x.res.outOfPocket > 0.5 ? ` · 另加自行繳付保費 ${money(x.res.outOfPocket)}` : '');
      const cs = showCons ? r.cons.scen[r.scenarios.findIndex((s) => s[k] === x.res)] : null;
      const consTxt = cs && cs.feasible ? `<span class="rung__cons">保守 ${pct(r.cons.rate)}<span class="no-print">（要支付至 ${inp.endAge} 歲）</span>：每月要儲 ${money(cs.monthly)}${i > 0 ? `（多 ${money(cs.monthly - r.cons.scen[0].monthly)}）` : ''}</span>` : '';
      return `<div class="rung${i === 0 ? ' rung--now' : ''}">
        <div class="rung__who"><b>${x.title}</b><span>${x.age}</span></div>
        <div class="rung__bar"><span class="bar bar--${k}" style="width:${baseW}%"></span><span class="bar bar--extra" style="width:${extraW}%"></span></div>
        <div class="rung__num"><b>${money(x.res.monthly)}<small> / 月</small></b><span>${i === 0 ? '每月要儲' : `每月多 ${money(x.up)}（+${pct(x.up / base.monthly, 0)}）`}</span></div>
        <div class="rung__detail">${detail}${consTxt}</div>
      </div>`;
    }).join('');

  }

  function renderNoSave(inp, r) {
    // 完全唔儲：講退休後要自行繳付幾多
    const at = (age) => r.rows.find((x) => x.age === age);
    const marks = [65, 75, 85, 95].filter((a) => a >= inp.startAge && a <= inp.endAge && a !== r.peak.age).slice(0, 2);
    const list = [...marks.map(at), r.peak].sort((a, b) => a.age - b.age);
    $('noSave').innerHTML = `<div class="nosave__head"><b>如果完全不儲</b>：${inp.startAge}–${inp.endAge} 歲的保費全部要自行繳付，總共 ${money(r.totalPayable)}，而且越老越貴——通常已經退休、沒有收入。</div>
      <div class="nosave__row">${list.map((x) => `<div class="nosave__cell"><span>${x.age} 歲時每年要交</span><b>${money(x.payable)}</b><small>約每月 ${money(x.payable / 12)}</small></div>`).join('')}</div>`;
  }

  // 按年齡段計平均每年升幅（複合）
  function growthBands(r, inp) {
    const P = (a) => r.rows.find((x) => x.age === a).payable;
    const from = inp.currentAge, to = inp.endAge;
    const bands = [];
    let s = from;
    while (s < to) {
      const e = Math.min((Math.floor(s / 10) + 1) * 10, to);
      bands.push({ s, e, rate: Math.pow(P(e) / P(s), 1 / (e - s)) - 1 });
      s = e;
    }
    const overall = to > from ? Math.pow(P(to) / P(from), 1 / (to - from)) - 1 : 0;
    return { overall, bands, from, to };
  }

  function growthHtml(r, inp) {
    const g = growthBands(r, inp);
    if (!g.bands.length) return '';
    const sign = (v) => (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
    const heat = (v) => (v >= 0.06 ? 'hot' : v >= 0.03 ? 'warm' : v < -0.0005 ? 'down' : 'mild');
    return `<div class="growth">
      <div class="growth__main"><span>由 ${g.from} 歲到 ${g.to} 歲，保費平均每年升</span><b>${sign(g.overall)}</b>
        <small>${money(r.rows[0].payable)} → ${money(r.rows[r.rows.length - 1].payable)}${inp.inflation > 0 ? `，當中年齡升幅平均 ${(ageGrowth(r, inp) * 100).toFixed(1)}% ＋ 保費表額外加價每年 ${pct(inp.inflation)}` : '，只計年齡增長（未計保費表額外加價）'}</small></div>
      <div class="growth__bands">${g.bands.map((b) => `<div class="gb gb--${heat(b.rate)}"><span>${b.s}→${b.e} 歲</span><b>${sign(b.rate)}</b><small>每年</small></div>`).join('')}</div>
    </div>`;
  }

  function renderDetail(inp, r) {
    const mode = modeInfo();
    const pm = payerMap(r, inp);
    const fName = (chartFocus(r) || {}).name || '儲蓄';
    const differs = inp.inflation > 0 || inp.levy > 0 || state.m !== 'annual';
    const plans = allPlans();
    const multi = plans.length > 1;
    const head = ['年齡', '哪個交',
      ...(multi ? plans.map((pl) => esc(planName(pl))) : []),
      ...(differs ? ['保費表（年繳）', multi ? '合共全年實付' : '全年實付'] : [multi ? '合共全年保費' : '全年保費']),
      ...(state.m !== 'annual' ? [`${mode.label}每期`] : []), '比上年升幅'];
    const body = r.rows.map((x, i) => {
      const prev = r.rows[i - 1];
      const ch = prev ? x.payable / prev.payable - 1 : null;
      const chCls = ch == null ? '' : ch > 0.0005 ? 'up' : ch < -0.0005 ? 'down' : '';
      const who = pm[x.age];
      const cells = [`${x.age}歲`, who === 'save' ? `由${fName}支付` : who === 'target' ? '目標用儲蓄交' : who === 'out' ? '儲蓄用完，自行繳付' : '自行繳付',
        ...(multi ? x.parts.map((v) => money(v)) : []),
        ...(differs ? [money(x.table), money(x.payable)] : [money(x.payable)]),
        ...(state.m !== 'annual' ? [money(x.perInstalment)] : [])];
      return `<tr class="${who === 'save' || who === 'target' ? 'cover' : 'prep'}">${cells.map((c) => `<td>${c}</td>`).join('')}<td class="${chCls}">${ch == null ? '—' : (ch > 0 ? '+' : '') + pct(ch)}</td></tr>`;
    }).join('');
    const why = [];
    if (state.m !== 'annual') why.push(`${mode.label}全年貴 ${pct(mode.factor * mode.periods - 1, 0)}`);
    if (inp.inflation > 0) why.push(`保費表每年額外加價 ${pct(inp.inflation)}`);
    if (inp.levy > 0) why.push('0.1% 保費徵費');
    $('detailNote').innerHTML = differs
      ? `「保費表」是宏利保費表上的年繳價；「全年實付」已計${why.join('、')}，是客戶實際一年要交的錢。`
      : '年繳、未計保費調整及徵費，全年保費即是保費表上的價錢。';
    $('detailTable').innerHTML = `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody>`;
  }

  function renderAssumptions(inp, r) {
    const list = [
      `保費表：${allPlans().map((pl) => { const p = DATA.products[pl.productId]; return `${p.name}（${p.en}）${dateZh(p.effective)}生效${p.supplementary ? '，只計附加保障保費' : ''}`; }).join('；')}。${allPlans().length > 1 ? '多份計劃的保費逐年合併計算。' : ''}年齡以最接近生日年齡計。`,
      inp.inflation > 0 ? `保費表每年額外加價假設 ${pct(inp.inflation)}（醫療通脹），在年齡升幅之上，由現時年齡起每年複合計算。` : '未計保費表額外加價：只反映現行保費表隨年齡上升。',
      `繳費方式：${modeInfo().label}${state.m !== 'annual' ? `（每期 = 年繳保費 × ${modeInfo().factor}，全年等於年繳 × ${(modeInfo().factor * modeInfo().periods).toFixed(2)}）` : ''}${inp.levy ? '；已加 0.1% 保費徵費（未計徵費上限）' : '；未計保費徵費'}。`,
      r.bank.feasible ? `銀行儲蓄：年利率 ${pct(inp.bankRate)}，由 ${inp.currentAge} 歲儲到 ${inp.startAge - 1} 歲，${inp.startAge} 歲起每年提取。` : '銀行儲蓄：立即要用儲蓄交保費，沒有時間預先儲錢，不適用。',
      `儲蓄計劃：${consOn() && inp.calc === 'fixed' ? `保守情景，回報按 ${pct(consRate() / 100)} 計（假設回報 ${pct(state.pr / 100)} 減 ${state.cd}%）` : `假設年回報 ${pct(inp.planRate)}`}，供款 ${inp.planYears} 年，供款期後才開始提取；未供滿之前到期的保費要自行繳付。${r.cons ? `保守情景：供款不變，回報減 ${state.cd}%（${pct(r.cons.rate)}）計算足夠支付至幾歲。` : ''}`,
      inp.calc === 'fixed'
        ? `每月定額儲蓄：每月 ${money(inp.monthlySaving)}，每月月初供款、按月複息，每年年初提取當年保費；錢用完之後的保費要自行繳付。`
        : '兩者均假設每月月初供款、按月複息（以年利率計），每年年初提取當年保費，最後餘額為零。',
    ];
    const taxLine = inp.taxRate > 0
      ? `扣稅：按邊際稅率 ${pct(inp.taxRate, 0)}，今年可慳 <strong class="tax-hl">${money(r.tax.saved)}</strong>；${inp.startAge}–${inp.endAge} 歲累計約慳 <strong class="tax-hl">${money(r.tax.lifetimeSaved)}</strong>（每年最多扣 HK$8,000，假設稅制不變）。`
      : `扣稅：自願醫保合資格保費每名受保人每年最多可扣稅 HK$8,000，按最高累進稅率 17% 計，<strong class="tax-hl">每年最多慳 ${money(C.TAX_CAP * 0.17)}</strong>（上面數字未計扣稅；在左邊選邊際稅率可以計及）。`;
    $('assumptions').innerHTML = list.map((t) => `<li>${esc(t)}</li>`).join('') + `<li class="tax-li">${taxLine}</li>`;
  }

  // ---------- 開始 ----------
  // 手機「睇結果」浮動掣：結果區喺畫面入面就收埋
  function watchJump() {
    const jump = document.querySelector('.jump');
    if (!jump || !('IntersectionObserver' in window)) return;
    new IntersectionObserver((es) => {
      jump.classList.toggle('is-hidden', es.some((e) => e.isIntersecting));
    }, { rootMargin: '0px 0px -15% 0px' }).observe($('results')); // 結果一出現喺畫面就收埋「看結果」，唔好遮住頂部格
    // 填緊左邊資料時都收埋，唔好遮住輸入欄（2026-12 Impeccable 評審）
    const panel = document.querySelector('.panel');
    if (panel) {
      panel.addEventListener('focusin', () => jump.classList.add('is-typing'));
      panel.addEventListener('focusout', () => jump.classList.remove('is-typing'));
    }
  }

  function init() {
    watchJump();
    $('dataInfo').textContent = `${Object.values(DATA.products).map((p) => `${p.short.split('（')[0]} ${dateZh(p.effective)}`).join('、')} 生效版本`;
    fillProducts();
    bind();
    window.addEventListener('hashchange', () => {
      // 只有設定連結（例如貼上分享連結）先重新讀取；#secSave 呢類位置錨點唔理，免得重設方案
      if (!location.hash.includes('=')) { writeHash(); return; }
      if (sharedOpen()) story.bank = story.plan = story.delay = true;
      state = readHash(); syncControls(); render(); writeHash();
    });
    syncControls();
    writeHash();
    render();
  }
  init();
})();
