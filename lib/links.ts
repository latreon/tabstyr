// External links the extension can open in a new tab on explicit user action.
// The extension itself never fetches these — opening one is user-initiated
// navigation, so the "browsing data stays on your device" promise holds. Single source.

export const SITE_URL = 'https://tabstyr.com';

export const WRAPPED_URL = `${SITE_URL}/wrapped`;

// chrome.runtime.setUninstallURL opens this in the browser (not the extension)
// right before uninstall completes — it's the only way to learn why someone
// left. Routes to the same in-app "share an idea" form the rest of the site
// uses, tagged so responses are distinguishable from general feedback.
export const UNINSTALL_FEEDBACK_URL = `${SITE_URL}/ideas?src=uninstall`;

// Chrome Web Store listing — the /reviews suffix opens straight to the
// "Write a review" tab instead of the general listing page.
export const CHROME_STORE_REVIEW_URL =
  'https://chromewebstore.google.com/detail/tabstyr/mgckngagefippkemgmmccfaaljmgllpa/reviews';

export const FIREFOX_REVIEW_URL = 'https://addons.mozilla.org/firefox/addon/tabstyr/reviews/';

// Safari has no store page to link to.
export const REVIEW_URL = import.meta.env.FIREFOX ? FIREFOX_REVIEW_URL : CHROME_STORE_REVIEW_URL;
export const HAS_REVIEW_PAGE = !import.meta.env.SAFARI;
