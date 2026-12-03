/**
 * Round-trips the HTML payload that Nitro stores as a JS string literal.
 *
 * Bundlers escape `</script>` as `<\/script>` so the emitted chunk stays safe
 * to embed in an HTML script context. Unescaping must therefore understand
 * `\/`, otherwise the backslash survives into the prerendered document and the
 * browser never closes the script element.
 *
 * Author: Mike
 */

const SINGLE_CHAR_ESCAPES = {
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
};

/**
 * Decodes a JS double-quoted string literal body.
 *
 * Done in one pass: replacing escape sequences one kind at a time would let an
 * earlier pass rewrite text that a later pass then misreads, so `\\n` (an
 * escaped backslash followed by "n") would decode to a newline.
 */
export function unescapeJsDoubleQuotedString(value) {
  return value.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, token) => {
    if (token[0] === 'u' || token[0] === 'x') {
      const hex = token.startsWith('u{') ? token.slice(2, -1) : token.slice(1);
      return String.fromCodePoint(Number.parseInt(hex, 16));
    }
    return SINGLE_CHAR_ESCAPES[token] ?? token;
  });
}

/** Encodes text for embedding back into a JS double-quoted string literal. */
export function escapeForJsDoubleQuotedString(value) {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}
