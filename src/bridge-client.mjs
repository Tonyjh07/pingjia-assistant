// 自动定位 huashu-chrome 的 BridgeClient，避免写死本机账户目录。
// 查找顺序：HUASHU_CHROME_DIR 环境变量 → Windows npx 缓存 → macOS/Linux npx 缓存。
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

function findRpc() {
  const home = os.homedir();
  const roots = [];
  if (process.env.HUASHU_CHROME_DIR) roots.push(path.resolve(process.env.HUASHU_CHROME_DIR));
  roots.push(path.join(home, 'AppData', 'Local', 'npm-cache', '_npx'));
  roots.push(path.join(home, '.npm', '_npx'));

  for (const root of roots) {
    const direct = path.join(root, 'src', 'lib', 'rpc.js');
    if (fs.existsSync(direct)) return direct;
    let entries;
    try { entries = fs.readdirSync(root); } catch (e) { continue; }
    for (const d of entries) {
      const candidate = path.join(root, d, 'node_modules', 'huashu-chrome', 'src', 'lib', 'rpc.js');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  throw new Error('找不到 huashu-chrome 包。请设置环境变量 HUASHU_CHROME_DIR 指向它的安装目录。');
}

const { BridgeClient } = await import(pathToFileURL(findRpc()).href);
export { BridgeClient };
