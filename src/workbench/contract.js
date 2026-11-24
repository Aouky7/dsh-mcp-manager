// One strict contract for the bundled Host and browser. Do not include native
// forms, stored credential references, or unbounded runtime snapshots here.
export const PACKAGE = 'local-mcp-manager'
export const NAMESPACE = 'mcpManagerWorkbench'
export const PANEL_ID = 'mcp-manager-workbench'
export const METHODS = Object.freeze([
  'overview', 'getServer', 'getToolSchema', 'saveServer', 'removeServer', 'setServerEnabled', 'setToolPolicy', 'connect', 'refresh',
  'aggregate', 'invokeTool', 'testServer', 'exportConfig', 'importConfig', 'setServerTags', 'healthStatus', 'healthConfig',
  'registrySearch', 'readResource', 'getPrompt', 'statsOverview', 'logTail', 'logConfig', 'reviewTool', 'resourceWatches', 'setResourceWatch',
])

export function createContract(z) {
  const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/)
  const revision = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
  const transport = z.enum(['streamable-http', 'sse', 'stdio'])
  const section = z.enum(['connection', 'tools', 'activity', 'config'])
  const count = z.number().int().nonnegative()
  const stamp = z.number().nonnegative()
  const pairName = z.string().trim().min(1).max(128)
  const pairs = z.array(z.union([
    z.strictObject({ name: pairName, keep: z.literal(true) }),
    z.strictObject({ name: pairName, value: z.string().max(2000) }),
  ])).max(16)
  const configInput = {
    url: z.string().max(2000), command: z.string().max(300),
    args: z.array(z.string().max(2000)).max(64), cwd: z.string().max(1000),
    timeoutMs: z.number().int().min(1000).max(180000),
  }
  const serverInput = z.strictObject({ id, transport, name: z.string().max(80),
    url: configInput.url.optional(), command: configInput.command.optional(),
    args: configInput.args.optional(), cwd: configInput.cwd.optional(), timeoutMs: configInput.timeoutMs,
    enabled: z.boolean(), requireApproval: z.boolean(), headers: pairs, env: pairs,
    tags: z.array(z.string().trim().min(1).max(24)).max(8).optional() })
  const endpoint = z.strictObject({ id, revision })
  const toolStamp = z.string().min(1).max(80)
  const failure = z.strictObject({ ok: z.literal(false), code: z.string().min(1).max(64), message: z.string().min(1).max(512) })
  const mutation = z.strictObject({ revision })
  const accepted = z.strictObject({ revision, accepted: z.literal(true) })
  const lastCheck = z.strictObject({ at: stamp, durationMs: stamp, ok: z.boolean() })
  const faultCode = z.string().max(128).optional()
  const faultMessage = z.string().max(512).optional()
  const directoryRow = {
    id, name: z.string().max(80), transport, enabled: z.boolean(),
    status: z.enum(['connected', 'connecting', 'disconnected', 'reconnecting', 'disabled', 'error']),
    error: z.strictObject({ code: faultCode, message: faultMessage }).nullable(),
    lastCheck: lastCheck.nullable(), counts: z.strictObject({ tools: count, enabledTools: count }), refreshing: z.boolean(),
    tags: z.array(z.string().max(24)).max(8),
  }
  const directory = z.strictObject({ revision, active: z.boolean(), autoConnect: z.boolean(), servers: z.array(z.strictObject(directoryRow)).max(32) })
  const pairView = z.strictObject({ name: pairName, hasValue: z.boolean() })
  const details = {
    connection: z.strictObject({
      target: z.string().max(512), serverInfo: z.strictObject({ name: z.string().max(512).optional(), version: z.string().max(128).optional() }).nullable(),
      retries: count, nextRetryAt: stamp.nullable(), resources: count, prompts: count, logging: z.boolean().optional(),
      canWatchResources: z.boolean().optional(),
      resourceTemplates: z.array(z.strictObject({ uriTemplate: z.string().max(4096), name: z.string().max(200),
        description: z.string().max(720), variables: z.array(z.string().min(1).max(128)).max(32) })).max(32).optional(),
      resourceRows: z.array(z.strictObject({ uri: z.string().max(4096), name: z.string().max(200),
        description: z.string().max(720), mimeType: z.string().max(120) })).max(200).optional(),
      promptRows: z.array(z.strictObject({ name: z.string().max(256), description: z.string().max(720),
        arguments: z.array(z.strictObject({ name: z.string().max(64), description: z.string().max(300), required: z.boolean() })).max(16) })).max(100).optional(),
    }),
    tools: z.strictObject({ rows: z.array(z.strictObject({ name: z.string().max(1024), description: z.string().max(720),
      enabled: z.boolean(), requireApproval: z.boolean(), writable: z.boolean(), stamp: toolStamp.nullable(),
      pending: z.boolean().optional(), hint: z.enum(['read-only', 'destructive']).optional() })).max(500), total: count }),
    activity: z.strictObject({ stats: z.strictObject({ calls: count, failures: count, active: count }),
      history: z.array(z.strictObject({ tool: z.string().max(1024), at: stamp, durationMs: stamp,
        ok: z.boolean(), code: faultCode, message: faultMessage })).max(20) }),
    config: z.strictObject({ ...configInput, headers: z.array(pairView).max(16), env: z.array(pairView).max(16) }),
  }
  const readRow = z.strictObject({ ...directoryRow, requireApproval: z.boolean() })
  const serverDetail = z.discriminatedUnion('section', Object.entries(details).map(([key, detail]) =>
    z.strictObject({ revision, server: readRow, section: z.literal(key), detail })))
  const toolSchema = z.strictObject({ name: z.string().max(1024), schemaJson: z.string().max(16000), truncated: z.boolean(),
    outputSchemaJson: z.string().max(16000).optional(), outputTruncated: z.boolean().optional() })
  const aggregateRow = z.strictObject({ id, calls: count, failures: count, active: count, tools: count })
  const aggregateData = z.strictObject({
    runtimeReady: z.boolean(), generatedAt: stamp, configPath: z.string().max(512),
    servers: z.array(aggregateRow).max(32),
    byTool: z.array(z.strictObject({ tool: z.string().max(1024), calls: count, failures: count,
      lastAt: stamp, lastDurationMs: stamp.nullable() })).max(24),
    conflicts: z.array(z.strictObject({ tool: z.string().max(1024), servers: z.array(id).max(32) })).max(16),
  })
  const invokeResult = z.strictObject({ approvalRequired: z.literal(false), durationMs: stamp, isError: z.boolean(),
    text: z.string().max(8000), truncated: z.boolean(), structured: z.boolean().optional(), code: faultCode })
  const invokeData = z.discriminatedUnion('approvalRequired', [
    z.strictObject({ approvalRequired: z.literal(true), confirmToken: z.string().min(8).max(80) }), invokeResult,
  ])
  const testResult = z.strictObject({ revision, id, status: z.enum(['connected', 'connecting', 'disconnected', 'reconnecting', 'disabled', 'error']),
    error: z.strictObject({ code: faultCode, message: faultMessage }).nullable(), lastCheck: lastCheck.nullable(), durationMs: stamp })
  const exportData = z.strictObject({ filename: z.string().max(80), contentJson: z.string().max(160000),
    servers: count, redacted: z.boolean() })
  const importData = z.strictObject({ revision, added: count, updated: count, replaced: z.boolean(), servers: count })
  const healthData = z.strictObject({
    enabled: z.boolean(), intervalMinutes: z.number().int().min(1).max(360),
    autoDisableAfterFaults: z.number().int().min(0).max(10), lastTickAt: stamp.nullable(),
    log: z.array(z.strictObject({at: stamp, serverId: id, kind: z.string().max(24), code: z.string().max(128).optional()})).max(20),
    servers: z.array(z.strictObject({id, faults: count, lastFaultAt: stamp.nullable(), lastOkAt: stamp.nullable(),
      lastKind: z.string().max(24)})).max(32),
  })
  const registryData = z.strictObject({servers: z.array(z.strictObject({name: z.string().max(160),
    description: z.string().max(200), version: z.string().max(40), websiteUrl: z.string().max(300).nullable(),
    status: z.string().max(16), transport, url: z.string().max(600).nullable(), command: z.string().max(80).nullable(),
    args: z.array(z.string().max(300)).max(32), registryType: z.enum(['npm', 'pypi', 'oci']).optional(),
    packageRef: z.string().min(1).max(300).optional(), headerNames: z.array(z.string().max(64)).max(8), envNames: z.array(z.string().max(64)).max(8)})).max(20),
    source: z.string().max(80), unreachable: z.boolean(), reason: z.string().max(24).optional()})
  const resourceUri = z.string().min(1).max(4096)
  const watchData = z.strictObject({supported: z.boolean(), rows: z.array(z.strictObject({
    uri: resourceUri, token: z.string().min(1).max(80), changedAt: stamp.nullable(),
  })).max(16)})
  const resourceData = z.strictObject({uri: z.string().max(4096), mimeType: z.string().max(120).nullable(),
    text: z.string().max(16000).nullable(), blob: z.string().max(160000).nullable(), truncated: z.boolean(), size: count})
  const promptData = z.strictObject({description: z.string().max(512).nullable(),
    messages: z.array(z.strictObject({role: z.enum(['user', 'assistant']), text: z.string().max(16000)})).max(10)})
  const statsData = z.strictObject({days: z.array(z.strictObject({date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), calls: count, failures: count})).max(30),
    totals: z.strictObject({calls: count, failures: count, durationMs: count}), failureRate: z.number().min(0).max(1),
    top: z.array(z.strictObject({tool: z.string().max(1024), calls: count, failures: count, avgMs: count, maxMs: count})).max(12),
    slow: z.array(z.strictObject({tool: z.string().max(1024), serverId: id, at: stamp, durationMs: stamp, ok: z.boolean()})).max(8),
    servers: z.array(z.strictObject({id, recent: z.array(z.strictObject({at: stamp, ok: z.boolean()})).max(12)})).max(32)})
  const logData = z.strictObject({level: z.string().max(16).nullable(),
    lines: z.array(z.strictObject({at: stamp, level: z.string().max(16), logger: z.string().max(64).nullable(), data: z.string().max(4000)})).max(300)})
  const definitions = {
    overview: ['List connection summaries for the workbench.', null, directory],
    getServer: ['Read one panel of a configured server.', z.strictObject({ id, section }), serverDetail],
    getToolSchema: ['Read one redacted tool input definition preview.', z.strictObject({ id, name: z.string().min(1).max(1024), stamp: toolStamp }), toolSchema],
    reviewTool: ['Accept one exact discovered tool definition at a known configuration revision.',
      z.strictObject({ id, revision, name: z.string().min(1).max(1024), stamp: toolStamp }), mutation],
    saveServer: ['Save one new or existing server at a known revision.', z.strictObject({ revision, mode: z.enum(['create', 'edit']), server: serverInput }), mutation],
    removeServer: ['Remove one configured server at a known revision.', z.strictObject({ id, revision }), mutation],
    setServerEnabled: ['Set the desired connection state of one configured server.', z.strictObject({ id, revision, enabled: z.boolean() }), mutation],
    setToolPolicy: ['Update a policy for the reviewed tool definition.', z.strictObject({ id, revision, name: z.string().min(1).max(256), enabled: z.boolean(), requireApproval: z.boolean(), stamp: toolStamp }), mutation],
    connect: ['Request reconnection of an enabled server.', endpoint, accepted],
    refresh: ['Request a refresh of its tool catalog.', endpoint, accepted],
    aggregate: ['Aggregate fleet-wide dashboard numbers from live runtime slots.', null, aggregateData],
    invokeTool: ['Invoke one live discovered tool with explicit approval handling.',
      z.strictObject({ id, name: z.string().min(1).max(1024), stamp: toolStamp,
        argsJson: z.string().max(16000), confirmToken: z.string().min(8).max(80).optional() }), invokeData],
    testServer: ['Save one server, connect and report the observed result.',
      z.strictObject({ revision, mode: z.enum(['create', 'edit']), server: serverInput }), testResult],
    exportConfig: ['Export all configured servers as JSON.', z.strictObject({ mode: z.enum(['redacted', 'full']) }), exportData],
    importConfig: ['Import a plugin backup or supported third-party MCP JSON at a known revision.',
      z.strictObject({ revision, contentJson: z.string().max(160000), mode: z.enum(['merge', 'replace']) }), importData],
    setServerTags: ['Update the organizational tags of one server.', z.strictObject({ id, revision, tags: z.array(z.string().trim().min(1).max(24)).max(8) }), mutation],
    healthStatus: ['Read the background health watcher state and recent transitions.', null, healthData],
    healthConfig: ['Configure the background health watcher.', z.strictObject({
      enabled: z.boolean(), intervalMinutes: z.number().int().min(1).max(360),
      autoDisableAfterFaults: z.number().int().min(0).max(10),
    }), healthData],
    registrySearch: ['Search the public MCP registry for connectable servers.',
      z.strictObject({query: z.string().trim().min(1).max(100)}), registryData],
    readResource: ['Read a resource on a connected server, optionally by expanding an advertised template.',
      z.union([z.strictObject({id, uri: resourceUri}), z.strictObject({id, uriTemplate: resourceUri,
        args: z.array(z.strictObject({name: z.string().min(1).max(128), value: z.string().max(1024)})).max(32).optional()})]), resourceData],
    resourceWatches: ['Read the current connection’s resource subscription metadata.', z.strictObject({id}), watchData],
    setResourceWatch: ['Start or stop watching a previously read resource on this connection.',
      z.strictObject({id, uri: resourceUri, enabled: z.boolean()}), watchData],
    getPrompt: ['Render one server prompt template with arguments.',
      z.strictObject({id, name: z.string().min(1).max(256),
        args: z.array(z.strictObject({name: z.string().min(1).max(64), value: z.string().max(2000)})).max(16).optional()}), promptData],
    statsOverview: ['Aggregate persisted call statistics for trend views.',
      z.strictObject({days: z.number().int().min(1).max(30)}), statsData],
    logTail: ['Read recent log notifications of one server.', z.strictObject({id}), logData],
    logConfig: ['Set the minimum log level of one connected server.',
      z.strictObject({id, level: z.enum(['debug', 'info', 'notice', 'warning', 'error', 'critical', 'alert', 'emergency'])}), logData],
  }
  const makeCodec = (name, schema) => ({
    mode: 'strict', typeSymbol: `${PACKAGE}#Workbench${name}`, create: () => schema,
    get jsonSchema() { return z.toJSONSchema(schema) },
  })
  const schemas = []
  const descriptors = METHODS.map(method => {
    const [description, input, data] = definitions[method]
    const reply = z.discriminatedUnion('ok', [failure, z.strictObject({ ok: z.literal(true), data })])
    const parameters = []
    if (input) {
      const name = `${method}Input`, codec = makeCodec(name, input)
      schemas.push({ name: `Workbench${name}`, create: codec.create })
      parameters.push({ name: 'input', wire: 'input', source: 'json', codec, strictCodec: codec })
    }
    const name = `${method}Reply`, codec = makeCodec(name, reply)
    schemas.push({ name: `Workbench${name}`, create: codec.create })
    return {
      id: `${PACKAGE}#${NAMESPACE}/${method}`, service: NAMESPACE, namespace: NAMESPACE, method, description,
      invocation: { kind: 'direct' }, parameters,
      result: { ...codec, encode: value => reply.parse(value), decode: value => reply.parse(value) },
    }
  })
  return {
    host: {
      package: PACKAGE, face: 'host', schemas, invocations: descriptors,
      model: { services: [{ key: NAMESPACE, exportName: NAMESPACE, tags: [], types: [],
        members: descriptors.map(({ method, description, parameters }) => ({ name: method, kind: 'method',
          signature: `${method}(${parameters.length ? 'input' : ''})`, description })),
      }], events: [], objects: [] },
    },
    client: { package: PACKAGE, descriptors },
  }
}
