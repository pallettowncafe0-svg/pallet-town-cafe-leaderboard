import { writeFile } from 'node:fs/promises';
import { buildSpriteCatalog } from '../lib/pokemon-catalog';
const urls=['sprites/ani/','sprites/ani-shiny/','data/pokedex.json','sprites/gen5/','sprites/gen5-shiny/'];
async function main(){
 const data=await Promise.all(urls.map(async path=>{const response=await fetch(`https://play.pokemonshowdown.com/${path}`,{headers:{'User-Agent':'PTC-sprite-catalog'},signal:AbortSignal.timeout(30000)});if(!response.ok)throw new Error(`Cannot refresh ${path}: ${response.status}`);return response.text();}));
 const catalog=buildSpriteCatalog(data[0],data[1],JSON.parse(data[2]),data[3],data[4]);
 await writeFile(new URL('../lib/pokemon-sprites.json',import.meta.url),JSON.stringify(catalog));
 console.log(`Saved ${catalog.entries.length} available sprite entries. No GIFs or PNGs downloaded or uploaded.`);
}
main();
