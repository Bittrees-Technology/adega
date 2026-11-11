import assert from 'node:assert/strict';
import test from 'node:test';
import {verificationEmail} from '../lib/verification-email.mjs';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {portuguese} from '../src/portuguese.mjs';
import {languages, translate} from '../src/translations.mjs';

test('each marketplace language covers the interface, category suggestions and verification email', () => {
  const sharedSpellings = {fr: new Set(['Description', 'Active']), de: new Set(['Moderation'])};
  const subjects = {
    en: 'Your Kioski sign-in code',
    'pt-PT': 'O seu código de acesso ao Kioski',
    es: 'Tu código de acceso a Kioski',
    fr: 'Votre code de connexion Kioski',
    de: 'Ihr Kioski-Anmeldecode',
    'zh-CN': 'Kioski 登录验证码'
  };
  for (const locale of Object.keys(languages)) {
    for (const key of Object.keys(portuguese)) {
      const text = translate(locale, key);
      assert.ok(typeof text === 'string' && text.length > 0, locale + ': ' + key);
      if (locale !== 'en' && !sharedSpellings[locale]?.has(key)) {
        assert.notEqual(text, key, locale + ': ' + key);
      }
    }
    for (const [key, labels] of Object.entries(categoryTemplates)) {
      assert.ok(labels[locale], locale + ': ' + key);
      assert.equal(categoryLabel(labels.en, key, locale), labels[locale]);
    }
    assert.equal(categoryLabel('Seller’s category', null, locale), 'Seller’s category');
    const email = verificationEmail(locale, '12345678');
    assert.equal(email.subject, subjects[locale]);
    assert.match(email.text, /12345678/);
  }
  assert.deepEqual(verificationEmail('unknown', '12345678'), verificationEmail('en', '12345678'));
});
