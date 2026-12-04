// A battle provider may finish asynchronously. Leaving the chapter invalidates
// late results and invokes the provider's optional cleanup function.
// start({ id, signal, finish }) => cleanup | void
// finish({ outcome: 'won' | 'lost' | 'withdrawn', score?, notes? })
export function encounterPort(start, settle) {
  let active;
  function cancel() {
    const run = active;
    active = undefined;
    if (!run) return;
    run.controller.abort();
    run.cleanup?.();
  }
  function begin(id) {
    cancel();
    const run = { controller: new AbortController() };
    active = run;
    function finish(result) {
      if (active !== run || !['won', 'lost', 'withdrawn'].includes(result?.outcome)) return;
      cancel();
      settle(id, result);
    }
    try {
      const cleanup = start({ id, signal: run.controller.signal, finish });
      if (typeof cleanup === 'function') {
        if (active === run) run.cleanup = cleanup;
        else cleanup();
      }
    } catch (error) {
      finish({ outcome: 'withdrawn' });
      console.error('Encounter failed to open', error);
    }
  }
  return { begin, cancel };
}
