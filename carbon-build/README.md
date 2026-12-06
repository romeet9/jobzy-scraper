# Carbon bundle

`assets/carbon.js` and `assets/carbon.css` are built from IBM's official packages:

To rebuild (only needed when adding a new Carbon component to `entry.js`):

```
cd carbon-build
npx esbuild entry.js --bundle --minify --format=iife --target=es2020 --outfile=../assets/carbon.js
npx sass --load-path=node_modules --no-source-map --style=compressed theme.scss ../assets/carbon.css
```
