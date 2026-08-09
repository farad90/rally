/**
 * Instagram-style comments — the real bottom-sheet comment thread. Opened
 * from a feed card's comment icon/count (`ActivityEngagement`,
 * feed-cards.tsx) — the card itself never shows inline comments anymore,
 * only the icon + total count, per the rebuild's own §1.
 *
 * Top-level comments are paginated (cursor, newest-first, same
 * before/nextBefore convention as everywhere else in this app); replies
 * to a given top-level comment are fetched on demand behind a "View N
 * replies" row and cached locally once fetched, never eagerly loaded with
 * the page. Comment-level likes are optimistic, same rollback-on-failure
 * shape as the Activity-level like toggle already established elsewhere.
 * @mentions are picked via the existing `UserSearchPicker` (no new global
 * search built) and stored as real userId references — see
 * src/lib/mentions.ts for the full tokenize/detokenize design and why.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { Feather, FontAwesome } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Avatar, SheetHandle, TextField, useFonts2 } from '@/components/ui';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { color, radius, space } from '@/theme/tokens';
import { fmtNum } from '@/i18n';
import { relFromIso } from '@/components/feed-cards';
import { apiFetch } from '@/api/client';
import { ApiError } from '@/api/errors';
import { CommentDto, CommentsPage, UserSearchResult } from '@/api/types';
import { useAuthStore } from '@/store/auth';
import { useToastStore } from '@/store/toast';
import { searchUsers } from '@/store/social';
import {
  ContentSegment, PendingMention, detokenizeToPlainText, parseContentSegments, tokenizeComposerText,
} from '@/lib/mentions';

function showActionError(err: unknown, title: string) {
  Alert.alert(title, err instanceof ApiError ? err.message : undefined);
}

/* ------------------------------------------------------------------ */
/* Mention text rendering — tappable spans, navigates to the profile.  */
/* ------------------------------------------------------------------ */
function MentionText({ content, mentions, style }: {
  content: string; mentions: CommentDto['mentions']; style: object;
}) {
  const router = useRouter();
  const segments: ContentSegment[] = parseContentSegments(content, mentions);
  return (
    <Text style={style}>
      {segments.map((seg, i) =>
        seg.type === 'mention' ? (
          <Text
            key={i}
            style={ct.mentionSpan}
            onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: seg.userId } })}
          >
            {seg.value}
          </Text>
        ) : (
          <Text key={i}>{seg.value}</Text>
        ),
      )}
    </Text>
  );
}

