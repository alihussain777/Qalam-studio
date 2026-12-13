import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const logoPath = path.join(root, 'public', 'logo.png');

const BG_COLOR = { r: 9, g: 9, b: 11, alpha: 1 }; // #09090b OLED Obsidian

// Standard Android launcher icon densities
const DENSITIES = [
  { name: 'mipmap-mdpi', legacy: 48, foreground: 108 },
  { name: 'mipmap-hdpi', legacy: 72, foreground: 162 },
  { name: 'mipmap-xhdpi', legacy: 96, foreground: 216 },
  { name: 'mipmap-xxhdpi', legacy: 144, foreground: 324 },
  { name: 'mipmap-xxxhdpi', legacy: 192, foreground: 432 },
];

async function generateIcons() {
  if (!fs.existsSync(logoPath)) {
    console.warn('public/logo.png not found — skipping launcher icon generation.');
    return;
  }

  for (const d of DENSITIES) {
    const dir = path.join(androidRes, d.name);
    fs.mkdirSync(dir, { recursive: true });

    // 1. Legacy square icon (dark obsidian rounded canvas + centered gold Qalam logo)
    const innerLegacy = Math.round(d.legacy * 0.72);
    const logoForLegacy = await sharp(logoPath)
      .resize(innerLegacy, innerLegacy, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    await sharp({
      create: { width: d.legacy, height: d.legacy, channels: 4, background: BG_COLOR },
    })
      .composite([{ input: logoForLegacy, gravity: 'center' }])
      .png()
      .toFile(path.join(dir, 'ic_launcher.png'));

    // 2. Round icon (same clean composition)
    await sharp({
      create: { width: d.legacy, height: d.legacy, channels: 4, background: BG_COLOR },
    })
      .composite([{ input: logoForLegacy, gravity: 'center' }])
      .png()
      .toFile(path.join(dir, 'ic_launcher_round.png'));

    // 3. Adaptive icon foreground (transparent canvas with safe-zone 62% centered emblem)
    const innerFg = Math.round(d.foreground * 0.58);
    const logoForFg = await sharp(logoPath)
      .resize(innerFg, innerFg, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    await sharp({
      create: {
        width: d.foreground,
        height: d.foreground,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: logoForFg, gravity: 'center' }])
      .png()
      .toFile(path.join(dir, 'ic_launcher_foreground.png'));
  }

  // Update adaptive icon background color XML to matte OLED obsidian (#09090B)
  const bgXmlPath = path.join(androidRes, 'values', 'ic_launcher_background.xml');
  fs.mkdirSync(path.dirname(bgXmlPath), { recursive: true });
  fs.writeFileSync(
    bgXmlPath,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#09090B</color>\n</resources>\n`,
    'utf8'
  );

  // Darken splash / app theme status bar smoothly
  const colorsXmlPath = path.join(androidRes, 'values', 'colors.xml');
  if (fs.existsSync(colorsXmlPath)) {
    let colors = fs.readFileSync(colorsXmlPath, 'utf8');
    colors = colors
      .replace(/<color name="colorPrimary">[^<]*<\/color>/, '<color name="colorPrimary">#09090B</color>')
      .replace(/<color name="colorPrimaryDark">[^<]*<\/color>/, '<color name="colorPrimaryDark">#09090B</color>')
      .replace(/<color name="colorAccent">[^<]*<\/color>/, '<color name="colorAccent">#E5B85C</color>');
    fs.writeFileSync(colorsXmlPath, colors, 'utf8');
  }

  // Ensure windowBackground is matte obsidian #09090B behind native status/nav bar padding (zero white band!)
  const stylesXmlPath = path.join(androidRes, 'values', 'styles.xml');
  if (fs.existsSync(stylesXmlPath)) {
    let styles = fs.readFileSync(stylesXmlPath, 'utf8');
    if (!styles.includes('android:windowBackground')) {
      styles = styles.replace(
        /<style name="AppTheme\.NoActionBar"[^>]*>/,
        (m) =>
          `${m}\n        <item name="android:windowBackground">#09090B</item>\n        <item name="android:statusBarColor">#09090B</item>\n        <item name="android:navigationBarColor">#09090B</item>`
      );
      fs.writeFileSync(stylesXmlPath, styles, 'utf8');
    }
  }

  console.log('Generated all Android launcher icons & dark system bar theme from public/logo.png');
}

function patchManifest() {
  if (!fs.existsSync(manifestPath)) {
    console.warn('AndroidManifest.xml not found — skipping manifest patch.');
    return;
  }

  let xml = fs.readFileSync(manifestPath, 'utf8');
  const perms = [
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
  ];

  for (const perm of perms) {
    if (!xml.includes(perm)) {
      xml = xml.replace('</manifest>', `    ${perm}\n</manifest>`);
    }
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with audio/mic permissions');
}

await generateIcons();
patchManifest();
