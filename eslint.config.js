import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage", "android", "ios", "node_modules"] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,

      // Mistakes that cost real money in a finance app.
      eqeqeq: ["error", "always"],
      "no-alert": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "no-var": "error",
      "prefer-const": "error",

      // tsc already checks unused names; this keeps the "_name" escape hatch.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": [
        "warn",
        { fixStyle: "inline-type-imports" }
      ],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description", minimumDescriptionLength: 10 }
      ]
    }
  },

  {
    files: ["**/*.test.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" }
  },

  {
    files: ["*.config.{js,ts}"],
    languageOptions: { globals: globals.node }
  },

  // Layers and size. See ARCHITECTURE.md. Import loops are checked by
  // src/architecture.test.ts.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}"],
    rules: { "max-lines": ["error", 600] }
  },
  {
    // Already longer than 600 lines when the limit was added. Shrink these, and
    // take a file off the list once it fits. Never add to the list.
    files: [
      "src/components/{BudgetManager,CategorySheet,FinancialCalendar,Forecast}.tsx",
      "src/components/{RecurringEntries,TechText}.tsx",
      "src/services/{excel,forecast,helpContent,pdfDocuments,pdfWriter}.ts",
      "src/services/{restore,supabase}.ts"
    ],
    rules: { "max-lines": ["error", 1200] }
  },
  {
    files: ["src/services/**/*.{ts,tsx}"],
    ignores: ["src/services/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/components/**", "**/hooks/**", "**/App"],
              message: "A service must not import the screen. See ARCHITECTURE.md."
            }
          ]
        }
      ]
    }
  },

  {
    // Types may come from a component (they vanish when built). Code may not.
    files: ["src/hooks/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/components/**", "**/App"],
              allowTypeImports: true,
              message: "A hook must not import the screen. See ARCHITECTURE.md."
            }
          ]
        }
      ]
    }
  },

  // Must stay last: turns off style rules that Prettier handles.
  prettier
);
