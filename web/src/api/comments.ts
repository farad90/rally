import { apiFetch } from './client';

/** Mirrors api/src/engagement/comments.service.ts. */
export interface MentionRef {
  userId: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

export interface CommentDto {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorInitials: string;
  authorTone: string;
  authorAvatarUrl: string | null;
  /** null when deleted — render the placeholder. */
  content: string | null;
  deleted: boolean;
  createdAt: string;
  editedAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
  parentCommentId: string | null;
  likesCount: number;
  likedByMe: boolean;
  repliesCount: number;
  mentions: MentionRef[];
}

export interface CommentsPage {
  items: CommentDto[];
  nextBefore: string | null;
}

export function listComments(activityId: string, before?: string): Promise<CommentsPage> {
  return apiFetch(`/activities/${activityId}/comments`, { query: { before } });
}

export function listReplies(commentId: string): Promise<CommentDto[]> {
  return apiFetch(`/comments/${commentId}/replies`);
}

export function createComment(
  activityId: string,
  body: { content: string; parentCommentId?: string; mentionedUserIds: string[] },
): Promise<CommentDto> {
  return apiFetch(`/activities/${activityId}/comments`, { method: 'POST', body });
}

/* NOTE: edit and delete responses report likesCount/repliesCount as 0, so
 * callers must refetch rather than splice the response into the list. */
export function editComment(
  commentId: string,
  body: { content: string; mentionedUserIds: string[] },
): Promise<CommentDto> {
  return apiFetch(`/comments/${commentId}`, { method: 'PATCH', body });
}

export function deleteComment(commentId: string): Promise<CommentDto> {
  return apiFetch(`/comments/${commentId}`, { method: 'DELETE' });
}

export function setCommentLiked(commentId: string, liked: boolean): Promise<{ count: number; likedByMe: boolean }> {
  return apiFetch(`/comments/${commentId}/likes`, { method: liked ? 'POST' : 'DELETE' });
}

export function reportComment(commentId: string): Promise<unknown> {
  return apiFetch(`/comments/${commentId}/report`, { method: 'POST', body: {} });
}
