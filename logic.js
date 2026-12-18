// Training logic for Fitman: a port of the Fitman Kotlin code (Training.kt, Schema.kt),
// kept free of DOM code so it can be tested with plain Node.
import { LIBRARY } from "./library.js";

export const CYCLE_WEEKS = 12;
export const FOURTH_DAY_ID = "w4";
/** Weeks in a row with all planned trainings before the coach calls her ready for day 4. */
export const READY_WEEKS = 6;

export const MUSCLES = {
  bilspieren: "Bilspieren",
  hamstrings: "Hamstrings",
  quadriceps: "Quadriceps",
  kuiten: "Kuiten",
  rug: "Rug",
  bovenrug: "Bovenrug",
  onderrug: "Onderrug",
  borst: "Borst",
  "schouders-voor": "Schouder voor",
  "schouders-zij": "Schouder zij",
  "schouders-achter": "Schouder achter",
  biceps: "Biceps",
  triceps: "Triceps",
  buikspieren: "Buikspieren",
  adductoren: "Adductoren",
  onderarmen: "Onderarmen",
};
/** The muscles a schema is built around; the others (bovenrug, onderrug, adductoren, onderarmen, calves, abs) come along or are optional. */
export const CORE_MUSCLES = ["bilspieren", "hamstrings", "quadriceps", "rug", "borst", "schouders-zij", "schouders-achter", "biceps", "triceps"];
/** Shown in the weekly bars only when the schema trains them. */
export const OPTIONAL_MUSCLES = ["kuiten", "buikspieren", "schouders-voor", "bovenrug", "onderrug", "adductoren", "onderarmen"];

const LIB = Object.fromEntries(LIBRARY.map((e) => [e.id, e]));
// ---------- scoring a custom exercise ----------
/**
 * Muscle profiles by movement, the same weights the library uses: the main muscle counts 1 set,
 * muscles that help count 0,5 (fractional counting, as in the Pelland dose-response analyses).
 * Checked top to bottom, so the more specific names come first.
 */
const PRESS = { borst: 1, "schouders-voor": 0.5, triceps: 0.5 };
const ROW = { rug: 1, bovenrug: 0.5, "schouders-achter": 0.5, biceps: 0.5 };
const MUSCLE_RULES = [
  [/rear|reverse (pec|fly)|face ?pull|achterkant schouder|achterste/, { "schouders-achter": 1, rug: 0.5 }],
  [/lateral|zijwaarts|side raise|lean.?away|y.?raise|upright/, { "schouders-zij": 1 }],
  [/front raise|voorwaarts heffen/, { "schouders-voor": 1 }],
  [/leg ext|beenstrek|sissy/, { quadriceps: 1 }],
  [/adduct|copenhagen/, { adductoren: 1 }],
  [/wrist|pols|forearm|onderarm|farmer|grip ?(trainer|strength)|handknijper/, { onderarmen: 1 }],
  [/shrug|trap(ezius|s)?\b(?!.*bar)/, { bovenrug: 1 }],
  [/(leg|hamstring|been).*curl|curl.*(leg|hamstring|been)|nordic|glute.?ham/, { hamstrings: 1 }],
  [/calf|kuit/, { kuiten: 1 }],
  [/crunch|sit.?up|leg raise|knee raise|been heffen|plank|rollout|ab wheel|woodchop|pallof|buik|\babs?\b|dead ?bug|hollow/, { buikspieren: 1 }],
  [/triceps|tricep|push.?down|pressdown|skull|french|jm press|close.?grip (bench|press)|smalle (grip|greep).*(bench|bank|press)/, { triceps: 1 }],
  [/curl|biceps|bicep/, { biceps: 1 }],
  [/shoulder press|schouder.?press|overhead press|military|\bohp\b|arnold|landmine press|push press/, { "schouders-voor": 1, triceps: 0.5 }],
  [/fly|flye|pec ?deck|crossover|cross.?over|vlinder/, { borst: 1 }],
  [/row|roei/, ROW],
  [/bench|chest|borst|press.*(incline|decline|schuin)|(incline|decline|schuin).*press|push.?up|opdruk|\bdips?\b|svend/, PRESS],
  [/pull.?up|chin.?up|optrek|pulldown|pull.?down|lat ?(pull|row)|pullover|\blats?\b/, { rug: 1, biceps: 0.5 }],
  [/romanian|\brdl\b|stiff|good ?morning|single.?leg deadlift|hinge/, { hamstrings: 1, bilspieren: 0.5 }],
  [/deadlift|trap ?bar|rack pull|sumo/, { bilspieren: 1, hamstrings: 0.5, rug: 0.5 }],
  [/hip thrust|thrust|bridge|brug/, { bilspieren: 1, hamstrings: 0.5 }],
  [/(back ext|hyperext|rugstrek).*(bil|glute|45)|45°/, { bilspieren: 1, hamstrings: 0.5 }],
  [/back ext|hyperext|rugstrek/, { onderrug: 1, bilspieren: 0.5, hamstrings: 0.5 }],
  [/abduct|kickback|glute|bil/, { bilspieren: 1 }],
  [/lunge|uitval|step.?up|opstap/, { bilspieren: 1, quadriceps: 0.5 }],
  [/split squat|squat|hack|leg press|beenpers|pendulum|belt|kniebuig|\bv.?squat/, { quadriceps: 1, bilspieren: 0.5 }],
  [/swing|pull.?through/, { bilspieren: 1, hamstrings: 0.5 }],
  [/press|druk/, PRESS],
];

/** Muscles of a custom exercise guessed from its name; null when the name gives no clue. */
export function guessMuscles(name) {
  const n = ` ${String(name || "").toLowerCase()} `;
  const hit = MUSCLE_RULES.find(([re]) => re.test(n));
  return hit?.[1] ? { ...hit[1] } : null;
}

/** "Borst · Triceps ½": how an exercise counts toward weekly sets (½ = helps, counts half a set). */
export const musclesText = (muscles) => Object.entries(muscles || {}).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1])
  .map(([m, w]) => `${MUSCLES[m] || m}${w < 1 ? " ½" : ""}`).join(" · ");

/** One tap on a muscle chip: off → helps (0,5) → main (1) → off. At least one main muscle stays. */
export function cycleMuscle(muscles, m) {
  const out = { ...(muscles || {}) };
  const w = out[m] || 0;
  if (w === 0) out[m] = 0.5; else if (w === 0.5) out[m] = 1; else delete out[m];
  return Object.values(out).some((x) => x >= 1) ? out : muscles;
}

/** Custom exercises whose stored muscles disagree with what the name suggests (for a one-tap fix). */
export function doubtfulCustom(e) {
  if (!e || LIB[e.id]) return null;
  const g = guessMuscles(e.name);
  if (!g) return null;
  const main = (x) => Object.entries(x).sort((a, b) => b[1] - a[1])[0]?.[0];
  return main(g) !== main(e.muscles || {}) ? g : null;
}

