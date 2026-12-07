-- Encrypted Stripe credentials include both an API key and a webhook signing secret.
-- Widen storage without altering existing encrypted values.
ALTER TABLE `IntegrationSetting` MODIFY `secretCiphertext` TEXT NULL;
