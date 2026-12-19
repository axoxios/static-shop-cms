# Chính sách bảo mật

## Báo cáo lỗ hổng

- **Không** mở issue công khai cho lỗ hổng bảo mật.
- Gửi báo cáo riêng tư qua **GitHub Security Advisories** của repository (tab _Security → Advisories → Report a vulnerability_), hoặc liên hệ trực tiếp maintainer (`axoxios`) qua GitHub.
- Không đăng công khai secret, cookie phiên, URL Deploy Hook hoặc mã khai thác chi tiết trước khi có bản vá.

## Phạm vi

- Worker: xác thực TOTP/JWT (fail-closed), kiểm tra CSRF Origin, upload ảnh (magic bytes, giới hạn 5 MB), build API key.
- Admin UI (`/admin/`): render plain-text, kiểm soát phiên.
- Storefront: build-time fetch từ Worker, không xử lý dữ liệu người dùng.

## Phiên bản được hỗ trợ

Chỉ phiên bản mới nhất trên nhánh `main` được nhận báo cáo và vá.
