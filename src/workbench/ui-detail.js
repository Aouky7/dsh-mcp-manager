import { transports, localeOf, displayName, statusOf, transportLabel, rpcErrorKey, viewErrorText, sections, groupOf, stamped, online, number, duration, updated, statusTone, playgroundInfo, blankRead } from './ui-helpers.js';

export function createDetailUi(React, ui) {
  const h = React.createElement;
  const { useEffect, useId, useRef, useState } = React;
  const { Icon, Button, Notice, Field, Badge, Skeleton, Status, Clock, Switch, Playground, TagEditor } = ui;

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

  return { Tabs, Readout, Connection, Schema, ToolRow, Tools, Activity, PairSummary, Config, Pairs, Editor, useCopyFlash, ResourcesPanel, PromptsPanel, LogsPanel, RegistryPanel, Detail };
}
