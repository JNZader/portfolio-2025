import type { Post } from '@/types/sanity';
import { PostCard } from './PostCard';

interface PostGridProps {
  posts: Post[];
}

function getPostGridClass(count: number): string {
  if (count === 1) return 'grid max-w-2xl gap-8';
  if (count === 2) return 'grid gap-8 md:grid-cols-2';
  return 'grid gap-8 sm:grid-cols-2 lg:grid-cols-3';
}

export function PostGrid({ posts }: Readonly<PostGridProps>) {
  const gridClassName = getPostGridClass(posts.length);

  return (
    <div className={gridClassName}>
      {posts.map((post, index) => (
        <PostCard key={post._id} post={post} priority={index < 3} />
      ))}
    </div>
  );
}
