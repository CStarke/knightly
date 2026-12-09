/**
 * Knightly Unified Development Runner
 *
 * Spawns both the Express backend server and the Expo React Native dev server
 * concurrently from a single terminal with interactive keyboard pass-through.
 */

const { spawn } = require('child_process');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const clientRoot = path.join(projectRoot, 'client');
// Resolve the client's SDK so the older root Expo dependency cannot be selected.
const expoCli = require.resolve('expo/bin/cli', { paths: [clientRoot] });
let isCleaningUp = false;

console.log('⚔️  Starting Knightly Backend Server & Expo Client...\n');

// 1. Start Express Backend (:3000)
// Spawn Node directly so cleanup owns the server, without an intermediate shell.
const serverProcess = spawn(process.execPath, ['server/server.js'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  cwd: projectRoot,
});

serverProcess.on('error', (err) => {
  console.error('❌ [Backend Error]:', err.message);
});

serverProcess.on('exit', (code, signal) => {
  if (isCleaningUp) return;
  if (code !== 0 && code !== null) {
    console.error(`❌ [Backend Exited] Exit code: ${code}, signal: ${signal}`);
  }
  cleanup(code ?? 1);
});

// 2. Start Expo normally over LAN and preserve its interactive QR-code terminal.
// Direct launch lets Ctrl+C stop Metro itself, preventing stale servers on restart.
// Forward optional arguments from `npm run dev -- <options>` without forcing a tunnel.
const clientProcess = spawn(process.execPath, [expoCli, 'start', ...process.argv.slice(2)], {
  stdio: 'inherit',
  cwd: clientRoot,
});

clientProcess.on('error', (err) => {
  console.error('❌ [Expo Error]:', err.message);
});

// Stop both owned processes when either exits, or when the terminal is interrupted.
clientProcess.on('exit', (code) => {
  if (!isCleaningUp) cleanup(code ?? 1);
});

function cleanup(exitCode = 0) {
  if (isCleaningUp) return;
  isCleaningUp = true;
  try {
    serverProcess.kill();
  } catch {}
  try {
    clientProcess.kill();
  } catch {}
  process.exit(exitCode);
}

// Signal callbacks receive the signal name, so pass an explicit numeric exit code.
process.on('SIGINT', () => cleanup());
process.on('SIGTERM', () => cleanup());
