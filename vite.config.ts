import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  server: {
    host: "0.0.0.0"
  },
  build: {
    rollupOptions: {
      // The legal pages are published with the web app, at /privacy.html and so on.
      input: {
        main: "index.html",
        privacy: "privacy.html",
        terms: "terms.html",
        cookies: "cookies.html",
        refunds: "refunds.html"
      },
      output: {
        // Libraries that rarely change get their own files, so the main file
        // holds only the app. Only exact package folders are matched, and
        // the lazy PDF and chart libraries keep their own chunks.
        manualChunks(id: string) {
          if (
            id.includes("/node_modules/react/") ||
            id.includes("/node_modules/react-dom/") ||
            id.includes("/node_modules/scheduler/")
          ) {
            return "react";
          }

          if (id.includes("/node_modules/@supabase/")) return "supabase";

          return undefined;
        }
      }
    }
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "supabase/functions/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/{services,hooks,components}/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.ts", "src/**/*.test.tsx"],
      reporter: ["text-summary", "lcov"],
      // Coverage targets. The build fails if a file drops below its target.
      // Money, saved-data and backup code is held to a high bar because a
      // bug there changes people's figures. Hooks and screens have a floor
      // for the folder as a whole, set just under today's figure. It stops
      // coverage falling; raise it as tests are added.
      thresholds: {
        "src/hooks/**/*.{ts,tsx}": {
          lines: 73,
          functions: 63,
          statements: 68,
          branches: 53
        },
        "src/components/**/*.{ts,tsx}": {
          lines: 55,
          functions: 38,
          statements: 53,
          branches: 43
        },
        "src/services/money/money.ts": {
          lines: 95,
          functions: 95,
          statements: 95,
          branches: 85
        },
        "src/services/data/ledgerFormat.ts": {
          lines: 90,
          functions: 90,
          statements: 90,
          branches: 75
        },
        "src/services/money/totals.ts": {
          lines: 90,
          functions: 90,
          statements: 90,
          branches: 75
        },
        "src/services/cash/eventCategories.ts": {
          lines: 85,
          functions: 85,
          statements: 85,
          branches: 70
        },
        "src/services/data/dataMerge.ts": {
          lines: 80,
          functions: 80,
          statements: 80,
          branches: 65
        },
        "src/services/data/recordMerge.ts": {
          lines: 80,
          functions: 80,
          statements: 80,
          branches: 65
        },
        "src/services/saving/storage.ts": {
          lines: 85,
          functions: 80,
          statements: 85,
          branches: 85
        },
        // Sign-in and account deletion need a device, so this is a floor that
        // stops coverage falling, not a target. Raise it as tests are added.
        "src/services/data/migratingStore.ts": {
          lines: 95,
          functions: 95,
          statements: 95,
          branches: 85
        },
        "src/services/cloud/cloudAuth.ts": {
          lines: 60,
          functions: 45,
          statements: 60,
          branches: 70
        },
        "src/services/cloud/cloudStored.ts": {
          lines: 60,
          functions: 45,
          statements: 60,
          branches: 70
        },
        "src/services/cloud/cloudLedger.ts": {
          lines: 60,
          functions: 45,
          statements: 60,
          branches: 70
        },
        "src/services/cloud/cloudBackups.ts": {
          lines: 60,
          functions: 45,
          statements: 60,
          branches: 70
        },
        "src/services/cloud/cloudAccount.ts": {
          lines: 60,
          functions: 45,
          statements: 60,
          branches: 70
        },
        "src/services/cloud/syncRules.ts": {
          lines: 95,
          functions: 95,
          statements: 95,
          branches: 90
        },
        "src/services/data/restoreSafety.ts": {
          lines: 95,
          functions: 95,
          statements: 95,
          branches: 90
        },
        "src/services/data/restore.ts": {
          lines: 80,
          functions: 80,
          statements: 80,
          branches: 65
        },
        "src/services/data/restoreChecks.ts": {
          lines: 80,
          functions: 80,
          statements: 80,
          branches: 65
        }
      }
    }
  }
});
