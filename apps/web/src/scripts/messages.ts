import { esc } from '../lib/ui';

type Person = { id: string; name: string; account: string; title: string; deptName: string };
type Agent = { id: string; name: string; role: string };
type Directory = { people: Person[]; agents: Agent[]; group: { id: string; name: string } };
type Note = { id: string; at: number; fromName: string; mine: boolean; text: string; image?: { id: string; name: string; type: string } };

const list = document.querySelector<HTMLElement>('[data-mail-list]');
const title = document.querySelector<HTMLElement>('[data-mail-title]');
const box = document.querySelector<HTMLElement>('[data-mail-msgs]');
const form = document.querySelector<HTMLFormElement>('[data-mail-form]');
let room = 'group:company';
let directory: Directory | null = null;
let pendingImage: { name: string; type: string; data: string } | null = null;
let renderedRoom = '';
let renderedHtml = '';
let loadSeq = 0;
let followBottom = true;

box?.addEventListener(
  'scroll',
  () => {
    if (!box) return;
    followBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  },
  { passive: true },
);

const SESSION_EXPIRED = '<div class="empty">登录状态已失效。请点设置里的「退出登录」重新登录。</div>';

function roomTitle(id: string): string {
  if (!directory) return '消息';
  if (id === 'group:company') return directory.group.name;
  if (id.startsWith('staff:')) {
    const person = directory.people.find((item) => item.id === id.slice(6));
    return person ? `${person.name} · ${person.deptName}` : '同事';
  }
  const agent = directory.agents.find((item) => item.id === id.slice(6));
  return agent?.name || 'Agent';
}

function renderList() {
  if (!list || !directory) return;
  const button = (id: string, name: string, sub: string) =>
    `<button type="button" class="mail-item${id === room ? ' on' : ''}" data-room="${esc(id)}"><b>${esc(name)}</b><i>${esc(sub)}</i></button>`;
  list.innerHTML = [
    button('group:company', directory.group.name, '全体'),
    '<div class="mail-label">其他部门</div>',
    directory.people.length
      ? directory.people.map((person) => button(`staff:${person.id}`, person.name, `${person.deptName} · ${person.account}`)).join('')
      : '<div class="empty">没有其他部门的同事。</div>',
    '<div class="mail-label">Agent</div>',
    directory.agents.map((agent) => button(`agent:${agent.id}`, agent.name, agent.role || '部门 Agent')).join(''),
  ].join('');
}

async function loadThread(options: { forceBottom?: boolean } = {}) {
  const seq = ++loadSeq;
  const requestedRoom = room;
  if (title) title.textContent = roomTitle(requestedRoom);
  const res = await fetch(`/api/desk/messages?room=${encodeURIComponent(requestedRoom)}`, { credentials: 'same-origin' });
  if (seq !== loadSeq || requestedRoom !== room) return;
  if (res.status === 401) {
    if (box) box.innerHTML = SESSION_EXPIRED;
    renderedRoom = '';
    renderedHtml = '';
    return;
  }
  if (!res.ok || !box) return;
  const data = (await res.json()) as { messages?: Note[] };
  const notes = data.messages || [];
  const html = notes.length
    ? notes
        .map((note) => {
          const pic = note.image
            ? `<img class="mail-pic" alt="${esc(note.image.name)}" src="/api/desk/image?id=${encodeURIComponent(note.image.id)}" />`
            : '';
          const text = note.text ? `<div class="bubble">${esc(note.text)}</div>` : '';
          return `<div class="msg${note.mine ? ' staff' : ''}"><div class="msg-body"><div class="msg-meta"><b>${esc(note.fromName)}</b></div>${text}${pic}</div></div>`;
        })
        .join('')
    : '<div class="empty">这个会话还没有消息。</div>';
  if (requestedRoom === renderedRoom && html === renderedHtml) return;
  const roomChanged = requestedRoom !== renderedRoom;
  const stick = options.forceBottom || roomChanged || followBottom;
  const prevTop = box.scrollTop;
  box.innerHTML = html;
  renderedRoom = requestedRoom;
  renderedHtml = html;
  followBottom = stick;
  if (stick) box.scrollTop = box.scrollHeight;
  else box.scrollTop = prevTop;
  box.querySelectorAll<HTMLImageElement>('.mail-pic').forEach((img) => {
    if (img.complete) return;
    img.addEventListener(
      'load',
      () => {
        if (!followBottom || renderedHtml !== html) return;
        box.scrollTop = box.scrollHeight;
      },
      { once: true },
    );
  });
}

async function boot() {
  const res = await fetch('/api/desk/directory', { credentials: 'same-origin' });
  if (res.status === 401) {
    if (list) list.innerHTML = SESSION_EXPIRED;
    return;
  }
  if (!res.ok) {
    if (list) list.innerHTML = '<div class="empty">同事列表没有读出来。</div>';
    return;
  }
  directory = (await res.json()) as Directory;
  renderList();
  await loadThread();
}

list?.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-room]');
  if (!button?.dataset.room) return;
  room = button.dataset.room;
  renderList();
  void loadThread();
});

const preview = document.querySelector<HTMLElement>('[data-mail-preview]');
const fileInput = document.querySelector<HTMLInputElement>('[data-mail-file]');

function paintPreview() {
  if (!preview) return;
  preview.hidden = !pendingImage;
  preview.innerHTML = pendingImage
    ? `<img alt="" src="${pendingImage.data}" /><span>${esc(pendingImage.name)}</span><button type="button" data-mail-clear>去掉</button>`
    : '';
}

document.querySelector('[data-mail-image]')?.addEventListener('click', () => fileInput?.click());
fileInput?.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 480_000) {
    if (preview) {
      preview.hidden = false;
      preview.textContent = '只接收 480KB 以内的 png、jpg、webp、gif。';
    }
    pendingImage = null;
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    pendingImage = { name: file.name, type: file.type, data: String(reader.result || '') };
    paintPreview();
  };
  reader.readAsDataURL(file);
});
preview?.addEventListener('click', (event) => {
  if (!(event.target as HTMLElement).closest('[data-mail-clear]')) return;
  pendingImage = null;
  paintPreview();
});

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = form.querySelector<HTMLInputElement>('input[name="text"]');
  const text = input?.value.trim() || '';
  if (!text && !pendingImage) return;
  const res = await fetch('/api/desk/messages', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ room, text, image: pendingImage }),
  });
  if (!res.ok) {
    if (preview) {
      preview.hidden = false;
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      preview.textContent = body.message || '图片没有发出去。';
    }
    return;
  }
  if (input) input.value = '';
  pendingImage = null;
  paintPreview();
  await loadThread({ forceBottom: true });
});

void boot();
window.setInterval(() => {
  if (document.visibilityState === 'visible') void loadThread();
}, 4000);
