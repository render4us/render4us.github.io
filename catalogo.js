'use strict';

{
  const filters = [...document.querySelectorAll('[data-filter]')];
  const labels = new Map(filters.map(button => [button.dataset.filter, button.textContent.trim()]));
  const allTypes = 'todos';
  const query = document.getElementById('project-search');
  const explore = document.getElementById('explore');
  const list = document.getElementById('project-list');
  const filterStatus = document.getElementById('filter-status');
  const emptyState = document.getElementById('empty-projects');
  const dialog = document.getElementById('project-dialog');
  const closeDialog = dialog.querySelector('button');
  const dialogAction = document.getElementById('dialog-link');
  const dialogCategory = document.getElementById('dialog-category');
  const dialogSubtitle = document.getElementById('dialog-subtitle');
  const dialogTitle = document.getElementById('dialog-title');
  const dialogBody = document.getElementById('dialog-body');
  const dialogCover = document.getElementById('dialog-cover');
  const dialogTec = document.getElementById('dialog-tec');
  const dialogContact = document.getElementById('dialog-contact');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const caseSlugs = ['roxo-ai', 'lembrebem', 'lumen-lab', 'redefy'];
  const caseRoot = new URL('cases/', location.href);
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

  const projects = [...list.querySelectorAll('.project')].map(card => {
    const content = card.querySelector('.project-content');
    const title = content.querySelector('h4').textContent.trim();
    const subtitle = content.querySelector('h4 + p').textContent.trim();
    const badge = content.querySelector('.badge');
    const category = [...badge.childNodes].map(part => part.textContent.trim()).filter(Boolean).join(' · ');
    const description = content.querySelector('template').content.textContent.trim();
    const {role = '', audience = '', tec = '', capa = 'Imagem', type} = card.dataset;
    const slug = card.id.replace(/^projeto-/, '');
    const caseHref = card.dataset.case || (caseSlugs.includes(slug) ? 'cases/' + slug + '/index.html' : '');
    const link = card.querySelector('.project-external');
    if (tec) {
      const tools = document.createElement('p');
      tools.className = 'project-tec';
      tools.textContent = tec.split(', ').slice(0, 3).join(' · ');
      content.append(tools);
    }
    return {
      card, slug, experimento:card.hasAttribute('data-experimento'), title, subtitle, category, description, role, audience, tec, capa, link, caseHref, type,
      button: card.querySelector('[data-project]'),
      searchText: normalize([title, subtitle, category, description, role, audience, tec, labels.get(type), link?.textContent, link?.hostname].join(' '))
    };
  });

  // Cada filtro mostra quantos projetos tem; cada grupo, quantos estão visíveis.
  for (const filter of filters) {
    const total = document.createElement('span');
    total.textContent = projects.filter(({type}) => filter.dataset.filter === allTypes || type === filter.dataset.filter).length;
    filter.append(' ', total);
  }
  const groups = [...list.querySelectorAll('[data-group]')].map(heading => {
    const total = document.createElement('span');
    heading.append(' ', total);
    return {heading, total, type:heading.dataset.group};
  });

  function actionButton(text, className = 'text-button') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    return button;
  }

  const resetAll = actionButton('Limpar busca e filtros', 'text-button filter-reset');
  const resultBar = document.createElement('div');
  resultBar.className = 'project-resultbar';
  filterStatus.before(resultBar);
  resultBar.append(filterStatus, resetAll);

  // The no-results panel contains its own recovery actions.
  if (emptyState.tagName === 'P') {
    const panel = document.createElement('div');
    panel.id = emptyState.id;
    panel.className = emptyState.className;
    emptyState.replaceWith(panel);
  }
  const emptyPanel = document.getElementById('empty-projects');
  const emptyMessage = document.createElement('p');
  const emptyActions = document.createElement('div');
  emptyActions.className = 'empty-actions';
  const clearSearch = actionButton('Limpar busca', 'button outline');
  const allCategories = actionButton('Buscar em todas as categorias', 'button outline');
  emptyActions.append(clearSearch, allCategories);
  emptyPanel.replaceChildren(emptyMessage, emptyActions);

  // Os experimentos ficam recolhidos até a pessoa pedir, buscar ou filtrar.
  const maisProjetos = document.getElementById('projects-more');
  const totalExperimentos = projects.filter(({experimento}) => experimento).length;
  let experimentosAbertos = false;
  let activeType = allTypes;
  let lastCount;
  let lastSearch;
  let feedback;
  let opener;
  let scrollBeforeDialog = 0;

  function writeSearchState() {
    const url = new URL(location.href);
    const term = query.value.trim();
    if (term) url.searchParams.set('q', term);
    else url.searchParams.delete('q');
    if (activeType !== allTypes) url.searchParams.set('categoria', activeType);
    else url.searchParams.delete('categoria');
    if (url.href === location.href) return;
    try {
      history.replaceState(history.state, '', url);
      lastSearch = location.search;
    } catch {
      // Some local file viewers do not allow URL changes.
    }
  }

  function readSearchState() {
    lastSearch = location.search;
    const params = new URLSearchParams(lastSearch);
    const selectedType = params.get('categoria');
    activeType = labels.has(selectedType) ? selectedType : allTypes;
    query.value = params.get('q') || '';
    updateProjects();
  }

  function updateProjects(announceChange = false) {
    const term = query.value.trim();
    const words = normalize(term).split(/\s+/).filter(Boolean);
    const isFiltered = activeType !== allTypes;
    let count = 0;
    const visible = new Map();
    const recolher = !experimentosAbertos && !isFiltered && !words.length;
    for (const {card, type, experimento, searchText} of projects) {
      const relevant = (!isFiltered || type === activeType) &&
        words.every(word => searchText.includes(word)) && !(recolher && experimento);
      card.hidden = !relevant;
      if (!relevant) continue;
      count++;
      const grupo = experimento ? 'experimentos' : type;
      visible.set(grupo, (visible.get(grupo) || 0) + 1);
    }
    for (const {heading, total, type} of groups) {
      heading.hidden = isFiltered || !visible.has(type);
      total.textContent = visible.get(type) || 0;
    }
    for (const button of filters) {
      const active = button.dataset.filter === activeType;
      button.setAttribute('aria-pressed', String(active));
      // No celular os filtros rolam de lado; mantém o escolhido à vista.
      if (active) button.parentElement.scrollLeft = button.offsetLeft - button.parentElement.offsetLeft - 16;
    }
    resultBar.classList.toggle('is-idle', !term && !isFiltered);
    maisProjetos.hidden = !recolher;
    emptyPanel.hidden = count !== 0;
    if (!count) {
      const termLabel = term ? ' para “' + term + '”' : '';
      const typeLabel = isFiltered ? ' em ' + labels.get(activeType) : '';
      emptyMessage.textContent = 'Nenhum resultado' + termLabel + typeLabel + '.';
      clearSearch.hidden = !term;
      allCategories.hidden = !isFiltered;
    }
    const countLabel = count === 1 ? '1 projeto' : count + ' projetos';
    if (filterStatus.textContent !== countLabel) filterStatus.textContent = countLabel;
    if (announceChange && lastCount !== count && !motion.matches &&
        !document.documentElement.classList.contains('motion-paused') && filterStatus.animate) {
      feedback?.cancel();
      feedback = filterStatus.animate([{opacity:.55, transform:'translateY(2px)'}, {opacity:1, transform:'translateY(0)'}],
        {duration:160, easing:'ease-out'});
    }
    lastCount = count;
  }

  function updateFromInteraction() {
    updateProjects(true);
    writeSearchState();
  }

  function resetSearch({clearType, clearTerm}) {
    if (clearType) activeType = allTypes;
    if (clearTerm) query.value = '';
    updateFromInteraction();
    query.focus({preventScroll:true});
  }

  for (const filter of filters) {
    filter.addEventListener('click', () => {
      activeType = filter.dataset.filter;
      updateFromInteraction();
    });
  }
  query.addEventListener('input', updateFromInteraction);
  maisProjetos.textContent = 'Ver também ' + totalExperimentos + ' experimentos e protótipos';
  maisProjetos.addEventListener('click', () => {
    experimentosAbertos = true;
    updateProjects();
    projects.find(({experimento}) => experimento)?.button.focus({preventScroll:true});
  });
  resetAll.addEventListener('click', () => resetSearch({clearType:true, clearTerm:true}));
  clearSearch.addEventListener('click', () => resetSearch({clearTerm:true}));
  allCategories.addEventListener('click', () => resetSearch({clearType:true}));
  for (const shortcut of document.querySelectorAll('a[data-busca]')) {
    shortcut.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      activeType = allTypes;
      query.value = shortcut.dataset.busca;
      updateFromInteraction();
      document.getElementById('projetos').scrollIntoView();
      query.focus({preventScroll:true});
    });
  }
  explore.hidden = false;
  readSearchState();
  addEventListener('popstate', () => {
    if (location.search !== lastSearch) readSearchState();
  });

  function externalLabel(link) {
    if (!link) return '';
    if (link.hostname === 'apps.apple.com') return 'Ver na App Store';
    if (link.hostname === 'github.com') return 'Ver no GitHub';
    return 'Visitar site';
  }

  for (const {link, title} of projects) {
    if (!link) continue;
    link.title = externalLabel(link);
    link.setAttribute('aria-label', link.title + ' · ' + title);
  }

  if (typeof dialog.showModal === 'function') {
    const dialogMeta = document.createElement('dl');
    dialogMeta.className = 'dialog-meta';
    dialogSubtitle.after(dialogMeta);

    const dialogActions = document.createElement('div');
    dialogActions.className = 'dialog-actions';
    dialogAction.before(dialogActions);
    const caseAction = document.createElement('a');
    caseAction.className = 'button primary';
    caseAction.textContent = 'Ler estudo de caso';
    dialogActions.append(caseAction, dialogAction, dialogContact);

    function showProject(project, trigger) {
      if (dialog.open) return;
      const {slug, title, subtitle, category, description, role, audience, tec, capa, link, caseHref, type} = project;
      opener = trigger;
      scrollBeforeDialog = scrollY;
      dialogCategory.textContent = category;
      dialogTitle.textContent = title;
      dialogSubtitle.textContent = subtitle;
      dialogBody.textContent = description;
      // Uma imagem nova a cada ficha evita mostrar a anterior enquanto carrega.
      const cover = new Image(1200, 750);
      cover.alt = capa + ' do projeto ' + title;
      cover.src = 'assets/projetos/' + slug + '.webp';
      dialogCover.replaceChildren(cover);
      dialogTec.replaceChildren(...tec.split(', ').filter(Boolean).map(name => {
        const item = document.createElement('li');
        item.textContent = name;
        return item;
      }));
      const terms = [];
      for (const [label, value] of [['Meu papel', role], ['Para quem', audience]]) {
        if (!value) continue;
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        terms.push(term, detail);
      }
      dialogMeta.replaceChildren(...terms);
      dialogMeta.hidden = !terms.length;
      caseAction.hidden = !caseHref;
      if (caseHref) caseAction.href = caseHref;
      else caseAction.removeAttribute('href');
      dialogAction.hidden = !link;
      dialogAction.className = 'button ' + (caseHref ? 'outline' : 'primary');
      if (link) {
        dialogAction.href = link.href;
        dialogAction.textContent = externalLabel(link);
      } else {
        dialogAction.removeAttribute('href');
      }
      const pedido = {apps:'Quero um app assim', lojas:'Quero um projeto assim'}[type] || 'Quero um sistema assim';
      const contact = new URL(dialogContact.href);
      contact.search = '?text=' + encodeURIComponent(
        'Olá, Vítor! Vi o projeto ' + title + ' no seu portfólio e ' + pedido.toLowerCase() + '.');
      dialogContact.textContent = pedido;
      dialogContact.href = contact.href;
      dialogContact.className = 'button ' + (caseHref || link ? 'outline' : 'primary');
      // O diálogo devolve o foco ao elemento ativo na abertura.
      trigger.focus({preventScroll:true});
      dialog.showModal();
      dialog.scrollTop = 0;
      closeDialog.focus({preventScroll:true});
    }

    for (const project of projects) {
      const {button, title, card} = project;
      button.id ||= card.id + '-ficha';
      button.hidden = false;
      button.setAttribute('aria-label', 'Abrir ficha de ' + title);
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => showProject(project, button));
    }
    // Links de outras seções abrem a ficha; sem JavaScript, levam ao card.
    document.addEventListener('click', event => {
      const anchor = event.target.closest('a[data-ficha]');
      if (!anchor || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const project = projects.find(({slug}) => slug === anchor.dataset.ficha);
      if (!project) return;
      event.preventDefault();
      showProject(project, anchor);
    });
    dialog.addEventListener('close', () => {
      if (document.activeElement === document.body && opener && !opener.closest('[hidden]')) {
        opener.focus({preventScroll:true});
      }
    });
  }

  const caseLinks = [...document.querySelectorAll('a[href]')]
    .filter(link => link.href.startsWith(caseRoot.href));
  for (const [index, link] of caseLinks.entries()) {
    link.id ||= 'caso-atalho-' + (index + 1);
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return;
    const anchor = event.target.closest('a[href]');
    if (!anchor || (anchor.target && anchor.target !== '_self')) return;
    const url = new URL(anchor.href);
    if (url.origin !== caseRoot.origin || !url.pathname.startsWith(caseRoot.pathname)) return;
    const fromDialog = dialog.open;
    const trigger = fromDialog ? opener : anchor;
    try {
      history.replaceState({...history.state, portfolioReturn:{
        top:fromDialog ? scrollBeforeDialog : scrollY,
        focus:trigger?.id, term:query.value, type:activeType
      }}, '');
    } catch {
      // Browser-native history still applies to the case page.
    }
    if (fromDialog) dialog.close();
  });

  addEventListener('pageshow', () => {
    const saved = history.state?.portfolioReturn;
    if (!saved) return;
    query.value = saved.term;
    activeType = labels.has(saved.type) ? saved.type : allTypes;
    updateProjects();
    requestAnimationFrame(() => {
      const target = document.getElementById(saved.focus);
      if (target && !target.closest('[hidden]')) target.focus({preventScroll:true});
      window.scrollTo({top:saved.top, behavior:'instant'});
    });
    try {
      const state = {...history.state};
      delete state.portfolioReturn;
      history.replaceState(state, '');
    } catch {
      // Browser-native restoration remains available.
    }
  });
}
