import { rpcErrorKey, stamped, number, blankRead, startModel } from './ui-helpers.js';
// A scope is local to this Page and its API. Each read has its own serial; a
// route change invalidates both section and schema, and reloading invalidates all reads.
export function createRequests(api, publish) {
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
