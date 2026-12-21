(() => {
  'use strict';

  const endpoint = document.currentScript?.dataset.fiscalEndpoint || 'https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-nfce-emitir';

  async function sendFiscal(endpoint, payload) {
    async function send(body) {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      return { response, data: await response.json() };
    }
    const body = { ...payload };
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await send(body);
      if (result.data.status === 'detalhe_cartao' && !body.card_mode) {
        const chosen = window.prompt('Digite 1 para crédito ou 2 para débito.')?.trim();
        if (chosen !== '1' && chosen !== '2') return result;
        body.card_mode = chosen === '1' ? 'credito_pos' : 'debito_pos';
        continue;
      }
      if (result.data.status === 'detalhe_entrega' && !body.confirm_delivery_dispatch) {
        const customer = result.data.cpf_cadastrado ? undefined : window.prompt('CPF do cliente para a NFC-e de entrega.')?.trim();
        if (!result.data.cpf_cadastrado && !customer) return result;
        const carrierName = result.data.carrier_name || window.prompt('Nome completo do entregador.')?.trim();
        if (!carrierName) return result;
        const carrier = result.data.carrier_cpf || window.prompt('CPF do entregador.')?.trim();
        if (!carrier || !window.confirm('Emitir NFC-e de entrega agora? Total R$ ' +
          result.data.total + ', com R$ ' + result.data.frete + ' de frete. Confirme os dados da entrega, o recebimento e que não há nota emitida por fora.')) return result;
        Object.assign(body, { recipient_cpf: customer, carrier_cpf: carrier,
          carrier_name: carrierName, confirm_delivery_dispatch: true });
        continue;
      }
      return result;
    }
    throw new Error('Não foi possível concluir a solicitação fiscal.');
  }


  const fiscalReturns = new Map();
  const persistedFiscal = new Map();
  const moneyBR = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fiscalDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' });

  function fiscalButton(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }

  function fiscalPayment(order) {
    if (order.payment === 'Cartão') {
      return { credito_pos: 'Cartão de crédito', debito_pos: 'Cartão de débito' }[order.card_received_mode] || 'Cartão';
    }
    return order.payment || 'Pagamento não informado';
  }

  function fiscalOrderInCurrentPeriod(order, now = Date.now()) {
    const created = Date.parse(order.created_at);
    if (!Number.isFinite(created)) return false;
    const shiftOffset = 6 * 60 * 60 * 1000;
    return fiscalDay.format(created) === fiscalDay.format(now) ||
      fiscalDay.format(created - shiftOffset) === fiscalDay.format(now - shiftOffset);
  }

  function fiscalAuthorized(id) {
    const status = fiscalReturns.get(String(id))?.status;
    if (status) return status === 'autorizado';
    if (persistedFiscal.get(String(id))?.status === 'autorizado') return true;
    try { return sessionStorage.getItem('caseirao-nfce-authorized:' + id) === '1'; }
    catch { return false; }
  }

  function fiscalNotice(order, now) {
    if (!order?.id || fiscalAuthorized(order.id) || !fiscalOrderInCurrentPeriod(order, now) || fiscalPending(order)) return '';
    return order.type === 'delivery' ? 'NFC-e · conferir antes da saída' : 'NFC-e · conferir e emitir';
  }

  function fiscalPending(order) {
    if (!['delivery', 'counter', 'pickup', 'local'].includes(order.type)) return 'Tipo de pedido fora do fluxo fiscal.';
    if (!fiscalOrderInCurrentPeriod(order)) return 'Pedido fora do dia ou do expediente atual.';
    const paid = order.payment_status === (order.payment === 'Cartão Caseirão' ? 'on_account' : 'confirmed');
    if (order.type === 'delivery') {
      const receivedOnMachine = order.card_delivery_switch && paid;
      if (['em_rota', 'entregue'].includes(order.status) && !receivedOnMachine) {
        return 'Pedido já saiu. Consulte a nota, se emitida. A emissão pelo fluxo atual fica bloqueada.';
      }
      if (order.status !== 'pronto' && !(receivedOnMachine && ['em_rota','entregue'].includes(order.status))) return 'Aguardando o pedido ficar pronto.';
      if (order.card_delivery_switch && !paid) return 'Confirme o recebimento na maquininha antes de emitir.';
      if (['Pix', 'Misto', 'Cartão online crédito', 'Cartão online débito', 'Cartão Caseirão'].includes(order.payment) && !paid) return 'Aguardando confirmação do pagamento.';
    } else if (order.status !== 'entregue' || !paid) {
      return 'Aguardando a finalização e a confirmação do pagamento.';
    }
    return '';
  }

  function openFiscalOrder(order, initialAction) {
    const id = String(order?.id || '');
    if (!id || order.status === 'cancelado') return;
    const active = document.querySelector('dialog[data-fiscal-order]');
    if (active) return active.focus();

    const dialog = document.createElement('dialog');
    dialog.dataset.fiscalOrder = id;
    dialog.setAttribute('aria-label', 'NFC-e do pedido');
    dialog.style.cssText = 'width:min(94vw,560px);max-height:85vh;overflow:auto;border:1px solid #ddd;border-radius:12px;padding:16px;background:white;color:#21150f';
    const title = document.createElement('h2');
    title.textContent = 'NFC-e · Pedido #' + (order.order_number || 'selecionado');
    const payment = document.createElement('p');
    payment.textContent = fiscalPayment(order) + ' · ' + moneyBR.format(Number(order.total || 0));
    const cardField = document.createElement('label');
    cardField.textContent = 'Cartão recebido ';
    const cardMode = document.createElement('select');
    cardMode.append(new Option('Selecione a modalidade', ''), new Option('Cartão de crédito', 'credito_pos'),
      new Option('Cartão de débito', 'debito_pos'));
    const hasRecordedMode = ['credito_pos', 'debito_pos'].includes(order.card_received_mode);
    cardMode.value = hasRecordedMode ? order.card_received_mode : '';
    cardField.append(cardMode);
    cardField.hidden = order.payment !== 'Cartão';
    // Os dados de entrega são carregados pela conferência fiscal autenticada.
    const deliveryBox = document.createElement('section');
    deliveryBox.hidden = true;
    deliveryBox.style.cssText = 'border:1px solid #ddd;border-radius:8px;padding:12px;margin:8px 0';
    const deliveryTitle = document.createElement('h3');
    deliveryTitle.textContent = 'Dados da entrega';
    function deliveryField(label, placeholder, inputMode) {
      const wrap = document.createElement('label');
      wrap.style.cssText = 'display:block;margin:8px 0';
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'input';
      input.placeholder = placeholder;
      input.autocomplete = 'off';
      if (inputMode) input.inputMode = inputMode;
      wrap.append(label, input);
      deliveryBox.append(wrap);
      return input;
    }
    deliveryBox.append(deliveryTitle);
    const recipientName = document.createElement('p');
    deliveryBox.append(recipientName);
    const recipientCpf = deliveryField('CPF do cliente', '000.000.000-00', 'numeric');
    const carrierName = deliveryField('Nome do entregador', 'Nome completo');
    const carrierCpf = deliveryField('CPF do entregador', '000.000.000-00', 'numeric');
    carrierName.addEventListener('input', () => {
      if (carrierCpf.dataset.assignedCpf === 'true') {
        carrierCpf.value = '';
        delete carrierCpf.dataset.assignedCpf;
      }
    });
    carrierCpf.addEventListener('input', () => { delete carrierCpf.dataset.assignedCpf; });
    function validDocument(value) {
      const cpf = String(value || '').replace(/\D/g, '');
      if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
      return [9, 10].every(size => {
        const sum = [...cpf.slice(0, size)].reduce((n, digit, index) => n + Number(digit) * (size + 1 - index), 0);
        return (sum * 10 % 11) % 10 === Number(cpf[size]);
      });
    }
    function deliveryComplete() {
      return order.type !== 'delivery' || (!deliveryBox.hidden && validDocument(recipientCpf.value) &&
        carrierName.value.trim().length >= 2 && carrierName.value.trim().length <= 60 && validDocument(carrierCpf.value));
    }
    const paymentShortcut = fiscalButton('Conferir pagamento', () => {
      if (typeof window.caseiraoOpenPayment !== 'function') {
        feedback.textContent = 'Abra a opção Receber no pedido para conferir o pagamento.';
        return;
      }
      dialog.close();
      void window.caseiraoOpenPayment(id, fresh => openFiscalOrder(fresh));
    });
    const splitBox = document.createElement('section');
    splitBox.hidden = true;
    splitBox.style.cssText = 'border:1px solid #ddd;border-radius:8px;padding:12px;margin:8px 0';
    const splitRows = document.createElement('div');
    const splitBalance = document.createElement('p');
    splitBalance.setAttribute('role', 'status');
    const splitConfirm = document.createElement('input');
    splitConfirm.type = 'checkbox';
    const splitLabel = document.createElement('label');
    splitLabel.append(splitConfirm, ' Confirmo que estes valores foram recebidos.');
    const splitMethods = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito'];
    const totalCents = Math.round(Number(order.total || 0) * 100);
    let splitEditing = false;
    let splitSave;
    function parseAmount(value) {
      const match = /^(\d{1,9})(?:[,.](\d{1,2}))?$/.exec(value.trim());
      return match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : NaN;
    }
    function readSplit() {
      return [...splitRows.children].map(row => ({
        method: row.querySelector('select').value,
        amount_cents: parseAmount(row.querySelector('input').value)
      }));
    }
    function updateSplit() {
      const rows = readSplit();
      const sum = rows.reduce((n, row) => n + (Number.isFinite(row.amount_cents) ? row.amount_cents : 0), 0);
      const valid = rows.length >= 2 && rows.length <= 4 &&
        rows.every(row => Number.isSafeInteger(row.amount_cents) && row.amount_cents > 0) &&
        new Set(rows.map(row => row.method)).size === rows.length && sum === totalCents;
      splitBalance.textContent = 'Distribuído ' + moneyBR.format(sum / 100) +
        ' · Diferença ' + moneyBR.format((totalCents - sum) / 100);
      if (splitSave) splitSave.disabled = !valid || !splitConfirm.checked || busy;
    }
    function addSplitRow(method, amount) {
      if (splitRows.children.length >= 4) return;
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0';
      const select = document.createElement('select');
      splitMethods.forEach(name => select.append(new Option(name, name)));
      select.value = method || splitMethods.find(name => !readSplit().some(r => r.method === name)) || 'Pix';
      const input = document.createElement('input');
      input.inputMode = 'decimal';
      input.placeholder = 'Valor em R$';
      input.setAttribute('aria-label', 'Valor desta forma de pagamento');
      if (Number.isSafeInteger(amount)) input.value = (amount / 100).toFixed(2).replace('.', ',');
      const remove = fiscalButton('Remover', () => {
        if (splitRows.children.length <= 2) return;
        row.remove();
        splitConfirm.checked = false;
        updateSplit();
      });
      row.append(select, input, remove);
      row.addEventListener('input', () => { splitConfirm.checked = false; updateSplit(); });
      row.addEventListener('change', () => { splitConfirm.checked = false; updateSplit(); });
      splitRows.append(row);
      updateSplit();
    }
    const splitToggle = fiscalButton('Registrar pagamento misto', async () => {
      if (busy) return;
      splitEditing = !splitEditing;
      splitBox.hidden = !splitEditing;
      splitToggle.textContent = splitEditing ? 'Fechar divisão' : 'Registrar pagamento misto';
      checked = false;
      syncButtons();
      if (!splitEditing || splitRows.children.length) return;
      if (order.payment === 'Misto') {
        pin ||= sessionStorage.getItem('caseirao_admin_pin') || window.prompt('Digite o PIN da Central.');
        if (pin) {
          try {
            const { response, data } = await sendFiscal(endpoint, { action: 'obter_pagamentos_mistos', order_id: id, pin });
            if (!response.ok) throw new Error(data.mensagem);
            for (const row of data.payments || []) addSplitRow(row.method, row.amount_cents);
          } catch { feedback.textContent = 'Não foi possível carregar a divisão.'; }
        }
      }
      if (!splitRows.children.length) { addSplitRow('Pix'); addSplitRow('Dinheiro'); }
    });
    splitToggle.hidden = order.payment === 'Cartão Caseirão' ||
      !((order.type === 'delivery' && order.status === 'pronto') ||
        (['counter', 'pickup', 'local'].includes(order.type) && order.status === 'entregue'));
    const splitAdd = fiscalButton('Adicionar forma', () => { splitConfirm.checked = false; addSplitRow(); });
    splitSave = fiscalButton('Salvar pagamentos', async () => {
      if (busy || splitSave.disabled) return;
      pin ||= sessionStorage.getItem('caseirao_admin_pin') || window.prompt('Digite o PIN da Central.');
      if (!pin) return;
      busy = true;
      syncButtons();
      try {
        const { response, data } = await sendFiscal(endpoint, {
          action: 'salvar_pagamentos_mistos', order_id: id, pin, payments: readSplit()
        });
        if (response.status === 401) pin = null;
        if (!response.ok || data.status !== 'pagamentos_salvos') throw new Error(data.mensagem || 'Falha ao salvar.');
        order.payment = 'Misto';
        order.payment_status = 'confirmed';
        payment.textContent = 'Pagamento misto confirmado · ' + moneyBR.format(totalCents / 100);
        cardField.hidden = true;
        splitEditing = false;
        splitBox.hidden = true;
        splitToggle.textContent = 'Editar pagamento misto';
        feedback.textContent = 'Pagamentos salvos. Confira os itens antes de emitir.';
        checked = false;
        details.replaceChildren();
      } catch (error) { feedback.textContent = error.message || 'Não foi possível salvar.'; }
      finally { busy = false; syncButtons(); updateSplit(); }
    });
    splitConfirm.addEventListener('change', updateSplit);
    splitBox.append(splitRows, splitAdd, splitBalance, splitLabel, splitSave);
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    feedback.textContent = fiscalReturns.get(id)?.message || fiscalPending(order) || 'Confira o pedido antes de emitir.';
    feedback.style.overflowWrap = 'anywhere';
    const documentActions = document.createElement('div');
    documentActions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    function showAuthorizedDocument(data) {
      documentActions.replaceChildren();
      if (!data?.authorized) return;
      if (data.url) {
        const url = new URL(data.url, location.href);
        if (url.protocol === 'https:' && (url.hostname === 'focusnfe.com.br' || url.hostname.endsWith('.focusnfe.com.br'))) {
          const link = document.createElement('a');
          link.className = 'secondary';
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Abrir DANFE nº ' + (data.number || 'da nota');
          documentActions.append(link);
        }
      }
      if (/^\d{44}$/.test(data.key)) {
        const key = document.createElement('input');
        key.type = 'text';
        key.readOnly = true;
        key.value = data.key;
        key.setAttribute('aria-label', 'Chave de acesso da NFC-e');
        const copy = fiscalButton('Copiar chave', async () => {
          try {
            await navigator.clipboard.writeText(data.key);
            copy.textContent = 'Chave copiada';
          } catch {
            key.focus();
            key.select();
          }
        });
        documentActions.append(key, copy);
      }
    }
    showAuthorizedDocument(fiscalReturns.get(id)?.document);
    const details = document.createElement('div');
    const buttons = document.createElement('div');
    buttons.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    let pin;
    let checked = false;
    let busy = false;

    function renderPreview(data, simulation = false) {
      const preview = document.createElement('section');
      if (!simulation) {
        const heading = document.createElement('h3');
        heading.textContent = 'Conferência dos valores do pedido';
        preview.append(heading);
      }
      if (simulation) {
        const heading = document.createElement('h3');
        heading.textContent = 'Simulação de NFC-e · sem valor fiscal';
        const description = document.createElement('p');
        const surcharge = Number(data.acrescimo ?? 0);
        description.textContent = 'Pagamento: ' + data.pagamento +
          (surcharge > 0 ? ' · Acréscimo do Cartão Caseirão: ' + moneyBR.format(surcharge) : '') +
          ' · Total da venda: ' + moneyBR.format(Number(data.total));
        preview.append(heading, description);
      }
      const list = document.createElement('ul');
      for (const item of data.items || []) {
        const line = document.createElement('li');
        line.textContent = item.quantidade_comercial + ' × ' + item.descricao + ' · ' + moneyBR.format(Number(item.valor_bruto));
        list.append(line);
      }
      const totals = document.createElement('p');
      totals.textContent = [
        'Produtos ' + moneyBR.format(Number(data.subtotal)),
        'Desconto ' + moneyBR.format(Number(data.desconto ?? 0)),
        'Frete ' + moneyBR.format(Number(data.frete ?? 0)),
        ...(Number(data.acrescimo) > 0 ? ['Acréscimo do Cartão Caseirão ' + moneyBR.format(Number(data.acrescimo))] : []),
        'Total ' + moneyBR.format(Number(data.total)),
      ].join(' · ');
      if (data.pagamento) payment.textContent = data.pagamento +
        (data.pagamento_confirmado ? ' · Confirmado' : ' · Sem confirmação no pedido');
      if (data.pagamentos?.length) {
        const split = document.createElement('p');
        const labels = { '01': 'Dinheiro', '17': 'Pix', '03': 'Cartão de crédito', '04': 'Cartão de débito' };
        split.textContent = data.pagamentos.map(row => (labels[row.forma_pagamento] || row.forma_pagamento) +
          ' ' + moneyBR.format(Number(row.valor_pagamento))).join(' + ');
        preview.append(split);
      }
      preview.append(list, totals);
      details.replaceChildren(preview);
      if (data.entrega && data.dados_entrega) {
        const d = data.dados_entrega;
        recipientName.textContent = d.recipient_name ? 'Cliente · ' + d.recipient_name : '';
        if (d.recipient_cpf) {
          recipientCpf.value = d.recipient_cpf;
          recipientCpf.readOnly = true;
        } else {
          recipientCpf.readOnly = false;
        }
        if (!carrierName.value.trim() && d.carrier_name) carrierName.value = d.carrier_name;
        const sameCarrier = d.carrier_name && carrierName.value.trim().toLocaleLowerCase('pt-BR') ===
          String(d.carrier_name).trim().toLocaleLowerCase('pt-BR');
        if (sameCarrier && validDocument(d.carrier_cpf)) {
          carrierCpf.value = d.carrier_cpf;
          carrierCpf.dataset.assignedCpf = 'true';
        }
        deliveryBox.hidden = false;
      }
    }

    function syncButtons() {
      check.disabled = simulate.disabled = busy || splitEditing;
      lookup.disabled = busy;
      splitToggle.disabled = busy;
      cardMode.disabled = busy || hasRecordedMode;
      issue.disabled = busy || splitEditing || !checked || !deliveryComplete() || fiscalReturns.get(id)?.status === 'autorizado';
    }

    async function run(action, simulation = false) {
      if (busy || (splitEditing && action !== 'consultar')) return;
      if (action !== 'consultar' && !cardField.hidden && !cardMode.value) {
        feedback.textContent = 'Selecione crédito ou débito conforme o comprovante da maquininha.';
        cardMode.focus();
        return;
      }
      if (action === 'emitir') {
        if (!checked || !deliveryComplete() || !window.confirm('Emitir NFC-e em produção para o pedido #' +
            (order.order_number || id) + '? Confira o recebimento, os dados da entrega e se já existe cupom emitido por outro sistema.')) return;
        checked = false;
      }
      if (action === 'conferir_itens') {
        checked = false;
        details.replaceChildren();
      }
      pin ||= sessionStorage.getItem('caseirao_admin_pin') || window.prompt('Digite o PIN da Central.');
      if (!pin) return;
      busy = true;
      syncButtons();
      feedback.textContent = action === 'conferir_itens' ? 'Conferindo itens do pedido…' : 'Aguardando retorno da Focus…';
      try {
        const request = { action, order_id: id, pin };
        if (action !== 'consultar' && !cardField.hidden) request.card_mode = cardMode.value;
        if (action === 'emitir' && order.type === 'delivery') {
          request.recipient_cpf = recipientCpf.value.replace(/\D/g, '');
          request.carrier_cpf = carrierCpf.value.replace(/\D/g, '');
          request.carrier_name = carrierName.value.trim();
          request.confirm_delivery_dispatch = true;
        }
        const { response, data } = await sendFiscal(endpoint, request);
        if (response.status === 401) pin = null;
        if (response.ok && data.status === 'conferencia_itens') {
          renderPreview(data, simulation);
          if (simulation) {
            feedback.textContent = 'Prévia gerada com os dados do pedido. Nenhuma nota foi enviada.';
            return;
          }
          checked = Object.hasOwn(data, 'bloqueio_emissao') && !data.bloqueio_emissao;
          feedback.textContent = data.bloqueio_emissao || (checked ? 'Itens conferidos. Você já pode solicitar a emissão.' : 'Itens conferidos.');
          return;
        }
        const authorized = response.ok && data.status === 'autorizado';
        const message = authorized
          ? 'NFC-e autorizada' + (data.numero ? ' · nº ' + data.numero : '') + (data.chave ? ' · chave ' + data.chave : '')
          : (data.sefaz ? data.sefaz + ' · ' : '') + (data.mensagem || 'Retorno fiscal indisponível.');
        if (action === 'emitir' || (action === 'consultar' && response.ok)) {
          const authorizationDocument = {
            authorized, url: data.danfe_url, number: data.numero,
            key: String(data.chave || '').replace(/^NFe/i, '').trim(),
          };
          fiscalReturns.set(id, { status: authorized ? 'autorizado' : data.status, message, document: authorizationDocument });
          showAuthorizedDocument(authorizationDocument);
          if (authorized || data.status === 'cancelado') {
            try {
              if (authorized) sessionStorage.setItem('caseirao-nfce-authorized:' + id, '1');
              else sessionStorage.removeItem('caseirao-nfce-authorized:' + id);
            } catch {}
          }
          refreshFiscalOrderNotices();
          document.querySelector('section[aria-label="Fila de NFC-e"]')?.dispatchEvent(new Event('caseirao:fiscal-return'));
          document.querySelector('[data-finalized-fiscal-orders]')?.dispatchEvent(new Event('caseirao:fiscal-finalized-return'));
        }
        feedback.textContent = message;
      } catch {
        feedback.textContent = action === 'emitir'
          ? 'Sem retorno da emissão. Consulte a NFC-e antes de tentar novamente.'
          : 'Não foi possível conferir agora. Tente novamente.';
      } finally {
        busy = false;
        syncButtons();
      }
    }

    const check = fiscalButton('Conferir itens', () => run('conferir_itens'));
    const simulate = fiscalButton('Simular NFC-e', () => run('conferir_itens', true));
    const lookup = fiscalButton('Consultar NFC-e', () => run('consultar'));
    const issue = fiscalButton('Emitir NFC-e', () => run('emitir'));
    const close = fiscalButton('Fechar', () => dialog.close());
    if (order.payment === 'Misto') splitToggle.textContent = 'Editar pagamento misto';
    syncButtons();
    buttons.append(issue, lookup, check, simulate, close);
    for (const input of [recipientCpf, carrierName, carrierCpf]) input.addEventListener('input', syncButtons);
    cardMode.addEventListener('change', () => {
      checked = false;
      details.replaceChildren();
      payment.textContent = (cardMode.selectedIndex > 0 ? cardMode.selectedOptions[0].text : fiscalPayment(order)) +
        ' · ' + moneyBR.format(Number(order.total || 0));
      feedback.textContent = 'Confira o pedido antes de emitir.';
      syncButtons();
    });
    dialog.append(title, payment, paymentShortcut, cardField, splitToggle, splitBox, feedback, documentActions, details, deliveryBox, buttons);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    // Conferência local do pedido na abertura, sem transmissão fiscal.
    void run(initialAction === 'consultar' ? 'consultar' : 'conferir_itens');
  }

  let finalizedDay;

  function mountFiscalClosing(container, toggle) {
    const area = document.createElement('section');
    area.className = 'fiscalClosing';
    area.hidden = true;
    area.setAttribute('aria-label', 'Fechamento fiscal');
    const start = document.createElement('input');
    const end = document.createElement('input');
    start.type = end.type = 'date';
    const today = fiscalDay.format(new Date());
    start.value = today.slice(0, 8) + '01';
    end.value = today;
    const filter = document.createElement('select');
    filter.setAttribute('aria-label', 'Situação fiscal');
    const labels = {
      all: 'Todas', autorizado: 'Autorizada', pendente: 'Pendente',
      rejeitado: 'Rejeitada', nao_conferido: 'Ainda não consultada',
      processando: 'Processando', bloqueado: 'Bloqueada na Central', cancelado: 'NFC-e cancelada', pedido_cancelado: 'Pedido cancelado',
    };
    for (const [value, label] of Object.entries(labels)) filter.append(new Option(label, value));
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    const list = document.createElement('div');
    list.className = 'fiscalClosingRows';
    const heading = document.createElement('h3');
    heading.textContent = 'Fechamento fiscal por data do pedido';
    let records = [];
    let pin;
    let busy = false;

    function currentStatus(order) {
      const note = order.caseirao_nfce_fechamento;
      if (note && note.status !== 'sem_nota') return note.status;
      if (order.status === 'cancelado') return 'pedido_cancelado';
      return note ? 'pendente' : 'nao_conferido';
    }
    function reason(order) {
      const note = order.caseirao_nfce_fechamento;
      if (currentStatus(order) === 'pedido_cancelado') return 'Pedido cancelado na Central.';
      if (note && note.status !== 'sem_nota') {
        return [note.codigo_sefaz, note.motivo].filter(Boolean).join(' · ');
      }
      const paid = order.payment_status === (order.payment === 'Cartão Caseirão' ? 'on_account' : 'confirmed');
      let operational = '';
      if (order.type === 'delivery' && order.status !== 'pronto') {
        if (!(order.card_delivery_switch && paid && ['em_rota','entregue'].includes(order.status))) {
          operational = ['em_rota', 'entregue'].includes(order.status)
            ? 'Entrega já saiu. Emissão bloqueada no fluxo atual.' : 'Pedido de entrega ainda não está pronto.';
        }
      } else if (order.type !== 'delivery' && order.status !== 'entregue') {
        operational = 'Pedido ainda não finalizado.';
      } else if (!paid && (order.type !== 'delivery' || ['Pix', 'Misto', 'Cartão Caseirão'].includes(order.payment))) {
        operational = 'Pagamento ainda não confirmado.';
      }
      return [note?.motivo || 'Referência ainda não consultada na Focus.', operational].filter(Boolean).join(' ');
    }
    function dataRow(order) {
      const note = order.caseirao_nfce_fechamento;
      return [
        order.order_number, new Date(order.created_at).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}),
        fiscalPayment(order), moneyBR.format(Number(order.total)), labels[currentStatus(order)],
        note?.numero || '', note?.chave || '', reason(order),
        note?.consultado_em ? new Date(note.consultado_em).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}) : '',
      ];
    }
    function render() {
      const filtered = records.filter(order => filter.value === 'all' || currentStatus(order) === filter.value);
      const rows = document.createDocumentFragment();
      for (const order of filtered) {
        const [number, date, pay, total, status, note, , detail] = dataRow(order);
        const row = document.createElement('div');
        row.className = 'fiscalClosingRow';
        const title = document.createElement('strong');
        title.textContent = '#' + number + ' · ' + status + (note ? ' · NFC-e nº ' + note : '');
        const when = document.createElement('div');
        when.textContent = [date, pay, total].join(' · ');
        const explanation = document.createElement('small');
        explanation.textContent = detail;
        row.append(title, when, explanation);
        row.append(fiscalButton('Consultar #' + number + ' na Focus', () => sync([order.id])));
        rows.append(row);
      }
      list.replaceChildren(rows);
    }
    async function request(action, params) {
      pin ||= sessionStorage.getItem('caseirao_admin_pin') || window.prompt('Digite o PIN da Central.');
      if (!pin) throw new Error('Informe o PIN para consultar.');
      const { response, data } = await sendFiscal(endpoint, {action, pin, ...params});
      if (response.status === 401) pin = null;
      if (!response.ok) throw new Error(data.mensagem || 'Consulta indisponível.');
      return data;
    }
    async function load() {
      const data = await request('fechamento_fiscal', {inicio:start.value, fim:end.value});
      records = data.pedidos;
      render();
      return records.length + ' pedido(s) no período. Exibindo conforme o filtro.';
    }
    async function run(work) {
      if (busy) return;
      busy = true;
      search.disabled = refresh.disabled = exportCsv.disabled = start.disabled = end.disabled = true;
      feedback.textContent = 'Consultando…';
      try { feedback.textContent = await work(); }
      catch (error) { feedback.textContent = error.message || 'Consulta indisponível.'; }
      finally {
        busy = false;
        search.disabled = refresh.disabled = start.disabled = end.disabled = false;
        exportCsv.disabled = !records.length;
      }
    }
    function sync(ids) {
      if (!ids.length) { feedback.textContent = 'Nenhum pedido sem consulta neste período.'; return; }
      return run(async () => {
        const data = await request('atualizar_fechamento_fiscal', {ids});
        const summary = await load();
        const failures = data.indisponiveis?.length || 0;
        return data.consultados + ' pedido(s) conferido(s) na Focus. ' +
          (failures ? failures + ' consulta(s) indisponível(is). ' : '') + summary;
      });
    }
    const search = fiscalButton('Carregar período', () => run(load));
    const refresh = fiscalButton('Consultar próximos 30 na Focus', () => sync(
      records.filter(order => ['nao_conferido', 'processando'].includes(currentStatus(order))).slice(0, 30).map(order => order.id)
    ));
    const exportCsv = fiscalButton('Baixar CSV do período', () => {
      const quote = item => {
        let str = String(item ?? '');
        if (/^[=+\-@\t\r\n]/.test(str)) str = "'" + str;
        return '"' + str.replaceAll('"', '""') + '"';
      };
      const header = ['Pedido','Data do pedido','Pagamento','Total do pedido','Situação da NFC-e','Número da NFC-e','Chave','Motivo / retorno','Consultado em'];
      const content = [header, ...records.map(dataRow)].map(row => row.map(quote).join(';')).join('\r\n');
      const url = URL.createObjectURL(new Blob(['\uFEFF', content], {type:'text/csv;charset=utf-8;'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Fechamento-Fiscal-Caseirao-' + start.value + '-a-' + end.value + '.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    });
    exportCsv.disabled = true;
    for (const input of [start, end]) input.addEventListener('change', () => {
      records = [];
      exportCsv.disabled = true;
      feedback.textContent = 'Carregue o período selecionado.';
      render();
    });
    filter.addEventListener('change', render);
    const dates = document.createElement('div');
    dates.className = 'fiscalClosingControls';
    for (const [title, input] of [['De', start], ['Até', end]]) {
      const label = document.createElement('label');
      label.append(title + ' ', input);
      dates.append(label);
    }
    dates.append(filter, search, refresh, exportCsv);
    area.append(heading, dates, feedback, list);
    container.append(area);
    toggle.addEventListener('click', () => {
      area.hidden = !area.hidden;
      toggle.setAttribute('aria-expanded', String(!area.hidden));
      if (!area.hidden && !records.length) void run(load);
    });
  }

  function renderFinalized(container) {
    if (!container) return;
    const panel = document.createElement('section');
    panel.dataset.finalizedFiscalOrders = 'true';
    panel.setAttribute('aria-label', 'Finalizados · NFC-e');
    const closingToggle = fiscalButton('Fechamento fiscal', () => {});
    closingToggle.setAttribute('aria-expanded', 'false');
    panel.append(closingToggle);
    mountFiscalClosing(panel, closingToggle);
    const dayLabel = document.createElement('label');
    dayLabel.textContent = 'Data do expediente ';
    const day = document.createElement('input');
    day.type = 'date';
    day.value = finalizedDay || fiscalDay.format(new Date(Date.now() - 6 * 3_600_000));
    dayLabel.append(day);
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const list = document.createElement('div');
    const refresh = fiscalButton('Atualizar', load);
    let orders = [];
    let request = 0;

    function render() {
      const types = { counter: 'Balcão', pickup: 'Retirada', local: 'Salão', delivery: 'Entrega' };
      const fragment = document.createDocumentFragment();
      for (const order of orders) {
        const result = fiscalReturns.get(String(order.id));
        const lookupOnly = order.type === 'delivery' || fiscalAuthorized(order.id);
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid #ddd';
        const info = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = '#' + order.order_number + ' · ' + (order.customer_name || types[order.type] || 'Pedido');
        const detail = document.createElement('div');
        detail.textContent = [types[order.type], fiscalPayment(order), moneyBR.format(Number(order.total))].filter(Boolean).join(' · ');
        const state = document.createElement('small');
        state.textContent = result?.message || (fiscalAuthorized(order.id) ? 'NFC-e autorizada' : fiscalPending(order) || 'Pronto para conferir');
        info.append(name, detail, state);
        row.append(info, fiscalButton(lookupOnly ? 'Consultar NFC-e' : 'Emitir NFC-e', () => {
          openFiscalOrder(order, lookupOnly ? 'consultar' : 'conferir_itens');
        }));
        fragment.append(row);
      }
      list.replaceChildren(fragment);
    }

    async function load() {
      const current = ++request;
      finalizedDay = day.value;
      orders = [];
      render();
      status.textContent = 'Carregando pedidos finalizados…';
      refresh.disabled = true;
      try {
        const data = await adminCall('fiscal_finalized_orders', { day: day.value });
        if (current !== request || !panel.isConnected) return;
        orders = data.orders || [];
        status.textContent = orders.length ? orders.length + ' pedido(s) finalizado(s).' : 'Nenhum pedido finalizado nesse expediente.';
        render();
      } catch (error) {
        if (current === request) status.textContent = error.message || 'Não foi possível carregar os pedidos.';
      } finally {
        if (current === request) refresh.disabled = false;
      }
    }

    day.addEventListener('change', load);
    panel.addEventListener('caseirao:fiscal-finalized-return', render);
    panel.append(dayLabel, refresh, status, list);
    container.replaceChildren(panel);
    load();
  }

  function fiscalQueueOrders() {
    return (typeof admin === 'undefined' ? [] : admin?.orders || [])
      .filter(order => order.id && order.status !== 'cancelado' && fiscalOrderInCurrentPeriod(order))
      .sort((a, b) => Number(b.type === 'delivery') - Number(a.type === 'delivery') ||
        Number(a.order_number) - Number(b.order_number));
  }

  function updateFiscalQueueCount(toggle) {
    const count = fiscalQueueOrders().filter(order => fiscalNotice(order)).length;
    const label = count ? 'Fila de NFC-e · ' + count + ' para conferir' : 'Fila de NFC-e';
    if (toggle.textContent !== label) toggle.textContent = label;
  }

  function refreshFiscalOrderNotices() {
    document.querySelectorAll(anchors).forEach(mount);
    document.querySelectorAll('[data-fiscal-queue-toggle]').forEach(updateFiscalQueueCount);
  }

  function mountFiscalQueue(header, toolbar) {
    const panel = document.createElement('section');
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Fila de NFC-e');
    panel.style.cssText = 'flex:1 0 100%;min-width:0';
    const status = document.createElement('p');
    const list = document.createElement('div');
    list.style.cssText = 'max-height:55vh;overflow:auto';
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'input';
    search.placeholder = 'Buscar número do pedido';
    search.setAttribute('aria-label', search.placeholder);
    const filter = document.createElement('select');
    filter.setAttribute('aria-label', 'Filtrar pedidos fiscais');
    filter.append(new Option('Para conferir', 'check'), new Option('Pedidos do dia e do expediente', 'all'),
      new Option('Aguardando ação', 'pending'), new Option('Atenção fiscal', 'attention'),
      new Option('Autorizados registrados', 'authorized'));

    function render() {
      if (panel.hidden) return;
      const orders = fiscalQueueOrders();
      updateFiscalQueueCount(toggle);
      const fragment = document.createDocumentFragment();
      let shown = 0;
      for (const order of orders) {
        const returned = fiscalReturns.get(String(order.id));
        const pending = fiscalPending(order);
        const stored = persistedFiscal.get(String(order.id));
        const attention = ['rejeitado', 'bloqueado', 'processando', 'cancelado'].includes(stored?.status);
        const group = fiscalAuthorized(order.id) ? 'authorized' : attention ? 'attention' : pending ? 'pending' : 'check';
        if (search.value.trim() && !String(order.order_number).includes(search.value.trim().replace(/^#/, ''))) continue;
        if (filter.value !== 'all' && filter.value !== group) continue;
        shown++;
        const row = document.createElement('div');
        row.style.cssText = 'padding:8px 0;border-bottom:1px solid #ddd';
        const title = document.createElement('strong');
        title.textContent = '#' + order.order_number + ' · ' + fiscalPayment(order) + ' · ' + moneyBR.format(Number(order.total || 0));
        const state = document.createElement('p');
        const statusLabels = { rejeitado: 'NFC-e rejeitada', bloqueado: 'Emissão bloqueada',
          processando: 'NFC-e em processamento', cancelado: 'NFC-e cancelada' };
        state.textContent = returned?.message || (fiscalAuthorized(order.id) ? 'NFC-e autorizada' :
          statusLabels[stored?.status] || pending || fiscalNotice(order));
        row.append(title, state, fiscalButton('Abrir NFC-e #' + order.order_number, () => openFiscalOrder(order)));
        fragment.append(row);
      }
      status.textContent = shown ? shown + ' pedido(s) na lista.' : 'Nenhum pedido nesse filtro.';
      list.replaceChildren(fragment);
    }

    let loading = false;
    async function refreshStatuses() {
      if (loading) return;
      const pin = sessionStorage.getItem('caseirao_admin_pin');
      const ids = fiscalQueueOrders().map(order => String(order.id));
      if (!pin || !ids.length) { render(); return; }
      loading = true;
      try {
        for (let i = 0; i < ids.length; i += 250) {
          const chunk = ids.slice(i, i + 250);
          const { response, data } = await sendFiscal(endpoint, { action: 'listar_status_fiscais', order_ids: chunk, pin });
          if (!response.ok || data.status !== 'status_fiscais') throw new Error('Consulta indisponível');
          chunk.forEach(id => persistedFiscal.delete(id));
          for (const row of data.pedidos || []) persistedFiscal.set(String(row.order_id), row);
        }
        render();
      } catch {
        status.textContent = 'Não foi possível atualizar os estados fiscais locais. Tente novamente.';
      } finally { loading = false; }
    }
    const toggle = fiscalButton('Fila de NFC-e', () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
      render();
      if (!panel.hidden) void refreshStatuses();
    });
    toggle.setAttribute('aria-expanded', 'false');
    toggle.dataset.fiscalQueueToggle = 'true';
    updateFiscalQueueCount(toggle);
    filter.addEventListener('change', render);
    search.addEventListener('input', render);
    panel.addEventListener('caseirao:fiscal-return', () => { render(); void refreshStatuses(); });
    toolbar.append(toggle, panel);
    panel.append(search, filter, fiscalButton('Atualizar lista', refreshStatuses), status, list);

  }

  function addAction(options, order) {
    if (!options || !order?.id || order.status === 'cancelado') return;
    if (options.closest('.orderBody')?.querySelector('.caseiraoFiscal')) return;
    const panel = document.createElement('section');
    panel.className = 'caseiraoFiscal';
    panel.setAttribute('aria-label', 'Cupom fiscal');
    panel.append(fiscalButton('Abrir NFC-e do pedido', event => {
      event.stopPropagation();
      openFiscalOrder(order);
    }));

    if (order.payment === 'Cartão Caseirão' && order.payment_status === 'on_account') {
      const test = document.createElement('button');
      test.type = 'button';
      test.textContent = 'Testar NFC-e do cartão (Sujinho)';
      const result = document.createElement('p');
      result.setAttribute('role', 'status');

      test.addEventListener('click', async event => {
        event.stopPropagation();
        const access = window.prompt('Digite a senha de teste fiscal configurada no Supabase.');
        if (!access) return;
        test.disabled = true;
        result.textContent = 'Enviando venda simulada de R$ 14,00 em homologação…';
        try {
          const response = await fetch('https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-nfce-teste', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Fiscal-Test-Key': access },
            body: '{}'
          });
          const data = await response.json();
          result.textContent = data.status === 'autorizado'
            ? 'NFC-e de teste autorizada. Referência: ' + data.ref
            : (data.mensagem || 'A Focus não autorizou a nota de teste.');
        } catch {
          result.textContent = 'Não foi possível consultar o serviço de teste fiscal.';
        } finally {
          test.disabled = false;
        }
      });
      panel.append(test, result);
    }
    options.append(panel);
  }

  const anchors = '[data-sale-receipt], [data-fin-payment]';

  function mount(element) {
    const body = element.closest('.orderBody');
    if (!body) return;
    const receipt = body.querySelector('[data-sale-receipt]');
    const payment = body.querySelector('[data-fin-payment]');
    const id = receipt?.dataset.saleReceipt || payment?.dataset.finPayment;
    const order = typeof admin === 'undefined' ? null
      : admin?.orders?.find(item => String(item.id) === id);
    const label = fiscalNotice(order);
    let notice = body.querySelector('[data-fiscal-order-notice]');
    if (label && !notice) {
      notice = fiscalButton(label, event => {
        event.stopPropagation();
        const current = admin?.orders?.find(item => String(item.id) === id);
        if (fiscalNotice(current)) openFiscalOrder(current, 'conferir_itens');
      });
      notice.dataset.fiscalOrderNotice = 'true';
      notice.style.cssText = 'display:block;margin:6px 0;background:#fff0db;color:#713c00;border:1px solid #a45c13;font-weight:700';
      body.prepend(notice);
    } else if (!label && notice) {
      notice.remove();
    } else if (notice && notice.textContent !== label) {
      notice.textContent = label;
    }
    const cardSale = order?.payment === 'Cartão Caseirão';
    if (cardSale && (order.payment_status !== 'on_account' || order.status === 'cancelado')) return;
    const anchor = receipt || (cardSale ? payment : null);
    if (!anchor || !id) return;
    let panel = body.querySelector('.caseiraoFiscal');
    if (!panel) {
      addAction(anchor.parentElement, order || { id });
      panel = body.querySelector('.caseiraoFiscal');
    }
    if (panel && anchor.nextElementSibling !== panel) anchor.after(panel);
  }


  function bindFiscalShortcut(button, action, label, requirePin = false) {
    button.addEventListener('click', async () => {
      const number = window.prompt('Número do pedido (sem #).')?.trim();
      if (!number) return;
      if (!/^\d{1,9}$/.test(number) || Number(number) === 0) {
        window.alert('Digite um número de pedido válido.');
        return;
      }
      if (action === 'emitir' && !window.confirm('Emitir NFC-e em produção para o pedido #' + number +
        '? Confira o pedido e confirme que ainda não existe cupom emitido por fora.')) return;
      const savedPin = requirePin ? null : sessionStorage.getItem('caseirao_admin_pin');
      const pin = savedPin || window.prompt('Digite o PIN da Central.');
      if (!pin) return;
      button.disabled = true;
      button.textContent = action === 'conferir_itens' ? 'Conferindo itens…' : 'Consultando Focus…';
      try {
        const { response, data } = await sendFiscal(endpoint, { order_number: number, action, pin });
        const prefix = 'Pedido #' + number + '\n';
        if (response.ok && data.status === 'conferencia_itens') {
          const lines = data.items.map(item =>
            item.quantidade_comercial + ' × ' + item.descricao + ' · R$ ' + item.valor_bruto +
            (item.valor_desconto ? ' · desconto R$ ' + item.valor_desconto : '') +
            (item.valor_frete ? ' · frete R$ ' + item.valor_frete : ''));
          window.alert(prefix + lines.join('\n') + '\nTotal R$ ' + data.total);
        } else if (response.ok && data.status === 'autorizado') {
          window.alert(prefix + 'NFC-e autorizada.' + (data.chave ? '\nChave: ' + data.chave : ''));
        } else {
          window.alert(prefix + (data.sefaz ? data.sefaz + ' · ' : '') +
            (data.mensagem || 'Retorno fiscal indisponível.'));
        }
      } catch {
        window.alert('Retorno indisponível. Use Consultar NFC-e antes de tentar emitir novamente.');
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  }

  function montarGestaoFiscal(header, toolbar, entryAnchor = null) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'secondary';
    toggle.dataset.gestaoFiscal = 'true';
    toggle.textContent = 'Gestão Fiscal';
    toggle.setAttribute('aria-expanded', 'false');

    const panel = document.createElement('section');
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Gestão Fiscal');
    panel.style.cssText = 'flex:1 0 100%;min-width:0;padding:8px 0';

    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Buscar produto ou categoria';
    search.setAttribute('aria-label', search.placeholder);
    search.hidden = true;
    const results = document.createElement('div');
    results.style.cssText = 'max-height:60vh;overflow:auto;margin-top:8px';

    const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    let products = [];
    let drinks = [];
    let pin;
    let productId;

    const create = document.createElement('button');
    create.type = 'button';
    create.textContent = 'Novo produto ou combo';
    create.hidden = true;
    const form = document.createElement('form');
    form.hidden = true;
    const name = document.createElement('input');
    name.required = true;
    name.maxLength = 120;
    const price = document.createElement('input');
    price.type = 'number';
    price.step = '0.01';
    price.min = '0.01';
    price.max = '10000';
    price.required = true;
    const category = document.createElement('select');
    const profile = document.createElement('select');
    const combo = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = 'Composição fiscal do combo';
    combo.append(legend);
    const burger = document.createElement('select');
    const fries = document.createElement('select');
    const drink = document.createElement('select');
    const burgerPrice = price.cloneNode();
    const friesPrice = price.cloneNode();
    const drinkPrice = price.cloneNode();
    const formStatus = document.createElement('p');
    formStatus.setAttribute('role', 'status');

    const label = (text, control, parent = form) => {
      const wrapper = document.createElement('label');
      wrapper.style.cssText = 'display:block;margin:8px 0';
      wrapper.append(text + ' ', control);
      parent.append(wrapper);
    };
    const options = (control, values, placeholder = 'Selecione') => {
      const empty = new Option(placeholder, '');
      empty.disabled = true;
      control.replaceChildren(empty, ...values.map(([id, text]) => new Option(text, id)));
      control.value = '';
      control.required = true;
    };
    const fiscalProfiles = {
      'Hambúrgueres': [['hamburguer', 'Hambúrguer preparado como os lanches atuais']],
      Batatas: [['batata', 'Batata frita do mesmo tipo das cadastradas']],
      Lanches: [['misto', 'Misto quente do mesmo tipo do Misto cadastrado']],
      Bebidas: [['suco', 'Suco da mesma categoria fiscal dos sucos cadastrados'],
        ['bebida_revisao', 'Refrigerante, água ou outra bebida']],
      Combos: [['combo', 'Hambúrguer, batata e refrigerante']],
    };
    options(category, Object.keys(fiscalProfiles).map(value => [value, value]));
    function updateProfiles() {
      options(profile, [...(fiscalProfiles[category.value] ?? []), ['revisao', 'Produto diferente ou tenho dúvida']]);
      updateCombo();
    }
    function updateCombo() {
      combo.hidden = profile.value !== 'combo';
      combo.disabled = combo.hidden;
    }
    category.addEventListener('change', updateProfiles);
    profile.addEventListener('change', updateCombo);
    label('Nome', name);
    label('Preço (R$)', price);
    label('Categoria', category);
    label('Tipo de produto', profile);
    label('Hambúrguer', burger, combo);
    label('Valor de referência do hambúrguer (R$)', burgerPrice, combo);
    label('Batata frita', fries, combo);
    label('Valor de referência da batata (R$)', friesPrice, combo);
    label('Refrigerante padrão', drink, combo);
    label('Valor de referência do refrigerante (R$)', drinkPrice, combo);
    form.append(combo);
    const submit = document.createElement('button');
    submit.textContent = 'Classificar e salvar';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancelar';
    cancel.addEventListener('click', () => { form.hidden = true; create.focus(); });
    form.append(submit, cancel, formStatus);

    function openForm(product) {
      form.reset();
      formStatus.textContent = '';
      productId = product?.id ?? crypto.randomUUID();
      name.value = product?.name ?? '';
      price.value = product?.price ?? '';
      category.value = product?.category ?? '';
      category.disabled = Boolean(product);
      updateProfiles();
      profile.value = product?.category === 'Combos' ? 'combo' : '';
      updateCombo();
      const usable = (item, group) => item.category === group && item.fiscal &&
        !item.fiscal.combo_review_required && item.fiscal.cfop === '5102' && item.fiscal.csosn === '102';
      options(burger, products.filter(item => usable(item, 'Hambúrgueres')).map(item => [item.id, item.name]));
      options(fries, products.filter(item => usable(item, 'Batatas')).map(item => [item.id, item.name]));
      options(drink, drinks.map(item => [item.id, item.nome]));
      const config = product?.configuracao;
      if (config) {
        burger.value = config.burger_id;
        fries.value = config.fries_id;
        drink.value = config.drink_id ?? '';
        burgerPrice.value = config.burger_weight / 100;
        friesPrice.value = config.fries_weight / 100;
        drinkPrice.value = config.drink_weight / 100;
      }
      name.readOnly = price.readOnly = Boolean(product && !product.pendencia);
      form.hidden = false;
      name.focus();
    }
    create.addEventListener('click', () => openForm());

    async function loadCatalog() {
      const { response, data } = await sendFiscal(endpoint, { action: 'listar_catalogo_fiscal', pin });
      if (!response.ok || !Array.isArray(data.produtos)) throw new Error(data.mensagem || 'Consulta fiscal indisponível.');
      products = data.produtos;
      drinks = data.bebidas ?? [];
      create.hidden = false;
      search.hidden = false;
      render();
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const components = profile.value === 'combo' ? {
        burger_id: burger.value, fries_id: fries.value, drink_id: drink.value,
        burger_weight: Math.round(Number(burgerPrice.value) * 100),
        fries_weight: Math.round(Number(friesPrice.value) * 100),
        drink_weight: Math.round(Number(drinkPrice.value) * 100),
      } : null;
      submit.disabled = cancel.disabled = toggle.disabled = create.disabled = true;
      formStatus.textContent = 'Salvando cadastro fiscal…';
      try {
        const { response, data } = await sendFiscal(endpoint, {
          action: 'salvar_produto_fiscal', pin, product_id: productId,
          name: name.value.trim(), price: Number(price.value), category: category.value,
          profile: profile.value, combo: components,
        });
        if (!response.ok) throw new Error(data.mensagem || 'Não foi possível salvar.');
        form.hidden = true;
        try {
          await loadCatalog();
          feedback.textContent = data.mensagem + (data.ativo === false ? ' Produto salvo no cardápio como inativo.' : '');
        } catch {
          feedback.textContent = 'Cadastro salvo. Reabra Gestão Fiscal para atualizar a lista.';
        }
      } catch (error) {
        formStatus.textContent = error.message || 'Confira a conexão e tente novamente.';
      } finally {
        submit.disabled = cancel.disabled = toggle.disabled = create.disabled = false;
      }
    });

    function render() {
      const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
      const term = normalize(search.value.trim());
      const filtered = products.filter(item => normalize(item.name + ' ' + item.category + ' ' + (item.revisao_bebida?.name ?? '')).includes(term));
      const list = document.createElement('ul');
      list.style.cssText = 'list-style:none;margin:0;padding:0';
      for (const product of filtered) {
        const row = document.createElement('li');
        row.style.cssText = 'padding:10px 0;border-bottom:1px solid #ddd';
        const title = document.createElement('strong');
        title.textContent = (product.revisao_bebida?.name ?? product.name) + ' · ' + money.format(Number(product.price));
        const summary = document.createElement('div');
        summary.textContent = product.category + (product.active ? '' : ' · Inativo');
        const status = document.createElement('div');
        const fiscal = product.fiscal;
        if (product.ficha_duplicada) status.textContent = 'Em revisão · mais de uma ficha vinculada';
        else if (product.pendencia) status.textContent = product.pendencia;
        else if (product.combo) status.textContent = 'Composição fiscal disponível';
        else if (!fiscal) status.textContent = 'Sem ficha fiscal';
        else if (fiscal.combo_review_required) status.textContent = 'Ficha marcada para revisão';
        else status.textContent = 'Ficha cadastrada';
        row.append(title, summary, status);
        if (product.revisao_bebida) {
          const recipe = document.createElement('div');
          recipe.textContent = product.revisao_bebida.description;
          const proposal = document.createElement('div');
          proposal.textContent = product.revisao_bebida.proposal;
          row.append(recipe, proposal);
        }
        if (fiscal && (fiscal.ncm || fiscal.cfop || fiscal.csosn)) {
          const codes = document.createElement('div');
          codes.textContent = (product.revisao_bebida ? 'Ficha atual · NCM ' : 'NCM ') + (fiscal.ncm || '—') + ' · CFOP ' + (fiscal.cfop || '—') +
            ' · CSOSN ' + (fiscal.csosn || '—');
          row.append(codes);
        }
        if (product.combo) {
          const combo = document.createElement('div');
          combo.textContent = [product.combo.lanche, product.combo.batata, product.combo.bebida].join(' + ');
          row.append(combo);
        }
        if (product.pendencia || product.category === 'Combos') {
          const edit = document.createElement('button');
          edit.type = 'button';
          edit.textContent = product.pendencia ? 'Completar ficha' : 'Configurar composição';
          edit.addEventListener('click', () => {
            if (!submit.disabled) openForm(product);
          });
          row.append(edit);
        }
        list.append(row);
      }
      results.replaceChildren(list);
      feedback.textContent = filtered.length ? filtered.length + ' produto(s)' : 'Nenhum produto encontrado.';
    }

    search.addEventListener('input', render);
    toggle.addEventListener('click', async () => {
      const opening = panel.hidden;
      panel.hidden = !opening;
      toggle.setAttribute('aria-expanded', String(opening));
      if (!opening) {
        products = [];
        pin = null;
        create.hidden = form.hidden = true;
        search.value = '';
        search.hidden = true;
        results.replaceChildren();
        return;
      }
      pin = sessionStorage.getItem('caseirao_admin_pin') || window.prompt('Digite o PIN da Central.');
      if (!pin) {
        panel.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        return;
      }

      toggle.disabled = true;
      feedback.textContent = 'Consultando cadastro fiscal…';
      try {
        await loadCatalog();
        search.focus();
      } catch (error) {
        feedback.textContent = error.message || 'Não foi possível carregar o cadastro. Tente novamente.';
      } finally {
        toggle.disabled = false;
      }
    });

    panel.append(feedback, create, form, search, results);
    if (entryAnchor) entryAnchor.after(toggle);
    else header.insertBefore(toggle, header.querySelector(':scope > #adminLogout'));
    toolbar.append(panel);
  }

  function mountFiscalShortcuts(header) {
    if (header.nextElementSibling?.matches('[data-fiscal-toolbar]')) return;
    const toolbar = document.createElement('div');
    toolbar.dataset.fiscalToolbar = 'true';
    toolbar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;padding:8px 12px';
    for (const [action, label] of [
      ['conferir_itens', 'Conferir itens fiscais'],
      ['consultar', 'Consultar NFC-e'],
      ['emitir', 'Emitir NFC-e por pedido']
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = label;
      bindFiscalShortcut(button, action, label);
      toolbar.append(button);
    }
    montarGestaoFiscal(header, toolbar);
    mountFiscalQueue(header, toolbar);
    header.after(toolbar);
  }

  const entryLookup = document.getElementById('teamFiscalLookup');
  if (entryLookup) bindFiscalShortcut(entryLookup, 'consultar', 'Consultar NFC-e');

  const fiscalEntryAnchor = document.getElementById('teamFiscalIssue') || entryLookup;
  if (fiscalEntryAnchor?.parentElement) {
    montarGestaoFiscal(fiscalEntryAnchor.parentElement, fiscalEntryAnchor.parentElement, fiscalEntryAnchor);
  }

  const entryIssue = document.getElementById('teamFiscalIssue');
  if (entryIssue) {
    bindFiscalShortcut(entryIssue, 'emitir', 'Emitir NFC-e por pedido', true);
    entryIssue.disabled = false;
  }

  function scan(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches('.adminHead')) mountFiscalShortcuts(node);
    node.querySelectorAll('.adminHead').forEach(mountFiscalShortcuts);
    if (node.matches(anchors)) mount(node);
    node.querySelectorAll(anchors).forEach(mount);
  }

  function renderIssuedNotes(container) {
    if (!container) return;
    const panel = document.createElement('section');
    panel.setAttribute('aria-label', 'Notas Fiscais');
    panel.className = 'fiscalClosing';
    const heading = document.createElement('h2');
    heading.textContent = 'Notas Fiscais emitidas';
    const intro = document.createElement('p');
    intro.textContent = 'NFC-e do Caseirão por data e horário de emissão. Notas canceladas aparecem identificadas.';
    const controls = document.createElement('div');
    controls.className = 'fiscalClosingControls';
    const start = document.createElement('input'), end = document.createElement('input');
    start.type = end.type = 'date';
    const today = fiscalDay.format(new Date());
    start.value = today.slice(0, 8) + '01';
    end.value = today;
    for (const [name, input] of [['De', start], ['Até', end]]) {
      const label = document.createElement('label');
      label.append(name + ' ', input);
      controls.append(label);
    }
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Número da nota, pedido ou chave';
    search.setAttribute('aria-label', 'Buscar nota fiscal');
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    const summary = document.createElement('p');
    const list = document.createElement('div');
    list.className = 'fiscalClosingRows';
    let records = [], pin, busy = false;
    const formatDate = date => new Date(date).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'});
    async function request(action, params) {
      pin ||= sessionStorage.getItem('caseirao_admin_pin') || window.prompt('Digite o PIN da Central.');
      if (!pin) throw new Error('Informe o PIN para consultar.');
      const {response, data} = await sendFiscal(endpoint, {action, pin, ...params});
      if (response.status === 401) pin = null;
      if (!response.ok) throw new Error(data.mensagem || 'Consulta indisponível.');
      return data;
    }
    function safeDocument(path) {
      if (!path) return null;
      try {
        const url = new URL(path, 'https://api.focusnfe.com.br');
        return url.protocol === 'https:' && !url.username && !url.password &&
          (url.hostname === 'focusnfe.com.br' || url.hostname.endsWith('.focusnfe.com.br')) ? url.href : null;
      } catch { return null; }
    }
    function filtered() {
      const query = search.value.trim().replace(/^#/, '').toLowerCase();
      return records.filter(row => !query || [row.numero, row.chave, row.orders?.order_number]
        .some(value => String(value ?? '').toLowerCase().includes(query)));
    }
    function render() {
      const visible = filtered();
      const authorized = visible.filter(row => row.status === 'autorizado');
      const total = authorized.reduce((sum, row) => sum + Number(row.orders?.total || 0), 0);
      summary.textContent = visible.length + ' nota(s) · ' + authorized.length + ' autorizada(s) · ' +
        moneyBR.format(total) + ' em pedidos com nota autorizada';
      const fragment = document.createDocumentFragment();
      for (const row of visible) {
        const item = document.createElement('article');
        item.className = 'fiscalClosingRow';
        const title = document.createElement('strong');
        title.textContent = 'NFC-e nº ' + (row.numero || '—') + ' · Pedido #' + (row.orders?.order_number || '—') +
          (row.status === 'cancelado' ? ' · Cancelada' : ' · Autorizada');
        const detail = document.createElement('p');
        detail.textContent = [formatDate(row.emitida_em), row.orders?.payment,
          moneyBR.format(Number(row.orders?.total || 0))].filter(Boolean).join(' · ');
        const key = document.createElement('small');
        key.textContent = row.chave || '';
        item.append(title, detail, key);
        const url = safeDocument(row.danfe_path);
        if (url && row.status === 'autorizado') {
          const link = document.createElement('a');
          link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.textContent = ' Abrir DANFC-e';
          item.append(link);
        }
        fragment.append(item);
      }
      list.replaceChildren(fragment);
    }
    async function load(backfill = false) {
      if (busy) return;
      busy = true;
      const dates = {inicio:start.value, fim:end.value};
      for (const el of [start,end,loadButton,todayButton,monthButton,exportButton]) el.disabled = true;
      feedback.textContent = 'Consultando notas…';
      try {
        let data = await request('listar_notas_emitidas', dates);
        if (backfill) {
          const attempted = new Set();
          while (data.sem_data?.length) {
            const ids = data.sem_data.filter(id => !attempted.has(id));
            if (!ids.length) break;
            ids.forEach(id => attempted.add(id));
            await request('atualizar_fechamento_fiscal', {ids});
            data = await request('listar_notas_emitidas', dates);
          }
        }
        records = data.notas || [];
        render();
        feedback.textContent = data.sem_data?.length
          ? 'Há notas sem data de emissão recuperada. Consulte novamente para sincronizar com a Focus.'
          : (records.length ? 'Consulta concluída.' : 'Nenhuma nota emitida neste período.');
      } catch (error) {
        feedback.textContent = error.message || 'Consulta indisponível.';
      } finally {
        busy = false;
        for (const el of [start,end,loadButton,todayButton,monthButton,exportButton]) el.disabled = false;
      }
    }
    const loadButton = fiscalButton('Consultar / sincronizar', () => void load(true));
    const todayButton = fiscalButton('Hoje', () => {
      const day = fiscalDay.format(new Date()); start.value = end.value = day; void load(true);
    });
    const monthButton = fiscalButton('Este mês', () => {
      const day = fiscalDay.format(new Date()); start.value = day.slice(0,8) + '01'; end.value = day; void load(true);
    });
    const exportButton = fiscalButton('Exportar CSV', () => {
      const quote = value => {
        let str = String(value ?? '');
        if (/^[=+\-@\t\r\n]/.test(str)) str = "'" + str;
        return '"' + str.replaceAll('"','""') + '"';
      };
      const rows = [['Número','Pedido','Emissão','Situação','Pagamento','Total do pedido','Chave'],
        ...filtered().map(row => [row.numero,row.orders?.order_number,formatDate(row.emitida_em),row.status,
          row.orders?.payment,row.orders?.total,row.chave])];
      const url = URL.createObjectURL(new Blob(['\uFEFF', rows.map(row => row.map(quote).join(';')).join('\r\n')],
        {type:'text/csv;charset=utf-8;'}));
      const link = document.createElement('a'); link.href = url;
      link.download = 'Notas-Fiscais-' + start.value + '-a-' + end.value + '.csv'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    });
    controls.append(todayButton, monthButton, loadButton, exportButton, search);
    search.addEventListener('input', render);
    for (const input of [start,end]) input.addEventListener('change', () => {
      records = []; render(); feedback.textContent = 'Consulte o período selecionado.';
    });
    panel.append(heading, intro, controls, feedback, summary, list);
    container.replaceChildren(panel);
    void load(true);
  }

  window.caseiraoFiscal = Object.freeze({ addAction, renderFinalized, renderIssuedNotes, openOrder: openFiscalOrder });
  const observer = new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  scan(document.body);
  window.setInterval(refreshFiscalOrderNotices, 3000);
})();


