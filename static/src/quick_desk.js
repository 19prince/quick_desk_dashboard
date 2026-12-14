/** @odoo-module **/
import { Component, onWillStart, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { user } from "@web/core/user";
import { serializeDate } from "@web/core/l10n/dates";
import { formatCurrency } from "@web/core/currency";

const today = () => serializeDate(luxon.DateTime.local());
// payments and invoices carry a date, not a time: a window is "dated from N days ago up to today"
// a period is N calendar dates ending today: "Last 7 days" = today and the 6 before it
const firstOf = (dates) => serializeDate(luxon.DateTime.local().minus({ days: dates - 1 }));
const PERIODS = [[1, "Today"], [3, "Last 3 days"], [7, "Last 7 days"], [30, "Last 30 days"]];
// a function, so "today" is computed at each load and never goes stale across midnight
// the badge is a load-time count; the Pay Bills list recomputes the cutoff on click, so it is always current.
// Returning to Quick Desk (breadcrumb) reloads the badges. A tab left open can show a stale count: bills are
// paid or posted during the day, and the overdue cutoff moves at midnight.
const overdue = (moveType) => () => [
    ["move_type", "=", moveType],
    ["state", "=", "posted"],
    ["payment_state", "in", ["not_paid", "partial"]],
    ["invoice_date_due", "<", today()],
];

// Home page layout: every tile sits on a grid cell (c = column, r = row inside its lane).
// menu = the destination menu xmlid(s), first visible wins: the tile shows only if the user can see that menu, and opens its action.
// Menu xmlids verified on live 18.0 Enterprise databases and the Odoo 18 source (2026-12-09).
// action = an xmlid to open instead, for destinations with no menu of their own; always from the same module as its menu.
// img = own icon in static/img (else the app's icon); badge = [model, domain, label].
const CW = 128, RH = 128; // one grid cell; a tile's icon centre is 44px below the cell top
const MAIN_W = 6 * CW, SIDE_X = MAIN_W + 16, SIDE_W = 2 * CW;
const INVOICES_MENU = "account.menu_action_move_out_invoice_type";

const LANES = [
    {
        name: "Vendors",
        rows: 2,
        tiles: [
            { id: "po", c: 0, r: 0, label: "Purchase Orders", menu: "purchase.menu_purchase_rfq",
              badge: ["purchase.order", [["state", "in", ["draft", "sent"]]], "to confirm"] },
            { id: "receipts", c: 2, r: 0, label: "Receipts", img: "receipts", menu: "stock.in_picking",
              badge: ["stock.picking", [["picking_type_code", "=", "incoming"], ["state", "=", "assigned"]], "ready"] },
            { id: "bills", c: 4, r: 0, label: "Vendor Bills", img: "vendor_bills", menu: "account.menu_action_move_in_invoice_type",
              badge: ["account.move", [["move_type", "=", "in_invoice"], ["state", "=", "draft"]], "draft"] },
            { id: "taxes", c: 5, r: 0, label: "Taxes", img: "taxes", menu: "account.menu_action_tax_form" },
            { id: "pay_bills", c: 5, r: 1, label: "Pay Bills", img: "pay_bills", menu: "account.menu_action_move_in_invoice_type",
              list: "account.view_in_invoice_bill_tree", badge: ["account.move", overdue("in_invoice"), "overdue"] },
        ],
    },
    {
        name: "Customers",
        rows: 3,
        tiles: [
            { id: "orders", c: 0, r: 0, label: "Sales Orders", menu: "sale.menu_sale_order",
              badge: ["sale.order", [["invoice_status", "=", "to invoice"]], "to invoice"] },
            { id: "deliveries", c: 2, r: 0, label: "Delivery Orders", img: "delivery_orders", menu: "stock.out_picking",
              badge: ["stock.picking", [["picking_type_code", "=", "outgoing"], ["state", "=", "assigned"]], "ready"] },
            { id: "providers", c: 3, r: 0, label: "Online Payments", menu: ["account_payment.payment_provider_menu", "sale.payment_provider_menu"] },
            { id: "pos", c: 4, r: 0, label: "Point of Sale Orders", menu: "point_of_sale.menu_point_ofsale" },
            { id: "quotes", c: 0, r: 1, label: "Quotations", img: "quotations", menu: "sale.menu_sale_quotations",
              badge: ["sale.order", [["state", "in", ["draft", "sent"]]], "open"] },
            { id: "invoices", c: 1, r: 1, label: "Invoices", menu: INVOICES_MENU,
              badge: ["account.move", overdue("out_invoice"), "overdue"] },
            { id: "payments", c: 4, r: 1, label: "Payments", img: "payments", menu: "account.menu_action_account_payments_receivable" },
            // no menu of its own: shown to whoever sees Partner Ledger (same module, same report access)
            { id: "statements", c: 3, r: 2, label: "Statements", menu: "account_reports.menu_action_account_report_partner_ledger",
              action: "account_reports.action_account_report_customer_statement" },
            { id: "credit_notes", c: 5, r: 2, label: "Credit Notes", img: "credit_notes", menu: "account.menu_action_move_out_refund_type" },
        ],
    },
    {
        name: "Employees",
        rows: 1,
        tiles: [
            { id: "payroll", c: 0, r: 0, label: "Payroll", menu: "hr_payroll.menu_hr_payroll_employee_payslips" },
            { id: "timesheets", c: 1, r: 0, label: "Timesheets", menu: "hr_timesheet.timesheet_menu_activity_all" },
            { id: "pay_run", c: 2, r: 0, label: "Pay Employees", menu: "hr_payroll.menu_hr_payslip_run" },
            { id: "expenses", c: 4, r: 0, label: "Expenses", menu: "hr_expense.menu_hr_expense_report",
              badge: ["hr.expense.sheet", [["state", "=", "submit"]], "to approve"] },
            { id: "employees", c: 5, r: 0, label: "Employees", menu: "hr.menu_hr_employee_user" },
        ],
    },
];

// Fixed rows: Banking starts on row 3 so Payments → Bank is one straight arrow (Vendors is always there when Accounting is).
const SIDEBAR = [
    {
        name: "Company",
        y0: 0,
        rows: 3,
        tiles: [
            { id: "coa", c: 6.17, r: 0.12, label: "Chart of Accounts", img: "chart_of_accounts", menu: "account.menu_action_account_form" },
            { id: "inventory", c: 7.08, r: 0.12, label: "Inventory", menu: "stock.stock_picking_type_menu" },
            { id: "products", c: 6.17, r: 1.06, label: "Products", img: "products", menu: "sale.menu_product_template_action" },
            { id: "adjustments", c: 7.08, r: 1.06, label: "Physical Inventory", menu: "stock.menu_action_inventory_tree" },
            { id: "calendar", c: 6.17, r: 2, label: "Calendar", menu: "calendar.calendar_event_menu" },
            { id: "insights", c: 7.08, r: 2, label: "Insights", menu: "spreadsheet_dashboard.spreadsheet_dashboard_menu_dashboard" },
        ],
    },
    {
        name: "Banking",
        y0: 3,
        rows: 1,
        tiles: [
            { id: "bank", c: 6.17, r: 0, label: "Bank & Cards", img: "bank", menu: "account.menu_board_journal_1",
              badge: ["account.bank.statement.line", [["is_reconciled", "=", false]], "to reconcile"] },
            { id: "reconcile", c: 7.08, r: 0, label: "Match Invoices & Payments", menu: "account_accountant.menu_account_reconcile" },
            // named for what it opens (journal item matching), not "Reconcile": bank matching is under Bank & Cards
        ],
    },
];

// [from, to, bend]: straight when the two tiles share a row or column; "hv" = across then up/down, "vh" = up/down then across.
const ARROWS = [
    ["po", "receipts"], ["receipts", "bills"], ["bills", "pay_bills", "vh"],
    ["quotes", "orders"], ["quotes", "invoices"], ["orders", "invoices", "hv"], ["orders", "deliveries"], ["orders", "po"],
    ["invoices", "payments"], ["payments", "bank"],
    ["pos", "payments"], ["statements", "payments", "vh"],
    ["timesheets", "invoices"], ["timesheets", "pay_run"],
];

// SVG path between two icon centres; the 12px end gap leaves room for the arrowhead.
function arrowPath(a, b, bend) {
    const right = b.x > a.x, down = b.y > a.y;
    const h = (p, toRight, gap) => [p.x + (toRight ? 1 : -1) * (34 + gap), p.y];
    const v = (p, toBottom, gap) => [p.x, toBottom ? p.y + 64 + gap : p.y - 30 - gap];
    if (bend === "hv") return `M${h(a, right, 0)}H${b.x}V${v(b, !down, 12)[1]}`;
    if (bend === "vh") return `M${v(a, down, 0)}V${b.y}H${h(b, !right, 12)[0]}`;
    return Math.abs(a.y - b.y) < 1 ? `M${h(a, right, 0)}L${h(b, !right, 12)}` : `M${v(a, down, 0)}L${v(b, !down, 12)}`;
}

// Lanes with no visible tile are dropped and the lanes below move up.
// menuOf(xmlids) = the first of those menus the user can see, or undefined.
export function buildLayout(menuOf) {
    const tiles = {}, lanes = [];
    const add = (lane, x, w, y0) => {
        const kept = lane.tiles.map((t) => ({ ...t, menu: menuOf(t.menu) })).filter((t) => t.menu);
        for (const t of kept) {
            tiles[t.id] = { ...t, x: t.c * CW + CW / 2, y: (y0 + t.r) * RH + 44, count: 0 };
        }
        if (kept.length) {
            lanes.push({ name: lane.name, style: `left:${x}px;top:${y0 * RH + 8}px;width:${w}px;height:${lane.rows * RH - 16}px` });
        }
        return kept.length;
    };
    let rows = 0;
    for (const lane of LANES) {
        if (add(lane, 0, MAIN_W, rows)) rows += lane.rows;
    }
    for (const lane of SIDEBAR) add(lane, SIDE_X, SIDE_W, lane.y0);
    return {
        lanes,
        tiles: Object.values(tiles),
        arrows: ARROWS.filter(([a, b]) => tiles[a] && tiles[b]).map(([a, b, bend]) => arrowPath(tiles[a], tiles[b], bend)),
        canvasStyle: `width:${SIDE_X + SIDE_W}px;height:${Math.max(rows, 6) * RH}px`,
        snapshotStyle: `left:${SIDE_X}px;top:${4 * RH + 8}px;width:${SIDE_W}px;min-height:${2 * RH - 16}px`,
    };
}

export class QuickDesk extends Component {
    static template = "quick_desk_dashboard.QuickDesk";
    static props = ["*"];

    setup() {
        this.action = useService("action");
        this.notification = useService("notification");
        this.isSystem = user.isSystem;
        const orm = (this.orm = useService("orm"));
        const company = useService("company");
        // the menus this user can see, already filtered by the server: the same list the navbar is built from
        const menus = useService("menu");
        const visible = Object.fromEntries(menus.getAll().filter((m) => m.xmlid).map((m) => [m.xmlid, m]));
        const menuOf = (ids) => visible[[].concat(ids).find((id) => visible[id])];
        this.hasAccounting = Boolean(menuOf(INVOICES_MENU));
        this.periods = PERIODS;
        this.report = useState({ days: 2, rows: [] });

        onWillStart(async () => {
            if (!this.isSystem) {
                return;
            }
            Object.assign(this, buildLayout(menuOf));
            this.isEmpty = !this.tiles.length && !this.hasAccounting;
            for (const t of this.tiles) {
                t.icon = t.img
                    ? `/quick_desk_dashboard/static/img/${t.img}.svg`
                    : menus.getMenu(t.menu.appID)?.webIconData || "/web/static/img/default_icon_app.png";
                t.style = `left:${t.x - 56}px;top:${t.y - 32}px`;
            }
            await Promise.all([
                this.hasAccounting &&
                    orm.read("res.company", [company.currentCompany.id], ["currency_id", "name"]).then(([c]) => {
                        this.currencyId = c.currency_id[0];
                        this.companyId = c.id;
                        this.companyName = c.name;
                        return this.loadReport(1);
                    }).catch(() => (this.report.error = true)),
                ...this.tiles
                    .filter((t) => t.badge)
                    .map(async (t) => {
                        try {
                            t.count = await orm.searchCount(t.badge[0], typeof t.badge[1] === "function" ? t.badge[1]() : t.badge[1]);
                        } catch {
                            // ponytail: a count is decoration; a missing field or ACL just hides the badge
                        }
                    }),
            ]);
        });
    }

    // Snapshot fails on its own ("unavailable", never zero) and only the latest period choice is shown
    async loadReport(days) {
        const call = (this.lastCall = {});
        Object.assign(this.report, { days, loading: true });
        let rows = [], error = false;
        try {
            rows = await this.reportRows(days);
        } catch {
            error = true;
        }
        if (call === this.lastCall) {
            Object.assign(this.report, { rows, error, loading: false });
        }
    }

    async reportRows(days) {
        const since = firstOf(days);
        const until = today();
        const sum = async (model, domain, field) => {
            const [group] = await this.orm.readGroup(model, domain, [`${field}:sum`], []);
            return { total: group?.[field] || 0, count: group?.__count || 0 };
        };
        // one company only: sums are in its currency, never mixed across companies
        const mine = ["company_id", "=", this.companyId];
        const open = [mine, ["parent_state", "=", "posted"], ["reconciled", "=", false]];
        const posted = [mine, ["state", "=", "posted"], ["invoice_date", ">=", since], ["invoice_date", "<=", until]];
        // received = registered (in_process, waiting on the bank match) or matched (paid); not draft/canceled/rejected
        const [cash, ar, ap, invoiced, billed] = await Promise.all([
            sum("account.payment", [mine, ["payment_type", "=", "inbound"], ["partner_type", "=", "customer"],
                ["state", "in", ["in_process", "paid"]], ["date", ">=", since], ["date", "<=", until]], "amount_company_currency_signed"),
            sum("account.move.line", [["account_id.account_type", "=", "asset_receivable"], ...open], "amount_residual"),
            sum("account.move.line", [["account_id.account_type", "=", "liability_payable"], ...open], "amount_residual"),
            sum("account.move", [["move_type", "=", "out_invoice"], ...posted], "amount_total_signed"),
            sum("account.move", [["move_type", "=", "in_invoice"], ...posted], "amount_total_signed"),
        ]);
        const money = (amount) => formatCurrency(amount, this.currencyId);
        // payments = registered in the period; A/R and A/P = open balance now, with the period's invoicing as a side note
        const pending = "A registered payment may not lower this until it is matched to the bank.";
        return [
            { label: "Customer Payments", action: "account.action_account_payments",
              value: money(cash.total), note: `${cash.count} registered`,
              hint: "Customer payments registered in this period, including ones still waiting on the bank match." },
            { label: "Receivables (A/R)", action: "account.action_move_out_invoice_type",
              value: money(ar.total), note: `open now · ${money(invoiced.total)} invoiced`,
              hint: `Open customer balance today; invoiced = posted invoices in this period. ${pending}` },
            { label: "Payables (A/P)", action: "account.action_move_in_invoice_type",
              value: money(-ap.total), note: `open now · ${money(-billed.total)} billed`,
              hint: `Open vendor balance today; billed = posted bills in this period. ${pending}` },
        ];
    }

    // list = open exactly the records the badge counts, in that list view (so the click matches the number);
    // action = an xmlid (Statements, Snapshot rows); otherwise whatever the tile's menu opens.
    async open(tile) {
        const target = tile.list
            ? { type: "ir.actions.act_window", name: tile.label, res_model: tile.badge[0], domain: tile.badge[1](),
                views: [[false, "list"], [false, "form"]], context: { list_view_ref: tile.list, default_move_type: "in_invoice" } }
            : tile.action || tile.menu.actionID;
        try {
            await this.action.doAction(target);
        } catch {
            this.notification.add(`${tile.label} isn't available for your access rights.`, { type: "warning" });
        }
    }
}

registry.category("actions").add("quick_desk_dashboard.main", QuickDesk);
