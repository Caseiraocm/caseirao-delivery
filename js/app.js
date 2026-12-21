(()=>{"use strict";const e=e=>document.querySelector(e),t=e=>[...document.querySelectorAll(e)],a=e=>Number(e||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}),o=e=>Math.round(100*(Number(e)||0))/100,i=e=>String(e||"").replace(/\D/g,""),n=e=>String(e??"").replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[e]));let s={settings:{},products:[],neighborhoods:[],addons:[],product_addons:[],coupons:[]},r=[],c="__START__",d="",l="delivery",u=null,p=0,m=null;const b="18:00",h="23:30";let g=!1,y="",f=null,k=0,C="";function S(t){const a=e("#cats");if(!a)return;const o=[...a.querySelectorAll("[data-cat]")],i=o.find(e=>e.dataset.cat===t)||o.find(e=>"Todos"===e.dataset.cat);if(!i)return;if(o.forEach(e=>e.classList.toggle("on",e===i)),C===i.dataset.cat)return;C=i.dataset.cat;const n=i.offsetLeft-(a.clientWidth-i.offsetWidth)/2;a.scrollTo({left:Math.max(0,n),behavior:"smooth"})}function x(){if(k=0,"Todos"!==c||d.trim())return void S(c);const t=e("#products"),a=t?[...t.querySelectorAll(".card[data-product-category]")]:[];if(!t||!a.length)return void S("Todos");const o=e("#cats"),i=Math.max((o?.getBoundingClientRect().bottom||0)+18,.32*window.innerHeight);if(t.getBoundingClientRect().top>i)return void S("Todos");let n=a[0].dataset.productCategory||"Todos";for(const e of a){if(!(e.getBoundingClientRect().top<=i))break;n=e.dataset.productCategory||n}S(n)}function $(){k||(k=requestAnimationFrame(x))}function _(e){const[t,a]=String(e||"00:00").split(":").map(Number);return 60*t+a}const A="[[MANUAL_OPEN]]";
const storeClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Fortaleza", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});
const localWeekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function L(fallbackOpen = Boolean(s.settings?.store_open), now = new Date()) {
  const settings = s.settings || {};
  if (settings.bread_sold_out) return {open:false, warning:false, reason:"bread", message:"Nossos pães acabaram por enquanto. Os pedidos voltam assim que houver reposição."};
  const opening = _(String(settings.open_time || b).slice(0, 5));
  const closing = _(String(settings.close_time || h).slice(0, 5));
  const parts = Object.fromEntries(storeClock.formatToParts(now).map(part => [part.type, part.value]));
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  const weekday = localWeekdays.indexOf(parts.weekday) + 1;
  const overnight = closing <= opening;
  const openingDay = overnight && minute < closing ? (weekday + 5) % 7 + 1 : weekday;
  const closedDays = Array.isArray(settings.closed_weekdays) ? settings.closed_weekdays : [];
  const inHours = overnight ? minute >= opening || minute < closing : minute >= opening && minute < closing;
  const modernSchedule = Array.isArray(settings.closed_weekdays);
  const manual = modernSchedule
    ? typeof settings.manual_store_open === "boolean" &&
      (!settings.manual_store_until || now.getTime() < Date.parse(settings.manual_store_until))
    : fallbackOpen && String(settings.status_text || "").startsWith(A);
  if (manual) {
    const open = modernSchedule ? settings.manual_store_open : fallbackOpen;
    return {open, warning:false, reason:"manual", message:open?"":"O atendimento foi encerrado por agora."};
  }
  const open = modernSchedule && settings.schedule_enabled
    ? inHours && !closedDays.includes(openingDay)
    : fallbackOpen && (!settings.schedule_enabled || inHours);
  const remaining = (closing - minute + 1440) % 1440;
  const warning = open && Boolean(settings.schedule_enabled) && remaining > 0 && remaining <= 30;
  return {open, warning, reason:"schedule", message:open?"":"O atendimento está fechado. Você já pode reservar seu pedido."};
}
function w(){return g}function T(t=L()){const a=e("#automaticStoreNotice");if(!a)return;if(t.reason==="bread"){a.className="automaticStoreNotice closedNow";a.textContent=t.message;return;}const o=s.settings||{},n=String(o.close_time||h).slice(0,5);if(t.open&&!t.warning)return a.className="automaticStoreNotice hidden",void a.replaceChildren();a.classList.toggle("hidden",t.open&&!t.warning),a.classList.toggle("closingSoon",t.warning),a.classList.toggle("closedNow",!t.open),a.innerHTML=t.warning?`<span class="automaticStoreIcon" aria-hidden="true">⏰</span><span class="automaticStoreCopy"><b>Fecharemos em breve</b><small>Faça seu pedido até ${n.replace(":","h")}.</small></span>`:`<span class="automaticStoreIcon" aria-hidden="true">🌙</span><span class="automaticStoreCopy"><b>Loja fechada no momento</b><small>Você já pode agendar seu pedido para um horário de atendimento.</small></span>`}function E(){const e=L();if(e.reason==="bread"){H(`<div class="head"><h2>Pedidos pausados</h2><button class="x" data-close>×</button></div><div class="notice">${n(e.message)}</div>`);return;}H(`<div class="head"><h2>Loja fechada</h2><button class="x" data-close>×</button></div><div class="notice"><b>Não estamos recebendo novos pedidos agora.</b><br>${n(e.message)}</div><div class="operationHint">Seu carrinho continuará salvo para você pedir quando a loja abrir.</div>`)}try{const e=JSON.parse(localStorage.getItem("caseirao_v2_cart")||"[]");r=Array.isArray(e)?e.filter(e=>e&&e.product&&"object"==typeof e.product&&e.product.id&&Number.isFinite(Number(e.qty))&&Number(e.qty)>0).map(e=>({...e,key:String(e.key||crypto.randomUUID()),qty:Math.min(30,Math.max(1,Math.floor(Number(e.qty)))),addons:Array.isArray(e.addons)?e.addons.filter(e=>e&&"object"==typeof e):[],note:String(e.note||"")})):[]}catch{r=[]}async function M(e,t={},timeout=12e3){const a=new AbortController,o=setTimeout(()=>a.abort(),timeout);try{const o=await fetch("https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/"+e,{cache:"no-store",...t,signal:a.signal});let i={};try{i=await o.json()}catch{}if(!o.ok||i.error){const err=new Error(i.error||i.detail||`Erro ${o.status}`);err.httpStatus=o.status;err.code=i.code;throw err;}return i}catch(e){if("AbortError"===e.name)throw new Error("Servidor demorou para responder. Tente novamente.");throw e}finally{clearTimeout(o)}}const N=async(e,t)=>{const a=await M(e,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(t)});return"validate-coupon"===e?function(e,t={}){const a=e&&"object"==typeof e?e:{},i=a.coupon&&"object"==typeof a.coupon?a.coupon:a,n={...(s.coupons||[]).find(e=>String(e.code||"").trim().toUpperCase()===String(t.code||"").trim().toUpperCase())||{},...i},r=String(n.type||n.discount_type||"").toLowerCase(),c=Number(n.value??n.discount_value??n.percent??n.percentage??0);let d=Number(a.discount??a.discount_amount??a.coupon_discount??i.discount??i.discount_amount??0),l=Number(a.delivery_discount??a.delivery_discount_amount??i.delivery_discount??i.delivery_discount_amount??0);return d||l||("percent"===r||"percentage"===r?d=Number(t.subtotal||0)*c/100:"fixed"===r||"value"===r||"amount"===r?d=Math.min(Number(t.subtotal||0),c):"free_delivery"===r&&(l=Number(t.delivery_fee||0))),{...a,...n,code:String(a.code||n.code||t.code||"").trim().toUpperCase(),discount:o(Math.max(0,d)),delivery_discount:o(Math.max(0,l))}}(a,t):a},P=(product,payment)=>Number(product.promo_price)>0&&(!payment||payment==="Pix"||payment==="Dinheiro")?Number(product.promo_price):Number(product.price||0),q=()=>r.reduce((e,t)=>e+t.qty,0),I=(payment=e("#payment")?.value)=>r.reduce((e,t)=>e+(P(t.product,payment)+t.addons.reduce((e,t)=>e+Number(t.price||0),0))*t.qty,0);function D() {
  try {
    localStorage.setItem("caseirao_v2_cart", JSON.stringify(r));
  } catch { /* The cart remains available during this visit. */ }

  const itemCount = q();
  e("#cartBtn").toggleAttribute("data-empty", itemCount === 0);
  e("#cartLabel").textContent = `Carrinho • ${itemCount} ${itemCount === 1 ? "item" : "itens"}`;
  e("#cartTotal").textContent = a(I());
}
let F=null,O=null;function H(a){O&&(clearInterval(O),O=null),document.body.classList.contains("modal-open")||(F=document.activeElement),f&&(clearInterval(f),f=null),document.body.classList.add("modal-open"),e("#modal").innerHTML=`<div class="overlay"><section class="sheet" role="dialog" aria-modal="true" aria-label="Detalhes do pedido">${a}</section></div>`,e(".overlay").onclick=e=>{e.target.classList.contains("overlay")&&j()},t("[data-close]").forEach(e=>e.onclick=j),requestAnimationFrame(()=>{const t=e("#modal .sheet"),a=t?.querySelector("h2");a&&(a.id="activeDialogTitle",t.setAttribute("aria-labelledby",a.id)),t?.querySelectorAll(".field").forEach(e=>{const t=e.querySelector(":scope > label"),a=e.querySelector("input[id],select[id],textarea[id]");t&&a&&!t.htmlFor&&(t.htmlFor=a.id)}),t?.querySelector("button,input,select,textarea,a[href]")?.focus()})}function j(){O&&(clearInterval(O),O=null),f&&(clearInterval(f),f=null),document.body.classList.remove("modal-open"),e("#modal").innerHTML="",F?.focus?.()}function R() {
  const carousel = window.CaseiraoBalcao;
  if (!carousel) return;
  carousel.render(e("#banner"), carousel.read(s.settings || {}, s.products), {
    onAction(slide) {
      if (slide.target === "promos") {
        e("#promoBtn")?.click();
        return;
      }
      if (slide.target === "product" && s.products.some(product => String(product.id) === slide.value && product.active !== false && !product.sold_out)) {
        Q(slide.value);
        return;
      }
      const category = slide.target === "category" ? slide.value : "Todos";
      const buttons = t("[data-cat]");
      const categoryButton = buttons.find(button => button.dataset.cat === category);
      const search = e("#search");
      if (search.value) {
        search.value = "";
        search.dispatchEvent(new Event("input"));
      }
      t("[data-cat]").find(button => button.dataset.cat === (categoryButton ? category : "Todos"))?.click();
      e("#menuHeading").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  });
}
let showPointsHighlight = false;
function addPointsHighlight(track) {
  const card = document.createElement("article");
  card.className = "bestCard bestPointsCard";
  card.innerHTML = `
    <span class="bestPointsLabel">Clube Pontos</span>
    <span class="bestPointsMark" aria-hidden="true">✧</span>
    <strong class="bestPointsTitle">Cada compra vale pontos!</strong>
    <p>Peça pelo cardápio digital, junte pontos e troque por brindes do Caseirão.</p>
    <button type="button" class="bestPointsButton">Ver meus pontos e brindes <span aria-hidden="true">→</span></button>`;
  card.querySelector("button").onclick = () => e("#loyaltyBtn")?.click();
  track.children[0].after(card);
}
function B(){const o=e("#bestSection"),i=e("#bestTrack"),c=e("#bestTitle"),l=e("#bestDots");if(!o||!i)return;const u=s.settings||{},p=Number(u.cashback_percent||0),m=w(),v=[...s.products].filter(e=>!1!==e.active),b=v.filter(e=>!e.sold_out&&!0===e.featured).slice(0,8),h=v.filter(e=>!e.sold_out&&Number(e.sold_qty||0)>0).sort((e,t)=>Number(t.sold_qty||0)-Number(e.sold_qty||0)).slice(0,6),g=b.length>0,y=g?b:h;if(o._autoSlide&&(clearInterval(o._autoSlide),o._autoSlide=null),!y.length)return o.classList.add("hidden"),void(l&&(l.innerHTML=""));c&&(c.textContent=g?"Destaques do Caseirão":"Mais pedidos"),i.innerHTML=y.map(e=>`<article class="bestCard" data-featured="${g?"1":"0"}"><div class="bestPic" data-label="${g?"DESTAQUE":"MAIS PEDIDO"}">${e.image_url?`<img src="${n(e.image_url)}" alt="${n(e.name)}" loading="lazy">`:"SEM FOTO"}</div><div class="bestBody"><div class="bestName">${n(e.name)}</div><div class="bestMeta">${g?n(e.description||""):`${Number(e.sold_qty||0)} pedidos registrados`}</div><div class="bestPrice">${Number(e.promo_price)>0?`<span class="old">${a(e.price)}</span>`:""}${a(P(e))}</div>${u.cashback_enabled&&p>0?'<span class="cashTag">Cashback nesta compra</span>':""}<button class="bestAdd" data-best="${e.id}" ${m?"":"disabled"}>${m?"Adicionar":"Loja fechada"}</button></div></article>`).join(""),showPointsHighlight&&addPointsHighlight(i),t("[data-best]").forEach(e=>e.onclick=()=>{e.disabled||Q(e.dataset.best)}),o.classList.remove("hidden");const f=[...i.querySelectorAll(".bestCard")];let k=0,C=!1,S=0;const x=()=>{l&&(l.innerHTML=f.length>1?f.map((e,t)=>`<i class="${t===k?"on":""}"></i>`).join(""):"")};x(),i.onscroll=()=>{S||(S=requestAnimationFrame(()=>{if(S=0,f.length<2)return;const e=i.scrollLeft;let t=0,a=1/0;f.forEach((o,i)=>{const n=Math.abs(o.offsetLeft-4-e);n<a&&(a=n,t=i)}),t!==k&&(k=t,x())}))};const $=()=>{C=!0},_=()=>{C=!1};i.onpointerdown=$,i.onpointerup=_,i.onpointercancel=_,i.onmouseenter=$,i.onmouseleave=_,f.length>1&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&(o._autoSlide=setInterval(()=>{var e;C||i.matches(":focus-within")||"visible"!==document.visibilityState||(e=k+1,f.length<2||(k=(e+f.length)%f.length,x(),i.scrollTo({left:Math.max(0,f[k].offsetLeft-4),behavior:"smooth"})))},3200))}
function U(){const o=s.settings||{},i=L(!!o.store_open),r=i.open;e("#storeName").textContent=o.store_name||"O Caseirão Burger",e("#storeStatus").textContent=r?i.warning?`Fecharemos às ${String(o.close_time||h).slice(0,5).replace(":","h")}`:function(e=s.settings||{}){return String(e.status_text||"Aberto").replace(A,"").trim()||"Aberto"}(o):i.reason==="bread"?"Pedidos pausados":"Fechado no momento",e("#storeStatus").className=r?"open":"closed",T(i),document.body.classList.toggle("automaticStoreClosed",!r),R(),B();const l=e=>{const t=String(e||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();return t.includes("hamburg")?0:t.includes("combo")?1:t.includes("bebida")?2:t.includes("suco")?3:t.includes("batata")?99:10},u=[...new Set(s.products.filter(e=>!1!==e.active).map(e=>e.category||"Outros"))];u.sort((e,t)=>l(e)-l(t));const p=["Todos",...u];"__START__"===c&&(c="Todos"),e("#cats").innerHTML=p.map(e=>`<button class="chip ${e===c?"on":""}" data-cat="${n(e)}">${n(e)}</button>`).join(""),t("[data-cat]").forEach(e=>e.onclick=()=>{c=e.dataset.cat,C="",U(),"Todos"===c&&requestAnimationFrame(x)});const m=d.trim().toLowerCase(),v=s.products.filter(e=>!1!==e.active&&("Todos"===c||(e.category||"Outros")===c)&&(!m||(e.name+" "+(e.description||"")).toLowerCase().includes(m))).map((e,t)=>({p:e,index:t})).sort((e,t)=>"Todos"===c&&l(e.p.category)-l(t.p.category)||e.index-t.index).map(e=>e.p);e("#products").innerHTML=v.length?v.map(e=>`<article class="card" data-product-category="${n(e.category||"Outros")}"><div class="pic">${e.image_url?`<img src="${n(e.image_url)}" alt="${n(e.name)}" loading="lazy">`:"SEM FOTO"}</div><div class="body"><div class="name">${n(e.name)}</div>${Number(e.promo_price)>0?'<span class="promo">PROMO NO PIX OU DINHEIRO</span>':""}<div class="desc">${n(e.description||"")}</div></div><div class="cardBottom"><div class="price">${Number(e.promo_price)>0?`<span class="old">${a(e.price)}</span>`:""}${a(P(e))}</div><button class="primary" data-add="${e.id}" ${e.sold_out?"disabled":r?`aria-label="Adicionar ${n(e.name)}"`:""}>${e.sold_out?"Esgotado":r?"Adicionar":"Reservar +"}</button></div></article>`).join(""):'<div class="empty">Nenhum produto encontrado.</div>',t("[data-add]").forEach(e=>e.onclick=()=>Q(e.dataset.add)),D(),requestAnimationFrame(x)}function Q(o){if(s.settings?.bread_sold_out)return E();if(!w())return E();const i=s.products.find(e=>String(e.id)===String(o));if(!i)return;const combo=window.CaseiraoComboDrinks,drinks=combo.options(s,i.id);const c=function(e){const t=new Set(s.product_addons.filter(t=>String(t.product_id)===String(e.id)).map(e=>String(e.addon_id)));return s.addons.filter(e=>!1!==e.active&&!e.sold_out&&t.has(String(e.id))&&!combo.includes(e.id))}(i);let d=1;const drinkDraft=[];H(`<div class="productDetail">\n<div class="productHero">${i.image_url?`<img src="${n(i.image_url)}" alt="${n(i.name)}">`:'<div class="productNoPhoto">Sem foto</div>'}<button class="productClose" data-close aria-label="Fechar">×</button></div>\n<div class="productInfo"><div class="productTitleRow"><div><h2>${n(i.name)}</h2>${Number(i.promo_price)>0?'<span class="promo">PROMO NO PIX OU DINHEIRO</span>':""}<div class="productQtyTop"><span>Quantidade</span><div class="productQtyControl"><button type="button" id="productQtyMinus" aria-label="Diminuir quantidade">−</button><b id="productQtyValue">1</b><button type="button" id="productQtyPlus" aria-label="Aumentar quantidade">+</button></div></div></div><div class="productDetailPrice">${Number(i.promo_price)>0?`<small>${a(i.price)}</small>`:""}<b>${a(P(i))}</b></div></div>\n${i.description?`<p class="productDescription">${n(i.description)}</p>`:""}\n<div class="detailDivider"></div>
${drinks.length?'<div id="comboDrinkChoices" class="comboDrinkGroup"></div>':''}\n<div class="field productOptions"><div class="optionTitle"><b>Adicionais</b><small>${c.length?"Escolha como preferir":"Nenhum adicional disponível"}</small></div>${c.length?c.map(e=>`<label class="addon premiumAddon"><input type="checkbox" data-addon="${e.id}"><span class="grow"><b>${n(e.name)}</b></span><strong>+ ${a(e.price)}</strong></label>`).join(""):'<div class="notice">Sem adicionais para este item.</div>'}</div>\n<div class="field"><label>Alguma observação?</label><textarea id="itemNote" class="textarea" placeholder="Ex.: sem cebola, molho separado..."></textarea></div>\n<div class="detailAction"><button id="confirmAdd" class="primary">Adicionar <span id="detailQtyText">1 item</span> ao carrinho • <span id="detailTotal">${a(P(i))}</span></button></div>\n</div></div>`);const l=()=>{const o=t("[data-addon]:checked").reduce((e,t)=>{const a=s.addons.find(e=>String(e.id)===String(t.dataset.addon));return e+Number(a?.price||0)},0),n=e("#detailTotal");n&&(n.textContent=a((P(i)+o)*d));const r=e("#productQtyValue");r&&(r.textContent=String(d));const c=e("#detailQtyText");c&&(c.textContent=`${d} ${1===d?"item":"itens"}`);const l=e("#productQtyMinus");l&&(l.disabled=d<=1)};
  const drinkBox=e("#comboDrinkChoices");
  const drawDrinks=()=>{
    if(!drinkBox)return;
    drinkBox.innerHTML=combo.fields(drinks,d,drinkDraft);
    drinkBox.querySelectorAll("[data-combo-drink]").forEach(select=>{
      select.onchange=()=>{drinkDraft[Number(select.dataset.comboDrink)]=select.value;};
    });
  };
  t("[data-addon]").forEach(input=>input.onchange=l);
  e("#productQtyMinus").onclick=()=>{if(d>1){d--;l();drawDrinks();}};
  e("#productQtyPlus").onclick=()=>{if(d<30){d++;l();drawDrinks();}};
  l();drawDrinks();
  e("#confirmAdd").onclick=()=>{
    const addons=t("[data-addon]:checked").map(input=>s.addons.find(addon=>String(addon.id)===String(input.dataset.addon))).filter(Boolean);
    const maxAddons=drinks.length?9:10;
    if(addons.length>maxAddons)return alert(`Escolha no máximo ${maxAddons} adicionais por item.`);
    const note=e("#itemNote").value.trim();
    if(drinkBox){
      const counts=new Map();
      for(const select of drinkBox.querySelectorAll("[data-combo-drink]")){
        const option=drinks.find(drink=>drink.id===select.value&&drink.available);
        if(!option){select.focus();return alert("Escolha o refrigerante de cada combo.");}
        counts.set(option,(counts.get(option)||0)+1);
      }
      for(const [option,qty] of counts)r.push({key:crypto.randomUUID(),product:i,addons:[...addons,option.addon],note,qty});
    }else r.push({key:crypto.randomUUID(),product:i,addons,note,qty:d});
    D();j();
  };
}function z(){const paused=s.settings?.bread_sold_out,free=window.caseiraoPoints?.hasSelected(),o=q()+Number(Boolean(free)),i=L().open;H(`<div class="cartSheet"><div class="head cartHead"><div><small>Confira antes de continuar</small><h2>Seu pedido</h2></div><button class="x" data-close aria-label="Fechar">×</button></div><div class="cartSummaryTop"><span>${o} ${1===o?"item":"itens"} no carrinho</span><strong>${a(I())}</strong></div><div id="lines" class="cartLines"></div><div class="cartTotals"><div class="sumrow"><span>Subtotal</span><b>${a(I())}</b></div><div class="cartHint">${paused?n(L().message):i?"Taxa de entrega, cupom e cashback são calculados na próxima etapa.":"A loja está fechada. Escolha data e horário para reservar seu pedido."}</div></div><button id="checkout" class="primary cartCheckout" ${!paused&&(r.length||free)?"":"disabled"}><span>${paused?"Pedidos pausados":i?"Continuar":"Agendar pedido"}</span><b>${paused?"":i?`${a(I())} →`:String(s.settings?.open_time||b).slice(0,5).replace(":","h")}</b></button></div>`),e("#lines").innerHTML=r.length?r.map(e=>{const t=P(e.product)+e.addons.reduce((e,t)=>e+Number(t.price||0),0),o=t*e.qty;return`<article class="cartItem"><div class="cartItemPhoto">${e.product.image_url?`<img src="${n(e.product.image_url)}" alt="${n(e.product.name)}">`:"<span>🍔</span>"}</div><div class="cartItemBody"><div class="cartItemTop"><div class="cartItemName">${n(e.product.name)}</div><button class="cartRemove" data-remove="${e.key}" type="button" aria-label="Remover item">Remover</button></div>${e.addons.length?`<div class="cartItemMeta">${e.addons.map(e=>`+ ${n(e.name)}`).join(" · ")}</div>`:""}${e.note?`<div class="cartItemNote">Obs.: ${n(e.note)}</div>`:""}<div class="cartItemBottom"><div class="qty cartQty"><button data-q="${e.key}" data-d="-1" type="button">−</button><b>${e.qty}</b><button data-q="${e.key}" data-d="1" type="button">+</button></div><div class="cartItemPrice"><small>${e.qty>1?`${a(t)} cada`:""}</small><strong>${a(o)}</strong></div></div></div></article>`}).join(""):free?'':'<div class="cartEmpty"><div class="cartEmptyIcon">🛒</div><b>Seu carrinho está vazio</b><span>Escolha um lanche do Caseirão para começar.</span></div>',t("[data-q]").forEach(e=>e.onclick=()=>{const t=r.find(t=>t.key===e.dataset.q);t&&(t.qty+=Number(e.dataset.d),t.qty<=0&&(r=r.filter(e=>e.key!==t.key)),D(),z())}),t("[data-remove]").forEach(e=>e.onclick=()=>{r=r.filter(t=>t.key!==e.dataset.remove),D(),z()}),window.caseiraoPoints?.cart?.(e("#lines")),e("#checkout").onclick=i&&!free?openRouletteCheckout:()=>X(!1)}const W=()=>"delivery"===l?Number(s.neighborhoods.find(t=>String(t.id)===String(e("#hood")?.value))?.fee||0):0;function J(){try{const e=JSON.parse(localStorage.getItem("caseirao_customer")||"{}");return e&&"object"==typeof e&&!Array.isArray(e)?e:{}}catch{return{}}}let V={};function G(){const e=(e,t)=>document.querySelector(e)?.value??V[t]??"";for(const t of["name","phone","email","fiscalCpf","street","number","hood","complement","reference","payment","cardRequestedMode","change","coupon","cashbackUse","notes","scheduleMode","scheduledFor"])V[t]=e("#"+t,t)}function addStoreCardChoice(field, payment){
  const option=[...payment.options].find(item=>item.value==="Cartão Caseirão");
  if(!option||option.disabled)return;
  const choices=field.querySelector(".paymentChoices");
  if(!choices)return;
  const button=document.createElement("button");
  button.type="button";
  button.dataset.payment=option.value;
  const title=document.createElement("b");
  title.textContent="▣ Cartão Caseirão";
  const caption=document.createElement("small");
  caption.textContent="Pague na fatura da loja";
  button.append(title,caption);
  choices.append(button);
}
function addOnlineCardChoices(field){
  const choices=field.querySelector(".paymentChoices"); if(!choices)return;
  const button=document.createElement("button"); button.type="button"; button.dataset.payment="Cartão online crédito";
  const title=document.createElement("b"); title.textContent="💳 Crédito online";
  const caption=document.createElement("small"); caption.textContent="À vista pelo Mercado Pago";
  button.append(title,caption); choices.append(button);
}
function addMachineCardChoices(field,payment,type){
  if(type!=="delivery" || !field || !payment || field.querySelector("[data-machine-toggle]"))return;
  const choices=field.querySelector(".paymentChoices"); if(!choices)return;
  const toggle=document.createElement("button"); toggle.type="button"; toggle.dataset.machineToggle="true";
  toggle.setAttribute("aria-expanded","false");
  const title=document.createElement("b"); title.textContent="💳 Cartão na maquininha";
  const caption=document.createElement("small"); caption.textContent="O entregador leva a máquina";
  toggle.append(title,caption); choices.append(toggle);
  const panel=document.createElement("div"); panel.className="machinePaymentPanel"; panel.dataset.machinePanel="true"; panel.hidden=true;
  const info=document.createElement("p"); info.textContent="Pague ao receber. Escolha a modalidade do cartão.";
  const modes=document.createElement("div"); modes.className="machinePaymentModes";
  for(const [value,label] of [["Cartão de crédito","Crédito"],["Cartão de débito","Débito"]]){
    const button=document.createElement("button"); button.type="button"; button.dataset.payment=value; button.textContent=label; modes.append(button);
  }
  panel.append(info,modes); choices.after(panel);
  const notice=document.createElement("p"); notice.className="machinePaymentNotice"; notice.dataset.machineNotice="true";
  notice.textContent="Não conseguiu pagar online? Escolha Cartão na maquininha para pagar ao entregador.";
  notice.hidden=true; panel.after(notice);
  toggle.onclick=()=>{
    if(toggle.getAttribute("aria-expanded")==="true"){
      field.dataset.machineOpen="false";
      if(!payment.value)payment.value="Pix";
    }else{
      field.dataset.machineOpen="true";
      payment.value="";
    }
    payment.dispatchEvent(new Event("change"));
  };
}
function syncMachineCardChoices(field,payment){
  const toggle=field?.querySelector("[data-machine-toggle]"); if(!toggle)return;
  const panel=field.querySelector("[data-machine-panel]"),notice=field.querySelector("[data-machine-notice]");
  const physical=["Cartão de crédito","Cartão de débito"].includes(payment.value);
  if(physical)field.dataset.machineOpen="true";
  else if(payment.value)field.dataset.machineOpen="false";
  const open=field.dataset.machineOpen==="true";
  panel.hidden=!open; toggle.classList.toggle("on",open); toggle.setAttribute("aria-expanded",String(open));
  notice.hidden=payment.value!=="Cartão online crédito";
}
function K(){const t=e("#send"),a=t?.closest(".sheet");if(!a||a.dataset.checkoutOrganized)return;a.dataset.checkoutOrganized="1",a.classList.add("checkoutSheet");const o=a.querySelector(":scope>.head"),i=o?.querySelector("h2");o&&o.classList.add("checkoutHead"),i&&(i.insertAdjacentHTML("beforebegin",'<small class="checkoutEyebrow">ÚLTIMA ETAPA</small>'),i.insertAdjacentHTML("afterend",'<span class="checkoutIntro">Preencha seus dados e confira tudo antes de enviar.</span>'));const n=a.querySelector(":scope>.seg"),s=e("#name")?.closest(".field"),r=e("#phone")?.closest(".field"),c=e("#address"),d=e("#payment"),u=d?.closest(".field"),p=e("#pixEmailField"),m=e("#caseiraoPixCheckoutNotice"),v=e("#change")?.closest(".field"),b=e("#coupon")?.closest(".field"),h=e("#checkCash")?.closest(".field"),g=e("#notes")?.closest(".field"),y=e("#sum"),f=a.querySelector(".checkoutFooter");if(e("#name")&&(e("#name").placeholder="Digite seu nome completo",e("#name").autocomplete="name"),e("#phone")&&(e("#phone").placeholder="(86) 99999-9999",e("#phone").autocomplete="tel"),e("#notes")&&(e("#notes").placeholder="Ex.: sem cebola, entregar na portaria..."),n){const e={delivery:["🛵 Entrega","Receba no seu endereço"],pickup:["📦 Retirada","Busque no Caseirão"],local:["🍔 No local","Consumir no estabelecimento"]};n.querySelectorAll("[data-type]").forEach(t=>{const a=e[t.dataset.type];a&&(t.innerHTML=`<b>${a[0]}</b><small>${a[1]}</small>`)})}const k=(e,t,a)=>{const o=document.createElement("div");return o.className="checkoutSectionTitle",o.innerHTML=`<i>${e}</i><div><b>${t}</b><span>${a}</span></div>`,o},C=k("1","Seus dados","Informe quem vai receber o pedido."),S=k("2","Como você quer receber?","Escolha entrega, retirada ou consumo no local."),x="delivery"===l?k("3","Endereço da entrega","Preencha rua, número e bairro corretamente."):null,$=k("delivery"===l?"4":"3","Forma de pagamento","Escolha como deseja pagar."),_=k("delivery"===l?"5":"4","Descontos e observações","Cupom, cashback e recados são opcionais.");x&&c.prepend(x),u&&!u.querySelector(".paymentChoices")&&(u.classList.add("paymentField"),d.insertAdjacentHTML("afterend",'<div class="paymentChoices"><button type="button" data-payment="Pix"><b>◆ Pix</b><small>Pagamento pelo celular</small></button><button type="button" data-payment="Dinheiro"><b>💵 Dinheiro</b><small>Pague ao receber</small></button></div>'),addOnlineCardChoices(u),addMachineCardChoices(u,d,l),addStoreCardChoice(u,d),u.querySelectorAll("[data-payment]").forEach(e=>e.onclick=()=>{d.value=e.dataset.payment,d.dispatchEvent(new Event("change"))})),b?.classList.add("checkoutExtra"),h?.classList.add("checkoutExtra"),o.after(...[e("#scheduleChoice"),C,s,r,S,n,c,$,u,e("#caseiraoCardQuote"),p,m,v,_,b,h,g,e("#paymentPromoNotice"),y,f||t].filter(Boolean));const A=()=>{u?.querySelectorAll("[data-payment]").forEach(e=>e.classList.toggle("on",e.dataset.payment===d.value));syncMachineCardChoices(u,d);};d?.addEventListener("change",A),A()}function X(restoreCheckout=!1){if(s.settings?.bread_sold_out)return E();if(!w())return E();restoreCheckout?G():(u=null,p=0,V={...J(),payment:!r.length&&window.caseiraoPoints?.hasSelected()?"Dinheiro":"Pix"});const c=s.neighborhoods.filter(e=>!1!==e.active),d=V;
if(l==='delivery'&&!d.hoodChosenInCheckout){
  const challengeNeighborhood=window.caseiraoChallengeDeliveryNeighborhood?.();
  if(challengeNeighborhood&&c.some(neighborhood=>String(neighborhood.id)===challengeNeighborhood)){
    d.hood=challengeNeighborhood;
    d.hoodChosenInCheckout=true;
  }
}
H(`<div class="head"><div><h2>Finalizar pedido</h2></div><button class="x" data-close aria-label="Fechar">×</button></div><div class="seg"><button data-type="delivery">Entrega</button><button data-type="pickup">Retirada</button><button data-type="local">No local</button></div><div class="field"><label>Nome *</label><input id="name" autocomplete="name" class="input" value="${n(d.name||"")}"></div><div class="field"><label>WhatsApp *</label><input id="phone" autocomplete="tel" class="input" inputmode="tel" value="${n(d.phone||"")}"></div><div class="field" id="pixEmailField"><label>E-mail para pagamento Pix *</label><input id="email" class="input" type="email" autocomplete="email" value="${n(d.email||"")}" placeholder="seuemail@exemplo.com"><small>Usado somente para gerar o pagamento Pix.</small></div><div id="address"></div><div class="field"><label>Cupom de desconto</label><div class="line"><input id="coupon" class="input" value="${n(d.coupon||"")}" placeholder="Digite o código"><button id="applyCoupon" class="secondary" type="button">Aplicar cupom</button></div><div id="couponMsg"></div></div><div class="field"><label>Cashback</label><p class="cashbackHelp">1. Confira o WhatsApp acima  2. Consulte seu saldo  3. Digite o valor  4. Aplique</p><button id="checkCash" class="secondary cashbackCheck" type="button">Consultar meu saldo</button><div id="cashbackEntry" class="cashbackEntry hidden"><div class="cashbackValue"><span>R$</span><input id="cashbackUse" class="input" inputmode="decimal" value="${n(d.cashbackUse||"")}" placeholder="0,00"></div><button id="applyCash" class="primary" type="button">Aplicar cashback</button></div><div id="cashMsg"></div></div><div class="field"><label>Pagamento</label><select id="payment" class="select"><option>Pix</option><option>Dinheiro</option><option value="Cartão online crédito">Cartão online crédito</option>${l==="delivery"?'<option value="">Escolha a modalidade</option><option value="Cartão de crédito">Cartão de crédito</option><option value="Cartão de débito">Cartão de débito</option>':""}<option hidden disabled>Cartão Caseirão</option></select></div><aside id="caseiraoCardQuote" hidden aria-live="polite" aria-label="Cotação do Cartão Caseirão"></aside><div class="field"><label>Troco para</label><input id="change" inputmode="decimal" class="input" value="${n(d.change||"")}" placeholder="Ex.: 50,00"></div><div class="field"><label>Observações</label><textarea id="notes" class="textarea">${n(d.notes||"")}</textarea></div><p id="paymentPromoNotice" class="notice" hidden aria-live="polite"></p><div id="sum" class="sum"></div><div class="checkoutFooter"><div><small>Total do pedido</small><strong id="checkoutFooterTotal">${a(I())}</strong></div><button id="send" class="primary">Enviar pedido</button></div>`),cardCheckout=null,changeCheckout=null,window.caseiraoCard?.mount(e),t("[data-type]").forEach(e=>{e.classList.toggle("on",e.dataset.type===l),e.onclick=()=>{G(),l=e.dataset.type,u=null,p=0,X(!0)}}),"delivery"===l&&(e("#address").innerHTML=`<div class="field"><label for="fiscalCpf">CPF para a nota fiscal *</label><input id="fiscalCpf" class="input" inputmode="numeric" autocomplete="off" maxlength="14" required aria-describedby="fiscalCpfHelp" value="${n(d.fiscalCpf||"")}" placeholder="000.000.000-00"><small id="fiscalCpfHelp">Obrigatório para entrega. Informe seu CPF para que o Caseirão possa emitir a Nota Fiscal de Consumidor Eletrônica (NFC-e) do pedido.</small></div><div class="field"><label>Rua / Avenida *</label><input id="street" autocomplete="address-line1" class="input" value="${n(d.street||"")}" placeholder="Nome da rua"></div><div class="field"><label>Número *</label><input id="number" inputmode="numeric" class="input" value="${n(d.number||"")}" placeholder="Nº"></div><div class="field"><label>Bairro *</label><select id="hood" class="select"><option value="">Selecione seu bairro</option>${c.map(e=>`<option value="${e.id}" ${String(d.hood||"")===String(e.id)?"selected":""}>${n(e.name)} • ${a(e.fee)}</option>`).join("")}</select></div><div class="field"><label>Complemento</label><input id="complement" autocomplete="address-line2" class="input" value="${n(d.complement||"")}" placeholder="Casa, bloco, apartamento..."></div><div class="field"><label>Ponto de referência</label><input id="reference" class="input" value="${n(d.reference||"")}" placeholder="Ex.: próximo à praça"></div>`),"delivery"!==l&&(e("#address").innerHTML=`<div class="pickupLocation"><b>${"pickup"===l?"Retire seu pedido no Caseirão":"Esperamos você no Caseirão"}</b><br>Av. Monsenhor Matheus, 340 · Flores<br>Campo Maior – PI<br><a href="${me}" target="_blank" rel="noopener">Ver localização no mapa ↗</a></div>`);const m=()=>{
const promotionNotice=e("#paymentPromoNotice");
const payment=e("#payment").value;
promotionNotice.hidden=!r.some(({product})=>Number(product.promo_price)>0);
promotionNotice.textContent=payment==="Pix"||payment==="Dinheiro"
  ?"Preço promocional no Pix ou dinheiro."
  :"Preço normal dos itens aplicado. A promoção vale no Pix ou dinheiro.";
const t=Number(u?.discount||0)+Number(u?.delivery_discount||0),roulette=currentRouletteDiscount(),o=Math.max(0,I()+W()-t-roulette),i=Math.max(0,o-p);e("#sum").innerHTML=`<div class="sumrow"><span>Produtos</span><b>${a(I())}</b></div><div class="sumrow"><span>Entrega</span><b>${a(W())}</b></div>${t?`<div class="sumrow discount"><span>Cupom aplicado</span><b>− ${a(t)}</b></div>`:""}${roulette?`<div class="sumrow discount"><span>${activeRouletteReward()?.reward.kind==='free_delivery'?'Entrega grátis da roleta':'Desconto da roleta'}</span><b>− ${a(roulette)}</b></div>`:activeRouletteReward()?.reward.kind==='free_delivery'?'<div class="notice">Entrega grátis da roleta. Selecione seu bairro para conferir o total.</div>':activeRouletteReward()?.reward.kind==='gift'?`<div class="sumrow discount"><span>Brinde da roleta · ${n(activeRouletteReward().reward.label)}</span><b>Grátis</b></div>`:rouletteReward&&e('#coupon')?.value.trim()?'<div class="notice">Use o cupom ou o benefício da roleta.</div>':''}${p?`<div class="sumrow discount"><span>Cashback aplicado</span><b>− ${a(p)}</b></div>`:""}<div class="sumrow total"><span>Total a pagar</span><b>${a(i)}</b></div>${roulette&&o===0?'<div class="notice">Total zerado. Selecione Dinheiro para enviar sem cobrança.</div>':''}`;const n=e("#checkoutFooterTotal");n&&(n.textContent=a(i)),cardCheckout?.pricesChanged(a(i)),changeCheckout?.update(Math.round(i*100)),window.caseiraoPoints?.estimate(()=>I()-Number(u?.discount||0)-(activeRouletteReward()?.reward.kind==='free_delivery'?0:roulette)-p)};e("#hood")?.addEventListener("change",()=>{d.hoodChosenInCheckout=true;u=null,p=0,m()}),m(),e("#applyCoupon").onclick=async()=>{const t=e("#applyCoupon"),o=e("#coupon").value.trim();if(o)try{t.disabled=!0,t.textContent="Conferindo…";const subtotal=I();
const coupon=await N("validate-coupon",{code:o,subtotal,delivery_fee:W(),order_type:l,phone:i(e("#phone").value)});
if(!t.isConnected)return;
if(subtotal!==I()){t.disabled=false;t.click();return}
u=coupon,p=0,e("#couponMsg").innerHTML=`<div class="success">Cupom aplicado: <b>− ${a(Number(u.discount||0)+Number(u.delivery_discount||0))}</b></div>`,m()}catch(t){u=null,e("#couponMsg").innerHTML=`<div class="error">${n(t.message)}</div>`,m()}finally{t.disabled=!1,t.textContent="Aplicar cupom"}else e("#couponMsg").innerHTML='<div class="error">Digite o código do cupom.</div>'};let v=0;e("#checkCash").onclick=async()=>{const t=e("#checkCash"),o=i(e("#phone").value);if(o.length<10)return e("#cashMsg").innerHTML='<div class="error">Digite primeiro um WhatsApp válido.</div>',void e("#phone").focus();try{t.disabled=!0,t.textContent="Consultando…";const i=await N("cashback-api",{action:"status",payload:{phone:o}});v=Number(i.customer?.balance||0),p=0,e("#cashbackEntry").classList.toggle("hidden",v<=0),e("#cashMsg").innerHTML=v>0?`<div class="success">Você tem <b>${a(v)}</b>. Digite quanto quer usar.</div>`:'<div class="notice">Você ainda não possui saldo de cashback.</div>',m()}catch(t){v=0,p=0,e("#cashbackEntry").classList.add("hidden"),e("#cashMsg").innerHTML=`<div class="error">${n(t.message)}</div>`,m()}finally{t.disabled=!1,t.textContent="Consultar novamente"}},e("#applyCash").onclick=()=>{const t=o(Number(String(e("#cashbackUse").value||"0").replace(",","."))||0),i=Number(u?.discount||0)+Number(u?.delivery_discount||0),n=Math.max(0,I()+W()-i-currentRouletteDiscount());t<=0?e("#cashMsg").innerHTML='<div class="error">Digite o valor que deseja usar.</div>':(p=Math.min(t,v,n),e("#cashbackUse").value=p.toFixed(2).replace(".",","),e("#cashMsg").innerHTML=`<div class="success">Cashback aplicado: <b>− ${a(p)}</b></div><button id="removeCash" class="cashbackRemove" type="button">Remover cashback</button>`,m(),e("#removeCash").onclick=()=>{p=0,e("#cashbackUse").value="",e("#cashMsg").innerHTML=`<div class="success">Saldo disponível: <b>${a(v)}</b></div>`,m()})};const b=e("#pixEmailField");b&&!e("#caseiraoPixCheckoutNotice")&&b.insertAdjacentHTML("afterend",'<div id="caseiraoPixCheckoutNotice" class="caseiraoPixCheckoutNotice" role="status"><b>Como funciona o Pix</b><span>Na próxima tela, copie o código ou use o QR Code. O preparo começa assim que o pagamento for confirmado.</span></div>');const h=e("#payment");h.value=d.payment==="Cartão"?"Pix":d.payment||"Pix";
const g=()=>{
e("#pixEmailField")?.classList.toggle("hidden","Pix"!==h.value),e("#caseiraoPixCheckoutNotice")?.classList.toggle("hidden","Pix"!==h.value),e("#change")?.closest(".field")?.classList.toggle("hidden","Dinheiro"!==h.value)};let pricedSubtotal=I();
h.onchange=()=>{
  V.payment=h.value;
  g();
  const subtotal=I();
  if(subtotal!==pricedSubtotal){
    pricedSubtotal=subtotal;
    const hadCoupon=Boolean(u);
    u=null;
    if(hadCoupon)e("#applyCoupon").click();
  }
  m();
},g(),e("#send").onclick=ce,setupSchedule(),cardCheckout=setupCardCheckout();
changeCheckout=window.caseiraoChangeCheckout?.mount({send:e('#send'),phone:e('#phone'),payment:e('#payment'),total:e('#checkoutFooterTotal'),request:N});
void changeCheckout?.load();
e('#scheduleMode').addEventListener('change',m);e('#coupon').addEventListener('input',m);m();window.caseiraoPoints?.checkout(e("#send"),()=>I()-Number(u?.discount||0)-(activeRouletteReward()?.reward.kind==='free_delivery'?0:currentRouletteDiscount())-p)}
function setupSchedule(){
 const box=document.createElement('section');box.className='scheduleChoice';box.id='scheduleChoice';
 const closed=!L().open,mode=closed?'schedule':(V.scheduleMode||'now');
 box.innerHTML=`<div class="field"><label for="scheduleMode">Quando você quer receber?</label><select id="scheduleMode" class="select">${closed?'':'<option value="now">O mais rápido possível</option>'}<option value="schedule">Agendar data e horário</option></select></div><div id="scheduleDetails"><div class="field"><label for="scheduledFor">Data e horário desejados</label><input id="scheduledFor" type="datetime-local" class="input" value="${n(V.scheduledFor||'')}"></div><small>Horário de atendimento: ${n(String(s.settings.open_time||'18:00').slice(0,5))} às ${n(String(s.settings.close_time||'23:20').slice(0,5))}. Reserve com 30 minutos de antecedência, até 30 dias.</small><div class="notice">A reserva só será confirmada depois da aprovação do Caseirão. O preparo depende da liberação da loja e, no Pix, do pagamento confirmado.</div></div>`;
 e('#modal .sheet>.head').after(box);e('#scheduleMode').value=mode;
 const update=()=>{V.scheduleMode=e('#scheduleMode').value;e('#scheduleDetails').hidden=V.scheduleMode!=='schedule';e('#send').textContent=V.scheduleMode==='schedule'?'Solicitar agendamento':'Enviar pedido';};
 e('#scheduleMode').onchange=update;e('#scheduledFor').oninput=()=>V.scheduledFor=e('#scheduledFor').value;update();
}
function readSchedule(){
 if(e('#scheduleMode')?.value!=='schedule')return null;
 const val=e('#scheduledFor')?.value;if(!val)throw new Error('Escolha a data e o horário da reserva.');
 const iso=new Date(val+'-03:00');if(!Number.isFinite(iso.getTime()))throw new Error('Data e horário inválidos.');
 if(iso.getTime()<Date.now()+30*60000||iso.getTime()>Date.now()+30*86400000)throw new Error('Agende com 30 minutos de antecedência e até 30 dias.');
 return iso.toISOString();
}
function Z(e){const t=String(e||"").trim();return t?`<div class="trackingCodeCard"><span>Código para acompanhar</span><strong>${n(t)}</strong><button id="copyTrackingCode" class="secondary" type="button">Copiar código</button><small>Guarde este código. Para acompanhar, use ele junto com seu WhatsApp.</small></div>`:""}function Y(t){const a=e("#copyTrackingCode"),o=String(t||"").trim();a&&o&&(a.onclick=async()=>{try{if(!navigator.clipboard?.writeText)throw new Error("clipboard");await navigator.clipboard.writeText(o),a.textContent="Código copiado ✓"}catch{const e=document.createElement("textarea");e.value=o,e.setAttribute("readonly",""),e.style.position="fixed",e.style.opacity="0",document.body.appendChild(e),e.select();try{document.execCommand("copy"),a.textContent="Código copiado ✓"}catch{a.textContent=`Código: ${o}`}e.remove()}})}function ee(e,t){try{localStorage.setItem("caseirao_last_tracking",JSON.stringify({tracking_code:e,phone:t}))}catch{}}new MutationObserver(()=>{e("#send")&&queueMicrotask(K)}).observe(document.querySelector("#modal"),{childList:!0,subtree:!0});const te="caseirao_pending_order_v1";function ae(){try{return JSON.parse(localStorage.getItem(te)||"null")}catch{return null}}function oe(e){try{
  const saved=e.payload?.customer?.cpf?{...e,payload:{...e.payload,customer:{...e.payload.customer}}}:e;
  if(saved!==e)delete saved.payload.customer.cpf;
  localStorage.setItem(te,JSON.stringify(saved));
}catch{}}function ie(){try{localStorage.removeItem(te)}catch{}}const caseiraoPayment='Cartão Caseirão';
let cardCheckout=null,changeCheckout=null;
let rouletteReward = null;

async function openRouletteCheckout(event) {
  const button = event.currentTarget;
  if (!window.caseiraoRoleta || ae()) return X(false);
  rouletteReward ||= window.caseiraoRoleta.pending();
  if (rouletteReward && Date.parse(rouletteReward.expires_at) > Date.now()) return X(false);
  button.disabled = true;
  try {
    await window.caseiraoRoleta.open({
      api: payload => M('create-order', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }, payload.roulette === 'status' ? 1800 : 12000),
      show: H,
      active: () => button.isConnected,
      proceed: (type, result) => {
        if (!type && !button.isConnected) return;
        if (type) l = type;
        if (result?.token && result.reward?.kind !== 'none' && !result.used) rouletteReward = result;
        X(false);
      }
    });
  } finally {
    button.disabled = false;
  }
}

function activeRouletteReward(scheduled = e('#scheduleMode')?.value === 'schedule') {
  if (!rouletteReward || scheduled || e('#coupon')?.value.trim()) return null;
  if (!(Date.parse(rouletteReward.expires_at) > Date.now())) return null;
  if (rouletteReward.reward.kind === 'free_delivery' && l !== 'delivery') return null;
  return rouletteReward;
}

function currentRouletteDiscount() {
  const reward = activeRouletteReward()?.reward;
  switch (reward?.kind) {
    case 'free_delivery': return W();
    case 'percent': return o(I() * reward.value / 100);
    case 'fixed': return Math.min(I(),reward.value);
    default: return 0;
  }
}

function checkoutFiscalCpf(value){
  const cpf=String(value??'').trim().replace(/[.\-\s]/g,'');
  if(!/^\d{11}$/.test(cpf)||/^(\d)\1{10}$/.test(cpf))return '';
  for(const length of [9,10]){
    let sum=0;
    for(let index=0;index<length;index++)sum+=Number(cpf[index])*(length+1-index);
    if((sum*10%11)%10!==Number(cpf[length]))return '';
  }
  return cpf;
}

function checkoutPayload(name,phone,payment,scheduledFor){
  const payload={
    customer:{name,phone},
    type:l,
    payment,
    change_for:e('#change').value.trim(),
    notes:e('#notes').value.trim(),
    coupon_code:e('#coupon').value.trim(),
    cashback_to_use:o(p),
    source:'client',
    scheduled_for:scheduledFor,
    roulette_token:activeRouletteReward(Boolean(scheduledFor))?.token,
    items:r.map(item=>({product_id:item.product.id,qty:item.qty,addon_ids:item.addons.map(addon=>addon.id),note:item.note}))
  };
  if(payment==='Cartão')throw new Error('Selecione crédito online ou cartão na maquininha.');
  if(l==='delivery'){
    const cpf=checkoutFiscalCpf(e('#fiscalCpf')?.value);
    if(!cpf)throw Object.assign(new Error('Informe um CPF válido para a nota fiscal da entrega.'),{code:'invalid_fiscal_cpf'});
    payload.customer.cpf=cpf;
    payload.require_fiscal_cpf=true;
    payload.address={
      street:e('#street').value.trim(),
      number:e('#number').value.trim(),
      neighborhood_id:e('#hood').value,
      complement:e('#complement').value.trim(),
      reference:e('#reference').value.trim()
    };
    if(!payload.address.street||!payload.address.number||!payload.address.neighborhood_id){
      throw new Error('Preencha rua, número e bairro.');
    }
  }
  return payload;
}

function setupCardCheckout(){
  const payment=e('#payment');
  const send=e('#send');
  const panel=e('#caseiraoCardQuote');
  const checkout=send.closest('.sheet');
  const cardNotice=document.createElement('div');
  cardNotice.className='caseiraoCardPixNotice';
  cardNotice.setAttribute('role','status');
  cardNotice.hidden=true;
  panel.before(cardNotice);
  let noticeRevision=0;
  const checkoutListeners=new AbortController();
  const sheetObserver=new MutationObserver(()=>{
    if(cardNotice.isConnected)return;
    checkoutListeners.abort();
    sheetObserver.disconnect();
  });
  sheetObserver.observe(checkout.parentElement,{childList:true,subtree:true});
  const total=e('#checkoutFooterTotal');
  const totalLabel=total.previousElementSibling;
  let timer;
  let revision=0;
  let quote=null;
  let wasSelected=false;
  let ordinaryTotal=total.textContent;

  const selected=()=>payment.value===caseiraoPayment;
  const current=number=>number===revision&&panel.isConnected&&selected();
  function message(value){
    panel.hidden=false;
    panel.textContent=value;
  }

  async function refresh(){
    clearTimeout(timer);
    if(!selected()||!panel.isConnected)return;
    const revisionAtStart=++revision;
    quote=null;
    try{
      const token=window.caseiraoCard?.token();
      const name=e('#name').value.trim();
      const phone=i(e('#phone').value);
      if(!token)throw new Error('Abra Meu Cartão Caseirão para acessar seu cartão.');
      if(name.length<2||phone.length<10)throw new Error('Preencha seu nome e WhatsApp para consultar o total no Cartão Caseirão.');
      const payload=checkoutPayload(name,phone,caseiraoPayment,readSchedule());
      if(payload.cashback_to_use>0)throw new Error('Remova o cashback para consultar o Cartão Caseirão.');
      message('Calculando produtos, juros e total da fatura…');
      send.disabled=true;
      const result=await N('create-order',{...payload,card_token:token,card_quote:true});
      if(!current(revisionAtStart))return;
      window.caseiraoCard.describe(result.quote,result.breakdown,panel);
      quote={payload:JSON.stringify(payload),values:result.quote};
      totalLabel.textContent='Total da fatura';
      total.textContent=a(result.quote.total/100);
      send.textContent='Confirmar compra no Cartão Caseirão';
    }catch(error){
      if(!current(revisionAtStart))return;
      message(error.message||'Não foi possível calcular o total da fatura.');
      send.textContent='Consultar total no Cartão Caseirão';
    }finally{
      if(current(revisionAtStart))send.disabled=false;
    }
  }

  function refreshCardNotice(){
    const noticeAtStart=++noticeRevision;
    cardNotice.hidden=true;
    cardNotice.replaceChildren();
    if(!selected()||!cardNotice.isConnected)return;
    const stillCurrent=()=>noticeAtStart===noticeRevision&&selected()&&cardNotice.isConnected;
    void window.caseiraoCard?.checkoutNotice?.(cardNotice,stillCurrent)?.catch(()=>{
      if(!stillCurrent())return;
      cardNotice.textContent='Não foi possível consultar sua fatura agora. Confira em Meu Cartão Caseirão.';
      cardNotice.hidden=false;
    });
  }

  function update(delay=0){
    clearTimeout(timer);
    ++revision;
    quote=null;
    if(!selected()){
      if(wasSelected){
        panel.hidden=true;
        totalLabel.textContent='Total do pedido';
        total.textContent=ordinaryTotal;
        send.textContent=e('#scheduleMode')?.value==='schedule'?'Solicitar agendamento':'Enviar pedido';
        send.disabled=false;
      }
      wasSelected=false;
      return;
    }
    if(!panel.isConnected)return;
    if(!wasSelected)ordinaryTotal=total.textContent;
    wasSelected=true;
    totalLabel.textContent='Total da fatura';
    total.textContent='—';
    message('Conferindo o total da fatura…');
    send.textContent='Consultando total…';
    send.disabled=true;
    if(delay)timer=setTimeout(refresh,delay);
    else void refresh();
  }

  const fields=new Set(['name','phone','fiscalCpf','street','number','hood','complement','reference','coupon','notes','scheduleMode','scheduledFor']);
  checkout.addEventListener('input',event=>{
    if(selected()&&fields.has(event.target.id))update(300);
  });
  checkout.addEventListener('change',event=>{
    if(event.target.id==='payment')return;
    if(selected()&&fields.has(event.target.id))update(300);
  });
  payment.addEventListener('change',()=>{
    refreshCardNotice();
    update();
  });
  document.addEventListener('caseirao:card-payment-confirmed',()=>{
    if(!selected()||!cardNotice.isConnected)return;
    refreshCardNotice();
    update();
  },{signal:checkoutListeners.signal});
  refreshCardNotice();
  update();
  return {
    quoteFor:payload=>quote?.payload===JSON.stringify(payload)?quote.values:null,
    refresh,
    pricesChanged:value=>{if(value!==undefined)ordinaryTotal=value;if(selected())update(300);}
  };
}
function ne(t,o){window.caseiraoPoints?.clear();ee(t.tracking_code,o),r=[],D(),ie(),H(`<div class="head"><h2>${t.scheduled_for?"Reserva recebida 🗓️":"Pedido recebido ✅"}</h2><button class="x" data-close>×</button></div><div class="success">Pedido <b>#${t.order_number}</b><br>${t.card_due_date?`Total à vista: <b>${a(t.total)}</b><br>Juros do prazo: <b>${a(t.card_interest/100)}</b><br>Total na fatura: <b>${a(t.card_total/100)}</b><br>Vencimento: <b>${n(t.card_due_date.split("-").reverse().join("/"))}</b><br>`:Number(t.change_credit_cents)>0?`Total do pedido: <b>${a(Number(t.total)+Number(t.change_credit_cents)/100)}</b><br>Crédito de troco: <b>−${a(t.change_credit_cents/100)}</b><br>Valor a pagar: <b>${a(t.total)}</b><br>`:`Total: <b>${a(t.total)}</b><br>`}Previsão: <b>${n(t.eta_text||"a confirmar")}</b></div>${t.scheduled_for?`<div class="notice"><b>Aguardando confirmação do Caseirão</b><br>Data e horário solicitados: ${n(new Date(t.scheduled_for).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}))}. Sua reserva ainda precisa ser aceita pela loja.</div>`:""}${Z(t.tracking_code)}<button id="trackNow" class="primary">Acompanhar pedido</button>`),Y(t.tracking_code),e("#trackNow").onclick=()=>de(t.tracking_code,o)}async function onlineCheckout(order,saved){const url=await window.caseiraoOnlineCard.prepare(order,saved.payload.client_request_id);window.caseiraoPoints?.clear();r=[];D();ie();location.assign(url)}async function se(t,preserveCart=false){if(Number(t.order.change_credit_cents)>0&&Number(t.order.total)===0&&t.order.payment_status==="confirmed"){ne(t.order,t.phone);return}const o=await N("mercadopago-create-pix",{order_id:t.order.id,email:t.email});o.scheduled_for=t.order.scheduled_for;t.pix=o;if(!preserveCart){r=[];D();ie()}!function(t,o,i){const s=String(o.qr_code||""),r=String(o.qr_code_base64||""),c=String(o.ticket_url||"");H(`<div class="pixPayment">\n<div class="head pixHead"><div><small>Pagamento seguro</small><h2>Pagamento Pix</h2></div><button class="x" data-close>×</button></div>\n<div class="caseiraoPixAttention" role="status"><span class="caseiraoPixAttentionIcon" aria-hidden="true">!</span><div><strong>Falta só o pagamento</strong><p>O preparo começa após a confirmação do Pix. Copie o código abaixo e pague no aplicativo do seu banco.</p></div></div>\n<div class="pixOrderCard"><span>Pedido #${t.order_number}</span><strong>${a(t.total)}</strong></div>
${Number(t.change_credit_cents)>0?`<p class="notice">Total do pedido ${a(Number(t.total)+Number(t.change_credit_cents)/100)} · Crédito de troco −${a(t.change_credit_cents/100)} · A pagar no Pix ${a(t.total)}</p>`:''}\n${o.scheduled_for?`<div class="notice"><b>Reserva aguardando confirmação da loja</b><br>Solicitado para ${n(new Date(o.scheduled_for).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}))}. O pagamento não confirma automaticamente a reserva.</div>`:""}${Z(t.tracking_code)}\n<div class="pixStatusCard waiting" id="pixStatus"><div class="pixStatusIcon"><span class="pixSpinner"></span></div><div class="pixStatusText"><strong>Aguardando pagamento</strong><span>Abra o app do seu banco e conclua o Pix.</span></div></div>\n${r?`<div class="pixQrWrap"><div class="pixQrCard"><img alt="QR Code Pix" src="data:image/jpeg;base64,${n(r)}"></div><small>Aponte a câmera do seu banco para o QR Code</small></div>`:""}\n<div class="pixSteps"><span><b>1</b> Copie o código Pix ou escaneie o QR Code.</span><span><b>2</b> Pague no aplicativo do seu banco.</span><span><b>3</b> Aguarde a confirmação automática nesta tela.</span></div>\n${s?`<div class="field pixCopyField"><label>Pix Copia e Cola</label><textarea id="pixCode" class="textarea" readonly>${n(s)}</textarea><button id="copyPix" class="primary pixCopyBtn" type="button">Copiar código Pix</button></div>`:""}\n${c?`<a class="secondary pixOpenBtn" href="${n(c)}" target="_blank" rel="noopener">Abrir pagamento Pix</a>`:""}\n<button id="trackNow" class="secondary pixTrackBtn">Acompanhar pedido</button>\n</div>`),e("#copyPix")&&(e("#copyPix").onclick=async()=>{try{await navigator.clipboard.writeText(s),e("#copyPix").textContent="Código copiado ✓"}catch{e("#pixCode")?.select()}});Y(t.tracking_code),e("#trackNow").onclick=()=>de(t.tracking_code,i);let d=0;const l=O=setInterval(async()=>{if(d++,!document.querySelector("#pixStatus")||d>60)clearInterval(l);else try{if("confirmed"===(await N("mercadopago-check-pix",{order_id:t.id})).payment_status){clearInterval(l);if(!preserveCart)ie();const t=e("#pixStatus");if(t){t.className="pixStatusCard confirmed",t.innerHTML='<div class="pixStatusIcon pixCheck">✓</div><div class="pixStatusText"><strong>Pagamento confirmado!</strong><span>Recebemos seu Pix. Seu pedido já foi enviado para o Caseirão.</span></div>';const e=document.querySelector(".pixQrWrap");e&&e.classList.add("pixPaidFade");const a=document.querySelector(".pixCopyField");a&&a.classList.add("pixPaidFade")}}}catch{}},5e3)}(t.order,o,t.phone)}let re=!1;async function ce(){if(re)return;re=!0;const t=e("#send");try{const stockLatest=await M("catalog");if(!Array.isArray(stockLatest.products))throw new Error("Atualize o cardápio para conferir a disponibilidade.");s.products=stockLatest.products;const stockRequested=new Map();for(const line of r)stockRequested.set(String(line.product.id),(stockRequested.get(String(line.product.id))||0)+Number(line.qty));for(const[id,qty]of stockRequested){const product=s.products.find(p=>String(p.id)===id);if(!product||!1===product.active||product.sold_out)throw new Error((product?.name||"Um produto do carrinho")+" está esgotado. Revise o carrinho.");if(product.stock_enabled&&qty>Number(product.stock_quantity))throw new Error(product.name+": disponível "+product.stock_quantity+" unidade(s). Ajuste a quantidade no carrinho.");}const scheduledFor=readSchedule();if(!L().open&&!scheduledFor)throw new Error("A loja está fechada. Escolha agendar seu pedido.");const a=e("#name").value.trim(),n=i(e("#phone").value),paymentMethod=(!r.length&&window.caseiraoPoints?.hasSelected()&&W()===0)?"Dinheiro":e("#payment").value,c=String(e("#email")?.value||"").trim();if(!paymentMethod)throw new Error("Escolha crédito ou débito na maquininha.");if(a.length<2)throw new Error("Informe seu nome.");if(l==="delivery"&&paymentMethod.startsWith("Cartão online ")&&a.split(/\s+/).filter(Boolean).length<2)throw new Error("Informe seu nome completo para a entrega.");if(n.length<10)throw new Error("Informe um WhatsApp válido.");if(!r.length&&!window.caseiraoPoints?.hasSelected())throw new Error("Seu carrinho está vazio.");if("Pix"===paymentMethod&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c))throw new Error("Informe um e-mail válido para gerar o Pix.");!function(){try{localStorage.setItem("caseirao_customer",JSON.stringify({name:e("#name")?.value||"",phone:e("#phone")?.value||"",email:e("#email")?.value||""}))}catch{}}();const u=ae();let m=u&&u.payload&&!u.order?u:null;if(u?.order&&String(u.payment).startsWith("Cartão online ")){t.disabled=true;t.textContent="Abrindo Mercado Pago…";await onlineCheckout(u.order,u);return;}if(u?.order)return"Pix"===u.payment?(t.disabled=!0,t.textContent="Recuperando Pix…",void await se(u)):void ne(u.order,u.phone);const cardSelected=paymentMethod==="Cartão Caseirão";
if(m&&(m.payment==="Cartão Caseirão")!==cardSelected)throw new Error("Há um envio em andamento. Escolha a mesma forma de pagamento para consultar o pedido.");
if(!m){
const payload={...checkoutPayload(a,n,paymentMethod,scheduledFor),...await changeCheckout?.payload()};
const t={...payload,client_request_id:crypto.randomUUID(),caseirao_points:window.caseiraoPoints?.payload()};
if(cardSelected){
  const quote=cardCheckout?.quoteFor(payload);
  if(!quote){await cardCheckout?.refresh();return;}
  t.card_expected=quote;
}
m={payload:t,phone:n,email:c,payment:paymentMethod,created_at:Date.now()},oe(m)}
t.disabled=!0,t.textContent="Salvando pedido…";
const cardToken=cardSelected?window.caseiraoCard?.token():null;
if(cardSelected&&!cardToken)throw new Error("Acesse Meu Cartão Caseirão para recuperar o envio.");
const retryCpf=m.payload.type==='delivery'&&m.payload.customer?.phone===i(e('#phone')?.value)
  ? checkoutFiscalCpf(e('#fiscalCpf')?.value) : '';
if(m.payload.type==='delivery'){
  m={...m,payload:{...m.payload,require_fiscal_cpf:true,customer:{...m.payload.customer,cpf:m.payload.customer.cpf||retryCpf}}};
}
const v=await N("create-order",cardSelected?{...m.payload,card_token:cardToken}:m.payload);if(m.payload.roulette_token){rouletteReward=null;window.caseiraoRoleta?.clear();}
m={...m,order:v};oe(m);window.caseiraoPoints?.clear();ee(v.tracking_code,m.phone);if(String(m.payment).startsWith("Cartão online "))return t.textContent="Abrindo Mercado Pago…",void await onlineCheckout(v,m);if("Pix"===m.payment)return t.textContent="Gerando Pix…",void await se(m);ne(v,m.phone)}catch(a){if(a.code==="invalid_fiscal_cpf")e("#fiscalCpf")?.focus();if(a.httpStatus&&a.httpStatus<500){const roulettePending=ae()?.payload?.roulette_token;ie();if(a.code==="change_balance_updated")void changeCheckout?.load();if(roulettePending && /roleta/i.test(a.message)){rouletteReward=null;window.caseiraoRoleta?.clear();e("#scheduleMode")?.dispatchEvent(new Event("change"));}if(e("#payment")?.value===caseiraoPayment)cardCheckout?.pricesChanged();}const o=ae();if(o?.order&&String(o.payment).startsWith("Cartão online ")){H(`<div class="head"><h2>Pedido #${n(o.order.order_number)} salvo</h2></div><p>O pagamento ainda precisa ser confirmado. Não faça outro pedido.</p><button id="retryOnline" class="primary">Tentar abrir pagamento</button>`);e("#retryOnline").onclick=async()=>{try{await onlineCheckout(o.order,o)}catch(err){alert(err.message)}};return;}o?.order?(H(`<div class="head"><h2>Pedido já registrado</h2><button class="x" data-close>×</button></div><div class="notice">O pedido <b>#${n(o.order.order_number)}</b> está salvo. Não envie outro pedido.</div>${Z(o.order.tracking_code)}${"Pix"===o.payment?'<button id="retryPix" class="primary">Gerar Pix novamente</button>':""}<button id="trackSaved" class="secondary">Acompanhar pedido</button>`),Y(o.order.tracking_code),e("#retryPix")&&(e("#retryPix").onclick=async()=>{try{await se(o)}catch(e){alert(e.message||String(e))}}),e("#trackSaved").onclick=()=>de(o.order.tracking_code,o.phone)):(alert(("AbortError"===a.name?"A conexão caiu, mas sua tentativa foi preservada. Toque novamente para consultar o mesmo envio.":a.message)||String(a)),t&&(t.disabled=!1,t.textContent="Tentar o mesmo envio novamente"))}finally{re=!1}}function de(t="",o=""){let s={};try{s=JSON.parse(localStorage.getItem("caseirao_last_tracking")||"{}")}catch{}const r=String(t||s.tracking_code||"").trim(),c=String(o||s.phone||J().phone||"").trim();H(`<div class="trackPanel"><div class="head"><div><h2>Acompanhe seu pedido</h2></div><button class="x" data-close aria-label="Fechar acompanhamento">×</button></div><p class="trackLead">Confira em qual etapa está seu pedido, com os dados usados na compra.</p><form id="trackForm" class="trackForm"><div class="field"><label for="tcode">Código do pedido</label><input id="tcode" class="input" type="text" autocomplete="off" placeholder="Ex.: ABC123" value="${n(r)}" required></div><div class="field"><label for="tphone">WhatsApp com DDD</label><input id="tphone" class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="(86) 99999-9999" value="${n(c)}" required></div><button id="track" class="primary" type="submit">Consultar pedido</button><div class="trackActions"><span>Atualização automática</span><span>🔒 Consulta privada</span></div></form><div class="trackFeedback" id="trackResult" aria-live="polite" role="status"></div></div>`);const d=e("#trackForm"),l=e("#track"),u=e("#trackResult");let p=!1;const m=async(t=!1)=>{if(p||!document.body.contains(d))return;const o=e("#tcode").value.trim(),s=i(e("#tphone").value);if(!o||s.length<10)t||(u.innerHTML='<div class="error">Informe o código do pedido e um WhatsApp com DDD válido.</div>');else{p=!0,l.disabled=!0,l.textContent="Consultando...",t||(u.innerHTML='<div class="notice">Buscando as informações do seu pedido...</div>');try{const t=await N("track-order",{tracking_code:o,phone:s,points_wallet:window.caseiraoPoints?.trackingWallet?.()});if(!document.body.contains(d))return;if(!t.order)throw new Error("Pedido não encontrado. Confira o código e o telefone.");ee(o,s);const card=function(e){if(["agendado","agendado_confirmado"].includes(e?.status))return `<section class="trackCard"><div class="trackTitle">Reserva #${n(e.order_number)}</div><h2>${e.status==="agendado"?"Aguardando confirmação da loja":"Reserva confirmada"}</h2><div class="notice">${n(new Date(e.scheduled_for).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}))}<br>${e.status==="agendado"?"O Caseirão vai analisar sua solicitação.":"Aguardando liberação manual para preparo."}</div><p>Pagamento: ${e.payment==="Pix"?(e.payment_status==="confirmed"?"Pix confirmado":"Pix pendente"):n(e.payment)}</p><b>${a(e.total)}</b><button id="refreshTrack" class="secondary">Atualizar situação</button></section>`;const t=String(e?.status||"").trim(),o=t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(),i=String(e?.type||e?.order_type||"").toLowerCase(),s=/cancel|recusad/.test(o),r=/entregue|finalizad|concluid|retirad pelo cliente/.test(o),c=/pickup|retirad|balcao|balcão/.test(i),d=c?["Pedido recebido","Em preparo","Pronto para retirada","Retirado"]:["Pedido recebido","Em preparo","Pronto","Saiu para entrega","Entregue"];let l=0;/prepar|produc|cozinha|chapa/.test(o)&&(l=1),/pront|no ponto|aguardando entregad|aguardando retirada/.test(o)&&(l=2),/saiu|rota|a caminho|despach/.test(o)&&(l=c?2:3),r&&(l=d.length-1);const u=t||"Recebido",p=s?"danger":r?"good":"",m=Math.max(0,Number(e?.additional_payment_due||0)),v="pix"===String(e?.payment||"").toLowerCase()&&"confirmed"!==String(e?.payment_status||"").toLowerCase()?'<div class="caseiraoPixCheckoutNotice"><b>⚠️ PIX AINDA NÃO CONFIRMADO</b><span>Seu pedido só será preparado após a confirmação do pagamento.</span></div>':m>0?`<div class="caseiraoPixCheckoutNotice"><b>⚠️ PAGAMENTO COMPLEMENTAR PENDENTE: ${a(m)}</b><span>Foram acrescentados itens ao pedido. Entre em contato com a loja para pagar o valor adicional.</span></div>`:"",b=s?"":`<div class="trackTimeline" aria-label="Etapas do pedido">${d.map((e,t)=>`<div class="trackStep ${t<l?"done":t===l?"current":""}"><span class="trackDot" aria-hidden="true">${t<l?"✓":t===l?"●":""}</span><div><strong>${e}</strong>${t===l?"<small>Etapa atual</small>":""}</div></div>`).join("")}</div>`;return`<section class="trackCard"><div class="trackTitle">Seu pedido</div><div class="trackOrderNumber">#${n(e?.order_number||"—")}</div><span class="trackStatusPill ${p}">${n(u)}</span>${v}${s?`<div class="notice">Pedido cancelado. ${n(e.cancel_reason||'Entre em contato com a loja se precisar de ajuda.')}</div>`:b}<div class="trackMetrics"><div><span>Total</span><b>${a(e?.total)}</b></div><div><span>Previsão informada</span><b>${n(e?.eta_text||"A confirmar")}</b></div></div><button id="refreshTrack" class="secondary trackReload" type="button">↻ Atualizar situação</button></section>`}(t.order);
const queue=window.caseiraoCustomerSupport.queueHtml(t.delivery_queue);
const view=card.replace('<div class="trackMetrics">', queue+'<div class="trackMetrics">').slice(0,-10)+'<button type="button" class="trackSupport"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 15-4Z" stroke-linejoin="round"/></svg> Falar com o Caseirão</button></section>';
if(u.dataset.trackView!==view||!u.querySelector(".trackCard")){
  u.dataset.trackView=view;
  u.innerHTML=view;
  const refresh=u.querySelector("#refreshTrack");
  if(refresh)refresh.onclick=()=>m(!1);
  u.querySelector(".trackSupport").onclick=()=>window.caseiraoCustomerSupport.open(N,{code:o,phone:s,number:t.order.order_number});
  if(t.order.status==="entregue"&&window.caseiraoFeedback){
    const review=document.createElement("button");
    review.type="button";
    review.className="feedbackButton accent";
    review.textContent="Avaliar meu pedido";
    review.onclick=()=>window.caseiraoFeedback.openReview({tracking_code:o,phone:s});
    u.querySelector(".trackCard").append(review);
  }
}
if(t.points_receipt!==undefined && e("#tcode").value.trim()===o && i(e("#tphone").value)===s)window.caseiraoPoints?.showTrackingCredit?.(t.order.id,t.points_receipt,u);
}catch(e){if(!document.body.contains(d))return;t&&u.querySelector(".trackCard")||(u.innerHTML=`<div class="error">${n(e.message||"Não foi possível consultar seu pedido.")}</div>`)}finally{p=!1,document.body.contains(d)&&(l.disabled=!1,l.textContent="Consultar pedido")}}};d.onsubmit=e=>{e.preventDefault(),m(!1)},r&&i(c).length>=10&&m(!1),f=setInterval(()=>{"visible"===document.visibilityState&&document.body.contains(d)&&u.querySelector(".trackCard")&&m(!0)},5e3)}window.addEventListener("beforeinstallprompt",t=>{t.preventDefault(),m=t,e("#installBtn").classList.remove("hidden")}),e("#installBtn").onclick=async()=>{m&&(m.prompt(),await m.userChoice,m=null,e("#installBtn").classList.add("hidden"))},e("#search").oninput=e=>{d=e.target.value,U()},e("#cartBtn").onclick=z,e("#repeatBtn").onclick=function(){let t={};try{t=JSON.parse(localStorage.getItem("caseirao_last_tracking")||"{}")}catch{}(async()=>{let a=String(t.tracking_code||"").trim(),o=i(t.phone||J().phone||"");if(!a){const e=prompt("Digite o código do seu último pedido:","");if(null===e)return;a=e.trim()}if(!o){const e=prompt("Digite o WhatsApp usado no pedido:","");if(null===e)return;o=i(e)}if(!a||o.length<10)return void alert("Informe o código do pedido e um WhatsApp válido.");const n=e("#repeatBtn"),repeatLabel=n?.lastElementChild;n&&(n.disabled=!0),repeatLabel&&(repeatLabel.textContent="Buscando pedido…");try{const e=(await N("track-order",{tracking_code:a,phone:o})).order,t=Array.isArray(e?.order_items)?e.order_items:[];if(!t.length)throw new Error("Não encontrei os itens desse pedido.");const i=[],n=[];for(const e of t){const t=s.products.find(t=>String(t.id)===String(e.product_id))||s.products.find(t=>String(t.name||"").trim().toLowerCase()===String(e.product_name||"").trim().toLowerCase());if(!t||!1===t.active||t.sold_out){n.push(e.product_name||"Item indisponível");continue}const a=Array.isArray(e.order_item_addons)?e.order_item_addons:[],o=[];for(const e of a){const t=s.addons.find(t=>String(t.id)===String(e.addon_id))||s.addons.find(t=>String(t.name||"").trim().toLowerCase()===String(e.addon_name||"").trim().toLowerCase());t&&!1!==t.active&&!t.sold_out&&o.push(t)}i.push({key:crypto.randomUUID(),product:t,addons:o,note:String(e.note||""),qty:Math.max(1,Number(e.quantity||e.qty||1))})}if(!i.length)throw new Error("Os itens do pedido anterior não estão disponíveis no cardápio agora.");r=i,D(),ee(a,o),z(),n.length&&setTimeout(()=>alert("Alguns itens indisponíveis não foram adicionados: "+n.join(", ")),150)}catch(e){alert(e.message||"Não foi possível repetir esse pedido agora.")}finally{n&&(n.disabled=!1),repeatLabel&&(repeatLabel.textContent="Pedir de novo")}})()},e("#menuSupport").onclick=()=>window.caseiraoCustomerSupport.open(N,null,{
  catalogRequest:()=>M("catalog"),
  onTrack:(receipt,phone)=>de(receipt?.tracking_code,phone),
  onPix:(order,phone,email)=>se({order,phone,email},true),
  remember:ee
}),e("#trackBtn").onclick=()=>de(),window.caseiraoPoints?.bind(N,z),window.caseiraoPoints?.campaignActive?.().then(active => {
  showPointsHighlight = active;
  if (active && g) B();
}).catch(() => {}),e("#cashbackBtn").onclick=function(){H(`<div class="head"><h2>Meu cashback</h2><button class="x" data-close>×</button></div><div class="field"><label>WhatsApp com DDD</label><input id="cphone" class="input" inputmode="tel" value="${n(J().phone||"")}"></div><button id="cgo" class="primary">Consultar</button><div id="cres"></div>`),e("#cgo").onclick=async()=>{try{const t=await N("cashback-api",{action:"status",payload:{phone:i(e("#cphone").value)}}),o=t.customer,n=t.settings;e("#cres").innerHTML=`<div class="success">Saldo: <b>${a(o.balance)}</b><br>Acumulado: ${a(o.earned)}<br>Usado: ${a(o.used)}</div>${n?.cashback_enabled?'<div class="notice">Cashback ativo no Caseirão.</div>':""}`}catch(t){e("#cres").innerHTML=`<div class="error">${n(t.message)}</div>`}}},e("#promoBtn").onclick=function(){const e=s.products.filter(e=>!1!==e.active&&Number(e.promo_price)>0);H(`<div class="head promoHead"><div><h2>Promoções</h2><small>Ofertas no Pix ou dinheiro</small></div><button class="x" data-close>×</button></div><div class="promoList">${e.length?e.map(e=>`<article class="promoCard"><div class="promoPhoto">${e.image_url?`<img src="${n(e.image_url)}" alt="${n(e.name)}" loading="lazy">`:"<span>Sem foto</span>"}</div><div class="promoInfo"><b class="promoName">${n(e.name)}</b><div class="promoPrices"><span class="old">${a(e.price)}</span><strong>${a(e.promo_price)}</strong></div></div><button class="promoAdd" data-pa="${e.id}" ${e.sold_out?"disabled":""}>${e.sold_out?"Esgotado":"Adicionar"}</button></article>`).join(""):'<div class="notice">Nenhuma promoção de produto ativa agora.</div>'}</div>`),t("[data-pa]").forEach(e=>e.onclick=()=>{e.disabled||Q(e.dataset.pa)})},addEventListener("scroll",$,{passive:!0}),addEventListener("resize",$,{passive:!0}),e("#premiumMenuCta")?.addEventListener("click",()=>{const t=e("#bestSection"),a=t&&!t.classList.contains("hidden")?t:e("#products");a?.scrollIntoView({behavior:"smooth",block:"start"})});const le=()=>{t("#products .card,.bestCard").forEach((e,t)=>{e.dataset.premiumReveal||(e.dataset.premiumReveal="1",e.style.setProperty("--reveal-delay",45*Math.min(t,7)+"ms"),e.classList.add("premiumReveal"))})},ue=new MutationObserver(le);let stockRefreshBusy=false;const stockSignature=products=>JSON.stringify(products.map(p=>[p.id,p.active,p.sold_out,p.price,p.promo_price]));const refreshStockAvailability=async()=>{if(stockRefreshBusy||!g||document.visibilityState!=="visible")return;stockRefreshBusy=true;try{const latest=await M("catalog");if(Array.isArray(latest.products)){const keys=["store_open","schedule_enabled","open_time","close_time","status_text","closed_weekdays","manual_store_open","manual_store_until","bread_sold_out"];
const update=Object.fromEntries(keys.filter(key=>Object.hasOwn(latest.settings||{},key)).map(key=>[key,latest.settings[key]]));
const statusChanged=Object.entries(update).some(([key,value])=>JSON.stringify(s.settings[key])!==JSON.stringify(value));
const changed=stockSignature(latest.products)!==stockSignature(s.products);
s.settings={...s.settings,...update};
s.products=latest.products;
if(changed||statusChanged){const position=window.scrollY;U();window.scrollTo({top:position,behavior:"instant"});}}}catch{}finally{stockRefreshBusy=false;}};setInterval(refreshStockAvailability,20000);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshStockAvailability();});if(ue.observe(e("#products"),{childList:!0}),ue.observe(e("#bestTrack"),{childList:!0}),setInterval(()=>{if(!g||document.hidden)return;const e=JSON.stringify(L());if(e!==y){y=e;U()}},1000),"serviceWorker"in navigator){const e=async()=>{try{const e=await navigator.serviceWorker.register("./sw.js?v=20261212-sem-minha-conta",{updateViaCache:"none"});return await e.update(),e}catch{return null}};window.addEventListener("load",()=>{sessionStorage.removeItem("caseirao_delivery_sw_reloading"),e()}),document.addEventListener("visibilitychange",()=>{document.hidden||e()}),navigator.serviceWorker.addEventListener("controllerchange",()=>{const e="caseirao_delivery_sw_reloading";sessionStorage.getItem(e)||(sessionStorage.setItem(e,"1"),location.reload())})}const pe="Av. Monsenhor Matheus, 340 – Flores, Campo Maior – PI",me="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent("O Caseirão Burger "+pe);e("#storeLocationBtn")?.addEventListener("click",function(){H(`<div class="head"><div><small>O CASEIRÃO BURGER</small><h2>Vem até o Caseirão</h2></div><button class="x" data-close aria-label="Fechar">×</button></div><address class="storeLocationAddress"><b>Av. Monsenhor Matheus, 340</b><br>Flores · Campo Maior – PI</address><div class="locationActions"><a class="primary" href="${me}" target="_blank" rel="noopener">Abrir no Google Maps ↗</a><button type="button" id="copyStoreAddress" class="secondary">Copiar endereço</button><a class="secondary" href="https://wa.me/5586995653888" target="_blank" rel="noopener">Falar no WhatsApp ↗</a></div><p id="addressCopyFeedback" class="locationCopyFeedback" role="status"></p>`),e("#copyStoreAddress").onclick=async()=>{try{await navigator.clipboard.writeText(pe),e("#addressCopyFeedback").textContent="Endereço copiado!"}catch{e("#addressCopyFeedback").textContent=pe}}}),document.addEventListener("keydown",t=>{const a=e("#modal .sheet");if(a){if("Escape"===t.key)return t.preventDefault(),void j();if("Tab"===t.key){const e=[...a.querySelectorAll("button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)")].filter(e=>e.getClientRects().length),o=e[0],i=e[e.length-1];t.shiftKey&&document.activeElement===o?(t.preventDefault(),i?.focus()):t.shiftKey||document.activeElement!==i||(t.preventDefault(),o?.focus())}}}),document.addEventListener("error",e=>{const t=e.target;if("IMG"!==t?.tagName)return;const a=t.parentElement;if(a?.classList.contains("welcomeMedia"))t.remove();else if(a?.matches(".pic,.bestPic,.promoPhoto,.productHero,.cartItemPhoto")){t.remove();const e=document.createElement("span");e.className="imageFallback",e.textContent="Foto indisponível",a.appendChild(e)}},!0),D(),le(),async function t(){try{if(s=await M("catalog"),!Array.isArray(s.products))throw new Error("Resposta do catálogo inválida.");for(const e of["settings"])s[e]&&"object"==typeof s[e]||(s[e]={});for(const e of["neighborhoods","addons","product_addons","coupons"])Array.isArray(s[e])||(s[e]=[]);r=r.map(e=>{const t=s.products.find(t=>String(t.id)===String(e.product.id)&&!1!==t.active&&!t.sold_out);return t?{...e,product:t,addons:e.addons.map(e=>s.addons.find(t=>String(t.id)===String(e.id)&&!1!==t.active&&!t.sold_out)).filter(Boolean)}:null}).filter(Boolean),g=!0,U()}catch(a){e("#storeStatus").textContent="Erro ao carregar",e("#storeStatus").className="closed",e("#products").innerHTML=`<div class="empty"><b>Não foi possível carregar o cardápio.</b><div class="error">${n(a.message)}</div><button class="primary" id="retry">Tentar novamente</button></div>`,e("#retry").onclick=t}}()})();








