'use strict';

// Entrada dos elementos, contagem dos números e seção atual no menu.
{
  const raiz = document.documentElement;
  const reduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const parado = () => reduzido.matches || raiz.classList.contains('motion-paused');
  const curva = 'cubic-bezier(.2,.7,.2,1)';
  const entradas = {
    titulo:{quadros:[{opacity:0, clipPath:'inset(-10% -5% 100%)', transform:'translateY(.4em)'}, {opacity:1, clipPath:'inset(-10% -5% -25%)', transform:'none'}], duracao:900},
    sobe:{quadros:[{opacity:0, transform:'translateY(26px)'}, {opacity:1, transform:'none'}], duracao:700},
    revela:{quadros:[{opacity:0, clipPath:'inset(12% 8% 12% 8% round 1rem)', transform:'scale(1.04)'}, {opacity:1, clipPath:'inset(0% 0% 0% 0% round .75rem)', transform:'none'}], duracao:850}
  };
  const alvos = {
    titulo:'main h2',
    revela:'.front-shots a, .case-shots figure, .book-cover',
    sobe:`.section-head p, .case-card, .case-followup, .front-text, .skill, .project-group, .project,
      .life-lead, .life-text > *, .timeline li, .stores-live, .credentials > div, .book-quote, .book-text > p, .book-text > a,
      .writing-part, .idea-grid article, .readings li, .contact-text p, .contact-actions > *, .contact-links,
      .case-context p, .case-steps li, .case-decisions li, .case-evidence, .case-invite, .case-related li`
  };
  const ativas = new Set();

  if ('IntersectionObserver' in window && Element.prototype.animate) {
    for (const [tipo, seletor] of Object.entries(alvos)) {
      for (const alvo of document.querySelectorAll(seletor)) {
        // Um elemento dentro de outro já animado entra junto com ele.
        if (!alvo.parentElement.closest('[data-anima]')) alvo.dataset.anima ||= tipo;
      }
    }
    const vigia = new IntersectionObserver(lista => {
      let ordem = 0;
      for (const {target, isIntersecting} of lista) {
        if (!isIntersecting) continue;
        vigia.unobserve(target);
        const {quadros, duracao} = entradas[target.dataset.anima];
        target.removeAttribute('data-anima');
        if (parado()) continue;
        const animacao = target.animate(quadros, {duration:duracao, easing:curva, delay:Math.min(ordem++, 6)*75, fill:'backwards'});
        ativas.add(animacao);
        animacao.finished.catch(() => {}).finally(() => ativas.delete(animacao));
      }
    }, {rootMargin:'0px 0px -7%'});
    document.querySelectorAll('[data-anima]').forEach(alvo => vigia.observe(alvo));
    raiz.classList.add('anima');
    document.getElementById('scene-motion')?.addEventListener('motionchange', () => {
      if (parado()) for (const animacao of ativas) animacao.finish();
    });

    // Os números da abertura contam até o valor escrito na página.
    const contador = new IntersectionObserver(lista => {
      for (const {target, isIntersecting} of lista) {
        if (!isIntersecting) continue;
        contador.unobserve(target);
        const final = target.textContent;
        const [, numero, resto] = final.match(/^([\d,]+)(.*)$/) || [];
        if (!numero || parado()) continue;
        const casas = (numero.split(',')[1] || '').length;
        const valor = Number(numero.replace(',', '.'));
        const inicio = performance.now();
        const passo = agora => {
          const t = Math.min(1, (agora-inicio)/1100);
          if (t === 1 || parado()) { target.textContent = final; return; }
          target.textContent = (valor*(1-(1-t)**3)).toFixed(casas).replace('.', ',') + resto;
          requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
      }
    }, {threshold:.6});
    document.querySelectorAll('.stat strong').forEach(numero => contador.observe(numero));

    // Marca a seção que está no meio da janela.
    const links = [...document.querySelectorAll('.trilho a, .top nav a')].filter(link => link.getAttribute('href').startsWith('#'));
    const secoes = new Set(links.map(link => document.querySelector(link.getAttribute('href'))));
    const atual = new IntersectionObserver(lista => {
      for (const {target, isIntersecting} of lista) {
        if (!isIntersecting) continue;
        for (const link of links) {
          if (link.getAttribute('href') === '#' + target.id) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        }
      }
    }, {rootMargin:'-45% 0px -54%'});
    secoes.forEach(secao => secao && atual.observe(secao));
  }
}
