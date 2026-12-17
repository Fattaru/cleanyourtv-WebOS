/* ---------- layout ---------- */
var TOPBAR = null;
/* the top row of the remote again (the buttons of a card of an add-on came or went), without drawing Home anew */
function refreshTop() {
  if (!TOPBAR || !rows.length) return;
  var old = rows[r] && rows[r][c],
    was = rows[0],
    top = TOPBAR.concat(cardTargets());
  if (rows[1] === was) rows[1] = top;
  rows[0] = top;
  if (old && old.parentNode) {
    var p = posOf(old);
    if (p) {
      r = p[0];
      c = p[1];
    }
  } else if (r === 0) {
    c = Math.min(c, top.length - 1);
    if (rows[0][c]) rows[0][c].classList.add('f');
  }
}
function shortcutTile(o, unified) {
  var el = document.createElement('div'),
    label = barLabel(o);
  el._o = o;
  if (unified) {
    el.className = 'tile shortcut';
    el.setAttribute('data-app-name', label);
    el.innerHTML = svg(o.icon);
  } else {
    el.className = 'pill';
    el.innerHTML = svg(o.icon) + '<span></span>';
    el.lastChild.textContent = label;
  }
  hit(el);
  return el;
}
function rebuild(animate) {
  var rects = {};
  if (animate && moving) {
    for (var k in tiles) {
      var el = tiles[k];
      if (el && el.parentNode) {
        rects[k] = el.getBoundingClientRect();
      }
    }
  }
  var old = rows[r] && rows[r][c],
    unified = sourcesOnly(),
    keep = unified ? moving || quietKey(old) : moving || (old && old._a && old._a.id);
  if (old) old.classList.remove('f');
  var dk = $('dock'),
    gd = $('grid'),
    bar = $('bar'),
    g;
  dk.textContent = '';
  gd.textContent = '';
  if (unified) {
    TOPBAR = null;
    bar.textContent = '';
    drawCards();
    rows = [];
    g = quietTiles(false).map(function (cell) {
      var el = cell.app ? tile(cell.app) : shortcutTile(cell.shortcut, true);
      el.classList.remove('moving');
      return el;
    });
  } else {
    if (!moving) {
      bar.textContent = '';
      TOPBAR = homeShortcuts().map(function (o) {
        var el = shortcutTile(o, false);
        bar.appendChild(el);
        return el;
      });
      drawCards();
    } else TOPBAR = Array.prototype.slice.call(bar.children);
    var by = {};
    apps.forEach(function (a) {
      by[a.id] = a;
    });
    var d = dockIds().map(function (id) {
      var el = tile(by[id]);
      dk.appendChild(el);
      fit(el, true);
      return el;
    });
    g = gridApps().map(tile);
    var top = TOPBAR.concat(cardTargets());
    placeShelf(d.length);
    rows = [top, d.length ? d : top];
  }
  g.forEach(function (el) {
    gd.appendChild(el);
    fit(el, false);
  });
  for (var i = 0; i < g.length; i += TH.cols) rows.push(g.slice(i, i + TH.cols));
  var nr = unified && !old ? 0 : Math.min(r, rows.length - 1),
    nc = c,
    kept = unified
      ? g.filter(function (el) {
          return quietKey(el) === keep;
        })[0]
      : tiles[keep],
    resumed =
      unified &&
      !moving &&
      quietResumeKey &&
      g.filter(function (el) {
        return quietKey(el) === quietResumeKey;
      })[0];
  if (resumed) {
    kept = resumed;
    quietResumeKey = '';
  }
  var pos = kept && posOf(kept);
  if (pos) {
    nr = pos[0];
    nc = pos[1];
  }
  setFocus(nr, nc, true);
  if (moving && kept) {
    kept.classList.add('moving');
  }
  markRunning();
  if (animate && moving) {
    var animating = [];
    for (k in rects) {
      el = tiles[k];
      if (el && el.parentNode) {
        var oldR = rects[k],
          newR = el.getBoundingClientRect(),
          dx = oldR.left - newR.left,
          dy = oldR.top - newR.top;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          var isMv = el.classList.contains('moving');
          el.style.transition = 'none';
          el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)' + (isMv ? ' scale(1.08)' : '');
          animating.push({ el: el, isMv: isMv });
        }
      }
    }
    if (animating.length) {
      void animating[0].el.offsetWidth;
      animating.forEach(function (item) {
        item.el.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
        item.el.style.transform = item.isMv ? 'scale(1.08)' : '';
      });
      setTimeout(function () {
        animating.forEach(function (item) {
          item.el.style.transition = '';
          if (!item.isMv) item.el.style.transform = '';
        });
      }, 220);
    }
  }
}

