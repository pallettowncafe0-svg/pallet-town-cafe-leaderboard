import { createHash } from 'node:crypto';
import { bulkMatchLimit, matchDate } from './bulk-matches';
import { guardCompetitionMutation } from './competition-server';
export async function recordBulkMatches(tx:any,payload:any,recalculate:(id:string,tx:any)=>Promise<void>){
 if(typeof payload.batchId!=='string'||!/^[a-f0-9-]{36}$/i.test(payload.batchId))throw new Error('Review the batch again before saving.');
 if(typeof payload.categoryId!=='string'||!payload.categoryId)throw new Error('Choose a battle board.');
 if(!Array.isArray(payload.rows)||!payload.rows.length||payload.rows.length>bulkMatchLimit)throw new Error(`Enter 1–${bulkMatchLimit} battles.`);
 const fallback=new Date().toISOString().slice(0,10);
 const rows=payload.rows.map((row:any,index:number)=>{
  if(!row||typeof row.winnerId!=='string'||typeof row.loserId!=='string'||row.winnerId===row.loserId)throw new Error(`Row ${index+1}: choose two different players.`);
  return {winnerId:row.winnerId,loserId:row.loserId,playedAt:matchDate(String(row.playedAt||''),fallback)};
 });
 const hash=createHash('sha256').update(JSON.stringify({categoryId:payload.categoryId,rows})).digest('hex');
 const receiptKey=`bulk_matches:${payload.batchId}`;
 const receipt=await tx.setting.findUnique({where:{key:receiptKey},select:{value:true}});
 if(receipt){const saved=JSON.parse(receipt.value);if(saved.hash!==hash)throw new Error('This batch ID was already used for different matches. Review again.');return {count:saved.count,reused:true,message:`${saved.count} battles already recorded. No duplicates added.`};}
 await guardCompetitionMutation(tx,'match.bulk',payload);
 const category=await tx.category.findUnique({where:{id:payload.categoryId},select:{id:true}});if(!category)throw new Error('Battle board no longer exists.');
 const ids=[...new Set<string>(rows.flatMap((row:any)=>[row.winnerId,row.loserId]))];
 const players=await tx.player.findMany({where:{id:{in:ids},active:true},select:{id:true}});
 if(players.length!==ids.length)throw new Error('A player is missing or inactive. Review the batch again.');
 await tx.match.createMany({data:rows.map((row:any)=>({...row,categoryId:payload.categoryId,playedAt:new Date(`${row.playedAt}T00:00:00.000Z`)}))});
 await recalculate(payload.categoryId,tx);
 await tx.setting.create({data:{key:receiptKey,value:JSON.stringify({hash,count:rows.length})}});
 return {count:rows.length,reused:false,message:`Recorded ${rows.length} battles.`};
}
