/**
 * The WordPress theme (Format B) renders the same Mustache templates with mustache.php. The two libraries
 * treat whitespace around some tags differently; these rewrite the PHP copy so both give the same HTML
 * (checked for every demo view by wordpress/dealstate-theme/tests/parity.php).
 */

/**
 * mustache.js removes a line that holds only section, comment or partial tags, however many; mustache.php
 * (like the Mustache spec) only a line with one such tag. Lines with several are given one tag per line here,
 * for the PHP copy only, so both give the same HTML. mustache.js indents a partial only when it is the line's
 * first tag, so only the first tag keeps the indentation.
 */
export function standaloneTagsPerLine(source: string): string {
  const tag = /\{\{[#^/!>][^}]*\}\}/g;
  return source
    .split('\n')
    .map((line) => {
      const match = /^([ \t]*)((?:\{\{[#^/!>][^}]*\}\}[ \t]*){2,})$/.exec(line);
      if (!match) return line;
      return [...match[2]!.matchAll(tag)].map((m, i) => (i === 0 ? match[1] : '') + m[0]).join('\n');
    })
    .join('\n');
}

/**
 * A partial that is the first tag on a line after other text ("<div>{{> search-form}}</div>"): mustache.js
 * indents its second and later lines by that text's width, mustache.php does not indent it. The PHP copy points
 * such a tag at a copy of the partial indented the same way ("search-form~10").
 */
export function inlinePartials(
  source: string,
  partials: Record<string, string>,
  extra: Record<string, string>,
): string {
  return source
    .split('\n')
    .map((line) => {
      const match = /^([^{]*?)\{\{>\s*([\w/-]+)\s*\}\}/.exec(line);
      if (!match || !match[1]!.trim() || partials[match[2]!] === undefined) return line;
      const indent = match[1]!.replace(/[^ \t]/g, ' ');
      const name = `${match[2]}~${indent.length}`;
      extra[name] ??= partials[match[2]!]!.split('\n')
        .map((l, i) => (i > 0 && l.length ? indent + l : l))
        .join('\n');
      return line.replace(match[0], `${match[1]}{{> ${name}}}`);
    })
    .join('\n');
}

/** The design's templates as mustache.php needs them to give mustache.js's HTML. */
export function templatesForPhp(sections: Record<string, string>, partials: Record<string, string>) {
  const extra: Record<string, string> = {};
  const convert = (sources: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(sources).map(([name, source]) => [
        name,
        standaloneTagsPerLine(inlinePartials(source, partials, extra)),
      ]),
    );
  const phpSections = convert(sections);
  const phpPartials = convert(partials);
  // Indented copies may themselves hold such partials; a few rounds settle them.
  for (let round = 0; round < 3; round++) {
    for (const [name, source] of Object.entries(extra)) {
      phpPartials[name] = standaloneTagsPerLine(inlinePartials(source, partials, extra));
    }
  }
  return { sections: phpSections, partials: phpPartials };
}
