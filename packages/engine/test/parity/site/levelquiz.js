/* PaisaRoll landing: "Which money level are you?" (section#levels), the V1 money calculator.
   Styles: assets/css/levelquiz.css. Load with defer after identity-engine.js (window.PRIdentity), which does all the maths.

   Ajay's spec, followed as written:
   PaisaRoll_V1_BRD "Inputs: five onboarding screens"
     1 Let's get to know you       age, city, monthly in-hand salary, optional additional income
     2 Where does your money go?   home/bills, daily needs, family, loans/EMIs, lifestyle
     3 Insurance                   self health, applicable family health, term: yes / no / not sure (unknown) / N/A
     4 Emergency fund              liquid emergency balance, excluding long-term investments
     5 Investments                 actual monthly contributions, excluding emergency and Roll
   Every amount is a slider with the number shown live; tap the number to type an exact amount.
   Unknown is never turned into zero: emergency fund and investments have "Not sure" (sent to the engine as unknown).
   Untouched spends start at the workbook's reference shares for the visitor's age (Mumbai Affordable profile:
   home, daily, family); no loan = no EMI; lifestyle 10% (BRD 03). The visitor moves them to their own numbers.
   PaisaRoll_V1_Financial_Identity.md: show the identity, a short personalised explanation, the money plan and the next
   milestone. The score (engine _internal) is never shown, sent or stored.

   ---------- Contract with the bridge (FINNACE/PaisaRoll_Bridge_Story_Logic.docx) ----------
   localStorage "pr_identity" = {v:1, key, level, name, provisional, capKey, obstacle, planks, ts}; key = rookie|grinder|
   strategist|money_master|high_roller; level is internal (1-5), never display it.
   planks = 2|8|12|16|20 of 20 by identity (story milestones, never shown as a score). No quiz: the bridge uses 8.
   obstacle = the first real gap in the doc's priority order, null for The High Roller (he crosses):
     deficit (spends > salary) | essentials (engine: fixed costs above the reference; Mumbai only, BRD 02) |
     debt (EMIs over 30% of salary) | health (own or applicable family cover missing) | term (applicable term missing) |
     emergency (below 6x salary) | investing (below the plan's investment capacity) | lifestyle (above the 10% budget) |
     unplanned (nothing confirmed, e.g. "Not sure" answers; same story as no quiz). "Not sure" never triggers a scene.
   window event "pr:identity" (detail = that object): on every result; once after start-up for a returning visitor;
   detail null after Retake (which also removes pr_identity).
   The inputs live in localStorage "pr_identity_quiz" = {v:2, input:{...}, ts} so a returning visitor sees the result again.
   Older stores (v1 taps, "pr_level_quiz") are removed.

   ---------- Events (window.PR.track) ----------
   levels_quiz_start (first change), levels_quiz_answer {q: screen 1-5}, level_check {level, provisional, cap, obstacle,
   band: salary band}, share_click {channel:'wa', from:'levels', level}. No amounts are ever sent.
   "Get early access" is tracked by site.js through data-track="levels_cta".

   For tests: window.PRLevelQuiz = {screens, fresh, prefill, toInput, compute} (pure, no DOM). */
