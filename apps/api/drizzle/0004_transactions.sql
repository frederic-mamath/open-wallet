CREATE TYPE "public"."transaction_kind" AS ENUM('income', 'spending', 'saving', 'transfer');--> statement-breakpoint
CREATE TABLE "payee_rule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"payee" text NOT NULL,
	"kind" "transaction_kind" NOT NULL,
	"category_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payee_rule_user_id_payee_unique" UNIQUE("user_id","payee")
);
--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "payee" text NOT NULL;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "kind" "transaction_kind" NOT NULL;--> statement-breakpoint
ALTER TABLE "payee_rule" ADD CONSTRAINT "payee_rule_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payee_rule" ADD CONSTRAINT "payee_rule_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transaction_payee_index" ON "transaction" USING btree ("payee");