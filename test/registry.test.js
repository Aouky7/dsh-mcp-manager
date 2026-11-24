import test from 'node:test'
import assert from 'node:assert/strict'
import {createRegistryClient} from '../lib/registry.js'

const pkg = (over = {}) => ({registryType: 'npm', identifier: '@acme/mcp', version: '1.2.3', transport: {type: 'stdio'}, ...over})
const python = (over = {}) => pkg({registryType: 'pypi', identifier: 'Acme_MCP', version: '1.0', ...over})
const image = (identifier, over = {}) => ({registryType: 'oci', identifier, transport: {type: 'stdio'}, ...over})
const server = (name, packages, remotes) => ({server: {name, description: 'Example', version: '9.9.9', packages, remotes}})

async function search(...servers) {
  let requests = 0
  const client = createRegistryClient({fetchImpl: async (url, init) => {
    requests++
    const endpoint = new URL(url)
    assert.equal(endpoint.origin, 'https://registry.modelcontextprotocol.io')
    assert.equal(endpoint.searchParams.get('search'), 'demo')
    assert.equal(init.redirect, 'error')
    assert.deepEqual(init.headers, {accept: 'application/json'})
    return {ok: true, json: async () => ({servers})}
  }})
  const result = await client.search('demo')
  assert.equal(requests, 1)
  assert.equal(result.unreachable, false)
  return result.servers
}

async function skips(fixtures) {
  // The client reads at most 20 Registry results per search.
  for (let i = 0; i < fixtures.length; i += 20) {
    const rows = fixtures.slice(i, i + 20).map((item, j) => server(`com.example/candidate-${j}`, [item]))
    assert.deepEqual(await search(...rows), [])
  }
}

test('pins the package version, keeps the server version separate and retains remote priority', async () => {
  const rows = await search(
    server('com.example/npm', [pkg({version: '2.8.0-rc.1+build.05', registryBaseUrl: 'https://registry.npmjs.org/'})]),
    server('com.example/python', [python({version: '2!1.0rc1.post2.dev3+build.04', registryBaseUrl: 'https://pypi.org'})]),
    server('com.example/remote', [pkg()], [
      {type: 'sse', url: 'https://remote.example/sse'},
      {type: 'streamable-http', url: 'https://remote.example/mcp', headers: [{name: 'X-API-Key'}]},
    ]),
  )
  assert.equal(rows.length, 3)
  assert.equal(rows[0].version, '9.9.9')
  assert.equal(rows[0].command, 'npx')
  assert.equal(rows[0].registryType, 'npm')
  assert.equal(rows[0].packageRef, '@acme/mcp@2.8.0-rc.1+build.05')
  assert.deepEqual(rows[0].args, ['-y', rows[0].packageRef])
  assert.equal(rows[1].command, 'uvx')
  assert.equal(rows[1].registryType, 'pypi')
  assert.equal(rows[1].packageRef, 'Acme_MCP==2!1.0rc1.post2.dev3+build.04')
  assert.deepEqual(rows[1].args, ['Acme_MCP@2!1.0rc1.post2.dev3+build.04'])
  assert.equal(rows[2].transport, 'streamable-http')
  assert.equal(rows[2].url, 'https://remote.example/mcp')
  assert.equal(rows[2].command, null)
  assert.deepEqual(rows[2].headerNames, ['X-API-Key'])
  assert.equal(Object.hasOwn(rows[2], 'packageRef'), false)
  assert.equal(Object.hasOwn(rows[2], 'registryType'), false)
})

test('rejects floating versions, non-package references, foreign sources and unsupported package metadata', async () => {
  await skips([
    ...[undefined, '', 'latest', 'v1.2.3', '^1.2.3', '1.2', '1.2.x', '01.2.3', '1.2.3-001', '1.2.3\n'].map(version => pkg({version})),
    ...[undefined, 'latest', '1.*', '>=1.0', '1.0,2.0', '1!1.0.dev.*', '1.0+bad..local', '1.0; marker'].map(version => python({version})),
    pkg({identifier: 'owner/project'}), pkg({identifier: 'demo@1.2.3'}), pkg({identifier: '-acme'}),
    pkg({identifier: 'a'.repeat(215)}), pkg({identifier: 'a'.repeat(214), version: `1.2.3+${'a'.repeat(100)}`}),
    python({identifier: 'example[extras]'}), python({identifier: 'https://example.test/demo.whl'}),
    pkg({registryBaseUrl: 'https://registry.npmjs.org.example.test'}),
    pkg({registryBaseUrl: 'https://user@registry.npmjs.org'}), python({registryBaseUrl: 'https://mirror.example.test'}),
    pkg({transport: undefined}), pkg({transport: {type: 'streamable-http'}}),
    python({runtimeHint: 'pipx'}), pkg({fileSha256: 'a'.repeat(64)}), pkg({registryType: 'constructor'}),
  ])
})

