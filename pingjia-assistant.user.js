// ==UserScript==
// @name         评教助手
// @namespace    https://example.com/pingjia-assistant
// @version      1.0.2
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

  const cfg = loadCfg();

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
  function actionButton(mode) {
    return document.getElementById(mode === 'submit' ? 'btn_xspj_tj' : 'btn_xspj_bc');
  }

  function closeDialog() {
    const modal = document.getElementById('successModal');
    if (!modal || modal.style.display === 'none') return false;
    const btns = modal.querySelectorAll('button, a');
    for (const b of btns) {
      if (/确/.test((b.innerText || '') + '')) { fireClick(b); return true; }
    }
    // 兜底：直接隐藏
    modal.style.display = 'none';
    return true;
  }

  // 点按钮后等待学校返回的成功提示，确认成功再关掉它
  async function clickAndConfirm(mode) {
    closeDialog();
    const btn = actionButton(mode);
    if (!btn) throw new Error('找不到保存/提交按钮（btn_xspj_）');
    const jq = (pageWin.jQuery && pageWin.jQuery(btn).trigger) ? pageWin.jQuery : null;
    if (jq) { jq(btn).trigger('mouseover'); jq(btn).trigger('click'); }
    else { btn.click(); }

    for (let i = 0; i < 40; i++) {
      const modal = document.getElementById('successModal');
      const alertBox = document.querySelector('.jconfirm, .ui-dialog, .modal.in');
      if (modal && modal.style.display !== 'none' && (modal.innerText || '').indexOf('成功') >= 0) {
        const msg = (modal.innerText || '').replace(/\s+/g, ' ').trim();
        closeDialog();
        return { ok: true, msg };
      }
      // 校验失败的提示（如评语字数、分数区间、反注入提示）
      const errText = (document.body.innerText || '');
      if (errText.indexOf('请勿使用类似脚本') >= 0 || errText.indexOf('请填写评价信息') >= 0 || errText.indexOf('字数不足') >= 0) {
        closeDialog();
        throw new Error('页面校验未通过：' + errText.slice(errText.indexOf('请勿') >= 0 ? errText.indexOf('请勿') : 0, 60));
      }
      await sleep(200);
      if (alertBox && i > 3) break;
    }
    return { ok: false };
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

  async function waitForm(name) {
    const target = String(name).replace(/\s/g, '');
    for (let i = 0; i < 60; i++) {
      const text = (document.body.innerText || '').replace(/\s/g, '');
      const inputs = document.querySelectorAll('input.input-pjf');
      const area = document.querySelector('textarea[name="py"]');
      if (inputs.length === 4 && area && text.indexOf('评价教师：' + target) >= 0 && text.indexOf('正在载入数据') < 0) {
        return { inputs, area };
      }
      await sleep(300);
    }
    throw new Error('表单加载超时，请确认已进入评价列表');
  }

  function setBusy(busy) {
    ['pj-btn-save', 'pj-btn-submit', 'pj-btn-refresh'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = busy;
    });
  }

  async function runAll(mode) {
    syncConfigFromUI();
    const allRows = await readRowsSafe();
    log('读到 ' + allRows.length + ' 门，状态：' + (allRows.map((r) => r.status).join('/') || '无'));
    let rows = allRows.filter((r) => String(r.status || '').indexOf('未') >= 0);
    if (!rows.length && allRows.length) {
      log('状态匹配为空，改为处理全部 ' + allRows.length + ' 门');
      rows = allRows.slice();
    }
    if (!rows.length) { log('没有待评课程（见上方状态）'); return; }
    log('待填 ' + rows.length + ' 门');
    const label = mode === 'submit' ? '提交' : '保存';
    if (mode === 'submit' && !confirm('即将提交 ' + rows.length + ' 门课程的评教，提交后无法修改。确定继续？')) {
      log('已取消提交');
      return;
    }
    setBusy(true);
    log('开始' + label + '，共 ' + rows.length + ' 门');
    let done = 0;
    for (const r of rows) {
      try {
        fireClick(document.querySelector('tr[id="' + r.id + '"]'));
        const form = await waitForm(r.name);
        const plan = generate(r.name);
        form.inputs.forEach((el, i) => setNativeValue(el, plan.scores[i]));
        setNativeValue(form.area, plan.comment);
        const written = [...form.inputs].map((el) => el.value).join('/');
        log('  → 已写入分数 ' + written + '、评语 ' + plan.comment.length + ' 字');
        const origin = pageWin.confirm;
        pageWin.confirm = () => true;
        let result;
        try { result = await clickAndConfirm(mode); }
        finally { pageWin.confirm = origin; }
        if (!result.ok) {
          throw new Error(label + '未生效（未收到成功提示，可能被页面校验拦截）');
        }
        done += 1;
        log('✅ ' + r.name + ' · ' + r.course + ' 已' + label + '（' + plan.grade + ' ' + plan.scores.join('/') + '）');
        await sleep(500);
      } catch (e) {
        log('❌ ' + r.name + ' · ' + r.course + '：' + e.message);
        log('已成功 ' + done + '/' + rows.length + ' 条，脚本已停止；剩余可再次运行。');
        break;
      }
    }
    setBusy(false);
    log('完成 ' + done + '/' + rows.length + ' 条');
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
      #pj-panel .pj-actions button#pj-btn-submit{background:#dc2626}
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
      + '<div class="pj-hint">下面列表可单独改某位老师的评级；没改的用默认评级。</div></section>'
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
      + '<button id="pj-btn-submit" type="button">填充并提交</button>'
      + '</div><div class="pj-hint">「保存」是草稿还能改；「提交」不可撤销，会先弹确认。</div>'
      + '<div id="pj-log"></div></section></div>';
    document.body.appendChild(panel);

    const el = (id) => document.getElementById(id);
    el('pj-default-grade').value = cfg.defaultGrade;
    el('pj-auto-read').checked = !!cfg.autoRead;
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
    el('pj-btn-save').addEventListener('click', () => runAll('save'));
    el('pj-btn-submit').addEventListener('click', () => runAll('submit'));
    el('pj-teachers').addEventListener('change', (e) => {
      if (e.target.classList.contains('pj-grade')) {
        cfg.grades[e.target.dataset.name] = e.target.value;
        saveCfg();
        log(e.target.dataset.name + ' → ' + e.target.value + '（设置已保存）');
      }
    });
    [el('pj-default-grade'), el('pj-auto-read')].forEach((node) => node.addEventListener('change', syncConfigFromUI));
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
