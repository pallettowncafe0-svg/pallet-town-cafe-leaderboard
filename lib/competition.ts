// Competition layout and cycle snapshots use the existing Setting table.
// Lifetime totals remain Player.points; no points/history rows are reset.
export const competitionKey = "competition_structure";
export type Cycle = { id: string; name: string; locked: boolean; startedAt: string | null; balances: Record<string, number> | null };
export type BoardLayout = { cycleId: string | null; groupId: string | null; label: string; order: number };
export type Competition = { version: 1; currentCycleId: string; cycles: Cycle[]; groups: { id: string; name: string; cycleId: string; order: number }[]; boards: Record<string, BoardLayout>; tabOrder: string[]; retiredBalances?: Record<string,number> };
export const divisions = ["Sinistcha", "Appletun", "Polteageist", "Alcremie"];
export function defaultCompetition(): Competition {
  return { version: 1, currentCycleId: "cycle-1", cycles: [{ id: "cycle-1", name: "Cycle 1", locked: false, startedAt: null, balances: null }], groups: [], boards: {}, tabOrder: [] };
}
export function parseCompetition(value?: string | null): Competition {
  if (!value) return defaultCompetition();
  const state = JSON.parse(value) as Competition;
  if (state.version !== 1 || !Array.isArray(state.cycles) || !state.cycles.length || !state.cycles.some(cycle => cycle.id === state.currentCycleId) || !state.boards || !Array.isArray(state.groups) || !Array.isArray(state.tabOrder)) throw new Error("Invalid competition settings. Restore the saved competition structure before editing points.");
  if(state.retiredBalances && (typeof state.retiredBalances!=="object"||Array.isArray(state.retiredBalances)||Object.values(state.retiredBalances).some(value=>!Number.isSafeInteger(value))))throw new Error("Invalid preserved cycle balances.");
  const ids = new Set<string>();
  for (const cycle of state.cycles) {
    if (!cycle.id || ids.has(cycle.id) || !cycle.name?.trim() || typeof cycle.locked !== "boolean" || (cycle.startedAt !== null && !Number.isFinite(Date.parse(cycle.startedAt)))) throw new Error("Invalid cycle settings.");
    ids.add(cycle.id);
    if (cycle.balances !== null && (typeof cycle.balances !== "object" || Object.values(cycle.balances).some(value => !Number.isSafeInteger(value)))) throw new Error("Invalid cycle balances.");
    if (cycle.id !== state.currentCycleId && cycle.balances === null) throw new Error("An archived cycle requires saved balances.");
    if (cycle.locked && cycle.balances === null) throw new Error("A locked cycle requires saved balances.");
  }
  for (const board of Object.values(state.boards)) if ((board.cycleId !== null && !ids.has(board.cycleId)) || (board.groupId && !state.groups.some(group => group.id === board.groupId && group.cycleId === board.cycleId))) throw new Error("Invalid board grouping.");
  return state;
}
export function boardLayout(state: Competition, board: { id: string; name: string }): BoardLayout {
  return state.boards[board.id] || { cycleId: state.cycles[0].id, groupId: null, label: /^(draft league)$/i.test(board.name.trim()) ? "Draft League · Season 1" : board.name, order: 1000 };
}
export function standaloneTotals(state: Competition, transactions: { categoryId: string | null; playerId: string; amount: number }[]) {
  const totals = new Map<string, number>();
  for (const row of transactions) if (row.categoryId && state.boards[row.categoryId]?.cycleId === null) totals.set(row.playerId, (totals.get(row.playerId) || 0) + row.amount);
  return totals;
}
export function cyclePoints(state: Competition, cycle: Cycle, player: { id: string; points: number }, standalone = 0): number {
  if (cycle.balances !== null) return cycle.balances[player.id] || 0;
  return player.points - standalone - (state.retiredBalances?.[player.id]||0) - state.cycles.reduce((sum, other) => sum + (other.balances?.[player.id] || 0), 0);
}
export function activeCyclePoints(state: Competition, player: {id:string;points:number}, standalone=0) {
  return cyclePoints(state,state.cycles.find(cycle=>cycle.id===state.currentCycleId)!,player,standalone);
}
export function hallPoints(state: Competition, player: { id: string; points: number }, standalone = 0): number {
  return activeCyclePoints(state, player, standalone);
}
export function standings<T extends { id: string; points: number; name: string }>(players: T[], score: (player: T) => number) {
  return players.map(player => ({ ...player, lifetimePoints: player.points, points: score(player) }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)).map((player, index) => ({ ...player, rank: index + 1 }));
}
export function cycleEditable(state: Competition, id: string | null) {
  if (id === null) return true;
  return id === state.currentCycleId && !state.cycles.find(cycle => cycle.id === id)?.locked;
}
export function navigation(state: Competition) {
  const entries = [
    { id: "hall", label: `Hall of Fame · ${state.cycles.find(cycle=>cycle.id===state.currentCycleId)!.name}` },
    ...state.cycles.map(cycle => ({ id: `cycle:${cycle.id}`, label: `${cycle.name}${cycle.locked ? " · Locked" : ""}` })),
    ...Object.entries(state.boards).filter(([,board])=>board.cycleId===null).sort(([,a],[,b])=>a.order-b.order).map(([id,board])=>({id:`board:${id}`,label:board.label})),
    { id: "players", label: "Players" }, { id: "games", label: "Mini Games" },
    { id: "history", label: "History" }, { id: "backup", label: "Backup" }, { id: "lifetime", label: "Lifetime Points" },
  ];
  const ordered = state.tabOrder.map(id => entries.find(entry => entry.id === id)).filter(Boolean) as typeof entries;
  const missing = entries.filter(entry => !state.tabOrder.includes(entry.id));
  if (!ordered.length) return entries;
  const end = ordered.findIndex(entry => entry.id === "lifetime");
  ordered.splice(end < 0 ? ordered.length : end, 0, ...missing);
  return ordered;
}
