"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { parsePokemonValue, pokemonKey, resolvePokemon, spriteURL, type SpriteEntry } from '@/lib/pokemon-catalog';
export const PokemonCatalogContext=createContext<SpriteEntry[]>([]);
function SpriteImage({entry,shiny=false,className=''}:{entry:SpriteEntry;shiny?:boolean;className?:string}){
 const src=spriteURL(entry,shiny),[broken,setBroken]=useState(false);
 useEffect(()=>setBroken(false),[src]);
 if(!src||broken)return <span className="sprite-unavailable" title={`${entry.name}: sprite unavailable`}>?</span>;
 return <img key={src} className={className} src={src} alt={`${entry.name}${shiny?' shiny':''}`} title={`${entry.name}${shiny?' (Shiny)':''}`} loading="lazy" decoding="async" onError={()=>setBroken(true)}/>;
}
export function PokemonPicker({name,options,initialValue=''}:{name:string;options:SpriteEntry[];initialValue?:string}){
 const initial=parsePokemonValue(initialValue),[query,setQuery]=useState(initial.name),[shiny,setShiny]=useState(initial.shiny);
 const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{const value=parsePokemonValue(initialValue);setQuery(value.name);setShiny(value.shiny);},[initialValue]);
 const selected=useMemo(()=>resolvePokemon(query,options),[query,options]);
 const filtered=useMemo(()=>{const search=pokemonKey(query);const exact=resolvePokemon(query,options);return options.filter(entry=>!search||pokemonKey(entry.name).includes(search)||pokemonKey(entry.id).includes(search)||entry===exact).slice(0,40);},[options,query]);
 const invalid=!!query.trim()&&(!selected||(shiny&&!selected.shinyId));
 useEffect(()=>{input.current?.setCustomValidity(invalid?'Choose an available Pokémon and sprite variant from the list.':'');},[invalid]);
 return <label className="pokemon-picker"><span>{name.replace('p','Pokémon ')}</span><input ref={input} list={`${name}-options`} value={query} aria-invalid={invalid||undefined} autoComplete="off" autoCapitalize="none" autoCorrect="off" placeholder={options.length?'Search available Pokémon…':'Loading sprite list…'} onChange={event=>{const value=event.target.value;setQuery(value);const found=resolvePokemon(value,options);if(found&&!found.shinyId)setShiny(false);}}/>
  <input type="hidden" name={name} value={query.trim()?`${selected?.id||query.trim()}${shiny?'|shiny':''}`:''}/><datalist id={`${name}-options`}>{filtered.map(entry=><option key={entry.id} value={entry.name} label={entry.id}/>)}</datalist>
  <div className="pokemon-variant-toggle"><button type="button" className={`variant-button${!shiny?' active':''}`} onClick={()=>setShiny(false)}>Normal</button><button type="button" className={`variant-button${shiny?' active':''}`} disabled={!selected?.shinyId} onClick={()=>setShiny(true)}>Shiny</button></div>
  {invalid&&options.length>0&&<small className="import-error">{selected?'This shiny sprite is unavailable. Choose Normal.':'Choose a name from the available list.'}</small>}
  {selected&&!invalid&&<div className="pokemon-picker-preview"><SpriteImage entry={selected} shiny={shiny}/></div>}
 </label>;
}
export function PokemonSprites({pokemon,compact=false}:{pokemon:string[];compact?:boolean}){
 const entries=useContext(PokemonCatalogContext);if(!pokemon?.length)return null;
 return <div className={`pokemon-sprites${compact?' compact':''}`}>{Array.from({length:6},(_,index)=>{const value=pokemon[index]||'',parsed=parsePokemonValue(value),entry=resolvePokemon(value,entries);return <span className="pokemon-slot" key={`${value}-${index}`}>{entry?<SpriteImage entry={entry} shiny={parsed.shiny}/>:parsed.name&&entries.length>0?<span className="sprite-unavailable" title={`No available sprite for ${parsed.name}`}>?</span>:null}</span>;})}</div>;
}
