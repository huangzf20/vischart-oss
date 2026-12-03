import { describe, expect, it } from 'vitest';
// @ts-expect-error -- build script helper, not part of the typechecked src graph.
import { escapeForJsDoubleQuotedString, unescapeJsDoubleQuotedString } from './jsString.mjs';

describe('unescapeJsDoubleQuotedString', () => {
  it('restores the slash in an escaped closing script tag', () => {
    // Exactly what Rollup emits for the Nitro renderer template. Leaving the
    // backslash in place shipped a homepage whose script element never closed,
    // so the browser swallowed the rest of the document as script text.
    expect(unescapeJsDoubleQuotedString('<\\/script>')).toBe('</script>');
  });

  it('keeps an escaped backslash from turning the next character into an escape', () => {
    expect(unescapeJsDoubleQuotedString('a\\\\nb')).toBe('a\\nb');
  });

  it('decodes the escapes the renderer payload actually contains', () => {
    expect(unescapeJsDoubleQuotedString('say \\"hi\\"\\n  <\\/script>')).toBe(
      'say "hi"\n  </script>',
    );
  });

  it('decodes unicode escapes', () => {
    expect(unescapeJsDoubleQuotedString('\\u2028x\\u00e9')).toBe('\u2028x\u00e9');
  });

  it('round-trips an HTML document through escape and unescape', () => {
    const html = '<div id="root">a\\b</div>\n<script src="/a.js"></script>\u2028';
    expect(unescapeJsDoubleQuotedString(escapeForJsDoubleQuotedString(html))).toBe(html);
  });
});
