// ======================================================
// public/admin/js/modules/banner-modal.js
// Modal de criar/editar banner (desktop + mobile)
// ======================================================
(function () {
    'use strict';

    const { Admin } = window;
    if (!Admin) throw new Error('Admin namespace não carregado');

    const { API, Uploader, Utils, Toast, ModalStack } = Admin;

    Admin.BannerModal = {
        ctrl: null,
        isNew: true,
        currentId: null,

        init() {
            this.ctrl = {
                modal: document.getElementById('bannerModal'),
                body: document.getElementById('bannerModalBody'),
                closeBtn: document.getElementById('closeBannerModal'),
            };

            const { modal, closeBtn } = this.ctrl;
            if (!modal) return;

            closeBtn?.addEventListener('click', () => this.close());
            modal?.addEventListener('click', (e) => { if (e.target === modal) this.close(); });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal?.classList.contains('active')) this.close();
            });
        },

        open(banner = null) {
            this.isNew = !banner;
            this.currentId = banner?.id || null;

            const { modal } = this.ctrl;
            if (!modal) return;

            this.renderForm(banner);
            ModalStack.push('banner', modal);
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
        },

        close() {
            const { modal } = this.ctrl;
            if (!modal) return;
            ModalStack.remove('banner');
            modal.classList.remove('active');
            document.body.style.overflow = ModalStack.size() > 0 ? 'hidden' : '';
        },

        renderForm(b) {
            const { body } = this.ctrl;
            const data = b || {
                title: '', subtitle: '', image_url: '', image_url_mobile: '',
                link: '', sort_order: 0, is_active: true,
            };

            body.innerHTML = `
                <div class="detail-header" style="margin-bottom: 1.25rem;">
                    <div class="detail-header-icon"><i class="fas fa-images"></i></div>
                    <div class="detail-header-info">
                        <h2>${this.isNew ? 'Novo Banner' : 'Editar Banner'}</h2>
                        <p>Configure os dados do banner</p>
                    </div>
                </div>
                <form id="bannerForm" class="coupon-form">
                    <div class="form-grid">
                        <div class="form-group form-group-full">
                            <label for="bannerTitle">Título *</label>
                            <input type="text" id="bannerTitle" name="title" required maxlength="100" value="${Utils.escapeAttr(data.title)}" placeholder="Ex: Coleção de Verão">
                        </div>
                        <div class="form-group form-group-full">
                            <label for="bannerSubtitle">Subtítulo</label>
                            <input type="text" id="bannerSubtitle" name="subtitle" maxlength="255" value="${Utils.escapeAttr(data.subtitle || '')}" placeholder="Ex: Novidades exclusivas com 20% OFF">
                        </div>

                        <div class="form-group form-group-full">
                            <label>Imagens do Banner</label>
                            <div class="banner-image-fields">

                                <!-- IMAGEM DESKTOP -->
                                <div class="banner-image-field desktop">
                                    <div class="banner-image-preview-box ${data.image_url ? 'has-image' : ''}" id="bannerImagePreviewDesktop">
                                        ${data.image_url
                                            ? `<img src="${Utils.escapeAttr(data.image_url)}" alt="Preview Desktop">`
                                            : '<i class="fas fa-image"></i><span>Desktop</span>'}
                                    </div>
                                    <div class="banner-image-inputs">
                                        <div class="form-group">
                                            <label for="bannerImageUrl">URL da Imagem Desktop (Paisagem) *</label>
                                            <div class="input-with-btn">
                                                <input type="text" id="bannerImageUrl" name="image_url" value="${Utils.escapeAttr(data.image_url)}" placeholder="https://exemplo.com/imagem-horizontal.jpg">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerPreviewUrlBtnDesktop"><i class="fas fa-eye"></i></button>
                                            </div>
                                        </div>
                                        <div class="form-group">
                                            <label for="bannerImageFile">Ou faça upload</label>
                                            <div class="input-with-btn">
                                                <input type="file" id="bannerImageFile" accept="image/*">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerUploadBtnDesktop"><i class="fas fa-upload"></i></button>
                                            </div>
                                            <small class="form-hint" id="bannerUploadStatusDesktop"></small>
                                        </div>
                                    </div>
                                </div>

                                <!-- IMAGEM MOBILE -->
                                <div class="banner-image-field mobile">
                                    <div class="banner-image-preview-box ${data.image_url_mobile ? 'has-image' : ''}" id="bannerImagePreviewMobile">
                                        ${data.image_url_mobile
                                            ? `<img src="${Utils.escapeAttr(data.image_url_mobile)}" alt="Preview Mobile">`
                                            : '<i class="fas fa-mobile-alt"></i><span>Mobile</span>'}
                                    </div>
                                    <div class="banner-image-inputs">
                                        <div class="form-group">
                                            <label for="bannerImageUrlMobile">URL da Imagem Mobile (Retrato) - Opcional</label>
                                            <div class="input-with-btn">
                                                <input type="text" id="bannerImageUrlMobile" name="image_url_mobile" value="${Utils.escapeAttr(data.image_url_mobile || '')}" placeholder="https://exemplo.com/imagem-vertical.jpg">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerPreviewUrlBtnMobile"><i class="fas fa-eye"></i></button>
                                            </div>
                                            <small class="form-hint">Se não informada, a imagem desktop será usada no mobile.</small>
                                        </div>
                                        <div class="form-group">
                                            <label for="bannerImageFileMobile">Ou faça upload</label>
                                            <div class="input-with-btn">
                                                <input type="file" id="bannerImageFileMobile" accept="image/*">
                                                <button type="button" class="btn btn-secondary btn-sm" id="bannerUploadBtnMobile"><i class="fas fa-upload"></i></button>
                                            </div>
                                            <small class="form-hint" id="bannerUploadStatusMobile"></small>
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </div>

                        <div class="form-group form-group-full">
                            <label for="bannerLink">Link (destino ao clicar)</label>
                            <input type="text" id="bannerLink" name="link" value="${Utils.escapeAttr(data.link || '')}" placeholder="/categoria?category=vestuario">
                        </div>
                        <div class="form-group">
                            <label for="bannerSort">Posição no Carrossel</label>
                            <input type="number" id="bannerSort" name="sort_order" min="0" value="${data.sort_order || 0}">
                            <small class="form-hint">Menor número aparece primeiro.</small>
                        </div>
                        <div class="form-group">
                            <label for="bannerActive">Status</label>
                            <select id="bannerActive" name="is_active">
                                <option value="true" ${data.is_active ? 'selected' : ''}>Ativo</option>
                                <option value="false" ${!data.is_active ? 'selected' : ''}>Inativo</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-actions" style="margin-top: 1.5rem;">
                        <button type="button" class="btn btn-secondary" id="cancelBannerBtn">Cancelar</button>
                        <button type="submit" class="btn btn-primary" id="saveBannerBtn">Salvar</button>
                    </div>
                </form>
            `;

            const setupImageField = (prefix) => {
                const isDesktop = prefix === 'Desktop';
                const urlInput = body.querySelector(`#bannerImageUrl${isDesktop ? '' : 'Mobile'}`);
                const fileInput = body.querySelector(`#bannerImageFile${isDesktop ? '' : 'Mobile'}`);
                const preview = body.querySelector(`#bannerImagePreview${prefix}`);
                const status = body.querySelector(`#bannerUploadStatus${prefix}`);
                const previewBtn = body.querySelector(`#bannerPreviewUrlBtn${prefix}`);
                const uploadBtn = body.querySelector(`#bannerUploadBtn${prefix}`);

                const updatePreview = (url) => {
                    if (url) {
                        preview.innerHTML = `<img src="${url}" alt="Preview ${prefix}">`;
                        preview.classList.add('has-image');
                    } else {
                        preview.innerHTML = isDesktop
                            ? '<i class="fas fa-image"></i><span>Desktop</span>'
                            : '<i class="fas fa-mobile-alt"></i><span>Mobile</span>';
                        preview.classList.remove('has-image');
                    }
                };

                previewBtn?.addEventListener('click', () => {
                    const url = urlInput.value.trim();
                    if (url) updatePreview(url);
                });

                uploadBtn?.addEventListener('click', async () => {
                    const file = fileInput.files?.[0];
                    if (!file) {
                        status.textContent = 'Selecione um arquivo.';
                        status.style.color = '#dc2626';
                        return;
                    }
                    status.textContent = 'Enviando...';
                    status.style.color = '#737373';
                    uploadBtn.disabled = true;
                    try {
                        const url = await Uploader.upload(file);
                        urlInput.value = url;
                        updatePreview(url);
                        status.textContent = 'Upload concluído!';
                        status.style.color = '#22c55e';
                    } catch (err) {
                        status.textContent = err.message;
                        status.style.color = '#dc2626';
                    } finally {
                        uploadBtn.disabled = false;
                    }
                });
            };

            setupImageField('Desktop');
            setupImageField('Mobile');

            body.querySelector('#cancelBannerBtn').addEventListener('click', () => this.close());
            body.querySelector('#bannerForm').addEventListener('submit', (e) => this.handleSubmit(e));
        },

        async handleSubmit(e) {
            e.preventDefault();
            const form = e.target;
            const btn = document.getElementById('saveBannerBtn');
            const original = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';

            const formData = new FormData(form);
            const data = {
                title: formData.get('title').trim(),
                subtitle: formData.get('subtitle').trim() || null,
                image_url: formData.get('image_url').trim(),
                image_url_mobile: formData.get('image_url_mobile').trim() || null,
                link: formData.get('link').trim() || null,
                sort_order: parseInt(formData.get('sort_order')) || 0,
                is_active: formData.get('is_active') === 'true',
            };

            if (!data.image_url) {
                Toast.error('A imagem desktop é obrigatória');
                btn.disabled = false;
                btn.innerHTML = original;
                return;
            }

            try {
                if (this.isNew) {
                    await API.post('/banners', data);
                    Toast.success('Banner criado!');
                } else {
                    await API.put(`/banners/${this.currentId}`, data);
                    Toast.success('Banner atualizado!');
                }
                this.close();
                await Admin.BannersPage.load();
            } catch (error) {
                Toast.error(error.data?.error || 'Erro ao salvar banner');
                btn.disabled = false;
                btn.innerHTML = original;
            }
        },
    };
})();