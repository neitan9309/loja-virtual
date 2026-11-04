// ======================================================
// src/controllers/homeBannerController.js
// ======================================================
const { HomeBanner } = require('../models');

const homeBannerController = {
    // ==================================================
    // ROTAS PÚBLICAS
    // ==================================================
    async listActive(req, res) {
        try {
            const banners = await HomeBanner.findActive();
            res.json(banners);
        } catch (error) {
            console.error('Erro ao listar banners:', error);
            res.status(500).json({ error: 'Erro ao buscar banners' });
        }
    },

    // ==================================================
    // ROTAS ADMIN
    // ==================================================
    async adminList(req, res) {
        try {
            const banners = await HomeBanner.findAll();
            res.json(banners);
        } catch (error) {
            console.error('Erro ao listar banners (admin):', error);
            res.status(500).json({ error: 'Erro ao listar banners' });
        }
    },

    async adminCreate(req, res) {
        try {
            const { title, image_url } = req.body;
            if (!title || !image_url) {
                return res.status(400).json({ error: 'Título e Imagem são obrigatórios' });
            }
            // O model já cuida de `image_url_mobile` se vier no req.body
            const banner = await HomeBanner.create(req.body);
            res.status(201).json(banner);
        } catch (error) {
            console.error('Erro ao criar banner:', error);
            res.status(500).json({ error: 'Erro ao criar banner' });
        }
    },

    async adminUpdate(req, res) {
        try {
            const { id } = req.params;
            if (isNaN(id)) return res.status(400).json({ error: 'ID inválido' });

            const banner = await HomeBanner.update(id, req.body);
            if (!banner) return res.status(404).json({ error: 'Banner não encontrado' });

            res.json(banner);
        } catch (error) {
            console.error('Erro ao atualizar banner:', error);
            res.status(500).json({ error: 'Erro ao atualizar banner' });
        }
    },

    async adminDelete(req, res) {
        try {
            const { id } = req.params;
            if (isNaN(id)) return res.status(400).json({ error: 'ID inválido' });

            const result = await HomeBanner.delete(id);
            if (!result) return res.status(404).json({ error: 'Banner não encontrado' });

            res.status(204).send();
        } catch (error) {
            console.error('Erro ao deletar banner:', error);
            res.status(500).json({ error: 'Erro ao deletar banner' });
        }
    },
};

module.exports = homeBannerController;