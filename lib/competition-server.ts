import { randomUUID } from "node:crypto";
import { boardLayout, competitionKey, cycleEditable, cyclePoints, defaultCompetition, divisions, navigation, parseCompetition, standaloneTotals, type Competition } from "./competition";

export async function readCompetition(tx: any): Promise<Competition> {
  return parseCompetition((await tx.setting.findUnique({ where: { key: competitionKey }, select: { value: true } }))?.value);
}
export async function writeCompetition(tx: any, state: Competition) {
  parseCompetition(JSON.stringify(state));
  const value = JSON.stringify(state);
  await tx.setting.upsert({ where: { key: competitionKey }, create: { key: competitionKey, value }, update: { value } });
}
export async function competitionLock(tx: any) {
  // Every points/history edit, import and cycle rollover takes the same lock.
  // A concurrent award cannot slip between the snapshot and the new cycle.
  if (typeof tx.$executeRaw === "function") await tx.$executeRaw`SELECT pg_advisory_xact_lock(61204, 1)`;
}
export async function attachBoard(tx: any, board: { id: string; name: string }, source?: string, placement?: { cycleId?: string | null; groupId?: string | null }) {
  const state = await readCompetition(tx);
  const target = placement?.cycleId === undefined ? state.currentCycleId : placement.cycleId || null;
  if (target !== null && !state.cycles.some(cycle=>cycle.id===target)) throw new Error("Cycle not found.");
  if (!cycleEditable(state, target)) throw new Error("Choose an open cycle or None for the new board.");
  state.boards[board.id] = { cycleId: target, groupId: null, label: board.name, order: Object.keys(state.boards).length };
  if (placement?.groupId) {
    if(!state.groups.some(group=>group.id===placement.groupId&&group.cycleId===target))throw new Error("Choose a season from the selected cycle.");
    state.boards[board.id].groupId=placement.groupId;
  } else if (source && state.boards[source]?.cycleId === target) state.boards[board.id].groupId = state.boards[source].groupId;
  await writeCompetition(tx, state);
}
export async function moveBoard(tx: any, board: { id:string; name:string }, cycleId: string | null, groupId: string | null) {
  const state=await readCompetition(tx), previous=boardLayout(state,board);
  if(cycleId!==null&&!state.cycles.some(cycle=>cycle.id===cycleId))throw new Error("Cycle not found.");
  if(cycleId===null)groupId=null;
  if(groupId&&!state.groups.some(group=>group.id===groupId&&group.cycleId===cycleId))throw new Error("Choose a season from the selected cycle.");
  if(previous.cycleId!==cycleId) {
    const rows=await Promise.all([tx.pointTransaction.findMany({where:{categoryId:board.id},select:{id:true},take:1}),tx.match.findMany({where:{categoryId:board.id},select:{id:true},take:1}),tx.categoryRecord.findMany({where:{categoryId:board.id},select:{id:true},take:1})]);
    if(rows.some(records=>records.length)&&(!cycleEditable(state,previous.cycleId)||!cycleEditable(state,cycleId)))throw new Error("Boards with existing results can move between the open cycle and None. Archived cycle results must stay preserved.");
  }
  state.boards[board.id]={...previous,cycleId,groupId};
  await writeCompetition(tx,state);
}
export async function guardCompetitionMutation(tx: any, action: string, payload: any) {
  const state = await readCompetition(tx);
  const assertOpen = () => { if (!cycleEditable(state, state.currentCycleId)) throw new Error("The current cycle is locked. Unlock it or manually create a new cycle first."); };
  const assertBoard = (id: string) => { if (!cycleEditable(state, boardLayout(state, { id, name: "" }).cycleId)) throw new Error("This board belongs to a locked or archived cycle and is read-only."); };
  if (["points", "category.duplicate"].includes(action)) assertOpen();
  if(action==="category.create"&&payload.cycleId!==""&&payload.cycleId!==null)assertOpen();
  if (action === "player.create" && Number(payload.points)) assertOpen();
  if (action === "player.update") {
    const existing = await tx.player.findUniqueOrThrow({ where: { id: payload.id }, select: { points: true } });
    if (Number(payload.points) !== existing.points) assertOpen();
  }
  if (["category.points", "match.create", "match.bulk"].includes(action)) assertBoard(payload.categoryId);
  if (action === "category.delete") assertBoard(payload.id);
  if (action === "pokemon.set" && payload.boardId !== "hall") assertBoard(payload.boardId);
  if (["match.update", "match.delete"].includes(action)) {
    const match = await tx.match.findUniqueOrThrow({ where: { id: payload.id }, select: { categoryId: true } });
    assertBoard(match.categoryId);
    if (action === "match.update") assertBoard(payload.categoryId);
  }
  if (["points.update", "points.delete"].includes(action)) {
    const point = await tx.pointTransaction.findUniqueOrThrow({ where: { id: payload.id }, select: { categoryId: true, createdAt: true } });
    const standalone = point.categoryId && boardLayout(state,{id:point.categoryId,name:""}).cycleId===null;
    if(!standalone)assertOpen();
    if (point.categoryId) assertBoard(point.categoryId);
    const current = state.cycles.find(cycle => cycle.id === state.currentCycleId)!;
    if (!point.categoryId && current.startedAt && new Date(point.createdAt) < new Date(current.startedAt)) throw new Error("An archived point transaction is read-only.");
  }
}
const name = (value: unknown) => {
  const result = String(value || "").trim();
  if (!result || result.length > 100) throw new Error("Enter a name between 1 and 100 characters.");
  return result;
};
export async function changeCompetition(tx: any, action: string, payload: any) {
  const state = await readCompetition(tx);
  const snapshot = async (id: string) => {
    const cycle = state.cycles.find(cycle => cycle.id === id)!;
    if (cycle.balances === null) {
      const players = await tx.player.findMany({ select: { id: true, points: true } });
      const transactions=await tx.pointTransaction.findMany({select:{categoryId:true,playerId:true,amount:true}});
      const standalone=standaloneTotals(state,transactions);
      cycle.balances = Object.fromEntries(players.map((player: any) => [player.id, cyclePoints(state, cycle, player, standalone.get(player.id)||0)]));
    }
  };
  const activate=async(id:string)=>{
    const target=state.cycles.find(cycle=>cycle.id===id);
    if(!target)throw new Error("Choose an existing active cycle.");
    if(id===state.currentCycleId)return;
    // Freeze the outgoing cycle before releasing the selected cycle's saved balance.
    // The live residual then resumes at that cycle's previous total.
    await snapshot(state.currentCycleId);
    target.balances=null;target.locked=false;target.startedAt=new Date().toISOString();
    state.currentCycleId=id;
  };
  if (action === "initialize") {
    if ((await tx.setting.findUnique({ where: { key: competitionKey } }))?.value) return;
    const initial = defaultCompetition();
    const boards = await tx.category.findMany({ select: { id: true, name: true } });
    for (const [order, board] of boards.entries()) {
      const label = /^draft league$/i.test(board.name.trim()) ? "Draft League · Season 1" : board.name;
      if (label !== board.name) await tx.category.update({ where: { id: board.id }, data: { name: label } });
      initial.boards[board.id] = { cycleId: "cycle-1", groupId: null, label, order };
    }
    const groupId = randomUUID();
    initial.groups.push({ id: groupId, name: "Draft League · Season 2", cycleId: "cycle-1", order: 1 });
    for (const [order, division] of divisions.entries()) {
      const fullName = `Draft League · Season 2 · ${division}`;
      const board = await tx.category.upsert({ where: { name: fullName }, create: { name: fullName }, update: {} });
      initial.boards[board.id] = { cycleId: "cycle-1", groupId, label: division, order };
    }
    await writeCompetition(tx, initial); return;
  }
  if(action==="cycle.update") {
    const cycle=state.cycles.find(cycle=>cycle.id===payload.id);
    if(!cycle)throw new Error("Cycle not found.");
    cycle.name=name(payload.name);
    if(payload.active===true)await activate(cycle.id);
    else if(payload.active===false&&cycle.id===state.currentCycleId){
      if(!payload.replacementCycleId||payload.replacementCycleId===cycle.id)throw new Error("Choose another active cycle before deactivating this one.");
      await activate(payload.replacementCycleId);
    }
  } else if(action==="cycle.activate") {
    await activate(payload.id);
  } else if(action==="cycle.delete") {
    const cycle=state.cycles.find(cycle=>cycle.id===payload.id);
    if(!cycle)throw new Error("Cycle not found.");
    if(state.cycles.length===1)throw new Error("Create another cycle before deleting the last cycle.");
    if(cycle.id===state.currentCycleId){
      if(!payload.replacementCycleId||payload.replacementCycleId===cycle.id)throw new Error("Choose the replacement active cycle before deleting this cycle.");
      await activate(payload.replacementCycleId);
    }
    const boards=await tx.category.findMany({select:{id:true,name:true}});
    const members=boards.filter((board:any)=>boardLayout(state,board).cycleId===cycle.id);
    const ids=new Set(members.map((board:any)=>board.id));
    const points=await tx.pointTransaction.findMany({select:{categoryId:true,playerId:true,amount:true}});
    const boardPoints=new Map<string,number>();
    for(const row of points)if(ids.has(row.categoryId))boardPoints.set(row.playerId,(boardPoints.get(row.playerId)||0)+row.amount);
    // Detached board awards become standalone. Keep remaining historical awards
    // outside surviving cycles without editing lifetime totals or ledger rows.
    state.retiredBalances={...state.retiredBalances};
    for(const id of new Set([...Object.keys(cycle.balances||{}),...boardPoints.keys()]))state.retiredBalances[id]=(state.retiredBalances[id]||0)+(cycle.balances?.[id]||0)-(boardPoints.get(id)||0);
    for(const board of members){const layout=boardLayout(state,board);state.boards[board.id]={...layout,cycleId:null,groupId:null};}
    state.groups=state.groups.filter(group=>group.cycleId!==cycle.id);
    state.cycles=state.cycles.filter(item=>item.id!==cycle.id);
    state.tabOrder=state.tabOrder.filter(id=>id!==`cycle:${cycle.id}`);
  } else if (action === "cycle.rename") {
    const cycle = state.cycles.find(cycle => cycle.id === payload.id);
    if (!cycle) throw new Error("Cycle not found.");
    cycle.name = name(payload.name);
  } else if (action === "cycle.lock") {
    const cycle = state.cycles.find(cycle => cycle.id === payload.id);
    if (!cycle || typeof payload.locked !== "boolean") throw new Error("Invalid cycle lock.");
    if (payload.locked) { await snapshot(cycle.id); cycle.locked = true; }
    else { cycle.locked = false; if (cycle.id === state.currentCycleId) cycle.balances = null; }
  } else if (action === "cycle.create") {
    const cycleName = name(payload.name);
    if (state.cycles.some(cycle => cycle.name.toLowerCase() === cycleName.toLowerCase())) throw new Error("A cycle with that name already exists.");
    const previous = state.cycles.find(cycle => cycle.id === state.currentCycleId)!;
    await snapshot(previous.id);
    if (payload.lockPrevious !== false) previous.locked = true;
    const id = randomUUID();
    state.cycles.push({ id, name: cycleName, locked: false, startedAt: new Date().toISOString(), balances: null });
    state.currentCycleId = id;
  } else if (action === "tabs.order") {
    const ids = navigation(state).map(item => item.id);
    if (!Array.isArray(payload.ids) || payload.ids.length !== ids.length || new Set(payload.ids).size !== ids.length || payload.ids.some((id: string) => !ids.includes(id))) throw new Error("Tab order must contain each tab exactly once.");
    state.tabOrder = payload.ids;
  } else if (action === "group.create") {
    if (!cycleEditable(state, state.currentCycleId)) throw new Error("Open an unlocked cycle before creating a season.");
    const groupName = name(payload.name);
    const labels = String(payload.divisions || "").split(/[,\n]/).map(item => item.trim()).filter(Boolean);
    if (!labels.length || labels.length > 32 || new Set(labels.map(label => label.toLowerCase())).size !== labels.length) throw new Error("Enter 1–32 different division names.");
    const id = randomUUID();
    state.groups.push({ id, name: groupName, cycleId: state.currentCycleId, order: state.groups.length });
    for (const [order, label] of labels.entries()) {
      const board = await tx.category.create({ data: { name: `${state.cycles.find(cycle => cycle.id === state.currentCycleId)!.name} · ${groupName} · ${name(label)}` } });
      state.boards[board.id] = { cycleId: state.currentCycleId, groupId: id, label, order };
    }
  } else if (action === "group.rename") {
    const group = state.groups.find(group => group.id === payload.id);
    if (!group) throw new Error("Season not found."); group.name = name(payload.name);
  } else if (action === "boards.order") {
    if (!Array.isArray(payload.ids) || new Set(payload.ids).size !== payload.ids.length) throw new Error("Invalid board order.");
    for (const [order, id] of payload.ids.entries()) {
      if (!state.boards[id]) throw new Error("Board not found."); state.boards[id].order = order;
    }
  } else if (action === "sections.order") {
    if (!Array.isArray(payload.ids) || new Set(payload.ids).size !== payload.ids.length) throw new Error("Invalid section order.");
    for (const [order,id] of payload.ids.entries()) {
      if (id.startsWith("group:")) {
        const group=state.groups.find(group=>`group:${group.id}`===id);
        if(!group)throw new Error("Season not found."); group.order=order;
      } else {
        if(!state.boards[id]||state.boards[id].groupId)throw new Error("Board not found."); state.boards[id].order=order;
      }
    }
  } else throw new Error("Unknown competition action.");
  await writeCompetition(tx, state);
}
