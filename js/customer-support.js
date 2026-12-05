'use strict';

window.caseiraoCustomerSupport = (() => {
  const dialog = document.querySelector('#customerSupportDialog');
  const title = dialog.querySelector('h2');
  const messages = dialog.querySelector('.customerSupportMessages');
  const form = dialog.querySelector('#customerSupportComposer');
  const input = form.elements.message;
  const button = form.querySelector('button');
  const feedback = dialog.querySelector('[role="status"]');
  const options = dialog.querySelector('#customerSupportOptions');
  const menuButton = document.querySelector('#menuSupport');
  const closeButton = dialog.querySelector('[data-chat-close]');
  const identification = dialog.querySelector('#customerSupportIdentification');
  const nameInput = identification.elements.customer_name;
  const media = window.caseiraoChatMedia;
  const composer = media.composer(form,input,feedback);
  let startConversation;
  let conversation;
  let menuEntry;
  let guestToken;
  let assistant;
  let assistantActive=false;
  const assistantLog=dialog.querySelector('#orderAssistantLog');
  const assistantChoices=dialog.querySelector('#orderAssistantChoices');
  const trackingMessage = 'Para ver o status, abra Acompanhar pedido no cardápio do Caseirão.';

  function getGuestToken() {
    const key = 'caseirao_chat_guest_v1';
    if (guestToken) return guestToken;
    try { guestToken = localStorage.getItem(key); } catch {}
    if (!/^[a-f0-9]{64}$/.test(guestToken || '')) {
      guestToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte =>
        byte.toString(16).padStart(2, '0')).join('');
      try { localStorage.setItem(key, guestToken); } catch {}
    }
    return guestToken;
  }

  function showMessages(rows, current) {
    const latest = rows.at(-1)?.id || 0;
    if (current.latest === latest) return;
    const atBottom = current.latest == null || messages.scrollHeight - messages.scrollTop - messages.clientHeight < 65;
    current.latest = latest;
    if (!rows.length) {
      const hint = document.createElement('p');
      hint.className = 'supportEmpty';
      hint.textContent = 'Escreva sua dúvida para a equipe do Caseirão.';
      messages.replaceChildren(hint);
      return;
    }
    if (rows.length && messages.firstChild && !messages.firstElementChild?.dataset.messageId) {
      messages.replaceChildren();
    }
    const kept = new Set(rows.map(row => String(row.id)));
    for (const bubble of [...messages.children]) {
      if (!kept.has(bubble.dataset.messageId)) bubble.remove();
    }
    const rendered = new Set([...messages.children].map(bubble => bubble.dataset.messageId));
    for (const row of rows) {
      if (rendered.has(String(row.id))) continue;
      const bubble = document.createElement('div');
      bubble.className = row.actor === 'customer' ? 'supportBubble outgoing' : 'supportBubble';
      const sender = document.createElement('strong');
      sender.textContent = row.actor === 'customer' ? 'Você' : 'Atendente do Caseirão';
      const body = document.createElement('p');
      body.textContent = row.body;
      bubble.dataset.messageId = row.id;
      bubble.append(sender);
      if (!row.attachment_type || row.body !== 'Anexo') bubble.append(body);
      media.render(row, messageId => current.request('caseirao-chat',{
        ...current.credentials,action:'customer_attachment',message_id:messageId,
      }),bubble);
      if (row.actor === 'staff' && row.body === trackingMessage && current.openTracking) {
        const track = document.createElement('button');
        track.type = 'button';
        track.className = 'supportTrackingButton';
        track.textContent = 'Acompanhar pedido';
        track.onclick = current.openTracking;
        bubble.append(track);
      }
      messages.append(bubble);
    }
    if (atBottom) messages.scrollTop = messages.scrollHeight;
  }

  async function sync(current, pending) {
    if (conversation !== current || !dialog.open) return;
    if (pending && current.reading) await current.reading;
    if (conversation !== current || !dialog.open || (!pending && (current.reading || current.sending))) return;
    async function run() {
      try {
        const result = await current.request('caseirao-chat', {
          action: pending ? 'customer_send' : 'customer_read', ...current.credentials,
          ...(pending ? {message:pending.body,request_id:pending.id,attachment:pending.attachment} : {}),
        });
        if (conversation !== current || !dialog.open) return;
        showMessages(result.messages, current);
        if (pending) {
          if (input.value.trim() === pending.body) input.value = '';
          current.pending = null;
          composer.reset();
          messages.scrollTop = messages.scrollHeight;
        }
        if (pending || !current.pending) feedback.textContent = '';
      } catch (error) {
        if (conversation === current && dialog.open && (pending || current.latest == null)) {
          feedback.textContent = error.message || 'Falha no atendimento. Tente novamente.';
        }
      }
    }
    if (pending) return run();
    current.reading = run();
    try { await current.reading; } finally { current.reading = null; }
  }

  function showComposer() {
    if (options) options.hidden = true;
    identification.hidden = true;
    form.hidden = false;
    feedback.hidden = false;
  }

  identification.addEventListener('submit', event => {
    event.preventDefault();
    const name = nameInput.value.trim().replace(/\s+/g,' ');
    if (name.length < 2) {
      nameInput.setCustomValidity('Informe seu nome.');
      nameInput.reportValidity();
      return;
    }
    startConversation?.(name);
    input.focus();
  });
  nameInput.addEventListener('input', () => nameInput.setCustomValidity(''));

  function openHuman(request, order, starter='', openTracking, name) {
    if (!order && !name) {
      if (options) options.hidden = true;
      assistantActive = false;
      assistantLog.hidden = assistantChoices.hidden = messages.hidden = form.hidden = feedback.hidden = true;
      composer.reset(false);
      identification.hidden = false;
      title.textContent = 'Atendimento Caseirão';
      startConversation = chosen => openHuman(request,order,starter,openTracking,chosen);
      if (!dialog.open) dialog.showModal();
      nameInput.focus();
      return;
    }
    startConversation = null;
    showComposer();
    composer.reset();
    assistantActive=false;
    assistantLog.hidden=true;
    assistantChoices.hidden=true;
    messages.hidden=false;
    const credentials = order ? {tracking_code:order.code,phone:order.phone} : {guest_token:getGuestToken(),customer_name:name};
    conversation = {request, credentials, latest:null, openTracking};
    const current = conversation;
    title.textContent = order?.number ? 'Atendimento · Pedido #' + order.number : 'Atendimento Caseirão';
    messages.textContent = 'Carregando conversa…';
    feedback.textContent = '';
    input.value = starter;
    if (starter) feedback.textContent = 'Toque em Enviar para compartilhar sua mensagem com a equipe.';
    button.disabled = false;
    if (!dialog.open) dialog.showModal();
    void sync(current);
    current.timer = setInterval(() => {
      if (!document.hidden) void sync(current);
    }, 4500);
  }

  function openAssistant(request, services) {
    showComposer();
    composer.reset(false);
    assistantActive=true;
    messages.hidden=true;
    assistantLog.hidden=false;
    assistantChoices.hidden=false;
    title.textContent='Assistente de pedidos';
    input.value='';
    feedback.textContent='';
    button.disabled=false;
    if (!assistant) assistant=window.caseiraoOrderAssistant.create({
      host:dialog,log:assistantLog,form,input,feedback,actions:assistantChoices,request,...services,
      onTrack:(receipt,phone)=>{dialog.close();services.onTrack(receipt,phone)},
      onPix:async(...args)=>{
        await services.onPix(...args);
        if (assistantActive&&dialog.open) dialog.close();
      },
      onHuman:(starter,order)=>{
        const linked=order ? {code:order.tracking_code,phone:order.phone} : null;
        openHuman(request,linked,starter,()=>{dialog.close();services.onTrack(order,order?.phone)});
      },
    });
    if (!dialog.open) dialog.showModal();
    assistantLog.scrollTop=assistantLog.scrollHeight;
  }

  function open(request, order, services) {
    if (dialog.open) return;
    clearInterval(conversation?.timer);
    conversation = null;
    if (order || !services) return openHuman(request,order,'',order ? ()=>dialog.close() : undefined);
    if (!options) return openAssistant(request, services);
    menuEntry = {request, services};
    dismissInvite();
    assistantActive = false;
    messages.hidden = true;
    assistantLog.hidden = true;
    assistantChoices.hidden = true;
    form.hidden = true;
    feedback.hidden = true;
    options.hidden = false;
    title.textContent = 'Falar com o Caseirão';
    dialog.showModal();
    options.querySelector('[data-support-mode="assistant"]').focus();
  }

  options?.addEventListener('click', event => {
    const mode = event.target.closest('[data-support-mode]')?.dataset.supportMode;
    if (!mode || !menuEntry) return;
    const {request, services} = menuEntry;
    menuEntry = null;
    if (mode === 'assistant') openAssistant(request, services);
    else openHuman(request);
  });

  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (!options || options.hidden || event.target !== dialog || event.detail === 0) return;
    const {left, top, right, bottom} = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clearInterval(conversation?.timer);
    conversation = null;
    menuEntry = null;
    startConversation = null;
    composer.reset(false);
    assistantActive=false;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (assistantActive) return assistant?.submit(event);
    const current = conversation;
    const body = input.value.trim();
    const file = composer.file;
    if (!current || (!body && !file) || current.sending || composer.recording) return;
    if (!current.pending || current.pending.body !== body || current.pending.file !== file) {
      current.pending = {body,file,id:crypto.randomUUID()};
    }
    current.sending = true;
    composer.setBusy(true);
    button.disabled = true;
    feedback.textContent = 'Enviando…';
    try {
      current.pending.attachment ??= await media.encode(file);
      await sync(current,current.pending);
    } catch (error) {
      if (conversation === current) feedback.textContent = error.message;
    }
    finally {
      if (conversation === current) {
        current.sending = false;
        composer.setBusy(false);
        button.disabled = false;
        input.focus();
      }
    }
  });

  let inviteTimer;

  function dismissInvite() {
    clearTimeout(inviteTimer);
    menuButton?.classList.remove('showSupportInvite');
    window.removeEventListener('scroll', dismissInvite);
  }

  if (menuButton) {
    const inviteKey = 'caseirao_chat_float_seen_v2';
    let firstVisit = true;
    try { firstVisit = sessionStorage.getItem(inviteKey) !== '1'; } catch {}
    if (firstVisit) {
      menuButton.classList.add('showSupportInvite');
      inviteTimer = setTimeout(dismissInvite, 4000);
      window.addEventListener('scroll', dismissInvite, {passive:true});
      try { sessionStorage.setItem(inviteKey, '1'); } catch {}
    }

    const mobileButton = window.matchMedia('(max-width:700px)');
    let gesture;
    let suppressClick = false;

    menuButton.addEventListener('pointerdown', event => {
      if (!mobileButton.matches || !event.isPrimary || event.button !== 0) return;
      const {left, top} = menuButton.getBoundingClientRect();
      suppressClick = false;
      gesture = {id:event.pointerId, x:event.clientX, y:event.clientY, left, top, moved:false};
      menuButton.setPointerCapture(event.pointerId);
    });

    menuButton.addEventListener('pointermove', event => {
      if (gesture?.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.moved && Math.hypot(dx, dy) < 9) return;
      gesture.moved = true;
      dismissInvite();
      const maxX = Math.max(12, window.innerWidth - menuButton.offsetWidth - 12);
      menuButton.dataset.supportSide = 'right';
      menuButton.style.setProperty('--support-x', Math.min(maxX, Math.max(12, gesture.left + dx)) + 'px');
      menuButton.style.setProperty('--support-y', gesture.top + dy + 'px');
      menuButton.classList.add('isSupportDragging');
    });

    function finishDrag(event) {
      if (gesture?.id !== event.pointerId) return;
      if (gesture.moved) {
        const {left, top, width} = menuButton.getBoundingClientRect();
        if (event.type === 'pointerup' && event.clientY >= window.innerHeight - 64) {
          delete menuButton.dataset.supportSide;
          menuButton.style.removeProperty('--support-y');
        } else {
          menuButton.dataset.supportSide = left + width / 2 < window.innerWidth / 2 ? 'left' : 'right';
          menuButton.style.setProperty('--support-y', top + 'px');
        }
        menuButton.style.removeProperty('--support-x');
        menuButton.classList.remove('isSupportDragging');
        suppressClick = true;
      }
      gesture = null;
    }

    menuButton.addEventListener('pointerup', finishDrag);
    menuButton.addEventListener('pointercancel', finishDrag);
    menuButton.addEventListener('lostpointercapture', finishDrag);
    menuButton.addEventListener('click', event => {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  function queueHtml(queue) {
    if (!queue) return '';
    if (!queue.grouped) return '<section class="customerQueue"><strong>Seu pedido está a caminho</strong></section>';
    const remaining = Math.min(29, Math.max(0, Number(queue.ahead) || 0));
    const complete = Math.min(29 - remaining, Math.max(0, Number(queue.completed) || 0));
    const text = remaining === 0 ? 'Seu pedido é o próximo da rota'
      : remaining === 1 ? '1 entrega antes da sua' : remaining + ' entregas antes da sua';
    const shownComplete = Math.min(complete, 2);
    const shownRemaining = Math.min(remaining, 4);
    const steps = [
      ...Array(shownComplete).fill('<span class="queueDot done">✓</span>'),
      ...Array.from({length:shownRemaining}, (_, index) =>
        '<span class="queueDot' + (index === 0 ? ' next' : '') + '"><svg viewBox="0 0 24 24"><path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></span>'),
      ...(remaining > shownRemaining ? ['<span class="queueDot">…</span>'] : []),
      '<span class="queueDot' + (!remaining ? ' next' : '') + '"><svg viewBox="0 0 24 24"><path d="m3 11 9-8 9 8M6 9v11h12V9m-8 11v-6h4v6"/></svg></span>',
    ];
    const destination = shownComplete;
    steps[destination] = '<span class="queueNextStep"><span class="queueBike">🛵</span>' + steps[destination] + '</span>';
    return '<section class="customerQueue" aria-label="Fila da entrega"><small>Fila da entrega</small><strong>' + text +
      '</strong><div class="queueStops" aria-hidden="true">' + steps.join('<span class="queueLine"></span>') +
      '</div><p>A fila atualiza a cada entrega concluída ou mudança na rota.</p></section>';
  }
  return {open,queueHtml};
})();
