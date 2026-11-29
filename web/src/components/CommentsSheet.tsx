import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { FaHeart, FaRegHeart } from 'react-icons/fa';
import { FiX } from 'react-icons/fi';
import {
  createComment,
  deleteComment,
  editComment,
  listComments,
  listReplies,
  reportComment,
  setCommentLiked,
  type CommentDto,
} from '../api/comments';
import { ApiError } from '../api/client';
import { useAuthStore } from '../store/auth';
import { fmtNum, fmtRelative, t } from '../i18n';
import { detokenizeToPlainText, mentionedIds, parseContentSegments, tokenizeComposerText, type PendingMention } from '../lib/mentions';
import { Avatar, Button, Spinner } from './ui';
import { UserPicker } from './UserPicker';

const errorText = (e: unknown): string => (e instanceof ApiError ? e.message : t('w_action_failed'));

type ReplyTarget = { topLevelId: string; name: string };

interface ItemHandlers {
  myId: string | undefined;
  onOpenProfile: (userId: string) => void;
  onReply: (comment: CommentDto) => void;
  onEdit: (comment: CommentDto) => void;
  onDelete: (comment: CommentDto) => Promise<void>;
  onError: (message: string) => void;
}

function CommentBody({ comment, onOpenProfile }: { comment: CommentDto; onOpenProfile: (id: string) => void }) {
  return (
    <p className="comment__text" dir="auto">
      {parseContentSegments(comment.content ?? '', comment.mentions).map((seg, i) =>
        seg.type === 'mention' ? (
          <button key={i} type="button" className="comment__mention" onClick={() => onOpenProfile(seg.userId)}>
            <bdi>{seg.value}</bdi>
          </button>
        ) : (
          <span key={i}>{seg.value}</span>
        ),
      )}
    </p>
  );
}

