/* global THREE, nuvem */
'use strict';

// Mede a distância de cada ponto até o contorno externo do retrato.
// O vazio é preenchido de fora para dentro, então sombras do rosto não contam como borda.
function distanciaDoContorno() {
  const {count, positions} = nuvem;
  const lado = 20, colunas = 64, linhas = 56, x0 = -660, y0 = 400;
  const densidade = new Uint16Array(colunas*linhas);
  const celula = (x,y) => Math.min(linhas-1,Math.max(0,Math.floor((y0-y)/lado)))*colunas+
    Math.min(colunas-1,Math.max(0,Math.floor((x-x0)/lado)));
  for (let i=0; i<count; i++) densidade[celula(positions[3*i],positions[3*i+1])]++;
  const base = Math.floor((y0+655)/lado);
  const passos = new Int16Array(colunas*linhas).fill(-1);
  let frente = [];
  const vizinhas = c => {
    const x = c%colunas, y = Math.floor(c/colunas);
    return [x>0 && c-1, x<colunas-1 && c+1, y>0 && c-colunas, y<base && c+colunas].filter(v => v !== false);
  };
  // 1. Marca o lado de fora, a partir do topo e das laterais.
  for (let y=0; y<=base; y++) for (const x of [0,colunas-1]) frente.push(y*colunas+x);
  for (let x=0; x<colunas; x++) frente.push(x);
  frente = frente.filter(c => densidade[c] < 7);
  frente.forEach(c => { passos[c] = 0; });
  for (let k=0; k<frente.length; k++) {
    for (const v of vizinhas(frente[k])) if (passos[v] < 0 && densidade[v] < 7) { passos[v] = 0; frente.push(v); }
  }
  // 2. Conta quantas células cada ponto está para dentro.
  for (let k=0; k<frente.length; k++) {
    for (const v of vizinhas(frente[k])) if (passos[v] < 0) { passos[v] = passos[frente[k]]+1; frente.push(v); }
  }
  return (x,y) => Math.max(0,passos[celula(x,y)])*lado;
}

// Sorteia quais pontos se soltam, quando nascem e em que ordem entram no vento.
// Começa pela borda externa, primeiro à direita. O miolo do rosto só se desfaz ao rolar.
function sortearDesprendimento() {
  const {count, positions, colors} = nuvem;
  const params = nuvem.params;
  const distancia = distanciaDoContorno();
  const soltura = new Float32Array(count*3);
  const copias = [];
  let semente = 977;
  const acaso = () => (semente = (Math.imul(semente,1664525)+1013904223) >>> 0)/4294967296;
  for (let i=0; i<count; i++) {
    const x = positions[3*i], y = positions[3*i+1];
    const direita = Math.min(1,Math.max(0,(x+230)/460));
    const borda = Math.max(0,1-distancia(x,y)/110);
    const ordem = 1-(.6*Math.sqrt(borda)+.2*direita*borda+.14*acaso());
    const copia = acaso() < .25+.75*borda;
    soltura.set([acaso(), Math.max(.02,ordem), copia ? 1 : 0],3*i);
    if (copia) copias.push(i);
  }
  const recorte = (origem,Tipo) => {
    const saida = new Tipo(copias.length*3);
    copias.forEach((i,k) => saida.set(origem.subarray(3*i,3*i+3),3*k));
    return saida;
  };
  return {soltura, copias:{positions:recorte(positions,Float32Array), colors:recorte(colors,Uint8Array),
    params:recorte(params,Float32Array), soltura:recorte(soltura,Float32Array)}};
}

