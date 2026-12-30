// How every email looks. What it says comes in as words, and goes out twice: as plain text, and dressed with our header and footer.
export type Look = { title: string; hello?: string; say: string[]; code?: string; rows?: [string, string][]; button?: { words: string; link: string }; more?: string; then?: string[]; contact?: string };

const pictures = 'https://api.qutlas.com/mail'; // server/mail. Give a changed picture a new name, since mail apps keep the old one
const navy = '#12133A';
const grey = '#5B5D73';
const line = '#E6E7EE';
const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const safe = (words: string) => words.replace(/[&<>"]/g, (one) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[one]!);
const lines = (words: string) => safe(words).replace(/\r?\n/g, '<br>');
const web = (link: string) => /^https:\/\//.test(link);

// The same letter as plain text, for mail apps that show only that.
export const inWords = ({ hello, say, code, rows = [], button, more, then = [], contact }: Look) => [
  hello && `Hello ${hello},`,
  code,
  ...say,
  rows.map(([name, value]) => `${name}: ${value}`).join('\n'),
  button && `${button.words}:\n${button.link}`,
  more,
  ...then,
  contact,
  'Qutlas',
].filter(Boolean).join('\n\n');

export function dressed(look: Look) {
  const p = (words: string, more = '') => `<p style="margin:0 0 18px;${font};font-size:16px;line-height:1.6;color:${navy};${more}">${lines(words)}</p>`;
  const rows = (look.rows ?? []).map(([name, value], i) => `<tr><td valign="top" style="padding:13px 16px 13px 0;${i ? `border-top:1px solid ${line};` : ''}${font};font-size:15px;line-height:1.5;color:${grey};width:34%">${safe(name)}</td><td valign="top" style="padding:13px 0;${i ? `border-top:1px solid ${line};` : ''}${font};font-size:15px;line-height:1.5;color:${navy};word-break:break-word">${lines(value)}</td></tr>`).join('');
  const button = look.button && web(look.button.link) ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px"><tr><td bgcolor="${navy}" style="border-radius:999px"><a href="${safe(look.button.link)}" style="display:inline-block;padding:14px 26px;${font};font-size:16px;line-height:1.2;color:#FFFFFF;text-decoration:none">${safe(look.button.words)}</a></td></tr></table>` : '';
  const band = (name: string, high: number, alt: string, colour: string, ink: string) => `<tr><td bgcolor="${colour}" style="font-size:0;line-height:0"><a href="https://qutlas.com" style="text-decoration:none"><img src="${pictures}/${name}-1.jpg" width="600" height="${high}" alt="${alt}" style="display:block;width:100%;max-width:600px;height:auto;border:0;${font};font-size:24px;line-height:${high / 2}px;color:${ink};text-align:center"></a></td></tr>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${safe(look.title)}</title></head>
<body style="margin:0;padding:0;background:#F3F4F8" bgcolor="#F3F4F8"><div style="display:none;max-height:0;overflow:hidden">${safe(look.say[0] ?? '').slice(0, 140)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3F4F8"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;border-radius:16px;overflow:hidden">
${band('header', 210, 'Qutlas', navy, '#FFA400')}
<tr><td style="padding:40px 32px 24px">
<h1 style="margin:0 0 22px;${font};font-size:28px;line-height:1.2;font-weight:600;letter-spacing:-0.02em;color:${navy}">${safe(look.title)}</h1>
${look.hello ? p(`Hello ${look.hello},`) : ''}${look.code ? `<p style="margin:0 0 22px;${font};font-size:40px;line-height:1.2;font-weight:600;letter-spacing:.14em;color:${navy}">${safe(look.code)}</p>` : ''}${look.say.map((words) => p(words)).join('')}
${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 30px;border-top:1px solid ${line};border-bottom:1px solid ${line}">${rows}</table>` : ''}${button}${look.more ? p(look.more, 'font-size:15px;') : ''}${(look.then ?? []).map((words) => p(words)).join('')}
${look.contact ? p(look.contact, `font-size:15px;color:${grey};`) : ''}
</td></tr>
${band('footer', 200, 'Tell the material what to do.', '#FFA400', navy)}
</table>
<p style="margin:20px 0 0;${font};font-size:13px;line-height:1.6;color:${grey}"><a href="https://qutlas.com" style="color:${grey};text-decoration:none">qutlas.com</a> &nbsp;&nbsp;&nbsp; <a href="mailto:hello@qutlas.com" style="color:${grey};text-decoration:none">hello@qutlas.com</a></p>
</td></tr></table></body></html>`;
}

// Emails to ourselves are written as "Name:" with the words under it. They wear the same clothes.
export function fromWords(subject: string, text: string): Look {
  const say: string[] = [];
  const rows: [string, string][] = [];
  for (const block of text.split('\n\n')) {
    const found = block.match(/^([A-Z][^\n:]{0,60}):\n([\s\S]+)$/);
    if (found) rows.push([found[1], found[2]]);
    else if (rows.length) rows[rows.length - 1][1] += `\n\n${block}`;
    else say.push(block);
  }
  const link = rows.findIndex(([name, value]) => name === 'Open the drawing' && web(value) && !/\s/.test(value));
  const [open] = link < 0 ? [] : rows.splice(link, 1);
  return { title: subject, say, rows, button: open && { words: open[0], link: open[1] } };
}
