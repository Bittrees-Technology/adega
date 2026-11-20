import assert from 'node:assert/strict';
import test from 'node:test';
import {verificationEmail} from '../lib/verification-email.mjs';
import {categoryLabel, categoryTemplates} from '../shared/category-templates.mjs';
import {tagLocales} from '../shared/listing-tags.mjs';
import {listingTranslations} from '../src/listing-translations.mjs';
import {portuguese} from '../src/portuguese.mjs';
import {languages, translate} from '../src/translations.mjs';

const placeholders = value => (value.match(/\{[a-z_]+\}/g) || []).sort();

test('each marketplace language covers the interface, category suggestions and verification email', () => {
  const currencyNames = new Set(['Bitcoin (BTC)', 'Satoshis (sats)', 'Ether (ETH)']);
  const sharedSpellings = {
    fr: new Set(['Description', 'Active', 'Appellation', 'International', 'Actions', 'Photos']),
    de: new Set(['Moderation', 'International', 'Website (optional)', 'Moderator']),
    it: new Set(['Account', 'Privacy']),
    ro: new Set(['Moderator'])
  };
  const keys = new Set([...Object.keys(portuguese), ...Object.keys(listingTranslations)]);
  const subjects = {
    en: 'Your Adega sign-in code',
    'pt-PT': 'O seu código de acesso ao Adega',
    es: 'Tu código de acceso a Adega',
    fr: 'Votre code de connexion Adega',
    de: 'Ihr Adega-Anmeldecode',
    'zh-CN': 'Adega 登录验证码',
    it: 'Il tuo codice di accesso ad Adega',
    ru: 'Ваш код для входа в Adega',
    ro: 'Codul dvs. de autentificare în Adega'
  };
  const supported = Object.keys(languages);
  assert.deepEqual(tagLocales, supported);
  const englishContact = verificationEmail('en', '12345678', 'contact');
  for (const locale of supported) {
    for (const key of keys) {
      const text = translate(locale, key);
      assert.ok(typeof text === 'string' && text.length > 0, locale + ': ' + key);
      if (locale !== 'en' && !sharedSpellings[locale]?.has(key) && !(locale !== 'zh-CN' && currencyNames.has(key))) {
        assert.notEqual(text, key, locale + ': ' + key);
      }
      assert.deepEqual(placeholders(text), placeholders(key), locale + ': ' + key);
    }
    for (const [key, labels] of Object.entries(categoryTemplates)) {
      assert.ok(labels[locale], locale + ': ' + key);
      assert.equal(categoryLabel(labels.en, key, locale), labels[locale]);
    }
    assert.equal(categoryLabel('Seller’s category', null, locale), 'Seller’s category');
    const email = verificationEmail(locale, '12345678');
    assert.equal(email.subject, subjects[locale]);
    assert.match(email.text, /12345678/);
    const contact = verificationEmail(locale, '12345678', 'contact');
    assert.match(contact.text, /12345678/);
    if (locale !== 'en') assert.notEqual(contact.subject, englishContact.subject);
  }
  assert.deepEqual(verificationEmail('unknown', '12345678'), verificationEmail('en', '12345678'));
});
