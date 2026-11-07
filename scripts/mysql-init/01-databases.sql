CREATE DATABASE IF NOT EXISTS marketplace CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS marketplace_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS marketplace_e2e CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON marketplace.* TO 'marketplace'@'%';
GRANT ALL PRIVILEGES ON marketplace_test.* TO 'marketplace'@'%';
GRANT ALL PRIVILEGES ON marketplace_e2e.* TO 'marketplace'@'%';
FLUSH PRIVILEGES;
