import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import fallback from '../lib/pokemon-sprites.json';
import {canonicalRoster,resolvePokemon,spriteURL,pokemonKey,spriteIDs,buildSpriteCatalog,type SpriteEntry} from '../lib/pokemon-catalog';
import {PokemonCatalogContext,PokemonPicker,PokemonSprites} from '../app/pokemon';
import {GET} from '../app/api/pokemon/route';
(globalThis as any).React=React;
const entries:SpriteEntry[]=fallback.entries;
async function main(){
 assert.ok(entries.length>1000);
 assert.equal(new Set(entries.map(entry=>pokemonKey(entry.id))).size,entries.length,'Filename aliases deduplicated');
 const aliases:Record<string,string>={'Mr. Mime':'mrmime','mr-mime':'mrmime','Farfetch’d':'farfetchd','Nidoran ♀':'nidoranf','nidoran-female':'nidoranf','Charizard-Mega-X':'charizard-megax','Mega Charizard X':'charizard-megax','urshifu-rapid-strike':'urshifu-rapidstrike','Landorus-Incarnate':'landorus','ogerpon-wellspring-mask':'ogerpon-wellspring','Alolan Ninetales':'ninetales-alola'};
 for(const [input,id] of Object.entries(aliases))assert.equal(resolvePokemon(input,entries)?.id,id,input);
 assert.ok(spriteURL(resolvePokemon('Ogerpon',entries)!).endsWith('/gen5/ogerpon.png'),'Static fallback for newer Pokémon');
 assert.ok(spriteURL(resolvePokemon('Pikachu',entries)!).endsWith('/ani/pikachu.gif'));
 assert.deepEqual(canonicalRoster([' Mr. Mime ','Charizard-Mega-X|shiny','',null],entries),['mrmime','charizard-megax|shiny']);
 assert.throws(()=>canonicalRoster(['made-up-pokemon'],entries),/available sprite/);
 assert.throws(()=>canonicalRoster(Array(7).fill('pikachu'),entries),/six/);
 const noShiny=entries.find(entry=>!entry.shinyId)!;assert.throws(()=>canonicalRoster([noShiny.id+'|shiny'],entries),/shiny sprite/);
 assert.equal(resolvePokemon('made-up-pokemon',entries),null);
 const markup=renderToStaticMarkup(React.createElement(PokemonCatalogContext.Provider,{value:entries},React.createElement(PokemonSprites,{pokemon:['mr-mime','charizard-mega-x|shiny']})));
 assert.ok(markup.includes('/ani/mrmime.gif'));assert.ok(markup.includes('/ani-shiny/charizard-megax.gif'));assert.equal((markup.match(/<img/g)||[]).length,2);assert.ok(markup.includes('loading="lazy"'));assert.ok(!markup.includes('data:image/'));
 const picker=renderToStaticMarkup(React.createElement(PokemonPicker,{name:'p1',options:entries,initialValue:'Mr. Mime'}));assert.ok(picker.includes('value="mrmime"'));assert.ok(picker.includes('Mr. Mime'));
 assert.deepEqual([...spriteIDs('<a href="/sprites/ani/pikachu.gif">P</a><a href="../bad.png">bad</a>')],['pikachu']);
 assert.throws(()=>buildSpriteCatalog('empty','empty',{}),/Incomplete/);
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('offline')};
 try{const response=await GET();assert.equal(response.status,200);const data=await response.json();assert.deepEqual(data.entries,entries,'Offline source preserves bundled verified catalog');assert.ok(response.headers.get('Cache-Control')?.includes('s-maxage=86400'));}finally{globalThis.fetch=original;}
 console.log('Pokémon catalog passed: available-only entries, deduplicated filenames, aliases/punctuation/forms, shiny availability, static fallback, canonical storage, lazy shared URLs and offline/catalog caching.');
}
main();
