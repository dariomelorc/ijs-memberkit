/* IJS Academy: ajustes de interface no Memberkit (github.com/dariomelorc/ijs-memberkit)
 *
 * 1) Atalho para a aula: ao clicar num produto que tem só 1 módulo e 1 aula
 *    (ex.: "Aula 5 — Processamento da gordura"), abre direto a aula, pulando a
 *    página do produto. Vale para os cartões do início, para o caminho no topo
 *    da aula e para qualquer outro link de produto. Ctrl/Cmd/clique do meio
 *    continuam abrindo a página do produto normalmente.
 * 2) Caminho no topo da aula sem repetição: esconde o item que repete um nome
 *    já mostrado antes (ex.: o módulo aparecendo duas vezes). O link continua
 *    na página, só invisível, porque o modo cinema usa ele.
 */
(function () {
  if (window.__ijsUi) return;
  window.__ijsUi = true;

  /* ---------- 1. Atalho para a aula ---------- */
  var KEY = 'ijs_ui_single_v3';
  var TTL_HIT = 24 * 3600 * 1000;   // produto de 1 aula: guarda por 24 h
  var TTL_MISS = 6 * 3600 * 1000;   // produto com várias aulas (ou sem acesso): 6 h
  var pending = {};

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }

  // Entrada guardada por produto: u = aula única ('' se não for), n = nome, c = nº de aulas
  function entry(pid) {
    var e = load()[pid];
    if (!e) return undefined;
    if (Date.now() - e.t > (e.u ? TTL_HIT : TTL_MISS)) return undefined;
    return e;
  }
  function cached(pid) { var e = entry(pid); return e ? e.u : undefined; }
  // Para PULAR a página do produto, só vale um registro recente: se uma aula foi adicionada
  // depois (ex.: Start 07/12), o produto deixa de ser "aula única" em no máximo 10 min.
  var FRESH = 10 * 60 * 1000;
  function freshEntry(pid) { var e = load()[pid]; return e && Date.now() - e.t < FRESH ? e : undefined; }

  // "/295663-aula-5-processamento-da-gordura" -> "295663"
  function productId(a) {
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-ijs-noskip')) return null;
    if (a.origin !== location.origin || a.hash) return null;
    var m = (a.getAttribute('data-ijs-orig') || a.pathname).match(/^\/(\d+)-[^\/]+\/?$/);
    return m ? m[1] : null;
  }

  // Lê a página do produto: nome, nº de aulas e (se tiver 1 módulo e 1 aula) o link da aula
  function probe(pid, path, force) {
    var e = force ? freshEntry(pid) : entry(pid);
    if (e) return Promise.resolve(e);
    if (pending[pid]) return pending[pid];
    pending[pid] = fetch(path, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (html) {
        var out = { u: '', n: '', c: 0, t: Date.now() };
        if (html) {
          var d = new DOMParser().parseFromString(html, 'text/html');
          var re = new RegExp('^/' + pid + '-[^/]+/\\d+-[^/?#]*$');
          var lessons = {};
          d.querySelectorAll('a[href]').forEach(function (a) {
            var h = a.getAttribute('href').replace(location.origin, '');
            if (re.test(h)) lessons[h] = 1;
          });
          var list = Object.keys(lessons);
          var sections = d.querySelectorAll('[id^="inner_section_"]').length;
          out.c = list.length;
          if (!list.length) { // grade de módulos: as aulas ficam nas páginas dos módulos
            var secs = {};
            d.querySelectorAll('a[href]').forEach(function (a) {
              var m = a.getAttribute('href').replace(location.origin, '').match(new RegExp('^/' + pid + '-[^/]+/sections/(\\d+)'));
              if (m) secs[m[1]] = 1;
            });
            out.c = Object.keys(secs).length;
          }
          out.n = (d.title || '').split(' · ')[0].trim();
          if (list.length === 1 && sections <= 1) out.u = list[0];
        }
        var c = load(); c[pid] = out; save(c);
        delete pending[pid];
        return out;
      })
      .catch(function () { delete pending[pid]; return { u: '', n: '', c: 0 }; });
    return pending[pid];
  }
  function lookup(pid, path) { return probe(pid, path).then(function (e) { return e.u; }); }

  function go(url) {
    if (window.Turbo && Turbo.visit) Turbo.visit(url); else location.href = url;
  }

  // Clique: se já sabemos a aula, troca o link antes do Turbo navegar.
  // Se ainda não sabemos, segura o clique, descobre e então navega.
  document.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    var a = ev.target.closest && ev.target.closest('a[href]');
    var pid = productId(a);
    if (!pid) return;
    var path = a.getAttribute('data-ijs-orig') || a.pathname; // endereço original do produto
    var fe = freshEntry(pid);
    if (fe && fe.u === '') { if (a.getAttribute('data-ijs-orig')) a.setAttribute('href', path); return; } // produto normal
    if (fe && fe.u) { if (!a.getAttribute('data-ijs-orig')) a.setAttribute('data-ijs-orig', path); a.setAttribute('href', fe.u); return; }
    ev.preventDefault();
    ev.stopImmediatePropagation();
    a.style.cursor = 'progress';
    probe(pid, path, true).then(function (e) {
      a.style.cursor = '';
      go(e.u || path);
    });
  }, true);

  // Ao passar o mouse / tocar / focar, já descobre (o clique fica instantâneo).
  function warm(ev) {
    var a = ev.target.closest && ev.target.closest('a[href]');
    var pid = productId(a);
    if (!pid) return;
    if (!a.getAttribute('data-ijs-orig')) a.setAttribute('data-ijs-orig', a.pathname);
    var orig = a.getAttribute('data-ijs-orig');
    probe(pid, orig, true).then(function (e) { a.setAttribute('href', e.u || orig); });
  }
  document.addEventListener('mouseover', warm, { passive: true });
  document.addEventListener('touchstart', warm, { passive: true });
  document.addEventListener('focusin', warm);

  /* ---------- 2. Caminho no topo da aula sem repetição ---------- */
  function dedupeBreadcrumb() {
    var book = document.querySelector('svg path[d^="M12 6.253"]');
    var bar = book && book.closest('div.flex.items-center.gap-1');
    if (!bar) return;
    var seen = {};
    bar.querySelectorAll(':scope > a').forEach(function (a) {
      var t = a.textContent.replace(/\s+/g, ' ').trim().toLowerCase();
      if (!t) return;
      if (seen[t]) {
        a.style.display = 'none';
        var prev = a.previousElementSibling; // a setinha ">" antes do item
        if (prev && prev.tagName !== 'A') prev.style.display = 'none';
      } else seen[t] = 1;
    });
  }

  /* ---------- 3. Início: "continue de onde parou" + "seu progresso" ----------
   * Textos em português; para alunos ES a tradução (ijs-idioma.js) troca pelo
   * dicionário. Cada texto fica num <span> próprio para casar com o dicionário.
   *  - Treinamento PT: cartões das categorias Módulos 1 a 7 do início
   *    (cada cartão tem a barra de % do aluno). Próxima aula = primeira não
   *    concluída depois da última concluída, na ordem da trilha.
   *  - Curso ES: % do cartão do curso + página do curso (módulos e aulas) +
   *    endereço nativo /continue (próxima aula do aluno).
   */
  var PT_CATS = ['67819', '67820', '67821', '67825', '67826', '64403', '67829'];
  var ES_COURSE = '299701';
  var PT_NAME = 'Treinamento LumiFat';
  var PT_FINAL = '/295691-encerramento-do-treinamento-e-certificacao-final';
  var heroSeq = 0;

  function uiLang() {
    try {
      var f = localStorage.getItem('ijs_ui_lang_force'); if (f) return f;
      var c = JSON.parse(localStorage.getItem('ijs_ui_lang_v1') || 'null'); if (c && c.lang) return c.lang;
    } catch (e) {}
    return document.documentElement.lang === 'es' ? 'es' : 'pt';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function getDoc(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      return r.text().then(function (h) { return { url: r.url.replace(location.origin, ''), doc: new DOMParser().parseFromString(h, 'text/html') }; });
    });
  }
  function pctOf(poster) {
    var b = poster && poster.querySelector('.bg-brand[style*="width"]');
    return b ? (parseFloat(b.style.width) || 0) : 0;
  }
  function splitTitle(t) { // "Aula 3 — Passo a passo…" -> ["Aula 3", "Passo a passo…"]
    t = (t || '').split(' · ')[0].trim();
    var m = t.match(/^(.{1,30}?)\s+[—–-]\s+(.+)$/);
    return m ? [m[1], m[2]] : ['', t];
  }
  function lessonTitle(doc) { // título da aula na página da aula (o <title> é o nome do produto)
    var h = doc.querySelector('.content__title');
    return (h ? h.textContent : doc.title.split(' · ')[0]).replace(/\s+/g, ' ').trim();
  }
  var accountCache = null;
  function account() { // nome e fuso horário de "Minha conta" (lidos uma vez por página)
    if (accountCache) return accountCache;
    return (accountCache = getDoc('/users/edit').then(function (r) {
      var i = r.doc.querySelector('input[name="user[full_name]"]');
      var z = r.doc.querySelector('[name="user[time_zone]"]');
      var parts = ((i && i.value) || '').trim().split(/\s+/);
      var n = parts[0] || '';
      if (/^dra?\.?$/i.test(n) && parts[1]) n = n + ' ' + parts[1];
      return { name: n, tz: (z && z.value) || '' };
    }).catch(function () { return { name: '', tz: '' }; }));
  }
  function firstName() { return account().then(function (a) { return a.name; }); }


  // Treinamento PT a partir dos cartões do início
  function ptData() {
    var items = [];
    document.querySelectorAll('h3').forEach(function (h) {
      var box = h.parentElement && h.parentElement.parentElement;
      var cat = box && box.querySelector('a[href*="/categories/"]');
      var m = cat && cat.getAttribute('href').match(/\/categories\/(\d+)/);
      if (!m || PT_CATS.indexOf(m[1]) < 0) return;
      var name = h.childNodes[0] ? h.childNodes[0].textContent.trim() : h.textContent.trim();
      var mod = splitTitle(name);
      var posters = box.querySelectorAll('.poster');
      posters.forEach(function (p, i) {
        var a = p.querySelector('a[href]');
        if (!a) return;
        items.push({ href: a.getAttribute('href').split('/').slice(0, 2).join('/'), pct: pctOf(p),
          img: (p.querySelector('img') || {}).src || '', modLabel: mod[0], modName: mod[1],
          modUrl: cat.getAttribute('href'), idx: i + 1, modTotal: posters.length, cat: m[1] });
      });
    });
    if (!items.length) return null;
    var done = items.filter(function (x) { return x.pct >= 100; }).length;
    var last = -1;
    items.forEach(function (x, i) { if (x.pct >= 100) last = i; });
    var next = null;
    for (var i = last + 1; i < items.length; i++) if (items[i].pct < 100) { next = items[i]; break; }
    if (!next) for (var j = 0; j < items.length; j++) if (items[j].pct < 100) { next = items[j]; break; }
    var data = { pt: true, course: PT_NAME, done: done, total: items.length, finished: !next, finalUrl: PT_FINAL };
    if (!next) return Promise.resolve(data);
    var modItems = items.filter(function (x) { return x.cat === next.cat; });
    data.modDone = modItems.filter(function (x) { return x.pct >= 100; }).length;
    data.modTotal = modItems.length;
    // /continue leva à próxima aula do produto (nos Casos, à aula certa dentro do caso)
    var pid = next.href.match(/^\/(\d+)/)[1];
    return Promise.all([getDoc(next.href + '/continue'), lookup(pid, next.href)]).then(function (rs) {
      var r = rs[0], single = !!rs[1];
      var product = r.doc.title.split(' · ')[0].trim();
      data.url = /\/\d+-[^/]+\/\d+-/.test(r.url) ? r.url : next.href;
      data.modLabel = next.modLabel; data.modName = next.modName; data.modUrl = next.modUrl;
      data.img = next.img;
      if (single) {
        // produto de 1 aula: o nome padronizado do produto ("Aula 3 — Passo a passo…")
        data.title = splitTitle(product)[1]; data.idx = next.idx; data.idxTotal = next.modTotal;
      } else {
        // produto de várias aulas (ex.: Caso 1): título da aula + nome do produto
        data.title = splitTitle(lessonTitle(r.doc))[1]; data.extra = product;
      }
      return data;
    });
  }

  // Qualquer curso (curso ES, Aulão, Workshops…): % do cartão, módulos da página do curso e /continue
  /* Estrutura de um curso: módulos e aulas na ordem. Funciona nos dois formatos do Memberkit:
   *  - lista: a página do curso traz os módulos (#inner_section_<id>) com as aulas dentro;
   *  - grade de módulos (curso antigo de Treinamentos): a página do curso traz só os cartões
   *    dos módulos (/sections/<id>) e as aulas ficam na página de cada módulo.
   * Guardada no navegador por 6 h (ijs_ui_struct_v1). */
  var STRUCT_KEY = 'ijs_ui_struct_v1', STRUCT_TTL = 6 * 3600 * 1000;
  function structure(pid, base, courseDoc) {
    try {
      var all = JSON.parse(localStorage.getItem(STRUCT_KEY) || '{}'), e = all[pid];
      if (e && Date.now() - e.t < STRUCT_TTL) return Promise.resolve(e);
    } catch (x) {}
    var reLesson = new RegExp('^/' + pid + '-[^/]+/(\\d+)-[^/?#]*$');
    function lessonIds(doc) {
      var ids = [];
      doc.querySelectorAll('a[href]').forEach(function (a) {
        var m = a.getAttribute('href').replace(location.origin, '').match(reLesson);
        if (m && ids.indexOf(m[1]) < 0) ids.push(m[1]);
      });
      return ids;
    }
    var cd = courseDoc, out = { name: cd.title.split(' · ')[0].trim(), sections: [], t: Date.now() };
    var blocks = cd.querySelectorAll('[id^="inner_section_"]');
    var job;
    if (blocks.length) {
      blocks.forEach(function (b) {
        var ids = [];
        b.querySelectorAll('li[data-id]').forEach(function (li) { ids.push(li.getAttribute('data-id')); });
        var h = b.querySelector('h2,h3,h4');
        var id = b.id.replace('inner_section_', '');
        out.sections.push({ id: id, name: h ? h.textContent.replace(/\s+/g, ' ').trim() : '', url: base + '#' + id, lessons: ids });
      });
      job = Promise.resolve();
    } else {
      var reSec = new RegExp('^/' + pid + '-[^/]+/sections/(\\d+)');
      var seen = {};
      cd.querySelectorAll('a[href]').forEach(function (a) {
        var h = a.getAttribute('href').replace(location.origin, ''), m = h.match(reSec);
        if (!m || seen[m[1]]) return;
        seen[m[1]] = 1;
        out.sections.push({ id: m[1], name: a.textContent.replace(/\s+/g, ' ').trim(), url: h, lessons: [] });
      });
      var k = 0;
      var worker = function () {
        if (k >= out.sections.length) return Promise.resolve();
        var sec = out.sections[k++];
        return getDoc(sec.url).then(function (r) {
          sec.lessons = lessonIds(r.doc);
          if (!sec.name) sec.name = r.doc.title.split(' · ')[0].trim();
        }).catch(function () {}).then(worker);
      };
      job = Promise.all([worker(), worker(), worker()]);
    }
    return job.then(function () {
      try { var all2 = JSON.parse(localStorage.getItem(STRUCT_KEY) || '{}'); all2[pid] = out; localStorage.setItem(STRUCT_KEY, JSON.stringify(all2)); } catch (x) {}
      return out;
    });
  }

  // Qualquer curso (curso ES, Aulão, Workshops, curso antigo…): % do cartão, estrutura do curso e /continue
  function courseData(pid) {
    var a = document.querySelector('a[href^="/' + pid + '-"]');
    var poster = a && a.closest('.poster');
    if (!poster) return null;
    var base = a.getAttribute('href').split('/').slice(0, 2).join('/');
    var pct = pctOf(poster);
    return Promise.all([getDoc(base), getDoc(base + '/continue')]).then(function (rs) {
      var ld = rs[1].doc, url = rs[1].url;
      return structure(pid, base, rs[0].doc).then(function (st) {
        var total = st.sections.reduce(function (n, x) { return n + x.lessons.length; }, 0) || 1;
        var data = { course: st.name, done: Math.round(pct * total / 100), total: total,
          finished: pct >= 100, finalUrl: base, img: (poster.querySelector('img') || {}).src || '' };
        var lm = url.match(/\/(\d+)-[^/]*$/);
        if (!lm || data.finished) return data;
        var sec = null, pos = -1;
        st.sections.some(function (x) { var i = x.lessons.indexOf(lm[1]); if (i >= 0) { sec = x; pos = i; return true; } return false; });
        var t = splitTitle(lessonTitle(ld));
        data.url = url; data.chip = t[0]; data.title = t[1];
        data.modLabel = '';
        if (sec && !sec.name) { // formato lista: o nome do módulo vem do caminho no topo da aula
          var crumb = ld.querySelector('a[href$="#' + sec.id + '"], a[href*="/sections/' + sec.id + '"]');
          if (crumb) sec.name = crumb.textContent.replace(/\s+/g, ' ').trim();
        }
        data.modName = (sec && sec.name && sec.name !== data.course) ? sec.name : '';
        data.modUrl = sec ? sec.url : base;
        if (sec) { data.idx = pos + 1; data.idxTotal = sec.lessons.length; data.modTotal = sec.lessons.length; data.modDone = pos; }
        return data;
      });
    });
  }

  var HERO_CSS = '#ijs-home{display:grid;gap:20px;margin:8px 0 28px;grid-template-columns:minmax(0,1fr)}' +
    '@media(min-width:1024px){#ijs-home{grid-template-columns:minmax(0,1fr) 340px}}' +
    '#ijs-home .ijs-hero{background:#14284f;color:#fff;border-radius:20px;padding:28px;display:flex;gap:24px;align-items:center;justify-content:space-between}' +
    '#ijs-home .ijs-eyebrow{font-size:12px;letter-spacing:.14em;text-transform:uppercase;opacity:.85;margin:0 0 10px}' +
    '#ijs-home .ijs-title{font-family:Georgia,"Times New Roman",serif;font-size:clamp(26px,3vw,38px);line-height:1.12;margin:0 0 12px;font-weight:500}' +
    '#ijs-home .ijs-meta{font-size:15px;opacity:.85;margin:0 0 22px}' +
    '#ijs-home .ijs-actions{display:flex;flex-wrap:wrap;gap:10px}' +
    '#ijs-home .ijs-btn{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:11px 22px;font-weight:600;font-size:15px;text-decoration:none}' +
    '#ijs-home .ijs-btn--light{background:#fff;color:#14284f}' +
    '#ijs-home .ijs-btn--ghost{border:1px solid rgba(255,255,255,.45);color:#fff}' +
    '#ijs-home .ijs-btn:hover{opacity:.9}' +
    '#ijs-home .ijs-cover{flex:none;width:170px;border-radius:14px;overflow:hidden;background:#22396b;display:block;position:relative}' +
    '#ijs-home .ijs-cover img{display:block;width:100%;aspect-ratio:600/840;object-fit:cover}' +
    '#ijs-home .ijs-cover .ijs-bar{position:absolute;left:10px;right:10px;bottom:10px;height:4px;border-radius:4px;background:rgba(255,255,255,.3)}' +
    '#ijs-home .ijs-cover .ijs-bar i{display:block;height:100%;border-radius:4px;background:#fff}' +
    '@media(max-width:639px){#ijs-home .ijs-hero{padding:22px}#ijs-home .ijs-cover{display:none}}' +
    '#ijs-home .ijs-prog{border-radius:20px;padding:24px;border-width:1px;border-style:solid}' +
    '#ijs-home .ijs-prog .ijs-eyebrow{opacity:.7}' +
    '#ijs-home .ijs-ring-row{display:flex;align-items:center;gap:18px;margin:6px 0 18px}' +
    '#ijs-home .ijs-ring{position:relative;width:92px;height:92px;flex:none}' +
    '#ijs-home .ijs-ring svg{width:92px;height:92px;transform:rotate(-90deg)}' +
    '#ijs-home .ijs-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:22px}' +
    '#ijs-home .ijs-ring-txt strong{display:block;font-size:16px}' +
    '#ijs-home .ijs-ring-txt span{font-size:14px;opacity:.75}' +
    '#ijs-home .ijs-hero,#ijs-home .ijs-prog{min-width:0}' +
    '#ijs-home .ijs-prog{position:relative}' +
    '#ijs-home .ijs-prog-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px}' +
    '#ijs-home .ijs-prog-head .ijs-eyebrow{margin:0}' +
    '#ijs-home .ijs-pick-btn{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;padding:6px 12px;border-radius:999px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;cursor:pointer;white-space:nowrap}' +
    '#ijs-home .ijs-pick-btn:hover{background:rgba(127,127,127,.1)}' +
    '#ijs-home .ijs-pick-btn[hidden],#ijs-home .ijs-pick-list[hidden]{display:none}' +
    '#ijs-home .ijs-pick-list{position:absolute;z-index:30;top:58px;left:16px;right:16px;max-height:340px;overflow-y:auto;border-radius:14px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,.18);border-width:1px;border-style:solid}' +
    '#ijs-home .ijs-pick-list h4{font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.6;margin:10px 10px 4px;font-weight:600}' +
    '#ijs-home .ijs-pick-list button{display:flex;width:100%;text-align:left;gap:8px;align-items:flex-start;font-size:14px;line-height:1.35;padding:8px 10px;border:0;border-radius:10px;background:transparent;color:inherit;cursor:pointer}' +
    '#ijs-home .ijs-pick-list button:hover{background:rgba(127,127,127,.12)}' +
    '#ijs-home .ijs-pick-list button i{flex:none;width:14px;font-style:normal;color:#2a52a8}' +
    '#ijs-home .ijs-pick-list button[aria-current] {font-weight:600}' +
    '#ijs-home .ijs-cert{border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.45;background:rgba(127,127,127,.1)}';

  function heroHtml(d, name) {
    var pct = d.total ? Math.round(d.done / d.total * 100) : 0;
    var C = 2 * Math.PI * 40, off = C * (1 - pct / 100);
    var hello = name ? '<span>Olá, ' + esc(name) + '</span> · ' : '';
    var left;
    if (d.finished) {
      left = '<div><p class="ijs-eyebrow">' + hello + '<span>' + (d.pt ? 'Treinamento concluído' : 'Curso concluído') + '</span></p>' +
        '<h2 class="ijs-title"><span>Parabéns, você concluiu todas as aulas!</span></h2>' +
        '<div class="ijs-actions"><a class="ijs-btn ijs-btn--light" href="' + esc(d.finalUrl) + '"><span>Ver certificado</span></a></div></div>';
    } else {
      var meta = [];
      if (d.modLabel) meta.push('<span>' + esc(d.modLabel) + '</span>');
      if (d.modName) meta.push('<span>' + esc(d.modName) + '</span>');
      if (d.extra) meta.push('<span>' + esc(d.extra) + '</span>');
      else if (d.idx > 0) meta.push('<span>Aula ' + d.idx + ' de ' + d.idxTotal + '</span>');
      var bar = d.modTotal ? Math.round((d.modDone || 0) / d.modTotal * 100) : 0;
      left = '<div><p class="ijs-eyebrow">' + hello + '<span>Continue de onde parou</span></p>' +
        '<h2 class="ijs-title">' + esc(d.title) + '</h2>' +
        '<p class="ijs-meta">' + meta.join(' · ') + '</p>' +
        '<div class="ijs-actions"><a class="ijs-btn ijs-btn--light" href="' + esc(d.url) + '">▶ <span>Continuar aula</span></a>' +
        '<a class="ijs-btn ijs-btn--ghost" href="' + esc(d.modUrl) + '"><span>Ver todas as aulas</span></a></div></div>' +
        (d.img ? '<a class="ijs-cover" href="' + esc(d.url) + '" aria-label="' + esc(d.title) + '"><img src="' + esc(d.img) + '" alt="">' +
          '<span class="ijs-bar"><i style="width:' + bar + '%"></i></span></a>' : '');
    }
    return '<div class="ijs-hero">' + left + '</div>' +
      '<div class="ijs-prog bg-card text-foreground border-border">' +
        '<div class="ijs-prog-head"><p class="ijs-eyebrow"><span>Seu progresso</span></p>' +
          '<button type="button" class="ijs-pick-btn" aria-expanded="false" hidden><span>Seus cursos</span> ▾</button></div>' +
        '<div class="ijs-pick-list bg-card text-foreground border-border" role="menu" hidden></div>' +
        '<div class="ijs-ring-row"><div class="ijs-ring"><svg viewBox="0 0 92 92">' +
          '<circle cx="46" cy="46" r="40" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="9"/>' +
          '<circle cx="46" cy="46" r="40" fill="none" stroke="#2a52a8" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
          '</svg><b>' + pct + '%</b></div>' +
          '<div class="ijs-ring-txt"><strong>' + esc(d.course) + '</strong><span>' + d.done + ' de ' + d.total + ' aulas concluídas</span></div></div>' +
        '<div class="ijs-cert">🎓 <span>Seu certificado é liberado automaticamente ao concluir 100% das aulas.</span></div>' +
      '</div>';
  }

  /* Seletor de curso: "auto", "pt" (Treinamento, Módulos 1 a 7) ou o ID do produto.
   * A escolha fica no navegador; se o curso escolhido não estiver no início, volta ao automático. */
  var PICK_KEY = 'ijs_ui_progress_course';
  function getPick() { try { return localStorage.getItem(PICK_KEY) || 'auto'; } catch (e) { return 'auto'; } }
  function setPick(v) { try { if (v === 'auto') localStorage.removeItem(PICK_KEY); else localStorage.setItem(PICK_KEY, v); } catch (e) {} }

  function hasPoster(pid) { return !!document.querySelector('a[href^="/' + pid + '-"]'); }
  function chooseJob() {
    var pick = getPick();
    if (pick === 'pt') { var p = ptData(); if (p) return { key: 'pt', job: p }; }
    else if (pick !== 'auto' && hasPoster(pick)) return { key: pick, job: courseData(pick) };
    var hasEs = hasPoster(ES_COURSE);
    if (uiLang() === 'es' && hasEs) return { key: 'auto', job: courseData(ES_COURSE) };
    var pt = ptData();
    if (pt) return { key: 'auto', job: pt };
    if (hasEs) return { key: 'auto', job: courseData(ES_COURSE) };
    // Sem Treinamento PT nem curso ES (ex.: aluno só com Casos ES e Start):
    // mostra o primeiro curso com 2 ou mais aulas, na ordem do início
    return { key: 'auto', job: firstMultiCourse().then(function (pid) { return pid ? courseData(pid) : null; }) };
  }

  // Produtos do início fora do Treinamento PT, na ordem da página: [{pid, path}]
  function otherProducts() {
    var out = [], seen = {};
    document.querySelectorAll('h3').forEach(function (h) {
      var box = h.parentElement && h.parentElement.parentElement;
      var cat = box && box.querySelector('a[href*="/categories/"]');
      var m = cat && cat.getAttribute('href').match(/\/categories\/(\d+)/);
      if (!m || PT_CATS.indexOf(m[1]) >= 0) return;
      box.querySelectorAll('.poster a[href]').forEach(function (a) {
        var pid = productId(a);
        if (pid && !seen[pid]) { seen[pid] = 1; out.push({ pid: pid, path: a.getAttribute('data-ijs-orig') || a.pathname }); }
      });
    });
    return out;
  }
  function hasPtTrail() {
    var found = false;
    document.querySelectorAll('h3').forEach(function (h) {
      var box = h.parentElement && h.parentElement.parentElement;
      var cat = box && box.querySelector('a[href*="/categories/"]');
      var m = cat && cat.getAttribute('href').match(/\/categories\/(\d+)/);
      if (m && PT_CATS.indexOf(m[1]) >= 0 && box.querySelector('.poster a[href]')) found = true;
    });
    return found;
  }
  // Lê os produtos um a um e para no primeiro com 2 ou mais aulas (resultado guardado no navegador)
  function firstMultiCourse() {
    var list = otherProducts(), i = 0;
    function next() {
      if (i >= list.length) return Promise.resolve(null);
      var it = list[i++];
      return probe(it.pid, it.path).then(function (e) { return e && e.c >= 2 ? it.pid : next(); });
    }
    return next();
  }

  // Cursos do início que o aluno pode escolher: o Treinamento (um item) + produtos com 2 ou mais aulas
  function courseOptions() {
    var groups = [], hasPt = false;
    document.querySelectorAll('h3').forEach(function (h) {
      var box = h.parentElement && h.parentElement.parentElement;
      var cat = box && box.querySelector('a[href*="/categories/"]');
      var m = cat && cat.getAttribute('href').match(/\/categories\/(\d+)/);
      if (!m) return;
      if (PT_CATS.indexOf(m[1]) >= 0) { if (box.querySelector('.poster a[href]')) hasPt = true; return; } // fileira vazia = aluno sem o Treinamento
      var name = (h.childNodes[0] ? h.childNodes[0].textContent : h.textContent).trim();
      var items = [];
      box.querySelectorAll('.poster a[href]').forEach(function (a) {
        var pid = productId(a);
        if (pid && items.indexOf(pid) < 0) items.push(pid);
      });
      if (items.length) groups.push({ name: name, items: items, paths: items.map(function (pid) {
        var a = box.querySelector('a[href^="/' + pid + '-"]'); return a.getAttribute('data-ijs-orig') || a.pathname; }) });
    });
    // lê as páginas dos produtos (3 por vez; o resultado fica guardado no navegador)
    var jobs = [];
    groups.forEach(function (g) { g.items.forEach(function (pid, i) { jobs.push([pid, g.paths[i]]); }); });
    var info = {}, k = 0;
    function worker() {
      if (k >= jobs.length) return Promise.resolve();
      var j = jobs[k++];
      return probe(j[0], j[1]).then(function (e) { info[j[0]] = e; return worker(); });
    }
    return Promise.all([worker(), worker(), worker()]).then(function () {
      var out = [];
      groups.forEach(function (g) {
        var opts = g.items.filter(function (pid) { return info[pid] && info[pid].c >= 2; })
          .map(function (pid) { return { v: pid, t: info[pid].n || pid }; });
        if (opts.length) out.push({ name: g.name, opts: opts });
      });
      return { hasPt: hasPt, groups: out };
    });
  }

  var pickDocBound = false;
  function closePickers() {
    document.querySelectorAll('#ijs-home .ijs-pick-list').forEach(function (l) { l.hidden = true; });
    document.querySelectorAll('#ijs-home .ijs-pick-btn').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }
  function fillPicker(box, key) {
    if (!pickDocBound) {
      pickDocBound = true;
      document.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('.ijs-pick-list,.ijs-pick-btn')) closePickers(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePickers(); });
    }
    courseOptions().then(function (o) {
      var btn = box.querySelector('.ijs-pick-btn'), list = box.querySelector('.ijs-pick-list');
      if (!btn || !list || !document.body.contains(box)) return;
      var count = (o.hasPt ? 1 : 0) + o.groups.reduce(function (n, g) { return n + g.opts.length; }, 0);
      if (count < 2) return; // um curso só: sem lista
      function item(v, t) {
        var cur = v === key;
        return '<button type="button" role="menuitem" data-v="' + esc(v) + '"' + (cur ? ' aria-current="true"' : '') + '><i>' + (cur ? '✓' : '') + '</i><span>' + esc(t) + '</span></button>';
      }
      var html = item('auto', 'Automático');
      if (o.hasPt) html += item('pt', 'Treinamento LumiFat (Módulos 1 a 7)');
      o.groups.forEach(function (g) {
        html += '<h4>' + esc(g.name) + '</h4>' + g.opts.map(function (x) { return item(x.v, x.t); }).join('');
      });
      list.innerHTML = html;
      btn.hidden = false;
      btn.addEventListener('click', function () {
        var open = list.hidden;
        closePickers();
        list.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      list.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button[data-v]');
        if (!b) return;
        closePickers();
        if (b.getAttribute('data-v') === key) return;
        setPick(b.getAttribute('data-v'));
        box.style.opacity = '.55';
        renderHero(true);
      });
    }).catch(function (e) { if (window.console) console.warn('[ijs-ui] cursos', e); });
  }

  function renderHero(replace) {
    if (location.pathname !== '/') return;
    var rows = document.querySelector('main#main > div.overflow-x-clip');
    if (!rows || (!replace && document.getElementById('ijs-home'))) return;
    var seq = ++heroSeq;
    var choice = chooseJob();
    if (!choice || !choice.job) {
      if (getPick() !== 'auto') { setPick('auto'); if (replace) renderHero(true); }
      return;
    }
    Promise.all([choice.job, firstName()]).then(function (res) {
      if (seq !== heroSeq) return;
      var old = document.getElementById('ijs-home');
      if (old && !replace) return;
      var d = res[0]; if (!d) return;
      var target = document.querySelector('main#main > div.overflow-x-clip');
      if (!target) return;
      if (!document.getElementById('ijs-home-css')) {
        var st = document.createElement('style'); st.id = 'ijs-home-css'; st.textContent = HERO_CSS;
        document.head.appendChild(st);
      }
      var box = document.createElement('section');
      box.id = 'ijs-home';
      box.innerHTML = heroHtml(d, res[1]);
      var liveBar = document.getElementById('ijs-live'); // faixa de ao vivo fica acima do banner
      if (old) old.replaceWith(box); else target.insertBefore(box, liveBar ? liveBar.nextSibling : target.firstChild);
      fillPicker(box, choice.key);
    }).catch(function (e) { if (window.console) console.warn('[ijs-ui] início', e); });
  }

  /* ---------- 4. Encontros ao vivo ----------
   * Cadastro: Configurações → aba "Ao vivo" (só admin). Os encontros ficam salvos no campo head
   * do Memberkit, num bloco próprio:  <script>window.IJS_LIVE=[...]</script>
   *   { p: ID do produto, s: início "2026-12-09T19:00-03:00", h: duração em horas, l: link (opcional), t: título }
   * Início do aluno: faixa fina acima do banner com o próximo encontro dos produtos que ele tem
   * (o aluno só vê no início os produtos a que tem acesso). Some quando o encontro termina. */
  var LIVE_CATS = ['62882'];              // categorias oferecidas no cadastro (Workshops)
  var LIVE_START = '<!-- IJS-AO-VIVO:INICIO (editado em Configurações → Ao vivo) -->';
  var LIVE_END = '<!-- IJS-AO-VIVO:FIM -->';
  var LIVE_HASH = '#ijs-ao-vivo';

  function liveList() {
    var arr = Array.isArray(window.IJS_LIVE) ? window.IJS_LIVE : [];
    return arr.filter(function (e) { return e && e.p && e.s && !isNaN(new Date(e.s)); });
  }
  function liveEnd(e) { return new Date(new Date(e.s).getTime() + (Number(e.h) || 2) * 3600 * 1000); }
  // Fusos oferecidos no cadastro. O horário aparece exatamente como cadastrado, com o rótulo do fuso.
  var LIVE_ZONES = [ // país — capital (Brasil primeiro, que é o padrão; depois em ordem alfabética)
    ['America/Sao_Paulo', 'Brasil — Brasília'],
    ['America/Argentina/Buenos_Aires', 'Argentina — Buenos Aires'],
    ['America/La_Paz', 'Bolívia — La Paz'],
    ['America/Santiago', 'Chile — Santiago'],
    ['America/Bogota', 'Colômbia — Bogotá'],
    ['America/Costa_Rica', 'Costa Rica — San José'],
    ['America/Havana', 'Cuba — Havana'],
    ['America/El_Salvador', 'El Salvador — San Salvador'],
    ['America/Guayaquil', 'Equador — Quito'],
    ['America/Guatemala', 'Guatemala — Cidade da Guatemala'],
    ['America/Port-au-Prince', 'Haiti — Porto Príncipe'],
    ['America/Tegucigalpa', 'Honduras — Tegucigalpa'],
    ['America/Mexico_City', 'México — Cidade do México'],
    ['America/Managua', 'Nicarágua — Manágua'],
    ['America/Panama', 'Panamá — Cidade do Panamá'],
    ['America/Asuncion', 'Paraguai — Assunção'],
    ['America/Lima', 'Peru — Lima'],
    ['America/Puerto_Rico', 'Porto Rico — San Juan'],
    ['America/Santo_Domingo', 'República Dominicana — Santo Domingo'],
    ['America/Montevideo', 'Uruguai — Montevidéu'],
    ['America/Caracas', 'Venezuela — Caracas'],
    ['Europe/Madrid', 'Espanha — Madri']
  ];
  function zoneLabel(z) { for (var i = 0; i < LIVE_ZONES.length; i++) if (LIVE_ZONES[i][0] === z) return LIVE_ZONES[i][1]; return 'Brasília'; }
  function zoneOffset(z, dateStr, timeStr) { // "-06:00" do fuso z naquela data (considera horário de verão)
    try {
      var guess = new Date(dateStr + 'T' + timeStr + ':00Z');
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'longOffset' }).formatToParts(guess);
      var tzp = parts.filter(function (p) { return p.type === 'timeZoneName'; })[0];
      var m = tzp && tzp.value.match(/GMT([+-]\d{2}):?(\d{2})?/);
      if (m) return m[1] + ':' + (m[2] || '00');
      if (tzp && tzp.value === 'GMT') return '+00:00';
    } catch (x) {}
    return '-03:00';
  }
  function fmtLive(d, lang, z) { // data/hora no fuso do encontro (z), sem converter para o fuso do aluno
    var o = { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: z || 'America/Sao_Paulo' };
    try { return new Intl.DateTimeFormat(lang === 'es' ? 'es' : 'pt-BR', o).format(d); } catch (x) { return d.toLocaleString(); }
  }

  function gcalUrl(e) {
    var z = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var q = 'action=TEMPLATE&text=' + encodeURIComponent(e.t || 'Encontro ao vivo') +
      '&dates=' + z(new Date(e.s)) + '/' + z(liveEnd(e)) +
      '&details=' + encodeURIComponent((e.l ? e.l + '\n\n' : '') + location.origin) +
      (e.l ? '&location=' + encodeURIComponent(e.l) : '');
    return 'https://calendar.google.com/calendar/render?' + q;
  }
  // Arquivo .ics entregue pelo Cloudflare Worker "ijs-agenda" (pasta agenda/ do projeto), com o
  // cabeçalho text/calendar: no iPhone abre direto "Adicionar ao Calendário"; no computador, o
  // Calendário/Outlook. O Worker só gera encontros que existem na lista da aba "Ao vivo".
  var ICS_WORKER = 'https://ijs-agenda.dmrx-cfo.workers.dev/';
  function icsUrl(e) { return ICS_WORKER + '?p=' + encodeURIComponent(e.p) + '&s=' + encodeURIComponent(e.s); }


  var LIVE_CSS = '#ijs-live{margin:8px 0 14px;border-radius:14px;border-width:1px;border-style:solid;font-size:14px}' +
    '#ijs-live .ijs-live-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 16px}' +
    '#ijs-live .ijs-live-row+.ijs-live-row{border-top:1px solid rgba(127,127,127,.18)}' +
    '#ijs-live .ijs-live-tag{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#c0262d}' +
    '#ijs-live .ijs-live-tag i{width:8px;height:8px;border-radius:50%;background:#e0353d;display:inline-block}' +
    '#ijs-live .ijs-live-now i{animation:ijsPulse 1.2s ease-in-out infinite}' +
    '@keyframes ijsPulse{50%{opacity:.25}}' +
    '#ijs-live .ijs-live-when{font-weight:600}' +
    '#ijs-live .ijs-live-title{flex:1 1 220px;min-width:0;opacity:.85}' +
    '#ijs-live .ijs-live-acts{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
    '#ijs-live a.ijs-live-btn,#ijs-live button.ijs-live-btn{font-size:13px;font-weight:600;padding:5px 12px;border-radius:999px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;text-decoration:none;cursor:pointer;white-space:nowrap}' +
    '#ijs-live a.ijs-live-btn--main{background:#14284f;border-color:#14284f;color:#fff}' +
    '#ijs-live .ijs-live-btn:hover{opacity:.85}' +
    '#ijs-live .ijs-live-cal{position:relative}' +
    '#ijs-live .ijs-live-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:30;min-width:190px;padding:6px;border-radius:12px;border-width:1px;border-style:solid;box-shadow:0 12px 28px rgba(0,0,0,.16)}' +
    '#ijs-live .ijs-live-menu[hidden],#ijs-live .ijs-live-more[hidden]{display:none}' +
    '#ijs-live .ijs-live-menu a{display:block;padding:8px 10px;border-radius:8px;color:inherit;text-decoration:none}' +
    '#ijs-live .ijs-live-menu a:hover{background:rgba(127,127,127,.12)}';

  function liveRow(e, lang, now) {
    var start = new Date(e.s), end = liveEnd(e), live = now >= start && now < end;
    var open = e.l && now >= new Date(start.getTime() - 3600 * 1000) && now < end; // sala: a partir de 1 h antes
    return '<div class="ijs-live-row">' +
      '<span class="ijs-live-tag' + (live ? ' ijs-live-now' : '') + '"><i></i><span>' + (live ? 'Acontecendo agora' : 'Ao vivo') + '</span></span>' +
      '<span class="ijs-live-when" data-ijs-notranslate>' + esc(fmtLive(start, lang, e.z)) + '</span>' +
      '<span class="ijs-live-title">' + esc(e.t || '') + '</span>' +
      '<span class="ijs-live-acts">' +
        (open ? '<a class="ijs-live-btn ijs-live-btn--main" href="' + esc(e.l) + '" target="_blank" rel="noopener"><span>Entrar na sala</span></a>' : '') +
        '<span class="ijs-live-cal"><button type="button" class="ijs-live-btn" data-ijs-cal>📅 <span>Adicionar à agenda</span></button>' +
          '<span class="ijs-live-menu bg-card text-foreground border-border" hidden>' +
            '<a href="' + esc(gcalUrl(e)) + '" target="_blank" rel="noopener"><span>Google Agenda</span></a>' +
            '<a href="' + esc(icsUrl(e)) + '"><span>Apple / Outlook (.ics)</span></a>' +
          '</span></span>' +
      '</span></div>';
  }

  function renderLive() {
    if (location.pathname !== '/') return;
    var rows = document.querySelector('main#main > div.overflow-x-clip');
    if (!rows || document.getElementById('ijs-live')) return;
    var now = new Date();
    var list = liveList().filter(function (e) { return liveEnd(e) > now && hasPoster(e.p); })
      .sort(function (a, b) { return new Date(a.s) - new Date(b.s); });
    if (!list.length) return;
    drawLive(list, now);
  }
  function drawLive(list, now) {
    var rows = document.querySelector('main#main > div.overflow-x-clip');
    if (!rows || document.getElementById('ijs-live')) return;
    if (!document.getElementById('ijs-live-css')) {
      var st = document.createElement('style'); st.id = 'ijs-live-css'; st.textContent = LIVE_CSS; document.head.appendChild(st);
    }
    var lang = uiLang();
    var box = document.createElement('section');
    box.id = 'ijs-live';
    box.className = 'bg-card text-foreground border-border';
    var more = list.length - 1;
    box.innerHTML = liveRow(list[0], lang, now).replace('</span></div>', '</span>' + (more ? '<button type="button" class="ijs-live-btn" data-ijs-more><span>+' + more + (more === 1 ? ' encontro' : ' encontros') + '</span></button>' : '') + '</div>') +
      (more ? '<div class="ijs-live-more" hidden>' + list.slice(1).map(function (e) { return liveRow(e, lang, now); }).join('') + '</div>' : '');
    var hero = document.getElementById('ijs-home');
    rows.insertBefore(box, hero || rows.firstChild); // sempre acima do banner
    box.addEventListener('click', function (ev) {
      var cal = ev.target.closest('[data-ijs-cal]'), mo = ev.target.closest('[data-ijs-more]');
      if (cal) {
        var m = cal.parentElement.querySelector('.ijs-live-menu'), was = m.hidden;
        box.querySelectorAll('.ijs-live-menu').forEach(function (x) { x.hidden = true; });
        m.hidden = !was;
      } else if (mo) {
        var mr = box.querySelector('.ijs-live-more'); mr.hidden = !mr.hidden;
      } else if (!ev.target.closest('.ijs-live-menu')) {
        box.querySelectorAll('.ijs-live-menu').forEach(function (x) { x.hidden = true; });
      }
    });
  }

  /* Configurações → aba "Ao vivo" (só para admin; a página de configurações já é só do admin) */
  function liveFromHead(v) {
    var i = v.indexOf(LIVE_START), j = v.indexOf(LIVE_END);
    if (i < 0 || j < 0) return [];
    var m = v.slice(i, j).match(/window\.IJS_LIVE\s*=\s*(\[[\s\S]*?\]);/);
    try { return m ? JSON.parse(m[1]) : []; } catch (x) { return []; }
  }
  function liveSort(arr) { return arr.slice().sort(function (a, b) { return new Date(a.s) - new Date(b.s); }); }
  function serverHead() { // campo head como está gravado no servidor agora
    return fetch('/settings/academy/edit', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.text(); })
      .then(function (h) {
        var t = new DOMParser().parseFromString(h, 'text/html').querySelector('textarea[name*="layout_head_html"]');
        return t ? t.value : null;
      }).catch(function () { return null; });
  }
  function liveToHead(v, list) {
    var json = JSON.stringify(list).replace(/</g, '\\u003c');
    var block = LIVE_START + '\n<script>window.IJS_LIVE=' + json + ';</script>\n' + LIVE_END;
    var i = v.indexOf(LIVE_START), j = v.indexOf(LIVE_END);
    if (i >= 0 && j > i) return v.slice(0, i) + block + v.slice(j + LIVE_END.length);
    return v.replace(/\s*$/, '') + '\n' + block + '\n';
  }
  function liveProducts() { // produtos das categorias de ao vivo, lidos do início
    return getDoc('/').then(function (r) {
      var out = [];
      r.doc.querySelectorAll('h3').forEach(function (h) {
        var box = h.parentElement && h.parentElement.parentElement;
        var cat = box && box.querySelector('a[href*="/categories/"]');
        var m = cat && cat.getAttribute('href').match(/\/categories\/(\d+)/);
        if (!m || LIVE_CATS.indexOf(m[1]) < 0) return;
        box.querySelectorAll('.poster a[href]').forEach(function (a) {
          var mm = a.getAttribute('href').match(/^\/(\d+)-[^/#?]+/);
          if (mm && !out.some(function (x) { return x.p === mm[1]; })) out.push({ p: mm[1], path: mm[0] });
        });
      });
      var k = 0;
      function worker() {
        if (k >= out.length) return Promise.resolve();
        var it = out[k++];
        return probe(it.p, it.path).then(function (e) { it.n = e.n || it.path; }).then(worker);
      }
      return Promise.all([worker(), worker(), worker()]).then(function () { return out; });
    });
  }

  var LIVE_ADMIN_CSS = '#ijs-live-admin{max-width:860px;padding:24px 0 48px}' +
    '#ijs-live-admin h2{font-size:20px;font-weight:600;margin:0 0 4px}' +
    '#ijs-live-admin p.ijs-sub{opacity:.7;margin:0 0 20px;font-size:14px}' +
    '#ijs-live-admin .ijs-card{border-width:1px;border-style:solid;border-radius:14px;padding:18px;margin-bottom:18px}' +
    '#ijs-live-admin .ijs-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))}' +
    '#ijs-live-admin label{display:block;font-size:13px;font-weight:600}' +
    '#ijs-live-admin label span{display:block;margin-bottom:4px}' +
    '#ijs-live-admin input,#ijs-live-admin select{width:100%;padding:8px 10px;border-radius:8px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;font-size:14px}' +
    '#ijs-live-admin select option{color:#111;background:#fff}' +
    '#ijs-live-admin .ijs-span2{grid-column:1/-1}' +
    '#ijs-live-admin .ijs-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}' +
    '#ijs-live-admin button{padding:8px 16px;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit}' +
    '#ijs-live-admin button.ijs-primary{background:#14284f;border-color:#14284f;color:#fff}' +
    '#ijs-live-admin table{width:100%;border-collapse:collapse;font-size:14px}' +
    '#ijs-live-admin th,#ijs-live-admin td{text-align:left;padding:8px 6px;border-bottom:1px solid rgba(127,127,127,.18);vertical-align:top}' +
    '#ijs-live-admin th{font-size:12px;opacity:.7;font-weight:600}' +
    '#ijs-live-admin .ijs-past{opacity:.5}' +
    '#ijs-live-admin .ijs-msg{margin:0 0 14px;padding:10px 14px;border-radius:10px;background:rgba(34,160,90,.12);font-size:14px}' +
    '#ijs-live-admin .ijs-msg[hidden],#ijs-live-admin .ijs-dirty[hidden]{display:none}' +
    '#ijs-live-admin .ijs-dirty{font-size:14px;font-weight:600;color:#b45309}';

  function settingsPanel() {
    if (location.pathname !== '/settings/academy/edit') return;
    var head = document.querySelector('textarea[name*="layout_head_html"]');
    var form = head && head.form;
    var tabs = document.querySelectorAll('a.tab[href^="/settings/"]');
    if (!form || !tabs.length || document.getElementById('ijs-live-tab')) return;
    var last = tabs[tabs.length - 1], first = tabs[0];
    var tab = last.cloneNode(true);
    tab.id = 'ijs-live-tab';
    tab.setAttribute('href', '/settings/academy/edit' + LIVE_HASH);
    tab.setAttribute('aria-selected', 'false');
    tab.setAttribute('data-turbo', 'false');
    tab.textContent = 'Ao vivo';
    last.parentNode.insertBefore(tab, last.nextSibling);

    var panel = null;
    function show(on) {
      if (on && !panel) panel = buildPanel();
      form.style.display = on ? 'none' : '';
      if (panel) panel.style.display = on ? '' : 'none';
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      first.setAttribute('aria-selected', on ? 'false' : 'true');
      var selCls = 'aria-selected';
      void selCls;
    }
    tab.addEventListener('click', function (ev) { ev.preventDefault(); history.replaceState(null, '', LIVE_HASH); show(true); });
    first.addEventListener('click', function (ev) {
      if (location.hash === LIVE_HASH) { ev.preventDefault(); history.replaceState(null, '', location.pathname); show(false); }
    });

    function buildPanel() {
      if (!document.getElementById('ijs-live-admin-css')) {
        var st = document.createElement('style'); st.id = 'ijs-live-admin-css'; st.textContent = LIVE_ADMIN_CSS; document.head.appendChild(st);
      }
      var list = liveFromHead(head.value);
      list = liveSort(list);
      var baseJson = JSON.stringify(list); // lista como estava no servidor quando a página abriu
      // Aviso ao sair da página com alterações não salvas
      var leaving = false;
      window.addEventListener('beforeunload', function (ev) {
        if (!leaving && document.body.contains(p) && isDirty()) { ev.preventDefault(); ev.returnValue = ''; }
      });
      document.addEventListener('turbo:before-visit', function (ev) {
        if (!leaving && document.body.contains(p) && isDirty() &&
            !confirm('Há encontros ao vivo não salvos. Sair sem salvar?')) ev.preventDefault();
      });
      var p = document.createElement('div');
      p.id = 'ijs-live-admin';
      p.innerHTML =
        '<h2>Encontros ao vivo</h2>' +
        '<p class="ijs-sub">Aparecem numa faixa no início da área de membros, só para os alunos do produto escolhido, até o fim do encontro. O aluno vê só a data e o horário, exatamente como cadastrados (sem conversão de fuso). O fuso serve para o lembrete da agenda e para saber quando o encontro termina.</p>' +
        '<p class="ijs-msg" hidden></p>' +
        '<div class="ijs-card bg-card border-border"><table><thead><tr><th>Quando</th><th>Produto</th><th>Título</th><th>Link</th><th></th></tr></thead><tbody></tbody></table></div>' +
        '<div class="ijs-card bg-card border-border"><div class="ijs-grid">' +
          '<label class="ijs-span2"><span>Produto</span><select data-f="p"><option value="">Carregando produtos…</option></select></label>' +
          '<label><span>Data</span><input type="date" data-f="d"></label>' +
          '<label><span>Hora</span><input type="time" data-f="hr" value="19:00"></label>' +
          '<label><span>Fuso do horário</span><select data-f="z">' + LIVE_ZONES.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select></label>' +
          '<label><span>Duração (horas)</span><input type="number" min="0.5" step="0.5" value="2" data-f="h"></label>' +
          '<label class="ijs-span2"><span>Título (opcional: usa o nome do produto)</span><input type="text" data-f="t"></label>' +
          '<label class="ijs-span2"><span>Link da sala (opcional: o botão "Entrar na sala" aparece 1 h antes)</span><input type="url" placeholder="https://zoom.us/j/…" data-f="l"></label>' +
        '</div><div class="ijs-btns"><button type="button" data-a="add">+ Adicionar encontro</button>' +
          '<button type="button" data-a="cancel" hidden>Cancelar edição</button></div></div>' +
        '<div class="ijs-btns" style="align-items:center"><button type="button" class="ijs-primary" data-a="save">Salvar avisos</button>' +
          '<span class="ijs-dirty" hidden>⚠️ Há alterações não salvas. Clique em "Salvar avisos" para publicar.</span></div>';
      form.parentNode.insertBefore(p, form.nextSibling);

      var tbody = p.querySelector('tbody'), sel = p.querySelector('[data-f="p"]'), names = {};
      function isDirty() { return JSON.stringify(list) !== baseJson; }
      function draw() {
        var dEl = p.querySelector('.ijs-dirty');
        if (dEl) dEl.hidden = !isDirty();
        var now = new Date();
        list.sort(function (a, b) { return new Date(a.s) - new Date(b.s); });
        tbody.innerHTML = list.length ? list.map(function (e, i) {
          var past = liveEnd(e) <= now;
          return '<tr class="' + (past ? 'ijs-past' : '') + '"><td>' + esc(fmtLive(new Date(e.s), 'pt', e.z)) + ' <small>(' + esc(zoneLabel(e.z)) + ')</small>' + (past ? ' (encerrado)' : '') + '<br><small>' + esc(String(e.h || 2)) + ' h</small></td>' +
            '<td>' + esc(names[e.p] || e.p) + '</td><td>' + esc(e.t || '') + '</td>' +
            '<td>' + (e.l ? '<a href="' + esc(e.l) + '" target="_blank" rel="noopener">abrir</a>' : '—') + '</td>' +
            '<td style="white-space:nowrap"><button type="button" data-a="edit" data-i="' + i + '">Editar</button> ' +
            '<button type="button" data-a="del" data-i="' + i + '">Remover</button></td></tr>';
        }).join('') : '<tr><td colspan="5">Nenhum encontro cadastrado.</td></tr>';
      }
      function msg(t) { var m = p.querySelector('.ijs-msg'); m.textContent = t; m.hidden = !t; }
      draw();
      liveProducts().then(function (prods) {
        prods.forEach(function (x) { names[x.p] = x.n; });
        sel.innerHTML = '<option value="">Escolha o produto…</option>' + prods.map(function (x) {
          return '<option value="' + x.p + '">' + esc(x.n) + '</option>'; }).join('');
        draw();
      }).catch(function () { sel.innerHTML = '<option value="">Não consegui ler os produtos</option>'; });

      // Lê o formulário e adiciona o encontro à lista. Retorna 'added', 'empty' (nada preenchido),
      // 'partial' (faltam produto/data/hora) ou 'error' (link inválido).
      var editIdx = -1;
      function setEditing(i) {
        editIdx = i;
        var addB = p.querySelector('[data-a="add"]'), canB = p.querySelector('[data-a="cancel"]');
        addB.textContent = i >= 0 ? 'Atualizar encontro' : '+ Adicionar encontro';
        canB.hidden = i < 0;
      }
      function partsIn(iso, z) { // data e hora do encontro no fuso cadastrado: ["2026-12-08", "19:00"]
        var o = {}; 
        new Intl.DateTimeFormat('en-CA', { timeZone: z || 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).forEach(function (x) { o[x.type] = x.value; });
        return [o.year + '-' + o.month + '-' + o.day, o.hour + ':' + o.minute];
      }
      function fillForm(e) {
        var dt = partsIn(e.s, e.z);
        var setv = function (k, v) { p.querySelector('[data-f="' + k + '"]').value = v; };
        setv('p', e.p); setv('d', dt[0]); setv('hr', dt[1]); setv('z', e.z || 'America/Sao_Paulo');
        setv('h', String(e.h || 2)); setv('t', e.t || ''); setv('l', e.l || '');
      }
      function clearForm() {
        ['p', 'd', 't', 'l'].forEach(function (k) { p.querySelector('[data-f="' + k + '"]').value = ''; });
      }
      function addFromForm(onSave) {
        var f = function (k) { return p.querySelector('[data-f="' + k + '"]').value.trim(); };
        var any = f('p') || f('d') || f('t') || f('l');
        if (!f('p') || !f('d') || !f('hr')) {
          if (onSave && any) { msg('Para salvar o encontro preenchido, escolha o produto, a data e a hora.'); return 'partial'; }
          return 'empty';
        }
        var link = f('l');
        if (link && !/^https?:\/\//i.test(link)) { msg('O link da sala precisa começar com https://'); return 'error'; }
        var z = f('z') || 'America/Sao_Paulo';
        var ev = { p: f('p'), s: f('d') + 'T' + f('hr') + ':00' + zoneOffset(z, f('d'), f('hr')), z: z, h: Number(f('h')) || 2, l: link, t: f('t') || names[f('p')] || '' };
        if (editIdx >= 0 && list[editIdx]) list[editIdx] = ev; else list.push(ev);
        setEditing(-1);
        ['d', 't', 'l'].forEach(function (k) { p.querySelector('[data-f="' + k + '"]').value = ''; });
        p.querySelector('[data-f="p"]').value = '';
        draw();
        return 'added';
      }
      p.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a');
        if (a === 'del') {
          var di = +b.getAttribute('data-i');
          list.splice(di, 1);
          if (editIdx === di) { setEditing(-1); clearForm(); } else if (editIdx > di) editIdx--;
          draw(); msg('Encontro removido. Clique em "Salvar avisos" para publicar.');
        }
        if (a === 'edit') {
          var ei = +b.getAttribute('data-i');
          fillForm(list[ei]); setEditing(ei);
          msg('Editando o encontro: altere os campos (ex.: o link da sala) e clique em "Atualizar encontro" e depois em "Salvar avisos".');
          p.querySelector('[data-f="p"]').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (a === 'cancel') { setEditing(-1); clearForm(); msg(''); }
        if (a === 'add') {
          var r = addFromForm();
          if (r === 'empty') msg('Escolha o produto, a data e a hora.');
          else if (r === 'added') msg('Encontro salvo na lista. Clique em "Salvar avisos" para publicar.');
        }
        if (a === 'save') {
          // se houver um encontro preenchido e ainda não adicionado, inclui antes de salvar
          var r2 = addFromForm(true);
          if (r2 === 'error' || r2 === 'partial') return;
          b.disabled = true; b.textContent = 'Salvando…';
          // Busca a versão atual do servidor: se a lista mudou desde que a página abriu
          // (outra aba ou outra pessoa), não sobrescreve.
          serverHead().then(function (fresh) {
            if (fresh === null) throw new Error('sem resposta');
            if (JSON.stringify(liveSort(liveFromHead(fresh))) !== baseJson) {
              b.disabled = false; b.textContent = 'Salvar avisos';
              msg('A lista de encontros foi alterada em outra aba (ou por outra pessoa) depois que esta página abriu. Para não apagar nada, nada foi salvo: recarregue a página e refaça a alteração.');
              return;
            }
            leaving = true;
            head.value = liveToHead(fresh, list); // usa o head atual do servidor como base
            head.dispatchEvent(new Event('input', { bubbles: true }));
            try { sessionStorage.setItem('ijs_live_saved', JSON.stringify({ t: Date.now(), list: list })); } catch (x) {}
            if (form.requestSubmit) form.requestSubmit(); else form.submit();
          }).catch(function () {
            b.disabled = false; b.textContent = 'Salvar avisos';
            msg('Não consegui conferir a versão atual no servidor. Verifique a conexão e tente de novo.');
          });
        }
      });
      p.__setList = function (arr, serverJson) { list = arr; if (serverJson) baseJson = serverJson; draw(); };
      p.__msg = msg;
      return p;
    }

    // Depois de "Salvar avisos" o Memberkit recarrega a página (às vezes renderiza duas vezes):
    // por 20 s, toda renderização desta página reabre a aba "Ao vivo" com a mensagem de confirmação.
    var saved = false, expected = null;
    try {
      var st = JSON.parse(sessionStorage.getItem('ijs_live_saved') || 'null');
      saved = !!(st && st.t && Date.now() - st.t < 20000);
      if (saved) expected = st.list || [];
      else if (st) sessionStorage.removeItem('ijs_live_saved');
    } catch (x) {}
    if (location.hash === LIVE_HASH || saved) {
      if (saved) history.replaceState(null, '', LIVE_HASH);
      show(true);
      if (saved) {
        // Confere no servidor se a lista gravada é a que foi enviada
        panel.__msg('Conferindo o salvamento…');
        serverHead().then(function (fresh) {
          var got = fresh === null ? null : JSON.stringify(liveSort(liveFromHead(fresh)));
          if (got === JSON.stringify(liveSort(expected))) {
            try { sessionStorage.removeItem('ijs_live_saved'); } catch (x) {}
            var n = expected.length;
            panel.__msg('Avisos salvos (' + n + (n === 1 ? ' encontro' : ' encontros') + ' na lista). Os alunos veem a mudança na próxima vez que abrirem a área de membros.');
          } else {
            panel.__setList(expected, got);
            panel.__msg('Atenção: o Memberkit não confirmou o salvamento. A sua lista continua aqui; confira e clique em "Salvar avisos" de novo. Se o problema continuar, veja se há erro na aba "Área de membros".');
          }
        });
      }
    }
  }

  /* ---------- 5. Botão de tema claro/escuro para o aluno ----------
   * O Memberkit já tem a troca de tema (componente "theming" no <html>, que guarda a escolha no
   * cookie "theme"), mas só mostra o botão para o admin. Aqui o mesmo botão é colocado na barra
   * do topo do aluno, ao lado do sino; o clique usa o componente nativo. */
  var THEME_ICONS = '<div class="icon flex-none pointer-events-none size-6 hidden group-data-[theme=classic]/root:block"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"></path></svg></div>' +
    '<div class="icon flex-none pointer-events-none size-6 group-data-[theme=classic]/root:hidden"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"></path></svg></div>';
  function themeButton() {
    if (!/(^|\s)theming(\s|$)/.test(document.documentElement.getAttribute('data-controller') || '')) return;
    var header = document.querySelector('header.topbar');
    if (!header || document.getElementById('ijs-theme-btn')) return;
    // o admin já tem o botão nativo na barra
    if (header.querySelector('.flex > button[data-action*="theming#toggleDarkMode"]')) return;
    var bell = header.querySelector('a.topbar__button[href="/notifications"]');
    var group = bell ? bell.parentElement : null;
    if (!group) { // sem sino: antes do menu do avatar
      var dd = header.querySelector('.dropdown');
      if (!dd) return;
      group = document.createElement('div'); group.className = 'flex';
      dd.parentElement.insertBefore(group, dd);
    }
    var b = document.createElement('button');
    b.id = 'ijs-theme-btn';
    b.type = 'button';
    b.className = 'topbar__button';
    b.title = 'Alternar tema';
    b.setAttribute('aria-label', 'Alternar tema');
    b.setAttribute('data-action', 'click->theming#toggleDarkMode:prevent');
    b.innerHTML = THEME_ICONS;
    group.insertBefore(b, bell || null);
  }

  /* ---------- 6. Aula: conclusão automática (90%) e "Próxima aula" no fim do vídeo ----------
   * O player vturb avisa a página por mensagens:
   *   videoLoadedmetadata {duration}  ·  videoTimeUpdate {time}  ·  videoPlay  ·  videoPause
   * - Ao passar de 90% do vídeo, envia em segundo plano o mesmo formulário do botão
   *   "Marcar como concluído" (sem recarregar a página nem parar o vídeo).
   * - No fim do vídeo, mostra o cartão "Próxima aula" com contagem de 8 s, "Ir agora" e "Cancelar".
   *   Usa o link "Próximo" das setas da aula (nativas ou do ijs-nav). */
  var DONE_AT = 0.9, NEXT_SECONDS = 8;
  var vt = { path: '', dur: {}, done: false, shown: false, timer: null };
  function vtReset() {
    if (vt.timer) clearInterval(vt.timer);
    var card = document.getElementById('ijs-next'); if (card) card.remove();
    vt = { path: location.pathname, dur: {}, done: false, shown: false, timer: null };
  }
  function onLessonPage() { return /^\/\d+-[^/]+\/\d+-[^/]+\/?$/.test(location.pathname); }
  function toast(text) {
    var t = document.createElement('div');
    t.className = 'ijs-toast';
    t.innerHTML = '<span>✓</span> <span>' + esc(text) + '</span>';
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:60;background:#14284f;color:#fff;padding:10px 18px;border-radius:999px;font-size:14px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.25);transition:opacity .4s';
    document.body.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; }, 2600);
    setTimeout(function () { t.remove(); }, 3200);
  }
  function autoComplete() {
    if (vt.done) return;
    vt.done = true;
    var form = document.querySelector('form[action$="/complete"]');
    if (!form) return; // já concluída (ou aula sem botão)
    var path = location.pathname;
    fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin',
      headers: { 'Accept': 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml' } })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        // atualiza o botão na tela com a versão nova da página (mostra "Concluído")
        return getDoc(path).then(function (res) {
          if (location.pathname !== path) return;
          var oldBox = form.parentElement;
          var nf = res.doc.querySelector('form[action$="/complete"]');
          if (nf) return; // servidor não registrou: não mexe
          var cls = oldBox && oldBox.className;
          var nb = cls && [].slice.call(res.doc.querySelectorAll('div')).filter(function (d) {
            return d.className === cls && /conclu|complet/i.test(d.textContent);
          })[0];
          if (nb && oldBox) oldBox.innerHTML = nb.innerHTML;
          toast('Aula marcada como concluída');
        });
      }).catch(function () { vt.done = false; }); // tenta de novo na próxima atualização do tempo
  }
  function nextLink() {
    var book = document.querySelector('svg path[d^="M12 6.253"]');
    var bar = book && book.closest('div.flex.flex-col');
    var as = bar ? bar.querySelectorAll('a[href]') : document.querySelectorAll('a[href]');
    for (var i = 0; i < as.length; i++) {
      var t = (as[i].getAttribute('title') || '') + ' ' + (as[i].getAttribute('aria-label') || '');
      if (/Próximo|Siguiente|Next/i.test(t) && /^\/\d+-[^/]+\/\d+-/.test(as[i].getAttribute('href'))) return as[i].getAttribute('href');
    }
    return '';
  }
  function showNext() {
    if (vt.shown) return;
    var href = nextLink();
    if (!href) return;
    vt.shown = true;
    var card = document.createElement('div');
    card.id = 'ijs-next';
    card.className = 'bg-card text-foreground border-border';
    card.style.cssText = 'position:fixed;right:24px;bottom:24px;z-index:60;width:min(340px,calc(100vw - 32px));border-width:1px;border-style:solid;border-radius:16px;padding:16px 18px;box-shadow:0 16px 40px rgba(0,0,0,.25);font-size:14px';
    card.innerHTML =
      '<div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.7;margin-bottom:6px"><span>Próxima aula</span></div>' +
      '<div class="ijs-next-title" style="font-weight:600;font-size:15px;line-height:1.35;margin-bottom:12px">…</div>' +
      '<div style="height:4px;border-radius:4px;background:rgba(127,127,127,.2);overflow:hidden;margin-bottom:12px"><i class="ijs-next-bar" style="display:block;height:100%;width:0;background:#2a52a8;transition:width 1s linear"></i></div>' +
      '<div style="display:flex;gap:8px;align-items:center">' +
        '<a href="' + esc(href) + '" class="ijs-next-go" style="background:#14284f;color:#fff;border-radius:999px;padding:8px 16px;font-weight:600;text-decoration:none">▶ <span>Ir agora</span></a>' +
        '<button type="button" class="ijs-next-cancel" style="border:1px solid rgba(127,127,127,.35);border-radius:999px;padding:7px 14px;background:transparent;color:inherit;font-weight:600;cursor:pointer"><span>Cancelar</span></button>' +
        '<span class="ijs-next-count" style="margin-left:auto;opacity:.7"></span>' +
      '</div>';
    document.body.appendChild(card);
    getDoc(href).then(function (r) { var tt = card.querySelector('.ijs-next-title'); if (tt) tt.textContent = lessonTitle(r.doc); })
      .catch(function () { var tt = card.querySelector('.ijs-next-title'); if (tt) tt.textContent = ''; });
    var left = NEXT_SECONDS, bar = card.querySelector('.ijs-next-bar'), cnt = card.querySelector('.ijs-next-count');
    function tick() {
      cnt.innerHTML = '<span>em ' + left + ' s</span>';
      bar.style.width = Math.round((NEXT_SECONDS - left) / NEXT_SECONDS * 100) + '%';
      if (left <= 0) { clearInterval(vt.timer); vt.timer = null; card.remove(); go(href); }
      left--;
    }
    tick();
    vt.timer = setInterval(tick, 1000);
    card.querySelector('.ijs-next-cancel').addEventListener('click', function () {
      if (vt.timer) clearInterval(vt.timer); vt.timer = null; card.remove();
    });
  }
  window.addEventListener('message', function (e) {
    if (!/converteai\.net|vturb/.test(e.origin || '')) return;
    var d = e.data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (x) { return; } }
    if (!d || !d.type || !onLessonPage()) return;
    if (vt.path !== location.pathname) vtReset();
    var id = d.id || 'player', p = d.payload || {};
    if (d.type === 'videoLoadedmetadata' && p.duration) vt.dur[id] = Number(p.duration);
    if (d.type === 'videoPlay' && vt.shown && document.getElementById('ijs-next')) { // voltou a assistir: cancela
      if (vt.timer) clearInterval(vt.timer); vt.timer = null; document.getElementById('ijs-next').remove(); vt.shown = false;
    }
    var dur = vt.dur[id];
    if (d.type === 'videoTimeUpdate' && dur && p.time != null) {
      var t = Number(p.time);
      if (t >= dur * DONE_AT) autoComplete();
      if (t >= dur - 1) { autoComplete(); showNext(); }
    }
    if (d.type === 'videoEnded' || d.type === 'videoEnd') { autoComplete(); showNext(); }
  });
  document.addEventListener('turbo:before-render', function () { vtReset(); });

  /* ---------- 7. Equipe: botões de edição dentro da aula ----------
   * Como o atalho leva direto à aula (pulando a página do produto), a equipe (admin, atendimento,
   * moderador) ganha na barra da aula: "Editar aula" (lápis) e "Gestão do curso" (página do produto,
   * com Editar curso / Novo módulo / Novo conteúdo), sem passar pelo atalho. Alunos não veem. */
  var STAFF_SEL = 'a[href^="/settings/"], a[href^="/members"], a[href^="/appearance"], a[href="/courses/new"], a[href="/categories/new"], a[href^="/classrooms"], a[href^="/reports"]';
  var PENCIL = '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="20" height="20"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>';
  var GEAR = '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" width="20" height="20"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h7"/></svg>';
  function staffEditButtons() {
    var m = location.pathname.match(/^\/(\d+-[^\/]+)\/(\d+-[^\/]+)\/?$/);
    if (!m || document.getElementById('ijs-edit-lesson')) return;
    if (!document.querySelector(STAFF_SEL)) return; // só para a equipe
    var book = document.querySelector('svg path[d^="M12 6.253"]');
    var bar = book && book.closest('div.flex.flex-col');
    var group = bar && bar.lastElementChild;
    if (!group) return;
    function mk(id, href, title, icon, noskip) {
      var a = document.createElement('a');
      a.id = id; a.href = href; a.title = title; a.setAttribute('aria-label', title);
      a.className = 'btn btn-outline-secondary btn-md p-2';
      a.setAttribute('data-turbo', 'false');
      if (noskip) a.setAttribute('data-ijs-noskip', '');
      a.innerHTML = icon;
      return a;
    }
    var edit = mk('ijs-edit-lesson', '/courses/' + m[1] + '/lessons/' + m[2] + '/edit', 'Editar aula', PENCIL, false);
    var course = mk('ijs-edit-course', '/' + m[1], 'Gestão do curso', GEAR, true);
    group.insertBefore(course, group.firstChild);
    group.insertBefore(edit, group.firstChild);
  }

  /* ---------- 8. Conserto do player vturb "about:blank" ----------
   * O código de incorporação novo do vturb cria o iframe com src="about:blank" e carrega o vídeo
   * por um atributo onload. Quando a aula é editada, o editor do Memberkit apaga o onload e o
   * vídeo fica preto. Aqui, se o iframe do vturb continuar em about:blank, o script coloca o
   * endereço direto do player (mesmo formato das outras aulas). */
  var VTURB_ACCOUNT = '157b59c9-c8e7-4d99-bd1a-084474cf553d';
  function fixBlankPlayers() {
    if (!/^\/\d+-[^\/]+\/\d+-/.test(location.pathname)) return;
    setTimeout(function () { // dá tempo ao onload original (aulas que não foram editadas)
      document.querySelectorAll('iframe[id^="ifr_"]').forEach(function (f) {
        var src = f.getAttribute('src') || '';
        if (src && src !== 'about:blank') return;
        if (f.src && f.src !== 'about:blank') return;
        var id = f.id.replace('ifr_', '');
        if (!/^[0-9a-f]{16,32}$/.test(id)) return;
        f.src = 'https://scripts.converteai.net/' + VTURB_ACCOUNT + '/players/' + id + '/v4/embed.html' +
          (location.search || '?') + '&vl=' + encodeURIComponent(location.href);
      });
    }, 1200);
  }

  function run() { dedupeBreadcrumb(); themeButton(); staffEditButtons(); fixBlankPlayers(); renderLive(); renderHero(); settingsPanel(); }
  document.addEventListener('turbo:load', run);
  document.addEventListener('turbo:render', run);
  if (document.readyState !== 'loading') run();
  else document.addEventListener('DOMContentLoaded', run);
})();