/* Mercado Pago online card return. Only the server can confirm payment. */
(()=>{
 const api='https://jhvtjhjzlljqfzdccrxc.supabase.co/functions/v1/caseirao-online-card';
 const key='caseirao_online_pending';
 const call=async(action,order_id,request_id)=>{
  const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,order_id,request_id,return_url:location.origin+location.pathname})});
  const j=await r.json();if(!r.ok||j.error)throw new Error(j.error||'Falha ao consultar pagamento.');return j;
 };
 window.caseiraoOnlineCard={
  async prepare(order,request){
   const j=await call('create',order.id,request);
   const url=new URL(j.checkout_url);
   if(url.protocol!=='https:'||!['www.mercadopago.com.br','mercadopago.com.br'].includes(url.hostname))throw new Error('Endereço de pagamento inválido.');
   sessionStorage.setItem(key,JSON.stringify({id:order.id,request,number:order.order_number,tracking:order.tracking_code}));
   return url.href;
  }
 };
 if(!new URL(location.href).searchParams.has('card_return'))return;
 let saved;try{saved=JSON.parse(sessionStorage.getItem(key)||'null')}catch{}
 const overlay=document.createElement('div');
 overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#0009;display:grid;place-items:center;padding:18px;font:16px system-ui';
 const panel=document.createElement('section');
 panel.style.cssText='background:white;color:#171717;border-radius:18px;padding:24px;width:min(100%,420px);box-shadow:0 12px 48px #0005';
 const title=document.createElement('h2');title.textContent='Consultando pagamento';panel.append(title);
 const info=document.createElement('p');panel.append(info);
 const actions=document.createElement('div');panel.append(actions);
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='display:block;width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;background:#ffb000;color:#171717;font-weight:700;cursor:pointer';b.onclick=fn;actions.append(b)}
 function close(){overlay.remove();const url=new URL(location.href);for(const k of ['card_return','payment_id','collection_id','collection_status','status','external_reference','preference_id','merchant_order_id','payment_type','site_id','processing_mode'])url.searchParams.delete(k);history.replaceState(null,'',url.pathname+url.search+url.hash)}
 overlay.append(panel);document.body.append(overlay);
 let timer,tries=0;
 function show(j){
  actions.replaceChildren();
  if(j.state==='approved'){title.textContent='Pagamento aprovado';info.textContent='O pedido #'+saved.number+' foi confirmado pelo Mercado Pago.';sessionStorage.removeItem(key);button('Voltar ao cardápio',close);return}
  if(j.state==='review'){title.textContent='Pagamento em análise';info.textContent='O Caseirão precisa conferir este pagamento. Não pague novamente.';button('Fechar',close);return}
  title.textContent='Aguardando aprovação';
  info.textContent='O pedido #'+saved.number+' será liberado após a confirmação do Mercado Pago. Não pague duas vezes.';
  button('Consultar novamente',()=>{clearTimeout(timer);void check()});
  if(j.checkout_url){button('Abrir pagamento',()=>{location.assign(j.checkout_url)})}
  button('Voltar ao cardápio',close);
  if(++tries<30)timer=setTimeout(()=>{if(overlay.isConnected)void check()},8000);
 }
 async function check(){try{show(await call('status',saved.id,saved.request))}catch{title.textContent='Não foi possível consultar';info.textContent='Seu pagamento pode estar em processamento. Consulte novamente antes de pagar.';actions.replaceChildren();button('Tentar novamente',()=>void check());button('Fechar',close)}}
 if(saved?.id&&saved?.request)void check();
 else{title.textContent='Pagamento em verificação';info.textContent='Volte ao aparelho em que iniciou o pagamento ou informe o número do pedido ao Caseirão.';button('Fechar',close)}
})();


