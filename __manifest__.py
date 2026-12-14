{
    "name": "Odoo Quick Desk Dashboard",
    "summary": "One home page for admins: the money flow across Sales, Purchase, Inventory and Accounting.",
    "description": """
Odoo Quick Desk Dashboard (QDD)
===============================
One screen that maps the business flow (Quote, Order, Invoice, Payment, Bank and
Purchase, Receipt, Bill, Pay) with each app's icon and a live count of what is
waiting. Tiles open the normal Odoo screens. A tile shows only when its
screen is in the user's own menus. Menu is visible to Settings administrators only.
""",
    "version": "18.0.1.3.9",
    "category": "Productivity",
    "license": "LGPL-3",
    "author": "19 Prince",
    "website": "https://19prince.com",
    "depends": ["web"],
    "data": [
        "views/menu.xml",
    ],
    "assets": {
        "web.assets_backend": [
            "quick_desk_dashboard/static/src/**/*",
        ],
    },
    "installable": True,
    "application": True,
}
