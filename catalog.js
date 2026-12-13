(() => {
  'use strict';

  const storageKey = 'miga.catalogo.v1';
  const defaults = window.migaCatalogoInicial || [];
  const money = new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2
  });
  const categories = ['Clásicas', 'Especiales'];
  const photos = [
    { src: 'assets/classic.webp', label: 'Choco Chunk' },
    { src: 'assets/cacao.webp', label: 'Doble Cacao' },
    { src: 'assets/pistacho.webp', label: 'Pistacho Cream' },
    { src: 'assets/velvet.webp', label: 'Red Velvet' }
  ];
  const fields = ['name', 'flavor', 'category', 'price', 'weight', 'description', 'ingredients', 'allergens', 'bg'];
  const safeImage = (value) => typeof value === 'string' && (
    /^assets\/(?:[\w-]+\/)*[\w.-]+\.(?:webp|png|jpe?g|avif)$/i.test(value) ||
    /^data:image\/(?:webp|png|jpeg);base64,[a-z\d+/]+=*$/i.test(value)
  );
  const validProduct = (item) => item && typeof item.id === 'string' && /^[\w-]{1,100}$/.test(item.id) &&
    typeof item.name === 'string' && item.name.trim() && categories.includes(item.category) &&
    Number.isFinite(item.price) && item.price > 0 && Number.isInteger(item.weight) && item.weight > 0 &&
    ['description', 'ingredients', 'allergens', 'flavor'].every(key => typeof item[key] === 'string') &&
    /^#[\da-f]{6}$/i.test(item.bg) && safeImage(item.image);

  function readCatalog() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved) && saved.length && saved.every(validProduct) &&
          new Set(saved.map(item => item.id)).size === saved.length) return saved;
    } catch { /* A browser may block storage or a previous value may be invalid. */ }
    return defaults.map(product => ({ ...product }));
  }
  const products = readCatalog();
  window.migaProducts = products;

  function notifyChanges() {
    window.dispatchEvent(new CustomEvent('miga:products', { detail: { products } }));
  }
  window.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== null) return;
    products.splice(0, products.length, ...readCatalog());
    if (dialog?.open && !form) renderList();
    notifyChanges();
  });

  let dialog;
  let body;
  let title;
  let form;
  let currentImage;
  let uploadSequence = 0;
  const icons = {
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="m16 3 5 5-11 11-6 1 1-6L16 3ZM14 5l5 5"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>'
  };
  const icon = name => '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';

  function textElement(type, content, className) {
    const element = document.createElement(type);
    if (className) element.className = className;
    element.textContent = content;
    return element;
  }

  function createDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'mc-dialog';
    dialog.setAttribute('aria-labelledby', 'mc-title');
    dialog.innerHTML = '<div class="mc-panel"><header class="mc-header"><h2 id="mc-title" tabindex="-1"></h2><button type="button" class="mc-icon mc-close" aria-label="Cerrar catálogo">' +
      icon('close') + '</button></header><div class="mc-body"></div></div>';
    document.body.append(dialog);
    title = dialog.querySelector('h2');
    body = dialog.querySelector('.mc-body');
    dialog.querySelector('.mc-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      uploadSequence++;
      form = null;
      document.documentElement.classList.remove('mc-active');
    });
  }
  window.openMigaCatalog = () => {
    if (!dialog) createDialog();
    if (dialog.open) return;
    renderList();
    dialog.showModal();
    document.documentElement.classList.add('mc-active');
    title.focus();
  };

  function renderList(message = '', focusId) {
    uploadSequence++;
    form = null;
    title.textContent = 'Mi catálogo';
    body.innerHTML = '<p class="mc-intro">Edita los sabores de tu tienda. Los cambios se guardan en este navegador.</p>' +
      '<div class="mc-toolbar"><button type="button" class="mc-primary mc-add">' + icon('add') + 'Agregar producto</button></div>' +
      '<ul class="mc-list" aria-label="Productos"></ul><p class="mc-status" role="status"></p>' +
      '<section class="mc-export"><div><h3>Catálogo para publicar</h3><p>Descarga <b>productos.js</b>, reemplaza el archivo del mismo nombre en tu tienda y vuelve a publicarla.</p></div>' +
      '<button type="button" class="mc-secondary mc-download">' + icon('download') + 'Exportar catálogo</button></section>';
    const list = body.querySelector('ul');
    products.forEach(product => {
      const row = document.createElement('li');
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'mc-row';
      edit.setAttribute('aria-label', 'Editar ' + product.name);
      const sample = document.createElement('span');
      sample.className = 'mc-thumb';
      sample.style.backgroundColor = product.bg;
      const img = document.createElement('img');
      img.alt = '';
      img.src = product.image;
      sample.append(img);
      const summary = document.createElement('span');
      summary.className = 'mc-summary';
      summary.append(textElement('strong', product.name), textElement('span', product.category + ' · ' + product.weight + ' g'));
      const editIcon = document.createElement('span');
      editIcon.className = 'mc-edit-icon';
      editIcon.innerHTML = icon('edit');
      edit.append(sample, summary, textElement('span', money.format(product.price), 'mc-cost'), editIcon);
      edit.addEventListener('click', () => renderForm(product));
      row.append(edit);
      list.append(row);
      if (product.id === focusId) edit.focus();
    });
    body.querySelector('.mc-add').addEventListener('click', () => renderForm());
    body.querySelector('.mc-download').addEventListener('click', exportCatalog);
    body.querySelector('.mc-status').textContent = message;
  }

  function exportCatalog() {
    const data = JSON.stringify(products, null, 2).replace(/</g, '\\u003c');
    const file = new Blob(['window.migaCatalogoInicial = ', data, ';\n'], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'productos.js';
    body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    body.querySelector('.mc-status').textContent = 'Se inició la descarga de productos.js.';
  }

  function renderForm(existing) {
    title.textContent = existing ? 'Editar producto' : 'Nuevo producto';
    body.innerHTML = `
      <form class="mc-form">
        <div class="mc-grid">
          <label class="mc-full">Nombre del producto<input name="name" required maxlength="60" autocomplete="off" placeholder="Ej. Nuez Caramelo"></label>
          <label class="mc-full">Sabores principales<input name="flavor" required maxlength="100" placeholder="Ej. Nuez tostada y caramelo"></label>
          <label class="mc-full">Categoría<select name="category"><option>Clásicas</option><option>Especiales</option></select></label>
          <label>Precio (MXN)<input type="number" name="price" min="0.01" max="99999" step="0.01" inputmode="decimal" required placeholder="65"></label>
          <label>Peso (g)<input type="number" name="weight" min="1" max="99999" step="1" inputmode="numeric" required placeholder="120"></label>
          <label class="mc-full">Descripción<textarea name="description" rows="2" required maxlength="1000" placeholder="¿Qué hace especial a esta galleta?"></textarea></label>
          <label class="mc-full">Ingredientes<textarea name="ingredients" rows="2" required maxlength="1200"></textarea></label>
          <label class="mc-full">Alérgenos<textarea name="allergens" rows="2" required maxlength="600"></textarea></label>
        </div>
        <fieldset class="mc-visual"><legend>Fotografía</legend><div class="mc-photo-layout">
          <div class="mc-preview"><img alt="Vista previa del producto"></div><div class="mc-photo-tools">
            <div class="mc-photo-options" role="group" aria-label="Fotografías disponibles"></div>
            <label class="mc-upload-label">Subir otra foto<input type="file" accept="image/png,image/jpeg,image/webp" class="mc-file"></label>
            <label class="mc-color">Color de fondo<input name="bg" type="color" value="#efba91"></label>
          </div></div>
        </fieldset><p class="mc-status" role="status"></p>
        <div class="mc-actions"><button type="button" class="mc-secondary mc-cancel">Cancelar</button><button type="submit" class="mc-primary">Guardar producto</button></div>
      </form>`;
    form = body.querySelector('form');
    form.addEventListener('input', event => event.target.setCustomValidity?.(''));
    if (existing) fields.forEach(key => { form.elements[key].value = existing[key]; });
    const options = form.querySelector('.mc-photo-options');
    photos.forEach(photo => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.src = photo.src;
      button.setAttribute('aria-label', 'Usar foto de ' + photo.label);
      button.title = photo.label;
      const img = document.createElement('img');
      img.src = photo.src;
      img.alt = '';
      button.append(img);
      button.addEventListener('click', () => {
        uploadSequence++;
        form.querySelector('.mc-file').value = '';
        form.querySelector('[type=submit]').disabled = false;
        form.querySelector('.mc-status').textContent = '';
        setPhoto(photo.src);
      });
      options.append(button);
    });
    setPhoto(existing?.image || photos[0].src);
    form.querySelector('.mc-file').addEventListener('change', loadPhoto);
    form.elements.bg.addEventListener('input', () => { form.querySelector('.mc-preview').style.backgroundColor = form.elements.bg.value; });
    form.querySelector('.mc-cancel').addEventListener('click', () => {
      renderList('', existing?.id);
      if (!existing) body.querySelector('.mc-add').focus();
    });
    form.addEventListener('submit', event => { event.preventDefault(); saveProduct(existing); });
    dialog.querySelector('.mc-panel').scrollTop = 0;
    form.elements.name.focus();
  }

  function setPhoto(src) {
    currentImage = src;
    form.querySelector('.mc-preview img').src = src;
    form.querySelector('.mc-preview').style.backgroundColor = form.elements.bg.value;
    form.querySelectorAll('.mc-photo-options button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.src === src));
    });
  }

  async function loadPhoto(event) {
    const file = event.target.files[0];
    if (!file) return;
    const sequence = ++uploadSequence;
    const status = form.querySelector('.mc-status');
    const save = form.querySelector('[type=submit]');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      status.textContent = 'Elige una imagen JPG, PNG o WebP de hasta 8 MB.';
      event.target.value = '';
      save.disabled = false;
      return;
    }
    save.disabled = true;
    status.textContent = 'Preparando la foto…';
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (sequence !== uploadSequence) return;
      const scale = Math.min(1, 720 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      setPhoto(canvas.toDataURL('image/webp', 0.84));
      status.textContent = 'Foto lista para guardar.';
    } catch {
      if (sequence === uploadSequence) status.textContent = 'No pudimos leer esa foto. Prueba con otra imagen.';
    } finally {
      URL.revokeObjectURL(url);
      if (sequence === uploadSequence) save.disabled = false;
    }
  }

  function saveProduct(existing) {
    for (const input of form.querySelectorAll('input[required], textarea[required]')) {
      if (!input.value.trim()) {
        input.setCustomValidity('Completa este campo.');
        input.reportValidity();
        return;
      }
    }
    const item = Object.fromEntries(fields.map(key => [key, form.elements[key].value.trim()]));
    item.price = Number(item.price);
    item.weight = Number(item.weight);
    item.id = existing?.id || 'sabor-' + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));
    item.image = currentImage;
    if (!validProduct(item)) {
      form.querySelector('.mc-status').textContent = 'Revisa los datos del producto antes de guardar.';
      return;
    }
    const next = readCatalog();
    const index = next.findIndex(product => product.id === item.id);
    if (index >= 0) next[index] = item;
    else next.push(item);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      form.querySelector('.mc-status').textContent = 'El navegador no pudo guardar el catálogo. Prueba una foto más pequeña o habilita el almacenamiento local.';
      return;
    }
    products.splice(0, products.length, ...next);
    notifyChanges();
    renderList('Se guardó ' + item.name + '.', item.id);
  }
})();
