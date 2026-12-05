/* PaisaRoll V1 money-identity engine. Pure logic, no DOM, ES5.
   BRD 02 references, 03 allocation, 06 score, 07 steps + Financial Identity doc (names, caps).
   The score lives only in _internal: never show it. Money is held in paise, returned as whole rupees. */
(function (root) {
  "use strict";
  // Rules sheet (%)
  var EF_MULT = 6, EF_RATE = 15, LIFE_RATE = 10, ROLL_PRE = 5, ROLL_POST = 10, ROLL_CAP = 1, ROUND_TO = 1000;
  // Generated from PaisaRoll_V1_Master_and_Tests.xlsx by extract.py. City salary factor in %.
  var FACTORS = {"Mumbai":100,"Bengaluru":90,"Pune":85,"Delhi":85,"Hyderabad":80,"Chennai":75,"Kolkata":70,"Jaipur":70,"Nagpur":70,"Surat":70,"Indore":65,"Lucknow":65,"Ajmer":55,"Satara":55,"Rewa":50};
  // [ageMin, ageMax, [salary, home%, daily%, family%, emi%, health%, term%] x Affordable/Comfortable/Premium]
  var PROFILES = [
    [18,21,[25000,30,15,5,0,5,0],[33000,28,12,5,0,5,0],[42000,25,10,5,0,4,0]],
    [22,24,[30000,30,12,5,3,5,0],[42000,27,10,5,3,5,0],[55000,23,8,5,3,4,0]],
    [25,27,[45000,30,12,5,10,5,1],[60000,25,10,5,10,4,1],[80000,20,8,5,10,3,1]],
    [28,30,[60000,20,10,8,20,4,2],[85000,15,10,8,18,3,1],[115000,12,8,7,15,3,1]],
    [31,35,[85000,12,10,10,25,4,2],[125000,10,8,10,22,3,2],[175000,8,7,8,20,3,2]],
    [36,40,[110000,10,10,12,25,4,2],[160000,8,8,12,22,3,2],[225000,7,7,10,18,3,2]],
    [41,45,[140000,10,8,12,20,5,2],[200000,8,7,10,17,4,2],[275000,7,6,8,15,3,2]],
    [46,50,[160000,10,8,10,15,5,2],[225000,8,7,9,15,4,2],[325000,7,6,7,12,3,2]],
    [51,60,[175000,10,8,8,10,6,2],[250000,8,7,7,10,5,2],[350000,7,6,6,8,4,2]]
  ];
  var IDS = [null,
    ["rookie", "The Rookie", "Your money journey begins."],
    ["grinder", "The Grinder", "Building your financial foundation."],
    ["strategist", "The Strategist", "Making smarter moves with your money."],
    ["money_master", "The Money Master", "Protecting and growing your wealth."],
    ["high_roller", "The High Roller", "You've taken control of your financial game."]];
  var ALIAS = { bangalore: "Bengaluru", bombay: "Mumbai", "new delhi": "Delhi" }, EXP = ["home", "daily", "family", "emi", "lifestyle"];
  var WHAT = { self_health: "own health insurance", term: "term insurance", family_health: "family's health cover", ef: "emergency savings" };

  function paise(v) { // rupees -> integer paise; null = unknown
    if (v === null || v === undefined || v === "") return null;
    var n = Number(v);
    return isFinite(n) ? Math.round(Math.max(0, n) * 100) : null;
  }
  function rs(p) { return Math.round(p / 100); }
  function pct(p, r) { return Math.round(p * r / 100); }
  function pos(x) { return x > 0 ? x : 0; }
  function add(a, f) { if (a.indexOf(f) < 0) a.push(f); }
  function low(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  function inr(p) { // "₹3,00,000"
    var s = String(rs(p)), h = s.slice(0, -3);
    return "₹" + (h ? h.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + s.slice(-3);
  }
  function ans(v) { // yes | no | na | unknown
    v = String(v == null ? "" : v).toLowerCase().replace(/[^a-z]/g, "");
    return v === "yes" || v === "no" || v === "na" ? v : "unknown";
  }

  // 03 allocation (paise), same order and formulas as the workbook Scenario tests
  function allocP(S, M, E, R) {
    var target = S * EF_MULT, cap = S * ROLL_CAP, done = S > 0 && E >= target, left = pos(S - M);
    var ef = Math.min(pct(S, EF_RATE), pos(target - E), left); left -= ef;
    var life = Math.min(pct(S, LIFE_RATE), left); left -= life;
    var roll = Math.min(pct(S, done ? ROLL_POST : ROLL_PRE), pos(cap - R), left); left -= roll;
    return { emergency: ef, lifestyle: life, roll: roll, investment: left, deficit: pos(M - S),
      emergencyTarget: target, rollCap: cap, emergencyComplete: done };
  }
  function toRupees(o) { var r = {}, k; for (k in o) r[k] = typeof o[k] === "number" ? rs(o[k]) : o[k]; return r; }
  function allocate(salary, mandatory, emergencyOpening, rollOpening) {
    return toRupees(allocP(paise(salary) || 0, paise(mandatory) || 0, paise(emergencyOpening) || 0, paise(rollOpening) || 0));
  }
  function rollClose(opening, contribution, spend) { // 04: never negative; excess recorded separately
    var o = paise(opening) || 0, c = paise(contribution) || 0, s = paise(spend) || 0;
    return { closing: rs(pos(o + c - s)), excess: rs(pos(s - o - c)) };
  }

  // 02 references
  function cityOf(c) {
    var k = String(c == null ? "" : c).trim().toLowerCase(), n;
    if (ALIAS[k]) return ALIAS[k];
    for (n in FACTORS) if (n.toLowerCase() === k) return n;
    return null;
  }
  function profileOf(age) {
    var a = Math.floor(Number(age)), i;
    for (i = 0; i < PROFILES.length; i++) if (a >= PROFILES[i][0] && a <= PROFILES[i][1]) return PROFILES[i];
    return null;
  }
  function anchorsOf(prof, city) { // ROUND(Mumbai x factor / 1000) x 1000 in integer maths (exact halves round up)
    var out = [], i;
    for (i = 2; i < 5; i++) out.push(Math.round(prof[i][0] * FACTORS[city] / (100 * ROUND_TO)) * ROUND_TO);
    return out;
  }
  function essP(row) { var s = 0, i; for (i = 1; i < 7; i++) s += row[i]; return row[0] * s; } // rupees x % = paise
  function refEss(prof, S) { // Mumbai reference essentials: linear between anchors, nearest anchor outside
    var lo = prof[2], mid = prof[3], hi = prof[4], a, b;
    if (S <= lo[0] * 100) return { p: essP(lo), ext: S < lo[0] * 100 };
    if (S >= hi[0] * 100) return { p: essP(hi), ext: S > hi[0] * 100 };
    a = S < mid[0] * 100 ? lo : mid; b = a === lo ? mid : hi;
    return { p: Math.round(essP(a) + (essP(b) - essP(a)) * (S - a[0] * 100) / ((b[0] - a[0]) * 100)), ext: false };
  }
  function refInfo(prof, city, S, flags) {
    var r = { band: null, anchors: null, essentials: null, benchmarkAvailable: false, extrapolated: false, flags: flags }, a, e;
    if (!prof) add(flags, "age_unsupported");
    if (!city) add(flags, "city_unsupported");
    if (S === null) add(flags, "salary_unknown"); else if (S === 0) add(flags, "insufficient_income");
    if (!prof || !city || !S) return r;
    a = r.anchors = anchorsOf(prof, city);
    r.band = S < a[0] * 100 ? "Below Affordable" : S < a[1] * 100 ? "Affordable" : S < a[2] * 100 ? "Comfortable" : "Premium";
    if (city !== "Mumbai") { add(flags, "expense_benchmark_unavailable"); return r; } // no Mumbai ratios elsewhere
    e = refEss(prof, S);
    r.benchmarkAvailable = true; r.extrapolated = e.ext; r.essentials = rs(e.p);
    if (e.ext) add(flags, "reference_extrapolated");
    return r;
  }
  function reference(age, city, salary) { return refInfo(profileOf(age), cityOf(city), paise(salary), []); }

  // Cap wording: [reason, milestone phrase, milestone tail]
  function capText(k, x) {
    var w = WHAT[k] || WHAT.ef, m, n, lab;
    if (x.u[k]) return ["We couldn't confirm your " + w + ".", "Confirm your " + w];
    switch (k) {
      case "no_income": return x.S === null ? ["We need your monthly in-hand salary to work out your identity.", "Add your monthly in-hand salary"] :
        ["There's no regular salary in your plan yet.", "Add a regular monthly income"];
      case "basic_living": return ["Your home, daily and family costs are more than your salary.", "Bring home, daily and family costs down by " + inr(x.basic - x.S) + " a month"];
      case "overspend": return ["You're spending more than your salary each month.", "Trim " + inr(x.spend - x.S) + " from your monthly spending"];
      case "self_health": return ["You don't have your own health insurance yet.", "Get your own health insurance"];
      case "term": return ["People rely on your income and term cover isn't in place yet.", "Add term life cover for the people who rely on you"];
      case "family_health": return ["Your family doesn't have health cover yet.", "Add health cover for your family"];
      case "unconfirmed": return ["Some answers are still missing, so we can't confirm the top identity yet.", "Fill in your missing answers"];
    }
    m = +k.charAt(2); lab = m === 1 ? "one month's salary" : m + " months' salary"; // ef1 / ef3 / ef6
    n = x.plan.emergency ? Math.ceil((m * x.S - x.E) / x.plan.emergency) : 0;
    return ["Your emergency fund is below " + lab + ".", "Build your emergency fund to " + inr(m * x.S) + " (" + lab + ")",
      n ? " — " + inr(x.plan.emergency) + " a month gets you there in about " + (n === 1 ? "a month" : n + " months") : ""];
  }

  function calculate(input) {
    var x = input || {}, ex = x.expenses || {}, ins = x.insurance || {}, flags = [], c = {}, missing = false, i, v, g, t;
    for (i = 0; i < EXP.length; i++) { v = paise(ex[EXP[i]]); if (v === null) missing = true; c[EXP[i]] = v || 0; }
    var S = paise(x.salary), s = S || 0, E = paise(x.emergencyFund), I = paise(x.monthlyInvestments), Ro = paise(x.rollOpening);
    var M = c.home + c.daily + c.family + c.emi + (paise(ins.premium) || 0); // 03 "M": confirmed mandatory
    var basic = c.home + c.daily + c.family, spend = M + c.lifestyle;
    var self = ans(ins.selfHealth), fam = ans(ins.familyHealth), term = ans(ins.term);
    if (self === "na") self = "unknown"; // own cover always applies
    var prof = profileOf(x.age), city = cityOf(x.city), ref = refInfo(prof, city, S, flags);
    if (missing) add(flags, "expenses_incomplete");
    if (E === null) add(flags, "emergency_unknown");
    if (I === null) add(flags, "investments_unknown");
    if (paise(x.extraIncome) > 0) add(flags, "extra_income_not_in_targets");
    if ((term === "na" || fam === "na") && c.family > 0) add(flags, "check_dependents");
    var unresolved = S === null || missing || E === null || I === null || self === "unknown" || fam === "unknown" || term === "unknown";
    var pl = S === null ? allocP(0, 0, 0, 0) : allocP(S, M, E || 0, Ro || 0);

    // 06 score. Unknown keeps its weight (0 points, provisional); N/A and unassessable drop out.
    var comp = {}, earned = 0, weight = 0, refP = ref.benchmarkAvailable ? refEss(prof, S).p : null, q, over;
    function put(k, pts, w, st) { comp[k] = { points: pts, weight: w, status: st }; earned += pts; weight += w; }
    if (!s) put("cashflow", 0, 0, "unassessable");
    else if (M > S) put("cashflow", 0, 25, "deficit");
    else if (refP === null) put("cashflow", 0, 0, "unassessable");
    else { q = M / refP; put("cashflow", q <= 1 ? 25 : q <= 1.1 ? 20 : q <= 1.25 ? 15 : q <= 1.5 ? 10 : 5, 25, missing ? "unknown" : "ok"); }
    put("health", (self === "yes" ? 10 : 0) + (fam === "yes" ? 10 : 0), fam === "na" ? 10 : 20, self === "unknown" || fam === "unknown" ? "unknown" : "ok");
    put("term", term === "yes" ? 10 : 0, term === "na" ? 0 : 10, term === "yes" || term === "no" ? "ok" : term);
    if (s) put("emergency", 25 * Math.min(1, (E || 0) / pl.emergencyTarget), 25, E === null ? "unknown" : "ok");
    else put("emergency", 0, 0, "unassessable");
    // only salary-funded investing counts (never reward borrowing-funded investing)
    if (s && pl.investment > 0) put("investments", 15 * Math.min(1, Math.min(I || 0, pos(S - spend)) / pl.investment), 15, I === null ? "unknown" : "ok");
    else put("investments", 0, 0, "unassessable");
    over = pos(c.lifestyle - pl.lifestyle);
    if (s) put("lifestyle", !over ? 5 : spend > S ? 0 : over <= (Ro || 0) + pl.roll ? 3 : 1, 5, ex.lifestyle == null ? "unknown" : "ok");
    else put("lifestyle", 0, 0, "unassessable");
    var score = weight ? 100 * earned / weight : 0;
    var base = score > 80 ? 5 : score > 60 ? 4 : score > 40 ? 3 : score > 20 ? 2 : 1;

    // Caps in identity-doc order; unknown is never confirmed protection; lowest level wins
    var caps = [], u = {}, minCap = 6, blockers = [];
    function cap(level, k, unk) { caps.push({ level: level, key: k }); u[k] = !!unk; if (level < minCap) minCap = level; }
    if (!s) cap(1, "no_income"); else if (basic > S) cap(1, "basic_living");
    if (s && spend > S) cap(2, "overspend");
    if (self !== "yes") cap(2, "self_health", self === "unknown");
    if (s && (E === null || E < S)) cap(2, "ef1", E === null);
    if (term !== "yes" && term !== "na") cap(3, "term", term === "unknown");
    if (s && (E === null || E < 3 * S)) cap(3, "ef3", E === null);
    if (s && (E === null || E < 6 * S)) cap(4, "ef6", E === null);
    if (fam !== "yes" && fam !== "na") cap(4, "family_health", fam === "unknown");
    if (I === null || missing) cap(4, "unconfirmed");
    var level = Math.min(base, minCap), next = level < 5 ? IDS[level + 1] : null;
    for (i = 0; i < caps.length; i++) if (caps[i].level === level) blockers.push(caps[i]);
    var tx = { S: S, E: E, basic: basic, spend: spend, plan: pl, u: u };

    // 07 steps in BRD rank order; at most three
    var steps = [];
    function step(k, title, amount, reason, action) {
      steps.push({ key: k, title: title, amount: amount === null ? null : rs(amount), reason: reason, action: action });
    }
    function confirm(k, w) { step(k, "Confirm your " + w, null, "We couldn't confirm your " + w + ".", "Check your records and update your answer."); }
    if (S !== null && spend > S) { g = spend - S;
      step("deficit", "Close your monthly gap", g, M > S ? "Your fixed costs alone are " + inr(M - S) + " more than your salary each month." :
        "You're spending " + inr(g) + " more than your salary each month.", "Free up " + inr(g) + " a month by trimming your biggest costs, without borrowing to fill the gap."); }
    if (refP !== null && M > refP && M <= S) { g = M - refP;
      step("essentials", "Ease your fixed costs", g, "Your fixed monthly costs are " + inr(g) + " above the suggested level for your age and salary.",
        "Review your biggest bill or EMI to free up " + inr(g) + " a month."); }
    if (self === "no" || fam === "no") step("health", "Protect your health", null, (self !== "no" ? "Your family doesn't have" :
      fam === "no" ? "You and your family don't have" : "You don't have your own") + " health insurance yet.", "Compare health plans and pick cover that fits your budget; add the premium to your monthly costs.");
    else if (self === "unknown" || fam === "unknown") confirm("health", "health cover");
    if (term === "no") step("term", "Add term life cover", null, "People rely on your income and term cover isn't in place yet.",
      "Get a term plan quote sized to your family's needs; add the premium to your monthly costs.");
    else if (term === "unknown") confirm("term", "term insurance");
    if (s && E === null) confirm("emergency", "emergency savings");
    else if (s && E < pl.emergencyTarget) step("emergency", "Build your emergency fund", pl.emergencyTarget - E,
      "Your emergency fund covers " + Math.round(E / S * 10) / 10 + " months of salary; the goal is 6 (" + inr(pl.emergencyTarget) + ").",
      pl.emergency ? "Set aside " + inr(pl.emergency) + " a month in a separate savings account." : "Start a small fixed transfer on salary day once your costs fit.");
    if (s && I === null) confirm("investments", "monthly investments");
    else if (s && I < pl.investment) { g = pl.investment - I;
      step("investments", "Grow your monthly investing", g, "Your plan has room to invest " + inr(pl.investment) + " a month" + (I ? "; you invest " + inr(I) + " now." : "."),
        (I ? "Raise your monthly investing by " : "Set up an automatic monthly investment of ") + inr(g) + " on salary day."); }
    if (s && over && spend <= S) step("lifestyle", "Keep lifestyle in budget", over, "Lifestyle spends are " + inr(over) + " above your " + inr(pl.lifestyle) + " monthly budget.",
      "Use your Monthly Roll for one-off treats and trim " + inr(over) + " from regular lifestyle spends.");
    if (s && Ro === 0 && !pl.roll && spend <= S) step("roll", "Restart your Monthly Roll", pct(S, ROLL_PRE), "Your Monthly Roll is empty, so surprises have no buffer.",
      "Free up " + inr(pct(S, ROLL_PRE)) + " a month to refill your Roll.");
    if (s && !steps.length) step("grow", "Keep growing your wealth", null, pl.emergencyComplete ? "Your emergency fund is complete, so more of your surplus can work for long-term goals." :
      "Regular investing is what builds wealth over time.", "Review your investments once a year and step them up when your salary rises.");
    steps = steps.slice(0, 3);

    // Next milestone: clear the binding cap(s), else close the top-ranked gap
    var ms, ph = [], why = [];
    for (i = 0; i < blockers.length; i++) { t = capText(blockers[i].key, tx); why.push(t[0]); ph.push(i ? low(t[1]) : t[1]); }
    g = Math.max(I || 0, pl.investment);
    if (!next) ms = "You're The High Roller — " + (g ? "keep investing " + inr(g) + " a month and " : "keep ") + "review your cover once a year to stay here.";
    else if (ph.length) ms = blockers[0].key === "no_income" ? ph[0] + " so we can build your plan." :
      ph.join(" and ") + " to unlock " + next[1] + (ph.length === 1 ? t[2] || "" : "") + ".";
    else ms = "To move towards " + next[1] + ": " + (steps.length ? low(steps[0].action) : "keep following your plan.");

    var plan = toRupees(pl);
    plan.mandatory = rs(M);
    plan.extraIncome = rs(paise(x.extraIncome) || 0); // shown separately; not in V1 targets
    g = paise(x.rollSpend); // optional: 04 closing Roll
    if (g !== null) { plan.rollClosing = rs(pos((Ro || 0) + pl.roll - g)); plan.rollExcess = rs(pos(g - (Ro || 0) - pl.roll)); }
    return {
      identity: { level: level, key: IDS[level][0], name: IDS[level][1], line: IDS[level][2] },
      provisional: unresolved || !prof || !city || !s,
      capReason: why.length ? why.join(" ") : null,
      plan: plan,
      nextIdentity: next ? { level: level + 1, key: next[0], name: next[1], line: next[2] } : null,
      nextMilestone: ms,
      steps: steps,
      reference: ref,
      _internal: { score: score, baseLevel: base, capKey: blockers.length ? blockers[0].key : null, caps: caps, components: comp }
    };
  }

  var api = { calculate: calculate, allocate: allocate, rollClose: rollClose, reference: reference,
    identities: IDS.slice(1), _data: { factors: FACTORS, profiles: PROFILES } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.PRIdentity = api;
})(typeof window !== "undefined" ? window : this);
