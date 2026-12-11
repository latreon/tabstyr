<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onBeforeUnmount, provide, ref, nextTick } from 'vue';
import { useReveal } from '@/composables/useReveal';
import {
  applyHead,
  DEFAULT_LOCALE,
  localizedPath,
  preferredLocale,
  setLocale,
  splitLocale,
  useI18n,
} from '@/i18n';
import SiteNav from '@/components/SiteNav.vue';
import HeroSection from '@/components/HeroSection.vue';
import FeatureGrid from '@/components/FeatureGrid.vue';
import HowItWorksSection from '@/components/HowItWorksSection.vue';
import WorkLogSection from '@/components/WorkLogSection.vue';
import ShowcaseSection from '@/components/ShowcaseSection.vue';
import PrivacySection from '@/components/PrivacySection.vue';
import FaqSection from '@/components/FaqSection.vue';
import FeedbackSection from '@/components/FeedbackSection.vue';
import CtaSection from '@/components/CtaSection.vue';
import SiteFooter from '@/components/SiteFooter.vue';
import WrappedSection from '@/components/WrappedSection.vue';

// Route-gated pages — code-split so the main landing bundle stays lean (the Wrapped
// page pulls in the canvas renderer + parser + @ext libs; the Ideas page pulls
// hCaptcha wiring). Each loads only when its route is visited.
const PrivacyPage = defineAsyncComponent(() => import('@/components/PrivacyPage.vue'));
const IdeaPage = defineAsyncComponent(() => import('@/components/IdeaPage.vue'));
const WrappedPage = defineAsyncComponent(() => import('@/components/WrappedPage.vue'));
const ReceiptPage = defineAsyncComponent(() => import('@/components/ReceiptPage.vue'));
const MergePage = defineAsyncComponent(() => import('@/components/MergePage.vue'));
const ChangelogPage = defineAsyncComponent(() => import('@/components/ChangelogPage.vue'));
const BlogIndexPage = defineAsyncComponent(() => import('@/components/BlogIndexPage.vue'));
const BlogPostPage = defineAsyncComponent(() => import('@/components/BlogPostPage.vue'));

// Clean-URL router (no '#') with a leading locale slug: '/', '/de', '/fr/privacy',
// '/pt-br/ideas'. English is the un-prefixed root. Works on static hosts via a
// 404.html mirroring index.html, so any deep link boots the SPA and this reads it.
// BASE is the deploy base path ('/' on the custom domain).
const { t } = useI18n();
const BASE = import.meta.env.BASE_URL;
const pathFromBase = (): string => {
  let p = window.location.pathname;
  if (p.startsWith(BASE)) p = p.slice(BASE.length);
  return p;
};

// `rest` is the route with any locale slug stripped: '', 'privacy', or 'ideas'.
const rest = ref(splitLocale(pathFromBase()).rest);
const isPrivacy = computed(() => rest.value === 'privacy');
const isIdeas = computed(() => rest.value === 'ideas');
const isWrapped = computed(() => rest.value === 'wrapped');
const isReceipt = computed(() => rest.value === 'receipt');
const isMerge = computed(() => rest.value === 'merge');
const isChangelog = computed(() => rest.value === 'changelog');
const isBlogIndex = computed(() => rest.value === 'blog');
// Clean marketing alias: '/vs-rescuetime' renders the full comparison article
// (same content as the /blog/ post). applyHead() canonicalizes it to the blog
// URL so the two paths don't split as duplicate content in search.
const VS_SLUG = 'tabstyr-vs-rescuetime-vs-toggl';
const isVs = computed(() => rest.value === 'vs-rescuetime');
const blogSlug = computed(() => (rest.value.startsWith('blog/') ? rest.value.slice('blog/'.length) : null));

// Expose the current locale-less route so the language switcher can build links
// that keep the visitor on the same page in another language.
provide('route', rest);

const { run: runReveal } = useReveal();

// After a link navigation: jump to the URL's #hash once the new page has rendered,
// or to the top when there is none.
const afterNav = () => {
  void nextTick(() => {
    const target = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
    runReveal();
  });
};

