import { styles } from './styles.js';
import { isPortableAbsoluteCwd } from '../../lib/path-format.js';
import manifest from '../../package.json' with { type: 'json' };

export function createUi(React) {
  const h = React.createElement;
  const { useEffect, useId, useRef, useState } = React;

  const zh = {
    resTemplates: '资源模板', resParams: '填写模板参数', resParamsHint: '留空的参数会被省略。', resRefresh: '刷新预览',
    resWatch: '订阅变更', resUnwatch: '停止订阅', resWatchList: '当前连接的订阅', resChanged: '资源有变更，刷新预览可查看最新内容。',
    resWatchHint: '离开页面后订阅仍生效；重连后需要重新订阅。', resNoPreview: '该内容不支持在此预览。',
    resTemplateFailed: '请核对模板参数；订阅前先预览资源。', resWatchFailed: '订阅操作未确认。请核对当前连接。',
    resWatchLimit: '每个连接最多订阅 16 个资源。',
    toolPending: '待复核', toolReview: '复核此定义', toolReviewOkay: '工具定义已复核。',
    toolReviewFailed: '复核未保存。请刷新，并检查宿主存储。',
    toolReviewNeeded: '工具定义新增或变化，复核前不会交给模型调用。',
    confirmReview: '接受这份工具定义？', reviewHint: '只批准当前版本的定义，调用时仍执行审批策略。',
    toolReadOnlyHint: '服务声明：只读', toolDestructiveHint: '服务声明：破坏性操作，逐次审批',
    outputDefinition: '返回定义', structuredResult: '结构化结果', registryPackage: '包 / 镜像',
    registryDockerHint: '需要 DSH 主机安装并启动 Docker。标签可能变化；摘要可锁定镜像内容。',
    nav: 'MCP 服务器', panel: 'MCP 操作台', title: 'MCP 操作台', localeTag: 'zh-CN',
    intro: '管理此引擎的 MCP 连接、服务器配置和工具调用策略。',
    add: '新增服务器', reload: '刷新工作台', loading: '正在读取服务器…',
    directory: '服务器目录', search: '搜索服务器', searchHint: '按名称、ID 或连接方式搜索',
    filter: '连接状态', all: '全部状态', noMatches: '没有匹配的服务器。', reset: '清除筛选',
    empty: '还没有服务器', emptyHint: '新增服务器后，可在这里查看连接状态与配置。',
    noSelection: '未选中服务器', noSelectionHint: '从目录中选择服务器查看详情。', outOfFilter: '当前查看的服务器不在筛选结果中。',
    runtime: '运行时', ready: '就绪', notReady: '未就绪', master: '连接总开关', on: '开启', off: '关闭',
    runtimeOff: '运行时未就绪。配置仍可查看，连接操作暂不可用。',
    masterOff: '连接总开关已关闭。请在宿主的插件设置中开启后再发起连接。',
    'transport.streamable-http': 'Streamable HTTP', 'transport.sse': 'SSE', 'transport.stdio': '本地进程（stdio）',
    'status.connected': '已连接', 'status.connecting': '连接中', 'status.reconnecting': '重连中',
    'status.disconnected': '未连接', 'status.disabled': '已停用', 'status.error': '连接异常', 'status.degraded': '已连接，有异常',
    connect: '请求连接', refresh: '请求刷新目录', refreshing: '正在刷新服务目录…',
    edit: '编辑配置', remove: '删除服务器', enableServer: '启用服务器', disableServer: '停用服务器',
    serverDisabled: '服务器已停用。先启用，再发起连接。',
    lastCheck: '最近检查', never: '尚未检查', checkOk: '通过', checkFailed: '未通过', ms: '毫秒',
    tools: '工具总数', enabledTools: '已启用工具', resources: '资源', prompts: '提示模板',
    toolTitle: '工具与调用策略', toolName: '工具', toolEnabled: '启用', toolApproval: '需审批',
    toolEmpty: '服务器没有上报工具。可以请求刷新目录。',
    toolOffline: '连接后可查看和调整服务器上报的工具。已保存的策略会保留。',
    toolHint: '只列出当前连接上报的工具。宿主的权限规则仍然生效。',
    confirmRemove: '确认删除这台服务器？', removeHint: '服务器配置与工具策略将从工作台移除。',
    confirmApproval: '确认取消此工具的审批要求？',
    approvalHint: '此设置不再额外要求审批；宿主的权限规则仍然生效。',
    confirmServerApproval: '确认取消新工具的默认审批要求？',
    serverApprovalHint: '未单独配置的工具会使用此默认值；宿主的权限规则仍然生效。',
    confirm: '确认', confirmDelete: '确认删除', cancel: '取消',
    createTitle: '新增服务器', editTitle: '编辑服务器',
    formIntro: '尚未保存的配置只留在当前表单。凭据值由宿主保管。',
    draftOpen: '请先保存或退出编辑，再切换服务器。',
    identity: '标识与连接', policy: '启用与审批', id: '服务器 ID', name: '显示名称',
    idHint: '以字母开头，最多 32 个字符，可用字母、数字、下划线和短横线。保存后不可改。',
    nameHint: '留空时使用服务器 ID。', transport: '连接方式', url: '服务器 URL', command: '启动程序',
    args: '启动参数（JSON 字符串数组）', argsHint: '每个参数是一个字符串；没有参数时填写 []。',
    cwd: '工作目录（可选）', cwdHint: '使用 DSH 引擎所在主机的绝对路径。',
    headers: '自定义请求头', env: '环境变量',
    headersHint: '用于 HTTP 连接。已保存行的名称不可改；改名请移除后新增。',
    envHint: '用于本地进程。已保存行的名称不可改；改名请移除后新增。',
    pairName: '名称', pairValue: '值', addPair: '添加一项', removePair: '移除项',
    pairEmpty: '暂无条目。', pairStored: '已保存，值不显示', pairStoredEmpty: '已保存，值为空',
    pairChange: '修改值', pairKeep: '保留原值', pairClear: '留空并保存会清空原值。',
    formEnabled: '保存后启用', formApproval: '工具默认需审批', timeout: '调用超时（毫秒）',
    timeoutHint: '1000 到 180000 毫秒。', save: '保存配置', saving: '保存中…',
    exit: '退出编辑', reopen: '丢弃草稿并重开',
    staleDraft: '配置已在别处更新。草稿仍在；请核对改动，重开后再保存。',
    goneDraft: '该服务器已被删除。草稿仍在；请复制需要的内容，再退出编辑。',
    invalidId: '请检查服务器 ID。', invalidTransport: '请选择支持的连接方式。',
    duplicateId: '服务器 ID 已被使用。', serverLimit: '已达到 32 台服务器的上限。',
    invalidUrl: '请输入不含账号、密码或片段的完整 HTTP(S) URL。', urlCredential: '请在自定义请求头中填写密钥，不要放在 URL 参数里。',
    invalidCommand: '请填写单个启动程序名或绝对路径。', invalidArgs: '请填写有效的 JSON 字符串数组，最多 64 个参数。',
    invalidCwd: '工作目录须使用绝对路径。', invalidTimeout: '调用超时须为 1000 到 180000 之间的整数。',
    invalidHeaders: '请检查请求头名称、重复项和长度。某些请求头由连接器管理。',
    invalidEnv: '请检查环境变量名称、重复项和长度。某些变量由宿主管理。',
    invalidPairValue: '值最多 2000 个字符，不可含换行或首尾空白。',
    targetChanged: '连接目标已变更。请移除、清空或重新填写原有请求头和环境变量的值。',
    vaultUnavailable: '当前宿主尚未提供凭据存储。原配置未修改。',
    vaultWriteFailed: '宿主未能保存凭据。原配置未修改。',
    busy: '正在处理请求并读取最新状态…', requestedConnect: '已请求连接。连接结果以服务器状态为准。',
    requestedRefresh: '已请求刷新目录。请以最近检查与工具列表为准。',
    saved: '服务器配置已保存。', removed: '服务器已删除。', enabled: '服务器已启用。',
    disabled: '服务器已停用。', toolSaved: '工具策略已保存。',
    unavailable: 'MCP 管理服务暂不可用。请确认宿主已加载插件后刷新工作台。',
    forbidden: '当前访问方式没有管理权限。', missing: '服务器或工具已不在最新目录中。',
    conflict: '配置已更新。请核对最新状态后重新操作。',
    invalidInput: '配置未通过宿主校验。请检查填写内容。', failed: '请求失败。请核对最新状态后再操作。',
    oldSnapshot: '下方保留上次读取的状态，刷新成功后可继续操作。',
    viewError: '连接报告了异常。请检查配置或尝试重新连接。',
    'fault.connection-failed': '连接失败。请检查服务器地址与凭据。',
    'fault.discovery-failed': '目录刷新失败。请检查连接后再操作。',
    'fault.tool-failed': '工具调用失败。', 'fault.tool-disabled': '工具已禁用或连接配置已变更。',
    'fault.credential-missing': '连接凭据不可用。请编辑服务器并重新填写对应的值。',
    'fault.auth-rejected': '服务器验签失败（401）。请检查请求头名称和值。',
    'fault.access-denied': '服务器拒绝访问（403）。请检查凭据权限或服务商网络限制。',
    'fault.rate-limited': '请求次数或额度超限（429）。请检查额度或稍后重试。',
    'fault.invalid-transport': '连接配置无效。请检查连接方式和地址。',
    'fault.stdio-cwd-platform': '工作目录与 DSH 主机的路径格式不匹配。',
    'fault.stdio-start-not-found': 'DSH 主机找不到启动程序或工作目录。',
    'fault.stdio-start-denied': 'DSH 主机没有权限启动此程序或进入工作目录。',
    'fault.unsafe-request': '宿主已拦截跨来源请求或重定向。',
    'fault.registration-failed': '工具名称冲突，目录注册失败。',
    'fault.schema-secret': '工具定义包含连接凭据，宿主未加载该目录。',
    'fault.timeout': '连接或目录检查超时。', 'fault.cancelled': '连接操作已取消。',
    'fault.close-failed': '宿主未确认旧连接已关闭。请重启引擎后再试。',
    'fault.retry-exhausted': '多次重连失败。请检查配置后手动请求连接。',
    distribution: '连接状态分布', 'group.all': '全部', 'group.online': '在线', 'group.fault': '有异常',
    'group.progress': '连接中', 'group.offline': '未连接', 'group.disabled': '已停用',
    sort: '排序', 'sort.attention': '异常优先', 'sort.name': '名称', 'sort.checked': '最近检查', 'sort.tools': '可用工具',
    results: '匹配 / 总数', availableTools: '可用工具', toolsRatio: '已启用 / 上报', serverColumn: '服务器',
    back: '返回服务器列表', closeDetails: '关闭详情', selectedGone: '此服务器已从目录移除。',
    detailLoading: '正在读取所选分区…', detailFailed: '分区读取失败。请重新读取。',
    detailStale: '目录与服务器详情版本不同。请刷新工作台后再操作。', retry: '重新读取',
    'tab.connection': '连接', 'tab.tools': '工具', 'tab.activity': '活动', 'tab.config': '配置', detailTabs: '服务器分区',
    target: '连接目标', reportedName: '服务器报告', retryCount: '已重试次数', nextRetry: '下次重试',
    tryConnect: '请求重连', refreshingTable: '目录刷新中', connectionReadout: '连接诊断',
    findTool: '搜索工具', findToolHint: '按工具名称或说明搜索', toolCount: '显示 / 上报',
    toolNoMatches: '没有匹配的工具。', catalogReadOnly: '当前策略只读。', toolChanged: '工具定义已更新，请重新查看。',
    schemaOpen: '参数定义', schemaClose: '关闭定义', schemaLoading: '正在读取参数定义…',
    schemaFailed: '未读到此工具的参数定义。可以关闭后再打开。', schemaTruncated: '仅展示前一部分；不是完整定义。',
    activityTitle: '本次运行活动', activityHint: '最多显示最近 20 条调用，只记录时间、耗时和结果。',
    activityNoRuntime: '运行时未就绪，暂时没有活动可读。', activityEmpty: '本次引擎运行尚无调用记录。',
    calls: '调用', failures: '失败', inFlight: '进行中', ok: '成功', notOk: '失败',
    configTitle: '已保存的配置', configEnabled: '已启用', configApproval: '默认需审批', configEndpoint: 'HTTP 地址',
    configPairsSet: '有保存值', configPairsEmpty: '值为空', targetReset: '更换连接目标会清除已有工具策略，并恢复默认审批。',
    errConnectionShort: '连接失败', errRefreshShort: '目录刷新失败', errCredentialShort: '凭据缺失',
    errAuthShort: '鉴权失败', errAccessShort: '访问受限', errQuotaShort: '频率或额度受限', errTimeShort: '操作超时',
    'meta.online': '在线 {n}', 'meta.fault': '有异常 {n}', 'meta.progress': '连接中 {n}', 'meta.offline': '未连接 {n}', 'meta.disabled': '已停用 {n}',
    heartbeatNone: '还没有调用记录', heartbeatLabel: '最近 {n} 次调用：{ok} 次成功，{fail} 次失败', drawerClose: '关闭',
    updatedJustNow: '刚刚更新', updatedMin: '{n} 分钟前更新', updatedHour: '{n} 小时前更新', updatedDay: '{n} 天前更新',
    relJustNow: '刚刚', relSec: '{n} 秒前', relMin: '{n} 分钟前', relHour: '{n} 小时前', relDay: '{n} 天前',
    dashTitle: '总览', metricServers: '服务器', rankTitle: '工具调用排行', rankMore: '另有 {n} 个工具未列出',
    conflictTitle: '工具冲突', conflictHint: '以下工具由多台服务器同时上报。', tags: '标签',
    statusEngineOn: '引擎运行中', statusEngineOff: '引擎未运行', lockFree: '写入锁空闲', lockBusy: '写入锁占用',
    playground: '试运行', playgroundHint: '按参数定义填写后直接调用该工具，试运行同样受审批策略约束。',
    playgroundRun: '运行', playgroundRaw: '参数定义不可解析，请直接填写 JSON 参数。',
    argUnset: '未设置', argJsonHint: '填写 JSON 值。', argInvalid: '请检查 JSON 格式。', invoking: '正在运行工具…',
    confirmInvoke: '确认试运行此工具？', invokeHint: '试运行同样受审批策略约束，将由宿主执行。',
    resultTruncated: '结果过长，已截断展示。',
    saveAndTest: '保存并测试', testing: '保存并测试中…', testTitle: '连接测试',
    io: '导入 / 导出', exportRedacted: '导出（脱敏）', exportFull: '导出（含凭据）',
    confirmExport: '导出包含明文凭据的配置？', exportHint: '导出文件包含全部服务器与明文凭据，请妥善保管。',
    exported: '已下载 {n} 台服务器的配置。', copyButton: '复制到剪贴板', copied: '已复制。',
    importField: '或粘贴 JSON', importFile: '选择 JSON 文件', importFileReading: '正在读取文件…',
    importFileLarge: '文件超过 160 KB。', importFileFailed: '读取文件失败。请重新选择。',
    importFileHint: '支持本插件备份和常见第三方 MCP JSON。第三方服务导入后默认停用。', importMerge: '合并', importReplace: '替换', importRun: '开始导入',
    confirmImport: '替换将删除现有全部服务器，继续？', importReplaceHint: '替换模式会先移除现有全部服务器，再导入文件中的服务器。',
    importAdded: '新增 {n}', importUpdated: '更新 {n}', importReplaced: '已替换现有目录。', importJson: '请粘贴有效的 JSON 配置。',
    clone: '克隆', cloneSuffix: ' 副本',
    templateOpen: '从模板新增', templates: '模板', templateHint: '选择模板进入预填编辑器，ID 与凭据仍需自填。',
    tplExa: '云托管 Exa 搜索，凭据写入 x-api-key 请求头。', tplContext7: '云托管 Context7 文档检索，凭据写入 CONTEXT7_API_KEY 请求头。',
    tplGithub: '云托管 GitHub MCP，凭据写入 Authorization 请求头（Bearer 令牌）。', tplPlaywright: '本地 Playwright 控制进程，无需凭据。',
    tplNotion: '云托管 Notion，凭据写入 Authorization 请求头（Bearer 令牌）。', tplFetch: '本地 Fetch 进程，无需凭据。',
    healthTitle: '健康巡检', healthOff: '健康巡检未开启。开启后按固定间隔自动检查每台服务器，连续异常可自动停用。',
    healthEnable: '开启巡检', healthInterval: '巡检间隔（分钟）', healthAutoDisable: '连续异常自动停用（0 为关闭）',
    healthLog: '最近转移', healthFaults: '异常 {n} 次', healthEmpty: '暂无巡检记录。',
    'healthKind.fault': '异常', 'healthKind.recovered': '恢复', 'healthKind.auto-disabled': '已自动停用',
    healthSaved: '巡检设置已保存。', tagsField: '逗号分隔，最多 8 个', tagsSave: '保存标签',
    tagsSaved: '标签已保存。', tagsInvalid: '请检查标签：最多 8 个，每个不超过 24 字符。',
    registryOpen: '从目录添加', registryHint: '搜索 MCP 官方注册表，选中后进入预填编辑器，ID 与凭据仍需自填。',
    registrySearchBtn: '搜索', registrySearching: '正在搜索注册表…', registryEmpty: '没有匹配的服务器。',
    registryUnreachable: '注册表暂时不可用，请稍后再试。', registryFailed: '搜索失败，请稍后重试。',
    registryTimeout: '连接注册表超时，请稍后重试。', registryDns: '域名解析失败，请检查网络后重试。',
    registryTls: '与注册表的安全连接失败，请稍后重试。', registryHttp: '注册表返回异常状态',
    registryInstall: '填入编辑器', registryFrom: '来自目录：{n}',
    bulkSelect: '批量选择', bulkExit: '退出批量', bulkEnable: '批量启用', bulkDisable: '批量停用',
    bulkConnect: '批量重连', bulkDone: '已处理 {n} 台服务器。', bulkPartial: '部分服务器处理失败，已停止。',
    bulkBusy: '正在批量处理…', bulkColumn: '选择',
    'tab.resources': '资源', 'tab.prompts': '提示词', 'tab.logs': '日志',
    resourcesTitle: '资源目录', resourcesHint: '服务器提供的资源，点开预览内容；需要服务器在线。',
    resourcesEmpty: '该服务器未提供资源。', resOpen: '预览', resClose: '收起', resLoading: '正在读取资源…',
    resTruncated: '内容过长，已截断显示。', resCopy: '复制内容', resCopied: '已复制。',
    promptsTitle: '提示词库', promptsHint: '服务器预置的任务模板，填参数渲染后复制使用；需要服务器在线。',
    promptsEmpty: '该服务器未提供提示词。', promptArgs: '参数', promptRender: '渲染提示词', promptRendering: '正在渲染…',
    promptResult: '渲染结果', promptCopy: '复制全部', promptCopied: '已复制。', promptRequired: '必填',
    logsTitle: '日志控制台', logsStdioHint: '显示本地进程最近的标准错误（stderr）；连接失败后仍可查看。', logsHint: '服务器运行日志（若服务器支持 logging 能力），自动刷新。',
    logsEmpty: '暂无日志。', logsLevel: '级别', logsPaused: '服务器离线，暂停刷新。',
    logsUnsupported: '该服务器未提供日志能力（logging），无法采集日志。',
    logsAuto: '自动刷新', logsApplied: '日志级别已更新。',
    statsTitle: '调用趋势', statsHint: '最近 14 天的持久化调用统计（独立 stats.json，重启不清零）。',
    statsCalls: '调用', statsFailRate: '失败率', statsSlow: '最慢调用', statsTop: '高频工具',
    statsNoData: '暂无持久化统计。',
    faultUnsupported: '该服务器未提供此能力或当前未连接。',
    faultReadFailed: '读取资源失败，请稍后重试。', faultPromptFailed: '渲染提示词失败，请检查参数。',
    needsLive: '需要服务器在线才能使用。',
  };
  const en = {
    resTemplates: 'Resource templates', resParams: 'Template parameters', resParamsHint: 'Blank parameters are omitted.', resRefresh: 'Refresh preview',
    resWatch: 'Watch for changes', resUnwatch: 'Stop watching', resWatchList: 'Subscriptions on this connection', resChanged: 'The resource changed. Refresh the preview to see the latest content.',
    resWatchHint: 'Subscriptions remain active when you leave this page and end when the connection closes.', resNoPreview: 'This content is not available for preview.',
    resTemplateFailed: 'Check the template and values. Open a preview before subscribing.', resWatchFailed: 'The subscription operation was not confirmed. Check the connection.',
    resWatchLimit: 'Watch up to 16 resources on each connection.',
    toolPending: 'Review required', toolReview: 'Review this definition', toolReviewOkay: 'Tool definition accepted.',
    toolReviewFailed: 'The review was not saved. Reload and check storage on the host.',
    toolReviewNeeded: 'This definition is new or changed. It stays unavailable to the model until reviewed.',
    confirmReview: 'Accept this tool definition?', reviewHint: 'This accepts the current definition only. Call approval rules still apply.',
    toolReadOnlyHint: 'Server hint: read-only', toolDestructiveHint: 'Server hint: destructive, approve every call',
    outputDefinition: 'Output definition', structuredResult: 'Structured result', registryPackage: 'Package / image',
    registryDockerHint: 'Docker must be running on the DSH host. Tags can change; a digest pins the image content.',
    nav: 'MCP servers', panel: 'MCP workbench', title: 'MCP workbench', localeTag: 'en',
    intro: 'Manage MCP connections, server configuration, and tool policies for this engine.',
    add: 'Add server', reload: 'Reload workspace', loading: 'Reading servers…',
    directory: 'Servers', search: 'Search servers', searchHint: 'Search by name, ID, or transport',
    filter: 'Connection status', all: 'All statuses', noMatches: 'No servers match your filters.', reset: 'Clear filters',
    empty: 'No servers yet', emptyHint: 'Add a server to manage its connection and configuration here.',
    noSelection: 'No server selected', noSelectionHint: 'Select a server from the list to inspect it.', outOfFilter: 'The server you are viewing is outside the current filter.',
    runtime: 'Runtime', ready: 'Ready', notReady: 'Not ready', master: 'Connections', on: 'On', off: 'Off',
    runtimeOff: 'The runtime is not ready. You can view configuration, but connection actions are unavailable.',
    masterOff: 'Connections are off. Turn them on in the host plugin settings to request a connection.',
    'transport.streamable-http': 'Streamable HTTP', 'transport.sse': 'SSE', 'transport.stdio': 'Local process (stdio)',
    'status.connected': 'Connected', 'status.connecting': 'Connecting', 'status.reconnecting': 'Reconnecting',
    'status.disconnected': 'Disconnected', 'status.disabled': 'Disabled', 'status.error': 'Connection error', 'status.degraded': 'Connected with errors',
    connect: 'Request connection', refresh: 'Request catalog refresh', refreshing: 'Refreshing server catalog…',
    edit: 'Edit configuration', remove: 'Delete server', enableServer: 'Enable server', disableServer: 'Disable server',
    serverDisabled: 'This server is disabled. Enable it to request a connection.',
    lastCheck: 'Last check', never: 'Not checked yet', checkOk: 'Passed', checkFailed: 'Failed', ms: 'ms',
    tools: 'Total tools', enabledTools: 'Enabled tools', resources: 'Resources', prompts: 'Prompts',
    toolTitle: 'Tools and call policies', toolName: 'Tool', toolEnabled: 'Enabled', toolApproval: 'Require approval',
    toolEmpty: 'The server reported no tools. You can request a catalog refresh.',
    toolOffline: 'Connect to view and manage tools reported by the server. Saved policies are kept.',
    toolHint: 'Only tools reported by the current connection appear here. Host permissions still apply.',
    confirmRemove: 'Delete this server?', removeHint: 'Its configuration and tool policies will be removed from the workspace.',
    confirmApproval: 'Remove the approval requirement for this tool?',
    approvalHint: 'This policy will no longer add an approval requirement. Host permissions still apply.',
    confirmServerApproval: 'Remove the default approval requirement for new tools?',
    serverApprovalHint: 'Tools without an individual policy use this default. Host permissions still apply.',
    confirm: 'Confirm', confirmDelete: 'Confirm deletion', cancel: 'Cancel',
    createTitle: 'Add server', editTitle: 'Edit server',
    formIntro: 'Unsaved changes stay in this form. The host stores credential values.',
    draftOpen: 'Save or exit the editor before switching servers.',
    identity: 'Identity and connection', policy: 'Availability and approval', id: 'Server ID', name: 'Display name',
    idHint: 'Start with a letter. Use up to 32 letters, digits, underscores or hyphens. The ID cannot change after saving.',
    nameHint: 'Leave blank to use the server ID.', transport: 'Transport', url: 'Server URL', command: 'Launch program',
    args: 'Launch arguments (JSON array of strings)', argsHint: 'Write each argument as a string. Use [] for no arguments.',
    cwd: 'Working directory (optional)', cwdHint: 'Use an absolute path on the host running DSH.',
    headers: 'Custom request headers', env: 'Environment variables',
    headersHint: 'Used by HTTP connections. To rename a saved row, remove it and add a new one.',
    envHint: 'Used by local processes. To rename a saved row, remove it and add a new one.',
    pairName: 'Name', pairValue: 'Value', addPair: 'Add entry', removePair: 'Remove entry',
    pairEmpty: 'No entries.', pairStored: 'Saved; value hidden', pairStoredEmpty: 'Saved; empty value',
    pairChange: 'Change value', pairKeep: 'Keep saved value', pairClear: 'Save with an empty field to clear the saved value.',
    formEnabled: 'Enable after saving', formApproval: 'Require approval by default', timeout: 'Call timeout (ms)',
    timeoutHint: '1,000 to 180,000 milliseconds.', save: 'Save configuration', saving: 'Saving…',
    exit: 'Exit editor', reopen: 'Discard draft and reopen',
    staleDraft: 'Configuration changed elsewhere. Your draft is intact. Review it and reopen the editor to save again.',
    goneDraft: 'This server was deleted. Your draft is intact; copy what you need before exiting the editor.',
    invalidId: 'Check the server ID.', invalidTransport: 'Select a supported transport.',
    duplicateId: 'This server ID is already in use.', serverLimit: 'The workspace supports up to 32 servers.',
    invalidUrl: 'Enter a full HTTP(S) URL without user information or a fragment.', urlCredential: 'Put keys in custom request headers, not in URL parameters.',
    invalidCommand: 'Enter a single program name or absolute path.', invalidArgs: 'Enter a JSON array of up to 64 strings.',
    invalidCwd: 'Use an absolute path for the working directory.', invalidTimeout: 'Use an integer between 1,000 and 180,000 for the call timeout.',
    invalidHeaders: 'Check header names, duplicates, and lengths. Some headers are managed by the connector.',
    invalidEnv: 'Check variable names, duplicates, and lengths. Some variables are managed by the host.',
    invalidPairValue: 'Use up to 2,000 characters with no line breaks or leading or trailing spaces.',
    targetChanged: 'The connection target changed. Remove, clear, or re-enter the saved request header and environment values.',
    vaultUnavailable: 'The host has not made credential storage available. Your configuration was not changed.',
    vaultWriteFailed: 'The host did not save the credentials. Your configuration was not changed.',
    busy: 'Processing the request and reading the latest status…', requestedConnect: 'Connection requested. Check the server status for the result.',
    requestedRefresh: 'Catalog refresh requested. Check the last check and tool list for the result.',
    saved: 'Server configuration saved.', removed: 'Server deleted.', enabled: 'Server enabled.',
    disabled: 'Server disabled.', toolSaved: 'Tool policy saved.',
    unavailable: 'The MCP management service is unavailable. Check that the host loaded the plugin, then reload the workspace.',
    forbidden: 'This connection does not have management access.', missing: 'The server or tool is no longer in the current list.',
    conflict: 'Configuration changed. Check the latest state before making another change.',
    invalidInput: 'The host rejected the configuration. Check the fields and try again.', failed: 'The request failed. Check the latest state before trying again.',
    oldSnapshot: 'Showing the last snapshot. Actions are available after a successful reload.',
    viewError: 'The connection reported a problem. Check the configuration or request a new connection.',
    'fault.connection-failed': 'Connection failed. Check the server address and credentials.',
    'fault.discovery-failed': 'Catalog refresh failed. Check the connection before trying again.',
    'fault.tool-failed': 'The tool call failed.', 'fault.tool-disabled': 'The tool was disabled or its connection configuration changed.',
    'fault.credential-missing': 'A connection credential is unavailable. Edit the server and re-enter its value.',
    'fault.auth-rejected': 'Authentication failed (401). Check the request header names and values.',
    'fault.access-denied': 'The server denied access (403). Check key permissions or provider network limits.',
    'fault.rate-limited': 'Request or quota limit reached (429). Check the quota or try again later.',
    'fault.invalid-transport': 'The connection configuration is invalid. Check its transport and address.',
    'fault.stdio-cwd-platform': 'The working directory does not match the DSH host’s path format.',
    'fault.stdio-start-not-found': 'The DSH host could not find the executable or working directory.',
    'fault.stdio-start-denied': 'The DSH host lacks permission to start the program or enter its directory.',
    'fault.unsafe-request': 'The host blocked a cross-origin request or redirect.',
    'fault.registration-failed': 'Conflicting tool names prevented catalog registration.',
    'fault.schema-secret': 'The tool definition contained credentials, so the host did not load the catalog.',
    'fault.timeout': 'The connection or catalog check timed out.', 'fault.cancelled': 'The connection action was cancelled.',
    'fault.close-failed': 'The host could not confirm that the previous connection closed. Restart the engine before trying again.',
    'fault.retry-exhausted': 'Reconnection attempts failed. Check the configuration and request a new connection.',
    distribution: 'Connection distribution', 'group.all': 'All', 'group.online': 'Online', 'group.fault': 'Needs attention',
    'group.progress': 'In progress', 'group.offline': 'Disconnected', 'group.disabled': 'Disabled',
    sort: 'Sort', 'sort.attention': 'Attention first', 'sort.name': 'Name', 'sort.checked': 'Last checked', 'sort.tools': 'Available tools',
    results: 'Matching / Total', availableTools: 'Available tools', toolsRatio: 'Enabled / Reported', serverColumn: 'Server',
    back: 'Back to servers', closeDetails: 'Close details', selectedGone: 'This server is no longer in the directory.',
    detailLoading: 'Reading this section…', detailFailed: 'This section could not be read. Try reading it again.',
    detailStale: 'The directory and server details are from different revisions. Reload the workspace before making changes.', retry: 'Read again',
    'tab.connection': 'Connection', 'tab.tools': 'Tools', 'tab.activity': 'Activity', 'tab.config': 'Configuration', detailTabs: 'Server sections',
    target: 'Connection target', reportedName: 'Server reports', retryCount: 'Retry attempts', nextRetry: 'Next retry',
    tryConnect: 'Request reconnection', refreshingTable: 'Catalog refreshing', connectionReadout: 'Connection diagnostics',
    findTool: 'Search tools', findToolHint: 'Search tool names or descriptions', toolCount: 'Shown / Reported',
    toolNoMatches: 'No tools match your search.', catalogReadOnly: 'This policy is read-only.', toolChanged: 'The tool definition changed. Review it again before making changes.',
    schemaOpen: 'Input definition', schemaClose: 'Close definition', schemaLoading: 'Reading input definition…',
    schemaFailed: 'The input definition could not be read. Close it and open it again.', schemaTruncated: 'Partial preview; the definition is not complete.',
    activityTitle: 'Activity in this engine run', activityHint: 'Shows up to 20 recent calls with timing and results only.',
    activityNoRuntime: 'The runtime is not ready. Activity is unavailable.', activityEmpty: 'No calls recorded in this engine run.',
    calls: 'Calls', failures: 'Failures', inFlight: 'In progress', ok: 'Succeeded', notOk: 'Failed',
    configTitle: 'Saved configuration', configEnabled: 'Enabled', configApproval: 'Require approval by default', configEndpoint: 'HTTP address',
    configPairsSet: 'Has saved value', configPairsEmpty: 'Empty value', targetReset: 'Changing the connection target clears saved tool policies and restores the approval requirement.',
    errConnectionShort: 'Connection failed', errRefreshShort: 'Catalog refresh failed', errCredentialShort: 'Missing credential',
    errAuthShort: 'Authentication failed', errAccessShort: 'Access denied', errQuotaShort: 'Rate or quota limit', errTimeShort: 'Timed out',
    'meta.online': '{n} online', 'meta.fault': '{n} needs attention', 'meta.progress': '{n} in progress', 'meta.offline': '{n} disconnected', 'meta.disabled': '{n} disabled',
    heartbeatNone: 'No calls recorded yet', heartbeatLabel: 'Last {n} calls: {ok} succeeded, {fail} failed', drawerClose: 'Close',
    updatedJustNow: 'Updated just now', updatedMin: 'Updated {n} min ago', updatedHour: 'Updated {n} h ago', updatedDay: 'Updated {n} d ago',
    relJustNow: 'just now', relSec: '{n}s ago', relMin: '{n}m ago', relHour: '{n}h ago', relDay: '{n}d ago',
    dashTitle: 'Overview', metricServers: 'Servers', rankTitle: 'Tool call ranking', rankMore: '{n} more tools not listed',
    conflictTitle: 'Tool conflicts', conflictHint: 'These tools are reported by multiple servers.', tags: 'Tags',
    statusEngineOn: 'Engine running', statusEngineOff: 'Engine stopped', lockFree: 'Write lock free', lockBusy: 'Write lock held',
    playground: 'Try it', playgroundHint: 'Fill the arguments from the input definition and call the tool directly; the run follows the same approval policy.',
    playgroundRun: 'Run', playgroundRaw: 'The definition is unreadable; write the arguments as JSON.',
    argUnset: 'Not set', argJsonHint: 'Write a JSON value.', argInvalid: 'Check the JSON formatting.', invoking: 'Running the tool…',
    confirmInvoke: 'Run this tool once?', invokeHint: 'The run follows the same approval policy and executes on the host.',
    resultTruncated: 'The result was too long and was truncated.',
    saveAndTest: 'Save and test', testing: 'Saving and testing…', testTitle: 'Connection test',
    io: 'Import / export', exportRedacted: 'Export redacted', exportFull: 'Export with credentials',
    confirmExport: 'Export the configuration with credentials?', exportHint: 'The export file contains every server with credentials in plain text. Store it carefully.',
    exported: 'Downloaded the configuration of {n} servers.', copyButton: 'Copy to clipboard', copied: 'Copied.',
    importField: 'Or paste JSON', importFile: 'Choose JSON file', importFileReading: 'Reading file…',
    importFileLarge: 'The file exceeds 160 KB.', importFileFailed: 'Could not read the file. Select it again.',
    importFileHint: 'Accepts this plugin’s backups and common third-party MCP JSON. Imported third-party servers start disabled.', importMerge: 'Merge', importReplace: 'Replace', importRun: 'Start import',
    confirmImport: 'Replace deletes every existing server. Continue?', importReplaceHint: 'Replace removes every existing server before importing the file.',
    importAdded: '{n} added', importUpdated: '{n} updated', importReplaced: 'The directory was replaced.', importJson: 'Paste a valid JSON configuration.',
    clone: 'Clone', cloneSuffix: ' copy',
    templateOpen: 'Add from template', templates: 'Templates', templateHint: 'Pick a template to open a pre-filled editor; you still choose the ID and credentials.',
    tplExa: 'Hosted Exa search; put the key in the x-api-key header.', tplContext7: 'Hosted Context7 docs; put the key in the CONTEXT7_API_KEY header.',
    tplGithub: 'Hosted GitHub MCP; put a Bearer token in the Authorization header.', tplPlaywright: 'Local Playwright process; no credentials needed.',
    tplNotion: 'Hosted Notion; put a Bearer token in the Authorization header.', tplFetch: 'Local Fetch process; no credentials needed.',
    healthTitle: 'Health checks', healthOff: 'Health checks are off. When on, every server is checked on a fixed interval, and repeated faults can auto-disable it.',
    healthEnable: 'Turn on checks', healthInterval: 'Interval (minutes)', healthAutoDisable: 'Auto-disable after faults (0 is off)',
    healthLog: 'Recent transitions', healthFaults: '{n} faults', healthEmpty: 'No checks recorded yet.',
    'healthKind.fault': 'Fault', 'healthKind.recovered': 'Recovered', 'healthKind.auto-disabled': 'Auto-disabled',
    healthSaved: 'Health settings saved.', tagsField: 'Comma separated, up to 8', tagsSave: 'Save tags',
    tagsSaved: 'Tags saved.', tagsInvalid: 'Check the tags: up to 8, each up to 24 characters.',
    registryOpen: 'From registry', registryHint: 'Search the public MCP registry; pick one to open a prefilled editor. ID and credentials stay yours to enter.',
    registrySearchBtn: 'Search', registrySearching: 'Searching the registry…', registryEmpty: 'No matching servers.',
    registryUnreachable: 'Registry temporarily unreachable. Try again later.', registryFailed: 'Search failed. Try again later.',
    registryTimeout: 'Registry connection timed out. Try again later.', registryDns: 'Name resolution failed. Check the network and retry.',
    registryTls: 'Secure connection to the registry failed. Try again later.', registryHttp: 'Registry returned an unexpected status',
    registryInstall: 'Fill editor', registryFrom: 'From registry: {n}',
    bulkSelect: 'Bulk select', bulkExit: 'Exit bulk', bulkEnable: 'Enable selected', bulkDisable: 'Disable selected',
    bulkConnect: 'Reconnect selected', bulkDone: 'Processed {n} servers.', bulkPartial: 'Some servers failed; stopped.',
    bulkBusy: 'Working in bulk…', bulkColumn: 'Pick',
    'tab.resources': 'Resources', 'tab.prompts': 'Prompts', 'tab.logs': 'Logs',
    resourcesTitle: 'Resources', resourcesHint: 'Resources offered by the server; open one to preview. Requires a live connection.',
    resourcesEmpty: 'This server offers no resources.', resOpen: 'Preview', resClose: 'Collapse', resLoading: 'Reading resource…',
    resTruncated: 'Content truncated for display.', resCopy: 'Copy content', resCopied: 'Copied.',
    promptsTitle: 'Prompt library', promptsHint: 'Server-provided task templates; fill arguments, render, then copy. Requires a live connection.',
    promptsEmpty: 'This server offers no prompts.', promptArgs: 'Arguments', promptRender: 'Render prompt', promptRendering: 'Rendering…',
    promptResult: 'Rendered result', promptCopy: 'Copy all', promptCopied: 'Copied.', promptRequired: 'required',
    logsTitle: 'Log console', logsStdioHint: 'Recent standard error (stderr) from the local process, including failed launches.', logsHint: 'Server runtime logs (when the server supports logging), auto-refreshing.',
    logsEmpty: 'No log lines yet.', logsLevel: 'Level', logsPaused: 'Server offline; auto-refresh paused.',
    logsUnsupported: 'This server does not offer the logging capability, so no log lines can be collected.',
    logsAuto: 'Auto refresh', logsApplied: 'Log level updated.',
    statsTitle: 'Call trends', statsHint: 'Persisted call statistics over the last 14 days (side-car stats.json, survives restarts).',
    statsCalls: 'Calls', statsFailRate: 'Failure rate', statsSlow: 'Slowest calls', statsTop: 'Top tools',
    statsNoData: 'No persisted statistics yet.',
    faultUnsupported: 'This server does not provide this capability, or it is not connected.',
    faultReadFailed: 'Resource read failed. Try again later.', faultPromptFailed: 'Prompt render failed. Check the arguments.',
    needsLive: 'Requires a live server connection.',
  };

  const statuses = ['connected', 'connecting', 'reconnecting', 'disconnected', 'disabled', 'error'];
  const transports = ['streamable-http', 'sse', 'stdio'];
  const conflictCodes = new Set(['CONFLICT', 'REVISION_CONFLICT', 'PAIR_NOT_FOUND']);
  const rpcErrors = {
    FORBIDDEN: 'forbidden', UNAVAILABLE: 'unavailable', INTERNAL: 'failed',
    NOT_READY: 'runtimeOff', RUNTIME_NOT_READY: 'runtimeOff', AUTO_CONNECT_DISABLED: 'masterOff', SERVER_DISABLED: 'serverDisabled',
    NOT_FOUND: 'missing', SERVER_NOT_FOUND: 'missing', TOOL_NOT_FOUND: 'missing', TOOL_CHANGED: 'toolChanged',
    SERVER_EXISTS: 'duplicateId', SERVER_LIMIT: 'serverLimit', INVALID_INPUT: 'invalidInput', VALIDATION: 'invalidInput',
    TARGET_CHANGED_WITH_CREDENTIALS: 'targetChanged', VAULT_UNAVAILABLE: 'vaultUnavailable', CREDENTIAL_WRITE_FAILED: 'vaultWriteFailed',
    TOOL_REVIEW_REQUIRED: 'toolReviewNeeded', TOOL_REVIEW_FAILED: 'toolReviewFailed', UNSUPPORTED: 'faultUnsupported', READ_FAILED: 'faultReadFailed', RESOURCE_TEMPLATE_INVALID: 'resTemplateFailed', RESOURCE_WATCH_FAILED: 'resWatchFailed',
    RESOURCE_WATCH_LIMIT: 'resWatchLimit', PROMPT_FAILED: 'faultPromptFailed',
  };
  const localeOf = t => t('localeTag') === 'zh-CN' ? 'zh-CN' : 'en';
  const displayName = server => server.name || server.id;
  const statusOf = server => server.enabled === false ? 'disabled'
    : statuses.includes(server.status) ? server.status : 'disconnected';
  const transportLabel = (t, server) => transports.includes(server.transport) ? t('transport.' + server.transport) : server.transport;
  const errorCode = error => typeof error?.code === 'string' ? error.code.toUpperCase().replaceAll('-', '_') : '';
  const rpcErrorKey = (error, fallback = 'failed') => {
    const code = errorCode(error);
    return conflictCodes.has(code) ? 'conflict' : Object.hasOwn(rpcErrors, code) ? rpcErrors[code] : fallback;
  };
  const viewErrorText = (t, error) => {
    const key = 'fault.' + (typeof error === 'string' ? error : error?.code?.toLowerCase().replaceAll('_', '-'));
    if (Object.hasOwn(en, key)) return t(key);
    const message = typeof error === 'string' ? error : error?.message;
    return typeof message === 'string' && message.trim() ? message.slice(0, 320) : t('viewError');
  };
  const sections = ['connection', 'tools', 'activity', 'resources', 'prompts', 'logs', 'config'];
  const groups = ['all', 'online', 'fault', 'progress', 'offline', 'disabled'];
  const attentionRank = { fault: 0, progress: 1, offline: 2, online: 3, disabled: 4 };
  const sortKeys = ['attention', 'name', 'checked', 'tools'];
  const shortFaults = {
    'connection-failed': 'errConnectionShort', 'discovery-failed': 'errRefreshShort', 'credential-missing': 'errCredentialShort',
    'auth-rejected': 'errAuthShort', 'access-denied': 'errAccessShort', 'rate-limited': 'errQuotaShort', timeout: 'errTimeShort',
  };
  const shortFault = (t, error) => {
    const code = error?.code;
    return Object.hasOwn(shortFaults, code) ? t(shortFaults[code]) : viewErrorText(t, error);
  };
  const groupOf = server => {
    const status = statusOf(server);
    if (status === 'disabled') return 'disabled';
    if (status === 'connecting' || status === 'reconnecting') return 'progress';
    if (status === 'error' || server.error) return 'fault';
    return status === 'connected' ? 'online' : 'offline';
  };
  const stamped = tool => typeof tool?.stamp === 'string' && tool.stamp.length > 0;
  const online = (overview, server) => overview?.active === true && overview.autoConnect === true && server?.enabled === true && statusOf(server) === 'connected';
  const number = (t, value) => Number.isFinite(value) ? value.toLocaleString(localeOf(t)) : '—';
  const duration = (t, value) => Number.isFinite(value) ? number(t, value) + ' ' + t('ms') : '—';
  const agoText = (t, key, value) => t(key).replace('{n}', number(t, value));
  const relative = (t, at) => {
    const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
    if (seconds < 10) return t('relJustNow');
    if (seconds < 60) return agoText(t, 'relSec', seconds);
    if (seconds < 3600) return agoText(t, 'relMin', Math.max(1, Math.floor(seconds / 60)));
    if (seconds < 86400) return agoText(t, 'relHour', Math.floor(seconds / 3600));
    return agoText(t, 'relDay', Math.floor(seconds / 86400));
  };
  const updated = (t, at) => {
    const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
    if (seconds < 60) return t('updatedJustNow');
    if (seconds < 3600) return agoText(t, 'updatedMin', Math.max(1, Math.floor(seconds / 60)));
    if (seconds < 86400) return agoText(t, 'updatedHour', Math.floor(seconds / 3600));
    return agoText(t, 'updatedDay', Math.floor(seconds / 86400));
  };
  const VERSION = 'v' + manifest.version;
  // One stable categorical color index per tag name, so the same tag keeps the
  // same data color everywhere (table chips, dashboard cards).
  const tagTone = tag => { let sum = 7; for (const ch of tag) sum = (sum * 31 + ch.charCodeAt(0)) % 100003; return sum % 8 + 1; };
  const middlePath = (value, max = 44) => value.length <= max ? value
    : value.slice(0, Math.ceil((max - 1) / 2)) + '…' + value.slice(-Math.floor((max - 1) / 2));
  const statusTone = status => status === 'connected' ? 'online' : status === 'error' ? 'fault'
    : status === 'connecting' || status === 'reconnecting' ? 'progress' : status === 'disabled' ? 'disabled' : 'offline';
  const cloneId = (id, taken) => {
    for (let n = 1; ; n++) {
      const suffix = n === 1 ? '-copy' : '-copy-' + n;
      const candidate = id.slice(0, 32 - suffix.length) + suffix;
      if (!taken.includes(candidate)) return candidate;
    }
  };
  const playgroundInfo = schemaJson => {
    try {
      const parsed = JSON.parse(schemaJson);
      if (parsed?.type === 'object' && parsed.properties && typeof parsed.properties === 'object' && !Array.isArray(parsed.properties)) return parsed;
    } catch { /* Truncated or unreadable definitions fall back to raw JSON. */ }
    return null;
  };
  const downloadText = (filename, text) => {
    if (typeof document === 'undefined' || typeof URL?.createObjectURL !== 'function') return false;
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url; link.download = filename; link.rel = 'noopener';
      document.body.append(link); link.click(); link.remove();
      URL.revokeObjectURL(url);
      return true;
    } catch { return false; }
  };
  // Built-in connection presets; credentials stay out of the source and are
  // entered by the user after the editor opens.
  const TEMPLATES = [
    { key: 'exa', label: 'Exa', transport: 'streamable-http', url: 'https://mcp.exa.ai/mcp', hint: 'tplExa' },
    { key: 'context7', label: 'Context7', transport: 'streamable-http', url: 'https://mcp.context7.com/mcp', hint: 'tplContext7' },
    { key: 'github', label: 'GitHub MCP', transport: 'streamable-http', url: 'https://api.githubcopilot.com/mcp/', hint: 'tplGithub' },
    { key: 'playwright', label: 'Playwright', transport: 'stdio', command: 'npx @playwright/mcp@latest', hint: 'tplPlaywright' },
    { key: 'notion', label: 'Notion', transport: 'streamable-http', url: 'https://mcp.notion.com/mcp', hint: 'tplNotion' },
    { key: 'fetch', label: 'Fetch', transport: 'stdio', command: 'uvx mcp-server-fetch', hint: 'tplFetch' },
  ];
  const blankRead = () => ({ data: null, error: null, reading: false });
  const startModel = () => ({ overview: { ...blankRead(), reading: true }, view: blankRead(), schema: blankRead(),
    aggregate: blankRead(), health: blankRead(), stats: blankRead(), route: null, schemaName: null, pending: null });

  // A scope is local to this Page and its API. Each read has its own serial; a
  // route change invalidates both section and schema, and reloading invalidates all reads.
  function createRequests(api, publish) {
    let state = startModel(), disposed = false, lock = null, follow = null;
    let overviewSeq = 0, viewSeq = 0, schemaSeq = 0, aggregateSeq = 0, healthSeq = 0, statsSeq = 0;
    const update = patch => { state = { ...state, ...patch }; publish(state); };
    const stopFollowing = () => { if (follow) clearTimeout(follow.timer); follow = null; };
    const validOverview = data => Number.isSafeInteger(data?.revision) && data.revision >= 0 && Array.isArray(data.servers)
      && typeof data.active === 'boolean' && typeof data.autoConnect === 'boolean';
    const rowAt = (data, id) => data?.servers.find(row => row.id === id);
    const inProgress = row => row?.refreshing || ['connecting', 'reconnecting'].includes(row?.status);
    const checkChanged = (from, to) => from?.at !== to?.at || from?.durationMs !== to?.durationMs || from?.ok !== to?.ok;
    const clearSection = (reading = false) => {
      ++viewSeq; ++schemaSeq;
      return { view: { ...blankRead(), reading }, schema: blankRead(), schemaName: null };
    };
    const hasServer = () => state.route && state.overview.data?.servers.some(row => row.id === state.route.id);
    async function readView() {
      if (disposed || !hasServer() || state.overview.reading || state.overview.error) return;
      const { id, section } = state.route;
      const { revision } = state.overview.data;
      if (section === 'logs') {
        const wireSection = 'connection';
        update(clearSection(true));
        const ticket = viewSeq;
        try {
          const data = await api.call('getServer', { id, section: wireSection });
          if (disposed || ticket !== viewSeq) return;
          if (data?.server?.id !== id || data.section !== wireSection || !data.detail) {
            update({ view: { ...blankRead(), error: 'detailFailed' } });
          } else if (data.revision !== revision) {
            update({ view: { ...blankRead(), error: 'detailStale' } });
          } else update({ view: { ...blankRead(), data: { ...data, section } } });
        } catch (error) {
          if (!disposed && ticket === viewSeq) update({ view: { ...blankRead(), error: rpcErrorKey(error, 'detailFailed') } });
        }
        return;
      }
      const wireSection = section === 'resources' || section === 'prompts' ? 'connection' : section;
      update(clearSection(true));
      const ticket = viewSeq;
      try {
        const data = await api.call('getServer', { id, section: wireSection });
        if (disposed || ticket !== viewSeq) return;
        if (data?.server?.id !== id || data.section !== wireSection || !data.detail) {
          update({ view: { ...blankRead(), error: 'detailFailed' } });
        } else if (data.revision !== revision) {
          update({ view: { ...blankRead(), error: 'detailStale' } });
        } else update({ view: { ...blankRead(), data: { ...data, section } } });
      } catch (error) {
        if (!disposed && ticket === viewSeq) update({ view: { ...blankRead(), error: rpcErrorKey(error, 'detailFailed') } });
      }
    }
    async function readOverview(owner = null) {
      if (disposed || owner !== lock) return;
      stopFollowing();
      const ticket = ++overviewSeq;
      update({ overview: { ...state.overview, reading: true, error: null }, ...clearSection(!!state.route) });
      try {
        const data = await api.call('overview');
        if (disposed || ticket !== overviewSeq) return;
        if (!validOverview(data)) throw new Error('Invalid overview');
        if (state.overview.data && data.revision < state.overview.data.revision) {
          update({ overview: { ...state.overview, reading: false, error: 'detailStale' }, ...clearSection() });
          return;
        }
        update({ overview: { ...blankRead(), data } });
        void readAggregate();
        void readHealth();
        void readStats();
        if (hasServer()) void readView();
        else if (state.view.reading) update(clearSection());
      } catch (error) {
        if (!disposed && ticket === overviewSeq) {
          update({ overview: { ...state.overview, reading: false, error: rpcErrorKey(error, 'unavailable') }, ...clearSection() });
        }
      }
    }
    // One fleet-wide dashboard read per overview cycle. A failing or not-ready
    // aggregate only hides the dashboard; it never blocks the directory.
    async function readAggregate() {
      if (disposed) return;
      const ticket = ++aggregateSeq;
      update({ aggregate: { ...state.aggregate, reading: true, error: null } });
      try {
        const reply = await api.call('aggregate');
        if (disposed || ticket !== aggregateSeq) return;
        if (reply?.runtimeReady !== true || typeof reply.generatedAt !== 'number'
          || !Array.isArray(reply.servers) || !Array.isArray(reply.byTool) || !Array.isArray(reply.conflicts)) throw new Error('Invalid aggregate');
        update({ aggregate: { ...blankRead(), data: reply } });
      } catch {
        if (!disposed && ticket === aggregateSeq) update({ aggregate: { ...blankRead(), error: 'unavailable' } });
      }
    }
    async function readHealth() {
      if (disposed) return;
      const ticket = ++healthSeq;
      update({ health: { ...state.health, reading: true, error: null } });
      try {
        const reply = await api.call('healthStatus');
        if (disposed || ticket !== healthSeq) return;
        if (typeof reply?.enabled !== 'boolean' || !Array.isArray(reply.log) || !Array.isArray(reply.servers)
          || !Number.isSafeInteger(reply.intervalMinutes)) throw new Error('Invalid health status');
        update({ health: { ...blankRead(), data: reply } });
      } catch {
        if (!disposed && ticket === healthSeq) update({ health: { ...blankRead(), error: 'unavailable' } });
      }
    }
    // Fleet trend read; a failure hides the trend card without touching the rest.
    async function readStats() {
      if (disposed) return;
      const ticket = ++statsSeq;
      update({ stats: { ...state.stats, reading: true, error: null } });
      try {
        const reply = await api.call('statsOverview', { days: 14 });
        if (disposed || ticket !== statsSeq) return;
        if (!reply || !Array.isArray(reply.days) || !Array.isArray(reply.top) || !Array.isArray(reply.slow)
          || !reply.totals || typeof reply.failureRate !== 'number') throw new Error('Invalid stats');
        update({ stats: { ...blankRead(), data: reply } });
      } catch {
        if (!disposed && ticket === statsSeq) update({ stats: { ...blankRead(), error: 'unavailable' } });
      }
    }
    function move(id, section = 'connection') {
      if (disposed || (state.route?.id === id && state.route?.section === section) || (!id && !state.route)) return;
      if (state.route?.id !== id) stopFollowing();
      const route = id ? { id, section } : null;
      update({ route, ...clearSection(!!route && !state.overview.error) });
      if (route) void readView();
    }
    // An accepted connect/refresh is scheduled asynchronously by the host. Read a
    // handful of times, without replacing the current panel just to show loading.
    // Manual reads, another mutation, leaving the server, editing, and teardown
    // cancel both the timer and permission for any pending reply to publish.
    function followStatus(id, before) {
      if (disposed || lock !== null || state.route?.id !== id || state.overview.error) return;
      let current = rowAt(state.overview.data, id);
      const delays = [900, 1700, 3300, 6500, 12000];
      let observedPending = inProgress(current);
      const settled = row => !row?.enabled || (!inProgress(row) && (observedPending
        || before?.status !== row.status || checkChanged(before?.lastCheck, row.lastCheck)));
      const enabled = data => data?.active && data.autoConnect;
      if (!enabled(state.overview.data) || settled(current)) return;
      const key = { timer: null };
      follow = key;
      let attempt = 0;
      const live = () => follow === key && !disposed && lock === null && state.route?.id === id && !state.overview.reading;
      const schedule = () => {
        if (!live()) return;
        if (attempt >= delays.length) { stopFollowing(); return; }
        key.timer = setTimeout(async () => {
          if (!live()) return;
          try {
            const data = await api.call('overview');
            if (!live()) return;
            const previous = state.overview.data;
            if (validOverview(data) && data.revision >= previous.revision) {
              current = rowAt(data, id);
              const last = rowAt(previous, id);
              const changed = last?.status !== current?.status || last?.refreshing !== current?.refreshing
                || checkChanged(last?.lastCheck, current?.lastCheck) || last?.error?.code !== current?.error?.code
                || last?.error?.message !== current?.error?.message;
              const refreshPane = previous.revision !== data.revision || (changed && state.route.section !== 'config');
              update({ overview: { ...blankRead(), data } });
              if (refreshPane) {
                if (hasServer()) void readView();
                else update(clearSection());
              }
              observedPending ||= inProgress(current);
              if (!enabled(data) || settled(current)) { stopFollowing(); return; }
            }
          } catch { /* A read failure never replays the accepted operation. */ }
          schedule();
        }, delays[attempt++]);
      };
      schedule();
    }
    const ready = (overview, section) => !disposed && lock === null && !state.overview.reading && !state.overview.error
      && !!overview && state.overview.data === overview && (section === undefined || state.view.data === section);
    async function run(overview, section, method, input, settle) {
      if (!ready(overview, section)) return false;
      stopFollowing();
      const owner = lock = {};
      update({ pending: method });
      let outcome;
      try { outcome = { ok: true, data: await api.call(method, input) }; }
      catch (error) { outcome = { ok: false, error }; }
      if (disposed) return false;
      try { settle(outcome); }
      finally {
        await readOverview(owner);
        if (!disposed) {
          lock = null; update({ pending: null });
          if (outcome.ok && (method === 'connect' || method === 'refresh')) followStatus(input.id, section?.server ?? rowAt(overview, input.id));
        }
      }
      return outcome.ok;
    }
    async function toggleSchema(overview, section, tool) {
      if (!stamped(tool) || !ready(overview, section) || state.route?.section !== 'tools' || !section?.detail.rows.includes(tool)) return;
      const { name, stamp } = tool;
      const ticket = ++schemaSeq;
      if (state.schemaName === name) { update({ schemaName: null, schema: blankRead() }); return; }
      const { id } = state.route;
      update({ schemaName: name, schema: { ...blankRead(), reading: true } });
      try {
        const data = await api.call('getToolSchema', { id, name, stamp });
        if (disposed || ticket !== schemaSeq) return;
        if (data?.name !== name || typeof data.schemaJson !== 'string') throw new Error('Invalid schema preview');
        update({ schema: { ...blankRead(), data } });
      } catch (error) {
        if (!disposed && ticket === schemaSeq) update({ schema: { ...blankRead(), error: rpcErrorKey(error, 'schemaFailed') } });
      }
    }
    return { move, readOverview, readView, ready, run, toggleSchema, stopFollowing,
      dispose() { disposed = true; stopFollowing(); ++overviewSeq; ++viewSeq; ++schemaSeq; } };
  }

  function makeDraft(server, config, revision, serial) {
    const savedPairs = rows => (rows ?? []).map(({ name, hasValue }, index) => ({
      key: 'saved-' + index, name, saved: true, hasValue: hasValue === true, keep: true, value: '',
    }));
    return {
      mode: server ? 'edit' : 'create', baseRevision: revision, serial, conflicted: false, error: null,
      beforeApproval: server?.requireApproval !== false,
      draft: {
        id: server?.id ?? '', name: server?.name ?? '', transport: server?.transport ?? 'streamable-http',
        url: config?.url ?? '', command: config?.command ?? '', argsText: JSON.stringify(config?.args ?? []), cwd: config?.cwd ?? '',
        enabled: server?.enabled === true, requireApproval: server?.requireApproval !== false,
        timeoutMs: String(config?.timeoutMs ?? 60000), headers: savedPairs(config?.headers), env: savedPairs(config?.env),
      },
    };
  }

  const reserved = new Set(['constructor', 'prototype', '__proto__']);
  function saveInput(editor, servers) {
    const draft = editor.draft;
    const id = draft.id.trim();
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(id) || reserved.has(id)) return { error: 'invalidId' };
    if (editor.mode === 'create') {
      if (servers.some(server => server.id === id)) return { error: 'duplicateId' };
      if (servers.length >= 32) return { error: 'serverLimit' };
    }
    const { transport, enabled, requireApproval } = draft;
    if (!transports.includes(transport)) return { error: 'invalidTransport' };
    let url = '', command = '', args = [], cwd = '';
    if (transport === 'stdio') {
      command = draft.command.trim();
      if (!command || command.length > 300 || /[\r\n\0]/.test(command)) return { error: 'invalidCommand' };
      try { args = JSON.parse(draft.argsText.trim() || '[]'); } catch { return { error: 'invalidArgs' }; }
      if (!Array.isArray(args) || args.length > 64 || args.some(arg => typeof arg !== 'string' || arg.length > 2000 || arg.includes('\0'))) return { error: 'invalidArgs' };
      cwd = draft.cwd.trim();
      if (cwd && (!isPortableAbsoluteCwd(cwd) || cwd.includes('\0') || cwd.length > 1000)) return { error: 'invalidCwd' };
    } else {
      url = draft.url.trim();
      try {
        const parsed = new URL(url);
        if (url.length > 2000 || !/^https?:\/\//i.test(url) || /[\r\n\0]/.test(url)
          || parsed.username || parsed.password || parsed.hash) return { error: 'invalidUrl' };
        for (const key of parsed.searchParams.keys()) if (/key|token|secret|password|authorization/i.test(key)) return { error: 'urlCredential' };
      } catch { return { error: 'invalidUrl' }; }
    }
    const timeoutMs = Number(draft.timeoutMs);
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 180000) return { error: 'invalidTimeout' };
    if ([...draft.headers, ...draft.env].some(row => !(row.saved && row.keep)
      && (row.value.length > 2000 || row.value !== row.value.trim() || /[\r\n\0]/.test(row.value)))) return { error: 'invalidPairValue' };
    function serializePairs(kind) {
      const rows = draft[kind];
      const seen = new Set();
      if (rows.length > 16) return null;
      const pairs = [];
      for (const row of rows) {
        const name = row.name.trim();
        const key = name.toLowerCase();
        const valid = kind === 'headers'
          ? /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) && !/^(host|connection|content-length|transfer-encoding|cookie|set-cookie)$/i.test(name)
          : /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !/^(NODE_OPTIONS|NODE_PATH|LD_PRELOAD|LD_LIBRARY_PATH|DSH_.*)$/i.test(name);
        if (!valid || name.length > 128 || reserved.has(name) || seen.has(key)) return null;
        seen.add(key);
        pairs.push(row.saved && row.keep ? { name, keep: true } : { name, value: row.value });
      }
      return pairs;
    }
    const headers = serializePairs('headers');
    const env = serializePairs('env');
    if (!headers) return { error: 'invalidHeaders' };
    if (!env) return { error: 'invalidEnv' };
    return { input: { revision: editor.baseRevision, mode: editor.mode, server: {
      id, name: draft.name.trim() || id, transport, url, command, args, cwd, enabled, requireApproval, timeoutMs, headers, env,
    } } };
  }

  function Icon({ name }) {
    const paths = {
      panel: 'M4.2 4.5h15.6a1.7 1.7 0 0 1 1.7 1.7v11.6a1.7 1.7 0 0 1-1.7 1.7H4.2a1.7 1.7 0 0 1-1.7-1.7V6.2a1.7 1.7 0 0 1 1.7-1.7ZM9 4.5v15m3.5-10h5m-5 5h5m-11.7-5h.2m-.2 5h.2',
      reload: 'M20 5v5h-5M4 19v-5h5m-4.3-4A7.5 7.5 0 0 1 17 6l3 4M4 14l3 4a7.5 7.5 0 0 0 12.3-4',
      add: 'M12 5v14M5 12h14', back: 'm14 6-6 6 6 6M8 12h11',
    };
    return h('svg', { viewBox: '0 0 24 24', width: name === 'panel' ? 21 : 16, height: name === 'panel' ? 21 : 16,
      'aria-hidden': true, focusable: false, fill: 'none', stroke: 'currentColor', strokeWidth: 1.65,
      strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: paths[name] }));
  }
  function PanelIcon() { return h(Icon, { name: 'panel' }); }
  function Button({ children, kind, icon, className, ...props }) {
    return h('button', { type: 'button', ...props, className: 'mwb-button' + (className ? ' ' + className : ''), 'data-kind': kind },
      icon && h(Icon, { name: icon }), children);
  }
  function Notice({ children, tone, alert = false }) {
    return h('div', { className: 'mwb-notice', 'data-tone': tone, role: alert ? 'alert' : 'status' }, children);
  }
  function Field({ label, hint, wide, children }) {
    const id = useId();
    return h('div', { className: 'mwb-field' + (wide ? ' mwb-wide' : '') }, h('label', { htmlFor: id }, label),
      React.cloneElement(children, { id, 'aria-describedby': hint ? id + '-help' : undefined }),
      hint && h('span', { id: id + '-help', className: 'mwb-hint' }, hint));
  }
  function Badge({ tone, children }) {
    return h('span', { className: 'mwb-badge', 'data-tone': tone }, h('i', { className: 'mwb-dot', 'data-tone': tone, 'aria-hidden': true }), children);
  }
  function Skeleton({ rows = 5 }) {
    return h('div', { className: 'mwb-skeleton', 'aria-busy': true }, Array.from({ length: rows }, (_, index) =>
      h('div', { className: 'mwb-skeleton-row', key: index },
        h('span', { className: 'mwb-skeleton-bar', 'aria-hidden': true }),
        h('span', { className: 'mwb-skeleton-bar', 'aria-hidden': true }))));
  }
  function StatusBar({ t, data, aggregate, locked, refreshed }) {
    const configPath = aggregate?.data?.configPath;
    return h('div', { className: 'mwb-statusbar' },
      data && h('span', { className: 'mwb-status-item' },
        h('i', { className: 'mwb-dot', 'data-tone': data.active ? 'online' : undefined, 'aria-hidden': true }),
        t(data.active ? 'statusEngineOn' : 'statusEngineOff')),
      refreshed && h('span', { className: 'mwb-status-item' }, refreshed),
      h('span', { className: 'mwb-status-item' }, t(locked ? 'lockBusy' : 'lockFree')),
      typeof configPath === 'string' && configPath && h('code', { className: 'mwb-status-path', title: configPath }, middlePath(configPath)),
      h('span', { className: 'mwb-status-item mwb-num' }, VERSION));
  }
  function Status({ t, server }) {
    const tone = groupOf(server), status = statusOf(server);
    return h(Badge, { tone }, t('status.' + (tone === 'fault' && status === 'connected' ? 'degraded' : status)));
  }
  function Clock({ at, t, short = false, rel = false }) {
    const date = at == null ? null : new Date(at);
    if (!date || !Number.isFinite(date.getTime())) return h('span', { className: 'mwb-hint' }, t('never'));
    const lang = localeOf(t);
    const full = date.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });
    return h('time', { className: 'mwb-num', dateTime: date.toISOString(), title: full }, rel ? relative(t, at)
      : short ? date.toLocaleString(lang, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : full);
  }
  function Confirm({ t, type, subject, disabled, stale, changedTool, onAccept, onCancel }) {
    const id = useId(), cancel = useRef(null);
    useEffect(() => { cancel.current?.focus(); }, []);
    const copy = type === 'remove' ? ['confirmRemove', 'removeHint']
      : type === 'tool' ? ['confirmApproval', 'approvalHint']
      : type === 'review' ? ['confirmReview', 'reviewHint']
      : type === 'invoke' ? ['confirmInvoke', 'invokeHint']
      : type === 'export' ? ['confirmExport', 'exportHint']
      : type === 'import' ? ['confirmImport', 'importReplaceHint']
      : ['confirmServerApproval', 'serverApprovalHint'];
    return h('div', { className: 'mwb-confirm', role: 'group', 'aria-labelledby': id, onKeyDown: event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); }
    } }, h('strong', { id }, t(copy[0])), subject && h('p', null, subject),
    h('p', { className: 'mwb-hint' }, t(changedTool ? 'toolChanged' : stale ? 'conflict' : copy[1])),
    h('div', { className: 'mwb-actions' }, h(Button, { ref: cancel, onClick: onCancel }, t('cancel')),
      h(Button, { kind: type === 'remove' ? 'danger' : 'primary', disabled: disabled || stale, onClick: onAccept },
        t(type === 'remove' ? 'confirmDelete' : 'confirm'))));
  }
  function Switch({ label, checked, name, disabled, onChange }) {
    return h('button', { type: 'button', className: 'mwb-switch', role: 'switch', 'aria-label': label + ': ' + name,
      'aria-checked': checked, disabled, onClick: event => onChange(!checked, event) },
    h('span', { className: 'mwb-track', 'aria-hidden': true }), label);
  }
  function Distribution({ t, servers, group, setGroup }) {
    const counts = { all: servers.length, online: 0, fault: 0, progress: 0, offline: 0, disabled: 0 };
    for (const server of servers) counts[groupOf(server)]++;
    // A compact, evenly sized filter row. Width no longer encodes the counts;
    // the numbers do, and an empty group stays readable instead of collapsing.
    return h('div', { className: 'mwb-distribution', role: 'group', 'aria-label': t('distribution') }, groups.map(item =>
      h('button', { type: 'button', className: 'mwb-segment', key: item, 'aria-pressed': group === item, 'data-group': item,
        'data-zero': counts[item] === 0 || undefined,
        title: t('group.' + item) + ': ' + number(t, counts[item]),
        'aria-label': t('group.' + item) + ': ' + number(t, counts[item]),
        onClick: () => setGroup(item) }, item !== 'all' && h('i', { className: 'mwb-dot', 'data-tone': item, 'aria-hidden': true }),
      h('span', { className: 'mwb-seg-label' }, t('group.' + item)), h('span', { className: 'mwb-num' }, number(t, counts[item])))));
  }
  function Chip({ tag, active, onTag }) {
    return h('button', { type: 'button', className: 'mwb-chip', 'aria-pressed': active,
      style: { '--cat': 'var(--wb-cat-' + tagTone(tag) + ')' },
      onClick: event => { event.stopPropagation(); onTag(tag); } }, tag);
  }
  function Metrics({ t, data, aggregate }) {
    const tally = { online: 0, fault: 0, progress: 0, offline: 0, disabled: 0 };
    for (const server of data.servers) tally[groupOf(server)]++;
    const sum = (rows, pick) => rows.reduce((total, row) => total + (pick(row) ?? 0), 0);
    const fleet = aggregate.servers ?? [];
    const bricks = [
      ['servers', data.servers.length, 'metricServers', 'var(--wb-blue)'],
      ['online', tally.online, 'group.online', 'var(--wb-good)'],
      ['fault', tally.fault, 'group.fault', tally.fault ? 'var(--wb-bad-mark)' : 'var(--wb-idle)'],
      ['tools', sum(data.servers, server => server.counts?.enabledTools), 'enabledTools', 'var(--wb-cat-5)'],
      ['calls', sum(fleet, row => row.calls), 'calls', 'var(--wb-cat-6)'],
      ['failures', sum(fleet, row => row.failures), 'failures', sum(fleet, row => row.failures) ? 'var(--wb-bad-mark)' : 'var(--wb-idle)'],
    ];
    return h('div', { className: 'mwb-metrics' }, bricks.map(([key, value, label, tone]) =>
      h('div', { className: 'mwb-brick', key, 'data-metric': key, style: { '--cat': tone } },
        h('div', { className: 'mwb-brick-value' }, h('i', { className: 'mwb-dot', 'aria-hidden': true }),
          h('strong', { className: 'mwb-num' }, number(t, value))),
        h('span', { className: 'mwb-hint' }, t(label)))));
  }
  function Ranking({ t, aggregate }) {
    const reported = aggregate.byTool ?? [];
    const rows = reported.slice(0, 8);
    const max = rows.reduce((max, row) => Math.max(max, row.calls), 1);
    const more = reported.length - rows.length;
    return h('div', { className: 'mwb-card mwb-rank-card' },
      h('h3', { className: 'mwb-subhead' }, t('rankTitle')),
      rows.length ? h('ol', { className: 'mwb-rank', role: 'list' }, rows.map((row, index) =>
        h('li', { key: row.tool, style: { '--cat': 'var(--wb-cat-' + (index % 8 + 1) + ')' } },
          h('div', { className: 'mwb-rank-row' }, h('i', { className: 'mwb-dot', 'aria-hidden': true }),
            h('code', { className: 'mwb-tech mwb-tool-name' }, row.tool),
            h('span', { className: 'mwb-num' }, '× ' + number(t, row.calls)),
            h(Clock, { at: row.lastAt, t, rel: true })),
          h('i', { className: 'mwb-rank-bar', 'aria-hidden': true,
            style: { inlineSize: Math.max(2, Math.round(row.calls / max * 100)) + '%' } }))))
        : h('p', { className: 'mwb-hint' }, t('activityEmpty')),
      more > 0 && h('p', { className: 'mwb-hint' }, t('rankMore').replace('{n}', number(t, more))));
  }
  function Conflicts({ t, aggregate }) {
    const rows = aggregate.conflicts ?? [];
    if (!rows.length) return null;
    return h('div', { className: 'mwb-card mwb-conflicts' },
      h('h3', { className: 'mwb-subhead' }, t('conflictTitle')),
      h('p', { className: 'mwb-hint' }, t('conflictHint')),
      h('ul', { className: 'mwb-conflict-list', role: 'list' }, rows.map(row => h('li', { key: row.tool },
        h('code', { className: 'mwb-tech' }, row.tool), h('span', { className: 'mwb-hint' }, row.servers.join(', '))))));
  }
  function Playground({ t, pg, reading, info, onField, onRaw, onRun, onAccept, onCancel }) {
    return h('div', { className: 'mwb-playground' },
      h('p', { className: 'mwb-hint' }, t('playgroundHint')),
      reading ? h('p', { className: 'mwb-hint', role: 'status' }, t('schemaLoading'))
        : info ? h('div', { className: 'mwb-play-fields' }, Object.entries(info.properties).map(([key, spec]) => {
          const type = spec?.type;
          const wide = type === 'object' || type === 'array';
          return h(Field, { key, label: key, hint: type ? String(type) : null, wide },
            type === 'boolean' ? h('select', { value: String(pg.fields[key] ?? ''), onChange: event => onField(key, event.target.value) },
              ['', 'true', 'false'].map(option => h('option', { key: option || 'unset', value: option }, option === '' ? t('argUnset') : option)))
            : wide ? h('textarea', { className: 'mwb-tech', rows: 2, value: String(pg.fields[key] ?? ''),
              placeholder: t('argJsonHint'), spellCheck: false, onChange: event => onField(key, event.target.value) })
            : h('input', { type: type === 'number' ? 'number' : 'text', value: String(pg.fields[key] ?? ''), spellCheck: false,
              onChange: event => onField(key, event.target.value) }));
          }))
        : h('div', { className: 'mwb-play-fields' },
            h('p', { className: 'mwb-hint' }, t('playgroundRaw')),
            h(Field, { label: 'JSON', wide: true }, h('textarea', { className: 'mwb-tech', rows: 3, value: pg.raw,
              spellCheck: false, onChange: event => onRaw(event.target.value) }))),
      pg.phase === 'confirm' ? h(Confirm, { t, type: 'invoke', onAccept: onAccept, onCancel: onCancel })
        : h('div', { className: 'mwb-actions' },
            h(Button, { kind: 'primary', disabled: pg.phase === 'running', onClick: onRun }, t(pg.phase === 'running' ? 'invoking' : 'playgroundRun'))),
      pg.error && h(Notice, { tone: 'error', alert: true }, t(pg.error)),
      pg.phase === 'result' && pg.result && h('div', { className: 'mwb-play-result', role: 'status' },
        h('div', { className: 'mwb-play-meta' },
          h(Badge, { tone: pg.result.isError ? 'fault' : 'online' }, t(pg.result.isError ? 'notOk' : 'ok')),
          pg.result.code && h('code', { className: 'mwb-hint mwb-tech' }, pg.result.code),
          h('span', { className: 'mwb-num' }, duration(t, pg.result.durationMs))),
        pg.result.structured && h('span', { className: 'mwb-hint' }, t('structuredResult')),
        h('pre', null, pg.result.text),
        pg.result.truncated && h('p', { className: 'mwb-hint' }, t('resultTruncated'))));
  }
  function IoPanel({ t, io, busy, onText, onFile, onMode, onExport, onExportFull, onImport, onAcceptExport, onAcceptImport, onCancel, onCopy }) {
    return h('div', { className: 'mwb-io' },
      io.phase === 'confirm-export' ? h(Confirm, { t, type: 'export', onAccept: onAcceptExport, onCancel: onCancel })
      : io.phase === 'confirm-import' ? h(Confirm, { t, type: 'import', onAccept: onAcceptImport, onCancel: onCancel })
      : h(React.Fragment, null,
        h('div', { className: 'mwb-io-row' },
          h('div', { className: 'mwb-actions' },
            h(Button, { disabled: busy, onClick: onExport }, t('exportRedacted')),
            h(Button, { disabled: busy, onClick: onExportFull }, t('exportFull')))),
        io.error && h(Notice, { tone: 'error', alert: true }, t(io.error)),
        io.result && h('div', { className: 'mwb-io-result', role: 'status' },
          h('code', { className: 'mwb-tech' }, io.result.filename),
          h('span', { className: 'mwb-hint' }, t(io.result.redacted ? 'exportRedacted' : 'exportFull')),
          h(Button, { kind: 'quiet', onClick: onCopy }, t(io.copied ? 'copied' : 'copyButton'))),
        h(Field, { label: t('importFile'), hint: t('importFileHint'), wide: true }, h('input', { type: 'file',
          accept: '.json,application/json', disabled: busy, onChange: event => {
            const file = event.target.files?.[0];
            if (file) onFile(file);
            event.target.value = '';
          } })),
        (io.fileReading || io.filename) && h('p', { className: 'mwb-hint', role: 'status' },
          io.fileReading ? t('importFileReading') : io.filename),
        h(Field, { label: t('importField'), wide: true }, h('textarea', { className: 'mwb-tech', rows: 4, value: io.filename ? '' : io.text,
          maxLength: 160000, spellCheck: false, onChange: event => onText(event.target.value) })),
        h('div', { className: 'mwb-io-modes', role: 'radiogroup', 'aria-label': t('io') },
          h('label', { className: 'mwb-check-field' }, h('input', { type: 'radio', name: 'mwb-import-mode',
            checked: io.mode === 'merge', onChange: () => onMode('merge') }), t('importMerge')),
          h('label', { className: 'mwb-check-field' }, h('input', { type: 'radio', name: 'mwb-import-mode',
            checked: io.mode === 'replace', onChange: () => onMode('replace') }), t('importReplace'))),
        io.importResult && h('div', { className: 'mwb-io-result', role: 'status' },
          h('span', { className: 'mwb-num' }, t('importAdded').replace('{n}', number(t, io.importResult.added))),
          h('span', { className: 'mwb-num' }, t('importUpdated').replace('{n}', number(t, io.importResult.updated))),
          io.importResult.replaced && h('span', { className: 'mwb-hint' }, t('importReplaced'))),
        h('div', { className: 'mwb-actions' },
          h(Button, { kind: 'primary', disabled: busy || io.fileReading || !io.text.trim(), onClick: onImport }, t('importRun')))));
  }
  function HealthCard({ t, health, busy, onConfig }) {
    const data = health?.data;
    if (!data) return null;
    return h('div', { className: 'mwb-card mwb-health' },
      h('div', { className: 'mwb-health-head' },
        h('h3', { className: 'mwb-subhead' }, t('healthTitle')),
        h(Switch, { label: t('healthTitle'), name: '', checked: data.enabled, disabled: busy,
          onChange: enabled => onConfig({ enabled, intervalMinutes: data.intervalMinutes, autoDisableAfterFaults: data.autoDisableAfterFaults }) })),
      data.enabled ? h(React.Fragment, null,
        h('div', { className: 'mwb-health-settings' },
          h(Field, { label: t('healthInterval') }, h('input', { type: 'number', min: 1, max: 360, step: 1,
            value: String(data.intervalMinutes), disabled: busy, onChange: event => {
              const value = Number(event.target.value);
              if (Number.isSafeInteger(value) && value >= 1 && value <= 360) onConfig({ enabled: true, intervalMinutes: value, autoDisableAfterFaults: data.autoDisableAfterFaults });
            } })),
          h(Field, { label: t('healthAutoDisable') }, h('input', { type: 'number', min: 0, max: 10, step: 1,
            value: String(data.autoDisableAfterFaults), disabled: busy, onChange: event => {
              const value = Number(event.target.value);
              if (Number.isSafeInteger(value) && value >= 0 && value <= 10) onConfig({ enabled: true, intervalMinutes: data.intervalMinutes, autoDisableAfterFaults: value });
            } }))),
        h('p', { className: 'mwb-hint' }, t('healthLog')),
        data.log.length ? h('ol', { className: 'mwb-health-log', role: 'list' }, data.log.map((row, index) => h('li', { key: row.at + ':' + index },
          h('i', { className: 'mwb-dot', 'data-tone': row.kind === 'fault' ? 'fault' : row.kind === 'recovered' ? 'online' : row.kind === 'auto-disabled' ? 'progress' : undefined, 'aria-hidden': true }),
          h('span', null, ['fault', 'recovered', 'auto-disabled'].includes(row.kind) ? t('healthKind.' + row.kind) : row.kind),
          h(Clock, { at: row.at, t, rel: true }),
          h('code', { className: 'mwb-hint mwb-tech' }, row.serverId),
          row.code && h('span', { className: 'mwb-hint mwb-tech' }, row.code))))
          : h('p', { className: 'mwb-hint' }, t('healthEmpty')),
        data.servers.length ? h('ul', { className: 'mwb-health-servers', role: 'list' }, data.servers.map(row => h('li', { key: row.id },
          h('code', { className: 'mwb-tech' }, row.id),
          h('span', { className: 'mwb-hint mwb-num' }, t('healthFaults').replace('{n}', number(t, row.faults)))))) : null,
      ) : h('div', { className: 'mwb-health-off' },
        h('p', { className: 'mwb-muted' }, t('healthOff')),
        h(Button, { kind: 'primary', disabled: busy, onClick: () => onConfig({ enabled: true, intervalMinutes: data.intervalMinutes, autoDisableAfterFaults: data.autoDisableAfterFaults }) }, t('healthEnable'))));
  }
  function TagEditor({ t, server, locked, busy, onSave }) {
    const initial = (server.tags ?? []).join(', ');
    const [text, setText] = useState(initial);
    const [error, setError] = useState(null);
    const tags = text.split(',').map(item => item.trim()).filter(Boolean);
    const save = () => {
      if (tags.length > 8 || tags.some(tag => tag.length > 24)) { setError('tagsInvalid'); return; }
      setError(null);
      onSave(tags);
    };
    return h('div', { className: 'mwb-tag-editor' },
      h(Field, { label: t('tags'), hint: t('tagsField') }, h('input', { value: text, maxLength: 220, spellCheck: false,
        disabled: locked || busy, onChange: event => { setText(event.target.value); setError(null); } })),
      error && h(Notice, { tone: 'error', alert: true }, t(error)),
      h('div', { className: 'mwb-actions' }, h(Button, { kind: 'quiet', disabled: locked || busy || text === initial, onClick: save }, t('tagsSave'))));
  }
  // The overview is the no-selection canvas: one flat KPI strip, then a bento
  // with the trend given the wide slot. The server list on the left already
  // shows every server, so the canvas never repeats it as a card wall.
  function Dashboard({ t, data, aggregate, health, healthBusy, onHealth, stats }) {
    return h('section', { className: 'mwb-dashboard', 'aria-label': t('dashTitle') },
      h(Metrics, { t, data, aggregate }),
      h('div', { className: 'mwb-bento' },
        h(StatsCard, { t, stats }),
        h(Ranking, { t, aggregate }),
        h(HealthCard, { t, health, busy: healthBusy, onConfig: onHealth }),
        h(Conflicts, { t, aggregate })));
  }
  const BEATS = 12;
  // Heartbeat: the newest persisted tool-call outcomes of one server, oldest
  // first, right-aligned inside a fixed twelve-slot strip so every row in the
  // list shares the same rhythm. Slots are outcome-only; nothing else is shown.
  function Heartbeat({ t, recent }) {
    const rows = Array.isArray(recent) ? recent.slice(-BEATS) : [];
    const ok = rows.filter(row => row.ok === true).length;
    const label = rows.length
      ? t('heartbeatLabel').replace('{n}', number(t, rows.length)).replace('{ok}', number(t, ok)).replace('{fail}', number(t, rows.length - ok))
      : t('heartbeatNone');
    const lead = BEATS - rows.length;
    return h('span', { className: 'mwb-heartbeat', role: 'img', 'aria-label': label, title: label },
      Array.from({ length: BEATS }, (_, index) => {
        const row = index >= lead ? rows[index - lead] : null;
        return h('i', { key: index, className: 'mwb-beat', 'data-tone': !row ? 'none' : row.ok === true ? 'ok' : 'fault', 'aria-hidden': true });
      }));
  }
  // Secondary flows (registry, templates, import/export) open in a right-hand
  // drawer so the canvas keeps its place instead of being pushed down.
  function Drawer({ t, title, onClose, children }) {
    const titleId = useId(), panel = useRef(null);
    useEffect(() => {
      if (typeof document === 'undefined') return undefined;
      const previous = document.activeElement;
      const node = panel.current;
      (node?.querySelector?.('input,select,textarea') ?? node)?.focus?.();
      return () => { if (previous && previous.isConnected) previous.focus?.(); };
    }, []);
    return h('div', { className: 'mwb-overlay', onMouseDown: event => { if (event.target === event.currentTarget) onClose(); } },
      h('section', { className: 'mwb-drawer', role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId, ref: panel, tabIndex: -1,
        onKeyDown: event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); } } },
        h('div', { className: 'mwb-drawer-head' },
          h('h2', { id: titleId, className: 'mwb-heading' }, title),
          h(Button, { kind: 'quiet', onClick: onClose }, t('drawerClose'))),
        h('div', { className: 'mwb-drawer-body' }, children)));
  }
  function Directory({ t, data, selected, headingRef, panelId, query, setQuery, sort, setSort, group, tags, onTag, reset, locked, editing, onSelect, onAdd, onClone, beats, bulk, onBulkMode, onBulkToggle, onBulkRun }) {
    const id = useId();
    const lang = localeOf(t), folded = query.trim().toLocaleLowerCase(lang);
    const compareName = (a, b) => displayName(a).localeCompare(displayName(b), lang, { numeric: true, sensitivity: 'base' }) || a.id.localeCompare(b.id);
    // Tag chips use OR semantics within themselves and combine freely with the
    // group and search filters.
    const servers = data.servers.filter(server => (group === 'all' || group === groupOf(server))
      && (tags.length === 0 || (server.tags ?? []).some(tag => tags.includes(tag)))
      && (!folded || [displayName(server), server.id, server.transport, transportLabel(t, server)].some(value => value.toLocaleLowerCase(lang).includes(folded))));
    const score = (server, key) => key === 'attention' ? attentionRank[groupOf(server)] : key === 'checked' ? -(server.lastCheck?.at ?? -1) : -(server.counts?.enabledTools ?? -1);
    servers.sort((a, b) => (sort === 'name' ? 0 : score(a, sort) - score(b, sort)) || compareName(a, b));
    // The list is the navigation: one row per server, a status pill, the call
    // heartbeat and the tool ratio on a single line, the fault reason below.
    return h('section', { className: 'mwb-directory', 'aria-labelledby': id },
      h('div', { className: 'mwb-section-head' }, h('h2', { className: 'mwb-subhead', id, ref: headingRef, tabIndex: -1 }, t('directory')),
        h('span', { className: 'mwb-hint mwb-num', role: 'status' }, t('results') + ': ' + number(t, servers.length) + ' / ' + number(t, data.servers.length))),
      h('div', { className: 'mwb-list-tools' },
        h(Field, { label: t('search') }, h('input', { type: 'search', value: query, maxLength: 160, placeholder: t('searchHint'), onChange: event => setQuery(event.target.value) })),
        h(Field, { label: t('sort') }, h('select', { value: sort, onChange: event => setSort(event.target.value) },
          sortKeys.map(item => h('option', { key: item, value: item }, t('sort.' + item))))),
        h(Button, { kind: 'quiet', disabled: locked, 'aria-pressed': bulk.mode, onClick: onBulkMode }, t(bulk.mode ? 'bulkExit' : 'bulkSelect'))),
      bulk.mode && h('div', { className: 'mwb-bulk-bar' },
        h('span', { className: 'mwb-hint mwb-num', role: 'status' }, number(t, bulk.ids.length) + ' / ' + number(t, data.servers.length)),
        h(Button, { kind: 'primary', disabled: !bulk.ids.length || bulk.busy != null || locked, onClick: () => onBulkRun('bulkEnable') }, t('bulkEnable')),
        h(Button, { disabled: !bulk.ids.length || bulk.busy != null || locked, onClick: () => onBulkRun('bulkDisable') }, t('bulkDisable')),
        h(Button, { disabled: !bulk.ids.length || bulk.busy != null || locked, onClick: () => onBulkRun('bulkConnect') }, t('bulkConnect')),
        bulk.busy && h('span', { className: 'mwb-hint' }, t('bulkBusy'))),
      editing && h('p', { className: 'mwb-hint' }, t('draftOpen')),
      !editing && selected && !servers.includes(selected) && h('p', { className: 'mwb-hint' }, t('outOfFilter')),
      servers.length > 0 ? h('ul', { className: 'mwb-server-list', role: 'list', 'aria-labelledby': id }, servers.map(server => {
        const hint = server.error ? shortFault(t, server.error) : null;
        const check = server.lastCheck;
        const current = selected === server;
        const row = { key: server.id, className: 'mwb-server', role: 'listitem', 'data-selected': current, 'data-locked': locked };
        if (!locked) row.onClick = event => onSelect(server.id, event.currentTarget.querySelector?.('button'));
        return h('li', row,
          bulk.mode && h('input', { type: 'checkbox', checked: bulk.ids.includes(server.id),
            disabled: bulk.busy != null || locked, 'aria-label': t('bulkColumn') + ': ' + displayName(server),
            onClick: event => event.stopPropagation(),
            onChange: () => onBulkToggle(server.id) }),
          h('div', { className: 'mwb-server-body' },
            h('div', { className: 'mwb-server-head' },
              h('button', { type: 'button', className: 'mwb-row-open', 'aria-controls': current ? panelId : undefined,
                'aria-current': current ? 'true' : undefined, disabled: locked, onClick: event => {
                  event.stopPropagation(); onSelect(server.id, event.currentTarget);
                } }, displayName(server)),
              h('span', { className: 'mwb-transport mwb-hint mwb-tech' }, transportLabel(t, server)),
              h('span', { className: 'mwb-server-spacer' }),
              h(Heartbeat, { t, recent: beats.get(server.id) }),
              h(Status, { t, server })),
            h('div', { className: 'mwb-server-meta' },
              h('span', { className: 'mwb-num', title: t('toolsRatio') }, number(t, server.counts?.enabledTools) + ' / ' + number(t, server.counts?.tools)),
              server.refreshing && h('span', { className: 'mwb-hint' }, t('refreshingTable')),
              h(Clock, { at: check?.at, t, short: true }),
              hint && h('span', { className: 'mwb-last-error', title: hint }, hint)),
            (server.tags ?? []).length > 0 && h('div', { className: 'mwb-chips' },
              server.tags.map(tag => h(Chip, { key: tag, tag, active: tags.includes(tag), onTag }))),
            h('div', { className: 'mwb-server-actions' },
              h(Button, { kind: 'quiet', className: 'mwb-row-clone', disabled: locked,
                'aria-label': t('clone') + ': ' + displayName(server), onClick: event => {
                  event.stopPropagation(); onClone(server);
                } }, t('clone')))))}
      )) : h('div', { className: 'mwb-empty' },
        h('strong', null, t(data.servers.length ? 'noMatches' : 'empty')),
        !data.servers.length && h('p', { className: 'mwb-muted' }, t('emptyHint')),
        h(Button, { disabled: !data.servers.length && !onAdd, onClick: data.servers.length ? reset : onAdd }, t(data.servers.length ? 'reset' : 'add'))));
  }

  function Tabs({ t, current, base, disabled, onSection }) {
    const keys = useRef([]);
    return h('div', { className: 'mwb-tabs', role: 'tablist', 'aria-label': t('detailTabs') }, sections.map((item, index) =>
      h('button', { key: item, type: 'button', role: 'tab', className: 'mwb-tab', id: base + '-' + item,
        'aria-selected': current === item, 'aria-controls': base + '-panel', tabIndex: current === item ? 0 : -1,
        'aria-disabled': disabled || undefined, ref: node => { keys.current[index] = node; },
        onClick: () => { if (!disabled) onSection(item); }, onKeyDown: event => {
          if (disabled) return;
          const rtl = event.currentTarget.closest?.('[dir]')?.dir === 'rtl';
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? sections.length - 1 : event.key === 'ArrowLeft'
            ? (index + sections.length + (rtl ? 1 : -1)) % sections.length : event.key === 'ArrowRight'
              ? (index + sections.length + (rtl ? -1 : 1)) % sections.length : null;
          if (next === null) return;
          event.preventDefault(); keys.current[next]?.focus(); onSection(sections[next]);
        },
      }, t('tab.' + item))));
  }
  function Readout({ rows, className = 'mwb-data' }) {
    return h('dl', { className }, rows.map(([key, label, value]) => h('div', { key }, h('dt', null, label), h('dd', null, value))));
  }
  function Connection({ t, data, server, detail, locked, onConnect, onRefresh, onEnable }) {
    const status = statusOf(server), live = online(data, server);
    const canRequest = !locked && data.active && data.autoConnect && server.enabled && !server.refreshing && groupOf(server) !== 'progress';
    const check = server.lastCheck;
    const info = [detail.serverInfo?.name, detail.serverInfo?.version].filter(Boolean).join(' ');
    const fields = [
      ['target', t('target'), h('code', { className: 'mwb-tech' }, detail.target || '—')],
      ...(info ? [['reported', t('reportedName'), info]] : []),
      ['lastCheck', t('lastCheck'), h('div', { className: 'mwb-lineup' }, h(Clock, { at: check?.at, t }),
        check && h(Badge, { tone: check.ok ? 'online' : 'fault' }, t(check.ok ? 'checkOk' : 'checkFailed')),
        check && h('span', { className: 'mwb-num' }, duration(t, check.durationMs)))],
      ...(detail.retries || detail.nextRetryAt != null ? [['retryCount', t('retryCount'), number(t, detail.retries)]] : []),
      ...(detail.nextRetryAt != null ? [['nextRetry', t('nextRetry'), h(Clock, { at: detail.nextRetryAt, t })]] : []),
    ];
    return h(React.Fragment, null,
      h('h3', { className: 'mwb-subhead' }, t('connectionReadout')),
      (server.error || status === 'error') && h(Notice, { tone: 'error' }, viewErrorText(t, server.error)),
      server.refreshing && h(Notice, null, t('refreshing')),
      !server.enabled && h('p', { className: 'mwb-hint' }, t('serverDisabled')),
      h(Readout, { rows: fields }),
      h(Readout, { className: 'mwb-meta-line mwb-num', rows: [['resources', t('resources'), number(t, detail.resources)], ['prompts', t('prompts'), number(t, detail.prompts)]] }),
      h('div', { className: 'mwb-actions' },
        h(Button, { kind: live ? undefined : 'primary', disabled: !canRequest, onClick: onConnect }, t(live ? 'tryConnect' : 'connect')),
        h(Button, { disabled: !canRequest || !live, onClick: onRefresh }, t('refresh')),
        h(Button, { kind: 'quiet', disabled: locked, onClick: () => onEnable(!server.enabled) }, t(server.enabled ? 'disableServer' : 'enableServer'))));
  }
  function Schema({ t, read, id }) {
    return h('div', { className: 'mwb-schema', id, 'aria-busy': read.reading },
      read.reading ? h('p', { role: 'status', className: 'mwb-hint' }, t('schemaLoading'))
        : read.error ? h(Notice, { tone: 'error', alert: true }, t(read.error))
          : read.data && h(React.Fragment, null, read.data.truncated && h('p', { className: 'mwb-hint' }, t('schemaTruncated')),
            h('pre', null, read.data.schemaJson),
             read.data.outputSchemaJson && h(React.Fragment, null,
               h('h4', { className: 'mwb-hint' }, t('outputDefinition')),
               read.data.outputTruncated && h('p', { className: 'mwb-hint' }, t('schemaTruncated')),
               h('pre', null, read.data.outputSchemaJson))));
  }
  function ToolRow({ t, row, schemaName, schema, locked, live, onSchema, onPolicy, onReview, confirmation, playground, playgroundReading,
    playgroundInfo, onPlayground, onPlayField, onPlayRaw, onPlayRun, onPlayAccept, onPlayCancel }) {
    const id = useId(), opened = schemaName === row.name, available = live && stamped(row);
    const readOnly = !available || !row.writable;
    return h('li', null,
      h('div', { className: 'mwb-tool-main' }, h('strong', { className: 'mwb-tool-name mwb-tech' }, row.name),
        h('div', { className: 'mwb-actions' },
          h(Button, { kind: 'quiet', disabled: !available || locked, 'aria-expanded': opened, 'aria-controls': opened ? id : undefined,
            'aria-label': t(opened ? 'schemaClose' : 'schemaOpen') + ': ' + row.name, onClick: () => onSchema(row.name) }, t(opened ? 'schemaClose' : 'schemaOpen')),
          h(Button, { kind: 'quiet', disabled: !available || !row.enabled || row.pending || locked, 'aria-pressed': !!playground,
            'aria-label': t('playground') + ': ' + row.name, onClick: () => onPlayground(row) }, t('playground')))),
      row.description && h('p', { className: 'mwb-hint mwb-tool-notes' }, row.description),
      row.hint && h(Badge, { tone: row.hint === 'destructive' ? 'fault' : 'quiet' },
        t(row.hint === 'destructive' ? 'toolDestructiveHint' : 'toolReadOnlyHint')),
      row.pending && h(Notice, { tone: 'warn' }, h('strong', null, t('toolPending') + ' · '), t('toolReviewNeeded')),
      h('div', { className: 'mwb-tool-controls' },
        h(Switch, { label: t('toolEnabled'), name: row.name, checked: row.enabled, disabled: locked || readOnly,
          onChange: (enabled, event) => onPolicy(row.name, { enabled }, event) }),
        h(Switch, { label: t('toolApproval'), name: row.name, checked: row.requireApproval, disabled: locked || readOnly || row.hint === 'destructive',
          onChange: (requireApproval, event) => onPolicy(row.name, { requireApproval }, event) }),
        readOnly && !row.pending && h('span', { className: 'mwb-hint' }, t('catalogReadOnly'))),
      opened && h(Schema, { t, read: schema, id }),
      row.pending && opened && schema.data?.name === row.name && !schema.data.truncated && !schema.data.outputTruncated
        && h(Button, { kind: 'primary', disabled: !available || locked, onClick: event => onReview(row, event) }, t('toolReview')),
      confirmation,
      playground && h(Playground, { t, pg: playground, reading: playgroundReading, info: playgroundInfo,
        onField: onPlayField, onRaw: onPlayRaw, onRun: onPlayRun, onAccept: onPlayAccept, onCancel: onPlayCancel }));
  }
  function Tools({ t, detail, query, setQuery, locked, sectionLive, refreshing, schemaName, schema, onSchema, onPolicy, onReview, confirmation, renderConfirm, onRefresh,
    playground, onPlayground, onPlayField, onPlayRaw, onPlayRun, onPlayAccept, onPlayCancel }) {
    const lang = localeOf(t), needle = query.trim().toLocaleLowerCase(lang);
    const rows = detail.rows ?? [];
    const visible = rows.filter(row => !needle || [row.name, row.description].some(value => (value ?? '').toLocaleLowerCase(lang).includes(needle)));
    const confirming = ['tool', 'review'].includes(confirmation?.kind) ? confirmation.name : null;
    return h(React.Fragment, null,
      h('div', { className: 'mwb-section-head' }, h('h3', { className: 'mwb-subhead' }, t('toolTitle')),
        h(Button, { kind: 'quiet', disabled: locked || !sectionLive || refreshing, onClick: onRefresh }, t('refresh'))),
      rows.length > 0 && h('p', { className: 'mwb-hint' }, t(sectionLive ? 'toolHint' : 'toolOffline')),
      rows.length > 0 && h('div', { className: 'mwb-compare-tools' },
        h(Field, { label: t('findTool') }, h('input', { type: 'search', value: query, maxLength: 160, placeholder: t('findToolHint'),
          onChange: event => setQuery(event.target.value) })),
        h('span', { className: 'mwb-hint mwb-num', role: 'status' }, t('toolCount') + ': ' + number(t, visible.length) + ' / ' + number(t, detail.total))),
      !visible.length && h('p', { className: 'mwb-muted' }, t(rows.length ? 'toolNoMatches' : sectionLive ? 'toolEmpty' : 'toolOffline')),
      visible.length > 0 && h('ul', { className: 'mwb-tool-list', role: 'list' }, visible.map(row => h(ToolRow, {
        key: row.name, t, row, schemaName, schema, onSchema, onPolicy, onReview, live: sectionLive,
        locked: locked || refreshing, confirmation: row.name === confirming ? renderConfirm() : null,
        playground: playground?.name === row.name ? playground : null,
        playgroundReading: playground?.name === row.name && schemaName === row.name && schema.reading,
        playgroundInfo: playground?.name === row.name && schemaName === row.name && schema.data ? playgroundInfo(schema.data.schemaJson) : null,
        onPlayground, onPlayField, onPlayRaw, onPlayRun, onPlayAccept, onPlayCancel,
      }))), confirming && !visible.some(row => row.name === confirming) && renderConfirm());
  }
  function Activity({ t, active, detail }) {
    const counts = detail.stats ?? {};
    const recent = (detail.history ?? []).slice(0, 20);
    return h(React.Fragment, null, h('h3', { className: 'mwb-subhead' }, t('activityTitle')),
      h('p', { className: 'mwb-hint' }, t('activityHint')),
      active && h(Readout, { className: 'mwb-meta-line mwb-num', rows: [['calls', t('calls'), number(t, counts.calls)],
        ['failures', t('failures'), number(t, counts.failures)], ['active', t('inFlight'), number(t, counts.active)]] }),
      recent.length ? h('ol', { className: 'mwb-history', role: 'list' }, recent.map((row, index) => h('li', { key: row.at + ':' + index, 'data-tone': row.ok ? 'online' : 'fault' },
        h('div', { className: 'mwb-history-head' }, h(Clock, { at: row.at, t, rel: true }),
          h('strong', { className: 'mwb-tech mwb-tool-name' }, row.tool),
          h(Badge, { tone: row.ok ? 'online' : 'fault' }, t(row.ok ? 'ok' : 'notOk')),
          h('span', { className: 'mwb-hint mwb-num' }, duration(t, row.durationMs))),
        !row.ok && (row.message || row.code) && h('p', { className: 'mwb-hint' }, viewErrorText(t, row)))))
        : h('p', { className: 'mwb-muted' }, t(active ? 'activityEmpty' : 'activityNoRuntime')));
  }
  function PairSummary({ t, rows }) {
    return rows?.length ? h('ul', { className: 'mwb-cred-summary', role: 'list' }, rows.map(row => h('li', { key: row.name },
      h('code', null, row.name), h('span', { className: 'mwb-hint' }, t(row.hasValue ? 'configPairsSet' : 'configPairsEmpty')))))
      : h('span', { className: 'mwb-hint' }, t('pairEmpty'));
  }
  function Config({ t, server, detail, locked, busy, onEdit, onTags, onRemove, confirmation }) {
    const launch = server.transport === 'stdio';
    const rows = [
      ['endpoint', t(launch ? 'command' : 'configEndpoint'), h('code', null, (launch ? detail.command : detail.url) || '—')],
      ...(launch ? [['args', t('args'), h('pre', null, JSON.stringify(detail.args ?? [], null, 2))],
        ['cwd', t('cwd'), h('code', null, detail.cwd || '—')]] : []),
      ['timeout', t('timeout'), h('span', { className: 'mwb-num' }, duration(t, detail.timeoutMs))],
      ['enable', t('configEnabled'), t(server.enabled ? 'on' : 'off')], ['approval', t('configApproval'), t(server.requireApproval ? 'on' : 'off')],
      ['headers', t('headers'), h(PairSummary, { t, rows: detail.headers })], ['env', t('env'), h(PairSummary, { t, rows: detail.env })],
    ];
    return h(React.Fragment, null, h('div', { className: 'mwb-section-head' }, h('h3', { className: 'mwb-subhead' }, t('configTitle')),
      h(Button, { kind: 'primary', disabled: locked, onClick: onEdit }, t('edit'))),
    h(Readout, { rows, className: 'mwb-data mwb-config-data' }),
    h(TagEditor, { t, server, locked, busy, onSave: onTags }),
    h('div', { className: 'mwb-danger-zone' }, h(Button, { kind: 'danger', disabled: locked, onClick: onRemove }, t('remove')), confirmation));
  }

  function Pairs({ t, kind, rows, onRows, disabled }) {
    const id = useId(), serial = useRef(0);
    const patch = (key, next) => onRows(old => old.map(row => row.key === key ? { ...row, ...next } : row));
    const add = () => {
      const entry = { key: 'new-' + ++serial.current, name: '', value: '', keep: false, saved: false };
      onRows(old => old.length < 16 ? [...old, entry] : old);
    };
    return h('fieldset', { disabled, 'aria-describedby': id }, h('legend', null, t(kind)),
      h('p', { id, className: 'mwb-hint' }, t(kind + 'Hint')),
      rows.length > 0 && h('ul', { className: 'mwb-pairs', role: 'list' }, rows.map(row => h('li', { className: 'mwb-pair-row', key: row.key },
        h(Field, { label: t('pairName') }, h('input', { value: row.name, readOnly: row.saved, required: true, maxLength: 128,
          autoComplete: 'off', spellCheck: false, onChange: row.saved ? undefined : event => patch(row.key, { name: event.target.value }) })),
        row.saved && row.keep ? h('p', { className: 'mwb-pair-state' }, t('pairValue'),
          h('span', { className: 'mwb-hint' }, t(row.hasValue ? 'pairStored' : 'pairStoredEmpty')))
          : h(Field, { label: t('pairValue'), hint: row.saved ? t('pairClear') : null }, h('input', { type: 'password', value: row.value,
            maxLength: 2000, autoComplete: 'new-password', spellCheck: false, onChange: event => patch(row.key, { value: event.target.value }) })),
        h('div', { className: 'mwb-actions mwb-wide' }, row.saved && h(Button, { kind: 'quiet',
          'aria-label': t(row.keep ? 'pairChange' : 'pairKeep') + ': ' + row.name,
          onClick: () => patch(row.key, { keep: !row.keep, value: '' }) }, t(row.keep ? 'pairChange' : 'pairKeep')),
        h(Button, { kind: 'quiet', 'aria-label': row.name ? t('removePair') + ': ' + row.name : t('removePair'),
          onClick: () => onRows(old => old.filter(item => item.key !== row.key)) }, t('removePair'))),
      ))),
      !rows.length && h('p', { className: 'mwb-hint' }, t('pairEmpty')),
      h(Button, { kind: 'quiet', onClick: add, disabled: rows.length >= 16, 'aria-label': t('addPair') + ': ' + t(kind) }, t('addPair')));
  }
  function Editor({ t, id, editor, patch, locked, saving, testing, canSave, stale, gone, canReopen, confirmation, onSave, onTest, onExit, onReopen }) {
    const { draft, mode } = editor;
    const heading = useRef(null);
    useEffect(() => { heading.current?.focus(); }, []);
    const text = (key, extra = {}) => h('input', { value: draft[key], onChange: event => patch({ [key]: event.target.value }), ...extra });
    const byKind = kind => change => patch(old => ({ [kind]: change(old[kind]) }));
    const local = draft.transport === 'stdio';
    const title = mode === 'create' ? 'createTitle' : 'editTitle';
    return h('section', { className: 'mwb-detail', id, 'aria-labelledby': id + '-title' },
      h('div', { className: 'mwb-pane-head' }, h('h2', { id: id + '-title', className: 'mwb-heading', tabIndex: -1, ref: heading }, t(title)),
        h(Button, { kind: 'quiet', icon: 'back', disabled: locked, onClick: onExit }, t('exit'))),
      h('div', { className: 'mwb-pane-body' }, h('p', { className: 'mwb-hint' }, t('formIntro')),
        editor.registryName && h(Notice, null, t('registryFrom').replace('{n}', editor.registryName)),
        h('form', { className: 'mwb-form', autoComplete: 'off', onSubmit: onSave },
          stale && h(Notice, { alert: true, tone: 'error' }, h('p', null, t(gone ? 'goneDraft' : 'staleDraft')),
            !gone && h(Button, { kind: 'quiet', disabled: !canReopen, onClick: onReopen }, t('reopen'))),
          editor.error && !stale && h(Notice, { alert: true, tone: 'error' }, t(editor.error)),
          h('fieldset', { disabled: locked }, h('legend', null, t('identity')),
            h('div', { className: 'mwb-fields' },
              h(Field, { label: t('id'), hint: t('idHint') }, text('id', { readOnly: mode === 'edit', required: true, maxLength: 32, spellCheck: false })),
              h(Field, { label: t('name'), hint: t('nameHint') }, text('name', { maxLength: 80 })),
              h(Field, { label: t('transport'), wide: true }, h('select', { value: draft.transport, onChange: event => patch({ transport: event.target.value }) },
                transports.map(transport => h('option', { key: transport, value: transport }, t('transport.' + transport))))),
              local ? [
                h(Field, { key: 'command', label: t('command'), wide: true }, text('command', { required: true, maxLength: 300, spellCheck: false })),
                h(Field, { key: 'args', label: t('args'), hint: t('argsHint'), wide: true }, h('textarea', { className: 'mwb-tech', rows: 2,
                  value: draft.argsText, spellCheck: false, onChange: event => patch({ argsText: event.target.value }) })),
                h(Field, { key: 'cwd', label: t('cwd'), hint: t('cwdHint'), wide: true }, text('cwd', { maxLength: 1000, spellCheck: false })),
              ] : h(Field, { label: t('url'), wide: true }, text('url', { type: 'url', required: true, maxLength: 2000, spellCheck: false })),
              mode === 'edit' && h('p', { className: 'mwb-hint mwb-wide' }, t('targetReset')))),
          h('fieldset', { disabled: locked }, h('legend', null, t('policy')), h('div', { className: 'mwb-fields' },
            h('label', { className: 'mwb-check-field' }, h('input', { type: 'checkbox', checked: draft.enabled,
              onChange: event => patch({ enabled: event.target.checked }) }), t('formEnabled')),
            h('label', { className: 'mwb-check-field' }, h('input', { type: 'checkbox', checked: draft.requireApproval,
              onChange: event => patch({ requireApproval: event.target.checked }) }), t('formApproval')),
            h(Field, { label: t('timeout'), hint: t('timeoutHint') }, text('timeoutMs', { type: 'number', required: true, min: 1000, max: 180000, step: 1 })))),
          h(Pairs, { t, kind: 'headers', rows: draft.headers, onRows: byKind('headers'), disabled: locked }),
          h(Pairs, { t, kind: 'env', rows: draft.env, onRows: byKind('env'), disabled: locked }),
          confirmation,
          h('div', { className: 'mwb-actions mwb-form-actions' },
            h(Button, { onClick: onExit, disabled: locked }, t('exit')),
            h(Button, { kind: 'primary', disabled: !canSave || !!confirmation || testing || saving, onClick: onTest }, t(testing ? 'testing' : 'saveAndTest')),
            h(Button, { kind: 'primary', type: 'submit', disabled: !canSave || !!confirmation || saving || testing }, t(saving ? 'saving' : 'save'))),
          editor.test && h('div', { className: 'mwb-test-line', role: 'status' },
            h('span', { className: 'mwb-hint' }, t('testTitle')),
            h(Badge, { tone: statusTone(editor.test.status) }, t('status.' + editor.test.status)),
            editor.test.error?.code && h('code', { className: 'mwb-hint mwb-tech' }, editor.test.error.code),
            h('span', { className: 'mwb-num' }, duration(t, editor.test.durationMs)),
            editor.test.error?.message && h('span', { className: 'mwb-hint' }, editor.test.error.message)),
        )));
  }
  function useCopyFlash() {
    const [copied, setCopied] = useState(false);
    const copy = async text => {
      if (typeof navigator?.clipboard?.writeText !== 'function') return;
      try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); }
      catch { /* Clipboard denial keeps the content selectable. */ }
    };
    return [copied, copy];
  }
  function ResourcesPanel({ t, serverId, detail, live, locked, api }) {
    const rows = detail.resourceRows ?? [], templates = detail.resourceTemplates ?? [];
    const canWatch = live && detail.canWatchResources === true;
    const [open, setOpen] = useState(null);
    const [values, setValues] = useState(Object.create(null));
    const [read, setRead] = useState(blankRead());
    const [watches, setWatches] = useState([]);
    const [watchBusy, setWatchBusy] = useState(false);
    const [watchError, setWatchError] = useState(null);
    const [copied, copy] = useCopyFlash();
    const seq = useRef(0), watchSeq = useRef(0), watched = useRef([]), watchMutation = useRef(false);
    const updateWatches = rows => { watched.current = rows; setWatches(rows); };
    const listWatches = async () => {
      if (watchMutation.current) return;
      const ticket = ++watchSeq.current;
      try {
        const reply = await api.call('resourceWatches', { id: serverId });
        if (watchSeq.current === ticket) updateWatches(reply.rows ?? []);
      } catch { /* A transient metadata read leaves the last confirmed state visible. */ }
    };
    useEffect(() => {
      if (!canWatch) { updateWatches([]); return; }
      void listWatches();
      const timer = setInterval(() => { void listWatches(); }, 3000);
      return () => { ++watchSeq.current; clearInterval(timer); };
    }, [api, serverId, canWatch]);
    useEffect(() => () => { ++seq.current; }, [api, serverId, live]);
    const preview = async input => {
      const ticket = ++seq.current, before = watched.current;
      setRead({ ...blankRead(), reading: true });
      try {
        const data = await api.call('readResource', { id: serverId, ...input });
        if (seq.current !== ticket) return;
        const last = before.find(row => row.uri === data.uri);
        setRead({ ...blankRead(), data, token: last?.token, input });
      } catch (error) {
        if (seq.current === ticket) setRead({ ...blankRead(), error: rpcErrorKey(error, 'faultReadFailed') });
      }
    };
    const watch = async (uri, enabled) => {
      if (!canWatch || locked || watchMutation.current) return;
      const ticket = ++watchSeq.current;
      watchMutation.current = true;
      setWatchBusy(true); setWatchError(null);
      try {
        const data = await api.call('setResourceWatch', { id: serverId, uri, enabled });
        if (watchSeq.current === ticket) updateWatches(data.rows ?? []);
      } catch (error) {
        if (watchSeq.current === ticket) setWatchError(rpcErrorKey(error, 'resWatchFailed'));
      } finally { watchMutation.current = false; setWatchBusy(false); }
    };
    const select = (key, input) => {
      ++seq.current;
      setRead(blankRead());
      setValues(Object.create(null));
      const next = open === key ? null : key;
      setOpen(next);
      if (next && input) void preview(input);
    };
    const controls = (name, uri) => {
      const payload = read.data;
      if (read.reading) return h('p', { className: 'mwb-hint', role: 'status' }, t('resLoading'));
      if (read.error) return h(Notice, { tone: 'error', alert: true }, t(read.error));
      if (!payload) return null;
      const previewUri = payload.uri || uri, entry = watches.find(row => row.uri === previewUri);
      const updated = entry?.changedAt != null && entry.token !== read.token;
      const image = payload.blob && /^image\/(?:png|jpeg|gif|webp)$/i.test(payload.mimeType ?? '');
      const display = payload.text != null ? h('pre', null, payload.text)
        : image ? h('img', { className: 'mwb-res-image', alt: name || previewUri, src: `data:${payload.mimeType};base64,${payload.blob}` })
        : h('p', { className: 'mwb-hint' }, t('resNoPreview'));
      return h('div', { className: 'mwb-res-preview' },
        previewUri && h('code', { className: 'mwb-hint mwb-tech' }, previewUri),
        updated && h(Notice, { tone: 'warn' }, t('resChanged')),
        payload.truncated && h('p', { className: 'mwb-hint' }, t('resTruncated')),
        display,
        h('div', { className: 'mwb-actions' },
          h(Button, { kind: 'quiet', disabled: locked, onClick: () => void preview(read.input) }, t('resRefresh')),
          canWatch && previewUri && h(Button, { kind: 'quiet', disabled: locked || watchBusy,
            onClick: () => void watch(previewUri, !entry) }, t(entry ? 'resUnwatch' : 'resWatch')),
          payload.text != null && h(Button, { kind: 'quiet', onClick: () => copy(payload.text) }, t(copied ? 'resCopied' : 'resCopy'))));
    };
    const items = rows.map(row => {
      const key = 'uri:' + row.uri;
      return h('li', { key },
        h('button', { type: 'button', className: 'mwb-res-row', 'aria-expanded': open === key, disabled: locked,
          onClick: () => select(key, {uri: row.uri}) },
        h('strong', { className: 'mwb-tech' }, row.name || row.uri),
        row.mimeType && h('span', { className: 'mwb-hint mwb-tech' }, row.mimeType)),
        row.description && h('p', { className: 'mwb-hint' }, row.description),
        open === key && controls(row.name, row.uri));
    });
    const templateItems = templates.map(row => {
      const key = 'template:' + row.uriTemplate;
      const args = () => row.variables.filter(name => Object.hasOwn(values, name) && values[name] !== '')
        .map(name => ({name, value: values[name]}));
      const form = open === key && h('form', { className: 'mwb-res-preview', onSubmit: event => {
        event.preventDefault();
        if (!locked && !read.reading) void preview({uriTemplate: row.uriTemplate, args: args()});
      } },
      row.variables.length > 0 && h('fieldset', null, h('legend', null, t('resParams')),
        h('p', { className: 'mwb-hint' }, t('resParamsHint')),
        row.variables.map(name => h(Field, { key: name, label: name }, h('input', { type: 'text', maxLength: 1024,
          value: Object.hasOwn(values, name) ? values[name] : '', disabled: locked, spellCheck: false,
          onChange: event => { const value = event.target.value; ++seq.current; setRead(blankRead());
            setValues(old => ({ ...old, [name]: value })); } })))),
      h('div', { className: 'mwb-actions' }, h(Button, { type: 'submit', kind: 'primary', disabled: locked || read.reading }, t('resOpen'))));
      return h('li', { key },
        h('button', { type: 'button', className: 'mwb-res-row', 'aria-expanded': open === key, disabled: locked,
          onClick: () => select(key) }, h('strong', null, row.name || row.uriTemplate)),
        h('code', { className: 'mwb-hint mwb-tech' }, row.uriTemplate),
        row.description && h('p', { className: 'mwb-hint' }, row.description), form, open === key && controls(row.name));
    });
    const watchList = canWatch && watches.length > 0 && h('details', null,
      h('summary', null, t('resWatchList') + ' (' + watches.length + ')'),
      h('p', { className: 'mwb-hint' }, t('resWatchHint')),
      h('ul', { className: 'mwb-res-list', role: 'list' }, watches.map(row => h('li', { key: row.uri },
        h('code', { className: 'mwb-hint mwb-tech' }, row.uri), ' ',
        h(Button, { kind: 'quiet', disabled: locked || watchBusy, onClick: () => void watch(row.uri, false) }, t('resUnwatch'))))));
    return h('div', { className: 'mwb-panel' }, h('h3', { className: 'mwb-subhead' }, t('resourcesTitle')),
      h('p', { className: 'mwb-hint' }, t(live ? 'resourcesHint' : 'needsLive')),
      live && watchError && h(Notice, { tone: 'error', alert: true }, t(watchError)),
      live && watchList,
      live && (items.length ? h('ul', { className: 'mwb-res-list', role: 'list' }, items)
        : !templates.length && h('p', { className: 'mwb-muted' }, t('resourcesEmpty'))),
      live && templates.length > 0 && h('section', { className: 'mwb-panel' },
        h('h4', { className: 'mwb-subhead' }, t('resTemplates')),
        h('ul', { className: 'mwb-res-list', role: 'list' }, templateItems)));
  }
  function PromptsPanel({ t, serverId, detail, live, locked, api }) {
    const rows = detail.promptRows ?? [];
    const [picked, setPicked] = useState(null);
    const [values, setValues] = useState({});
    const [read, setRead] = useState(blankRead());
    const [copied, copy] = useCopyFlash();
    const seq = useRef(0);
    const pick = row => { setPicked(old => old === row.name ? null : row.name); setValues({}); setRead(blankRead()); };
    const missing = row => (row.arguments ?? []).some(arg => arg.required && !String(values[arg.name] ?? '').trim());
    const render = async row => {
      if (missing(row)) return;
      const args = (row.arguments ?? []).map(arg => ({ name: arg.name, value: String(values[arg.name] ?? '') }))
        .filter(pair => pair.value !== '');
      const ticket = ++seq.current;
      setRead({ ...blankRead(), reading: true });
      try {
        const data = await api.call('getPrompt', { id: serverId, name: row.name, args });
        if (seq.current !== ticket) return;
        setRead({ ...blankRead(), data });
      } catch (error) {
        if (seq.current !== ticket) return;
        setRead({ ...blankRead(), error: rpcErrorKey(error, 'faultPromptFailed') });
      }
    };
    const head = h(React.Fragment, null, h('h3', { className: 'mwb-subhead' }, t('promptsTitle')),
      h('p', { className: 'mwb-hint' }, t(live || !rows.length ? 'promptsHint' : 'needsLive')));
    if (!live) return h('div', { className: 'mwb-panel' }, head,
      !rows.length && h('p', { className: 'mwb-muted' }, t('promptsEmpty')));
    return h('div', { className: 'mwb-panel' }, head,
      rows.length ? h('ul', { className: 'mwb-res-list', role: 'list' }, rows.map(row => h('li', { key: row.name },
        h('button', { type: 'button', className: 'mwb-res-row', 'aria-expanded': picked === row.name, disabled: locked,
          onClick: () => pick(row) },
          h('strong', { className: 'mwb-tech' }, row.name)),
        row.description && h('p', { className: 'mwb-hint' }, row.description),
        picked === row.name && h('div', { className: 'mwb-res-preview' },
          (row.arguments ?? []).length ? h('fieldset', { disabled: locked }, h('legend', null, t('promptArgs')),
            (row.arguments ?? []).map(arg => h(Field, { key: arg.name, label: arg.name + (arg.required ? ' · ' + t('promptRequired') : '') },
              h('input', { value: String(values[arg.name] ?? ''), maxLength: 2000, spellCheck: false,
                onChange: event => setValues(old => ({ ...old, [arg.name]: event.target.value })) }))))
            : h('p', { className: 'mwb-hint' }, t('promptArgs') + ': —'),
          h('div', { className: 'mwb-actions' }, h(Button, { kind: 'primary', disabled: locked || read.reading || missing(row),
            onClick: () => render(row) }, t(read.reading ? 'promptRendering' : 'promptRender'))),
          read.reading && h('p', { className: 'mwb-hint', role: 'status' }, t('promptRendering')),
          read.error && h(Notice, { tone: 'error', alert: true }, t(read.error)),
          read.data && h('div', { className: 'mwb-prompt-result' },
            h('h4', { className: 'mwb-hint' }, t('promptResult')),
            read.data.description && h('p', { className: 'mwb-hint' }, read.data.description),
            read.data.messages.map((message, index) => h('div', { key: index, className: 'mwb-prompt-message' },
              h('span', { className: 'mwb-hint mwb-tech' }, message.role),
              h('pre', null, message.text))),
            h('div', { className: 'mwb-actions' }, h(Button, { kind: 'quiet',
              onClick: () => copy(read.data.messages.map(message => message.text).join('\n\n')) },
              t(copied ? 'promptCopied' : 'promptCopy')))))))) : h('p', { className: 'mwb-muted' }, t('promptsEmpty')));
  }
  function LogsPanel({ t, serverId, local, live, retrying, locked, detail, api }) {
    const protocol = detail?.logging === true;
    const canRead = local || protocol;
    const poll = live || (local && retrying);
    const [read, setRead] = useState(() => ({ ...blankRead(), reading: true }));
    const [level, setLevel] = useState('');
    const [auto, setAuto] = useState(true);
    const [notice, setNotice] = useState(null);
    const seq = useRef(0);
    const tail = async () => {
      const ticket = ++seq.current;
      try {
        const data = await api.call('logTail', { id: serverId });
        if (seq.current !== ticket) return;
        setRead({ ...blankRead(), data });
        if (typeof data?.level === 'string' && data.level) setLevel(old => old || data.level);
      } catch (error) {
        if (seq.current !== ticket) return;
        setRead({ ...blankRead(), error: rpcErrorKey(error, 'failed') });
      }
    };
    useEffect(() => {
      if (!canRead) return undefined;
      void tail();
      const timer = auto && poll ? setInterval(() => { void tail(); }, 5000) : null;
      return () => { ++seq.current; if (timer !== null) clearInterval(timer); };
    }, [api, serverId, canRead, poll, auto]);
    const applyLevel = async value => {
      setLevel(value);
      if (!value) { setNotice(null); return; }
      try {
        await api.call('logConfig', { id: serverId, level: value });
        setNotice({ key: 'logsApplied' });
        void tail();
      } catch (error) { setNotice({ key: rpcErrorKey(error), error: true }); }
    };
    const lines = read.data?.lines ?? [];
    const toneOf = line => ['error', 'critical', 'alert', 'emergency'].includes(line.level) ? 'fault'
      : line.level === 'warning' ? 'warn' : undefined;
    return h('div', { className: 'mwb-panel' }, h('h3', { className: 'mwb-subhead' }, t('logsTitle')),
      h('p', { className: 'mwb-hint' }, t(local ? 'logsStdioHint' : !live ? 'logsPaused' : !protocol ? 'logsUnsupported' : 'logsHint')),
      canRead && h('div', { className: 'mwb-compare-tools' },
        protocol && live && h(Field, { label: t('logsLevel') }, h('select', { value: level, disabled: locked,
          onChange: event => applyLevel(event.target.value) }, h('option', { value: '' }, '—'),
          ['debug', 'info', 'notice', 'warning', 'error'].map(item => h('option', { key: item, value: item }, item)))),
        poll && h(Button, { kind: 'quiet', 'aria-pressed': auto, onClick: () => setAuto(old => !old) }, t('logsAuto')),
        h(Button, { kind: 'quiet', disabled: locked, onClick: () => void tail() }, t('reload'))),
      notice && h(Notice, { alert: notice.error, tone: notice.error ? 'error' : undefined }, t(notice.key)),
      canRead ? (read.reading && !lines.length ? h('p', { className: 'mwb-hint', role: 'status' }, t('loading'))
        : read.error ? h(Notice, { tone: 'error', alert: true }, t(read.error))
        : lines.length ? h('ol', { className: 'mwb-log-console', role: 'log' }, lines.map((line, index) =>
          h('li', { key: line.at + ':' + index, 'data-tone': toneOf(line) },
            h('span', { className: 'mwb-num' }, h(Clock, { at: line.at, t, short: true })),
            h('span', { className: 'mwb-log-level mwb-tech' }, line.level),
            line.logger && h('code', { className: 'mwb-hint mwb-tech' }, line.logger),
            h('span', { className: 'mwb-log-data' }, line.data))))
        : h('p', { className: 'mwb-muted' }, t('logsEmpty'))) : null);
  }
  function StatsCard({ t, stats }) {
    const data = stats.data;
    const max = Math.max(1, ...(data?.days ?? []).map(day => day.calls + day.failures));
    const totals = data?.totals ?? { calls: 0, failures: 0 };
    const rate = Math.round((data?.failureRate ?? 0) * 1000) / 10;
    const trend = data && data.days.length > 0 && h('div', { className: 'mwb-chart', role: 'img',
      'aria-label': `${t('statsCalls')}: ${number(t, totals.calls)} · ${t('statsFailRate')}: ${rate}%` },
      data.days.map(day => h('div', { className: 'mwb-chart-col', key: day.date,
        title: `${day.date} · ${t('statsCalls')} ${day.calls} · ${t('statsFailures')} ${day.failures}` },
        h('span', { className: 'mwb-chart-bar', style: { blockSize: Math.max(2, Math.round(day.calls / max * 100)) + '%' } }),
        day.failures ? h('span', { className: 'mwb-chart-bar mwb-chart-fail',
          style: { blockSize: Math.max(2, Math.round(day.failures / max * 100)) + '%' } }) : null,
        h('span', { className: 'mwb-chart-day mwb-hint' }, day.date.slice(5)))));
    const slow = (data?.slow ?? []).slice(0, 3).map((row, index) => h('li', { key: row.at + ':' + index },
      h('span', { className: 'mwb-tech' }, row.tool), h('span', { className: 'mwb-hint mwb-num' }, duration(t, row.durationMs))));
    const top = (data?.top ?? []).slice(0, 5).map(row => h('li', { key: row.tool },
      h('span', { className: 'mwb-tech' }, row.tool), h('span', { className: 'mwb-hint mwb-num' }, number(t, row.calls))));
    return h('section', { className: 'mwb-card mwb-stats-card', 'aria-label': t('statsTitle') },
      h('h3', { className: 'mwb-subhead' }, t('statsTitle')),
      stats.error || !data || data.days.length === 0 ? h('p', { className: 'mwb-hint' }, t('statsNoData'))
        : h(React.Fragment, null, h('p', { className: 'mwb-hint' }, t('statsHint')), trend,
          h('p', { className: 'mwb-meta-line mwb-num' }, `${t('statsCalls')}: ${number(t, totals.calls)} · ${t('statsFailRate')}: ${rate}%`),
          slow.length > 0 && h('div', { className: 'mwb-stats-slow' }, h('h4', { className: 'mwb-hint' }, t('statsSlow')),
            h('ul', { role: 'list' }, slow)),
          top.length > 0 && h('div', { className: 'mwb-stats-top' }, h('h4', { className: 'mwb-hint' }, t('statsTop')),
            h('ul', { role: 'list' }, top))));
  }
  function RegistryPanel({ t, reg, onQuery, onSearch, onPick, disabled }) {
    return h('div', { className: 'mwb-templates mwb-registry', role: 'group', 'aria-label': t('registryOpen') },
      h('p', { className: 'mwb-hint' }, t('registryHint')),
      h('div', { className: 'mwb-compare-tools' },
        h(Field, { label: t('search') }, h('input', { type: 'search', value: reg.query, maxLength: 100,
          placeholder: t('searchHint'), onChange: event => onQuery(event.target.value),
          onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); onSearch(); } } })),
        h(Button, { kind: 'primary', disabled: disabled || reg.phase === 'busy' || !reg.query.trim(), onClick: onSearch },
          t('registrySearchBtn'))),
      reg.phase === 'busy' && h('p', { className: 'mwb-hint', role: 'status' }, t('registrySearching')),
      reg.phase === 'unreachable' && h(Notice, { tone: 'warn' },
        t(reg.reason === 'timeout' ? 'registryTimeout'
          : reg.reason === 'dns' ? 'registryDns' : reg.reason === 'tls' ? 'registryTls'
          : reg.reason?.startsWith('http-') ? 'registryHttp' : 'registryUnreachable')
          + (reg.reason?.startsWith('http-') ? ' (' + reg.reason.slice(5) + ')' : '')),
      reg.phase === 'error' && h(Notice, { tone: 'error', alert: true }, t(reg.error ?? 'registryFailed')),
      reg.phase === 'done' && !reg.rows.length && h('p', { className: 'mwb-muted' }, t('registryEmpty')),
      reg.rows.length > 0 && h('ul', { className: 'mwb-reg-list', role: 'list' }, reg.rows.map(row => h('li', { key: row.name },
        h('div', { className: 'mwb-reg-main' },
          h('strong', { className: 'mwb-tech' }, row.name),
          h('span', { className: 'mwb-hint' }, t('transport.' + row.transport)),
          row.status === 'active' && h('span', { className: 'mwb-hint' }, t('registryActive'))),
        row.description && h('p', { className: 'mwb-hint' }, row.description),
        row.packageRef && h('code', { className: 'mwb-hint mwb-tech' }, t('registryPackage') + ': ' + row.packageRef),
        row.registryType === 'oci' && h('p', { className: 'mwb-hint' }, t('registryDockerHint')),
        h('div', { className: 'mwb-actions' }, h(Button, { kind: 'quiet', disabled, onClick: () => onPick(row) },
          t('registryInstall')))))));
  }
  function Detail({ t, id, server, open, headingRef, section, read, blocked, navigationLocked, onBack, onSection, onRetry, render }) {
    const tabId = useId();
    if (!server) return open ? h('section', { className: 'mwb-detail', id, 'aria-labelledby': id + '-title' },
      h('div', { className: 'mwb-pane-head' }, h('h2', { id: id + '-title', className: 'mwb-heading', tabIndex: -1, ref: headingRef }, t('noSelection')),
        h(Button, { kind: 'quiet', icon: 'back', disabled: navigationLocked, onClick: onBack }, t('back'))),
      h('div', { className: 'mwb-pane-body' }, h('p', { className: 'mwb-muted' }, t('selectedGone')))) : null;
    return h('section', { className: 'mwb-detail', id, 'aria-labelledby': id + '-title' },
      h('header', { className: 'mwb-pane-head' }, h('div', null,
        h('h2', { id: id + '-title', className: 'mwb-heading', tabIndex: -1, ref: headingRef }, displayName(server)),
        h('div', { className: 'mwb-lineup' }, h(Status, { t, server }), h('span', { className: 'mwb-hint' }, transportLabel(t, server)),
          h('code', { className: 'mwb-hint' }, server.id))),
        h(Button, { kind: 'quiet', icon: 'back', disabled: navigationLocked, onClick: onBack }, t('back'))),
      h(Tabs, { t, base: tabId, current: section, disabled: navigationLocked, onSection }),
      h('div', { className: 'mwb-pane-body', role: 'tabpanel', tabIndex: 0, id: tabId + '-panel',
        'aria-labelledby': tabId + '-' + section, 'aria-busy': read.reading },
        read.reading ? h(React.Fragment, null, h('p', { className: 'mwb-muted', role: 'status' }, t('detailLoading')), h(Skeleton, { rows: 3 }))
          : read.data ? render(read.data)
            : h('div', { className: 'mwb-empty' }, h(Notice, { tone: 'error', alert: true }, t(read.error ?? 'detailFailed')),
              h(Button, { disabled: blocked, onClick: onRetry }, t(read.error === 'detailStale' ? 'reload' : 'retry')))),
    );
  }

  // The DSH Web shell is a fixed-viewport app: its main column has a definite
  // height and clips overflow, so host pages own their scrolling. Without a
  // scroller, tall workbench content (long details on phones) is unreachable.
  // Constrain the root to the visible area of the nearest clipping ancestor
  // and scroll internally; do nothing when a native scroller already exists.
  function usePanelFit(rootRef) {
    useEffect(() => {
      const wb = rootRef.current;
      if (!wb || typeof wb.getBoundingClientRect !== 'function') return undefined;
      let raf = 0;
      const fit = () => {
        raf = 0;
        wb.style.maxBlockSize = ''; wb.style.overflowY = ''; delete wb.dataset.scroll;
        if (typeof getComputedStyle !== 'function') return;
        let clipper = null;
        for (let el = wb.parentElement; el; el = el.parentElement) {
          const flow = getComputedStyle(el).overflowY;
          if (flow === 'auto' || flow === 'scroll' || flow === 'overlay') return;
          if ((flow === 'hidden' || flow === 'clip') && el.clientHeight > 0) { clipper = el; break; }
        }
        if (!clipper) return;
        const pad = parseFloat(getComputedStyle(clipper).paddingBottom) || 0;
        const max = Math.floor(clipper.getBoundingClientRect().bottom - pad - wb.getBoundingClientRect().top);
        if (max > 120) {
          wb.style.maxBlockSize = max + 'px'; wb.style.overflowY = 'auto'; wb.dataset.scroll = 'y';
        }
      };
      const schedule = () => { if (!raf) raf = requestAnimationFrame(fit); };
      schedule();
      window.addEventListener('resize', schedule);
      window.visualViewport?.addEventListener('resize', schedule);
      let observer = null;
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(schedule);
        for (let el = wb.parentElement; el && el !== document.body; el = el.parentElement) observer.observe(el);
      }
      return () => {
        window.removeEventListener('resize', schedule);
        window.visualViewport?.removeEventListener('resize', schedule);
        observer?.disconnect();
        if (raf) cancelAnimationFrame(raf);
        wb.style.maxBlockSize = ''; wb.style.overflowY = ''; delete wb.dataset.scroll;
      };
    }, [rootRef]);
  }

  function Page({ api, t }) {
    const [model, publish] = useState(startModel);
    const [group, setGroup] = useState('all');
    const [sort, setSort] = useState('attention');
    const [query, setQuery] = useState('');
    const [tagFilter, setTagFilter] = useState([]);
    const [toolQuery, setToolQuery] = useState('');
    const [editor, setEditor] = useState(null);
    const [confirmation, setConfirmation] = useState(null);
    const [notice, setNotice] = useState(null);
    const [playground, setPlayground] = useState(null);
    const [io, setIo] = useState(null);
    const [tplOpen, setTplOpen] = useState(false);
    const [regOpen, setRegOpen] = useState(false);
    const [reg, setReg] = useState({ query: '', phase: 'idle', rows: [], error: null });
    const [bulk, setBulk] = useState({ mode: false, ids: [], busy: null });
    const pgSeq = useRef(0), regSeq = useRef(0), saveIntent = useRef('saveServer');
    const client = useRef(null), serial = useRef(0), directoryHeading = useRef(null), detailHeading = useRef(null);
    const directoryOrigin = useRef(null), editorOrigin = useRef(null), confirmationOrigin = useRef(null), focusTask = useRef(null);
    const rootRef = useRef(null);
    const id = useId();
    usePanelFit(rootRef);
    useEffect(() => {
      const requests = createRequests(api, publish);
      client.current = requests;
      setEditor(null); setConfirmation(null); setNotice(null); setToolQuery('');
      setPlayground(null); setIo(null); setTplOpen(false);
      directoryOrigin.current = null; editorOrigin.current = null; confirmationOrigin.current = null; focusTask.current = null;
      void requests.readOverview();
      return () => { requests.dispose(); client.current = null; };
    }, [api]);
    useEffect(() => {
      const task = focusTask.current;
      if (!task || model.pending || confirmation) return;
      focusTask.current = null;
      if (task.node?.isConnected && !task.node.disabled && task.node.getClientRects?.().length !== 0) task.node.focus();
      else (task.type === 'directory' ? directoryHeading : detailHeading).current?.focus();
    }, [model.route, model.pending, model.view.data, editor, confirmation]);
    const data = model.overview.data, route = model.route, current = model.view.data;
    const stamp = useRef({ data: null, at: 0 });
    if (stamp.current.data !== data) stamp.current = { data, at: Date.now() };
    const selected = route ? data?.servers.find(server => server.id === route.id) : null;
    const inspected = (current?.section !== 'config' ? current?.server : null) ?? selected;
    const blocked = !data || !!model.pending || model.overview.reading || !!model.overview.error;
    const navigationLocked = !!model.pending || !!editor || !!confirmation;
    const open = !!route || !!editor;
    const fresh = detail => client.current?.ready(data, detail) === true;
    const reload = () => { setNotice(null); void client.current?.readOverview(); };
    const chooseServer = (serverId, node) => {
      if (navigationLocked) return;
      directoryOrigin.current = node;
      if (route?.id === serverId) { detailHeading.current?.focus(); return; }
      focusTask.current = { type: 'detail' };
      setNotice(null); setToolQuery(''); client.current?.move(serverId);
    };
    const chooseSection = section => {
      if (!navigationLocked && selected && route.section !== section) client.current?.move(selected.id, section);
    };
    const back = (node = directoryOrigin.current) => {
      if (!route) return;
      focusTask.current = { type: 'directory', node };
      client.current?.move(null);
    };
    const newEditor = (mode, event) => {
      if (navigationLocked || !fresh(mode === 'edit' ? current : undefined) || (mode === 'create' && data.servers.length >= 32)) return;
      if (mode === 'edit' && current?.section !== 'config') return;
      editorOrigin.current = event?.currentTarget;
      client.current.stopFollowing();
      setNotice(null);
      setEditor(makeDraft(mode === 'edit' ? current.server : null, mode === 'edit' ? current.detail : null, data.revision, ++serial.current));
    };
    const exitEditor = () => {
      const type = route ? 'detail' : 'directory';
      focusTask.current = { type, node: editorOrigin.current };
      editorOrigin.current = null;
      setEditor(null);
    };
    const patchEditor = patch => setEditor(old => old && ({ ...old, error: null,
      draft: { ...old.draft, ...(typeof patch === 'function' ? patch(old.draft) : patch) } }));
    const gone = editor?.mode === 'edit' && !!data && !data.servers.some(server => server.id === editor.draft.id);
    const stale = !!editor && (editor.conflicted || editor.baseRevision !== data?.revision || gone
      || (editor.mode === 'edit' && ['conflict', 'detailStale'].includes(model.view.error)));
    const canSaveDraft = !!editor && !blocked && !stale && !gone && (editor.mode === 'create' || current?.section === 'config');
    const reOpen = () => {
      if (!editor || gone || confirmation) return;
      if (editor.mode === 'create' ? !fresh() : current?.section !== 'config' || !fresh(current)) return;
      setNotice(null);
      setEditor(makeDraft(editor.mode === 'edit' ? current.server : null, editor.mode === 'edit' ? current.detail : null,
        data.revision, ++serial.current));
    };
    const ask = (value, event) => {
      confirmationOrigin.current = event?.nativeEvent?.submitter ?? event?.currentTarget ?? null;
      setConfirmation(value);
    };
    const cancel = () => {
      const node = confirmationOrigin.current;
      confirmationOrigin.current = null;
      focusTask.current = { type: 'detail', node };
      setConfirmation(null);
    };
    const send = (method, input, okayKey, expected, after) => {
      if (!fresh(expected)) return;
      setNotice(null);
      void client.current.run(data, expected, method, input, outcome => {
        if (outcome.ok && okayKey) setNotice({ key: okayKey });
        else if (!outcome.ok && method !== 'saveServer' && method !== 'testServer') setNotice({ key: rpcErrorKey(outcome.error), error: true });
        after?.(outcome);
      });
    };
    const save = (event, approved = false, method = 'saveServer') => {
      event?.preventDefault();
      if (!canSaveDraft || (confirmation && !approved) || !fresh(editor.mode === 'edit' ? current : undefined)) return;
      const { input, error } = saveInput(editor, data.servers);
      if (error) { setEditor(old => old && ({ ...old, error })); return; }
      if (editor.beforeApproval && !input.server.requireApproval && !approved) {
        saveIntent.current = method;
        ask({ kind: 'server', serial: editor.serial, revision: editor.baseRevision, subject: input.server.name }, event);
        return;
      }
      saveIntent.current = method;
      send(method, input, method === 'testServer' ? null : 'saved', editor.mode === 'edit' ? current : undefined, outcome => {
        if (!outcome.ok) {
          setEditor(old => old?.serial === editor.serial ? { ...old,
            conflicted: conflictCodes.has(errorCode(outcome.error)), error: rpcErrorKey(outcome.error) } : old);
          return;
        }
        if (method === 'testServer') {
          setEditor(old => old?.serial === editor.serial
            ? { ...old, test: outcome.data, error: null, baseRevision: outcome.data?.revision ?? old.baseRevision } : old);
          return;
        }
        editorOrigin.current = null;
        focusTask.current = { type: 'detail' };
        setEditor(null);
        client.current?.move(input.server.id, editor.mode === 'edit' ? 'config' : 'connection');
      });
    };
    const saveAndTest = event => save(event, false, 'testServer');
    const canUseLiveTool = row => stamped(row) && online(data, inspected) && !inspected.refreshing && current?.section === 'tools';
    const writableTool = name => {
      const row = current?.section === 'tools' && current.detail.rows.find(item => item.name === name);
      return canUseLiveTool(row) && row.writable && name.length <= 256 ? row : null;
    };
    const policy = (name, change, event) => {
      const tool = writableTool(name);
      if (!tool || confirmation || !fresh(current)) return;
      const input = { revision: data.revision, id: selected.id, name, stamp: tool.stamp, enabled: tool.enabled, requireApproval: tool.requireApproval, ...change };
      if (tool.requireApproval && !input.requireApproval) {
        ask({ kind: 'tool', revision: data.revision, id: selected.id, name, subject: name, input }, event);
      } else send('setToolPolicy', input, 'toolSaved', current);
    };
    const review = (row, event) => {
      if (!row?.pending || !canUseLiveTool(row) || !fresh(current) || confirmation || model.schemaName !== row.name
        || !model.schema.data || model.schema.data.truncated || model.schema.data.outputTruncated) return;
      const input = { revision: data.revision, id: selected.id, name: row.name, stamp: row.stamp };
      ask({ kind: 'review', revision: data.revision, id: selected.id, name: row.name, subject: row.name, input }, event);
    };
    const toolChanged = ['tool', 'review'].includes(confirmation?.kind) && current?.section === 'tools'
      && current.detail.rows.find(row => row.name === confirmation.name)?.stamp !== confirmation.input.stamp;
    const confirmStale = !!confirmation && (toolChanged || confirmation.revision !== data?.revision || (confirmation.kind === 'server'
      ? confirmation.serial !== editor?.serial || stale
      : confirmation.id !== selected?.id || (confirmation.kind === 'tool' && !!current && !writableTool(confirmation.name))));
    const confirmRead = confirmation?.kind === 'server' ? undefined : current;
    const confirmDisabled = blocked || (confirmation?.kind !== 'server' && !current);
    const accept = () => {
      if (!confirmation || confirmStale || confirmDisabled || !fresh(confirmRead)) return;
      const decision = confirmation;
      cancel();
      if (decision.kind === 'server') { save(null, true, saveIntent.current); saveIntent.current = 'saveServer'; }
      else if (decision.kind === 'tool') send('setToolPolicy', decision.input, 'toolSaved', current);
      else if (decision.kind === 'review') send('reviewTool', decision.input, 'toolReviewOkay', current);
      else send('removeServer', { id: decision.id, revision: decision.revision }, 'removed', current, outcome => {
        if (outcome.ok) back();
      });
    };
    const renderConfirm = () => h(Confirm, { t, type: confirmation.kind, subject: confirmation.subject,
      stale: confirmStale, changedTool: toolChanged, disabled: confirmDisabled, onAccept: accept, onCancel: cancel });
    const requestConnection = method => {
      if (!current || !selected || confirmation || !fresh(current) || !data.active || !data.autoConnect || !inspected.enabled || inspected.refreshing) return;
      if (groupOf(inspected) === 'progress' || (method === 'refresh' && !online(data, inspected))) return;
      send(method, { id: selected.id, revision: data.revision }, method === 'connect' ? 'requestedConnect' : 'requestedRefresh', current);
    };
    const openPlayground = tool => {
      if (navigationLocked || confirmation || !canUseLiveTool(tool) || !tool.enabled || tool.pending) return;
      if (playground && playground.name === tool.name) { setPlayground(null); return; }
      setPlayground({ name: tool.name, stamp: tool.stamp, fields: {}, raw: '{}', phase: 'form', token: null, result: null, error: null });
      if (model.schemaName !== tool.name) void client.current?.toggleSchema(data, current, tool);
    };
    const patchPlay = patch => setPlayground(old => old && ({ ...old, ...(typeof patch === 'function' ? patch(old) : patch) }));
    const runPlayground = async token => {
      const pg = playground;
      if (!pg || pg.phase === 'running' || confirmation || !current || current.section !== 'tools' || !fresh(current)) return;
      const row = current.detail.rows.find(item => item.name === pg.name);
      if (!row || row.stamp !== pg.stamp || !row.enabled || row.pending || !online(data, inspected)) return;
      const info = model.schemaName === pg.name && model.schema.data ? playgroundInfo(model.schema.data.schemaJson) : null;
      let argsJson;
      if (info) {
        const args = {};
        for (const [key, spec] of Object.entries(info.properties)) {
          const value = pg.fields[key], type = spec?.type;
          if (value === undefined || value === '') continue;
          if (type === 'boolean') { if (value === 'true' || value === 'false') args[key] = value === 'true'; continue; }
          if (type === 'number') {
            const parsed = Number(value);
            if (!Number.isFinite(parsed)) { patchPlay({ error: 'argInvalid' }); return; }
            args[key] = parsed;
            continue;
          }
          if (type === 'object' || type === 'array') {
            try { args[key] = JSON.parse(value); } catch { patchPlay({ error: 'argInvalid' }); return; }
            continue;
          }
          args[key] = String(value);
        }
        argsJson = JSON.stringify(args);
      } else {
        try { JSON.parse(pg.raw); } catch { patchPlay({ error: 'argInvalid' }); return; }
        argsJson = pg.raw;
      }
      const ticket = ++pgSeq.current;
      patchPlay({ phase: 'running', error: null, result: null });
      try {
        const reply = await api.call('invokeTool', { id: selected.id, name: pg.name, stamp: pg.stamp, argsJson,
          ...(token ? { confirmToken: token } : {}) });
        if (pgSeq.current !== ticket) return;
        setPlayground(old => {
          if (!old || old.name !== pg.name || old.stamp !== pg.stamp) return old;
          if (reply?.approvalRequired === true) return { ...old, phase: 'confirm', token: reply.confirmToken, error: null };
          if (reply?.approvalRequired === false) return { ...old, phase: 'result', result: reply, error: null };
          return { ...old, phase: 'form', error: 'failed' };
        });
      } catch (error) {
        if (pgSeq.current !== ticket) return;
        patchPlay({ phase: 'form', error: rpcErrorKey(error) });
      }
    };
    const cloneServer = async server => {
      if (navigationLocked || confirmation || editor || !fresh()) return;
      try {
        const reply = await api.call('getServer', { id: server.id, section: 'config' });
        if (!client.current?.ready(data) || navigationLocked || confirmation || editor) return;
        if (reply?.section !== 'config' || !reply.detail) return;
        const draft = makeDraft(null, reply.detail, data.revision, ++serial.current);
        draft.draft.id = cloneId(server.id, data.servers.map(item => item.id));
        draft.draft.name = (server.name || server.id) + t('cloneSuffix');
        draft.draft.transport = reply.server?.transport ?? server.transport;
        draft.draft.enabled = false;
        draft.draft.requireApproval = reply.server?.requireApproval !== false;
        editorOrigin.current = null;
        focusTask.current = { type: 'detail' };
        client.current.stopFollowing();
        setNotice(null);
        setEditor(draft);
      } catch (error) { setNotice({ key: rpcErrorKey(error), error: true }); }
    };
    const openTemplate = template => {
      if (navigationLocked || !fresh() || data.servers.length >= 32) return;
      editorOrigin.current = null;
      focusTask.current = { type: 'detail' };
      client.current.stopFollowing();
      setNotice(null);
      setTplOpen(false);
      const draft = makeDraft(null, null, data.revision, ++serial.current);
      draft.draft.transport = template.transport;
      if (template.url) draft.draft.url = template.url; else draft.draft.command = template.command;
      draft.draft.name = template.label;
      setEditor(draft);
    };
    const exportNow = mode => {
      if (!fresh() || navigationLocked) return;
      void client.current.run(data, undefined, 'exportConfig', { mode }, outcome => {
        if (!outcome.ok) { setNotice({ key: rpcErrorKey(outcome.error), error: true }); return; }
        const reply = outcome.data;
        downloadText(reply.filename, reply.contentJson);
        setNotice({ key: 'exported', text: t('exported').replace('{n}', number(t, reply.servers)) });
        setIo(old => old && ({ ...old, phase: 'panel', result: { filename: reply.filename, contentJson: reply.contentJson, redacted: reply.redacted }, copied: false }));
      });
    };
    const runImport = () => {
      const draft = io;
      if (!draft?.text.trim() || !fresh() || navigationLocked) return;
      try { const parsed = JSON.parse(draft.text.replace(/^\uFEFF/, '')); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad'); } catch { setIo(old => old && ({ ...old, error: 'importJson' })); return; }
      void client.current.run(data, undefined, 'importConfig', { revision: data.revision, contentJson: draft.text, mode: draft.mode }, outcome => {
        if (!outcome.ok) { setNotice({ key: rpcErrorKey(outcome.error), error: true }); return; }
        setIo(old => old && ({ ...old, phase: 'panel', importResult: outcome.data, error: null }));
      });
    };
    const startImport = () => {
      const draft = io;
      if (!draft?.text.trim() || navigationLocked) return;
      if (draft.mode === 'replace') { setIo(old => old && ({ ...old, phase: 'confirm-import', error: null })); return; }
      runImport();
    };
    const copyExport = async () => {
      if (!io?.result || typeof navigator?.clipboard?.writeText !== 'function') return;
      try { await navigator.clipboard.writeText(io.result.contentJson); setIo(old => old && ({ ...old, copied: true })); }
      catch { setNotice({ key: 'failed', error: true }); }
    };
    const selectImportFile = async file => {
      const ticket = ++serial.current;
      const patch = value => setIo(old => old?.fileTicket === ticket ? { ...old, ...value } : old);
      setIo(old => old && ({ ...old, text: '', filename: null, fileTicket: ticket, fileReading: true, error: null, importResult: null }));
      if (file.size > 160000) { patch({ fileReading: false, error: 'importFileLarge' }); return; }
      try {
        const text = await file.text();
        patch({ text, filename: file.name, fileReading: false });
      } catch { patch({ fileReading: false, error: 'importFileFailed' }); }
    };
    const ioApi = {
      toggle: () => setIo(old => old ? null : { phase: 'panel', text: '', mode: 'merge', result: null, importResult: null, copied: false, error: null }),
      onText: value => setIo(old => old && ({ ...old, text: value, error: null, filename: null, fileTicket: null, fileReading: false })),
      onFile: selectImportFile,
      onMode: mode => setIo(old => old && ({ ...old, mode })),
      onExport: () => exportNow('redacted'),
      onExportFull: () => setIo(old => old && ({ ...old, phase: 'confirm-export', error: null })),
      onImport: startImport,
      onAcceptExport: () => exportNow('full'),
      onAcceptImport: runImport,
      onCancel: () => setIo(old => old && ({ ...old, phase: 'panel' })),
      onCopy: copyExport,
    };
    const configureHealth = input => send('healthConfig', input, 'healthSaved', undefined);
    const toggleBulk = () => setBulk(old => ({ mode: !old.mode, ids: [], busy: null }));
    const bulkToggle = id => setBulk(old => ({ ...old, ids: old.ids.includes(id) ? old.ids.filter(item => item !== id) : [...old.ids, id] }));
    // Sequential fleet mutations with fresh revisions; a conflict stops the
    // batch and reports the partial result instead of failing silently.
    const bulkRun = async method => {
      if (!fresh() || bulk.busy || !bulk.ids.length || navigationLocked || confirmation) return;
      const enabled = method === 'bulkEnable' ? true : method === 'bulkDisable' ? false : undefined;
      setBulk(old => ({ ...old, busy: method }));
      setNotice(null);
      let revision = data.revision, done = 0, failed = 0;
      for (const id of bulk.ids) {
        const row = data.servers.find(server => server.id === id);
        if (!row) { failed++; continue; }
        try {
          if (method === 'bulkConnect') {
            if (!row.enabled) { failed++; continue; }
            await api.call('connect', { id, revision: data.revision });
          } else {
            if (row.enabled === enabled) { done++; continue; }
            await api.call('setServerEnabled', { id, revision, enabled });
            revision += 1;
          }
          done++;
        } catch { failed++; break; }
      }
      setBulk(old => ({ ...old, busy: null, ids: failed ? old.ids : [] }));
      if (done) setNotice({ key: 'bulkDone', text: t('bulkDone').replace('{n}', number(t, done)) });
      if (failed) setNotice({ key: 'bulkPartial', error: true });
      void client.current?.readOverview();
    };
    const searchRegistry = async () => {
      const q = reg.query.trim();
      if (!q || reg.phase === 'busy' || navigationLocked) return;
      setReg(old => ({ ...old, phase: 'busy', rows: [], error: null }));
      const ticket = ++regSeq.current;
      try {
        const reply = await api.call('registrySearch', { query: q.slice(0, 100) });
        if (regSeq.current !== ticket) return;
        setReg(old => ({ ...old, phase: reply?.unreachable ? 'unreachable' : 'done', reason: reply?.reason ?? null, rows: reply?.servers ?? [], error: null }));
      } catch (error) {
        if (regSeq.current !== ticket) return;
        setReg(old => ({ ...old, phase: 'error', error: rpcErrorKey(error, 'registryFailed') }));
      }
    };
    const pickRegistry = entry => {
      if (!entry || navigationLocked || !fresh() || data.servers.length >= 32) return;
      editorOrigin.current = null;
      focusTask.current = { type: 'detail' };
      client.current.stopFollowing();
      setNotice(null);
      setRegOpen(false);
      const draft = makeDraft(null, null, data.revision, ++serial.current);
      draft.draft.transport = entry.transport;
      if (entry.transport === 'stdio') {
        draft.draft.command = entry.command ?? '';
        draft.draft.argsText = JSON.stringify(entry.args ?? []);
      } else draft.draft.url = entry.url ?? '';
      draft.draft.name = (entry.name.includes('/') ? entry.name.slice(entry.name.lastIndexOf('/') + 1) : entry.name).slice(0, 80);
      draft.draft.headers = (entry.headerNames ?? []).map((name, index) => ({ key: 'reg-h-' + index, name, value: '', keep: false, saved: false }));
      draft.draft.env = (entry.envNames ?? []).map((name, index) => ({ key: 'reg-e-' + index, name, value: '', keep: false, saved: false }));
      draft.registryName = entry.name;
      draft.draft.enabled = false;
      setEditor(draft);
    };
    const renderSection = response => {
      const { section, server, detail } = response;
      const locked = blocked || !!confirmation;
      if (section === 'connection') return h(Connection, { t, data, server, detail, locked,
        onConnect: () => requestConnection('connect'), onRefresh: () => requestConnection('refresh'), onEnable: enabled => {
          if (!confirmation) send('setServerEnabled', { id: selected.id, revision: data.revision, enabled }, enabled ? 'enabled' : 'disabled', response);
        } });
      if (section === 'tools') return h(Tools, { key: selected.id, t, detail, query: toolQuery, setQuery: setToolQuery, locked, sectionLive: online(data, server), refreshing: server.refreshing,
        schemaName: model.schemaName, schema: model.schema, confirmation, renderConfirm, onRefresh: () => requestConnection('refresh'), onPolicy: policy, onReview: review,
        playground, onPlayground: openPlayground, onPlayField: (key, value) => patchPlay(old => old && ({ ...old, fields: { ...old.fields, [key]: value } })),
        onPlayRaw: value => patchPlay(old => old && ({ ...old, raw: value })), onPlayRun: () => runPlayground(null),
        onPlayAccept: () => runPlayground(playground.token), onPlayCancel: () => patchPlay({ phase: 'form', error: null }),
        onSchema: name => {
          const tool = detail.rows.find(row => row.name === name);
          if (!confirmation && canUseLiveTool(tool)) void client.current?.toggleSchema(data, response, tool);
        } });
      if (section === 'activity') return h(Activity, { t, active: data.active, detail });
      if (section === 'resources') return h(ResourcesPanel, { key: selected.id, t, serverId: selected.id, detail, live: online(data, inspected), locked, api });
      if (section === 'prompts') return h(PromptsPanel, { key: selected.id, t, serverId: selected.id, detail, live: online(data, inspected), locked, api });
      if (section === 'logs') return h(LogsPanel, { key: selected.id, t, serverId: selected.id, detail,
        local: server.transport === 'stdio', live: online(data, server),
        retrying: ['reconnecting', 'connecting'].includes(server.status), locked, api });
      return h(Config, { t, server, detail, locked, busy: model.pending === 'setServerTags',
        onEdit: event => newEditor('edit', event), onTags: tags => send('setServerTags', { id: server.id, revision: data.revision, tags }, 'tagsSaved', response), onRemove: event => {
          if (fresh(response) && !confirmation) ask({ kind: 'remove', revision: data.revision, id: server.id, subject: displayName(server) }, event);
        }, confirmation: confirmation?.kind === 'remove' ? renderConfirm() : null });
    };
    const addBlocked = blocked || navigationLocked || (data?.servers.length ?? 0) >= 32;
    const toggleTag = tag => setTagFilter(old => old.includes(tag) ? old.filter(item => item !== tag) : [...old, tag]);
    const refreshed = data ? updated(t, stamp.current.at) : null;
    const aggregate = model.aggregate.data;
    // The dashboard is the default no-selection view; a failing or not-ready
    // aggregate degrades to the plain directory instead of empty bricks.
    const dash = aggregate?.runtimeReady === true && !route && !editor ? aggregate : null;
    const metaParts = [];
    if (data) {
      const tally = { online: 0, fault: 0, progress: 0, offline: 0, disabled: 0 };
      for (const server of data.servers) tally[groupOf(server)]++;
      const sep = localeOf(t) === 'zh-CN' ? '，' : ', ';
      for (const item of ['online', 'fault', 'progress', 'offline', 'disabled']) {
        if (!tally[item]) continue;
        if (metaParts.length) metaParts.push(sep);
        metaParts.push(h('span', { className: 'mwb-meta-count', key: item },
          h('i', { className: 'mwb-dot', 'data-tone': item, 'aria-hidden': true }),
          t('meta.' + item).replace('{n}', number(t, tally[item]))));
      }
      if (metaParts.length) metaParts.push(sep);
      metaParts.push(h('span', { key: 'updated' }, refreshed));
    }
    // Heartbeat samples come from the persisted stats read; servers without a
    // ledger entry simply render an idle strip.
    const beats = new Map((model.stats.data?.servers ?? []).map(row => [row.id, row.recent]));
    const drawer = regOpen ? 'registry' : tplOpen ? 'templates' : io ? 'io' : null;
    const closeDrawer = () => { setRegOpen(false); setTplOpen(false); setIo(null); };
    const drawerBusy = model.pending === 'exportConfig' || model.pending === 'importConfig';
    return h('div', { className: 'mwb', ref: rootRef }, h('style', null, styles),
      h('div', { className: 'mwb-shell', 'data-pane': open ? 'detail' : 'directory' },
        h('div', { className: 'mwb-console-top' },
          h('header', { className: 'mwb-header' },
            h('div', { className: 'mwb-title-block' }, h('h1', { className: 'mwb-title' }, h(PanelIcon), t('title')),
              data && h('p', { className: 'mwb-header-meta' }, metaParts)),
            h('div', { className: 'mwb-actions' },
              h(Button, { icon: 'reload', disabled: !!model.pending || model.overview.reading, onClick: reload }, t('reload')),
              h(Button, { disabled: navigationLocked || !!drawer && drawer !== 'io', 'aria-expanded': drawer === 'io', onClick: () => { if (io) closeDrawer(); else ioApi.toggle(); } }, t('io')),
              h(Button, { disabled: addBlocked || !!drawer && drawer !== 'registry', 'aria-expanded': drawer === 'registry', onClick: () => { if (regOpen) closeDrawer(); else { setTplOpen(false); setIo(null); setRegOpen(true); } } }, t('registryOpen')),
              h(Button, { disabled: addBlocked || !!drawer && drawer !== 'templates', 'aria-expanded': drawer === 'templates', onClick: () => { if (tplOpen) closeDrawer(); else { setRegOpen(false); setIo(null); setTplOpen(true); } } }, t('templateOpen')),
              h(Button, { className: 'mwb-header-add', kind: 'primary', icon: 'add', disabled: addBlocked || !!drawer,
                onClick: event => { closeDrawer(); newEditor('create', event); } }, t('add')))),
          data && h(Distribution, { t, servers: data.servers, group, setGroup })),
        h('div', { className: 'mwb-messages' },
          model.overview.error && h(Notice, { alert: true, tone: 'error' }, h('p', null, t(model.overview.error)),
            data && h('p', { className: 'mwb-hint' }, t('oldSnapshot'))),
          model.pending ? h(Notice, null, t('busy')) : model.overview.reading && h(Notice, null, t('loading')),
          data && !model.overview.error && !data.active && h(Notice, { tone: 'warn' }, t('runtimeOff')),
          data && !model.overview.error && !data.autoConnect && h(Notice, { tone: 'warn' }, t('masterOff')),
          notice && h(Notice, { alert: notice.error, tone: notice.error ? 'error' : undefined }, notice.text ?? t(notice.key))),
        !data && !model.overview.error && h(Skeleton, { rows: 5 }),
        data && h('div', { className: 'mwb-grid', 'data-open': open, 'data-editing': !!editor, 'data-dash': !!dash || undefined },
          h(Directory, { t, data, selected, headingRef: directoryHeading, panelId: id, query, setQuery, sort, setSort, group, tags: tagFilter, onTag: toggleTag,
            reset: () => { setQuery(''); setGroup('all'); setTagFilter([]); }, locked: navigationLocked, editing: !!editor,
            onSelect: chooseServer, onAdd: addBlocked ? undefined : event => newEditor('create', event), onClone: cloneServer, beats,
            bulk, onBulkMode: toggleBulk, onBulkToggle: bulkToggle, onBulkRun: bulkRun }),
          editor ? h(Editor, { key: editor.serial, id, t, editor, patch: patchEditor, locked: !!model.pending || !!confirmation,
            saving: model.pending === 'saveServer', testing: model.pending === 'testServer', canSave: canSaveDraft, stale, gone,
            canReopen: !blocked && !confirmation && (editor.mode === 'create' || current?.section === 'config'),
            confirmation: confirmation?.kind === 'server' ? renderConfirm() : null, onSave: save, onTest: saveAndTest, onExit: exitEditor, onReopen: reOpen })
            : route || dash ? (route ? h(Detail, { t, id, server: inspected, open: !!route, headingRef: detailHeading, section: route?.section,
              read: model.view, blocked, navigationLocked, onBack: () => back(), onSection: chooseSection,
              onRetry: () => { if (model.view.error === 'detailStale') reload(); else void client.current?.readView(); }, render: renderSection })
              : h(Dashboard, { t, data, aggregate, stats: model.stats, health: model.health, healthBusy: model.pending === 'healthConfig', onHealth: configureHealth })) : null,
          confirmation && confirmation.kind !== 'server' && !current && h('div', { className: 'mwb-pane-body' }, renderConfirm()),
        ),
        h(StatusBar, { t, data, aggregate: model.aggregate, locked: navigationLocked, refreshed }),
        // The drawer lives inside the shell so it inherits the shell's color tokens.
        drawer && data && h(Drawer, { t, title: t(drawer === 'registry' ? 'registryOpen' : drawer === 'templates' ? 'templateOpen' : 'io'), onClose: closeDrawer },
        drawer === 'registry' ? h(RegistryPanel, { t, reg, onQuery: value => setReg(old => ({ ...old, query: value })),
          onSearch: () => void searchRegistry(), onPick: pickRegistry, disabled: navigationLocked || (data.servers.length ?? 0) >= 32 })
          : drawer === 'templates' ? h('div', { className: 'mwb-templates', role: 'group', 'aria-label': t('templates') },
            h('p', { className: 'mwb-hint' }, t('templateHint')),
            h('ul', { className: 'mwb-template-list', role: 'list' }, TEMPLATES.map(template => h('li', { key: template.key },
              h(Button, { kind: 'quiet', 'aria-label': t('templateOpen') + ': ' + template.label, disabled: navigationLocked,
                onClick: () => openTemplate(template) }, h('span', { className: 'mwb-tpl-label' }, template.label),
                h('span', { className: 'mwb-hint mwb-tech' }, template.url ?? template.command)),
              h('span', { className: 'mwb-hint' }, t(template.hint))))))
            : h(IoPanel, { t, io, busy: drawerBusy, ...ioApi }))));
  }

  return { Page, PanelIcon, locale: { zh, en } };
}
