// ======================================================
// public/admin/js/core/modal-stack.js
// Pilha de modais com z-index dinâmico + eventos
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado (config.js)');

    const { CONFIG } = Admin;

    Admin.ModalStack = {
        items: [],

        push(name, element) {
            this.items = this.items.filter((it) => it.name !== name);
            this.items.push({ name, element });
            this.reflow();
            document.dispatchEvent(new CustomEvent('modalstack:change'));
        },

        pop() {
            const item = this.items.pop();
            this.reflow();
            document.dispatchEvent(new CustomEvent('modalstack:change'));
            return item;
        },

        back() {
            if (this.items.length < 2) {
                this.items = [];
                this.reflow();
                document.dispatchEvent(new CustomEvent('modalstack:change'));
                return null;
            }
            this.items.pop();
            this.reflow();
            document.dispatchEvent(new CustomEvent('modalstack:change'));
            return this.top()?.name || null;
        },

        closeFrom(name) {
            const idx = this.items.findIndex((it) => it.name === name);
            if (idx < 0) {
                this.items = [];
            } else {
                this.items = this.items.slice(0, idx);
            }
            this.reflow();
            document.dispatchEvent(new CustomEvent('modalstack:change'));
        },

        remove(name) {
            this.items = this.items.filter((it) => it.name !== name);
            this.reflow();
            document.dispatchEvent(new CustomEvent('modalstack:change'));
        },

        reflow() {
            this.items.forEach((item, idx) => {
                if (item.element) {
                    item.element.style.zIndex = String(CONFIG.modalZBase + idx * CONFIG.modalZStep);
                }
            });
        },

        top() {
            return this.items[this.items.length - 1] || null;
        },

        size() {
            return this.items.length;
        },

        isTop(name) {
            return this.top()?.name === name;
        },
    };
})();