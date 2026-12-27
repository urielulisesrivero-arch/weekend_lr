export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** The page of an email. The text goes as it is, with an empty line between paragraphs. */
export function emailHtml(text: string, footerHtml: string) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replaceAll("\n", "<br>")}</p>`)
    .join("\n");
  return `<!doctype html>
<html lang="es">
<body style="font-family: sans-serif; line-height: 1.5; max-width: 36em; margin: 0 auto; padding: 1em">
${paragraphs}
<hr>
<p style="font-size: 0.85em">${footerHtml}</p>
</body>
</html>`;
}
