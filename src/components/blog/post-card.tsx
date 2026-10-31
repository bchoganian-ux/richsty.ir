import Link from "next/link";
import type { PublicPostCard } from "@/lib/blog/service";
import { formatJalaliDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";

export function PostCard({ post, headingLevel = "h2" }: { post: PublicPostCard; headingLevel?: "h2" | "h3" }) {
  const H = headingLevel;
  return (
    <Link href={`/blog/${post.slug}`} className="group block" data-testid="post-card">
      <Card className="flex h-full flex-col gap-3 p-4 transition-colors group-hover:border-accent">
        {post.image && (
          // eslint-disable-next-line @next/next/no-img-element -- our own public WebP
          <img src={post.image.url} alt={post.image.alt} loading="lazy" width={400} height={225} className="aspect-video w-full rounded-xl object-cover" />
        )}
        <H className="font-bold">{post.title}</H>
        {post.excerpt && <p className="text-sm text-muted">{post.excerpt}</p>}
        <p className="mt-auto text-xs text-muted">
          {post.category?.name && `${post.category.name} · `}
          {post.publishedAt && formatJalaliDateTime(post.publishedAt).split("،")[0]}
        </p>
      </Card>
    </Link>
  );
}
