(() => {
  'use strict';
  const admin=document.currentScript.dataset.mode==='central';
  const root='https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/';
  const request=window.fetch.bind(window);
  const pin=()=>sessionStorage.getItem('caseirao_admin_pin')||'';
  const zone='America/Sao_Paulo';
  const date=value=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:zone}).format(new Date(value));
  function el(tag,text,props={}) {
    const node=document.createElement(tag);
    if (text) node.textContent=text;
    return Object.assign(node,props);
  }
  function takeStorage(key,value) {
    try {
      if (value!==undefined) sessionStorage.setItem(key,value);
      return sessionStorage.getItem(key);
    } catch { return null; }
  }
  async function api(action,data={}) {
    const res=await request(root+'desafio-bairros',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(admin?{...data,action,pin:pin()}:{...data,action})});
    const json=await res.json();
    if (!res.ok||json.error) throw new Error(json.error||'Desafio indisponível.');
    return json;
  }
  function button(text,action,status) {
    const b=el('button',text,{type:'button'});
    b.addEventListener('click',async()=>{
      b.disabled=true;
      if(status)status.textContent='';
      try { await action(); }
      catch(e){ if(status)status.textContent=e.message; }
      finally { b.disabled=false; }
    });
    return b;
  }
  function label(parent,text,input) {
    const wrapper=el('label',text);
    wrapper.append(input);
    parent.append(wrapper);
    return input;
  }
  function choice(list,placeholder) {
    const select=el('select');
    select.append(new Option(placeholder,''));
    for(const item of list)select.append(new Option(item.name,item.id));
    return select;
  }
  async function adminScreen(content,status) {
    content.replaceChildren(el('p','Carregando…'));
    const {campaign,ranking,neighborhoods}=await api('status');
    content.replaceChildren();
    if (!campaign?.id||campaign.closed_at) {
      if(campaign?.reward_day) content.append(el('p','Último frete premiado em '+campaign.reward_day.split('-').reverse().join('/')));
      const end=label(content,'Encerramento · horário de Campo Maior',el('input',null,{type:'datetime-local',required:true}));
      const group=el('fieldset'); group.append(el('legend','Bairros participantes'));
      const checks=neighborhoods.map(n=>label(group,n.name,el('input',null,{type:'checkbox',value:n.id,checked:true})));
      content.append(group,button('Abrir desafio',async()=>{
        if(!end.reportValidity())return;
        await api('open',{ends:new Date(end.value+'-03:00').toISOString(),neighborhoods:checks.filter(n=>n.checked).map(n=>n.value)});
        await adminScreen(content,status);
      },status));
      return;
    }
    content.append(el('p','Encerramento em '+date(campaign.ends_at)));
    const table=el('table');
    const head=el('tr');
    for(const title of ['Bairro','Entregas concluídas','Por convite'])head.append(el('th',title));
    const thead=el('thead'); thead.append(head); table.append(thead);
    const tbody=el('tbody');
    for(const row of ranking) {
      const tr=el('tr');
      for(const cell of [row.name,row.orders,row.invited])tr.append(el('td',String(cell)));
      tbody.append(tr);
    }
    table.append(tbody); content.append(table);
    content.append(button('Atualizar placar',()=>adminScreen(content,status),status));
    if(Date.parse(campaign.ends_at)<=Date.now()&&Number(ranking[0]?.orders)>0) {
      const winner=label(content,'Bairro campeão',choice(ranking.filter(item=>item.orders===ranking[0].orders),'Selecione'));
      const day=label(content,'Data do frete grátis',el('input',null,{type:'date',required:true}));
      content.append(button('Publicar resultado e frete grátis',async()=>{
        if(!winner.value)throw new Error('Escolha o campeão.');
        if(!day.reportValidity())return;
        await api('close',{campaign:campaign.id,winner:winner.value,reward_day:day.value});
        await adminScreen(content,status);
      },status));
    }
    content.append(button('Recolher desafio',async()=>{
      if(!window.confirm('Recolher o desafio sem publicar prêmio?'))return;
      await api('archive',{campaign:campaign.id});
      await adminScreen(content,status);
    },status));
  }
  function central() {
    const dialog=el('dialog',null,{className:'desafio-bairros desafio-dialog'});
    dialog.setAttribute('aria-label','Desafio dos Bairros');
    const status=el('p'); status.setAttribute('role','status');
    const content=el('div');
    const header=el('header'); header.append(el('h2','Desafio dos Bairros'),button('Fechar',()=>dialog.close(),status));
    dialog.append(header,status,content); document.body.append(dialog);
    const item=button('Desafio dos Bairros',async()=>{
      if(!dialog.open)dialog.showModal();
      await adminScreen(content,status);
    },status);
    const fallback=el('div',null,{className:'desafio-bairros desafio-fallback'});
    function mount() {
      const main=document.getElementById('admContent');
      if(!pin()||!main) {
        item.remove(); fallback.remove();
        if(dialog.open)dialog.close();
        return;
      }
      const points=document.querySelector('#proSidebar [data-pro-tab="fidelidade_pontos"]');
      if(points) {
        item.className='proNavButton';
        if(points.nextElementSibling!==item)points.after(item);
        fallback.remove();
      } else {
        item.className='';
        if(item.parentElement!==fallback)fallback.append(item);
        if(!fallback.isConnected)main.before(fallback);
      }
    }
    mount();
    new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});
  }
  function inviteUrl(campaign,neighborhood) {
    const url=new URL(location.pathname,location.origin);
    url.searchParams.set('desafio',campaign);
    url.searchParams.set('bairro',neighborhood.id);
    const message='Bora torcer por '+neighborhood.name+' no Desafio dos Bairros do Caseirão? 🍔 '+url.href;
    return 'https://wa.me/?text='+encodeURIComponent(message);
  }
  function watchCheckout(campaign,invite,onOrder) {
    window.fetch=async function(input,options) {
      const res=await request(input,options);
      let url;
      try { url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href); }
      catch { return res; }
      if(url.pathname.endsWith('/functions/v1/create-order') && res.ok) {
        void res.clone().json().then(async order=>{
          if(!order.tracking_code)return;
          takeStorage('desafio_tracking',order.tracking_code);
          if(invite) {
            await api('attribute',{tracking:order.tracking_code,campaign,neighborhood:invite.id}).catch(()=>{});
          }
          onOrder();
        }).catch(()=>{});
      }
      return res;
    };
  }
  async function storefront() {
    const data=await api('view');
    if(!data.id&&!data.winner)return;
    const section=el(data.winner?'section':'details',null,{className:'desafio-bairros desafio-banner'});
    const anchor=document.querySelector('#cats')||document.querySelector('.searchShell')||document.querySelector('main > section.quick');
    if(anchor)anchor.after(section);
    else (document.querySelector('main')||document.body).prepend(section);
    if(data.winner) {
      section.append(el('h2',data.winner+' venceu!'),el('p','Frete grátis para o bairro em '+data.reward_day.split('-').reverse().join('/')+'.'));
      return;
    }
    const query=new URLSearchParams(location.search);
    if(query.get('desafio')===data.id&&data.neighborhoods.some(n=>n.id===query.get('bairro'))) {
      takeStorage('desafio_invite',data.id+'|'+query.get('bairro'));
    }
    const [savedCampaign,savedNeighborhood]=(takeStorage('desafio_invite')||'').split('|');
    const invite=savedCampaign===data.id?data.neighborhoods.find(n=>n.id===savedNeighborhood):null;
    const title=invite?'Bora torcer por '+invite.name+'?':'Desafio dos Bairros';
    const summary=el('summary',null,{className:'desafio-summary'});
    const trophy=el('span',null,{className:'desafio-trophy'});
    trophy.setAttribute('aria-hidden','true');
    trophy.append(el('span','🏆'));
    const heading=el('span',null,{className:'desafio-heading'});
    heading.append(el('strong',title),el('small','Frete grátis pro bairro campeão'));
    const action=el('span',data.finished?'Ver resultado':'Participar',{className:'desafio-action'});
    const chevron=el('span','⌄',{className:'desafio-chevron'});
    chevron.setAttribute('aria-hidden','true');
    action.append(chevron);
    summary.append(trophy,heading,action);
    const panel=el('div',null,{className:'desafio-panel'});
    section.append(summary,panel);
    const lead=data.finished?'Resultado em breve':data.leader?data.leader+' está na liderança':'Desafio em andamento';
    panel.append(el('strong',lead),el('p','Encerramento em '+date(data.ends_at)+'.'));
    if(data.finished)return;
    if(invite)panel.append(el('p','Seu pedido conta para o bairro da entrega.'));
    const select=label(panel,'Seu bairro',choice(data.neighborhoods,'Selecione seu bairro'));
    const storageKey='desafio_bairro_entrega';
    const [selectedCampaign,storedId]=(takeStorage(storageKey)||'').split('|');
    let selectedId=selectedCampaign===data.id&&data.neighborhoods.some(n=>n.id===storedId)?storedId:'';
    select.value=selectedId||invite?.id||'';
    window.caseiraoChallengeDeliveryNeighborhood=()=>Date.now()<Date.parse(data.ends_at)?selectedId:'';
    const share=el('a','Convidar no WhatsApp',{className:'desafio-share',target:'_blank',rel:'noopener noreferrer'});
    function updateLink() {
      const selected=data.neighborhoods.find(n=>n.id===select.value);
      if(selected)share.href=inviteUrl(data.id,selected);
      else share.removeAttribute('href');
      share.setAttribute('aria-disabled',String(!selected));
    }
    select.addEventListener('change',()=>{
      selectedId=select.value;
      takeStorage(storageKey,data.id+'|'+selectedId);
      updateLink();
    });
    updateLink();
    panel.append(share);
    const progress=el('p'); progress.setAttribute('role','status'); panel.append(progress);
    async function refresh() {
      const tracking=takeStorage('desafio_tracking');
      if(!tracking)return;
      const result=await api('progress',{tracking}).catch(()=>({}));
      if(result.counted)progress.textContent='Seu pedido contou pra '+result.neighborhood+'!';
    }
    watchCheckout(data.id,invite,refresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
    setInterval(()=>{if(!document.hidden)void refresh();},60000);
    await refresh();
  }
  if(admin)central();
  else storefront().catch(error=>console.warn('Desafio dos Bairros:',error.message));
})();
