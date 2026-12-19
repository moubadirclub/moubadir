import { collection, deleteDoc, doc, getDocs, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";

function getTimestampMillis(value) {
  if (value == null) return null;
  if (typeof value.toMillis === "function") {
    const millis = value.toMillis();
    return Number.isFinite(millis) ? millis : null;
  }
  if (typeof value.toDate === "function") {
    const millis = value.toDate().getTime();
    return Number.isFinite(millis) ? millis : null;
  }
  if (value instanceof Date) {
    const millis = value.getTime();
    return Number.isFinite(millis) ? millis : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? (value < 1e12 ? value * 1000 : value) : null;
  }
  if (typeof value === "string") {
    const millis = new Date(value).getTime();
    return Number.isFinite(millis) ? millis : null;
  }
  if (typeof value.seconds === "number") return value.seconds * 1000;
  return null;
}

export function getSuggestionTimestamp(suggestion) {
  for (const field of ["createdAt", "created_at", "timestamp"]) {
    const millis = getTimestampMillis(suggestion[field]);
    if (millis !== null) return millis;
  }
  return 0;
}

export function sortSuggestionsByNewest(suggestions) {
  return [...suggestions].sort((left, right) =>
    getSuggestionTimestamp(right) - getSuggestionTimestamp(left)
  );
}

export function getVisibleSuggestions(suggestions, { isAdmin = false, userId } = {}) {
  return sortSuggestionsByNewest(suggestions).filter((suggestion) =>
    isAdmin ||
    suggestion.status === "approved" ||
    !suggestion.status ||
    (userId && suggestion.authorId === userId)
  );
}

export async function deleteSuggestionWithComments(suggestionId) {
  const suggestionRef = doc(db, "suggestions", suggestionId);
  const commentsSnapshot = await getDocs(collection(suggestionRef, "comments"));
  const comments = commentsSnapshot.docs;

  for (let index = 0; index < comments.length; index += 450) {
    const batch = writeBatch(db);
    comments.slice(index, index + 450).forEach((comment) => batch.delete(comment.ref));
    if (index + 450 >= comments.length) batch.delete(suggestionRef);
    await batch.commit();
  }

  if (comments.length === 0) await deleteDoc(suggestionRef);
}
