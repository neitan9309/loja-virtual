// ======================================================
// src/models/Client.js
// ======================================================
const { pool } = require('../config/database');

const Client = {
    // ==================================================
    // LISTAR CLIENTES COM ESTATÍSTICAS (admin)
    // ==================================================
    async findAll({ q = '', status = 'all' } = {}) {
        const conditions = ["u.role = 'customer'"];
        const params = [];
        let p = 1;

        if (q) {
            conditions.push(`(u.full_name ILIKE $${p} OR u.email ILIKE $${p} OR u.cpf ILIKE $${p})`);
            params.push(`%${q}%`);
            p++;
        }

        if (status === 'active') conditions.push('u.is_active = TRUE');
        else if (status === 'inactive') conditions.push('u.is_active = FALSE');

        const query = `
            SELECT
                u.id,
                u.full_name,
                u.email,
                u.phone,
                u.cpf,
                u.city,
                u.state,
                u.is_active,
                u.created_at,
                u.last_login_at,
                COALESCE(stats.orders_count, 0)::int AS orders_count,
                COALESCE(stats.total_spent, 0)::numeric(12,2) AS total_spent,
                COALESCE(stats.avg_ticket, 0)::numeric(12,2) AS avg_ticket,
                stats.last_order_at
            FROM users u
            LEFT JOIN LATERAL (
                SELECT
                    COUNT(o.id) AS orders_count,
                    SUM(o.total) AS total_spent,
                    AVG(o.total) AS avg_ticket,
                    MAX(o.created_at) AS last_order_at
                FROM orders o
                WHERE o.user_id = u.id AND o.status != 'cancelled'
            ) stats ON TRUE
            WHERE ${conditions.join(' AND ')}
            ORDER BY u.created_at DESC
        `;

        const result = await pool.query(query, params);
        return result.rows;
    },

    // ==================================================
    // BUSCAR DETALHES DE UM CLIENTE (admin)
    // ==================================================
    async findByIdWithStats(id) {
        const userQuery = `
            SELECT
                u.id, u.full_name, u.email, u.phone, u.cpf, u.birth_date, u.gender,
                u.cep, u.street, u.number, u.complement, u.neighborhood, u.city, u.state,
                u.role, u.is_active, u.email_verified, u.last_login_at, u.created_at,
                COALESCE(stats.orders_count, 0)::int AS orders_count,
                COALESCE(stats.total_spent, 0)::numeric(12,2) AS total_spent,
                COALESCE(stats.avg_ticket, 0)::numeric(12,2) AS avg_ticket,
                COALESCE(stats.cancelled_count, 0)::int AS cancelled_count
            FROM users u
            LEFT JOIN LATERAL (
                SELECT
                    COUNT(o.id) FILTER (WHERE o.status != 'cancelled') AS orders_count,
                    SUM(o.total) FILTER (WHERE o.status != 'cancelled') AS total_spent,
                    AVG(o.total) FILTER (WHERE o.status != 'cancelled') AS avg_ticket,
                    COUNT(o.id) FILTER (WHERE o.status = 'cancelled') AS cancelled_count
                FROM orders o
                WHERE o.user_id = u.id
            ) stats ON TRUE
            WHERE u.id = $1
        `;
        const userResult = await pool.query(userQuery, [id]);
        if (userResult.rows.length === 0) return null;

        const client = userResult.rows[0];

        // Busca últimos pedidos
        const ordersQuery = `
            SELECT
                o.id, o.status, o.total, o.payment_method, o.created_at,
                (SELECT COUNT(*) FROM order_items WHERE order_id = o.id)::int AS items_count,
                (SELECT product_name FROM order_items WHERE order_id = o.id LIMIT 1) AS first_item_name
            FROM orders o
            WHERE o.user_id = $1
            ORDER BY o.created_at DESC
            LIMIT 10
        `;
        const ordersResult = await pool.query(ordersQuery, [id]);
        client.recent_orders = ordersResult.rows;

        return client;
    },

    // ==================================================
    // ALTERNAR STATUS ATIVO/INATIVO (admin)
    // ==================================================
    async toggleActive(id) {
        const query = `
            UPDATE users
            SET is_active = NOT is_active, updated_at = CURRENT_TIMESTAMP
            WHERE id = $1 AND role = 'customer'
            RETURNING id, full_name, is_active
        `;
        const result = await pool.query(query, [id]);
        return result.rows[0] || null;
    },
};

module.exports = Client;