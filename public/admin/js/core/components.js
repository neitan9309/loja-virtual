// ======================================================
// public/admin/js/core/components.js
// Componentes reutilizáveis: SortableTable, TableLoader, FilterBar
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado (config.js)');

    // --------------------------------------------------
    // SortableTable
    // --------------------------------------------------
    Admin.SortableTable = {
        apply(table, state, onSort) {
            if (!table) return;
            const thead = table.querySelector('thead');
            if (!thead) return;

            const ths = thead.querySelectorAll('th[data-sort]');

            ths.forEach((th) => {
                const key = th.dataset.sort;
                if (!key) return;

                th.classList.add('sortable');

                if (th.dataset.sortBound === 'true') return;
                th.dataset.sortBound = 'true';

                th.addEventListener('click', () => {
                    if (state.sort === key) {
                        state.order = state.order === 'asc' ? 'desc' : 'asc';
                    } else {
                        state.sort = key;
                        state.order = 'asc';
                    }

                    ths.forEach((other) => {
                        other.classList.remove('sort-asc', 'sort-desc');
                        if (other.dataset.sort === state.sort) {
                            other.classList.add(state.order === 'asc' ? 'sort-asc' : 'sort-desc');
                        }
                    });

                    if (typeof onSort === 'function') onSort(state);
                });
            });

            ths.forEach((th) => {
                th.classList.remove('sort-asc', 'sort-desc');
                if (th.dataset.sort === state.sort) {
                    th.classList.add(state.order === 'asc' ? 'sort-asc' : 'sort-desc');
                }
            });
        },
    };

    // --------------------------------------------------
    // TableLoader
    // --------------------------------------------------
    Admin.TableLoader = {
        start(container) {
            if (!container) return;
            container.classList.add('loading-overlay', 'is-loading');
        },

        stop(container) {
            if (!container) return;
            container.classList.remove('is-loading');
            setTimeout(() => {
                if (!container.classList.contains('is-loading')) {
                    container.classList.remove('loading-overlay');
                }
            }, 200);
        },
    };

    // --------------------------------------------------
    // FilterBar
    // --------------------------------------------------
    Admin.FilterBar = {
        render({ id, activeCount = 0, isOpen = false, body = '' }) {
            const badge = activeCount > 0 ? `<span class="table-filters-badge">${activeCount}</span>` : '';
            const openClass = isOpen ? 'open' : '';

            return `
                <button type="button" class="table-filters-toggle ${openClass}" data-filters-toggle="${id}">
                    <span><i class="fas fa-filter"></i> Filtros</span>
                    ${badge}
                    <i class="fas fa-chevron-down table-filters-arrow"></i>
                </button>
                <div class="table-filters-panel ${openClass}" data-filters-panel="${id}">${body}</div>
            `;
        },

        bind(root, id, state, filterKeys, defaults = {}) {
            if (!root) return;

            const toggle = root.querySelector(`[data-filters-toggle="${id}"]`);
            const panel = root.querySelector(`[data-filters-panel="${id}"]`);
            const badge = toggle?.querySelector('.table-filters-badge');

            if (toggle && panel) {
                toggle.addEventListener('click', () => {
                    const isOpen = toggle.classList.toggle('open');
                    panel.classList.toggle('open', isOpen);
                });
            }

            const refreshBadge = () => {
                if (!badge) return;
                const count = this.countActive(state, filterKeys, defaults);
                if (count > 0) {
                    badge.textContent = count;
                    badge.style.display = '';
                } else {
                    badge.textContent = '0';
                    badge.style.display = 'none';
                }
            };

            root._refreshFilterBadge = refreshBadge;
            refreshBadge();
            return refreshBadge;
        },

        countActive(state, keys, defaults = {}) {
            let count = 0;
            keys.forEach((k) => {
                const val = state[k];
                const def = defaults[k];
                if (val === undefined || val === null || val === '') return;
                if (def !== undefined && val === def) return;
                count++;
            });
            return count;
        },
    };
})();