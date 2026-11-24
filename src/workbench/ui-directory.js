import { localeOf, displayName, statusOf, transportLabel, groups, attentionRank, sortKeys, shortFault, groupOf, online, number, duration, relative, updated, VERSION, tagTone, middlePath } from './ui-helpers.js';

export function createDirectoryUi(React) {
  const h = React.createElement;
  const { useEffect, useId, useRef, useState } = React;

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

  return { Icon, PanelIcon, Button, Notice, Field, Badge, Skeleton, StatusBar, Status, Clock, Confirm, Switch, Distribution, Chip, Metrics, Ranking, Conflicts, Playground, IoPanel, HealthCard, TagEditor, StatsCard, Dashboard, Heartbeat, Drawer, Directory };
}
