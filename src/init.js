// STARTUP. Runs last: applies saved preferences, checks for an invite link or a saved online game to rejoin,
// then draws the first screen.

applyPrefs();
{
  const sv = LS.get('gq.net', null),
    jm = String(location.hash).match(/join=([A-Za-z0-9]{4,8})/i),
    live = sv && sv.sess && sv.state && relayOn() && Date.now() - sv.t < 6 * 3600e3;
  if (live && (!jm || jm[1].toUpperCase() === sv.sess.code)) {
    ui.rejoin = sv;
    if (jm) netRejoin();
  } else if (jm) {
    ui.start = false;
    ui.first = false;
    ui.net = { role: 'guest', state: 'join', code: jm[1].toUpperCase() };
    try {
      netJoinAny(jm[1]);
    } catch (e) {
      ui.net.err = e.message;
      ui.net.state = 'join';
    }
  }
}
ui.view = ui.rejoin || ui.net ? 'game' : hashView(location.hash);
document.title = VIEW_TITLE[ui.view];
try {
  if (!/^#join=/i.test(location.hash) && location.hash !== viewHash(ui.view))
    history.replaceState(null, '', viewHash(ui.view));
} catch (e) {}
render();
artLoad();
