export const categoryTemplates = Object.freeze({
  "red": {"en": "Red", "pt-PT": "Tinto", "es": "Tinto", "fr": "Rouge", "de": "Rotwein", "zh-CN": "红葡萄酒"},
  "white": {"en": "White", "pt-PT": "Branco", "es": "Blanco", "fr": "Blanc", "de": "Weißwein", "zh-CN": "白葡萄酒"},
  "rose": {"en": "Rosé", "pt-PT": "Rosé", "es": "Rosado", "fr": "Rosé", "de": "Roséwein", "zh-CN": "桃红葡萄酒"},
  "sparkling": {"en": "Sparkling", "pt-PT": "Espumante", "es": "Espumoso", "fr": "Effervescent", "de": "Schaumwein", "zh-CN": "起泡葡萄酒"},
  "fortified": {"en": "Fortified", "pt-PT": "Licoroso", "es": "Generoso", "fr": "Fortifié", "de": "Likörwein", "zh-CN": "加强葡萄酒"},
  "orange": {"en": "Orange", "pt-PT": "Laranja", "es": "Naranja", "fr": "Orange", "de": "Orange Wine", "zh-CN": "橙葡萄酒"},
  "dessert": {"en": "Dessert", "pt-PT": "Sobremesa", "es": "Postre", "fr": "Dessert", "de": "Dessertwein", "zh-CN": "甜葡萄酒"},
  "alcohol-free": {"en": "Alcohol-free", "pt-PT": "Sem álcool", "es": "Sin alcohol", "fr": "Sans alcool", "de": "Alkoholfrei", "zh-CN": "无酒精葡萄酒"}
});

export function categoryTemplate(key) {
  return typeof key === 'string' && Object.hasOwn(categoryTemplates, key) ? categoryTemplates[key] : null;
}

export function categoryLabel(name, key, locale) {
  const template = categoryTemplate(key);
  if (!template) return name;
  return Object.hasOwn(template, locale) ? template[locale] : template.en;
}
