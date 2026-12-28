/* BIR deadline calendar by taxpayer type — pure logic. No DOM, no network.
   Loaded as a browser global (window.BIR) and as a CommonJS module for node --test.

   Dates are ISO strings "YYYY-MM-DD"; all arithmetic goes through Date.UTC so no time zone
   can shift a day. A deadline has a STATUTORY date (what the rule says) and a DUE date (the
   statutory date rolled forward to the next working day when it lands on a Saturday, Sunday
   or a listed holiday). The year calendar is every deadline whose DUE date is in the year, so a
   30 December deadline that rolls to 2 January belongs to the new year's calendar.

   Rules implemented are the ones in force from taxable year 2024 (quarterly-only VAT and
   percentage tax, TRAIN-era withholding returns, RR 26-2002 eFPS staggering). */
(function (root) {
  "use strict";

  var MIN_YEAR = 2024, MAX_YEAR = 2100;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MON = MONTHS.map(function (m) { return m.slice(0, 3); });
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  /* ---- dates ---- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  /* month and day may overflow or underflow (month 13, day 0, day 91): Date.UTC normalises them */
  function iso(y, m, d) {
    var t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate());
  }
  function parts(s) { return { y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8, 10) }; }
  function addDays(s, n) { var p = parts(s); return iso(p.y, p.m, p.d + n); }
  function weekday(s) { var p = parts(s); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); }
  function monthEnd(y, m) { return iso(y, m + 1, 0); }
  function isDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = parts(s);
    return iso(p.y, p.m, p.d) === s;
  }
  function human(s) { var p = parts(s); return DAYS[weekday(s)] + " " + p.d + " " + MON[p.m - 1] + " " + p.y; }

  /* ---- holidays ---- */
  /* Easter Sunday, Gregorian calendar (anonymous / Meeus–Jones–Butcher algorithm). */
  function easter(year) {
    var a = year % 19, b = Math.floor(year / 100), c = year % 100;
    var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(year, month, day);
  }

  /* Nationwide holidays that fall on the same date (or the same rule) every year. Dates set by
     yearly proclamation (Eid'l Fitr, Eid'l Adha, Chinese New Year, Black Saturday, moved or
     added days) are NOT here: the user adds them to the editable list. */
  function defaultHolidays(year) {
    var e = easter(year);
    var heroes = monthEnd(year, 8);
    while (weekday(heroes) !== 1) heroes = addDays(heroes, -1); // last Monday of August
    return [
      { date: iso(year, 1, 1), name: "New Year's Day" },
      { date: addDays(e, -3), name: "Maundy Thursday" },
      { date: addDays(e, -2), name: "Good Friday" },
      { date: iso(year, 4, 9), name: "Araw ng Kagitingan" },
      { date: iso(year, 5, 1), name: "Labor Day" },
      { date: iso(year, 6, 12), name: "Independence Day" },
      { date: iso(year, 8, 21), name: "Ninoy Aquino Day" },
      { date: heroes, name: "National Heroes Day" },
      { date: iso(year, 11, 1), name: "All Saints' Day" },
      { date: iso(year, 11, 30), name: "Bonifacio Day" },
      { date: iso(year, 12, 8), name: "Feast of the Immaculate Conception" },
      { date: iso(year, 12, 25), name: "Christmas Day" },
      { date: iso(year, 12, 30), name: "Rizal Day" },
      { date: iso(year, 12, 31), name: "Last day of the year" }
    ].sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  }

  function holidaysText(list) {
    return list.map(function (h) { return h.date + " " + h.name; }).join("\n");
  }

  /* One holiday per line: "YYYY-MM-DD optional name". Blank lines and # comments are skipped.
     Returns the valid holidays and the 1-based numbers of the lines that could not be read. */
  function parseHolidays(text) {
    var holidays = [], badLines = [];
    String(text == null ? "" : text).split(/\r?\n/).forEach(function (raw, i) {
      var line = raw.trim();
      if (!line || line.charAt(0) === "#") return;
      var m = /^(\d{4}-\d{2}-\d{2})(?:\s+(.*))?$/.exec(line);
      if (!m || !isDate(m[1])) { badLines.push(i + 1); return; }
      holidays.push({ date: m[1], name: (m[2] || "Holiday").trim() });
    });
    return { holidays: holidays, badLines: badLines };
  }

  function nextWorkingDay(s, holidayMap) {
    while (weekday(s) === 0 || weekday(s) === 6 || holidayMap[s]) s = addDays(s, 1);
    return s;
  }

  /* ---- profiles and filing channels ---- */
  var PROFILES = [
    { key: "ind8", entity: "individual", biz: "none", label: "Self-employed / professional — 8% income tax option" },
    { key: "indPT", entity: "individual", biz: "pt", label: "Self-employed / professional — non-VAT, percentage tax" },
    { key: "indVAT", entity: "individual", biz: "vat", label: "Self-employed / professional — VAT-registered" },
    { key: "corpPT", entity: "corp", biz: "pt", label: "Corporation / partnership — non-VAT, percentage tax" },
    { key: "corpVAT", entity: "corp", biz: "vat", label: "Corporation / partnership — VAT-registered" }
  ];
  function profile(key) {
    for (var i = 0; i < PROFILES.length; i++) if (PROFILES[i].key === key) return PROFILES[i];
    return null;
  }

  /* eFPS staggered filing (RR 26-2002): day of the following month for e-filing, by industry
     group. e-Payment for every group is due on the 15th. Non-eFPS filers file and pay by the 10th. */
  var GROUP_DAY = { A: 15, B: 14, C: 13, D: 12, E: 11 };
  var MANUAL_DAY = 10, EFPS_PAY_DAY = 15;
  /* December 1601-C only (not 0619-E, which has no December return): non-eFPS filers file and pay
     by 15 January; eFPS groups e-file on their usual group day and e-pay by 20 January.
     Source: Forvis Mazars January 2026 tax calendar,
     https://www.forvismazars.com/ph/en/insights/tax-deadlines/january-2026-tax-calendar
     (checked 22 December 2026; the same 20 January pay date appears in the 2024-2026 calendars). */
  var DEC_1601C_DAY = 15, DEC_1601C_EFPS_PAY_DAY = 20;
  var CHANNELS = [
    { key: "manual", label: "Not on eFPS (eBIRForms / manual)" },
    { key: "A", label: "eFPS — Group A" },
    { key: "B", label: "eFPS — Group B" },
    { key: "C", label: "eFPS — Group C" },
    { key: "D", label: "eFPS — Group D" },
    { key: "E", label: "eFPS — Group E" }
  ];
  /* Indicative only: the taxpayer's eFPS enrolment and RR 26-2002 govern. */
  var GROUP_HINTS = {
    A: "insurance and pension funding, activities auxiliary to financial intermediation, construction, water transport, hotels and restaurants, land transport",
    B: "manufacturing (food, textiles, chemicals, metals, machinery, furniture and the like), financial intermediation, mining and quarrying",
    C: "retail and wholesale trade, sale and repair of motor vehicles and automotive fuel, water collection and distribution, computer and related activities, real estate",
    D: "air transport, electricity, gas and steam supply, postal and telecommunications, publishing and printing, recreational and cultural activities, recycling, renting of goods and equipment",
    E: "membership organisations, health and social work, education, public administration, research and development, agriculture, forestry, fishing, other and unclassified services"
  };

  function fail(msg) { throw new RangeError(msg); }

  function normalise(o) {
    o = o || {};
    var p = profile(o.profile) || fail("Unknown taxpayer profile.");
    var year = Number(o.year);
    if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) fail("Year must be a whole number from " + MIN_YEAR + " to " + MAX_YEAR + ".");
    var channel = o.channel == null ? "manual" : String(o.channel);
    if (channel !== "manual" && !GROUP_DAY[channel]) fail("Unknown filing channel.");
    // Individuals are always on the calendar year; only corporations may use a fiscal year.
    var fy = p.entity === "corp" && o.fyEndMonth != null ? Number(o.fyEndMonth) : 12;
    if (!Number.isInteger(fy) || fy < 1 || fy > 12) fail("Fiscal year-end month must be 1 to 12.");
    var hol = o.holidays == null ? defaultHolidays(year) : o.holidays;
    var map = {};
    // the neighbouring years' built-in lists catch a roll across 31 December in either direction
    hol.concat(defaultHolidays(year - 1), defaultHolidays(year + 1)).forEach(function (h) {
      var d = typeof h === "string" ? h : h && h.date;
      if (!isDate(d)) fail("Holiday dates must be YYYY-MM-DD.");
      if (!map[d]) map[d] = (typeof h === "object" && h.name) || "Holiday";
    });
    return { p: p, year: year, channel: channel, fy: fy, holidays: map, employees: !!o.employees, expanded: !!o.expanded };
  }

  /* ---- the calendar ---- */
  function calendar(options) {
    var c = normalise(options), Y = c.year, out = [];
    var eFPS = c.channel !== "manual";

    function add(form, title, kind, period, statutory, extra) {
      var due = nextWorkingDay(statutory, c.holidays);
      if (+due.slice(0, 4) !== Y) return;
      var e = { form: form, title: title, kind: kind, period: period, statutory: statutory, due: due, payBy: null, note: "" };
      if (extra) for (var k in extra) e[k] = extra[k];
      e.moved = e.due !== e.statutory;
      // why it moved: the holiday's name, or the weekend day the statutory date fell on
      e.movedWhy = e.moved ? (c.holidays[statutory] || DAYS[weekday(statutory)]) : "";
      out.push(e);
    }
    /* monthly withholding remittance for month (y, m): due in the following month */
    function staggered(form, title, y, m) {
      var period = MONTHS[m - 1] + " " + y, dec = form === "1601-C" && m === 12;
      if (!eFPS) return add(form, title, "withholding", period, iso(y, m + 1, dec ? DEC_1601C_DAY : MANUAL_DAY),
        dec ? { note: "The December return is due on 15 January, not the 10th." } : null);
      add(form, title, "withholding", period, iso(y, m + 1, GROUP_DAY[c.channel]),
        { payBy: nextWorkingDay(iso(y, m + 1, dec ? DEC_1601C_EFPS_PAY_DAY : EFPS_PAY_DAY), c.holidays),
          note: "eFPS Group " + c.channel + " e-filing date." + (dec ? " The December return is e-paid by 20 January, not the 15th." : "") });
    }
    /* quarter k (1-4) of the taxable year ending in month c.fy of year fyYear: its last day */
    function quarterEnd(fyYear, k) { return monthEnd(fyYear, c.fy - 12 + 3 * k); }
    function quarterLabel(fyYear, k) {
      var end = parts(quarterEnd(fyYear, k));
      if (c.fy === 12) return "Q" + k + " " + fyYear + " (" + MON[end.m - 3] + "–" + MON[end.m - 1] + ")";
      return "Fiscal Q" + k + ", quarter ended " + end.d + " " + MON[end.m - 1] + " " + end.y;
    }
    function yearLabel(fyYear) {
      return c.fy === 12 ? "Taxable year " + fyYear : "Fiscal year ended " + parts(monthEnd(fyYear, c.fy)).d + " " + MON[c.fy - 1] + " " + fyYear;
    }

    for (var yy = Y - 1; yy <= Y + 1; yy++) {
      var k, m, q;

      /* income tax */
      if (c.p.entity === "individual") {
        var annual = c.p.biz === "none" ? "1701A" : "1701A or 1701";
        add(annual, "Annual income tax return", "income", "Taxable year " + (yy - 1), iso(yy, 4, 15), {
          note: (c.p.biz === "none" ? "" : "1701A if you earn only from business or profession and use the optional standard deduction; 1701 if you itemise deductions or also earn compensation. ") +
            "If the tax due is over ₱2,000 you may pay in two instalments; the second is due 15 October."
        });
        var qDue = [[5, 15], [8, 15], [11, 15]];
        for (k = 1; k <= 3; k++) {
          add("1701Q", "Quarterly income tax return", "income", quarterLabel(yy, k), iso(yy, qDue[k - 1][0], qDue[k - 1][1]), {
            note: k === 1 && c.p.biz === "none" ? "The 8% option is elected at registration or with the first quarterly return of the year, and then holds for the whole year." : ""
          });
        }
      } else {
        // 60 days after each of the first three quarters; 15th day of the 4th month after year-end
        for (k = 1; k <= 3; k++) {
          add("1702Q", "Quarterly income tax return", "income", quarterLabel(yy, k), addDays(quarterEnd(yy, k), 60));
        }
        add("1702-RT", "Annual income tax return", "income", yearLabel(yy), iso(yy, c.fy + 4, 15), {
          note: "Use 1702-EX if wholly exempt, or 1702-MX if you have income under more than one tax regime."
        });
      }

      /* business tax: 25th day after the close of each taxable quarter */
      if (c.p.biz !== "none") {
        for (k = 1; k <= 4; k++) {
          var qe = parts(quarterEnd(yy, k)), ql = quarterLabel(yy, k);
          if (c.p.biz === "pt") {
            add("2551Q", "Quarterly percentage tax return", "business", ql, iso(qe.y, qe.m + 1, 25));
          } else {
            add("2550Q", "Quarterly VAT return", "business", ql, iso(qe.y, qe.m + 1, 25));
            // shortcut: eFPS day 30 is clamped to the month's last day, so a quarter ending in
            // January gives 28/29 February; confirm with the RDO if your fiscal quarter ends in January.
            var slsp = eFPS ? Math.min(30, parts(monthEnd(qe.y, qe.m + 1)).d) : 25;
            add("SLSP", "Summary lists of sales and purchases", "info", ql, iso(qe.y, qe.m + 1, slsp), {
              note: eFPS ? "eFPS filers submit by the 30th; non-eFPS filers by the 25th." : ""
            });
          }
        }
      }

      /* withholding on compensation (only if you have employees) */
      if (c.employees) {
        for (m = 1; m <= 12; m++) staggered("1601-C", "Monthly remittance of tax withheld on compensation", yy, m);
        add("1604-C", "Annual information return of tax withheld on compensation, with alphalist", "info", "Calendar year " + (yy - 1), iso(yy, 1, 31));
        add("2316", "Give every employee a Form 2316 certificate", "info", "Calendar year " + (yy - 1), iso(yy, 1, 31));
        add("2316", "Submit employees' Form 2316 copies to the BIR", "info", "Calendar year " + (yy - 1), iso(yy, 2, 28), {
          note: "For employees who qualify for substituted filing."
        });
      }

      /* expanded (creditable) withholding (only if you withhold on rent, professional fees and the like).
         Withholding quarters are calendar quarters whatever the fiscal year. */
      if (c.expanded) {
        for (q = 1; q <= 4; q++) {
          var m3 = q * 3, qName = "Q" + q + " " + yy + " (" + MON[m3 - 3] + "–" + MON[m3 - 1] + ")";
          staggered("0619-E", "Monthly remittance of expanded withholding tax", yy, m3 - 2);
          staggered("0619-E", "Monthly remittance of expanded withholding tax", yy, m3 - 1);
          add("1601-EQ", "Quarterly expanded withholding tax return, with the quarterly alphalist of payees (QAP)", "withholding", qName, monthEnd(yy, m3 + 1));
          add("2307", "Issue Form 2307 certificates to the payees you withheld from", "info", qName, iso(yy, m3 + 1, 20));
        }
        add("1604-E", "Annual information return of creditable tax withheld (expanded), with alphalist", "info", "Calendar year " + (yy - 1), iso(yy, 3, 1));
      }
    }

    return out.sort(function (a, b) {
      return a.due < b.due ? -1 : a.due > b.due ? 1 : a.form < b.form ? -1 : a.form > b.form ? 1 : 0;
    });
  }

  /* first deadline due on or after today (ISO), or null when the year is over */
  function nextDue(entries, today) {
    for (var i = 0; i < entries.length; i++) if (entries[i].due >= today) return entries[i];
    return null;
  }
  function daysBetween(from, to) {
    var a = parts(from), b = parts(to);
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  }

  /* how many times each form appears, in calendar order */
  function summary(entries) {
    var order = [], count = {};
    entries.forEach(function (e) {
      if (!count[e.form]) { count[e.form] = 0; order.push(e.form); }
      count[e.form]++;
    });
    return order.map(function (f) { return { form: f, count: count[f] }; });
  }

  /* ---- iCalendar export (RFC 5545): one all-day event per deadline ---- */
  function icsEscape(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  /* Lines are folded at 75 octets; a continuation starts with one space. */
  function icsFold(line) {
    var out = [], cur = "", bytes = 0;
    Array.from(line).forEach(function (ch) {
      var n = ch.codePointAt(0), w = n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4;
      if (bytes + w > 75) { out.push(cur); cur = " "; bytes = 1; }
      cur += ch; bytes += w;
    });
    out.push(cur);
    return out.join("\r\n");
  }
  /* stamp: "YYYYMMDDTHHMMSSZ" supplied by the caller so the output is deterministic */
  function toICS(entries, stamp) {
    if (!/^\d{8}T\d{6}Z$/.test(stamp)) fail("stamp must look like 20260101T000000Z.");
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Open MSME//BIR deadline calendar//EN", "CALSCALE:GREGORIAN"];
    entries.forEach(function (e, i) {
      var desc = e.title + ". Period: " + e.period + "." +
        (e.moved ? " Moved from " + human(e.statutory) + " (" + e.movedWhy + ")." : "") +
        (e.payBy ? " e-Payment due " + human(e.payBy) + "." : "") +
        (e.note ? " " + e.note : "") + " Confirm against the current BIR tax calendar.";
      lines.push("BEGIN:VEVENT",
        "UID:" + e.due + "-" + i + "-" + e.form.replace(/[^A-Za-z0-9-]/g, "") + "@openmsme-bir-calendar",
        "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + e.due.replace(/-/g, ""),
        "DTEND;VALUE=DATE:" + addDays(e.due, 1).replace(/-/g, ""),
        "SUMMARY:" + icsEscape("BIR " + e.form + " — " + e.period),
        "DESCRIPTION:" + icsEscape(desc),
        "TRANSP:TRANSPARENT",
        "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(icsFold).join("\r\n") + "\r\n";
  }

  var api = {
    MIN_YEAR: MIN_YEAR, MAX_YEAR: MAX_YEAR, MONTHS: MONTHS, PROFILES: PROFILES, CHANNELS: CHANNELS,
    GROUP_DAY: GROUP_DAY, GROUP_HINTS: GROUP_HINTS,
    iso: iso, addDays: addDays, weekday: weekday, monthEnd: monthEnd, isDate: isDate, human: human,
    easter: easter, defaultHolidays: defaultHolidays, holidaysText: holidaysText, parseHolidays: parseHolidays,
    nextWorkingDay: nextWorkingDay, profile: profile, calendar: calendar, nextDue: nextDue,
    daysBetween: daysBetween, summary: summary, toICS: toICS
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BIR = api;
})(typeof self !== "undefined" ? self : this);
