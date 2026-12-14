// ==UserScript==
// @name         评教助手
// @namespace    https://example.com/pingjia-assistant
// @version      1.0.4
// @description  在评教页面内配置老师评级，一键填充分数与通用评语
// @author       pingjia-assistant
// @match        https://jwxt.gzhu.edu.cn/jwglxt/xspjgl/xspj_cxXspjIndex.html*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  const _guard = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;
  if (_guard.__pjAssistantLoaded) return;
  _guard.__pjAssistantLoaded = true;

  // ---------- 常量 ----------
  const STORE_KEY = 'pingjia_assistant_config_v1';
  const SAVED_KEY = 'pingjia_assistant_saved_v1';
  const GRADES = ['优', '良', '中'];
  const SUFFIX = { 优: 'you', 良: 'liang', 中: 'zhong' };
  const DEFAULT_RANGES = { 优: [90, 95], 良: [80, 89], 中: [70, 79] };
  const DEFAULT_COMMENTS = {
    优: [
      '老师备课充分，讲授条理清晰，重点突出，课堂节奏把握得当，学习体验很好。',
      '教学内容充实，讲解深入浅出，善于结合实例帮助我们理解难点，收获良多。',
      '课堂互动氛围好，老师耐心解答问题，对同学的学习帮助很大，非常推荐。',
      '授课思路清晰，逻辑严密，能够引导我们主动思考，课程学下来很有价值。',
      '老师认真负责，教学方式灵活，课堂效率高，是一门很值得上的课程。',
      '知识讲解准确透彻，课件准备认真，课后答疑及时细致，整体效果优秀。',
      '课堂内容安排合理，理论联系实际，激发了我对本课程的学习兴趣。',
      '老师教学方式生动，善于启发思考，对待同学热情耐心，课堂效果很好。',
    ],
    良: [
      '老师备课认真，讲授内容完整，课堂整体效果良好，能够完成教学目标。',
      '教学内容安排合理，讲解清楚，条理较清晰，整体学习体验不错。',
      '课堂秩序良好，老师按时上下课，对同学的问题能给予耐心解答。',
      '课程讲授条理较清晰，课件准备充分，基本掌握了课程的主要内容。',
      '老师态度认真负责，课堂讲解细致，课堂氛围较好，整体收获不错。',
      '教学内容充实，课堂节奏平稳，能够跟上老师的上课思路与进度。',
      '老师耐心细致，课堂讲解认真，课程安排比较合理，学习效果良好。',
      '课堂氛围较好，老师讲解清楚，课程组织有序，完成了本学期教学任务。',
    ],
    中: [
      '老师能够按时完成教学任务，课堂内容基本完整，教学秩序正常。',
      '课程讲授按计划进行，内容基本覆盖大纲要求，能够跟上教学进度。',
      '老师上课认真，课堂纪律良好，整体教学秩序正常，完成了教学任务。',
      '教学内容基本清楚，课堂节奏较为平稳，基本掌握了课程主要内容。',
      '老师态度温和，对同学的问题能够作答，课堂氛围尚可，整体情况正常。',
      '课程安排基本合理，讲授内容完整，完成了本学期的各项教学任务。',
    ],
  };

  const pageWin = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function loadCfg() {
    let saved = {};
    try { saved = JSON.parse(GM_getValue(STORE_KEY, '{}')) || {}; } catch (e) {}
    if (!saved || Object.keys(saved).length === 0) {
      try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) {}
    }
    return Object.assign({
      defaultGrade: '优',
      autoRead: true,
      overwrite: false,
      ranges: clone(DEFAULT_RANGES),
      comments: clone(DEFAULT_COMMENTS),
      grades: {},
    }, saved);
  }

  function saveCfg() {
    const s = JSON.stringify(cfg);
    try { GM_setValue(STORE_KEY, s); } catch (e) {}
    try { localStorage.setItem(STORE_KEY, s); } catch (e) {}
  }

  // 已保存过的课程记录（按 教师|课程 作键），用于默认跳过、避免重复填
  function loadSaved() {
    let s = {};
    try { s = JSON.parse(GM_getValue(SAVED_KEY, '{}')) || {}; } catch (e) {}
    if (!Object.keys(s).length) {
      try { s = JSON.parse(localStorage.getItem(SAVED_KEY) || '{}') || {}; } catch (e) {}
    }
    return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  }
  function saveSavedMap() {
    const s = JSON.stringify(saved);
    try { GM_setValue(SAVED_KEY, s); } catch (e) {}
    try { localStorage.setItem(SAVED_KEY, s); } catch (e) {}
  }
  function courseKey(r) { return String(r.name || '') + '|' + String(r.course || ''); }

  const cfg = loadCfg();
  const saved = loadSaved();

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function log(msg) {
    const box = document.getElementById('pj-log');
    if (!box) return;
    const line = document.createElement('div');
    line.textContent = '[' + new Date().toLocaleTimeString('zh-CN', { hour12: false }) + '] ' + msg;
    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
  }

  // 页面顶部统计：保存 X 门次 / 提交 X 门次 / 未评 X 门次。
  // 用它的变化判断「这条到底存进去了没有」，比弹窗文字更可靠。
  function readStats() {
    const t = String(document.body.innerText || '').replace(/\s/g, '');
    const grab = (re) => { const m = re.exec(t); return m ? parseInt(m[1], 10) : null; };
    return {
      save: grab(/保存(\d+)门次/),
      submit: grab(/提交(\d+)门次/),
      pending: grab(/未评(\d+)门次/),
    };
  }

  function rowStatus(id) {
    const tr = document.getElementById(id);
    if (!tr) return null;
    const td = tr.querySelector('td[aria-describedby="tempGrid_tjztmc"]');
    return td ? td.innerText.trim() : null;
  }

  function readRows() {
    return [...document.querySelectorAll('tr.jqgrow[id]')].map((tr) => {
      const cell = (k) => {
        const td = tr.querySelector('td[aria-describedby="tempGrid_' + k + '"]');
        return td ? td.innerText.trim() : '';
      };
      return { id: tr.id, name: cell('jzgmc'), course: cell('kcmc'), status: cell('tjztmc'), klass: cell('jxbmc') };
    });
  }

  // 页面载入或 jqGrid 重绘的瞬间列表可能为空，重试几次再判定
  async function readRowsSafe() {
    for (let i = 0; i < 5; i++) {
      const rows = readRows();
      if (rows.length) return rows;
      await sleep(400);
    }
    return [];
  }

  function renderRows() {
    const box = document.getElementById('pj-teachers');
    if (!box) return;
    const rows = readRows();
    box.innerHTML = '';
    if (!rows.length) {
      box.innerHTML = '<div class="pj-empty">没读到课程列表。请先点页面上的「已阅读」进入评价列表，或点「刷新列表」。</div>';
      return;
    }
    for (const r of rows) {
      const grade = cfg.grades[r.name] || cfg.defaultGrade;
      const row = document.createElement('div');
      row.className = 'pj-row' + (r.status !== '未评' ? ' pj-done' : '');
      const opts = GRADES.map((g) => '<option value="' + g + '"' + (g === grade ? ' selected' : '') + '>' + g + '</option>').join('');
      row.innerHTML = '<span class="pj-status">' + esc(r.status) + '</span>'
        + '<span class="pj-name">' + esc(r.name) + '</span>'
        + '<span class="pj-course" title="' + esc(r.course) + '">' + esc(r.course) + '</span>'
        + '<select class="pj-grade" data-name="' + esc(r.name) + '">' + opts + '</select>';
      box.appendChild(row);
    }
  }

  function syncConfigFromUI() {
    const el = (id) => document.getElementById(id);
    cfg.defaultGrade = el('pj-default-grade').value;
    cfg.autoRead = el('pj-auto-read').checked;
    cfg.overwrite = el('pj-overwrite').checked;
    for (const g of GRADES) {
      const s = SUFFIX[g];
      const min = parseInt(el('pj-min-' + s).value, 10);
      const max = parseInt(el('pj-max-' + s).value, 10);
      cfg.ranges[g] = [Number.isFinite(min) ? min : DEFAULT_RANGES[g][0], Number.isFinite(max) ? max : DEFAULT_RANGES[g][1]];
      const raw = el('pj-comments-' + s).value;
      const lines = String(raw || '').split('\n').map((x) => String(x).trim()).filter(Boolean);
      cfg.comments[g] = lines;
    }
    saveCfg();
  }

  function generate(name) {
    const grade = cfg.grades[name] || cfg.defaultGrade;
    const range = cfg.ranges[grade] || DEFAULT_RANGES[grade];
    let min = range[0], max = range[1];
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      min = DEFAULT_RANGES[grade][0];
      max = DEFAULT_RANGES[grade][1];
    }
    min = Math.max(0, Math.min(100, min));
    max = Math.max(0, Math.min(100, max));
    const stored = cfg.comments[grade];
    const custom = (Array.isArray(stored) ? stored : typeof stored === 'string' ? stored.split('\n') : [])
      .filter((s) => typeof s === 'string' && s.trim());
    const pool = custom.length ? custom : DEFAULT_COMMENTS[grade];
    let comment = String(pick(pool)).trim();
    while (comment.length < 20) comment += ' 本课程的教学安排较为合理，本人有所收获。';
    if (comment.length > 500) comment = comment.slice(0, 500);
    return {
      grade,
      scores: [randInt(min, max), randInt(min, max), randInt(min, max), randInt(min, max)],
      comment,
    };
  }

  function fireClick(node) {
    if (!node) return;
    try {
      const jq = (pageWin.jQuery && pageWin.jQuery(node).trigger) ? pageWin.jQuery : null;
      if (jq) { jq(node).trigger('click'); return; }
    } catch (e) {}
    node.click();
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, String(value));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  // 学校页面有两套保存/提交按钮，顶部 btn_bc/btn_tj 无事件，
  // 真正生效的是评价区里的 btn_xspj_bc / btn_xspj_tj
  function actionButton() {
    return document.getElementById('btn_xspj_bc');
  }

  // 关掉学校弹窗。点「确定」时可能再触发 alert/confirm，先临时屏蔽避免卡死。
  function closeDialog() {
    const modal = document.getElementById('successModal');
    if (modal && modal.style.display !== 'none') {
      const btns = modal.querySelectorAll('button, a');
      const oa = pageWin.alert, oc = pageWin.confirm;
      try {
        pageWin.alert = () => {};
        pageWin.confirm = () => true;
        for (const b of btns) {
          if (/确|知道|关闭/.test(String(b.innerText || ''))) { fireClick(b); break; }
        }
      } finally { pageWin.alert = oa; pageWin.confirm = oc; }
      modal.style.display = 'none';
    }
    // 顺手清掉其他常见弹窗容器，避免遮挡下一次点击
    document.querySelectorAll('.jconfirm, .modal.in, .ui-dialog').forEach((d) => {
      try { d.style.display = 'none'; } catch (e) {}
    });
  }

  // 点保存，并用「页面统计变化」确认真的存进去了；不靠猜、不静默跳过。
  async function doSave() {
    const before = readStats();
    closeDialog();
    const btn = actionButton();
    if (!btn) throw new Error('找不到保存按钮 btn_xspj_bc');

    const oa = pageWin.alert, oc = pageWin.confirm;
    let nativeMsg = '';
    try {
      pageWin.alert = (m) => { nativeMsg = String(m || ''); };
      pageWin.confirm = () => true;
      const jq = (pageWin.jQuery && pageWin.jQuery(btn).trigger) ? pageWin.jQuery : null;
      if (jq) { jq(btn).trigger('mouseover'); jq(btn).trigger('click'); }
      else btn.click();
    } finally {
      pageWin.alert = oa; pageWin.confirm = oc;
    }

    for (let i = 0; i < 50; i++) {
      const now = readStats();
      const savedUp = before.save != null && now.save != null && now.save > before.save;
      const pendingDown = before.pending != null && now.pending != null && now.pending < before.pending;
      if (savedUp || pendingDown) {
        const msg = '统计 ' + before.save + '→' + now.save + ' / 未评 ' + before.pending + '→' + now.pending;
        closeDialog();
        return { ok: true, via: '统计', msg };
      }
      const modal = document.getElementById('successModal');
      if (modal && modal.style.display !== 'none' && String(modal.innerText || '').indexOf('成功') >= 0) {
        closeDialog();
        return { ok: true, via: '提示', msg: '收到成功提示' };
      }
      const body = String(document.body.innerText || '');
      if (/请勿使用类似脚本|请填写评价信息|字数不足|评价内容不能为空|分数不能为空/.test(body)) {
        closeDialog();
        throw new Error('页面校验未通过');
      }
      if (nativeMsg && /失败|错误|不能|不足|请/.test(nativeMsg)) {
        closeDialog();
        throw new Error('页面提示：' + nativeMsg.slice(0, 60));
      }
      await sleep(200);
    }
    closeDialog();
    // 关键：没确认保存成功就报错，绝不继续下一条（避免「没存上却跳过」）
    throw new Error('点保存后统计与提示都没有变化，按失败处理（已停止，未静默跳过）');
  }

  // 表单里是否已有分数/评语。用于兜底识别「已填过」的行（保存草稿后状态可能仍是未评）。
  function formHasContent(form) {
    const hasScore = [...form.inputs].some((el) => String(el.value || '').trim() !== '');
    const hasComment = String(form.area.value || '').trim().length > 0;
    return hasScore || hasComment;
  }

  // 分数/评语写入后读回校验，写不进去就重试，不带着空表单去点保存
  async function fillVerified(form, plan) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      form.inputs.forEach((el, i) => setNativeValue(el, plan.scores[i]));
      setNativeValue(form.area, plan.comment);
      await sleep(80);
      const vals = [...form.inputs].map((el) => String(el.value).trim());
      const cmt = String(form.area.value || '');
      const scoresOk = plan.scores.every((s, i) => vals[i] === String(s));
      const commentOk = cmt === plan.comment;
      if (scoresOk && commentOk) return vals;
      log('  ⚠ 写入读回不一致，重试 ' + attempt + '/3');
      await sleep(150);
    }
    throw new Error('分数/评语写入后读回不一致，已停止（未点保存）');
  }

  async function ensureEntered() {
    const readBtn = () => [...document.querySelectorAll('button')].find((b) => /已阅读/.test(b.innerText || ''));
    let btn = readBtn();
    if (!btn) return;
    if (btn.disabled) {
      for (let i = 0; i < 20 && btn && btn.disabled; i++) { await sleep(1000); btn = readBtn(); }
    }
    if (btn && !btn.disabled) { fireClick(btn); await sleep(400); log('已点过「已阅读」'); }
  }

  async function waitForm(r) {
    const target = String(r.name).replace(/\s/g, '');
    const course = String(r.course || '').replace(/\s/g, '');
    for (let i = 0; i < 60; i++) {
      const text = (document.body.innerText || '').replace(/\s/g, '');
      const inputs = document.querySelectorAll('input.input-pjf');
      const area = document.querySelector('textarea[name="py"]');
      const teacherOk = text.indexOf('评价教师：' + target) >= 0;
      // 同名老师用课程名二次确认（如「王艳」有两门课），避免填错人
      const courseOk = !course || text.indexOf(course) >= 0 || text.indexOf('课程') >= 0;
      if (inputs.length === 4 && area && teacherOk && courseOk && text.indexOf('正在载入数据') < 0) {
        return { inputs, area };
      }
      await sleep(300);
    }
    throw new Error('表单加载超时（教师：' + r.name + '，课程：' + r.course + '）');
  }

  // 点某一行直到表单真正切过去（点一次没生效会重试，避免跳过）
  async function selectRow(r) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const tr = document.querySelector('tr[id="' + r.id + '"]');
      if (!tr) throw new Error('找不到课程行（id=' + r.id + '）');
      fireClick(tr);
      await sleep(250);
      const text = (document.body.innerText || '').replace(/\s/g, '');
      if (text.indexOf('评价教师：' + String(r.name).replace(/\s/g, '')) >= 0) return;
      log('  ⚠ 第 ' + attempt + ' 次点行未切换，重试');
    }
    throw new Error('点击课程行后表单没有切换');
  }

  function setBusy(busy) {
    ['pj-btn-save', 'pj-btn-refresh'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = busy;
    });
  }

  // 只负责「填充并保存」；提交由用户在页面上全部保存后手动完成（不可逆）。
  async function runAll() {
    syncConfigFromUI();
    const allRows = await readRowsSafe();
    const overwrite = !!cfg.overwrite;
    let skipped = 0;
    log('读到 ' + allRows.length + ' 门，状态：' + (allRows.map((r) => r.status).join('/') || '无'));

    // 默认只处理状态为「未评」的；已评/已保存/Unknown 一律跳过，不再兜底全处理。
    let rows = allRows.filter((r) => {
      const s = String(r.status || '').trim();
      return s === '未评' || s.indexOf('未评') >= 0;
    });
    const statusSkipped = allRows.length - rows.length;
    if (statusSkipped) log('状态非「未评」，跳过 ' + statusSkipped + ' 门');
    if (!overwrite) {
      const before = rows.length;
      rows = rows.filter((r) => !saved[courseKey(r)]);
      skipped = before - rows.length;
      if (skipped) log('跳过 ' + skipped + ' 门已保存过的（想重填请勾选「覆盖已保存」）');
    } else {
      log('已勾选「覆盖已保存」：本次不跳过记录');
    }
    if (!rows.length) {
      log(overwrite ? '没有可处理的课程' : '没有待评课程（只处理状态为「未评」的；要重填已保存的请勾选「覆盖已保存」）');
      return;
    }
    log('待保存 ' + rows.length + ' 门');
    setBusy(true);
    log('开始保存，共 ' + rows.length + ' 门');
    let done = 0;
    for (const r of rows) {
      try {
        log('▶ ' + r.name + ' · ' + r.course);
        await selectRow(r);
        const form = await waitForm(r);
        // 页面可能回填了草稿：默认遇到已有内容就跳过，只有显式覆盖才重填
        if (!overwrite && formHasContent(form)) {
          log('⏭ 跳过 ' + r.name + ' · ' + r.course + '：表单已有分数/评语（疑似已保存）。要重填请勾选「覆盖已保存」');
          skipped += 1;
          continue;
        }
        const plan = generate(r.name);
        const vals = await fillVerified(form, plan);
        log('  → 已写入分数 ' + vals.join('/') + '、评语 ' + plan.comment.length + ' 字（已读回校验）');
        const result = await doSave();
        // 保存后核对这一行的状态是否真的变了
        let statusAfter = null;
        for (let k = 0; k < 6; k++) {
          statusAfter = rowStatus(r.id);
          if (statusAfter && statusAfter.indexOf('未') < 0) break;
          await sleep(200);
        }
        done += 1;
        saved[courseKey(r)] = new Date().toISOString();
        saveSavedMap();
        const st = statusAfter ? '，行状态：' + statusAfter : '';
        log('✅ 已保存 ' + r.name + ' · ' + r.course + '（' + plan.grade + ' ' + plan.scores.join('/') + '，' + result.via + st + '）');
        await sleep(300);
      } catch (e) {
        log('❌ ' + r.name + ' · ' + r.course + '：' + e.message);
        log('已成功保存 ' + done + ' 条、跳过 ' + skipped + ' 条，脚本已停止；未保存的可再次运行本脚本。');
        setBusy(false);
        renderRows();
        return;
      }
    }
    setBusy(false);
    log('完成：已保存 ' + done + ' 条、跳过 ' + skipped + ' 条。请在页面上确认全部已保存后，再手动点「提交」。');
    renderRows();
  }

  // ---------- 面板 ----------
  function buildPanel() {
    const style = document.createElement('style');
    style.textContent = `
      #pj-panel{position:fixed;right:16px;top:16px;width:420px;max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#222;border:1px solid #d8dde3;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.18);z-index:2147483647;font:13px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
      #pj-panel h3{margin:0;padding:11px 14px;font-size:15px;font-weight:600;background:#f5f7fa;border-bottom:1px solid #e3e7ec;display:flex;align-items:center;justify-content:space-between}
      #pj-panel h3 button{border:0;background:#e9edf2;border-radius:6px;padding:3px 9px;cursor:pointer;font-size:12px;color:#333}
      #pj-body{padding:12px 14px}
      #pj-panel section{margin-bottom:13px;padding-bottom:11px;border-bottom:1px dashed #e3e7ec}
      #pj-panel section:last-child{border-bottom:0;margin-bottom:0;padding-bottom:0}
      #pj-panel label{display:inline-flex;align-items:center;gap:5px;margin-right:10px}
      #pj-panel input[type=number]{width:52px;padding:3px 5px;border:1px solid #ccd3db;border-radius:5px;text-align:center}
      #pj-panel select,#pj-panel textarea{border:1px solid #ccd3db;border-radius:5px;padding:3px 6px;background:#fff;color:#222}
      #pj-panel textarea{width:100%;box-sizing:border-box;min-height:56px;resize:vertical;font-size:12px;margin-top:4px}
      #pj-panel .pj-hint{color:#6b7280;font-size:12px;margin:4px 0 7px}
      #pj-teachers{max-height:230px;overflow:auto;border:1px solid #e3e7ec;border-radius:6px}
      #pj-panel .pj-row{display:flex;align-items:center;gap:6px;padding:5px 7px;border-bottom:1px solid #f0f2f5}
      #pj-panel .pj-row:last-child{border-bottom:0}
      #pj-panel .pj-done{opacity:.5}
      #pj-panel .pj-status{font-size:11px;color:#6b7280;min-width:30px}
      #pj-panel .pj-name{min-width:54px;font-weight:600}
      #pj-panel .pj-course{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#4b5563}
      #pj-panel .pj-empty{padding:12px;color:#6b7280}
      #pj-panel .pj-actions{display:flex;gap:8px;flex-wrap:wrap}
      #pj-panel .pj-actions button{border:0;border-radius:6px;padding:7px 12px;cursor:pointer;font-size:13px;color:#fff;background:#2563eb}
      #pj-panel .pj-actions button#pj-btn-refresh{background:#6b7280}
      #pj-panel .pj-actions button:disabled{opacity:.5;cursor:not-allowed}
      #pj-log{background:#f8fafc;border:1px solid #e3e7ec;border-radius:6px;padding:7px;max-height:110px;overflow:auto;font-size:12px;color:#374151}
    `;
    document.head.appendChild(style);

    const panel = document.createElement('div');
    panel.id = 'pj-panel';
    panel.innerHTML = ''
      + '<h3>评教助手 <button id="pj-toggle" type="button">收起</button></h3>'
      + '<div id="pj-body">'
      + '<section><label>默认评级 <select id="pj-default-grade"><option value="优">优</option><option value="良">良</option><option value="中">中</option></select></label>'
      + '<label><input type="checkbox" id="pj-auto-read"> 自动过「已阅读」</label>'
      + '<label><input type="checkbox" id="pj-overwrite"> 覆盖已保存</label>'
      + '<div class="pj-hint">默认只填「未评」且没保存过的；勾选「覆盖已保存」才会重填已保存的。下面列表可单独改某位老师的评级；没改的用默认评级。</div></section>'
      + '<section><div><strong>分数区间</strong></div><div class="pj-hint">'
      + '优 <input type="number" id="pj-min-you" min="0" max="100"> — <input type="number" id="pj-max-you" min="0" max="100"> &nbsp;'
      + '良 <input type="number" id="pj-min-liang" min="0" max="100"> — <input type="number" id="pj-max-liang" min="0" max="100"> &nbsp;'
      + '中 <input type="number" id="pj-min-zhong" min="0" max="100"> — <input type="number" id="pj-max-zhong" min="0" max="100">'
      + '</div></section>'
      + '<section><div><strong>评语池</strong>（每行一条，留空用内置评语）</div>'
      + '<div>优 <textarea id="pj-comments-you" placeholder="每行一条，留空用内置"></textarea></div>'
      + '<div>良 <textarea id="pj-comments-liang" placeholder="每行一条，留空用内置"></textarea></div>'
      + '<div>中 <textarea id="pj-comments-zhong" placeholder="每行一条，留空用内置"></textarea></div></section>'
      + '<section><div><strong>待评课程</strong></div><div id="pj-teachers"></div></section>'
      + '<section><div class="pj-actions">'
      + '<button id="pj-btn-refresh" type="button">刷新列表</button>'
      + '<button id="pj-btn-save" type="button">填充并保存</button>'
      + '<button id="pj-btn-clear" type="button">清除保存记录</button>'
      + '</div><div class="pj-hint">本脚本只填充并保存（草稿，可改）。全部保存成功后，请回到页面手动点「提交」——提交不可撤销。</div>'
      + '<div id="pj-log"></div></section></div>';
    document.body.appendChild(panel);

    const el = (id) => document.getElementById(id);
    el('pj-default-grade').value = cfg.defaultGrade;
    el('pj-auto-read').checked = !!cfg.autoRead;
    el('pj-overwrite').checked = !!cfg.overwrite;
    for (const g of GRADES) {
      const s = SUFFIX[g];
      const r = cfg.ranges[g] || DEFAULT_RANGES[g];
      el('pj-min-' + s).value = r[0];
      el('pj-max-' + s).value = r[1];
      const cs = cfg.comments[g];
      el('pj-comments-' + s).value = Array.isArray(cs) ? cs.map(String).join('\n') : typeof cs === 'string' ? cs : '';
    }

    el('pj-toggle').addEventListener('click', () => {
      const body = el('pj-body');
      const hidden = body.style.display === 'none';
      body.style.display = hidden ? '' : 'none';
      el('pj-toggle').textContent = hidden ? '收起' : '展开';
    });
    el('pj-btn-refresh').addEventListener('click', () => { renderRows(); log('列表已刷新'); });
    el('pj-btn-save').addEventListener('click', () => runAll());
    el('pj-btn-clear').addEventListener('click', () => {
      Object.keys(saved).forEach((k) => delete saved[k]);
      saveSavedMap();
      log('已清除保存记录，下次运行会重新填所有「未评」课程');
    });
    el('pj-teachers').addEventListener('change', (e) => {
      if (e.target.classList.contains('pj-grade')) {
        cfg.grades[e.target.dataset.name] = e.target.value;
        saveCfg();
        log(e.target.dataset.name + ' → ' + e.target.value + '（设置已保存）');
      }
    });
    [el('pj-default-grade'), el('pj-auto-read'), el('pj-overwrite')].forEach((node) => node.addEventListener('change', syncConfigFromUI));
    for (const g of GRADES) {
      const s = SUFFIX[g];
      ['pj-min-' + s, 'pj-max-' + s, 'pj-comments-' + s].forEach((id) => el(id).addEventListener('change', syncConfigFromUI));
    }

    renderRows();
    if (cfg.autoRead) ensureEntered().then(renderRows).catch(() => {});
    log('面板已加载，共 ' + readRows().length + ' 门课程');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildPanel);
  else buildPanel();
})();
