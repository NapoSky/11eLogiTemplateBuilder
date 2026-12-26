export function mountUpkeepPlan(host: HTMLElement, fr: boolean, values: string[]) {
  const t = (en: string, french: string) => fr ? french : en;
  const labels = [
    t('On site', 'Sur place'), t('Msupps per hour', 'Msupps par heure'),
    t('Hours incl. buffer', 'Heures avec marge'), t('Confirmed inbound', 'En route'),
    t('Ready at depot', 'Prêts au dépôt'),
  ];
  host.innerHTML = `<fieldset><legend>${t('Site readings · individual Msupps','Relevé du site · Msupps à l’unité')}</legend>
    ${labels.map((label,i)=>`<label>${label}<input type="number" required min="${i===1 || i===2 ? 1 : 0}" max="999999"></label>`).join('')}
    </fieldset><output></output><button type="button">${t('Restore North example','Reprendre l’exemple du Nord')}</button>`;
  const inputs = [...host.querySelectorAll('input')];
  const result = host.querySelector('output')!;
  function update() {
    inputs.forEach((input,i) => values[i] = input.value);
    if (inputs.some(input=>!input.validity.valid)) {
      result.textContent = t('Use whole numbers. Check coverage if the hourly rate is zero. Enter at least one hour.',
        'Utilise des nombres entiers et prévois au moins une heure. Si la consommation est nulle, vérifie la couverture.');
      return;
    }
    const [stock, rate, hours, inbound, ready] = values.map(Number);
    const minutes = Math.floor(stock * 60 / rate);
    const deliver = Math.max(0, hours * rate - stock - inbound);
    const cycles = Math.ceil(Math.max(0, deliver - ready) / 20);
    const duration = (s:number) => Math.floor(s/60)+' min '+s%60+' s';
    result.innerHTML = `<span>${t('Current supply lasts','Autonomie sur place')} <b>${Math.floor(minutes/60)} h ${minutes%60} min</b></span>
      <span>${t('Still to deliver','Reste à livrer')} <b>${deliver} Msupps</b></span>
      <span>${t('New production','À produire')} <b>${cycles*20} Msupps</b></span>
      <small>${cycles ? t('Materials Factory at 3 MW','Materials Factory à 3 MW')+' · '+cycles+' × 20 Msupps · '+cycles*150+' Salvage · '+duration(cycles*40)
        : t('No new order needed. Confirm delivery times.','Aucune commande supplémentaire. Vérifie les heures de livraison.')}</small>`;
  }
  function load(data: string[]) {
    inputs.forEach((input,i) => input.value = data[i]);
    update();
  }
  const example = ['360','120','8','200','0'];
  host.oninput = update;
  host.querySelector('button')!.onclick = () => load(example);
  load(values.length ? values : example);
}
