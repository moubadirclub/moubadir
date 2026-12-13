import { collection, deleteDoc, doc, getDocs, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";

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
