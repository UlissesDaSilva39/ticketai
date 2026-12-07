import PostActions from "./PostActions";
import CommentThread from "./CommentThread";
import PostAudioBar from "./PostAudioBar";
import TipButton from "@/components/coins/TipButton";

export type PostCardProps = {
  post: {
    id: string;
    body: string;
    created_at: string;
    like_count: number;
    comment_count: number;
    share_count: number;
    author_id: string;
    image_url?: string | null;
    video_url?: string | null;
    audio_url?: string | null;
    audio_title?: string | null;
    audio_artist?: string | null;
  };
  author: {
    name: string;
    username: string | null;
    avatar: string | null;
  } | null;
  liked: boolean;
  comments: Array<{
    id: string;
    body: string;
    authorName: string;
    authorAvatar: string | null;
    createdAt?: string;
  }>;
  fmtTime: (iso: string) => string;
  /** Show the Tip button (signed in and not the post's author). */
  canTip?: boolean;
};

export default function PostCard({ post, author, liked, comments, fmtTime, canTip = false }: PostCardProps) {
  const name = author?.name || "Someone";
  const initials = name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  const threadComments = comments.map((c) => ({
    id: c.id,
    body: c.body,
    authorName: c.authorName,
    authorAvatar: c.authorAvatar,
    createdAt: c.createdAt || post.created_at,
  }));

  return (
    <article data-testid="post-card" className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
      <div className="p-4">
        <div className="flex items-center gap-3 mb-3">
          {author?.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={author.avatar}
              alt={name}
              className="w-10 h-10 rounded-full object-cover shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center text-sm font-medium text-gray-700 dark:text-gray-300 shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium truncate">{name}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400" title={post.created_at}>{fmtTime(post.created_at)}</p>
          </div>
        </div>

        {post.body ? (
          <p className="text-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap">{post.body}</p>
        ) : null}

        {post.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.image_url}
            alt=""
            className="mt-3 rounded-xl w-full max-h-96 object-cover"
          />
        ) : null}

        {post.video_url ? (
          <video
            src={post.video_url}
            controls
            playsInline
            preload="metadata"
            className="mt-3 rounded-xl w-full max-h-96 bg-black text-white"
          />
        ) : null}

        {post.audio_url ? (
          <PostAudioBar
            postId={post.id}
            audioUrl={post.audio_url}
            title={post.audio_title ?? undefined}
            artist={post.audio_artist ?? undefined}
          />
        ) : null}

        <PostActions
          postId={post.id}
          initialLiked={liked}
          initialLikes={post.like_count}
          initialComments={post.comment_count}
          initialShares={post.share_count}
          extra={canTip ? <TipButton targetType="post" targetId={post.id} creatorName={name} className="flex items-center gap-1.5 hover:text-emerald-600 transition-colors [&>svg]:w-4 [&>svg]:h-4" /> : null}
        />
      </div>

      {threadComments.length > 0 ? (
        <CommentThread comments={threadComments} />
      ) : null}
    </article>
  );
}

