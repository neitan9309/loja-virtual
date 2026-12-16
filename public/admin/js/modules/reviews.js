// ======================================================
// public/admin/js/modules/reviews.js
// Avaliações (admin): listagem, filtros, paginação, exclusão
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Utils, Toast } = Admin;

    Admin.ReviewsPage = {
        filters: { q: '', rating: 'all', photo: 'all' },
        allReviews: [],
        currentPage: 1,
        itemsPerPage: 20,

        init() {
            this.bindFilters();
            this.bindRefresh();
            this.bindPagination();
            this.load();
        },

        bindFilters() {
            const toggle = document.getElementById('reviewsFiltersToggle');
            const panel = document.getElementById('reviewsFiltersPanel');
            const searchInput = document.getElementById('reviewsSearch');
            const ratingSelect = document.getElementById('reviewsRatingFilter');
            const photoSelect = document.getElementById('reviewsPhotoFilter');
            const clearBtn = document.getElementById('clearReviewsFilters');

            toggle?.addEventListener('click', () => {
                const isOpen = toggle.classList.toggle('open');
                panel.classList.toggle('open', isOpen);
            });

            let debounceTimer;
            searchInput?.addEventListener('input', (e) => {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    this.filters.q = e.target.value.trim().toLowerCase();
                    this.currentPage = 1;
                    this.render();
                    this.updateBadge();
                }, 300);
            });

            ratingSelect?.addEventListener('change', (e) => {
                this.filters.rating = e.target.value;
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            photoSelect?.addEventListener('change', (e) => {
                this.filters.photo = e.target.value;
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });

            clearBtn?.addEventListener('click', () => {
                this.filters = { q: '', rating: 'all', photo: 'all' };
                if (searchInput) searchInput.value = '';
                if (ratingSelect) ratingSelect.value = 'all';
                if (photoSelect) photoSelect.value = 'all';
                this.currentPage = 1;
                this.render();
                this.updateBadge();
            });
        },

        updateBadge() {
            const badge = document.getElementById('reviewsFiltersBadge');
            if (!badge) return;

            let count = 0;
            if (this.filters.q) count++;
            if (this.filters.rating !== 'all') count++;
            if (this.filters.photo !== 'all') count++;

            if (count > 0) {
                badge.textContent = count;
                badge.style.display = '';
            } else {
                badge.style.display = 'none';
            }
        },

        bindRefresh() {
            const btn = document.getElementById('refreshReviews');
            if (btn && !btn.dataset.bound) {
                btn.dataset.bound = 'true';
                btn.addEventListener('click', async () => {
                    btn.classList.add('loading');
                    await this.load();
                    btn.classList.remove('loading');
                    Toast.info('Avaliações atualizadas');
                });
            }
        },

        bindPagination() {
            const container = document.getElementById('reviewsPagination');
            if (container && !container.dataset.bound) {
                container.dataset.bound = 'true';
                container.addEventListener('click', (e) => {
                    const btn = e.target.closest('button[data-page]');
                    if (!btn || btn.disabled) return;
                    this.currentPage = parseInt(btn.dataset.page);
                    this.render();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                });
            }
        },

        async load() {
            const container = document.getElementById('reviewsList');
            if (!container) return;

            container.innerHTML = '<div class="loading"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>';

            try {
                const data = await API.get('/products/admin/reviews');
                this.allReviews = data.reviews || [];
                this.render();
            } catch (error) {
                console.error(error);
                container.innerHTML = '<div class="table-empty">Erro ao carregar avaliações.</div>';
            }
        },

        render() {
            const container = document.getElementById('reviewsList');
            const hint = document.getElementById('reviewsCountHint');
            const paginationContainer = document.getElementById('reviewsPagination');

            const filtered = this.allReviews.filter((r) => {
                if (this.filters.q) {
                    const searchStr = `${r.user_name || ''} ${r.product_name || ''}`.toLowerCase();
                    if (!searchStr.includes(this.filters.q)) return false;
                }
                if (this.filters.rating !== 'all' && r.rating !== parseInt(this.filters.rating)) return false;
                if (this.filters.photo === 'with_photo' && !r.image_url) return false;
                if (this.filters.photo === 'without_photo' && r.image_url) return false;
                return true;
            });

            if (hint) hint.textContent = `${filtered.length} avaliação(ões)`;

            if (filtered.length === 0) {
                container.innerHTML = '<div class="table-empty">Nenhuma avaliação encontrada com os filtros atuais.</div>';
                if (paginationContainer) paginationContainer.innerHTML = '';
                return;
            }

            const totalPages = Math.ceil(filtered.length / this.itemsPerPage);
            if (this.currentPage > totalPages) this.currentPage = totalPages;
            const start = (this.currentPage - 1) * this.itemsPerPage;
            const pageItems = filtered.slice(start, start + this.itemsPerPage);

            container.innerHTML = `<div class="table-wrapper"><table class="data-table">
                <thead><tr><th>Produto</th><th>Cliente</th><th>Nota</th><th>Comentário</th><th>Foto</th><th>Ações</th></tr></thead>
                <tbody>
                    ${pageItems.map((r) => `
                        <tr>
                            <td><a href="/produto/${Utils.escapeAttr(r.product_slug)}" target="_blank">${Utils.escapeHtml(r.product_name)}</a></td>
                            <td>${Utils.escapeHtml(r.user_name)}</td>
                            <td>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</td>
                            <td style="max-width: 300px; white-space: normal;">${Utils.escapeHtml(r.comment || '—')}</td>
                            <td>${r.image_url ? `<a href="${r.image_url}" target="_blank"><img src="${r.image_url}" style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px;"></a>` : '—'}</td>
                            <td><button class="btn-icon" data-review-id="${r.id}" title="Excluir"><i class="fas fa-trash-alt"></i></button></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table></div>`;

            container.querySelectorAll('[data-review-id]').forEach((btn) => {
                btn.addEventListener('click', () => this.deleteReview(btn.dataset.reviewId));
            });

            this.renderPagination(paginationContainer, totalPages);
        },

        renderPagination(container, totalPages) {
            if (!container) return;
            if (totalPages <= 1) {
                container.innerHTML = '';
                return;
            }

            const page = this.currentPage;
            const buttons = [];
            buttons.push(`<button ${page === 1 ? 'disabled' : ''} data-page="${page - 1}">«</button>`);

            const start = Math.max(1, page - 2);
            const end = Math.min(totalPages, page + 2);

            if (start > 1) {
                buttons.push(`<button data-page="1">1</button>`);
                if (start > 2) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
            }
            for (let i = start; i <= end; i++) {
                buttons.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
            }
            if (end < totalPages) {
                if (end < totalPages - 1) buttons.push('<span style="padding: 0 .5rem; color: var(--gray-400);">...</span>');
                buttons.push(`<button data-page="${totalPages}">${totalPages}</button>`);
            }

            buttons.push(`<button ${page === totalPages ? 'disabled' : ''} data-page="${page + 1}">»</button>`);
            container.innerHTML = buttons.join('');
        },

        async deleteReview(id) {
            if (!confirm('Excluir esta avaliação?')) return;
            try {
                await API.delete(`/products/admin/reviews/${id}`);
                Toast.success('Avaliação removida');
                await this.load();
            } catch (error) {
                Toast.error('Erro ao remover avaliação');
            }
        },
    };
})();