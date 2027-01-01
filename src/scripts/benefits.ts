import { matchesBenefitSearch, optionStatus, recordStatus, benefitSortDate, primaryBenefitOption, benefitOptionDate, benefitOptionsForView, type BenefitOptionTiming } from '../lib/benefit-state';

interface DirectoryTiming extends BenefitOptionTiming { id: string; city: string; displayTitle: string; dateLabels: Record<string,string>; datePrefix: string }

function timing(element: HTMLElement): BenefitOptionTiming[] {
  try {
    const value = JSON.parse(element.dataset.timing ?? '[]');
    return Array.isArray(value) ? value : [value];
  } catch { return [{ availability: 'confirm' }]; }
}

function setupBenefitCodeCopy(root: HTMLElement) {
  const message = root.querySelector<HTMLElement>('[data-benefit-copy-status]')!;
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-copy-code]')) button.addEventListener('click',async()=>{
    const feedback = button.parentElement?.querySelector<HTMLElement>('[data-copy-feedback]');
    try {
      await navigator.clipboard.writeText(button.dataset.copyCode!);
      message.textContent = `${root.dataset.copySuccess}: ${button.dataset.copyCode}`;
      if(feedback){feedback.textContent=root.dataset.copySuccess!;feedback.hidden=false;}
    } catch {
      message.textContent = root.dataset.copyFallback!;
      if(feedback){feedback.textContent=root.dataset.copyFallback!;feedback.hidden=false;}
    }
  });
}

