ALTER TABLE "forum_replies" ADD COLUMN "author_kind" text DEFAULT 'student' NOT NULL;--> statement-breakpoint
ALTER TABLE "forum_replies" ADD COLUMN "guest_role" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "forum_topics" ADD COLUMN "author_kind" text DEFAULT 'student' NOT NULL;--> statement-breakpoint
ALTER TABLE "forum_topics" ADD COLUMN "guest_role" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "author_kind" text DEFAULT 'student' NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "guest_role" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "suggestions" ADD COLUMN "author_kind" text DEFAULT 'student' NOT NULL;--> statement-breakpoint
ALTER TABLE "suggestions" ADD COLUMN "guest_role" text DEFAULT '' NOT NULL;