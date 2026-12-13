import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Use the same local server, disposable schema, and genuine tab session as the browser suite.
const runner = fileURLToPath(new URL('./run-playwright.mjs', import.meta.url));
const result = spawnSync(process.execPath, [
  runner, 'e2e/ats-analyzer.spec.ts', 'e2e/proxy-security.spec.ts', 'e2e/public-routes.spec.ts',
  '--project=desktop-1440x900', ...process.argv.slice(2),
], { stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
