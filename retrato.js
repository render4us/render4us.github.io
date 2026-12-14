/* global nuvem, criarCenaThree */
'use strict';

{
  const stage = document.querySelector('.subject');
  const canvas = stage.querySelector('.portrait-canvas');
  const surface = stage.querySelector('.portrait-pulse');
  const motion = document.getElementById('scene-motion');
  const dialog = document.getElementById('project-dialog');
  const stacked = matchMedia('(max-width: 760px), (max-aspect-ratio: 9/10)');
  const state = {
    time:0, paused:false, x:0, y:0, vx:0, vy:0, field:0,
    progress:0, shed:0, wave:[0,0,0,0]
  };
  let pointer = null, press = null, ripple = null;
  let frame = 0, lastTime = 0, visible = true, dirty = true;
  let layout, three, fallback, active;
  const clamp = value => Math.max(-1, Math.min(1, value));

  // A versão 2D usa as mesmas coordenadas. Só redesenha sob demanda.
  function createCanvasRenderer() {
    const layer = document.createElement('canvas');
    const ctx = layer.getContext('2d');
    if (!ctx) return null;
    layer.className = canvas.className;
    layer.setAttribute('aria-hidden','true');
    layer.dataset.renderer = '2d';
    canvas.after(layer);
    let pixels;
    const {positions,colors,params} = nuvem;
    return {
      canvas:layer,
      resize({width,height,dpr}) {
        layer.width = Math.round(width*dpr);
        layer.height = Math.round(height*dpr);
        pixels = ctx.createImageData(layer.width,layer.height);
      },
      draw({wave}) {
        const {cx,cy,scale,dpr} = layout;
        const size = scale*dpr;
        const {width,height,data} = pixels;
        new Uint32Array(data.buffer).fill(0xff10040a);
        for (let i=0; i<positions.length; i+=3) {
          const x = positions[i], y = positions[i+1];
          const px = cx*dpr+x*size, py = cy*dpr-y*size;
          if (px<-6 || px>width+6 || py<-6 || py>height+6) continue;
          const sigma = params[i]*size, blur = Math.max(.46,sigma);
          const r = Math.ceil(blur*2.3);
          const pulse = wave[3] ? Math.max(0,1-Math.abs(Math.hypot(x-wave[0],y-wave[1])-wave[2]*590)/85)*wave[3] : 0;
          const power = (1+pulse*.6)*sigma*sigma/(blur*blur);
          for (let v=Math.max(0,Math.floor(py)-r);v<=Math.min(py+r,height-1);v++) {
            for (let u=Math.max(0,Math.floor(px)-r);u<=Math.min(px+r,width-1);u++) {
              const gain = power*Math.exp(-((u+.5-px)**2+(v+.5-py)**2)/(2*blur*blur));
              const k = 4*(v*width+u);
              for (let j=0;j<3;j++) data[k+j] += gain*colors[i+j];
            }
          }
        }
        ctx.putImageData(pixels,0,0);
      }
    };
  }

  function queue() {
    if (active && visible && !document.hidden && !dialog.open && !frame) frame = requestAnimationFrame(draw);
  }

  function selectRenderer(renderer) {
    if (!renderer) fallback ||= createCanvasRenderer();
    active = renderer || fallback;
    canvas.hidden = active !== three || !active;
    if (fallback) fallback.canvas.hidden = active !== fallback;
    surface.hidden = !active;
    dirty = true;
    queue();
  }

  function resize() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const scale = stacked.matches ? Math.min(height/993,width/645) : Math.min(height/1058,width/1260);
    // Alinha os ombros à base e mantém os olhos afastados da coluna de texto.
    const cx = stacked.matches ? width*.56 : Math.max(width*.644,width-525*scale,width*.39+360*scale);
    const cy = height-659*scale;
    const dpr = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(4200000/(width*height)));
    const top = stage.getBoundingClientRect().top+scrollY;
    layout = {width,height,scale,cx,cy,dpr,top};
    active.resize(layout);
    dirty = false;
  }

  function localPoint(event) {
    const rect = stage.getBoundingClientRect();
    return {x:(event.clientX-rect.left-layout.cx)/layout.scale,
      y:(rect.top+layout.cy-event.clientY)/layout.scale};
  }

  function advance(dt) {
    if (!state.paused) state.time += dt;
    const ease = state.paused || active === fallback ? 1 : 1-Math.exp(-dt/.115);
    if (pointer) {
      const dx = pointer.x-state.x, dy = pointer.y-state.y;
      state.vx += (clamp(dx/110)-state.vx)*ease;
      state.vy += (clamp(dy/110)-state.vy)*ease;
      state.x += dx*ease;
      state.y += dy*ease;
    }
    state.field += ((pointer ? 1 : 0)-state.field)*ease;
    // Conta a partir do momento em que o retrato chega ao topo da janela.
    state.progress = state.paused ? 0 : Math.max(0,clamp((scrollY-layout.top)/layout.height));
    // O desprendimento começa na borda e cresce aos poucos.
    state.shed = .6*(1-Math.exp(-state.time/7));
    if (ripple) {
      const t = (state.time-ripple.start)/1.15;
      state.wave[2] = t;
      state.wave[3] = Math.max(0,1-t)**1.25;
      if (t>=1) ripple = null;
    }
  }

  function draw(now) {
    frame = 0;
    if (!active || !visible || document.hidden || dialog.open) return;
    const dt = lastTime ? Math.min(.06,(now-lastTime)/1000) : 1/60;
    lastTime = now;
    try {
      if (dirty) resize();
      if (!layout) return;
      advance(dt);
      active.draw(state);
    } catch (error) {
      if (active !== three) throw error;
      console.warn('Usando partículas em Canvas 2D.', error);
      three.dispose();
      three = null;
      selectRenderer(null);
    }
    if (!state.paused && (active === three || ripple)) queue();
  }

  function resetField() {
    pointer = ripple = press = null;
    state.field = state.vx = state.vy = state.wave[3] = 0;
  }
  function syncMotion() {
    state.paused = document.documentElement.classList.contains('motion-paused');
    surface.disabled = state.paused;
    if (state.paused) resetField();
    lastTime = 0;
    queue();
  }
  function pulse(point) {
    if (state.paused) return;
    state.wave[0] = point.x;
    state.wave[1] = point.y;
    ripple = {start:state.time};
    queue();
  }

  surface.addEventListener('pointerdown',event => {
    pointer = null;
    press = {x:event.clientX,y:event.clientY};
  });
  surface.addEventListener('pointercancel',() => { press = null; });
  surface.addEventListener('pointermove',event => {
    if (state.paused || event.buttons || event.pointerType === 'touch' || active !== three || !layout) return;
    const point = localPoint(event);
    if (!pointer) { state.x = point.x; state.y = point.y; }
    pointer = point;
  });
  surface.addEventListener('pointerleave',() => { pointer = null; });
  surface.addEventListener('click',event => {
    if (!layout) return;
    // Só dispara a onda em um toque curto ou ativação pelo teclado.
    if (event.detail && press && Math.hypot(event.clientX-press.x,event.clientY-press.y)>7) return;
    pulse(event.detail ? localPoint(event) : {x:0,y:-82});
  });

  canvas.dataset.renderer = 'three';
  try { three = criarCenaThree(canvas); }
  catch (error) { console.warn('Three.js indisponível. Usando partículas em Canvas 2D.',error); }
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault();
    selectRenderer(null);
  });
  canvas.addEventListener('webglcontextrestored',() => selectRenderer(three));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) resetField();
    lastTime = 0;
    queue();
  }).observe(stage);
  const observer = new ResizeObserver(() => { dirty = true; queue(); });
  observer.observe(stage);
  motion.addEventListener('motionchange',syncMotion);
  dialog.addEventListener('close',() => { lastTime = 0; queue(); });
  document.addEventListener('visibilitychange',() => { lastTime = 0; queue(); });
  addEventListener('scroll',() => { pointer = null; },{passive:true});
  syncMotion();
  selectRenderer(three);
}
