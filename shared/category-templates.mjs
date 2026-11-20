export const categoryTemplates = Object.freeze({
  "red": {"en": "Red", "pt-PT": "Tinto", "es": "Tinto", "fr": "Rouge", "de": "Rotwein", "zh-CN": "红葡萄酒", "it": "Rosso", "ru": "Красное", "ro": "Roșu"},
  "white": {"en": "White", "pt-PT": "Branco", "es": "Blanco", "fr": "Blanc", "de": "Weißwein", "zh-CN": "白葡萄酒", "it": "Bianco", "ru": "Белое", "ro": "Alb"},
  "rose": {"en": "Rosé", "pt-PT": "Rosé", "es": "Rosado", "fr": "Rosé", "de": "Roséwein", "zh-CN": "桃红葡萄酒", "it": "Rosato", "ru": "Розовое", "ro": "Rozé"},
  "sparkling": {"en": "Sparkling", "pt-PT": "Espumante", "es": "Espumoso", "fr": "Effervescent", "de": "Schaumwein", "zh-CN": "起泡葡萄酒", "it": "Spumante", "ru": "Игристое", "ro": "Spumant"},
  "fortified": {"en": "Fortified", "pt-PT": "Licoroso", "es": "Generoso", "fr": "Fortifié", "de": "Likörwein", "zh-CN": "加强葡萄酒", "it": "Liquoroso", "ru": "Креплёное", "ro": "Fortifiat"},
  "orange": {"en": "Orange", "pt-PT": "Laranja", "es": "Naranja", "fr": "Orange", "de": "Orange Wine", "zh-CN": "橙葡萄酒", "it": "Orange wine", "ru": "Оранжевое", "ro": "Portocaliu"},
  "dessert": {"en": "Dessert", "pt-PT": "Sobremesa", "es": "Postre", "fr": "Dessert", "de": "Dessertwein", "zh-CN": "甜葡萄酒", "it": "Da dessert", "ru": "Десертное", "ro": "De desert"},
  "alcohol-free": {"en": "Alcohol-free", "pt-PT": "Sem álcool", "es": "Sin alcohol", "fr": "Sans alcool", "de": "Alkoholfrei", "zh-CN": "无酒精葡萄酒", "it": "Analcolico", "ru": "Безалкогольное", "ro": "Fără alcool"}
});

export function categoryTemplate(key) {
  return typeof key === 'string' && Object.hasOwn(categoryTemplates, key) ? categoryTemplates[key] : null;
}

export function categoryLabel(name, key, locale) {
  const template = categoryTemplate(key);
  if (!template) return name;
  return Object.hasOwn(template, locale) ? template[locale] : template.en;
}
