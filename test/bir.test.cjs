"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../assets/bir.js");

const cal = (o) => B.calendar(o);
const rows = (o) => cal(o).map((e) => e.due + " " + e.form);
const find = (list, form, period) => list.find((e) => e.form === form && e.period.includes(period));

test("date helpers: overflow, month end, leap years, weekdays", () => {
  assert.equal(B.iso(2026, 13, 10), "2027-01-10");
  assert.equal(B.monthEnd(2028, 2), "2028-02-29");
  assert.equal(B.monthEnd(2026, 2), "2026-02-28");
  assert.equal(B.addDays("2026-03-31", 60), "2026-05-30");
  assert.equal(B.weekday("2026-05-10"), 0); // a Sunday
  assert.equal(B.isDate("2026-02-30"), false);
  assert.equal(B.isDate("2026-2-3"), false);
  assert.equal(B.daysBetween("2026-12-30", "2027-01-02"), 3);
});

test("Easter and the default holiday list", () => {
  assert.deepEqual([2022, 2024, 2025, 2026].map(B.easter), ["2022-04-17", "2024-03-31", "2025-04-20", "2026-04-05"]);
  const h = B.defaultHolidays(2026);
  const on = (d) => (h.find((x) => x.date === d) || {}).name;
  assert.equal(on("2026-04-02"), "Maundy Thursday");
  assert.equal(on("2026-04-03"), "Good Friday");
  assert.equal(on("2026-08-31"), "National Heroes Day"); // last Monday of August
  assert.equal(on("2026-12-30"), "Rizal Day");
  assert.equal(h.length, 14);
  assert.deepEqual(h.map((x) => x.date), h.map((x) => x.date).slice().sort());
});

test("holiday list parsing: names optional, comments skipped, bad lines reported", () => {
  const r = B.parseHolidays("2026-03-20 Eid'l Fitr\n\n# proclaimed\n2026-02-17\nnot a date\n2026-02-30 nope\n");
  assert.deepEqual(r.holidays, [{ date: "2026-03-20", name: "Eid'l Fitr" }, { date: "2026-02-17", name: "Holiday" }]);
  assert.deepEqual(r.badLines, [5, 6]);
  const round = B.parseHolidays(B.holidaysText(B.defaultHolidays(2027)));
  assert.deepEqual(round.holidays, B.defaultHolidays(2027));
});

test("8% self-employed: exactly one annual and three quarterly income tax returns, no percentage tax", () => {
  assert.deepEqual(rows({ profile: "ind8", year: 2026 }), [
    "2026-04-15 1701A",
    "2026-05-15 1701Q",
    "2026-08-17 1701Q", // 15 August 2026 is a Saturday
    "2026-11-16 1701Q" // 15 November 2026 is a Sunday
  ]);
  const q2 = find(cal({ profile: "ind8", year: 2026 }), "1701Q", "Q2");
  assert.equal(q2.statutory, "2026-08-15");
  assert.equal(q2.moved, true);
  assert.equal(q2.movedWhy, "Sat");
  assert.equal(find(cal({ profile: "ind8", year: 2026 }), "1701A", "2025").period, "Taxable year 2025");
});

test("non-VAT individual adds four 2551Q; VAT individual adds 2550Q and SLSP instead", () => {
  const pt = B.summary(cal({ profile: "indPT", year: 2025 }));
  assert.deepEqual(pt.map((s) => s.form + "x" + s.count).sort(), ["1701A or 1701x1", "1701Qx3", "2551Qx4"]);
  assert.deepEqual(cal({ profile: "indPT", year: 2025 }).filter((e) => e.form === "2551Q").map((e) => e.statutory),
    ["2025-01-25", "2025-04-25", "2025-07-25", "2025-10-25"]);
  const vat = B.summary(cal({ profile: "indVAT", year: 2025 }));
  assert.deepEqual(vat.map((s) => s.form + "x" + s.count).sort(), ["1701A or 1701x1", "1701Qx3", "2550Qx4", "SLSPx4"]);
  // 25 January 2026 is a Sunday: the Q4 2025 VAT return rolls to Monday
  assert.equal(find(cal({ profile: "indVAT", year: 2026 }), "2550Q", "Q4 2025").due, "2026-01-26");
});

