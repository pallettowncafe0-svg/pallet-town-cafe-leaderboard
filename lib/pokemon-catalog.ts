export type SpriteEntry={id:string;name:string;shinyId?:string;source?:"ani"|"gen5";shinySource?:"ani-shiny"|"gen5-shiny"};
export type SpriteCatalog={updatedAt:string;entries:SpriteEntry[]};
export const spriteRoot='https://play.pokemonshowdown.com/sprites/';
export function pokemonKey(value:string){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/♀/g,'f').replace(/♂/g,'m').replace(/[^a-z0-9]/g,'');}
const aliases:Record<string,string>={nidoranfemale:'nidoranf',nidoranmale:'nidoranm',landorusincarnate:'landorus',tornadusincarnate:'tornadus',thundurusincarnate:'thundurus',enamorusincarnate:'enamorus',deoxysnormal:'deoxys',giratinaaltered:'giratina',shayminland:'shaymin',meowsticmale:'meowstic',meowsticfemale:'meowsticf',indeedeemale:'indeedee',indeedeefemale:'indeedeef',basculegionmale:'basculegion',basculegionfemale:'basculegionf',urshifusinglestrike:'urshifu',keldeoordinary:'keldeo',mimikyudisguised:'mimikyu',eiscueice:'eiscue',darmanitanstandard:'darmanitan',darmanitangalarstandard:'darmanitangalar',gimmighoulchest:'gimmighoul',ogerpontealmask:'ogerpon',ogerponwellspringmask:'ogerponwellspring',ogerponhearthflamemask:'ogerponhearthflame',ogerponcornerstonemask:'ogerponcornerstone',basculinredstriped:'basculin',aegislashshield:'aegislash',wishiwashisolo:'wishiwashi',morpekofullbelly:'morpeko',toxtricityamped:'toxtricity',zygarde50:'zygarde'};
export function parsePokemonValue(value:string){const raw=String(value||'').trim();return {name:raw.replace(/\|shiny$/,''),shiny:raw.endsWith('|shiny')};}
export function resolvePokemon(value:string,entries:SpriteEntry[]){
 const raw=parsePokemonValue(value).name,key=pokemonKey(raw);let canonical=aliases[key]||key;
 if(/^mega[ -]/i.test(raw)){const form=raw.match(/^mega[ -]+(.+?)(?:[ -]+([xy]))?$/i)!;canonical=pokemonKey(form[1])+'mega'+(form[2]?.toLowerCase()||'');}
 else for(const [prefix,suffix] of [['alolan ','alola'],['galarian ','galar'],['hisuian ','hisui'],['paldean ','paldea'],['primal ','primal']])if(raw.toLowerCase().startsWith(prefix))canonical=pokemonKey(raw.slice(prefix.length))+suffix;
 return entries.find(entry=>entry.id.toLowerCase()===raw.toLowerCase())||entries.find(entry=>pokemonKey(entry.name)===canonical||pokemonKey(entry.id)===canonical)||null;
}
export function spriteURL(entry:SpriteEntry,shiny=false){if(shiny&&!entry.shinyId)return '';return `${spriteRoot}${shiny?(entry.shinySource||'ani-shiny'):(entry.source||'ani')}/${shiny?entry.shinyId:entry.id}.${(shiny?entry.shinySource:entry.source)?.startsWith('gen5')?'png':'gif'}`;}
export function canonicalRoster(values:unknown,entries:SpriteEntry[]){if(!Array.isArray(values)||values.length>6)throw new Error('Choose up to six Pokémon.');return values.filter(value=>String(value||'').trim()).map(value=>{if(typeof value!=='string')throw new Error('Choose a Pokémon from the available list.');const parsed=parsePokemonValue(value),entry=resolvePokemon(value,entries);if(!entry)throw new Error(`No available sprite for “${parsed.name}”. Choose from the list.`);if(parsed.shiny&&!entry.shinyId)throw new Error(`A shiny sprite is not available for ${entry.name}.`);return `${entry.id}${parsed.shiny?'|shiny':''}`;});}
export function spriteIDs(html:string,extension='gif'){return new Set([...html.matchAll(new RegExp('href=["\'](?:[^"\']*\\/)?([a-z0-9-]+)\\.'+extension+'["\']','gi'))].map(match=>match[1].toLowerCase()));}
export function buildSpriteCatalog(normalHTML:string,shinyHTML:string,dex:Record<string,any>,staticHTML='',staticShinyHTML=''):SpriteCatalog{
 const animated=spriteIDs(normalHTML),shinyAnimated=spriteIDs(shinyHTML),still=spriteIDs(staticHTML,'png'),shinyStill=spriteIDs(staticShinyHTML,'png');
 if(animated.size<800||shinyAnimated.size<800||still.size<800||shinyStill.size<800)throw new Error('Incomplete sprite directory.');
 const normal=new Set([...animated,...still]);
 const pokemon=Object.values(dex).filter(p=>p.num>0&&typeof p.name==='string');
 if(pokemon.length<800)throw new Error('Incomplete Pokémon metadata.');
 const byName=new Map(pokemon.map(p=>[pokemonKey(p.name),p]));
 const bases=pokemon.filter(p=>!p.baseSpecies).map(p=>({id:pokemonKey(p.name),name:p.name})).sort((a,b)=>b.id.length-a.id.length);
 const groups=new Map<string,string[]>();for(const id of normal){const key=pokemonKey(id);groups.set(key,[...(groups.get(key)||[]),id]);}
 const entries:SpriteEntry[]=[];
 for(const [key,files] of groups){
  const entry=byName.get(key),base=bases.find(base=>files.some(id=>id.startsWith(`${base.id}-`)));
  if(!entry&&!base)continue;
  const expected=entry?(entry.baseSpecies?`${pokemonKey(entry.baseSpecies)}-${pokemonKey(entry.forme||'')}`:pokemonKey(entry.name)):'';
  const sorted=[...files].sort((a,b)=>Number(animated.has(b))-Number(animated.has(a))||Number(b===expected)-Number(a===expected)||a.split('-').length-b.split('-').length||a.localeCompare(b));
  const id=sorted[0];
  const name=entry?.name||`${base!.name} · ${id.slice(base!.id.length+1).split('-').map(part=>part.charAt(0).toUpperCase()+part.slice(1)).join(' ')}`;
  const shinyId=shinyAnimated.has(id)?id:[...shinyAnimated].find(file=>pokemonKey(file)===key)|| (shinyStill.has(id)?id:[...shinyStill].find(file=>pokemonKey(file)===key));
  entries.push({id,name,...(!animated.has(id)?{source:'gen5' as const}:{}),...(shinyId?{shinyId,...(!shinyAnimated.has(shinyId)?{shinySource:'gen5-shiny' as const}:{})}:{})});
 }
 return {updatedAt:new Date().toISOString(),entries:entries.sort((a,b)=>a.name.localeCompare(b.name))};
}
