"use strict";
(async () => {
  const grid = document.getElementById("portfolio-grid");
  const status = document.getElementById("gallery-status");
  let data;
  try {
    const res = await fetch("proyectos.json", {cache:"no-cache"});
    if (!res.ok) throw new Error("No se pudo cargar el catálogo.");
    data = Catalog.validate(await res.json());
  } catch {
    if (status) status.textContent = "No pudimos cargar los trabajos. Inténtalo nuevamente más tarde.";
    return;
  }
  const projects = data.projects;
  for (const cover of document.querySelectorAll("[data-cover]")) {
    const p = projects.find(p => cover.dataset.cover === "todos" || p.category === cover.dataset.cover);
    if (!p) continue;
    const image = document.createElement("img");
    image.className = "project-cover-image";
    image.src = p.photos[0]; image.alt = ""; image.loading = "lazy";
    cover.prepend(image); cover.classList.add("has-cover");
  }
  if (!grid) return;
  const dialog = document.querySelector("#photo-dialog");
  let selected, photoIndex = 0;
  function showPhoto() {
    document.querySelector("#photo-title").textContent = selected.title;
    const photo = document.querySelector("#photo-full");
    photo.src = selected.photos[photoIndex];
    photo.alt = selected.title + " — fotografía " + (photoIndex + 1);
    document.querySelector("#photo-count").textContent = (photoIndex+1) + " / " + selected.photos.length;
    document.querySelector("#photo-prev").disabled = photoIndex === 0;
    document.querySelector("#photo-next").disabled = photoIndex === selected.photos.length-1;
  }
  document.querySelector("#photo-close").onclick = () => dialog.close();
  document.querySelector("#photo-prev").onclick = () => { if (photoIndex > 0) { photoIndex--; showPhoto(); } };
  document.querySelector("#photo-next").onclick = () => { if (photoIndex < selected.photos.length-1) { photoIndex++; showPhoto(); } };
  dialog.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") document.querySelector("#photo-prev").click();
    if (e.key === "ArrowRight") document.querySelector("#photo-next").click();
  });
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function filter(category) {
    grid.replaceChildren();
    document.querySelectorAll(".filter-button").forEach(b => {
      const active = b.dataset.filter === category;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    const visible = projects.filter(p => category === "todos" || p.category === category);
    status.textContent = visible.length ? "" : "Pronto compartiremos nuevos trabajos en esta categoría.";
    status.hidden = visible.length > 0;
    for (const p of visible) {
      const card = el("article","portfolio-card");
      card.dataset.category = p.category;
      const button = el("button","portfolio-photo portfolio-photo-button");
      button.type = "button"; button.setAttribute("aria-label", "Ver fotos de " + p.title);
      const img = el("img"); img.src = p.photos[0]; img.alt = p.title; img.loading = "lazy";
      button.append(img, el("span","photo-badge", p.photos.length + (p.photos.length === 1 ? " foto" : " fotos")));
      const info = el("div","portfolio-card-info");
      info.append(el("span","",Catalog.categories[p.category]),el("h3","",p.title),el("p","",p.description));
      const more = el("button","gallery-text-button","Ver fotografías →"); more.type="button";
      button.onclick = more.onclick = () => {selected = p; photoIndex = 0; showPhoto(); dialog.showModal();};
      info.append(more); card.append(button,info); grid.append(card);
    }
  }
  const fromHash = () => {
    const v = location.hash.slice(1);
    filter(Object.hasOwn(Catalog.categories,v) ? v : "todos");
  };
  document.querySelectorAll(".filter-button").forEach(b => b.onclick = () => {
    if (b.dataset.filter === "todos") history.replaceState(null,"","#destacados");
    else history.replaceState(null,"","#"+b.dataset.filter);
    filter(b.dataset.filter);
  });
  window.addEventListener("hashchange",fromHash); fromHash();
})();
