// ======================================================
// public/admin/js/modules/banners.js
// Listagem de banners (admin): carregar, excluir, novo/editar
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast } = Admin;

    Admin.BannersPage = {
        init() {
            this.bindRefresh();
            this.bindNew();
            this.load();
        },

        bindRefresh() {
            const btn = document.getElementById('refreshBanners');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', async () => {
                    btn.classList.add('loading');
                    await this.load();
                    btn.classList.remove('loading');
                    Toast.info('Banners atualizados');
                });
            }
        },

        bindNew() {
            const btn = document.getElementById('btnNewBanner');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', () => Admin.BannerModal.open(null));
            }
        },

        async load() {
            const container = document.getElementById('bannersList');
            const hint = document.getElementById('bannersCountHint');
            if (!container) return;

            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';

            try {
                const banners = await API.get('/banners/admin/list');
                if (hint) hint.textContent = `${banners.length} banner(s)`;

                if (banners.length === 0) {
                    container.innerHTML = '<div class="table-empty">Nenhum banner cadastrado. Clique em "Novo Banner" para começar.</div>';
                    return;
                }

                container.innerHTML = `<div class="banner-list">${banners.map((b) => {
                    const mobileImg = b.image_url_mobile || b.image_url;
                    const hasMobile = !!b.image_url_mobile;

                    return `
                        <div class="banner-item">
                            <div class="banner-item-images">
                                <div class="banner-image-preview desktop">
                                    <img src="${Utils.escapeAttr(b.image_url)}" alt="Desktop: ${Utils.escapeAttr(b.title)}">
                                    <span>Desktop</span>
                                </div>
                                <div class="banner-image-preview mobile">
                                    <img src="${Utils.escapeAttr(mobileImg)}" alt="Mobile: ${Utils.escapeAttr(b.title)}" style="${!hasMobile ? 'opacity: 0.5;' : ''}">
                                    <span>${hasMobile ? 'Mobile' : 'Fallback'}</span>
                                </div>
                            </div>

                            <div class="banner-item-info">
                                <h4 class="banner-item-title">${Utils.escapeHtml(b.title)}</h4>
                                <p class="banner-item-subtitle">${Utils.escapeHtml(b.subtitle || 'Sem subtítulo')}</p>
                                <div class="banner-item-meta">
                                    ${b.link ? `<span class="banner-item-link"><i class="fas fa-link"></i> ${Utils.escapeHtml(b.link)}</span>` : ''}
                                    <span class="banner-item-order"><i class="fas fa-sort-numeric-up"></i> Posição: ${b.sort_order}</span>
                                    <span class="banner-item-status ${b.is_active ? 'active' : 'inactive'}">${b.is_active ? 'Ativo' : 'Inativo'}</span>
                                </div>
                            </div>

                            <div class="banner-item-actions">
                                <button class="coupon-action-btn coupon-action-btn--edit" data-action="edit" data-id="${b.id}" title="Editar">
                                    <i class="fas fa-edit"></i>
                                </button>
                                <button class="coupon-action-btn coupon-action-btn--delete" data-action="delete" data-id="${b.id}" title="Excluir">
                                    <i class="fas fa-trash-alt"></i>
                                </button>
                            </div>
                        </div>
                    `;
                }).join('')}</div>`;

                container.querySelectorAll('[data-action]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const action = btn.dataset.action;
                        const id = btn.dataset.id;
                        if (action === 'edit') {
                            const banner = banners.find((b) => b.id == id);
                            Admin.BannerModal.open(banner);
                        }
                        if (action === 'delete') this.delete(id);
                    });
                });
            } catch (error) {
                console.error(error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar banners.</div>';
            }
        },

        async delete(id) {
            if (!confirm('Excluir este banner permanentemente?')) return;
            try {
                await API.delete(`/banners/${id}`);
                Toast.success('Banner excluído');
                await this.load();
            } catch (error) {
                Toast.error('Erro ao excluir banner');
            }
        },
    };
})();