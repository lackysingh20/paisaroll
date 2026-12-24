/**
 * Prints the api's memory, CPU and event-loop delay once a minute, from inside its process:
 *   node --expose-gc --import ./load/probe.mjs apps/api/dist/server.js
 * One JSON line on stderr each time. For soaks on a local machine, never in a deployed service.
 * "live" is the heap after a forced clean-up: the figure that shows a leak.
 */
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';

const delay = monitorEventLoopDelay({ resolution: 10 });
delay.enable();
let cpu = process.cpuUsage();
let utilization = performance.eventLoopUtilization();
let since = performance.now();

const mb = (bytes) => +(bytes / 2 ** 20).toFixed(1);
const ms = (ns) => +(ns / 1e6).toFixed(1);

setInterval(() => {
  const now = performance.now();
  const used = process.cpuUsage(cpu);
  const memory = process.memoryUsage();
  const line = {
    at: new Date().toISOString(),
    cpuPercent: +((used.user + used.system) / 10 / (now - since)).toFixed(1),
    busyPercent: +(performance.eventLoopUtilization(utilization).utilization * 100).toFixed(1),
    rssMB: mb(memory.rss),
    delayMs: { p99: ms(delay.percentile(99)), max: ms(delay.max) },
  };
  delay.reset();
  globalThis.gc?.();
  line.liveMB = mb(process.memoryUsage().heapUsed);
  process.stderr.write(`${JSON.stringify(line)}\n`);
  cpu = process.cpuUsage();
  utilization = performance.eventLoopUtilization();
  since = performance.now();
}, 60_000).unref();