(function () {
  "use strict";
  var W = window, doc = W.document, E = W.PRIdentity;
  if (!E) return;

  /* ---------- slider scales: position -> value (finer steps where most amounts sit) ---------- */
  function scale(segs) {
    var out = [], i, v;
    for (i = 0; i < segs.length; i++) for (v = segs[i][0]; v < segs[i][1]; v += segs[i][2]) out.push(v);
    out.push(segs[segs.length - 1][1]);
    return out;
  }
  var SC = {
    age: scale([[18, 60, 1]]),
    salary: scale([[5000, 100000, 1000], [100000, 200000, 2500], [200000, 500000, 10000], [500000, 1000000, 25000]]),
    extra: scale([[0, 50000, 500], [50000, 200000, 2500]]),
    spend: scale([[0, 50000, 500], [50000, 100000, 1000], [100000, 300000, 5000]]),
    premium: scale([[0, 10000, 100], [10000, 30000, 500]]),
    ef: scale([[0, 100000, 1000], [100000, 1000000, 10000], [1000000, 5000000, 50000]]),
    inv: scale([[0, 25000, 250], [25000, 100000, 1000], [100000, 300000, 5000]])
  };
  function nearest(sc, v) {
    var lo = 0, hi = sc.length - 1, m;
    if (v <= sc[0]) return 0;
    if (v >= sc[hi]) return hi;
    while (hi - lo > 1) { m = (lo + hi) >> 1; if (sc[m] <= v) lo = m; else hi = m; }
    return v - sc[lo] <= sc[hi] - v ? lo : hi;
  }

  /* ---------- fields, word for word from the BRD's screens ---------- */
  var F = {
    age: { sc: "age", label: "Your age" },
    salary: { sc: "salary", label: "Monthly in-hand salary", hint: "What lands in your bank after tax and PF." },
    extra: { sc: "extra", label: "Additional income (optional)", hint: "Freelance, rent or side income. Shown on its own; your plan uses your salary." },
    home: { sc: "spend", label: "Home & bills", hint: "Rent, electricity, maintenance, internet", k: "home" },
    daily: { sc: "spend", label: "Daily needs", hint: "Groceries, travel, phone", k: "daily" },
    family: { sc: "spend", label: "Family", hint: "Support for parents, kids' school", k: "family" },
    emi: { sc: "spend", label: "Loans & EMIs", hint: "Every loan EMI and credit card due", k: "emi" },
    life: { sc: "spend", label: "Lifestyle", hint: "Eating out, shopping, trips, OTT", k: "life" },
    premium: { sc: "premium", label: "Insurance premiums a month (optional)", hint: "What your health and term cover cost you, per month." },
    ef: { sc: "ef", label: "Emergency savings today", hint: "Money you can take out fast, like a savings account or FD. Not long-term investments.", ns: true },
    inv: { sc: "inv", label: "Invested every month", hint: "SIPs, stocks, PPF, NPS. Not your emergency savings.", ns: true }
  };
  var CHOICE = {
    self: { label: "Do you have your own health insurance?", hint: "A policy from work counts.", opts: [["yes", "Yes"], ["no", "No"], ["unknown", "Not sure"]] },
    fam: { label: "Is your family covered for health?", opts: [["yes", "Yes"], ["no", "No"], ["unknown", "Not sure"], ["na", "No family to cover"]] },
    term: { label: "Do you have term life insurance?", hint: "It pays your family if something happens to you.", opts: [["yes", "Yes"], ["no", "No"], ["unknown", "Not sure"], ["na", "No one depends on my income"]] }
  };
  var SCREENS = [
    { h: "Let's get to know you", fields: ["age", "city", "salary", "extra"] },
    { h: "Where does your money go?", p: "Each month, roughly. Slide to your own numbers.", fields: ["home", "daily", "family", "emi", "life"], sum: true },
    { h: "Insurance", fields: ["self", "fam", "term", "premium"] },
    { h: "Emergency fund", fields: ["ef"] },
    { h: "Investments", fields: ["inv"] }
  ];
  var N = SCREENS.length, SPENDS = ["home", "daily", "family", "emi", "life"];
  var CITIES = Object.keys(E._data.factors);

  /* ---------- state ---------- */
  function fresh() {
    var s = { age: 25, city: "", salary: 50000, extra: 0, home: 0, daily: 0, family: 0, emi: 0, life: 0,
      self: null, fam: null, term: null, premium: 0, ef: 0, efU: false, inv: 0, invU: false, set: {} };
    prefill(s);
    return s;
  }
  function refRow(age) { // workbook Mumbai profile for the age band, Affordable column: [salary, home%, daily%, family%, emi%, health%, term%]
    var P = E._data.profiles, a = Math.round(age), i;
    for (i = 0; i < P.length; i++) if (a >= P[i][0] && a <= P[i][1]) return P[i][2];
    return a < P[0][0] ? P[0][2] : P[P.length - 1][2];
  }
  function prefill(s) {
    var row = refRow(s.age), d = { home: row[1], daily: row[2], family: row[3], emi: 0, life: 10 }, k;
    for (k in d) if (!s.set[k]) s[k] = Math.round(s.salary * d[k] / 100 / 500) * 500;
    return s;
  }
  function anyYes(s) { return s.self === "yes" || s.fam === "yes" || s.term === "yes"; }
  function premiumOf(s) { return anyYes(s) ? s.premium : 0; }
  function spendOf(s) { return s.home + s.daily + s.family + s.emi + s.life; }
  function toInput(s) {
    return { age: s.age, city: s.city && s.city !== "other" ? s.city : null, salary: s.salary, extraIncome: s.extra,
      expenses: { home: s.home, daily: s.daily, family: s.family, emi: s.emi, lifestyle: s.life },
      insurance: { selfHealth: s.self || "unknown", familyHealth: s.fam || "unknown", term: s.term || "unknown", premium: premiumOf(s) },
      emergencyFund: s.efU ? null : s.ef, monthlyInvestments: s.invU ? null : s.inv };
  }

  /* ---------- words and numbers ---------- */
  function inr(n) {
    var s = String(Math.round(Math.abs(n))), h = s.slice(0, -3);
    return (n < 0 ? "−" : "") + "₹" + (h ? h.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + s.slice(-3);
  }
  function fmt(k, v) { return k === "age" ? v + " years" : inr(v); }
  function months(m) { m = Math.round(m * 10) / 10; return m === 1 ? "1 month" : m + " months"; }
  function pctOf(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function joinList(x) { return x.length < 2 ? x.join("") : x.slice(0, -1).join(", ") + " and " + x[x.length - 1]; }
  function band(S) { return S < 25000 ? "u25k" : S < 50000 ? "25k_50k" : S < 100000 ? "50k_1l" : S < 200000 ? "1l_2l" : "2l_plus"; }

  /* ---------- result ---------- */
  var PLANKS = { rookie: 2, grinder: 8, strategist: 12, money_master: 16, high_roller: 20 };
  var DEBT_SHARE = 0.3; // "high debt burden": EMIs above 30% of salary (the bridge doc gives no number)
  function topicOf(cap) {
    return /^ef/.test(cap || "") ? "ef" : /health/.test(cap || "") ? "health" : cap === "term" ? "term" :
      cap === "overspend" || cap === "basic_living" || cap === "no_income" ? "flow" : "";
  }
  function strengths(s) {
    var S = s.salary, out = [];
    if (!s.efU && s.ef >= 6 * S) out.push(["Your six-month emergency fund is done.", "ef"]);
    if (s.self === "yes" && s.fam === "yes") out.push(["You and your family have health cover.", "health"]);
    if (s.term === "yes") out.push(["Your term cover protects the people who rely on you.", "term"]);
    if (!s.invU && s.inv >= 0.1 * S) out.push(["You invest " + inr(s.inv) + " every month.", "inv"]);
    if (spendOf(s) + premiumOf(s) <= S) out.push([s.emi ? "Your salary covers your monthly spends." : "You have controlled monthly expenses and no loan repayments.", "flow"]);
    if (!s.efU && s.ef >= S) out.push(["You have " + months(s.ef / S) + " of salary saved.", "ef"]);
    if (s.self === "yes") out.push(["You have your own health cover.", "health"]);
    if (!s.invU && s.inv > 0) out.push(["You've started investing.", "inv"]);
    out.push(["Knowing your numbers is the first step.", ""]);
    return out;
  }
  function hasStep(r, k) { for (var i = 0; i < r.steps.length; i++) if (r.steps[i].key === k && r.steps[i].amount !== null) return true; return false; }
  function obstacleOf(s, r) {
    var S = s.salary;
    if (r.identity.level === 5) return null;                         // he crosses
    if (spendOf(s) + premiumOf(s) > S) return "deficit";              // 1 expenses exceed income
    if (hasStep(r, "essentials")) return "essentials";                // 2 excessive essential expenses
    if (s.emi > DEBT_SHARE * S) return "debt";                        // 3 high debt burden
    if (s.self === "no" || s.fam === "no") return "health";           // 4 missing health insurance
    if (s.term === "no") return "term";                               // 5 missing required term insurance
    if (!s.efU && s.ef < 6 * S) return "emergency";                   // 6 insufficient emergency fund
    if (!s.invU && s.inv < r.plan.investment) return "investing";     // 7 insufficient investments
    if (s.life > r.plan.lifestyle) return "lifestyle";                // 8 lifestyle overspending
    return "unplanned";
  }

  /* The obstacle said to the visitor (Ajay 12-04): what they are quietly missing, in their own numbers, then what PaisaRoll
     does about it. Indirect: a realisation, never blame. Shown on every result (The High Roller gets the "drift" one). */
  function missOf(s, r, ob) {
    var S = s.salary, p = r.plan, gap;
    switch (ob) {
      case "deficit": return ["Your spends run " + inr(spendOf(s) + premiumOf(s) - S) + " past your salary every month. That gap is quietly paid from savings or credit.",
        "it shows which spend to trim first, so the month ends in the green."];
      case "essentials": return ["Rent, bills and EMIs take " + pctOf(p.mandatory, S) + "% of your salary before the month even starts. That leaves very little to build with.",
        "it shows which fixed cost to bring down first, and where that money goes next."];
      case "debt": return ["EMIs take " + inr(s.emi) + " of every salary, " + pctOf(s.emi, S) + "% of it. That money is spent before it reaches you.",
        "it plans which loan to clear first, so more of your salary stays yours."];
      case "health": return [(s.self === "no" ? "One hospital visit could undo months of saving, and nothing covers you today."
          : "One hospital bill in your family could undo months of saving, and they are not covered today."),
        "it puts health cover on your plan and reminds you before it lapses."];
      case "term": return ["If your income stopped tomorrow, how long would your family manage on their own?",
        "it puts term cover on your plan before anything else."];
      case "emergency": return ["Your emergency fund covers " + months(s.ef / S) + " of salary. One job change or big repair, and the plan breaks.",
        p.emergency > 0 ? "it sets aside " + inr(p.emergency) + " a month for it, until you reach 6 months." : "it keeps the emergency fund on your plan until you reach 6 months."];
      case "investing": gap = Math.max(0, p.investment - s.inv);
        return [(gap ? "About " + inr(gap) + " a month could be working for you, and isn't." : "Part of your salary could be working for you, and isn't.") + " Money that sits still loses value every year.",
        "it helps you put a fixed amount to work every month."];
      case "lifestyle": return ["Lifestyle takes " + inr(s.life) + " a month, " + inr(s.life - p.lifestyle) + " more than your plan allows. It never feels like much on the day.",
        "it flags the spend the day it happens, not on the 30th."];
      case "unplanned": return ["Could you say where every rupee of last month's " + inr(S) + " went? Most people can't, and that is where saving slips.",
        "it logs every spend, so you always know."];
      default: return ["You are ahead of most people. The risk now is drift: one careless quarter can undo a year of progress.",
        "it keeps your streaks, goals and plan on track, month after month."];
    }
  }

  function compute(s) {
    var r = E.calculate(toInput(s)), id = r.identity, p = r.plan, S = s.salary, why, i, st, bits, rows;
    if (id.level === 5) {
      bits = ["six months' salary saved", s.fam === "yes" ? "health cover for you and your family" : "your own health cover"];
      if (s.term === "yes") bits.push("term cover");
      if (!s.invU && s.inv > 0) bits.push(inr(s.inv) + " invested every month");
      why = "You have " + joinList(bits) + ".";
    } else {
      st = strengths(s);
      for (i = 0; i < st.length; i++) if (!st[i][1] || st[i][1] !== topicOf(r._internal.capKey)) break;
      why = st[i][0] + " " + (r.capReason || (r.steps[0] ? r.steps[0].reason : ""));
    }
    // the monthly plan in rupees (BRD 03): what the salary pays for, in priority order
    if (p.deficit > 0) rows = [["ess", "Essentials & bills", p.mandatory], ["short", "Short every month", p.deficit]];
    else rows = [["ess", "Essentials & bills", p.mandatory], ["ef", "Emergency fund", p.emergency], ["life", "Lifestyle", p.lifestyle],
      ["roll", "Monthly Roll (surprise buffer)", p.roll], ["inv", "Investing", p.investment]].filter(function (x, j) { return !j || x[2] > 0; });
    var efLine = s.efU ? "Emergency fund target: " + inr(p.emergencyTarget) + " (6 months' salary)."
      : p.emergencyComplete ? "Your emergency fund is complete: " + inr(s.ef) + "."
      : "Emergency fund target: " + inr(p.emergencyTarget) + " (6 months' salary). You have " + inr(s.ef) + ".";
    var out = {
      key: id.key, level: id.level, name: id.name, line: id.line, capKey: r._internal.capKey,
      provisional: s.self === "unknown" || s.fam === "unknown" || s.term === "unknown" || s.efU || s.invU,
      why: why, next: r.nextIdentity ? r.nextIdentity.name : null, milestone: r.nextMilestone,
      salary: S, rows: rows, efLine: efLine, extra: s.extra > 0 ? s.extra : 0,
      steps: r.steps.map(function (x) { return { title: x.title, amount: x.amount }; }),
      mood: id.level <= 2 ? 0 : 3, obstacle: obstacleOf(s, r), planks: PLANKS[id.key], band: band(S)
    };
    out.miss = missOf(s, r, out.obstacle);
    return out;
  }

  W.PRLevelQuiz = { screens: SCREENS, fresh: fresh, prefill: prefill, toInput: toInput, compute: compute };

  /* ================= the page ================= */
  var card = doc && doc.querySelector ? doc.querySelector("[data-lq]") : null;
  if (!card) return;

  var KEY = "pr_identity", QKEY = "pr_identity_quiz", OLD = "pr_level_quiz";
  function track(ev, props) { try { if (W.PR && typeof W.PR.track === "function") W.PR.track(ev, props || {}); } catch (e) {} }
  function still() { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function $(sel) { return card.querySelector(sel); }
  function focusEl(el) { if (!el) return; try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  var ls = {
    get: function (k) { try { return JSON.parse(W.localStorage.getItem(k) || "null"); } catch (e) { return null; } },
    set: function (k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { W.localStorage.removeItem(k); } catch (e) {} }
  };
  function emit(detail) {
    try { W.dispatchEvent(new CustomEvent("pr:identity", { detail: detail })); }
    catch (e) { try { var ev = doc.createEvent("CustomEvent"); ev.initCustomEvent("pr:identity", false, false, detail); W.dispatchEvent(ev); } catch (e2) {} }
  }

  /* ---------- elements ---------- */
  var top = $("[data-lq-top]"), bar = $("[data-lq-bar]"), back = $("[data-lq-back]"), count = $("[data-lq-count]");
  var qsBox = $("[data-lq-qs]"), res = $("[data-lq-res]"), rh = $("[data-lq-rh]"), rName = $("[data-lq-name]"), rLine = $("[data-lq-line]");
  var rWhy = $("[data-lq-why]"), ladder = $("[data-lq-ladder]"), planBox = $("[data-lq-plan]"), planBar = $("[data-lq-plan-bar]");
  var planKey = $("[data-lq-plan-key]"), planSub = $("[data-lq-plan-sub]"), planEf = $("[data-lq-plan-ef]"), planX = $("[data-lq-plan-x]");
  var stepsBox = $("[data-lq-steps]"), stepsList = $("[data-lq-steps-list]");
  var next = $("[data-lq-next]"), note = $("[data-lq-note]"), boy = $("[data-lq-boy]");
  var missBox = $("[data-lq-miss]"), missT = $("[data-lq-miss-t]"), missP = $("[data-lq-miss-p]");
  var share = $("[data-lq-share]"), retake = $("[data-lq-retake]"), edit = $("[data-lq-edit]");
  var rungs = [].slice.call(ladder.querySelectorAll("li"));

  /* ---------- build the five screens ---------- */
  function fieldHTML(k) {
    var f = F[k];
    return '<div class="lq-f" data-f="' + k + '">' +
      '<div class="lq-f-top"><label class="lq-f-l" for="lq-' + k + '">' + (f.k ? '<i class="lq-dot lq-k-' + f.k + '" aria-hidden="true"></i>' : "") + esc(f.label) + '</label>' +
      '<input class="lq-num" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" enterkeyhint="done" data-num="' + k + '" aria-label="' +
      esc(f.label) + (k === "age" ? ", in years" : ", in rupees") + '"></div>' +
      '<input class="lq-range' + (f.k ? " lq-range--" + f.k : "") + '" id="lq-' + k + '" type="range" min="0" max="' + (SC[f.sc].length - 1) + '" step="1" data-range="' + k + '">' +
      (f.hint || f.ns ? '<div class="lq-f-foot">' + (f.hint ? '<p class="lq-f-h">' + esc(f.hint) + '</p>' : "") +
        (f.ns ? '<button type="button" class="lq-chip lq-chip--ns" data-ns="' + k + '" aria-pressed="false">Not sure</button>' : "") + '</div>' : "") +
      '<p class="lq-f-x" data-x="' + k + '" hidden></p></div>';
  }
  function cityHTML() {
    return '<div class="lq-f" data-f="city"><div class="lq-f-top"><label class="lq-f-l" for="lq-city">City</label></div>' +
      '<div class="lq-sel-w"><select class="lq-sel" id="lq-city" data-city><option value="">Choose your city</option>' +
      CITIES.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") +
      '<option value="other">Other city</option></select></div></div>';
  }
  function choiceHTML(k) {
    var c = CHOICE[k];
    return '<div class="lq-f lq-f--choice" data-f="' + k + '" role="group" aria-labelledby="lq-' + k + '-l">' +
      '<p class="lq-f-l" id="lq-' + k + '-l">' + esc(c.label) + "</p>" + (c.hint ? '<p class="lq-f-h">' + esc(c.hint) + "</p>" : "") +
      '<div class="lq-chips">' + c.opts.map(function (o) {
        return '<button type="button" class="lq-chip" data-c="' + k + '" data-v="' + o[0] + '" aria-pressed="false">' + esc(o[1]) + "</button>";
      }).join("") + "</div></div>";
  }
  var SUM = '<div class="lq-sum" data-sum><div class="lq-sum-bar" aria-hidden="true">' +
    SPENDS.concat("left").map(function (k) { return '<i class="lq-k-' + k + '" data-sb="' + k + '"></i>'; }).join("") +
    '</div><p class="lq-sum-t" data-sum-t></p></div>';
  qsBox.innerHTML = SCREENS.map(function (sc, i) {
    return '<div class="lq-scr" data-scr="' + i + '" hidden>' +
      '<h3 class="lq-qh" tabindex="-1"><span class="sr-only">Step ' + (i + 1) + " of " + N + ". </span>" + esc(sc.h) + "</h3>" +
      (sc.p ? '<p class="lq-hint">' + esc(sc.p) + "</p>" : "") +
      '<div class="lq-fields">' + sc.fields.map(function (k) { return k === "city" ? cityHTML() : CHOICE[k] ? choiceHTML(k) : fieldHTML(k); }).join("") + "</div>" +
      (sc.sum ? SUM : "") +
      '<button type="button" class="btn btn-primary lq-go" data-go>' + (i < N - 1 ? "Next" : "See my money identity") + ' <span class="arrow" aria-hidden="true">→</span></button>' +
      "</div>";
  }).join("");
  bar.innerHTML = SCREENS.map(function () { return "<i></i>"; }).join("");
  var scrs = [].slice.call(qsBox.querySelectorAll(".lq-scr")), segs = [].slice.call(bar.querySelectorAll("i"));
  var rng = {}, num = {}, fx = {}, xEl = {}, nsB = {};
  Object.keys(F).forEach(function (k) {
    rng[k] = qsBox.querySelector('[data-range="' + k + '"]'); num[k] = qsBox.querySelector('[data-num="' + k + '"]');
    fx[k] = qsBox.querySelector('[data-f="' + k + '"]'); xEl[k] = qsBox.querySelector('[data-x="' + k + '"]');
    nsB[k] = qsBox.querySelector('[data-ns="' + k + '"]');
  });
  var citySel = qsBox.querySelector("[data-city]"), sumT = qsBox.querySelector("[data-sum-t]"), sb = {};
  [].forEach.call(qsBox.querySelectorAll("[data-sb]"), function (el) { sb[el.getAttribute("data-sb")] = el; });
  var insGo = scrs[2].querySelector("[data-go]");

  /* JS is running: swap the static list for the calculator */
  var list = doc.querySelector("[data-lq-list]"), sub = doc.querySelector("[data-lq-sub]");
  if (list) list.hidden = true;
  if (sub) sub.textContent = N + " quick steps. No sign-up.";
  card.hidden = false;

  var st = fresh(), cur = 0, started = false, result = null, timers = [];
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  /* ---------- painting the inputs ---------- */
  function paint(k) {
    var f = F[k], sc = SC[f.sc], v = st[k], i = nearest(sc, v), r = rng[k], unk = !!(f.ns && st[k + "U"]);
    r.value = i;
    r.style.setProperty("--p", (i / (sc.length - 1) * 100).toFixed(2) + "%");
    r.setAttribute("aria-valuetext", unk ? "Not sure" : fmt(k, v));
    if (doc.activeElement !== num[k]) num[k].value = unk ? "Not sure" : fmt(k, v);
    fx[k].classList.toggle("is-unknown", unk);
    if (nsB[k]) nsB[k].setAttribute("aria-pressed", unk ? "true" : "false");
  }
  function extras() {
    var S = st.salary, t;
    t = st.efU ? "" : months(st.ef / S) + " of salary. Target " + inr(6 * S) + " (6 months).";
    xEl.ef.textContent = t; xEl.ef.hidden = !t;
    t = st.invU ? "" : pctOf(st.inv, S) + "% of your salary.";
    xEl.inv.textContent = t; xEl.inv.hidden = !t;
    fx.premium.hidden = !anyYes(st);
  }
  function sum() {
    var S = st.salary, tot = spendOf(st), left = S - tot, base = Math.max(S, tot) || 1;
    SPENDS.forEach(function (k) { sb[k].style.flexGrow = (st[k] / base).toFixed(4); });
    sb.left.style.flexGrow = (Math.max(0, left) / base).toFixed(4);
    sumT.innerHTML = left >= 0
      ? "<b>" + inr(tot) + "</b> of " + inr(S) + ' spent · <b class="is-ok">' + inr(left) + "</b> left"
      : "<b>" + inr(tot) + '</b> spent · <b class="is-bad">' + inr(-left) + " more</b> than your salary";
  }
  function gate() { insGo.disabled = !(st.self && st.fam && st.term); }
  function paintChoices() {
    [].forEach.call(qsBox.querySelectorAll("[data-c]"), function (b) {
      b.setAttribute("aria-pressed", st[b.getAttribute("data-c")] === b.getAttribute("data-v") ? "true" : "false");
    });
  }
  function paintAll() {
    Object.keys(F).forEach(paint);
    citySel.value = st.city || "";
    paintChoices(); extras(); sum(); gate();
  }
  function changed(k) {
    if (!started) { started = true; track("levels_quiz_start", {}); }
    if (k === "age" || k === "salary") { prefill(st); SPENDS.forEach(paint); }
    paint(k); extras(); sum();
  }

  /* sliders and typed numbers */
  qsBox.addEventListener("input", function (e) {
    var t = e.target, k = t.getAttribute("data-range"), d, f;
    if (k) {
      st[k] = SC[F[k].sc][+t.value]; st.set[k] = true;
      if (F[k].ns) st[k + "U"] = false;
      changed(k);
      return;
    }
    k = t.getAttribute("data-num");
    if (!k) return;
    f = F[k]; d = t.value.replace(/[^\d]/g, "");
    if (!d) return;
    st[k] = k === "age" ? Math.min(60, Math.max(18, +d)) : Math.min(+d, 999999999);
    if (k === "salary") st[k] = Math.max(st[k], 1000);
    st.set[k] = true;
    if (f.ns) st[k + "U"] = false;
    changed(k);
  });
  qsBox.addEventListener("change", function (e) {
    if (e.target === citySel) { st.city = citySel.value; if (!started) { started = true; track("levels_quiz_start", {}); } }
  });
  qsBox.addEventListener("focusin", function (e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute("data-num")) setTimeout(function () { try { t.select(); } catch (er) {} }, 0);
  });
  qsBox.addEventListener("focusout", function (e) {
    var k = e.target.getAttribute && e.target.getAttribute("data-num");
    if (k) paint(k);
  });
  qsBox.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.getAttribute && e.target.getAttribute("data-num")) { e.preventDefault(); e.target.blur(); }
  });
  qsBox.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target : null, b;
    if (!t) return;
    if ((b = t.closest("[data-c]"))) {
      st[b.getAttribute("data-c")] = b.getAttribute("data-v");
      if (!started) { started = true; track("levels_quiz_start", {}); }
      paintChoices(); extras(); gate();
    } else if ((b = t.closest("[data-ns]"))) {
      var k = b.getAttribute("data-ns");
      st[k + "U"] = !st[k + "U"];
      paint(k); extras();
    } else if ((b = t.closest("[data-go]"))) {
      if (b.disabled) return;
      track("levels_quiz_answer", { q: cur + 1 });
      if (cur < N - 1) show(cur + 1, true);
      else finish();
    }
  });
  back.addEventListener("click", function () { if (cur > 0) show(cur - 1, true); });

  /* ---------- screens ---------- */
  function morph(change) {
    var h0 = card.offsetHeight;
    change();
    var h1 = card.offsetHeight;
    if (still() || Math.abs(h1 - h0) < 2) return h1;
    card.classList.remove("is-morph");
    card.style.height = h0 + "px";
    void card.offsetHeight;
    card.classList.add("is-morph");
    card.style.height = h1 + "px";
    var done = function (e) {
      if (e && (e.target !== card || e.propertyName !== "height")) return;
      card.removeEventListener("transitionend", done);
      card.classList.remove("is-morph");
      card.style.height = "";
    };
    card.addEventListener("transitionend", done);
    setTimeout(done, 650);
    return h1;
  }
  function keepInView() {
    var r = card.getBoundingClientRect(), hh = 72;
    if (r.top < hh || r.top > (W.innerHeight || 800) * 0.6) {
      var dy = r.top - hh - 8;
      try { W.scrollBy({ top: dy, behavior: still() ? "auto" : "smooth" }); } catch (e) { W.scrollBy(0, dy); }
    }
  }
  function show(i, moveFocus) {
    clearTimers();
    cur = i;
    morph(function () {
      res.hidden = true; res.classList.remove("is-in"); card.classList.remove("is-result");
      qsBox.hidden = false; top.hidden = false; bar.hidden = false;
      scrs.forEach(function (el, k) { el.hidden = k !== i; el.classList.toggle("is-in", k === i && moveFocus && !still()); });
      count.textContent = (i + 1) + " of " + N;
      segs.forEach(function (s, k) { s.classList.toggle("is-on", k <= i); });
      back.classList.toggle("is-off", i === 0);
      back.tabIndex = i === 0 ? -1 : 0;
    });
    if (moveFocus) { focusEl(scrs[i].querySelector(".lq-qh")); keepInView(); }
  }

  /* ---------- result ---------- */
  /* "Send my plan on WhatsApp": the visitor's own plan as a message they can keep (send it to themselves) or pass on.
     It goes from their browser straight to WhatsApp; nothing is stored or sent to PaisaRoll (analytics get no amounts). */
  function planText() {
    var x = result, out = [];
    if (!x) return "";
    out.push("My PaisaRoll money plan: " + x.name);
    out.push("Salary: " + inr(x.salary) + " a month");
    x.rows.forEach(function (r) { out.push("• " + r[1] + ": " + inr(r[2])); });
    if (x.steps.length) {
      out.push("", "Next steps:");
      x.steps.forEach(function (s, i) { out.push((i + 1) + ". " + s.title + (s.amount ? ": " + inr(s.amount) : "")); });
    }
    if (x.milestone) out.push("", (x.next ? "Next milestone: " : "") + x.milestone);
    return out.join("\n");
  }
  function shareHref() {
    var url = "https://paisaroll.com/#levels";
    try { if (W.PR && typeof W.PR.shareUrl === "function") url = W.PR.shareUrl("/#levels", "wa"); } catch (e) {}
    var text = result ? planText() + "\n\nFind your money level, free, no sign-up: "
      : "Which money level are you? " + N + " quick steps, no sign-up: ";
    return "https://wa.me/?text=" + encodeURIComponent(text + url);
  }
  function fillResult() {
    var x = result, base = x.rows.reduce(function (a, r) { return a + r[2]; }, 0) || 1;
    rName.textContent = x.name;
    rLine.textContent = x.line;
    rWhy.textContent = x.why;
    boy.src = "/assets/hero/mini-" + x.mood + ".webp";
    boy.hidden = false;
    rungs.forEach(function (li) { li.classList.remove("is-on", "is-here"); });
    planSub.textContent = "of your " + inr(x.salary) + " salary";
    planBar.innerHTML = x.rows.map(function (r) { return '<i class="lq-k-' + r[0] + '" style="flex-grow:' + (r[2] / base).toFixed(4) + '"></i>'; }).join("");
    planKey.innerHTML = x.rows.map(function (r) {
      return '<li class="lq-pr-' + r[0] + '"><i class="lq-k-' + r[0] + '" aria-hidden="true"></i><span>' + esc(r[1]) + "</span><b>" + inr(r[2]) + "</b></li>";
    }).join("");
    planEf.textContent = x.efLine;
    planX.textContent = x.extra ? "Additional income of " + inr(x.extra) + " a month is not in this plan yet." : "";
    planX.hidden = !x.extra;
    planBox.hidden = false;
    stepsList.innerHTML = x.steps.map(function (s) {
      return "<li><span>" + esc(s.title) + "</span>" + (s.amount ? "<b>" + inr(s.amount) + "</b>" : "") + "</li>";
    }).join("");
    stepsBox.hidden = !x.steps.length;
    next.innerHTML = x.next ? "<b>Next:</b> " + esc(x.milestone) : "<b>" + esc(x.milestone) + "</b>";
    missT.textContent = x.miss[0];
    missP.innerHTML = "<b>How PaisaRoll helps:</b> " + esc(x.miss[1]);
    missBox.hidden = false;
    note.hidden = !x.provisional;
    share.href = shareHref();
  }
  function markLadder() {
    rungs.forEach(function (li, i) {
      li.classList.toggle("is-on", i < result.level - 1);
      li.classList.toggle("is-here", i === result.level - 1);
    });
  }
  function showResult(fresh) {
    clearTimers();
    fillResult();
    var run = fresh && !still();
    ladder.classList.toggle("is-run", run);
    res.classList.toggle("is-run", run);
    morph(function () {
      top.hidden = true; bar.hidden = true; qsBox.hidden = true;
      res.hidden = false; card.classList.add("is-result");
      res.classList.remove("is-in");
      if (run) { void res.offsetWidth; res.classList.add("is-in"); }
    });
    if (run) { void ladder.offsetWidth; later(markLadder, 260); }
    else markLadder();
    if (fresh) { focusEl(rh); keepInView(); }
  }

  function saved() {
    return { v: 1, key: result.key, level: result.level, name: result.name, provisional: result.provisional, capKey: result.capKey,
      obstacle: result.obstacle, planks: result.planks, ts: Date.now() };
  }
  var KEEP = ["age", "city", "salary", "extra", "home", "daily", "family", "emi", "life", "self", "fam", "term", "premium", "ef", "efU", "inv", "invU"];
  function pack() { var o = {}; KEEP.forEach(function (k) { o[k] = st[k]; }); return o; }
  function unpack(o) { // a stored input is used only if every value is sane
    var s = fresh(), k, i, ok = function (v) { return typeof v === "number" && isFinite(v) && v >= 0 && v < 1e10; };
    if (!o) return null;
    for (i = 0; i < KEEP.length; i++) {
      k = KEEP[i];
      if (CHOICE[k]) { if (o[k] !== null && !CHOICE[k].opts.some(function (x) { return x[0] === o[k]; })) return null; }
      else if (k === "city") { if (typeof o[k] !== "string" || (o[k] && o[k] !== "other" && CITIES.indexOf(o[k]) < 0)) return null; }
      else if (k === "efU" || k === "invU") { if (typeof o[k] !== "boolean") return null; }
      else if (!ok(o[k])) return null;
      s[k] = o[k];
    }
    if (s.age < 18 || s.age > 60 || s.salary < 1000 || !s.self || !s.fam || !s.term) return null;
    SPENDS.forEach(function (x) { s.set[x] = true; });
    return s;
  }

  function finish() {
    result = compute(st);
    var obj = saved();
    ls.set(KEY, obj);
    ls.set(QKEY, { v: 2, input: pack(), ts: obj.ts });
    showResult(true);
    track("level_check", { level: result.key, provisional: result.provisional, cap: result.capKey || "none", obstacle: result.obstacle || "none", band: result.band });
    emit(obj);
  }

  share.addEventListener("click", function () {
    share.href = shareHref();
    track("share_click", { channel: "wa", from: "levels", kind: result ? "plan" : "level", level: result ? result.key : "none" });
  });
  edit.addEventListener("click", function () { show(0, true); });
  retake.addEventListener("click", function () {
    ls.del(KEY); ls.del(QKEY);
    st = fresh(); started = false; result = null;
    paintAll();
    show(0, true);
    emit(null);
  });

  /* ---------- start ---------- */
  ls.del(OLD);
  var sq = ls.get(QKEY), sid = ls.get(KEY), returning = null, back2 = sq && sq.v === 2 ? unpack(sq.input) : null;
  if (back2) {
    st = back2;
    result = compute(st);
    returning = saved();
    if (sid && sid.v === 1 && sid.key === result.key && sid.ts) returning.ts = sid.ts;
    ls.set(KEY, returning);
  } else if (sid || sq) {
    ls.del(KEY); ls.del(QKEY); // older quiz results (taps) can't be shown again: start fresh
  }
  paintAll();
  if (result) { cur = 0; showResult(false); } else show(0, false);
  // tell the bridge once, after DOMContentLoaded, so listeners added at start-up hear it
  (function afterReady(fn) {
    var nav = null;
    try { nav = W.performance && W.performance.getEntriesByType && W.performance.getEntriesByType("navigation")[0]; } catch (e) {}
    if (nav && !nav.domContentLoadedEventEnd) doc.addEventListener("DOMContentLoaded", function () { setTimeout(fn, 0); });
    else setTimeout(fn, 0);
  })(function () {
    if (returning) emit(returning);
    else if (sid || sq) emit(null);
  });
})();
