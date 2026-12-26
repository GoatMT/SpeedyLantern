// Generate a seamless asphalt aggregate texture using only Node's built-in modules.
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
const size = 512;
let seed = 7192;
const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296);
const grid = n => Float32Array.from({length:n*n}, random);
const coarse = grid(32), medium = grid(128);
function noise(values, n, x, y) {
  const gx=x*n/size, gy=y*n/size, ix=Math.floor(gx), iy=Math.floor(gy);
  const fx=gx-ix, fy=gy-iy, at=(a,b)=>values[(b%n)*n+(a%n)];
  return (at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;
}
const raw = Buffer.alloc((size*4+1)*size);
for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
  const i=y*(size*4+1)+1+x*4;
  const shade=Math.round(219+10*noise(coarse,32,x,y)+12*noise(medium,128,x,y)+random()*12);
  raw[i]=shade; raw[i+1]=shade; raw[i+2]=shade; raw[i+3]=255;
}
const table = Array.from({length:256}, (_,i) => {
  let c=i; for(let k=0;k<8;k++) c=c&1 ? 0xedb88320^(c>>>1) : c>>>1; return c>>>0;
});
function chunk(type, data) {
  const name=Buffer.from(type), body=Buffer.concat([name,data]); let crc=0xffffffff;
  for(const b of body) crc=table[(crc^b)&255]^(crc>>>8);
  const out=Buffer.alloc(data.length+12); out.writeUInt32BE(data.length,0);
  body.copy(out,4); out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4); return out;
}
const header=Buffer.alloc(13); header.writeUInt32BE(size,0); header.writeUInt32BE(size,4); header[8]=8; header[9]=6;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
const dir = new URL('../src/assets/', import.meta.url);
await mkdir(dir,{recursive:true}); await writeFile(new URL('asphalt.png',dir),png);
