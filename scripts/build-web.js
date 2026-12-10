const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const vercelDir = path.join(distDir, '.vercel');
const vercelBackup = path.join(root, '.vercel_backup_tmp');

if (fs.existsSync(vercelDir)) {
  fs.cpSync(vercelDir, vercelBackup, { recursive: true });
}

console.log('1) Exporting Expo web bundle...');
execSync('npx expo export --platform web', { cwd: root, stdio: 'inherit' });

if (fs.existsSync(vercelBackup)) {
  fs.cpSync(vercelBackup, vercelDir, { recursive: true });
  fs.rmSync(vercelBackup, { recursive: true, force: true });
}

console.log('2) Adding PWA metadata, font preload, icons, and IMDb poster API...');

const iconSrc = path.join(root, 'assets', 'icon.png');
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(distDir, 'apple-touch-icon.png'));
}

const featherSrc = path.join(
  root,
  'node_modules',
  '@expo',
  'vector-icons',
  'build',
  'vendor',
  'react-native-vector-icons',
  'Fonts',
  'Feather.ttf'
);
if (fs.existsSync(featherSrc)) {
  fs.copyFileSync(featherSrc, path.join(distDir, 'Feather.ttf'));
}

fs.writeFileSync(
  path.join(distDir, 'manifest.json'),
  JSON.stringify(
    {
      name: 'VK — Vildan & Kerim',
      short_name: 'VK',
      start_url: '/',
      display: 'standalone',
      background_color: '#F2EFE9',
      theme_color: '#1C1917',
      icons: [
        {
          src: '/apple-touch-icon.png',
          sizes: '1024x1024',
          type: 'image/png',
        },
      ],
    },
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  path.join(distDir, 'vercel.json'),
  JSON.stringify(
    {
      rewrites: [{ source: '/((?!api/).*)', destination: '/index.html' }],
    },
    null,
    2
  ) + '\n'
);

const apiDir = path.join(distDir, 'api');
fs.mkdirSync(apiDir, { recursive: true });
fs.writeFileSync(
  path.join(apiDir, 'poster.js'),
  `module.exports = async function handler(req, res) {
  const q = String((req.query && req.query.q) || '').trim();
  if (!q) {
    res.status(200).json({ d: [] });
    return;
  }

  try {
    const encoded = encodeURIComponent(q);
    const upstream = await fetch(
      \`https://v3.sg.media-imdb.com/suggestion/x/\${encoded}.json\`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'application/json',
        },
      }
    );
    if (!upstream.ok) {
      res.status(200).json({ d: [] });
      return;
    }
    const data = await upstream.json();
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate');
    res.status(200).json(data);
  } catch {
    res.status(200).json({ d: [] });
  }
};
`
);

const indexPath = path.join(distDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

html = html.replace(
  /<meta name="viewport"[^>]*>/i,
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, shrink-to-fit=no, viewport-fit=cover" />'
);

html = html.replace(
  /html,\s*body\s*\{\s*height:\s*100%;\s*\}/i,
  `html,
      body {
        height: 100%;
        width: 100%;
        margin: 0;
        padding: 0;
        background-color: #1C1917;
        touch-action: pan-x pan-y;
        -webkit-text-size-adjust: 100%;
        overscroll-behavior-y: none;
      }`
);

html = html.replace(
  /#root\s*\{[^}]*\}/i,
  `#root {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 100%;
        display: flex;
        flex: 1;
      }
      @media (display-mode: standalone), (display-mode: fullscreen) {
        html,
        body,
        #root {
          height: 100vh !important;
          min-height: 100vh !important;
        }
      }`
);

const extraHead = `      @font-face {
        font-family: 'feather';
        src: url('/Feather.ttf') format('truetype');
        font-display: block;
      }
      @font-face {
        font-family: 'Feather';
        src: url('/Feather.ttf') format('truetype');
        font-display: block;
      }
    </style>
  <meta name="theme-color" content="#1C1917" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="VK" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" href="/favicon.ico" />
  <script>
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturechange', function (e) { e.preventDefault(); }, { passive: false });
  </script>
</head>`;

html = html.replace(/<\/style>[\s\S]*?<\/head>/i, extraHead);
fs.writeFileSync(indexPath, html);

console.log('Done! dist/ is ready for Vercel.');
