// 命令行入口：preview 纯本地预览；run 转发到浏览器自动填充。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { generateOne, GRADES } from './generate.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config.json');
const [command = 'preview', ...rest] = process.argv.slice(2);

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`找不到 ${CONFIG_PATH}，请复制 config.example.json 后填写`);
  }
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

if (command === 'preview') {
  const cfg = loadConfig();
  const defaultGrade = GRADES.includes(cfg.defaultGrade) ? cfg.defaultGrade : '优';
  console.log(`默认评级：${defaultGrade}`);
  console.log('指定评级：');
  for (const [name, grade] of Object.entries(cfg.grades || {})) {
    console.log(`  ${name} → ${grade}`);
  }
  console.log('\n示例生成（每次运行重新随机）：');
  const examples = Object.entries(cfg.grades || {}).slice(0, 3).map(([name, grade]) => ({ name, grade }));
  if (!examples.length) examples.push({ name: '示例老师', grade: defaultGrade });
  for (const t of examples) {
    const r = generateOne(t, cfg);
    console.log(`  ${r.name} [${r.grade}]  ${r.scores.join('/')}`);
    console.log(`    ${r.comment}`);
  }
  console.log('\n要看全部待评老师的完整计划（需浏览器在线）：node src/run.mjs --dry-run');
} else if (command === 'run') {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'src', 'run.mjs'), ...rest], { stdio: 'inherit' });
  process.exitCode = r.status ?? 1;
} else {
  console.error(`未知命令: ${command}\n可用: preview | run [--submit|--dry-run]`);
  process.exitCode = 2;
}
