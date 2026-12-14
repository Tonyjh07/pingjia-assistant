// huashu-chrome 桥的命令行包装：node tools/hc.mjs <cmd> [json-params]
// 用法示例：
//   node tools/hc.mjs tabs '{"action":"list"}'
//   node tools/hc.mjs snapshot '{}'
import { BridgeClient } from '../src/bridge-client.mjs';

const cmd = process.argv[2];
if (!cmd) {
  console.error('用法: node tools/hc.mjs <cmd> [json-params]');
  process.exit(2);
}
let params = {};
if (process.argv[3]) {
  try {
    params = JSON.parse(process.argv[3]);
  } catch (e) {
    console.error('params 不是合法 JSON: ' + e.message);
    process.exit(2);
  }
}
const tabId = params.tabId;

const client = new BridgeClient({ client: 'pingjia-script', label: '评教辅助脚本' });
try {
  const res = await client.call(cmd, params, tabId ? { tabId } : {});
  console.log(JSON.stringify(res, null, 2));
} catch (e) {
  console.error(`[${e.code || 'ERROR'}] ${e.message}`);
  process.exitCode = 1;
} finally {
  client.close();
}
