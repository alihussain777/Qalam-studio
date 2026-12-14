import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const androidDir = path.join(root, 'android');
const androidRes = path.join(androidDir, 'app', 'src', 'main', 'res');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
const varsGradlePath = path.join(androidDir, 'variables.gradle');
const logoPath = path.join(root, 'public', 'logo.png');

const BG_COLOR = { r: 9, g: 9, b: 11, alpha: 1 }; // #09090b OLED Obsidian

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

    await sharp({
      create: { width: d.legacy, height: d.legacy, channels: 4, background: BG_COLOR },
    })
      .composite([{ input: logoForLegacy, gravity: 'center' }])
      .png()
      .toFile(path.join(dir, 'ic_launcher_round.png'));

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

  const bgXmlPath = path.join(androidRes, 'values', 'ic_launcher_background.xml');
  fs.mkdirSync(path.dirname(bgXmlPath), { recursive: true });
  fs.writeFileSync(
    bgXmlPath,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#09090B</color>\n</resources>\n`,
    'utf8'
  );

  const colorsXmlPath = path.join(androidRes, 'values', 'colors.xml');
  if (fs.existsSync(colorsXmlPath)) {
    let colors = fs.readFileSync(colorsXmlPath, 'utf8');
    colors = colors
      .replace(/<color name="colorPrimary">[^<]*<\/color>/, '<color name="colorPrimary">#09090B</color>')
      .replace(/<color name="colorPrimaryDark">[^<]*<\/color>/, '<color name="colorPrimaryDark">#09090B</color>')
      .replace(/<color name="colorAccent">[^<]*<\/color>/, '<color name="colorAccent">#E5B85C</color>');
    fs.writeFileSync(colorsXmlPath, colors, 'utf8');
  }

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
  if (!fs.existsSync(manifestPath)) return;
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
  // Force hardware GPU acceleration & large heap on Android WebView for silky 60fps canvas/video rendering
  if (!xml.includes('android:hardwareAccelerated')) {
    xml = xml.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  }
  if (!xml.includes('android:largeHeap')) {
    xml = xml.replace('<application', '<application\n        android:largeHeap="true"');
  }
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with audio/mic permissions + GPU hardwareAccelerated & largeHeap');
}

function patchGradleReleaseConfig() {
  // Broad Android 7+ compatibility + stable Android 15 targetSdk
  if (fs.existsSync(varsGradlePath)) {
    let vars = fs.readFileSync(varsGradlePath, 'utf8');
    vars = vars
      .replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 24')
      .replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 35');
    fs.writeFileSync(varsGradlePath, vars, 'utf8');
  }

  if (!fs.existsSync(appGradlePath)) return;
  const runNum = Math.max(1, Number.parseInt(process.env.BUILD_NUMBER || '1', 10) || 1);
  const versionCode = 10 + runNum;
  const versionName = `1.0.${runNum}`;

  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  gradle = gradle
    .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
    .replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`)
    .replace(
      /minSdkVersion\s+rootProject\.ext\.minSdkVersion/,
      'minSdkVersion rootProject.ext.minSdkVersion\n        targetSdkVersion rootProject.ext.targetSdkVersion'
    );

  // Configure proper signed, zipaligned, non-debuggable Release APK (prevents Play Protect install hangs!)
  const keystorePath = (process.env.KEYSTORE_PATH || '').replace(/\\/g, '/');
  if (keystorePath && !gradle.includes('signingConfigs')) {
    const signingBlock = `    signingConfigs {
        release {
            storeFile file("${keystorePath}")
            storePassword "${process.env.KEYSTORE_PASS || 'qalamstudio2026'}"
            keyAlias "${process.env.KEY_ALIAS || 'qalamkey'}"
            keyPassword "${process.env.KEYSTORE_PASS || 'qalamstudio2026'}"
            enableV1Signing = true
            enableV2Signing = true
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
            debuggable false
        }
    }`;
    gradle = gradle.replace(/buildTypes\s*\{[\s\S]*?proguard-rules\.pro'\s*\n\s*\}\s*\n\s*\}/, signingBlock);
  }

  fs.writeFileSync(appGradlePath, gradle, 'utf8');
  console.log(`Patched app/build.gradle -> versionCode=${versionCode}, versionName=${versionName}`);

  // Prevent flaky 10s Gradle wrapper download timeouts on CI runners
  const wrapperPropsPath = path.join(androidDir, 'gradle', 'wrapper', 'gradle-wrapper.properties');
  if (fs.existsSync(wrapperPropsPath)) {
    let props = fs.readFileSync(wrapperPropsPath, 'utf8');
    props = props
      .replace(/networkTimeout=\d+/, 'networkTimeout=60000')
      .replace(/retries=\d+/, 'retries=3');
    fs.writeFileSync(wrapperPropsPath, props, 'utf8');
  }
}

await generateIcons();
patchManifest();
patchGradleReleaseConfig();
