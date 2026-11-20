// The first name is the display name. The remaining names are market synonyms.
export const grapeGroups = {
  'Red grape varieties': {
    agiorgitiko: ['Agiorgitiko'],
    aglianico: ['Aglianico'],
    'alicante-bouschet': ['Alicante Bouschet', 'Garnacha Tintorera'],
    baga: ['Baga'],
    barbera: ['Barbera'],
    blaufrankisch: ['Blaufränkisch', 'Kékfrankos', 'Lemberger'],
    'cabernet-franc': ['Cabernet Franc'],
    'cabernet-sauvignon': ['Cabernet Sauvignon'],
    carignan: ['Carignan', 'Cariñena', 'Mazuelo'],
    carmenere: ['Carménère'],
    cinsault: ['Cinsault', 'Cinsaut'],
    corvina: ['Corvina'],
    dolcetto: ['Dolcetto'],
    'feteasca-neagra': ['Fetească Neagră'],
    frappato: ['Frappato'],
    gamay: ['Gamay'],
    graciano: ['Graciano'],
    grenache: ['Grenache', 'Grenache Noir', 'Garnacha', 'Garnacha Tinta'],
    kadarka: ['Kadarka'],
    malbec: ['Malbec', 'Côt'],
    mencia: ['Mencía', 'Jaen'],
    meunier: ['Meunier', 'Pinot Meunier'],
    montepulciano: ['Montepulciano'],
    mourvedre: ['Mourvèdre', 'Monastrell', 'Mataro'],
    'muscat-bailey-a': ['Muscat Bailey A'],
    nebbiolo: ['Nebbiolo', 'Spanna', 'Chiavennasca'],
    negroamaro: ['Negroamaro'],
    'nero-d-avola': ['Nero d’Avola', 'Calabrese'],
    'petit-verdot': ['Petit Verdot'],
    'pinot-noir': ['Pinot Noir', 'Spätburgunder'],
    pinotage: ['Pinotage'],
    'rara-neagra': ['Rară Neagră', 'Băbească Neagră'],
    sangiovese: ['Sangiovese'],
    saperavi: ['Saperavi'],
    syrah: ['Syrah', 'Shiraz'],
    tannat: ['Tannat'],
    tempranillo: ['Tempranillo', 'Tinta Roriz', 'Aragonez'],
    'tinta-barroca': ['Tinta Barroca'],
    'tinto-cao': ['Tinto Cão'],
    'touriga-franca': ['Touriga Franca', 'Touriga Francesa'],
    'touriga-nacional': ['Touriga Nacional'],
    trincadeira: ['Trincadeira', 'Tinta Amarela'],
    xinomavro: ['Xinomavro'],
    zinfandel: ['Zinfandel', 'Primitivo', 'Tribidrag'],
    zweigelt: ['Zweigelt']
  },
  'White grape varieties': {
    airen: ['Airén'],
    albarino: ['Albariño', 'Alvarinho'],
    aligote: ['Aligoté'],
    arinto: ['Arinto'],
    assyrtiko: ['Assyrtiko'],
    bical: ['Bical'],
    chardonnay: ['Chardonnay'],
    'chenin-blanc': ['Chenin Blanc', 'Steen'],
    clairette: ['Clairette'],
    cortese: ['Cortese'],
    encruzado: ['Encruzado'],
    'feteasca-alba': ['Fetească Albă'],
    'feteasca-regala': ['Fetească Regală'],
    fiano: ['Fiano'],
    friulano: ['Friulano', 'Sauvignonasse'],
    furmint: ['Furmint'],
    garganega: ['Garganega'],
    gewurztraminer: ['Gewürztraminer'],
    godello: ['Godello', 'Gouveio'],
    'grenache-blanc': ['Grenache Blanc', 'Garnacha Blanca'],
    'gruner-veltliner': ['Grüner Veltliner'],
    harslevelu: ['Hárslevelű'],
    koshu: ['Koshu'],
    loureiro: ['Loureiro'],
    macabeo: ['Macabeo', 'Viura'],
    'malvasia-fina': ['Malvasia Fina'],
    marsanne: ['Marsanne'],
    'melon-de-bourgogne': ['Melon de Bourgogne'],
    moschofilero: ['Moschofilero'],
    'muscat-blanc': ['Muscat Blanc à Petits Grains', 'Moscato Bianco'],
    'muscat-of-alexandria': ['Muscat of Alexandria', 'Zibibbo'],
    palomino: ['Palomino'],
    parellada: ['Parellada'],
    'pedro-ximenez': ['Pedro Ximénez'],
    'pinot-blanc': ['Pinot Blanc', 'Weissburgunder', 'Pinot Bianco'],
    'pinot-gris': ['Pinot Gris', 'Pinot Grigio', 'Grauburgunder'],
    rabigato: ['Rabigato'],
    riesling: ['Riesling'],
    rkatsiteli: ['Rkatsiteli'],
    roussanne: ['Roussanne'],
    'sauvignon-blanc': ['Sauvignon Blanc'],
    semillon: ['Sémillon'],
    silvaner: ['Silvaner', 'Sylvaner'],
    torrontes: ['Torrontés Riojano'],
    'trebbiano-toscano': ['Trebbiano Toscano', 'Ugni Blanc'],
    verdejo: ['Verdejo'],
    verdicchio: ['Verdicchio'],
    vermentino: ['Vermentino', 'Rolle'],
    viognier: ['Viognier'],
    viosinho: ['Viosinho'],
    welschriesling: ['Welschriesling', 'Graševina', 'Olaszrizling'],
    'xarel-lo': ['Xarel·lo', 'Xarel-lo']
  }
};

export const grapeVarieties = Object.assign(Object.create(null), ...Object.values(grapeGroups));
export const maxWineVarieties = 24;

export const wineBlends = Object.assign(Object.create(null), {
  'bordeaux-red': 'Bordeaux-style red blend',
  'bordeaux-white': 'Bordeaux-style white blend',
  'douro-red': 'Douro-style red blend',
  gsm: 'Grenache–Syrah–Mourvèdre (GSM)',
  'rhone-white': 'Rhône-style white blend',
  sangiovese: 'Sangiovese-led blend',
  tempranillo: 'Tempranillo-led blend',
  'classic-sparkling': 'Classic sparkling blend',
  other: 'Other blend'
});

// Match common differences in case, accents and punctuation without merging distinct grapes.
export function grapeSearchName(text) {
  return text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[-’'·\s]+/g,' ').trim();
}

const searchNames = Object.fromEntries(Object.entries(grapeVarieties).map(([id,names])=>[id,names.map(grapeSearchName)]));

export function matchingGrapeIds(text) {
  const query = grapeSearchName(text);
  return query ? Object.keys(searchNames).filter(id=>searchNames[id].some(name=>name.includes(query))) : [];
}

export function grapeChoice(text) {
  const query = grapeSearchName(text);
  return Object.keys(searchNames).find(id=>id===text.toLowerCase() || searchNames[id].includes(query));
}

export function wineGrapeNames(wine) {
  const grapes = wine?.varieties?.map(id=>grapeVarieties[id]?.[0]).filter(Boolean) || [];
  return [...grapes,wine?.grapes].filter(Boolean).join(', ');
}
