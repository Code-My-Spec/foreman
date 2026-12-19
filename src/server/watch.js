(function () {
  var board = document.getElementById('board');
  var note = document.getElementById('stale');
  var tag = '';
  var busy = false;
  function say(on) {
    var t = on ? 'Not up to date' : '';
    if (note.textContent !== t) note.textContent = t;
  }
  function keyed(el) {
    var k = el.children;
    if (!k.length) return false;
    for (var i = 0; i < k.length; i++) if (!k[i].dataset.id) return false;
    return true;
  }
  function attrs(a, b) {
    var i;
    for (i = 0; i < b.attributes.length; i++) {
      var n = b.attributes[i].name;
      if (n !== 'open' && a.getAttribute(n) !== b.attributes[i].value) a.setAttribute(n, b.attributes[i].value);
    }
    for (i = a.attributes.length - 1; i >= 0; i--) {
      var m = a.attributes[i].name;
      if (m !== 'open' && !b.hasAttribute(m)) a.removeAttribute(m);
    }
  }
  function sync(a, b) {
    var i;
    if (a !== board) attrs(a, b);
    if (!keyed(b)) {
      if (a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML;
      return;
    }
    var want = {};
    for (i = 0; i < b.children.length; i++) want[b.children[i].dataset.id] = true;
    var old = {};
    for (i = a.children.length - 1; i >= 0; i--) {
      var c = a.children[i];
      if (c.dataset.id && want[c.dataset.id] && !old[c.dataset.id]) old[c.dataset.id] = c;
      else a.removeChild(c);
    }
    for (i = 0; i < b.children.length; i++) {
      var n = b.children[i];
      var o = old[n.dataset.id];
      if (o) sync(o, n);
      else o = n.cloneNode(true);
      var at = a.children[i] || null;
      if (at !== o) a.insertBefore(o, at);
    }
  }
  async function ask() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      var h = {};
      if (tag) h['If-None-Match'] = tag;
      var r = await fetch('/screen/board', { cache: 'no-store', headers: h, signal: AbortSignal.timeout(3000) });
      if (r.status !== 304) {
        if (!r.ok) throw new Error('no board');
        var html = await r.text();
        var d = document.createElement('div');
        d.innerHTML = html;
        sync(board, d);
        tag = r.headers.get('ETag') || '';
      }
      say(false);
    } catch (e) {
      say(true);
    } finally {
      busy = false;
    }
  }
  setInterval(ask, 1000);
  document.addEventListener('visibilitychange', ask);
})();
