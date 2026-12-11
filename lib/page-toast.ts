export interface PageToastArgs {
  message: string;
  openLabel: string;
  closeLabel: string;
}

export const PAGE_TOAST_SECONDS = 15;

/**
 * Runs inside the web page, injected by the background worker. It is serialized, so
 * it must use nothing from this module's scope. Styles are set through the DOM API
 * because a page CSP can block injected <style> tags.
 */
export function renderPageToast(args: PageToastArgs, seconds: number): void {
  const hostId = 'tabstyr-page-toast';
  document.getElementById(hostId)?.remove();

  const host = document.createElement('div');
  host.id = hostId;
  host.style.cssText = 'all:initial;position:fixed;top:16px;right:16px;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });

  const card = document.createElement('div');
  card.setAttribute('role', 'alert');
  card.style.cssText =
    'display:flex;align-items:flex-start;gap:12px;box-sizing:border-box;width:340px;max-width:calc(100vw - 32px);padding:14px 14px 14px 16px;' +
    'background:#23232d;color:#f4f4f8;border:1px solid rgba(255,255,255,0.12);border-left:4px solid #f59e0b;border-radius:12px;' +
    'box-shadow:0 12px 36px rgba(0,0,0,0.45);font:500 14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;' +
    'opacity:0;transform:translateY(-8px);transition:opacity 180ms ease,transform 180ms ease;';

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(svgNamespace, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('width', '20');
  icon.setAttribute('height', '20');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', '#f59e0b');
  icon.setAttribute('stroke-width', '2');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.style.cssText = 'flex:none;margin-top:1px;';
  const triangle = document.createElementNS(svgNamespace, 'path');
  triangle.setAttribute('d', 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01');
  icon.appendChild(triangle);

  const body = document.createElement('div');
  body.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:10px;';
  const brand = document.createElement('div');
  brand.textContent = 'TabStyr';
  brand.style.cssText = 'font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#a1a1b5;';
  const message = document.createElement('div');
  message.textContent = args.message;
  message.style.cssText = 'font-size:14px;font-weight:600;color:#f4f4f8;';
  const open = document.createElement('button');
  open.type = 'button';
  open.textContent = args.openLabel;
  open.style.cssText =
    'align-self:flex-start;padding:7px 12px;border:0;border-radius:8px;background:linear-gradient(135deg,#6d28d9,#1d4ed8);' +
    'color:#fff;font:700 13px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;';
  body.append(brand, message, open);

  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', args.closeLabel);
  close.textContent = '✕';
  close.style.cssText = 'flex:none;width:24px;height:24px;border:0;border-radius:6px;background:transparent;color:#a1a1b5;font-size:13px;cursor:pointer;';

  card.append(icon, body, close);
  root.appendChild(card);
  document.documentElement.appendChild(host);

  const dismiss = () => host.remove();
  close.addEventListener('click', dismiss);
  open.addEventListener('click', () => {
    (globalThis as unknown as { chrome: { runtime: { sendMessage: (message: unknown) => void } } }).chrome.runtime.sendMessage({ type: 'open-dashboard' });
    dismiss();
  });
  setTimeout(dismiss, seconds * 1000);

  // Two frames so the starting styles paint before the transition runs.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      card.style.opacity = '1';
      card.style.transform = 'translateY(0)';
    }),
  );
}
