import { useState, useMemo } from "react";

// ---------- fueling science ----------
// In-race carb rate: duration-based ramp (Jeukendrup 2014), capped by gut absorption.
// Minimum effective dose ~20-30 g/h for efforts >90 min. Bodyweight does NOT set carb rate.
// Caffeine: dosed per bodyweight (3-6 mg/kg effective), peaks ~45-60 min after intake.

function baseRamp(totalMin) {
  if (totalMin < 70) return 0;
  if (totalMin >= 150) return 90;
  if (totalMin <= 120) return 30 + ((totalMin - 70) / 50) * 30;
  return 60 + ((totalMin - 120) / 30) * 30;
}

function targetRate(totalMin, level, customRate) {
  const r = baseRamp(totalMin);
  if (r === 0) return 0;
  if (level === "min") return Math.round(Math.min(Math.max(r * 0.5, 20), 45));
  if (level === "high") return Math.min(Math.max(Number(customRate) || 90, 30), 130);
  return Math.round(r);
}

function buildPlan({ totalMin, gelCarbs, level, customRate, caf }) {
  const rate = targetRate(totalMin, level, customRate);

  // Short races (<70 min): glycogen won't deplete, but a start-line gel is standard
  // racing practice. Recommend one gel at the gun, framed as a performance aid.
  if (rate === 0 && totalMin > 0 && gelCarbs > 0) {
    const cafMgs = caf.enabled ? caf.mgs.map(Number).filter((m) => m > 0) : [];
    const startCaf = cafMgs.length > 0 ? cafMgs[0] : null;
    return {
      rate: 0,
      shortRace: true,
      gels: [0], // minute 0 = start line
      cafSlots: startCaf !== null ? { 0: startCaf } : {},
      totalCarbs: startCaf !== null ? Number(caf.carbs) || gelCarbs : gelCarbs,
      effectiveRate: 0,
      cafPreRace: false,
    };
  }

  if (rate === 0 || !gelCarbs || gelCarbs <= 0 || totalMin <= 0) {
    return { rate, shortRace: false, gels: [], totalCarbs: 0, effectiveRate: 0, cafSlots: {}, cafPreRace: false };
  }
  const need = rate * (totalMin / 60);
  // Min tier: never round below the floor. Other tiers: never undershoot target by >10%.
  let count;
  if (level === "min") {
    count = Math.max(1, Math.ceil(need / gelCarbs));
  } else {
    count = Math.max(1, Math.round(need / gelCarbs));
    if (count * gelCarbs < need * 0.9) count += 1;
  }
  const firstAt = 25;
  const lastAt = totalMin - 20; // last gel anchored where glycogen runs lowest
  const gels = [];
  if (count === 1) {
    gels.push(Math.round(Math.min(lastAt, Math.max(firstAt, totalMin * 0.5))));
  } else {
    const step = (lastAt - firstAt) / (count - 1);
    for (let i = 0; i < count; i++) gels.push(Math.round(firstAt + i * step));
  }

  // caffeine: 1-2 gels. Single: peak for the final stretch (~75 min out, never before 40%).
  // Double: first around 45% in, second ~75 min before the finish.
  const cafSlots = {}; // gelIndex -> mg
  let cafPreRace = false;
  const mgs = caf.enabled ? caf.mgs.map(Number).filter((m) => m > 0) : [];
  if (mgs.length > 0) {
    if (totalMin < 90) {
      cafPreRace = true;
    } else {
      const targets =
        mgs.length === 1
          ? [Math.max(totalMin - 75, totalMin * 0.4)]
          : [totalMin * 0.45, Math.max(totalMin - 75, totalMin * 0.7)];
      const used = new Set();
      targets.forEach((target, k) => {
        let best = -1;
        gels.forEach((t, i) => {
          if (used.has(i)) return;
          if (best === -1 || Math.abs(t - target) < Math.abs(gels[best] - target)) best = i;
        });
        if (best >= 0) {
          used.add(best);
          cafSlots[best] = mgs[k];
        }
      });
    }
  }

  const cafCount = Object.keys(cafSlots).length;
  const cafCarbsEach = Number(caf.carbs) || gelCarbs;
  const totalCarbs = (count - cafCount) * gelCarbs + cafCount * cafCarbsEach;
  const effectiveRate = Math.round(totalCarbs / (totalMin / 60));
  return { rate, shortRace: false, gels, totalCarbs, effectiveRate, cafSlots, cafPreRace };
}

