(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const svgNamespace = "http://www.w3.org/2000/svg";
  const grid = byId("product-grid");
  const filters = byId("filters");
  const money = new Intl.NumberFormat("es-MX", {style:"currency", currency:"MXN", minimumFractionDigits:0, maximumFractionDigits:2});
  let selectedCategory = "Todas";
  let heroId = "classic";

  function icon(name, cls = "ico") {
    const svg = document.createElementNS(svgNamespace, "svg");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(svgNamespace, "use");
    use.setAttribute("href", "#" + name);
    svg.append(use);
    return svg;
  }

  function node(tag, cls, label) {
    const el = document.createElement(tag);
    el.className = cls;
    if (label !== undefined) el.textContent = label;
    return el;
  }

  function card(product) {
    const article = node("article", "product-card");
    const scene = node("div", "p-scene");
    scene.style.setProperty("--p-bg", product.bg);
    const open = node("button", "p-open");
    open.setAttribute("aria-label", "Ver detalle de " + product.name);
    const img = node("img", "product-photo");
    img.alt = product.name;
    img.src = product.image;
    img.loading = "lazy";
    img.draggable = false;
    open.append(img);
    open.addEventListener("click", () => window.MigaShop.detail(product.id));
    const add = node("button", "quick-add");
    add.setAttribute("aria-label", "Agregar " + product.name + " a mi bolsa");
    add.title = "Agregar a mi bolsa";
    add.append(icon("plus"));
    add.addEventListener("click", () => window.MigaShop.add(product.id));
    scene.append(open, node("span", "weight-label", product.weight + " g"), add);
    const info = node("div", "p-info");
    const title = node("h3", "");
    const name = node("button", "p-title", product.name);
    name.addEventListener("click", () => window.MigaShop.detail(product.id));
    title.append(name);
    info.append(title, node("span", "p-price", money.format(product.price)));
    article.append(scene, info, node("p","p-flavor", product.flavor || product.category));
    return article;
  }

  function catalog() {
    const products = window.migaProducts;
    const categories = ["Todas", ...new Set(products.map(p => p.category))];
    if (!categories.includes(selectedCategory)) selectedCategory = "Todas";
    filters.replaceChildren(...categories.map(category => {
      const button = node("button","filter",category);
      button.setAttribute("aria-pressed", String(category === selectedCategory));
      button.addEventListener("click", () => {
        selectedCategory = category;
        catalog();
        Array.from(filters.children).find(b => b.textContent === category)?.focus({preventScroll:true});
      });
      return button;
    }));
    grid.replaceChildren(...products.filter(p => selectedCategory === "Todas" || p.category === selectedCategory).map(card));
  }

  function showHero(step = 0) {
    const products = window.migaProducts;
    if (!products.length) return;
    const start = Math.max(0, products.findIndex(product => product.id === heroId));
    const product = products[(start + step + products.length) % products.length];
    heroId = product.id;
    byId("hero-flavor").textContent = product.name;
    if (window.MigaViewer) window.MigaViewer.show(product);
    else {
      byId("hero-cookie").src = product.image;
      byId("hero-cookie").alt = product.name;
    }
    byId("flavor-prev").disabled = byId("flavor-next").disabled = products.length < 2;
  }

  function decorate() {
    const points = Array.from({length:112}, (_, i) => {
      const angle = i * 2 * Math.PI / 112;
      const radius = 54 + 2.6 * Math.cos(angle * 14);
      return (i === 0 ? "M" : "L") + (60 + radius * Math.cos(angle)).toFixed(2) + " " + (60 + radius * Math.sin(angle)).toFixed(2);
    });
    byId("seal-edge").setAttribute("d", points.join(" ") + "Z");
    const band = byId("band-track");
    const labels = ["Horneadas a mano", "Chocolate en trozos", "Centro suave", "Bordes crujientes"];
    for (const value of [...labels, labels[0], labels[1]]) {
      const label = node("span","band-item",value);
      if (band.children.length >= 8) label.setAttribute("aria-hidden","true");
      band.append(label, icon("spark", "band-star"));
    }
  }

  function closeMenu() {
    byId("main-nav").classList.remove("menu-open");
    byId("menu-button").setAttribute("aria-expanded","false");
    byId("menu-button").setAttribute("aria-label","Abrir menú");
  }
  byId("menu-button").addEventListener("click", () => {
    const open = byId("main-nav").classList.toggle("menu-open");
    byId("menu-button").setAttribute("aria-expanded", String(open));
    byId("menu-button").setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  });
  byId("main-nav").addEventListener("click", closeMenu);
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeMenu(); });
  document.addEventListener("click", event => { if (!event.target.closest(".topbar")) closeMenu(); });
  byId("bag-button").addEventListener("click", () => window.MigaShop.openCart());
  byId("manage").addEventListener("click", () => window.openMigaCatalog());
  byId("flavor-prev").addEventListener("click", () => showHero(-1));
  byId("flavor-next").addEventListener("click", () => showHero(1));
  window.addEventListener("miga:cart", event => {
    byId("bag-count").textContent = String(event.detail.count);
    byId("bag-button").setAttribute("aria-label", "Abrir mi bolsa, " + event.detail.count + " piezas");
  });
  window.addEventListener("miga:products", () => { catalog(); showHero(); window.MigaShop.refresh(); });
  const links = [...byId("main-nav").querySelectorAll("a")];
  const sections = links.map(link => document.querySelector(link.hash));
  let ticking = false;
  function updateNavigation() {
    let current = sections[0];
    for (const section of sections) if (section.getBoundingClientRect().top <= window.innerHeight * .35) current = section;
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) current = sections.at(-1);
    links.forEach(link => link.classList.toggle("nav-active", link.hash === "#" + current.id));
    ticking = false;
  }
  window.addEventListener("scroll", () => { if (!ticking) {ticking = true; requestAnimationFrame(updateNavigation);} }, {passive:true});
  decorate();
  if (window.MigaPayments?.available) {
    byId("payment-question").textContent = "¿Cómo pago mi pedido?";
    byId("payment-answer").textContent = window.MigaPayments.mode === "live"
      ? "Abre «Mi bolsa», elige la entrega y revisa el total en pesos mexicanos. Al continuar, Stripe te pedirá los datos de pago. Al regresar a la tienda podrás consultar tu comprobante."
      : "Abre «Mi bolsa», elige la entrega y revisa el pedido. Puedes completar el recorrido en Stripe con los datos de una tarjeta de prueba.";
  }
  catalog();
  showHero();
  window.MigaShop.refresh();
  updateNavigation();
})();