/* ------------------------------------------------------------------ */
/* Mention picker — thin Modal wrapper around the existing              */
/* UserSearchPicker (src/components/ui.tsx), nothing new to search with. */
/* ------------------------------------------------------------------ */
function MentionPickerModal({ visible, onPick, onClose }: {
  visible: boolean; onPick: (u: UserSearchResult) => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);

  useEffect(() => {
    if (!visible) { setQuery(''); setResults([]); }
  }, [visible]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) { setResults([]); return; }
    let cancelled = false;
    const handle = setTimeout(() => {
      searchUsers(trimmed).then((r) => { if (!cancelled) setResults(r); }).catch(() => {});
    }, 300);
    return () => { cancelled = true; clearTimeout(handle); };
  }, [query]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={ct.mentionBackdrop} onPress={onClose}>
        <Pressable style={ct.mentionSheet} onPress={(e) => e.stopPropagation()}>
          <Text style={[ct.mentionTitle, { fontFamily: f.bodyBold }]}>{t('mention_picker_title')}</Text>
          <TextField value={query} onChangeText={setQuery} placeholder={t('user_search_placeholder')} autoCapitalize="none" />
          {results.map((u) => (
            <Pressable key={u.id} style={ct.mentionResultRow} onPress={() => onPick(u)}>
              <Avatar initials={u.initials} tone={u.tone} photoUrl={u.avatarUrl} size={32} />
              <View>
                <Text style={[ct.mentionResultName, { fontFamily: f.bodyMed }]}>{u.name}</Text>
                <Text style={[ct.mentionResultUsername, { fontFamily: f.body }]}>{`@${u.username}`}</Text>
              </View>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* One comment row — Instagram item shape: avatar, name, text (with      */
/* live mentions), time, heart+count, Reply, "View N replies".          */
/* ------------------------------------------------------------------ */
function CommentItem({
  comment, isReply, myUserId, repliesExpanded, repliesLoading, replies,
  onToggleLike, onReply, onToggleReplies, onEdit, onRequestDelete, onReport,
}: {
  comment: CommentDto; isReply?: boolean; myUserId?: string;
  repliesExpanded?: boolean; repliesLoading?: boolean; replies?: CommentDto[];
  onToggleLike: (id: string, liked: boolean) => void;
  onReply: (topLevelId: string, authorId: string, name: string) => void;
  onToggleReplies?: (id: string) => void;
  onEdit: (comment: CommentDto) => void;
  onRequestDelete: (id: string) => void;
  onReport: (id: string) => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const goToAuthor = () => router.push({ pathname: '/profile/[userId]', params: { userId: comment.authorId } });
  const topLevelId = comment.parentCommentId ?? comment.id;
  const isMine = comment.authorId === myUserId;

  if (comment.deleted) {
    return (
      <View style={[ct.row, isReply && ct.rowReply]}>
        <Text style={[ct.deletedText, { fontFamily: f.body }]}>{t('comment_deleted_placeholder')}</Text>
      </View>
    );
  }

  return (
    <View style={[ct.row, isReply && ct.rowReply]}>
      <Pressable onPress={goToAuthor}>
        <Avatar initials={comment.authorInitials} tone={comment.authorTone} photoUrl={comment.authorAvatarUrl} size={isReply ? 26 : 32} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={ct.bubbleRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 }}>
              <Pressable onPress={goToAuthor}>
                <Text style={[ct.authorName, { fontFamily: f.bodyBold }]}>{comment.authorName}</Text>
              </Pressable>
              <Text style={[ct.meta, { fontFamily: f.body }]}>{`@${comment.authorUsername}`}</Text>
              <Text style={[ct.meta, { fontFamily: f.body }]}>{relFromIso(comment.createdAt)}</Text>
              {comment.editedAt ? <Text style={[ct.meta, { fontFamily: f.body }]}>· {t('comment_edited_tag')}</Text> : null}
            </View>
            <MentionText content={comment.content ?? ''} mentions={comment.mentions} style={[ct.contentText, { fontFamily: f.body }]} />
          </View>
          <Pressable style={ct.likeCol} onPress={() => onToggleLike(comment.id, comment.likedByMe)} hitSlop={8}>
            <FontAwesome name={comment.likedByMe ? 'heart' : 'heart-o'} size={13} color={comment.likedByMe ? color.likeRed : color.ink3} />
            {comment.likesCount > 0 ? <Text style={ct.likeCount}>{fmtNum(comment.likesCount)}</Text> : null}
          </Pressable>
        </View>

        <View style={ct.actionsRow}>
          <Pressable onPress={() => onReply(topLevelId, comment.authorId, comment.authorName)} hitSlop={6}>
            <Text style={[ct.actionText, { fontFamily: f.bodyMed }]}>{t('comment_reply')}</Text>
          </Pressable>
          {comment.canEdit ? (
            <Pressable onPress={() => onEdit(comment)} hitSlop={6}>
              <Text style={[ct.actionText, { fontFamily: f.bodyMed }]}>{t('comment_edit')}</Text>
            </Pressable>
          ) : null}
          {comment.canDelete ? (
            <Pressable onPress={() => onRequestDelete(comment.id)} hitSlop={6}>
              <Text style={[ct.actionText, { fontFamily: f.bodyMed, color: color.loss }]}>{t('comment_delete')}</Text>
            </Pressable>
          ) : null}
          {!isMine ? (
            <Pressable onPress={() => onReport(comment.id)} hitSlop={6}>
              <Text style={[ct.actionText, { fontFamily: f.bodyMed }]}>{t('comment_report')}</Text>
            </Pressable>
          ) : null}
        </View>

        {!isReply && comment.repliesCount > 0 && onToggleReplies ? (
          <Pressable style={ct.viewRepliesRow} onPress={() => onToggleReplies(comment.id)} hitSlop={4}>
            <View style={ct.viewRepliesLine} />
            <Text style={[ct.viewRepliesText, { fontFamily: f.bodyMed }]}>
              {repliesExpanded ? t('hide_replies') : t('view_n_replies', { n: fmtNum(comment.repliesCount) })}
            </Text>
          </Pressable>
        ) : null}

        {!isReply && repliesExpanded ? (
          repliesLoading ? (
            <ActivityIndicator color={color.court} style={{ marginTop: space.sm }} />
          ) : (
            (replies ?? []).map((r) => (
              <CommentItem
                key={r.id}
                comment={r}
                isReply
                myUserId={myUserId}
                onToggleLike={onToggleLike}
                onReply={onReply}
                onEdit={onEdit}
                onRequestDelete={onRequestDelete}
                onReport={onReport}
              />
            ))
          )
        ) : null}
      </View>
    </View>
  );
}

export function CommentsModal({ activityId, visible, onClose, commentCount, onCountChange }: {
  activityId: string; visible: boolean; onClose: () => void;
  commentCount: number; onCountChange: (n: number) => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const myUserId = useAuthStore((s) => s.user?.id);
  const errorTitle = t('upload_error_title');

  const [items, setItems] = useState<CommentDto[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [repliesByParent, setRepliesByParent] = useState<Map<string, CommentDto[]>>(new Map());
  const [loadingReplies, setLoadingReplies] = useState<Set<string>>(new Set());

  const [draft, setDraft] = useState('');
  const [pendingMentions, setPendingMentions] = useState<PendingMention[]>([]);
  const [posting, setPosting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{ topLevelId: string; authorId: string; name: string } | null>(null);
  const [editingComment, setEditingComment] = useState<CommentDto | null>(null);
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingReportId, setPendingReportId] = useState<string | null>(null);
  const listRef = useRef<FlatList<CommentDto>>(null);

  const loadFirstPage = useCallback(async () => {
    setLoading(true);
    try {
      const page = await apiFetch<CommentsPage>(`/activities/${activityId}/comments`);
      setItems(page.items);
      setNextBefore(page.nextBefore);
    } catch {
      setItems([]);
      setNextBefore(null);
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  useEffect(() => {
    if (visible && items == null) loadFirstPage();
  }, [visible, items, loadFirstPage]);

  useEffect(() => {
    if (!visible) {
      setItems(null);
      setNextBefore(null);
      setExpandedReplies(new Set());
      setRepliesByParent(new Map());
      setDraft('');
      setPendingMentions([]);
      setReplyingTo(null);
      setEditingComment(null);
    }
  }, [visible]);

  const loadMore = async () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await apiFetch<CommentsPage>(
        `/activities/${activityId}/comments?before=${encodeURIComponent(nextBefore)}`,
      );
      setItems((prev) => [...(prev ?? []), ...page.items]);
      setNextBefore(page.nextBefore);
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleReplies = async (commentId: string) => {
    const next = new Set(expandedReplies);
    if (next.has(commentId)) {
      next.delete(commentId);
      setExpandedReplies(next);
      return;
    }
    next.add(commentId);
    setExpandedReplies(next);
    if (!repliesByParent.has(commentId)) {
      setLoadingReplies((prev) => new Set(prev).add(commentId));
      try {
        const replies = await apiFetch<CommentDto[]>(`/comments/${commentId}/replies`);
        setRepliesByParent((prev) => new Map(prev).set(commentId, replies));
      } catch {
        setRepliesByParent((prev) => new Map(prev).set(commentId, []));
      } finally {
        setLoadingReplies((prev) => { const s = new Set(prev); s.delete(commentId); return s; });
      }
    }
  };

  const updateCommentEverywhere = (updated: CommentDto) => {
    setItems((prev) => (prev ?? []).map((c) => (c.id === updated.id ? updated : c)));
    setRepliesByParent((prev) => {
      const next = new Map(prev);
      for (const [parentId, list] of next) {
        next.set(parentId, list.map((c) => (c.id === updated.id ? updated : c)));
      }
      return next;
    });
  };

  const toggleCommentLike = async (commentId: string, currentlyLiked: boolean) => {
    // Optimistic — same rollback-on-failure shape as the Activity-level
    // like toggle in ActivityEngagement.
    const apply = (delta: number, liked: boolean) => {
      setItems((prev) => (prev ?? []).map((c) => (c.id === commentId ? { ...c, likesCount: c.likesCount + delta, likedByMe: liked } : c)));
      setRepliesByParent((prev) => {
        const next = new Map(prev);
        for (const [parentId, list] of next) {
          next.set(parentId, list.map((c) => (c.id === commentId ? { ...c, likesCount: c.likesCount + delta, likedByMe: liked } : c)));
        }
        return next;
      });
    };
    apply(currentlyLiked ? -1 : 1, !currentlyLiked);
    try {
      await apiFetch(`/comments/${commentId}/likes`, { method: currentlyLiked ? 'DELETE' : 'POST' });
    } catch (err) {
      apply(currentlyLiked ? 1 : -1, currentlyLiked);
      showActionError(err, errorTitle);
    }
  };

  const startReply = (topLevelId: string, authorId: string, name: string) => {
    setEditingComment(null);
    setReplyingTo({ topLevelId, authorId, name });
    setDraft((d) => (d.trim() ? d : `@${name} `));
    setPendingMentions((prev) => (prev.some((m) => m.userId === authorId) ? prev : [...prev, { userId: authorId, name }]));
  };

  const startEdit = (comment: CommentDto) => {
    setReplyingTo(null);
    setEditingComment(comment);
    setDraft(detokenizeToPlainText(comment.content ?? '', comment.mentions));
    setPendingMentions(comment.mentions.map((m) => ({ userId: m.userId, name: m.name })));
  };

  const cancelComposerContext = () => {
    setReplyingTo(null);
    setEditingComment(null);
    setDraft('');
    setPendingMentions([]);
  };

  const onPickMention = (u: UserSearchResult) => {
    setMentionPickerOpen(false);
    setDraft((d) => `${d}${d && !d.endsWith(' ') ? ' ' : ''}@${u.name} `);
    setPendingMentions((prev) => (prev.some((m) => m.userId === u.id) ? prev : [...prev, { userId: u.id, name: u.name }]));
  };

  const submit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || posting) return;
    setPosting(true);
    const tokenized = tokenizeComposerText(draft, pendingMentions);
    const mentionedUserIds = pendingMentions.map((m) => m.userId);
    try {
      if (editingComment) {
        const updated = await apiFetch<CommentDto>(`/comments/${editingComment.id}`, {
          method: 'PATCH',
          body: { content: tokenized, mentionedUserIds },
        });
        updateCommentEverywhere(updated);
      } else {
        const created = await apiFetch<CommentDto>(`/activities/${activityId}/comments`, {
          method: 'POST',
          body: { content: tokenized, parentCommentId: replyingTo?.topLevelId, mentionedUserIds },
        });
        if (replyingTo) {
          setItems((prev) => (prev ?? []).map((c) => (c.id === replyingTo.topLevelId ? { ...c, repliesCount: c.repliesCount + 1 } : c)));
          setRepliesByParent((prev) => {
            const next = new Map(prev);
            next.set(replyingTo.topLevelId, [...(next.get(replyingTo.topLevelId) ?? []), created]);
            return next;
          });
          setExpandedReplies((prev) => new Set(prev).add(replyingTo.topLevelId));
        } else {
          setItems((prev) => [created, ...(prev ?? [])]);
        }
        onCountChange(commentCount + 1);
      }
      cancelComposerContext();
    } catch (err) {
      showActionError(err, errorTitle);
    } finally {
      setPosting(false);
    }
  };

  const confirmDelete = async () => {
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    if (!id) return;
    try {
      const updated = await apiFetch<CommentDto>(`/comments/${id}`, { method: 'DELETE' });
      updateCommentEverywhere(updated);
      onCountChange(Math.max(0, commentCount - 1));
    } catch (err) {
      showActionError(err, errorTitle);
    }
  };

  const confirmReport = async () => {
    const id = pendingReportId;
    setPendingReportId(null);
    if (!id) return;
    try {
      await apiFetch(`/comments/${id}/report`, { method: 'POST', body: {} });
      useToastStore.getState().show('comment_reported_toast', 'info');
    } catch (err) {
      showActionError(err, errorTitle);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={ct.backdrop}>
        <View style={ct.sheet}>
          <SheetHandle onDismiss={onClose} />
          <Text style={[ct.title, { fontFamily: f.bodyBold }]}>{t('comments_modal_title')}</Text>

          {loading ? (
            <ActivityIndicator color={color.court} style={{ marginVertical: space.lg }} />
          ) : (items ?? []).length === 0 ? (
            <Text style={[ct.emptyText, { fontFamily: f.body }]}>{t('comments_empty')}</Text>
          ) : (
            <FlatList
              ref={listRef}
              data={items ?? []}
              keyExtractor={(c) => c.id}
              style={ct.list}
              renderItem={({ item }) => (
                <CommentItem
                  comment={item}
                  myUserId={myUserId}
                  repliesExpanded={expandedReplies.has(item.id)}
                  repliesLoading={loadingReplies.has(item.id)}
                  replies={repliesByParent.get(item.id)}
                  onToggleLike={toggleCommentLike}
                  onReply={startReply}
                  onToggleReplies={toggleReplies}
                  onEdit={startEdit}
                  onRequestDelete={setPendingDeleteId}
                  onReport={setPendingReportId}
                />
              )}
              onEndReached={loadMore}
              onEndReachedThreshold={0.4}
              ListFooterComponent={loadingMore ? <ActivityIndicator color={color.court} style={{ marginVertical: space.sm }} /> : null}
            />
          )}

          {replyingTo || editingComment ? (
            <View style={ct.contextRow}>
              <Text style={[ct.contextText, { fontFamily: f.body }]}>
                {editingComment ? t('comment_editing_label') : t('replying_to_label', { name: replyingTo!.name })}
              </Text>
              <Pressable onPress={cancelComposerContext} hitSlop={6}>
                <Feather name="x" size={14} color={color.ink2} />
              </Pressable>
            </View>
          ) : null}

          <View style={ct.composerRow}>
            <Pressable style={ct.mentionBtn} onPress={() => setMentionPickerOpen(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('mention_button_label')}>
              <Text style={ct.mentionBtnText}>@</Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <TextField value={draft} onChangeText={setDraft} placeholder={t('comment_placeholder')} multiline />
            </View>
            <Pressable
              onPress={submit}
              disabled={!draft.trim() || posting}
              style={[ct.postBtn, (!draft.trim() || posting) && { opacity: 0.5 }]}
            >
              <Text style={[ct.postBtnText, { fontFamily: f.bodyBold }]}>{t('comment_post')}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <MentionPickerModal visible={mentionPickerOpen} onPick={onPickMention} onClose={() => setMentionPickerOpen(false)} />

      <ConfirmDialog
        visible={pendingDeleteId != null}
        title={t('comment_delete_confirm_title')}
        message={t('comment_delete_confirm_body')}
        confirmLabel={t('comment_delete')}
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
      <ConfirmDialog
        visible={pendingReportId != null}
        title={t('comment_report_confirm_title')}
        message={t('comment_report_confirm_body')}
        confirmLabel={t('comment_report')}
        destructive
        onConfirm={confirmReport}
        onCancel={() => setPendingReportId(null)}
      />
    </Modal>
  );
}

const ct = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(16,22,27,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: color.paper, borderTopStartRadius: radius.card, borderTopEndRadius: radius.card,
    paddingHorizontal: space.lg, paddingTop: space.sm, height: '85%',
  },
  title: { fontSize: 16, color: color.ink, textAlign: 'center', marginBottom: space.sm },
  emptyText: { fontSize: 13, color: color.ink3, textAlign: 'center', marginVertical: space.lg },
  list: { flex: 1 },

  row: { flexDirection: 'row', gap: 10, paddingVertical: 10 },
  rowReply: { marginStart: 36, paddingVertical: 8 },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  authorName: { fontSize: 13, color: color.ink },
  meta: { fontSize: 11.5, color: color.ink3 },
  contentText: { fontSize: 13.5, color: color.ink, lineHeight: 18, marginTop: 2 },
  mentionSpan: { color: color.court, fontWeight: '600' as const },
  deletedText: { fontSize: 12.5, color: color.ink3, fontStyle: 'italic' },

  likeCol: { alignItems: 'center', gap: 2, paddingTop: 2, minWidth: 28 },
  likeCount: { fontSize: 10.5, color: color.ink3 },

  actionsRow: { flexDirection: 'row', gap: 14, marginTop: 4 },
  actionText: { fontSize: 12, color: color.ink2 },

  viewRepliesRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  viewRepliesLine: { width: 24, height: 1, backgroundColor: color.line },
  viewRepliesText: { fontSize: 12, color: color.ink2 },

  contextRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 6 },
  contextText: { fontSize: 12, color: color.ink2 },

  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: space.sm },
  mentionBtn: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  mentionBtnText: { fontSize: 16, color: color.court, fontWeight: '700' as const },
  postBtn: { borderRadius: radius.btn, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: color.court, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  postBtnText: { fontSize: 12.5, color: color.white },

  mentionBackdrop: { flex: 1, backgroundColor: 'rgba(16,22,27,0.5)', justifyContent: 'flex-end' },
  mentionSheet: { backgroundColor: color.paper, borderTopStartRadius: radius.card, borderTopEndRadius: radius.card, padding: space.lg, maxHeight: '60%' },
  mentionTitle: { fontSize: 15, color: color.ink, marginBottom: space.sm },
  mentionResultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  mentionResultName: { fontSize: 13.5, color: color.ink },
  mentionResultUsername: { fontSize: 11.5, color: color.ink3, marginTop: 1 },
});
