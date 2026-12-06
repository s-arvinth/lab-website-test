/*
 * Design tool for the test site.
 *
 * Loaded in <head>, so the chosen design is on <html> before the page paints.
 * The page works without it: the server already wrote the default version's
 * switches onto <html>.
 *
 * Where the design comes from, strongest first:
 *   ?v=<version key>          a version from _data/designs.yml
 *   ?d=hero.band-left_dots.fine   individual switches, on top of the above
 *   this browser's last choice
 *   the default version
 * Inside a frame, or with ?lab=0, nothing is remembered and no panel is shown.
 * That is how the Versions page shows many designs side by side. ?lab=1 forces
 * the panel on inside a frame.
 */
(function () {
  'use strict';

  var DATA = window.BL_DESIGNS;
  if (!DATA || !DATA.knobs || !DATA.versions) return;

  var KNOBS = DATA.knobs, VERSIONS = DATA.versions;
  var root = document.documentElement;
  var qs = new URLSearchParams(window.location.search);
  var quiet = qs.get('lab') === '0' || (window.self !== window.top && qs.get('lab') !== '1');
  var STORE = 'bl-design', SAVED = 'bl-design-saved', OPEN = 'bl-design-open';

  function version(key) {
    for (var i = 0; i < VERSIONS.length; i++) if (VERSIONS[i].key === key) return VERSIONS[i];
    return null;
  }
  function allowed(knob, value) {
    for (var i = 0; i < knob.options.length; i++) if (knob.options[i].key === value) return true;
    return false;
  }
  // A complete, valid set of switches: anything missing or unknown falls back to the default version.
  function complete(partial) {
    var fallback = (version(DATA['default']) || VERSIONS[0]).set, out = {};
    KNOBS.forEach(function (k) {
      var v = partial && partial[k.key];
      out[k.key] = allowed(k, v) ? v : allowed(k, fallback[k.key]) ? fallback[k.key] : k.options[0].key;
    });
    return out;
  }
  function encode(set) {
    return KNOBS.map(function (k) { return k.key + '.' + set[k.key]; }).join('_');
  }
  function decode(text) {
    var out = {};
    String(text || '').split('_').forEach(function (pair) {
      var i = pair.indexOf('.');
      if (i > 0) out[pair.slice(0, i)] = pair.slice(i + 1);
    });
    return out;
  }
  function same(a, b) {
    return KNOBS.every(function (k) { return a[k.key] === b[k.key]; });
  }
  function read(key) {
    try { return JSON.parse(window.localStorage.getItem(key)); } catch (e) { return null; }
  }
  function write(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  // ------------------------------------------------------------------ choose the design

  var base = DATA['default'], set = complete(null);
  var stored = quiet ? null : read(STORE);
  if (stored && stored.set) {
    set = complete(stored.set);
    // The remembered version may have been renamed or removed since.
    if (stored.base && (version(stored.base) || String(stored.base).indexOf('saved:') === 0)) base = stored.base;
  }
  if (qs.has('v') && version(qs.get('v'))) {
    base = qs.get('v');
    set = complete(version(base).set);
  }
  if (qs.has('d')) {
    var over = decode(qs.get('d')), merged = {};
    KNOBS.forEach(function (k) { merged[k.key] = over[k.key] || set[k.key]; });
    set = complete(merged);
  }

  function apply() {
    KNOBS.forEach(function (k) { root.setAttribute('data-' + k.key, set[k.key]); });
  }
  function remember() {
    if (!quiet) write(STORE, { base: base, set: set });
  }
  apply();
  if (qs.has('v') || qs.has('d')) remember();
  if (quiet) return;

  // ------------------------------------------------------------------ the panel

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function slug(text) {
    return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'my-version';
  }

  function build() {
    var saved = read(SAVED) || [];
    var chips = {}, select, status, nameInput, note, removeBtn;

    var toggle = el('button', 'dl-toggle', 'Design');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    var panel = el('aside', 'dl-panel');
    panel.setAttribute('aria-label', 'Design tool');

    function baseSet() {
      if (base.indexOf('saved:') === 0) {
        var s = saved[parseInt(base.slice(6), 10)];
        return s ? complete(s.set) : null;
      }
      var v = version(base);
      return v ? complete(v.set) : null;
    }
    function baseName() {
      if (base.indexOf('saved:') === 0) {
        var s = saved[parseInt(base.slice(6), 10)];
        return s ? s.name : 'a deleted version';
      }
      var v = version(base);
      return v ? v.name : base;
    }
    function fillSelect() {
      select.textContent = '';
      var g1 = el('optgroup');
      g1.label = 'Versions';
      VERSIONS.forEach(function (v) {
        var o = el('option', null, v.name + (v.key === DATA['default'] ? ' (default)' : ''));
        o.value = v.key;
        g1.appendChild(o);
      });
      select.appendChild(g1);
      if (saved.length) {
        var g2 = el('optgroup');
        g2.label = 'Saved in this browser';
        saved.forEach(function (s, i) {
          var o = el('option', null, s.name);
          o.value = 'saved:' + i;
          g2.appendChild(o);
        });
        select.appendChild(g2);
      }
    }
    function sync() {
      KNOBS.forEach(function (k) {
        k.options.forEach(function (o) {
          chips[k.key][o.key].setAttribute('aria-pressed', set[k.key] === o.key ? 'true' : 'false');
        });
      });
      select.value = base;
      var b = baseSet(), v = version(base);
      status.textContent = b && same(b, set) ? '' : 'Changed from ' + baseName();
      note.textContent = v && v.note ? v.note : '';
      removeBtn.hidden = base.indexOf('saved:') !== 0;
    }
    function changed() {
      apply();
      remember();
      // The address no longer describes what is on screen, so drop the version from it.
      if (qs.has('v') || qs.has('d')) {
        qs['delete']('v'); qs['delete']('d');
        var rest = qs.toString();
        window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash);
      }
      if (window.BLDotfield) window.BLDotfield.refresh();
      sync();
    }
    function say(text) {
      status.textContent = text;
      window.setTimeout(sync, 1800);
    }
    function copy(text, done) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { say(done); }, function () { say('Could not copy'); });
      } else {
        say('Copying is not available here');
      }
    }
    function button(label, fn, cls) {
      var b = el('button', cls || 'dl-btn', label);
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    }

    // Header
    var head = el('div', 'dl-head');
    head.appendChild(el('strong', null, 'Design tool'));
    head.appendChild(button('Close', function () { open(false); }, 'dl-close'));
    panel.appendChild(head);

    // One line on how to use it
    panel.appendChild(el('p', 'dl-intro', 'Click any option below and the page changes at once. Type and Colours are further down. Nothing here changes the real site.'));

    // Version
    var sec = el('div', 'dl-sec');
    sec.appendChild(el('div', 'dl-label', 'Version'));
    select = el('select', 'dl-select');
    select.setAttribute('aria-label', 'Version');
    fillSelect();
    select.addEventListener('change', function () {
      base = select.value;
      var b = baseSet();
      if (b) set = b;
      changed();
    });
    sec.appendChild(select);
    note = el('p', 'dl-note');
    sec.appendChild(note);
    status = el('p', 'dl-status');
    status.setAttribute('aria-live', 'polite');
    sec.appendChild(status);
    var row = el('div', 'dl-row');
    row.appendChild(button('Reset', function () { var b = baseSet(); if (b) { set = b; changed(); } }));
    row.appendChild(button('Copy link', function () {
      copy(window.location.origin + window.location.pathname + '?d=' + encode(set), 'Link copied');
    }));
    row.appendChild(button('Copy settings', function () {
      var name = nameInput.value.trim() || 'My version';
      var pairs = KNOBS.map(function (k) { return k.key + ': ' + set[k.key]; }).join(', ');
      copy('  - key: ' + slug(name) + '\n    name: "' + name.replace(/"/g, "'") + '"\n    note: \n    set: {' + pairs + '}\n', 'Settings copied');
    }));
    sec.appendChild(row);
    var saveRow = el('div', 'dl-row');
    nameInput = el('input', 'dl-input');
    nameInput.type = 'text';
    nameInput.placeholder = 'Name this version';
    nameInput.setAttribute('aria-label', 'Name for this version');
    nameInput.maxLength = 40;
    saveRow.appendChild(nameInput);
    function save() {
      var name = nameInput.value.trim();
      if (!name) { nameInput.focus(); say('Type a name first'); return; }
      saved.push({ name: name, set: complete(set) });
      write(SAVED, saved);
      base = 'saved:' + (saved.length - 1);
      nameInput.value = '';
      fillSelect();
      remember();
      sync();
      say('Saved in this browser');
    }
    nameInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') save(); });
    saveRow.appendChild(button('Save', save));
    sec.appendChild(saveRow);
    removeBtn = button('Delete this saved version', function () {
      var i = parseInt(base.slice(6), 10);
      saved.splice(i, 1);
      write(SAVED, saved);
      base = DATA['default'];
      fillSelect();
      remember();
      sync();
    }, 'dl-link');
    sec.appendChild(removeBtn);
    panel.appendChild(sec);

    // One group of chips per switch
    KNOBS.forEach(function (k) {
      var s = el('div', 'dl-sec');
      s.appendChild(el('div', 'dl-label', k.label));
      var group = el('div', 'dl-chips');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', k.label);
      chips[k.key] = {};
      k.options.forEach(function (o) {
        var b = button(o.label, function () { set[k.key] = o.key; changed(); }, 'dl-chip');
        chips[k.key][o.key] = b;
        group.appendChild(b);
      });
      s.appendChild(group);
      if (k.help) s.appendChild(el('p', 'dl-help', k.help));
      panel.appendChild(s);
    });

    // Footer
    var foot = el('div', 'dl-sec dl-foot');
    var all = el('a', null, 'All versions side by side');
    all.href = (window.BL_BASE || '') + '/versions/';
    foot.appendChild(all);
    (DATA.frozen || []).forEach(function (f) {
      var a = el('a', null, 'Frozen ' + f.name);
      a.href = (window.BL_BASE || '') + '/' + f.tag + '/';
      foot.appendChild(a);
    });
    panel.appendChild(foot);

    function open(on) {
      root.classList.toggle('dl-open', on);
      toggle.setAttribute('aria-expanded', on ? 'true' : 'false');
      write(OPEN, on ? 1 : 0);
      if (!on) toggle.focus();
    }
    toggle.addEventListener('click', function () { open(!root.classList.contains('dl-open')); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });

    document.body.appendChild(toggle);
    document.body.appendChild(panel);
    sync();
    var wasOpen = read(OPEN);
    if (wasOpen === 1 || (wasOpen === null && window.innerWidth >= 1200)) {
      root.classList.add('dl-open');
      toggle.setAttribute('aria-expanded', 'true');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
