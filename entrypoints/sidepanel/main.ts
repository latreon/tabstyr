import '@/assets/theme.css';
import { createApp } from 'vue';
import { i18n, bootstrapLocale } from '@/lib/i18n';
import { applyCachedTheme } from '@/lib/theme-cache';
// The side panel shows the popup, without the popup's fixed width.
import App from '../popup/App.vue';

applyCachedTheme();
bootstrapLocale().finally(() => createApp(App).use(i18n).mount('#app'));
