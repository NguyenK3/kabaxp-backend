// prettier.config.js, .prettierrc.js, prettier.config.mjs, or .prettierrc.mjs

/**
 * @see https://prettier.io/docs/en/configuration.html
 * @types {import("prettier").Config} & import('prettier-plugin-tailwindcss').PluginOptions}
 */
const config = {
  trailingComma: "es5",
  tabWidth: 2,
  semi: true,
  singleQuote: false,
  bracketSpacing: true,
  arrowParens: "always",
  jsxSingleQuote: false,
  bracketSameLine: false,
  endOfLine: "lf",
  plugins: ["prettier-plugin-tailwindcss"],
  printWidth: 80,
  experimentalTernaries: false,
  // tailwindConfig: "postcss.config.mjs",
  // tailwindEntryPoint: "postcss.config.mjs",
  quoteProps: "as-needed",
  proseWrap: "always",
  htmlWhitespaceSensitivity: "css",
  embeddedLanguageFormatting: "auto",
  useTabs: false,
  requirePragma: false,
  insertPragma: false,
  vueIndentScriptAndStyle: false,
  singleAttributePerLine: true,
  tailwindStylesheet: "./resources/css/app.css",
  tailwindFunctions: ["clsx"],
};

export default config;
