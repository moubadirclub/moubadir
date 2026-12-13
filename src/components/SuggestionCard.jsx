"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Pencil, Send, Trash2, X } from "lucide-react";
import Image from "next/image";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";
import { deleteSuggestionWithComments } from "@/lib/suggestions";

export default function SuggestionCard({
  suggestion,
  userId,
  userName,
  isAdmin,
  t,
  onVote,
  onDeleted,
}) {
  const [comments, setComments] = useState([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [editingCommentId, setEditingCommentId] = useState("");
  const [editingText, setEditingText] = useState("");
  const [error, setError] = useState("");
  const isOwner = suggestion.authorId === userId;

  useEffect(() => {
    if (!firebaseEnabled || !commentsOpen) return undefined;
    return onSnapshot(
      query(collection(db, "suggestions", suggestion.id, "comments"), orderBy("createdAt", "asc")),
      (snapshot) => setComments(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (loadError) => setError(loadError.message)
    );
  }, [commentsOpen, suggestion.id]);

  const handleDeleteSuggestion = async () => {
    if (!window.confirm(t("suggestions.deleteSuggestionConfirm"))) return;
    setError("");
    try {
      if (firebaseEnabled) await deleteSuggestionWithComments(suggestion.id);
      onDeleted(suggestion.id);
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const handleVote = async () => {
    setError("");
    try {
      await onVote(suggestion);
    } catch (voteError) {
      setError(voteError.message);
    }
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const text = commentText.trim();
    if (!text || !userId) return;
    setError("");
    try {
      const comment = {
        authorId: userId,
        authorName: userName || t("ui.dashboard.volunteer"),
        text,
        createdAt: firebaseEnabled ? serverTimestamp() : null,
      };
      if (firebaseEnabled) {
        await addDoc(collection(db, "suggestions", suggestion.id, "comments"), comment);
      } else {
        setComments((items) => [...items, { id: String(Date.now()), ...comment }]);
      }
      setCommentText("");
    } catch (commentError) {
      setError(commentError.message);
    }
  };

  const saveComment = async (event) => {
    event.preventDefault();
    const text = editingText.trim();
    if (!text || !editingCommentId) return;
    setError("");
    try {
      if (firebaseEnabled) {
        await updateDoc(doc(db, "suggestions", suggestion.id, "comments", editingCommentId), {
          text,
          updatedAt: serverTimestamp(),
        });
      } else {
        setComments((items) => items.map((item) => item.id === editingCommentId ? { ...item, text } : item));
      }
      setEditingCommentId("");
      setEditingText("");
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  const removeComment = async (commentId) => {
    if (!window.confirm(t("suggestions.deleteCommentConfirm"))) return;
    setError("");
    try {
      if (firebaseEnabled) {
        await deleteDoc(doc(db, "suggestions", suggestion.id, "comments", commentId));
      } else {
        setComments((items) => items.filter((item) => item.id !== commentId));
      }
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  return (
    <article className="suggestion-card">
      <div className="suggestion-author">
        {suggestion.authorPhoto
          ? <Image src={suggestion.authorPhoto} alt="" width={38} height={38} unoptimized />
          : <span>{suggestion.authorName?.[0] || "م"}</span>}
        <div>
          <strong>{suggestion.authorName || t("ui.dashboard.volunteer")}</strong>
          <small>{suggestion.authorWilaya || t("ui.dashboard.volunteerLocationUnknown")}</small>
        </div>
      </div>
      <h3>{suggestion.title}</h3>
      {isOwner && suggestion.status && suggestion.status !== "approved" && (
        <p className="challenge-status">
          {suggestion.status === "rejected" ? t("ui.admin.rejected") : t("ui.admin.pendingApproval")}
        </p>
      )}
      <div className="suggestion-card-actions">
        <button
          type="button"
          className="suggestion-vote-button"
          onClick={handleVote}
          disabled={suggestion.status === "pending" || suggestion.status === "rejected" || suggestion.supportedBy?.includes(userId)}
        >
          {suggestion.status === "pending" ? t("ui.admin.pendingApproval")
            : suggestion.status === "rejected" ? t("ui.admin.rejected")
              : suggestion.supportedBy?.includes(userId) ? t("ui.dashboard.supported")
                : `${t("ui.dashboard.support")} • ${suggestion.votes || 0}`}
        </button>
        <button
          type="button"
          className="suggestion-comments-toggle"
          onClick={() => setCommentsOpen((open) => !open)}
          aria-expanded={commentsOpen}
        >
          <MessageCircle size={16} />
          {t("suggestions.comments")}
          {comments.length > 0 && <span>{comments.length}</span>}
        </button>
        {(isOwner || isAdmin) && (
          <button type="button" className="suggestion-delete-button" onClick={handleDeleteSuggestion} aria-label={t("suggestions.deleteSuggestion")}>
            <Trash2 size={16} />
            {t("suggestions.deleteSuggestion")}
          </button>
        )}
      </div>
      {commentsOpen && (
        <div className="suggestion-comments">
          {comments.length === 0
            ? <p className="suggestion-comments-empty">{t("suggestions.noComments")}</p>
            : comments.map((comment) => (
              <article className="suggestion-comment" key={comment.id}>
                <div className="suggestion-comment-heading">
                  <strong>{comment.authorName || t("ui.dashboard.volunteer")}</strong>
                  {comment.authorId === userId && editingCommentId !== comment.id && (
                    <span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommentId(comment.id);
                          setEditingText(comment.text || "");
                        }}
                        aria-label={t("suggestions.editComment")}
                      ><Pencil size={14} /></button>
                      <button type="button" onClick={() => removeComment(comment.id)} aria-label={t("suggestions.deleteComment")}>
                        <Trash2 size={14} />
                      </button>
                    </span>
                  )}
                </div>
                {editingCommentId === comment.id ? (
                  <form className="suggestion-comment-form" onSubmit={saveComment}>
                    <input value={editingText} onChange={(event) => setEditingText(event.target.value)} maxLength={1000} required />
                    <button type="submit" aria-label={t("common.save")}><Send size={15} /></button>
                    <button type="button" onClick={() => { setEditingCommentId(""); setEditingText(""); }} aria-label={t("suggestions.cancelEdit")}>
                      <X size={15} />
                    </button>
                  </form>
                ) : <p>{comment.text}</p>}
              </article>
            ))}
          {userId && (
            <form className="suggestion-comment-form" onSubmit={submitComment}>
              <input
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                placeholder={t("suggestions.commentPlaceholder")}
                maxLength={1000}
                required
              />
              <button type="submit" aria-label={t("suggestions.addComment")}><Send size={15} /></button>
            </form>
          )}
        </div>
      )}
      {error && <p className="form-error suggestion-card-error" role="alert">{error}</p>}
    </article>
  );
}
