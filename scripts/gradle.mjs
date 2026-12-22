// Runs the Android Gradle wrapper on macOS, Linux or Windows: node scripts/gradle.mjs assembleDebug
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const { status, error } = spawnSync(windows ? 'gradlew.bat' : './gradlew', process.argv.slice(2), {
  cwd: fileURLToPath(new URL('../android', import.meta.url)),
  stdio: 'inherit',
  shell: windows,
});
if (error) console.error(error.message);
process.exit(status ?? 1);
