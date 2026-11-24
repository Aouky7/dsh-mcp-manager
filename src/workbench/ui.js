import { styles } from './styles.js';
import { zh, en } from './ui-locale.js';
import { conflictCodes, localeOf, displayName, errorCode, rpcErrorKey, groupOf, stamped, online, number, updated, cloneId, playgroundInfo, downloadText, TEMPLATES, startModel, makeDraft, saveInput } from './ui-helpers.js';
import { createRequests } from './ui-requests.js';
import { createDirectoryUi } from './ui-directory.js';
import { createDetailUi } from './ui-detail.js';

export function createUi(React) {
  const h = React.createElement;
  const { useEffect, useId, useRef, useState } = React;
  const dirUi = createDirectoryUi(React);
  const { PanelIcon, Button, Notice, Skeleton, StatusBar, Confirm, Distribution, IoPanel, Dashboard, Drawer, Directory } = dirUi;
  const { Connection, Tools, Activity, Config, Editor, ResourcesPanel, PromptsPanel, LogsPanel, RegistryPanel, Detail } = createDetailUi(React, dirUi);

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
