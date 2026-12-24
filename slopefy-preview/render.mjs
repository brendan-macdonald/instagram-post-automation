import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const [draftPath, clipPath, outputPath] = process.argv.slice(2)
if (!draftPath || !clipPath || !outputPath || !process.env.FONT_BOLD || !process.env.FONT_REGULAR) {
  throw new Error('Usage: FONT_BOLD=bold.ttf FONT_REGULAR=regular.ttf node render.mjs draft.json authorized-clip.mp4 preview.mp4')
}

const draft = JSON.parse(await readFile(draftPath, 'utf8'))
if (draft.asset?.status !== 'cleared' || !draft.asset.source || !draft.asset.license || !draft.asset.creator || !draft.asset.provider) {
  throw new Error('A cleared asset with author, source and license is required.')
}
if (!Array.isArray(draft.hook) || draft.hook.length < 1 || draft.hook.length > 2 ||
    draft.hook.some(line => typeof line !== 'string' || !line.trim() || line.length > 34) ||
    typeof draft.caption !== 'string' || !draft.caption.trim()) {
  throw new Error('Provide up to two hook lines of 34 characters and a separate caption.')
}
if (!Number.isFinite(draft.start) || draft.start < 0 || !Number.isFinite(draft.seconds) ||
    draft.seconds < 3 || draft.seconds > 20 || !Number.isInteger(draft.seconds * 30)) {
  throw new Error('Provide a nonnegative start and a duration of 3–20 seconds on a 30 fps boundary.')
}

const output = resolve(outputPath)
const workspace = await mkdtemp(join(tmpdir(), 'slopefy-render-'))
const staging = await mkdtemp(join(dirname(output), '.slopefy-'))
const candidate = join(staging, basename(output))
const ffmpeg = process.env.FFMPEG || 'ffmpeg'

function run(args) {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args], {
    cwd: workspace, encoding: 'utf8'
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || 'FFmpeg failed.')
}

try {
  await Promise.all([
    readFile(process.env.FONT_BOLD).then(font => writeFile(join(workspace, 'bold.ttf'), font)),
    readFile(process.env.FONT_REGULAR).then(font => writeFile(join(workspace, 'regular.ttf'), font)),
    writeFile(join(workspace, 'hook.txt'), draft.hook.join('\n')),
    writeFile(join(workspace, 'credit.txt'), 'Footage: ' + draft.asset.creator + ' / ' + draft.asset.provider)
  ])

  const badge = [
    "color=c=0x10161C:s=96x96,format=rgb24",
    "geq=r='if(lte(hypot(X-48,Y-48),46),177,16)':g='if(lte(hypot(X-48,Y-48),46),224,22)':b='if(lte(hypot(X-48,Y-48),46),255,28)'",
    "drawtext=fontfile=bold.ttf:text=S:fontcolor=0x10161C:fontsize=62:x=(w-tw)/2:y=(h-th)/2"
  ].join(',')
  run(['-f', 'lavfi', '-i', badge, '-frames:v', '1', 'badge.png'])

  const base = [
    'color=c=0x10161C:s=1080x1920:r=30',
    'drawbox=x=96:y=485:w=888:h=4:color=0xB1E0FF:t=fill',
    'drawtext=fontfile=bold.ttf:text=Slopefy:fontsize=40:fontcolor=0xF5F7F8:x=216:y=194',
    'drawtext=fontfile=regular.ttf:text=@slopefy:fontsize=30:fontcolor=0xB1E0FF:x=216:y=247',
    'drawtext=fontfile=bold.ttf:textfile=hook.txt:expansion=none:fontsize=50:line_spacing=12:fontcolor=0xF5F7F8:x=96:y=326',
    'drawtext=fontfile=regular.ttf:textfile=credit.txt:expansion=none:fontsize=26:fontcolor=0xBCCBD4:x=96:y=1576'
  ].join(',')
  run([
    '-f', 'lavfi', '-i', base, '-i', 'badge.png',
    '-filter_complex', '[0:v][1:v]overlay=96:184',
    '-frames:v', '1', 'card.png'
  ])

  run([
    '-loop', '1', '-framerate', '30', '-i', 'card.png',
    '-ss', String(draft.start), '-i', resolve(clipPath),
    '-filter_complex',
    '[1:v]fps=30,scale=888:1050:force_original_aspect_ratio=increase,crop=888:1050,setsar=1[clip];[0:v][clip]overlay=96:490:shortest=1[out]',
    '-map', '[out]', '-an', '-t', String(draft.seconds), '-c:v', 'libx264',
    '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', candidate
  ])

  run(['-i', candidate, '-map', '0:v:0', '-f', 'framehash', 'frames.txt'])
  const frames = (await readFile(join(workspace, 'frames.txt'), 'utf8')).split('\n')
    .filter(line => line && !line.startsWith('#')).length
  if (frames !== draft.seconds * 30) throw new Error('Source clip ended before the requested trim was complete.')
  await rename(candidate, output)
  console.log(output)
} finally {
  await Promise.all([rm(workspace, { recursive: true, force: true }), rm(staging, { recursive: true, force: true })])
}
