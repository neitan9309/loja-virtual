// ======================================================
// public/admin/js/modules/dashboard.js
// Carrega KPIs, top produtos e movimentações recentes
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast, CONFIG } = Admin;

    Admin.Dashboard = {
        async loadAll() {
            await Promise.all([
                this.loadKPIs(),
                this.loadTopProducts(),
                this.loadRecentMovements(),
            ]);
        },

        async loadKPIs() {
            try {
                const [total, inStock, lowStock, outOfStock] = await Promise.all([
                    API.get('/products/admin/stats?type=total&limit=1'),
                    API.get('/products/admin/stats?type=in_stock&limit=1'),
                    API.get('/products/admin/stats?type=low_stock&limit=1'),
                    API.get('/products/admin/stats?type=out_of_stock&limit=1'),
                ]);

                document.getElementById('kpiTotalProducts').textContent = total.pagination.total;
                document.getElementById('kpiTotalStock').textContent = (inStock.summary.total_items || 0).toLocaleString('pt-BR');
                document.getElementById('kpiLowStock').textContent = lowStock.pagination.total;
                document.getElementById('kpiOutOfStock').textContent = outOfStock.pagination.total;
            } catch (error) {
                console.error('Erro ao carregar KPIs:', error);
                Toast.error('Erro ao carregar indicadores');
            }
        },

        async loadTopProducts() {
            const container = document.getElementById('topProductsList');
            if (!container) return;

            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const data = await API.get('/products/admin/top-sellers?limit=5');
                const products = data.products || [];

                if (products.length === 0) {
                    container.innerHTML = '<p class="table-empty">Nenhum produto vendido ainda.</p>';
                    return;
                }

                container.innerHTML = `<div class="ranking-list">${products.map((p, i) => {
                    const positionClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
                    return `
                        <div class="ranking-item" data-product-id="${p.id}">
                            <div class="ranking-position ${positionClass}">${i + 1}</div>
                            <div class="ranking-info">
                                <div class="ranking-name">${Utils.escapeHtml(p.name)}</div>
                                <div class="ranking-meta">${Utils.buildCategoryBreadcrumb(p)} · ${p.sales_count || 0} vendas</div>
                            </div>
                            <div class="ranking-value">${Utils.formatPrice(p.price)}</div>
                        </div>
                    `;
                }).join('')}</div>`;
            } catch (error) {
                console.error(error);
                container.innerHTML = '<p class="table-empty">Erro ao carregar ranking.</p>';
            }
        },

        async loadRecentMovements() {
            const container = document.getElementById('recentMovementsList');
            if (!container) return;

            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div>';

            try {
                const movements = await API.get(`/inventory/movements/recent?limit=${CONFIG.recentLimit}`);

                if (!movements || movements.length === 0) {
                    container.innerHTML = '<p class="table-empty">Nenhuma movimentação registrada ainda.</p>';
                    return;
                }

                const iconMap = { in: 'fa-arrow-down', out: 'fa-arrow-up', adjustment: 'fa-sliders-h', return: 'fa-undo' };

                container.innerHTML = `<div class="movement-list">${movements.map((m) => {
                    const type = m.movement_type || 'adjustment';
                    const typeLabel = { in: 'Entrada', out: 'Saída', adjustment: 'Ajuste', return: 'Devolução' }[type] || type;
                    const valueSign = type === 'in' || type === 'return' ? '+' : type === 'out' ? '-' : '';

                    return `
                        <div class="movement-item ${type}" data-movement-id="${m.id}">
                            <div class="movement-icon ${type}"><i class="fas ${iconMap[type]}"></i></div>
                            <div class="movement-info">
                                <div class="movement-title">${Utils.escapeHtml(m.product_name)}</div>
                                <div class="movement-meta">${typeLabel} · ${Utils.formatDate(m.created_at)}</div>
                            </div>
                            <div class="movement-value ${type}">${valueSign}${m.quantity}</div>
                        </div>
                    `;
                }).join('')}</div>`;
            } catch (error) {
                console.error('Erro ao carregar movimentações:', error);
                container.innerHTML = '<p class="table-empty">Erro ao carregar movimentações.</p>';
            }
        },
    };
})();