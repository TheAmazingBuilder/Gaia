import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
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