const fmtClock = (min) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}:${String(m).padStart(2, "0")}`;
};

const inputStyle = { background: "#101316", color: "#F5F2EA", border: "1px solid #2A2F36" };

export default function FuelPlanner() {
  const [weight, setWeight] = useState(70);
  const [distance, setDistance] = useState(21.1);
  const [hh, setHh] = useState(2);
  const [mm, setMm] = useState(0);
  const [gelCarbs, setGelCarbs] = useState(30);
  const [customGel, setCustomGel] = useState("");
  const [level, setLevel] = useState("std");
  const [customRate, setCustomRate] = useState(90);
  const [cafOn, setCafOn] = useState(false);
  const [cafCount, setCafCount] = useState(1);
  const [cafMgs, setCafMgs] = useState([75, 50]);
  const [cafCarbs, setCafCarbs] = useState(25);

  const totalMin = (Number(hh) || 0) * 60 + (Number(mm) || 0);
  const gel = customGel !== "" ? Number(customGel) : gelCarbs;

  const plan = useMemo(
    () =>
      buildPlan({
        totalMin,
        gelCarbs: gel,
        level,
        customRate,
        caf: { enabled: cafOn, carbs: cafCarbs, mgs: cafMgs.slice(0, cafCount) },
      }),
    [totalMin, gel, level, customRate, cafOn, cafCarbs, cafMgs, cafCount]
  );

  const paceMin = distance > 0 ? totalMin / distance : 0;
  const paceStr =
    paceMin > 0
      ? `${Math.floor(paceMin)}:${String(Math.round((paceMin % 1) * 60)).padStart(2, "0")} /km`
      : "–";
  const loadLow = Math.round(weight * 8);
  const loadHigh = Math.round(weight * 10);
  const totalCafMg = cafOn
    ? cafMgs.slice(0, cafCount).reduce((s, m) => s + (Number(m) || 0), 0)
    : 0;
  const mgPerKg = weight > 0 ? (totalCafMg / weight).toFixed(1) : "–";
  const kmAt = (min) => ((min / totalMin) * distance).toFixed(1);

  const presets = [20, 25, 30, 40, 45];
  const levels = [
    { id: "min", label: "New to gels", hint: "minimum effective dose" },
    { id: "std", label: "Standard", hint: "race guideline" },
    { id: "high", label: "Gut-trained", hint: "set your own g/h" },
  ];

  return (
    <div className="min-h-screen w-full" style={{ background: "#101316", fontFamily: "'Inter', system-ui, sans-serif" }}>

      <div className="max-w-md mx-auto px-4 py-8">
        <div className="mb-6">
          <div className="display text-3xl font-bold tracking-wide uppercase" style={{ color: "#F5F2EA" }}>
            Fuel Plan
          </div>
          <div className="text-xs mt-1" style={{ color: "#8A8F96" }}>
            Carbs set by race duration · caffeine set by bodyweight
          </div>
        </div>

        {/* inputs */}
        <div className="rounded-xl p-4 mb-4" style={{ background: "#1A1E23", border: "1px solid #2A2F36" }}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bodyweight (kg)">
              <input type="number" value={weight} min={30} onChange={(e) => setWeight(e.target.value)}
                className="w-full rounded-md px-3 py-2 text-base" style={inputStyle} />
            </Field>
            <Field label="Distance (km)">
              <input type="number" value={distance} min={1} step={0.1} onChange={(e) => setDistance(e.target.value)}
                className="w-full rounded-md px-3 py-2 text-base" style={inputStyle} />
              <div className="flex gap-1.5 mt-1.5">
                {[["5K", 5], ["10K", 10], ["HM", 21.1], ["FM", 42.2]].map(([lbl, d]) => (
                  <button key={lbl} onClick={() => setDistance(d)}
                    className="px-2 py-0.5 rounded text-[11px] font-medium"
                    style={{
                      background: Number(distance) === d ? "#FF5A1F" : "transparent",
                      color: Number(distance) === d ? "#101316" : "#8A8F96",
                      border: "1px solid " + (Number(distance) === d ? "#FF5A1F" : "#2A2F36"),
                    }}>
                    {lbl}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Finish time — hours">
              <input type="number" value={hh} min={0} max={24} onChange={(e) => setHh(e.target.value)}
                className="w-full rounded-md px-3 py-2 text-base" style={inputStyle} />
            </Field>
            <Field label="Finish time — minutes">
              <input type="number" value={mm} min={0} max={59} onChange={(e) => setMm(e.target.value)}
                className="w-full rounded-md px-3 py-2 text-base" style={inputStyle} />
            </Field>
          </div>
          <div className="text-[10px] mt-1.5" style={{ color: "#5A6068" }}>
            Not sure of your time? Use your long-run pace × distance, and round up — slower is safer for fuel math.
          </div>

          <div className="mt-4">
            <div className="text-xs font-medium mb-2" style={{ color: "#8A8F96" }}>
              Carbs per gel (g) <span style={{ color: "#5A6068" }}>— on the label as "carbohydrate" per sachet</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button key={p} onClick={() => { setGelCarbs(p); setCustomGel(""); }}
                  className="display px-3 py-1.5 rounded-md text-lg font-semibold"
                  style={{
                    background: gel === p && customGel === "" ? "#FF5A1F" : "#101316",
                    color: gel === p && customGel === "" ? "#101316" : "#F5F2EA",
                    border: "1px solid " + (gel === p && customGel === "" ? "#FF5A1F" : "#2A2F36"),
                  }}>
                  {p}
                </button>
              ))}
              <input type="number" placeholder="custom" value={customGel} min={5}
                onChange={(e) => setCustomGel(e.target.value)}
                className="w-20 rounded-md px-2 py-1.5 text-sm" style={inputStyle} />
            </div>
          </div>

          {/* intake plan (optional) */}
          <div className="mt-4">
            <div className="text-xs font-medium mb-2" style={{ color: "#8A8F96" }}>
              Intake plan <span style={{ color: "#5A6068" }}>(optional — defaults to Standard)</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {levels.map((l) => (
                <button key={l.id} onClick={() => setLevel(l.id)}
                  className="rounded-md px-2 py-2 text-left"
                  style={{
                    background: level === l.id ? "#FF5A1F" : "#101316",
                    border: "1px solid " + (level === l.id ? "#FF5A1F" : "#2A2F36"),
                  }}>
                  <div className="display text-sm font-semibold leading-tight"
                    style={{ color: level === l.id ? "#101316" : "#F5F2EA" }}>
                    {l.label}
                  </div>
                  <div className="text-[10px] mt-0.5"
                    style={{ color: level === l.id ? "#3A2415" : "#8A8F96" }}>
                    {l.hint}
                  </div>
                </button>
              ))}
            </div>
            {level === "high" && (
              <div className="mt-3">
                <Field label="Your trained target (g/h)">
                  <input type="number" value={customRate} min={30} max={130} step={5}
                    onChange={(e) => setCustomRate(e.target.value)}
                    className="w-28 rounded-md px-3 py-2 text-base" style={inputStyle} />
                </Field>
                <div className="text-[10px] mt-1.5" style={{ color: "#5A6068" }}>
                  Use the rate you've actually practiced on long runs — most trained athletes land 90–110 g/h.
                </div>
              </div>
            )}
          </div>

          {/* caffeine gel (optional) */}
          <div className="mt-4 pt-4" style={{ borderTop: "1px solid #2A2F36" }}>
            <button onClick={() => setCafOn(!cafOn)} className="flex items-center gap-2 w-full text-left">
              <span className="w-9 h-5 rounded-full relative transition-colors"
                style={{ background: cafOn ? "#FF5A1F" : "#2A2F36" }}>
                <span className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
                  style={{ background: "#F5F2EA", left: cafOn ? "18px" : "2px" }} />
              </span>
              <span className="text-sm font-medium" style={{ color: "#F5F2EA" }}>
                Caffeine gel <span className="text-xs" style={{ color: "#8A8F96" }}>(optional, up to 2)</span>
              </span>
            </button>

            {cafOn && (
              <div className="mt-3">
                <div className="text-xs font-medium mb-2" style={{ color: "#8A8F96" }}>How many caffeine gels</div>
                <div className="flex gap-2 mb-3">
                  {[1, 2].map((n) => (
                    <button key={n} onClick={() => setCafCount(n)}
                      className="display px-4 py-1.5 rounded-md text-lg font-semibold"
                      style={{
                        background: cafCount === n ? "#F5F2EA" : "#101316",
                        color: cafCount === n ? "#101316" : "#F5F2EA",
                        border: "1px solid " + (cafCount === n ? "#F5F2EA" : "#2A2F36"),
                      }}>
                      {n}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {Array.from({ length: cafCount }).map((_, i) => (
                    <Field key={i} label={`Gel ${i + 1} caffeine (mg)`}>
                      <input type="number" value={cafMgs[i]} min={0} step={5}
                        onChange={(e) => {
                          const next = [...cafMgs];
                          next[i] = e.target.value;
                          setCafMgs(next);
                        }}
                        className="w-full rounded-md px-3 py-2 text-base" style={inputStyle} />
                    </Field>
                  ))}
                  <Field label="Carbs per caffeine gel (g)">
                    <input type="number" value={cafCarbs} min={0} onChange={(e) => setCafCarbs(e.target.value)}
                      className="w-full rounded-md px-3 py-2 text-base" style={inputStyle} />
                  </Field>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* result: race bib */}
        <div className="rounded-lg p-5 relative"
          style={{ background: "#F5F2EA", color: "#16181D", boxShadow: "0 8px 24px rgba(0,0,0,0.4)" }}>
          {["top-2 left-2", "top-2 right-2", "bottom-2 left-2", "bottom-2 right-2"].map((pos) => (
            <div key={pos} className={`absolute ${pos} w-2.5 h-2.5 rounded-full`}
              style={{ background: "#101316", opacity: 0.85 }} />
          ))}

          <div className="flex items-end justify-between border-b pb-3 mb-3" style={{ borderColor: "#16181D" }}>
            <div>
              <div className="display text-xs font-semibold uppercase tracking-widest" style={{ color: "#FF5A1F" }}>
                Gels needed
              </div>
              <div className="display font-bold leading-none" style={{ fontSize: "72px" }}>
                {plan.gels.length}
              </div>
            </div>
            <div className="text-right text-xs space-y-1" style={{ color: "#4A4E55" }}>
              {plan.shortRace ? (
                <div><span className="font-semibold" style={{ color: "#16181D" }}>Race aid</span> — short race</div>
              ) : (
                <>
                  <div><span className="font-semibold" style={{ color: "#16181D" }}>{plan.rate} g/h</span> target</div>
                  <div>{plan.effectiveRate} g/h with this plan</div>
                </>
              )}
              <div>{plan.totalCarbs} g total · {paceStr}</div>
              <div>Carb load day before: {loadLow}–{loadHigh} g</div>
              {cafOn && <div>{totalCafMg} mg caffeine total ≈ {mgPerKg} mg/kg</div>}
            </div>
          </div>

          {plan.gels.length === 0 ? (
            <div className="text-sm leading-relaxed" style={{ color: "#4A4E55" }}>
              Enter your gel's carb content above to see a plan.
            </div>
          ) : (
            <>
              {plan.shortRace && (
                <div className="text-xs leading-relaxed mb-3 pb-3" style={{ color: "#4A4E55", borderBottom: "1px solid #D9D4C7" }}>
                  One gel at the start line is the recommended play for a race this short. The day before and
                  this morning's breakfast do the real fueling — see below.
                </div>
              )}
              {plan.cafPreRace && (
                <div className="flex items-center gap-3 text-sm mb-1.5">
                  <span className="display font-bold px-1.5 h-6 rounded-full flex items-center justify-center text-[10px]"
                    style={{ background: "#16181D", color: "#F5F2EA" }}>CAF</span>
                  <span className="display text-lg font-semibold">−0:40</span>
                  <span style={{ color: "#4A4E55" }}>before start — peaks as you race</span>
                </div>
              )}
              <div className="space-y-1.5">
                {plan.gels.map((t, i) => {
                  const cafMgHere = plan.cafSlots[i];
                  const isCaf = cafMgHere !== undefined;
                  const atGun = plan.shortRace && t === 0;
                  return (
                    <div key={t} className="flex items-center gap-3 text-sm">
                      <span className="display font-bold w-6 h-6 rounded-full flex items-center justify-center text-[10px]"
                        style={{
                          background: isCaf ? "#16181D" : "#FF5A1F",
                          color: isCaf ? "#F5F2EA" : "#101316",
                        }}>
                        {isCaf ? "CAF" : i + 1}
                      </span>
                      <span className="display text-lg font-semibold w-12">{atGun ? "GUN" : fmtClock(t)}</span>
                      <span style={{ color: "#4A4E55" }}>
                        {atGun ? "at the start line" : `≈ km ${kmAt(t)}`}
                        {isCaf ? ` — ${cafMgHere} mg caffeine gel` : ""}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5">
                <div className="relative h-2 rounded-full" style={{ background: "#D9D4C7" }}>
                  {plan.gels.map((t, i) => (
                    <div key={t} className="absolute -top-1 w-1 h-4 rounded-sm"
                      style={{
                        left: `${(t / totalMin) * 100}%`,
                        background: plan.cafSlots[i] !== undefined ? "#16181D" : "#FF5A1F",
                      }} />
                  ))}
                </div>
                <div className="flex justify-between text-[10px] mt-1" style={{ color: "#8A8F96" }}>
                  <span>START</span>
                  <span>{Number(distance).toFixed(1)} KM — {fmtClock(totalMin)}</span>
                </div>
              </div>

              <div className="mt-4 text-xs leading-relaxed space-y-1.5" style={{ color: "#4A4E55" }}>
                <div style={{ fontWeight: 600, color: "#16181D" }}>
                  Rehearse this exact plan on 2–3 long runs before race day. Nothing new on race day — gut
                  surprises end races.
                </div>
                {level === "min" && (
                  <div>
                    Beginner plan runs at the minimum effective dose. Once this feels easy over a few long runs,
                    add 10–15 g/h and keep building toward the Standard target.
                  </div>
                )}
                {level === "min" && (
                  <div>
                    No gels yet? One gel ≈ 1 large banana ≈ 500 ml isotonic sports drink in carbs — any of them
                    works for practice runs.
                  </div>
                )}
                {plan.rate >= 75 && (
                  <div>
                    Above ~60 g/h, gels must use a glucose:fructose mix (≈2:1 or 1:0.8) — a single carb source
                    absorbs at ~60 g/h max. Train the gut at this rate before race day.
                  </div>
                )}
                {cafOn && level === "min" && (
                  <div>
                    New to gels and adding caffeine is two experiments at once. Test the caffeine gel on a hard
                    training run first, or skip it for your first race.
                  </div>
                )}
                {cafOn && !plan.cafPreRace && Number(mgPerKg) < 3 && (
                  <div>
                    {totalCafMg} mg total is below the 3 mg/kg effective floor for your weight — fine if you
                    also take pre-race coffee, which counts toward the same 3–6 mg/kg window.
                  </div>
                )}
                {cafOn && Number(mgPerKg) > 6 && (
                  <div style={{ color: "#B3461E", fontWeight: 600 }}>
                    {totalCafMg} mg total is above 6 mg/kg for your weight — past that point caffeine adds
                    jitters and GI risk, not performance. Reduce the dose.
                  </div>
                )}
                {cafOn && cafCount === 2 && totalMin < 150 && !plan.cafPreRace && (
                  <div>
                    Two caffeine gels in a race under 2:30 is usually overkill — one well-timed gel covers it.
                  </div>
                )}
                <div>
                  Take each gel a few hundred meters before a water station: sip it over 30–60 seconds, then
                  chase with water — not sports drink — to keep carb concentration easy on the gut.
                </div>
              </div>
            </>
          )}
        </div>

        {/* race morning card */}
        <div className="rounded-xl p-4 mt-4" style={{ background: "#1A1E23", border: "1px solid #2A2F36" }}>
          <div className="display text-sm font-semibold uppercase tracking-wider mb-2" style={{ color: "#FF5A1F" }}>
            Race morning
          </div>
          <div className="text-xs leading-relaxed space-y-1.5" style={{ color: "#B8BDC4" }}>
            <div>
              Breakfast 2–3 hours before the gun: {Math.round(weight * 1.5)}–{Math.round(weight * 3)} g of
              familiar, low-fibre carbs (1.5–3 g/kg). Toast, rice, banana, honey — whatever you've eaten before
              long runs.
            </div>
            <div>
              Sip water until ~30 min before the start. If the race starts hot, 300–500 ml with breakfast is
              plenty — don't overdrink.
            </div>
          </div>
        </div>

        <div className="text-[11px] mt-4 leading-relaxed" style={{ color: "#5A6068" }}>
          In-race carb rate is set by duration and gut tolerance, not bodyweight — absorption is a transporter
          limit that doesn't scale with mass. Bodyweight drives two things only: pre-race carb loading
          (~8–10 g/kg the day before) and caffeine dose (3–6 mg/kg effective range).
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <div className="text-xs font-medium mb-1.5" style={{ color: "#8A8F96" }}>{label}</div>
      {children}
    </label>
  );
}
