'use strict';

// O som só carrega quando a pessoa liga. Há dois modos:
// - mini: player oficial do Spotify, minimizado. Toca a prévia de 30 segundos,
//   ou a música inteira para quem está conectado ao Spotify.
// - inteira: player oficial do YouTube, que precisa do vídeo visível.
{
  const $ = id => document.getElementById(id);
  const som = $('som'), botao = $('som-botao'), trocar = $('som-trocar'), inteira = $('som-inteira');
  const lista = $('som-lista'), nota = $('som-nota');
  const caixas = {mini:$('som-mini'), inteira:$('som-video')};
  const faixas = [...lista.querySelectorAll('[data-musica]')];
  const carregando = {};
  let modo = 'mini', atual = 0, ligado = false, andou = false, trocouEm = 0;
  let spotify, youtube, youtubePronto = false;

  function carregar(aviso, endereco) {
    return carregando[aviso] ||= new Promise((resolve, reject) => {
      window[aviso] = resolve;
      const script = document.createElement('script');
      script.src = endereco;
      script.onerror = () => { delete carregando[aviso]; script.remove(); reject(new Error(endereco)); };
      document.head.append(script);
    });
  }

  function mostrarNota(...conteudo) {
    nota.replaceChildren(...conteudo);
    nota.hidden = !conteudo.length;
  }

  function arrumar() {
    som.classList.toggle('ligado', ligado);
    for (const [nome, caixa] of Object.entries(caixas)) caixa.hidden = !ligado || nome !== modo;
    trocar.hidden = inteira.hidden = !ligado;
    inteira.textContent = modo === 'mini' ? 'Ouvir inteira' : 'Minimizar';
    botao.setAttribute('aria-pressed', String(ligado));
    botao.querySelector('span').textContent = ligado ? 'Desligar' : 'Ligar som';
    botao.querySelector('img').src = 'assets/icons/' + (ligado ? 'speaker-high' : 'speaker-slash') + '.svg';
    faixas.forEach((faixa,i) => {
      if (i === atual) faixa.setAttribute('aria-current','true');
      else faixa.removeAttribute('aria-current');
    });
  }

  function abrirLista(aberta) {
    lista.hidden = !aberta;
    trocar.setAttribute('aria-expanded', String(aberta));
  }

  const proxima = () => tocar((atual+1) % faixas.length);
  const tocando = sim => som.classList.toggle('tocando', ligado && sim);

  function calar(qual) {
    if (qual !== 'inteira') spotify?.pause();
    if (qual !== 'mini' && youtubePronto) youtube.stopVideo();
    som.classList.remove('tocando');
  }

  async function tocarMini() {
    const uri = 'spotify:track:' + faixas[atual].dataset.musica;
    if (spotify) { spotify.loadUri(uri); spotify.play(); return; }
    const api = await carregar('onSpotifyIframeApiReady','https://open.spotify.com/embed/iframe-api/v1');
    if (!ligado || modo !== 'mini' || spotify) return;
    api.createController($('som-player'), {uri, width:'100%', height:80}, novo => {
      spotify = novo;
      spotify.addListener('ready', () => { if (ligado && modo === 'mini' && !andou) spotify.play(); });
      spotify.addListener('playback_update', ({data:{isPaused, position, duration}}) => {
        if (modo !== 'mini') return;
        tocando(!isPaused);
        // Logo após a troca ainda chegam avisos da música anterior. Eles não contam.
        if (performance.now()-trocouEm < 2500) return;
        if (!isPaused && position > 1000) andou = true;
        if (ligado && andou && duration && (position >= duration-250 || (isPaused && position === 0))) proxima();
      });
    });
  }

  function videoRecusado() {
    const link = document.createElement('a');
    // As gravadoras bloqueiam o endereço numérico da prévia local, mas aceitam localhost.
    const local = location.hostname === '127.0.0.1';
    link.href = local ? location.href.replace('127.0.0.1','localhost') : 'https://www.youtube.com/watch?v=' + faixas[atual].dataset.video;
    link.textContent = local ? 'Abrir pelo endereço localhost' : 'Ouvir no YouTube';
    modo = 'mini';
    calar('inteira');
    arrumar();
    mostrarNota('A versão inteira não toca neste endereço. ', link);
  }

  async function tocarInteira() {
    const videoId = faixas[atual].dataset.video;
    if (youtube) { if (youtubePronto) youtube.loadVideoById(videoId); return; }
    await carregar('onYouTubeIframeAPIReady','https://www.youtube.com/iframe_api');
    if (!ligado || modo !== 'inteira' || youtube) return;
    youtube = new window.YT.Player('som-player-video', {
      host:'https://www.youtube-nocookie.com', videoId, playerVars:{autoplay:1, playsinline:1, rel:0},
      events:{
        onReady:({target}) => {
          youtubePronto = true;
          if (!ligado || modo !== 'inteira') { target.stopVideo(); return; }
          target.setVolume(60);
          if (faixas[atual].dataset.video !== videoId) target.loadVideoById(faixas[atual].dataset.video);
          else target.playVideo();
        },
        onStateChange:({data}) => {
          if (modo !== 'inteira') return;
          tocando(data === window.YT.PlayerState.PLAYING);
          if (data === window.YT.PlayerState.ENDED && ligado) proxima();
        },
        onError:() => { if (ligado && modo === 'inteira') videoRecusado(); }
      }
    });
  }

  async function tocar(i) {
    atual = i;
    andou = false;
    trocouEm = performance.now();
    mostrarNota();
    arrumar();
    try { await (modo === 'mini' ? tocarMini() : tocarInteira()); }
    catch { if (ligado) mostrarNota('Não foi possível abrir o player agora.'); }
  }

  botao.addEventListener('click', () => {
    ligado = !ligado;
    if (ligado) { tocar(atual); return; }
    calar();
    abrirLista(false);
    mostrarNota();
    arrumar();
  });
  inteira.addEventListener('click', () => {
    calar();
    modo = modo === 'mini' ? 'inteira' : 'mini';
    tocar(atual);
  });
  trocar.addEventListener('click', () => abrirLista(lista.hidden));
  faixas.forEach((faixa,i) => faixa.addEventListener('click', () => { abrirLista(false); tocar(i); }));
  som.hidden = false;
}
