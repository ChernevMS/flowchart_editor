import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'flowchart-smoke-'));
const exe = path.resolve(
  'src-tauri/target/debug/flowchart-editor' + (process.platform === 'win32' ? '.exe' : '')
);
const child = spawn(exe, [], {
  stdio: 'inherit',
  env: {
    ...process.env,
    FLOWCHART_TEST_DIR: directory,
    XDG_CONFIG_HOME: directory,
    XDG_DATA_HOME: directory,
    XDG_CACHE_HOME: directory
  }
});
const timer = setTimeout(() => {
  console.error('Desktop smoke timed out');
  child.kill('SIGKILL');
}, 45000);
try {
  const code = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', resolve);
  });
  if (code !== 0) process.exitCode = 1;
} finally {
  clearTimeout(timer);
  fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