test("calendar-year corporation: 1702Q 60 days after quarter end, annual on 15 April", () => {
  const c = cal({ profile: "corpVAT", year: 2025 });
  assert.deepEqual(c.filter((e) => e.form === "1702Q").map((e) => e.statutory), ["2025-05-30", "2025-08-29", "2025-11-29"]);
  assert.equal(find(c, "1702-RT", "2024").statutory, "2025-04-15");
  // published May 2026 calendar: 1702Q for the quarter ended 31 March falls on Saturday 30 May
  const q1 = find(cal({ profile: "corpVAT", year: 2026 }), "1702Q", "Q1 2026");
  assert.equal(q1.statutory, "2026-05-30");
  assert.equal(q1.due, "2026-06-01");
});

test("fiscal-year corporation (year ending 31 August), checked against the December 2024 calendar", () => {
  const c = cal({ profile: "corpVAT", year: 2024, fyEndMonth: 8 });
  const annual = find(c, "1702-RT", "31 Aug 2024");
  assert.equal(annual.statutory, "2024-12-15"); // 15th day of the 4th month after year-end
  assert.equal(annual.due, "2024-12-16"); // 15 December 2024 is a Sunday
  const vat = find(c, "2550Q", "30 Nov 2024");
  assert.equal(vat.statutory, "2024-12-25");
  assert.equal(vat.due, "2024-12-26");
  assert.equal(vat.movedWhy, "Christmas Day");
  assert.deepEqual(c.filter((e) => e.form === "1702Q").map((e) => e.statutory), ["2024-01-29", "2024-04-29", "2024-07-30"]);
});

test("60-day rule lands on 29 February in a leap year; year-end roll crosses into January", () => {
  const c = cal({ profile: "corpPT", year: 2028, fyEndMonth: 3 });
  assert.equal(find(c, "1702Q", "31 Dec 2027").due, "2028-02-29");
  // fiscal year ending 31 January: quarter ended 31 October + 60 days = 30 December (Rizal Day),
  // then 31 December and 1 January are holidays too
  // so the deadline belongs to the 2025 calendar, not the 2024 one
  const d = find(cal({ profile: "corpPT", year: 2025, fyEndMonth: 1 }), "1702Q", "31 Oct 2024");
  assert.equal(d.statutory, "2024-12-30");
  assert.equal(d.due, "2025-01-02");
  assert.equal(d.movedWhy, "Rizal Day");
  assert.equal(find(cal({ profile: "corpPT", year: 2024, fyEndMonth: 1 }), "1702Q", "31 Oct 2024"), undefined);
  // across 2024 and 2025 together, each of the six quarterly returns appears exactly once
  const both = cal({ profile: "corpPT", year: 2024, fyEndMonth: 1 }).concat(cal({ profile: "corpPT", year: 2025, fyEndMonth: 1 }));
  assert.equal(both.filter((e) => e.form === "1702Q").length, 6);
  assert.equal(new Set(both.filter((e) => e.form === "1702Q").map((e) => e.period)).size, 6);
});

test("individuals ignore a fiscal year-end month", () => {
  assert.deepEqual(rows({ profile: "indPT", year: 2026, fyEndMonth: 6 }), rows({ profile: "indPT", year: 2026 }));
});

test("withholding on compensation, non-eFPS: 10th of the following month, December on 15 January", () => {
  const c = cal({ profile: "ind8", year: 2026, employees: true });
  const w = c.filter((e) => e.form === "1601-C");
  assert.equal(w.length, 12);
  assert.equal(w[0].period, "December 2025");
  assert.equal(w[0].statutory, "2026-01-15"); // December return: 15 January, not the 10th
  assert.equal(w[0].due, "2026-01-15");
  assert.match(w[0].note, /December return is due on 15 January/); // the card says why it is not the 10th
  assert.equal(find(c, "1601-C", "November 2026").note, "");
  assert.equal(find(c, "1601-C", "November 2026").statutory, "2026-12-10"); // last month on the 10th
  assert.equal(find(cal({ profile: "ind8", year: 2027, employees: true }), "1601-C", "December 2026").due, "2027-01-15");
  // published May 2026 calendar: non-eFPS 1601-C for April falls on Sunday 10 May
  assert.equal(find(c, "1601-C", "April 2026").due, "2026-05-11");
  assert.equal(w.every((e) => e.payBy === null), true);
  assert.equal(find(c, "1604-C", "2025").due, "2026-02-02"); // 31 January 2026 is a Saturday
  assert.deepEqual(c.filter((e) => e.form === "2316").map((e) => e.statutory), ["2026-01-31", "2026-02-28"]);
});

