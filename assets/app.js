/* BIR deadline calendar — DOM wiring. All rules live in bir.js. No network. */
(function () {
  "use strict";
  var B = window.BIR;
  var KEY = "omsme-bir-calendar";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fill(select, items) {
    items.forEach(function (it) {
      var o = el("option", null, it.label);
      o.value = it.key;
      select.appendChild(o);
    });
  }

  var now = new Date();
  var today = B.iso(now.getFullYear(), now.getMonth() + 1, now.getDate()); // the user's local date
  var thisYear = Math.min(B.MAX_YEAR, Math.max(B.MIN_YEAR, now.getFullYear()));

  /* holidays: { "2026": "edited text" } — only years the user changed are kept */
  var state = { profile: "ind8", year: thisYear, channel: "manual", fyEndMonth: 12, employees: false, expanded: false, holidays: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") {
      if (B.profile(saved.profile)) state.profile = saved.profile;
      if (saved.channel === "manual" || B.GROUP_DAY[saved.channel]) state.channel = saved.channel;
      if (Number.isInteger(saved.fyEndMonth) && saved.fyEndMonth >= 1 && saved.fyEndMonth <= 12) state.fyEndMonth = saved.fyEndMonth;
      state.employees = !!saved.employees;
      state.expanded = !!saved.expanded;
      if (saved.holidays && typeof saved.holidays === "object") {
        Object.keys(saved.holidays).forEach(function (y) {
          if (typeof saved.holidays[y] === "string") state.holidays[y] = saved.holidays[y];
        });
      }
    }
  } catch (e) { /* private mode or corrupt entry: start from defaults */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } }

  fill($("profile"), B.PROFILES);
  fill($("channel"), B.CHANNELS);
  fill($("fy"), B.MONTHS.map(function (m, i) { return { key: String(i + 1), label: m + (i === 11 ? " (calendar year)" : "") }; }));
  $("year").min = B.MIN_YEAR;
  $("year").max = B.MAX_YEAR;
  $("profile").value = state.profile;
  $("channel").value = state.channel;
  $("fy").value = String(state.fyEndMonth);
  $("year").value = state.year;
  $("employees").checked = state.employees;
  $("expanded").checked = state.expanded;

  var entries = [];

  function defaultText(year) { return B.holidaysText(B.defaultHolidays(year)); }
  function loadHolidays() {
    var t = state.holidays[state.year];
    $("holidays").value = t == null ? defaultText(state.year) : t;
    $("hol-year").textContent = state.year;
  }

  function readYear() {
    var raw = $("year").value.trim(), y = Number(raw);
    var ok = /^\d{4}$/.test(raw) && y >= B.MIN_YEAR && y <= B.MAX_YEAR;
    $("year").setAttribute("aria-invalid", ok ? "false" : "true");
    $("year-err").textContent = ok ? "" : "Enter a year from " + B.MIN_YEAR + " to " + B.MAX_YEAR + ". Rules before " + B.MIN_YEAR + " were different.";
    return ok ? y : null;
  }

  function deadline(e, nextOne) {
    var p = e.due.split("-");
    var li = el("li", "dl " + e.kind + (state.year === +today.slice(0, 4) && e.due < today ? " past" : "") + (e === nextOne ? " next" : ""));
    var when = el("div", "when");
    when.appendChild(el("b", null, String(+p[2])));
    when.appendChild(el("span", null, B.human(e.due).slice(0, 3)));
    var body = el("div");
    body.appendChild(el("div", "form", e.form));
    body.appendChild(el("div", "period", e.period));
    body.appendChild(el("div", "title", e.title));
    if (e.moved) body.appendChild(el("span", "flag moved", "Moved from " + B.human(e.statutory).replace(/ \d{4}$/, "") + (/^(Sat|Sun)$/.test(e.movedWhy) ? "" : " · " + e.movedWhy)));
    if (e.payBy) body.appendChild(el("span", "flag", "e-Pay by " + B.human(e.payBy).replace(/ \d{4}$/, "")));
    if (e.note) body.appendChild(el("div", "more", e.note));
    li.appendChild(when);
    li.appendChild(body);
    return li;
  }

  function render() {
    var year = readYear();
    if (year == null) return; // keep the last good calendar on screen
    if (year !== state.year) { state.year = year; loadHolidays(); }
    state.profile = $("profile").value;
    state.channel = $("channel").value;
    state.fyEndMonth = Number($("fy").value);
    state.employees = $("employees").checked;
    state.expanded = $("expanded").checked;

    var prof = B.profile(state.profile), corp = prof.entity === "corp";
    $("fy-field").hidden = !corp;
    $("group-hint").textContent = state.channel === "manual" ? "" :
      "Group " + state.channel + " typically covers: " + B.GROUP_HINTS[state.channel] + ". Indicative only — your eFPS enrolment and RR 26-2002 decide your group.";

    var parsed = B.parseHolidays($("holidays").value);
    $("holidays").setAttribute("aria-invalid", parsed.badLines.length ? "true" : "false");
    $("hol-err").textContent = parsed.badLines.length ?
      "Line " + parsed.badLines.join(", ") + " is not a date in the form YYYY-MM-DD and was ignored." : "";

    function build(y, holidays) {
      return B.calendar({ profile: state.profile, year: y, channel: state.channel, fyEndMonth: state.fyEndMonth,
        employees: state.employees, expanded: state.expanded, holidays: holidays });
    }
    entries = build(year, parsed.holidays);
    save();

    /* headline */
    var current = year === +today.slice(0, 4);
    var next = current ? B.nextDue(entries, today) : entries[0];
    if (current && !next && year < B.MAX_YEAR) { // this year is finished: look into the next one
      var t = state.holidays[year + 1];
      next = build(year + 1, t == null ? undefined : B.parseHolidays(t).holidays)[0];
    }
    $("next-k").textContent = current ? "Next deadline" : "First deadline of " + year;
    if (next) {
      var days = B.daysBetween(today, next.due);
      $("next-v").textContent = B.human(next.due);
      $("next-sub").textContent = next.form + " — " + next.period +
        (current ? " · " + (days === 0 ? "due today" : days === 1 ? "due tomorrow" : "in " + days + " days") : "") +
        (+next.due.slice(0, 4) !== year ? " · nothing left in " + year + ", see the " + (year + 1) + " calendar" : "");
    } else {
      $("next-v").textContent = "—";
      $("next-sub").textContent = "No deadlines for this profile.";
    }

    /* summary by form */
    var tbody = $("summary").tBodies[0];
    tbody.textContent = "";
    B.summary(entries).forEach(function (s) {
      var first = entries.filter(function (e) { return e.form === s.form; })[0];
      var tr = el("tr");
      tr.appendChild(el("td", null, s.form));
      tr.appendChild(el("td", null, s.form === "2316" ? "Employee tax certificates: issue, then submit copies" : first.title));
      tr.appendChild(el("td", "num", String(s.count)));
      tbody.appendChild(tr);
    });
    var total = el("tr", "total");
    total.appendChild(el("td", null, "Total"));
    total.appendChild(el("td", null, "deadlines in " + year));
    total.appendChild(el("td", "num", String(entries.length)));
    tbody.appendChild(total);

    /* month cards */
    $("caption").textContent = year + " · " + prof.label + " · " + $("channel").selectedOptions[0].textContent +
      (corp && state.fyEndMonth !== 12 ? " · fiscal year ending " + B.MONTHS[state.fyEndMonth - 1] : "");
    var months = $("months");
    months.textContent = "";
    B.MONTHS.forEach(function (name, i) {
      var mine = entries.filter(function (e) { return +e.due.slice(5, 7) === i + 1; });
      var card = el("section", "month");
      var h = el("h3", null, name);
      h.appendChild(el("span", "n", mine.length ? mine.length + (mine.length === 1 ? " deadline" : " deadlines") : ""));
      card.appendChild(h);
      if (!mine.length) card.appendChild(el("p", "none", "No BIR deadlines for your profile."));
      else {
        var ul = el("ul");
        mine.forEach(function (e) { ul.appendChild(deadline(e, current ? next : null)); });
        card.appendChild(ul);
      }
      months.appendChild(card);
    });
    $("ics-msg").textContent = "";
  }

  ["profile", "channel", "fy", "employees", "expanded"].forEach(function (id) { $(id).addEventListener("change", render); });
  $("year").addEventListener("input", render);
  $("holidays").addEventListener("input", function () {
    var t = $("holidays").value;
    if (t === defaultText(state.year)) delete state.holidays[state.year];
    else state.holidays[state.year] = t;
    render();
  });
  $("hol-reset").addEventListener("click", function () {
    delete state.holidays[state.year];
    loadHolidays();
    render();
  });
  $("print").addEventListener("click", function () { window.print(); });
  $("ics").addEventListener("click", function () {
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    var blob = new Blob([B.toICS(entries, stamp)], { type: "text/calendar" });
    var a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bir-deadlines-" + state.year + ".ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    $("ics-msg").textContent = entries.length + " deadlines saved to " + a.download + ". Open it to import into your calendar app.";
  });

  loadHolidays();
  render();
})();
