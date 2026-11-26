ALTER TABLE "RecurringPayment"
  ADD CONSTRAINT "RecurringPayment_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "UserProfile"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
