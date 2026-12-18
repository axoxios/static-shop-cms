# Hướng dẫn sử dụng Admin

Truy cập trang quản trị tại `https://<ADMIN_DOMAIN>/admin/` và đăng nhập bằng mã 6 chữ số từ ứng dụng Authenticator.

## Quản lý danh mục

- Vào tab **Danh mục** để thêm, sửa tên, slug và thứ tự hiển thị.
- **Quy tắc xóa:** Hệ thống **chặn xóa** (`409`) nếu danh mục đang chứa sản phẩm (`"Danh mục đang có N sản phẩm"`). Hãy chuyển hoặc gỡ danh mục của các sản phẩm đó trước rồi mới xóa.

## Quản lý sản phẩm

- Vào tab **Sản phẩm** → **+ Thêm sản phẩm** hoặc **Sửa**.
- **Slug URL:** tự sinh từ tên nếu để trống. Khi sửa slug của sản phẩm đã xuất bản, hệ thống sẽ hiện cảnh báo vì link cũ đã chia sẻ có thể bị lỗi `404`.
- **Trạng thái:**
  - `active`: hiển thị bình thường trên storefront.
  - `out_of_stock`: vẫn hiển thị nhưng gắn nhãn **Hết hàng**.
  - `hidden`: ẩn khỏi bản build tiếp theo.
- **Ảnh sản phẩm (Gallery):**
  - Chấp nhận JPG, PNG, WebP tối đa `5 MB/ảnh` (từ chối SVG).
  - Dùng nút `↑` / `↓` để sắp xếp thứ tự; **ảnh đầu tiên là ảnh bìa** (`og:image` khi chia sẻ link — khuyến nghị JPG/PNG `1200×630`).
  - **Quy tắc xóa ảnh:** Hệ thống **chặn xóa** nếu ảnh đang được biến thể tham chiếu (`"Ảnh đang được N biến thể dùng"`). Hãy đổi biến thể về `"Ảnh mặc định"` hoặc ảnh khác trước rồi mới xóa.
  - File gốc trên R2 sẽ **không tự xóa**.
- **Phân loại / Biến thể:** mỗi biến thể có tên, giá bán, giá gốc (tùy chọn), trạng thái (`Còn hàng` / `Hết hàng`) và có thể chọn lại ảnh từ gallery.
- **Thông số kỹ thuật & Mô tả:** lưu dạng văn bản thuần (hỗ trợ xuống dòng ở mô tả).
- **Xem trước:** dùng nút **Xem trước** để kiểm tra nội dung an toàn trước khi xuất bản.

## Xuất bản & Thử lại build

1. Khi có thay đổi chưa xuất bản, thanh trên cùng hiện nhãn **Có thay đổi chưa xuất bản**.
2. Bấm **Xuất bản** (có cooldown `30 giây` giữa 2 lần bấm).
3. Nếu còn sản phẩm chưa có ảnh, Admin sẽ hiện **cảnh báo** (vẫn cho phép xuất bản, storefront dùng ảnh placeholder SVG).
4. Worker sẽ **lưu snapshot vào D1 trước**, sau đó mới gọi Deploy Hook để Cloudflare Pages build lại website (~1–2 phút).
5. Nếu gọi Deploy Hook thất bại, snapshot **không bị rollback**; nút **Thử lại build** sẽ xuất hiện trên thanh trên cùng để gọi lại hook mà không cần lưu lại snapshot.
