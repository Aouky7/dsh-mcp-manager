import z from '@deepseek-ai/schemastery'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { StateStore } from './store.js'
import { createRuntime, publicToolName } from './runtime.js'
import { createController } from './controller.js'
import { createVault } from './credentials.js'
import { createHealthWatcher } from './health.js'
import { createStatsLedger } from './stats.js'
import { createRegistryClient } from './registry.js'
import { createToolTrust } from './tool-trust.js'
import { formatToolResult } from './tool-preview.js'

export const name='local-mcp-manager'
export const Config=z.object({
  autoConnect:z.boolean().default(true).description('允许 MCP 连接（总开关）。服务器、请求头和工具可在 MCP 管理面板中管理。'),
  credentials:z.array(z.object({
    ref:z.string().required(),
    value:z.string().role('secret')
  })).default([]).hidden()
})

export async function apply(ctx,config={}) {
  const root=process.env.DSH_HOME||join(homedir(),'.dsh')
  const dataDir=join(root,'dsh-go','plugin-data',name)
  const store=new StateStore(join(dataDir,'servers.json'))
  await store.load()
  let active,controller,closed=false,credentialContext=ctx
  const autoConnect=()=>config.autoConnect!==false
  const registrationStamps=new WeakMap()
  const stamp=registration=>{
    let value=registrationStamps.get(registration)
    if(!value){value=randomUUID();registrationStamps.set(registration,value)}
    return value
  }
  const liveCatalog=id=>{
    const slot=active?.slots.get(id),generation=slot?.generation
    return generation&&!generation.connecting&&!slot.view.refreshing&&active.live(generation)?generation:undefined
  }
  const runtime={
    snapshot:()=>active?.snapshot()??{},project:options=>active?.project(options)??{},
    reconcile:()=>active?.reconcile(),connect:id=>active?.connect(id),refresh:id=>active?.refresh(id),
    hasDiscoveredTool(id,rawName){
      // A retired generation's projection can outlive its registration while
      // the runtime closes it. Only a live discovery may accept policy edits.
      const item=active?.owned.get(publicToolName(id,rawName))
      return !!(item&&item.rawName===rawName&&item.generation.slot.id===id
        &&!item.generation.connecting&&active.live(item.generation))
    },
    discoveredToolNames(id){
      const generation=liveCatalog(id)
      return new Set(generation&&[...generation.registrations.values()].map(item=>item.rawName))
    },
    discoveredToolStamps(id){
      const generation=liveCatalog(id)
      return new Map(generation&&[...generation.registrations.values()].map(item=>[item.rawName,stamp(item)]))
    },
    toolAccess:(id,rawName)=>active?.toolAccess(id,rawName),
    reviewTool:(id,rawName,check)=>active?.reviewTool(id,rawName,check),
    currentToolStamp(id,rawName){
      const current=liveCatalog(id)?.registrations.get(publicToolName(id,rawName))
      return current?.rawName===rawName?stamp(current):undefined
    },
    aggregate(){
      const instance=active
      if(!instance)return {runtimeReady:false,generatedAt:Date.now(),configPath:store.path,servers:[],byTool:[],conflicts:[]}
      const servers=store.snapshot().servers
      const rows=[],toolCalls=new Map(),conflictIds=new Map()
      for(const server of servers){
        const slot=instance.slots.get(server.id)
        const generation=liveCatalog(server.id)
        const rawNames=generation?[...generation.registrations.values()].map(item=>item.rawName):[]
        if(server.enabled){
          for(const rawName of rawNames){
            const ids=conflictIds.get(rawName)??new Set();ids.add(server.id);conflictIds.set(rawName,ids)
          }
        }
        const history=slot?.history??[],stats=slot?.stats??{calls:0,failures:0,active:0}
        for(const row of history){
          const item=toolCalls.get(row.tool)??{tool:row.tool,calls:0,failures:0,lastAt:0,lastDurationMs:null}
          item.calls++;if(!row.ok)item.failures++
          if(row.at>item.lastAt){item.lastAt=row.at;item.lastDurationMs=row.durationMs??null}
          toolCalls.set(row.tool,item)
        }
        rows.push({id:server.id,calls:Number(stats.calls)||0,failures:Number(stats.failures)||0,
          active:Number(stats.active)||0,tools:rawNames.length})
      }
      return {runtimeReady:true,generatedAt:Date.now(),configPath:store.path,
        servers:rows,
        byTool:[...toolCalls.values()].sort((a,b)=>b.calls-a.calls||b.lastAt-a.lastAt).slice(0,24),
        conflicts:[...conflictIds].filter(([,ids])=>ids.size>1).map(([tool,ids])=>({tool,servers:[...ids]})).slice(0,16)}
    },
    async invokeTool(id,rawName,args,timeoutMs){
      const instance=active
      if(!instance)throw Error('运行时未就绪，请稍后再试')
      const name=publicToolName(id,rawName)
      const item=instance.owned.get(name)
      if(!(item&&item.rawName===rawName&&item.generation.slot.id===id
        &&!item.generation.connecting&&instance.live(item.generation))){
        throw Error('工具当前不可调用：服务器未连接或工具目录已更新')
      }
      const registration=item.generation.registrations.get(name)
      const execute=registration?.definition?.execute
      if(typeof execute!=='function')throw Error('工具当前不可调用：注册已失效，请刷新工具列表')
      const timeout=Math.min(180000,Math.max(1000,Number(timeoutMs)||60000))
      const started=Date.now()
      const clip=(text,max=8000)=>typeof text==='string'&&text.length>max?{text:text.slice(0,max),truncated:true}:{text:text??'',truncated:false}
      try{
        const result=await execute(args??{},{signal:AbortSignal.timeout(timeout)})
        const body=formatToolResult(result,value=>instance.safe(value))
        return {durationMs:Date.now()-started,isError:false,...body}
      }catch(error){
        const body=clip(typeof error?.message==='string'?error.message:'调用失败')
        return {durationMs:Date.now()-started,isError:true,code:error?.code??error?.name??'tool-failed',...body}
      }
    },
    readResource(id,uri){
      const instance=active
      if(!instance)throw Object.assign(new Error('该服务器未提供此能力或当前未连接。'),{code:'unsupported'})
      return instance.readResource(id,uri)
    },
    resourceWatches(id){return active?.resourceWatches(id)??{supported:false,rows:[]}},
    setResourceWatch:(id,uri,enabled)=>active?.setResourceWatch(id,uri,enabled),
    getPrompt(id,name,args){
      const instance=active
      if(!instance)throw Object.assign(new Error('该服务器未提供此能力或当前未连接。'),{code:'unsupported'})
      return instance.getPrompt(id,name,args)
    },
    async setLogLevel(id,level){
      const instance=active
      if(!instance)throw Object.assign(new Error('该服务器未提供此能力或当前未连接。'),{code:'unsupported'})
      return instance.setLogLevel(id,level)
    },
    logTail(id){return active?.logTail(id)??{level:null,lines:[]}},
  }
  const resolveSecret=async(ref,source=credentialContext)=>{
    const entry=(config.credentials??[]).find(x=>x.ref===ref)
    if(typeof entry?.value==='string'&&entry.value)return entry.value
    const service=source.get('credentials')
    return service?(await service.resolve(credentialRef(ref)))?.value:undefined
  }
  const getCredentials=()=>credentialContext.get('credentials')
  // Persistent call ledger for the workbench trend views (side-car stats.json).
  const stats=createStatsLedger({dataDir,logger:ctx.logger})
  const toolTrust=createToolTrust({dataDir,logger:ctx.logger})
  const registry=createRegistryClient({logger:ctx.logger})
  // Optional background health watching. Off until the workbench turns it on;
  // side-car state only, servers.json is never touched from here.
  const health=createHealthWatcher({
    dataDir,
    isActive:()=>!!active&&!closed,
    servers:()=>store.snapshot().servers,
    project:spec=>active?.project(spec)??{},
    connect:id=>{try{active?.connect(id)}catch{/* scheduled reconnects tolerate runtime churn */}},
    onDisable:id=>{
      store.update(store.snapshot().revision,state=>{
        const server=state.servers.find(s=>s.id===id)
        if(server)server.enabled=false
      }).then(()=>controller.notify()).catch(()=>{/* the next tick re-flags the fault */})
    },
    logger:ctx.logger,
  })
  ctx.on('dispose',()=>{health.dispose();stats.dispose()})
  controller=createController(store,runtime,{
    vault:createVault(getCredentials),isVaultReady:()=>typeof getCredentials()?.set==='function',
    autoConnect,isActive:()=>!!active&&!closed,
    resolveSecret:ref=>resolveSecret(ref),
    health,
    stats,
    registry,
  })
  // DSH 0.3+ registers its own built-in MCP server manager under `mcpManager`.
  // Keep this plugin-owned controller on a distinct key so both can coexist.
  ctx.provide?.('localMcpManager',controller.web)
  // The Web wire seat is optional. The existing native panel and data lifecycle
  // never depend on a Web client, a Typert service, or a second installed package.
  ctx.inject(['typert'],async child=>{
    let disposed=false
    child.on('dispose',()=>{disposed=true})
    try {
      const {mountWorkbench}=await import('./workbench-host.js')
      if(!closed&&!disposed)await mountWorkbench(child,controller.web)
    } catch {
      if(!disposed)child.logger?.warn?.('MCP workbench: Host RPC registration unavailable')
    }
  })
  // A credentials provider may initialize after tools. Do not attempt authenticated
  // MCP connections until both services exist; otherwise one early miss is marked
  // blocked and will not be retried by the ordinary list refresh.
  ctx.inject(['tools','credentials'],child=>{
    if(closed)return
    if(typeof child.tools.guard!=='function') {
      ctx.logger?.warn?.('MCP connections disabled: host tool guard API unavailable')
      return
    }
    credentialContext=child
    const instance=createRuntime(child,{
      getState:()=>{const state=store.snapshot();if(!autoConnect())state.servers=state.servers.map(s=>({...s,enabled:false}));return state},
      toolTrust,resolveSecret:ref=>resolveSecret(ref,child),onInvalidate:()=>controller.notify(),onCall:event=>stats.record(event)
    })
    active=instance
    instance.reconcile().catch(()=>child.logger?.warn?.('MCP startup reconciliation failed'))
    child.on('dispose',async()=>{
      if(active===instance)active=undefined
      if(credentialContext===child)credentialContext=ctx
      await instance.dispose()
    })
  })
  ctx.inject(['dshGo'],child=>{
    child.dshGo.panel('mcp-manager',{...controller.panel,actions:controller.actions})
  })
  ctx.on('dispose',async()=>{
    if(closed)return
    closed=true;controller.dispose()
    const instance=active;active=undefined
    await instance?.dispose()
  })
}
