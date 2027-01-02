import {
  aircraft,
  formatTime,
  loadout,
  medals,
  goals,
  canyonGoals,
  score,
  updateRecords,
} from "./scoring.js";

const books = {
  island: loadBook("vector.records.v1", 18),
  canyon: loadBook("vector.records.canyon.v1", 6),
};
function loadBook(key, limit) {
  let records = { best: 0, medal: 0, targets: 0, landings: 0, flights: 0 };
  let sessionOnly = false;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (
      saved &&
      Object.keys(records).every(
        (k) => Number.isSafeInteger(saved[k]) && saved[k] >= 0,
      ) &&
      saved.medal < medals.length &&
      saved.targets <= limit
    )
      records = saved;
  } catch {
    // Private browsing or a damaged save must not block takeoff.
  }

  // Older logbooks only have score and medal records.
  records.times = Object.fromEntries(
    aircraft.flatMap((plane) => {
      const time = records.times?.[plane];
      return Number.isSafeInteger(time) && time > 0 ? [[plane, time]] : [];
    }),
  );

  return { key, records, sessionOnly };
}

export function bestMedal(canyon) {
  return medals[books[canyon ? "canyon" : "island"].records.medal];
}

function signed(points) {
  return points < 0 ? String(points) : "+" + points;
}

function row(name, value, points) {
  return (
    '<div class="stat"><span>' +
    name +
    "</span><b>" +
    value +
    "</b>" +
    (points === undefined
      ? ""
      : `<em role="img" aria-label="${signed(points)} points"><span class="earned${points < 0 ? " deduction" : ""}" aria-hidden="true">${signed(points)}</span></em>`) +
    "</div>"
  );
}

export function logbook(canyon) {
  const tabs = ["Island", "Coastal Canyon"]
    .map(
      (name, i) =>
        `<button data-book="${i}" aria-pressed="${Boolean(i) === canyon}">${name} · ${bestMedal(Boolean(i))}</button>`,
    )
    .join("");
  const { records, sessionOnly } = canyon ? books.canyon : books.island;
  return (
    '<div class="book-tabs">' +
    tabs +
    "</div>" +
    '<div class="logbook"><div class="stats">' +
    row("Best score", records.best + " pts") +
    row("Highest medal", medals[records.medal]) +
    (canyon
      ? row("Most positions cleared", records.targets + " / 6")
      : row("Most targets", records.targets + " / 18")) +
    row("Safe jet landings", records.landings) +
    row("Completed flights", records.flights) +
    '</div><div class="stats"><div class="category">Fastest Ace flights</div>' +
    aircraft
      .map((plane) =>
        row(
          plane,
          records.times[plane]
            ? formatTime(records.times[plane])
            : "No time yet",
        ),
      )
      .join("") +
    "</div></div>" +
    '<p class="hint">' +
    (sessionOnly
      ? "Records available this session only."
      : "Records are saved in this browser.") +
    "</p>"
  );
}

// The same insignia takes on the metal and highlights of the earned tier.
function insignia(tier) {
  if (!tier) return "";
  return `<svg class="wings" aria-hidden="true" viewBox="0 0 220 104">
    <defs>
      <linearGradient id="alloy" x2="0.22" y2="1">
        <stop stop-color="white"/><stop offset=".25" stop-color="currentColor"/>
        <stop offset=".48" stop-color="currentColor" stop-opacity=".58"/>
        <stop offset=".56" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity=".5"/>
      </linearGradient>
      <path id="wing" d="M75 26H1l12 13h63zm0 17H17l13 12h49zm2 16H35l14 11h34zm7 15H55l20 9h20z"/>
    </defs>
    <g fill="url(#alloy)">
      <use href="#wing"/><use href="#wing" transform="translate(220 0) scale(-1 1)"/>
      <path d="M110 3l42 24v45l-42 29-42-29V27z" stroke="currentColor" stroke-width="2"/>
    </g>
    <path d="M110 11l35 20v37l-35 24-35-24V31z" fill="#122237"/>
    <path d="M110 16l30 17v33l-30 20-30-20V33z" stroke="currentColor" fill="currentColor" fill-opacity=".09"/>
    <path d="M110 23l7 18 20 1-15 13 5 19-17-11-17 11 5-19-15-13 20-1z" fill="url(#alloy)" stroke="currentColor"/>
    <path d="M110 23v27L83 42l20-1zm0 27l12 5 5 19z" fill="white" opacity=".45"/>
  </svg>`;
}

