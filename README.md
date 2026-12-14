# Odoo Quick Desk Dashboard

One home page that shows how money moves through your Odoo database: quote, order, invoice, payment, bank on the sales side, and purchase order, receipt, bill, payment on the vendor side. Each step is a tile with a live count of what is waiting. Click a tile and you land on that screen in Odoo.

If you moved to Odoo from QuickBooks Desktop and miss its home page, this is for you.

![Quick Desk on Odoo 19 with demo data](static/description/screenshot.png)

## What you get

- **A flow map.** Tiles for Vendors, Customers, Employees, Company and Banking, joined by arrows in the order the work happens.
- **Live counts.** Each count is the work waiting at that step: open quotations, purchase orders to confirm, sales orders to invoice, receipts and deliveries ready, draft vendor bills, overdue invoices and bills, bank lines to reconcile, expenses to approve.
- **Click-through that matches.** Pay Bills opens exactly the overdue bills its badge counts. The other tiles open the same screen as their Odoo menu.
- **Snapshot.** Customer payments, receivables and payables for Today or the last 3, 7 or 30 days, for the current company, in its currency.
- **Respects access rights.** A tile appears only when its screen is in the user's own menus. Apps you have not installed simply leave their tiles out, and empty lanes close up.

## Requirements

- Odoo 18 or Odoo 19. Tested on Enterprise; on Community the Enterprise-only tiles are simply left out. Use the branch that matches your version: `18.0` or `19.0`.
- Depends on `web` only. Tiles for Sales, Purchase, Inventory, Accounting, Point of Sale, Timesheets, Payroll, Expenses and Employees show up when those apps are installed. Some tiles (Statements, Match Invoices & Payments, Payroll) are Enterprise-only.
- The Quick Desk menu is for Settings administrators. Other users don't see it, and opening its URL shows a short notice instead of the dashboard.

## Install

1. Clone the branch for your Odoo version into a folder on your addons path. The folder must be named `quick_desk_dashboard`:
   ```
   git clone -b 19.0 https://github.com/19prince/quick_desk_dashboard.git quick_desk_dashboard
   ```
2. Restart Odoo, go to **Apps**, choose **Update Apps List**, then install **Odoo Quick Desk Dashboard**.
3. Open **Quick Desk** from the main menu, or go to `/odoo/quick-desk`.

On Odoo.sh, commit the folder to your repository and install it from Apps on the build.

## Customizing the layout

The layout is plain data at the top of `static/src/quick_desk.js`: `LANES` and `SIDEBAR` place the tiles on a grid, and `ARROWS` connects them. Each tile names the Odoo menu it opens, so it inherits that menu's access rules.

Run the logic checks with Node, no Odoo needed:

```
node tests/check_quick_desk.mjs
```

## License and credits

LGPL-3. Built by [19 Prince](https://19prince.com), a marketing agency for companies that run on Odoo. Issues and pull requests are welcome.

QuickBooks is a trademark of Intuit Inc. This project is not affiliated with or endorsed by Intuit.
