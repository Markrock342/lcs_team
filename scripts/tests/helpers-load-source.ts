import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const ts = require("typescript") as typeof import("typescript");
// Run the actual source with isolated infrastructure, never a production pool.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadSource(path: string, mocks: Record<string, unknown>, globals: Record<string, unknown> = {}): Record<string, any> {
    const filename = fileURLToPath(new URL(`../../${path}`, import.meta.url));
    const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const record = { exports: {} };
    new Function("require", "module", "exports", ...Object.keys(globals), code)((id: string) => {
        if (id in mocks)
            return mocks[id];
        if (!id.startsWith("@/") && !id.startsWith("."))
            return require(id);
        throw new Error(`Unexpected dependency ${id}`);
    }, record, record.exports, ...Object.values(globals));
    return record.exports;
}

/** โมดูลที่ไม่แตะเครือข่ายหรือ DB ใช้ของจริงในเทสได้ */
export function pureModules(): Record<string, unknown> {
    const permissions = loadSource("src/lib/permissions.ts", {});
    const githubUrl = loadSource("src/lib/github-url.ts", {});
    const thaiDate = loadSource("src/lib/thai-date.ts", {});
    const bahtText = loadSource("src/lib/baht-text.ts", {});
    const amount = loadSource("src/lib/finance/amount.ts", {});
    const financePayload = loadSource("src/lib/finance/payload.ts", { "@/lib/baht-text": bahtText, "@/lib/thai-date": thaiDate, "./amount": amount });
    return {
        "@/lib/finance/amount": amount,
        "@/lib/finance/payload": financePayload,
        "@/lib/finance/records": loadSource("src/lib/finance/records.ts", { "./payload": financePayload, "./amount": amount }),
        "@/lib/permissions": permissions,
        "@/lib/neon/columns": loadSource("src/lib/neon/columns.ts", { "@/lib/permissions": permissions }),
        "@/lib/internal-link": loadSource("src/lib/internal-link.ts", {}),
        "@/lib/neon/normalize": loadSource("src/lib/neon/normalize.ts", {}),
        "@/lib/tasks/payload": loadSource("src/lib/tasks/payload.ts", { "@/lib/task-schedule": loadSource("src/lib/task-schedule.ts", {}) }),
        "@/lib/github-url": githubUrl,
        "@/lib/clients/payload": loadSource("src/lib/clients/payload.ts", { "@/lib/github-url": githubUrl }),
        "@/lib/thai-date": thaiDate,
        "@/lib/chat/payload": loadSource("src/lib/chat/payload.ts", {}),
    };
}
