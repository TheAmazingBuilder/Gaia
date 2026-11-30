import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // Module 10 (UX09) : règles d'accessibilité en warnings (dette visible,
    // pas bloquante tant que l'audit WCAG complet n'est pas fait).
    rules: Object.fromEntries(
      Object.keys(jsxA11y.configs.recommended.rules).map((rule) => [rule, "warn"]),
    ),
  },
  {
    // React Compiler strict rules: downgraded to warnings for now. The
    // flagged patterns (setState in effects for dialog form sync, ref
    // mutation in the autosave loop, Math.random id in the mermaid view)
    // predate the compiler rules and work; they are tracked as debt and
    // fixed opportunistically, not by a big-bang rewrite of the editor.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
    },
  },
  { ignores: [".next/**", "node_modules/**", "src/generated/**"] },
];

export default eslintConfig;
