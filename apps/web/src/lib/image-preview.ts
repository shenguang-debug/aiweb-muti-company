function ensureOverlay(): { box: HTMLElement; view: HTMLImageElement } {
  let box = document.querySelector<HTMLElement>('[data-img-preview]');
  if (!box) {
    box = document.createElement('div');
    box.className = 'ws-lightbox';
    box.setAttribute('data-img-preview', '');
    box.hidden = true;
    box.innerHTML = '<button type="button" aria-label="关闭">✕</button><img alt="" />';
    document.body.appendChild(box);
    box.addEventListener('click', (event) => {
      if (event.target === box || (event.target as HTMLElement).closest('button')) box!.hidden = true;
    });
  }
  return { box, view: box.querySelector('img') as HTMLImageElement };
}

let bound = false;

export function initImagePreview() {
  if (bound) return;
  bound = true;
  document.addEventListener('dblclick', (event) => {
    const target = event.target as HTMLElement | null;
    const img = target?.closest?.('img');
    if (!img || img.closest('[data-img-preview]')) return;
    if (!img.src || img.naturalWidth < 40 || img.naturalHeight < 40) return;
    event.preventDefault();
    const { box, view } = ensureOverlay();
    view.src = img.currentSrc || img.src;
    view.alt = img.alt || '';
    box.hidden = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const box = document.querySelector<HTMLElement>('[data-img-preview]');
    if (box && !box.hidden) box.hidden = true;
  });
}