// Apply the locale dictated by the current URL (URL is the source of truth), then
// refresh <title>/description/hreflang for the new locale + route.
const syncFromUrl = async () => {
  const { code, rest: r } = splitLocale(pathFromBase());
  rest.value = r;
  await setLocale(code, false);
  applyHead(r);
};

const go = async (code: string, to: string) => {
  history.pushState(null, '', localizedPath(code, to));
  await syncFromUrl();
  // Persist an explicit language pick so a future visit to the bare root honors it.
  setLocale(code, true);
  afterNav();
};

// Intercept clicks on internal route links so navigation stays SPA (no reload).
// External links, new-tab/modified clicks, in-page '#anchors', and mailto pass through.
const onClick = (e: MouseEvent) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as HTMLElement)?.closest?.('a');
  if (!a) return;
  const href = a.getAttribute('href');
  if (!href || a.target === '_blank' || a.hasAttribute('download')) return;
  // In-page anchors: smooth-scroll without writing '#' into the URL.
  if (href.startsWith('#')) {
    e.preventDefault();
    const id = href.slice(1);
    const el = id && id !== 'top' ? document.getElementById(id) : null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      // Move focus too (e.g. the skip link → <main tabindex="-1">) so keyboard
      // users continue from the target; a no-op for non-focusable anchors.
      (el as HTMLElement).focus?.({ preventScroll: true });
    } else window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (/^(https?:)?\/\//.test(href) || href.startsWith('mailto:')) return;
  if (!href.startsWith(BASE)) return;
  e.preventDefault();
  const { code, rest: r } = splitLocale(href.slice(BASE.length));
  void go(code, r);
};
// Back/forward: the browser restores the scroll position itself, so only re-run the
// reveal animations.
const onPop = () => {
  void syncFromUrl().then(() => nextTick(() => runReveal()));
};

onMounted(() => {
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', onPop);

  // First paint: if the URL carries an explicit locale, honor it. A bare root visit
  // adopts the visitor's stored/browser preference (replaceState — no extra history
  // entry, and crawlers still see '/' as canonical English via the hreflang tags).
  const { code, rest: r } = splitLocale(pathFromBase());
  if (code !== DEFAULT_LOCALE) {
    void syncFromUrl();
  } else {
    const pref = preferredLocale();
    // Only the bare root adopts the stored language. An explicit English route such as
    // /privacy stays English instead of being rewritten under the visitor.
    if (pref !== DEFAULT_LOCALE && r === '') {
      history.replaceState(null, '', localizedPath(pref, r));
    }
    void syncFromUrl();
  }
});
onBeforeUnmount(() => {
  document.removeEventListener('click', onClick);
  window.removeEventListener('popstate', onPop);
});
</script>

<template>
  <div class="page">
    <div class="grain" aria-hidden="true" />

    <PrivacyPage v-if="isPrivacy" />
    <IdeaPage v-else-if="isIdeas" />
    <WrappedPage v-else-if="isWrapped" />
    <ReceiptPage v-else-if="isReceipt" />
    <MergePage v-else-if="isMerge" />
    <ChangelogPage v-else-if="isChangelog" />
    <BlogIndexPage v-else-if="isBlogIndex" />
    <BlogPostPage v-else-if="isVs" :slug="VS_SLUG" />
    <BlogPostPage v-else-if="blogSlug" :slug="blogSlug" />

    <template v-else>
      <a class="skip-link" href="#main">{{ t('a11y.skipToContent') }}</a>
      <SiteNav />
      <main id="main" tabindex="-1">
        <HeroSection />
        <FeatureGrid />
        <HowItWorksSection />
        <WorkLogSection />
        <ShowcaseSection />
        <WrappedSection />
        <PrivacySection />
        <FaqSection />
        <FeedbackSection />
        <CtaSection />
      </main>
      <SiteFooter />
    </template>
  </div>
</template>

<style scoped>
.page { position: relative; min-height: 100vh; }
.page::before {
  content: '';
  position: fixed;
  inset: 0;
  background: radial-gradient(ellipse 90% 50% at 50% -5%, rgba(99, 102, 241, 0.06), transparent 60%);
  pointer-events: none;
  z-index: 0;
}
.grain {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  opacity: 0.025;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
main { position: relative; z-index: 1; }
</style>