function CommentItem({ comment, handlers }: { comment: CommentDto; handlers: ItemHandlers }) {
  const [liked, setLiked] = useState(comment.likedByMe);
  const [likes, setLikes] = useState(comment.likesCount);
  const [likeBusy, setLikeBusy] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'report' | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [reported, setReported] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setLiked(comment.likedByMe);
    setLikes(comment.likesCount);
  }, [comment.likedByMe, comment.likesCount]);

  const isReply = comment.parentCommentId != null;
  const replies = useQuery({
    queryKey: ['comment-replies', comment.id],
    queryFn: () => listReplies(comment.id),
    enabled: !isReply && expanded,
  });
  // A reply posted into this thread elsewhere in the sheet bumps the count —
  // open the thread so the new reply is visible.
  const previousReplies = useRef(comment.repliesCount);
  useEffect(() => {
    if (comment.repliesCount > previousReplies.current) setExpanded(true);
    previousReplies.current = comment.repliesCount;
  }, [comment.repliesCount]);

  async function toggleLike() {
    if (likeBusy) return;
    const next = !liked;
    setLikeBusy(true);
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    try {
      const result = await setCommentLiked(comment.id, next);
      setLiked(result.likedByMe);
      setLikes(result.count);
    } catch (e) {
      setLiked(!next);
      setLikes((n) => n + (next ? -1 : 1));
      handlers.onError(errorText(e));
    } finally {
      setLikeBusy(false);
    }
  }

  async function runConfirmed() {
    setConfirmBusy(true);
    try {
      if (confirm === 'delete') {
        await handlers.onDelete(comment);
      } else {
        await reportComment(comment.id);
        setReported(true);
      }
      setConfirm(null);
    } catch (e) {
      handlers.onError(errorText(e));
    } finally {
      setConfirmBusy(false);
    }
  }

  const thread = !isReply && comment.repliesCount > 0 && (
    <div className="comment__thread">
      <button type="button" className="comment__action" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
        {expanded ? t('hide_replies') : t('view_n_replies', { n: fmtNum(comment.repliesCount) })}
      </button>
      {expanded &&
        (replies.isLoading ? (
          <Spinner />
        ) : (
          <>
            {replies.data?.map((r) => <CommentItem key={r.id} comment={r} handlers={handlers} />)}
            {replies.isError && (
              <button type="button" className="comment__action" onClick={() => replies.refetch()}>
                {t('w_comments_load_error')}
              </button>
            )}
          </>
        ))}
    </div>
  );

  // A deleted comment keeps its place (and its replies) in the thread.
  if (comment.deleted) {
    return (
      <div className="comment">
        <div className="comment__main">
          <p className="comment__deleted">{t('comment_deleted_placeholder')}</p>
          {thread}
        </div>
      </div>
    );
  }

  return (
    <div className="comment">
      <button type="button" className="comment__avatar" onClick={() => handlers.onOpenProfile(comment.authorId)} aria-label={comment.authorName}>
        <Avatar initials={comment.authorInitials} tone={comment.authorTone} avatarUrl={comment.authorAvatarUrl} size={isReply ? 26 : 32} />
      </button>
      <div className="comment__main">
        <div className="comment__head">
          <button type="button" className="comment__author" onClick={() => handlers.onOpenProfile(comment.authorId)}>
            <bdi>{comment.authorName}</bdi>
          </button>
          <bdi dir="ltr" className="comment__meta">
            @{comment.authorUsername}
          </bdi>
          <span className="comment__meta">{fmtRelative(comment.createdAt)}</span>
          {comment.editedAt && <span className="comment__meta">· {t('comment_edited_tag')}</span>}
        </div>
        <CommentBody comment={comment} onOpenProfile={handlers.onOpenProfile} />

        {confirm ? (
          <div className="comment__confirm" role="alertdialog">
            <span>{t(confirm === 'delete' ? 'comment_delete_confirm_title' : 'comment_report_confirm_title')}</span>
            <span className="comment__meta">
              {t(confirm === 'delete' ? 'comment_delete_confirm_body' : 'comment_report_confirm_body')}
            </span>
            <div className="row">
              <Button size="sm" kind="danger" disabled={confirmBusy} onClick={runConfirmed}>
                {t(confirm === 'delete' ? 'comment_delete' : 'comment_report')}
              </Button>
              <Button size="sm" kind="ghost" disabled={confirmBusy} onClick={() => setConfirm(null)}>
                {t('w_cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="comment__actions">
            <button type="button" className="comment__action" onClick={() => handlers.onReply(comment)}>
              {t('comment_reply')}
            </button>
            {comment.canEdit && (
              <button type="button" className="comment__action" onClick={() => handlers.onEdit(comment)}>
                {t('comment_edit')}
              </button>
            )}
            {comment.canDelete && (
              <button type="button" className="comment__action comment__action--danger" onClick={() => setConfirm('delete')}>
                {t('comment_delete')}
              </button>
            )}
            {comment.authorId !== handlers.myId &&
              (reported ? (
                <span className="comment__meta" role="status">
                  {t('comment_reported_toast')}
                </span>
              ) : (
                <button type="button" className="comment__action" onClick={() => setConfirm('report')}>
                  {t('comment_report')}
                </button>
              ))}
          </div>
        )}
        {thread}
      </div>
      <button
        type="button"
        className={`comment__like${liked ? ' comment__like--on' : ''}`}
        onClick={toggleLike}
        aria-label={t('w_like')}
        aria-pressed={liked}
      >
        {liked ? <FaHeart size={13} /> : <FaRegHeart size={13} />}
        {likes > 0 && <span>{fmtNum(likes)}</span>}
      </button>
    </div>
  );
}

/** The comment thread for one activity: a bottom sheet on small screens, a
 *  centered panel on wide ones. Native <dialog> gives the focus trap,
 *  Escape handling and top-layer stacking. */
export function CommentsSheet({
  activityId,
  onClose,
  onCountChange,
}: {
  activityId: string;
  onClose: () => void;
  onCountChange: (delta: number) => void;
}) {
  const [, navigate] = useLocation();
  const myId = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<PendingMention[]>([]);
  const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(null);
  const [editing, setEditing] = useState<CommentDto | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pages = useInfiniteQuery({
    queryKey: ['comments', activityId],
    queryFn: ({ pageParam }) => listComments(activityId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    refetchOnMount: 'always',
  });
  const items = pages.data?.pages.flatMap((p) => p.items) ?? [];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      dialog?.close();
    };
  }, []);

  function refresh() {
    qc.invalidateQueries({ queryKey: ['comments', activityId] });
    qc.invalidateQueries({ queryKey: ['comment-replies'] });
    // Mark the feed stale but don't refetch it now: a reorder (or a failed
    // request) would unmount the card hosting this open sheet.
    qc.invalidateQueries({ queryKey: ['feed'], refetchType: 'none' });
  }

  function resetComposer() {
    setDraft('');
    setPending([]);
    setReplyingTo(null);
    setEditing(null);
    setPickerOpen(false);
  }

  function track(userId: string, name: string) {
    setPending((prev) => (prev.some((m) => m.userId === userId) ? prev : [...prev, { userId, name }]));
  }

  const handlers: ItemHandlers = {
    myId,
    onOpenProfile: (userId) => {
      onClose();
      navigate(`/players/${userId}`);
    },
    onReply: (comment) => {
      const prefill = comment.authorId === myId ? '' : `@${comment.authorName} `;
      // Swap an untouched previous prefill; never overwrite typed text.
      const untouched = !!editing || !draft.trim() || draft === (replyingTo ? `@${replyingTo.name} ` : '');
      setEditing(null);
      setReplyingTo({ topLevelId: comment.parentCommentId ?? comment.id, name: comment.authorName });
      if (untouched) {
        setDraft(prefill);
        setPending([]);
      }
      if (prefill) track(comment.authorId, comment.authorName);
      inputRef.current?.focus();
    },
    onEdit: (comment) => {
      setReplyingTo(null);
      setEditing(comment);
      setDraft(detokenizeToPlainText(comment.content ?? '', comment.mentions));
      setPending(comment.mentions.map((m) => ({ userId: m.userId, name: m.name })));
      inputRef.current?.focus();
    },
    onDelete: async (comment) => {
      await deleteComment(comment.id);
      if (editing?.id === comment.id) resetComposer();
      onCountChange(-1);
      refresh();
    },
    onError: setError,
  };

  async function submit() {
    if (!draft.trim() || posting) return;
    setPosting(true);
    setError(null);
    const content = tokenizeComposerText(draft.trim(), pending);
    const ids = mentionedIds(content);
    try {
      if (editing) {
        await editComment(editing.id, { content, mentionedUserIds: ids });
      } else {
        await createComment(activityId, { content, parentCommentId: replyingTo?.topLevelId, mentionedUserIds: ids });
        onCountChange(1);
      }
      resetComposer();
      refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPosting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="comments-sheet"
      aria-label={t('comments_modal_title')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (!dialogRef.current?.open) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="comments-sheet__panel">
        <div className="comments-sheet__head">
          <span>{t('comments_modal_title')}</span>
          <button type="button" className="comments-sheet__close" onClick={onClose} aria-label={t('w_close')}>
            <FiX size={18} />
          </button>
        </div>

        <div className="comments-sheet__list">
          {pages.isError && (
            <button type="button" className="comment__action" onClick={() => pages.refetch()}>
              {t('w_comments_load_error')}
            </button>
          )}
          {pages.isLoading ? (
            <Spinner />
          ) : items.length === 0 ? (
            !pages.isError && <p className="comments-sheet__empty">{t('comments_empty')}</p>
          ) : (
            <>
              {items.map((c) => (
                <CommentItem key={c.id} comment={c} handlers={handlers} />
              ))}
              {pages.hasNextPage && (
                <Button size="sm" kind="ghost" block disabled={pages.isFetchingNextPage} onClick={() => pages.fetchNextPage()}>
                  {pages.isFetchingNextPage ? '...' : t('w_load_more')}
                </Button>
              )}
            </>
          )}
        </div>

        <div className="comments-sheet__composer">
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}
          {(replyingTo || editing) && (
            <div className="row row--between">
              <span className="comment__meta">
                {editing ? t('comment_editing_label') : t('replying_to_label', { name: replyingTo!.name })}
              </span>
              <button type="button" className="comment__action" onClick={resetComposer}>
                {t('w_cancel')}
              </button>
            </div>
          )}
          {pickerOpen && (
            <div className="comments-sheet__picker">
              <UserPicker
                selected={null}
                onSelect={(u) => {
                  setDraft((d) => `${d}${d && !d.endsWith(' ') ? ' ' : ''}@${u.name} `);
                  track(u.id, u.name);
                  setPickerOpen(false);
                  inputRef.current?.focus();
                }}
                onClear={() => setPickerOpen(false)}
                placeholder={t('user_search_placeholder')}
              />
            </div>
          )}
          <div className="comments-sheet__row">
            <button
              type="button"
              className="comments-sheet__at"
              onClick={() => setPickerOpen((v) => !v)}
              aria-label={t('mention_button_label')}
              aria-expanded={pickerOpen}
            >
              @
            </button>
            <textarea
              ref={inputRef}
              className="comments-sheet__input"
              dir="auto"
              rows={1}
              maxLength={2000}
              value={draft}
              placeholder={t('comment_placeholder')}
              aria-label={t('comment_placeholder')}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submit();
                }
              }}
            />
            <Button size="sm" kind="primary" disabled={!draft.trim() || posting} onClick={submit}>
              {posting ? '...' : t(editing ? 'comment_save' : 'comment_post')}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
