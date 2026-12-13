(() => {
  'use strict';

  const mode = document.querySelector('meta[name="miga-payments"]')?.content;
  const available = mode === 'live' || mode === 'test';
  const key = 'miga:checkout:v1';
  const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  const amount = cents => currency.format(cents / 100);
  let inFlight = false;
  function readPending() {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
  }
  async function api(url, options) {
    let response;
    try { response = await fetch(url, { ...options, credentials: 'same-origin', cache: 'no-store' }); }
    catch { throw new Error('No pudimos conectar con la tienda. Revisa tu conexión y vuelve a intentarlo.'); }
    let data;
    try { data = await response.json(); } catch { throw new Error('El servidor de pagos no está disponible.'); }
    if (!response.ok) throw new Error(data?.error || 'No se pudo completar la solicitud.');
    return data;
  }
  async function checkout(items, delivery) {
    if (!available) throw new Error('La tienda está en modo de demostración.');
    if (inFlight) return;
    inFlight = true;
    try {
      const lines = items.map(({ id, qty }) => {
        const product = window.migaProducts.find(p => p.id === id);
        if (!product) throw new Error('Actualiza tu bolsa antes de continuar.');
        return { id, qty, expectedName: product.name, expectedCents: Math.round(product.price * 100) };
      });
      const signature = JSON.stringify([lines, delivery]);
      let pending = readPending();
      if (pending?.signature !== signature || Date.now() - pending.created > 23 * 3600000) {
        pending = { signature, attempt: crypto.randomUUID(), created: Date.now(), items: items.map(({ id, qty }) => ({ id, qty })) };
      }
      try { sessionStorage.setItem(key, JSON.stringify(pending)); }
      catch { throw new Error('Permite el almacenamiento de la sesión para continuar con el pago.'); }
      const result = await api('/api/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: lines, delivery, attempt: pending.attempt })
      });
      if (new URL(result.url).origin !== 'https://checkout.stripe.com') throw new Error('La dirección de pago no es válida.');
      pending.id = result.id;
      sessionStorage.setItem(key, JSON.stringify(pending));
      location.assign(result.url);
    } finally { inFlight = false; }
  }
  window.MigaPayments = { available, mode: mode || 'demo', ready: Promise.resolve(available), checkout };
  if (!available) return;

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function clearReturn() {
    const clean = new URL(location.href);
    clean.searchParams.delete('sesion');
    clean.searchParams.delete('pago');
    history.replaceState(null, '', clean);
  }
  async function showReceipt(id) {
    const dialog = el('dialog', 'mc-dialog');
    dialog.setAttribute('aria-labelledby', 'miga-receipt-title');
    const panel = el('div', 'mc-panel');
    const head = el('header', 'mc-header');
    const title = el('h2', '', 'Verificando el pago…');
    title.id = 'miga-receipt-title';
    title.tabIndex = -1;
    const body = el('div', 'mc-body');
    body.setAttribute('aria-live', 'polite');
    const back = el('button', 'mc-secondary', 'Volver a la tienda');
    back.type = 'button';
    back.addEventListener('click', () => dialog.close());
    head.append(title);
    panel.append(head, body);
    dialog.append(panel);
    document.body.append(dialog);
    dialog.addEventListener('close', () => { clearReturn(); dialog.remove(); });
    dialog.showModal();
    title.focus();
    async function check() {
      title.textContent = 'Verificando el pago…';
      body.replaceChildren();
      try {
        const receipt = await api('/api/receipt?id=' + encodeURIComponent(id));
        if (!receipt.paid) {
          title.textContent = 'Pago sin confirmar';
          body.append(el('p', 'mc-intro', receipt.expired ? 'La sesión de pago caducó. Puedes volver a tu bolsa para iniciar otra.' : 'Stripe aún no confirma el pago. Puedes volver a consultar el estado.'));
          if (receipt.expired) {
            if (readPending()?.id === id) sessionStorage.removeItem(key);
          } else retry();
        } else {
          title.textContent = receipt.test ? 'Pago de prueba confirmado' : '¡Pago confirmado!';
          body.append(el('p', 'mc-intro', 'Referencia ' + receipt.reference));
          const list = el('ul', 'mc-list');
          for (const item of receipt.items) list.append(el('li', 'mp-line', item.qty + ' × ' + item.name + ' · ' + amount(item.total)));
          list.append(el('li', 'mp-line', receipt.delivery === 'delivery' ? 'Envío · ' + amount(receipt.shipping) : 'Recogida en tienda · Sin costo'));
          body.append(list, el('h3', '', 'Total ' + amount(receipt.total) + ' MXN'));
          const pending = readPending();
          if (pending?.id === id && Array.isArray(pending.items)) {
            sessionStorage.removeItem(key);
            window.dispatchEvent(new CustomEvent('miga:paid', { detail: { items: pending.items } }));
          }
        }
      } catch (error) {
        title.textContent = 'No pudimos verificar el pago';
        body.append(el('p', 'mc-intro', error.message));
        retry();
      }
      body.append(back);
    }
    function retry() {
      const button = el('button', 'mc-primary', 'Consultar de nuevo');
      button.type = 'button';
      button.addEventListener('click', check, { once: true });
      body.append(button, document.createTextNode(' '));
    }
    await check();
  }
  function handleReturn() {
    const query = new URLSearchParams(location.search);
    if (query.get('pago') === 'cancelado') {
      clearReturn();
      window.MigaShop?.openCart();
    } else if (query.get('pago') === 'resultado' && query.has('sesion')) {
      showReceipt(query.get('sesion'));
    }
  }
  if (document.readyState === 'complete') handleReturn();
  else window.addEventListener('load', handleReturn, { once: true });
})();
