// Pages and files are served straight from out/. This runs for anything not found there, and on the schedule.
export default {
  fetch(request, env) {
    return env.ASSETS.fetch(request);
  },

  async scheduled(_event, env) {
    if (!env.DEPLOY_HOOK_URL) {
      console.log('No DEPLOY_HOOK_URL yet, so the shop was not refreshed.');
      return;
    }
    const response = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
    if (!response.ok) throw new Error(`The shop refresh did not start: ${response.status}`);
  },
};
