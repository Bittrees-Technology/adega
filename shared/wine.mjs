import {wineBlends,wineGrapeNames} from './wine-varieties.mjs';

export const bottleConditions = {
  sealed: 'Sealed bottle',
  'label-wear': 'Sealed bottle, label wear',
  'original-case': 'Original sealed case'
};

export const sweetnessLevels = {
  dry: 'Dry',
  'off-dry': 'Off-dry',
  'medium-sweet': 'Medium-sweet',
  sweet: 'Sweet'
};

export const wineFields = {
  producer: {label:'Producer', max:120},
  vintage: {label:'Vintage', max:4},
  grapes: {label:'Grape varieties', max:160},
  blend: {label:'Blend', max:32},
  appellation: {label:'Appellation', max:120},
  origin_country: {label:'Wine origin country', max:2},
  origin: {label:'Wine region', max:120},
  sweetness: {label:'Sweetness', max:12},
  volume: {label:'Bottle size (mL)', max:5},
  abv: {label:'Alcohol by volume (%)', max:5},
  quantity: {label:'Bottles included', max:4}
};

export function wineSummary(wine, t) {
  return [
    wine?.producer,
    wine?.vintage === 'nv' ? t('Non-vintage') : wine?.vintage,
    wineGrapeNames(wine),
    Object.hasOwn(wineBlends,wine?.blend) ? t(wineBlends[wine.blend]) : null
  ].filter(Boolean).join(' · ');
}
