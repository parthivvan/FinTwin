/** Only internal paths, http(s) and mailto are allowed in model-generated links. */
function safeHref(href) {
  const value = String(href).trim();
  if (value.startsWith('/') && !value.startsWith('//')) return { href: value, internal: true };
  try {
    const url = new URL(value);
    if (['http:', 'https:', 'mailto:'].includes(url.protocol)) return { href: url.href, internal: false };
  } catch { /* not a valid absolute URL */ }
  return null;
}

export function renderInlineSpans(text, onNavigate = null) {
  if (!text || typeof text !== 'string') return text;
  const regex = /(\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*|\[([^\]]+)\]\(([^)]+)\))/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));

    if (match[2]) {
      parts.push(<strong key={`b-${key++}`} className="bubble-bold-span">{match[2]}</strong>);
    } else if (match[3]) {
      parts.push(<code key={`c-${key++}`} className="bubble-code-span font-mono">{match[3]}</code>);
    } else if (match[4]) {
      parts.push(<em key={`i-${key++}`} className="bubble-italic-span">{match[4]}</em>);
    } else if (match[5] && match[6]) {
      const safe = safeHref(match[6]);
      if (!safe) {
        parts.push(match[5]);
      } else {
        parts.push(
          <a
            key={`l-${key++}`}
            href={safe.href}
            className="bubble-link-span"
            onClick={(e) => { if (safe.internal && onNavigate) { e.preventDefault(); onNavigate(safe.href); } }}
            target={safe.internal ? undefined : '_blank'}
            rel={safe.internal ? undefined : 'noopener noreferrer'}
          >
            {match[5]}
          </a>,
        );
      }
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts.length > 0 ? parts : text;
}
