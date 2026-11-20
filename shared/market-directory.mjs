import {categoryTemplates} from './category-templates.mjs';

const categories = Object.freeze(Object.keys(categoryTemplates));

export const marketGroups = Object.freeze({
  'douro': {label:'Douro', categories},
  'vinho-verde': {label:'Vinho Verde', categories},
  'dao': {label:'Dão', categories},
  'bairrada': {label:'Bairrada', categories},
  'alentejo': {label:'Alentejo', categories},
  'lisboa': {label:'Lisboa', categories},
  'tejo': {label:'Tejo', categories},
  'setubal': {label:'Península de Setúbal', categories},
  'algarve': {label:'Algarve', categories},
  'beira-interior': {label:'Beira Interior', categories},
  'tras-os-montes': {label:'Trás-os-Montes', categories},
  'tavora-varosa': {label:'Távora-Varosa', categories},
  'madeira': {label:'Madeira', categories},
  'acores': {label:'Açores', categories},
  'international': {label:'International', categories},
});

// ISO 3166-1 country codes are stored independently of the selected interface language.
export const countryCodes = Object.freeze(('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' '));

export function locationLabel(country,city,locale='en') {
  const name=country ? new Intl.DisplayNames(locale,{type:'region'}).of(country) : '';
  return [city,name].filter(Boolean).join(', ');
}
