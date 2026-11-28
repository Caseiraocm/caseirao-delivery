(() => {
  'use strict';

  const endpoint = 'https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-feedback';
  const menuUrl = new URL(window.location.pathname, window.location.origin).href;
  const categoryLabels = { elogio: 'Elogio', sugestao: 'Sugestão', problema: 'Problema' };
  const dateFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Fortaleza',
    dateStyle: 'short'
  });
  const timeFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Fortaleza',
    timeStyle: 'short'
  });
  const reviewDialog = document.querySelector('#reviewDialog');
  const form = document.querySelector('#reviewForm');
  const credentials = document.querySelector('#reviewCredentials');
  const ratings = document.querySelector('#reviewRatings');
  const reviewStatus = document.querySelector('#reviewStatus');
  const submit = form.querySelector('[type="submit"]');
  const publicReviews = document.querySelector('#publicReviews');
  const openPublicReviews = document.querySelector('#openPublicReviews');
  const reviewList = document.querySelector('#publicReviewList');
  const publicStatus = document.querySelector('#publicReviewStatus');
  const more = document.querySelector('#morePublicReviews');
  let step = 'verify';
  let page = 0;
  let loading = false;
  let reviewSession = 0;

  async function request(action, data = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const url = action ? endpoint : endpoint + '?include_menu=1&page=' + page;
      const options = { signal: controller.signal };
      if (action) {
        options.method = 'POST';
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify({ action, ...data });
      }
      const response = await fetch(url, options).catch(() => {
        throw new Error('Sem resposta do sistema. Confira sua conexão e tente novamente.');
      });
      const result = await response.json().catch(() => {
        throw new Error('O sistema de avaliações está indisponível. Tente novamente.');
      });
      if (action === 'verify' && response.status === 409) {
        throw new Error('Este pedido ainda está em andamento. Volte quando estiver marcado como entregue ou retirado.');
      }
      if (!response.ok) throw new Error(result.error || 'Não foi possível acessar as avaliações.');
      return result;
    } finally {
      clearTimeout(timeout);
    }
  }

  function note(tag, text, className = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function appendReview(review) {
    const card = document.createElement('article');
    card.className = 'publicReviewCard';
    const isMenuReview = review.source === 'menu';
    const average = isMenuReview ? review.rating
      : (review.rating_products + review.rating_quality + review.rating_service) / 3;
    const score = average.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    card.append(note('strong', '★ ' + score + ' de 5', 'publicReviewScore'));
    if (!isMenuReview) card.append(note('small', 'Compra verificada', 'publicReviewVerified'));
    const byline = document.createElement('div');
    byline.className = 'publicReviewByline';
    byline.append(note('strong', review.public_name || 'Cliente anônimo'));
    const submittedAt = new Date(review.created_at || NaN);
    if (Number.isFinite(submittedAt.getTime())) {
      const timestamp = note('time', dateFormat.format(submittedAt) + ' às ' + timeFormat.format(submittedAt));
      timestamp.dateTime = submittedAt.toISOString();
      byline.append(timestamp);
    }
    card.prepend(byline);
    const category = categoryLabels[review.category];
    if (category) card.append(note('small', category));
    if (review.comment) card.append(note('p', review.comment));
    card.append(window.caseiraoReviewThread(review, request));
    reviewList.append(card);
  }

  async function loadReviews() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    publicStatus.textContent = 'Carregando avaliações…';
    try {
      const result = await request(null);
      result.feedback.forEach(appendReview);
      const hasReviews = reviewList.childElementCount > 0;
      reviewList.hidden = !hasReviews;
      openPublicReviews.hidden = !hasReviews;
      publicStatus.textContent = '';
      more.hidden = !result.has_more;
      more.textContent = 'Ver mais avaliações';
      page++;
    } catch {
      openPublicReviews.hidden = false;
      publicStatus.textContent = 'Não foi possível carregar as avaliações.';
      more.hidden = false;
      more.textContent = 'Tentar novamente';
    } finally {
      more.disabled = false;
      loading = false;
    }
  }

  function showStatus(message, isError = false) {
    reviewStatus.textContent = message;
    reviewStatus.toggleAttribute('data-error', isError);
  }

  function showStep(next, message = '') {
    step = next;
    credentials.hidden = next !== 'verify';
    ratings.hidden = next !== 'submit';
    for (const field of form.querySelectorAll('[data-review-step]')) {
      field.disabled = field.dataset.reviewStep !== next;
    }
    showStatus(message);
    submit.hidden = next === 'done';
    submit.textContent = next === 'verify' ? 'Consultar meu pedido' : 'Enviar avaliação';
  }

  function openReview(details) {
    reviewSession++;
    let saved = details;
    if (!saved) {
      try { saved = JSON.parse(localStorage.getItem('caseirao_last_tracking') || '{}'); }
      catch { saved = {}; }
    }
    form.reset();
    form.elements.tracking_code.value = saved?.tracking_code || '';
    form.elements.phone.value = saved?.phone || '';
    submit.disabled = false;
    showStep(details ? 'submit' : 'verify');
    if (!reviewDialog.open) reviewDialog.showModal();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || step === 'done') return;
    const currentSession = reviewSession;
    const data = {
      tracking_code: form.elements.tracking_code.value,
      phone: form.elements.phone.value
    };
    if (step === 'submit') {
      const fields = new FormData(form);
      for (const key of ['rating_products', 'rating_quality', 'rating_service']) data[key] = Number(fields.get(key));
      data.category = fields.get('category') || '';
      data.comment = fields.get('comment');
      data.allow_public = fields.has('allow_public');
      if (data.allow_public) data.public_name = fields.get('public_name');
    }
    submit.disabled = true;
    showStatus(step === 'verify' ? 'Consultando pedido…' : 'Enviando avaliação…');
    try {
      const result = await request(step, data);
      if (currentSession !== reviewSession || !reviewDialog.open) return;
      if (result.already_reviewed) showStep('done', 'Este pedido já foi avaliado. Obrigado pelo feedback!');
      else if (step === 'verify') {
        showStep('submit');
        form.querySelector('[name="rating_products"]').focus();
      } else {
        showStep('done', 'Avaliação enviada ao Caseirão Burger. Obrigado pelo feedback!');
      }
    } catch (error) {
      if (currentSession === reviewSession && reviewDialog.open) showStatus(error.message, true);
    } finally {
      if (currentSession === reviewSession) submit.disabled = false;
    }
  });

  const menuReview = document.querySelector('#menuReviewDialog');
  const menuForm = document.querySelector('#menuReviewForm');
  const menuStatus = document.querySelector('#menuReviewStatus');
  const sendMenuReview = menuForm.querySelector('[type="submit"]');
  let menuRequestId = '';

  document.querySelector('#openCustomerReview').addEventListener('click', () => {
    menuForm.hidden = false;
    menuStatus.textContent = '';
    menuStatus.removeAttribute('data-error');
    menuReview.showModal();
  });

  menuForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (sendMenuReview.disabled) return;

    const fields = new FormData(menuForm);
    menuRequestId ||= crypto.randomUUID();
    sendMenuReview.disabled = true;
    menuStatus.removeAttribute('data-error');
    menuStatus.textContent = 'Enviando avaliação…';
    try {
      await request('submit_menu', {
        request_id: menuRequestId,
        rating: Number(fields.get('rating')),
        comment: fields.get('comment'),
        public_name: fields.get('public_name'),
        website: fields.get('website')
      });
      menuForm.reset();
      menuRequestId = '';
      menuForm.hidden = true;
      menuStatus.textContent = 'Avaliação enviada! Ela será revisada pela equipe do Caseirão.';
      if (menuReview.open) menuReview.querySelector('[data-close-feedback-dialog]').focus();
    } catch (error) {
      menuStatus.textContent = error.message;
      menuStatus.setAttribute('data-error', '');
    } finally {
      sendMenuReview.disabled = false;
    }
  });

  const shareDialog = document.querySelector('#menuShareDialog');
  const shareStatus = document.querySelector('#shareStatus');
  const shareText = 'Olha o cardápio do Caseirão Burger 🍔\n' + menuUrl;
  document.querySelector('#shareMenuWhatsApp').href = 'https://wa.me/?text=' + encodeURIComponent(shareText);
  shareDialog.querySelector('[data-copy-menu]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(menuUrl);
      shareStatus.textContent = 'Link do cardápio copiado.';
    } catch {
      const link = note('a', menuUrl);
      link.href = menuUrl;
      shareStatus.replaceChildren(link);
    }
  });
  document.querySelector('#openMenuShare').addEventListener('click', () => {
    shareStatus.textContent = '';
    shareDialog.showModal();
  });
  for (const button of document.querySelectorAll('[data-close-feedback-dialog]')) {
    button.addEventListener('click', () => button.closest('dialog').close());
  }
  openPublicReviews.addEventListener('click', () => publicReviews.showModal());
  more.addEventListener('click', loadReviews);
  window.caseiraoFeedback = { openReview };
  loadReviews();
})();
