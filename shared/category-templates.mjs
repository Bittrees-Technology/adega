export const categoryTemplates = Object.freeze({
  electronics: {en: 'Electronics', 'pt-PT': 'Eletrónica'},
  computers: {en: 'Computers', 'pt-PT': 'Informática'},
  'home-garden': {en: 'Home & Garden', 'pt-PT': 'Casa e Jardim'},
  'tools-diy': {en: 'Tools & DIY', 'pt-PT': 'Ferramentas e Bricolage'},
  'fashion-accessories': {en: 'Fashion & Accessories', 'pt-PT': 'Moda e Acessórios'},
  'sports-outdoors': {en: 'Sports & Outdoors', 'pt-PT': 'Desporto e Ar Livre'},
  'toys-games': {en: 'Toys & Games', 'pt-PT': 'Brinquedos e Jogos'},
  'books-media': {en: 'Books & Media', 'pt-PT': 'Livros e Multimédia'},
  'music-instruments': {en: 'Music & Instruments', 'pt-PT': 'Música e Instrumentos'},
  'art-collectibles': {en: 'Art & Collectibles', 'pt-PT': 'Arte e Colecionismo'},
  'auto-parts': {en: 'Auto Parts & Accessories', 'pt-PT': 'Peças e Acessórios Auto'},
  'office-business': {en: 'Office & Business', 'pt-PT': 'Escritório e Negócios'}
});

export function categoryTemplate(key) {
  return typeof key === 'string' && Object.hasOwn(categoryTemplates, key) ? categoryTemplates[key] : null;
}

export function categoryLabel(name, key, locale) {
  const template = categoryTemplate(key);
  return template ? template[locale] || template.en : name;
}
