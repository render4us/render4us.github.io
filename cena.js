'use strict';

{
  const top = document.querySelector('.top');
  const motion = document.getElementById('scene-motion');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let manual = null;

  function setMotion() {
    const paused = manual ?? preference.matches;
    document.documentElement.classList.toggle('motion-paused',paused);
    motion.querySelector('span').textContent = paused ? 'Retomar efeitos' : 'Pausar efeitos';
    motion.querySelector('img').src = paused ? 'assets/icons/play.svg' : 'assets/icons/pause.svg';
    motion.dispatchEvent(new Event('motionchange'));
  }
  motion.addEventListener('click',() => {
    manual = !(manual ?? preference.matches);
    setMotion();
  });
  preference.addEventListener('change',() => { manual = null; setMotion(); });
  setMotion();
  motion.hidden = false;

  function setHeader() {
    top.classList.toggle('is-scrolled',scrollY > 14);
  }
  setHeader();
  addEventListener('scroll',setHeader,{passive:true});
}
