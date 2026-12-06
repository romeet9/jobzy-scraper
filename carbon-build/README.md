# Carbon bundle

`assets/carbon.js` and `assets/carbon.css` are built from IBM's official packages:
`@carbon/web-components` 2.69.0, `@carbon/styles` and `@carbon/charts`.

To rebuild (only needed when adding a new Carbon component to `entry.js`):

```
cd carbon-build
npm init -y && npm i @carbon/web-components@2.69.0 @carbon/styles @carbon/charts esbuild sass
npx esbuild entry.js --bundle --minify --format=iife --target=es2020 --outfile=../assets/carbon.js
npx sass --load-path=node_modules --no-source-map --style=compressed theme.scss ../assets/carbon.css
cat node_modules/@carbon/charts/dist/styles.min.css >> ../assets/carbon.css
```
