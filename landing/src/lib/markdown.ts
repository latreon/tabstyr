// Minimal markdown → HTML for our own content (GitHub release bodies, blog
// posts), trusted, authored by us, not user input, so v-html on the output
// is fine. Covers the subset we use: # to ###### headings, -/*/+ and 1. lists
// (one level of nesting, wrapped item lines join their item), **bold**,
// *italic*/_italic_, `code`, [text](url) and bare https links, > quotes,
// ``` code fences, --- rules, blank-line paragraphs.

// Only web, mail and site-relative targets become links. Whitespace and control
// characters are stripped before the check because browsers ignore them inside a
// URL, so "java\tscript:" would otherwise pass as a relative path.
function isSafeHref(href: string): boolean {
  const compact = href.replace(/[\p{Cc}\s]/gu, '');
  if (/^[a-z][a-z0-9+.-]*:/i.test(compact)) return /^(?:https?|mailto):/i.test(compact);
  return !compact.startsWith('//');
}

function renderLink(label: string, href: string): string {
  if (!isSafeHref(href)) return label;
  const safeHref = href.replace(/"/g, '&quot;');
  return /^https?:\/\//i.test(href)
    ? `<a href="${safeHref}" target="_blank" rel="noopener">${label}</a>`
    : `<a href="${safeHref}">${label}</a>`;
}

function renderEmphasis(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>') // bold first, so a lone * pair below can't split it
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/_([^_]+)_/g, '<em>$1</em>');
}

function renderInline(text: string): string {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Links are lifted out first so the * and _ inside a URL are never read as emphasis.
  const anchors: string[] = [];
  const keepAnchor = (html: string) => {
    anchors.push(html);
    return `\uE000${anchors.length - 1}\uE000`;
  };
  const withPlaceholders = escaped
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, href: string) => keepAnchor(renderLink(renderEmphasis(label), href)))
    .replace(/https?:\/\/[^\s\uE000]+/g, (url: string) => {
      const trailing = /[.,;:!?)]+$/.exec(url)?.[0] ?? '';
      const href = url.slice(0, url.length - trailing.length);
      return keepAnchor(renderLink(href, href)) + trailing;
    });
  return renderEmphasis(withPlaceholders).replace(/\uE000(\d+)\uE000/g, (_match, index: string) => anchors[Number(index)]!);
}

export function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').replace(/\t/g, '  ').split('\n');
  const out: string[] = [];
  let listDepth = 0; // 0 = no list open, 1 = top-level list open, 2 = nested <ul> also open
  let topListTag = 'ul';
  let lastItemIndex = -1; // index in out of the latest <li>, for wrapped lines; -1 after anything else
  let isInCodeFence = false;

  function closeLists(to: number) {
    while (listDepth > to) {
      out.push(listDepth === 1 ? `</${topListTag}>` : '</ul>');
      listDepth--;
    }
  }

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      if (isInCodeFence) {
        out.push('</code></pre>');
      } else {
        closeLists(0);
        out.push('<pre><code>');
      }
      isInCodeFence = !isInCodeFence;
      lastItemIndex = -1;
      continue;
    }
    if (isInCodeFence) {
      out.push(line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)/.exec(line);
    const rule = /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line);
    const quote = /^>\s?(.*)/.exec(line);
    const item = /^(\s*)(?:[-*+]|(\d+)[.)])\s+(.*)/.exec(line);
    const isWrapped = lastItemIndex >= 0 && /^\s{2,}\S/.test(line);

    if (rule) {
      closeLists(0);
      out.push('<hr>');
      lastItemIndex = -1;
    } else if (heading) {
      closeLists(0);
      const level = Math.min(heading[1].length + 1, 6);
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      lastItemIndex = -1;
    } else if (quote) {
      closeLists(0);
      out.push(`<blockquote><p>${renderInline(quote[1])}</p></blockquote>`);
      lastItemIndex = -1;
    } else if (item && item[1].length >= 2) {
      if (listDepth < 2) { out.push('<ul>'); listDepth = 2; }
      out.push(`<li>${renderInline(item[3])}</li>`);
      lastItemIndex = out.length - 1;
    } else if (item) {
      closeLists(1);
      if (listDepth < 1) {
        topListTag = item[2] ? 'ol' : 'ul';
        out.push(item[2] ? `<ol start="${item[2]}">` : '<ul>'); // blank lines between numbered items split the list, start keeps the count
        listDepth = 1;
      }
      out.push(`<li>${renderInline(item[3])}</li>`);
      lastItemIndex = out.length - 1;
    } else if (isWrapped) {
      out[lastItemIndex] = out[lastItemIndex].replace(/<\/li>$/, ` ${renderInline(line.trim())}</li>`);
    } else if (line.trim() === '') {
      closeLists(0);
      lastItemIndex = -1;
    } else {
      closeLists(0);
      out.push(`<p>${renderInline(line)}</p>`);
      lastItemIndex = -1;
    }
  }
  if (isInCodeFence) out.push('</code></pre>');
  closeLists(0);
  return out.join('\n');
}
