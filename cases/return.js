const backToPortfolio = document.querySelector('.case-back');

function portfolioPath(url) {
  return url.pathname.replace(/\/index\.html$/, '/');
}

if (document.referrer && window.history.length > 1) {
  const source = new URL(document.referrer);
  const portfolio = new URL(backToPortfolio.href);

  if (source.origin === portfolio.origin && portfolioPath(source) === portfolioPath(portfolio)) {
    backToPortfolio.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.history.back();
    });
  }
}
