/* ---------- config (edited in the launcher, saved through the helper) ---------- */
function saveCfg() {
  var saved = api('/api/config', cfg).catch(function () {
    toast(t('Could not save the settings. Try again in a moment.'), true);
  });
  store();
  rebuild();
  WALL.sync(); /* a changed Wallpapers setting (on, off, the interval) takes effect at once, not only the next time Home opens */
  return saved;
}
function isHidden(id) {
  return (cfg.hidden || []).indexOf(id) >= 0;
}
function sourcesOnly() {
  return document.body.getAttribute('data-home') === 'sources';
}
function showHomeApp(a) {
  if (isHidden(a.id)) return false;
  if (!sourcesOnly()) return true;
  var home = (cfg.theme && cfg.theme.home) || {};
  return !a.input && a.id !== '__live' && a.id !== 'com.webos.app.livetv' && (home.hiddenApps || []).indexOf(a.id) < 0;
}
function dockIds() {
  var by = {};
  apps.forEach(function (a) {
    by[a.id] = a;
  });
  var ids = cfg.dock && cfg.dock.length ? cfg.dock : DEFAULTS.dock;
  var home = sourcesOnly() && cfg.theme && cfg.theme.home;
  if (home && home.dockApps && home.dockApps.length && ids.join(',') === DEFAULTS.dock.join(',')) ids = home.dockApps;
  return ids
    .filter(function (i) {
      return by[i] && showHomeApp(by[i]);
    })
    .slice(0, TH.dockN);
}
function setDock(ids) {
  cfg.dock = ids.slice(0, TH.dockN);
  saveCfg();
}
function gridApps() {
  var di = dockIds();
  return apps
    .filter(function (a) {
      return showHomeApp(a) && di.indexOf(a.id) < 0;
    })
    .sort(byOrder);
}
function gridAppIds() {
  return gridApps().map(function (a) {
    return a.id;
  });
}
function hideApp(id) {
  cfg.hidden = (cfg.hidden || []).concat(id);
  cfg.dock = dockIds().filter(function (i) {
    return i !== id;
  });
  saveCfg();
}
function unhideApp(id) {
  cfg.hidden = (cfg.hidden || []).filter(function (i) {
    return i !== id;
  });
  saveCfg();
}
function topbar() {
  return cfg.topbar ? cfg.topbar : DEFAULTS.topbar;
}
/* Live TV is optional (manager > Live TV): off hides every entry, the saved layout is kept for when it is switched on again */
function liveOn() {
  return !(cfg.options && cfg.options.liveTv === false);
}
var homeInputs = [];
function homeShortcuts() {
  if (!sourcesOnly()) return shownBar().concat([{ label: 'Customise', icon: 'edit', action: 'customize', fixed: true }]);
  var shortcuts = homeInputs.length ? homeInputs.slice() : [{ label: 'Inputs', icon: 'inputs', action: 'inputs', key: 'action:inputs' }];
  if (tunerOn) shortcuts.unshift({ label: 'Live TV', icon: 'tv', app: 'com.webos.app.livetv', key: 'action:live' });
  else if (liveOn()) shortcuts.unshift({ label: 'Live TV', icon: 'tv', action: 'live', key: 'action:live' });
  shortcuts.push({ label: 'Add tiles', icon: 'plus', action: 'addApps', key: 'action:addApps' });
  return shortcuts;
}
function sourceButtons(devices) {
  var seen = {};
  return devices
    .filter(function (d) {
      if (!d || !d.appId || d.tuner || d.appId === 'com.webos.app.livetv' || seen[d.appId]) return false;
      seen[d.appId] = true;
      return true;
    })
    .sort(function (a, b) {
      return (+a.port || 999) - (+b.port || 999) || (a.label || a.appId).localeCompare(b.label || b.appId);
    })
    .map(function (d) {
      var label = +d.port ? 'HDMI ' + d.port : d.label || d.appId;
      return { label: label, icon: 'hdmi', app: d.appId, key: 'input:' + d.appId };
    });
}
function shownBar() {
  var tb = liveOn()
    ? topbar()
    : topbar().filter(function (o) {
        return o.action !== 'live';
      });
  return tb.concat(addonBar); /* the add-ons' entries (addons.js) come last and are not part of the saved layout */
}
function appSort() {
  return cfg.sort || (sourcesOnly() ? 'alpha' : 'usage');
}
function byOrder(a, b) {
  var mode = appSort();
  if (mode === 'custom') {
    var ord = cfg.order || [];
    var ia = ord.indexOf(a.id);
    var ib = ord.indexOf(b.id);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.title.localeCompare(b.title);
  }
  if (mode === 'usage') {
    var d = (usage[b.id] || 0) - (usage[a.id] || 0);
    if (Math.abs(d) > 1e-9) return d > 0 ? 1 : -1;
  }
  return a.title.localeCompare(b.title);
}
function title(id) {
  for (var i = 0; i < apps.length; i++) if (apps[i].id === id) return apps[i].title;
  return id;
}

/* ---------- actions ---------- */
function act(e) {
  rememberQuietLaunch(e);
  var a = e._a;
  if (a) {
    if (!a.sys) {
      e.classList.add('launching');
      setTimeout(function () {
        e.classList.remove('launching');
      }, 4000);
    }
    return launch(a.id);
  }
  var o = e._o || {};
  if (o.action === 'card') return cardAct(e);
  if (o.action === 'cardbtn') return cardBtnAct(e);
  if (o.action === 'customize') return customizeMenu();
  if (o.action === 'live') return LIVE.enter();
  if (o.action === 'addon') return PAGER.go(o.addon);
  if (o.action === 'inputs') return inputsMenu();
  if (o.action === 'addApps') return addAppsMenu();
  if (o.action === 'bluetooth') return bluetoothMenu();
  if (o.action === 'poweroff') return confirmPowerOff();
  if (o.app) launch(o.app, o.params);
}
