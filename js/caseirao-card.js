(() => {
  'use strict';
  const marker = 'caseirao_card_session';
  const currency = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  const percent = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:4});
  const money = cents => currency.format(cents/100);
  const due = value => value.split('-').reverse().join('/');
  const tokenPattern = /^[a-f0-9]{64}$/;
  const shortCodePattern = /^\d{8,10}$/;
  function formatCpf(value){
    return value.replace(/\D/g,'').slice(0,11)
      .replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3}\.\d{3})(\d)/,'$1.$2')
      .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/,'$1-$2');
  }
  let token = '';
  try { token = sessionStorage.getItem(marker)||''; } catch {}
  function remember(value){
    token=value;
    try { if(value)sessionStorage.setItem(marker,value); else sessionStorage.removeItem(marker); } catch {}
  }
  const cardEndpoint='https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-card';
  let openedByLink=false;
  let requestedDue='';
  async function requestCard(payload){
    const result=await fetch(cardEndpoint,{
      method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    return {result,card:await result.json()};
  }

  const fragment=location.hash.slice(1);
  if(fragment.startsWith('cartao-caseirao=')){
    const code=fragment.slice('cartao-caseirao='.length).trim().toLowerCase();
    if(tokenPattern.test(code)){remember(code);openedByLink=true;}
    history.replaceState(history.state,'',location.pathname+location.search);
  }

  const reminder=fragment.match(/^fatura-caseirao=(\d{4}-\d{2}-\d{2})$/);
  if(reminder){
    requestedDue=reminder[1];
    openedByLink=true;
    history.replaceState(history.state,'',location.pathname+location.search);
  }

  const pixNotice='O limite usado na fatura é liberado após a quitação.';

  function addPixButton(row,bill,refresh,dialog){
    const start=document.createElement('button');
    start.type='button';
    start.className='caseiraoCardAccess caseiraoCardPixAction';
    start.textContent=bill.paidCents?'Pagar valor restante':'Pagar com Pix';
    start.setAttribute('aria-expanded','false');
    const panel=document.createElement('div');
    panel.className='caseiraoCardPixPanel';
    panel.hidden=true;
    row.append(start,panel);
    start.onclick=()=>{
      panel.hidden=!panel.hidden;
      start.setAttribute('aria-expanded',String(!panel.hidden));
      if(panel.childElementCount){
        if(!panel.hidden)panel.querySelector('[data-caseirao-pix-check]')?.click();
        return;
      }

      const form=document.createElement('form');
      form.innerHTML='<label data-pix-mode hidden>Quanto você quer pagar?<select name="mode"><option value="full">Pagar saldo total</option><option value="partial">Pagar parte da fatura</option></select></label><label data-pix-amount hidden>Valor em reais<input name="amount" inputmode="decimal" placeholder="0,00" maxlength="12"></label><label>E-mail para gerar o Pix<input required name="email" type="email" autocomplete="email" maxlength="254"></label><button class="caseiraoCardAccess" type="submit">Gerar Pix</button>';
      const status=document.createElement('p');
      status.setAttribute('role','status');
      const codePanel=document.createElement('div');
      const quote=document.createElement('p');
      const statusCheck=document.createElement('button');
      statusCheck.type='button';
      statusCheck.className='caseiraoCardSignout';
      statusCheck.dataset.caseiraoPixCheck='';
      statusCheck.textContent='Verificar pagamento';
      statusCheck.hidden=true;
      panel.append(quote,form,codePanel,status,statusCheck);

      const submit=form.querySelector('button');
      const email=form.elements.namedItem('email');
      const mode=form.elements.namedItem('mode');
      const amount=form.elements.namedItem('amount');
      let balance=0;
      const paymentNotice=document.createElement('p');
      paymentNotice.className='caseiraoCardPixNotice';
      paymentNotice.hidden=true;
      form.insertBefore(paymentNotice,submit);
      const updatePaymentNotice=()=>{
        paymentNotice.hidden=!amount.required;
        const match=amount.value.trim().match(/^(\d+)(?:[,.](\d{1,2}))?$/);
        const cents=match?Number(match[1])*100+Number((match[2]||'').padEnd(2,'0')):0;
        paymentNotice.textContent=cents>0&&cents<balance
          ?'Você vai pagar '+money(cents)+'. Restarão '+money(balance-cents)+', com vencimento em '+due(bill.due)+'. '+pixNotice
          :'O saldo restante continua com vencimento em '+due(bill.due)+'. '+pixNotice;
      };
      amount.oninput=updatePaymentNotice;
      const updateAmountField=()=>{
        const visible=!mode.parentElement.hidden&&mode.value==='partial';
        amount.parentElement.hidden=!visible;
        amount.required=visible;
        updatePaymentNotice();
      };
      mode.onchange=updateAmountField;
      const session=token;
      let timer;
      let checking=false;
      let watchedId='';
      let shownCode='';

      async function pixRequest(action,fields={}){
        const {result,card}=await requestCard({action,payload:{token:session,due:bill.due,...fields}});
        if(!result.ok)throw new Error(card.error||'Não foi possível consultar o Pix agora.');
        return card;
      }

      function showCode(pix){
        if(!pix.qr_code||pix.qr_code===shownCode)return;
        shownCode=pix.qr_code;
        codePanel.replaceChildren();
        if(pix.qr_code_base64&&/^[A-Za-z0-9+/=]+$/.test(pix.qr_code_base64)){
          const qr=document.createElement('img');
          qr.src='data:image/png;base64,'+pix.qr_code_base64;
          qr.alt='QR Code Pix da fatura';
          qr.width=180;
          qr.height=180;
          codePanel.append(qr);
        }
        const copyField=document.createElement('input');
        copyField.value=pix.qr_code;
        copyField.readOnly=true;
        copyField.setAttribute('aria-label','Código Pix Copia e Cola');
        const copy=document.createElement('button');
        copy.type='button';
        copy.className='caseiraoCardAccess';
        copy.textContent='Copiar código Pix';
        copy.onclick=async()=>{
          try{await navigator.clipboard.writeText(copyField.value);copy.textContent='Código copiado';}
          catch{copyField.select();copy.textContent='Copie o código selecionado';}
        };
        const instructions=document.createElement('p');
        instructions.textContent='Cole o código no app do seu banco ou escaneie o QR Code.';
        codePanel.append(copyField,copy,instructions);
      }

      function showPix(pix){
        clearTimeout(timer);
        if(pix.state==='pending'&&pix.id){
          watchedId=pix.id;
          if(Number.isSafeInteger(pix.amount))quote.textContent='Valor do Pix: '+money(pix.amount);
          form.hidden=true;
          statusCheck.hidden=false;
          showCode(pix);
          status.textContent=shownCode?'Aguardando a confirmação do Mercado Pago.':'O Mercado Pago está preparando o Pix.';
          timer=setTimeout(poll,15000);
          return;
        }
        watchedId=shownCode='';
        statusCheck.hidden=true;
        codePanel.replaceChildren();
        form.hidden=true;
        if(pix.state==='paid'){
          status.textContent='Pix confirmado. Atualizando sua fatura…';
          refresh(pix.amount);
          document.dispatchEvent(new Event('caseirao:card-payment-confirmed'));
          return;
        }
        if(pix.state==='review'){
          status.textContent='Pagamento em conferência. Fale com o Caseirão antes de pagar novamente.';
          return;
        }
        if(pix.state==='closed'&&pix.ready===undefined){
          quote.textContent='';
          status.textContent='Este Pix encerrou. Gere um novo código para pagar a fatura.';
          pixRequest('customer_pix_quote').then(updated=>{
            if(panel.isConnected&&token===session)showPix(updated);
          }).catch(error=>{status.textContent=error.message;});
          return;
        }
        if(!pix.ready||pix.amount<=0){
          status.textContent='Esta fatura estará disponível para pagamento quando os pedidos estiverem finalizados.';
          return;
        }
        status.textContent='';
        balance=pix.amount;
        mode.parentElement.hidden=pix.partial_available!==true||balance<2;
        updateAmountField();
        quote.textContent=(pix.state==='pending'?'Pix em andamento: ':'Saldo da fatura: ')+money(balance);
        form.hidden=false;
        if(!panel.hidden)email.focus();
      }

      async function poll(){
        if(checking||!watchedId||!dialog.open||!panel.isConnected||token!==session)return;
        clearTimeout(timer);
        checking=statusCheck.disabled=true;
        try{
          const pix=await pixRequest('customer_pix_status',{id:watchedId});
          if(panel.isConnected&&token===session)showPix(pix.state==='pending'?{...pix,id:watchedId}:pix);
        }catch{
          status.textContent='A confirmação ainda não está disponível. Vamos tentar novamente.';
          timer=setTimeout(poll,15000);
        }finally{checking=statusCheck.disabled=false;}
      }

      statusCheck.onclick=poll;
      form.onsubmit=async event=>{
        event.preventDefault();
        if(submit.disabled)return;
        let partial;
        if(amount.required){
          const match=amount.value.trim().match(/^(\d+)(?:[,.](\d{1,2}))?$/);
          partial=match?Number(match[1])*100+Number((match[2]||'').padEnd(2,'0')):0;
          if(!Number.isSafeInteger(partial)||partial<1||partial>=balance){
            status.textContent='Para pagar parte da fatura, informe um valor entre R$ 0,01 e '+money(balance-1)+'.';
            amount.focus();
            return;
          }
        }
        submit.disabled=true;
        status.textContent='Consultando o Mercado Pago…';
        try{
          const pix=await pixRequest('customer_pix',{email:email.value.trim(),amount:partial});
          if(panel.isConnected&&token===session)showPix(pix);
        }catch(error){status.textContent=error.message;}
        finally{submit.disabled=false;}
      };
      form.hidden=true;
      status.textContent='Consultando o valor da fatura…';
      pixRequest('customer_pix_quote').then(pix=>{
        if(panel.isConnected&&token===session)showPix(pix);
      }).catch(error=>{status.textContent=error.message;form.hidden=false;});
    };
  }

  function setupAccount(dialog){
    const form=dialog.querySelector('form');
    const content=dialog.querySelector('[data-account]');
    const pilotNotice=dialog.querySelector('[data-card-pilot-notice]');
    const input=form.elements.namedItem('token');
    const feedback=dialog.querySelector('[role="status"]');
    const phone=form.elements.namedItem('phone');
    const submit=form.querySelector('button');
    const signout=dialog.querySelector('[data-card-signout]');
    const cardLimit=dialog.querySelector('[data-black-limit]');
    const sampleCaption=dialog.querySelector('[data-black-sample]');
    const sampleLimit=cardLimit.textContent;

    function renderBlackCard(account){
      cardLimit.textContent=account
        ? (Number.isSafeInteger(account.credit_limit)?money(account.credit_limit):'—')
        : sampleLimit;
      sampleCaption.hidden=Boolean(account);
    }

    let pending=false;
    async function load(code,phoneNumber='',pixPaid=null){
      if(pending)return;
      const usingCode=Boolean(phoneNumber);
      const payload=usingCode?{action:'customer_access_code',payload:{phone:phoneNumber,code}}:
        {action:'customer',payload:{token:code}};
      pending=true;
      submit.disabled=signout.disabled=true;
      feedback.textContent='Consultando…';
      try {
        const {result,card}=await requestCard(payload);
        if(!result.ok){
          if(result.status===401&&!usingCode&&token===code){
            remember('');
            renderBlackCard(null);
            form.hidden=false;
            content.replaceChildren();
            signout.hidden=true;
          }
          throw new Error(result.status===429?'Limite de tentativas. Aguarde 10 minutos.':
            result.status===401?'Confira o WhatsApp e o código do cartão.':'Não foi possível abrir o cartão agora.');
        }
        const credential=usingCode?card.session_token:code;
        if(!tokenPattern.test(credential))throw new Error('Não foi possível abrir o cartão agora.');
        remember(credential);
        renderBlackCard(card);
        input.value='';
        phone.value='';
        form.hidden=true;
        pilotNotice.hidden=true;
        signout.hidden=false;
        content.replaceChildren();
        const heading=document.createElement('h3');
        heading.textContent='Minhas faturas';
        heading.className='caseiraoInvoiceHeading';
        const currentDebt=card.charges.reduce((total,charge)=>charge.cancelled_at||charge.payment_id
          ?total:total+charge.principal+charge.interest-(charge.paid_cents||0),0);
        const info=document.createElement('dl');
        info.className='caseiraoCardBalance';
        for(const [label,amount] of [['Limite disponível',card.available],['Limite total',card.credit_limit],['Total em aberto',currentDebt]]){
          const section=document.createElement('div');
          const term=document.createElement('dt');
          const value=document.createElement('dd');
          term.textContent=label;
          value.textContent=money(amount);
          section.append(term,value);
          info.append(section);
        }
        content.append(heading,info);
        if(currentDebt>0){
          const note=document.createElement('p');
          note.className='caseiraoCardPixNotice';
          note.textContent=pixNotice+' O valor para pagar hoje aparece ao abrir o Pix da fatura.';
          content.append(note);
        }
        if(!card.can_shop){
          const blocked=document.createElement('p');
          blocked.textContent='Cartão indisponível para novas compras. Consulte as faturas ou fale com a loja.';
          content.append(blocked);
        }
        const settled=new Map(card.payments.map(item=>[item.id,item]));
        const invoices=new Map();
        for(const charge of card.charges){
          const key=charge.payment_id||charge.due_date;
          if(charge.cancelled_at)continue;
          const entry=invoices.get(key)||{amount:0,principal:0,paidCents:0,due:charge.due_date,orders:[]};
          entry.amount+=charge.principal+charge.interest;
          entry.principal+=charge.principal;
          entry.paidCents+=charge.paid_cents||0;
          entry.orders.push('#'+charge.order_number);
          invoices.set(key,entry);
        }
        const history=document.createElement('details');
        history.className='caseiraoInvoiceHistory';
        const historyLabel=document.createElement('summary');
        historyLabel.textContent='Histórico de pagamentos';
        history.append(historyLabel);
        let recentPartial;
        for(const [key,bill] of invoices){
          const paid=settled.get(key);
          const row=document.createElement('details');
          row.className='caseiraoInvoice';
          const summary=document.createElement('summary');
          const title=document.createElement('strong');
          title.textContent=paid?'Fatura paga':bill.paidCents?'Fatura parcialmente paga':'Fatura em aberto';
          const badge=document.createElement('span');
          badge.className='caseiraoInvoiceStatus';
          badge.dataset.status=paid?'paid':bill.due<card.today?'late':'pending';
          badge.textContent=paid?'Paga':bill.paidCents
            ?(bill.due<card.today?'Parcialmente paga · Vencida':'Parcialmente paga')
            :bill.due<card.today?'Vencida':'Pendente';
          const amount=document.createElement('span');
          const total=bill.amount;
          const remaining=total-bill.paidCents;
          amount.textContent=money(paid?total:remaining);
          const date=document.createElement('span');
          date.textContent='Vencimento: '+due(bill.due);
          const action=document.createElement('span');
          action.className='caseiraoInvoiceDetailsLabel';
          action.textContent='Ver fatura';
          summary.append(title,badge,date,amount,action);

          const breakdown=document.createElement('div');
          breakdown.className='caseiraoInvoiceBreakdown';
          const label=document.createElement('h4');
          label.textContent='Compras da fatura';
          const amounts=document.createElement('dl');
          for(const [name,value] of [
            ['Pedidos',money(bill.principal)],
            ['Taxa do cartão',money(Math.max(0,total-bill.principal))],
            ...(!paid&&bill.paidCents?[
              ['Valor já pago',money(bill.paidCents)],['Saldo restante',money(remaining)]
            ]:[])
          ]){
            const term=document.createElement('dt');
            const valueCell=document.createElement('dd');
            term.textContent=name;
            valueCell.textContent=value;
            amounts.append(term,valueCell);
          }
          const orders=document.createElement('small');
          orders.textContent=bill.orders.join(', ');
          breakdown.append(label,amounts,orders);
          row.append(summary,breakdown);
          if(paid){
            history.append(row);
          }else{
            if(bill.paidCents){
              const notice=document.createElement('p');
              notice.className='caseiraoCardPixNotice';
              notice.textContent='Pagamento parcial confirmado. Você já pagou '+money(bill.paidCents)
                +' e faltam '+money(remaining)+'. Vencimento: '+due(bill.due)+'. '+pixNotice;
              row.append(notice);
              if(pixPaid?.due===bill.due)recentPartial={remaining,due:bill.due};
            }
            addPixButton(row,bill,amount=>load(credential,'',{amount,due:bill.due}),dialog);
            content.append(row);
          }
          if(bill.due===requestedDue||bill.due===pixPaid?.due){
            row.open=true;
            if(paid)history.open=true;
            requestAnimationFrame(()=>row.scrollIntoView({block:'nearest'}));
          }
        }
        if(history.childElementCount>1)content.append(history);
        if(!invoices.size){
          const empty=document.createElement('p');empty.textContent='Nenhuma fatura registrada.';content.append(empty);
        }
        const cancelled=card.charges.filter(charge=>charge.cancelled_at);
        if(cancelled.length){
          const item=document.createElement('p');item.textContent='Compras estornadas · '+cancelled.map(charge=>'#'+charge.order_number).join(', ');content.append(item);
        }
        feedback.textContent=recentPartial
          ?`Pagamento parcial confirmado. Você pagou ${money(pixPaid.amount)}. Faltam ${money(recentPartial.remaining)} até ${due(recentPartial.due)}. ${pixNotice}`
          :pixPaid?`Pix confirmado. Limite disponível atualizado: ${money(card.available)}.`:
          'Você pode pagar por Pix antes, no dia ou depois do vencimento.';
      }catch(error){
        if(!form.hidden)pilotNotice.hidden=false;
        feedback.textContent=error.message;
      }finally{
        pending=false;
        submit.disabled=signout.disabled=false;
      }
    }
    form.onsubmit=event=>{
      event.preventDefault();
      const code=input.value.trim().toLowerCase();
      if(tokenPattern.test(code)){
        load(code);
        return;
      }
      if(!shortCodePattern.test(code)){
        feedback.textContent='Digite o código de 8 a 10 dígitos recebido do Caseirão.';
        return;
      }
      const digits=phone.value.replace(/\D/g,'');
      if(!/^(?:55)?\d{10,11}$/.test(digits)){
        feedback.textContent='Informe o WhatsApp cadastrado com DDD.';
        phone.focus();
        return;
      }
      load(code,digits);
    };
    signout.onclick=()=>{
      remember('');
      renderBlackCard(null);
      form.hidden=false;
      pilotNotice.hidden=false;
      signout.hidden=true;
      input.value='';
      phone.value='';
      content.replaceChildren();
      feedback.textContent='';
      input.focus();
    };
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden||!dialog.open||!token)return;
      const checks=content.querySelectorAll('[data-caseirao-pix-check]:not([hidden])');
      if(checks.length)checks.forEach(check=>check.click());
      else if(!content.querySelector(".caseiraoCardPixPanel:not([hidden])"))load(token);
    });
    return ()=>{if(token)load(token);};
  }

  const requestMessage='Olá! Tenho interesse no Cartão Caseirão. Como faço para solicitar uma análise?';
  const whatsAppLink='https://wa.me/5586988620979?text='+encodeURIComponent(requestMessage);
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','caseiraoCardHeading');
  dialog.className='caseiraoCardDialog';
  dialog.innerHTML=`<header class="caseiraoCardHeader">
    <div class="caseiraoCardHeaderCopy">
      <span class="caseiraoCardBrand">O Caseirão Burger</span>
      <h2 id="caseiraoCardHeading">Meu Cartão Caseirão</h2>
    </div>
    <button type="button" class="caseiraoCardClose" data-card-close aria-label="Fechar">×</button>
  </header>
  <div class="caseiraoCardBody">
    <figure class="caseiraoBlackFigure">
      <div class="caseiraoBlackCard">
        <div class="caseiraoBlackIdentity"><strong>Caseirão</strong><span>Burger</span></div>
        <i class="caseiraoBlackChip" aria-hidden="true"></i>
        <svg class="classicContactless" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 9a5 5 0 0 1 0 6m4-9a10 10 0 0 1 0 12m4-15a15 15 0 0 1 0 18"/></svg>
        <div class="caseiraoBlackDetails">
          <span class="caseiraoBlackHolder" aria-label="Nome oculto">•••• ••••</span>
          <span class="caseiraoBlackLimit"><small>Limite</small><strong data-black-limit>R$ 300,00</strong></span>
        </div>
      </div>
      <figcaption data-black-sample>Modelo ilustrativo</figcaption>
    </figure>
    <form aria-labelledby="caseiraoCardAccessTitle">
      <h3 id="caseiraoCardAccessTitle">Acesse seu cartão</h3>
      <div class="caseiraoCardFields">
        <label>WhatsApp com DDD<input name="phone" type="tel" autocomplete="tel" maxlength="24" placeholder="(86) 00000-0000" aria-describedby="caseiraoCardAccessHint"></label>
        <label>Código privado<input required name="token" type="password" autocomplete="off" maxlength="64" aria-describedby="caseiraoCardAccessHint"></label>
      </div>
      <small id="caseiraoCardAccessHint">Use o WhatsApp cadastrado e o código de 8 a 10 dígitos recebido da loja.</small>
      <button class="caseiraoCardAccess" type="submit">Acessar cartão <span aria-hidden="true">→</span></button>
    </form>
    <div class="caseiraoCardAccount" data-account></div>
    <p class="caseiraoCardFeedback" role="status"></p>
    <button type="button" class="caseiraoCardSignout" data-card-signout hidden>Sair do cartão</button>
    <section class="caseiraoCardPilotNotice" data-card-pilot-notice aria-labelledby="caseiraoCardPilotTitle">
      <h3 id="caseiraoCardPilotTitle">Quer solicitar seu cartão?</h3>
      <p>Compre no Caseirão e pague em até 10 dias, mediante análise da administração.</p>
      <button type="button" class="caseiraoCardContact" data-card-request>Solicite seu Cartão Caseirão</button>
    </section>
  </div>`;
  document.body.append(dialog);
  dialog.querySelector('[data-card-close]').onclick=()=>dialog.close();
  const refreshAccount=setupAccount(dialog);
  const show=()=>{if(!dialog.open){dialog.showModal();refreshAccount();}};
  document.getElementById('caseiraoCardHome')?.addEventListener('click',show);
  if(openedByLink)show();

  const noticeKey='caseirao_card_request_notice_v1';
  const receiptKey='caseirao_card_request_receipt_v1';
  const readLocal=key=>{try{return localStorage.getItem(key);}catch{return null;}};
  const writeLocal=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
  let receipt=readLocal(receiptKey)||'';
  if(!tokenPattern.test(receipt))receipt='';
  const requestEntry=dialog.querySelector('[data-card-request]');
  if(receipt)requestEntry.textContent='Acompanhar solicitação';

  const invitation=document.createElement('section');
  invitation.className='caseiraoCardInvitation';
  invitation.setAttribute('aria-labelledby','caseiraoCardInvitationTitle');
  invitation.innerHTML=`
    <div>
      <h2 id="caseiraoCardInvitationTitle">Quer ter um Cartão Caseirão?</h2>
      <p>Compre no Caseirão e pague em até 10 dias, mediante análise da administração.</p>
    </div>
    <div class="caseiraoCardInvitationActions">
      <button type="button" data-start>Solicite seu Cartão Caseirão</button>
      <button type="button" data-dismiss>Agora não</button>
    </div>`;

  const requestDialog=document.createElement('dialog');
  requestDialog.className='caseiraoCardDialog caseiraoCardRequestDialog';
  requestDialog.setAttribute('aria-labelledby','caseiraoCardRequestTitle');
  requestDialog.innerHTML=`
    <header class="caseiraoCardHeader">
      <div class="caseiraoCardHeaderCopy"><span class="caseiraoCardBrand">Caseirão Burger</span><h2 id="caseiraoCardRequestTitle">Solicitar Cartão Caseirão</h2></div>
      <button type="button" class="caseiraoCardClose" data-close aria-label="Fechar">×</button>
    </header>
    <div class="caseiraoCardBody">
      <p class="caseiraoCardFeedback" role="status"></p>
      <form hidden>
        <fieldset class="caseiraoCardFields">
          <legend>Dados pessoais</legend>
          <label class="caseiraoCardRequestWide">Nome completo<input name="name" autocomplete="name" minlength="2" maxlength="150" required></label>
          <label>CPF<input name="cpf" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00" required></label>
          <label>WhatsApp com DDD<input name="phone" type="tel" autocomplete="tel" maxlength="24" required></label>
        </fieldset>
        <fieldset class="caseiraoCardFields">
          <legend>Endereço residencial</legend>
          <label class="caseiraoCardRequestWide">Rua, número e bairro<textarea name="address" autocomplete="street-address" minlength="5" maxlength="350" rows="2" placeholder="Inclua o complemento, se houver" required></textarea></label>
          <label class="caseiraoCardRequestWide">Cidade<input name="city" autocomplete="address-level2" minlength="2" maxlength="100" placeholder="Ex.: Campo Maior" required></label>
        </fieldset>
        <fieldset class="caseiraoCardFields">
          <legend>Dados profissionais</legend>
          <label>Profissão ou ocupação<input name="occupation" autocomplete="organization-title" minlength="2" maxlength="100" required></label>
          <label>Renda mensal (R$)<input name="income" inputmode="decimal" maxlength="15" placeholder="Ex.: 1.500,00" required></label>
        </fieldset>
        <fieldset class="caseiraoCardFields">
          <legend>Foto do rosto (obrigatória)</legend>
          <small class="caseiraoCardRequestWide" id="caseiraoCardPhotoHelp">Tire uma selfie ou escolha uma foto recente, de frente e com boa iluminação. Só a administração do Caseirão poderá vê-la para conferir sua solicitação.</small>
          <label>Tirar selfie<input type="file" accept="image/*" capture="user" data-card-photo-input aria-describedby="caseiraoCardPhotoHelp"></label>
          <label>Escolher foto<input type="file" accept="image/*" data-card-photo-input aria-describedby="caseiraoCardPhotoHelp"></label>
          <div class="caseiraoCardRequestWide caseiraoCardPhotoPreview" data-card-photo-preview hidden>
            <img alt="Prévia da sua foto">
            <button type="button" data-card-photo-remove>Remover foto</button>
          </div>
          <small class="caseiraoCardRequestWide" role="status" data-card-photo-status></small>
        </fieldset>
        <small>O Caseirão usa esses dados para analisar a solicitação e entrar em contato sobre o cartão. <a href="./privacidade.html" target="_blank" rel="noopener">Política de privacidade</a></small>
        <button type="submit" class="caseiraoCardAccess">Enviar solicitação</button>
      </form>
      <button type="button" class="caseiraoCardContact" data-refresh hidden>Atualizar andamento</button>
    </div>`;
  document.body.append(requestDialog);
  const requestForm=requestDialog.querySelector('form');
  requestForm.elements.cpf.addEventListener('input',event=>{
    const input=event.currentTarget;
    const formatted=formatCpf(input.value);
    if(formatted!==input.value)input.value=formatted;
  });
  const requestFeedback=requestDialog.querySelector('[role="status"]');
  const requestSubmit=requestForm.querySelector('[type="submit"]');
  const photoInputs=[...requestForm.querySelectorAll('[data-card-photo-input]')];
  const photoPreview=requestForm.querySelector('[data-card-photo-preview]');
  const photoImage=photoPreview.querySelector('img');
  const photoStatus=requestForm.querySelector('[data-card-photo-status]');
  const maxPhotoFileSize=12*1024*1024;
  const maxEncodedPhotoLength=Math.ceil(256*1024/3)*4;
  const photoPrefix='data:image/jpeg;base64,';
  let photo='';
  let photoSelection=0;
  let photoBusy=false;

  function clearPhoto(){
    photoSelection++;
    photoBusy=false;
    photo='';
    photoImage.removeAttribute('src');
    photoPreview.hidden=true;
    photoStatus.textContent='';
    photoInputs.forEach(input=>input.value='');
  }

  async function preparePhoto(file){
    if(file.size>maxPhotoFileSize)throw new Error('Escolha uma foto de até 12 MB.');
    const source=URL.createObjectURL(file);
    try{
      const image=new Image();
      image.src=source;
      await image.decode().catch(()=>{throw new Error('Não foi possível abrir essa foto. Tente outra imagem.');});
      if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>48_000_000){
        throw new Error('Escolha uma foto com resolução menor.');
      }
      const scale=Math.min(1,640/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const context=canvas.getContext('2d');
      context.fillStyle='#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const photoUrl=canvas.toDataURL('image/jpeg',0.72);
      if(!photoUrl.startsWith(photoPrefix)||photoUrl.length-photoPrefix.length>maxEncodedPhotoLength){
        throw new Error('Escolha uma foto com resolução menor.');
      }
      return photoUrl;
    }finally{URL.revokeObjectURL(source);}
  }

  requestForm.addEventListener('reset',clearPhoto);
  photoPreview.querySelector('[data-card-photo-remove]').onclick=()=>{
    clearPhoto();
    photoInputs[0].focus();
  };
  photoInputs.forEach(input=>input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    const selection=++photoSelection;
    photoBusy=true;
    photoStatus.textContent='Preparando foto…';
    try{
      const preview=await preparePhoto(file);
      if(selection!==photoSelection)return;
      photo=preview.slice(photoPrefix.length);
      photoImage.src=preview;
      photoPreview.hidden=false;
      photoStatus.textContent='Foto pronta para envio.';
    }catch(error){
      if(selection!==photoSelection)return;
      photoStatus.textContent=error.message||'Não foi possível preparar essa foto.';
    }finally{
      if(selection===photoSelection){
        photoBusy=false;
        photoInputs.forEach(input=>input.value='');
      }
    }
  });
  const requestRefresh=requestDialog.querySelector('[data-refresh]');
  const statusText={
    pending:'Solicitação recebida. Seu pedido está em análise.',
    approved:'Seu cartão foi aprovado. Aguarde o link privado do Caseirão pelo WhatsApp.',
    declined:'A administração analisou sua solicitação e o cartão não foi aprovado neste momento.'
  };
  let returnFocus=null;
  let requestBusy=false;
  let requestStatus=null;
  let requestTimer;

  function dismissInvitation(){
    writeLocal(noticeKey,'1');
    invitation.remove();
  }

  function scheduleRequestRefresh(){
    clearTimeout(requestTimer);
    if(requestDialog.open&&requestStatus==='pending'&&!document.hidden){
      requestTimer=setTimeout(()=>refreshRequest(true),5000);
    }
  }

  function renderRequestStatus(card){
    const {status,approved_limit:limit}=card;
    requestStatus=status;
    const message=status==='approved'&&Number.isSafeInteger(limit)&&limit>0
      ?`Seu Cartão Caseirão foi aprovado com limite de ${money(limit)}. Aguarde o link privado pelo WhatsApp.`
      :statusText[status]||'';
    requestForm.hidden=Boolean(message);
    requestRefresh.hidden=status!=='pending';
    if(requestFeedback.textContent!==message)requestFeedback.textContent=message;
    if(message)requestEntry.textContent='Acompanhar solicitação';
    scheduleRequestRefresh();
  }

  async function refreshRequest(automatic=false){
    if(requestBusy||!requestDialog.open)return;
    clearTimeout(requestTimer);
    requestBusy=requestRefresh.disabled=true;
    requestForm.hidden=true;
    if(!automatic)requestFeedback.textContent='Consultando solicitação…';
    try{
      const {result,card}=await requestCard({action:'request_status',payload:{receipt}});
      if(!result.ok)throw new Error();
      renderRequestStatus(card);
    }catch{
      if(!automatic)requestFeedback.textContent='Não foi possível consultar a solicitação.';
      requestRefresh.hidden=false;
      scheduleRequestRefresh();
    }finally{requestBusy=requestRefresh.disabled=false;}
  }

  function openRequest(trigger){
    const fromAccount=dialog.open;
    if(fromAccount)dialog.close();
    returnFocus=fromAccount||invitation.contains(trigger)?document.getElementById('caseiraoCardHome'):trigger;
    dismissInvitation();
    requestDialog.showModal();
    if(requestBusy)return;
    if(receipt)refreshRequest();
    else renderRequestStatus({status:null});
  }

  requestDialog.querySelector('[data-close]').onclick=()=>requestDialog.close();
  requestDialog.addEventListener('close',()=>{
    clearTimeout(requestTimer);
    returnFocus?.focus();
  });
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(requestTimer);
    if(!document.hidden&&requestStatus==='pending')refreshRequest(true);
  });
  requestRefresh.onclick=()=>refreshRequest();
  requestEntry.onclick=()=>openRequest(requestEntry);
  invitation.querySelector('[data-start]').onclick=event=>openRequest(event.currentTarget);
  invitation.querySelector('[data-dismiss]').onclick=()=>{
    dismissInvitation();
    document.getElementById('caseiraoCardHome')?.focus({preventScroll:true});
  };
  if(!openedByLink&&!token&&!receipt&&!readLocal(noticeKey)){
    document.querySelector('main')?.prepend(invitation);
    writeLocal(noticeKey,'1');
  }

  requestForm.onsubmit=async event=>{
    event.preventDefault();
    if(requestBusy)return;
    if(photoBusy){
      photoStatus.textContent='Aguarde a prévia da foto antes de enviar.';
      return;
    }
    const fields=Object.fromEntries(new FormData(requestForm));
    const name=fields.name.trim(),phone=fields.phone.replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'');
    if(name.length<2||!/^\d{10,11}$/.test(phone)){
      requestFeedback.textContent='Confira o nome e o WhatsApp com DDD.';
      return;
    }
    const cpf=fields.cpf.replace(/\D/g,'');
    if(!/^\d{11}$/.test(cpf)){
      requestFeedback.textContent='Informe os 11 dígitos do CPF.';
      return;
    }
    const address=fields.address.trim(),city=fields.city.trim(),occupation=fields.occupation.trim();
    const income=fields.income.trim();
    const monthly_income=/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(income)
      ? Math.round(Number(income.replaceAll('.','').replace(',','.'))*100)
      : /^\d+(?:[,.]\d{1,2})?$/.test(income) ? Math.round(Number(income.replace(',','.'))*100) : NaN;
    if(address.length<5||city.length<2||occupation.length<2||!Number.isSafeInteger(monthly_income)||monthly_income>1000000000){
      requestFeedback.textContent='Confira o endereço, a cidade, a profissão e a renda mensal.';
      return;
    }
    if(!photo){
      photoStatus.textContent='Envie uma foto do seu rosto para continuar.';
      photoInputs[0].focus();
      return;
    }
    if(!receipt){
      receipt=Array.from(crypto.getRandomValues(new Uint8Array(32)),part=>part.toString(16).padStart(2,'0')).join('');
      writeLocal(receiptKey,receipt);
    }
    requestBusy=requestSubmit.disabled=true;
    photoInputs.forEach(input=>input.disabled=true);
    photoPreview.querySelector('button').disabled=true;
    requestFeedback.textContent='Enviando solicitação…';
    const payload={name,phone,cpf,address,city,occupation,monthly_income,receipt,photo};
    try{
      const {result,card}=await requestCard({action:'submit_request_v3',payload});
      if(!result.ok)throw new Error(card.error||'Não foi possível enviar a solicitação. Tente novamente.');
      renderRequestStatus(card);
      if(!card.status){
        requestForm.hidden=true;
        requestFeedback.textContent='Se já houver solicitação ou cartão para esse WhatsApp, fale com o Caseirão para acompanhar.';
        const contact=document.createElement('a');
        contact.href=whatsAppLink;
        contact.target='_blank';
        contact.rel='noopener noreferrer';
        contact.textContent=' Falar no WhatsApp';
        requestFeedback.append(contact);
      }
      requestForm.reset();
    }catch(error){
      requestFeedback.textContent=error instanceof TypeError?'Não foi possível enviar a solicitação. Tente novamente.':error.message;
    }finally{
      requestBusy=requestSubmit.disabled=false;
      photoInputs.forEach(input=>input.disabled=false);
      photoPreview.querySelector('button').disabled=false;
    }
  };

  function describe(quote,breakdown,panel){
    const ratio=quote.total/quote.principal;
    const monthly=(ratio**(30/quote.days)-1)*100;
    const yearly=(ratio**(365/quote.days)-1)*100;
    const header=document.createElement('div');
    header.className='caseiraoQuoteHeader';
    const cardIcon=document.createElement('span');
    cardIcon.className='caseiraoQuoteCardIcon';
    cardIcon.setAttribute('aria-hidden','true');
    const heading=document.createElement('h3');
    heading.textContent='Cartão Caseirão';
    header.append(cardIcon,heading);

    const highlights=document.createElement('dl');
    highlights.className='caseiraoQuoteHighlights';
    const amounts=document.createElement('dl');
    amounts.className='caseiraoQuoteAmounts';
    function line(list,label,amount,className=''){
      const row=document.createElement('div');
      if(className)row.className=className;
      const name=document.createElement('dt');
      name.textContent=label;
      const value=document.createElement('dd');
      value.textContent=amount;
      row.append(name,value);
      list.append(row);
    }
    line(highlights,'Total a pagar na fatura',money(quote.total),'caseiraoQuoteTotal');
    line(highlights,'Vencimento',due(quote.due_date),'caseiraoQuoteDue');

    if(Number.isSafeInteger(breakdown?.products)){
      line(amounts,'Produtos',money(breakdown.products));
      if(breakdown.delivery>0)line(amounts,'Entrega',money(breakdown.delivery));
      if(breakdown.discount>0)line(amounts,'Descontos','− '+money(breakdown.discount));
    }
    line(amounts,'Total à vista',money(quote.principal));
    line(amounts,`Juros por ${quote.days} ${quote.days===1?'dia':'dias'}`,money(quote.interest));
    line(amounts,'Limite após a compra',money(quote.remaining));

    const rates=document.createElement('p');
    rates.className='caseiraoQuoteRates';
    rates.textContent=`Juros efetivos ${percent.format(monthly)}% ao mês · CET ${percent.format(yearly)}% ao ano`;
    const terms=document.createElement('div');
    terms.className='caseiraoQuoteTerms';
    for(const text of [
      'Credor: O Caseirão Burger · Av. Monsenhor Mateus, 340, Campo Maior–PI · caseiraopedidos.api.br',
      'Você pode pagar parte da fatura por Pix. O saldo restante mantém o vencimento. Em atraso, novas compras ficam bloqueadas.'
    ]){
      const row=document.createElement('p');
      row.textContent=text;
      terms.append(row);
    }
    panel.replaceChildren(header,highlights,amounts,rates,terms);
    panel.hidden=false;
  }

  async function checkoutNotice(panel,isCurrent){
    const session=token;
    if(!session)return;
    const {result,card}=await requestCard({action:'customer',payload:{token:session}});
    if(!isCurrent()||session!==token||!result.ok)return;
    const partials=new Map();
    for(const charge of card.charges){
      if(charge.cancelled_at||charge.payment_id)continue;
      const bill=partials.get(charge.due_date)||{paid:0,total:0};
      bill.paid+=charge.paid_cents||0;
      bill.total+=charge.principal+charge.interest;
      partials.set(charge.due_date,bill);
    }
    panel.replaceChildren();
    for(const [date,bill] of [...partials].sort(([a],[b])=>a.localeCompare(b))){
      const remaining=bill.total-bill.paid;
      if(!bill.paid||remaining<=0)continue;
      const line=document.createElement('p');
      line.textContent='Pagamento parcial confirmado. Você já pagou '+money(bill.paid)
        +' e faltam '+money(remaining)+'. Vencimento: '+due(date)+'.'
        +(date<card.today?' Esta fatura está vencida. Quite o saldo para voltar a usar o cartão.':'');
      panel.append(line);
    }
    if(!panel.childElementCount)return;
    const limit=document.createElement('p');
    limit.textContent='Limite disponível agora: '+money(card.available)+'. '+pixNotice;
    const open=document.createElement('button');
    open.type='button';
    open.className='caseiraoCardAccess';
    open.textContent='Ver faturas e pagar';
    open.onclick=show;
    panel.append(limit,open);
    panel.hidden=false;
  }

  window.caseiraoCard={
    token:()=>token,
    mount(lookup){
      const payment=lookup('#payment');
      const cardOption=[...payment.options].find(option=>option.value==='Cartão Caseirão');
      cardOption.hidden=!token;
      cardOption.disabled=!token;
    },
    describe,
    checkoutNotice
  };
})();


