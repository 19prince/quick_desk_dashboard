// Run: node tests/check_quick_desk.mjs [path/to/quick_desk.js]
// No Odoo needed: strips imports, stubs owl/services, and checks the dashboard's layout, visibility, date and domain logic.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const path = process.argv[2] || new URL("../static/src/quick_desk.js", import.meta.url).pathname;
const src = readFileSync(path, "utf8")
    .replace(/^import .*$/gm, "")
    .replace(/^export /gm, "")
    .replace(/^registry\..*$/gm, "");
// each date is distinct ("D-6" = 6 days back), so a swapped or off-by-one boundary fails
let minusDays = null;
const dayAt = (off) => ({ off, minus: ({ days }) => ((minusDays = days), dayAt(off + days)) });
const stubs = {
    Component: class {}, onWillStart: () => {}, useState: (o) => o, registry: null, useService: null, user: {},
    luxon: { DateTime: { local: () => dayAt(0) } }, serializeDate: (d) => `D-${d.off}`, formatCurrency: (n) => "$" + n,
};
const { buildLayout, QuickDesk } = new Function(...Object.keys(stubs), src + "; return { buildLayout, QuickDesk };")(
    ...Object.values(stubs)
);

// a tile shows only when its menu is visible, and keeps that menu (to open its action)
const visible = { "sale.menu_sale_order": { actionID: 7 }, "sale.payment_provider_menu": { actionID: 9 } };
const menuOf = (ids) => visible[[].concat(ids).find((id) => visible[id])];
const layout = buildLayout(menuOf);
assert.deepEqual(layout.tiles.map((t) => t.id).sort(), ["orders", "providers"]);
assert.equal(layout.tiles.find((t) => t.id === "providers").menu.actionID, 9);
assert.deepEqual(layout.lanes.map((l) => l.name), ["Customers"]);
assert.equal(buildLayout(() => undefined).tiles.length, 0);

// F5a: a refused read shows "unavailable" (error), never zero rows
const desk = Object.assign(Object.create(QuickDesk.prototype), { report: { days: 1, rows: [] }, companyId: 1, currencyId: 1 });
const denied = async () => { throw new Error("denied"); };
desk.orm = { readGroup: denied, formattedReadGroup: denied };
await desk.loadReport(7);
assert.equal(desk.report.error, true);
assert.deepEqual(desk.report.rows, []);

// F5b: a slow older period choice can't overwrite a newer one
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
desk.reportRows = async (days) => { await wait(days === 7 ? 50 : 5); return [{ label: String(days) }]; };
await Promise.all([desk.loadReport(7), desk.loadReport(30)]);
assert.deepEqual(desk.report.rows, [{ label: "30" }]);
assert.equal(desk.report.days, 30);
// "Last 7 days" starts 6 days back (7 dates including today); "Today" starts 0 back
let domains = [];
desk.reportRows = QuickDesk.prototype.reportRows;
// payments get their own total and count, so a row wired to the wrong read (or a zero) fails
const groups = { "account.payment": ["amount_company_currency_signed", 1234, 3], "account.move.line": ["amount_residual", 5, 2],
                 "account.move": ["amount_total_signed", 7, 2] };
let ormCalls = [];
const group = (model, domain, key, method, a, b) => {
    domains.push(domain);
    ormCalls.push([method, model, a, b]);
    const [field, total, count] = groups[model];
    return [{ __count: count, [key(field)]: total }];
};
desk.orm = {
    readGroup: async (model, domain, fields, groupby) => group(model, domain, (f) => f, "readGroup", fields, groupby), // 18
    formattedReadGroup: async (model, domain, groupby, aggregates) =>
        group(model, domain, (f) => `${f}:sum`, "formattedReadGroup", groupby, aggregates), // 19
};
await desk.loadReport(7);
assert.equal(minusDays, 6);
// every dated read covers exactly D-6 through D-0, both ends inclusive
const window7 = (field) => domains.filter((d) => d.some((c) => c[0] === field));
assert.equal(window7("date").length, 1);
assert.equal(window7("invoice_date").length, 2);
for (const d of [...window7("date"), ...window7("invoice_date")]) {
    const f = d.find((c) => c[0] === "date" || c[0] === "invoice_date")[0];
    assert.deepEqual(d.filter((c) => c[0] === f).map((c) => c.slice(1)).sort(), [["<=", "D-0"], [">=", "D-6"]]);
}
assert.deepEqual(desk.report.rows[0], { ...desk.report.rows[0], value: "$1234", note: "3 registered" });
// Customer Payments = exactly inbound customer payments, registered or matched, in the window
assert.deepEqual(domains.find((d) => d.some((c) => c[0] === "payment_type")), [
    ["company_id", "=", 1], ["payment_type", "=", "inbound"], ["partner_type", "=", "customer"],
    ["state", "in", ["in_process", "paid"]], ["date", ">=", "D-6"], ["date", "<=", "D-0"],
]);
// each branch passes the arguments its own ORM expects (18: fields, groupby; 19: groupby, aggregates)
assert.equal(ormCalls.length, 5);
for (const [method, model, a, b] of ormCalls) {
    const sum = `${groups[model][0]}:sum`;
    assert.deepEqual(method === "readGroup" ? [a, b] : [b, a], method === "readGroup" ? [[sum], []] : [[sum, "__count"], []]);
}
domains = [];
await desk.loadReport(1);
assert.equal(minusDays, 0);
assert.equal(desk.report.loading, false);
// every Snapshot read is scoped to the current company
assert.ok(domains.every((d) => d.some((c) => c[0] === "company_id" && c[2] === 1)));
// Customer Payments counts registered payments still waiting on the bank match, not only matched ones
assert.ok(domains.some((d) => d.some((c) => c[0] === "state" && c[2].includes?.("in_process") && c[2].includes("paid"))));
// successful read keys reach the rows (not zeros)
assert.match(desk.report.rows[1].value, /5/);

// open(): list tile = badge domain; action override; menu action; a failing action becomes a notice
const opened = [], notes = [];
desk.action = { doAction: async (a) => { if (a === "bad") throw new Error("x"); opened.push(a); } };
desk.notification = { add: (m) => notes.push(m) };
const tile = (id) => [...buildLayout(() => ({ actionID: 42 })).tiles].find((t) => t.id === id);
await desk.open(tile("pay_bills"));
assert.equal(opened[0].res_model, "account.move");
// overdue = posted vendor bills, unpaid or partly paid, due strictly before today; nothing else
assert.deepEqual(opened[0].domain, [
    ["move_type", "=", "in_invoice"], ["state", "=", "posted"],
    ["payment_state", "in", ["not_paid", "partial"]], ["invoice_date_due", "<", "D-0"],
]);
await desk.open(tile("statements"));
assert.equal(opened[1], "account_reports.action_account_report_customer_statement");
await desk.open(tile("reconcile"));
assert.equal(opened[2], 42);
await desk.open({ label: "X", action: "bad" });
assert.equal(notes.length, 1);
console.log("ok");
