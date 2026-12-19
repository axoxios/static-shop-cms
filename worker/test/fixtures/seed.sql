-- Seed fixture: sample catalog data for the restore drill and CI integration job.
-- Applied with: npx wrangler d1 execute shop-cms-db --local --file=test/fixtures/seed.sql
-- Assumes the schema from migrations/0001_initial.sql is already applied.

INSERT INTO categories (id, name, slug, sort_order) VALUES
  ('cat-ao', 'Áo', 'ao', 0),
  ('cat-phu-kien', 'Phụ kiện', 'phu-kien', 1);

INSERT INTO products (id, slug, name, category_id, base_price, original_price, description, status, sort_order, updated_at) VALUES
  ('prod-ao-thun', 'ao-thun', 'Áo thun cotton', 'cat-ao', 150000, 200000, 'Áo thun cotton 100%, form rộng.', 'active', 0, '2026-12-19T00:00:00.000Z'),
  ('prod-mu', 'mu-luoi-trai', 'Mũ lưỡi trai', 'cat-phu-kien', 90000, NULL, 'Mũ vải kaki.', 'active', 1, '2026-12-19T00:00:00.000Z'),
  ('prod-an', 'san-pham-an', 'Sản phẩm ẩn', NULL, 50000, NULL, 'Không hiển thị.', 'hidden', 2, '2026-12-19T00:00:00.000Z');

INSERT INTO product_images (id, product_id, r2_key, url, sort_order) VALUES
  ('img-ao-1', 'prod-ao-thun', 'products/seed-ao-1.jpg', 'https://media.example.test/products/seed-ao-1.jpg', 0),
  ('img-ao-2', 'prod-ao-thun', 'products/seed-ao-2.jpg', 'https://media.example.test/products/seed-ao-2.jpg', 1),
  ('img-mu-1', 'prod-mu', 'products/seed-mu-1.jpg', 'https://media.example.test/products/seed-mu-1.jpg', 0);

INSERT INTO product_specs (id, product_id, label, value, sort_order) VALUES
  ('spec-ao-1', 'prod-ao-thun', 'Chất liệu', 'Cotton 100%', 0);

INSERT INTO product_variants (id, product_id, name, price, original_price, r2_key, image_url, status, sort_order) VALUES
  ('var-ao-do-m', 'prod-ao-thun', 'Đỏ - M', 150000, 200000, NULL, NULL, 'active', 0),
  ('var-ao-xanh-l', 'prod-ao-thun', 'Xanh - L', 140000, 200000, NULL, NULL, 'active', 1),
  ('var-mu-den', 'prod-mu', 'Đen', 90000, NULL, NULL, NULL, 'out_of_stock', 0);

INSERT INTO publish_snapshots (id, payload_json, published_revision, published_at, deploy_status, deploy_error, deploy_triggered_at) VALUES ('current', '{"version":1,"generated_at":"2026-12-19T00:00:00.000Z","categories":[{"id":"cat-ao","name":"Áo","slug":"ao","sort_order":0},{"id":"cat-phu-kien","name":"Phụ kiện","slug":"phu-kien","sort_order":1}],"products":[{"id":"prod-ao-thun","slug":"ao-thun","name":"Áo thun cotton","category_id":"cat-ao","base_price":150000,"original_price":200000,"description":"Áo thun cotton 100%, form rộng.","status":"active","sort_order":0,"updated_at":"2026-12-19T00:00:00.000Z","images":[{"id":"img-ao-1","r2_key":"products/seed-ao-1.jpg","url":"https://media.example.test/products/seed-ao-1.jpg","sort_order":0},{"id":"img-ao-2","r2_key":"products/seed-ao-2.jpg","url":"https://media.example.test/products/seed-ao-2.jpg","sort_order":1}],"specs":[{"label":"Chất liệu","value":"Cotton 100%","sort_order":0}],"variants":[{"id":"var-ao-do-m","name":"Đỏ - M","price":150000,"original_price":200000,"r2_key":null,"image_url":null,"status":"active","sort_order":0},{"id":"var-ao-xanh-l","name":"Xanh - L","price":140000,"original_price":200000,"r2_key":null,"image_url":null,"status":"active","sort_order":1}]},{"id":"prod-mu","slug":"mu-luoi-trai","name":"Mũ lưỡi trai","category_id":"cat-phu-kien","base_price":90000,"original_price":null,"description":"Mũ vải kaki.","status":"active","sort_order":1,"updated_at":"2026-12-19T00:00:00.000Z","images":[{"id":"img-mu-1","r2_key":"products/seed-mu-1.jpg","url":"https://media.example.test/products/seed-mu-1.jpg","sort_order":0}],"specs":[],"variants":[{"id":"var-mu-den","name":"Đen","price":90000,"original_price":null,"r2_key":null,"image_url":null,"status":"out_of_stock","sort_order":0}]}]}', 0, '2026-12-19T00:00:00.000Z', 'idle', NULL, NULL);
