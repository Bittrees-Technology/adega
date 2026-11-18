import {copyFile, mkdir, rename} from 'node:fs/promises';

// Vercel serves an existing static index before its rewrites. Keep the built
// asset references in the function template while giving it the root request.
const destination = new URL('../dist-server/', import.meta.url);
await mkdir(destination, {recursive:true});
await rename(new URL('../dist/index.html', import.meta.url), new URL('index.html', destination));
const wellKnown = new URL('../dist/.well-known/', import.meta.url);
await mkdir(wellKnown, {recursive:true});
await copyFile(new URL('../bittrees.tools.json', import.meta.url), new URL('bittrees-tools.json', wellKnown));