export function setupBenefitDirectory(root: HTMLElement) {
  const form = root.querySelector<HTMLFormElement>('[data-benefit-filters]');
  if (!form) return;
  const moreFilters = form.querySelector<HTMLDetailsElement>('.benefits-more-filters');
  if (moreFilters) moreFilters.open = false;
  const before = root.querySelector<HTMLDetailsElement>('[data-benefits-before]');
  if (before) before.open = !matchMedia('(max-width:767px)').matches;
  const query = form.elements.namedItem('q') as HTMLInputElement;
  const category = form.elements.namedItem('category') as HTMLSelectElement;
  const area = form.elements.namedItem('area') as HTMLSelectElement;
  const period = form.elements.namedItem('period') as HTMLSelectElement;
  const rows = [...root.querySelectorAll<HTMLElement>('[data-benefit-record]')];
  const groups = [...root.querySelectorAll<HTMLElement>('[data-benefit-group]')];
  const count = root.querySelector<HTMLElement>('[data-benefit-count]')!;
  const empty = root.querySelector<HTMLElement>('[data-benefit-empty]')!;
  const number = new Intl.NumberFormat(root.dataset.locale, { useGrouping: false });
  let debounce: ReturnType<typeof setTimeout>;
  const update = () => {
    const now = new Date();
    const scopedOptions = new Map<HTMLElement,DirectoryTiming[]>();
    let visible = 0;
    for (const row of rows) {
      const allOptions = timing(row) as DirectoryTiming[];
      const options = benefitOptionsForView(allOptions, {area:area.value,period:period.value as 'all'|'current'|'past'},now);
      scopedOptions.set(row,options);
      const state = recordStatus({ options }, now);
      row.dataset.state = state;
      const groupId = state === 'ended' ? 'past-offers' : state === 'confirm' ? 'check-availability' : 'current-offers';
      const target = groups.find(group=>group.dataset.benefitGroup === groupId)?.querySelector('[data-benefit-group-items]');
      if (target && row.parentElement !== target) target.append(row);
      const matches = (!category.value || row.dataset.category === category.value)
        && options.length > 0
        && matchesBenefitSearch(row.dataset.search ?? '',query.value);
      row.hidden = !matches;
      if (matches) visible++;
      const primary = primaryBenefitOption({publishedAt:row.dataset.published,checkedOn:row.dataset.checkedOn,options},now);
      const date = row.querySelector<HTMLElement>('[data-benefit-row-date]')!;
      date.replaceChildren();
      if(primary){
        const eventDate = benefitOptionDate(primary,now);
        const dateValues = primary.eventDates??(eventDate?[eventDate,...(primary.eventThrough?[primary.eventThrough]:[])]:primary.validThrough?[primary.validThrough]:[]);
        if(primary.datePrefix)date.append(document.createTextNode(`${primary.datePrefix} `));
        dateValues.forEach((value,index)=>{
          if(index>0)date.append(document.createTextNode(primary.eventThrough?` ${root.dataset.rangeSeparator} `:root.dataset.locale==='fa'?'، ':', '));
          const time = document.createElement('time');time.dateTime=value;time.textContent=primary.dateLabels[value]??value;
          date.append(time);
        });
      }
      const summary = row.querySelector<HTMLElement>('[data-benefit-row-summary]')!;
      const context = row.querySelector<HTMLElement>('[data-benefit-row-context]')!;
      const filtered = Boolean(area.value || period.value !== 'all');
      summary.hidden = filtered;
      context.hidden = !filtered;
      context.textContent = primary?.displayTitle ?? '';
      const codeRows = [...row.querySelectorAll<HTMLElement>('[data-benefit-code-option]')];
      for (const codeRow of codeRows) {
        const option = allOptions.find(option=>option.id===codeRow.dataset.benefitCodeOption);
        codeRow.hidden = !options.some(item=>item.id===codeRow.dataset.benefitCodeOption);
        const state = option ? optionStatus(option,now) : 'confirm';
        codeRow.dataset.state = state;
        const status = codeRow.querySelector<HTMLElement>('[data-benefit-code-state]')!;
        status.hidden = state==='listed';
        status.textContent = state==='ended'?root.dataset.endedLabel!:state==='upcoming'?root.dataset.upcomingLabel!:state==='confirm'?root.dataset.confirmLabel!:'';
        const copy = codeRow.querySelector<HTMLButtonElement>('[data-copy-code]')!;
        copy.hidden = state==='ended'||state==='confirm';
      }
      const codeList = row.querySelector<HTMLElement>('[data-benefit-code-list]');
      if(codeList){codeList.hidden = codeRows.every(item=>item.hidden);date.hidden = !codeList.hidden;}
    }
    for (const group of groups) {
      const groupRows = [...group.querySelectorAll<HTMLElement>('[data-benefit-record]')];
      const sortDate = (row: HTMLElement) => benefitSortDate({publishedAt:row.dataset.published,checkedOn:row.dataset.checkedOn,options:scopedOptions.get(row)??[]},now);
      const ordered = groupRows.sort((a,b)=>group.dataset.benefitGroup==='past-offers'?sortDate(b).localeCompare(sortDate(a)):sortDate(a).localeCompare(sortDate(b)));
      const target = group.querySelector('[data-benefit-group-items]')!;
      for (let index=0;index<ordered.length;index++) if(target.children[index]!==ordered[index]) target.insertBefore(ordered[index],target.children[index]??null);
      const total = groupRows.filter(row=>!row.hidden).length;
      group.hidden = total === 0;
      const jump = root.querySelector<HTMLElement>(`[data-benefit-jump="${group.dataset.benefitGroup}"]`);
      if (jump) jump.hidden = total === 0;
      const groupCount = root.querySelector(`[data-benefit-group-count="${group.dataset.benefitGroup}"]`);
      if (groupCount) groupCount.textContent = number.format(total);
    }
    count.textContent = `${number.format(visible)} ${visible === 1 ? root.dataset.single : root.dataset.plural}`;
    empty.hidden = visible !== 0;
  };
  const save = () => {
    const url = new URL(location.href);
    for (const [key,value] of [['q',query.value.trim()],['category',category.value],['area',area.value],['period',period.value === 'all' ? '' : period.value]]) {
      if (value) url.searchParams.set(key,value); else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.pushState(null,'',url);
  };
  const read = () => {
    clearTimeout(debounce);
    const url = new URL(location.href);
    query.value = url.searchParams.get('q') ?? '';
    for (const [control,key,fallback] of [[category,'category',''],[area,'area',''],[period,'period','all']] as const) {
      const value = url.searchParams.get(key) ?? fallback;
      control.value = [...control.options].some(option=>option.value===value) ? value : fallback;
    }
    if (moreFilters && (category.value || area.value || period.value !== 'all')) moreFilters.open = true;
    update();
  };
  query.addEventListener('input',()=>{update();clearTimeout(debounce);debounce=setTimeout(save,250);});
  for (const control of [category,area,period]) control.addEventListener('change',()=>{clearTimeout(debounce);update();save();});
  form.addEventListener('submit',event=>{event.preventDefault();clearTimeout(debounce);update();save();});
  form.addEventListener('reset',event=>{event.preventDefault();clearTimeout(debounce);query.value='';category.value='';area.value='';period.value='all';update();save();query.focus();});
  window.addEventListener('popstate',read);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
  let refresh = setInterval(update,60_000);
  window.addEventListener('pagehide',()=>{clearTimeout(debounce);clearInterval(refresh);});
  window.addEventListener('pageshow',()=>{read();clearInterval(refresh);refresh=setInterval(update,60_000);});
  setupBenefitCodeCopy(root);
  read();
  form.hidden = false;
}

export function setupBenefitDetail(root: HTMLElement) {
  const options = [...root.querySelectorAll<HTMLElement>('[data-benefit-option]')];
  const update = () => {
    const now = new Date();
    for (const option of options) {
      const state = optionStatus(timing(option)[0],now);
      option.dataset.state = state;
      const status = option.querySelector<HTMLElement>('[data-benefit-state]')!;
      status.hidden = state === 'listed';
      status.textContent = state === 'ended' ? root.dataset.endedLabel! : state === 'upcoming' ? root.dataset.upcomingLabel! : state === 'confirm' ? root.dataset.confirmLabel! : '';
      const note = option.querySelector<HTMLElement>('[data-confirm-note]')!;
      note.hidden = state !== 'confirm';
      const copy = option.querySelector<HTMLButtonElement>('[data-copy-code]');
      if (copy) copy.hidden = state === 'ended' || state === 'confirm';
      const booking = option.querySelector<HTMLAnchorElement>('[data-benefit-booking]');
      if (booking) {
        const label = state === 'ended' ? booking.dataset.originalLabel : state === 'confirm' ? booking.dataset.confirmLabel : booking.dataset.currentLabel;
        booking.replaceChildren(document.createTextNode(`${label} `),Object.assign(document.createElement('span'),{textContent:'↗'}));
        booking.lastElementChild?.setAttribute('aria-hidden','true');
        booking.classList.toggle('navy',state === 'listed' || state === 'upcoming');
        booking.classList.toggle('light',state === 'ended' || state === 'confirm');
      }
    }
    const note = root.querySelector<HTMLElement>('[data-benefit-record-note]')!;
    const state = recordStatus({options:timing(note)},now);
    note.dataset.recordState = state;
    note.querySelector<HTMLElement>('[data-record-ended]')!.hidden = state !== 'ended';
    note.querySelector<HTMLElement>('[data-record-current]')!.hidden = state === 'ended';
  };
  setupBenefitCodeCopy(root);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
  let refresh = setInterval(update,60_000);
  window.addEventListener('pagehide',()=>clearInterval(refresh));
  window.addEventListener('pageshow',()=>{update();clearInterval(refresh);refresh=setInterval(update,60_000);});
  update();
}
