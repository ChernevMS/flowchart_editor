function initialLanguage() {
  if (native) return native.language;
  try {
    return localStorage.getItem('flowchart.language') || 'system';
  } catch {
    return 'system';
  }
}
let languageChoice = initialLanguage();
function language() {
  return languageChoice === 'system'
    ? (native?.systemLanguage || navigator.language).toLowerCase().split('-')[0] === 'ru'
      ? 'ru'
      : 'en'
    : languageChoice === 'ru'
      ? 'ru'
      : 'en';
}
function t(key, params = {}) {
  let value = translations[language()][key] ?? translations.en[key];
  if (typeof value === 'object')
    value = value[new Intl.PluralRules(language()).select(params.n)] ?? value.other;
  return value.replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
}
function translateControls() {
  document.documentElement.lang = language();
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const attr of ['aria-label', 'title']) {
    const key = 'data-i18n-' + attr;
    for (const el of document.querySelectorAll('[' + key + ']'))
      el.setAttribute(attr, t(el.getAttribute(key)));
  }
  $('language').value = languageChoice;
}
function setLanguage(value) {
  if (!['ru', 'en', 'system'].includes(value)) return;
  const old = language();
  languageChoice = value;
  if (native) platform.reportAction('language', value);
  else {
    try {
      localStorage.setItem('flowchart.language', value);
    } catch (error) {
      showMacNotice(error.message);
    }
  }
  // Retain diagnostics while changing their language, including an OS error suffix.
  for (const key of Object.keys(translations[old])) {
    const before = translations[old][key],
      after = translations[language()][key];
    if (typeof before !== 'string') continue;
    if (notice === before) notice = after;
    if (storageNotice.startsWith(before))
      storageNotice = after + storageNotice.slice(before.length);
  }
  translateControls();
  pageLayoutKey = '';
  redraw();
  if (tauri) platform.reportAction('language', language());
}
