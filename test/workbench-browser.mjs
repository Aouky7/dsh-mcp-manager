// Functional acceptance on a real Chromium browser and a fresh, single-package
// DSH Web fixture. It neither reads the user's browser profile nor a live token.
// TEST_DSH_BIN: absolute installed DSH lib/bin.js
// PLAYWRIGHT_MODULE: optional path to playwright/playwright-core (otherwise use installed playwright)
// PLAYWRIGHT_CHROMIUM: optional path to a compatible headless Chromium binary
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { Buffer } from 'node:buffer'
import manifest from '../package.json' with {type: 'json'}
import { isAbsolute } from 'node:path'
import { startWorkbenchFixture } from './helpers/workbench-fixture.mjs'

const require = createRequire(import.meta.url)
const engine = process.env.TEST_DSH_BIN
const executablePath = process.env.PLAYWRIGHT_CHROMIUM || undefined
assert.ok(engine && isAbsolute(engine), 'Set TEST_DSH_BIN to the installed DSH lib/bin.js.')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const fixture = await startWorkbenchFixture({ engine, packageRoot: process.env.TEST_MCP_PACKAGE_ROOT, seed: true })
const sanitize = text => text.replace(/([?&]token=)[^\s&"']+/g, '$1<fixture credential omitted>')
const failures = []
const seen = []
let browser

function monitor(page) {
  page.on('pageerror', error => failures.push(sanitize(error.message)))
  page.on('console', entry => {
    if (entry.type() === 'error' && /slot entry crashed|did not activate|failed to load plugins|workbench|mcpManagerWorkbench/i.test(entry.text())) {
      failures.push(sanitize(entry.text()))
    }
  })
  page.on('response', response => {
    const path = new URL(response.url()).pathname
    if (path.startsWith('/api/mcpManagerWorkbench/')) seen.push([path.split('/').at(-1), response.status()])
  })
}
const match = (en, zh) => new RegExp(`^(?:${en}|${zh})$`, 'u')
const entryName = match('MCP servers', 'MCP 服务器')
const workbenchName = match('MCP workbench', 'MCP 操作台')
const reloadName = match('Reload workspace', '刷新工作台')
const addName = match('Add server', '新增服务器')
const toolTab = match('Tools', '工具')
const activityTab = match('Activity', '活动')
const configTab = match('Configuration', '配置')
const root = page => page.locator('.mwb')
const waitForWorkbench = page => root(page).getByRole('heading', { name: workbenchName }).waitFor({ timeout: 12_000 })
const rowButton = (page, name) => root(page).getByRole('list', { name: match('Servers', '服务器目录') }).getByRole('button', { name, exact: true })
const heading = (page, name) => root(page).getByRole('heading', { name, exact: true })
const tab = (page, name) => root(page).getByRole('tab', { name })
const button = (page, name) => root(page).getByRole('button', { name })
const viewportFit = page => root(page).evaluate(workbench => {
  const bounds = workbench.getBoundingClientRect()
  return bounds.right <= innerWidth + 2 && bounds.left >= -2 && workbench.scrollWidth <= workbench.clientWidth + 2
})

async function openFromSidebar(page) {
  const nav = page.getByRole('button', { name: entryName })
  if (!(await nav.isVisible())) {
    const sidebar = page.getByRole('button', { name: /^(?:Open sidebar|Expand sidebar|Show sidebar|打开侧栏|展开侧栏|显示侧栏)$/i }).first()
    if (await sidebar.isVisible()) await sidebar.click()
  }
  await nav.click({ timeout: 12_000 })
  await waitForWorkbench(page)
}

try {
  browser = await chromium.launch({ headless: true, ...(executablePath && { executablePath }),
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'], timeout: 20_000,
  })
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', colorScheme: 'light', reducedMotion: 'reduce' })
  const page = await desktop.newPage()
  page.setDefaultTimeout(7_000)
  monitor(page)
  const response = await page.goto(fixture.loginUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 })
  assert.equal(response?.status(), 200, 'fixture owner enters through the normal Web login')
  // A fresh Harness home shows the product preview notice. Dismiss it through
  // the same visible control a user would use, rather than disabling the modal.
  const preview = page.locator('button').filter({ hasText: match('Continue', '继续') })
  await preview.waitFor({ timeout: 10_000 })
  await preview.click()
  await preview.waitFor({ state: 'hidden' })
  const configureLater = page.locator('button').filter({ hasText: match('Configure later', '稍后配置') })
  const chooseKey = page.locator('button').filter({ hasText: match('Add API Key', '添加 API Key|添加 API 密钥') })
  await chooseKey.or(configureLater).first().waitFor({ timeout: 10_000 })
  if (await chooseKey.isVisible()) await chooseKey.click()
  await configureLater.click()
  await configureLater.waitFor({ state: 'hidden' })
  await openFromSidebar(page)
  const directory = root(page).getByRole('list', { name: match('Servers', '服务器目录') })
  await directory.waitFor()
  for (const name of ['Fault fixture', 'Search fixture', 'Offline fixture']) await rowButton(page, name).waitFor()
  // The first directory projection can precede completion of the local handshake.
  // Wait by requesting the workbench's own read, never by committing any state.
  for (let attempt = 0; attempt < 10; attempt++) {
    const status = await directory.getByRole('listitem').filter({ hasText: 'Search fixture' }).innerText()
    const fault = await directory.getByRole('listitem').filter({ hasText: 'Fault fixture' }).innerText()
    if (/Connected|已连接/.test(status) && /Authentication failed|鉴权失败/.test(fault)) break
    await button(page, reloadName).click()
  }
  assert.match(await directory.getByRole('listitem').filter({ hasText: 'Search fixture' }).innerText(), /Connected|已连接/)
  assert.match(await directory.getByRole('listitem').filter({ hasText: 'Offline fixture' }).innerText(), /Disabled|已停用/)
  assert.match(await directory.getByRole('listitem').filter({ hasText: 'Fault fixture' }).innerText(), /Authentication failed|鉴权失败/)
  assert.equal(await directory.getByRole('listitem').count(), 3, 'one list row per fixture server')
  assert.ok(await directory.locator('.mwb-heartbeat').count() === 3, 'each row carries a heartbeat strip')
  // The dashboard is the default no-selection view: metric bricks, ranking and
  // the fixed status bar are real rendered chrome, not placeholders.
  const dashboard = root(page).locator('.mwb-dashboard')
  await dashboard.waitFor()
  assert.equal(await dashboard.locator('.mwb-brick').count(), 6, 'six fleet metric bricks')
  assert.ok((await root(page).locator('.mwb-statusbar').innerText()).includes('v' + manifest.version))
  assert.match(await dashboard.locator('.mwb-rank-card').innerText(), /Tool call ranking|工具调用排行/)
  assert.ok(await viewportFit(page), 'desktop has no horizontal overflow')
  await root(page).locator('[data-group="fault"]').click()
  assert.equal(await rowButton(page, 'Search fixture').count(), 0)
  await rowButton(page, 'Fault fixture').click()
  await root(page).getByText(/Authentication failed \(401\)|服务器验签失败（401）/).waitFor()
  const desktopLayout = await root(page).locator('.mwb-grid').evaluate(grid => {
    const list = grid.querySelector('.mwb-directory').getBoundingClientRect()
    const detail = grid.querySelector('.mwb-detail').getBoundingClientRect()
    return { list: Math.round(list.width), detail: Math.round(detail.width), sideBySide: detail.left >= list.right - 1 && Math.abs(list.top - detail.top) < 12 }
  })
  assert.ok(desktopLayout.sideBySide && desktopLayout.list > 300 && desktopLayout.detail > 300, JSON.stringify(desktopLayout))
  await root(page).locator('[data-group="all"]').click()
  const query = root(page).getByLabel(match('Search servers', '搜索服务器'))
  await query.fill('search-fixture')
  assert.equal(await rowButton(page, 'Offline fixture').count(), 0)
  await rowButton(page, 'Search fixture').click()
  await heading(page, 'Search fixture').waitFor()
  await tab(page, toolTab).click()
  await root(page).getByText('search_fixture', { exact: true }).waitFor()
  await button(page, match('Input definition: search_fixture', '参数定义: search_fixture')).click()
  await root(page).locator('.mwb-schema pre').waitFor()
  assert.equal(JSON.parse(await root(page).locator('.mwb-schema pre').innerText()).properties.query.type, 'string')
  // Playground: schema-driven form, the same approval policy, real execution.
  await button(page, match('Try it: search_fixture', '试运行: search_fixture')).click()
  const play = root(page).locator('.mwb-playground')
  await play.waitFor()
  await play.getByLabel(match('query', 'query')).first().fill('gate')
  await play.getByRole('button', { name: match('Run', '运行') }).click()
  const confirmRun = button(page, match('Confirm', '确认'))
  const resultPane = root(page).locator('.mwb-play-result')
  await confirmRun.or(resultPane).first().waitFor({ timeout: 9_000 })
  if (await confirmRun.isVisible().catch(() => false)) await confirmRun.click()
  await resultPane.waitFor({ timeout: 12_000 })
  assert.match(await resultPane.innerText(), /\d+\s*(ms|毫秒)/)
  await resultPane.getByText(match('Structured result', '结构化结果')).waitFor()
  assert.equal(JSON.parse(await resultPane.locator('pre').innerText()).result, 'Fixture structured result')
  console.log('Playground: PASS (schema form → approval gate → structured tool result)')
  fixture.changeTool()
  await button(page, match('Request catalog refresh', '请求刷新目录')).click()
  await root(page).getByText('Updated browser fixture definition.', {exact: true}).waitFor({timeout: 12_000})
  const tryChanged = button(page, match('Try it: search_fixture', '试运行: search_fixture'))
  assert.equal(await tryChanged.isEnabled(), false, 'review blocks execution')
  const pendingSchema = button(page, match('Input definition: search_fixture', '参数定义: search_fixture'))
  if (await pendingSchema.isVisible()) await pendingSchema.click()
  await button(page, match('Review this definition', '复核此定义')).click()
  await root(page).getByText(/Accept this tool definition|接受这份工具定义/).waitFor()
  await confirmRun.click()
  await root(page).getByText(match('Tool definition accepted.', '工具定义已复核。')).waitFor()
  await tryChanged.waitFor()
  assert.equal(await tryChanged.isEnabled(), true, 'approved definition is callable')
  assert.equal(await root(page).getByRole('switch', {name: /Requires? approval: search_fixture|需审批: search_fixture/i}).isEnabled(), false)
  console.log('Tool review: PASS (changed definition is blocked, then reviewed, with mandatory call approval)')
  await tab(page, activityTab).click()
  await heading(page, match('Activity in this engine run', '本次运行活动')).waitFor()
  await tab(page, configTab).click()
  await heading(page, match('Saved configuration', '已保存的配置')).waitFor()
  assert.match(await root(page).locator('.mwb-config-data').innerText(), /127\.0\.0\.1:\d+\/mcp/)
  // Real protocol panels: real resource read, prompt rendering and log level round-trip.
  await tab(page, match('Resources', '资源')).click()
  await heading(page, match('Resources', '资源目录')).waitFor()
  await button(page, /Test index notes/).click()
  await root(page).locator('.mwb-res-preview pre').waitFor()
  assert.match(await root(page).locator('.mwb-res-preview pre').innerText(), /Fixture resource body/)
  await button(page, /Fixture index item/).click()
  await root(page).getByLabel('item', {exact: true}).fill('workbench item')
  await button(page, match('Preview', '预览')).click()
  await root(page).getByText('test://index/items/workbench%20item', {exact: true}).waitFor()
  await button(page, match('Watch for changes', '订阅变更')).click()
  await root(page).getByText(/The resource changed|资源有变更/).waitFor({timeout: 12_000})
  await button(page, match('Refresh preview', '刷新预览')).click()
  await root(page).locator('.mwb-res-preview pre').getByText(/Edition 2/).waitFor()
  await button(page, match('Stop watching', '停止订阅')).first().click()
  await button(page, match('Watch for changes', '订阅变更')).waitFor()
  console.log('Resources: PASS (static and template reads, subscription, SSE change and unsubscribe)')
  await tab(page, match('Prompts', '提示词')).click()
  await heading(page, match('Prompt library', '提示词库')).waitFor()
  await button(page, /describe_test_index/).click()
  await root(page).getByLabel(match('topic · required', 'topic · 必填')).fill('gate topic')
  await button(page, match('Render prompt', '渲染提示词')).click()
  await root(page).locator('.mwb-prompt-result pre').waitFor()
  assert.match(await root(page).locator('.mwb-prompt-result pre').innerText(), /Describe gate topic/)
  console.log('Prompts: PASS (argument form → rendered template)')
  await tab(page, match('Logs', '日志')).click()
  await heading(page, match('Log console', '日志控制台')).waitFor()
  await root(page).getByText(match('No log lines yet.', '暂无日志。')).waitFor()
  await root(page).getByLabel(match('Level', '级别')).selectOption('debug')
  await root(page).getByText(match('Log level updated.', '日志级别已更新。')).waitFor()
  console.log('Logs: PASS (level applies through real logConfig)')
  await button(page, match('From registry', '从目录添加')).click()
  const drawer = root(page).getByRole('dialog')
  await drawer.waitFor()
  await drawer.getByText('Search the public MCP registry').waitFor()
  await drawer.getByRole('button', { name: match('Close', '关闭') }).click()
  await drawer.waitFor({ state: 'detached' })
  console.log('Registry drawer: PASS (opens from header, closes, live network not gated)')
  console.log(`Desktop workbench: PASS (1440×900, directory ${desktopLayout.list}px, detail ${desktopLayout.detail}px, status filter → reason → tool → activity → configuration)`)

  const light = await root(page).evaluate(element => getComputedStyle(element).color)
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.waitForFunction(previous => getComputedStyle(document.querySelector('.mwb')).color !== previous, light)
  assert.ok(await viewportFit(page), 'dark theme has no overflow')
  console.log('Dark theme: PASS (actual DSH system theme switched)')

  // Assert the launch affordance is on the ORIGINAL plugin details, not a
  // second package. Opening this via the real host page is part of acceptance.
  await page.getByRole('button', { name: match('Plugins', '插件') }).click()
  const packageLabel = page.getByRole('button', { name: match('View MCP [Mm]anager', '查看 MCP 管理器') }).or(
    page.getByText(match('MCP [Mm]anager', 'MCP 管理器'), { exact: true }),
  ).first()
  await packageLabel.waitFor({ timeout: 16_000 })
  await packageLabel.focus()
  await packageLabel.press('Enter')
  await page.getByRole('button', { name: match('Open workbench', '打开管理面板') }).click()
  await waitForWorkbench(page)
  await directory.waitFor()
  await button(page, match('Bulk select', '批量选择')).click()
  await directory.getByRole('checkbox', { name: /^Pick: / }).first().check()
  await root(page).locator('.mwb-bulk-bar').waitFor()
  await button(page, match('Exit bulk', '退出批量')).click()
  await root(page).locator('.mwb-bulk-bar').waitFor({ state: 'detached' })
  console.log('Bulk select: PASS (checkbox selection and batch bar)')
  console.log('Original plugin details → Open workbench: PASS')

  await button(page, addName).click()
  const form = root(page).locator('form')
  await form.waitFor()
  await form.getByLabel(match('Server ID', '服务器 ID')).fill('browser-fixture')
  await form.getByLabel(match('Display name', '显示名称')).fill('Browser fixture')
  await form.getByLabel(match('Server URL', '服务器 URL')).fill('https://example.invalid/mcp')
  assert.equal(await form.getByRole('checkbox', { name: match('Enable after saving', '保存后启用') }).isChecked(), false)
  assert.equal(await form.getByRole('checkbox', { name: match('Require approval by default', '工具默认需审批') }).isChecked(), true)
  await form.getByRole('button', { name: match('Save configuration', '保存配置') }).click()
  await heading(page, 'Browser fixture').waitFor()
  assert.match(await directory.getByRole('listitem').filter({ hasText: 'Browser fixture' }).innerText(), /Disabled|已停用/)
  await tab(page, configTab).click()
  await button(page, match('Delete server', '删除服务器')).click()
  await button(page, match('Confirm deletion', '确认删除')).click()
  await rowButton(page, 'Browser fixture').waitFor({ state: 'detached' })
  assert.ok(seen.some(([method, status]) => method === 'saveServer' && status === 200))
  assert.ok(seen.some(([method, status]) => method === 'removeServer' && status === 200))
  console.log('Browser write/readback: PASS (add disabled fixture, explicit delete, no real connections modified)')

  // Import one real JSON file with a disabled stdio fixture. Explicitly enable
  // it afterwards; this is a disposable Node process, never a registry package.
  await query.fill('')
  await button(page, match('Import / export', '导入 / 导出')).click()
  await root(page).getByLabel(match('Choose JSON file', '选择 JSON 文件')).setInputFiles({name: 'stdio-fixture.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({mcpServers: {'Fixture startup': {
      command: process.execPath, args: ['-e', "process.stderr.write('browser fixture startup failure', () => process.exit(24))"],
    }, 'Fixture Windows path': {command: 'fixture-unused', cwd: 'C:\\fixture with spaces'}}}))})
  await root(page).getByText('stdio-fixture.json', {exact: true}).waitFor()
  assert.equal(await rowButton(page, 'Fixture startup').count(), 0, 'selecting a file does not submit it')
  await button(page, match('Start import', '开始导入')).click()
  await drawer.getByText(/\d+ added|\d+ updated|新增 \d+|更新 \d+/).first().waitFor()
  await drawer.getByRole('button', { name: match('Close', '关闭') }).click()
  await drawer.waitFor({ state: 'detached' })
  await rowButton(page, 'Fixture Windows path').click()
  await tab(page, configTab).click()
  assert.ok((await root(page).locator('.mwb-config-data').innerText()).includes('C:\\fixture with spaces'))
  await rowButton(page, 'Fixture startup').waitFor()
  assert.match(await directory.getByRole('listitem').filter({hasText: 'Fixture startup'}).innerText(), /Disabled|已停用/)
  console.log('Desktop JSON import: PASS (select → explicit import → disabled entry and Windows path round-trip)')
  await rowButton(page, 'Fixture startup').click()
  await button(page, match('Enable server', '启用服务器')).click()
  await tab(page, match('Logs', '日志')).click()
  await root(page).getByText('browser fixture startup failure', {exact: true}).first().waitFor({timeout: 12_000})
  assert.equal(await root(page).getByLabel(match('Level', '级别')).count(), 0, 'stdio does not imply a protocol log level')
  console.log('Stdio startup logs: PASS (real failed subprocess, no logging capability, output still visible)')
  await button(page, match('Back to servers', '返回服务器列表')).click()
  await directory.waitFor()

  // Test responsive layout in this authenticated fixture page. It is the same
  // live DSH renderer, not a separate preview or a simulated DOM.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await query.fill('')
    await rowButton(page, 'Search fixture').click()
    await heading(page, 'Search fixture').waitFor()
    assert.equal(await directory.isVisible(), false, 'mobile details do not squeeze a second table beside them')
    assert.ok(await viewportFit(page), `${width}px details fit`)
    await button(page, match('Back to servers', '返回服务器列表')).click()
    await directory.waitFor()
    assert.ok(await viewportFit(page), `${width}px list fits`)
    await button(page, addName).click()
    await form.getByLabel(match('Server ID', '服务器 ID')).waitFor()
    await form.getByRole('button', { name: match('Save configuration', '保存配置') }).scrollIntoViewIfNeeded()
    assert.ok(await viewportFit(page), `${width}px editor fits and its footer is reachable`)
    await form.locator('.mwb-form-actions').getByRole('button', { name: match('Exit editor', '退出编辑') }).click()
    await directory.waitFor()
  }
  assert.deepEqual(failures, [], 'no plug-in boot or render errors')
  console.log('Narrow layout: PASS (390px and 320px, list ↔ detail, editor footer, no horizontal overflow)')

  // Back on the desktop dashboard: enabling the background health watcher
  // persists its configuration through the real RPC.
  await page.setViewportSize({ width: 1440, height: 900 })
  await root(page).locator('.mwb-dashboard').waitFor()
  await button(page, match('Turn on checks', '开启巡检')).click()
  await root(page).locator('.mwb-health [role="switch"][aria-checked="true"]').first().waitFor({ timeout: 12_000 })
  await root(page).locator('.mwb-stats-card').waitFor()
  assert.match(await root(page).locator('.mwb-stats-card').innerText(), /Call trends|调用趋势/)
  console.log('Health card: PASS (enabled via real healthConfig round-trip)')
  console.log('Stats card: PASS (persisted trend card renders on the dashboard)')
} catch (error) {
  if (browser) {
    const page = browser.contexts().at(-1)?.pages().at(-1)
    if (page && !page.isClosed()) {
      const text = await page.locator('body').innerText({ timeout: 2000 }).catch(() => '')
      process.stderr.write(`${sanitize(text).slice(0, 3200)}\n`)
    }
  }
  if (failures.length) process.stderr.write(`${failures.join('\n')}\n`)
  process.stderr.write(fixture.diagnostics())
  throw Error(sanitize(error?.stack || String(error)))
} finally {
  try { await browser?.close() } finally { await fixture.close() }
}
