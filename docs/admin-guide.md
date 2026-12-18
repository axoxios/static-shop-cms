# Hướng dẫn sử dụng Admin

Truy cập trang quản trị tại `https://<ADMIN_DOMAIN>/admin/` và đăng nhập bằng mã 6 chữ số từ ứng dụng Authenticator (có thể dán có dấu cách).

## Quản lý danh mục

- Vào tab **Danh mục** để thêm, sửa tên, slug và thứ tự hiển thị.
- **Quy tắc xóa:** Hệ thống **chặn xóa** (`409`) nếu danh mục đang chứa sản phẩm (`"Danh mục đang có N sản phẩm"`). Hãy chuyển hoặc gỡ danh mục của các sản phẩm đó trước rồi mới xóa.

## Quản lý sản phẩm

- Vào tab **Sản phẩm** → **+ Thêm sản phẩm** hoặc **Sửa**.
- **Slug URL:** tự sinh từ tên nếu để trống. Khi sửa slug của sản phẩm đã xuất bản, hệ thống sẽ hiện cảnh báo vì link cũ đã chia sẻ có thể bị lỗi `404`.
- **Trạng thái:** `active` (hiển thị), `out_of_stock` (nhãn **Hết hàng**), `hidden` (ẩn khỏi website).
- **Ảnh sản phẩm (Gallery):** JPG/PNG/WebP tối đa `5 MB/ảnh` (từ chối SVG). Dùng nút `↑` / `↓` để sắp xếp thứ tự; **ảnh đầu tiên là ảnh bìa** (`og:image`, khuyến nghị JPG/PNG `1200×630`). Hệ thống **chặn xóa** ảnh đang được biến thể dùng.
- **Phân loại / Biến thể:** mỗi biến thể bắt buộc có tên, giá không âm, trạng thái và tùy chọn chọn ảnh từ gallery.
- **Xem trước:** kiểm tra giá tối thiểu, `% giảm`, trạng thái, thư viện ảnh và nội dung plain-text trước khi xuất bản.

## Xuất bản & Thử lại cập nhật

1. Khi có thay đổi chưa xuất bản, thanh trên cùng hiện nhãn **Có thay đổi chưa xuất bản**.
2. Bấm **Xuất bản** (có cooldown `30 giây` giữa 2 lần bấm).
3. Nếu còn sản phẩm chưa có ảnh, Admin sẽ hiện **cảnh báo** (vẫn cho phép xuất bản, storefront dùng ảnh placeholder SVG).
4. Worker sẽ **lưu dữ liệu vào D1 trước**, sau đó mới gửi lệnh cập nhật để Cloudflare Pages build lại website (~1–2 phút).
5. Nếu gửi lệnh thất bại, dữ liệu đã lưu **không bị rollback**; chờ hết đếm ngược `30 giây` rồi bấm nút **Thử lại cập nhật** trên thanh trên cùng.
