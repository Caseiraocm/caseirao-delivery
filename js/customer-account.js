(() => {
  const dialog = document.querySelector('#customerAccount');
  const form = dialog.querySelector('form');
  const status = dialog.querySelector('[role="status"]');
  const phoneField = form.elements.phone;
  const codeField = form.elements.code;
  const submit = form.querySelector('[type="submit"]');
  const signOut = form.querySelector('[data-account-signout]');
  const profileFields = form.querySelector('[data-account-profile]');
  const addressKeys = ['street', 'number', 'hood', 'complement', 'reference'];
  let client;
  let user;
  let pendingPhone;
  let busy = false;
  let checkout;

  function brazilianPhone(value) {
    const digits = value.replace(/\D/g, '');
    const local = digits.startsWith('55') && digits.length === 13 ? digits.slice(2) : digits;
    return /^[1-9]{2}9\d{8}$/.test(local) ? '+55' + local : null;
  }

  function savedProfile() {
    if (!user?.phone) return null;
    const profile = user.user_metadata?.delivery_profile ?? {};
    const fields = Object.fromEntries(['name', ...addressKeys].map(key =>
      [key, typeof profile[key] === 'string' ? profile[key].slice(0, 150) : '']
    ));
    return { ...fields, phone: user.phone.replace(/^\+?55/, '') };
  }

  function render(draft = {}) {
    const profile = savedProfile();
    phoneField.readOnly = Boolean(profile || pendingPhone);
    phoneField.value = profile?.phone || pendingPhone || draft.phone || phoneField.value;
    codeField.closest('label').hidden = !pendingPhone;
    codeField.required = Boolean(pendingPhone);
    codeField.disabled = !pendingPhone;
    profileFields.hidden = !profile;
    profileFields.disabled = !profile;
    signOut.hidden = !profile && !pendingPhone;
    signOut.textContent = profile ? 'Sair da conta' : 'Trocar número';
    submit.textContent = profile ? 'Salvar meus dados' : pendingPhone ? 'Confirmar código' : 'Enviar código por SMS';
    if (profile) {
      for (const key of ['name', ...addressKeys]) {
        form.elements[key].value = profile[key] || draft[key] || '';
      }
    }
  }

  const ready = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm')
    .then(async ({ createClient }) => {
      client = createClient('https://jhvtjhjzlljqfzdccrxc.supabase.co', 'sb_publishable_7hwiAjfPRAe9F9AWy6PREQ_PGflqvo-', {
        auth: { storageKey: 'caseirao-menu-account', detectSessionInUrl: false }
      });
      client.auth.onAuthStateChange((_event, session) => { user = session?.user; });
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      user = data.session?.user;
      return true;
    }).catch(() => false);

  function refreshNeighborhoods(initialValue) {
    const hood = form.elements.hood;
    const selected = initialValue ?? (hood.options.length > 1 ? hood.value : savedProfile()?.hood || checkout?.draft?.hood || '');
    hood.replaceChildren(new Option('Selecione o bairro', ''));
    for (const neighborhood of window.caseiraoAccountNeighborhoods?.() ?? []) {
      hood.add(new Option(neighborhood.name, neighborhood.id));
    }
    hood.value = selected;
  }

  async function open(context) {
    if (busy || dialog.open) return;
    checkout = context;
    const draft = context?.draft ?? {};
    phoneField.value = '';
    refreshNeighborhoods(savedProfile()?.hood || draft.hood || '');
    render(draft);
    submit.disabled = true;
    status.textContent = 'Carregando sua conta…';
    dialog.showModal();
    let timeout;
    const available = await Promise.race([
      ready,
      new Promise(resolve => { timeout = setTimeout(() => resolve(false), 8000); })
    ]);
    clearTimeout(timeout);
    if (!dialog.open) return;
    refreshNeighborhoods(savedProfile()?.hood || draft.hood || '');
    render(draft);
    submit.disabled = !available;
    if (available) (user ? form.elements.name : pendingPhone ? codeField : phoneField).focus();
    status.textContent = available ? '' : 'Minha conta está indisponível. Você pode continuar seu pedido.';
  }

  function lock(value) {
    busy = value;
    submit.disabled = value;
    signOut.disabled = value;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !client) return;
    lock(true);
    status.textContent = '';
    try {
      if (user) {
        const profile = Object.fromEntries(['name', ...addressKeys].map(key =>
          [key, form.elements[key].value.trim()]
        ));
        if (!profile.name) throw new Error('Informe seu nome.');
        if (addressKeys.some(key => profile[key]) && !(profile.street && profile.number && profile.hood)) {
          throw new Error('Para salvar o endereço, informe rua, número e bairro.');
        }
        const { data, error } = await client.auth.updateUser({ data: { delivery_profile: profile } });
        if (error) throw new Error('Não foi possível salvar seus dados. Tente novamente.');
        user = data.user;
        checkout?.apply(savedProfile());
        render();
        status.textContent = 'Dados salvos para seus próximos pedidos.';
      } else if (pendingPhone) {
        const { data, error } = await client.auth.verifyOtp({
          phone: pendingPhone, token: codeField.value.trim(), type: 'sms'
        });
        if (error || !data.user?.phone) throw new Error('Código inválido ou expirado. Confira ou solicite outro.');
        user = data.user;
        pendingPhone = null;
        codeField.value = '';
        if (user.user_metadata?.delivery_profile?.name) checkout?.apply(savedProfile());
        else if (checkout) checkout.apply({ ...checkout.draft, phone: savedProfile().phone });
        const draft = user.user_metadata?.delivery_profile?.name ? {} : checkout?.draft;
        refreshNeighborhoods(savedProfile().hood || draft?.hood || '');
        render(draft);
        form.elements.name.focus();
      } else {
        const phone = brazilianPhone(phoneField.value);
        if (!phone) throw new Error('Informe um celular com DDD e nove dígitos.');
        const { error } = await client.auth.signInWithOtp({ phone, options: { channel: 'sms' } });
        if (error) {
          if (error.code === 'phone_provider_disabled' || error.code === 'sms_send_failed' || /phone.*(disabled|enabled)/i.test(error.message)) {
            throw new Error('O acesso por SMS está indisponível no momento. Você pode continuar seu pedido pelo cardápio.');
          }
          if (error.status === 429) throw new Error('Aguarde um minuto antes de pedir outro código.');
          throw new Error('Não foi possível enviar o código. Tente novamente em instantes.');
        }
        pendingPhone = phone;
        render();
        codeField.focus();
        status.textContent = 'Código enviado por SMS.';
      }
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Tente novamente.';
    } finally {
      lock(false);
    }
  });

  signOut.addEventListener('click', async () => {
    if (busy) return;
    lock(true);
    try {
      if (user) {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw error;
        user = null;
        checkout?.clear();
      }
      pendingPhone = null;
      codeField.value = '';
      phoneField.value = '';
      render();
      status.textContent = '';
      phoneField.focus();
    } catch {
      status.textContent = 'Não foi possível sair da conta. Tente novamente.';
    } finally {
      lock(false);
    }
  });

  dialog.querySelector('[data-account-close]').addEventListener('click', () => {
    if (!busy) dialog.close();
  });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  document.querySelector('#openCustomerAccount').addEventListener('click', () => open());
  window.caseiraoCustomerAccount = { savedProfile, open, refreshNeighborhoods };
})();