// Keep the total in sync with the visible contributions, including rounding.
// The final values stay available to assistive technology throughout.
export function revealScore(dialog) {
  const count = dialog.querySelector(".count");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || !dialog.querySelector(".earned")) return;
  // Give each contribution its own turn, with a shorter stop for zeroes.
  let end = 310;
  const rows = Array.from(dialog.querySelectorAll(".earned"), (el) => {
    const points = Number(el.textContent);
    const from = end;
    end += points ? 540 : 200;
    el.dataset.rolling = "+0";
    return { el, line: el.closest(".stat"), points, from, to: end };
  });
  const start = performance.now();
  function tick(now) {
    if (!dialog.open || !count.isConnected) return;
    const elapsed = motion.matches ? end : now - start;
    let sum = 0;
    for (const { el, line, points, from, to } of rows) {
      const active = elapsed >= from && elapsed < to;
      line.classList.toggle("counting", active);
      if (elapsed >= to) {
        el.removeAttribute("data-rolling");
        sum += points;
      } else if (active) {
        // Hold the final amount for the last quarter before moving on.
        const t = Math.min(1, (elapsed - from) / ((to - from) * 0.75));
        const current = Math.trunc(points * (1 - (1 - t) ** 2));
        el.dataset.rolling = signed(current);
        sum += current;
      }
    }
    if (elapsed >= end) {
      count.removeAttribute("data-rolling");
      return;
    }
    count.dataset.rolling = sum;
    requestAnimationFrame(tick);
  }
  tick(start);
}

function efficiencyPanel(r, flight, fuel) {
  if (r.missedEfficiency === null)
    return `
    <div class="stats">
      <div class="category">Efficiency</div>
      ${row("Rounds used", loadout.rounds - flight.rounds + " / " + loadout.rounds, r.roundsBonus)}
      ${row("Missiles used", loadout.missiles - flight.missiles + " / " + loadout.missiles, r.missileBonus)}
      ${row("Fuel used", Math.ceil(100 - fuel) + "%", r.fuelBonus)}
      ${r.aceTime ? row("Speed bonus", formatTime(r.aceTime), r.speedBonus) : ""}
    </div>
`;
  const goal = flight.positions ? "Clear one position" : "Destroy 3 targets";
  const requirement = r.landed
    ? goal + " before landing."
    : r.objective
      ? "Land the jet safely on the carrier."
      : goal + " and land the jet safely.";
  return `
    <div class="stats locked-bonus">
      <div class="lock-heading">
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">
          <rect x="2.5" y="7" width="11" height="8" rx="1.6"/>
          <path d="M5 7V4a3 3 0 0 1 6 0v3M8 10v2"/>
        </svg>
        Efficiency locked
        <b>${r.missedEfficiency} ${r.missedEfficiency === 1 ? "pt" : "pts"} missed</b>
      </div>
      <div>${requirement}</div>
      <div class="usage">Used · ${loadout.rounds - flight.rounds} rounds · ${loadout.missiles - flight.missiles} missiles · ${Math.ceil(100 - fuel)}% fuel</div>
    </div>`;
}

export function debrief(flight, fuel, outcome, plane, elapsed) {
  const book = flight.positions ? books.canyon : books.island;
  let { records, key } = book;
  const r = score(flight, fuel, outcome, elapsed);
  const fastest = r.aceTime && r.aceTime < (records.times[plane] ?? Infinity);
  const best = r.total > records.best;
  book.records = records = updateRecords(records, r, plane);
  try {
    localStorage.setItem(key, JSON.stringify(records));
  } catch {
    book.sessionOnly = true;
  }
  const medal = medals[r.medal];
  const summary = r.total + " PTS · " + medal;
  const goal =
    flight.gunKills === 18 && r.landed
      ? "Ace achieved. All 18 targets destroyed with guns!"
      : (flight.positions ? canyonGoals : goals)[r.medal];
  const objective = flight.positions
    ? row("Positions cleared", r.cleared + " / 6", r.fatal ? undefined : r.objective)
    : row("Targets destroyed", r.hits + " / 18", r.fatal ? undefined : r.objective);
  const html = `
    <div class="award tier${r.medal}">
      <div class="tally">
        <div class="points" aria-label="${r.total} points" role="img"><span class="count" aria-hidden="true">${r.total}</span> <small>PTS</small></div>
        <div class="record${best ? " new" : ""}">${best ? "New personal best" : "Best · " + records.best + " pts"}</div>
      </div>
      <div class="badge">${insignia(r.medal)}<div class="rank">${medal}</div></div>
    </div>
    <div class="stats">
      <div class="category">Combat &amp; recovery</div>
      ${row("Gun kills", flight.gunKills, r.fatal ? undefined : r.gun)}
      ${row("Missile kills", flight.missileKills, r.fatal ? undefined : r.missile)}
      ${objective}
      ${r.landed || r.reward ? row(r.label, "", r.reward) : ""}
      ${r.landed || r.fatal ? "" : row("Aircraft lost", "", -r.lossPenalty)}
    </div>
    ${r.fatal ? '<div class="hint">The pilot did not survive. No points awarded.</div>' : efficiencyPanel(r, flight, fuel)}
    <div class="next-goal">
      <div class="track" aria-hidden="true" style="--segments:${flight.positions ? 6 : 18}">
        <div style="width:${flight.positions ? (100 * r.cleared) / 6 : (100 * r.hits) / 18}%"></div>
      </div>
      <div class="hint${fastest ? " record new" : ""}">${fastest ? "All 18 · New " + plane + " best time!" : goal}</div>
    </div>
    ${book.sessionOnly ? '<div class="hint">Records available this session only.</div>' : ""}`;
  return { html, summary };
}
