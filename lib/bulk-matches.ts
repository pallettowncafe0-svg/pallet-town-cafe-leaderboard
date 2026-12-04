export const bulkMatchLimit=250;
export type MatchDraft={winner:string;loser:string;date:string};
export type MatchPlayer={id:string;name:string;ign?:string|null;active?:boolean};
export type MatchReview={row:number;winner:MatchPlayer|null;loser:MatchPlayer|null;playedAt:string;defaultDate:boolean;errors:string[];duplicate:boolean};
export const blankMatch=():MatchDraft=>({winner:"",loser:"",date:""});
const key=(value:string)=>String(value||"").normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase();
export function playerLabel(player:MatchPlayer){return player.ign?`${player.name} / ${player.ign}`:player.name;}
export function matchPlayer(value:string,players:MatchPlayer[]){
 const search=key(value),matches=players.filter(p=>p.active!==false&&[p.id,p.name,p.ign||"",playerLabel(p)].some(name=>key(name)===search));
 return matches.length===1?matches[0]:null;
}
export function matchDate(value:string,fallback:string){
 const raw=String(value||"").trim();if(!raw){if(!fallback)throw new Error("Choose a default date.");return matchDate(fallback,"");}
 let year:number,month:number,day:number;let m=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
 if(m){[,year,month,day]=m.map(Number);}else {m=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)throw new Error("Use YYYY-MM-DD or DD/MM/YYYY.");[,day,month,year]=m.map(Number);}
 const date=new Date(Date.UTC(year,month-1,day));
 if(year<1900||year>2100||date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)throw new Error("Enter a valid calendar date.");
 return date.toISOString().slice(0,10);
}
export function localDate(now=new Date()){return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;}
// Excel/Sheets use tabs. CSV quoting and Markdown tables are accepted as well.
export function parseMatchTable(text:string):string[][] {
 const source=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").replace(/^\n+|\n+$/g,"");if(!source.trim())return [];
 if(source.split('\n').every(line=>line.includes('|'))){return source.split('\n').map(line=>line.trim().replace(/^\|/,"").replace(/\|$/,"").split('|').map(cell=>cell.trim())).filter(row=>!row.every(cell=>/^:?-+:?$/.test(cell)||!cell));}
 const separator=source.includes('\t')?'\t':',';const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;
 for(let i=0;i<source.length;i++){const c=source[i];if(c==='"'){if(quoted&&source[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===separator||c==='\n')){row.push(cell.trim());cell='';if(c==='\n'){rows.push(row);row=[];}}else cell+=c;}
 if(quoted)throw new Error('The pasted table has an unclosed quote.');row.push(cell.trim());rows.push(row);return rows;
}
export function tableDrafts(matrix:string[][]):MatchDraft[]{
 const rows=matrix.filter(row=>row.some(cell=>cell.trim()));if(!rows.length)return [];
 const header=rows[0].map(key),winner=header.indexOf('winner'),loser=header.indexOf('loser'),date=header.findIndex(name=>/^date(?:\s*\(optional\))?$/.test(name)||name==='playedat');
 const headings=winner>=0&&loser>=0;
 if(headings&&header.some((name,index)=>![winner,loser,date].includes(index)&&!['','#','row','no.','index'].includes(name)))throw new Error('Paste only Winner, Loser and optional Date columns.');
 const data=headings?rows.slice(1):rows;
 if(data.length>bulkMatchLimit)throw new Error(`Paste up to ${bulkMatchLimit} battles at a time.`);
 return data.map((row,index)=>{
  if(headings)return {winner:row[winner]||'',loser:row[loser]||'',date:date>=0?row[date]||'':''};
  const cells=row.length===4&&(!row[0]||/^\d+$/.test(row[0]))?row.slice(1):row;
  if(cells.length>3)throw new Error(`Row ${index+1}: expected Winner, Loser and optional Date.`);
  return {winner:cells[0]||'',loser:cells[1]||'',date:cells[2]||''};
 });
}
export function reviewMatches(drafts:MatchDraft[],players:MatchPlayer[],defaultDate:string):MatchReview[]{
 const seen=new Set<string>();
 return drafts.map((draft,index)=>({draft,index})).filter(({draft})=>Object.values(draft).some(value=>value.trim())).map(({draft,index})=>{
  const winner=matchPlayer(draft.winner,players),loser=matchPlayer(draft.loser,players);const errors:string[]=[];
  if(!winner)errors.push('Winner is missing, unknown or ambiguous. Choose an existing player.');
  if(!loser)errors.push('Loser is missing, unknown or ambiguous. Choose an existing player.');
  if(winner&&loser&&winner.id===loser.id)errors.push('Winner and loser must be different players.');
  let playedAt='';try{playedAt=matchDate(draft.date,defaultDate);}catch(error){errors.push(error instanceof Error?error.message:'Invalid date.');}
  const fingerprint=JSON.stringify([winner?.id,loser?.id,playedAt]);const duplicate=!!winner&&!!loser&&seen.has(fingerprint);seen.add(fingerprint);
  return {row:index+1,winner,loser,playedAt,defaultDate:!draft.date.trim(),errors,duplicate};
 });
}
