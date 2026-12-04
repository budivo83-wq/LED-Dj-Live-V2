import fs from 'node:fs';
import os from 'node:os';
import { isIP } from 'node:net';
import { ARTNET_LIVE_DEFAULTS } from '../shared/artnet_live_defaults.js';
const file = new URL('../data/artnet-live-config.json', import.meta.url);
const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
const config = { ...ARTNET_LIVE_DEFAULTS, ...(saved.config || saved) };
const interfaces = Object.entries(os.networkInterfaces()).flatMap(([name, entries]) => entries
  .filter(e => e.family === 'IPv4' && !e.internal).map(e => ({ name, address: e.address, netmask: e.netmask })));
const issues = [];
if (isIP(config.outputIp) !== 4) issues.push('OUTPUT_IP_INVALID');
if (!interfaces.some(e => e.address === config.bindIp)) issues.push('BIND_IP_NOT_ON_LOCAL_INTERFACE');
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) issues.push('PORT_INVALID');
console.log(JSON.stringify({ ok: !issues.length, configFile: file.pathname,
  target: `${config.outputIp}:${config.port}`, bindIp: config.bindIp, interfaces, issues,
  notes: ['Read-only check; no UDP sent.', 'Mapping route IPs and ports must also match the receiver.',
    'This does not prove device reachability, firmware support or LED operation.'] }, null, 2));
process.exitCode = issues.length ? 1 : 0;
