const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/browser',
  timeout: 35000,
  workers: 2,
  use: { locale: 'ru-RU', viewport: { width: 1440, height: 950 } },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({
    name: browserName, use: { browserName }
  }))
});
