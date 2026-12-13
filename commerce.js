(() => {
  'use strict';

  const CART_KEY = 'miga:bag:v1';
  const RECEIPT_KEY = 'miga:last-demo-order:v1';
  const MAX_QUANTITY = 99;
  const deliveryFee = 65;
  const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2, minimumFractionDigits: 0 });
  const symbols = {
    bag: 'M5 8h14l1 13H4L5 8Zm3 0V6a4 4 0 0 1 8 0v2',
    close: 'm6 6 12 12M18 6 6 18',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    trash: 'M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 10v7m4-7v7',
    check: 'm4 12 5 5L20 6',
    pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    truck: 'M2 5h13v12H2V5Zm13 5h4l3 4v3h-7m-8 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm13 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    card: 'M2 5h20v14H2zM2 10h20M6 15h3',
  };
  function svg(name, size = 22) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) element.setAttribute(key, value);
    const path = document.createElementNS(element.namespaceURI, 'path');
    path.setAttribute('d', symbols[name]);
    element.append(path);
    return element;
  }
  function el(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined && content !== null) element.textContent = content;
    return element;
  }
  function group(className, ...children) {
    const element = el('div', className);
    element.append(...children);
    return element;
  }
  function action(label, className, handler, iconName) {
    const btn = el('button', className);
    btn.type = 'button';
    if (iconName) btn.append(svg(iconName));
    if (label) btn.append(document.createTextNode(label));
    btn.addEventListener('click', handler);
    return btn;
  }
  function iconAction(iconName, label, handler, className = 'mh-round') {
    const btn = action('', className, handler, iconName);
    btn.setAttribute('aria-label', label);
    btn.title = label;
    return btn;
  }
  function readCart() {
    try {
      const cart = JSON.parse(localStorage.getItem(CART_KEY));
      if (!Array.isArray(cart)) return new Map();
      return new Map(cart.filter(line => Array.isArray(line) && typeof line[0] === 'string' && Number.isInteger(line[1]) && line[1] > 0 && line[1] <= MAX_QUANTITY));
    } catch { return new Map(); }
  }
  function save(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* Session state remains available. */ }
  }
  const find = id => (window.migaProducts || []).find(p => String(p.id) === String(id) && Number.isFinite(p.price) && p.price >= 0);
  let cart = readCart();
  function lines() {
    return Array.from(cart, ([id, qty]) => ({ product: find(id), qty })).filter(line => line.product);
  }
  const count = () => lines().reduce((n, line) => n + line.qty, 0);
  const subtotal = () => lines().reduce((n, line) => n + Math.round(line.product.price * 100) * line.qty, 0) / 100;
  function announceCart() { window.dispatchEvent(new CustomEvent('miga:cart', { detail: { count: count() } })); }
  function persistCart() { save(CART_KEY, Array.from(cart)); announceCart(); }

  let dialog, body, panel, toast, toastTimer, view = '', activeId, selectedQty = 1, draft, receipt, restoreFocus;
  function init() {
    if (dialog) return;
    dialog = el('dialog', 'mh-dialog');
    dialog.setAttribute('aria-labelledby', 'mh-title');
    panel = el('div', 'mh-panel');
    body = el('div', 'mh-body');
    panel.append(body);
    dialog.append(panel);
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('mh-open');
      view = '';
      if (restoreFocus && restoreFocus.isConnected) restoreFocus.focus({ preventScroll: true });
      restoreFocus = null;
    });
    toast = el('div', 'mh-toast');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.hidden = true;
    document.body.append(dialog, toast);
    announceCart();
  }
  function show(next) {
    init();
    const wasOpen = dialog.open;
    if (!wasOpen) restoreFocus = document.activeElement;
    view = next;
    dialog.dataset.view = view;
    toast.hidden = true;
    draw();
    if (!wasOpen) {
      dialog.showModal();
      document.documentElement.classList.add('mh-open');
    }
    body.scrollTop = 0;
    body.querySelector('#mh-title')?.focus({ preventScroll: true });
  }
  function head(title, subtitle) {
    const h = el('h2', 'mh-heading', title);
    h.id = 'mh-title';
    h.tabIndex = -1;
    const block = group('mh-head-copy', h);
    if (subtitle) block.append(el('p', 'mh-subtitle', subtitle));
    return group('mh-head', block, iconAction('close', 'Cerrar', () => dialog.close()));
  }
  function imageNode(product, className) {
    const image = el('img', className);
    image.alt = product.name;
    image.draggable = false;
    const src = String(product.image || '');
    if (/^data:image\/(?:png|jpeg|webp|gif|avif);base64,/i.test(src)) image.src = src;
    else if(src) {
      try {
        const url = new URL(src, document.baseURI);
        if (['https:', 'http:'].includes(url.protocol) || (url.protocol === 'file:' && location.protocol === 'file:')) image.src = url.href;
      } catch { /* Keep the product name as a fallback. */ }
    }
    return image;
  }
  function quantity(value, label, change) {
    let current = value;
    const output = el('span', 'mh-qty-value', current);
    output.setAttribute('aria-live', 'polite');
    const down = iconAction('minus', 'Reducir cantidad de ' + label, () => step(-1), 'mh-qty-button');
    const up = iconAction('plus', 'Aumentar cantidad de ' + label, () => step(1), 'mh-qty-button');
    function update() {
      down.disabled = current <= 1;
      up.disabled = current >= MAX_QUANTITY;
      output.textContent = current;
    }
    function step(delta) {
      current = Math.max(1, Math.min(MAX_QUANTITY, current + delta));
      update();
      change(current);
      if (down.disabled && document.activeElement === down) up.focus();
      if (up.disabled && document.activeElement === up) down.focus();
    }
    update();
    const wrap = group('mh-qty', down, output, up);
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Cantidad de ' + label);
    return wrap;
  }
  function detail(id) {
    if (!find(id)) return;
    activeId = String(id); selectedQty = 1;
    show('detail');
  }
  function accordion(label, text) {
    const node = el('details', 'mh-accordion');
    node.append(el('summary', '', label), el('p', '', text));
    return node;
  }
  function drawDetail() {
    const p = find(activeId);
    if (!p) { openCart(); return; }
    const visual = group('mh-detail-art', imageNode(p, 'mh-large-cookie'), el('span', 'mh-weight', p.weight + ' g / pieza'));
    visual.style.backgroundColor = p.bg;
    const h = el('h2', 'mh-product-name', p.name);
    h.id = 'mh-title'; h.tabIndex = -1;
    const info = group('mh-detail-copy', el('p', 'mh-category', p.category || 'Galleta artesanal'), h, group('mh-product-price', el('strong', '', money.format(p.price)), el('span', '', 'MXN / pieza')), el('p', 'mh-description', p.description || ''));
    if (p.ingredients) info.append(accordion('Ingredientes', p.ingredients));
    if (p.allergens) info.append(accordion('Alérgenos', p.allergens));
    const addButton = action('', 'mh-primary', () => { add(p.id, selectedQty, false); openCart(); });
    function label() { addButton.textContent = 'Agregar · ' + money.format(selectedQty * p.price); }
    label();
    info.append(group('mh-detail-actions', quantity(selectedQty, p.name, n => { selectedQty = n; label(); }), addButton));
    const close = iconAction('close', 'Cerrar detalle de producto', () => dialog.close(), 'mh-round mh-detail-close');
    body.replaceChildren(group('mh-detail-layout', visual, info, close));
  }
  function notify(text, link = true) {
    init();
    clearTimeout(toastTimer);
    toast.replaceChildren(svg('check',18), el('span', '', text));
    if (link) toast.append(action('Ver bolsa', 'mh-toast-link', openCart));
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
  }
  function add(id, qty = 1, feedback = true) {
    const product = find(id);
    if (!product || !Number.isInteger(Number(qty)) || Number(qty) < 1) return false;
    const key = String(id);
    const before = cart.get(key) || 0;
    const after = Math.min(MAX_QUANTITY, before + Number(qty));
    cart.set(key, after);
    persistCart();
    if (dialog?.open && view === 'bag') draw();
    if (feedback) notify(after === before ? 'La bolsa admite 99 piezas por sabor.' : product.name + ' en tu bolsa');
    return after > before;
  }
  function openCart() { show('bag'); }
  function totalRow(label, value, main = false) {
    return group(main ? 'mh-total-row mh-total-main' : 'mh-total-row', el('span', '', label), el(main ? 'strong' : 'span', '', value));
  }
  function drawBag() {
    const visible = lines();
    const header = head('Tu bolsa', count() + (count() === 1 ? ' galleta' : ' galletas'));
    if (!visible.length) {
      const empty = group('mh-empty', group('mh-empty-icon', svg('bag', 46)), el('h3', '', 'Tu bolsa está vacía'), el('p', '', 'Elige una galleta para empezar tu pedido.'), action('Explorar galletas', 'mh-primary', () => {
        dialog.close();
        document.getElementById('galletas')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }));
      body.replaceChildren(header, empty);
      return;
    }
    const products = el('ul', 'mh-lines');
    const total = totalRow('Subtotal', money.format(subtotal()), true);
    for (const { product: p, qty } of visible) {
      const key = String(p.id);
      const item = el('li', 'mh-line');
      const picture = group('mh-thumb', imageNode(p, ''));
      picture.style.backgroundColor = p.bg;
      const price = el('strong', 'mh-line-price', money.format(p.price * qty));
      const details = group('mh-line-info', el('h3', '', p.name), el('small', '', p.weight + ' g · ' + money.format(p.price) + ' por pieza'), quantity(qty, p.name, n => {
        cart.set(key, n); persistCart();
        price.textContent = money.format(n * p.price);
        total.lastChild.textContent = money.format(subtotal());
        header.querySelector('.mh-subtitle').textContent = count() + (count() === 1 ? ' galleta' : ' galletas');
      }));
      const remove = iconAction('trash', 'Quitar ' + p.name, () => {
        const index = Array.from(products.children).indexOf(item);
        cart.delete(key); persistCart(); drawBag();
        const next = body.querySelectorAll('.mh-line');
        (next[Math.min(index, next.length - 1)]?.querySelector('.mh-remove') || body.querySelector('.mh-empty button'))?.focus();
      }, 'mh-remove');
      item.append(picture, details, group('mh-line-end', price, remove));
      products.append(item);
    }
    const checkout = action('Continuar al pago', 'mh-primary mh-wide', async () => {
      checkout.disabled = true;
      checkout.textContent = 'Preparando pago…';
      try { await window.MigaPayments?.ready; } catch { /* The local demo remains available. */ }
      if (view !== 'bag' || !dialog.open || !count()) return;
      draft = { method: 'pickup', name: 'Cliente Miga', address: 'Calle Galleta 12', zip: '06000', stripe: Boolean(window.MigaPayments?.available) };
      show('delivery');
    });
    const foot = group('mh-bag-foot', total, el('p', 'mh-muted', 'El costo de entrega se calcula en el siguiente paso.'), checkout, action('Seguir explorando', 'mh-link mh-center', () => dialog.close()));
    body.replaceChildren(header, products, foot);
  }
  const fee = () => draft.method === 'delivery' ? deliveryFee : 0;
  const paymentMode = () => draft.stripe ? (window.MigaPayments?.mode === 'test' ? 'Stripe en modo de prueba' : 'Pago con Stripe') : 'Compra de prueba';
  function totals() {
    return group('mh-totals', totalRow('Galletas (' + count() + ')', money.format(subtotal())), totalRow(draft.method === 'delivery' ? 'Envío local' : 'Recoger en tienda', fee() ? money.format(fee()) : 'Sin costo'), totalRow('Total en MXN', money.format(subtotal() + fee()), true));
  }
  function field(title, key, max, pattern) {
    const label = el('label', 'mh-field', title);
    const input = el('input');
    input.name = key;
    input.type = 'text';
    input.autocomplete = 'off';
    input.required = true;
    input.maxLength = max;
    input.value = draft[key];
    if (pattern) { input.pattern = pattern; input.inputMode = 'numeric'; input.title = 'Escribe cinco dígitos'; }
    input.addEventListener('input', () => { draft[key] = input.value; input.setCustomValidity(''); });
    label.append(input);
    return label;
  }
  function methodOption(key, icon, title, sub, choose) {
    const wrap = el('label', 'mh-method');
    const radio = el('input');
    radio.type = 'radio'; radio.name = 'delivery'; radio.value = key; radio.checked = key === draft.method;
    radio.addEventListener('change', () => { if (radio.checked) { draft.method = key; choose(); } });
    wrap.append(radio, svg(icon), group('mh-method-copy', el('strong', '', title), el('small', '', sub)));
    return wrap;
  }
  function drawDelivery() {
    const header = head('Entrega', 'Paso 1 de 2 · ' + paymentMode());
    const form = el('form', 'mh-form');
    const destination = group('mh-fields');
    const cost = group('mh-checkout-totals');
    function update() {
      if (draft.stripe) {
        destination.replaceChildren(el('p', 'mh-muted', draft.method === 'delivery' ? 'Al pagar en Stripe podrás indicar tu dirección de entrega.' : 'Conserva tu confirmación de pago para recoger tu pedido.'));
      } else {
        destination.replaceChildren(field('Nombre para el pedido', 'name', 70));
        if (draft.method === 'delivery') destination.append(field('Calle y número de ejemplo', 'address', 120), field('Código postal de ejemplo', 'zip', 5, '[0-9]{5}'));
      }
      cost.replaceChildren(totals());
    }
    const options = el('fieldset', 'mh-methods');
    options.append(el('legend', '', '¿Cómo quieres recibir tus galletas?'), methodOption('pickup', 'pin', 'Recoger en tienda', 'Sin costo', update), methodOption('delivery', 'truck', 'Envío local', money.format(deliveryFee) + ' MXN', update));
    update();
    const next = el('button', 'mh-primary mh-wide', 'Revisar pedido');
    next.type = 'submit';
    form.append(options);
    if (!draft.stripe) form.append(el('p', 'mh-muted', 'Puedes usar los datos de ejemplo.'));
    else destination.classList.add('mh-delivery-note');
    form.append(destination, cost, next, action('Volver a la bolsa', 'mh-link mh-center', openCart));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const blank = Array.from(destination.querySelectorAll('input')).find(input => !input.value.trim());
      if (blank) { blank.setCustomValidity('Completa este campo.'); blank.reportValidity(); return; }
      if (!count()) { openCart(); return; }
      show('review');
    });
    body.replaceChildren(header, form);
  }
  function drawReview() {
    const header = head('Revisa tu pedido', 'Paso 2 de 2 · ' + paymentMode());
    const items = el('ul', 'mh-review-lines');
    for (const { product, qty } of lines()) {
      const li = el('li');
      li.append(el('span', '', qty + ' × ' + product.name), el('strong', '', money.format(qty * product.price)));
      items.append(li);
    }
    const delivery = group('mh-review-block', el('h3', '', draft.method === 'delivery' ? 'Envío local' : 'Recoger en tienda'));
    if (!draft.stripe) {
      delivery.append(el('p', '', draft.name.trim()));
      if (draft.method === 'delivery') delivery.append(el('p', '', draft.address.trim() + ' · C.P. ' + draft.zip));
    }
    const paymentTitle = draft.stripe ? paymentMode() : 'Tarjeta de prueba';
    const paymentHint = draft.stripe ? 'Continuarás a la página de pago de Stripe.' : 'Simula el pago sin realizar ningún cargo.';
    const payment = group('mh-pay-option', svg('card'), group('', el('strong', '', paymentTitle), el('small', '', paymentHint)));
    const error = el('p', 'mh-payment-error');
    error.setAttribute('role', 'alert'); error.hidden = true;
    const payLabel = (draft.stripe ? 'Pagar con Stripe · ' : 'Simular pago de ') + money.format(subtotal() + fee());
    const pay = action(payLabel, 'mh-primary mh-wide', async () => {
      if (view !== 'review' || !count()) { openCart(); return; }
      if (draft.stripe) {
        pay.disabled = true; pay.textContent = 'Abriendo Stripe…'; error.hidden = true;
        try { await window.MigaPayments.checkout(lines().map(({ product, qty }) => ({ id: String(product.id), qty })), draft.method); }
        catch (err) {
          error.textContent = err instanceof Error ? err.message : 'No se pudo abrir el pago. Vuelve a intentarlo.';
          error.hidden = false; pay.disabled = false; pay.textContent = payLabel;
        }
        return;
      }
      receipt = { code: 'MG-' + Date.now().toString(36).slice(-5).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase(), total: subtotal() + fee(), quantity: count(), method: draft.method, date: new Date().toISOString() };
      save(RECEIPT_KEY, receipt);
      cart.clear(); persistCart(); draft = null;
      show('complete');
    });
    body.replaceChildren(header, group('mh-review', items, delivery, payment, totals(), error, pay, action('Editar entrega', 'mh-link mh-center', () => show('delivery'))));
  }
  function drawComplete() {
    const header = head('¡Pedido de prueba listo!');
    const card = group('mh-complete', group('mh-done-icon', svg('check', 38)), el('p', '', 'Completaste el recorrido de compra. El pedido es una simulación sin cargo ni entrega.'), group('mh-receipt', totalRow('Folio', receipt.code), totalRow('Piezas', receipt.quantity), totalRow('Total simulado', money.format(receipt.total), true)), action('Volver a la tienda', 'mh-primary mh-wide', () => dialog.close()));
    body.replaceChildren(header, card);
  }
  function draw() {
    if (view === 'detail') drawDetail();
    else if (view === 'bag') drawBag();
    else if (view === 'delivery') drawDelivery();
    else if (view === 'review') drawReview();
    else if (view === 'complete') drawComplete();
  }
  function refresh() {
    announceCart();
    if (!dialog?.open) return;
    if (!count() && ['delivery', 'review'].includes(view)) { openCart(); return; }
    draw();
  }
  window.addEventListener('storage', e => {
    if (e.key !== CART_KEY && e.key !== null) return;
    cart = readCart(); refresh();
  });
  window.addEventListener('miga:paid', event => {
    if (!Array.isArray(event.detail?.items)) return;
    for (const item of event.detail.items) {
      if (!Number.isInteger(item.qty) || item.qty < 1) continue;
      const key = String(item.id);
      const remaining = (cart.get(key) || 0) - item.qty;
      if (remaining > 0) cart.set(key, remaining);
      else cart.delete(key);
    }
    persistCart();
    if (dialog?.open) dialog.close();
  });
  window.MigaShop = { detail, add, openCart, refresh };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
