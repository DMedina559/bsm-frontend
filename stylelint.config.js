export default {
  extends: ["stylelint-config-standard"],
  rules: {
    // Allow existing class naming conventions and custom properties.
    "selector-class-pattern": null,
    "selector-id-pattern": null,
    "custom-property-pattern": null,
    "keyframes-name-pattern": null,
    // Keep formatting and stylistic preferences owned by Prettier / team convention.
    "import-notation": null,
    "media-feature-range-notation": null,
    "color-function-notation": null,
    "color-function-alias-notation": null,
    "alpha-value-notation": null,
    "color-hex-length": null,
    "value-keyword-case": null,
    "selector-not-notation": null,
    "selector-pseudo-element-colon-notation": null,
    "declaration-block-no-redundant-longhand-properties": null,
    "rule-empty-line-before": null,
    "at-rule-empty-line-before": null,
    "comment-empty-line-before": null,
    "custom-property-empty-line-before": null,
    "declaration-empty-line-before": null,
    // Multi-component stylesheets intentionally contain unrelated element selectors across sections.
    "no-descending-specificity": null,
    "declaration-no-important": true,
  },
};
