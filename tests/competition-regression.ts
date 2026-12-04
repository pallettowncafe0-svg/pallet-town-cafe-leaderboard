import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { boardLayout, competitionKey, cyclePoints, defaultCompetition, hallPoints, navigation, parseCompetition } from "../lib/competition";
import { changeCompetition, guardCompetitionMutation, readCompetition } from "../lib/competition-server";
import { planImport, type Snapshot } from "../lib/import-plan";

const players = [{ id: "p1", name: "Vinz", points: 100, active: true, image: "KEEP" }, { id: "p2", name: "Other", points: 25, active: true, image: "KEEP" }, { id: "inactive", name: "Inactive", points: 12, active: false, image: "KEEP" }];
const boards = [{ id: "draft", name: "Draft League", image: "KEEP" }, { id: "mini", name: "Mini Tournaments", image: "KEEP" }];
const settings = new Map<string, string>();
let counter = 0;
const tx: any = {
  setting: {
    findUnique: async ({ where }: any) => settings.has(where.key) ? { key: where.key, value: settings.get(where.key) } : null,
    upsert: async ({ where, create, update }: any) => { settings.set(where.key, settings.has(where.key) ? update.value : create.value); },
  },
  player: {
    findMany: async () => players,
    findUniqueOrThrow: async ({ where }: any) => players.find(player => player.id === where.id),
  },
  category: {
    findMany: async () => boards,
    update: async ({ where, data }: any) => { const board = boards.find(board => board.id === where.id)!; Object.assign(board, data); return board; },
    create: async ({ data }: any) => { const board = { id: `new-${++counter}`, image: "", ...data }; boards.push(board); return board; },
    upsert: async ({ where, create }: any) => boards.find(board => board.name === where.name) || tx.category.create({ data: create }),
  },
  match: { findUniqueOrThrow: async () => ({ id: "old-match", categoryId: "draft" }) },
  pointTransaction: { findMany: async()=>[], findUniqueOrThrow: async () => ({ id: "old-point", categoryId: "draft", createdAt: new Date("2026-01-01Z") }) },
};
async function main() {
  assert.equal(hallPoints(defaultCompetition(), players[0]), 100, "All existing points belong to Cycle 1, including non-board points");
  await changeCompetition(tx, "initialize", {});
  let state = await readCompetition(tx);
  assert.equal(boards[0].id, "draft"); assert.equal(boards[0].name, "Draft League · Season 1"); assert.equal(boards[0].image, "KEEP");
  assert.deepEqual(state.groups.map(group => group.name), ["Draft League · Season 2"]);
  assert.deepEqual(Object.values(state.boards).filter(board => board.groupId).map(board => board.label), ["Sinistcha", "Appletun", "Polteageist", "Alcremie"]);
  assert.ok(boards.every(board => boardLayout(state, board).cycleId === "cycle-1"));
  await changeCompetition(tx, "initialize", {}); assert.equal(boards.length, 6, "Setup is idempotent");
  assert.equal(navigation(state).at(-1)?.id, "lifetime");
  await changeCompetition(tx, "cycle.lock", { id: "cycle-1", locked: true });
  state = await readCompetition(tx);
  assert.equal(hallPoints(state, players[0]), 100, "The locked active Hall retains the cycle standings"); assert.equal(cyclePoints(state, state.cycles[0], players[0]), 100); assert.equal(players[0].points, 100);
  await assert.rejects(() => guardCompetitionMutation(tx, "points", { amount: 10 }), /locked/);
  await assert.rejects(() => guardCompetitionMutation(tx, "match.create", { categoryId: "draft" }), /read-only/);
  await assert.rejects(() => guardCompetitionMutation(tx, "player.update", { id: "p1", points: 101 }), /locked/);
  await guardCompetitionMutation(tx, "player.update", { id: "p1", points: 100, name: "Rename allowed" });
  await changeCompetition(tx, "cycle.lock", { id: "cycle-1", locked: false });
  assert.equal(hallPoints(await readCompetition(tx), players[0]), 100);
  await changeCompetition(tx, "cycle.create", { name: "Cycle 2", lockPrevious: true });
  state = await readCompetition(tx);
  const cycle2 = state.currentCycleId;
  assert.equal(cyclePoints(state, state.cycles.find(cycle => cycle.id === cycle2)!, players[0]), 0);
  assert.equal(hallPoints(state, players[0]), 0);
  assert.equal(state.cycles[0].balances?.inactive, 12, "Snapshot includes inactive players so later reactivation cannot reassign past points");
  players[0].points += 10; players[1].points -= 5;
  assert.equal(hallPoints(state, players[0]), 10); assert.equal(hallPoints(state, players[1]), -5);
  assert.equal(cyclePoints(state, state.cycles[0], players[0]), 100);
  await changeCompetition(tx, "cycle.lock", { id: "cycle-1", locked: false });
  assert.equal(hallPoints(await readCompetition(tx), players[0]), 10, "Unlocking an archive does not add it to the active Hall");
  await assert.rejects(() => guardCompetitionMutation(tx, "category.points", { categoryId: "draft", amount: 1 }), /read-only/);
  await assert.rejects(() => guardCompetitionMutation(tx, "match.delete", { id: "old-match" }), /read-only/);
  await assert.rejects(() => guardCompetitionMutation(tx, "points.update", { id: "old-point" }), /read-only/);
  await changeCompetition(tx, "cycle.lock", { id: "cycle-1", locked: true });
  await changeCompetition(tx, "cycle.rename", { id: "cycle-1", name: "Founders Cycle" });
  state = await readCompetition(tx); assert.equal(state.cycles[0].name, "Founders Cycle");
  await changeCompetition(tx, "tabs.order", { ids: navigation(state).map(tab => tab.id).reverse() });
  state = await readCompetition(tx); assert.equal(navigation(state)[0].id, "lifetime");
  await assert.rejects(() => changeCompetition(tx, "tabs.order", { ids: ["hall", "hall"] }), /exactly once/);
  await changeCompetition(tx, "group.create", { name: "Draft League · Season 3", divisions: "A\nB" });
  state = await readCompetition(tx); assert.equal(state.groups[1].cycleId, cycle2);
  await changeCompetition(tx, "cycle.create", { name: "Cycle 3", lockPrevious: true });
  state = await readCompetition(tx);
  assert.equal(hallPoints(state, players[0]), 0); assert.equal(players[0].points, 110);
  assert.equal(cyclePoints(state, state.cycles[1], players[0]), 10, "Rollover does not double-count archived points");
  players[0].points += 7;
  assert.equal(hallPoints(state, players[0]), 7);
  assert.equal(state.cycles.reduce((sum, cycle) => sum + cyclePoints(state, cycle, players[0]), 0), players[0].points);
  // An unchanged import stays quiet; protected cycle records cannot be edited.
  const before: Snapshot = {
    player: players.map(player => ({ id: player.id, name: player.name, ign: null, points: player.points, bestPerformance: null, hallPokemon: null, active: player.active })),
    category: boards.map(board => ({ id: board.id, name: board.name, description: null })), categoryRecord: [], match: [], pointTransaction: [],
    setting: [{ key: competitionKey, value: JSON.stringify(state) }],
  };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{ "Player ID": "p1", "Full Name": "Vinz", "Lifetime Points": players[0].points }]), "Lifetime Leaderboard");
  const unchanged = await planImport(before, workbook, "merge", "same", Date.now()); assert.equal(unchanged.preview.changes.length, 0);
  await changeCompetition(tx, "cycle.lock", { id: state.currentCycleId, locked: true });
  before.setting[0].value = JSON.stringify(await readCompetition(tx));
  workbook.Sheets["Lifetime Leaderboard"].C2.v++;
  await assert.rejects(() => planImport(before, workbook, "merge", "locked", Date.now()), /locked cycle/);
  const archived = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(archived, XLSX.utils.json_to_sheet([{ Category: boards[0].name, Winner: "Vinz", Loser: "Other", Date: new Date() }]), "Match History");
  await assert.rejects(() => planImport(before, archived, "merge", "old-board", Date.now()), /locked or archived/);
  assert.ok(players.every(player => player.image === "KEEP"));
  assert.throws(() => parseCompetition('{"version":999}'), /Invalid competition/);
  const legacyBefore:Snapshot={player:before.player,category:[{id:"draft",name:"Draft League · Season 1",description:null}],categoryRecord:[],match:[],pointTransaction:[],setting:[]};
  const legacy = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(legacy,XLSX.utils.json_to_sheet([{Category:"Draft League",Winner:"Vinz",Loser:"Other",Date:new Date()}]),"Match History");
  const legacyPlan=await planImport(legacyBefore,legacy,"merge","legacy-name",Date.now());
  assert.equal(legacyPlan.after.category.length,1);
  assert.equal(legacyPlan.after.match[0].categoryId,"draft","Legacy Draft League backups resolve to the original Season 1 board ID");
  console.log("Competition regressions passed: Season 1 preservation, four Season 2 divisions, all-point cycles, lock/unlock, lifetime invariants, manual rollover, inactive players, tab order and archived import/edit protection.");
}
main();
