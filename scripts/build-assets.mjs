import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadForma } from 'forma-3d';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const formaDir = join(rootDir, 'assets-forma');
const modelsDir = join(rootDir, 'public', 'models');
const previewsDir = join(formaDir, 'previews');
const publicPreviewsDir = join(rootDir, 'public', 'previews');

async function buildAll() {
  await mkdir(modelsDir, { recursive: true });
  await mkdir(previewsDir, { recursive: true });
  await mkdir(publicPreviewsDir, { recursive: true });

  const filterArg = process.argv[2] || null;
  const files = (await readdir(formaDir))
    .filter((f) => f.endsWith('.forma'))
    .filter((f) => !filterArg || f.includes(filterArg))
    .sort();

  if (files.length === 0) {
    console.log('No .forma scripts found in', formaDir);
    return;
  }

  console.log(`Loading Forma pure-Rust WASM engine...`);
  const engine = await loadForma();
  const manifest = [];
  let totalMs = 0;
  let failed = 0;

  for (const file of files) {
    const name = basename(file, '.forma');
    const src = await readFile(join(formaDir, file), 'utf-8');
    const session = engine.createSession();
    const t0 = performance.now();
    try {
      const obs = session.eval(src, { dialect: 'pipe', strict: true });
      if (!obs.ok) {
        throw new Error(`Strict eval failed: ${obs.text}`);
      }
      const glbBytes = session.exportSceneBytes('glb');
      const pngBytes = session.exportScenePngBytes(512, 'quad');
      const glbPath = join(modelsDir, `${name}.glb`);
      const pngPath = join(previewsDir, `${name}.png`);
      await writeFile(glbPath, glbBytes);
      await writeFile(pngPath, pngBytes);
      await writeFile(join(publicPreviewsDir, `${name}.png`), pngBytes);

      const elapsed = performance.now() - t0;
      totalMs += elapsed;
      const partNames = Object.keys(obs.parts ?? {});
      const totalFaces = partNames.reduce((acc, k) => acc + (obs.parts[k]?.faces ?? 0), 0);
      const totalVerts = partNames.reduce((acc, k) => acc + (obs.parts[k]?.verts ?? 0), 0);

      manifest.push({
        name,
        glb: `/models/${name}.glb`,
        bytes: glbBytes.byteLength,
        parts: partNames.length,
        verts: totalVerts,
        faces: totalFaces,
        watertight: true,
        elapsedMs: Math.round(elapsed * 10) / 10,
      });

      console.log(
        `  [OK] ${name.padEnd(20)} | parts=${String(partNames.length).padStart(2)} | V=${String(totalVerts).padStart(5)} F=${String(totalFaces).padStart(5)} | ${(glbBytes.byteLength / 1024).toFixed(1).padStart(6)} KB | ${elapsed.toFixed(1)} ms`
      );
    } catch (err) {
      failed++;
      console.error(`  [ERR] ${name}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      session.free();
    }
  }

  if (!filterArg) {
    await writeFile(
      join(modelsDir, 'manifest.json'),
      JSON.stringify({ engine: 'forma-3d (Rust WASM)', generatedAt: new Date().toISOString(), assets: manifest }, null, 2)
    );
  }

  console.log(`\nBuilt ${manifest.length}/${files.length} models in ${totalMs.toFixed(1)} ms (${failed} failed).`);
  if (failed > 0) process.exit(1);
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
