import fallback from './pokemon-sprites.json';
import { buildSpriteCatalog, type SpriteCatalog } from './pokemon-catalog';
let cached:SpriteCatalog|null=null,expires=0,pending:Promise<SpriteCatalog>|null=null;
// Metadata refreshes daily; sprites remain at stable Showdown URLs, never in Supabase.
async function refresh():Promise<SpriteCatalog>{
 try{
  const urls=['https://play.pokemonshowdown.com/sprites/ani/','https://play.pokemonshowdown.com/sprites/ani-shiny/','https://play.pokemonshowdown.com/data/pokedex.json','https://play.pokemonshowdown.com/sprites/gen5/','https://play.pokemonshowdown.com/sprites/gen5-shiny/'];
  const results=await Promise.all(urls.map(async url=>{const response=await fetch(url,{headers:{'User-Agent':'PTC-sprite-catalog'},next:{revalidate:86400},signal:AbortSignal.timeout(6000)});if(!response.ok)throw new Error('Sprite source unavailable.');return response.text();}));
  cached=buildSpriteCatalog(results[0],results[1],JSON.parse(results[2]),results[3],results[4]);expires=Date.now()+86400000;
 }catch{cached=cached||fallback as SpriteCatalog;expires=Date.now()+3600000;}
 return cached!;
}
export function getSpriteCatalog():Promise<SpriteCatalog>{
 if(cached&&Date.now()<expires)return Promise.resolve(cached);
 if(!pending)pending=refresh().finally(()=>{pending=null;});return pending;
}
