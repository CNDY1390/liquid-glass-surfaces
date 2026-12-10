import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { rolldown } from 'rolldown'

const root = new URL('../', import.meta.url)
const { name, version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
const bundles = new URL('dist/bundles/', root)
const cdn = new URL('dist/cdn/', root)
const release = new URL(`${name}/${version}/`, cdn)
const entries = {
  'corners.min.js': 'dist/index.js',
  'glass.min.js': 'dist/glass/index.js',
  'ios27.min.js': 'dist/glass/ios27.js',
}

await mkdir(bundles, { recursive: true })
for (const [filename, entry] of Object.entries(entries)) {
  const bundle = await rolldown({ input: fileURLToPath(new URL(entry, root)), platform: 'browser' })
  try {
    await bundle.write({
      file: fileURLToPath(new URL(filename, bundles)),
      format: 'es',
      minify: true,
      banner: `/*! ${name} ${version} | Apache-2.0 | Credit to Kyant0: Shapes, AndroidLiquidGlass */`,
    })
  } finally {
    await bundle.close()
  }
}

const css = await readFile(new URL('src/glass/styles.css', root), 'utf8')
await writeFile(new URL('glass.css', bundles), css.replaceAll('\r\n', '\n'))
const files = [...Object.keys(entries), 'glass.css']
const integrity = await Promise.all(files.map(async filename => {
  const contents = await readFile(new URL(filename, bundles))
  const digest = createHash('sha384').update(contents).digest('base64')
  return `${filename}  sha384-${digest}`
}))
await writeFile(new URL('integrity.txt', bundles), integrity.join('\n') + '\n')
await mkdir(release, { recursive: true })
for (const filename of [...files, 'integrity.txt']) {
  await copyFile(new URL(filename, bundles), new URL(filename, release))
}
await copyFile(new URL('LICENSE', root), new URL('LICENSE', release))
await writeFile(new URL('_headers', cdn), [
  `/${name}/*`,
  '  Access-Control-Allow-Origin: *',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
].join('\n'))
