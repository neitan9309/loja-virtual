// ======================================================
// src/controllers/clientController.js
// ======================================================
const { Client } = require('../models');

const clientController = {
    // ==================================================
    // LISTAR CLIENTES
    // ==================================================
    async list(req, res) {
        try {
            const clients = await Client.findAll({
                q: req.query.q || '',
                status: req.query.status || 'all',
            });
            res.json(clients);
        } catch (error) {
            console.error('Erro ao listar clientes:', error);
            res.status(500).json({ error: 'Erro ao listar clientes' });
        }
    },

    // ==================================================
    // BUSCAR DETALHES
    // ==================================================
    async getById(req, res) {
        try {
            const { id } = req.params;
            if (isNaN(id)) return res.status(400).json({ error: 'ID inválido' });

            const client = await Client.findByIdWithStats(id);
            if (!client) return res.status(404).json({ error: 'Cliente não encontrado' });

            res.json(client);
        } catch (error) {
            console.error('Erro ao buscar cliente:', error);
            res.status(500).json({ error: 'Erro ao buscar cliente' });
        }
    },

    // ==================================================
    // ALTERNAR STATUS
    // ==================================================
    async toggleActive(req, res) {
        try {
            const { id } = req.params;
            if (isNaN(id)) return res.status(400).json({ error: 'ID inválido' });

            const result = await Client.toggleActive(id);
            if (!result) return res.status(404).json({ error: 'Cliente não encontrado' });

            res.json({
                message: `Conta ${result.is_active ? 'ativada' : 'desativada'} com sucesso`,
                client: result,
            });
        } catch (error) {
            console.error('Erro ao alternar status:', error);
            res.status(500).json({ error: 'Erro ao alterar status' });
        }
    },
};

module.exports = clientController;