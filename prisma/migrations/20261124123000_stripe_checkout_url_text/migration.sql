-- Stripe hosted Checkout URLs exceed the default MySQL VARCHAR(191) limit.
ALTER TABLE `Payment` MODIFY `checkoutUrl` TEXT NULL;
