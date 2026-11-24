import {readdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

// The native-only group uses the dsh-go App development kit. Everything else
// should be runnable on a desktop CI runner without the mobile bridge.
const native = new Set([
  'edge-fixes.test.js', 'manager.test.js', 'native-headers.test.js',
  'optimization.test.js', 'release-native.test.js', 'ui-redesign.test.js',
])
const root = new URL('../', import.meta.url)
const tests = (await readdir(new URL('test/', root)))
  .filter(name => /\.test\.m?js$/.test(name) && !native.has(name))
  .sort().map(name => `test/${name}`)
if (!tests.length) throw Error('No desktop tests found.')
const result = spawnSync(process.execPath, ['--test', ...tests], {cwd: fileURLToPath(root), stdio: 'inherit'})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
