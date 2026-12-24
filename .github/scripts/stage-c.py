#!/usr/bin/env python3
"""Stage C, run once: group the loose files in src/services and src/hooks into
folders, repoint every import, and add the rule that keeps them grouped."""
import os
import re
import subprocess

GROUPS = {
    "services": {
        "ui": "backStack balanceVisibility confirm motionPref motionTimings sheetKeys toast",
        "app": "crashReportMath crashReporting feedback feedbackModel guestMode "
        "legalContent settingsInfo settingsInteractions settingsViews",
        "home": "dashboardOrder dashboardPreferences homeFilterChips transactionClients "
        "transactionFieldCheck transactionFilterSummary transactionFormRules "
        "transactionList",
        "dates": "dates dateRanges periodRange",
        "data": "undo",
    },
    "hooks": {
        "analytics": "useAnalyticsEntrance useInsightsEntrance",
        "cash": "useCashEventActions useCashEventFilters useCashEventForm "
        "useCashExport useCashLists useCashReports useFields",
        "categories": "useBudgets useBudgetsEntrance useCategoriesEntrance "
        "useCategoryForm",
        "data": "useCloudSync useDataHandlers useLedger useRecurringAutoAdd "
        "useReminderSync useUndoDelete",
        "home": "useBalanceVisibility useFlip useHomeListMotion "
        "useTransactionFilters useTransactionSheet",
        "planner": "useForecast useRecurringEntrance",
        "settings": "useCloudBackups useHelpProgress",
        "shared": "useAppNavigation useBackClose useCountUp useSheetLifecycle "
        "useStableCallback useToday",
    },
}

RULE = r'''
// A new file in services or hooks belongs in a folder, named for its area.
describe("services and hooks", () => {
  it("have no loose files", () => {
    const loose = Object.keys(sources).filter(path =>
      /^\.\/(services|hooks)\/[^/]+$/.test(path)
    );
    expect(loose).toEqual([]);
  });
});
'''


def walk(top):
    for folder, _, names in os.walk(top):
        for name in names:
            yield os.path.join(folder, name).replace(os.sep, "/")


def read(path):
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)


def plan():
    moved = {}
    for top, folders in GROUPS.items():
        for folder, names in folders.items():
            for name in names.split():
                found = False
                for end in (".ts", ".tsx", ".test.ts", ".test.tsx"):
                    source = f"src/{top}/{name}{end}"
                    if os.path.exists(source):
                        target = f"src/{top}/{folder}/{name}{end}"
                        if os.path.exists(target):
                            raise SystemExit(f"Stopped, nothing changed: {target} exists")
                        moved[source] = target
                        found = True
                if not found:
                    raise SystemExit(f"Stopped, nothing changed: {name} not found")
    return moved


def main():
    moved = plan()
    before = {path: read(path) for path in walk("src") if re.search(r"\.tsx?$", path)}
    changed = []

    for path, text in before.items():
        new_path = moved.get(path, path)

        def relative(target):
            rel = os.path.relpath(target, os.path.dirname(new_path)).replace(os.sep, "/")
            return rel if rel.startswith(".") else "./" + rel

        def repoint(match):
            base = os.path.normpath(os.path.join(os.path.dirname(path), match.group(1)))
            base = base.replace(os.sep, "/")
            for end in (".ts", ".tsx"):
                found = base + end
                if found in before:
                    if path not in moved and found not in moved:
                        return match.group(0)
                    return f'"{relative(moved.get(found, found)[: -len(end)])}"'
            # other files a moved file reads, such as a stylesheet
            if path in moved and os.path.isfile(base):
                return f'"{relative(base)}"'
            return match.group(0)

        result = re.sub(r'"(\.{1,2}/[^"\n]*)"', repoint, text)
        if new_path != path:
            os.makedirs(os.path.dirname(new_path), exist_ok=True)
            os.remove(path)
        if new_path != path or result != text:
            write(new_path, result)
            changed.append(new_path)

    test = "src/architecture.test.ts"
    write(test, read(test) + RULE)

    for extra in ("vite.config.ts", "ARCHITECTURE.md"):
        text = read(extra)
        for old, new in moved.items():
            text = text.replace(old, new)
            old_stem = old[len("src/"):].rsplit(".", 1)[0]
            new_stem = new[len("src/"):].rsplit(".", 1)[0]
            text = re.sub(rf"\b{re.escape(old_stem)}\b", new_stem, text)
        write(extra, text)

    doc = "ARCHITECTURE.md"
    write(
        doc,
        read(doc).replace(
            "- `services/cloud`:",
            "- `services/ui`: toasts, confirm dialog, back button and motion settings.\n"
            "- `services/app`: crash and problem reports, guest mode, legal and settings text.\n"
            "- `services/home`: dashboard order and the transaction list and form rules.\n"
            "- `services/dates`: dates and date ranges.\n"
            "- `services/cloud`:",
        ).replace(
            "## Folders in components",
            "Files in `hooks` sit in a folder named for their area.\n\n"
            "## Folders in components",
        ),
    )

    subprocess.run(
        ["npx", "prettier", "--write", *changed, test, doc, "vite.config.ts"], check=True
    )
    print(f"Moved {len(moved)} files, updated {len(changed)} source files.")


if __name__ == "__main__":
    main()
