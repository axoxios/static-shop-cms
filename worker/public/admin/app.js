const PLACEHOLDER_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="16">Chưa có ảnh</text></svg>'
  );

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function calcDiscountPct(price, originalPrice) {
  const p = Number(price) || 0;
  const o = originalPrice === '' || originalPrice === null || originalPrice === undefined ? 0 : Number(originalPrice);
  if (!Number.isFinite(o) || o <= p || o <= 0) return 0;
  return Math.round(((o - p) / o) * 100);
}

function adminApp() {
  return {
    placeholderSvg: PLACEHOLDER_SVG,
    loading: true,
    authConfigured: true,
    authConfigError: '',
    authenticated: false,
    loginCode: '',
    loginError: '',
    loggingIn: false,

    tab: 'products',
    categories: [],
    products: [],
    productSearch: '',

    publishStatus: {
      draftRevision: 0,
      publishedRevision: 0,
      hasUnpublishedChanges: false,
      publishedAt: null,
      deployStatus: 'idle',
      deployError: null,
      deployTriggeredAt: null,
      retryAvailableAt: 0,
      productsWithoutImages: [],
    },
    retryCountdownSec: 0,
    countdownTimer: null,
    publishing: false,
    retryingDeploy: false,

    editingCategoryId: null,
    catForm: { name: '', slug: '', sort_order: 0 },

    productModalOpen: false,
    savingProduct: false,
    uploading: false,
    form: emptyProductForm(),
    formDirtySnapshot: '',

    previewModalOpen: false,
    previewItem: null,
    previewActiveImage: '',

    toast: { show: false, message: '', type: 'info', timer: null },

    get filteredProducts() {
      const q = normalizeText(this.productSearch.trim());
      if (!q) return this.products;
      return this.products.filter(
        (p) => normalizeText(p.name).includes(q) || normalizeText(p.slug).includes(q)
      );
    },

    async init() {
      try {
        const res = await fetch('/api/auth/status', { credentials: 'same-origin' });
        const data = await res.json();
        if (res.status === 503 || data.authConfigured === false) {
          this.authConfigured = false;
          this.authConfigError = data.error || '';
          this.loading = false;
          return;
        }
        this.authenticated = Boolean(data.authenticated);
        if (this.authenticated) {
          await this.loadAll();
        }
      } catch {
        this.showToast('Không thể kết nối máy chủ.', 'error');
      } finally {
        this.loading = false;
      }
    },

    handleSessionExpired(message) {
      this.authenticated = false;
      this.productModalOpen = false;
      this.previewModalOpen = false;
      this.loginError = message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    },

    async api(path, options = {}) {
      const headers = options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' };
      const res = await fetch(path, {
        credentials: 'same-origin',
        headers: { ...headers, ...(options.headers || {}) },
        ...options,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && path.startsWith('/api/admin/')) {
        this.handleSessionExpired(data.error);
      }
      if (!res.ok) {
        if (res.status === 429 && data.retryAvailableAt) {
          this.startRetryCountdown(data.retryAvailableAt);
        }
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      return data;
    },

    async login() {
      this.loginError = '';
      const cleanCode = String(this.loginCode || '').replace(/\s+/g, '');
      if (!/^\d{6}$/.test(cleanCode)) {
        this.loginError = 'Mã xác thực phải gồm đúng 6 chữ số.';
        return;
      }

      this.loggingIn = true;
      try {
        await this.api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ code: cleanCode }),
        });
        this.loginCode = '';
        this.authenticated = true;
        await this.loadAll();
      } catch (err) {
        this.loginError = err.message;
      } finally {
        this.loggingIn = false;
      }
    },

    async logout() {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      this.authenticated = false;
      this.productModalOpen = false;
      this.previewModalOpen = false;
      this.form = emptyProductForm();
      this.formDirtySnapshot = '';
      this.productSearch = '';
      this.loginError = '';
      this.stopRetryCountdown();
    },

    async loadAll() {
      const [catData, prodData, pubData] = await Promise.all([
        this.api('/api/admin/categories'),
        this.api('/api/admin/products'),
        this.api('/api/admin/publish-status'),
      ]);
      this.categories = catData.categories || [];
      this.products = prodData.products || [];
      this.publishStatus = pubData;
      this.startRetryCountdown(pubData.retryAvailableAt || 0);
    },

    startRetryCountdown(availableAt) {
      this.stopRetryCountdown();
      const update = () => {
        const remaining = Math.ceil((Number(availableAt || 0) - Date.now()) / 1000);
        if (remaining > 0) {
          this.retryCountdownSec = remaining;
        } else {
          this.retryCountdownSec = 0;
          this.stopRetryCountdown();
        }
      };
      update();
      if (this.retryCountdownSec > 0) {
        this.countdownTimer = setInterval(update, 1000);
      }
    },

    stopRetryCountdown() {
      if (this.countdownTimer) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
    },

    // Categories
    editCategory(c) {
      this.editingCategoryId = c.id;
      this.catForm = { name: c.name, slug: c.slug, sort_order: c.sort_order };
    },

    resetCategoryForm() {
      this.editingCategoryId = null;
      this.catForm = { name: '', slug: '', sort_order: 0 };
    },

    async saveCategory() {
      try {
        if (this.editingCategoryId) {
          await this.api(`/api/admin/categories/${this.editingCategoryId}`, {
            method: 'PUT',
            body: JSON.stringify(this.catForm),
          });
          this.showToast('Đã cập nhật danh mục.', 'ok');
        } else {
          await this.api('/api/admin/categories', {
            method: 'POST',
            body: JSON.stringify(this.catForm),
          });
          this.showToast('Đã thêm danh mục.', 'ok');
        }
        this.resetCategoryForm();
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    },

    async deleteCategory(c) {
      if (!confirm(`Xóa danh mục "${c.name}"?`)) return;
      try {
        await this.api(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
        this.showToast('Đã xóa danh mục.', 'ok');
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    },

    // Products
    openNewProduct() {
      this.form = emptyProductForm();
      this.formDirtySnapshot = JSON.stringify(this.form);
      this.productModalOpen = true;
      this.$nextTick(() => this.$refs.productNameInput?.focus());
    },

    openEditProduct(p) {
      this.form = {
        id: p.id,
        name: p.name,
        slug: p.slug,
        originalSlug: p.slug,
        category_id: p.category_id || '',
        base_price: p.base_price,
        original_price: p.original_price ?? '',
        description: p.description || '',
        status: p.status,
        sort_order: p.sort_order ?? 0,
        images: p.images.map((i) => ({ ...i })),
        specs: p.specs.map((s) => ({ ...s })),
        variants: p.variants.map((v) => ({
          ...v,
          original_price: v.original_price ?? '',
        })),
      };
      this.formDirtySnapshot = JSON.stringify(this.form);
      this.productModalOpen = true;
      this.$nextTick(() => this.$refs.productNameInput?.focus());
    },

    closeProductModal() {
      const isDirty = JSON.stringify(this.form) !== this.formDirtySnapshot;
      if (isDirty && !confirm('Bạn có thay đổi chưa lưu. Đóng mà không lưu?')) {
        return;
      }
      this.productModalOpen = false;
    },

    handleEscape() {
      if (!this.authenticated) return;
      if (this.previewModalOpen) {
        this.previewModalOpen = false;
        return;
      }
      if (this.productModalOpen) {
        this.closeProductModal();
      }
    },

    addSpec() {
      this.form.specs.push({ label: '', value: '' });
    },

    addVariant() {
      this.form.variants.push({
        name: '',
        price: this.form.base_price || 0,
        original_price: '',
        status: 'active',
        r2_key: null,
        image_url: null,
      });
    },

    pickVariantImage(variant, r2Key) {
      if (!r2Key) {
        variant.r2_key = null;
        variant.image_url = null;
        return;
      }
      const found = this.form.images.find((i) => i.r2_key === r2Key);
      variant.r2_key = found ? found.r2_key : null;
      variant.image_url = found ? found.url : null;
    },

    async uploadFiles(event) {
      const files = Array.from(event.target.files || []);
      event.target.value = '';
      if (files.length === 0) return;
      this.uploading = true;
      let succeeded = 0;
      const failed = [];
      try {
        for (const file of files) {
          try {
            const fd = new FormData();
            fd.append('file', file);
            const uploaded = await this.api('/api/admin/uploads', { method: 'POST', body: fd });
            this.form.images.push({ r2_key: uploaded.r2Key, url: uploaded.url });
            succeeded++;
          } catch (err) {
            failed.push(`${file.name} (${err.message})`);
          }
        }
        if (failed.length === 0) {
          this.showToast(`Đã tải lên ${succeeded}/${files.length} ảnh.`, 'ok');
        } else {
          this.showToast(
            `Tải xong ${succeeded}/${files.length} ảnh. Lỗi: ${failed.join('; ')}`,
            'error',
            8000
          );
        }
      } finally {
        this.uploading = false;
      }
    },

    moveImage(idx, delta) {
      const target = idx + delta;
      if (target < 0 || target >= this.form.images.length) return;
      const arr = this.form.images;
      const [item] = arr.splice(idx, 1);
      arr.splice(target, 0, item);
    },

    removeImage(idx) {
      const img = this.form.images[idx];
      const usedCount = this.form.variants.filter((v) => v.r2_key === img.r2_key).length;
      if (usedCount > 0) {
        this.showToast(`Ảnh đang được ${usedCount} biến thể dùng`, 'error');
        return;
      }
      this.form.images.splice(idx, 1);
    },

    async saveProduct() {
      if (!this.form.name.trim()) {
        this.showToast('Tên sản phẩm không được để trống.', 'error');
        return;
      }

      // Guard against silently dropping variants missing a name
      const unnamedVariantIdx = this.form.variants.findIndex((v) => !String(v.name || '').trim());
      if (unnamedVariantIdx !== -1) {
        this.showToast(`Biến thể #${unnamedVariantIdx + 1} chưa có tên. Vui lòng nhập tên hoặc xóa dòng đó.`, 'error');
        return;
      }

      if (this.form.id && this.form.originalSlug && this.form.slug !== this.form.originalSlug) {
        if (!confirm('Bạn đang đổi slug sản phẩm đã có. Link cũ có thể bị lỗi 404. Tiếp tục?')) return;
      }

      this.savingProduct = true;
      try {
        const payload = {
          name: this.form.name,
          slug: this.form.slug || undefined,
          category_id: this.form.category_id || null,
          base_price: Number(this.form.base_price),
          original_price: this.form.original_price === '' ? null : Number(this.form.original_price),
          description: this.form.description,
          status: this.form.status,
          sort_order: Number(this.form.sort_order) || 0,
          images: this.form.images.map((i, idx) => ({
            id: i.id,
            r2_key: i.r2_key,
            url: i.url,
            sort_order: idx,
          })),
          specs: this.form.specs
            .filter((s) => s.label.trim() || s.value.trim())
            .map((s, idx) => ({ id: s.id, label: s.label, value: s.value, sort_order: idx })),
          variants: this.form.variants.map((v, idx) => ({
            id: v.id,
            name: String(v.name).trim(),
            price: Number(v.price),
            original_price: v.original_price === '' ? null : Number(v.original_price),
            r2_key: v.r2_key || null,
            image_url: v.image_url || null,
            status: v.status || 'active',
            sort_order: idx,
          })),
        };

        if (this.form.id) {
          await this.api(`/api/admin/products/${this.form.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
          this.showToast('Đã lưu sản phẩm.', 'ok');
        } else {
          await this.api('/api/admin/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          this.showToast('Đã tạo sản phẩm mới.', 'ok');
        }

        this.productModalOpen = false;
        this.formDirtySnapshot = '';
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, 'error');
      } finally {
        this.savingProduct = false;
      }
    },

    async deleteProduct(p) {
      if (!confirm(`Xóa vĩnh viễn sản phẩm "${p.name}"? (File ảnh gốc vẫn được giữ lại, không tự xóa.)`)) return;
      try {
        await this.api(`/api/admin/products/${p.id}`, { method: 'DELETE' });
        this.showToast('Đã xóa sản phẩm.', 'ok');
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    },

    // Publish & Retry
    async publish() {
      const missing = this.publishStatus.productsWithoutImages || [];
      if (missing.length > 0) {
        const proceed = confirm(
          `Có ${missing.length} sản phẩm chưa có ảnh (sẽ hiện ảnh mặc định). Vẫn xuất bản?`
        );
        if (!proceed) return;
      }

      this.publishing = true;
      try {
        const res = await this.api('/api/admin/publish', { method: 'POST' });
        this.startRetryCountdown(res.retryAvailableAt || 0);
        if (res.deployTriggered) {
          this.showToast('Đã lưu & đang cập nhật website (~1–2 phút).', 'ok');
        } else {
          this.showToast(
            'Đã lưu dữ liệu nhưng gửi lệnh cập nhật thất bại. Hãy chờ hết đếm ngược rồi bấm "Thử lại cập nhật".',
            'error',
            8000
          );
        }
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, 'error', 6000);
      } finally {
        this.publishing = false;
      }
    },

    async retryDeploy() {
      this.retryingDeploy = true;
      try {
        const res = await this.api('/api/admin/retry-deploy', { method: 'POST' });
        this.startRetryCountdown(res.retryAvailableAt || 0);
        if (res.deployTriggered) {
          this.showToast('Đã gửi lại lệnh cập nhật website (~1–2 phút).', 'ok');
        } else {
          this.showToast(res.deployError || 'Thử lại cập nhật thất bại.', 'error', 8000);
        }
        await this.loadAll();
      } catch (err) {
        this.showToast(err.message, 'error', 6000);
      } finally {
        this.retryingDeploy = false;
      }
    },

    // Preview (matches DECISIONS.md N2 rules)
    openPreview(item) {
      this.previewItem = item;
      this.previewActiveImage = item?.images?.[0]?.url || PLACEHOLDER_SVG;
      this.previewModalOpen = true;
      this.$nextTick(() => this.$refs.previewCloseBtn?.focus());
    },

    previewSummary(item) {
      if (!item) return { minPrice: 0, maxDiscountPct: 0, effectiveOutOfStock: false, badgeText: '' };
      const vars = Array.isArray(item.variants) ? item.variants : [];
      let minPrice = Number(item.base_price) || 0;
      let effectiveOutOfStock = item.status === 'out_of_stock';
      let maxDiscountPct = effectiveOutOfStock ? 0 : calcDiscountPct(item.base_price, item.original_price);

      if (vars.length > 0) {
        const active = vars.filter((v) => v.status !== 'out_of_stock');
        effectiveOutOfStock = item.status === 'out_of_stock' || active.length === 0;
        const pool = active.length > 0 ? active : vars;
        minPrice = Math.min(...pool.map((v) => Number(v.price) || 0));
        maxDiscountPct =
          !effectiveOutOfStock && active.length > 0
            ? Math.max(...active.map((v) => calcDiscountPct(v.price, v.original_price)))
            : 0;
      }

      const badgeText =
        item.status === 'hidden'
          ? 'Đang ẩn'
          : effectiveOutOfStock
            ? 'Hết hàng'
            : 'Đang hiển thị';

      return { minPrice, maxDiscountPct, effectiveOutOfStock, badgeText };
    },

    // Helpers
    categoryName(id) {
      if (!id) return '—';
      const found = this.categories.find((c) => c.id === id);
      return found ? found.name : '—';
    },

    statusLabel(status) {
      if (status === 'active') return 'Hiển thị';
      if (status === 'out_of_stock') return 'Hết hàng';
      if (status === 'hidden') return 'Ẩn';
      return status;
    },

    statusClass(status) {
      if (status === 'active') return 'badge-ok';
      if (status === 'out_of_stock') return 'badge-warn';
      return 'badge-muted';
    },

    deployStatusLabel(status) {
      if (status === 'triggered') return 'Đang cập nhật';
      if (status === 'failed') return 'Lỗi gửi lệnh';
      return 'Chưa gửi lệnh';
    },

    formatVnd(value) {
      return `${Number(value || 0).toLocaleString('vi-VN')}₫`;
    },

    formatDate(iso) {
      if (!iso) return '';
      return new Date(iso).toLocaleString('vi-VN');
    },

    showToast(message, type = 'info', durationMs = 4000) {
      if (this.toast.timer) clearTimeout(this.toast.timer);
      this.toast.message = message;
      this.toast.type = type;
      this.toast.show = true;
      this.toast.timer = setTimeout(() => {
        this.toast.show = false;
      }, durationMs);
    },
  };
}

function emptyProductForm() {
  return {
    id: null,
    name: '',
    slug: '',
    originalSlug: '',
    category_id: '',
    base_price: 0,
    original_price: '',
    description: '',
    status: 'active',
    sort_order: 0,
    images: [],
    specs: [],
    variants: [],
  };
}
