// ======================================================
// src/models/HomeBanner.js
// ======================================================
const { pool } = require('../config/database');

const HomeBanner = {
    // ==================================================
    // LISTAR ATIVOS (público)
    // ==================================================
    async findActive() {
        const query = `
            SELECT id, title, subtitle, image_url, image_url_mobile, link, sort_order
            FROM home_banners
            WHERE is_active = TRUE
            ORDER BY sort_order ASC
        `;
        const result = await pool.query(query);
        return result.rows;
    },

    // ==================================================
    // LISTAR TODOS (admin)
    // ==================================================
    async findAll() {
        const query = `
            SELECT * FROM home_banners
            ORDER BY sort_order ASC, created_at DESC
        `;
        const result = await pool.query(query);
        return result.rows;
    },

    // ==================================================
    // BUSCAR POR ID
    // ==================================================
    async findById(id) {
        const result = await pool.query('SELECT * FROM home_banners WHERE id = $1', [id]);
        return result.rows[0] || null;
    },

    // ==================================================
    // CRIAR
    // ==================================================
    async create({ title, subtitle, image_url, image_url_mobile, link, sort_order, is_active }) {
        const query = `
            INSERT INTO home_banners (title, subtitle, image_url, image_url_mobile, link, sort_order, is_active)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        `;
        const result = await pool.query(query, [
            title,
            subtitle || null,
            image_url,
            image_url_mobile || null, // <-- NOVO
            link || null,
            sort_order || 0,
            is_active !== undefined ? is_active : true,
        ]);
        return result.rows[0];
    },

    // ==================================================
    // ATUALIZAR
    // ==================================================
    async update(id, data) {
        const allowedFields = ['title', 'subtitle', 'image_url', 'image_url_mobile', 'link', 'sort_order', 'is_active'];
        const fields = [];
        const values = [];
        let p = 1;

        for (const field of allowedFields) {
            if (data[field] !== undefined) {
                fields.push(`${field} = $${p}`);
                values.push(data[field]);
                p++;
            }
        }

        if (fields.length === 0) return null;

        values.push(id);
        const query = `
            UPDATE home_banners
            SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${p}
            RETURNING *
        `;
        const result = await pool.query(query, values);
        return result.rows[0] || null;
    },

    // ==================================================
    // DELETAR
    // ==================================================
    async delete(id) {
        const result = await pool.query('DELETE FROM home_banners WHERE id = $1 RETURNING id', [id]);
        return result.rows[0] || null;
    },
};

module.exports = HomeBanner;