import { useCallback } from 'react';
import { useAppStore } from '../store.js';
import { db } from '../supabase/db';
import { doc, updateDoc, arrayUnion, arrayRemove, addDoc, collection, serverTimestamp } from '../supabase/db';

export const useUserActions = () => {
  const {
    user,
    userDoc,
    setUserDoc,
    setBlockedUids,
    setViewUser,
    setViewUserMoreOpen,
    setFollowLoading,
    setUsers,
    viewUser
  } = useAppStore();

  const blockUser = useCallback(async (uid) => {
    if (!user) return;
    setBlockedUids((p) => [...p, uid]);
    await updateDoc(doc(db, "users", user.uid), { blocked: arrayUnion(uid) }).catch(() => {});
    setViewUser(null);
    setViewUserMoreOpen(false);
  }, [user, setBlockedUids, setViewUser, setViewUserMoreOpen]);

  const unblockUser = useCallback(async (uid) => {
    if (!user) return;
    setBlockedUids((p) => p.filter((x) => x !== uid));
    await updateDoc(doc(db, "users", user.uid), { blocked: arrayRemove(uid) }).catch(() => {});
  }, [user, setBlockedUids]);

  const followUser = useCallback(async (targetUid) => {
    if (!user || !userDoc || targetUid === user.uid) return;
    setFollowLoading(targetUid);
    try {
      await updateDoc(doc(db, "users", user.uid), { followingIds: arrayUnion(targetUid) });
      await updateDoc(doc(db, "users", targetUid), { followerIds: arrayUnion(user.uid) });
      await addDoc(collection(db, "notifications"), {
        userId: targetUid,
        type: "follow",
        title: userDoc.displayName + " подписался(ась) на вас",
        fromUserId: user.uid,
        read: false,
        createdAt: serverTimestamp(),
      });
      setUserDoc({ ...userDoc, followingIds: [...(userDoc.followingIds || []), targetUid] });
      setUsers((prev) => prev.map((u) => u.uid === targetUid ? { ...u, followerIds: [...(u.followerIds || []), user.uid] } : u));
      if (viewUser?.uid === targetUid) setViewUser({ ...viewUser, followerIds: [...(viewUser.followerIds || []), user.uid] });
    } catch (e) {
      alert(e?.message || "Не удалось подписаться");
    }
    setFollowLoading(null);
  }, [user, userDoc, setUserDoc, setFollowLoading, setUsers, viewUser, setViewUser]);

  const unfollowUser = useCallback(async (targetUid) => {
    if (!user || !userDoc || targetUid === user.uid) return;
    setFollowLoading(targetUid);
    try {
      await updateDoc(doc(db, "users", user.uid), { followingIds: arrayRemove(targetUid) });
      await updateDoc(doc(db, "users", targetUid), { followerIds: arrayRemove(user.uid) });
      setUserDoc({ ...userDoc, followingIds: (userDoc.followingIds || []).filter((id) => id !== targetUid) });
      setUsers((prev) => prev.map((u) => u.uid === targetUid ? { ...u, followerIds: (u.followerIds || []).filter((id) => id !== user.uid) } : u));
      if (viewUser?.uid === targetUid) setViewUser({ ...viewUser, followerIds: (viewUser.followerIds || []).filter((id) => id !== user.uid) });
    } catch (e) {
      alert(e?.message || "Не удалось отписаться");
    }
    setFollowLoading(null);
  }, [user, userDoc, setUserDoc, setFollowLoading, setUsers, viewUser, setViewUser]);

  return { blockUser, unblockUser, followUser, unfollowUser };
};
