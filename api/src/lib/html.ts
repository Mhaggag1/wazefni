import { normalizeWhitespace } from './text';

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&hellip;': '…',
  '&mdash;': '—',
  '&ndash;': '–',
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&ldquo;': '“',
  '&rdquo;': '”',
};

export function decodeEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&[a-z]+;|&#39;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity);
}

/** HTML → نص نظيف. كافي لمصادر الـ API، مش parser كامل. */
export function stripHtml(input: string): string {
  const text = input
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ');

  return normalizeWhitespace(
    decodeEntities(text)
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n'),
  );
}

/**
 * تنقية HTML بـ allowlist صريحة (defense in depth قبل العرض).
 *
 * بنشيل العناصر الخطرة بمحتواها، وأي وسم مش في القايمة بيتشال ونسيب نصه،
 * وأي خاصية مش مسموحة بتتشال. اللينكات لازم http/https/mailto، وبتاخد
 * rel="noopener nofollow noopener" و target="_blank".
 *
 * ملاحظة: دي مش بديل عن تنقية المتصفح — الواجهة بتحقن الـ HTML عن طريق
 * [innerHTML] من غير bypassSecurityTrust، فأنجول بتنقّي تاني قبل العرض.
 */
const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li',
  'h2', 'h3', 'h4', 'blockquote', 'a', 'code', 'pre', 'span', 'div',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'caption',
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'title']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan']),
  ol: new Set(['start']),
};

const DROP_WITH_CONTENT =
  /<(script|style|iframe|object|embed|svg|math|form|noscript|template|video|audio|canvas)[\s\S]*?<\/\1>/gi;

const TAG_RE = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g;

function escapeText(text: string): string {
  return text
    // المسافات غير القابلة للكسر بتخلي المتصفح يقطع الكلمات في نص إنجليزي طويل
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeUrl(value: string): string | null {
  const url = value.trim();
  if (/^(https?:|mailto:)/i.test(url)) return url;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  return null;
}

function filterAttrs(tag: string, raw: string): string {
  const allowed = ALLOWED_ATTRS[tag];
  if (!allowed || !raw) return '';
  let out = '';
  for (const match of raw.matchAll(ATTR_RE)) {
    const name = match[1].toLowerCase();
    if (!allowed.has(name)) continue;
    const value = (match[2] ?? '').replace(/^["']|["']$/g, '');
    if (name === 'href') {
      const url = safeUrl(value);
      if (!url) continue;
      out += ` href="${url.replace(/"/g, '&quot;')}"`;
      continue;
    }
    out += ` ${name}="${value.replace(/"/g, '&quot;')}"`;
  }
  return out;
}

export function sanitizeHtml(input: string): string {
  const html = input.replace(DROP_WITH_CONTENT, ' ');
  let out = '';
  let last = 0;

  for (const match of html.matchAll(TAG_RE)) {
    const index = match.index ?? 0;
    out += escapeText(html.slice(last, index));
    last = index + match[0].length;

    const name = match[1].toLowerCase();
    if (!ALLOWED_TAGS.has(name)) continue; // الوسم بيتشال ونصه بيفضل

    const closing = match[0].startsWith('</');
    if (closing) {
      if (name !== 'br' && name !== 'hr') out += `</${name}>`;
      continue;
    }

    const attrs = filterAttrs(name, match[2] ?? '');
    const selfClosing = name === 'br' || name === 'hr';
    if (name === 'a' && attrs.includes('href=')) {
      out += `<a${attrs} rel="noopener nofollow" target="_blank">`;
    } else {
      out += `<${name}${attrs}${selfClosing ? ' /' : ''}>`;
    }
  }

  out += escapeText(html.slice(last));
  return out.trim();
}
