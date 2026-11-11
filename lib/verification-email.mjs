const copy = {
  en: ['Your Kioski sign-in code', 'Your Kioski sign-in code is', 'It expires in 10 minutes.'],
  'pt-PT': ['O seu código de acesso ao Kioski', 'O seu código de acesso ao Kioski é', 'Expira em 10 minutos.'],
  es: ['Tu código de acceso a Kioski', 'Tu código de acceso a Kioski es', 'Caduca en 10 minutos.'],
  fr: ['Votre code de connexion Kioski', 'Votre code de connexion Kioski est', 'Il expire dans 10 minutes.'],
  de: ['Ihr Kioski-Anmeldecode', 'Ihr Kioski-Anmeldecode lautet', 'Er ist 10 Minuten lang gültig.'],
  'zh-CN': ['Kioski 登录验证码', '你的 Kioski 登录验证码是', '验证码将在 10 分钟后失效。']
};

const contactCopy = {
  en: ['Verify an email address on Kioski', 'Your Kioski email verification code is'],
  'pt-PT': ['Verifique um endereço de e-mail no Kioski', 'O seu código de verificação de e-mail no Kioski é'],
  es: ['Verifica una dirección de correo en Kioski', 'Tu código de verificación de correo en Kioski es'],
  fr: ['Vérifiez une adresse e-mail sur Kioski', 'Votre code de vérification e-mail Kioski est'],
  de: ['E-Mail-Adresse auf Kioski bestätigen', 'Ihr Kioski-Bestätigungscode für die E-Mail-Adresse lautet'],
  'zh-CN': ['验证 Kioski 邮箱地址', '你的 Kioski 邮箱验证码是']
};

export function verificationEmail(locale, code, purpose = 'sign-in') {
  const language = typeof locale === 'string' && Object.hasOwn(copy, locale) ? locale : 'en';
  const [signInSubject, signInIntro, expiry] = copy[language];
  const [subject, intro] = purpose === 'sign-in' ? [signInSubject, signInIntro] : contactCopy[language];
  const separator = locale === 'zh-CN' ? '。' : '. ';
  return {subject, text: intro + ' ' + code + separator + expiry};
}