test("eFPS staggered filing: Group E 11th to Group A 15th, e-payment on the 15th", () => {
  // December 2024 (November remittances): E 11, D 12, C 13, B 14 (Saturday), A 15 (Sunday)
  const due = (g) => find(cal({ profile: "corpVAT", year: 2024, channel: g, employees: true }), "1601-C", "November 2024");
  assert.deepEqual(["E", "D", "C", "B", "A"].map((g) => due(g).statutory),
    ["2024-12-11", "2024-12-12", "2024-12-13", "2024-12-14", "2024-12-15"]);
  assert.deepEqual(["E", "D", "C", "B", "A"].map((g) => due(g).due),
    ["2024-12-11", "2024-12-12", "2024-12-13", "2024-12-16", "2024-12-16"]);
  assert.equal(due("E").payBy, "2024-12-16");
  // December 1601-C: group e-filing days unchanged, e-payment by 20 January (Jan 2026 calendar)
  const dec = (g) => find(cal({ profile: "corpVAT", year: 2026, channel: g, employees: true }), "1601-C", "December 2025");
  assert.deepEqual(["E", "D", "C", "B", "A"].map((g) => dec(g).statutory),
    ["2026-01-11", "2026-01-12", "2026-01-13", "2026-01-14", "2026-01-15"]);
  assert.deepEqual(["E", "A"].map((g) => dec(g).payBy), ["2026-01-20", "2026-01-20"]);
  assert.match(dec("E").note, /^eFPS Group E e-filing date\. The December return is e-paid by 20 January/);
  // 15 January 2028 is a Saturday: the non-eFPS December 2027 return moves to Monday the 17th
  assert.equal(find(cal({ profile: "corpVAT", year: 2028, employees: true }), "1601-C", "December 2027").due, "2028-01-17");
  // 0619-E has no December return; its months keep the 10th / 15th pay day
  const e = cal({ profile: "corpVAT", year: 2026, channel: "B", expanded: true }).filter((x) => x.form === "0619-E");
  assert.equal(e.every((x) => !/^December/.test(x.period) && +x.payBy.slice(8) >= 15 && +x.payBy.slice(8) <= 17), true);
  // quarterly and annual returns are not staggered
  const pick = (g) => cal({ profile: "corpVAT", year: 2025, channel: g }).filter((e) => e.form !== "SLSP").map((e) => e.due + e.form);
  assert.deepEqual(pick("C"), pick("manual"));
});

test("SLSP: 25th for non-eFPS, 30th for eFPS", () => {
  const day = (ch) => find(cal({ profile: "indVAT", year: 2025, channel: ch }), "SLSP", "Q1 2025").statutory;
  assert.equal(day("manual"), "2025-04-25");
  assert.equal(day("D"), "2025-04-30");
  // eFPS, fiscal quarter ending January: the 30th does not exist in February, so the month's last day
  const feb = find(cal({ profile: "corpVAT", year: 2026, channel: "A", fyEndMonth: 4 }), "SLSP", "31 Jan 2026");
  assert.equal(feb.statutory, "2026-02-28");
});

test("expanded withholding: 0619-E for two months of each quarter, 1601-EQ at month end, 2307 by the 20th, 1604-E on 1 March", () => {
  const c = cal({ profile: "corpPT", year: 2025, expanded: true });
  assert.deepEqual(c.filter((e) => e.form === "0619-E").map((e) => e.period),
    ["January 2025", "February 2025", "April 2025", "May 2025", "July 2025", "August 2025", "October 2025", "November 2025"]);
  assert.deepEqual(c.filter((e) => e.form === "1601-EQ").map((e) => e.statutory), ["2025-01-31", "2025-04-30", "2025-07-31", "2025-10-31"]);
  assert.deepEqual(c.filter((e) => e.form === "2307").map((e) => e.statutory), ["2025-01-20", "2025-04-20", "2025-07-20", "2025-10-20"]);
  assert.equal(find(c, "1604-E", "2024").statutory, "2025-03-01");
  assert.equal(find(c, "1604-E", "2024").due, "2025-03-03"); // 1 March 2025 is a Saturday
  // withholding quarters stay calendar quarters for a fiscal-year corporation
  const fy = cal({ profile: "corpPT", year: 2025, expanded: true, fyEndMonth: 6 });
  assert.deepEqual(fy.filter((e) => e.form === "1601-EQ").map((e) => e.statutory), ["2025-01-31", "2025-04-30", "2025-07-31", "2025-10-31"]);
});

