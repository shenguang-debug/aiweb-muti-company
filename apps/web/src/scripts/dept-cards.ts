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
  return '<div class="ocard">\n' +
    '  <div class="oid"><span>' + esc(card.order) + '</span><span>' + esc(card.badge) + '</span></div>\n' +
    '  <div class="cust">' + esc(card.customer) + '</div>\n' +
    '  <div class="prod">' + esc(card.product) + '</div>\n' +
    '  <div class="amtx"><div class="amt">' + esc(card.metaLeft) + '</div><div class="qty">' + esc(card.metaRight) + '</div></div>\n' +
    '  <div class="card-foot">\n' +
    '    <a class="btn sm" href="' + esc(card.href) + '">' + esc(card.linkLabel) + '</a>\n' +
    '  </div>\n' +
    '</div>';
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
  return '<div class="ap">\n' +
    '  <div class="ap-top">\n' +
    '    <span class="ap-type">' + esc(card.type) + '</span>\n' +
    '    <div class="ap-title">\n' +
    '      <b>' + esc(card.title) + '</b>\n' +
    '      <div class="sub">' + esc(card.sub) + '</div>\n' +
    '    </div>\n' +
    '    <div class="ap-amt"><b>' + esc(card.amount) + '</b><span>' + esc(card.amountSub) + '</span></div>\n' +
    '  </div>\n' +
    '  <div class="ap-need">' + esc(card.need) + '</div>\n' +
    '  <div class="ap-basis">\n' +
    card.basis.map((line) => '    <li>' + esc(line) + '</li>\n').join('') +
    '  </div>\n' +
    '  <div class="ap-foot">\n' +
    '    <a class="btn sm" href="' + esc(card.href) + '">' + esc(card.linkLabel) + '</a>\n' +
    '  </div>\n' +
    '</div>';
}