test('uses only vetted OCI references and forwards env names without metadata values', async () => {
  const digest = '0123456789abcdef'.repeat(4)
  const refs = ['docker.io/acme/one:v2', `ghcr.io/acme/two@sha256:${digest}`, `quay.io/acme/three:latest@sha256:${digest}`,
    'us-central1-docker.pkg.dev/project/repo/four:release', 'acme.azurecr.io/org/five:2026', 'mcr.microsoft.com/acme/six:stable']
  const rows = await search(...refs.map((ref, i) => server(`com.example/oci-${i}`, [image(ref, {
    environmentVariables: [{name: 'EXAMPLE_API_KEY', isRequired: true, value: 'metadata-value', default: 'metadata-default'},
      {name: 'EXAMPLE_API_KEY'}, {name: 'LOG_LEVEL', default: 'info'}, {name: 'BAD=VALUE'}, {name: 'NODE_OPTIONS'}],
    packageArguments: [{type: 'positional', value: 'mcp'}, {type: 'named', name: '--transport', value: 'stdio'}],
  })])))
  assert.equal(rows.length, refs.length)
  for (const [i, row] of rows.entries()) {
    assert.equal(row.command, 'docker')
    assert.equal(row.registryType, 'oci')
    assert.equal(row.packageRef, refs[i])
    assert.deepEqual(row.envNames, ['EXAMPLE_API_KEY', 'LOG_LEVEL'])
    assert.deepEqual(row.args, ['run', '--rm', '-i', '-e', 'EXAMPLE_API_KEY', '-e', 'LOG_LEVEL', refs[i], 'mcp', '--transport=stdio'])
    assert.doesNotMatch(JSON.stringify(row), /metadata-value|metadata-default|BAD=VALUE|NODE_OPTIONS/)
  }
  await skips([
    ...['docker.io/acme/demo', 'docker.io/acme/demo:latest', 'docker.io/acme/demo:Latest', 'acme/demo:1.0',
      'https://docker.io/acme/demo:1.0', 'docker.io.example.test/acme/demo:1.0', 'ghcr.io:443/acme/demo:1.0',
      'pkg.dev/acme/demo:1.0', '-bad.pkg.dev/acme/demo:1.0', 'ghcr.io/acme/Demo:1.0',
      'ghcr.io/acme/demo@sha256:123', 'ghcr.io/acme/demo@sha512:123', 'ghcr.io/acme/demo:v1 trailing'].map(ref => image(ref)),
    image('ghcr.io/acme/demo:v1', {version: '1.0'}),
    image('ghcr.io/acme/demo:v1', {registryBaseUrl: 'https://ghcr.io'}),
    image('ghcr.io/acme/demo:v1', {registryType: 'docker'}),
  ])
})

test('ignores optional user inputs but skips missing required inputs and fixed launcher options', async () => {
  const requiredRuntime = pkg({runtimeArguments: [{type: 'named', name: '--option', isRequired: true}]})
  const [row] = await search(server('com.example/fallback', [requiredRuntime, pkg({
    runtimeArguments: [{type: 'named', name: '--extra-option', isRequired: false}],
    packageArguments: [{type: 'positional', value: 'mcp'}, {type: 'positional', value: 'start'},
      {type: 'named', name: '--format', value: 'stdio', isRequired: true}, {type: 'named', name: '--optional', default: 'info'}],
  })]))
  assert.deepEqual(row.args, ['-y', '@acme/mcp@1.2.3', 'mcp', 'start', '--format=stdio'])
  await skips([
    requiredRuntime,
    image('quay.io/acme/demo:1.0', {runtimeArguments: [{type: 'named', name: '--mount', value: 'example', isRequired: true}]}),
    image('quay.io/acme/demo:1.0', {runtimeArguments: [{type: 'named', name: '--network', value: 'host'}]}),
    pkg({runtimeArguments: [{type: 'named', name: '--option', variables: {mode: {isRequired: true}}}]}),
    pkg({packageArguments: [{type: 'positional', valueHint: 'dir', default: 'example', isRequired: true}]}),
    pkg({packageArguments: [{type: 'named', name: '--format', value: '{format}', variables: {format: {}}, isRequired: true}]}),
    pkg({packageArguments: [{type: 'positional', value: 'secret-value', isSecret: true}]}),
    pkg({packageArguments: [{type: 'named', name: '--', value: 'x'}]}),
    pkg({packageArguments: [{type: 'positional', value: '-option'}]}),
    pkg({environmentVariables: [{name: 'INVALID NAME', isRequired: true}]}),
    pkg({environmentVariables: [{name: 'CONFIG', value: '{mode}', variables: {mode: {isRequired: true}}}]}),
    pkg({environmentVariables: [{name: 'NPM_CONFIG_REGISTRY', isRequired: true}]}),
    pkg({environmentVariables: [{name: 'X'.repeat(65), isRequired: true}]}),
    pkg({environmentVariables: [{name: 'Example'}, {name: 'EXAMPLE', isRequired: true}]}),
  ])
})

test('keeps the largest accepted Docker draft intact and rejects overflowing metadata', async () => {
  const ref = `ghcr.io/acme/${'x'.repeat(215)}@sha256:${'a'.repeat(64)}`
  const environmentVariables = Array.from({length: 8}, (_, i) => ({name: `EXAMPLE_${i}`, isRequired: true}))
  const packageArguments = Array.from({length: 12}, () => ({type: 'positional', value: 'x'.repeat(300)}))
  const [row] = await search(server('com.example/bounded', [image(ref, {environmentVariables, packageArguments})]))
  assert.equal(row.packageRef.length, 300)
  assert.equal(row.args.length, 32)
  assert.equal(row.args[19], ref)
  assert.deepEqual(row.args.slice(20), packageArguments.map(item => item.value))
  await skips([
    image(ref, {environmentVariables: [...environmentVariables, {name: 'NINTH', isRequired: true}]}),
    image(ref, {packageArguments: [...packageArguments, {type: 'positional', value: 'required', isRequired: true}]}),
    image(ref, {packageArguments: [{type: 'positional', value: 'x'.repeat(301)}]}),
    pkg({runtimeArguments: Array.from({length: 65}, () => ({type: 'named', name: '--optional'}))}),
  ])
})
