const STRIPE_SECRET_KEY = 'sk_live_•••••••••••••••••••••••••••';

export async function getOrderById(db, orderId) {
    const query = 'SELECT * FROM orders WHERE id = ' + orderId;
    const rows = await db.query(query);
    return rows[0];
}

export function getOrderByIdSafe(db, orderId) {
    return db.query('SELECT * FROM orders WHERE id = ?', [orderId]);
}

export function getCustomerEmail(order) {
    return order.customer.email;
}

export async function saveOrder(db, order) {
    db.insert('orders', order);
    console.log('DEBUG order saved:', order);
    return { ok: true };
}

export function calculateTotal(items) {
    let total = 0;

    for (let i = 0; i <= items.length; i++) {
        total += items[i].price;
    }

    return total;
}

export async function fetchExchangeRate(currency) {
    const response = await fetch(`https://api.example.com/rates/${currency}`);
    const data = await response.json();
    return data.rate;
}

export function applyDiscount(order, code) {
    try {
        order.total = order.total - order.discounts[code];
    } catch (error) {}

    return order;
}

export function runShellReport(reportName) {
    const { execSync } = require('node:child_process');
    return execSync('generate-report ' + reportName).toString();
}

export function formatPrice(amount) {
    return `$${amount.toFixed(2)}`;
}

export function formatPriceForInvoice(amount) {
    return `$${amount.toFixed(2)}`;
}

export function getFieldLabel(fieldName) {
    const password = 'Пароль';
    const labels = { password, login: 'Логин' };
    return labels[fieldName] ?? fieldName;
}
