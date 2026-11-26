// Splits a fortune's link into the parts a player can mark on the Marking Bench, the
// same parts the rules' URL explainer names: protocol, each piece of the address
// between dots (sub-domain, name, ending), and the path.
//
//   "free-amazon.com"           -> "free-amazon" | ".com"
//   "linked.in.com"             -> "linked" | ".in" | ".com"
//   "https://www.youtube.com/"  -> "https://" | "www" | ".youtube" | ".com" | "/"
//   "amazon.com@gift-help.net"  -> "amazon" | ".com" | "@gift-help" | ".net"
//
// Each part is { text, start, end }, with start/end counted within the link.

// A link inside fortune text: optional protocol, at least one dot, optional path.
// Trailing sentence punctuation is trimmed off afterwards.
const URL_RE = /(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[a-z0-9-]+\.)+[a-z0-9-]{2,}(?:\/[^\s]*)?/i;

export function urlParts(url) {
  const parts = [];
  const push = (text) => {
    const start = parts.length ? parts[parts.length - 1].end : 0;
    parts.push({ text, start, end: start + text.length });
  };
  const protocol = url.match(/^[a-z][a-z0-9+.-]*:\/\//i);
  let rest = url;
  if (protocol) { push(protocol[0]); rest = url.slice(protocol[0].length); }
  const slash = rest.indexOf('/');
  const host = slash === -1 ? rest : rest.slice(0, slash);
  // an "@" (userinfo trick: "amazon.com@gift-help.net") also starts a new part, so the
  // real site before it and the actual host after it can be told apart
  host.split('.').forEach((label, i) => {
    label.split('@').forEach((piece, j) => push((j ? '@' : (i ? '.' : '')) + piece));
  });
  if (slash !== -1) push(rest.slice(slash));
  return parts;
}

// Where the fortune's link sits in its text: { url, start } - from the fortune's own
// url field when it has one, otherwise found in the text. null if there's no link.
export function findLink(fortune) {
  const text = fortune.text || '';
  if (fortune.url && text.includes(fortune.url)) return { url: fortune.url, start: text.indexOf(fortune.url) };
  const m = text.match(URL_RE);
  if (!m) return null;
  const url = m[0].replace(/[.,!?;:)]+$/, '');
  return { url, start: m.index };
}
