(() => {
  'use strict';

  const endpoint = 'https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-feedback';
  const menuUrl = new URL(window.location.pathname, window.location.origin).href;
  const categoryLabels = { elogio: 'Elogio', sugestao: 'Sugestão', problema: 'Problema' };
  const reviewDialog = document.querySelector('#reviewDialog');
  const form = document.querySelector('#reviewForm');
  const credentials = document.querySelector('#reviewCredentials');
  const ratings = document.querySelector('#reviewRatings');
  const reviewStatus = document.querySelector('#reviewStatus');
  const submit = form.querySelector('[type="submit"]');
  const reviewList = document.querySelector('#publicReviewList');
  const publicStatus = document.querySelector('#publicReviewStatus');
  const more = document.querySelector('#morePublicReviews');
  let step = 'verify';
  let page = 0;
  let loading = false;
  let reviewSession = 0;

  async function request(action, data = {}) {
    const response = action
      ? await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...data })
      })
      : await fetch(endpoint + '?page=' + page);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Não foi possível acessar as avaliações.');
    return result;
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
    const average = ([review.rating_products, review.rating_quality, review.rating_service]
      .reduce((total, rating) => total + Number(rating), 0) / 3);
    const score = average.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    card.append(
      note('strong', '★ ' + score + ' de 5', 'publicReviewScore'),
      note('small', 'Compra verificada', 'publicReviewVerified')
    );
    const category = categoryLabels[review.category];
    if (category) card.append(note('small', category));
    if (review.comment) card.append(note('p', review.comment));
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
      publicStatus.textContent = reviewList.childElementCount ? '' : 'Ainda não há avaliações publicadas.';
      more.hidden = !result.has_more;
      more.textContent = 'Ver mais avaliações';
      page++;
    } catch {
      publicStatus.textContent = 'Não foi possível carregar as avaliações.';
      more.hidden = false;
      more.textContent = 'Tentar novamente';
    } finally {
      more.disabled = false;
      loading = false;
    }
  }

  function showStep(next, message = '') {
    step = next;
    credentials.hidden = next !== 'verify';
    ratings.hidden = next !== 'submit';
    for (const field of form.querySelectorAll('[data-review-step]')) {
      field.disabled = field.dataset.reviewStep !== next;
    }
    reviewStatus.textContent = message;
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
    }
    submit.disabled = true;
    reviewStatus.textContent = step === 'verify' ? 'Consultando pedido…' : 'Enviando avaliação…';
    try {
      const result = await request(step, data);
      if (currentSession !== reviewSession || !reviewDialog.open) return;
      if (result.already_reviewed) showStep('done', 'Este pedido já foi avaliado. Obrigado pelo feedback!');
      else if (step === 'verify') {
        showStep('submit');
        form.querySelector('[name="rating_products"]').focus();
      } else {
        showStep('done', 'Avaliação recebida. Obrigado pelo feedback!');
      }
    } catch (error) {
      if (currentSession === reviewSession && reviewDialog.open) reviewStatus.textContent = error.message;
    } finally {
      if (currentSession === reviewSession) submit.disabled = false;
    }
  });

  const shareDialog = document.querySelector('#instagramShareDialog');
  const shareStatus = document.querySelector('#shareStatus');
  const shareText = 'Olha o cardápio do Caseirão Burger 🍔\n' + menuUrl;
  document.querySelector('#shareMenuWhatsApp').href = 'https://wa.me/?text=' + encodeURIComponent(shareText);
  for (const button of document.querySelectorAll('[data-copy-menu]')) {
    button.addEventListener('click', async () => {
      const status = button.closest('dialog') ? shareStatus : document.querySelector('#menuShareStatus');
      try {
        await navigator.clipboard.writeText(menuUrl);
        status.textContent = 'Link do cardápio copiado.';
      } catch {
        status.replaceChildren(note('span', 'Link do cardápio '));
        const link = document.createElement('a');
        link.href = menuUrl;
        link.textContent = menuUrl;
        status.append(link);
      }
    });
  }
  document.querySelector('#shareMenuInstagram').addEventListener('click', () => {
    shareStatus.textContent = '';
    shareDialog.showModal();
  });
  for (const button of document.querySelectorAll('[data-close-feedback-dialog]')) {
    button.addEventListener('click', () => button.closest('dialog').close());
  }
  document.querySelector('#openCustomerReview').addEventListener('click', () => openReview());
  more.addEventListener('click', loadReviews);
  window.caseiraoFeedback = { openReview };
  loadReviews();
})();
