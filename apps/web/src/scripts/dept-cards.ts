import { esc } from '../lib/ui';

export type OrderCard = {
  order: string;
  badge: string;
  customer: string;
  product: string;
  metaLeft: string;
  metaRight: string;
  href: string;
  linkLabel: string;
};

export function orderCard(card: OrderCard): string {
  return `<div class="ocard">
  <div class="oid"><span>${esc(card.order)}</span><span>${esc(card.badge)}</span></div>
  <div class="cust">${esc(card.customer)}</div>
  <div class="prod">${esc(card.product)}</div>
  <div class="amtx"><div class="amt">${esc(card.metaLeft)}</div><div class="qty">${esc(card.metaRight)}</div></div>
  <div class="card-foot">
    <a class="btn sm" href="${esc(card.href)}">${esc(card.linkLabel)}</a>
  </div>
</div>`;
}

export type ExceptionCard = {
  type: string;
  title: string;
  sub: string;
  amount: string;
  amountSub: string;
  need: string;
  basis: string[];
  href: string;
  linkLabel: string;
};

export function exceptionCard(card: ExceptionCard): string {
  return `<div class="ap">
  <div class="ap-top">
    <span class="ap-type">${esc(card.type)}</span>
    <div class="ap-title">
      <b>${esc(card.title)}</b>
      <div class="sub">${esc(card.sub)}</div>
    </div>
    <div class="ap-amt"><b>${esc(card.amount)}</b><span>${esc(card.amountSub)}</span></div>
  </div>
  <div class="ap-need">${esc(card.need)}</div>
  <div class="ap-basis">
${card.basis.map((line) => `    <li>${esc(line)}</li>`).join('\n')}
  </div>
  <div class="ap-foot">
    <a class="btn sm" href="${esc(card.href)}">${esc(card.linkLabel)}</a>
  </div>
</div>`;
}
