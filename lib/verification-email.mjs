const copy = {
  en: ['Your Adega sign-in code', 'Your Adega sign-in code is', 'It expires in 10 minutes.'],
  'pt-PT': ['O seu código de acesso ao Adega', 'O seu código de acesso ao Adega é', 'Expira em 10 minutos.'],
  es: ['Tu código de acceso a Adega', 'Tu código de acceso a Adega es', 'Caduca en 10 minutos.'],
  fr: ['Votre code de connexion Adega', 'Votre code de connexion Adega est', 'Il expire dans 10 minutes.'],
  de: ['Ihr Adega-Anmeldecode', 'Ihr Adega-Anmeldecode lautet', 'Er ist 10 Minuten lang gültig.'],
  'zh-CN': ['Adega 登录验证码', '你的 Adega 登录验证码是', '验证码将在 10 分钟后失效。'],
  it: ['Il tuo codice di accesso ad Adega', 'Il tuo codice di accesso ad Adega è', 'Scade tra 10 minuti.'],
  ru: ['Ваш код для входа в Adega', 'Ваш код для входа в Adega:', 'Код действует 10 минут.'],
  ro: ['Codul dvs. de autentificare în Adega', 'Codul dvs. de autentificare în Adega este', 'Expiră în 10 minute.']
};

const contactCopy = {
  en: ['Verify an email address on Adega', 'Your Adega email verification code is'],
  'pt-PT': ['Verifique um endereço de e-mail no Adega', 'O seu código de verificação de e-mail no Adega é'],
  es: ['Verifica una dirección de correo en Adega', 'Tu código de verificación de correo en Adega es'],
  fr: ['Vérifiez une adresse e-mail sur Adega', 'Votre code de vérification e-mail Adega est'],
  de: ['E-Mail-Adresse auf Adega bestätigen', 'Ihr Adega-Bestätigungscode für die E-Mail-Adresse lautet'],
  'zh-CN': ['验证 Adega 邮箱地址', '你的 Adega 邮箱验证码是'],
  it: ['Verifica un indirizzo e-mail su Adega', 'Il tuo codice di verifica dell’e-mail su Adega è'],
  ru: ['Подтвердите адрес электронной почты в Adega', 'Ваш код подтверждения электронной почты в Adega:'],
  ro: ['Verificați o adresă de e-mail în Adega', 'Codul dvs. de verificare a adresei de e-mail în Adega este']
};

export function verificationEmail(locale, code, purpose = 'sign-in') {
  const language = typeof locale === 'string' && Object.hasOwn(copy, locale) ? locale : 'en';
  const [signInSubject, signInIntro, expiry] = copy[language];
  const [subject, intro] = purpose === 'sign-in' ? [signInSubject, signInIntro] : contactCopy[language];
  const separator = locale === 'zh-CN' ? '。' : '. ';
  return {subject, text: intro + ' ' + code + separator + expiry};
}
