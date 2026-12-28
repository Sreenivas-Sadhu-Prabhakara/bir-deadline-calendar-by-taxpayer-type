# BIR deadline calendar by taxpayer type

Pick your taxpayer profile and filing channel and get **one clean year of exactly your BIR forms
and due dates** — with weekends and holidays already rolled to the next working day. A free,
single-page tool that runs entirely in your browser. Part of **Open MSME**, a family of
open-source tools for micro and small businesses in India and the Philippines
([all tools](https://sreenivas-sadhu-prabhakara.github.io/openmsme/)).

Live: <https://sreenivas-sadhu-prabhakara.github.io/bir-deadline-calendar-by-taxpayer-type/>

## What it does

1. You choose a **profile**: self-employed on the 8% option, self-employed non-VAT (percentage
   tax), self-employed VAT, non-VAT corporation, or VAT corporation.
2. You choose **how you file**: not on eFPS (eBIRForms / manual), or eFPS Group A to E.
3. Optionally: a corporation's **fiscal year-end month**, whether you **have employees**, and
   whether you **withhold on payments to suppliers** (rent, professional fees).
4. It computes every deadline due in the year from the rules below, moves any that land on a
   Saturday, Sunday or listed holiday to the next working day (and says what it moved from),
   and lays them out as twelve month cards.
5. **Add to my calendar (.ics)** exports the year as all-day events for Google Calendar,
   Outlook or Apple Calendar. **Print / Save PDF** gives a wall-chart version.

Worked example — self-employed, 8% option, not on eFPS, 2026:

| Due | Form | Period | Note |
|---|---|---|---|
| Wed 15 Apr 2026 | 1701A | Taxable year 2025 | |
| Fri 15 May 2026 | 1701Q | Q1 2026 | |
| Mon 17 Aug 2026 | 1701Q | Q2 2026 | moved from Saturday 15 August |
| Mon 16 Nov 2026 | 1701Q | Q3 2026 | moved from Sunday 15 November |

Four filings, no percentage tax return. Tick "I have employees" and twelve 1601-C remittances,
the 1604-C and the two Form 2316 dates are added.

## Who it's for

Registered self-employed people and professionals, small corporations and partnerships, and
the bookkeepers who keep several of them compliant.

## The rules it implements

| Form | Statutory date | Basis |
|---|---|---|
| 1701Q — quarterly income tax, individuals | 15 May, 15 August, 15 November | NIRC Sec. 74, as amended by RA 10963 (TRAIN) |
| 1701A / 1701 — annual income tax, individuals | 15 April of the following year | NIRC Sec. 51 |
| 1702Q — quarterly income tax, corporations | 60 days after the close of each of the first three quarters | NIRC Sec. 77 |
| 1702-RT / EX / MX — annual income tax, corporations | 15th day of the 4th month after the close of the taxable year | NIRC Sec. 77 |
| 2550Q — quarterly VAT | 25th day after the close of each taxable quarter | NIRC Sec. 114, as amended by RA 10963 |
| 2551Q — quarterly percentage tax | 25th day after the close of each taxable quarter | NIRC Sec. 128, as amended by RA 10963 |
| SLSP — summary lists of sales and purchases | 25th day after the quarter; 30th for eFPS filers | RR 16-2005, as amended by RR 1-2012 |
| 1601-C, 0619-E — monthly withholding remittances | 10th of the following month; eFPS e-filing on the 11th (Group E), 12th (D), 13th (C), 14th (B), 15th (A), e-payment by the 15th | RR 2-98, as amended by RR 11-2018; RR 26-2002 (staggered filing) |
| 1601-C for December | 15 January (non-eFPS, file and pay); eFPS e-filing on the usual group day (11th to 15th January), e-payment by 20 January | [Forvis Mazars, January 2026 tax calendar](https://www.forvismazars.com/ph/en/insights/tax-deadlines/january-2026-tax-calendar), checked 22 December 2026 |
| 1601-EQ — quarterly expanded withholding, with QAP | Last day of the month after each calendar quarter | NIRC Sec. 58, as amended by RA 10963 |
| 2307 — certificates to payees | 20th day after each calendar quarter | RR 2-98, as amended |
| 1604-C and Form 2316 to employees | 31 January; 2316 copies to the BIR by 28 February | RR 2-98, as amended by RR 11-2018 |
| 1604-E | 1 March | RR 2-98, as amended by RR 11-2018 |
| 8% option: no percentage tax return | — | NIRC Sec. 24(A) and Sec. 116, as amended by RA 10963; RR 8-2018 |

The rule-driven dates were checked against published tax calendars for December 2024 and
May 2026 (those cases are in the tests).

## Install and run

No build step, no dependencies, no network calls.

```sh
git clone https://github.com/Sreenivas-Sadhu-Prabhakara/bir-deadline-calendar-by-taxpayer-type
cd bir-deadline-calendar-by-taxpayer-type
python3 -m http.server 8137      # then open http://localhost:8137/
node --test                      # runs the tests of the date rules (Node 18+)
```

Layout: `assets/bir.js` is the pure logic (rules, holiday roll-forward, iCalendar export),
`assets/app.js` the page wiring, `test/bir.test.cjs` the tests.

## Scope and accuracy — what it does NOT do

- **A planning aid, not tax advice.** Confirm each date against the current BIR tax calendar
  and your Certificate of Registration (Form 2303).
- **Rules from 2024 onward only.** Earlier years had monthly VAT and percentage tax returns
  and an annual registration fee; the tool refuses years before 2024 instead of guessing.
- **Holidays are a starting list you must check.** Built in are the fixed-date nationwide
  holidays plus Maundy Thursday, Good Friday and National Heroes Day. Holidays set by yearly
  proclamation (Eid'l Fitr, Eid'l Adha, Chinese New Year, Black Saturday, moved or added days,
  local holidays) are not built in — add them to the editable list.
- **BIR extensions are not known to it.** Deadlines extended by circular (system downtime,
  calamities) are not reflected.
- **eFPS group lists are indicative.** You choose your group; the short industry hint under
  the selector is a reminder, not the regulation. Your eFPS enrolment and RR 26-2002 govern.
- **Not covered:** final withholding tax (0619-F, 1601-FQ, 1604-F), documentary stamp tax,
  excise tax, withholding VAT, capital gains and other one-time transaction returns, estates
  and trusts, mixed-income earners' compensation side, inventory lists, books of accounts,
  audited financial statement attachments, and local government (business permit) dates.
- **Design calls made here:** the year calendar lists deadlines by the day they are actually
  due, so a 30 December deadline that rolls to 2 January appears in the new year's calendar.
  Fiscal-year corporations follow fiscal quarters for income tax, VAT and percentage tax, and
  calendar periods for withholding. For an eFPS filer whose fiscal quarter ends in January the
  SLSP date is shown as the last day of February (there is no 30th) — confirm with your RDO.
- It computes dates only: no tax amounts, no filing, no reminders beyond the exported calendar.
  Your choices and holiday edits are stored only in your browser's local storage.

MIT licensed.
