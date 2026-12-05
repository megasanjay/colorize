import withNuxt from "./.nuxt/eslint.config.mjs";

export default withNuxt({
  rules: {
    // Prettier owns formatting; this rule disagrees with it on void elements
    "vue/html-self-closing": "off",
    // Prefer `const fn = () => {}` over function declarations
    "func-style": ["error", "expression"],
    "prefer-arrow-callback": "error",
  },
});