var moving = null;
function startMoving(id) {
  if (sourcesOnly()) return startQuietMove('app:' + id);
  while (stack.length) backMenu();
  if (cfg.sort !== 'custom') {
    cfg.sort = 'custom';
    cfg.order = gridAppIds();
  }
  if (!cfg.dock) cfg.dock = dockIds();
  moving = id;
  if (tiles[id]) {
    tiles[id].classList.add('moving');
    var p = posOf(tiles[id]);
    if (p) setFocus(p[0], p[1], true);
  }
  toast(t('Use arrows to move, press OK when done'));
}
function stopMoving() {
  if (!moving) return;
  if (sourcesOnly()) return stopQuietMove(false);
  var id = moving;
  moving = null;
  if (tiles[id]) tiles[id].classList.remove('moving');
  if (rows[r] && rows[r][c]) moonTileFocus(rows[r][c]);
  saveCfg();
}
function getGridOrder() {
  var gi = gridAppIds(),
    ord = [];
  if (cfg.sort === 'custom' && cfg.order) {
    cfg.order.forEach(function (x) {
      if (gi.indexOf(x) >= 0 && ord.indexOf(x) < 0) ord.push(x);
    });
  }
  gi.forEach(function (x) {
    if (ord.indexOf(x) < 0) ord.push(x);
  });
  return ord;
}
function swapDockAndGrid(dpos, gpos) {
  var di = dockIds(),
    gi = gridAppIds();
  if (dpos < 0 || dpos >= di.length || gpos < 0 || gpos >= gi.length) return;
  var dockApp = di[dpos],
    gridApp = gi[gpos],
    newDock = di.slice(),
    ord = getGridOrder();
  newDock[dpos] = gridApp;
  var idx = ord.indexOf(gridApp);
  if (idx >= 0) ord[idx] = dockApp;
  else ord.push(dockApp);
  cfg.sort = 'custom';
  cfg.dock = newDock;
  cfg.order = ord;
  rebuild(true);
}
function moveGridApp(id, d) {
  var ord = getGridOrder(),
    i = ord.indexOf(id),
    j = i + d;
  if (i < 0 || j < 0 || j >= ord.length) return;
  var tmp = ord[i];
  ord[i] = ord[j];
  ord[j] = tmp;
  cfg.sort = 'custom';
  cfg.order = ord;
  rebuild(true);
}
function handleMoveKey(k) {
  if (!moving) return;
  var di = dockIds(),
    dpos = di.indexOf(moving),
    gi = gridAppIds(),
    cols = TH.cols || 4,
    d;
  if (dpos >= 0) {
    if (k === 37) {
      if (dpos > 0) {
        d = di.slice();
        d[dpos] = d[dpos - 1];
        d[dpos - 1] = moving;
        cfg.dock = d;
        rebuild(true);
      }
    } else if (k === 39) {
      if (dpos < di.length - 1) {
        d = di.slice();
        d[dpos] = d[dpos + 1];
        d[dpos + 1] = moving;
        cfg.dock = d;
        rebuild(true);
      } else {
        if (gi.length > 0) swapDockAndGrid(dpos, 0);
      }
    } else if (k === 40) {
      var targetGpos = Math.min(dpos, Math.min(cols - 1, gi.length - 1));
      if (targetGpos >= 0) {
        swapDockAndGrid(dpos, targetGpos);
      } else if (di.length > 1) {
        cfg.sort = 'custom';
        cfg.dock = di.filter(function (x) {
          return x !== moving;
        });
        cfg.order = [moving];
        rebuild(true);
      }
    }
    return;
  }
  var gpos = gi.indexOf(moving);
  if (k === 37) {
    if (gpos > 0) {
      moveGridApp(moving, -1);
    } else if (di.length > 0) {
      swapDockAndGrid(di.length - 1, 0);
    }
  } else if (k === 39) {
    if (gpos >= 0 && gpos < gi.length - 1) {
      moveGridApp(moving, 1);
    }
  } else if (k === 38) {
    if (gpos >= cols) {
      moveGridApp(moving, -cols);
    } else if (di.length > 0) {
      var col = gpos % cols;
      if (col < di.length) {
        swapDockAndGrid(col, gpos);
      } else if (di.length < TH.dockN) {
        var ord = getGridOrder().filter(function (x) {
          return x !== moving;
        });
        cfg.sort = 'custom';
        cfg.dock = di.concat(moving);
        cfg.order = ord;
        rebuild(true);
      } else {
        swapDockAndGrid(di.length - 1, gpos);
      }
    }
  } else if (k === 40) {
    if (gpos >= 0 && gpos + cols < gi.length) {
      moveGridApp(moving, cols);
    } else if (gpos < gi.length - 1 && Math.floor(gpos / cols) < Math.floor((gi.length - 1) / cols)) {
      moveGridApp(moving, gi.length - 1 - gpos);
    }
  }
}