test("a full profile: VAT corporation with employees and expanded withholding has 44 deadlines", () => {
  const c = cal({ profile: "corpVAT", year: 2026, employees: true, expanded: true });
  assert.equal(c.length, 44);
  const n = {};
  B.summary(c).forEach((s) => { n[s.form] = s.count; });
  assert.deepEqual(n, { "1601-C": 12, "0619-E": 8, "1601-EQ": 4, "2307": 4, "2550Q": 4, SLSP: 4, "1702Q": 3, "1702-RT": 1, "1604-C": 1, "2316": 2, "1604-E": 1 });
});

test("user holidays move deadlines; an emptied list leaves only weekends", () => {
  const base = { profile: "ind8", year: 2025 };
  assert.equal(find(cal(base), "1701A", "2024").due, "2025-04-15");
  const moved = find(cal(Object.assign({ holidays: [{ date: "2025-04-15", name: "Local holiday" }, "2025-04-16"] }, base)), "1701A", "2024");
  assert.equal(moved.due, "2025-04-17"); // Maundy Thursday is not in this user list
  assert.equal(moved.movedWhy, "Local holiday");
  // with no holidays at all, Christmas Day 2025 (a Thursday) is an ordinary working day
  const c = cal({ profile: "corpVAT", year: 2025, fyEndMonth: 8, holidays: [] });
  assert.equal(find(c, "2550Q", "30 Nov 2025").due, "2025-12-25");
});

test("property: every due date is a working day in the year, on or after the statutory date, sorted", () => {
  for (const p of B.PROFILES) {
    for (const ch of B.CHANNELS) {
      for (const year of [2024, 2025, 2026, 2027, 2028, 2030]) {
        for (const fy of [12, 3, 1]) {
          const hol = B.defaultHolidays(year).concat(B.defaultHolidays(year - 1));
          const set = new Set(hol.map((h) => h.date));
          const c = cal({ profile: p.key, year, channel: ch.key, fyEndMonth: fy, employees: true, expanded: true });
          assert.ok(c.length > 0);
          let prev = "";
          for (const e of c) {
            assert.equal(e.due.slice(0, 4), String(year));
            assert.ok(e.due >= e.statutory);
            assert.ok(B.weekday(e.due) !== 0 && B.weekday(e.due) !== 6 && !set.has(e.due), e.due + " " + e.form);
            assert.ok(B.daysBetween(e.statutory, e.due) <= 6, "roll too long: " + e.statutory);
            assert.ok(e.due >= prev);
            prev = e.due;
            if (e.payBy) assert.ok(e.payBy >= e.due || ch.key === "A");
          }
        }
      }
    }
  }
});

test("invalid input is rejected, not guessed", () => {
  assert.throws(() => cal({ profile: "nope", year: 2026 }), RangeError);
  assert.throws(() => cal({ profile: "ind8", year: 2023 }), RangeError); // rules before 2024 differ
  assert.throws(() => cal({ profile: "ind8", year: 2026.5 }), RangeError);
  assert.throws(() => cal({ profile: "ind8", year: 2026, channel: "F" }), RangeError);
  assert.throws(() => cal({ profile: "corpPT", year: 2026, fyEndMonth: 13 }), RangeError);
  assert.throws(() => cal({ profile: "ind8", year: 2026, holidays: ["15/04/2026"] }), RangeError);
});

test("nextDue picks the first deadline on or after today", () => {
  const c = cal({ profile: "ind8", year: 2026 });
  assert.equal(B.nextDue(c, "2026-01-01").form, "1701A");
  assert.equal(B.nextDue(c, "2026-08-17").due, "2026-08-17");
  assert.equal(B.nextDue(c, "2026-08-18").due, "2026-11-16");
  assert.equal(B.nextDue(c, "2026-12-01"), null);
});

test("iCalendar export: one all-day event per deadline, CRLF, folded and escaped", () => {
  const c = cal({ profile: "indVAT", year: 2026, channel: "C", employees: true });
  const ics = B.toICS(c, "20260101T000000Z");
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.equal(ics.split("BEGIN:VEVENT").length - 1, c.length);
  assert.equal(/[^\r]\n/.test(ics), false); // no bare LF
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line, "utf8") <= 75, line);
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("DTSTART;VALUE=DATE:20260415\r\nDTEND;VALUE=DATE:20260416\r\nSUMMARY:BIR 1701A or 1701 — Taxable year 2025"));
  assert.ok(unfolded.includes("over ₱2\\,000")); // commas escaped, multi-byte text survives folding
  const uids = unfolded.match(/^UID:.*$/gm);
  assert.equal(new Set(uids).size, c.length);
  assert.throws(() => B.toICS(c, "now"), RangeError);
});
