// Monochrome icons: the helper's measure of an icon (webos10/helper/mono.js).
const assert=require('assert'),fs=require('fs'),zlib=require('zlib');
const {decode,measure}=require('../webos10/helper/mono');
function crc(buf){let c,crc=0xffffffff;for(const b of buf){c=(crc^b)&255;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crc=(crc>>>8)^c;}return (crc^0xffffffff)>>>0;}
function chunk(type,body){const out=Buffer.alloc(12+body.length);out.writeUInt32BE(body.length,0);out.write(type,4,'latin1');body.copy(out,8);out.writeUInt32BE(crc(out.slice(4,8+body.length)),8+body.length);return out;}
// An RGBA PNG of size n from a function (x, y) -> [r, g, b, a]; filter: the row filter to write with.
function png(n,at,filter=0){
 const stride=n*4,raw=Buffer.alloc((stride+1)*n),plain=Buffer.alloc(stride*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const p=at(x,y);for(let k=0;k<4;k++)plain[y*stride+x*4+k]=p[k];}
 for(let y=0;y<n;y++){raw[y*(stride+1)]=filter;for(let i=0;i<stride;i++){
  const a=i>=4?plain[y*stride+i-4]:0,b=y?plain[(y-1)*stride+i]:0,c=y&&i>=4?plain[(y-1)*stride+i-4]:0;let pred=0;
  if(filter===1)pred=a;else if(filter===2)pred=b;else if(filter===3)pred=(a+b)>>1;
  else if(filter===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);pred=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
  raw[y*(stride+1)+1+i]=(plain[y*stride+i]-pred)&255;}}
 const head=Buffer.alloc(13);head.writeUInt32BE(n,0);head.writeUInt32BE(n,4);head[8]=8;head[9]=6;
 return Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),chunk('IHDR',head),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const disc=(x,y,n,r)=>Math.hypot(x-n/2,y-n/2)<n*r;
let count=0;
// Every row filter decodes to the same pixels.
for(const filter of [0,1,2,3,4]){const image=decode(png(32,(x,y)=>[x*8,y*8,(x*y)&255,255-x],filter));
 assert(image&&image.width===32);assert.deepStrictEqual(image.pixel(5,7),[40,56,35,250]);assert.deepStrictEqual(image.pixel(31,31),[248,248,193,224]);count++;}
// A dark drawing on a white ground, and a light one on a dark ground: a solid ground, read from the border.
let m=measure(png(64,(x,y)=>disc(x,y,64,0.3)?[20,20,20,255]:[255,255,255,255]));
assert(m.solid&&m.g>0.98&&m.top>0.8,JSON.stringify(m));count++;
m=measure(png(64,(x,y)=>disc(x,y,64,0.3)?[255,255,255,255]:[10,10,40,255]));
assert(m.solid&&m.g<0.1&&m.top>0.8,JSON.stringify(m));count++;
// One flat colour: nothing stands out, and the distance that counts as full stays above zero.
m=measure(png(64,()=>[90,90,90,255]));assert(m.solid&&m.top===0.08,JSON.stringify(m));count++;
// A one-tone drawing on a transparent ground counts by its opacity alone.
m=measure(png(64,(x,y)=>disc(x,y,64,0.3)?[255,255,255,255]:[0,0,0,0]));
assert(!m.solid&&m.flat,JSON.stringify(m));count++;
// A drawing with dark and light parts on a transparent ground is shaded between them.
m=measure(png(64,(x,y)=>disc(x,y,64,0.15)?[250,250,250,255]:disc(x,y,64,0.35)?[30,30,30,255]:[0,0,0,0]));
assert(!m.solid&&!m.flat&&m.lo<0.2&&m.hi>0.9,JSON.stringify(m));count++;
// A large icon is measured at fewer pixels, with the same answer.
m=measure(png(400,(x,y)=>disc(x,y,400,0.3)?[20,20,20,255]:[255,255,255,255]));assert(m.solid&&m.g>0.98);count++;
// What cannot be read here: not a PNG, a cut file, an interlaced one, a tiny one.
assert.strictEqual(measure(Buffer.from('\xff\xd8\xff\xe0 a jpeg','latin1')),null);
const whole=png(32,()=>[1,2,3,255]);assert.strictEqual(measure(whole.slice(0,60)),null);
const interlaced=Buffer.from(whole);interlaced[28]=1;assert.strictEqual(measure(interlaced),null);
assert.strictEqual(measure(png(4,()=>[1,2,3,255])),null);assert.strictEqual(measure(null),null);count++;
// The launcher's own icon is a real PNG: it reads.
assert(measure(fs.readFileSync('ui/icon.png')));count++;
console.log('PASS',count,'monochrome icon measures: filters, solid and transparent grounds, flat drawings, unreadable files');