/* the apps that are open get a green dot; read each time Home is shown, kept only in memory */
var running = {};
function markRunning() {
  var on = cfg.runDots === true;
  for (var id in tiles) {
    var d = tiles[id],
      dot = d.querySelector('.rd');
    if (on && running[id] && !dot) {
      dot = document.createElement('i');
      dot.className = 'rd';
      d.appendChild(dot);
    } else if ((!on || !running[id]) && dot) dot.remove();
  }
}
function readRunning() {
  api('/api/running').then(
    function (x) {
      running = {};
      (x.apps || []).forEach(function (a) {
        running[a.id] = true;
      });
      markRunning();
    },
    function () {}
  );
}
function load() {
  var revision = quietRevision,
    quiet = sourcesOnly(),
    readDots = !quiet || cfg.runDots === true;
  if (quiet && (moving || quietSaving)) return;
  if (readDots) readRunning();
  api('/api/apps')
    .then(function (x) {
      if (revision !== quietRevision || (sourcesOnly() && moving)) return;
      if (x.version && oldSvc(x.version) && !warned) {
        warned = true;
        toast('The service (' + x.version + ') is older than this launcher needs: update it in the CleanYourTV manager');
      }
      usage = x.usage || {};
      var rank = Object.keys(usage).sort(function (a, b) {
        return usage[b] - usage[a];
      });
      var sig = JSON.stringify([
        x.apps.map(function (a) {
          return a.input ? [a.id, a.title, a.off] : [a.id, a.title, !!a.removable, a.iv || 0, a.it ? 1 : 0];
        }),
        x.config,
        x.tuner === true,
        rank,
        x.icons === true,
        x.cardPacks,
      ]);
      retryTileIcons();
      if (typeof x.stamp === 'number') appsStamp = x.stamp;
      if (sig === lastSig) {
        refreshHomeInputs();
        return;
      }
      lastSig = sig;
      apps = x.apps.map(function (a) {
        return a.input
          ? { id: a.id, title: a.title, input: a.input, off: !!a.off }
          : { id: a.id, title: a.title, removable: !!a.removable, iv: a.iv || 0, it: a.it ? 1 : 0 };
      });
      cfg = x.config || {};
      if (!readDots && cfg.runDots === true) readRunning();
      var options = cfg.options || {};
      setCardsIdleMinutes(options.cardsIdleDim !== false ? options.cardsIdleMinutes || 3 : 0);
      iconsOn = x.icons === true;
      CARD_PACKS = x.cardPacks || {};
      tunerOn = x.tuner === true; // the service found LG's own Live TV (the tuner): Customise can offer a TV button
      useLang(cfg.lang);
      applyTheme(cfg.theme);
      refreshHomeInputs();
      if (liveOn())
        apps.push({ id: '__live', title: t('Live TV'), iv: (x.liveIcon && x.liveIcon.iv) || 0, it: x.liveIcon && x.liveIcon.it ? 1 : 0 });
      store();
      rebuild();
      WALL.sync();
      if (!perfReady) {
        perfReady = true;
        perfMark('launcher ready ' + Math.round(performance.now()));
        hideQuietHomePointer();
      }
    })
    .catch(function () {
      toast(t('Helper not reachable, retrying...'));
      setTimeout(load, 3000);
    });
}
var askingHomeInputs = false,
  homeInputsAt = 0;
function refreshHomeInputs(maxAge) {
  if (!sourcesOnly() || askingHomeInputs || (maxAge && Date.now() - homeInputsAt < maxAge)) return;
  askingHomeInputs = true;
  api('/api/inputs').then(
    function (reply) {
      askingHomeInputs = false;
      if (!sourcesOnly() || moving || !reply || !Array.isArray(reply.devices)) return;
      homeInputsAt = Date.now();
      var inputs = sourceButtons(reply.devices);
      if (JSON.stringify(inputs) === JSON.stringify(homeInputs)) return;
      homeInputs = inputs;
      storeSoon();
      rebuild();
    },
    function () {
      askingHomeInputs = false;
    }
  );
}

var refreshT = 0,
  refreshT2 = 0,
  homeShownAt = 0;
/* a new app shows up by itself: the service raises a stamp whenever the list of apps changes (an app installed from the Homebrew
   Channel or the LG store, or removed). It is checked every 5 seconds, also when the page was not told that Home is back (Back from
   another app on webOS 6). Nothing is drawn again while the stamp stays the same. */
var appsStamp = null;
setInterval(function () {
  /* not while Live TV plays or a tile is being moved: the next check picks the change up */
  if (appsStamp === null || (window.LIVE && LIVE.on) || moving) return;
  if (!document.hidden) refreshHomeInputs(20000);
  api('/api/apps/stamp').then(
    function (x) {
      if (x && typeof x.cardsIdleMinutes === 'number') setCardsIdleMinutes(x.cardsIdleMinutes);
      if (x && typeof x.stamp === 'number' && x.stamp !== appsStamp) {
        appsStamp = x.stamp;
        load();
      }
    },
    function () {}
  );
}, 5000);
function refreshHome() {
  var now = Date.now();
  // Visibility and webOSRelaunch can both announce the same return to Home.
  if (!sourcesOnly() || now - homeShownAt >= 750) {
    homeShownAt = now;
    load();
  }
  clearTimeout(refreshT);
  clearTimeout(refreshT2);
  function retry() {
    // With a change stamp, Quiet Home can wait for an actual app change.
    if (!sourcesOnly() || appsStamp === null || appSort() === 'usage') load();
  }
  refreshT = setTimeout(retry, 1800);
  refreshT2 = setTimeout(retry, 4500);
}
