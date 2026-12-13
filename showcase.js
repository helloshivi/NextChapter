/* NextChapter showcase: runs the NextChapter dashboard on real jobs (data/jobs.json), scored in this browser.
 * A visitor's CV is read here and never sent anywhere. Their marks (Interested, Applied, notes) stay in this browser.
 */
(function () {
  'use strict';
  var NC = window.NC;
  var KEY_MARKS = 'nc_marks', KEY_PROFILE = 'nc_profile';
  var STATUSES = ['New', 'Interested', 'Applied', 'Followed up', 'Interview', 'Offer', 'Rejected', 'Skip'];
  var LEVEL_OPTS = [[1, 'Entry'], [2, 'Mid'], [3, 'Senior'], [4, 'Head / Director']];
  var RAW = null, PROFILE = null, DRAFT = null;

  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { return null; }
    return null;
  }
  function marks() { try { return JSON.parse(ls(KEY_MARKS) || '{}') || {}; } catch (e) { return {}; } }
  function saveMarks(m) { ls(KEY_MARKS, JSON.stringify(m)); }
  try { PROFILE = JSON.parse(ls(KEY_PROFILE) || 'null'); } catch (e) { PROFILE = null; }
  function el(id) { return document.getElementById(id); }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function words(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  /* ---------- data ---------- */

  function loadJobs() {
    if (RAW) return Promise.resolve(RAW);
    return fetch('data/jobs.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(r.status === 404 ? 'NOJOBS' : 'HTTP ' + r.status);
      return r.json();
    }).then(function (d) { RAW = d; return d; });
  }

  function toDash(j, m) {
    var p = PROFILE || NC.sampleProfile(j.field);
    var s = NC.score(j, p);
    var mk = m[j.id] || {};
    return {
      key: j.id, title: j.title, company: j.company, location: j.location, country: j.country || (j.remote ? 'Remote' : 'Not stated'),
      pay: j.pay, payMin: j.payMin, payMax: j.payMax, type: j.type, domain: j.field, source: j.source,
      found: j.posted || (RAW && RAW.generatedAt), status: mk.status || 'New', changed: mk.changed || '', history: mk.history || {},
      notes: mk.notes || '', url: j.url, score: s.score, chance: s.chance, why: s.whyLine, gone: !!j._gone,
      fit: { chance: s.chance, pts: s.pts, thin: s.thin, level: s.level, domain: j.field, why: s.why, gaps: s.gaps, proof: s.proof,
        cv: PROFILE ? 'your CV' : 'the sample candidate’s skills', have: s.have, miss: s.miss, total: s.total, summary: s.summary },
      _raw: j
    };
  }

  function buildData() {
    var m = marks(), ids = {};
    var list = RAW.jobs.map(function (j) { ids[j.id] = 1; return toDash(j, m); });
    // jobs a visitor marked in an earlier week stay on their list
    Object.keys(m).forEach(function (id) {
      var x = m[id];
      if (!ids[id] && x && x.snap && ((x.status && x.status !== 'New' && x.status !== 'Skip') || x.notes)) list.push(toDash(Object.assign({}, x.snap, { _gone: true }), m));
    });
    return { jobs: list, statuses: STATUSES, chances: NC.BANDS, followDays: 7, lastRun: RAW.generatedAt, sources: RAW.sources,
      gemini: false, theme: '', sheetUrl: '', nextRefresh: RAW.nextRefresh };
  }

  function rescore() { window.DATA = buildData(); window.renderAll(); }

  /* ---------- stand-in for the Apps Script server ---------- */

  var server = {
    getDashboardData: function () { return loadJobs().then(buildData); },
    setJobField: function (key) {
      var j = (window.DATA.jobs || []).filter(function (x) { return x.key === key; })[0];
      if (!j) return false;
      var m = marks();
      if (j.status === 'New' && !j.notes) delete m[key];
      else m[key] = { status: j.status, notes: j.notes, changed: j.changed, history: j.history, snap: j._raw };
      saveMarks(m);
      return true;
    },
    hideCompany: function (company) {
      var m = marks(), n = 0, now = new Date().toISOString();
      (window.DATA.jobs || []).forEach(function (j) {
        if (j.company === company && j.status === 'New') { n++; m[j.key] = { status: 'Skip', notes: j.notes, changed: now, history: { Skip: now }, snap: j._raw }; }
      });
      saveMarks(m);
      return n;
    },
    setTheme: function () { return true; },
    refreshJobs: function () { return 'Jobs here refresh every Monday.'; },
    saveTailorDoc: function () { throw new Error('In the real NextChapter, this saves the CV tips as a Google Doc.'); },
    aiAnalyse: function () { throw new Error('AI notes are switched off in this demo.'); }
  };
  function runner(ok, fail) {
    var o = {};
    o.withSuccessHandler = function (f) { return runner(f, fail); };
    o.withFailureHandler = function (f) { return runner(ok, f); };
    Object.keys(server).forEach(function (n) {
      o[n] = function () {
        var args = arguments;
        Promise.resolve().then(function () { return server[n].apply(null, args); })
          .then(function (r) { if (ok) ok(r); }, function (e) { if (fail) fail(e); });
      };
    });
    return o;
  }
  window.google = { script: { run: runner(null, null) } };

  /* ---------- field chips, the note above the list ---------- */

  function fieldBar() {
    var bar = el('fieldbar');
    if (!bar || !window.DATA || !window.F) return;
    var cur = F.domain.length === 1 ? F.domain[0] : (F.domain.length ? 'many' : '');
    var cnt = {}, total = 0;
    DATA.jobs.forEach(function (j) { if (!j.gone) { cnt[j.domain] = (cnt[j.domain] || 0) + 1; total++; } });
    bar.innerHTML = '<button class="fchip" data-field="" aria-pressed="' + (!cur) + '">All jobs <span>' + total + '</span></button>' +
      NC.FIELDS.map(function (f) {
        return '<button class="fchip" data-field="' + h(f) + '" aria-pressed="' + (cur === f) + '">' + h(f) + ' <span>' + (cnt[f] || 0) + '</span></button>';
      }).join('');
  }

  function levelName(n) { return NC.LEVEL_NAMES[n] || ''; }
  function note() {
    var box = el('sampleNote');
    if (!box) return;
    if (!PROFILE) {
      box.innerHTML = '<div class="snote"><div class="t"><b>Sample chances.</b> Shown for a typical candidate in each field: 5 years’ experience, mid level, based in India. ' +
        '<b>To check accurately, add your CV.</b></div><button class="btn accent small" data-cv="open">Check my chances</button></div>';
    } else {
      var p = PROFILE;
      var bits = [p.field + (p.field2 ? ' and ' + p.field2 : ''), p.years != null ? p.years + ' years' : '', levelName(p.level) + ' level',
        p.country ? 'based in ' + p.country : '', p.relocate === 'yes' ? 'open to moving' : ''].filter(Boolean);
      box.innerHTML = '<div class="snote mine"><div class="t"><b>Chances for you:</b> ' + h(bits.join(' · ')) + '. Your details stay in this browser.</div>' +
        '<button class="btn accent small" data-score="open">Your score</button><button class="btn ghost small" data-cv="edit">Edit details</button>' +
        '<button class="linkbtn" data-forget="1">Forget me</button></div>';
    }
    var hb = el('cvBtn');
    if (hb) { hb.textContent = PROFILE ? 'Your score' : 'Check my chances'; hb.setAttribute('data-' + (PROFILE ? 'score' : 'cv'), 'open'); hb.removeAttribute('data-' + (PROFILE ? 'cv' : 'score')); }
  }

  function extras() {
    fieldBar(); note();
    var m = el('meta');
    if (m && RAW) {
      var d = new Date(RAW.generatedAt), nx = RAW.nextRefresh ? new Date(RAW.nextRefresh) : null;
      var fmt = function (x) { return x.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
      m.textContent = 'Real jobs, refreshed ' + fmt(d) + (nx ? ' · next ' + fmt(nx) : '') + ' · ' + RAW.jobs.length + ' jobs';
    }
  }

  /* ---------- reading a CV file ---------- */

  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script'); s.src = src; s.onload = function () { res(); }; s.onerror = function () { rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function pdfText(buf) {
    return import(new URL('vendor/pdf.min.js', document.baseURI).href).then(function (pdfjs) {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', document.baseURI).href;
      return pdfjs.getDocument({ data: buf, isEvalSupported: false, disableFontFace: true }).promise;
    }).then(function (pdf) {
      var n = Math.min(pdf.numPages, 8), jobs = [];
      for (var i = 1; i <= n; i++) {
        jobs.push(pdf.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          return tc.items.map(function (it) { return (it.str || '') + (it.hasEOL ? '\n' : ' '); }).join('');
        }));
      }
      return Promise.all(jobs).then(function (pages) { return { text: pages.join('\n'), what: pdf.numPages + ' page' + (pdf.numPages === 1 ? '' : 's') }; });
    });
  }
  function docxText(buf) {
    return loadScript('vendor/mammoth.browser.min.js').then(function () {
      return window.mammoth.extractRawText({ arrayBuffer: buf });
    }).then(function (r) { return { text: r.value || '', what: 'your Word file' }; });
  }
  function readFile(file) {
    var name = (file.name || '').toLowerCase();
    if (file.size > 8 * 1024 * 1024) return Promise.reject(new Error('That file is over 8 MB. Try a smaller PDF, or paste the text.'));
    if (/\.(txt|md|text)$/.test(name) || /^text\//.test(file.type)) return file.text().then(function (t) { return { text: t, what: 'your text file' }; });
    return file.arrayBuffer().then(function (buf) {
      if (/\.pdf$/.test(name) || file.type === 'application/pdf') return pdfText(new Uint8Array(buf));
      if (/\.docx$/.test(name)) return docxText(buf);
      throw new Error('Please use a PDF, a Word (.docx) file or plain text. Older .doc files can’t be read here: paste the text instead.');
    });
  }

  /* ---------- "Check my chances" ---------- */

  function dlgOpen(d) { if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', ''); }
  function dlgClose(d) { if (d.close) d.close(); else d.removeAttribute('open'); }

  function stepOne(msg) {
    var b = el('cvBody');
    b.innerHTML = '<div class="dhead"><h2>Check my chances</h2><button class="btn small" data-close="cvDlg">Close</button></div>' +
      '<p class="lead">Add your CV and all ' + (RAW ? RAW.jobs.length : 70) + ' jobs are scored for you: how well each one matches, your chance of hearing back, why you fit and what’s missing.</p>' +
      '<p class="priv"><b>Private by design.</b> Your CV is read inside this browser. It is never uploaded or stored anywhere.</p>' +
      '<label class="drop" for="cvFile"><input type="file" id="cvFile" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain">' +
      '<b>Choose your CV</b><span>PDF, Word (.docx) or a text file</span></label>' +
      '<div class="or"><span>or paste it</span></div>' +
      '<label class="sr" for="cvText">Your CV text</label><textarea id="cvText" class="field" rows="6" placeholder="Paste your CV text here"></textarea>' +
      '<div class="drow"><button class="btn accent" id="cvRead">Read my CV</button><button class="linkbtn" id="cvSkip">No CV handy? Answer a few questions instead</button></div>' +
      '<p class="err" id="cvErr" role="alert">' + h(msg || '') + '</p>';
  }

  function fieldOptions(sel, blank) {
    return (blank ? '<option value="">' + blank + '</option>' : '') + NC.FIELDS.map(function (f) { return '<option' + (f === sel ? ' selected' : '') + '>' + h(f) + '</option>'; }).join('');
  }
  function countryOptions(sel) {
    var list = ['India'].concat(NC.COUNTRIES.filter(function (c) { return c !== 'India'; }).sort());
    if (sel && list.indexOf(sel) < 0) list.push(sel);
    return '<option value="">Choose</option>' + list.map(function (c) { return '<option' + (c === sel ? ' selected' : '') + '>' + h(c) + '</option>'; }).join('') + '<option value="Other"' + (sel === 'Other' ? ' selected' : '') + '>Somewhere else</option>';
  }
  function skillChips() {
    var box = el('pSkills');
    if (!box) return;
    box.innerHTML = DRAFT.skills.length ? DRAFT.skills.map(function (s, i) {
      return '<button type="button" class="schip" data-rm="' + i + '" aria-label="Remove ' + h(s) + '">' + h(s) + ' <span aria-hidden="true">×</span></button>';
    }).join('') : '<span class="note">No skills yet. Add a few below.</span>';
    var c = el('pSkillCount'); if (c) c.textContent = DRAFT.skills.length ? '(' + DRAFT.skills.length + ')' : '';
  }
  function stepTwo(found, fromCv) {
    DRAFT = found;
    var b = el('cvBody');
    var lv = LEVEL_OPTS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === DRAFT.level ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
    b.innerHTML = '<div class="dhead"><h2>' + (fromCv ? 'Check the details' : 'A few questions') + '</h2><button class="btn small" data-close="cvDlg">Close</button></div>' +
      '<p class="lead">' + (fromCv ? 'Read from ' + h(DRAFT.what || 'your CV') + '. Fix anything that’s off: these answers are what the scores use.' : 'Answer these and every job is scored for you.') + '</p>' +
      '<form id="pForm" class="pform" novalidate>' +
      '<label>Main field<select class="field" id="pField" required>' + fieldOptions(DRAFT.field, 'Choose') + '</select></label>' +
      '<label><span>Second field <span class="opt">(optional)</span></span><select class="field" id="pField2">' + fieldOptions(DRAFT.field2, 'None') + '</select></label>' +
      '<label>Years of experience<input class="field" id="pYears" type="number" min="0" max="45" inputmode="numeric" value="' + (DRAFT.years != null ? DRAFT.years : '') + '" required></label>' +
      '<label>Level<select class="field" id="pLevel">' + lv + '</select></label>' +
      '<label>Based in<select class="field" id="pCountry" required>' + countryOptions(DRAFT.country) + '</select></label>' +
      '<label>Open to moving abroad?<select class="field" id="pMove"><option value="no"' + (DRAFT.relocate !== 'yes' ? ' selected' : '') + '>No: my country or remote</option><option value="yes"' + (DRAFT.relocate === 'yes' ? ' selected' : '') + '>Yes, with visa sponsorship</option></select></label>' +
      '<label class="wide">Languages you work in<input class="field" id="pLangs" value="' + h(DRAFT.languages.map(cap).join(', ')) + '" placeholder="English, Hindi"></label>' +
      '<div class="wide"><div class="flab">Skills <span id="pSkillCount"></span> <span class="opt">tap one to remove it</span></div><div class="schips" id="pSkills"></div>' +
      '<div class="addrow"><label class="sr" for="pAdd">Add skills</label><input class="field" id="pAdd" list="skillList" placeholder="Add skills, separated by commas"><button type="button" class="btn small" id="pAddBtn">Add</button></div>' +
      '<datalist id="skillList">' + NC.SKILLS.map(function (s) { return '<option value="' + h(s.name) + '">'; }).join('') + '</datalist></div>' +
      '<label class="check wide"><input type="checkbox" id="pRemember"' + (ls(KEY_PROFILE) ? ' checked' : '') + '> Remember these answers on this device (your CV itself is never kept)</label>' +
      '<p class="err wide" id="pErr" role="alert"></p>' +
      '<div class="drow wide"><button class="btn accent" type="submit">Show my chances</button><button class="linkbtn" type="button" id="pBack">Back</button></div></form>';
    skillChips();
  }

  function addSkills(text) {
    String(text || '').split(/[,;\n]+/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (s) {
      var known = NC.skillsIn(s);
      var name = known.length ? known[0] : s.slice(0, 40);
      if (DRAFT.skills.map(function (x) { return x.toLowerCase(); }).indexOf(name.toLowerCase()) < 0) DRAFT.skills.push(name);
    });
    skillChips();
  }

  function readTyped(text, what) {
    text = String(text || '');
    if (text.replace(/\s/g, '').length < 80) throw new Error('That looks too short to be a CV. Paste the full text, or answer a few questions instead.');
    var r = NC.readCv(text);
    r.what = what; r.relocate = 'no';
    if (!r.skills.length) r.skills = [];
    return r;
  }

  function openCv(edit) {
    var d = el('cvDlg');
    if (edit && PROFILE) stepTwo(JSON.parse(JSON.stringify(PROFILE)), false);
    else stepOne();
    dlgOpen(d);
  }

  function saveProfile() {
    var err = el('pErr');
    var p = {
      field: el('pField').value, field2: el('pField2').value, years: el('pYears').value === '' ? null : Math.max(0, Math.min(45, parseInt(el('pYears').value, 10))),
      level: parseInt(el('pLevel').value, 10) || 2, country: el('pCountry').value, relocate: el('pMove').value,
      languages: el('pLangs').value.split(/[,;]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean),
      skills: DRAFT.skills.slice()
    };
    if (el('pAdd').value.trim()) { addSkills(el('pAdd').value); p.skills = DRAFT.skills.slice(); el('pAdd').value = ''; }
    if (p.field2 === p.field) p.field2 = '';
    var miss = [];
    if (!p.field) miss.push('your main field');
    if (p.years === null || isNaN(p.years)) miss.push('your years of experience');
    if (!p.country) miss.push('where you are based');
    if (miss.length) { err.textContent = 'Please add ' + words(miss) + '.'; return; }
    if (p.skills.length < 3) { err.textContent = 'Add at least 3 skills, so the match means something.'; return; }
    if (p.languages.indexOf('english') < 0) p.languages.push('english');
    PROFILE = p;
    ls(KEY_PROFILE, el('pRemember').checked ? JSON.stringify(p) : null);
    dlgClose(el('cvDlg'));
    rescore();
    openScore();
  }

  /* ---------- "Your score" ---------- */

  function openScore() {
    if (!PROFILE) { openCv(); return; }
    var J = DATA.jobs.filter(function (j) { return !j.gone; });
    var by = { 'Strong': 0, 'Good': 0, 'Stretch': 0, 'Long shot': 0 };
    J.forEach(function (j) { by[j.chance] = (by[j.chance] || 0) + 1; });
    var tiles = NC.BANDS.map(function (b) {
      return '<div class="tile"><b>' + by[b] + '</b><i class="badge b-' + b.split(' ')[0] + '">' + b + '</i></div>';
    }).join('');
    var fields = NC.FIELDS.map(function (f) {
      var L = J.filter(function (j) { return j.domain === f; });
      var good = L.filter(function (j) { return j.chance === 'Strong' || j.chance === 'Good'; }).length;
      return { f: f, n: L.length, good: good };
    }).filter(function (x) { return x.n; }).sort(function (a, b) { return b.good / b.n - a.good / a.n || b.good - a.good; });
    var ftab = '<div class="tblwrap"><table class="tbl"><thead><tr><th scope="col" style="width:38%">Field</th><th scope="col" style="width:24%">Strong or Good</th><th scope="col" style="width:38%">Share</th></tr></thead><tbody>' +
      fields.map(function (x) {
        var pc = Math.round(x.good / x.n * 100);
        return '<tr><td><b>' + h(x.f) + '</b>' + (x.f === PROFILE.field ? ' <span class="tag">your field</span>' : '') + '</td><td>' + x.good + ' of ' + x.n + '</td><td><div style="display:flex;gap:8px;align-items:center"><div class="bar" style="flex:1"><i style="width:' + pc + '%"></i></div><span>' + pc + '%</span></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    var order = { 'Strong': 0, 'Good': 1, 'Stretch': 2, 'Long shot': 3 };
    var top = J.slice().sort(function (a, b) { return order[a.chance] - order[b.chance] || b.score - a.score; }).slice(0, 3);
    var near = [PROFILE.field, PROFILE.field2].concat(NC.ADJACENT[PROFILE.field] || []);
    var missCount = {}, haveCount = {};
    J.forEach(function (j) {
      if (near.indexOf(j.domain) < 0) return;
      (j.fit.miss || []).forEach(function (s) { missCount[s] = (missCount[s] || 0) + 1; });
      (j.fit.have || []).forEach(function (s) { haveCount[s] = (haveCount[s] || 0) + 1; });
    });
    var rank = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }); };
    var miss = rank(missCount).slice(0, 8), have = rank(haveCount).slice(0, 8);
    var own = J.filter(function (j) { return j.domain === PROFILE.field; });
    var askT = 0, haveT = 0;
    own.forEach(function (j) { askT += j.fit.total; haveT += (j.fit.have || []).length; });
    var cov = askT ? Math.round(haveT / askT * 100) : 0;
    var b = '<div class="dhead"><h2>Your score</h2><button class="btn small" data-close="scoreDlg2">Close</button></div>' +
      '<p class="lead">How this week’s ' + J.length + ' jobs look for you. Strong and Good mean a realistic chance of hearing back.</p>' +
      '<div class="tiles">' + tiles + '</div>' +
      (own.length ? '<p style="margin:0 0 4px">In <b>' + h(PROFILE.field) + '</b>, your skills cover <b>' + cov + '%</b> of what the ads ask for.</p>' : '') +
      '<h4>Your best bets</h4><div class="picks">' + top.map(function (j) {
        return '<button class="pick" data-open="' + h(j.key) + '"><span class="badge b-' + j.chance.split(' ')[0] + '">' + h(j.chance) + '</span><b>' + h(j.title) + '</b><span class="c">' + h([j.company, j.location].filter(Boolean).join(' · ')) + '</span></button>';
      }).join('') + '</div>' +
      '<h4>Fields that fit you</h4>' + ftab +
      (miss.length ? '<h4>Skills that would open the most doors</h4><p class="lead">Asked for in jobs near your field, but not in your skills. Add them to your CV only if true; otherwise they’re worth learning.</p><div class="schips static">' +
        miss.map(function (s) { return '<span class="schip">' + h(s) + ' <em>' + missCount[s] + '</em></span>'; }).join('') + '</div>' : '') +
      (have.length ? '<h4>Your skills most in demand</h4><div class="schips static">' + have.map(function (s) { return '<span class="schip ok">' + h(s) + ' <em>' + haveCount[s] + '</em></span>'; }).join('') + '</div>' : '') +
      '<p class="note" style="margin-top:16px">Estimates from simple, open rules about each ad and your answers. No employer sees them, and they can’t predict any employer’s decision.</p>' +
      '<div class="drow"><button class="btn ghost small" data-cv="edit">Edit details</button></div>';
    el('scoreBody2').innerHTML = b;
    dlgOpen(el('scoreDlg2'));
  }

  /* ---------- events ---------- */

  document.addEventListener('click', function (e) {
    var t = e.target.closest('button, [data-field]');
    if (!t) return;
    if (t.matches('.fchip')) {
      var f = t.getAttribute('data-field');
      F.domain = f ? [f] : [];
      saveFilters(); renderFilters(); renderList(); fieldBar();
      return;
    }
    if (t.getAttribute('data-cv')) { if (el('scoreDlg2').open) dlgClose(el('scoreDlg2')); openCv(t.getAttribute('data-cv') === 'edit'); return; }
    if (t.getAttribute('data-score')) { openScore(); return; }
    if (t.getAttribute('data-close')) { dlgClose(el(t.getAttribute('data-close'))); return; }
    if (t.getAttribute('data-forget')) {
      if (t.getAttribute('data-sure') !== '1') {
        t.setAttribute('data-sure', '1'); t.textContent = 'Tap again to forget your details';
        setTimeout(function () { if (t.isConnected) { t.removeAttribute('data-sure'); t.textContent = 'Forget me'; } }, 5000);
        return;
      }
      PROFILE = null; ls(KEY_PROFILE, null); rescore(); toast('Done. Your details are gone from this browser.');
      return;
    }
    if (t.getAttribute('data-open')) {
      dlgClose(el('scoreDlg2'));
      SEL = t.getAttribute('data-open'); renderPanel(); renderList();
      var c = document.querySelector('[data-key="' + SEL + '"]'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' });
      return;
    }
    if (t.id === 'cvSkip') { stepTwo({ field: '', field2: '', years: null, level: 2, skills: [], country: '', languages: ['english'], relocate: 'no' }, false); return; }
    if (t.id === 'pBack') { stepOne(); return; }
    if (t.id === 'pAddBtn') { addSkills(el('pAdd').value); el('pAdd').value = ''; el('pAdd').focus(); return; }
    if (t.hasAttribute('data-rm')) { DRAFT.skills.splice(Number(t.getAttribute('data-rm')), 1); skillChips(); return; }
    if (t.id === 'cvRead') {
      var err = el('cvErr');
      try { stepTwo(readTyped(el('cvText').value, 'your pasted CV'), true); }
      catch (ex) { err.textContent = ex.message; }
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'cvFile' || !e.target.files || !e.target.files[0]) return;
    var err = el('cvErr'), file = e.target.files[0];
    err.textContent = 'Reading ' + file.name + '…';
    readFile(file).then(function (r) {
      if (r.text.replace(/\s/g, '').length < 80) throw new Error('No text could be read from this file (it may be a scanned image). Paste your CV text instead.');
      stepTwo(readTyped(r.text, r.what), true);
    }).catch(function (ex) { err.textContent = ex.message || String(ex); });
  });
  document.addEventListener('submit', function (e) {
    if (e.target.id === 'pForm') { e.preventDefault(); saveProfile(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'pAdd') { e.preventDefault(); addSkills(e.target.value); e.target.value = ''; }
  });

  window.NCS = { extras: extras, fieldBar: fieldBar, openCv: openCv, openScore: openScore, hasProfile: function () { return !!PROFILE; } };
})();
