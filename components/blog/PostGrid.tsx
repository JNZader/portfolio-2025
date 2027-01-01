import type { Post } from '@/types/sanity';
import { PostCard } from './PostCard';

interface PostGridProps {
  posts: Post[];
}

export function PostGrid({ posts }: Readonly<PostGridProps>) {
  const gridClassName =
    posts.length === 1
      ? 'grid max-w-2xl gap-8'
      : posts.length === 2
        ? 'grid gap-8 md:grid-cols-2'
        : 'grid gap-8 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className={gridClassName}>
      {posts.map((post, index) => (
        <PostCard key={post._id} post={post} priority={index < 3} />
      ))}
    </div>
  );
}
