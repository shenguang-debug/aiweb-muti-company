import { auth } from '../lib/store';

const host = document.querySelector<HTMLElement>('[data-dept-guard]');
const dept = host?.dataset.deptGuard;
const session = auth.get();

if (dept && session?.role === 'employee' && session.deptId && session.deptId !== dept) {
  location.replace('/workspace/agent/?id=' + encodeURIComponent(session.deptId));
}
