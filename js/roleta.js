(() => {
  const key = 'caseirao_roleta_browser_v1';
  let visitor;
  try {
    visitor = localStorage.getItem(key) || crypto.randomUUID();
    localStorage.setItem(key, visitor);
  } catch { /* Checkout can still proceed. */ }

  const rewardKey = 'caseirao_roleta_reward_v2';
  const colors = ['#9b2519', '#a85515', '#74251e'];
  const legacyLabels = { '5':'5% de desconto', '10':'10% de desconto', '20':'20% de desconto', free_delivery:'Entrega grátis', none:'Tente na próxima' };

  function pending() {
    try {
      const result = JSON.parse(localStorage.getItem(rewardKey) || 'null');
      if (result?.token && result.reward?.kind !== 'none' && Date.parse(result.expires_at) > Date.now()) return result;
    } catch { /* A checkout without storage continues. */ }
    return null;
  }

  function clear() {
    try { localStorage.removeItem(rewardKey); } catch { /* The order was already registered. */ }
  }

  function segments(prizes) {
    const items = prizes.map((prize,index) => ({
      id:prize.id, label:prize.label, color:prize.kind==='none'?'#342426':colors[index%colors.length]
    }));
    if (!items.length) items.push({id:'none',label:'Tente na próxima',color:'#342426'});
    const loss = items.find(item => item.id === 'none');
    if (loss && items.length < 6) {
      const split = items.filter(item => item !== loss).flatMap(item => [loss, item]);
      if (split.length >= 4) return split;
    }
    return items;
  }

  function splitLabel(label) {
    const words = String(label).toUpperCase().split(/\s+/);
    if (words.length <= 1) return words;
    const half = label.length / 2;
    let end = 1;
    while (end < words.length - 1 && words.slice(0,end).join(' ').length < half - words[end].length / 2) end++;
    return [words.slice(0,end).join(' '),words.slice(end).join(' ')];
  }

  function draw(canvas, sectors) {
    const ctx = canvas.getContext('2d');
    const center = canvas.width / 2;
    const radius = center - 20;
    const arc = Math.PI * 2 / sectors.length;
    sectors.forEach((sector, index) => {
      const angle = index * arc - Math.PI / 2;
      const fill = ctx.createRadialGradient(center, center, 30, center, center, radius);
      fill.addColorStop(0, '#110d0d');
      fill.addColorStop(1, sector.color);
      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.arc(center, center, radius, angle - arc / 2, angle + arc / 2);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = '#bd804764';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.save();
      ctx.translate(center + Math.cos(angle) * radius * .73, center + Math.sin(angle) * radius * .73);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = sector.id === 'none' ? '#e0c1ac' : '#fff1cd';
      const lines = splitLabel(sector.label);
      const fontSize = sectors.length > 8 ? 18 : 23;
      const maxWidth = Math.min(165, Math.max(68, 340 / sectors.length + 79));
      ctx.font = '900 ' + fontSize + 'px system-ui';
      lines.forEach((line, index) => ctx.fillText(line, 0, (index - (lines.length - 1) / 2) * (fontSize + 4), maxWidth));
      ctx.restore();
    });
    ctx.beginPath();
    ctx.arc(center, center, radius + 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#f7a84e';
    ctx.lineWidth = 9;
    ctx.stroke();
    for (let index = 0; index < 40; index++) {
      const angle = index * Math.PI / 20;
      ctx.beginPath();
      ctx.arc(center + Math.cos(angle) * (radius + 12), center + Math.sin(angle) * (radius + 12), 2.7, 0, Math.PI * 2);
      ctx.fillStyle = index % 2 ? '#f8b256' : '#a95431';
      ctx.fill();
    }
  }

  async function open({ api, show, active, proceed }) {
    if (!visitor) return proceed();
    let status;
    try {
      status = await api({ roulette: 'status', roulette_version: 2 });
    } catch { return proceed(); }
    if (!active()) return;
    if (!status.enabled) return proceed();

    show(`<div class="cb-wheel"><header><img src="./assets/caseirao-logo-petroleo.webp" alt="Caseirão Burger"><span>ANTES DE FINALIZAR</span><h2>Roleta <em>da Sorte</em></h2></header>
      <div class="cb-wheel-dial" aria-label="Roleta de descontos"><canvas width="640" height="640"></canvas><i aria-hidden="true"></i><b aria-hidden="true">CB</b></div>
      <p data-wheel-status role="status">Como você quer receber?</p>
      <div class="cb-wheel-types" aria-label="Como receber"><button type="button" data-wheel-type="delivery" aria-pressed="true">Entrega</button><button type="button" data-wheel-type="pickup" aria-pressed="false">Retirada</button><button type="button" data-wheel-type="local" aria-pressed="false">No local</button></div>
      <button class="cb-wheel-main" type="button" data-wheel-spin>Girar roleta</button><button class="cb-wheel-skip" type="button" data-wheel-next>Continuar sem girar</button>
      <small>Um giro por dia neste aparelho. Os resultados têm chances diferentes.</small></div>`);
    const root = document.querySelector('.cb-wheel');
    const campaignTitle = root.querySelector('h2');
    if (status.title && status.title !== 'Roleta da Sorte') campaignTitle.textContent = status.title;
    const canvas = root.querySelector('canvas');
    const spin = root.querySelector('[data-wheel-spin]');
    const next = root.querySelector('[data-wheel-next]');
    const message = root.querySelector('[data-wheel-status]');
    const types = [...root.querySelectorAll('[data-wheel-type]')];
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prizes = Array.isArray(status.prizes) ? status.prizes : [];
    const available = () => prizes.filter(prize => mode === 'delivery' || prize.kind !== 'free_delivery');
    let mode = 'delivery', sectors = segments(prizes), result;
    draw(canvas, sectors);
    types.forEach(button => {
      button.onclick = () => {
        mode = button.dataset.wheelType;
        types.forEach(type => type.setAttribute('aria-pressed', String(type === button)));
        sectors = segments(available());
        draw(canvas, sectors);
      };
    });
    next.onclick = () => proceed(mode, result);
    spin.onclick = async () => {
      spin.disabled = next.disabled = true;
      types.forEach(button => { button.disabled = true; });
      message.textContent = 'Preparando o giro…';
      try {
        result = await api({ roulette: 'spin', roulette_version: 2, visitor, type: mode });
        if (!root.isConnected) return;
        if (!result.result) {
          message.textContent = 'A roleta foi pausada.';
          return;
        }
        result.reward ||= {
          id:result.result,
          label:legacyLabels[result.result],
          kind:result.result==='none'||result.result==='free_delivery'?result.result:'percent',
          value:Number(result.result)
        };
        const reward = result.reward;
        const validMode = reward.kind !== 'free_delivery' || mode === 'delivery';
        const usable = reward.kind !== 'none' && !result.used && validMode;
        if (usable) {
          try { localStorage.setItem(rewardKey,JSON.stringify(result)); } catch { /* Keep the result in memory. */ }
        }
        const layout = (result.layout || available()).filter(prize => mode === 'delivery' || prize.kind !== 'free_delivery');
        if (validMode && !layout.some(prize => prize.id === reward.id)) layout.push(reward);
        sectors = segments(layout);
        draw(canvas,sectors);
        const index = sectors.findIndex(sector => sector.id === (validMode ? reward.id : 'none'));
        const turns = 360 * 5 + (360 - Math.max(0, index) * 360 / sectors.length) % 360;
        message.textContent = 'Girando…';
        const animation = canvas.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${turns}deg)` }], { duration: reduceMotion ? 0 : 2300, easing: 'cubic-bezier(.10,.58,.15,1)', fill: 'forwards' });
        await animation.finished;
        message.textContent = usable ? `Você ganhou: ${reward.label}!` :
          result.used ? 'O giro de hoje já foi usado ou venceu.' :
          !validMode ? 'Seu benefício de hoje vale na entrega.' : reward.label || 'Hoje não deu. Tente na próxima!';
        root.classList.toggle('cb-wheel-win', Boolean(usable));
      } catch {
        message.textContent = 'Não foi possível girar agora. Você pode continuar o pedido.';
      } finally {
        spin.hidden = true;
        next.className = 'cb-wheel-main';
        next.textContent = 'Continuar pedido';
        next.disabled = false;
        if (root.isConnected) next.focus();
      }
    };
  }

  window.caseiraoRoleta = { open, pending, clear };
})();
