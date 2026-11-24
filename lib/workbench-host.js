import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { z } from 'zod'
import { createContract, METHODS, NAMESPACE } from '../src/workbench/contract.js'
import { McpWebError } from './web.js'

const initializers = []
class WorkbenchRemote extends TypertRemoteService {
  constructor(ctx, manager) {
    super(ctx, NAMESPACE)
    this.manager = manager
    for (const init of initializers) init.call(this)
  }

  async dispatch(method, ...args) {
    // The Gateway supplies the authenticated principal on this context-bound
    // receiver. Do not use a browser flag or a missing identity as permission.
    if (this.ctx.invocation?.peer?.principal?.kind !== 'owner') {
      return { ok: false, code: 'FORBIDDEN', message: '仅主机所有者可管理 MCP 服务器。' }
    }
    try {
      return { ok: true, data: await this.manager[method](...args) }
    } catch (error) {
      if (error instanceof McpWebError) {
        return { ok: false, code: error.code, message: error.message }
      }
      // Do not echo arbitrary runtime exception messages or connection data.
      return { ok: false, code: 'INTERNAL', message: '管理操作未完成。请刷新核对当前状态，再决定是否重试。' }
    }
  }

  overview() { return this.dispatch('directory') }
  getServer(input) { return this.dispatch('getServer', input) }
  getToolSchema(input) { return this.dispatch('getToolSchema', input) }
  reviewTool(input) { return this.dispatch('reviewTool', input) }
  saveServer(input) { return this.dispatch('saveServer', input) }
  removeServer(input) { return this.dispatch('removeServer', input) }
  setServerEnabled(input) { return this.dispatch('setServerEnabled', input) }
  setToolPolicy(input) { return this.dispatch('setToolPolicy', input) }
  connect(input) { return this.dispatch('connect', input) }
  refresh(input) { return this.dispatch('refresh', input) }
  aggregate() { return this.dispatch('aggregate') }
  invokeTool(input) { return this.dispatch('invokeTool', input) }
  testServer(input) { return this.dispatch('testServer', input) }
  exportConfig(input) { return this.dispatch('exportConfig', input) }
  importConfig(input) { return this.dispatch('importConfig', input) }
  setServerTags(input) { return this.dispatch('setServerTags', input) }
  healthStatus() { return this.dispatch('healthStatus') }
  healthConfig(input) { return this.dispatch('healthConfig', input) }
  registrySearch(input) { return this.dispatch('registrySearch', input) }
  readResource(input) { return this.dispatch('readResource', input) }
  resourceWatches(input) { return this.dispatch('resourceWatches', input) }
  setResourceWatch(input) { return this.dispatch('setResourceWatch', input) }
  getPrompt(input) { return this.dispatch('getPrompt', input) }
  statsOverview(input) { return this.dispatch('statsOverview', input) }
  logTail(input) { return this.dispatch('logTail', input) }
  logConfig(input) { return this.dispatch('logConfig', input) }
}
for (const method of METHODS) {
  Remote(WorkbenchRemote.prototype[method], {
    name: method, kind: 'method', static: false, private: false,
    addInitializer: init => { initializers.push(init) },
  })
}

export async function mountWorkbench(ctx, manager) {
  // Directory registration is owned by the optional Host fiber and releases on
  // disable/unload, even when the native panel is absent on a desktop host.
  await ctx.typert.register(createContract(z).host)
  new WorkbenchRemote(ctx, manager)
}
