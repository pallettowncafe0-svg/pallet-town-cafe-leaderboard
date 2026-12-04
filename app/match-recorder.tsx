"use client";
import { useState, type ClipboardEvent } from 'react';
import { blankMatch, bulkMatchLimit, localDate, parseMatchTable, playerLabel, reviewMatches, tableDrafts, type MatchDraft } from '@/lib/bulk-matches';
const columns=['winner','loser','date'] as const;
function clipboardTable(event:ClipboardEvent){
 const html=event.clipboardData.getData('text/html');
 if(html&&html.length<500000){const table=new DOMParser().parseFromString(html,'text/html').querySelector('table');if(table)return [...table.rows].map(row=>[...row.cells].map(cell=>cell.textContent?.trim()||''));}
 return parseMatchTable(event.clipboardData.getData('text/plain'));
}
export default function MatchRecorder({data,selectedCategory,api,close}:any){
 const [mode,setMode]=useState('single'),[board,setBoard]=useState(selectedCategory?.id||'');
 const [rows,setRows]=useState<MatchDraft[]>(()=>Array.from({length:5},blankMatch));
 const [paste,setPaste]=useState(''),[defaultDate,setDefaultDate]=useState(()=>localDate());
 const [review,setReview]=useState<ReturnType<typeof reviewMatches>|null>(null),[batchId,setBatchId]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const change=()=>{setReview(null);setBatchId('');setError('');};
 function fill(matrix:string[][]){try{const next=tableDrafts(matrix);setRows(next.length?next:Array.from({length:5},blankMatch));change();}catch(error){setError(error instanceof Error?error.message:'Could not read the table.');}}
 function gridPaste(event:ClipboardEvent,rowIndex:number,columnIndex:number){
  const text=event.clipboardData.getData('text/plain');if(!/[\t\n\r|]/.test(text)&&!event.clipboardData.getData('text/html').toLowerCase().includes('<table'))return;
  event.preventDefault();try{
   let matrix=clipboardTable(event);
   if(columnIndex===0){
    const first=matrix.find(row=>row.some(cell=>cell.trim()))?.map(cell=>cell.trim().toLowerCase())||[];
    if(first.includes('winner')&&first.includes('loser')){
     const withDate=first.some(name=>/^date(?:\s*\(optional\))?$/.test(name)||name==='playedat');
     matrix=tableDrafts(matrix).map(row=>withDate?[row.winner,row.loser,row.date]:[row.winner,row.loser]);
    }else if(matrix.every(row=>row.length===4&&(!row[0]||/^\d+$/.test(row[0]))))matrix=matrix.map(row=>row.slice(1));
   }
   if(rowIndex+matrix.length>bulkMatchLimit)throw new Error(`Use up to ${bulkMatchLimit} battles per batch.`);
   if(matrix.some(row=>columnIndex+row.length>3))throw new Error('Paste only Winner, Loser and optional Date columns.');
   const next=rows.map(row=>({...row}));while(next.length<rowIndex+matrix.length)next.push(blankMatch());
   matrix.forEach((cells,i)=>cells.forEach((value,j)=>next[rowIndex+i][columns[columnIndex+j]]=value));setRows(next);change();
  }catch(error){setError(error instanceof Error?error.message:'Could not paste the table.');}
 }
 async function saveSingle(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');try{await api('match.create',Object.fromEntries(new FormData(event.currentTarget)));}catch(error){setError(error instanceof Error?error.message:'Could not record battle.');}finally{setBusy(false);}}
 const boardName=data.categories.find((category:any)=>category.id===board)?.name;
 return <div className="modal"><form className="match-recorder" role="dialog" aria-modal="true" aria-labelledby="match-recorder-title" onSubmit={mode==='single'?saveSingle:event=>{event.preventDefault();setError('');if(!board){setError('Choose a battle board.');return;}const next=reviewMatches(rows,data.players,defaultDate);if(!next.length){setError('Enter at least one battle.');return;}setReview(next);setBatchId(crypto.randomUUID());}}>
  <h2 id="match-recorder-title">Record Battle</h2><div className="record-modes" aria-label="Recording mode"><button type="button" className={mode==='single'?'active':''} aria-pressed={mode==='single'} onClick={()=>setMode('single')}>Single battle</button><button type="button" className={mode==='bulk'?'active':''} aria-pressed={mode==='bulk'} onClick={()=>setMode('bulk')}>Bulk recording</button></div>
  <fieldset disabled={busy}><label>Battle board<select name="categoryId" required value={board} onChange={event=>{setBoard(event.target.value);change();}}><option value="">Select battle board</option>{data.categories.filter((category:any)=>!category.readOnly).map((category:any)=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
  {mode==='single'?<><label>Winner<select name="winnerId" required><option value="">Winner</option>{data.players.map((player:any)=><option key={player.id} value={player.id}>{playerLabel(player)}</option>)}</select></label><label>Loser<select name="loserId" required><option value="">Loser</option>{data.players.map((player:any)=><option key={player.id} value={player.id}>{playerLabel(player)}</option>)}</select></label><label>Date (optional)<input name="playedAt" type="date"/></label><textarea name="notes" placeholder="Match notes (optional)"/><button className="button">Record Battle</button></>:<>
   <p>Paste a table from Excel, Google Sheets or a copied table. Use player names, IGNs or IDs. Dates accept YYYY-MM-DD or DD/MM/YYYY.</p>
   <label>Date for blank cells<input type="date" required value={defaultDate} onChange={event=>{setDefaultDate(event.target.value);change();}}/></label>
   <label>Paste match table<textarea aria-label="Paste match table" value={paste} placeholder={'Winner\tLoser\tDate\nVinz\tOther player\t'} onChange={event=>setPaste(event.target.value)} onPaste={event=>{event.preventDefault();const raw=event.clipboardData.getData('text/plain');setPaste(raw);try{fill(clipboardTable(event));}catch(error){setError(error instanceof Error?error.message:'Could not read the table.');}}}/></label><button type="button" className="button ghost" onClick={()=>{try{fill(parseMatchTable(paste));}catch(error){setError(error instanceof Error?error.message:'Could not read the table.');}}}>Fill table</button>
   <datalist id="bulk-match-players">{data.players.map((player:any)=><option key={player.id} value={playerLabel(player)}/>)}</datalist>
   <div className="bulk-table-wrap"><table className="bulk-table"><thead><tr><th scope="col">#</th><th scope="col">Winner</th><th scope="col">Loser</th><th scope="col">Date (optional)</th><th scope="col">Remove</th></tr></thead><tbody>{rows.map((row,index)=><tr key={index}><th scope="row">{index+1}</th>{columns.map((column,columnIndex)=><td key={column}><input aria-label={`${column} row ${index+1}`} list={column==='date'?undefined:'bulk-match-players'} value={row[column]} autoComplete="off" placeholder={column==='date'?'YYYY-MM-DD':column==='winner'?'Winner':'Loser'} onChange={event=>{setRows(current=>current.map((item,i)=>i===index?{...item,[column]:event.target.value}:item));change();}} onPaste={event=>gridPaste(event,index,columnIndex)}/></td>)}<td><button type="button" className="link danger-link" aria-label={`Remove row ${index+1}`} onClick={()=>{setRows(current=>current.length===1?[blankMatch()]:current.filter((_,i)=>i!==index));change();}}>Remove</button></td></tr>)}</tbody></table></div>
   <div className="bulk-actions"><button type="button" className="button ghost" disabled={rows.length>=bulkMatchLimit} onClick={()=>{setRows(current=>[...current,blankMatch()]);change();}}>Add row</button><button type="button" className="link" onClick={()=>{setRows(Array.from({length:5},blankMatch));setPaste('');change();}}>Clear table</button><button className="button">Preview battles</button></div>
   {review&&<section className="bulk-review" aria-label="Bulk match preview"><h3>Review {review.length} battles · {boardName}</h3><p>Nothing has been saved. Blank dates use {defaultDate}. Battles update win/loss records; points are awarded separately.</p><div className="bulk-table-wrap"><table className="bulk-table"><thead><tr><th>Row</th><th>Winner</th><th>Loser</th><th>Date</th><th>Review</th></tr></thead><tbody>{review.map(row=><tr key={row.row}><th>{row.row}</th><td>{row.winner?playerLabel(row.winner):'Unresolved'}</td><td>{row.loser?playerLabel(row.loser):'Unresolved'}</td><td>{row.playedAt}{row.defaultDate?' (default)':''}</td><td>{row.errors.length?row.errors.join(' '):row.duplicate?'Repeated pairing/date in this batch — verify intentional.':'Ready'}</td></tr>)}</tbody></table></div><button type="button" className="button" disabled={busy||review.some(row=>row.errors.length>0)} onClick={async()=>{setBusy(true);setError('');try{await api('match.bulk',{categoryId:board,batchId,rows:review.map(row=>({winnerId:row.winner!.id,loserId:row.loser!.id,playedAt:row.playedAt}))});}catch(error){setError(error instanceof Error?error.message:'Could not save batch.');}finally{setBusy(false);}}}>{busy?'Saving…':`Save ${review.length} battles`}</button></section>}
  </>}
  <button type="button" className="link" onClick={close}>Cancel</button></fieldset>{error&&<p role="alert" className="import-error">{error}</p>}
 </form></div>;
}
