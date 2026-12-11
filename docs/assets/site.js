// Shared helpers for the docs pages: image catalogue cards and copy buttons.

const IMAGES = {
  'office-pdf': {
    size: 119,
    ports: [3000],
    src: 'office-pdf',
    text: 'Office documents to PDF and images, plus PDF text extraction, forms, encryption, split and merge, and OCR. Rust, no LibreOffice.',
  },
  unoserver: {
    size: 713,
    ports: [3000],
    src: 'unoserver',
    text: 'Office documents to PDF and images with LibreOffice, running (unoserver) or started per file.',
  },
  pdftk: {
    size: 146,
    ports: [3000],
    src: 'pdftk',
    text: 'REST API for pdftk: compress, encrypt, decrypt, form fields and form filling.',
  },
  'poppler-server': {
    size: 98,
    ports: [3000],
    src: 'poppler',
    text: 'REST API for poppler: PDF to text and PDF to HTML.',
  },
  puppeteer: {
    size: 384,
    ports: [3000],
    src: 'puppeteer',
    text: 'Headless Chrome: URLs or HTML to PDF and screenshots.',
  },
  tesseract: { size: 129, ports: [3000], src: 'tesseract', text: 'Tesseract OCR: images to text.' },
  'nx-cache-server': {
    size: 33,
    ports: [3000],
    src: 'nx-cache-server',
    env: '-v ./config.yaml:/nx-cache-server/config.yaml:ro -e CI_ACCESS_TOKEN=change-me ',
    text: 'Self-hosted Nx remote cache backed by S3 or S3-compatible storage.',
  },
  atlas: {
    size: 16,
    ports: [8080],
    src: 'atlas',
    env: '-e MAXMIND_ACCOUNT_ID=… -e MAXMIND_LICENSE_KEY=… -v atlas-db:/opt/atlas/db ',
    text: 'GeoIP lookups with MaxMind databases that update themselves.',
  },
  mailcatcher: {
    size: 86,
    ports: [1025, 1080],
    src: 'mailcatcher',
    text: 'Catches outgoing mail in development and shows it in a web interface.',
  },
  maildev: {
    size: 100,
    ports: [1025, 1080],
    src: 'maildev',
    text: 'Development SMTP server with a web interface, search and attachments.',
  },
  mailhog: {
    size: 38,
    ports: [1025, 8025],
    src: 'mailhog',
    text: 'Development SMTP server with a web interface and API.',
  },
};

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// Renders image cards into every element with data-images="name1 name2 …"; data-featured marks one card.
for (const list of document.querySelectorAll('[data-images]')) {
  const featured = list.dataset.featured;
  for (const name of list.dataset.images.split(/\s+/).filter(Boolean)) {
    const i = IMAGES[name];
    const isFeatured = name === featured;
    const card = el('article', `card image${isFeatured ? ' featured' : ''}`);
    const h = el('header');
    h.append(el('h3', null, name));
    if (isFeatured) h.append(el('span', 'tag', 'Featured'));
    const publish = i.ports.map((p) => `-p ${p}:${p}`).join(' ');
    const meta = el('div', 'meta');
    const hub = el('a', null, 'Docker Hub');
    hub.href = `https://hub.docker.com/r/philiplehmann/${name}`;
    const src = el('a', null, 'Source');
    src.href = `https://github.com/philiplehmann/container/tree/main/apps/${i.src}`;
    const chart = el('a', null, 'Helm chart');
    chart.href = `https://github.com/philiplehmann/container/blob/main/charts/${name}/README.md`;
    meta.append(el('span', null, `${i.size} MB`), el('span', null, `port ${i.ports.join(', ')}`), hub, chart, src);
    card.append(
      h,
      el('p', null, i.text),
      el('code', 'run', `docker run --rm ${i.env ?? ''}${publish} philiplehmann/${name}`),
      meta,
    );
    list.append(card);
  }
}

for (const btn of document.querySelectorAll('.copy')) {
  btn.addEventListener('click', () => {
    const text = btn.parentElement.querySelector('pre').textContent.trim();
    navigator.clipboard.writeText(text).then(
      () => {
        btn.textContent = 'Copied';
        setTimeout(() => {
          btn.textContent = 'Copy';
        }, 1500);
      },
      () => {
        btn.textContent = 'Press ⌘C';
      },
    );
  });
}
