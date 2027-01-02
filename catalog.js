"use strict";
const Catalog = (() => {
  const categories = {
    estructuras: "Estructuras metálicas",
    mecanica: "Mecánica industrial",
    montaje: "Montaje y mantenimiento"
  };
  // Limit image URLs to repository-relative image files.
  const validPhoto = p => typeof p === "string" && /^images\/[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(p);
  function validate(data) {
    if (!data || data.version !== 1 || !Array.isArray(data.projects)) throw new Error("Formato de proyectos.json inválido.");
    const ids = new Set();
    for (const p of data.projects) {
      if (!p || typeof p.id !== "string" || !p.id || ids.has(p.id) ||
          typeof p.title !== "string" || !p.title.trim() ||
          !Object.hasOwn(categories, p.category) || typeof p.description !== "string" ||
          !Array.isArray(p.photos) || p.photos.length < 1 || !p.photos.every(validPhoto)) {
        throw new Error("Hay un proyecto inválido en el archivo de datos.");
      }
      ids.add(p.id);
    }
    return data;
  }
  return {categories, validPhoto, validate};
})();
