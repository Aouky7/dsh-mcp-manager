// Read-only MCP Registry search for the workbench "add from directory" flow.
// Public metadata only: a picked entry becomes a prefilled draft that the user
// still edits and confirms through the ordinary save flow. Nothing here writes
// configuration or contacts the registry with credentials.
const ENDPOINT = 'https://registry.modelcontextprotocol.io/v0/servers'
const LIMITS = {rowsMax: 20, timeoutMs: 15000, queryMax: 100, descMax: 200, attempts: 2, retryDelayMs: 800}
const PACKAGE_LIMITS = {refMax: 300, versionMax: 255, metadataItemsMax: 64, argsMax: 12, envMax: 8}
const NPM_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/
const PYPI_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/
const SEMVER = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*))?(?:\+[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?$/
// PEP 440 version grammar, without whitespace or requirement operators.
const PEP440 = /^v?(?:[0-9]+!)?[0-9]+(?:\.[0-9]+)*(?:[-_.]?(?:alpha|beta|preview|pre|rc|a|b|c)[-_.]?[0-9]*)?(?:-[0-9]+|[-_.]?(?:post|rev|r)[-_.]?[0-9]*)?(?:[-_.]?dev[-_.]?[0-9]*)?(?:\+[a-z0-9]+(?:[-_.][a-z0-9]+)*)?$/i
const OCI_REF = /^([^/]+)\/([a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)+)(?::([A-Za-z0-9_][A-Za-z0-9_.-]{0,127}))?(?:@(sha256:[a-f0-9]{64}))?$/
const OCI_HOSTS = new Set(['docker.io', 'ghcr.io', 'quay.io', 'mcr.microsoft.com'])
const DNS_LABELS = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
// Draft env entries are also passed to the launcher. Exclude loader and
// launcher configuration names, not just names rejected by the store.
const BLOCKED_ENV = /^(?:__proto__|constructor|prototype|PATH|PATHEXT|HOME|USERPROFILE|SHELL|COMSPEC|BASH_ENV|ENV|NODE_OPTIONS|NODE_PATH|PYTHONHOME|PYTHONPATH|(?:LD|DYLD|DSH|DOCKER|NPM_CONFIG|UV)_.*)$/i
const ARG_NAME = /^--?[A-Za-z][A-Za-z0-9_-]*$/
const ARG_VALUE = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/
const clip = (value, max) => typeof value === 'string' ? value.slice(0, max) : ''
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const boundedArray = value => value === undefined ? []
  : Array.isArray(value) && value.length <= PACKAGE_LIMITS.metadataItemsMax ? value : null
const token = (value, max) => typeof value === 'string' && !!value && value.length <= max && !/\s/.test(value)

function packageRefFor(pkg) {
  const id = pkg.identifier, ver = pkg.version
  if (!token(id, PACKAGE_LIMITS.refMax) || pkg.fileSha256 !== undefined) return null
  if (pkg.registryType === 'oci') {
    // The official OCI format places both the registry and version in identifier.
    if (pkg.registryBaseUrl !== undefined || ver !== undefined) return null
    const match = OCI_REF.exec(id)
    if (!match) return null
    const [, host, path, tag, digest] = match
    const isHosted = OCI_HOSTS.has(host) || (DNS_LABELS.test(host)
      && (host.endsWith('.pkg.dev') || host.endsWith('.azurecr.io')))
    return isHosted && host.length + 1 + path.length <= 255
      && (digest || (tag && tag.toLowerCase() !== 'latest')) ? id : null
  }
  if (!token(ver, PACKAGE_LIMITS.versionMax)) return null
  const npm = pkg.registryType === 'npm'
  const base = npm ? 'https://registry.npmjs.org' : 'https://pypi.org'
  if (pkg.registryBaseUrl !== undefined && pkg.registryBaseUrl !== base && pkg.registryBaseUrl !== `${base}/`) return null
  if (npm) {
    const match = SEMVER.exec(ver)
    if (id.length > 214 || !NPM_NAME.test(id) || /^(?:node_modules|favicon\.ico)$/.test(id) || !match
      || match[1]?.split('.').some(part => /^0[0-9]+$/.test(part))) return null
    return `${id}@${ver}`
  }
  return PYPI_NAME.test(id) && PEP440.test(ver) ? `${id}==${ver}` : null
}

const requiredVariables = item => record(item?.variables)
  && Object.values(item.variables).some(variable => !!variable?.isRequired)
const requiredInput = item => !!item?.isRequired || requiredVariables(item)

function envNamesFor(items) {
  const names = new Map()
  for (const item of items) {
    // This draft has one plain input per env name, not a template renderer.
    if (requiredVariables(item)) return null
    const name = item?.name
    if (typeof name !== 'string' || !ENV_NAME.test(name) || BLOCKED_ENV.test(name)) {
      if (requiredInput(item)) return null
      continue
    }
    const key = name.toLowerCase()
    const previous = names.get(key)
    if (previous !== undefined && previous !== name) return null
    names.set(key, name)
    if (names.size > PACKAGE_LIMITS.envMax) return null
  }
  return [...names.values()]
}

function packageArgsFor(items) {
  const args = []
  for (const item of items) {
    if (!record(item)) return null
    // Defaults are suggestions, not fixed input. Never materialize placeholders,
    // secrets, or a repeated/user-supplied argument from directory metadata.
    const value = item.value
    if (value === undefined && !requiredInput(item)) continue
    if (item.isRepeated || item.isSecret || item.variables !== undefined || item.format === 'filepath'
        || !token(value, PACKAGE_LIMITS.refMax) || !ARG_VALUE.test(value)) return null
    let arg
    if (item.type === 'positional') arg = value
    else if (item.type === 'named' && token(item.name, PACKAGE_LIMITS.refMax) && ARG_NAME.test(item.name)) arg = `${item.name}=${value}`
    else return null
    if (arg.length > PACKAGE_LIMITS.refMax || args.length >= PACKAGE_LIMITS.argsMax) return null
    args.push(arg)
  }
  return args
}

function packageDraft(pkg) {
  if (pkg?.transport?.type !== 'stdio') return null
  const registryType = pkg.registryType
  const command = registryType === 'npm' ? 'npx' : registryType === 'pypi' ? 'uvx' : registryType === 'oci' ? 'docker' : null
  if (!command || (pkg.runtimeHint !== undefined && pkg.runtimeHint !== command)) return null
  const packageRef = packageRefFor(pkg)
  if (!packageRef || packageRef.length > PACKAGE_LIMITS.refMax) return null

  const runtime = boundedArray(pkg.runtimeArguments)
  // No directory-supplied launcher flags. If metadata fixes or requires an
  // unsupported launcher option, skip the candidate rather than losing it.
  if (!runtime || runtime.some(item => !record(item) || requiredInput(item) || item.value !== undefined)) return null
  const env = boundedArray(pkg.environmentVariables), params = boundedArray(pkg.packageArguments)
  if (!env || !params) return null
  const envNames = envNamesFor(env), packageArgs = packageArgsFor(params)
  if (!envNames || !packageArgs) return null

  const prefix = registryType === 'npm' ? ['-y', packageRef]
    : registryType === 'pypi' ? [`${pkg.identifier}@${pkg.version}`]
    : ['run', '--rm', '-i', ...envNames.flatMap(name => ['-e', name]), packageRef]
  return {transport: 'stdio', url: null, command, args: [...prefix, ...packageArgs], headerNames: [], envNames, registryType, packageRef}
}

function reasonOf(error) {
  const name = error?.name, cause = error?.cause?.code ?? error?.code
  if (name === 'TimeoutError' || cause === 'ABORT_ERR' || cause === 'UND_ERR_CONNECT_TIMEOUT') return 'timeout'
  if (cause === 'ENOTFOUND' || cause === 'EAI_AGAIN' || cause === 'UND_ERR_SOCKET') return 'dns'
  if (/TLS|SSL|CERT|certificate|ERR_SSL/.test([name, cause].filter(Boolean).join(' '))) return 'tls'
  return 'network'
}

export function createRegistryClient({fetchImpl = globalThis.fetch, logger} = {}) {
  const unavailable = reason => ({servers: [], source: ENDPOINT, unreachable: true, reason})
  if (typeof fetchImpl !== 'function') return {search: () => unavailable('network')}
  return {
    async search(query) {
      const text = clip(query, LIMITS.queryMax).trim()
      if (!text) return {servers: [], source: ENDPOINT, unreachable: false}
      const url = `${ENDPOINT}?search=${encodeURIComponent(text)}&version=latest&limit=${LIMITS.rowsMax}`
      let payload, lastReason = 'network'
      for (let attempt = 0; attempt < LIMITS.attempts; attempt++) {
        try {
          const response = await fetchImpl(url, {signal: AbortSignal.timeout(LIMITS.timeoutMs),
            headers: {accept: 'application/json'}, redirect: 'error'})
          if (!response.ok) {
            lastReason = `http-${response.status}`
            logger?.warn?.(`MCP registry search returned ${response.status}`)
            return unavailable(lastReason)
          }
          payload = await response.json()
          break
        } catch (error) {
          lastReason = reasonOf(error)
          logger?.warn?.(`MCP registry search failed (${lastReason}, attempt ${attempt + 1}/${LIMITS.attempts})`)
          if (attempt + 1 < LIMITS.attempts) await new Promise(resolve => setTimeout(resolve, LIMITS.retryDelayMs))
        }
      }
      if (!payload) return unavailable(lastReason)
      const rows = Array.isArray(payload?.servers) ? payload.servers : []
      const servers = [], seen = new Set()
      for (const row of rows.slice(0, LIMITS.rowsMax)) {
        const server = row?.server
        if (!server || typeof server.name !== 'string' || !server.name || seen.has(server.name)) continue
        const meta = row?._meta?.['io.modelcontextprotocol.registry/official']
        const base = {name: server.name.slice(0, 160), description: clip(server.description, LIMITS.descMax),
          version: clip(server.version, 40), status: meta?.status === 'active' ? 'active' : meta?.status ? clip(meta.status, 16) : 'unknown',
          websiteUrl: typeof server.websiteUrl === 'string' && /^https:\/\//.test(server.websiteUrl) ? server.websiteUrl.slice(0, 300) : null}
        const remotes = Array.isArray(server.remotes) ? server.remotes : []
        const remote = remotes.find(item => item?.type === 'streamable-http') ?? remotes.find(item => item?.type === 'sse')
        if (remote && typeof remote.url === 'string' && /^https:\/\//.test(remote.url)) {
          seen.add(server.name)
          servers.push({...base, transport: remote.type === 'sse' ? 'sse' : 'streamable-http', url: remote.url.slice(0, 600),
            command: null, args: [], headerNames: (Array.isArray(remote.headers) ? remote.headers : [])
              .map(item => typeof item?.name === 'string' ? item.name.slice(0, 64) : '').filter(Boolean).slice(0, 8), envNames: []})
          continue
        }
        const packages = Array.isArray(server.packages) ? server.packages : []
        for (const candidate of packages.slice(0, PACKAGE_LIMITS.metadataItemsMax)) {
          const pkg = packageDraft(candidate)
          if (!pkg) continue
          seen.add(server.name)
          servers.push({...base, ...pkg})
          break
        }
      }
      return {servers: servers.slice(0, LIMITS.rowsMax), source: ENDPOINT, unreachable: false}
    },
  }
}
