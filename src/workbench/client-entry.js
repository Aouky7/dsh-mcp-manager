import { PACKAGE, NAMESPACE, PANEL_ID, METHODS, createContract } from './contract.js'
import { createUi } from './ui.js'

const LOCALE = 'localMcpWorkbench'
const COPY = {
  zh: {
    openWorkbench: '打开管理面板', unconnected: '未连接到管理服务。请重新打开页面或检查引擎。',
    forbidden: '仅主机所有者可管理 MCP 服务器。', invalidInput: '请检查表单中的必填项和格式。',
  },
  en: {
    openWorkbench: 'Open workbench', unconnected: 'The management service is unavailable. Reopen the page or check the engine.',
    forbidden: 'Only the host owner can manage MCP servers.', invalidInput: 'Check required fields and formatting.',
    'error.REVISION_CONFLICT': 'The settings changed since you opened this form.',
    'error.SERVER_NOT_FOUND': 'This server no longer exists. Reload the list.',
    'error.SERVER_EXISTS': 'That server ID is in use.',
    'error.SERVER_LIMIT': 'You can configure up to 32 servers.',
    'error.PAIR_NOT_FOUND': 'A saved field no longer exists. Reopen the form.',
    'error.TARGET_CHANGED_WITH_CREDENTIALS': 'Remove or replace retained credentials before changing the connection target.',
    'error.TOOL_NOT_FOUND': 'This tool is no longer in the current catalog.',
    'error.TOOL_CHANGED': 'The tool definition changed. Reopen it before applying a policy.',
    'error.AUTO_CONNECT_DISABLED': 'MCP connections are turned off on this host.',
    'error.RUNTIME_NOT_READY': 'The connection runtime is not ready.',
    'error.SERVER_DISABLED': 'Enable this server before connecting.',
    'error.VAULT_UNAVAILABLE': 'The credential store is not available on this host.',
    'error.CREDENTIAL_WRITE_FAILED': 'The credential could not be stored. The original configuration was kept.',
    'error.INTERNAL': 'The operation did not finish. Reload to check the state before retrying.',
    'error.INVALID_INPUT': 'Check required fields and formatting.',
  },
}
const actionError = (code, message) => Object.assign(new Error(message), { code })

export function createClientPlugin(React, loadZod, uiFactory = createUi) {
  const h = React.createElement
  const { Page, PanelIcon, locale } = uiFactory(React)
  async function apply(ctx) {
    ctx.effect(() => ctx.locale.register(LOCALE, {
      zh: { ...locale.zh, ...COPY.zh }, en: { ...locale.en, ...COPY.en },
    }), 'MCP workbench: dictionaries')
    const t = ctx.locale.bind(LOCALE)
    let unmount, ready = false
    try {
      // The client mount creates remote.<namespace>. Requiring that namespace
      // in inject would deadlock the entire Web shell before apply can run.
      unmount = await ctx.remote.$mount(createContract(loadZod()).client)
      ready = true
    } catch {
      ctx.logger?.warn?.('MCP workbench: browser RPC registration unavailable')
    }
    const call = async (method, input) => {
      if (!METHODS.includes(method)) throw actionError('INVALID_INPUT', t('invalidInput'))
      const remote = ready ? ctx.get(`remote.${NAMESPACE}`) : undefined
      if (typeof remote?.[method] !== 'function') throw actionError('UNAVAILABLE', t('unconnected'))
      let reply
      try {
        // Parameterless wire methods (overview, aggregate, healthStatus) must be
        // invoked without an argument; the gateway rejects surplus arguments.
        reply = input === undefined ? await remote[method]() : await remote[method](input)
      } catch { throw actionError('UNAVAILABLE', t('unconnected')) }
      if (!reply?.ok) {
        const code = reply?.error?.code
        if (code === 'remote-access/denied') throw actionError('FORBIDDEN', t('forbidden'))
        if (code === 'gateway/input-invalid' || code === 'gateway/arguments-invalid') throw actionError('INVALID_INPUT', t('invalidInput'))
        throw actionError('UNAVAILABLE', t('unconnected'))
      }
      const result = reply.value
      if (result?.ok === true) return result.data
      const code = result?.code ?? 'INTERNAL'
      if (code === 'FORBIDDEN') throw actionError(code, t('forbidden'))
      const key = `error.${code}`, translated = t(key)
      throw actionError(code, translated && translated !== key ? translated : result?.message || t('unconnected'))
    }
    const api = Object.freeze({ call })
    const label = () => t('nav')
    function OpenWorkbench({ subject }) {
      if (subject?.kind !== 'bundle' || subject.pkg?.name !== PACKAGE) return null
      const layout = ctx.get('layout')
      if (!layout) return null
      return h('button', { type: 'button',
        style: { color: 'var(--dsw-alias-label-primary)', background: 'transparent', font: 'inherit',
          border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '6px', padding: '6px 12px', cursor: 'pointer' },
        onClick: () => layout.selectPanel(PANEL_ID),
      }, t('openWorkbench'))
    }
    const seats = ctx.inject(['remoteAccess'], child => {
      return child.remoteAccess.whenAccess(`${NAMESPACE}/overview`, function* () {
        yield child.slots.inject('sidebar.panellist', () => child.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 6, label, locale: LOCALE,
        }, PanelIcon))
        yield child.slots.inject('main', () => child.slots.register({
          name: 'main', key: PANEL_ID, locale: LOCALE, inject: () => ({ api }),
        }, Page))
        yield child.slots.inject('plugins.detail.actions', () => child.slots.register({
          name: 'plugins.detail.actions', id: PANEL_ID, locale: LOCALE,
        }, OpenWorkbench))
      })
    })
    return async () => {
      ready = false
      await seats.dispose()
      await unmount?.()
    }
  }
  return { inject: ['slots', 'locale', 'remote'], apply }
}
