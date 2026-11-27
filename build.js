#!/usr/bin/env node
// durcheinander — gerador de site estático em um arquivo só, sem dependências.
//
//   node build.js           gera o site em dist/
//   node build.js --serve   gera, abre em http://localhost:3000 e refaz a cada alteração
//
// Conteúdo: content/*.md (com frontmatter). Veja content/_modelo.md.

const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = __dirname;
const CONTENT = path.join(ROOT, 'content');
const DEV = process.argv.includes('--serve');


const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const isExternal = (u) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(u);

const rootPrefix = (outPath) => '../'.repeat(outPath.split('/').length - 1);

function fixUrl(u, root) {
  if (isExternal(u) || u.startsWith('#') || u.startsWith('/')) return u;
  return root + u;
}


function inline(text, root) {
  const codes = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, u) => `<img src="${fixUrl(u, root)}" alt="${alt}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
      const ext = /^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : '';
      return `<a href="${fixUrl(u, root)}"${ext}>${t}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,;:!?])/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

function markdown(src, root) {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const il = (t) => inline(t, root);
  const special = /^(```|#{1,4}\s|>|\s*[-*]\s|\s*\d+\.\s|(-{3,}|\*{3,})\s*$)/;
  let i = 0;

  while (i < lines.length) {
    const l = lines[i];
    let m;
    if (!l.trim()) { i++; continue; }

    if (l.startsWith('```')) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`);
    } else if ((m = l.match(/^(#{1,4})\s+(.*)/))) {
      out.push(`<h${m[1].length}>${il(m[2])}</h${m[1].length}>`);
      i++;
    } else if (/^(-{3,}|\*{3,})\s*$/.test(l)) {
      out.push('<hr>');
      i++;
    } else if (l.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${markdown(buf.join('\n'), root)}</blockquote>`);
    } else if (/^\s*[-*]\s+/.test(l)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
      out.push(`<ul>${items.map((t) => `<li>${il(t)}</li>`).join('')}</ul>`);
    } else if (/^\s*\d+\.\s+/.test(l)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      out.push(`<ol>${items.map((t) => `<li>${il(t)}</li>`).join('')}</ol>`);
    } else {
      const buf = [];
      while (i < lines.length && lines[i].trim() && (buf.length === 0 || !special.test(lines[i]))) buf.push(lines[i++]);
      out.push(`<p>${il(buf.join(' '))}</p>`);
    }
  }
  return out.join('\n');
}

function parseFile(raw) {
  const m = raw.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["'](.*)["']$/, '$1');
  }
  return { meta, body: m[2] };
}

function layout(config, { outPath, title, description, body }) {
  const root = rootPrefix(outPath);
  const section = outPath.split('/')[0].replace(/\.html$/, '');
  const isActive = (href) => href === outPath || href.replace(/\.html$/, '') === section;

  const nav = config.nav
    .map((n) => {
      const cur = !isExternal(n.href) && isActive(n.href) ? ' aria-current="page"' : '';
      return `        <a href="${fixUrl(n.href, root)}"${cur}>${esc(n.label)}</a>`;
    })
    .join('\n');

  const contact = (config.contact || [])
    .map((c) => `        <a href="${esc(c.href)}"${/^https?:/i.test(c.href) ? ' target="_blank" rel="noopener"' : ''}>${esc(c.label)}</a>`)
    .join('\n');

  const fullTitle = outPath === 'index.html' ? config.title : `${config.title} - ${title}`;

  return `<!DOCTYPE html>
<html lang="${esc(config.lang || 'pt-BR')}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(description || config.description || '')}">
  <link rel="stylesheet" href="${root}style.css">
</head>
<body>

<aside class="sidebar">
    <nav>
        <p class="sidebar-titulo">navegação</p>
${nav}

        <p class="sidebar-titulo">contato</p>
${contact}
    </nav>
</aside>

<main class="conteudo">
${body}
</main>

</body>
</html>
`;
}


function build() {
  const t0 = Date.now();
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
  const OUT = path.join(ROOT, config.outDir || 'dist');
  if (OUT === ROOT || !OUT.startsWith(ROOT + path.sep)) {
    throw new Error('outDir precisa ser uma subpasta do projeto (ex.: "dist" ou "docs").');
  }

  const sections = new Map((config.sections || []).map((s) => [s.key, { ...s, entries: [] }]));
  const pages = new Map(); // outPath -> html
  const warn = (msg) => console.warn(`  ! ${msg}`);

  const add = (outPath, html) => {
    if (pages.has(outPath)) warn(`dois conteúdos geram ${outPath} (o último vence)`);
    pages.set(outPath, html);
  };


  const files = fs.existsSync(CONTENT) ? fs.readdirSync(CONTENT).filter((f) => f.endsWith('.md') && !f.startsWith('_')) : [];
  const items = files.map((f) => {
    const { meta, body } = parseFile(fs.readFileSync(path.join(CONTENT, f), 'utf8'));
    return { slug: f.replace(/\.md$/, ''), file: f, meta, body };
  }).filter((it) => DEV || it.meta.draft !== 'true');


  for (const it of items) {
    const { meta } = it;
    const title = meta.title || it.slug;

    if (meta.section) {
      const sec = sections.get(meta.section);
      if (!sec) { warn(`${it.file}: seção "${meta.section}" não existe em site.config.json`); continue; }
      it.outPath = `${meta.section}/${it.slug}.html`;
      sec.entries.push(it);
      const root = rootPrefix(it.outPath);
      const head = [meta.date, meta.subtitle].filter(Boolean).map(esc).join(' · ');
      const link = meta.link
        ? `\n<p><a class="link" href="${esc(meta.link)}" target="_blank" rel="noopener">${esc(meta.linkText || meta.link)}</a></p>`
        : '';
      add(it.outPath, layout(config, {
        outPath: it.outPath,
        title,
        description: meta.description,
        body: `<h1>${esc(title)}</h1>\n${head ? `<p class="meta">${head}</p>\n` : ''}${markdown(it.body, root)}${link}\n<p class="voltar"><a href="${root}${meta.section}.html">← ${esc(sec.title)}</a></p>`,
      }));
    } else {
      it.outPath = `${it.slug}.html`;
      add(it.outPath, layout(config, {
        outPath: it.outPath,
        title,
        description: meta.description,
        body: `<h1>${esc(title)}</h1>\n${markdown(it.body, '')}`,
      }));
    }
  }

  const rank = (a, b) =>
    (Number(a.meta.order) || 999) - (Number(b.meta.order) || 999) ||
    String(b.meta.date || '').localeCompare(String(a.meta.date || '')) ||
    a.slug.localeCompare(b.slug);

  for (const sec of sections.values()) {
    const outPath = `${sec.key}.html`;
    const list = sec.entries.sort(rank)
      .map((e) => `    <li><a href="${sec.key}/${e.slug}.html">${esc(e.meta.title || e.slug)}</a>${e.meta.summary ? `<span class="meta">${esc(e.meta.summary)}</span>` : ''}</li>`)
      .join('\n');
    add(outPath, layout(config, {
      outPath,
      title: sec.title,
      description: sec.intro,
      body: `<h1>${esc(sec.title)}</h1>\n${sec.intro ? `<p>${esc(sec.intro)}</p>\n` : ''}${list ? `<ul class="lista">\n${list}\n</ul>` : '<p class="meta">nada aqui ainda.</p>'}`,
    }));
  }

  add('404.html', layout(config, {
    outPath: '404.html',
    title: '404',
    body: '<h1>404</h1>\n<p>nada aqui. talvez nunca tenha tido.</p>\n<p><a href="index.html">voltar ao início</a></p>',
  }));

  for (const n of config.nav) {
    if (!isExternal(n.href) && !pages.has(n.href)) warn(`o menu aponta para "${n.href}", mas essa página não existe`);
  }

  fs.rmSync(OUT, { recursive: true, force: true });
  for (const [p, html] of pages) {
    const dest = path.join(OUT, p);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, html);
  }
  if (fs.existsSync(path.join(ROOT, 'style.css'))) fs.copyFileSync(path.join(ROOT, 'style.css'), path.join(OUT, 'style.css'));
  if (fs.existsSync(path.join(ROOT, 'static'))) fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });

  console.log(`✓ ${pages.size} páginas em ${path.relative(ROOT, OUT)}/ (${Date.now() - t0} ms)`);
  return OUT;
}


function serve() {
  let OUT = build();
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

  let timer;
  try {
    fs.watch(ROOT, { recursive: true }, (_, f) => {
      if (!f || /^(dist|docs|\.git|node_modules)([\\/]|$)/.test(f)) return;
      clearTimeout(timer);
      timer = setTimeout(() => { try { OUT = build(); } catch (e) { console.error('  ✗', e.message); } }, 80);
    });
  } catch {
    console.warn('  ! não consegui observar arquivos (use Node 20+); rode o build manualmente.');
  }

  http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(OUT, p);
    const ok = file.startsWith(OUT) && fs.existsSync(file) && fs.statSync(file).isFile();
    const target = ok ? file : path.join(OUT, '404.html');
    res.writeHead(ok ? 200 : 404, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
  }).listen(3000, () => console.log('→ http://localhost:3000'));
}

DEV ? serve() : build();