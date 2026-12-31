export NODE_PATH=node_modules
node_modules/.bin/esbuild ../../source/src/lib/bots/cerveau.ts --bundle --format=esm --platform=node --outfile=cerveau.mjs --log-level=warning
node_modules/.bin/esbuild ../../source/src/lib/evalmath.ts --format=esm --outfile=evalmath.mjs --log-level=warning
