// Post-processes the themed HTML:
//  - adds a robots noindex tag unless ALLOW_INDEXING=true (keeps the page out of search engines)
//  - adds a "Download PDF" link
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'dist/index.html';
let html = readFileSync(file, 'utf8');

const head = [];
if (process.env.ALLOW_INDEXING !== 'true') {
  head.push('<meta name="robots" content="noindex, nofollow">');
}
head.push('<meta name="description" content="Resume of Jared A. Allen — critical infrastructure engineer: data center monitoring, controls, physical security.">');
head.push('<style>.pdf-link{position:fixed;top:1rem;right:1rem;padding:.45rem .8rem;border-radius:6px;background:#1f2937;color:#fff;font:600 14px/1 system-ui,sans-serif;text-decoration:none;z-index:10}.pdf-link:hover{background:#374151}@media print{.pdf-link{display:none}}@media print{html{font-size:9.5px}body{gap:.9em 1.6em;margin:0;grid-template-columns:[full-start]0[main-start side-start]8em[side-end content-start]1fr[main-end content-end]0[full-end]}.masthead{padding:0 0 .6em;background:none}.masthead h1{font-size:2.4em}.masthead h2{font-size:1.35em}.stack{gap:.9em}h3{font-size:1.5em}h4{font-size:1.25em}article>*+*,.timeline>div>*+*{margin-top:.3em}.timeline>div:not(:last-child){padding-bottom:.5rem}li p{margin:0}li+li{margin-top:.12em}article,li{break-inside:avoid}}</style>');

// The theme formats every date as "Mon YYYY", so a year-only date ("2013") shows as "Jan 2013".
// Show year-only dates as just the year. Full dates ("2013-06") keep the theme's month format.
html = html.replace(/<time datetime="(\d{4})">[^<]*<\/time>/g, '<time datetime="$1">$1</time>');
if (/<time datetime="\d{4}">[A-Za-z]/.test(html)) throw new Error('postbuild: year-only date still shows a month');

// The theme's <time-duration> element computes tenure in the browser, but it treats a year-only
// date as January 1st and adds overlapping roles together. Replace it with a correct version:
//  - year-only dates count whole years; full dates (YYYY-MM or YYYY-MM-DD) count years and months
//  - a company total spans the earliest start to the latest end, so overlapping roles aren't double counted
const TENURE_SCRIPT = `<script type="module">
const parse = (d) => {
  if (!d) { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, day: n.getDate(), exact: true, now: true }; }
  const [y, m, day] = d.split('-').map(Number);
  return { y, m: m || null, day: day || 1, exact: Boolean(m) };
};
const key = (p) => p.y * 12 + (p.m || 1);
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
function span(start, end) {
  if (start.exact && end.exact) {
    let months = (end.y - start.y) * 12 + (end.m - start.m);
    const endMonthDays = new Date(end.y, end.m, 0).getDate(); // a start on the 31st completes a month on the 30th in a 30-day month
    if (end.day < Math.min(start.day, endMonthDays)) months -= 1;
    months = Math.max(0, months);
    const y = Math.floor(months / 12), m = months % 12;
    return [y && plural(y, 'yr'), m && plural(m, 'mo')].filter(Boolean).join(' ') || 'less than 1 mo';
  }
  const y = end.y - start.y;
  return y > 0 ? plural(y, 'yr') : 'less than 1 yr';
}
class TimeDuration extends HTMLElement {
  connectedCallback() {
    const parts = (this.getAttribute('dates') || '').split('|');
    const ranges = [];
    for (let i = 0; i < parts.length; i += 2) if (parts[i]) ranges.push([parse(parts[i]), parse(parts[i + 1])]);
    if (!ranges.length) return this.remove();
    const start = ranges.reduce((a, r) => (key(r[0]) < key(a) ? r[0] : a), ranges[0][0]);
    const end = ranges.reduce((a, r) => (r[1].now || key(r[1]) > key(a) ? r[1] : a), ranges[0][1]);
    this.textContent = span(start, end);
  }
}
customElements.define('time-duration', TimeDuration);
</script>`;
const themeScript = /<script type="module">(?:(?!<\/script>)[\s\S])*customElements\.define\(['"]time-duration['"](?:(?!<\/script>)[\s\S])*<\/script>/;
if (!themeScript.test(html)) throw new Error('postbuild: theme tenure script not found');
html = html.replace(themeScript, TENURE_SCRIPT);

html = html.replace('</head>', head.join('\n') + '\n</head>');
html = html.replace(/<body([^>]*)>/, '<body$1>\n<a class="pdf-link" href="Jared-Allen-Resume.pdf" download>Download PDF</a>');

writeFileSync(file, html);
console.log('postbuild: done (noindex=' + (process.env.ALLOW_INDEXING !== 'true') + ')');
