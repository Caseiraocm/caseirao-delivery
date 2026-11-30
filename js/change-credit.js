(() => {
  'use strict';
  const key = 'caseirao_change_wallet';
  const valid = /^[a-f0-9]{64}$/;
  let token = '';
  try { token = localStorage.getItem(key) || ''; } catch (_) {}
  const fragment = new URLSearchParams(location.hash.slice(1)).get('credito-troco');
  if (valid.test(fragment || '')) {
    token = fragment;
    try { localStorage.setItem(key, token); } catch (_) {}
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  const money = cents => (cents / 100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

  function mount({send, phone, payment, total, request}) {
    if (!valid.test(token) || !send || !phone || !total) return null;
    const box = document.createElement('p');
    box.className = 'notice';
    box.hidden = true;
    box.setAttribute('role','status');
    const footer = total.closest('.checkoutFooter');
    footer.before(box);
    let gross = 0;
    let balance = 0;
    let checkedPhone = '';
    let pending = null;
    let revision = 0;
    let timer;

    const currentPhone = () => phone.value.replace(/\D/g,'');
    const eligible = () => ['Pix','Dinheiro','Cartão'].includes(payment.value);
    function render() {
      if (!eligible() || checkedPhone !== currentPhone() || balance <= 0) {
        box.hidden = true;
        return;
      }
      const used = Math.min(gross,balance);
      box.hidden = false;
      box.textContent = `Total do pedido ${money(gross)} · Crédito de troco −${money(used)} · A pagar ${money(gross-used)}`;
      total.textContent = money(gross-used);
    }
    function update(cents) {
      gross = cents;
      render();
    }
    function reset() {
      balance = 0;
      checkedPhone = '';
      box.hidden = true;
      if (eligible()) total.textContent = money(gross);
    }
    async function load() {
      clearTimeout(timer);
      const phoneAtStart = currentPhone();
      const version = ++revision;
      reset();
      if (!eligible() || phoneAtStart.length < 10) return;
      pending = request('create-order',{change_balance:true,customer:{phone:phoneAtStart},change_token:token});
      try {
        const result = await pending;
        if (version !== revision || !box.isConnected) return;
        balance = Math.max(0,Number(result.balance)||0);
        checkedPhone = phoneAtStart;
        render();
      } catch (error) {
        if (version !== revision || !box.isConnected) return;
        box.hidden = false;
        box.textContent = 'Não foi possível consultar seu crédito de troco.';
      } finally {
        if (version === revision) pending = null;
      }
    }
    phone.addEventListener('input', () => {
      ++revision;
      reset();
      clearTimeout(timer);
      timer = setTimeout(load,300);
    });
    payment.addEventListener('change', () => void load());
    return {
      update,
      load,
      async payload() {
        if (!eligible() || currentPhone().length < 10) return {};
        if (checkedPhone !== currentPhone() || pending) await load();
        if (checkedPhone !== currentPhone()) throw new Error('Confira seu crédito de troco antes de enviar o pedido.');
        return {change_token:token,change_expected:Math.min(gross,balance)};
      }
    };
  }
  window.caseiraoChangeCheckout = {mount};
})();