/** Sets an exercise's muscles everywhere it is used: the schema, saved schemas and the custom list. */
export function setMuscles(d, exId, muscles) {
  const fix = (e) => (e.id === exId ? { ...e, muscles: { ...muscles } } : e);
  const fixProgram = (p) => (p ? { ...p, days: p.days.map((x) => ({ ...x, exercises: x.exercises.map(fix) })) } : p);
  return {
    ...d,
    program: fixProgram(d.program),
    savedPrograms: (d.savedPrograms || []).map((s) => (s.program ? { ...s, program: fixProgram(s.program) } : s)),
    customExercises: (d.customExercises || []).map(fix),
  };
}

export const libGet = (id) => LIB[id];

// ---------- dates (local time, so a training at 23:30 still counts for today) ----------
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => iso(new Date());
export const parseDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const mondayOf = (s) => { const d = parseDate(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); };
const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const niceDate = (s) => parseDate(s).toLocaleDateString("nl-NL", { day: "numeric", month: "short" });

// ---------- numbers ----------
export const fmt = (n) => (n % 1 === 0 ? String(n) : n.toFixed(1).replace(".", ","));
export const toKg = (s) => { const n = parseFloat(String(s ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
export const round1 = (n) => Math.round(n * 10) / 10;

// ---------- starting plan ----------
/** Target RIR: 2 on compound lifts, 1 on isolation work, within the 0–3 range of sources [6, 7]. */
function ex(id, sets, repMin, repMax, opts = {}) {
  const base = LIB[id];
  if (!base) throw new Error("Unknown exercise " + id);
  return {
    ...base, sets, repMin: repMin ?? base.repMin, repMax: repMax ?? base.repMax,
    rir: base.rest >= 120 ? 2 : 1, dropSets: opts.drops ?? 0, supersetWithNext: !!opts.superset, cue: "",
  };
}

/** Library exercise with a cue and optional rep range, sets and RIR as in the library (Fitman, DefaultProgram.kt). */
function base(id, cue = "", repMin, repMax) {
  const b = LIB[id];
  if (!b) throw new Error("Unknown exercise " + id);
  return { ...b, cue, repMin: repMin ?? b.repMin, repMax: repMax ?? b.repMax, rir: null, dropSets: 0, supersetWithNext: false };
}

/** Vai's 2-day full body plan (cycle 1 baseline). Sets build up from 3 to 4 over the cycle. */
export function fullBodyProgram() {
  return {
    name: "Full body · 2 dagen", startDate: firstMonday(), buildUp: true, weeklyTarget: 2,
    days: [
      { id: "d1", name: "Dag 1", exercises: [
        base("incline-db-press", "bracen"), base("chest-supported-row", "bracen"), base("barbell-squat"),
        base("flat-chest-press-machine"), base("facepulls"), base("chest-fly"),
      ] },
      { id: "d2", name: "Dag 2", exercises: [
        base("hack-squat", "bracen + diepte"), base("pull-ups", "bracen"), base("shoulder-press-db", "diepte"),
        base("incline-sm-press"), base("lat-pulldown", "neutrale rug"), base("butterfly-raise", "", 10, 12),
      ] },
    ],
  };
}

/** Push/pull/legs twice a week, so every muscle gets two sessions a week [1, 2] (Fitman Max, MaxProgram.kt). */
export function pplProgram() {
  const x = (id, sets, repMin, repMax, opts = {}) => ex(id, sets, repMin, repMax, opts);
  return {
    name: "Push / pull / legs × 2", startDate: mondayOf(today()), buildUp: false,
    days: [
      { id: "p1", name: "Push A", exercises: [x("barbell-bench-press", 4, 5, 8), x("incline-db-press", 3, 8, 10), x("smith-shoulder-press", 3, 6, 10), x("cable-lateral-raise", 4, 10, 15, { drops: 1 }), x("overhead-triceps-extension", 3, 8, 12)] },
      { id: "l1", name: "Pull A", exercises: [x("pull-ups", 4), x("chest-supported-row", 3, 8, 10), x("lat-pulldown", 3, 8, 12), x("reverse-pec-deck", 3, 10, 15), x("incline-db-curl", 3, 8, 12)] },
      { id: "g1", name: "Legs A", exercises: [x("barbell-squat", 4, 5, 8), x("romanian-deadlift", 3, 6, 10), x("leg-extension", 3, 10, 15), x("seated-leg-curl", 3, 8, 12), x("standing-calf-raise", 4, 8, 12)] },
      { id: "p2", name: "Push B", exercises: [x("incline-sm-press", 4, 6, 10), x("machine-shoulder-press", 3, 8, 10), x("cable-fly", 3, 10, 15), x("db-lateral-raise", 4, 10, 15, { superset: true }), x("triceps-pushdown", 3, 10, 15)] },
      { id: "l2", name: "Pull B", exercises: [x("barbell-row", 4, 6, 10), x("single-arm-cable-row", 3, 8, 12), x("lat-pulldown", 3, 10, 12), x("facepulls", 3, 10, 15), x("preacher-curl", 3, 8, 12)] },
      { id: "g2", name: "Legs B", exercises: [x("hack-squat", 4, 6, 10), x("hip-thrust", 3, 8, 12), x("bulgarian-split-squat", 3, 8, 10), x("lying-leg-curl", 3, 10, 12), x("seated-calf-raise", 4, 10, 15), x("cable-crunch", 3, 10, 15)] },
    ],
  };
}

/** The three starting points of the merged app, keyed as in the welcome screen. */
export const STARTERS = {
  fullbody: { label: "Full body · 2 dagen", text: "Kracht en spiermassa met 2 trainingen per week. Sets bouwen op van 3 naar 4.", make: () => fullBodyProgram() },
  billen: { label: "Billen & benen · 3 dagen", text: "2 dagen billen en benen, 1 dag bovenlichaam. Uit te bouwen naar 4.", make: () => starterProgram() },
  ppl: { label: "Push / pull / legs · 6 dagen", text: "Voor gevorderden: elke spier 2× per week, met RIR, supersets en dropsets.", make: () => pplProgram() },
};

/**
 * Glutes and legs twice a week, upper body once [1, 2]. Glutes get direct work on both lower days
 * (hip thrust, abduction, kickback, back extension) plus assisting sets from deep squats,
 * split squats and hinges [18, 25].
 */
export function starterProgram() {
  return {
    name: "Billen & benen · 3 dagen",
    startDate: firstMonday(),
    weeklyTarget: 3,
    days: [
      { id: "w1", name: "Billen & benen A", exercises: [
        ex("hip-thrust", 4, 8, 12),
        ex("barbell-squat", 3, 6, 10),
        ex("seated-leg-curl", 3, 10, 12),
        ex("hip-abduction", 3, 12, 20, { drops: 1 }),
        ex("standing-calf-raise", 3, 10, 15),
      ] },
      { id: "w2", name: "Bovenlichaam", exercises: [
        ex("lat-pulldown", 3, 8, 12),
        ex("incline-db-press", 3, 8, 12),
        ex("seated-cable-row", 3, 10, 12),
        ex("db-lateral-raise", 3, 12, 15),
        ex("incline-db-curl", 3, 10, 12, { superset: true }),
        ex("overhead-triceps-extension", 3, 10, 12),
      ] },
      { id: "w3", name: "Billen & benen B", exercises: [
        ex("romanian-deadlift", 4, 8, 10),
        ex("bulgarian-split-squat", 3, 8, 12),
        ex("leg-press", 3, 10, 15),
        ex("back-extension-45", 3, 12, 15),
        ex("cable-kickback", 3, 12, 15),
      ] },
    ],
  };
}

/** The cycle starts this Monday, or next Monday when the app is first opened at the weekend. */
export function firstMonday() {
  const t = today();
  const wd = (parseDate(t).getDay() + 6) % 7;
  return wd >= 5 ? addDays(mondayOf(t), 7) : mondayOf(t);
}

/** Upper body a second time and glutes a third time, with lighter, higher-rep work. */
export function fourthDay() {
  return { id: FOURTH_DAY_ID, name: "Bovenlichaam + billen", exercises: [
    ex("single-arm-cable-row", 3, 10, 12),
    ex("machine-shoulder-press", 3, 8, 12),
    ex("pec-deck", 3, 12, 15),
    ex("hip-thrust", 3, 12, 15),
    ex("hip-abduction", 3, 15, 20),
  ] };
}

export function emptyData(program = starterProgram()) {
  return { version: 1, program, sessions: [], weights: [], draft: null, customExercises: [], feedback: [], weekPlans: [], savedPrograms: [], genAnswers: null, settings: { restTimer: false } };
}

// ---------- lookups ----------
export const allExercises = (d) => d.program.days.flatMap((day) => day.exercises);
export const exercise = (d, id) => allExercises(d).find((e) => e.id === id) || d.customExercises.find((e) => e.id === id) || LIB[id];
export const primaryMuscle = (e) => Object.entries(e.muscles || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
export const isGlute = (e) => primaryMuscle(e) === "bilspieren";

/** Other exercises for the same main muscle, for when a machine is taken. */
export function alternatives(d, e, exclude) {
  const m = primaryMuscle(e);
  if (!m) return [];
  return [...LIBRARY, ...d.customExercises].filter((x) => x.id !== e.id && !exclude.has(x.id) && primaryMuscle(x) === m);
}

// ---------- cycle and weeks ----------
export const weekOf = (d, date) => Math.max(1, Math.floor(daysBetween(d.program.startDate, date) / 7) + 1);
export const currentWeek = (d) => weekOf(d, today());
export const inCycle = (d) => d.sessions.filter((s) => s.date >= d.program.startDate).sort((a, b) => a.date.localeCompare(b.date));
export const weeklyTarget = (d) => Math.max(1, d.program.weeklyTarget ?? d.program.days.length);

/** The adjusted plan for the week that starts on `monday`, if she made one with the week planner. */
export const planFor = (d, monday) => (d.weekPlans || []).find((p) => p.monday === monday) || null;
export const currentPlan = (d) => planFor(d, mondayOf(today()));
/** Trainings that count as "on schedule" in a calendar week: the planned number when she adjusted that week. */
export const targetForWeek = (d, monday) => planFor(d, monday)?.slots.length ?? weeklyTarget(d);
/** Program days plus this week's combined workouts from the planner, so the Training tab can log them. */
export const trainingDays = (d) => [...d.program.days, ...(currentPlan(d)?.extraDays || [])];
export const findDay = (d, id) => trainingDays(d).find((x) => x.id === id) || (d.weekPlans || []).flatMap((p) => p.extraDays || []).find((x) => x.id === id);
export const cycleSessions = (d) => weeklyTarget(d) * CYCLE_WEEKS;

export function weekStats(d) {
  const ss = inCycle(d);
  return Array.from({ length: CYCLE_WEEKS }, (_, i) => {
    const w = i + 1;
    const list = ss.filter((s) => weekOf(d, s.date) === w);
    return { week: w, sessions: list.length, volume: list.reduce((a, s) => a + volume(s), 0), target: targetForWeek(d, addDays(d.program.startDate, (w - 1) * 7)) };
  });
}

/** Weeks with all planned trainings, counted back from the last full week. One missed week per cycle is forgiven. */
export function streak(d) {
  const stats = weekStats(d);
  const cur = Math.min(currentWeek(d), CYCLE_WEEKS);
  let w = stats[cur - 1].sessions >= stats[cur - 1].target ? cur : cur - 1;
  let n = 0, joker = true;
  while (w >= 1) {
    if (stats[w - 1].sessions >= stats[w - 1].target) n++;
    else if (joker && n > 0) joker = false;
    else break;
    w--;
  }
  return { weeks: n, jokerUsed: !joker };
}

/**
 * Weeks in a row (no joker) with at least 3 trainings, counted back over calendar weeks from
 * Monday, independent of the cycle. Used to judge readiness for a fourth day.
 */
export function consistentWeeks(d, perWeek = 3) {
  const thisMonday = mondayOf(today());
  const count = (mon) => d.sessions.filter((s) => s.date >= mon && s.date < addDays(mon, 7)).length;
  let mon = count(thisMonday) >= perWeek ? thisMonday : addDays(thisMonday, -7);
  let n = 0;
  while (count(mon) >= perWeek && n < 52) { n++; mon = addDays(mon, -7); }
  return n;
}

// ---------- progression ----------
/** Epley estimate of a one-rep max, capped at 12 reps where the formula stops being useful. */
export const e1rm = (kg, reps) => (kg > 0 ? kg * (1 + Math.min(reps, 12) / 30) : 0);
/**
 * Reps the set was worth: done reps plus the reps left in reserve, so 8 reps with 2 left counts like
 * 10 to failure (RIR-based estimate, Helms et al. [24]). Without a logged RIR the set counts as taken
 * to failure, which keeps older sets on the safe side.
 */
export const effReps = (s) => s.reps + Math.max(0, Math.min(4, s.rir ?? 0));
export const setScore = (e, s) => (e.bodyweight ? s.kg * 100 + s.reps : e1rm(s.kg, effReps(s)));
export const volume = (s) => s.items.reduce((a, i) => a + i.sets.reduce((b, st) => b + st.kg * st.reps, 0), 0);

export function lastFor(d, exId, before) {
  const s = d.sessions
    .filter((x) => (!before || x.date < before) && x.items.some((i) => i.exId === exId && i.sets.length))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!s) return null;
  const sets = s.items.find((i) => i.exId === exId).sets.filter((x) => !x.drop);
  return sets.length ? { date: s.date, sets } : null;
}

export function bestScore(d, e, before) {
  let best = 0;
  for (const s of d.sessions) {
    if (before && s.date >= before) continue;
    for (const i of s.items) if (i.exId === e.id) for (const st of i.sets) best = Math.max(best, setScore(e, st));
  }
  return best;
}

/**
 * Double progression: when every working set reached the top of the rep range, add weight;
 * otherwise keep the weight and add one rep to the weakest set. With a RIR target, sets that
 * felt 2+ reps easier than planned also earn more weight (RIR autoregulation, source [24]).
 */
export function suggestion(d, e) {
  const last = lastFor(d, e.id, today());
  if (!last) return {
    kg: null, reps: [],
    text: e.bodyweight ? "Eerste keer: noteer hoeveel reps je per set haalt."
      : `Eerste keer: kies een gewicht waarmee je ${e.repMin}–${e.repMax} reps haalt met 2–3 reps over.`,
  };
  const top = Math.max(...last.sets.map((s) => s.kg));
  const work = last.sets.filter((s) => s.kg === top);
  if (e.bodyweight) {
    const total = last.sets.reduce((a, s) => a + s.reps, 0);
    return { kg: top, reps: last.sets.map((s) => s.reps + 1), text: `Vorige keer ${total} reps totaal. Doel: ${total + 1} of meer.` };
  }
  if (deloadNow(d)) return { kg: top, reps: last.sets.map((s) => s.reps), text: `Herstelweek: blijf op ${fmt(top)} kg en houd 2–3 reps over. Volgende week pak je de opbouw weer op.` };
  if (work.every((s) => s.reps >= e.repMax)) {
    const kg = round1(top + e.inc);
    return { kg, reps: last.sets.map(() => e.repMin), text: `Alle sets op ${e.repMax} reps. Tijd voor ${fmt(kg)} kg × ${e.repMin}+.` };
  }
  const t = e.rir;
  if (t != null && work.every((s) => s.rir != null && s.rir >= t + 2 && s.reps >= e.repMin)) {
    const kg = round1(top + e.inc);
    return { kg, reps: last.sets.map(() => e.repMin), text: `Vorige keer had je nog ${Math.min(...work.map((s) => s.rir))}+ reps over bij een doel van ${t} RIR. Probeer ${fmt(kg)} kg.` };
  }
  let weakest = 0;
  work.forEach((s, i) => { if (s.reps < work[weakest].reps) weakest = i; });
  const reps = last.sets.map((s, i) => (i === weakest ? s.reps + 1 : s.reps));
  return { kg: top, reps, text: `Blijf op ${fmt(top)} kg en pak in set ${weakest + 1} één rep meer (${work[weakest].reps} → ${work[weakest].reps + 1}).` };
}

/** Working sets prefilled from the suggestion, then drop sets about 20% lighter each, rounded to the weight step. */
export function draftSets(d, e, count, drops = 0) {
  const s = suggestion(d, e);
  // With "vorige keer vooraf invullen" off, the coach's weight is only a placeholder hint.
  const pre = d.profile?.prefill !== false;
  const kgText = s.kg != null ? fmt(s.kg) : "";
  const out = Array.from({ length: count }, (_, i) => ({ kg: pre ? kgText : "", hint: kgText, reps: "", goal: s.reps[i] ?? null, done: false, pr: false, rir: null, drop: false }));
  let kg = s.kg ?? 0;
  for (let i = 0; i < drops; i++) {
    kg = kg > 0 ? Math.round((kg * 0.8) / e.inc) * e.inc : 0;
    const t = kg > 0 ? fmt(round1(kg)) : "";
    out.push({ kg: pre ? t : "", hint: t, reps: "", goal: null, done: false, pr: false, rir: null, drop: true });
  }
  return out;
}

/**
 * Sets build up over the cycle when the program asks for it (Fitman): 3 sets in weeks 1–4, a fourth
 * set on the first three exercises in weeks 5–8, and 4 sets on everything from week 9.
 */
export function setsFor(e, slot, week, buildUp) {
  if (!buildUp) return e.sets;
  // setsAdj is the user's own shift (e.g. -1 for 2 sets): the build-up keeps working on top of it.
  const base = week <= 4 ? 3 : week <= 8 ? (slot < 3 ? 4 : 3) : 4;
  return clampSets(base + (e.setsAdj || 0));
}
export const MAX_SETS = 8;
export const clampSets = (n) => Math.min(MAX_SETS, Math.max(1, n));

/** The exercise with one set more or less in the schema; with build-up on, it shifts setsAdj instead. */
export function stepSets(program, dayId, exId, by, week) {
  const day = program.days.find((x) => x.id === dayId);
  const i = day ? day.exercises.findIndex((e) => e.id === exId) : -1;
  return updateExercise(program, dayId, exId, (e) => {
    if (!program.buildUp) return { ...e, sets: clampSets(e.sets + by) };
    const cur = setsFor(e, i, week, true), next = clampSets(cur + by);
    return { ...e, setsAdj: (e.setsAdj || 0) + next - cur };
  });
}
export function buildUpText(week) {
  if (week <= 4) return "Week 1–4: 3 sets per oefening. Vanaf week 5 komt er een vierde set bij op je eerste drie oefeningen.";
  if (week <= 8) return "Week 5–8: 4 sets op je eerste drie oefeningen, 3 op de rest. Vanaf week 9 overal 4 sets.";
  return "Week 9–12: 4 sets op elke oefening.";
}
/** A day with the sets of this week filled in, so every screen shows the same numbers. */
export function dayForWeek(d, day, week = currentWeek(d), deload = true) {
  if (!day) return day;
  const inProgram = d.program.days.some((x) => x.id === day.id);
  let out = d.program.buildUp && inProgram ? { ...day, exercises: day.exercises.map((e, i) => ({ ...e, sets: setsFor(e, i, week, true) })) } : day;
  // Recovery week: half the sets on the same weights, no drop sets.
  if (deload && isDeloadWeek(d, week)) out = { ...out, exercises: out.exercises.map((e) => ({ ...e, sets: Math.max(1, Math.ceil(e.sets / 2)), dropSets: 0 })) };
  return out;
}
/** The recovery week the user started from the coach, as the Monday it began. */
export const isDeloadWeek = (d, week = currentWeek(d)) => !!d.deload && week === weekOf(d, d.deload);
export const deloadNow = (d) => !!d.deload && mondayOf(today()) === d.deload;

/** Body weight change in % per week over the last 5 weeks (manual entries win over Samsung Health), or null. */
export function weightTrend(d) {
  const manual = (d.weights || []).filter((x) => x.kg);
  const days = new Set(manual.map((x) => x.date));
  const all = [...manual, ...(d.health?.weights || []).filter((x) => !days.has(x.date))].sort((a, b) => a.date.localeCompare(b.date));
  const last = all.at(-1);
  if (!last) return null;
  const first = all.find((x) => x.date >= addDays(last.date, -35));
  const weeks = first ? daysBetween(first.date, last.date) / 7 : 0;
  return weeks >= 1 ? ((last.kg - first.kg) / weeks / first.kg) * 100 : null;
}

// ---------- sleep (Samsung Health through the Android app) ----------
/** Average minutes asleep over the last n nights (dated by the morning), or null without data. */
export function avgSleep(d, n = 7, upTo = today()) {
  const nights = (d.health?.sleep || []).filter((x) => x.date <= upTo && x.date > addDays(upTo, -n) && x.minutes > 0);
  return nights.length >= Math.min(3, n) ? nights.reduce((a, x) => a + x.minutes, 0) / nights.length : null;
}
export const lastNight = (d) => (d.health?.sleep || []).find((x) => x.date === today()) || null;
export const hm = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;
export const findDayNow = (d, id) => dayForWeek(d, findDay(d, id));

export function freshDraft(d, dayId) {
  const day = dayForWeek(d, findDay(d, dayId) || d.program.days[0]);
  const items = {};
  for (const e of day.exercises) items[e.id] = draftSets(d, e, e.sets, e.dropSets);
  return { date: today(), dayId: day.id, items, swaps: {} };
}

/** Sets for this exercise today: the schema plus any set added or dropped during this workout only. */
export const todaySets = (draft, slot) => clampSets(slot.sets + (draft.extra?.[slot.id] || 0));

/** One set more or less today, without touching the schema. Done sets are never removed. */
export function stepTodaySets(draft, slot, by) {
  const list = [...(draft.items[slot.id] || [])];
  const work = list.filter((s) => !s.drop);
  const extra = { ...(draft.extra || {}) };
  if (by > 0) {
    if (work.length >= MAX_SETS) return draft;
    const prev = work[work.length - 1];
    const add = prev ? { ...prev, reps: "", done: false, pr: false, rir: null } : { kg: "", hint: "", reps: "", goal: null, done: false, pr: false, rir: null, drop: false };
    list.splice(work.length, 0, add);
  } else {
    const last = work[work.length - 1];
    if (work.length <= 1 || last.done) return draft;
    list.splice(work.length - 1, 1);
  }
  extra[slot.id] = work.length + by - slot.sets;
  if (!extra[slot.id]) delete extra[slot.id];
  return { ...draft, extra, items: { ...draft.items, [slot.id]: list } };
}

/** Keeps today's draft in step with a schema edited in the meantime; finished sets are never thrown away. */
export function reconcile(d, draft) {
  const day = findDayNow(d, draft.dayId);
  if (!day) return freshDraft(d, nextDayId(d));
  let changed = false;
  const items = { ...draft.items };
  for (const slot of day.exercises) {
    const cur = items[slot.id];
    const want = todaySets(draft, slot);
    if (!cur || (!cur.some((s) => s.done) && (cur.filter((s) => !s.drop).length !== want || cur.filter((s) => s.drop).length !== slot.dropSets))) {
      const e = (draft.swaps[slot.id] && exercise(d, draft.swaps[slot.id])) || slot;
      items[slot.id] = draftSets(d, e, want, slot.dropSets);
      changed = true;
    }
  }
  return changed ? { ...draft, items } : draft;
}

/**
 * The day to train next. With a week plan: today's planned workout, else the first planned one
 * not yet done. Without: the one after the day trained last.
 */
export function nextDayId(d) {
  const plan = currentPlan(d);
  if (plan) {
    const done = new Set(d.sessions.filter((s) => s.date >= plan.monday).map((s) => s.dayId));
    const open = plan.slots.filter((x) => !done.has(x.dayId));
    const pick = open.find((x) => x.date === today()) || open.find((x) => x.date > today()) || open[0];
    if (pick && findDay(d, pick.dayId)) return pick.dayId;
  }
  return nextProgramDay(d);
}

function nextProgramDay(d) {
  const ids = new Set(d.program.days.map((x) => x.id));
  const last = d.sessions.filter((s) => ids.has(s.dayId)).sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id)).pop();
  if (!last) return d.program.days[0].id;
  const i = d.program.days.findIndex((x) => x.id === last.dayId);
  return d.program.days[(i + 1) % d.program.days.length].id;
}

/** Real minutes of the last few trainings of this day (2.6+ records start and end), or null. */
export function actualMinutes(d, dayId, n = 4) {
  const list = d.sessions.filter((s) => s.dayId === dayId && s.minutes > 0).sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
  return list.length ? Math.round(list.reduce((a, s) => a + s.minutes, 0) / list.length) : null;
}

/** Every logged set as CSV (semicolon-separated, decimal comma: opens straight in Dutch Excel). */
export function setsCsv(d) {
  const q = (v) => (/[";\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = [["datum", "training", "oefening", "set", "kg", "reps", "rir", "dropset", "e1rm", "spieren", "minuten"]];
  for (const s of [...d.sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    const dayName = findDay(d, s.dayId)?.name || "";
    for (const it of s.items) {
      const e = exercise(d, it.exId);
      it.sets.forEach((st, i) => rows.push([s.date, dayName, e?.name || it.exId, i + 1, fmt(st.kg), st.reps, st.rir ?? "", st.drop ? "ja" : "",
        e && !e.bodyweight && !st.drop ? fmt(round1(setScore(e, st))) : "", musclesText(e?.muscles), s.minutes ?? ""]));
    }
  }
  return "\ufeff" + rows.map((r) => r.map(q).join(";")).join("\r\n");
}

/**
 * RIR check, once every 4 weeks of the cycle: on the last set of an isolation lift, go to failure and
 * compare with what you would have guessed. People misjudge RIR by about a rep, less when close to
 * failure (Halperin et al. 2022 [51]); a check now and then keeps the RIR advice honest.
 */
export const rirCheckWeek = (d) => currentWeek(d) % 4 === 0 && currentWeek(d) <= 12;

export function estimatedMinutes(day) {
  const secs = day.exercises.reduce((a, e) => a + (e.sets + e.dropSets) * 40 + e.sets * (e.supersetWithNext ? 0 : e.rest), 0);
  return 10 + Math.round(secs / 60);
}

/** Direct sets count 1, assisting sets 0.5, summed over the week. */
export function muscleSets(program, week = 12) {
  const out = {};
  for (const day of program.days) day.exercises.forEach((e, i) => { for (const [m, f] of Object.entries(e.muscles || {})) out[m] = (out[m] || 0) + f * setsFor(e, i, week, program.buildUp); });
  return out;
}

/** Sets that count as hard: logged RIR 0–3, or no RIR logged. Sets further from failure add little growth [7]. */
export const HARD_RIR = 3;
/**
 * Hard sets per muscle actually done in [from, to) (dates as yyyy-mm-dd), with the same 1 / 0,5
 * counting as the schema. Drop sets are left out: they extend a set rather than add one.
 */
export function doneMuscleSets(d, from, to) {
  const out = {};
  for (const s of d.sessions) {
    if (s.date < from || s.date >= to) continue;
    for (const it of s.items) {
      const e = exercise(d, it.exId);
      if (!e) continue;
      const n = it.sets.filter((x) => !x.drop && (x.rir == null || x.rir <= HARD_RIR)).length;
      for (const [m, w] of Object.entries(e.muscles || {})) out[m] = (out[m] || 0) + w * n;
    }
  }
  return out;
}
/** How many planned muscles landed in the 10–20 band of hard sets in the week starting on monday. */
export function inBand(d, monday, lo = 10, hi = 20) {
  const plan = muscleSets(d.program, currentWeek(d));
  const done = doneMuscleSets(d, monday, addDays(monday, 7));
  const keys = Object.keys(plan).filter((m) => plan[m] >= 1 && CORE_MUSCLES.includes(m));
  return { hit: keys.filter((m) => (done[m] || 0) >= lo && (done[m] || 0) <= hi).length, of: keys.length };
}

/** Superset letters for a day: consecutive linked exercises share a letter (A1, A2, B1 …). */
export function supersetLabels(list) {
  const out = list.map(() => null);
  let letter = 65, i = 0;
  while (i < list.length) {
    let j = i;
    while (j < list.length - 1 && list[j].supersetWithNext) j++;
    if (j > i) { for (let k = i; k <= j; k++) out[k] = String.fromCharCode(letter) + (k - i + 1); letter++; }
    i = j + 1;
  }
  return out;
}

/** One point per training: the best estimated 1RM (or total reps for bodyweight). all = every cycle, not just this one. */
export function exerciseSeries(d, e, all = false) {
  let best = 0;
  const list = all ? [...d.sessions].sort((a, b) => a.date.localeCompare(b.date)) : inCycle(d);
  return list.flatMap((s) => {
    const sets = s.items.find((i) => i.exId === e.id)?.sets?.filter((x) => !x.drop);
    if (!sets?.length) return [];
    const top = sets.reduce((a, b) => (setScore(e, b) > setScore(e, a) ? b : a));
    const v = e.bodyweight ? sets.reduce((a, b) => a + b.reps, 0) : setScore(e, top);
    const rec = best > 0 && v > best;
    best = Math.max(best, v);
    return [{ date: s.date, value: v, top, record: rec }];
  });
}

export function trackedExercises(d) {
  const logged = new Set(d.sessions.flatMap((s) => s.items.map((i) => i.exId)));
  const prog = allExercises(d);
  const seen = new Set();
  const out = [];
  for (const e of [...prog, ...[...logged].map((id) => exercise(d, id)).filter(Boolean)]) if (!seen.has(e.id)) { seen.add(e.id); out.push(e); }
  return out;
}

/**
 * Change of the best point in the last 4 weeks against the 4 weeks before, in %. Comparing best with
 * best smooths out one bad day; null until both windows hold a training.
 */
export function trend4w(series, now = today()) {
  const a = addDays(now, -28), b = addDays(now, -56);
  const cur = series.filter((p) => p.date > a), prev = series.filter((p) => p.date > b && p.date <= a);
  if (!cur.length || !prev.length) return null;
  const x = Math.max(...cur.map((p) => p.value)), y = Math.max(...prev.map((p) => p.value));
  return y > 0 ? ((x - y) / y) * 100 : null;
}

/**
 * A rep record: more reps than ever before at this weight or heavier. These come far more often than
 * 1RM records once the beginner gains slow down, so progress stays visible.
 */
export function repRecord(d, e, set, before) {
  if (e.bodyweight || !(set.kg > 0) || !set.reps) return false;
  let best = 0, seen = false;
  for (const s of d.sessions) {
    if (before && s.date >= before) continue;
    for (const i of s.items) if (i.exId === e.id) for (const st of i.sets) if (!st.drop && st.kg >= set.kg) { seen = true; best = Math.max(best, st.reps); }
  }
  return seen && set.reps > best;
}

export function recordCount(d) {
  let n = 0;
  for (const e of trackedExercises(d)) n += exerciseSeries(d, e).filter((p) => p.record).length;
  return n;
}

// ---------- schema edits (pure) ----------
export const updateDay = (p, dayId, f) => ({ ...p, days: p.days.map((x) => (x.id === dayId ? f(x) : x)) });
export const updateExercise = (p, dayId, exId, f) => updateDay(p, dayId, (x) => ({ ...x, exercises: x.exercises.map((e) => (e.id === exId ? f(e) : e)) }));
const move = (list, i, by) => { const j = i + by; if (i < 0 || j < 0 || j >= list.length) return list; const c = [...list]; c.splice(j, 0, c.splice(i, 1)[0]); return c; };
export const moveExercise = (p, dayId, exId, by) => updateDay(p, dayId, (x) => ({ ...x, exercises: move(x.exercises, x.exercises.findIndex((e) => e.id === exId), by) }));
export const removeExercise = (p, dayId, exId) => updateDay(p, dayId, (x) => ({ ...x, exercises: x.exercises.filter((e) => e.id !== exId) }));
export const addExercise = (p, dayId, e) => updateDay(p, dayId, (x) => (x.exercises.some((y) => y.id === e.id) ? x : { ...x, exercises: [...x.exercises, e] }));
export const replaceExercise = (p, dayId, exId, other) => updateDay(p, dayId, (x) =>
  x.exercises.some((y) => y.id === other.id) ? x : { ...x, exercises: x.exercises.map((e) => (e.id === exId ? { ...other, sets: e.sets, rir: e.rir, dropSets: e.dropSets, supersetWithNext: e.supersetWithNext } : e)) });
export const addDay = (p, id) => ({ ...p, days: [...p.days, { id, name: `Dag ${p.days.length + 1}`, exercises: [] }] });
export function duplicateDay(p, dayId, newId) {
  const i = p.days.findIndex((x) => x.id === dayId);
  if (i < 0) return p;
  const days = [...p.days];
  days.splice(i + 1, 0, { ...p.days[i], id: newId, name: p.days[i].name + " (kopie)" });
  return { ...p, days };
}
export const removeDay = (p, dayId) => (p.days.length <= 1 ? p : { ...p, days: p.days.filter((x) => x.id !== dayId) });
export const moveDay = (p, dayId, by) => ({ ...p, days: move(p.days, p.days.findIndex((x) => x.id === dayId), by) });

/** From 3 to 4 days: the extra day goes last, so the week alternates lower, upper, lower, upper. */
export function expandToFour(p) {
  if (p.days.some((x) => x.id === FOURTH_DAY_ID)) return p;
  return { ...p, days: [...p.days, fourthDay()], weeklyTarget: Math.max(4, p.weeklyTarget ?? 0) };
}
export function backToThree(p) {
  return { ...p, days: p.days.filter((x) => x.id !== FOURTH_DAY_ID), weeklyTarget: 3 };
}
export const hasFourthDay = (p) => p.days.some((x) => x.id === FOURTH_DAY_ID);
/** The 3-to-4 day step only fits the glutes & legs starter (days w1–w3). */
export const canGrowToFour = (p) => hasFourthDay(p) || ["w1", "w2", "w3"].every((id) => p.days.some((x) => x.id === id));
/** Glutes are a focus when they get at least 12 weekly sets: then the coach talks about them. */
export const isGluteFocus = (p) => (muscleSets(p).bilspieren || 0) >= 12;

// ---------- personal coach notes from her own data ----------
/**
 * Up to a few concrete next steps, most useful first: a stalled lift, sets that are too easy,
 * too little or too much glute volume, readiness for a fourth day.
 */
export function coachNudges(d) {
  const out = [];
  const glute = muscleSets(d.program, currentWeek(d)).bilspieren || 0;
  const gluteFocus = isGluteFocus(d.program);

  const sleep = avgSleep(d, 7);
  const sleepNote = sleep != null && sleep < 420 ? ` Je sliep de afgelopen week gemiddeld ${hm(sleep)} per nacht. Aanbevolen is 7 uur of meer [47], en slecht slapen kost meetbaar prestatie [48].` : " Check eerst slaap en eten.";
  const wt = weightTrend(d);
  const eatNote = wt != null && wt < -0.1 ? ` Je gewicht daalt (${fmt(Math.round(wt * 100) / 100)}% per week); voor groei helpt een klein overschot [36].` : "";
  const stalled = [];
  for (const e of allExercises(d)) {
    const series = d.sessions
      .filter((s) => s.items.some((i) => i.exId === e.id && i.sets.some((x) => !x.drop)))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((s) => Math.max(...s.items.find((i) => i.exId === e.id).sets.filter((x) => !x.drop).map((x) => setScore(e, x))));
    if (series.length >= 4) {
      const last3 = series.slice(-3);
      const before = Math.max(...series.slice(0, -3));
      if (Math.max(...last3) <= before) stalled.push(e.name);
      if (Math.max(...last3) <= before) out.push({
        tag: "Stilstand", ex: e.id,
        text: `${e.name} is al 3 trainingen niet vooruitgegaan.${sleepNote}${eatNote} Houd je per set nog 2+ reps over, train dan 1 rep dichter op falen [6, 7]. Helpt dat na 2 weken niet, wissel dan naar een variant voor dezelfde spier (shuffle-knop of Schema).`,
      });
    }
    const last = lastFor(d, e.id);
    if (last && e.rir != null && last.sets.length >= 2 && last.sets.every((x) => x.rir != null && x.rir >= e.rir + 2) && !out.some((o) => o.ex === e.id)) out.push({
      tag: "Te makkelijk", ex: e.id,
      text: `Bij ${e.name} had je vorige keer in elke set ${e.rir + 2}+ reps over, terwijl je doel ${e.rir} is. Pak de volgende keer zwaarder: de app zet het nieuwe gewicht al klaar.`,
    });
  }

  // Several lifts stuck at once points at fatigue rather than one exercise: offer a recovery week.
  // Not as a fixed week (a planned deload gave no extra growth, Coleman et al. 2024 [49]) but when the data ask for it.
  const recent = d.deload && d.deload > addDays(today(), -42);
  if (stalled.length >= 3 && !recent && !deloadNow(d)) {
    out.unshift({
      tag: "Herstelweek", action: "deload",
      text: `${stalled.length} oefeningen staan tegelijk stil (${stalled.slice(0, 3).join(", ")}${stalled.length > 3 ? " …" : ""}). Dat wijst eerder op vermoeidheid dan op je schema.${sleep != null && sleep < 420 ? ` Je slaap (${hm(sleep)} gemiddeld) speelt waarschijnlijk mee.` : ""} Een week met de helft van je sets op hetzelfde gewicht geeft je lichaam tijd om bij te komen [49].`,
    });
    return out.filter((o) => o.tag !== "Stilstand").slice(0, 4);
  }

  if (gluteFocus && glute < 10) out.push({ tag: "Billen", text: `Je schema geeft je bilspieren nu ${fmt(glute)} sets per week. Voor jouw doel is 12–20 een goede werkrange [4, 5]: voeg een hip thrust, abductie of kickback toe in Schema.` });
  else if (gluteFocus && glute > 26) out.push({ tag: "Billen", text: `Je bilspieren krijgen ${fmt(glute)} sets per week. Dat kan werken, maar de meeropbrengst per extra set wordt kleiner [4, 5]. Herstel je niet goed of stokt je progressie, haal er dan eerst sets af.` });

  const cw = consistentWeeks(d, 3);
  if (canGrowToFour(d.program) && !hasFourthDay(d.program) && cw >= READY_WEEKS) out.push({ tag: "Klaar voor meer", text: `Je haalt al ${cw} weken op rij al je trainingen. Je bent klaar om naar 4 dagen te gaan: zie hieronder.` });
  return out.slice(0, 4);
}

// ---------- week planner ----------
const DAY_NAMES = ["ma", "di", "wo", "do", "vr", "za", "zo"];
export const dayShort = (date) => DAY_NAMES[(parseDate(date).getDay() + 6) % 7];

/** A day counts as a glute/leg day when it holds at least 6 weekly sets for glutes, quads or hamstrings. */
export function isLowerDay(day) {
  const m = muscleSets({ days: [day] });
  return (m.bilspieren || 0) + (m.quadriceps || 0) + (m.hamstrings || 0) >= 6;
}

/**
 * Puts the workouts on the dates she has. Glute and leg days get at least 48 hours between
 * them where the dates allow it; two trainings on consecutive days cost a little; spreading
 * the week evenly wins ties. Brute force: at most 7 dates and 4 workouts.
 */
function bestSchedule(dates, days, lastLowerDate) {
  let best = null;
  const choose = (start, k, acc, out) => { if (acc.length === k) { out.push([...acc]); return; } for (let i = start; i < dates.length; i++) { acc.push(dates[i]); choose(i + 1, k, acc, out); acc.pop(); } };
  const perms = (arr) => (arr.length <= 1 ? [arr] : arr.flatMap((x, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p])));
  const subsets = [];
  choose(0, days.length, [], subsets);
  // Keep the program order (A, upper, B …) unless a different order clearly recovers better.
  const orders = perms(days.map((_, i) => i));
  for (const ds of subsets) for (const order of orders) {
    let score = 0;
    const seq = order.map((i, j) => ({ date: ds[j], day: days[i], lower: isLowerDay(days[i]) }));
    const lowers = seq.filter((x) => x.lower).map((x) => x.date);
    if (lastLowerDate && lowers.length) lowers.unshift(lastLowerDate);
    for (let i = 1; i < lowers.length; i++) { const gap = daysBetween(lowers[i - 1], lowers[i]); if (gap < 2) score -= 10 * (2 - gap); }
    for (let i = 1; i < seq.length; i++) {
      const gap = daysBetween(seq[i - 1].date, seq[i].date);
      if (gap === 1) score -= 1;
      score += Math.min(gap, 3) * 0.1;
    }
    order.forEach((i, j) => { if (i !== j) score -= 0.05; });
    if (!best || score > best.score) best = { score, slots: seq.map((x) => ({ date: x.date, dayId: x.day.id })) };
  }
  return best?.slots || [];
}

/**
 * Fewer dates than workouts: merge workouts into full-body sessions. Leg days are spread over the
 * sessions first, the upper body is added to the session with the least work. From each merged
 * day the first exercises are kept, which are the heavy main lifts.
 */
function mergeDays(days, n, monday) {
  const buckets = Array.from({ length: n }, () => []);
  const lower = days.filter(isLowerDay), upper = days.filter((x) => !isLowerDay(x));
  lower.forEach((x, i) => buckets[i % n].push(x));
  for (const x of upper) buckets.sort((a, b) => a.length - b.length)[0].push(x);
  return buckets.filter((b) => b.length).map((b, i) => {
    if (b.length === 1) return b[0];
    const per = b.length === 2 ? 3 : 2;
    const exercises = [];
    for (const day of b) {
      const take = day.exercises.slice(0, per);
      take.forEach((e, j) => exercises.push({ ...e, supersetWithNext: e.supersetWithNext && j < take.length - 1 }));
    }
    const seen = new Set();
    return {
      id: `wp${monday.replace(/-/g, "")}${i + 1}`,
      name: "Combi: " + b.map((x) => x.name.replace("Billen & benen", "Billen")).join(" + "),
      exercises: exercises.filter((e) => !seen.has(e.id) && seen.add(e.id)),
      combined: b.map((x) => x.id),
    };
  });
}

/**
 * The week planner behind "Plan je week" in Coach. `dates` are the days she can train.
 * Returns a plan to show first and save only when she confirms.
 */
export function planWeek(d, monday, dates) {
  const sorted = [...new Set(dates)].sort();
  const doneThisWeek = d.sessions.filter((s) => s.date >= monday && s.date < addDays(monday, 7));
  // A combined workout covers the program days it was made from.
  const doneIds = new Set(doneThisWeek.flatMap((s) => findDay(d, s.dayId)?.combined || [s.dayId]));
  // The rest of the rotation, starting with the workout that is due.
  const order = [];
  const startId = nextProgramDay({ ...d, sessions: d.sessions.filter((s) => s.date < monday) });
  const i0 = Math.max(0, d.program.days.findIndex((x) => x.id === startId));
  for (let k = 0; k < d.program.days.length; k++) order.push(d.program.days[(i0 + k) % d.program.days.length]);
  const todo = order.filter((x) => !doneIds.has(x.id) && x.exercises.length).slice(0, Math.max(0, weeklyTarget(d) - doneThisWeek.length));
  const lastLower = d.sessions.filter((s) => s.date < (sorted[0] || monday)).sort((a, b) => b.date.localeCompare(a.date))
    .find((s) => { const day = findDay(d, s.dayId); return day && isLowerDay(day); })?.date;

  if (!sorted.length || !todo.length) return { monday, slots: [], extraDays: [], notes: [todo.length ? "Kies minstens één dag." : "Je hebt je trainingen van deze week al gedaan. Lekker bezig!"] };
  const notes = [];
  let days = todo, extraDays = [];
  if (sorted.length < todo.length) {
    days = mergeDays(todo, sorted.length, monday);
    extraDays = days.filter((x) => x.combined);
    notes.push(`Je hebt ${sorted.length} ${sorted.length === 1 ? "dag" : "dagen"} voor ${todo.length} trainingen. Ik combineer ze tot ${sorted.length === 1 ? "één full-body training" : `${sorted.length} full-body trainingen`} met de zware basisoefeningen van elke dag, zodat al je spiergroepen aan bod komen.`);
    notes.push("Je doet deze week minder sets dan normaal. Dat is geen probleem: in onderzoek bleef spiermassa behouden met ongeveer een derde van het normale volume, zolang de zwaarte bleef [31]. Train deze sessies dus gewoon zwaar, met 1–2 reps over.");
  }
  const slots = bestSchedule(sorted, days, lastLower);
  const lowers = slots.filter((x) => isLowerDay(days.find((y) => y.id === x.dayId)));
  let tight = false;
  for (let i = 1; i < lowers.length; i++) if (daysBetween(lowers[i - 1].date, lowers[i].date) < 2) tight = true;
  if (lowers.length > 1 && !tight) notes.unshift("Tussen je billen- en beendagen zit minstens 48 uur, zodat je spieren kunnen herstellen. Een bovenlichaamdag mag er gerust tussen of direct naast.");
  if (tight) notes.unshift("Twee beendagen liggen dichter dan 48 uur bij elkaar; met deze dagen kan het niet anders. Houd op de tweede dag 2–3 reps over en sla zo nodig de laatste set over.");
  return { monday, slots, extraDays, notes };
}

// ---------- savings pot and week-end reminders ----------
// The user sets real money aside per block of 4 cycle weeks (3 blocks per cycle). Every week on
// schedule keeps one coin (amount / 4) as free spending money; a missed week locks that coin into
// savings. A loss weighs about twice as much as an equal gain (Kahneman & Tversky 1979 [55]), and
// money in a "fun" account feels different from money in savings (mental accounting, Thaler 1999 [58]).
// The pot and its coins are a mirror only: the user moves the money himself.
export const POT_WEEKS = 4;
export const potCoin = (amount) => Math.round((amount || 0) / POT_WEEKS);
/** The block (1-3) a cycle week belongs to. */
export const potBlockOf = (week) => Math.min(Math.ceil(Math.min(week, CYCLE_WEEKS) / POT_WEEKS), CYCLE_WEEKS / POT_WEEKS);

/**
 * Week by week state of one block: safe (goal reached), risk (this week, still open), lost (missed),
 * todo (still to come). A week on schedule right after a missed one wins half a coin back, because a
 * reward for returning after a miss was among the best working nudges for gym visits (Milkman et al. 2021 [57]).
 * Weeks before the pot was switched on count as safe.
 */
export function potFor(d, block, amount, since) {
  const coin = potCoin(amount), stats = weekStats(d), cur = currentWeek(d);
  const weeks = [];
  let prevLost = false;
  for (let w = (block - 1) * POT_WEEKS + 1; w <= block * POT_WEEKS; w++) {
    const monday = addDays(d.program.startDate, (w - 1) * 7);
    const s = stats[w - 1];
    let state;
    if (since && addDays(monday, 7) <= since) state = "safe";
    else if (w > cur) state = "todo";
    else if (s.sessions >= s.target) state = "safe";
    else if (w === cur) state = "risk";
    else state = "lost";
    const comeback = state === "safe" && prevLost;
    weeks.push({ week: w, monday, state, comeback, sessions: s.sessions, target: s.target });
    prevLost = state === "lost";
  }
  const lost = weeks.filter((x) => x.state === "lost").length * coin;
  const back = Math.min(lost, weeks.filter((x) => x.comeback).length * Math.round(coin / 2));
  const safe = weeks.filter((x) => x.state === "safe").length * coin + back;
  return { block, coin, amount: coin * POT_WEEKS, weeks, lost: lost - back, back, safe, done: cur > block * POT_WEEKS };
}

/** The first few exercises (heavy compounds come first in a schema), keeping a superset chain whole. */
export const SHORT_COUNT = 3;
export function shortList(exercises) {
  let n = Math.min(SHORT_COUNT, exercises.length);
  while (n < exercises.length && exercises[n - 1].supersetWithNext) n++;
  return exercises.slice(0, n);
}

/** Trainings done in the calendar week of `date`. */
export const doneInWeek = (d, date = today()) => {
  const mon = mondayOf(date);
  return d.sessions.filter((s) => s.date >= mon && s.date < addDays(mon, 7)).length;
};
