const copy = {
  en: ['Your Kioski sign-in code', 'Your Kioski sign-in code is', 'It expires in 10 minutes.'],
  'pt-PT': ['O seu código de acesso ao Kioski', 'O seu código de acesso ao Kioski é', 'Expira em 10 minutos.'],
  es: ['Tu código de acceso a Kioski', 'Tu código de acceso a Kioski es', 'Caduca en 10 minutos.'],
  fr: ['Votre code de connexion Kioski', 'Votre code de connexion Kioski est', 'Il expire dans 10 minutes.'],
  de: ['Ihr Kioski-Anmeldecode', 'Ihr Kioski-Anmeldecode lautet', 'Er ist 10 Minuten lang gültig.']
};

export function verificationEmail(locale, code) {
  const [subject, intro, expiry] = typeof locale === 'string' && Object.hasOwn(copy, locale)
    ? copy[locale] : copy.en;
  return {subject, text: intro + ' ' + code + '. ' + expiry};
}
