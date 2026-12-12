(() => {
  const dialog = document.querySelector('#customerAccount');
  const form = dialog.querySelector('form');
  const status = dialog.querySelector('[role="status"]');
  const emailField = form.elements.email;
  const emailHint = dialog.querySelector('#customerAccountEmailHint');
  const phoneField = form.elements.phone;
  const codeField = form.elements.code;
  const submit = form.querySelector('[type="submit"]');
  const signOut = form.querySelector('[data-account-signout]');
  const profileFields = form.querySelector('[data-account-profile]');
  const addressKeys = ['street', 'number', 'hood', 'complement', 'reference'];
  let client;
  let user;
  let pendingEmail;
  let busy = false;
  let checkout;

  function brazilianPhone(value) {
    const digits = value.replace(/\D/g, '');
    const local = digits.startsWith('55') && digits.length === 13 ? digits.slice(2) : digits;
    return /^[1-9]{2}9\d{8}$/.test(local) ? local : null;
  }

  function savedProfile() {
    if (!user?.email && !user?.phone) return null;
    const profile = user.user_metadata?.delivery_profile ?? {};
    const fields = Object.fromEntries(['name', ...addressKeys].map(key =>
      [key, typeof profile[key] === 'string' ? profile[key].slice(0, 150) : '']
    ));
    return { ...fields, phone: brazilianPhone(typeof profile.phone === 'string' ? profile.phone : user.phone || '') || '' };
  }

  function render(draft = {}) {
    const profile = savedProfile();
    emailField.closest('label').hidden = Boolean(profile && !user.email);
    emailField.disabled = Boolean(profile && !user.email);
    emailHint.hidden = Boolean(profile || pendingEmail);
    emailField.readOnly = Boolean(profile || pendingEmail);
    emailField.value = user?.email || pendingEmail || emailField.value;
    codeField.closest('label').hidden = !pendingEmail;
    codeField.required = Boolean(pendingEmail);
    codeField.disabled = !pendingEmail;
    profileFields.hidden = !profile;
    profileFields.disabled = !profile;
    signOut.hidden = !profile && !pendingEmail;
    signOut.textContent = profile ? 'Sair da conta' : 'Trocar e-mail';
    submit.textContent = profile ? 'Salvar meus dados' : pendingEmail ? 'Confirmar código' : 'Enviar código por e-mail';
    if (profile) {
      phoneField.value = profile.phone || draft.phone || '';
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
    emailField.value = '';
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
    if (available) (user ? form.elements.name : pendingEmail ? codeField : emailField).focus();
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
        profile.phone = brazilianPhone(phoneField.value);
        if (!profile.phone) throw new Error('Informe um celular com DDD e nove dígitos.');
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
      } else if (pendingEmail) {
        const { data, error } = await client.auth.verifyOtp({
          email: pendingEmail, token: codeField.value.trim(), type: 'email'
        });
        if (error || !data.user?.email) throw new Error('Código inválido ou expirado. Confira ou solicite outro.');
        user = data.user;
        pendingEmail = null;
        codeField.value = '';
        if (user.user_metadata?.delivery_profile?.name) checkout?.apply(savedProfile());
        const draft = user.user_metadata?.delivery_profile?.name ? {} : checkout?.draft;
        refreshNeighborhoods(savedProfile().hood || draft?.hood || '');
        render(draft);
        form.elements.name.focus();
      } else {
        const email = emailField.value.trim();
        const { error } = await client.auth.signInWithOtp({ email });
        if (error) {
          if (error.status === 429) throw new Error('Aguarde alguns minutos antes de pedir outro código.');
          throw new Error('Não foi possível enviar o e-mail agora. Você pode continuar seu pedido pelo cardápio.');
        }
        pendingEmail = email;
        render();
        codeField.focus();
        status.textContent = 'Código enviado por e-mail. Confira também a caixa de spam.';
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
      pendingEmail = null;
      codeField.value = '';
      emailField.value = '';
      render();
      status.textContent = '';
      emailField.focus();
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
