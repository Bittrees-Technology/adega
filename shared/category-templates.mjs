export const categoryTemplates = Object.freeze({
  electronics: {
    en: 'Electronics', 'pt-PT': 'Eletrónica', es: 'Electrónica', fr: 'Électronique', de: 'Elektronik',
    'zh-CN': '电子产品'
  },
  computers: {
    en: 'Computers', 'pt-PT': 'Informática', es: 'Informática', fr: 'Informatique', de: 'Computer',
    'zh-CN': '电脑和配件'
  },
  'home-garden': {
    en: 'Home & Garden', 'pt-PT': 'Casa e Jardim', es: 'Hogar y jardín', fr: 'Maison et jardin', de: 'Haus und Garten',
    'zh-CN': '家居与园艺'
  },
  'tools-diy': {
    en: 'Tools & DIY', 'pt-PT': 'Ferramentas e Bricolage', es: 'Herramientas y bricolaje', fr: 'Outillage et bricolage', de: 'Werkzeug und Heimwerken',
    'zh-CN': '工具和手工制作'
  },
  'fashion-accessories': {
    en: 'Fashion & Accessories', 'pt-PT': 'Moda e Acessórios', es: 'Moda y accesorios', fr: 'Mode et accessoires', de: 'Mode und Accessoires',
    'zh-CN': '服饰和配饰'
  },
  'sports-outdoors': {
    en: 'Sports & Outdoors', 'pt-PT': 'Desporto e Ar Livre', es: 'Deportes y aire libre', fr: 'Sport et plein air', de: 'Sport und Outdoor',
    'zh-CN': '运动与户外'
  },
  'toys-games': {
    en: 'Toys & Games', 'pt-PT': 'Brinquedos e Jogos', es: 'Juguetes y juegos', fr: 'Jeux et jouets', de: 'Spielzeug und Spiele',
    'zh-CN': '玩具与游戏'
  },
  'books-media': {
    en: 'Books & Media', 'pt-PT': 'Livros e Multimédia', es: 'Libros y multimedia', fr: 'Livres et médias', de: 'Bücher und Medien',
    'zh-CN': '书籍与影音'
  },
  'music-instruments': {
    en: 'Music & Instruments', 'pt-PT': 'Música e Instrumentos', es: 'Música e instrumentos', fr: 'Musique et instruments', de: 'Musik und Instrumente',
    'zh-CN': '音乐与乐器'
  },
  'art-collectibles': {
    en: 'Art & Collectibles', 'pt-PT': 'Arte e Colecionismo', es: 'Arte y coleccionismo', fr: 'Art et objets de collection', de: 'Kunst und Sammlerstücke',
    'zh-CN': '艺术与收藏'
  },
  'auto-parts': {
    en: 'Auto Parts & Accessories', 'pt-PT': 'Peças e Acessórios Auto', es: 'Recambios y accesorios de coche', fr: 'Pièces et accessoires auto', de: 'Autoteile und Zubehör',
    'zh-CN': '汽车零件和用品'
  },
  'office-business': {
    en: 'Office & Business', 'pt-PT': 'Escritório e Negócios', es: 'Oficina y empresa', fr: 'Bureau et entreprise', de: 'Büro und Gewerbe',
    'zh-CN': '办公与商务'
  }
});

export function categoryTemplate(key) {
  return typeof key === 'string' && Object.hasOwn(categoryTemplates, key) ? categoryTemplates[key] : null;
}

export function categoryLabel(name, key, locale) {
  const template = categoryTemplate(key);
  if (!template) return name;
  return Object.hasOwn(template, locale) ? template[locale] : template.en;
}
