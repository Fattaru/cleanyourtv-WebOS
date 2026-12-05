/* Quiet Home keeps app and source positions in one layout, independent of the normal dock. */
var quietDraft = null,
  quietRevision = 0,
  quietSaving = 0,
  quietResumeKey = '',
  QUIET_FOCUS_KEY = 'cytv.quiet.last-launch';
function readQuietFocus() {
  try {
    quietResumeKey = localStorage.getItem(QUIET_FOCUS_KEY) || '';
  } catch (e) {}
}
function rememberQuietLaunch(el) {
  if (!sourcesOnly()) return;
  quietResumeKey = '';
  var key = quietKey(el);
  if (!key || !(el._a || el._o.app || el._o.action === 'live')) return;
  try {
    localStorage.setItem(QUIET_FOCUS_KEY, key);
  } catch (e) {}
}
function quietSettings() {
  var layout = cfg.quietLayout;
  return layout && Array.isArray(layout.order) && Array.isArray(layout.hidden) ? layout : { order: [], hidden: [] };
}
function quietKey(el) {
  return el && (el._a ? 'app:' + el._a.id : el._o && el._o.key);
}
function quietCatalog() {
  var shortcuts = homeShortcuts().map(function (o) {
    return { key: o.key, shortcut: o };
  });
  var live = shortcuts[0].key === 'action:live' ? [shortcuts.shift()] : [];
  var favouriteIds = dockIds(),
    byId = {};
  apps.forEach(function (a) {
    byId[a.id] = a;
  });
  function cell(a) {
    return { key: 'app:' + a.id, app: a };
  }
  return live.concat(
    favouriteIds.map(function (id) {
      return cell(byId[id]);
    }),
    gridApps().map(cell),
    shortcuts
  );
}
function quietOrder(catalog) {
  var order = (quietDraft || quietSettings().order).slice();
  catalog.forEach(function (cell) {
    if (order.indexOf(cell.key) === -1) order.push(cell.key);
  });
  return order;
}
function quietTiles(hidden) {
  var catalog = quietCatalog(),
    byKey = {},
    removed = quietSettings().hidden;
  catalog.forEach(function (cell) {
    byKey[cell.key] = cell;
  });
  var list = quietOrder(catalog)
    .filter(function (key) {
      var isRemoved = removed.indexOf(key) >= 0;
      return byKey[key] && isRemoved === hidden;
    })
    .map(function (key) {
      return byKey[key];
    });
  // If everything was removed, the add tile still offers a way back.
  return hidden || list.length ? list : [byKey['action:addApps']];
}
function setQuietHidden(key, hide) {
  var settings = quietSettings(),
    hidden = settings.hidden.filter(function (id) {
      return id !== key;
    });
  if (hide) hidden.push(key);
  saveQuietLayout({ order: settings.order, hidden: hidden });
}
function resetQuietOrder() {
  saveQuietLayout({ order: [], hidden: quietSettings().hidden });
}
function saveQuietLayout(layout) {
  cfg.quietLayout = layout;
  quietRevision++;
  quietSaving++;
  saveCfg().then(function () {
    quietSaving--;
  });
}
function startQuietMove(key) {
  closeMenus();
  moving = key;
  rebuild();
  toast(t('Move with the arrows. Press OK to save.'));
}
function quietMoveTo(target) {
  if (!target || target === moving) return;
  var order = quietOrder(quietCatalog()),
    from = order.indexOf(moving),
    to = order.indexOf(target);
  if (from < 0 || to < 0) return;
  order.splice(from, 1);
  order.splice(to, 0, moving);
  quietDraft = order;
  rebuild();
}
function moveQuietKey(k) {
  var index = r * TH.cols + c + { 37: -1, 38: -TH.cols, 39: 1, 40: TH.cols }[k],
    row = rows[Math.floor(index / TH.cols)];
  if (row) quietMoveTo(quietKey(row[index % TH.cols]));
}
function stopQuietMove(cancel) {
  var order = quietDraft;
  moving = quietDraft = null;
  if (cancel || !order) return rebuild();
  saveQuietLayout({ order: order, hidden: quietSettings().hidden });
}
