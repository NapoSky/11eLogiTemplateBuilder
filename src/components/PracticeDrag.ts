// Pointer capture keeps mouse, stylus and touch on the same drag path.
// Short taps and keyboard activation use the ordinary button handlers.
export function bindDrag(host: HTMLElement, drop: (source: HTMLElement, slot: number) => void) {
  let suppressClick = false;
  host.addEventListener('click', event => {
    if (suppressClick && event.detail) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  host.onpointerdown = event => {
    suppressClick = false;
    const source = (event.target as Element).closest<HTMLElement>('[data-drag]');
    if (!source || !event.isPrimary || event.button !== 0 || source.matches(':disabled')) return;
    let ghost: HTMLElement | undefined;
    let target: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      if (!ghost) {
        if (Math.hypot(e.clientX-event.clientX,e.clientY-event.clientY) < 6) return;
        ghost = document.createElement('div');
        ghost.className = 'practice-ghost';
        ghost.innerHTML = source.innerHTML;
        host.append(ghost);
        source.classList.add('in-flight');
        suppressClick = true;
      }
      ghost.style.left = e.clientX + 'px';
      ghost.style.top = e.clientY + 'px';
      target?.classList.remove('drop-here');
      target = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-slot]') ?? null;
      if (!host.contains(target)) target = null;
      target?.classList.add('drop-here');
    };
    const finish = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      source.onpointermove = source.onpointerup = source.onlostpointercapture = null;
      ghost?.remove();
      source.classList.remove('in-flight');
      target?.classList.remove('drop-here');
      if (ghost && target && e.type === 'pointerup') drop(source, Number(target.dataset.slot));
    };
    source.onpointermove = move;
    source.onpointerup = source.onlostpointercapture = finish;
    source.setPointerCapture(event.pointerId);
  };
}