function criarCenaThree(canvas) {
  if (typeof THREE === 'undefined') return null;
  const context = canvas.getContext('webgl2',{alpha:false, antialias:false, depth:false, stencil:false});
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({canvas, context, alpha:false});
  renderer.setClearColor(0x0a0410);
  renderer.debug.onShaderError = (gl, program, vert, frag) => {
    throw new Error([gl.getProgramInfoLog(program),gl.getShaderInfoLog(vert),gl.getShaderInfoLog(frag)].join(' '));
  };
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,1,3000);
  camera.position.z = 1500;
  const uniforms = {
    uTime:{value:0}, uScale:{value:1}, uMotion:{value:1}, uScroll:{value:0},
    uWave:{value:new THREE.Vector4()}, uGesture:{value:new THREE.Vector4()},
    uWind:{value:new THREE.Vector2()}, uShed:{value:0}
  };

  const {soltura, copias} = sortearDesprendimento();
  // Trechos comuns ao retrato e às partículas soltas, para os dois andarem juntos.
  const vento = `
      uniform float uShed;
      attribute vec3 soltura;
      float ciclo(float seed){ return mix(6.5,13.,seed); }
      float ativa(){ return soltura.z*smoothstep(soltura.y-.06,soltura.y+.03,uShed); }
      vec2 rumo(float x){
        float lado = smoothstep(-260.,30.,x);
        return vec2(mix(-.5,.92,lado),mix(.56,.42,lado))*mix(.5,1.,lado);
      }`;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('soltura',new THREE.BufferAttribute(soltura,3));
  geometry.setAttribute('position',new THREE.BufferAttribute(nuvem.positions,3));
  geometry.setAttribute('tint',new THREE.BufferAttribute(nuvem.colors,3,true));
  geometry.setAttribute('attributes3',new THREE.BufferAttribute(nuvem.params,3));
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent:true, depthTest:false, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float uTime,uScale,uMotion,uScroll;
      uniform vec4 uGesture,uWave;
      uniform vec2 uWind;
      attribute vec3 tint,attributes3;
      ${vento}
      varying vec3 vLight;
      varying float vFalloff;
      void main(){
        float radius = attributes3.x;
        float seed = attributes3.y;
        float loose = attributes3.z;
        vec3 p = position;
        vec2 delta = p.xy-uGesture.xy;
        float hover = exp(-dot(delta,delta)/15200.)*uGesture.z;
        float ring = (length(p.xy-uWave.xy)-uWave.z*590.)/54.;
        float pulse = exp(-ring*ring)*uWave.w;
        float phase = uTime*(.46+.61*seed)+seed*81.+p.y*.003;
        vec2 drift = vec2(sin(phase),cos(phase*.81));
        float spark = .5+.5*sin(phase*2.);
        // O movimento se concentra nas bordas. O campo é contínuo no
        // centro do gesto para preservar os traços do rosto.
        float mobility = .017 + .035*seed + loose;
        p.xy += drift*(.23+loose*loose*17.)*uMotion;
        p.xy += hover*mobility*(vec2(-delta.y,delta.x)*.48+uWind*26.+drift*19.);
        p.xy += pulse*mobility*(drift*39.+(p.xy-uWave.xy)*.12);
        p.y += uScroll*(42.+p.z*.24+loose*26.);
        p.x += uScroll*loose*34.*sin(phase);
        // O ponto de onde uma partícula saiu escurece e se refaz.
        float idade = fract(uTime/ciclo(seed)+soltura.x);
        float vazio = ativa()*(1.-smoothstep(.04,.42,idade));
        // Ao rolar, o retrato inteiro se desfaz, da direita para a esquerda.
        float desfaz = smoothstep(soltura.y*.62,soltura.y*.62+.34,uScroll)*uMotion;
        p.xy += rumo(position.x)*desfaz*desfaz*(150.+360.*seed);
        p.xy += desfaz*38.*vec2(sin(p.y*.013+seed*6.3),cos(p.x*.012+seed*5.1));
        float power = (.98+.04*spark)+loose*(spark-.5)*.37;
        power *= (1.-.6*vazio)*(1.-.94*smoothstep(.35,1.,desfaz));
        float glow = hover*.26 + pulse*.64;
        vec3 light = tint*power*vec3(.97,1.,1.07) + glow*vec3(.20,.14,.34)*(.48+seed);
        float sigma = radius*uScale*(1.+glow*.12);
        float blur = max(.43,sigma);
        float size = ceil(blur*5.7);
        vLight = light*(sigma*sigma)/(blur*blur);
        vFalloff = .5*size*size/(blur*blur);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize = size;
      }`,
    fragmentShader:`
      varying vec3 vLight;
      varying float vFalloff;
      void main(){
        vec2 d = gl_PointCoord-.5;
        float shape = exp(-dot(d,d)*vFalloff);
        gl_FragColor = vec4(vLight*shape,1.);
      }`
  });
  const portrait = new THREE.Points(geometry,material);
  portrait.frustumCulled = false;
  scene.add(portrait);

  // Partículas que se desprendem: nascem no retrato e o vento leva.
  const livres = new THREE.BufferGeometry();
  livres.setAttribute('position',new THREE.BufferAttribute(copias.positions,3));
  livres.setAttribute('tint',new THREE.BufferAttribute(copias.colors,3,true));
  livres.setAttribute('attributes3',new THREE.BufferAttribute(copias.params,3));
  livres.setAttribute('soltura',new THREE.BufferAttribute(copias.soltura,3));
  const voo = new THREE.Points(livres,new THREE.ShaderMaterial({
    uniforms,
    transparent:true, depthTest:false, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float uTime,uScale,uScroll;
      uniform vec4 uGesture,uWave;
      attribute vec3 tint,attributes3;
      ${vento}
      varying vec3 vLight;
      varying float vFalloff;
      void main(){
        float seed = attributes3.y;
        float t = fract(uTime/ciclo(seed)+soltura.x);
        float presente = ativa();
        vec3 p = position;
        float alcance = mix(130.,430.,fract(seed*7.13))*(1.+.22*sin(uTime*.31));
        p.xy += rumo(position.x)*alcance*pow(t,1.6);
        // Redemoinhos largos: partículas vizinhas fazem curvas parecidas.
        p.x += 46.*t*sin(p.y*.011+uTime*.42+seed*1.9);
        p.y += 40.*t*cos(p.x*.010-uTime*.36+seed*2.3)+34.*t*t;
        // O cursor afasta o que já está no ar; o clique dá um sopro.
        vec2 longe = p.xy-uGesture.xy;
        p.xy += normalize(longe+.01)*46.*exp(-dot(longe,longe)/11000.)*uGesture.z*t;
        float anel = (length(p.xy-uWave.xy)-uWave.z*590.)/70.;
        p.xy += normalize(p.xy-uWave.xy+.01)*exp(-anel*anel)*uWave.w*60.*t;
        // Nasce discreta sobre o rosto e ganha luz quando já está solta.
        float brilho = smoothstep(0.,.06,t)*mix(.42,1.,smoothstep(.05,.36,t))*(1.-smoothstep(.45,1.,t))*presente*(1.-smoothstep(.5,1.,uScroll));
        float sigma = attributes3.x*uScale*mix(1.02,1.12,smoothstep(0.,.35,t))*mix(1.,.8,t);
        float blur = max(.43,sigma);
        float size = ceil(blur*5.7);
        vLight = (tint*vec3(1.02,1.,1.1)+vec3(.07,.04,.13))*1.3*brilho*(sigma*sigma)/(blur*blur);
        vFalloff = .5*size*size/(blur*blur);
        gl_Position = brilho > .004 ? projectionMatrix*viewMatrix*vec4(p,1.) : vec4(2.,2.,2.,1.);
        gl_PointSize = size;
      }`,
    fragmentShader:material.fragmentShader
  }));
  voo.frustumCulled = false;
  scene.add(voo);

  // Luz ambiente da nuvem, projetada atrás dos pontos e independente da resolução.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{ bounds:{value:new THREE.Vector4()} },
    vertexShader:`
      uniform vec4 bounds;
      varying vec2 offset;
      void main(){
        offset = bounds.xy + uv*bounds.zw;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform vec4 bounds;
      varying vec2 offset;
      void main(){
        vec2 d = (offset+vec2(62.,87.))/vec2(308.,334.);
        float haze = exp(-.5*dot(d,d))*smoothstep(.26,1.07,length(d));
        haze *= smoothstep(0.,.14,1.-(offset.y-bounds.y)/bounds.w);
        gl_FragColor = vec4((vec3(10.,4.,16.)+vec3(21.,10.,33.)*haze)/255.,1.);
      }`
  }));
  backdrop.frustumCulled = false;
  scene.add(backdrop);

  return {
    canvas,
    resize({width,height,cx,cy,scale,dpr}) {
      renderer.setSize(Math.round(width*dpr),Math.round(height*dpr),false);
      camera.left = -cx/scale;
      camera.right = (width-cx)/scale;
      camera.top = cy/scale;
      camera.bottom = (cy-height)/scale;
      camera.updateProjectionMatrix();
      backdrop.material.uniforms.bounds.value.set(camera.left,camera.bottom,width/scale,height/scale);
      uniforms.uScale.value = scale*dpr;
    },
    draw({time,x,y,field,vx,vy,wave,paused,progress,shed}) {
      uniforms.uShed.value = shed;
      uniforms.uTime.value = time;
      uniforms.uMotion.value = paused ? 0 : 1;
      uniforms.uScroll.value = progress;
      uniforms.uGesture.value.set(x,y,field,0);
      uniforms.uWind.value.set(vx,vy);
      uniforms.uWave.value.set(...wave);
      renderer.render(scene,camera);
    },
    dispose() {
      for (const layer of [portrait,voo,backdrop]) {
        layer.geometry.dispose();
        layer.material.dispose();
      }
      renderer.dispose();
    }
  };
}
