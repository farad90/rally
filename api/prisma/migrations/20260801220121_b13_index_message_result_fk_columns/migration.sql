-- CreateIndex
CREATE INDEX "messages_senderId_idx" ON "messages"("senderId");

-- CreateIndex
CREATE INDEX "results_reportedByUserId_idx" ON "results"("reportedByUserId");

-- CreateIndex
CREATE INDEX "results_confirmedByUserId_idx" ON "results"("confirmedByUserId");
