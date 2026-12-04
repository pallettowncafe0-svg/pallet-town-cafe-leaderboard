import assert from "node:assert/strict";
import { moveBoard, readCompetition, changeCompetition, guardCompetitionMutation } from "../lib/competition-server";
import { competitionKey, defaultCompetition, hallPoints, cyclePoints, navigation, parseCompetition, standaloneTotals } from "../lib/competition";

const players=[{id:"p",points:100}];
const board={id:"a",name:"Mini Tournaments",image:"DO-NOT-CHANGE"};
const ledger=[{id:"t",categoryId:"a",playerId:"p",amount:30,createdAt:new Date("2026-01-01Z")}];
const matches=[{id:"m",categoryId:"a",winnerId:"p",loserId:"other"}];
const rosters=[{id:"r",categoryId:"a",playerId:"p",pokemon:'["Pikachu"]'}];
let value=JSON.stringify({...defaultCompetition(),groups:[{id:"g",name:"Draft League · Season 2",cycleId:"cycle-1",order:1}],boards:{a:{cycleId:"cycle-1",groupId:"g",label:"Mini Tournaments",order:0}}});
const list=(rows:any[],args:any={})=>rows.filter(row=>Object.entries(args.where||{}).every(([key,val])=>row[key]===val)).slice(0,args.take||rows.length);
const tx:any={
 setting:{findUnique:async()=>({value}),upsert:async(args:any)=>{value=args.update.value}},
 player:{findMany:async()=>players},
 pointTransaction:{findMany:async(args:any)=>list(ledger,args),findUniqueOrThrow:async()=>ledger[0]},
 match:{findMany:async(args:any)=>list(matches,args)},
 categoryRecord:{findMany:async(args:any)=>list(rosters,args)},
};
async function main(){
 const historyBefore=JSON.stringify({board,ledger,matches,rosters});
 await moveBoard(tx,board,null,"g");
 let state=await readCompetition(tx);
 assert.equal(state.boards.a.cycleId,null);assert.equal(state.boards.a.groupId,null);
 assert.ok(navigation(state).some(tab=>tab.id==="board:a"));
 let standalone=standaloneTotals(state,ledger).get("p")||0;
 assert.equal(standalone,30);
 assert.equal(cyclePoints(state,state.cycles[0],players[0],standalone),70);
 assert.equal(hallPoints(state,players[0],standalone),70);
 assert.equal(JSON.stringify({board,ledger,matches,rosters}),historyBefore,"Placement preserves data and images");
 await moveBoard(tx,board,"cycle-1","g");state=await readCompetition(tx);
 assert.equal(state.boards.a.groupId,"g");assert.ok(!navigation(state).some(tab=>tab.id==="board:a"));
 await assert.rejects(()=>moveBoard(tx,board,"missing",null),/not found/);
 await assert.rejects(()=>moveBoard(tx,board,"cycle-1","wrong-group"),/season/);
 await changeCompetition(tx,"cycle.lock",{id:"cycle-1",locked:true});
 await assert.rejects(()=>moveBoard(tx,board,null,null),/Archived cycle/);
 await changeCompetition(tx,"cycle.lock",{id:"cycle-1",locked:false});
 await moveBoard(tx,board,null,null);
 await changeCompetition(tx,"cycle.lock",{id:"cycle-1",locked:true});
 state=await readCompetition(tx);standalone=standaloneTotals(state,ledger).get("p")||0;
 assert.equal(state.cycles[0].balances?.p,70,"Cycle snapshot excludes standalone board points");
 assert.equal(hallPoints(state,players[0],standalone),70,"Main Hall matches the saved active cycle, excluding standalone points");
 await guardCompetitionMutation(tx,"category.points",{categoryId:"a",amount:5});
 await guardCompetitionMutation(tx,"points.update",{id:"t"});
 await assert.rejects(()=>guardCompetitionMutation(tx,"points",{amount:1}),/locked/);
 ledger[0].amount+=5;players[0].points+=5;
 state=await readCompetition(tx);standalone=standaloneTotals(state,ledger).get("p")||0;
 assert.equal(hallPoints(state,players[0],standalone),70);
 await changeCompetition(tx,"cycle.create",{name:"Cycle 2",lockPrevious:true});
 state=await readCompetition(tx);
 assert.equal(cyclePoints(state,state.cycles[1],players[0],standalone),0);
 players[0].points+=10;
 assert.equal(cyclePoints(state,state.cycles[1],players[0],standalone),10);
 assert.equal(hallPoints(state,players[0],standalone),10);
 await moveBoard(tx,board,state.currentCycleId,null);
 state=await readCompetition(tx);standalone=standaloneTotals(state,ledger).get("p")||0;
 assert.equal(standalone,0);
 assert.equal(cyclePoints(state,state.cycles[1],players[0],standalone),45);
 assert.equal(state.cycles[0].balances?.p,70);
 await guardCompetitionMutation(tx,"points.update",{id:"t"});
 parseCompetition(value);
 assert.equal(board.image,"DO-NOT-CHANGE");assert.equal(players[0].points,115);
 console.log("Board placement passed: cycle/None/season selection, standalone navigation and point isolation, locked snapshots, later awards, move-back and preservation of history/rosters/images.");
}
main();
