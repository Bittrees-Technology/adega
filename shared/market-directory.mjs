export const marketGroups = Object.freeze({
  home: {label:'Home & living',categories:['home-garden','furniture','appliances','kitchen-dining','lighting','plants-seeds']},
  electronics: {label:'Electronics & media',categories:['electronics','computers','phones-tablets','cameras-audio','books-media','video-games-consoles']},
  personal: {label:'Fashion & family',categories:['fashion-accessories','jewelry-watches','beauty-care','baby-kids','toys-games','pet-supplies','luggage-travel']},
  mobility: {label:'Sports & mobility',categories:['auto-parts','bikes-mobility','sports-outdoors']},
  creative: {label:'Art & collectibles',categories:['art-collectibles','handmade-goods','vintage-antiques','craft-supplies','sewing-textiles','music-instruments','vinyl-records']},
  business: {label:'Business & materials',categories:['office-business','tools-diy','building-materials']},
  pantry: {label:"Pantry & beverages",categories:["shelf-stable-groceries", "coffee-tea", "snacks-sweets", "sauces-seasonings", "non-alcoholic-drinks"]},
  farm: {label:"Farm & ranch",categories:["farm-equipment", "irrigation-supplies", "fencing-enclosures", "livestock-poultry-supplies", "harvest-storage"]},
  events: {label:"Events & celebrations",categories:["party-kits", "wedding-decor", "event-furniture-displays", "gift-wrap-favors", "event-signs-banners"]}
});

// ISO 3166-1 country codes are stored independently of the selected interface language.
export const countryCodes = Object.freeze(('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' '));

export function locationLabel(country,city,locale='en') {
  const name=country ? new Intl.DisplayNames(locale,{type:'region'}).of(country) : '';
  return [city,name].filter(Boolean).join(', ');
}
