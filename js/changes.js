// Arrivals and departures between two seasons, sorted into promoted and relegated teams.
// A season object is { year, teams, thirdLeague }; thirdLeague lists the teams of the 3. Liga in that season.

// Recognise a team across seasons (the name may vary slightly, the article does not).
export const teamKey = t => t.title + (/\bII\b/.test(t.name) && !/\bII\b/.test(t.title) ? ' II' : '');

const nameKey = t => t.name.toLowerCase();

// Returns a function that tells whether a team played in the given 3. Liga, or null if that list is unknown.
function memberOf(list) {
  if (!list) return () => null;
  const keys = new Set(list.map(teamKey));
  const names = new Set(list.map(nameKey));
  return t => keys.has(teamKey(t)) || names.has(nameKey(t));
}

// added: teams new in `now`; down = relegated from the 3. Liga, up = promoted from an Oberliga.
// gone: teams of `prev` missing in `now`; up = promoted to the 3. Liga, down = relegated or withdrawn.
// dir is null where the 3. Liga list needed for the decision is missing.
export function seasonChanges(prev, now) {
  const prevKeys = new Set(prev.teams.map(teamKey));
  const nowKeys = new Set(now.teams.map(teamKey));
  const wasThird = memberOf(prev.thirdLeague);
  const isThird = memberOf(now.thirdLeague);
  const dir = (inThird, ifThird, otherwise) => (inThird === null ? null : inThird ? ifThird : otherwise);
  return {
    prevYear: prev.year,
    added: now.teams.filter(t => !prevKeys.has(teamKey(t))).map(t => ({ team: t, dir: dir(wasThird(t), 'down', 'up') })),
    gone: prev.teams.filter(t => !nowKeys.has(teamKey(t))).map(t => ({ team: t, dir: dir(isThird(t), 'up', 'down') })),
  };
}
