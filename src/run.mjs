// 评教自动填充主流程。
//   node src/run.mjs               预览 + 填充 + 点「保存」（草稿，安全）
//   node src/run.mjs --submit      填充 + 点「提交」（需 config.allowSubmit=true）
//   node src/run.mjs --dry-run     只预览，不碰页面
import fs from 'node:fs';
import path from 'node:path';
import { BridgeClient } from './bridge-client.mjs';
import { generateOne, GRADES } from './generate.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config.json');
const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry-run');
const SUBMIT = args.has('--submit');

if (!fs.existsSync(CONFIG_PATH)) {
  console.error(`找不到 ${CONFIG_PATH}。请复制 config.example.json 为 config.json 并填写。`);
  process.exit(2);
}
const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
if (SUBMIT && cfg.allowSubmit !== true) {
  console.error('为防误提交：使用 --submit 前，请在 config.json 中把 allowSubmit 设为 true。');
  process.exit(2);
}
const tabId = cfg.tabId;
if (!tabId && !DRY) {
  console.error('请在 config.json 里填 tabId（用 node tools/hc.mjs tabs \'{"action":"list"}\' 查）。');
  process.exit(2);
}
const grades = cfg.grades || {};
const defaultGrade = GRADES.includes(cfg.defaultGrade) ? cfg.defaultGrade : '优';
for (const [name, g] of Object.entries(grades)) {
  if (!GRADES.includes(g)) throw new Error(`老师「${name}」的评级非法：${g}（只能是 优/良/中）`);
}

const client = new BridgeClient({ client: 'pingjia-script', label: '评教自动填充' });
const call = (cmd, params = {}) => client.call(cmd, params, tabId ? { tabId } : {});

function parseEval(res) {
  let v = res.text ?? res.result ?? res.data;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { /* 原样返回 */ }
    if (typeof v === 'string') {
      try { v = JSON.parse(v); } catch { /* 原样返回 */ }
    }
  }
  return v;
}

// 页面第一次打开有「已阅读 N 秒」倒计时，倒计时结束才能进评价列表。
async function ensureEntered() {
  const snap = await call('snapshot', {});
  if (!/button\s+"已阅读/.test(snap.text)) return;
  console.log('等待「已阅读」倒计时结束…');
  await new Promise((r) => setTimeout(r, 6000));
  const s2 = await call('snapshot', {});
  const m = s2.text.match(/\[(e[\w@]+)\]\s+button\s+"已阅读/);
  if (m) await call('click', { ref: m[1], snapshotId: s2.snapshotId });
  await call('wait', { for: 'selector', value: 'input.input-pjf', timeout: 15000 });
}

async function readRows() {
  const expr = `JSON.stringify([...document.querySelectorAll('tr.jqgrow[id]')].map(tr => {
    const cell = k => { const td = tr.querySelector('td[aria-describedby="tempGrid_'+k+'"]'); return td ? td.innerText.trim() : ''; };
    return { id: tr.id, name: cell('jzgmc'), course: cell('kcmc'), status: cell('tjztmc'), class: cell('jxbmc') };
  }))`;
  return parseEval(await call('eval', { expr }));
}

function parseRefs(text) {
  const scoreRefs = [...text.matchAll(/\[(e[\w@]+)\]\s+textbox\s+"打分范围:0-100"/g)].map((m) => m[1]);
  const commentRef = text.match(/\[(e[\w@]+)\]\s+textbox\s+"请输入评语/)?.[1];
  return { scoreRefs, commentRef };
}

async function main() {
  await client.connect();
  if (!client.extensionOnline) throw new Error('Chrome 扩展没连上桥，请点工具栏图标「重连」后重试');

  await ensureEntered();
  const rows = await readRows();
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('没读到待评列表，请确认已在页面上点过「已阅读」');
  const pending = rows.filter((r) => r.status === '未评');
  console.log(`页面共 ${rows.length} 门次，其中未评 ${pending.length} 门次。\n`);

  const plan = pending.map((r) => {
    const grade = grades[r.name] || defaultGrade;
    return { row: r, ...generateOne({ name: r.name, grade }, cfg) };
  });

  console.log('本次将填写：');
  for (const p of plan) {
    console.log(`  [${p.row.id}] ${p.name} · ${p.row.course} [${p.grade}]  ${p.scores.join('/')}  ${p.comment.slice(0, 24)}…`);
  }
  console.log('');
  if (DRY) {
    console.log('（--dry-run：只预览，未修改页面）');
    return;
  }

  const action = SUBMIT ? '提交' : '保存';
  let done = 0;
  for (const p of plan) {
    try {
      // 1. 选中该行，等待右侧表单加载
      await call('click', { selector: `tr[id="${p.row.id}"]` });
      await call('wait', { for: 'selector', value: 'input.input-pjf', timeout: 15000 });

      // 2. 从新快照取本轮 refs
      const snap = await call('snapshot', {});
      const { scoreRefs, commentRef } = parseRefs(snap.text);
      if (scoreRefs.length !== 4 || !commentRef) {
        throw new Error(`表单 refs 解析失败：分数 ${scoreRefs.length} 个，评语框 ${commentRef || '无'}`);
      }

      // 3. 一次填完 4 个分数 + 评语
      const fields = [
        ...scoreRefs.map((ref, i) => ({ ref, text: String(p.scores[i]) })),
        { ref: commentRef, text: p.comment },
      ];
      const filled = await call('fill', { fields, snapshotId: snap.snapshotId });

      // 4. 保存 / 提交。从 fill 返回的新快照里取按钮 ref，避免 ref 过期。
      const buttonRef = filled.text.match(new RegExp(`\\[(e[\\w@]+)\\]\\s+button\\s+"${action}"`))?.[1];
      if (!buttonRef) throw new Error(`找不到「${action}」按钮`);
      const res = await call('click', { ref: buttonRef, snapshotId: filled.snapshotId });
      const alerts = res.alerts || [];
      if (alerts.length) console.log(`  页面提示：${JSON.stringify(alerts)}`);

      done += 1;
      console.log(`  ✅ ${p.name} · ${p.row.course} 已${action}`);
    } catch (e) {
      console.error(`  ❌ ${p.name} · ${p.row.course} 失败：${e.message}`);
      console.error(`     已成功 ${done}/${plan.length} 条。脚本在此停止，未完成的可再次运行。`);
      process.exitCode = 1;
      return;
    }
  }
  console.log(`\n完成：${done}/${plan.length} 条已${action}。`);
  if (!SUBMIT) console.log('当前只是「保存」草稿。确认无误后，在 config.json 设 allowSubmit:true 并运行 --submit。');
}

main().catch((e) => {
  console.error(`失败：${e.message}`);
  process.exitCode = 1;
}).finally(() => client.close());
