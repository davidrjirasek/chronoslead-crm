-- 176: IF NOT EXISTS porque el índice se creó a mano (CONCURRENTLY) en las bases
-- vivas el 26-dic-2026, antes de que esta migración llegara por el deploy.
CREATE INDEX IF NOT EXISTS "message_conv_created_idx" ON "message" USING btree ("conversation_id","created_at" DESC NULLS LAST);