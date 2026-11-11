const copy = {
  en: ['Your Kioski sign-in code', 'Your Kioski sign-in code is', 'It expires in 10 minutes.'],
  'pt-PT': ['O seu código de acesso ao Kioski', 'O seu código de acesso ao Kioski é', 'Expira em 10 minutos.'],
  es: ['Tu código de acceso a Kioski', 'Tu código de acceso a Kioski es', 'Caduca en 10 minutos.'],
  fr: ['Votre code de connexion Kioski', 'Votre code de connexion Kioski est', 'Il expire dans 10 minutes.'],
  de: ['Ihr Kioski-Anmeldecode', 'Ihr Kioski-Anmeldecode lautet', 'Er ist 10 Minuten lang gültig.'],
  'zh-CN': ['Kioski 登录验证码', '你的 Kioski 登录验证码是', '验证码将在 10 分钟后失效。']
};

export function verificationEmail(locale, code) {
  const [subject, intro, expiry] = typeof locale === 'string' && Object.hasOwn(copy, locale)
    ? copy[locale] : copy.en;
  const separator = locale === 'zh-CN' ? '。' : '. ';
  return {subject, text: intro + ' ' + code + separator + expiry};
}
