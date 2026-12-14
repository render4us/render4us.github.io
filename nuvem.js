/* global retratoPontos */
'use strict';

// As coordenadas mantêm a escala do estudo, com a origem entre os olhos.
// A profundidade é um relevo estimado a partir dos contornos do rosto.
const nuvem = (() => {
  const bytes = Uint8Array.from(atob(retratoPontos),c => c.charCodeAt(0));
  const data = new DataView(bytes.buffer);
  const count = data.byteLength/8;
  const positions = new Float32Array(count*3);
  const colors = new Uint8Array(count*3);
  const params = new Float32Array(count*3);
  let seed = 41;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  }

  for (let i=0; i<count; i++) {
    const k = i*8;
    const x = data.getUint16(k,true)/16 - 957;
    const y = 399 - data.getUint16(k+2,true)/16;
    const edge = (x/226)**2 + ((y-5)/325)**2;
    const cheeks = Math.sqrt(Math.max(0,1-edge));
    const nose = 56*Math.exp(-((x/42)**2 + ((y+77)/80)**2));
    const eyes = Math.exp(-(((Math.abs(x)-82)/62)**2+(y/32)**2));
    const jaw = 48*Math.exp(-((x/128)**2+((y+240)/132)**2));
    const shoulders = Math.max(0,Math.min(1,(-y-265)/235));
    const depth = 152*cheeks+nose-19*eyes+jaw-shoulders*(35+.1*Math.abs(x));
    const free = Math.min(1,Math.max(0,edge-.72))*(.12+.88*random()**4);
    positions[3*i] = x;
    positions[3*i+1] = y;
    positions[3*i+2] = depth + (random()-.5)*(4+free*92) - 102;
    colors[3*i] = bytes[k+4];
    colors[3*i+1] = bytes[k+5];
    colors[3*i+2] = bytes[k+6];
    params[3*i] = bytes[k+7]/160;
    params[3*i+1] = random();
    params[3*i+2] = free;
  }
  return {count,positions,colors,params};
})();
