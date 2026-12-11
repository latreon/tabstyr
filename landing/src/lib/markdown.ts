// Minimal markdown → HTML for our own content (GitHub release bodies, blog
// posts) — trusted, authored by us, not user input, so v-html on the output
// is fine. Covers only the subset we actually use: ##/### headings, -/  -
// bullets (one level of nesting), **bold**, *italic*/_italic_, `code`,
// [text](url) links, blank-line paragraphs.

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
  const withPlaceholders = escaped.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, href: string) => {
    anchors.push(renderLink(renderEmphasis(label), href));
    return `\uE000${anchors.length - 1}\uE000`;
  });
  return renderEmphasis(withPlaceholders).replace(/\uE000(\d+)\uE000/g, (_match, index: string) => anchors[Number(index)]!);
}

export function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let listDepth = 0; // 0 = no list open, 1 = top-level <ul>, 2 = nested <ul> also open

  function closeLists(to: number) {
    while (listDepth > to) {
      out.push('</ul>');
      listDepth--;
    }
  }

  for (const line of lines) {
    const h3 = /^##\s+(.*)/.exec(line);
    const h4 = /^###\s+(.*)/.exec(line);
    const nested = /^ {2,}-\s+(.*)/.exec(line);
    const top = /^-\s+(.*)/.exec(line);

    if (h3) {
      closeLists(0);
      out.push(`<h3>${renderInline(h3[1])}</h3>`);
    } else if (h4) {
      closeLists(0);
      out.push(`<h4>${renderInline(h4[1])}</h4>`);
    } else if (nested) {
      if (listDepth < 2) { out.push('<ul>'); listDepth = 2; }
      out.push(`<li>${renderInline(nested[1])}</li>`);
    } else if (top) {
      closeLists(1);
      if (listDepth < 1) { out.push('<ul>'); listDepth = 1; }
      out.push(`<li>${renderInline(top[1])}</li>`);
    } else if (line.trim() === '') {
      closeLists(0);
    } else {
      closeLists(0);
      out.push(`<p>${renderInline(line)}</p>`);
    }
  }
  closeLists(0);
  return out.join('\n');
}
