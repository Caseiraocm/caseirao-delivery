(() => {
  'use strict';
  const script = document.currentScript;
  const admin = script.dataset.mode === 'central';
  const endpoint = 'https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/oficina-caseirao';
  const pin = () => sessionStorage.getItem('caseirao_admin_pin') || '';
  const money = value => Number(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const phases = {draft:'Rascunho',create:'Recebendo receitas',vote:'Votação',sale:'Na chapa',closed:'Encerrada'};
  function el(tag, value, attrs = {}) {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    Object.assign(node,attrs);
    return node;
  }
  function button(label, handler, secondary = false) {
    const node=el('button',label,{type:'button',className:secondary?'secondary':''});
    node.addEventListener('click',()=>run(node,handler));
    return node;
  }
  function field(container, label, attrs, tag='input') {
    const wrapper=el('label',label);
    const input=el(tag,null,attrs);
    wrapper.append(input);
    container.append(wrapper);
    return input;
  }
  async function api(action,data={}) {
    const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(admin?{...data,action,pin:pin()}:{...data,action})});
    const result=await res.json();
    if (!res.ok || result.error) throw new Error(result.error || 'A Oficina está indisponível.');
    return result;
  }
  const dialog=el('dialog',null,{className:'oficina'});
  dialog.setAttribute('aria-label',admin?'Administrar Oficina Caseirão':'Oficina Caseirão');
  const bar=el('div',null,{className:'oficina-bar'});
  const heading=el('h2','Oficina Caseirão');
  bar.append(heading,button('Fechar',()=>dialog.close(),true));
  const status=el('p'); status.setAttribute('role','status');
  const content=el('div',null,{className:'oficina-grid'});
  dialog.append(bar,status,content);
  document.body.append(dialog);
  async function run(node,handler) {
    node.disabled=true;
    status.textContent='';
    try { await handler(); }
    catch(error) { status.textContent=error.message || 'Tente novamente.'; }
    finally { node.disabled=false; }
  }
  function card(title,text) {
    const section=el('section',null,{className:'oficina-card'});
    section.append(el('h3',title));
    if (text) section.append(el('p',text));
    return section;
  }
  function chooser(container,label,list,value,format) {
    const select=field(container,label,{required:true},'select');
    select.append(new Option('Selecione',''));
    list.forEach(item=>select.append(new Option(format(item),value(item))));
    return select;
  }
  function recipeCard(recipe) {
    return card(recipe.title,'Por '+recipe.author+' · '+recipe.ingredients.join(', '));
  }
  function submitOnEnter(form,control) {
    control.type='submit';
    form.addEventListener('submit',event=>{event.preventDefault(); if(event.submitter!==control)control.click();});
  }
  function open() {
    if (!dialog.open) dialog.showModal();
    content.replaceChildren();
  }
  async function customer(campaign) {
    open();
    if (!campaign) {
      content.append(card('Nenhuma edição aberta','Quando a próxima edição começar, ela vai aparecer aqui.'));
      return;
    }
    heading.textContent=campaign.title;
    const phase=campaign.phase;
    if (phase==='sale' || phase==='closed') {
      const winning=campaign.recipes.find(recipe=>recipe.id===campaign.winner);
      if (!winning) return;
      const winner=recipeCard(winning);
      winner.append(el('p',campaign.sold+' unidades em pedidos concluídos.'));
      if (campaign.product) {
        const product=campaign.product;
        winner.append(el('p',money(product.price)+' · '+product.remaining+' disponíveis'));
        winner.append(button('Encontrar no cardápio',()=>{
          const search=document.getElementById('search');
          if (!search) throw new Error('Procure por '+product.name+' no cardápio.');
          search.value=product.name;
          search.dispatchEvent(new Event('input',{bubbles:true}));
          dialog.close();
          search.scrollIntoView({block:'center'});
          search.focus({preventScroll:true});
        }));
      } else winner.append(el('p',phase==='closed'?'Edição encerrada.':'Lanche indisponível no momento.'));
      const shareUrl=new URL(location.href);
      shareUrl.search=''; shareUrl.hash=''; shareUrl.searchParams.set('oficina',campaign.id);
      winner.append(button('Compartilhar o lanche',async()=>{
        if (navigator.share) await navigator.share({title:winning.title,url:shareUrl.href});
        else if (navigator.clipboard) {await navigator.clipboard.writeText(shareUrl.href);status.textContent='Link copiado.';}
        else { const url=field(winner,'Link do lanche',{value:shareUrl.href,readOnly:true}); url.select(); }
      },true));
      content.append(winner);
      return;
    }
    const account=card('Participar com o Clube Pontos','Use o código privado da sua carteira para registrar sua receita, voto ou resposta.');
    const wallet=field(account,'Código da carteira',{type:'password',maxLength:64,autocomplete:'off'});
    const send=(action,data)=>api(action,{...data,campaign:campaign.id,wallet:wallet.value.trim()});
    content.append(account);
    if (phase==='create') {
      const section=card('Seu lanche pode ir pra chapa','Escolha de 2 a 8 ingredientes. O nome da receita e seu apelido aparecem se ela for finalista.');
      const form=el('form',null,{className:'oficina-grid'});
      const author=field(form,'Apelido de autor',{required:true,maxLength:32});
      const title=field(form,'Nome do hambúrguer',{required:true,maxLength:52});
      const ingredients=el('fieldset');
      ingredients.append(el('legend','Ingredientes'));
      const checks=campaign.ingredients.map(item=>field(ingredients,item.name,{type:'checkbox',value:item.name}));
      const sendRecipe=button('Enviar minha receita',async()=>{
        if (!form.reportValidity()) return;
        await send('submit',{title:title.value,author:author.value,ingredients:checks.filter(item=>item.checked).map(item=>item.value)});
        form.reset();
        status.textContent='Receita enviada. Volte para ver as finalistas!';
      });
      form.append(ingredients,sendRecipe);
      submitOnEnter(form,sendRecipe);
      section.append(form);
      content.append(section);
    } else {
      for (const recipe of campaign.recipes) {
        const candidate=recipeCard(recipe);
        candidate.append(button('Votar neste hambúrguer',async()=>{
          await send('vote',{recipe:recipe.id});
          status.textContent='Seu voto foi registrado.';
        }));
        content.append(candidate);
      }
    }
    const quiz=card('Quiz do Caseirão','Acerte pelo menos 2 de 3 para ganhar '+campaign.bonus+' ponto(s). Uma tentativa por edição.');
    const form=el('form',null,{className:'oficina-grid'});
    for (const [index,question] of campaign.quiz.entries()) {
      const group=el('fieldset');
      group.append(el('legend',question.question));
      question.options.forEach((answer,i)=>field(group,answer,{type:'radio',name:'quiz-'+index,required:true,value:String(i)}));
      form.append(group);
    }
    const sendQuiz=button('Enviar respostas',async()=>{
      if (!form.reportValidity()) return;
      const answers=Array.from(new FormData(form).values(),Number);
      const result=await send('quiz',{answers});
      status.textContent='Você acertou '+result.score+'/3. '+(result.bonus?result.bonus+' ponto(s) no extrato do Clube.':'Bônus de pontos: 0.');
    });
    form.append(sendQuiz);
    submitOnEnter(form,sendQuiz);
    quiz.append(form);
    content.append(quiz);
  }
  const defaultQuiz=[
    ['Qual destes nomes também é o nome da casa?',['Caseirão','Demorô','Mata Fome'],0],
    ['Em que cidade fica o Caseirão?',['Teresina','Campo Maior','Altos'],1],
    ['Como se chama nosso programa de pontos?',['Clube Pontos','Meu Hambúrguer','Oficina Caseirão'],0],
  ];
  async function adminHome() {
    open();
    heading.textContent='Oficina Caseirão';
    const {campaigns}=await api('admin-list');
    const creation=card('Criar edição');
    const title=field(creation,'Nome da edição',{maxLength:60,value:'Seu hambúrguer no Caseirão'});
    const bonus=field(creation,'Pontos por acerto no quiz',{type:'number',min:0,max:30,value:'5'});
    const ingredients=field(creation,'Ingredientes e custo em centavos, um por linha',{rows:5,placeholder:'Pão brioche | 180\nHambúrguer | 450\nQueijo | 120'},'textarea');
    const questions=defaultQuiz.map(([question,options,answer],index)=>{
      const group=el('fieldset');
      group.append(el('legend','Pergunta '+(index+1)));
      const label=field(group,'Pergunta',{value:question,maxLength:120});
      const choices=options.map((option,i)=>field(group,'Opção '+(i+1),{value:option,maxLength:80}));
      const right=chooser(group,'Resposta correta',[1,2,3],String,String); right.value=String(answer+1);
      creation.append(group);
      return ()=>({question:label.value,options:choices.map(choice=>choice.value),answer:Number(right.value)-1});
    });
    creation.append(button('Salvar rascunho',async()=>{
      const lines=ingredients.value.split('\n').filter(line=>line.trim());
      const parsed=lines.map(line=>{
        const parts=line.split('|').map(part=>part.trim());
        if (parts.length!==2 || !/^\d+$/.test(parts[1])) throw new Error('Em cada linha, use Ingrediente | custo em centavos.');
        return {name:parts[0],cost:Number(parts[1])};
      });
      const result=await api('admin-new',{title:title.value,bonus:Number(bonus.value),ingredients:parsed,quiz:questions.map(read=>read())});
      await adminDetail(result.id);
      status.textContent='Rascunho salvo.';
    }));
    for (const campaign of campaigns) {
      const edition=card(campaign.title,phases[campaign.phase]);
      edition.append(button('Gerenciar edição',()=>adminDetail(campaign.id),true));
      content.append(edition);
    }
    content.append(creation);
  }
  async function adminDetail(id) {
    const {campaign,recipes}=await api('admin-detail',{campaign:id});
    heading.textContent=campaign.title;
    content.replaceChildren(button('Voltar às edições',adminHome,true),el('p',phases[campaign.phase]));
    async function phase(next,extra={}) {
      await api('admin-phase',{campaign:id,phase:next,...extra});
      await adminDetail(id);
    }
    if (campaign.phase==='draft') content.append(button('Abrir para receber receitas',()=>phase('create')));
    for (const recipe of recipes) {
      const entry=recipeCard(recipe);
      entry.append(el('p','Custo informado dos ingredientes '+money(recipe.cost_cents/100)+' · '+recipe.votes+' voto(s)'+(recipe.finalist?' · Finalista':'')));
      if (campaign.phase==='create') entry.append(button(recipe.finalist?'Remover das finalistas':'Selecionar finalista',async()=>{
        await api('admin-finalist',{campaign:id,recipe:recipe.id,finalist:!recipe.finalist});
        await adminDetail(id);
      },true));
      content.append(entry);
    }
    if (campaign.phase==='create') content.append(button('Abrir votação',()=>phase('vote')));
    if (campaign.phase==='vote') {
      const setup=card('Lançar receita vencedora','Vincule um produto reservado para esta edição, já cadastrado com estoque controlado. Ao encerrar a edição, esse produto será desativado.');
      const {products}=await api('admin-products');
      const finalist=chooser(setup,'Receita vencedora',recipes.filter(r=>r.finalist),r=>r.id,r=>r.title+' · '+r.votes+' voto(s)');
      const product=chooser(setup,'Produto do cardápio',products,p=>p.id,p=>p.name+' · '+money(p.price)+' · '+p.stock_quantity+' em estoque');
      setup.append(button('Iniciar venda',async()=>{
        if (!finalist.reportValidity() || !product.reportValidity()) return;
        await phase('sale',{recipe:finalist.value,product:product.value});
      }));
      content.append(setup);
    }
    if (['create','vote','sale'].includes(campaign.phase)) content.append(button('Encerrar edição',async()=>{
      if (window.confirm('Encerrar esta edição?')) await phase('closed');
    },true));
  }
  async function mount() {
    if (admin) {
      const entry=el('div',null,{className:'oficina oficina-central',hidden:!pin()});
      entry.append(button('Oficina Caseirão',adminHome));
      document.body.append(entry);
      const sync=()=>{entry.hidden=!pin(); if(entry.hidden && dialog.open)dialog.close();};
      new MutationObserver(sync).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
      return;
    }
    const edition=new URL(location.href).searchParams.get('oficina');
    const data=await api('view',edition?{edition}:{});
    if (!data.campaign && !edition) return;
    const hero=el('section',null,{className:'oficina oficina-banner'});
    const text=el('div');
    text.append(el('h2',data.campaign?.title||'Oficina Caseirão'),
      el('p',data.campaign?.phase==='vote'?'Escolha o próximo hambúrguer do Caseirão.':
        (['sale','closed'].includes(data.campaign?.phase)?'Uma receita criada por cliente.':'Crie sua receita e responda ao quiz.')));
    const launch=async()=>{
      const latest=await api('view',edition?{edition}:{});
      await customer(latest.campaign);
    };
    hero.append(text,button('Abrir Oficina',async()=>{open(); await launch();}));
    const anchor=document.querySelector('main > section.quick');
    if (anchor) anchor.before(hero);
    else (document.querySelector('main')||document.body).prepend(hero);
    if (edition) await launch();
  }
  mount().catch(error=>console.warn('Oficina Caseirão:',error.message));
})();
