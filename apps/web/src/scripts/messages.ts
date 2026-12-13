import { esc } from '../lib/ui';

type Person = { id: string; name: string; account: string; title: string; deptName: string };
type Agent = { id: string; name: string; role: string };
type Directory = { people: Person[]; agents: Agent[]; group: { id: string; name: string } };
type Note = { id: string; at: number; fromName: string; mine: boolean; text: string };

const list = document.querySelector<HTMLElement>('[data-mail-list]');
const title = document.querySelector<HTMLElement>('[data-mail-title]');
const box = document.querySelector<HTMLElement>('[data-mail-msgs]');
const form = document.querySelector<HTMLFormElement>('[data-mail-form]');
let room = 'group:company';
let directory: Directory | null = null;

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

async function loadThread() {
  if (title) title.textContent = roomTitle(room);
  const res = await fetch(`/api/desk/messages?room=${encodeURIComponent(room)}`, { credentials: 'same-origin' });
  if (res.status === 401) {
    location.replace('/login/?role=employee&next=' + encodeURIComponent(location.pathname));
    return;
  }
  if (!res.ok || !box) return;
  const data = (await res.json()) as { messages?: Note[] };
  const notes = data.messages || [];
  box.innerHTML = notes.length
    ? notes
        .map(
          (note) => `<div class="msg${note.mine ? ' staff' : ''}"><div class="msg-body"><div class="msg-meta"><b>${esc(note.fromName)}</b></div><div class="bubble">${esc(note.text)}</div></div></div>`,
        )
        .join('')
    : '<div class="empty">这个会话还没有消息。</div>';
  box.scrollTop = box.scrollHeight;
}

async function boot() {
  const res = await fetch('/api/desk/directory', { credentials: 'same-origin' });
  if (res.status === 401) {
    location.replace('/login/?role=employee&next=' + encodeURIComponent(location.pathname));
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

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = form.querySelector<HTMLInputElement>('input[name="text"]');
  const text = input?.value.trim() || '';
  if (!text) return;
  const res = await fetch('/api/desk/messages', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ room, text }),
  });
  if (!res.ok) return;
  if (input) input.value = '';
  await loadThread();
});

void boot();
window.setInterval(() => {
  if (document.visibilityState === 'visible') void loadThread();
}, 4000);
