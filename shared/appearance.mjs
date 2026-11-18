export const appearanceModes = Object.freeze({system:'System', light:'Light', dark:'Dark'});
export const isAppearance = value => typeof value === 'string' && Object.hasOwn(appearanceModes, value);
