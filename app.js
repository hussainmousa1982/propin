/* Propin preview app. Plain browser JavaScript, no build step.
   Allocations, baskets and alert sign-ups are kept in this browser only. */
(function () {
  'use strict';

  var D = window.BRIX_DATA;
  var C = D.config;
  var DAY = 24 * 60 * 60 * 1000;
  var asOf = new Date(C.asOf + 'T00:00:00');
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var state = { type: 'All', sort: 'return', stage: 0 };

  // ---------- helpers
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  function eur(n) { return money.format(Math.round(n)); }
  function short(n) {
    if (n >= 1000000) return '€' + (n / 1000000).toFixed(2).replace(/\.?0+$/, '') + 'm';
    if (n >= 1000) return '€' + Math.round(n / 1000) + 'k';
    return eur(n);
  }
  function dateLabel(iso) {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function kpi(label, value) {
    return '<div class="kpi"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
  }
  function li(text) { return '<li>' + esc(text) + '</li>'; }

  var store = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked: keep working */ }
    }
  };

  // ---------- project maths
  function byId(id) {
    for (var i = 0; i < D.projects.length; i++) {
      if (D.projects[i].id === id) return D.projects[i];
    }
    return null;
  }
  function fundedWith(overrides, p) { return overrides[p.id] != null ? overrides[p.id] : p.funded; }
  function funded(p) { return fundedWith(store.get('brix.funded', {}), p); }
  function totalFunded() { return D.projects.reduce(function (s, p) { return s + funded(p); }, 0); }
  function remaining(p) { return Math.max(0, p.loan - funded(p)); }
  function ltv(p) { return p.loan / p.value; }
  function score(p) {
    return Object.keys(D.weights).reduce(function (sum, k) {
      return sum + D.weights[k].weight * p.scores[k] / 100;
    }, 0);
  }
  function grade(s) { return s >= 85 ? 'A' : s >= 80 ? 'A-' : s >= 75 ? 'B+' : s >= 70 ? 'B' : 'B-'; }
  function gradeClass(g) { return g === 'A' || g === 'A-' ? 'g-top' : g === 'B+' ? 'g-mid' : 'g-low'; }
  function daysUntil(iso) { return Math.round((new Date(iso + 'T00:00:00') - asOf) / DAY); }
  function status(p) {
    if (funded(p) >= p.loan) return { key: 'full', label: 'Fully allocated' };
    var left = daysUntil(p.deadline);
    if (left < 0) return { key: 'closed', label: 'Campaign closed' };
    if (left <= 14) return { key: 'closing', label: 'Closes in ' + left + ' days' };
    return { key: 'open', label: 'Open' };
  }
  function monthlyOn(amount, rate) { return amount * rate / 1200; }
  function termInterest(amount, rate, months) { return amount * rate * months / 1200; }

  function indicativeRate(ratio, termMonths, type) {
    var m = D.rateModel;
    var l = m.ltvSteps.filter(function (s) { return ratio <= s.upTo + 1e-9; })[0] || m.ltvSteps[m.ltvSteps.length - 1];
    var t = m.termSteps.filter(function (s) { return termMonths <= s.upTo; })[0] || m.termSteps[m.termSteps.length - 1];
    return m.base + l.add + t.add + (type === 'Commercial' ? m.commercial : 0);
  }

  // ---------- basket: one amount spread across the projects a lender selects
  function basketIds() {
    return store.get('brix.basket', []).filter(function (id) {
      var p = byId(id);
      return p && remaining(p) >= C.minTicket;
    });
  }
  function setBasket(ids) { store.set('brix.basket', ids); }

  function planBasket() {
    var total = Number($('#bk-total').value) || 0;
    var strategy = $('#bk-strategy').value;
    var step = C.ticketStep, min = C.minTicket;
    var rows = basketIds().map(function (id) { return { project: byId(id), amount: 0 }; });
    if (strategy === 'return') rows.sort(function (a, b) { return b.project.rate - a.project.rate; });
    if (strategy === 'rating') rows.sort(function (a, b) { return score(b.project) - score(a.project); });

    var budget = Math.floor(total / step) * step;
    function cap(row) { return Math.floor(remaining(row.project) / step) * step; }

    if (rows.length && budget >= min) {
      if (strategy === 'equal') {
        // Use as many projects as the budget allows at the minimum ticket, then split evenly.
        var k = Math.max(1, Math.min(rows.length, Math.floor(budget / min)));
        var pool = rows.slice(0, k);
        var each = Math.floor(budget / k / step) * step;
        pool.forEach(function (row) { row.amount = Math.min(each, cap(row)); });
        var spare = budget - pool.reduce(function (s, r) { return s + r.amount; }, 0);
        var moved = true;
        while (spare >= step && moved) {
          moved = false;
          pool.forEach(function (row) {
            if (spare >= step && row.amount + step <= cap(row)) {
              row.amount += step;
              spare -= step;
              moved = true;
            }
          });
        }
      } else {
        // Highest return or best rating first, each project filled up to its room.
        var left = budget;
        rows.forEach(function (row) {
          var take = Math.min(cap(row), left);
          if (take >= min) { row.amount = take; left -= take; }
        });
      }
    }
    var allocated = rows.reduce(function (s, r) { return s + r.amount; }, 0);
    return { rows: rows, total: total, allocated: allocated };
  }

  function renderBasket() {
    var ids = basketIds();
    $('#basket-count').textContent = '(' + ids.length + ')';
    var plan = planBasket();
    var active = plan.rows.filter(function (r) { return r.amount > 0; });
    var list = $('#bk-list');

    if (!ids.length) {
      list.innerHTML = '<p class="muted">Tick one or more open projects above to build your basket.</p>';
    } else if (plan.total < C.minTicket) {
      list.innerHTML = '<p class="muted">Enter at least ' + eur(C.minTicket) + ' to see a split.</p>';
    } else {
      list.innerHTML = plan.rows.map(function (r) {
        var p = r.project;
        return '<div class="bk-row">' +
          '<div><b>' + esc(p.name) + '</b><div class="muted small">' + esc(p.city) + ' · ' + p.rate.toFixed(1) +
            '% p.a. · rating ' + grade(score(p)) + '</div></div>' +
          '<div class="pf-num">' + (r.amount ? eur(r.amount) : '<span class="muted">not included</span>') + '</div>' +
          '<div class="pf-num">' + (r.amount ? eur(monthlyOn(r.amount, p.rate)) + '/month' : '') + '</div>' +
        '</div>';
      }).join('');
    }

    var monthly = active.reduce(function (s, r) { return s + monthlyOn(r.amount, r.project.rate); }, 0);
    $('#bk-sum').textContent = eur(plan.allocated);
    $('#bk-month').textContent = eur(monthly);
    $('#bk-left').textContent = eur(Math.max(0, plan.total - plan.allocated));
    $('#bk-confirm').disabled = !active.length;
  }

  function toggleBasket(id, on) {
    var ids = basketIds().filter(function (x) { return x !== id; });
    if (on) ids.push(id);
    setBasket(ids);
    $('#bk-err').textContent = '';
    renderGrid();
    renderBasket();
  }

  function confirmBasket() {
    var plan = planBasket();
    var active = plan.rows.filter(function (r) { return r.amount > 0; });
    if (!active.length) {
      $('#bk-err').textContent = 'Nothing to allocate yet. Enter a larger total or tick more projects.';
      return;
    }
    var list = store.get('brix.allocations', []);
    var overrides = store.get('brix.funded', {});
    var now = new Date().toISOString();
    active.forEach(function (r) {
      list.push({ projectId: r.project.id, amount: r.amount, at: now });
      overrides[r.project.id] = fundedWith(overrides, r.project) + r.amount;
    });
    store.set('brix.allocations', list);
    store.set('brix.funded', overrides);
    setBasket([]);
    renderAll();
    toast('Allocated ' + eur(plan.allocated) + ' across ' + active.length + ' project' +
      (active.length > 1 ? 's' : '') + '. Demo: no money moved.');
  }

  // ---------- rendering: projects
  function cardHTML(p, basket) {
    var st = status(p);
    var f = funded(p), pctFunded = Math.round(f / p.loan * 100);
    var mine = store.get('brix.allocations', []).filter(function (a) { return a.projectId === p.id; })
      .reduce(function (s, a) { return s + a.amount; }, 0);
    var closed = st.key === 'full' || st.key === 'closed';
    var picked = basket.indexOf(p.id) !== -1;
    return '<article class="project">' +
      '<div class="card-top ' + p.type.toLowerCase() + '">' +
        '<span class="pill">' + esc(p.type) + '</span>' +
        '<span class="status ' + st.key + '">' + esc(st.label) + '</span>' +
      '</div>' +
      '<div class="card-body">' +
        '<div class="card-head"><div><h3>' + esc(p.name) + '</h3>' +
          '<p class="muted small">' + esc(p.city) + ' · ' + p.termMonths + ' months</p></div>' +
          '<span class="grade ' + gradeClass(grade(score(p))) + '" title="Project rating">' + grade(score(p)) + '</span></div>' +
        '<div class="kpis">' + kpi('Return p.a.', p.rate.toFixed(1) + '%') + kpi('LTV', Math.round(ltv(p) * 100) + '%') +
          kpi('Loan', short(p.loan)) + '</div>' +
        '<div class="bar" role="progressbar" aria-label="' + esc(p.name) + ' allocated" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pctFunded + '"><i style="width:' + pctFunded + '%"></i></div>' +
        '<p class="small muted">' + pctFunded + '% allocated · ' + eur(remaining(p)) + ' open</p>' +
        (mine ? '<p class="mine">You have allocated ' + eur(mine) + ' here</p>' : '') +
        '<div class="card-actions">' +
          '<label class="pick"><input type="checkbox" data-basket="' + p.id + '"' + (picked ? ' checked' : '') +
            (closed ? ' disabled' : '') + '> Add to basket</label>' +
          '<button class="btn small" type="button" data-open="' + p.id + '">View and allocate</button>' +
        '</div>' +
      '</div></article>';
  }

  function renderGrid() {
    var sorters = {
      'return': function (a, b) { return b.rate - a.rate; },
      'term': function (a, b) { return a.termMonths - b.termMonths; },
      'rating': function (a, b) { return score(b) - score(a); },
      'room': function (a, b) { return remaining(b) - remaining(a); }
    };
    var basket = basketIds();
    var list = D.projects
      .filter(function (p) { return state.type === 'All' || p.type === state.type; })
      .sort(sorters[state.sort]);
    $('#project-grid').innerHTML = list.length
      ? list.map(function (p) { return cardHTML(p, basket); }).join('')
      : '<p class="muted">No projects match this filter.</p>';
  }

  function renderChips() {
    $('#type-chips').innerHTML = ['All'].concat(D.types).map(function (t) {
      var on = state.type === t;
      return '<button class="chip' + (on ? ' on' : '') + '" type="button" aria-pressed="' + on +
        '" data-type="' + t + '">' + t + '</button>';
    }).join('');
  }

  function featured() {
    var closing = D.projects.filter(function (p) { return status(p).key === 'closing'; });
    if (closing.length) return closing[0];
    return D.projects
      .filter(function (p) { return status(p).key === 'open'; })
      .sort(function (a, b) { return score(b) - score(a); })[0] || D.projects[0];
  }

  function renderFeatured() {
    var p = featured(), pctF = Math.round(funded(p) / p.loan * 100);
    $('#hero-card').innerHTML =
      '<div class="hc-top"><span class="label">Featured · sample project</span><span class="grade ' + gradeClass(grade(score(p))) + '">' + grade(score(p)) + '</span></div>' +
      '<h3>' + esc(p.name) + '</h3>' +
      '<p class="muted small">' + esc(p.city) + ' · ' + esc(p.type) + ' · ' + p.termMonths + ' months</p>' +
      '<div class="kpi-grid three">' + kpi('Return p.a.', p.rate.toFixed(1) + '%') + kpi('LTV', Math.round(ltv(p) * 100) + '%') +
        kpi('Interest per month, all lenders', eur(monthlyOn(p.loan, p.rate))) + '</div>' +
      '<div class="bar"><i style="width:' + pctF + '%"></i></div>' +
      '<p class="small muted">' + pctF + '% allocated · ' + esc(status(p).label) + '</p>' +
      '<button class="btn block" type="button" data-open="' + p.id + '">View and allocate</button>';
  }

  function renderPortfolio() {
    var rows = store.get('brix.allocations', []);
    var total = 0, monthly = 0, seen = {};
    rows.forEach(function (a) {
      var p = byId(a.projectId);
      if (!p) return;
      total += a.amount;
      monthly += monthlyOn(a.amount, p.rate);
      seen[p.id] = true;
    });
    $('#pf-total').textContent = eur(total);
    $('#pf-monthly').textContent = eur(monthly);
    $('#pf-count').textContent = String(Object.keys(seen).length);
    $('#pf-list').innerHTML = rows.length
      ? rows.map(function (a, i) {
          var p = byId(a.projectId);
          if (!p) return '';
          return '<div class="pf-row">' +
            '<div><b>' + esc(p.name) + '</b><div class="muted small">' + esc(p.city) + ' · ' + p.rate.toFixed(1) +
              '% p.a. · ' + p.termMonths + ' months</div></div>' +
            '<div class="pf-num">' + eur(a.amount) + '</div>' +
            '<div class="pf-num">' + eur(monthlyOn(a.amount, p.rate)) + '/month</div>' +
            '<button class="link-btn" type="button" data-remove="' + i + '">Remove</button>' +
          '</div>';
        }).join('')
      : '<p class="muted">No allocations yet. Open a project, or use the basket, to see the monthly income before you commit.</p>';
  }

  function renderAll() {
    renderChips();
    renderGrid();
    renderBasket();
    renderFeatured();
    renderPortfolio();
    $('#stat-allocated').textContent = eur(totalFunded());
  }

  // ---------- project dialog: details and single allocation
  var dialog = $('#project-dialog');

  function factorRows(p) {
    return Object.keys(D.weights).map(function (k) {
      var w = D.weights[k];
      return '<div class="factor"><span>' + esc(w.label) + ' <span class="muted">' + w.weight + '%</span></span>' +
        '<div class="bar"><i style="width:' + p.scores[k] + '%"></i></div><b>' + p.scores[k] + '</b></div>';
    }).join('');
  }

  function allocationHTML(p) {
    var left = remaining(p), st = status(p);
    if (st.key === 'closed') {
      return '<section class="dlg-block"><h3>Allocate</h3><p class="muted">The campaign for this loan has closed.</p></section>';
    }
    if (left < C.minTicket) {
      return '<section class="dlg-block"><h3>Allocate</h3><p class="muted">This loan is fully allocated. Nothing is open to allocate.</p></section>';
    }
    var steps = Math.floor(left / C.ticketStep) * C.ticketStep;
    var start = Math.min(5000, steps);
    var rangeMax = Math.max(C.minTicket, Math.min(steps, 100000));
    return '<form class="alloc dlg-block" id="alloc-form" novalidate>' +
      '<h3>Allocate to this project</h3>' +
      '<p class="muted small">Minimum ' + eur(C.minTicket) + ', then steps of ' + eur(C.ticketStep) + '. ' + eur(left) + ' is still open.</p>' +
      '<div class="alloc-grid">' +
        '<label>Amount (€)<input id="alloc-amount" class="field-input" type="number" inputmode="numeric" min="' + C.minTicket +
          '" max="' + left + '" step="' + C.ticketStep + '" value="' + start + '"></label>' +
        '<label>Quick select<input id="alloc-range" type="range" min="' + C.minTicket + '" max="' + rangeMax +
          '" step="' + C.ticketStep + '" value="' + start + '"></label>' +
      '</div>' +
      '<div class="alloc-out">' +
        '<div><span>Your share of the loan</span><b id="out-share"></b></div>' +
        '<div><span>Monthly income</span><b id="out-month"></b></div>' +
        '<div><span>Interest over the term</span><b id="out-term"></b></div>' +
      '</div>' +
      '<p class="err" id="alloc-err" role="alert" tabindex="-1"></p>' +
      '<div><button class="btn" type="submit">Allocate</button></div>' +
      '<p class="fine">Demo: no money moves. Allocations are kept in this browser only.</p>' +
    '</form>';
  }

  function detailHTML(p) {
    var pctF = Math.round(funded(p) / p.loan * 100), st = status(p), s = score(p);
    var loanPct = ltv(p) * 100, buffer = p.value - p.loan;
    return '<div class="dlg">' +
      '<button class="icon-btn dlg-close" type="button" data-close aria-label="Close">×</button>' +
      '<p class="eyebrow">' + esc(p.type) + ' · ' + esc(p.city) + '</p>' +
      '<h2 id="dlg-title">' + esc(p.name) + '</h2>' +
      '<p class="muted">' + esc(p.summary) + '</p>' +
      '<div class="kpi-grid">' +
        kpi('Return to lenders', p.rate.toFixed(1) + '% p.a.') +
        kpi('Term', p.termMonths + ' months') +
        kpi('Loan', eur(p.loan)) +
        kpi('Interest per month, all lenders', eur(monthlyOn(p.loan, p.rate))) +
      '</div>' +
      '<section class="dlg-block"><h3>Collateral</h3>' +
        '<p class="muted small">Valuation ' + eur(p.value) + ' · loan ' + eur(p.loan) + ' (' + loanPct.toFixed(0) +
          '% LTV) · buffer ' + eur(buffer) + ' (' + (100 - loanPct).toFixed(0) + '%)</p>' +
        '<div class="stack" role="img" aria-label="Loan ' + loanPct.toFixed(0) + ' percent of value, buffer ' +
          (100 - loanPct).toFixed(0) + ' percent">' +
          '<i class="loan" style="width:' + loanPct + '%"></i><i class="buffer" style="width:' + (100 - loanPct) + '%"></i></div>' +
        '<p class="small">Forced-sale estimate ' + eur(p.forcedSale) + ', which covers the loan ' +
          (p.forcedSale / p.loan).toFixed(2) + ' times.</p>' +
      '</section>' +
      '<section class="dlg-block"><h3>Rating ' + grade(s) + ' <span class="muted small">score ' + s.toFixed(0) + ' of 100</span></h3>' +
        factorRows(p) + '</section>' +
      '<section class="dlg-block"><h3>Timeline</h3><ol class="timeline">' +
        '<li><b>Valuation</b> ' + dateLabel(p.valuation.date) + ', ' + esc(p.valuation.valuer) + '</li>' +
        '<li><b>Campaign</b> ' + esc(st.label) + ', closing date ' + dateLabel(p.deadline) + '</li>' +
        '<li><b>Funding</b> ' + pctF + '% allocated, ' + eur(remaining(p)) + ' still open</li>' +
        '<li><b>First interest payment</b> one month after the mortgage is registered</li>' +
      '</ol></section>' +
      '<section class="dlg-block"><h3>Risks</h3><ul class="checks risks">' + p.risks.map(li).join('') + '</ul></section>' +
      allocationHTML(p) +
    '</div>';
  }

  function openProject(id) {
    var p = byId(id);
    if (!p) return;
    dialog.innerHTML = detailHTML(p);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    bindAllocation(p);
    var first = $('[data-close]', dialog);
    if (first) first.focus();
  }

  function closeDialog() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function bindAllocation(p) {
    var form = $('#alloc-form', dialog);
    if (!form) return;
    var amount = $('#alloc-amount', form), range = $('#alloc-range', form), err = $('#alloc-err', form);

    function outputs() {
      var v = Number(amount.value) || 0;
      $('#out-share', form).textContent = (v / p.loan * 100).toFixed(2) + '%';
      $('#out-month', form).textContent = eur(monthlyOn(v, p.rate));
      $('#out-term', form).textContent = eur(termInterest(v, p.rate, p.termMonths));
    }

    amount.addEventListener('input', function () {
      var v = Number(amount.value);
      if (!isNaN(v) && v >= Number(range.min) && v <= Number(range.max)) range.value = v;
      err.textContent = '';
      amount.removeAttribute('aria-invalid');
      outputs();
    });
    range.addEventListener('input', function () {
      amount.value = range.value;
      err.textContent = '';
      outputs();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = Number(amount.value), problem = '';
      if (!(v >= C.minTicket)) problem = 'The minimum allocation is ' + eur(C.minTicket) + '.';
      else if (v % C.ticketStep !== 0) problem = 'Allocations go in steps of ' + eur(C.ticketStep) + '.';
      else if (v > remaining(p)) problem = 'Only ' + eur(remaining(p)) + ' is still open on this loan.';
      if (problem) {
        err.textContent = problem;
        amount.setAttribute('aria-invalid', 'true');
        amount.focus();
        return;
      }
      allocateOne(p, v);
    });
    outputs();
  }

  function allocateOne(p, amountValue) {
    var list = store.get('brix.allocations', []);
    var overrides = store.get('brix.funded', {});
    list.push({ projectId: p.id, amount: amountValue, at: new Date().toISOString() });
    overrides[p.id] = fundedWith(overrides, p) + amountValue;
    store.set('brix.allocations', list);
    store.set('brix.funded', overrides);
    closeDialog();
    renderAll();
    toast('Allocated ' + eur(amountValue) + ' to ' + p.name + '. Demo: no money moved.');
  }

  function removeAllocation(index) {
    var list = store.get('brix.allocations', []);
    var a = list[index];
    if (!a) return;
    list.splice(index, 1);
    store.set('brix.allocations', list);
    var p = byId(a.projectId);
    if (p) {
      var overrides = store.get('brix.funded', {});
      overrides[p.id] = Math.max(0, fundedWith(overrides, p) - a.amount);
      store.set('brix.funded', overrides);
    }
    renderAll();
    toast('Allocation removed.');
  }

  // ---------- borrowers: rate assessment
  function setVerdict(kind, title, text) {
    var box = $('#ra-verdict');
    box.className = 'verdict ' + kind;
    box.innerHTML = '<div><b>' + esc(title) + '</b><span>' + esc(text) + '</span></div>';
  }

  function setStats(loan, rate, term) {
    var ids = ['#ra-month', '#ra-total', '#ra-fee'];
    if (loan == null) {
      ids.forEach(function (id) { $(id).textContent = '–'; });
      return;
    }
    $('#ra-month').textContent = eur(monthlyOn(loan, rate));
    $('#ra-total').textContent = eur(termInterest(loan, rate, term));
    $('#ra-fee').textContent = eur(loan * C.arrangementFee);
  }

  function renderRate() {
    var value = Number($('#ra-value').value), loan = Number($('#ra-loan').value);
    var term = Number($('#ra-term').value), want = Number($('#ra-rate').value);
    var type = $('#ra-type').value;
    $('#ra-term-out').textContent = term + ' months';
    $('#ra-rate-out').textContent = want.toFixed(1) + '%';
    var gauge = $('#ra-gauge');

    if (!(value > 0) || !(loan > 0)) {
      setVerdict('neutral', 'Enter your numbers', 'Add a property value and a loan amount to see your indicative range.');
      gauge.hidden = true;
      $('#ra-ltv').textContent = '–';
      $('#ra-max').textContent = '–';
      $('#ra-range').textContent = '';
      setStats(null);
      return;
    }

    var ratio = loan / value;
    $('#ra-ltv').textContent = (ratio * 100).toFixed(1) + '%';
    $('#ra-max').textContent = eur(value * C.maxLtv);

    if (ratio > C.maxLtv + 1e-9) {
      setVerdict('error', 'Above our 80% maximum', 'Reduce the loan to ' + eur(value * C.maxLtv) +
        ' or add equity to get an indicative rate.');
      gauge.hidden = true;
      $('#ra-range').textContent = '';
      setStats(null);
      return;
    }

    var mid = indicativeRate(ratio, term, type);
    var low = mid - D.rateModel.band, high = mid + D.rateModel.band;
    if (want < low) {
      setVerdict('warn', 'Below our range', 'Lenders are unlikely to fund at this rate for this loan-to-value and term.');
    } else if (want > high) {
      setVerdict('info', 'Above our range', 'This is more attractive to lenders, so funding is usually faster. It also costs you more.');
    } else {
      setVerdict('ok', 'Within our range', 'A realistic rate for this loan-to-value and term.');
    }

    gauge.hidden = false;
    var pos = function (r) { return Math.min(100, Math.max(0, (r - 6) / 6 * 100)); };
    $('#ra-band').style.left = pos(low) + '%';
    $('#ra-band').style.width = (pos(high) - pos(low)) + '%';
    $('#ra-marker').style.left = pos(want) + '%';
    $('#ra-range').textContent = 'Indicative rate ' + mid.toFixed(2) + '%, range ' + low.toFixed(2) + '% to ' + high.toFixed(2) + '%.';
    setStats(loan, want, term);
  }

  function bindRate() {
    var form = $('#rate-form');
    form.addEventListener('input', renderRate);
    form.addEventListener('change', renderRate);
  }

  // ---------- process: stage tabs
  function renderStages(i) {
    state.stage = i;
    $('#stepper').innerHTML = D.stages.map(function (s, n) {
      var on = n === i;
      return '<button class="step-btn' + (on ? ' on' : '') + '" type="button" role="tab" id="tab-' + n +
        '" aria-selected="' + on + '" aria-controls="stage-panel" tabindex="' + (on ? '0' : '-1') +
        '" data-stage="' + n + '"><span class="step-n">' + (n + 1) + '</span><span class="step-label">' +
        esc(s.short) + '</span></button>';
    }).join('');
    var s = D.stages[i];
    $('#stage-panel').innerHTML =
      '<div class="stage-meta"><span class="tag">Owner: ' + esc(s.owner) + '</span><span class="tag">Target: ' + esc(s.target) + '</span></div>' +
      '<h3>' + esc(s.title) + '</h3>' +
      '<p class="muted">' + esc(s.what) + '</p>' +
      '<div class="stage-cols">' +
        '<div><h4>Borrower provides</h4><ul class="checks">' + s.provides.map(li).join('') + '</ul></div>' +
        '<div><h4>Lenders see</h4><ul class="checks">' + s.sees.map(li).join('') + '</ul></div>' +
      '</div>';
  }

  // ---------- ratings
  function renderWeights() {
    $('#weights').innerHTML = Object.keys(D.weights).map(function (k) {
      var w = D.weights[k];
      return '<div class="wrow"><span>' + esc(w.label) + '</span><div class="bar"><i style="width:' + w.weight +
        '%"></i></div><b>' + w.weight + '%</b></div>';
    }).join('');
  }

  // ---------- investor alerts (project broadcasts)
  function showError(id, message) {
    var el = $('#err-' + id);
    el.textContent = message;
    return el;
  }

  function bindAlerts() {
    var form = $('#alert-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fullName = form.elements.namedItem('fullName');
      var email = form.elements.namedItem('email');
      var consent = form.elements.namedItem('consent');
      var types = $$('input[name="types"]:checked', form).map(function (c) { return c.value; });

      ['fullName', 'email', 'types', 'consent'].forEach(function (id) { $('#err-' + id).textContent = ''; });
      [fullName, email, consent].forEach(function (el) { el.removeAttribute('aria-invalid'); });

      var errors = [];
      if (fullName.value.trim().length < 2) errors.push(['fullName', 'Enter your full name.', fullName]);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) errors.push(['email', 'Enter a valid email address.', email]);
      if (!types.length) errors.push(['types', 'Choose at least one property type.', null]);
      if (!consent.checked) errors.push(['consent', 'Accept the privacy notice to sign up.', consent]);

      if (errors.length) {
        var first = null;
        errors.forEach(function (x) {
          var el = showError(x[0], x[1]);
          if (x[2]) x[2].setAttribute('aria-invalid', 'true');
          if (!first) first = el;
        });
        first.focus();
        return;
      }

      var investorType = form.querySelector('input[name="investorType"]:checked');
      var record = {
        fullName: fullName.value.trim(),
        email: email.value.trim(),
        phone: form.elements.namedItem('phone').value.trim(),
        investorType: investorType ? investorType.value : 'Not stated',
        country: form.elements.namedItem('country').value,
        budget: form.elements.namedItem('budget').value,
        types: types,
        minRating: form.elements.namedItem('minRating').value,
        marketing: form.elements.namedItem('marketing').checked,
        createdAt: new Date().toISOString()
      };
      var list = store.get('brix.alerts', []);
      list.push(record);
      store.set('brix.alerts', list);

      form.reset();
      $('#alert-result').innerHTML = '<div class="success"><b>You are on the list, ' + esc(record.fullName.split(' ')[0]) +
        '.</b><p>We will send broadcasts for ' + esc(record.types.join(', ')) + '. Minimum rating: ' +
        esc(record.minRating) + '. Prototype: saved in this browser only until the backend is connected.</p></div>';
      toast('Alert saved.');
    });
  }

  // ---------- theme, menu, toast, motion
  function bindTheme() {
    var btn = $('#theme-btn');
    if (!btn) return;
    var saved = store.get('brix.theme', null);
    if (saved) document.documentElement.setAttribute('data-theme', saved);

    function effective() {
      return document.documentElement.getAttribute('data-theme') ||
        (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    }
    function label() {
      var next = effective() === 'dark' ? 'light' : 'dark';
      btn.setAttribute('aria-label', 'Switch to ' + next + ' mode');
      btn.textContent = next === 'light' ? '☀' : '☾';
    }
    btn.addEventListener('click', function () {
      var next = effective() === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      store.set('brix.theme', next);
      label();
    });
    label();
  }

  function bindMenu() {
    var header = $('.site-header'), btn = $('#menu-btn');
    btn.addEventListener('click', function () {
      var open = header.classList.toggle('menu-open');
      btn.setAttribute('aria-expanded', String(open));
    });
    $$('.nav a').forEach(function (a) {
      a.addEventListener('click', function () {
        header.classList.remove('menu-open');
        btn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  function toast(message) {
    var box = $('#toasts');
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    box.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 300);
    }, 3500);
  }

  function setupReveal() {
    document.documentElement.classList.add('js');
    var items = $$('.reveal');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }

  function countUp(el, target) {
    if (reduceMotion || !window.requestAnimationFrame) return;
    var start = null, duration = 900;
    function frame(ts) {
      if (start === null) start = ts;
      var t = Math.min(1, (ts - start) / duration);
      el.textContent = eur(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) window.requestAnimationFrame(frame);
    }
    window.requestAnimationFrame(frame);
  }

  // ---------- events
  function bindEvents() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var open = t.closest('[data-open]');
      if (open) { openProject(open.getAttribute('data-open')); return; }
      var chip = t.closest('[data-type]');
      if (chip) { state.type = chip.getAttribute('data-type'); renderChips(); renderGrid(); return; }
      var stage = t.closest('[data-stage]');
      if (stage) { renderStages(Number(stage.getAttribute('data-stage'))); return; }
      var remove = t.closest('[data-remove]');
      if (remove) { removeAllocation(Number(remove.getAttribute('data-remove'))); }
    });

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (t && t.hasAttribute && t.hasAttribute('data-basket')) {
        toggleBasket(t.getAttribute('data-basket'), t.checked);
      }
    });

    $('#sort').addEventListener('change', function (e) {
      state.sort = e.target.value;
      renderGrid();
    });
    $('#bk-total').addEventListener('input', renderBasket);
    $('#bk-strategy').addEventListener('change', renderBasket);
    $('#bk-confirm').addEventListener('click', confirmBasket);

    $('#stepper').addEventListener('keydown', function (e) {
      var n = state.stage, count = D.stages.length;
      if (e.key === 'ArrowRight') n = (n + 1) % count;
      else if (e.key === 'ArrowLeft') n = (n - 1 + count) % count;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = count - 1;
      else return;
      e.preventDefault();
      renderStages(n);
      $('#tab-' + n).focus();
    });

    dialog.addEventListener('click', function (e) {
      var t = e.target;
      if (t === dialog || (t.closest && t.closest('[data-close]'))) closeDialog();
    });
  }

  function init() {
    bindTheme();
    bindMenu();
    setupReveal();
    bindEvents();
    $('#stat-projects').textContent = String(D.projects.length);
    renderStages(0);
    renderWeights();
    bindRate();
    renderRate();
    bindAlerts();
    renderAll();
    countUp($('#stat-allocated'), totalFunded());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
