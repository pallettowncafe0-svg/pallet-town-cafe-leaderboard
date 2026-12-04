import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { db } from '../lib/db';
import { blankMatch, parseMatchTable, tableDrafts, reviewMatches, matchDate, bulkMatchLimit } from '../lib/bulk-matches';
import { competitionKey, defaultCompetition } from '../lib/competition';
const players=[{id:'p1',name:'Vinz',ign:'vinz00640',active:true,points:40,image:'KEEP',hallPokemon:'["pikachu"]'},{id:'p2',name:'Other',ign:'other_ign',active:true,points:20,image:'KEEP',hallPokemon:null},{id:'p3',name:'Roster only',ign:'roster',active:true,points:10,image:'KEEP',hallPokemon:null}];
const structure={...defaultCompetition(),boards:{board:{cycleId:'cycle-1',groupId:null,label:'Board',order:0}}};
let state:any={players:structuredClone(players),matches:[],records:[{id:'r1',categoryId:'board',playerId:'p1',wins:0,losses:0,pokemon:'["pikachu|shiny"]'},{id:'r3',categoryId:'board',playerId:'p3',wins:0,losses:0,pokemon:'["charizard-megax"]'}],settings:{[competitionKey]:JSON.stringify(structure)}};
let fail=false,token:string|undefined;
process.env.AUTH_SECRET='bulk-test-secret-with-at-least-32-characters';
const require=createRequire(import.meta.url),Module=require('node:module'),original=Module._load;
Module._load=function(name:string,...args:any[]){if(name==='next/headers')return {cookies:async()=>({get:()=>token?{value:token}:undefined})};return original.call(this,name,...args);};
const {POST}=require('../app/api/admin/action/route');Module._load=original;
const tx:any={
 $executeRaw:async()=>0,
 setting:{findUnique:async({where}:any)=>state.settings[where.key]?{value:state.settings[where.key]}:null,create:async({data}:any)=>{state.settings[data.key]=data.value;}},
 category:{findUnique:async({where}:any)=>where.id==='board'?{id:'board'}:null},
 player:{findMany:async({where}:any={})=>state.players.filter((p:any)=>(!where?.active||p.active)&&(!where?.id||where.id.in.includes(p.id)))},
 match:{findMany:async({where}:any)=>state.matches.filter((m:any)=>m.categoryId===where.categoryId),createMany:async({data}:any)=>{state.matches.push({...data[0],id:'new-0'});if(fail)throw Error('Simulated insert failure');state.matches.push(...data.slice(1).map((m:any,i:number)=>({...m,id:`new-${i+1}`})));}},
 categoryRecord:{findMany:async()=>state.records,deleteMany:async()=>{state.records=[];},createMany:async({data}:any)=>{state.records=data;}},
};
(db as any).$transaction=async(callback:any)=>{const before=structuredClone(state);try{return await callback(tx);}catch(error){state=before;throw error;}};
const payload={categoryId:'board',batchId:'00000000-0000-0000-0000-000000000001',rows:[{winnerId:'p1',loserId:'p2',playedAt:'2026-12-05'},{winnerId:'p2',loserId:'p1',playedAt:'2026-12-04'}]};
const post=(p:any)=>POST(new NextRequest('http://localhost/api/admin/action',{method:'POST',body:JSON.stringify({action:'match.bulk',payload:p})}));
async function main(){
 const parsed=tableDrafts(parseMatchTable('\tWinner\tLoser\tDate\r\n1\tvinz00640\tOther\t\r\n2\tOther\tVinz\t04/12/2026'));
 assert.deepEqual(parsed,[{winner:'vinz00640',loser:'Other',date:''},{winner:'Other',loser:'Vinz',date:'04/12/2026'}]);
 assert.equal(reviewMatches(parsed,players,'2026-12-05')[0].playedAt,'2026-12-05');
 assert.equal(reviewMatches(parsed,players,'2026-12-05')[1].playedAt,'2026-12-04');
 assert.deepEqual(tableDrafts(parseMatchTable('| | Winner | Loser | Date |\n| - | --- | --- | --- |\n| 1 | Vinz | Other | |')),[{winner:'Vinz',loser:'Other',date:''}]);
 assert.equal(tableDrafts(parseMatchTable('Winner,Loser,Date\n"Name, comma",Other,2026-12-05'))[0].winner,'Name, comma');
 assert.throws(()=>parseMatchTable('"unclosed,quote'),/quote/);
 assert.throws(()=>matchDate('2026-02-30','2026-12-05'),/valid calendar/);
 assert.throws(()=>matchDate('',''),/default/);
 assert.equal(matchDate('29/02/2024',''), '2024-02-29');
 assert.equal(reviewMatches([blankMatch()],players,'2026-12-05').length,0);
 assert.ok(reviewMatches([{winner:'Vinz',loser:'Vinz',date:''}],players,'2026-12-05')[0].errors.length);
 assert.ok(reviewMatches([{winner:'missing',loser:'Other',date:''}],players,'2026-12-05')[0].errors.length);
 assert.ok(reviewMatches([{winner:'Vinz',loser:'Other',date:''}],[...players,{...players[1],name:'Vinz'}],'2026-12-05')[0].errors.length,'Ambiguous names rejected');
 assert.equal(reviewMatches([...parsed,parsed[0]],players,'2026-12-05')[2].duplicate,true);
 const before=structuredClone(state);assert.equal((await post(payload)).status,401);assert.deepEqual(state,before);
 token=await new SignJWT({role:'admin'}).setProtectedHeader({alg:'HS256'}).setExpirationTime('1h').sign(new TextEncoder().encode(process.env.AUTH_SECRET));
 let result=await post(payload);assert.equal(result.status,200);assert.equal((await result.json()).count,2);
 assert.equal(state.matches.length,2);assert.equal(state.records.find((r:any)=>r.playerId==='p1').wins,1);assert.equal(state.records.find((r:any)=>r.playerId==='p1').losses,1);
 assert.equal(state.records.find((r:any)=>r.playerId==='p1').pokemon,'["pikachu|shiny"]');assert.equal(state.records.find((r:any)=>r.playerId==='p3').pokemon,'["charizard-megax"]','Roster-only record survives recalculation');
 assert.deepEqual(state.players,players,'Lifetime totals and all player image/roster fields untouched');
 result=await post(payload);assert.equal(result.status,200);assert.equal((await result.json()).reused,true);assert.equal(state.matches.length,2,'Retry does not duplicate');
 assert.equal((await post({...payload,rows:payload.rows.slice(0,1)})).status,400);
 const saved=structuredClone(state);fail=true;
 assert.equal((await post({...payload,batchId:'00000000-0000-0000-0000-000000000002'})).status,400);assert.deepEqual(state,saved,'Failed batch rolls back all inserts and receipt');fail=false;
 assert.equal((await post({...payload,batchId:'00000000-0000-0000-0000-000000000003',rows:[{winnerId:'p1',loserId:'missing',playedAt:''}]})).status,400);assert.deepEqual(state,saved);
 assert.equal((await post({...payload,batchId:'00000000-0000-0000-0000-000000000004',rows:Array.from({length:bulkMatchLimit+1},()=>payload.rows[0])})).status,400);
 state.settings[competitionKey]=JSON.stringify({...structure,cycles:[{...structure.cycles[0],locked:true,balances:{p1:40,p2:20,p3:10}}]});
 assert.equal((await post({...payload,batchId:'00000000-0000-0000-0000-000000000005'})).status,400,'Locked board protected');
 assert.equal((await post(payload)).status,200,'Committed receipt is safe to retry even after cycle locks');
 state.settings[competitionKey]=JSON.stringify({...structure,cycles:[{...structure.cycles[0],locked:true,balances:{p1:40,p2:20,p3:10}}],boards:{board:{...structure.boards.board,cycleId:null}}});
 assert.equal((await post({...payload,batchId:'00000000-0000-0000-0000-000000000006'})).status,200,'Standalone boards remain editable during a locked cycle');
 console.log('Bulk matches passed: TSV/CSV/Markdown, optional dates, validation and ambiguity, preview defaults, authorization, atomic saves, deduplication on retry, cycle locks, roster/image/lifetime preservation.');
}
main().finally(()=>db.$disconnect());
