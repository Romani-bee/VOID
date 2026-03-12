import { useState, useEffect, useRef, useCallback, startTransition } from "react";
import { auth } from "./supabase/auth";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  signInWithPopup,
  signInWithRedirect,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  getRedirectResult,
  deleteUser,
} from "./supabase/auth";
import { supabase } from "./supabase/config";
import { db } from "./supabase/db";
import {
  collection,
  addDoc,
  query,
  onSnapshot,
  where,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  increment,
  getDocs,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  deleteDoc,
  orderBy,
  limit,
  offset,
  deleteField,
} from "./supabase/db";
import { setupPushNotifications } from "./notifications";

import {
  GLOBAL_CSS,
  authErrors,
  isDeveloper,
  isMainDeveloper,
  MAIN_DEVELOPER_UID,
  MAX_CHAT_PHOTO_BYTES,
  MAX_CHAT_FILE_BYTES,
  MAX_MESSAGE_LENGTH,
  ACCENT_COLORS,
  DEVELOPER_UIDS,
  setAdditionalDeveloperUids,
  STORE_ITEMS,
} from "./constants";
import {
  ago,
  timeStr,
  dateSeparatorLabel,
  isOnline,
  lastSeenText,
  sortByDate,
  blobToDataUrl,
  blobToChatDataUrl,
  compressImageForChat,
  uploadViaBackend,
  uploadImage,
  uploadToStorage,
} from "./utils";
import { Icon, lsGet, lsSet, lsRemove } from "./ui-helpers";
import { FeedLoadMore } from "./features/FeedLoadMore";

const DevBadge = ({ uid, isMain: isMainProp }) => {
  const isMain = isMainProp ?? uid === MAIN_DEVELOPER_UID;
  return (
    <span style={{ marginLeft: 6, display: "inline-flex", alignItems: "center", verticalAlign: "middle" }} title={isMain ? "Главный разработчик" : "Разработчик"}>
      {isMain ? <Icon name="devBadge" size={16} /> : <Icon name="check" size={16} style={{ color: "#0088cc" }} />}
    </span>
  );
};

// Helper: маппинг раздела магазина на массив товаров (в constants — nameStyles, в UI — "names")
const getStoreItemsBySection = (section) => {
  if (section === "names") return STORE_ITEMS.nameStyles;
  return STORE_ITEMS[section];
};

// Helpers for Store Styles
const getNameStyleStyles = (ns, defaultColor) => {
  if (!ns) return { color: defaultColor };
  const styles = {
    color: ns.color || defaultColor,
    fontFamily: ns.font || "inherit",
    fontWeight: ns.font === "bold" ? 800 : (ns.font ? 600 : 700),
  };
  if (ns.gradient) {
    styles.background = "linear-gradient(90deg, #ff9500, #ff2d55)";
    styles.WebkitBackgroundClip = "text";
    styles.WebkitTextFillColor = "transparent";
  }
  if (ns.rainbow) {
    styles.background = "linear-gradient(90deg, #FF0000, #FF7F00, #FFFF00, #00FF00, #0000FF, #4B0082, #8B00FF)";
    styles.WebkitBackgroundClip = "text";
    styles.WebkitTextFillColor = "transparent";
    styles.animation = "rainbow-text 5s linear infinite";
    styles.backgroundSize = "200% auto";
  }
  if (ns.glow) {
    styles.textShadow = `0 0 8px ${ns.color || defaultColor}, 0 0 16px ${ns.color || defaultColor}`;
  }
  if (ns.shadow) {
    styles.textShadow = "1px 1px 3px rgba(0,0,0,0.5)";
  }
  return styles;
};

const SafeAvatar = ({ src, name, size = 44, fontSize = 18, style, frame }) => {
  const [error, setError] = useState(false);
  const initials = (name || "?")[0].toUpperCase();
  const frameColor = frame ? STORE_ITEMS.frames.find(f => f.id === frame)?.color : null;
  
  const content = (src && !error) ? (
    <img 
      src={src} 
      alt="" 
      onError={() => setError(true)}
      style={{ 
        width: "100%", 
        height: "100%", 
        borderRadius: "50%", 
        objectFit: "cover", 
        display: "block"
      }} 
    />
  ) : (
    <div style={{ 
      width: "100%", 
      height: "100%", 
      borderRadius: "50%", 
      background: "linear-gradient(135deg, #ff9500, #ff2d55)", 
      display: "flex", 
      alignItems: "center", 
      justifyContent: "center", 
      color: "#fff", 
      fontSize, 
      fontWeight: 700 
    }}>
      {initials}
    </div>
  );

  if (frameColor) {
    return (
      <div style={{ 
        width: size, 
        height: size, 
        borderRadius: "50%", 
        padding: size > 80 ? 5 : 4,
        background: frameColor,
        boxShadow: `0 0 ${size > 80 ? 20 : 15}px ${frameColor.includes("gradient") ? "#ff9500" : frameColor}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        flexShrink: 0,
        ...style 
      }}>
        <div style={{ width: "100%", height: "100%", borderRadius: "50%", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {content}
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", flexShrink: 0, ...style }}>
      {content}
    </div>
  );
};

export default function App() {
  const [step, setStep] = useState("login");
  const [user, setUser] = useState(null);
  const [userDoc, setUserDoc] = useState(null);

  // Auth form
  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Profile setup form
  const [pName, setPName] = useState("");
  const [pUsername, setPUsername] = useState("");
  const [pBio, setPBio] = useState("");
  const [pBirthday, setPBirthday] = useState("");
  const [pAvatarFile, setPAvatarFile] = useState(null);
  const [pAvatarUrl, setPAvatarUrl] = useState("");
  const [usernameOk, setUsernameOk] = useState(null);
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const usernameCheckTimer = useRef(null);

  // App state
  const [tab, setTab] = useState("chats");
  const tabBeforeStoreRef = useRef("chats");
  const storeOpenedAtRef = useRef(0);
  const openStore = useCallback(() => {
    const prev = tab === "store" ? tabBeforeStoreRef.current : tab;
    tabBeforeStoreRef.current = prev;
    storeOpenedAtRef.current = Date.now();
    setStoreSection("main");
    requestAnimationFrame(() => {
      setTab("store");
      try { window.history.pushState({ tab: "store" }, "", window.location.href); } catch (_) {}
    });
  }, [tab]);
  const [dark, setDark] = useState(false);
  const [posts, setPosts] = useState([]);
  const [postsOlder, setPostsOlder] = useState([]);
  const [postsOffset, setPostsOffset] = useState(50);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [users, setUsers] = useState([]);
  const [stories, setStories] = useState([]);
  const [chats, setChats] = useState([]);
  const [groups, setGroups] = useState([]);
  const [channels, setChannels] = useState([]);
  const [messages, setMessages] = useState([]);
  const [allMessages, setAllMessages] = useState([]);
  const [savedPostIds, setSavedPostIds] = useState([]);
  const [pinnedUids, setPinnedUids] = useState([]);
  const [blockedUids, setBlockedUids] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // UI state
  const [currentChatUser, setCurrentChatUser] = useState(null);
  const [currentGroup, setCurrentGroup] = useState(null);
  const [currentChannel, setCurrentChannel] = useState(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupSelectedIds, setGroupSelectedIds] = useState([]);
  const [channelName, setChannelName] = useState("");
  const [channelDesc, setChannelDesc] = useState("");
  const [groupCreating, setGroupCreating] = useState(false);
  const [channelCreating, setChannelCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeChatFolder, setActiveChatFolder] = useState("all");
  const [viewUser, setViewUser] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsContentReady, setSettingsContentReady] = useState(false);
  const [settingsSection, setSettingsSection] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerClosing, setDrawerClosing] = useState(false);
  const [viewUserClosing, setViewUserClosing] = useState(false);
  const [editProfileClosing, setEditProfileClosing] = useState(false);
  const [notifsClosing, setNotifsClosing] = useState(false);
  const [searchClosing, setSearchClosing] = useState(false);
  const [msgMenuClosing, setMsgMenuClosing] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [storeClosing, setStoreClosing] = useState(false);
  const [storeSection, setStoreSection] = useState("main");
  const [storePreview, setStorePreview] = useState(null);
  const [drawerDragX, setDrawerDragX] = useState(null);
  const [isDrawerDragging, setIsDrawerDragging] = useState(false);
  useEffect(() => {
    if (!storeOpen) return;
    // #region agent log
    fetch('http://127.0.0.1:7506/ingest/96305a1c-d4f2-4297-83ae-acc5ffa63a3f', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sessionId: '6f3c75',
        runId: 'initial',
        hypothesisId: 'H2',
        location: 'App.tsx:storeOpenEffect',
        message: 'storeOpen became true',
        data: {},
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
  }, [storeOpen]);
  const closeDrawerAnimated = useCallback(() => {
    setDrawerClosing(true);
    setTimeout(() => {
      setDrawerOpen(false);
      setDrawerClosing(false);
      setDrawerDragX(null);
    }, 320);
  }, []);
  const closeViewUser = useCallback(() => { setViewUserClosing(true); setTimeout(() => { setViewUser(null); setViewUserClosing(false); }, 280); }, []);
  const closeEditProfile = useCallback(() => { setEditProfileClosing(true); setTimeout(() => { setEditProfileOpen(false); setEditProfileClosing(false); }, 280); }, []);
  const closeNotifs = useCallback(() => { setNotifsClosing(true); setTimeout(() => { setNotificationsOpen(false); setNotifsClosing(false); }, 280); }, []);
  const closeSearch = useCallback(() => { setSearchClosing(true); setTimeout(() => { setGlobalSearchOpen(false); setSearchClosing(false); }, 280); }, []);
  const closeMsgMenu = useCallback(() => { setMsgMenuClosing(true); setTimeout(() => { setMessageMenu(null); setMsgMenuClosing(false); }, 240); }, []);
  const closeStore = useCallback(() => { setStoreClosing(true); setTimeout(() => { setStoreOpen(false); setStoreClosing(false); }, 280); }, []);

  const buyItem = useCallback(async (item) => {
    if (!user || !userDoc) return;
    const isOwned = userDoc.ownedItems?.includes(item.id);
    // #region agent log
    fetch('http://127.0.0.1:7506/ingest/96305a1c-d4f2-4297-83ae-acc5ffa63a3f', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sessionId: '6f3c75',
        runId: 'initial',
        hypothesisId: 'H3',
        location: 'App.tsx:buyItem',
        message: 'buyItem invoked',
        data,
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    
    let updates = {};
    if (item.id.startsWith("frame_")) updates.avatarFrame = userDoc.avatarFrame === item.id ? null : item.id;
    if (item.id.startsWith("bg_")) updates.profileBackground = userDoc.profileBackground === item.url ? null : item.url;
    if (item.id.startsWith("style_")) {
      const style = { font: item.font, gradient: item.gradient, color: item.color, shadow: item.shadow, glow: item.glow, rainbow: item.rainbow };
      const isSame = userDoc.nameStyle && 
        userDoc.nameStyle.font === style.font && 
        !!userDoc.nameStyle.gradient === !!style.gradient && 
        userDoc.nameStyle.color === style.color && 
        !!userDoc.nameStyle.shadow === !!style.shadow && 
        !!userDoc.nameStyle.glow === !!style.glow && 
        !!userDoc.nameStyle.rainbow === !!style.rainbow;
      updates.nameStyle = isSame ? null : style;
    }
    if (item.id.startsWith("theme_")) updates.appTheme = userDoc.appTheme === item.id ? null : item.id;

    if (isOwned) {
      await updateDoc(doc(db, "users", user.uid), updates);
      setUserDoc(p => p ? { ...p, ...updates } : null);
      return;
    }

    const price = userDoc.isPremium ? item.pricePremium : item.price;
    if (confirm(`Купить «${item.name}» за ${price}₽?`)) {
      try {
        const owned = [...(userDoc.ownedItems || []), item.id];
        // При покупке сразу активируем товар
        const finalUpdates = { ...updates, ownedItems: owned };
        await updateDoc(doc(db, "users", user.uid), finalUpdates);
        setUserDoc(p => p ? { ...p, ...finalUpdates } : null);
        alert("Покупка прошла успешно! Товар активирован.");
      } catch (e) {
        alert(e?.message || "Ошибка при покупке");
      }
    }
  }, [user, userDoc]);

  const togglePremium = useCallback(async () => {
    if (!user || !userDoc) return;
    if (userDoc.isPremium) {
      alert("У вас уже есть VOID Premium!");
      return;
    }
    if (confirm(`Подключить VOID Premium за ${STORE_ITEMS.premium.price}₽/мес?`)) {
      try {
        const until = new Date();
        until.setMonth(until.getMonth() + 1);
        const data = { isPremium: true, premiumUntil: until };
        await updateDoc(doc(db, "users", user.uid), data);
        setUserDoc(p => p ? { ...p, ...data } : null);
        alert("VOID Premium активирован!");
      } catch (e) {
        alert(e?.message || "Ошибка при активации");
      }
    }
  }, [user, userDoc]);
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const [comingSoon, setComingSoon] = useState(null);
  const [overlayMinimized, setOverlayMinimized] = useState(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [chatInfoOpen, setChatInfoOpen] = useState(false);
  const [groupAddMemberOpen, setGroupAddMemberOpen] = useState(false);
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const [devPanelNoAccessOpen, setDevPanelNoAccessOpen] = useState(false);
  const [devPanelSection, setDevPanelSection] = useState("stats");
  const [devReports, setDevReports] = useState([]);
  const [devReadOnlyChat, setDevReadOnlyChat] = useState(false);
  const [devAllGroups, setDevAllGroups] = useState([]);
  const [devAllChannels, setDevAllChannels] = useState([]);
  const [devAllMessages, setDevAllMessages] = useState([]);
  const [devLoading, setDevLoading] = useState(false);
  const [devNuking, setDevNuking] = useState(false);
  const [devShowBanned, setDevShowBanned] = useState(() => lsGet("devShowBanned") !== "0");
  const [devAutoRefresh, setDevAutoRefresh] = useState(() => lsGet("devAutoRefresh") === "1");
  const [devShowAdminBadge, setDevShowAdminBadge] = useState(() => lsGet("devShowAdminBadge") !== "0");
  const [developerUidsFromDb, setDeveloperUidsFromDb] = useState([]);
  const [viewUserFromDevPanel, setViewUserFromDevPanel] = useState(false);
  const [viewUserMoreOpen, setViewUserMoreOpen] = useState(false);
  const [editContactUser, setEditContactUser] = useState(null);
  const [editContactName, setEditContactName] = useState("");
  const [editContactNote, setEditContactNote] = useState("");
  const [mutedChats, setMutedChats] = useState({});
  const [passcodeLocked, setPasscodeLocked] = useState(false);
  const [passcodeHash, setPasscodeHash] = useState(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [passcodeSettingsInput, setPasscodeSettingsInput] = useState("");
  const [fontSize, setFontSize] = useState("medium");
  const [notifSound, setNotifSound] = useState(true);
  const [notifPreview, setNotifPreview] = useState(true);
  const [timeFormat24, setTimeFormat24] = useState(true);
  const [chatWallpaper, setChatWallpaper] = useState("default");
  const [scheduleDarkOn, setScheduleDarkOn] = useState(false);
  const [scheduleDarkFrom, setScheduleDarkFrom] = useState("22:00");
  const [scheduleDarkTo, setScheduleDarkTo] = useState("07:00");
  const [followSystemTheme, setFollowSystemTheme] = useState(false);
  const [sendSound, setSendSound] = useState(true);
  const [vibration, setVibration] = useState(true);
  const [autoLoadMedia, setAutoLoadMedia] = useState("always");
  const [dataSaver, setDataSaver] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(true);
  const [autoClearCache, setAutoClearCache] = useState("off");
  const [language, setLanguage] = useState("ru");
  const [whoSeesPhone, setWhoSeesPhone] = useState("contacts");
  const [whoSeesLastSeen, setWhoSeesLastSeen] = useState("all");
  const [contactsSort, setContactsSort] = useState("recent");
  const [archivedChatIds, setArchivedChatIds] = useState([]);
  const [showArchived, setShowArchived] = useState(false);
  const [chatRowMenu, setChatRowMenu] = useState(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [storyFormOpen, setStoryFormOpen] = useState(false);
  const [viewStory, setViewStory] = useState(null);
  const [viewStorySlideIndex, setViewStorySlideIndex] = useState(0);
  const [forwardToOpen, setForwardToOpen] = useState(false);
  const [sharePostOpen, setSharePostOpen] = useState(false);
  const [sharePost, setSharePost] = useState(null);
  const [pinnedListOpen, setPinnedListOpen] = useState(false);
  const [messageMenu, setMessageMenu] = useState(null);
  const [messageMenuPos, setMessageMenuPos] = useState({ x: 0, y: 0 });
  const [replyTo, setReplyTo] = useState(null);
  const [editMessage, setEditMessage] = useState(null);
  const [forwardMessage, setForwardMessage] = useState(null);
  const [typers, setTypers] = useState([]);
  const [chatMsg, setChatMsg] = useState("");
  const [chatPhoto, setChatPhoto] = useState(null);
  const [chatPhotoPreviewUrl, setChatPhotoPreviewUrl] = useState("");
  const [chatFile, setChatFile] = useState(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [gifUrlInput, setGifUrlInput] = useState("");
  const [pollFormOpen, setPollFormOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [reportOpen, setReportOpen] = useState(null);
  const [reportReason, setReportReason] = useState("");
  const [reportComment, setReportComment] = useState("");
  useEffect(() => { if (reportOpen) { setReportReason(""); setReportComment(""); } }, [reportOpen]);
  const voiceChunksRef = useRef([]);
  const mediaRecorderRef = useRef(null);
  const voiceStreamRef = useRef(null);
  const overlayOpenedAt = useRef(0);

  // refs and handlers for story media picker grid
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const onStoryFileChange = (e) => {
    const f = e.target.files?.[0];
    if (f) {
      setStoryImage(f);
      setStoryImagePreview(URL.createObjectURL(f));
      setStoryMode("media");
    }
    e.target.value = "";
  };

  // 37 новых фишек — состояние
  const [accentColor, setAccentColor] = useState("blue");
  const [doNotDisturb, setDoNotDisturb] = useState(false);
  const [doNotDisturbFrom, setDoNotDisturbFrom] = useState("22:00");
  const [doNotDisturbTo, setDoNotDisturbTo] = useState("08:00");
  const [confirmDeleteMessage, setConfirmDeleteMessage] = useState(true);
  const [cancelSendSecs, setCancelSendSecs] = useState(0);
  const [linkPreview, setLinkPreview] = useState(true);
  const [mediaPreviewSize, setMediaPreviewSize] = useState("medium");
  const [favoriteChatIds, setFavoriteChatIds] = useState([]);
  const [unreadFirstSort, setUnreadFirstSort] = useState(false);
  const [keyboardSound, setKeyboardSound] = useState(false);
  const [showReadReceipts, setShowReadReceipts] = useState(true);
  const [showOnlineInHeader, setShowOnlineInHeader] = useState(true);
  const [warmNightTheme, setWarmNightTheme] = useState(false);
  const [uiThemeStyle, setUiThemeStyle] = useState("glass");
  const [characterCounter, setCharacterCounter] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [tapVibration, setTapVibration] = useState(true);
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [usageStatsOpen, setUsageStatsOpen] = useState(false);
  const [feedFeedMode, setFeedFeedMode] = useState("all");
  const [feedHashtagFilter, setFeedHashtagFilter] = useState(null);
  const [feedSearchQuery, setFeedSearchQuery] = useState("");
  const [hoveredReactionPost, setHoveredReactionPost] = useState(null);
  const [followListOpen, setFollowListOpen] = useState(null);
  const [followLoading, setFollowLoading] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [networkOnline, setNetworkOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [editProfileName, setEditProfileName] = useState("");
  const [editProfileBio, setEditProfileBio] = useState("");
  const [editProfileBirthday, setEditProfileBirthday] = useState("");
  const [editProfileAvatarFile, setEditProfileAvatarFile] = useState(null);
  const [editProfileAvatarPreview, setEditProfileAvatarPreview] = useState("");
  const [editProfileSaving, setEditProfileSaving] = useState(false);

  // 100 возможностей (в духе Telegram) — состояние
  const [chatListDensity, setChatListDensity] = useState("comfortable");
  const [bubbleStyle, setBubbleStyle] = useState("default");
  const [silentSend, setSilentSend] = useState(false);
  const [autoPlayVideos, setAutoPlayVideos] = useState(true);
  const [autoPlayGifs, setAutoPlayGifs] = useState(true);
  const [showBadgeCount, setShowBadgeCount] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [largeTitles, setLargeTitles] = useState(true);
  const [markUnreadChats, setMarkUnreadChats] = useState({});
  const [saveToGallery, setSaveToGallery] = useState(true);
  const [showContactInChat, setShowContactInChat] = useState(true);
  const [messageSendingAnim, setMessageSendingAnim] = useState(true);
  const [hapticIntensity, setHapticIntensity] = useState("medium");
  const [blurInOverlays, setBlurInOverlays] = useState(true);
  const [personalize, setPersonalize] = useState({
    bubbleRadius: 14, messageGap: 10, inputRadius: 18, showSenderAvatar: true, timePosition: "right",
    navIconSize: 24, listItemPadding: 14, cardRadius: 18, headerBlur: true, buttonRadius: 12,
    photoPreviewSize: 60, linkUnderline: true, reactionSize: 20, dateSeparatorStyle: "pill",
    inputPadding: 12, chatBgOpacity: 1, bubbleShadow: true, typingIndicator: true,
  });

  // Refs
  const chatEndRef = useRef(null);
  const chatInputRef = useRef(null);
  const activeChatIdRef = useRef(null);
  const lastTypingSentAtRef = useRef(0);
  const swipeStartX = useRef(0);
  const swipeStartY = useRef(0);
  const overlaySwipeStartX = useRef(0);
  const mainScrollRef = useRef(null);
  const pullStartY = useRef(0);
  const [pullRefreshY, setPullRefreshY] = useState(0);
  const [pullRefreshLoading, setPullRefreshLoading] = useState(false);

  // Theme — обычный / жидкое стекло / пиксельная (Undertale)
  const accHex = ACCENT_COLORS.find((c) => c.id === accentColor)?.hex ?? "#007AFF";
  const isPixel = uiThemeStyle === "pixel";
  const isNormal = uiThemeStyle === "normal";
  // Пиксельная тема — светло-фиолетовые оттенки, всё пиксельное
  const pixelBg = dark ? "#2d2438" : "#ebe5f5";
  const pixelSurface = dark ? "#3a3048" : "#e0d8ec";
  const pixelText = dark ? "#e8e0f5" : "#4a3f5c";
  const pixelAcc = "#8b6fb0";
  const pixelSep = dark ? "#5a4d6b" : "#c4b8d4";
  const pixelInput = dark ? "#352d42" : "#ddd5e8";
  const pixelSub = dark ? "#a098b0" : "#6b5d7d";
  // Жидкое стекло: светлая тема — приглушённые тона в духе фона #e6f0ff, без чисто белых плашек; тёмная — мягкие полупрозрачные слои
  const glassLightCard = "rgba(248,251,255,.48)";
  const glassLightCardBorder = "rgba(190,210,240,.4)";
  const glassLightPill = "rgba(250,252,255,.52)";
  const glassLightPillBorder = "rgba(200,218,245,.45)";
  const glassLightInput = "rgba(255,255,255,.45)";
  const glassLightInputBorder = "rgba(180,200,230,.3)";
  const isGlass = uiThemeStyle === "glass";
  
  // Paid themes logic
  const activePaidTheme = STORE_ITEMS.themes.find(t => t.id === userDoc?.appTheme);
  const ptc = (activePaidTheme)?.colors;

  const theme = {
    bg: ptc?.bg || (isPixel ? pixelBg : (dark ? (warmNightTheme ? "#1a1510" : "#020308") : "#e6f0ff")),
    card: ptc?.card || (isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(255,255,255,.09)" : glassLightCard) : (dark ? "rgba(28,28,30,.86)" : "rgba(255,255,255,.82)"))),
    surface: isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(18,18,24,.92)" : glassLightPill) : (dark ? "rgba(12,12,16,.92)" : "rgba(255,255,255,.94)")),
    text: ptc?.text || (isPixel ? pixelText : (dark ? "#fff" : "#1c1c1e")),
    sub: ptc?.sub || (isPixel ? pixelSub : (dark ? "#98989f" : "#6e6e73")),
    dim: isPixel ? pixelSub : (dark ? "#636366" : "#8e8e93"),
    sep: isPixel ? pixelSep : (isGlass ? (dark ? "rgba(255,255,255,.1)" : glassLightCardBorder) : (dark ? "rgba(84,84,88,.3)" : "rgba(60,60,67,.12)")),
    input: isPixel ? pixelInput : (isGlass ? (dark ? "rgba(255,255,255,.08)" : glassLightInput) : (dark ? "rgba(44,44,46,.92)" : "rgba(255,255,255,.96)")),
    acc: ptc?.acc || (isPixel ? pixelAcc : accHex),
    bubble: isPixel ? (dark ? "#352d42" : "#ddd5e8") : (dark ? "#2c2c2e" : "#e5e5ea"),
    bubbleMe: isPixel ? pixelAcc : (ptc?.acc || accHex),
    header: isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(18,18,24,.95)" : glassLightPill) : (dark ? "rgba(0,0,0,.88)" : "rgba(255,255,255,.92)")),
    nav: isPixel ? pixelSurface : (isGlass ? (dark ? "rgba(18,18,24,.95)" : glassLightPill) : (dark ? "rgba(16,16,20,.9)" : "rgba(255,255,255,.9)")),
    radius: isPixel ? 0 : 14,
    radiusLg: isPixel ? 0 : 18,
    radiusXl: isPixel ? 0 : 22,
    shadow: isPixel ? "none" : (dark ? "0 2px 16px rgba(0,0,0,.35)" : "0 2px 14px rgba(0,0,0,.06)"),
    shadowSm: isPixel ? "none" : (dark ? "0 1px 4px rgba(0,0,0,.2)" : "0 1px 3px rgba(0,0,0,.05)"),
    glassOverlay: isNormal ? (dark ? "#020308" : "#e6f0ff") : isPixel ? pixelBg : (dark ? "rgba(0,0,0,.52)" : "rgba(40,60,100,.22)"),
    glassOverlayBlur: isNormal || isPixel ? "none" : "blur(14px)",
    glassCard: isNormal ? (dark ? "rgba(12,12,16,.98)" : "rgba(255,255,255,.98)") : isPixel ? pixelSurface : (dark ? "rgba(255,255,255,.09)" : glassLightCard),
    glassCardBlur: isNormal || isPixel ? "none" : "blur(20px) saturate(130%)",
    glassCardBorder: isNormal ? (dark ? "rgba(84,84,88,.4)" : "rgba(60,60,67,.2)") : isPixel ? pixelSep : (dark ? "rgba(255,255,255,.1)" : glassLightCardBorder),
    glassPillBg: isNormal ? (dark ? "rgba(28,28,30,.95)" : "rgba(255,255,255,.95)") : isPixel ? pixelSurface : (dark ? "rgba(255,255,255,.1)" : glassLightPill),
    glassPillBorder: isNormal ? (dark ? "rgba(84,84,88,.3)" : "rgba(60,60,67,.15)") : isPixel ? pixelSep : (dark ? "rgba(255,255,255,.12)" : glassLightPillBorder),
    glassPillBlur: isNormal || isPixel ? "none" : "blur(24px) saturate(130%)",
    glassInputBg: isNormal ? (dark ? "rgba(44,44,46,.92)" : "rgba(255,255,255,.96)") : isPixel ? pixelInput : (dark ? "rgba(255,255,255,.08)" : glassLightInput),
    glassInputBorder: isNormal ? (dark ? "rgba(84,84,88,.3)" : "rgba(60,60,67,.15)") : isPixel ? pixelSep : (dark ? "rgba(255,255,255,.1)" : glassLightInputBorder),
    drawerBg: isGlass ? (dark ? "rgba(18,18,24,.95)" : glassLightPill) : (dark ? "rgba(12,12,16,.92)" : "rgba(255,255,255,.94)"),
  };
  const blur = isNormal || isPixel ? {} : { backdropFilter: "blur(24px) saturate(180%)", WebkitBackdropFilter: "blur(24px) saturate(180%)" };

  // На экране входа — не обрезать контент в #root (GLOBAL_CSS даёт overflow: hidden)
  useEffect(() => {
    const el = document.getElementById("root");
    if (!el) return;
    if (step === "login") {
      el.style.overflow = "visible";
      el.style.minHeight = "100dvh";
    } else {
      el.style.overflow = "";
      el.style.minHeight = "";
    }
    return () => {
      el.style.overflow = "";
      el.style.minHeight = "";
    };
  }, [step]);

  // Auth: без экрана loading — при уже залогиненном сразу приложение, профиль подгружается в фоне
  useEffect(() => {
    getRedirectResult(auth).catch(() => {});
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setUser(null);
        setUserDoc(null);
        setAuthError("");
        setProfileError("");
        setStep("login");
        return;
      }
      setUser(u);
      setStep("app");
      try {
        const snap = await getDoc(doc(db, "users", u.uid));
        if (snap.exists()) {
          const data = snap.data();;
          setUserDoc(data);
          if (data.blocked) setBlockedUids(data.blocked);
          if (data.pinnedChats) setPinnedUids(data.pinnedChats);
          const emailFromAuth = (u).email;
          updateDoc(doc(db, "users", u.uid), { lastSeen: serverTimestamp(), isOnline: true, ...(emailFromAuth ? { email: emailFromAuth } : {}) }).catch(() => {});
        } else {
          setPName(String((u).displayName ?? ""));
          setProfileError("");
          setStep("profile");
        }
      } catch {
        setProfileError("Не удалось загрузить профиль. Проверьте соединение.");
        setStep("profile");
      }
    });
    return () => unsub();
  }, []);

  // Persist
  useEffect(() => {
    try {
      const sv = lsGet("sv");
      if (sv) setSavedPostIds(JSON.parse(sv));
    } catch {}
    if (lsGet("dk") === "true") setDark(true);
    try {
      const pn = lsGet("pn");
      if (pn) setPinnedUids(JSON.parse(pn));
      const bl = lsGet("bl");
      if (bl) setBlockedUids(JSON.parse(bl));
      const mu = lsGet("mutedChats");
      if (mu) setMutedChats(JSON.parse(mu));
    } catch {}
    const ph = lsGet("passcodeHash");
    if (ph) { setPasscodeHash(ph); setPasscodeLocked(true); }
    const as = lsGet("appSettings");
    if (as) try {
      const o = JSON.parse(as);
      if (o.timeFormat24 !== undefined) setTimeFormat24(o.timeFormat24);
      if (o.chatWallpaper) setChatWallpaper(o.chatWallpaper);
      if (o.scheduleDarkOn) setScheduleDarkOn(o.scheduleDarkOn);
      if (o.scheduleDarkFrom) setScheduleDarkFrom(o.scheduleDarkFrom);
      if (o.scheduleDarkTo) setScheduleDarkTo(o.scheduleDarkTo);
      if (o.followSystemTheme) setFollowSystemTheme(o.followSystemTheme);
      if (o.sendSound !== undefined) setSendSound(o.sendSound);
      if (o.vibration !== undefined) setVibration(o.vibration);
      if (o.autoLoadMedia) setAutoLoadMedia(o.autoLoadMedia);
      if (o.dataSaver !== undefined) setDataSaver(o.dataSaver);
      if (o.confirmLogout !== undefined) setConfirmLogout(o.confirmLogout);
      if (o.autoClearCache) setAutoClearCache(o.autoClearCache);
      if (o.language) setLanguage(o.language);
      if (o.whoSeesPhone) setWhoSeesPhone(o.whoSeesPhone);
      if (o.whoSeesLastSeen) setWhoSeesLastSeen(o.whoSeesLastSeen);
      if (o.contactsSort) setContactsSort(o.contactsSort);
      if (o.archivedChatIds) setArchivedChatIds(o.archivedChatIds);
      if (o.showArchived !== undefined) setShowArchived(o.showArchived);
      if (o.notifSound !== undefined) setNotifSound(o.notifSound);
      if (o.notifPreview !== undefined) setNotifPreview(o.notifPreview);
      if (o.fontSize) setFontSize(o.fontSize);
      if (o.accentColor) setAccentColor(o.accentColor);
      if (o.doNotDisturb !== undefined) setDoNotDisturb(o.doNotDisturb);
      if (o.doNotDisturbFrom) setDoNotDisturbFrom(o.doNotDisturbFrom);
      if (o.doNotDisturbTo) setDoNotDisturbTo(o.doNotDisturbTo);
      if (o.confirmDeleteMessage !== undefined) setConfirmDeleteMessage(o.confirmDeleteMessage);
      if (o.cancelSendSecs !== undefined) setCancelSendSecs(o.cancelSendSecs);
      if (o.linkPreview !== undefined) setLinkPreview(o.linkPreview);
      if (o.mediaPreviewSize) setMediaPreviewSize(o.mediaPreviewSize);
      if (o.favoriteChatIds) setFavoriteChatIds(o.favoriteChatIds);
      if (o.unreadFirstSort !== undefined) setUnreadFirstSort(o.unreadFirstSort);
      if (o.keyboardSound !== undefined) setKeyboardSound(o.keyboardSound);
      if (o.showReadReceipts !== undefined) setShowReadReceipts(o.showReadReceipts);
      if (o.showOnlineInHeader !== undefined) setShowOnlineInHeader(o.showOnlineInHeader);
      if (o.warmNightTheme !== undefined) setWarmNightTheme(o.warmNightTheme);
      if (o.uiThemeStyle === "normal" || o.uiThemeStyle === "glass" || o.uiThemeStyle === "pixel") setUiThemeStyle(o.uiThemeStyle);
      if (o.characterCounter !== undefined) setCharacterCounter(o.characterCounter);
      if (o.tapVibration !== undefined) setTapVibration(o.tapVibration);
      if (o.chatListDensity) setChatListDensity(o.chatListDensity);
      if (o.bubbleStyle) setBubbleStyle(o.bubbleStyle);
      if (o.silentSend !== undefined) setSilentSend(o.silentSend);
      if (o.autoPlayVideos !== undefined) setAutoPlayVideos(o.autoPlayVideos);
      if (o.autoPlayGifs !== undefined) setAutoPlayGifs(o.autoPlayGifs);
      if (o.showBadgeCount !== undefined) setShowBadgeCount(o.showBadgeCount);
      if (o.reduceMotion !== undefined) setReduceMotion(o.reduceMotion);
      if (o.largeTitles !== undefined) setLargeTitles(o.largeTitles);
      if (o.saveToGallery !== undefined) setSaveToGallery(o.saveToGallery);
      if (o.showContactInChat !== undefined) setShowContactInChat(o.showContactInChat);
      if (o.messageSendingAnim !== undefined) setMessageSendingAnim(o.messageSendingAnim);
      if (o.hapticIntensity) setHapticIntensity(o.hapticIntensity);
      if (o.blurInOverlays !== undefined) setBlurInOverlays(o.blurInOverlays);
      if (o.personalize && typeof o.personalize === "object") setPersonalize((p) => ({ ...p, ...o.personalize }));
    } catch {}
  }, []);
  const saveAppSettings = useCallback(() => {
    lsSet("appSettings", JSON.stringify({
      timeFormat24, chatWallpaper, scheduleDarkOn, scheduleDarkFrom, scheduleDarkTo, followSystemTheme,
      sendSound, vibration, autoLoadMedia, dataSaver, confirmLogout, autoClearCache, language,
      whoSeesPhone, whoSeesLastSeen, contactsSort, archivedChatIds, showArchived, notifSound, notifPreview, fontSize,
      accentColor, doNotDisturb, doNotDisturbFrom, doNotDisturbTo, confirmDeleteMessage, cancelSendSecs,
      linkPreview, mediaPreviewSize, favoriteChatIds, unreadFirstSort, keyboardSound, showReadReceipts, showOnlineInHeader, warmNightTheme, uiThemeStyle, characterCounter, tapVibration,
      chatListDensity, bubbleStyle, silentSend, autoPlayVideos, autoPlayGifs, showBadgeCount, reduceMotion, largeTitles, saveToGallery, showContactInChat, messageSendingAnim, hapticIntensity, blurInOverlays,
      personalize,
    }));
  }, [timeFormat24, chatWallpaper, scheduleDarkOn, scheduleDarkFrom, scheduleDarkTo, followSystemTheme, sendSound, vibration, autoLoadMedia, dataSaver, confirmLogout, autoClearCache, language, whoSeesPhone, whoSeesLastSeen, contactsSort, archivedChatIds, showArchived, notifSound, notifPreview, fontSize, accentColor, doNotDisturb, doNotDisturbFrom, doNotDisturbTo, confirmDeleteMessage, cancelSendSecs, linkPreview, mediaPreviewSize, favoriteChatIds, unreadFirstSort, keyboardSound, showReadReceipts, showOnlineInHeader, warmNightTheme, uiThemeStyle, characterCounter, tapVibration, chatListDensity, bubbleStyle, silentSend, autoPlayVideos, autoPlayGifs, showBadgeCount, reduceMotion, largeTitles, saveToGallery, showContactInChat, messageSendingAnim, hapticIntensity, blurInOverlays, personalize, lsSet]);
  useEffect(() => { saveAppSettings(); }, [saveAppSettings]);
  useEffect(() => {
    lsSet("mutedChats", JSON.stringify(mutedChats));
  }, [mutedChats]);

  useEffect(() => {
    if (!followSystemTheme) return;
    const m = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { setDark(m.matches); lsSet("dk", String(m.matches)); };
    apply();
    const mm = m;
    if (typeof mm.addEventListener === "function") {
      mm.addEventListener("change", apply);
      return () => mm.removeEventListener("change", apply);
    }
    if (typeof mm.addListener === "function") {
      mm.addListener(apply);
      return () => mm.removeListener?.(apply);
    }
    return;
  }, [followSystemTheme]);

  useEffect(() => {
    if (followSystemTheme || scheduleDarkOn) return;
    setDark(lsGet("dk") === "true");
  }, [followSystemTheme, scheduleDarkOn]);

  useEffect(() => {
    if (!scheduleDarkOn || followSystemTheme) return;
    const parse = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
    const check = () => {
      const now = new Date();
      const min = now.getHours() * 60 + now.getMinutes();
      const from = parse(scheduleDarkFrom);
      const to = parse(scheduleDarkTo);
      const inRange = from > to ? (min >= from || min < to) : (min >= from && min < to);
      setDark(inRange);
      lsSet("dk", String(inRange));
    };
    check();
    const t = setInterval(check, 60000);
    return () => clearInterval(t);
  }, [scheduleDarkOn, scheduleDarkFrom, scheduleDarkTo, followSystemTheme]);
  useEffect(() => {
    lsSet("sv", JSON.stringify(savedPostIds));
  }, [savedPostIds]);
  useEffect(() => {
    lsSet("pn", JSON.stringify(pinnedUids));
  }, [pinnedUids]);
  useEffect(() => {
    lsSet("bl", JSON.stringify(blockedUids));
  }, [blockedUids]);

  // Firestore: posts feed — подписка на последние 50, «Загрузить ещё» подгружает страницами
  useEffect(() => {
    if (step !== "app" || !user) return;
    const q = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(50));
    return onSnapshot(q, (snap) => {
      const s = snap;
      setPosts(sortByDate(s.docs.map((d) => ({ id: d.id, ...d.data() })), "desc"));
    });
  }, [step, user]);

  useEffect(() => {
    if (step !== "app" || !user) return;
    return onSnapshot(collection(db, "users"), (snap) => {
      const s = snap;
      setUsers(s.docs.map((d) => d.data()));
    });
  }, [step, user]);

  useEffect(() => {
    if (step !== "app" || !user) return;
    const q = query(collection(db, "notifications"), where("userId", "==", user.uid), orderBy("createdAt", "desc"), limit(100));
    return onSnapshot(q, (snap) => {
      const s = snap;
      setNotifications(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, [step, user]);

  useEffect(() => {
    const onOnline = () => setNetworkOnline(true);
    const onOffline = () => setNetworkOnline(false);
    if (typeof navigator !== "undefined") {
      setNetworkOnline(navigator.onLine);
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
      return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
    }
  }, []);

  useEffect(() => {
    if (step !== "app" || !user) return;
    return onSnapshot(collection(db, "stories"), (snap) => {
      const s = snap;
      const now = Date.now();
      const list = s.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((x) => {
          try {
            return x.createdAt ? now - x.createdAt.toDate().getTime() < 86400000 : true;
          } catch {
            return true;
          }
        });
      setStories(sortByDate(list));
    });
  }, [step, user]);

  useEffect(() => {
    if (step !== "app" || !user) return;
    const q = query(collection(db, "messages"), where("participants", "array-contains", user.uid));
    return onSnapshot(q, (snap) => {
      try {
        const s = snap;
        const all = s.docs.map((d) => ({ id: d.id, ...d.data() }));
        setAllMessages((prev) => {
          const fromServerIds = new Set(all.map((m) => m.id));
          const onlyInPrev = prev.filter((m) => !fromServerIds.has(m.id));
          const merged = [...all, ...onlyInPrev];
          const getTs = (m) => m.createdAt && typeof (m.createdAt).toDate === "function" ? (m.createdAt).toDate().getTime() : 0;
          merged.sort((a, b) => getTs(a) - getTs(b));
          return merged;
        });
      } catch (_) {}
    });
  }, [step, user]);

  useEffect(() => {
    if (step !== "app" || !user) return;
    const q = query(collection(db, "groups"), where("memberIds", "array-contains", user.uid));
    return onSnapshot(q, (snap) => {
      const s = snap;
      setGroups(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, [step, user]);

  useEffect(() => {
    if (step !== "app" || !user) return;
    const q = query(collection(db, "channels"), where("subscriberIds", "array-contains", user.uid));
    return onSnapshot(q, (snap) => {
      const s = snap;
      setChannels(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, [step, user]);

  useEffect(() => {
    if (step !== "app") return;
    getDocs(collection(db, "app_developers")).then((snap) => {
      const uids = snap.docs.map((d) => d.id);
      setDeveloperUidsFromDb(uids);
      setAdditionalDeveloperUids(uids);
    }).catch(() => {});
  }, [step]);

  useEffect(() => {
    if (step !== "app" || !user) return;
    const sorted = sortByDate(allMessages);
    const lastMsgStr = (m) =>
      m.fileUrl ? "📎 " + (m.fileName || "Файл") : m.videoUrl ? "🎬 Видео" : m.image ? "📷 Фото" : (m.text || "");
    const getT = (m) => {
      try { return m.createdAt?.toDate?.().getTime(); } catch {}
      return m.clientCreatedAt ?? 0;
    };

    const list = [];
    const dmMap = new Map();
    sorted.forEach((m) => {
      if (m.deleted) return;
      const cid = m.chatId || "";
      if (cid.startsWith("group_")) {
        const gid = cid.slice(6);
        const cur = list.find((x) => x.type === "group" && x.id === gid);
        const t = getT(m);
        const curT = getT({ createdAt: cur?.lastT, clientCreatedAt: cur?.clientCreatedAt }) ?? 0;
        if (!cur || (t ?? 0) > curT) {
          const idx = list.findIndex((x) => x.type === "group" && x.id === gid);
          const item = { type: "group", id: gid, lastMsg: lastMsgStr(m), lastT: m.createdAt, clientCreatedAt: m.clientCreatedAt };
          if (idx >= 0) list[idx] = { ...list[idx], ...item }; else list.push(item);
        }
        return;
      }
      if (cid.startsWith("channel_")) {
        const cid2 = cid.slice(8);
        const cur = list.find((x) => x.type === "channel" && x.id === cid2);
        const t = getT(m);
        const curT = getT({ createdAt: cur?.lastT, clientCreatedAt: cur?.clientCreatedAt }) ?? 0;
        if (!cur || (t ?? 0) > curT) {
          const idx = list.findIndex((x) => x.type === "channel" && x.id === cid2);
          const item = { type: "channel", id: cid2, lastMsg: lastMsgStr(m), lastT: m.createdAt, clientCreatedAt: m.clientCreatedAt };
          if (idx >= 0) list[idx] = { ...list[idx], ...item }; else list.push(item);
        }
        return;
      }
      const otherId = m.participants?.find((id) => id !== user.uid);
      if (!otherId || dmMap.has(otherId)) return;
      dmMap.set(otherId, { otherId, lastMsg: lastMsgStr(m), lastT: m.createdAt, lastClientT: m.clientCreatedAt });
    });

    dmMap.forEach((v) => {
      const u = users.find((x) => x.uid === v.otherId) || ({ uid: v.otherId, displayName: "Пользователь", photoURL: "", username: "" });
      list.push({ type: "user", ...u, lastMsg: v.lastMsg, lastT: v.lastT, clientCreatedAt: v.lastClientT });
    });
    groups.forEach((g) => {
      const existing = list.find((x) => x.type === "group" && x.id === g.id);
      if (existing) Object.assign(existing, { name: g.name, photoURL: g.photoURL, memberIds: g.memberIds });
      else list.push({ type: "group", id: g.id, name: g.name, photoURL: g.photoURL, memberIds: g.memberIds, lastMsg: "", lastT: null, clientCreatedAt: 0 });
    });
    channels.forEach((c) => {
      const existing = list.find((x) => x.type === "channel" && x.id === c.id);
      if (existing) Object.assign(existing, { name: c.name, description: c.description, photoURL: c.photoURL });
      else list.push({ type: "channel", id: c.id, name: c.name, description: c.description, photoURL: c.photoURL, lastMsg: "", lastT: null, clientCreatedAt: 0 });
    });

    const chatKey = (x) => x.type === "user" ? x.uid : x.type === "group" ? "group_" + x.id : "channel_" + x.id;
    list.sort((a, b) => {
      const fa = favoriteChatIds.includes(chatKey(a)), fb = favoriteChatIds.includes(chatKey(b));
      if (fa && !fb) return -1;
      if (!fa && fb) return 1;
      const ta = (a.lastT && typeof a.lastT.toDate === "function" ? a.lastT.toDate().getTime() : null) ?? a.clientCreatedAt ?? 0;
      const tb = (b.lastT && typeof b.lastT.toDate === "function" ? b.lastT.toDate().getTime() : null) ?? b.clientCreatedAt ?? 0;
      return tb - ta;
    });
    setChats(list);

    const lr = parseInt(lsGet("lr") || "0", 10);
    let count = 0;
    sorted.forEach((m) => {
      if (m.deleted) return;
      if (m.senderId === user.uid) return;
      const cid = m.chatId || "";
      if (cid.startsWith("group_")) { if (mutedChats["group_" + cid.slice(6)]) return; }
      else if (cid.startsWith("channel_")) { if (mutedChats["channel_" + cid.slice(8)]) return; }
      else { const otherId = m.participants?.find((id) => id !== user.uid); if (otherId && mutedChats[otherId]) return; }
      const t = getT(m) ?? 0;
      if (t > lr) count++;
    });
    setUnreadCount(count);
  }, [step, user, allMessages, users, groups, channels, mutedChats, favoriteChatIds]);

  const devRefreshData = useCallback(async () => {
    setDevLoading(true);
    try {
      const loadMsgs = () =>
        getDocs(collection(db, "messages")).then((snap) => {
          const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          list.sort((a, b) => {
            const ta = (a.createdAt)?.toDate?.()?.getTime() ?? a.clientCreatedAt ?? 0;
            const tb = (b.createdAt)?.toDate?.()?.getTime() ?? b.clientCreatedAt ?? 0;
            return tb - ta;
          });
          return list;
        });
      const [gSnap, cSnap, msgs] = await Promise.all([
        getDocs(collection(db, "groups")),
        getDocs(collection(db, "channels")),
        loadMsgs(),
      ]);
      setDevAllGroups(gSnap.docs.map((d) => ({ ...d.data(), id: d.id })));
      setDevAllChannels(cSnap.docs.map((d) => ({ ...d.data(), id: d.id })));
      setDevAllMessages(msgs);
    } finally {
      setDevLoading(false);
    }
  }, []);

  // Загрузка полных данных приложения при открытии панели разработчика (группы, каналы, все сообщения)
  useEffect(() => {
    if (!devPanelOpen || !user || !isDeveloper(user.uid, (user).email)) return;
    devRefreshData();
  }, [devPanelOpen, user?.uid, devRefreshData]);

  useEffect(() => {
    if (!devPanelOpen || devPanelSection !== "reports") return;
    const q = query(collection(db, "reports"), orderBy("createdAt", "desc"), limit(150));
    const unsub = onSnapshot(q, (snap) => {
      if ("docs" in snap) setDevReports(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [devPanelOpen, devPanelSection]);

  const activeChatId = currentChatUser ? [user?.uid, currentChatUser.uid].sort().join("_") : currentGroup ? "group_" + currentGroup.id : currentChannel ? "channel_" + currentChannel.id : null;
  activeChatIdRef.current = activeChatId;

  useEffect(() => {
    if (activeChatId) setChatMsg(lsGet("draft_" + activeChatId) || "");
  }, [activeChatId]);

  useEffect(() => {
    if (!activeChatId) return;
    if (chatMsg.trim()) lsSet("draft_" + activeChatId, chatMsg); else lsRemove("draft_" + activeChatId);
  }, [chatMsg, activeChatId]);

  const prevMessagesLenRef = useRef(0);
  useEffect(() => {
    if (!user || !activeChatId) {
      setMessages([]);
      prevMessagesLenRef.current = 0;
      return;
    }
    const chatMsgs = allMessages.filter((m) => m.chatId === activeChatId && !m.deleted);
    const sorted = sortByDate(chatMsgs, "asc");
    const len = sorted.length;
    const prevLen = prevMessagesLenRef.current;
    prevMessagesLenRef.current = len;
    setMessages(sorted);
    chatMsgs.forEach((m) => {
      if (m.senderId !== user.uid && m.status !== "read") updateDoc(doc(db, "messages", m.id), { status: "read" }).catch(() => {});
    });
    const lastIsMe = sorted[sorted.length - 1]?.senderId === user?.uid;
    const tid = setTimeout(() => {
      if (len > prevLen && lastIsMe) {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      } else {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    }, 80);
    return () => clearTimeout(tid);
  }, [allMessages, activeChatId, user]);

  useEffect(() => {
    if (!activeChatId || !user) return;
    return onSnapshot(doc(db, "typing", activeChatId), (snap) => {
      try {
        const docSnap = snap;
        if (!docSnap.exists()) {
          setTypers([]);
          return;
        }
        const data = docSnap.data();
        if (!data || typeof data !== "object") { setTypers([]); return; }
        const list = [];
        Object.entries(data).forEach(([uid, ts]) => {
          if (uid === user.uid) return;
          try {
            if (ts && typeof (ts).toDate === "function" && Date.now() - (ts).toDate().getTime() < 4000) list.push(uid);
          } catch {}
        });
        setTypers(list);
      } catch (_) { setTypers([]); }
    });
  }, [activeChatId, user]);

  // Back
  useEffect(() => {
    const handlePop = () => {
      if (chatRowMenu) setChatRowMenu(null);
      else if (showArchived) setShowArchived(false);
      else if (overlayMinimized) setOverlayMinimized(null);
      else if (attachOpen) setAttachOpen(false);
      else if (messageMenu) setMessageMenu(null);
      else if (viewStory) setViewStory(null);
      else if (viewUser) { setViewUser(null); setViewUserMoreOpen(false); if (viewUserFromDevPanel) { setViewUserFromDevPanel(false); setDevPanelOpen(true); } }
      else if (editContactUser) setEditContactUser(null);
      else if (editProfileOpen) setEditProfileOpen(false);
      else if (storyFormOpen) setStoryFormOpen(false);
      else if (newMessageOpen) setNewMessageOpen(false);
      else if (savedOpen) setSavedOpen(false);
      else if (comingSoon) setComingSoon(null);
      else if (settingsSection) setSettingsSection(null);
      else if (drawerOpen && !drawerClosing) closeDrawerAnimated();
      else if (settingsOpen) setSettingsOpen(false);
      else if (forwardToOpen) setForwardToOpen(false);
      else if (sharePostOpen) { setSharePostOpen(false); setSharePost(null); }
      else if (pinnedListOpen) setPinnedListOpen(false);
      else if (reportOpen) setReportOpen(null);
      else if (chatInfoOpen) setChatInfoOpen(false);
      else if (createGroupOpen) setCreateGroupOpen(false);
      else if (createChannelOpen) setCreateChannelOpen(false);
      else if (currentGroup) { setDevReadOnlyChat(false); setCurrentGroup(null); }
      else if (currentChannel) { setDevReadOnlyChat(false); setCurrentChannel(null); }
      else if (currentChatUser) { setDevReadOnlyChat(false); setCurrentChatUser(null); }
      else if (tab === "store") {
        if (Date.now() - storeOpenedAtRef.current > 500) setTab(tabBeforeStoreRef.current);
      }
      else if (tab !== "chats") setTab("chats");
      window.history.pushState(null, "", window.location.href);
    };
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, [overlayMinimized, attachOpen, messageMenu, viewStory, viewUser, viewUserFromDevPanel, editProfileOpen, storyFormOpen, settingsOpen, newMessageOpen, savedOpen, comingSoon, chatInfoOpen, createGroupOpen, createChannelOpen, forwardToOpen, sharePostOpen, pinnedListOpen, currentChatUser, currentGroup, currentChannel, tab, drawerOpen, drawerClosing, closeDrawerAnimated, chatRowMenu, showArchived]);

  // Закрытие модальных окон по Escape (в порядке «верхнего» слоя)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (messageMenu) { setMessageMenu(null); e.preventDefault(); return; }
      if (chatRowMenu) { setChatRowMenu(null); e.preventDefault(); return; }
      if (reportOpen) { setReportOpen(null); e.preventDefault(); return; }
      if (followListOpen) { setFollowListOpen(null); e.preventDefault(); return; }
      if (editContactUser) { setEditContactUser(null); e.preventDefault(); return; }
      if (viewUserMoreOpen && viewUser) { setViewUserMoreOpen(false); e.preventDefault(); return; }
      if (attachOpen) { setAttachOpen(false); e.preventDefault(); return; }
      if (gifPickerOpen) { setGifPickerOpen(false); e.preventDefault(); return; }
      if (pinnedListOpen) { setPinnedListOpen(false); e.preventDefault(); return; }
      if (sharePostOpen) { setSharePostOpen(false); setSharePost(null); e.preventDefault(); return; }
      if (forwardToOpen) { setForwardToOpen(false); e.preventDefault(); return; }
      if (notificationsOpen) { setNotificationsOpen(false); e.preventDefault(); return; }
      if (globalSearchOpen) { setGlobalSearchOpen(false); e.preventDefault(); return; }
      if (licensesOpen) { setLicensesOpen(false); e.preventDefault(); return; }
      if (usageStatsOpen) { setUsageStatsOpen(false); e.preventDefault(); return; }
      if (groupAddMemberOpen) { setGroupAddMemberOpen(false); e.preventDefault(); return; }
      if (chatInfoOpen && (currentGroup || currentChannel)) { setChatInfoOpen(false); setGroupAddMemberOpen(false); e.preventDefault(); return; }
      if (editProfileOpen) { setEditProfileOpen(false); e.preventDefault(); return; }
      if (storyFormOpen) { setStoryFormOpen(false); e.preventDefault(); return; }
      if (viewStory) { setViewStory(null); e.preventDefault(); return; }
      if (savedOpen) { setSavedOpen(false); e.preventDefault(); return; }
      if (newMessageOpen) { setNewMessageOpen(false); e.preventDefault(); return; }
      if (createGroupOpen) { setCreateGroupOpen(false); e.preventDefault(); return; }
      if (createChannelOpen) { setCreateChannelOpen(false); e.preventDefault(); return; }
      if (comingSoon) { setComingSoon(null); e.preventDefault(); return; }
      if (devPanelNoAccessOpen) { setDevPanelNoAccessOpen(false); e.preventDefault(); return; }
      if (devPanelOpen) { setDevPanelOpen(false); e.preventDefault(); return; }
      if (settingsOpen) { if (settingsSection) setSettingsSection(null); else setSettingsOpen(false); e.preventDefault(); return; }
      if (viewUser) { setViewUser(null); setViewUserMoreOpen(false); if (viewUserFromDevPanel) { setViewUserFromDevPanel(false); setDevPanelOpen(true); } e.preventDefault(); return; }
      if (tab === "store") {
        if (Date.now() - storeOpenedAtRef.current > 500) setTab(tabBeforeStoreRef.current);
        e.preventDefault();
        return;
      }
      if (drawerOpen && !drawerClosing) { closeDrawerAnimated(); e.preventDefault(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [messageMenu, chatRowMenu, reportOpen, followListOpen, editContactUser, viewUserMoreOpen, viewUser, attachOpen, gifPickerOpen, pinnedListOpen, sharePostOpen, forwardToOpen, notificationsOpen, globalSearchOpen, licensesOpen, usageStatsOpen, groupAddMemberOpen, chatInfoOpen, currentGroup, currentChannel, editProfileOpen, storyFormOpen, viewStory, savedOpen, newMessageOpen, createGroupOpen, createChannelOpen, comingSoon, devPanelNoAccessOpen, devPanelOpen, settingsOpen, settingsSection, viewUserFromDevPanel, drawerOpen, drawerClosing, closeDrawerAnimated]);

  useEffect(() => {
    if (!settingsOpen) {
      setSettingsContentReady(false);
      return;
    }
    const id = requestAnimationFrame(() => setSettingsContentReady(true));
    return () => cancelAnimationFrame(id);
  }, [settingsOpen]);

  useEffect(() => {
    if (!settingsOpen && overlayMinimized === "settings") setOverlayMinimized(null);
    if (!viewUser && overlayMinimized === "viewUser") setOverlayMinimized(null);
    if (!editProfileOpen && overlayMinimized === "editProfile") setOverlayMinimized(null);
    if (!newMessageOpen && overlayMinimized === "newMessage") setOverlayMinimized(null);
  }, [settingsOpen, viewUser, editProfileOpen, newMessageOpen, overlayMinimized]);

  useEffect(() => {
    if (editProfileOpen && userDoc) {
      setEditProfileName(userDoc.displayName || "");
      setEditProfileBio(userDoc.bio || "");
      setEditProfileBirthday(userDoc.birthday || "");
      setEditProfileAvatarFile(null);
      setEditProfileAvatarPreview(userDoc.photoURL || "");
    }
  }, [editProfileOpen, userDoc]);

  // Push
  useEffect(() => {
    if (step === "app" && user?.uid) setupPushNotifications(user.uid).catch(() => {});
  }, [step, user?.uid]);

  useEffect(() => {
    if (typeof window === "undefined" || (window).Capacitor?.isNativePlatform?.()) return;
    const onBeforeInstall = (e) => { e.preventDefault(); setInstallPromptEvent(e); };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const deeplinkHandledRef = useRef(false);
  useEffect(() => {
    if (step !== "app" || !user?.uid || deeplinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.replace(/^#/, "");
    const fromHash = hash.startsWith("chat=") ? hash.slice(5).split("&")[0] : "";
    const chatId = params.get("chat") || fromHash;
    if (!chatId) return;
    deeplinkHandledRef.current = true;
    if (chatId.startsWith("group_")) {
      const g = groups.find((gr) => "group_" + gr.id === chatId);
      if (g) { setTab("chats"); setCurrentGroup(g); setCurrentChatUser(null); setCurrentChannel(null); }
    } else if (chatId.startsWith("channel_")) {
      const ch = channels.find((c) => "channel_" + c.id === chatId);
      if (ch) { setTab("chats"); setCurrentChannel(ch); setCurrentChatUser(null); setCurrentGroup(null); }
    } else {
      const parts = chatId.split("_");
      const otherUid = parts.find((id) => id !== user.uid);
      if (otherUid) {
        const u = users.find((x) => x.uid === otherUid);
        if (u) { setTab("chats"); setCurrentChatUser(u); setCurrentGroup(null); setCurrentChannel(null); }
      }
    }
    if (window.history.replaceState) window.history.replaceState(null, "", window.location.pathname + (window.location.search ? "?" + window.location.search.replace(/chat=[^&]*&?/g, "").replace(/&$/, "") : ""));
    if (window.location.hash) window.location.hash = "";
  }, [step, user?.uid, users, groups, channels]);

  // Username
  const checkUsername = useCallback(async (val) => {
    const u = val.toLowerCase().trim().replace(/[^a-z0-9_]/g, "");
    if (u.length < 3) {
      setUsernameOk(null);
      return;
    }
    if (u.length > 20) {
      setUsernameOk(false);
      return;
    }
    const ban = ["admin", "support", "moderator", "system", "help"];
    if (ban.includes(u)) {
      setUsernameOk(false);
      return;
    }
    setUsernameChecking(true);
    try {
      const snap = await getDocs(query(collection(db, "users"), where("username", "==", u)));
      setUsernameOk(snap.empty);
    } catch {
      setUsernameOk(null);
    }
    setUsernameChecking(false);
  }, []);

  const onUsernameChange = (val) => {
    setPUsername(val);
    setUsernameOk(null);
    if (usernameCheckTimer.current) clearTimeout(usernameCheckTimer.current);
    usernameCheckTimer.current = setTimeout(() => checkUsername(val), 500);
  };

  // Auth actions
  const doLogin = async () => {
    setAuthError("");
    if (!email.trim() || !password.trim()) return setAuthError("Заполните поля");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setAuthError("Некорректный email");
    if (password.length < 6) return setAuthError("Минимум 6 символов");
    if (authMode === "register" && password !== password2) return setAuthError("Пароли не совпадают");
    setAuthLoading(true);
    try {
      if (authMode === "login") await signInWithEmailAndPassword(auth, email, password);
      else await createUserWithEmailAndPassword(auth, email, password);
    } catch (e) {
      setAuthError(authErrors[e?.code] || e?.message || "Ошибка входа");
    }
    setAuthLoading(false);
  };

  const doGoogle = async () => {
    setAuthError("");
    setAuthLoading(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      if (e?.code === "auth/popup-blocked" || e?.code === "auth/popup-closed-by-user") {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (e2) {
          setAuthError(authErrors[e2?.code] || "Ошибка входа");
        }
      } else setAuthError(authErrors[e?.code] || e?.message || "Ошибка входа");
    }
    setAuthLoading(false);
  };

  const doPasswordReset = async () => {
    if (!email.trim()) return setAuthError("Введите email");
    try {
      await sendPasswordResetEmail(auth, email);
      alert("Письмо отправлено на " + email);
    } catch (e) {
      setAuthError(authErrors[e?.code] || "Ошибка входа");
    }
  };

  // Profile save
  const doSaveProfile = async () => {
    setProfileError("");
    if (!pName.trim()) return setProfileError("Введите имя");
    const un = pUsername.toLowerCase().trim().replace(/[^a-z0-9_]/g, "");
    if (un.length < 3) return setProfileError("Username от 3 символов");
    const existing = await getDocs(query(collection(db, "users"), where("username", "==", un)));
    if (!existing.empty) return setProfileError("@" + un + " занят");
    setProfileSaving(true);
    try {
      let photo = "https://ui-avatars.com/api/?name=" + encodeURIComponent(pName) + "&background=007aff&color=fff&size=256";
      if (pAvatarFile) photo = await uploadImage(pAvatarFile);
      const { data: sessionData } = await supabase.auth.getSession();
      const authId = sessionData?.session?.user?.id ?? user?.uid;
      if (!authId) {
        setProfileError("Сессия не найдена. Выйдите и войдите снова.");
        setProfileSaving(false);
        return;
      }
      const data = {
        uid: authId,
        email: (sessionData?.session?.user?.email ?? (user).email) || "",
        displayName: pName.trim(),
        username: un,
        photoURL: photo,
        bio: pBio.trim() || "",
        birthday: pBirthday || "",
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
        isOnline: true,
        blocked,
        pinnedChats,
        followingIds,
        followerIds,
      };
      await setDoc(doc(db, "users", authId), data);
      setUserDoc(data);
      setStep("app");
    } catch (e) {
      const raw = e?.message ?? e?.error_description ?? (e?.error?.message) ?? (e?.details) ?? (typeof e === "string" ? e : "");
      const msg = String(raw).trim();
      const ru =
        msg.includes("duplicate key") || msg.includes("unique") || msg.includes("duplicate key value") ? "Такой username уже занят. Выберите другой." :
        msg.includes("JWT") || msg.includes("session") || msg.includes("expired") ? "Сессия истекла. Выйдите и войдите снова." :
        msg.includes("row-level security") || msg.includes("RLS") || (msg.includes("violates") && msg.includes("policy")) ? "Нет доступа к записи. Проверьте настройки Supabase (RLS)." :
        msg.includes("foreign key") || msg.includes("users_id_fkey") ? "Сессия не совпадает с учётной записью. Выйдите и войдите снова." :
        msg.includes("column") ? "Ошибка данных профиля. Попробуйте упростить имя или username." :
        msg.includes("Network") || msg.includes("fetch") || msg.includes("Failed to fetch") ? "Нет подключения к интернету. Проверьте сеть и попробуйте снова." :
        msg ? msg : "Не удалось сохранить профиль. Попробуйте позже.";
      setProfileError(ru);
    }
    setProfileSaving(false);
  };

  const startVoiceRecord = useCallback(() => {
    voiceChunksRef.current = [];
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      voiceStreamRef.current = stream;
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => { if (e.data.size) voiceChunksRef.current.push(e.data); };
      mr.start(100);
      mediaRecorderRef.current = mr;
      setIsRecordingVoice(true);
    }).catch(() => alert("Микрофон недоступен"));
  }, []);

  const stopVoiceRecord = useCallback(() => {
    return new Promise((resolve) => {
      const mr = mediaRecorderRef.current;
      if (!mr || mr.state === "inactive") { setIsRecordingVoice(false); resolve(null); return; }
      mr.onstop = () => {
        voiceStreamRef.current?.getTracks?.().forEach((t) => t.stop());
        voiceStreamRef.current = null;
        const blob = new Blob(voiceChunksRef.current, { type: mr.mimeType || "audio/webm" });
        mediaRecorderRef.current = null;
        setIsRecordingVoice(false);
        resolve(blob.size > 0 ? blob : null);
      };
      mr.stop();
    });
  }, []);

  // Send message
  const doSend = async (overrideTextOrEvent, audioBlob, imageUrlOverride) => {
    if (sending) return;
    const inDm = !!currentChatUser;
    const inGroup = !!currentGroup;
    const inChannel = !!currentChannel && currentChannel.adminIds?.includes(user?.uid || "");
    if (!user || (!inDm && !inGroup && !inChannel)) return;
    const overrideText = typeof overrideTextOrEvent === "string" ? overrideTextOrEvent : undefined;
    const txt = (overrideText !== undefined ? overrideText : chatMsg).trim();
    if (!editMessage && !txt && !chatPhoto && !chatFile && !audioBlob && !imageUrlOverride) return;
    setSending(true);
    const SAFETY_MS = 95000;
    const safetyTimer = setTimeout(() => setSending(false), SAFETY_MS);
    const cid = currentChatUser ? [user.uid, currentChatUser.uid].sort().join("_") : currentGroup ? "group_" + currentGroup.id : "channel_" + currentChannel?.id;
    const participants = currentChatUser ? [user.uid, currentChatUser.uid] : (currentGroup ? (currentGroup.memberIds ?? []) : (currentChannel?.subscriberIds ?? []));
    try {
      let imageUrl = imageUrlOverride || "";
      let fileUrl = "";
      let fileName = "";

      const uploadPhoto = async () => {
        if (imageUrlOverride || !chatPhoto || chatPhoto.size === 0) return "";
        if (chatPhoto.size > MAX_CHAT_PHOTO_BYTES) throw new Error("Фото слишком большое (лимит 2 ГБ)");
        try {
          return await uploadImage(chatPhoto);
        } catch (_) {
          try {
            return await uploadViaBackend({
              file: chatPhoto,
              filename: chatPhoto.name || `photo_${Date.now()}.jpg`,
              contentType: chatPhoto.type || "image/jpeg",
              folder: `/VOIDUploads/${cid}`,
            });
          } catch (_2) {
            try {
              return await uploadToStorage({
                path: `chat/${user.uid}/${cid}/${Date.now()}_${chatPhoto.name || "photo.jpg"}`.replace(/[^a-zA-Z0-9._/-]/g, "_"),
                blob: chatPhoto,
                contentType: chatPhoto.type || "image/jpeg",
              });
            } catch (_3) {
              return await compressImageForChat(chatPhoto);
            }
          }
        }
      };

      const uploadFile = async () => {
        if (!chatFile || chatFile.size === 0) return { fileUrl: "", fileName: "", isVideo: false };
        if (chatFile.size > MAX_CHAT_FILE_BYTES) throw new Error("Файл или видео слишком большой (лимит 2 ГБ)");
        const isVideo = (chatFile.type || "").startsWith("video/") || /\.(mp4|webm|mov|avi|mkv|m4v)(\?|$)/i.test(chatFile.name || "");
        try {
          const url = await uploadViaBackend({
            file: chatFile,
            filename: chatFile.name || `file_${Date.now()}.bin`,
            contentType: chatFile.type || "application/octet-stream",
            folder: `/VOIDUploads/${cid}`,
          });
          return { fileUrl: url, fileName: chatFile.name || "Файл", isVideo };
        } catch (_) {
          try {
            const url = await uploadToStorage({
              path: `chat/${user.uid}/${cid}/${Date.now()}_${chatFile.name || "file.bin"}`.replace(/[^a-zA-Z0-9._/-]/g, "_"),
              blob: chatFile,
              contentType: chatFile.type || "application/octet-stream",
            });
            return { fileUrl: url, fileName: chatFile.name || "Файл", isVideo };
          } catch (_2) {
            try {
              const dataUrl = await blobToChatDataUrl(chatFile, "Файл", 900000);
              return { fileUrl: dataUrl, fileName: chatFile.name || "Файл", isVideo };
            } catch (e3) {
              throw new Error("Файл не отправился. Настройте сервер загрузки (VITE_UPLOAD_API_URL) или Supabase Storage для больших файлов.");
            }
          }
        }
      };

      const [photoResult, fileResult] = await Promise.all([
        imageUrlOverride ? Promise.resolve(imageUrlOverride) : uploadPhoto(),
        uploadFile(),
      ]);
      imageUrl = photoResult;
      fileUrl = fileResult.fileUrl;
      fileName = fileResult.fileName;
      let audioUrl = "";
      if (audioBlob && audioBlob.size > 0) {
        audioUrl = await uploadToStorage({ path: `audio/${user.uid}/${Date.now()}.webm`, blob: audioBlob, contentType: "audio/webm" });
      }
      const payload = {
        chatId: cid,
        participants,
        text: txt,
        image: imageUrl,
        videoUrl: fileResult.isVideo ? fileUrl : "",
        isVideoCircle: false,
        fileUrl: fileUrl,
        fileName: fileName,
        audioUrl: audioUrl,
        senderId: user.uid,
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
        status: "sent",
        deleted: false,
        edited: false,
        reactions: {},
      };
      if (replyTo) {
        const prev =
          replyTo.text ||
          (replyTo.videoUrl ? "🎬 Видео" : "") ||
          (replyTo.fileUrl ? "📎 " + (replyTo.fileName || "Файл") : "") ||
          (replyTo.image ? "📷 Фото" : "");
        const replySender = users.find((u) => u.uid === replyTo.senderId);
const replySenderName = replyTo.senderId === user.uid ? "Вы" : (replyTo.senderId ? ((userDoc?.contactOverrides)?.[replyTo.senderId]?.name || replySender?.displayName) : null) || "Участник";
        payload.replyTo = { id: replyTo.id, text: String(prev).slice(0, 80), sender: replySenderName };
        setReplyTo(null);
      }
      if (editMessage) {
        await updateDoc(doc(db, "messages", editMessage.id), { text: txt, edited: true });
        setEditMessage(null);
      } else {
        const tempId = "temp_" + Date.now();
        const optimisticMsg = { id: tempId, ...payload, createdAt: { toDate: () => new Date() } };
        setAllMessages((prev) => [...prev, optimisticMsg]);
        
        const { id: newId } = await addDoc(collection(db, "messages"), payload);
        if (newId && newId !== tempId) {
          setAllMessages((prev) => prev.map((m) => m.id === tempId ? { ...m, id: newId } : m));
        }
        
        const toUids = participants.filter((id) => id !== user.uid);
        const notifBody = txt ? txt.slice(0, 80) : imageUrl ? "📷 Фото" : fileUrl ? "📎 Файл" : audioUrl ? "🎤 Голосовое" : "Сообщение";
        for (const toUid of toUids) {
          addDoc(collection(db, "notifications"), {
            userId: toUid,
            type: "message",
            title: (userDoc?.displayName || "Кто-то") + " отправил(а) сообщение",
            body: notifBody,
            chatId: cid,
            fromUserId: user.uid,
            read: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      setChatMsg("");
      if (chatPhoto) { setChatPhoto(null); setChatPhotoPreviewUrl(""); }
      if (chatFile) setChatFile(null);
      setTimeout(() => {
        if (activeChatIdRef.current === cid && chatInputRef.current) {
          chatInputRef.current.focus();
          chatInputRef.current.style.height = "auto";
          chatInputRef.current.style.height = "20px";
        }
      }, 120);
      const pushUrl = import.meta.env.VITE_PUSH_API_URL;
      if (pushUrl && userDoc?.displayName) {
        const toUids = participants.filter((id) => id !== user.uid);
        if (toUids.length)
          fetch(pushUrl, {
            method: "POST",
            headers,
            body: JSON.stringify({
              toUids,
              senderName: userDoc.displayName,
              body: txt ? txt.slice(0, 80) : imageUrl ? "📷 Фото" : fileUrl ? "📎 Файл" : "Сообщение",
            }),
          }).catch(() => {});
      }
    } catch (e) {
      setChatMsg(txt);
      const msg = String(e?.message || e?.code || "Не удалось отправить");
      const isStorageDenied = /permission denied|storage\/unauthorized|storage\/object-not-found|unauthorized/i.test(msg) || e?.code === "storage/unauthorized";
      alert(isStorageDenied ? "Ошибка доступа к хранилищу. В Supabase Dashboard → Storage → включите публичный доступ к бакету или настройте RLS." : msg);
    } finally {
      clearTimeout(safetyTimer);
      setSending(false);
    }
  };

  // Typing indicator
  // Posts
  const [postText, setPostText] = useState(() => lsGet("postDraft") || "");
  const [postImages, setPostImages] = useState([]);
  const [postImagePreviews, setPostImagePreviews] = useState([]);
  const [postVideo, setPostVideo] = useState(null);
  const [postVideoPreview, setPostVideoPreview] = useState("");
  const [postFiles, setPostFiles] = useState([]); // non-image/video attachments

  const handlePostAttachmentChange = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((f) => {
      if (!f) return;
      if (f.type.startsWith("image/")) {
        setPostImages((prev) => [...prev, f]);
        blobToDataUrl(f).then((url) => setPostImagePreviews((prev) => [...prev, url])).catch(() => {});
      } else if (f.type.startsWith("video/")) {
        setPostVideo(f);
        setPostVideoPreview(URL.createObjectURL(f));
      } else {
        setPostFiles((prev) => [...prev, f]);
      }
    });
    e.target.value = "";
  };

  const [posting, setPosting] = useState(false);
  const [postCarouselIndices, setPostCarouselIndices] = useState({});
  const [editPostId, setEditPostId] = useState(null);
  const [editPostText, setEditPostText] = useState("");
  const [openPostId, setOpenPostId] = useState(null);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  useEffect(() => {
    if (!openPostId) return setComments([]);
    return onSnapshot(collection(db, "posts", openPostId, "comments"), (snap) => {
      const s = snap;
      setComments(sortByDate(s.docs.map((d) => ({ id: d.id, ...d.data() })), "desc"));
    });
  }, [openPostId]);

  const extractHashtags = (t) => [...new Set((t.match(/#[\wа-яёА-ЯЁ]+/gi) || []).map((h) => h.slice(1).toLowerCase()))];

  useEffect(() => {
    const t = setTimeout(() => { if (postText) lsSet("postDraft", postText); else lsRemove("postDraft"); }, 500);
    return () => clearTimeout(t);
  }, [postText]);

  const doPost = async () => {
    if (!user || !userDoc) return;
    if (!postText.trim() && postImages.length === 0 && !postVideo && postFiles.length === 0) return; // must have something

    setPosting(true);
    const text = postText.trim();
    try {
      const images = [];
      for (const f of postImages) images.push(await uploadImage(f));
      let videoUrl = "";
      if (postVideo) {
        const { uploadToStorage } = await import("./utils");
        videoUrl = await uploadToStorage({ path: `posts/${user.uid}/${Date.now()}_${postVideo.name}`, blob: postVideo, contentType: postVideo.type || "video/mp4" });
      }
      await addDoc(collection(db, "posts"), {
        text,
        image: images[0] || "",
        images: images.length ? images : undefined,
        videoUrl: videoUrl,
        userId: user.uid,
        userName: userDoc.displayName,
        userPhoto: userDoc.photoURL,
        userUsername: userDoc.username,
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
        likes: 0,
        likedBy,
        commentsCount: 0,
        hashtags: extractHashtags(text),
      });
      setPostText("");
      setPostImages([]);
      setPostImagePreviews([]);
      setPostVideo(null);
      setPostVideoPreview("");
      lsRemove("postDraft");
    } catch (e) {
      alert(e?.message || "Не удалось опубликовать");
    }
    setPosting(false);
  };

  const POST_REACTIONS = [{ type: "like", emoji: "👍" }, { type: "love", emoji: "❤️" }, { type: "haha", emoji: "😂" }, { type: "wow", emoji: "😮" }, { type: "sad", emoji: "😢" }, { type: "angry", emoji: "😠" }];
  const getPostReactionCounts = (p) => {
    const counts = {};
    if (p.reactions && Object.keys(p.reactions).length) Object.values(p.reactions).forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
    else if (p.likedBy?.length) counts.like = p.likedBy.length;
    return counts;
  };
  const getCurrentPostReaction = (p) => p.reactions?.[user?.uid ?? ""] ?? (p.likedBy?.includes(user?.uid ?? "") ? "like" : null);

  const setPostReaction = async (p, type) => {
    if (!user || !userDoc) return;
    const ref = doc(db, "posts", p.id);
    const current = getCurrentPostReaction(p);
    const isRemove = current === type;
    try {
      if (isRemove) await updateDoc(ref, { [`reactions.${user.uid}`]: deleteField() });
      else await updateDoc(ref, { [`reactions.${user.uid}`]: type });
      if (!isRemove && p.userId && p.userId !== user.uid) {
        addDoc(collection(db, "notifications"), {
          userId: p.userId,
          type: "like",
          title: userDoc.displayName + " отреагировал(а) на вашу запись",
          body: p.text?.slice(0, 80) || "Запись",
          postId: p.id,
          fromUserId: user.uid,
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {}
  };

  const doDeletePost = async (postId) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, "posts", postId));
      setSavedPostIds((prev) => prev.filter((id) => id !== postId));
      if (openPostId === postId) setOpenPostId(null);
      if (editPostId === postId) setEditPostId(null);
    } catch (e) {
      alert(e?.message || "Не удалось удалить пост");
    }
  };

  const doUpdatePost = async (postId) => {
    if (!user || !editPostText.trim()) return;
    try {
      await updateDoc(doc(db, "posts", postId), { text: editPostText.trim(), hashtags: extractHashtags(editPostText.trim()) });
      setPosts((prev) => prev.map((x) => (x.id === postId ? { ...x, text: editPostText.trim(), hashtags: extractHashtags(editPostText.trim()) } : x)));
      setPostsOlder((prev) => prev.map((x) => (x.id === postId ? { ...x, text: editPostText.trim(), hashtags: extractHashtags(editPostText.trim()) } : x)));
      setEditPostId(null);
      setEditPostText("");
    } catch (e) {
      alert(e?.message || "Не удалось сохранить");
    }
  };

  const doSendPoll = async () => {
    const partList = currentChatUser ? [user?.uid, currentChatUser.uid] : (currentGroup ? (currentGroup.memberIds ?? []) : (currentChannel?.subscriberIds ?? []));
    if (!user || !activeChatId || !partList.length || !pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2) return;
    const options = pollOptions.filter((o) => o.trim());
    const votes = {};
    options.forEach((_, i) => { votes[String(i)] = []; });
    try {
      await addDoc(collection(db, "messages"), {
        chatId: activeChatId,
        participants: partList,
        text: "",
        senderId: user.uid,
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
        status: "sent",
        deleted: false,
        edited: false,
        reactions: {},
        poll,
      });
      setPollFormOpen(false);
      setPollQuestion("");
      setPollOptions(["", ""]);
    } catch (e) {
      alert(e?.message || "Не удалось отправить опрос");
    }
  };

  const votePoll = async (m, optionIndex) => {
    if (!user || !m.poll) return;
    const votes = { ...(m.poll.votes || {}) };
    const key = String(optionIndex);
    Object.keys(votes).forEach((k) => { votes[k] = (votes[k] || []).filter((uid) => uid !== user.uid); });
    if (!votes[key]) votes[key] = [];
    votes[key] = [...votes[key], user.uid];
    try {
      await updateDoc(doc(db, "messages", m.id), { poll: { ...m.poll, votes } });
      setAllMessages((prev) => prev.map((msg) => (msg.id === m.id ? { ...msg, poll: { ...msg.poll, votes } } : msg)));
    } catch {}
  };

  const addComment = async (postId) => {
    if (!user || !userDoc || !newComment.trim() || commentSubmitting) return;
    const text = newComment.trim();
    const postOwnerId = [...posts, ...postsOlder].find((x) => x.id === postId)?.userId;
    setCommentSubmitting(true);
    try {
      await addDoc(collection(db, "posts", postId, "comments"), {
        text,
        userName: userDoc.displayName,
        userPhoto: userDoc.photoURL,
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, "posts", postId), { commentsCount: increment(1) });
      if (postOwnerId && postOwnerId !== user.uid) {
        await addDoc(collection(db, "notifications"), {
          userId: postOwnerId,
          type: "comment",
          title: userDoc.displayName + " прокомментировал(а) вашу запись",
          body: text.slice(0, 80),
          postId,
          fromUserId: user.uid,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
      setNewComment("");
    } catch (e) {
      alert(e?.message || "Не удалось отправить комментарий");
    }
    setCommentSubmitting(false);
  };

  const toggleSave = (id) => {
    setSavedPostIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const doCreateGroup = async () => {
    if (!user || !groupName.trim() || groupSelectedIds.length === 0) return;
    setGroupCreating(true);
    try {
      const memberIds = [user.uid, ...groupSelectedIds];
      const ref = await addDoc(collection(db, "groups"), {
        name: groupName.trim(),
        createdBy: user.uid,
        memberIds,
        createdAt: serverTimestamp(),
      });
      const newGroup = { id: ref.id, name: groupName.trim(), createdBy: user.uid, memberIds };
      setCurrentGroup(newGroup);
      setCurrentChatUser(null);
      setCurrentChannel(null);
      setCreateGroupOpen(false);
      setGroupName("");
      setGroupSelectedIds([]);
      setTab("chats");
    } catch (e) {
      alert(e?.message || "Не удалось создать группу");
    }
    setGroupCreating(false);
  };

  const doCreateChannel = async () => {
    if (!user || !channelName.trim()) return;
    setChannelCreating(true);
    try {
      const ref = await addDoc(collection(db, "channels"), {
        name: channelName.trim(),
        description: (channelDesc || "").trim(),
        createdBy: user.uid,
        adminIds: [user.uid],
        subscriberIds: [user.uid],
        createdAt: serverTimestamp(),
      });
      const newChannel = { id: ref.id, name: channelName.trim(), description: channelDesc.trim(), createdBy: user.uid, adminIds: [user.uid], subscriberIds: [user.uid] };
      setCurrentChannel(newChannel);
      setCurrentChatUser(null);
      setCurrentGroup(null);
      setCreateChannelOpen(false);
      setChannelName("");
      setChannelDesc("");
      setTab("chats");
    } catch (e) {
      alert(e?.message || "Не удалось создать канал");
    }
    setChannelCreating(false);
  };

  const closeIfSafe = (close, e) => {
    if (e.target !== e.currentTarget) return;
    if (Date.now() - overlayOpenedAt.current < 350) return;
    close();
  };

  const blockUser = useCallback(async (uid) => {
    if (!user) return;
    setBlockedUids((p) => [...p, uid]);
    await updateDoc(doc(db, "users", user.uid), { blocked: arrayUnion(uid) }).catch(() => {});
    setViewUser(null);
    setViewUserMoreOpen(false);
  }, [user]);

  const unblockUser = useCallback(async (uid) => {
    if (!user) return;
    setBlockedUids((p) => p.filter((x) => x !== uid));
    await updateDoc(doc(db, "users", user.uid), { blocked: arrayRemove(uid) }).catch(() => {});
  }, [user]);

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
      setUserDoc((p) => p ? { ...p, followingIds: [...(p.followingIds || []), targetUid] } : null);
      setUsers((prev) => prev.map((u) => u.uid === targetUid ? { ...u, followerIds: [...(u.followerIds || []), user.uid] } : u));
      if (viewUser?.uid === targetUid) setViewUser((v) => v ? { ...v, followerIds: [...(v.followerIds || []), user.uid] } : null);
    } catch (e) {
      alert(e?.message || "Не удалось подписаться");
    }
    setFollowLoading(null);
  }, [user, userDoc, viewUser?.uid]);

  const unfollowUser = useCallback(async (targetUid) => {
    if (!user || !userDoc || targetUid === user.uid) return;
    setFollowLoading(targetUid);
    try {
      await updateDoc(doc(db, "users", user.uid), { followingIds: arrayRemove(targetUid) });
      await updateDoc(doc(db, "users", targetUid), { followerIds: arrayRemove(user.uid) });
      setUserDoc((p) => p ? { ...p, followingIds: (p.followingIds || []).filter((id) => id !== targetUid) } : null);
      setUsers((prev) => prev.map((u) => u.uid === targetUid ? { ...u, followerIds: (u.followerIds || []).filter((id) => id !== user.uid) } : u));
      if (viewUser?.uid === targetUid) setViewUser((v) => v ? { ...v, followerIds: (v.followerIds || []).filter((id) => id !== user.uid) } : null);
    } catch (e) {
      alert(e?.message || "Не удалось отписаться");
    }
    setFollowLoading(null);
  }, [user, userDoc, viewUser?.uid]);

  const leaveGroup = useCallback(async () => {
    if (!user || !currentGroup) return;
    try {
      await updateDoc(doc(db, "groups", currentGroup.id), { memberIds: arrayRemove(user.uid) });
      setCurrentGroup(null);
      setChatInfoOpen(false);
    } catch (e) {
      alert(e?.message || "Не удалось покинуть группу");
    }
  }, [user, currentGroup]);

  const addMemberToGroup = useCallback(async (uid) => {
    if (!user || !currentGroup || currentGroup.memberIds?.includes(uid)) return;
    try {
      await updateDoc(doc(db, "groups", currentGroup.id), { memberIds: arrayUnion(uid) });
      setCurrentGroup((prev) => (prev ? { ...prev, memberIds: [...(prev.memberIds || []), uid] } : null));
      setGroupAddMemberOpen(false);
    } catch (e) {
      alert(e?.message || "Не удалось добавить участника");
    }
  }, [user, currentGroup]);

  const removeMemberFromGroup = useCallback(async (uid) => {
    if (!user || !currentGroup) return;
    try {
      await updateDoc(doc(db, "groups", currentGroup.id), { memberIds: arrayRemove(uid) });
      if (uid === user.uid) {
        setCurrentGroup(null);
        setChatInfoOpen(false);
      } else {
        setCurrentGroup((prev) => (prev ? { ...prev, memberIds: (prev.memberIds || []).filter((id) => id !== uid) } : null));
      }
    } catch (e) {
      alert(e?.message || "Не удалось исключить участника");
    }
  }, [user, currentGroup]);

  const leaveChannel = useCallback(async () => {
    if (!user || !currentChannel) return;
    try {
      await updateDoc(doc(db, "channels", currentChannel.id), { subscriberIds: arrayRemove(user.uid) });
      setCurrentChannel(null);
      setChatInfoOpen(false);
    } catch (e) {
      alert(e?.message || "Не удалось отписаться от канала");
    }
  }, [user, currentChannel]);

  const doPinMessage = useCallback(async (msg) => {
    if (!msg.chatId) return;
    try {
      const snap = await getDocs(query(collection(db, "messages"), where("chatId", "==", msg.chatId)));
      for (const d of snap.docs) await updateDoc(doc(db, "messages", d.id), { pinned: d.id === msg.id });
      setAllMessages((prev) => prev.map((m) => (m.chatId === msg.chatId ? { ...m, pinned: m.id === msg.id } : m)));
      setMessageMenu(null);
    } catch (e) {
      alert(e?.message || "Не удалось закрепить");
    }
  }, []);

  const doUnpinMessage = useCallback(async (msg) => {
    try {
      await updateDoc(doc(db, "messages", msg.id), { pinned: false });
      setAllMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, pinned: false } : m)));
      setMessageMenu(null);
    } catch (e) {
      alert(e?.message || "Не удалось открепить");
    }
  }, []);

  const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
  const setMessageReaction = useCallback(async (msg, emoji) => {
    if (!user) return;
    const current = (msg.reactions || {})[user.uid];
    const isRemove = current === emoji;
    const next = { ...(msg.reactions || {}) };
    if (isRemove) delete next[user.uid]; else next[user.uid] = emoji;
    
    // Optimistic UI
    setAllMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, reactions: next } : m)));
    closeMsgMenu();

    try {
      if (isRemove) {
        await updateDoc(doc(db, "messages", msg.id), { [`reactions.${user.uid}`]: deleteField() });
      } else {
        await updateDoc(doc(db, "messages", msg.id), { [`reactions.${user.uid}`]: emoji });
      }
    } catch (e) {
      // Revert if failed
      setAllMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, reactions: msg.reactions } : m)));
      alert(e?.message || "Не удалось поставить реакцию");
    }
  }, [user, closeMsgMenu]);

  const toggleMuteChat = useCallback((uid) => {
    setMutedChats((prev) => ({ ...prev, [uid]: !prev[uid] }));
  }, []);

  const doSaveEditAndClose = useCallback(async () => {
    if (!user || !userDoc || !editContactUser) return;
    const overrides = { ...(userDoc.contactOverrides || {}), [editContactUser.uid]: { name: editContactName.trim(), note: editContactNote.trim() } };
    await updateDoc(doc(db, "users", user.uid), { contactOverrides: overrides }).catch(() => {});
    setUserDoc((p) => p ? { ...p, contactOverrides: overrides } : null);
    setEditContactUser(null);
  }, [user, userDoc, editContactUser, editContactName, editContactNote]);

  const doSaveEditProfile = useCallback(async () => {
    if (!user || !userDoc || editProfileSaving) return;
    if (!editProfileName.trim()) { alert("Введите имя"); return; }
    setEditProfileSaving(true);
    try {
      let photoURL = userDoc.photoURL || "";
      if (editProfileAvatarFile) photoURL = await uploadImage(editProfileAvatarFile);
      const data = {
        displayName: editProfileName.trim(),
        bio: editProfileBio.trim(),
        birthday: editProfileBirthday.trim(),
        photoURL,
      };
      await updateDoc(doc(db, "users", user.uid), data);
      setUserDoc((p) => p ? { ...p, ...data, bio: data.bio ?? undefined, birthday: data.birthday ?? undefined } : null);
      closeEditProfile();
    } catch (e) {
      alert(e?.message || "Не удалось сохранить");
    }
    setEditProfileSaving(false);
  }, [user, userDoc, editProfileName, editProfileBio, editProfileBirthday, editProfileAvatarFile, editProfileSaving]);

  const hashPin = (pin) => {
    let h = 0;
    for (let i = 0; i < pin.length; i++) h = ((h << 5) - h + pin.charCodeAt(i)) | 0;
    return "p" + Math.abs(h).toString(36);
  };

  const [storyImage, setStoryImage] = useState(null);
  const [storyImagePreview, setStoryImagePreview] = useState(null);
  const [storyText, setStoryText] = useState("");
  const [storySaving, setStorySaving] = useState(false);
  const [storyMode, setStoryMode] = useState("text"); // "text" or "media"
  const [storyBgColor, setStoryBgColor] = useState("#000");
  const storyBgColors = ["#000", "#ff5e57", "#ff2d55", "#5856d6", "#5ac8fa"];

  // Reset story form when closing
  useEffect(() => { if (!storyFormOpen) { setStoryImage(null); setStoryImagePreview(null); setStoryText(""); setStoryMode("text"); setStoryBgColor("#000"); } }, [storyFormOpen]);
  
  const doSaveStory = async () => {
    if (!user || !userDoc) return;
    if (storyMode === "media" && !storyImage) return;
    setStorySaving(true);
    try {
      let img = null;
      if (storyMode === "media" && storyImage) {
        img = await uploadImage(storyImage);
      }
      await addDoc(collection(db, "stories"), {
        userId: user.uid,
        userName: userDoc.displayName,
        userPhoto: userDoc.photoURL,
        image: img,
        text: storyText.trim() || "",
        slides: [{
          image: img,
          text: storyText.trim() || "",
          bgColor: storyMode === "text" ? storyBgColor : null,
        }],
        createdAt: serverTimestamp(),
      });
      setStoryFormOpen(false);
      setStoryImage(null);
      setStoryImagePreview(null);
      setStoryText("");
      setStoryMode("text");
      setStoryBgColor("#000");
    } catch (e) {
      alert(e?.message || "Не удалось опубликовать историю");
    }
    setStorySaving(false);
  };

  const doForward = async (toUser) => {
    if (!user || !userDoc || !forwardMessage) return;
    const cid = [user.uid, toUser.uid].sort().join("_");
    const body =
      forwardMessage.text ||
      (forwardMessage.image ? "📷" : "") ||
      (forwardMessage.fileUrl ? "📎" : "") ||
      (forwardMessage.videoUrl ? "🎬" : "") ||
      "";
    try {
      await addDoc(collection(db, "messages"), {
        chatId: cid,
        participants: [user.uid, toUser.uid],
        text: body,
        senderId: user.uid,
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
        status: "sent",
        deleted: false,
        edited: false,
        reactions: {},
        forwarded: true,
        forwardedFrom: userDoc.displayName || "",
      });
      setForwardToOpen(false);
      setForwardMessage(null);
    } catch (e) {
      alert(e?.message || "Не удалось переслать");
    }
  };

  const doSubmitReport = useCallback(async () => {
    if (!user || !reportOpen || !reportReason.trim()) return;
    try {
      await addDoc(collection(db, "reports"), {
        reporterId: user.uid,
        type: reportOpen.type,
        targetId: reportOpen.targetId,
        reason: reportReason.trim(),
        comment: reportComment.trim(),
        createdAt: serverTimestamp(),
      });
      setReportOpen(null);
      setReportReason("");
      setReportComment("");
      alert("Жалоба отправлена. Спасибо.");
    } catch (e) {
      alert(e?.message || "Не удалось отправить жалобу");
    }
  }, [user, reportOpen, reportReason, reportComment]);

  const doSharePostToChat = async (toUser) => {
    if (!user || !userDoc || !sharePost) return;
    const cid = [user.uid, toUser.uid].sort().join("_");
    const body = "📎 Запись от " + (sharePost.userName || "") + ": " + (sharePost.text?.slice(0, 100) || "Фото/медиа");
    try {
      await addDoc(collection(db, "messages"), {
        chatId: cid,
        participants: [user.uid, toUser.uid],
        text: body,
        senderId: user.uid,
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
        status: "sent",
        deleted: false,
        edited: false,
        reactions: {},
      });
      setSharePostOpen(false);
      setSharePost(null);
    } catch (e) {
      alert(e?.message || "Не удалось отправить");
    }
  };

  const doRepost = async (original) => {
    if (!user || !userDoc) return;
    const targetId = original.id;
    try {
      await addDoc(collection(db, "posts"), {
        repostOfId: targetId,
        userId: user.uid,
        userName: userDoc.displayName,
        userPhoto: userDoc.photoURL,
        userUsername: userDoc.username,
        createdAt: serverTimestamp(),
        clientCreatedAt: Date.now(),
        likes: 0,
        likedBy,
        commentsCount: 0,
        hashtags,
      });
      setSharePostOpen(false);
      setSharePost(null);
    } catch (e) {
      alert(e?.message || "Не удалось репостнуть");
    }
  };

  const typingTimeoutRef = useRef(null);
  const setTyping = useCallback(() => {
    if (!user || !activeChatId) return;
    const cid = activeChatId;
    const now = Date.now();
    if (now - lastTypingSentAtRef.current < 1200) return;
    lastTypingSentAtRef.current = now;
    setDoc(doc(db, "typing", cid), { [user.uid]: serverTimestamp() }).catch(() => {});
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {}, 2500);
  }, [user, currentChatUser]);

  const anyModalOrOverlayOpen = !!(drawerOpen || drawerClosing || comingSoon || devPanelNoAccessOpen || devPanelOpen || settingsOpen || newMessageOpen || savedOpen || createGroupOpen || createChannelOpen || viewUser || editContactUser || editProfileOpen || chatInfoOpen || storyFormOpen || forwardToOpen || sharePostOpen || pinnedListOpen || gifPickerOpen || reportOpen || followListOpen || notificationsOpen || globalSearchOpen);
  useEffect(() => {
    if (step !== "app") return;
    document.body.style.overflow = anyModalOrOverlayOpen ? "hidden" : "";
    document.body.style.touchAction = anyModalOrOverlayOpen ? "none" : "";
    return () => { document.body.style.overflow = ""; document.body.style.touchAction = ""; };
  }, [step, anyModalOrOverlayOpen]);

  // Краткий экран ожидания при уже авторизованном пользователе (без текста «Загрузка»)
  if (step === "loading") {
    return (
      <>
        <style>{GLOBAL_CSS}</style>
        <div style={{ position: "absolute", inset: 0, minHeight: "100dvh", background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 32, height: 32, border: "3px solid rgba(255,255,255,.3)", borderTopColor: "#fff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
        </div>
      </>
    );
  }

  // Login — без GLOBAL_CSS (не инжектим overflow:hidden), форма прямо в #root
  if (step === "login") {
    const acc = "#007AFF";
    return (
      <div style={{ position: "fixed", inset: 0, overflowY: "auto", width: "100%", minHeight: "100dvh", background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" }}>
        <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "48px 24px", boxSizing: "border-box" }}>
          <div style={{ width: "100%", maxWidth: 340, textAlign: "center", marginBottom: 20 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, color: "#fff", marginBottom: 8 }}>VOID</h1>
            <p style={{ color: "rgba(255,255,255,.9)", fontSize: 14, margin: 0 }}>Добро пожаловать</p>
          </div>
          <div
            style={{
              width: "100%",
              maxWidth: 340,
              minWidth: 260,
              background: "#ffffff",
              borderRadius: 20,
              padding: 24,
              boxShadow: "0 8px 32px rgba(0,0,0,.3)",
              boxSizing: "border-box",
            }}
          >
            <div style={{ display: "flex", background: "rgba(0,0,0,.08)", borderRadius: 10, padding: 2, marginBottom: 16 }}>
              {(["login", "register"]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setAuthMode(m); setAuthError(""); }}
                  style={{ flex: 1, padding: 10, borderRadius: 8, border: "none", background: authMode === m ? "#fff" : "transparent", color: authMode === m ? "#000" : "#666", fontWeight: 600, fontSize: 14, cursor: "pointer" }}
                >
                  {m === "login" ? "Вход" : "Регистрация"}
                </button>
              ))}
            </div>
            {authError && <div style={{ background: "rgba(255,59,48,.15)", color: "#c00", padding: "10px 12px", borderRadius: 10, marginBottom: 12, fontSize: 13 }}>{authError}</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Эл. почта" style={{ width: "100%", padding: "12px 16px", background: "rgba(0,0,0,.06)", border: "none", borderRadius: 12, fontSize: 16, color: "#000", boxSizing: "border-box" }} />
              <div style={{ position: "relative" }}>
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && doLogin()}
                  placeholder="Пароль"
                  style={{ width: "100%", padding: "12px 16px", paddingRight: 56, background: "rgba(0,0,0,.06)", border: "none", borderRadius: 12, fontSize: 16, color: "#000", boxSizing: "border-box" }}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#666", cursor: "pointer", fontSize: 13 }}>{showPassword ? "Скрыть" : "Показать"}</button>
              </div>
              {authMode === "register" && <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} placeholder="Повторите пароль" style={{ width: "100%", padding: "12px 16px", background: "rgba(0,0,0,.06)", border: "none", borderRadius: 12, fontSize: 16, color: "#000", boxSizing: "border-box" }} />}
              <button type="button" onClick={doLogin} disabled={authLoading} style={{ width: "100%", padding: 14, borderRadius: 12, background: acc, color: "#fff", border: "none", fontWeight: 600, fontSize: 16, cursor: "pointer", opacity: authLoading ? 0.6 : 1 }}>{authLoading ? "..." : authMode === "login" ? "Войти" : "Создать"}</button>
              {authMode === "login" && <button type="button" onClick={doPasswordReset} style={{ background: "none", border: "none", color: "#666", fontSize: 14, cursor: "pointer" }}>Забыли пароль?</button>}
              <button type="button" onClick={doGoogle} style={{ width: "100%", padding: 14, borderRadius: 12, background: "#fff", color: "#333", border: "1px solid #ddd", fontWeight: 600, fontSize: 16, cursor: "pointer" }}>Google</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Profile screen
  if (step === "profile" && user) {
    return (
      <>
        <style>{GLOBAL_CSS}</style>
        <div style={{ width: "100%", height: "100%", background: theme.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ width: "100%", maxWidth: 380, background: theme.surface, borderRadius: 22, padding: 28, boxShadow: "0 8px 30px rgba(0,0,0,.08)" }}>
            <h2 style={{ textAlign: "center", fontSize: 22, fontWeight: 700, color: theme.text, marginBottom: 20 }}>Настройка профиля</h2>
            <div style={{ textAlign: "center", marginBottom: 18 }}>
              <label style={{ cursor: "pointer" }}>
                <div style={{ width: 84, height: 84, borderRadius: "50%", background: pAvatarUrl ? "url(" + pAvatarUrl + ") center/cover" : theme.acc, margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "center" }}>{!pAvatarUrl && <Icon name="camera" size={32} style={{ color: "#fff" }} />}</div>
                <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPAvatarFile(f); const r = new FileReader(); r.onload = (ev) => setPAvatarUrl(ev.target?.result); r.readAsDataURL(f); } }} />
              </label>
            </div>
            {profileError && <div style={{ background: "rgba(255,59,48,.1)", color: "#ff3b30", padding: 10, borderRadius: 10, marginBottom: 12, fontSize: 13, textAlign: "center" }}>{profileError}</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Имя" style={{ width: "100%", padding: "12px 16px", background: theme.input, border: "none", borderRadius: 12, fontSize: 16, color: theme.text }} />
              <div style={{ position: "relative" }}>
                <input value={pUsername} onChange={(e) => onUsernameChange(e.target.value)} placeholder="Имя пользователя (username)" style={{ width: "100%", padding: "12px 16px", paddingRight: 40, background: theme.input, border: usernameOk === true ? "2px solid #34c759" : usernameOk === false ? "2px solid #ff3b30" : "none", borderRadius: 12, fontSize: 16, color: theme.text }} />
                <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: 14 }}>{usernameChecking ? "⏳" : usernameOk === true ? "✅" : usernameOk === false ? "❌" : "@"}</span>
              </div>
              <textarea value={pBio} onChange={(e) => setPBio(e.target.value)} placeholder="О себе" rows={2} style={{ width: "100%", padding: "12px 16px", background: theme.input, border: "none", borderRadius: 12, fontSize: 16, color: theme.text, resize: "none" }} />
              <input type="date" value={pBirthday} onChange={(e) => setPBirthday(e.target.value)} style={{ width: "100%", padding: "12px 16px", background: theme.input, border: "none", borderRadius: 12, fontSize: 16, color: theme.text }} />
              <button className="btn-tap" onClick={doSaveProfile} disabled={profileSaving || usernameOk === false} style={{ width: "100%", padding: 14, borderRadius: 12, background: theme.acc, color: "#fff", border: "none", fontWeight: 600, fontSize: 16, cursor: "pointer", opacity: profileSaving ? 0.5 : 1 }}>{profileSaving ? "..." : "Продолжить"}</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Main app
  const getChatKey = (c) => c.type === "user" ? c.uid : c.type === "group" ? "group_" + c.id : "channel_" + c.id;
  const isArchived = (c) => archivedChatIds.includes(getChatKey(c));
  const filteredChatsRaw = [...chats.filter((c) => c.type === "user" && pinnedUids.includes(c.uid)), ...chats.filter((c) => !(c.type === "user" && pinnedUids.includes(c.uid)))].filter((c) => c.type !== "user" || !blockedUids.includes(c.uid));
  const filteredChats = showArchived ? filteredChatsRaw.filter(isArchived) : filteredChatsRaw.filter((c) => !isArchived(c));
  const folderCounts = { all: filteredChats.length, personal: filteredChats.filter((c) => c.type === "user").length, groups: filteredChats.filter((c) => c.type === "group").length, channels: filteredChats.filter((c) => c.type === "channel").length };
  const chatsByFolder = activeChatFolder === "all" ? filteredChats : activeChatFolder === "personal" ? filteredChats.filter((c) => c.type === "user") : activeChatFolder === "groups" ? filteredChats.filter((c) => c.type === "group") : filteredChats.filter((c) => c.type === "channel");
  const searchResults = searchQuery.trim() ? users.filter((u) => u.uid && u.uid !== user?.uid && !blockedUids.includes(u.uid) && (u.username?.toLowerCase().includes(searchQuery.toLowerCase()) || (u.displayName || "").toLowerCase().includes(searchQuery.toLowerCase()))) : [];
  const storyList = Array.from(new Map(stories.map((s) => [s.userId, s])).values());
  const bdays = users.filter((u) => u.birthday && u.uid !== user?.uid && (() => { const [, m, d] = u.birthday.split("-").map(Number); const now = new Date(); return m === now.getMonth() + 1 && d === now.getDate(); })());

  // Экран блокировки по пин-коду (как в Telegram)
  if (step === "app" && passcodeHash && passcodeLocked) {
    const tryUnlock = () => {
      if (hashPin(passcodeInput) === passcodeHash) {
        setPasscodeLocked(false);
        setPasscodeInput("");
      } else {
        setPasscodeInput("");
      }
    };
    return (
      <>
        <style>{GLOBAL_CSS}</style>
        <div style={{ width: "100%", height: "100%", background: dark ? "#000" : "#f2f2f7", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <h2 style={{ fontSize: 20, fontWeight: 600, color: dark ? "#fff" : "#000", marginBottom: 24 }}>Введите пароль</h2>
          <input type="password" inputMode="numeric" maxLength={6} value={passcodeInput} onChange={(e) => setPasscodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={(e) => e.key === "Enter" && tryUnlock()} placeholder="PIN" style={{ width: "100%", maxWidth: 200, padding: "14px 18px", background: dark ? "#1c1c1e" : "#fff", border: "1px solid " + (dark ? "#333" : "#ddd"), borderRadius: 12, fontSize: 18, color: dark ? "#fff" : "#000", textAlign: "center", letterSpacing: 8 }} />
          <button type="button" className="btn-tap" onClick={tryUnlock} style={{ marginTop: 20, padding: "12px 32px", background: "#0088cc", color: "#fff", border: "none", borderRadius: 12, fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Разблокировать</button>
        </div>
      </>
    );
  }

  // Экран «Вы заблокированы» — для пользователей с userDoc.banned (выдано в режиме разработчика)
  if (step === "app" && user && userDoc?.banned) {
    return (
      <>
        <style>{GLOBAL_CSS}</style>
        <div style={{ width: "100%", height: "100%", background: dark ? "#1c1c1e" : "#f2f2f7", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <p style={{ fontSize: 20, fontWeight: 700, color: "#ff3b30", marginBottom: 12 }}>Вы заблокированы</p>
          <p style={{ fontSize: 15, color: theme.sub, marginBottom: 24 }}>Доступ к приложению ограничен. Обратитесь к разработчикам.</p>
          <button type="button" className="btn-tap" onClick={() => signOut(auth)} style={{ padding: "12px 24px", background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Выйти</button>
        </div>
      </>
    );
  }

  // Когда открыт любой оверлей/меню/диалог — нижняя навигация скрыта, фон не скроллится, вкладки не переключаются (anyModalOrOverlayOpen и useEffect перенесены выше, до ранних return)

  return (
    <>
      <style>{GLOBAL_CSS}</style>
      <div className={uiThemeStyle === "pixel" ? "pixel-theme" : undefined} style={{ width: "100%", height: "100%", background: (currentChatUser || currentGroup || currentChannel) && !isPixel ? (dark ? "linear-gradient(160deg, #2d1b2e 0%, #3d2a1f 50%, #2e2530 100%)" : "linear-gradient(160deg, #e8c4d0 0%, #f5e0b0 45%, #f0c8a8 100%)") : theme.bg, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto" }}>
        {!networkOnline && (
          <div style={{ padding: "10px 16px", background: "#ff3b30", color: "#fff", fontSize: 14, fontWeight: 600, textAlign: "center" }}>Нет соединения. Проверьте интернет.</div>
        )}
        {/* Header */}
        {(currentChatUser || currentGroup || currentChannel) ? (
          <header style={{ paddingTop: "max(20px, env(safe-area-inset-top))", paddingBottom: 6, paddingLeft: 8, paddingRight: 8, display: "flex", alignItems: "center", gap: 8, background: "transparent", borderBottom: "none", minHeight: 0 }}>
            <button type="button" className="btn-tap" onClick={() => { setDevReadOnlyChat(false); setCurrentChatUser(null); setCurrentGroup(null); setCurrentChannel(null); if (devReadOnlyChat) setDevPanelOpen(true); }} style={{ flexShrink: 0, width: 30, height: 30, borderRadius: "50%", background: isGlass ? theme.glassPillBg : (dark ? "rgba(255,255,255,.15)" : "rgba(255,255,255,.9)"), border: isGlass ? "1px solid " + theme.glassCardBorder : "none", color: dark ? "#fff" : "#3c3c43", fontSize: 18, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: dark ? "0 1px 3px rgba(0,0,0,.25)" : "0 1px 3px rgba(0,0,0,.08)" }} aria-label="Назад">‹</button>
            <div style={{ flex: 1, minWidth: 0, display: "flex", justifyContent: "center", alignItems: "center" }}>
              {currentChatUser ? (
                <button type="button" className="btn-tap" onClick={() => setViewUser(currentChatUser)} style={{ maxWidth: 280, width: "100%", flex: 1, padding: "3px 14px", borderRadius: 18, background: isGlass ? theme.glassPillBg : (dark ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.88)"), backdropFilter: isGlass ? theme.glassPillBlur : "blur(24px) saturate(140%)", WebkitBackdropFilter: isGlass ? theme.glassPillBlur : "blur(24px) saturate(140%)", border: "1px solid " + (isGlass ? theme.glassCardBorder : (dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.04)")), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", cursor: "pointer", textAlign: "center" }}>
                  <div style={{ fontWeight: 600, fontSize: 13, color: dark ? "#fff" : "#1c1c1e", lineHeight: 1.15 }}>{(userDoc?.contactOverrides)?.[currentChatUser.uid]?.name || currentChatUser.displayName}{isDeveloper(currentChatUser.uid) && <DevBadge uid={currentChatUser.uid} />}</div>
                  {showOnlineInHeader && <div style={{ fontSize: 10, color: theme.sub, marginTop: 0, lineHeight: 1.2 }}>{isOnline(currentChatUser.lastSeen) ? "в сети" : lastSeenText(currentChatUser.lastSeen)}</div>}
                </button>
              ) : (
              <button type="button" className="btn-tap" onClick={() => (currentGroup || currentChannel) && setChatInfoOpen(true)} style={{ maxWidth: 280, width: "100%", flex: 1, padding: "3px 14px", borderRadius: 18, background: isGlass ? theme.glassPillBg : (dark ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.88)"), backdropFilter: isGlass ? theme.glassPillBlur : "blur(24px) saturate(140%)", WebkitBackdropFilter: isGlass ? theme.glassPillBlur : "blur(24px) saturate(140%)", border: "1px solid " + (isGlass ? theme.glassCardBorder : (dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.04)")), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", cursor: (currentGroup || currentChannel) ? "pointer" : "default", textAlign: "center" }}>
                {currentGroup ? (
                  <>
                    <div style={{ fontWeight: 600, fontSize: 13, color: dark ? "#fff" : "#1c1c1e", lineHeight: 1.15 }}>{currentGroup.name}</div>
                    <div style={{ fontSize: 10, color: theme.sub, marginTop: 0, lineHeight: 1.2 }}>{currentGroup.memberIds?.length ?? 0} участников</div>
                  </>
                ) : currentChannel ? (
                  <>
                    <div style={{ fontWeight: 600, fontSize: 13, color: dark ? "#fff" : "#1c1c1e", textAlign: "center", lineHeight: 1.15 }}>{currentChannel.name}</div>
                    <div style={{ fontSize: 10, color: theme.sub, marginTop: 0, lineHeight: 1.2 }}>{(currentChannel.subscriberIds?.length ?? 0).toLocaleString("ru")} подписчиков</div>
                  </>
                ) : null}
              </button>
              )}
            </div>
            {currentChatUser ? (
              <button type="button" className="btn-tap" onClick={() => setViewUser(currentChatUser)} style={{ flexShrink: 0, background: "none", border: "none", padding: 0, cursor: "pointer" }} aria-label="Профиль">
                <SafeAvatar src={currentChatUser.photoURL} name={currentChatUser.displayName} size={30} fontSize={13} />
              </button>
            ) : currentGroup || currentChannel ? (
              <button type="button" className="btn-tap" onClick={() => setChatInfoOpen(true)} style={{ flexShrink: 0, width: 30, height: 30, borderRadius: "50%", padding: 0, border: "none", cursor: "pointer", overflow: "hidden", background: isGlass ? theme.glassPillBg : (dark ? "rgba(255,255,255,.15)" : "rgba(255,255,255,.8)"), boxShadow: dark ? "0 1px 2px rgba(0,0,0,.2)" : "0 1px 2px rgba(0,0,0,.06)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }} aria-label="Инфо"><Icon name={currentGroup ? "users" : "megaphone"} size={18} /></button>
            ) : null}
          </header>
        ) : (
          <header style={{ padding: "max(18px, env(safe-area-inset-top)) 12px 6px", display: "flex", justifyContent: "stretch" }}>
            <div
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                minHeight: 32,
                padding: "0 12px",
                gap: 8,
              }}
            >
              {tab === "store" ? (
                <>
                  <button type="button" className="btn-tap" onClick={() => setTab(tabBeforeStoreRef.current)} style={{ background: "none", border: "none", color: theme.text, cursor: "pointer", padding: 8, flexShrink: 0, minWidth: 44, minHeight: 44 }} aria-label="Назад"><Icon name="chevronLeft" size={22} /></button>
                  <h1 style={{ flex: 1, fontWeight: 800, fontSize: 16, color: theme.text, textAlign: "left" }}>Магазин VOID</h1>
                  <span style={{ width: 44 }} />
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn-tap"
                    onClick={() => { overlayOpenedAt.current = Date.now(); setDrawerOpen(true); }}
                    style={{ background: "none", border: "none", color: theme.text, cursor: "pointer", padding: 4, flexShrink: 0 }}
                    aria-label="Меню"
                  >
                    <Icon name="menu" size={22} />
                  </button>
                  <h1
                    style={{
                      flex: 1,
                      fontWeight: 800,
                      fontSize: 16,
                      color: tab === "chats" ? theme.acc : theme.text,
                      textAlign: "left",
                    }}
                  >
                    {tab === "feed" ? "Новости" : tab === "chats" ? "Сообщения" : "Профиль"}
                  </h1>
                  <button
                    type="button"
                    className="btn-tap"
                    onPointerDown={openStore}
                    onClick={openStore}
                    style={{ background: "none", border: "none", color: theme.acc, cursor: "pointer", padding: 8, flexShrink: 0, minWidth: 44, minHeight: 44, touchAction: "manipulation" }}
                    aria-label="Магазин VOID"
                  >
                    <Icon name="cart" size={24} />
                  </button>
                </>
              )}
            </div>
          </header>
        )}

        {/* Информация о группе / канале — как в Telegram */}
        {chatInfoOpen && (currentGroup || currentChannel) && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", alignItems: "stretch" }} data-backdrop data-animate="modal" onClick={(e) => { if (e.target === e.currentTarget) { setChatInfoOpen(false); setGroupAddMemberOpen(false); } }} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) { setChatInfoOpen(false); setGroupAddMemberOpen(false); } }}>
            <div style={{ maxWidth: 500, margin: "0 auto", width: "100%", flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }} onClick={(e) => e.stopPropagation()}>
            <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder }}>
              <button type="button" className="btn-tap" onClick={() => { setChatInfoOpen(false); setGroupAddMemberOpen(false); }} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
              <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>{currentGroup ? "Информация о группе" : "Информация о канале"}</h1>
            </header>
            <main style={{ flex: 1, overflowY: "auto", paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}>
              {currentGroup && (
                <>
                  <div style={{ padding: 24, textAlign: "center", borderBottom: "1px solid " + theme.sep }}>
                    <div style={{ width: 80, height: 80, borderRadius: "50%", background: "linear-gradient(135deg,#0088cc,#00aaff)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px", color: "#fff" }}><Icon name="users" size={36} /></div>
                    <h2 style={{ fontSize: 22, fontWeight: 700, color: theme.text, marginBottom: 4 }}>{currentGroup.name}</h2>
                    <p style={{ fontSize: 15, color: theme.sub }}>{currentGroup.memberIds?.length ?? 0} участников</p>
                  </div>
                  {groupAddMemberOpen ? (
                    <div style={{ padding: 16, borderBottom: "1px solid " + theme.sep }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                        <span style={{ fontSize: 16, fontWeight: 600, color: theme.text }}>Добавить участника</span>
                        <button type="button" className="btn-tap" onClick={() => setGroupAddMemberOpen(false)} style={{ padding: "6px 12px", background: theme.input, border: "none", borderRadius: 8, color: theme.text, fontSize: 14, cursor: "pointer" }}>Отмена</button>
                      </div>
                      <div style={{ maxHeight: 260, overflowY: "auto" }}>
                        {users.filter((u) => u.uid !== user?.uid && !currentGroup.memberIds?.includes(u.uid) && !blockedUids.includes(u.uid)).map((u) => (
                          <button key={u.uid} type="button" className="btn-tap" onClick={() => addMemberToGroup(u.uid)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                            <SafeAvatar src={u.photoURL} name={u.displayName} size={40} fontSize={16} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 15, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</div>
                              <div style={{ fontSize: 13, color: theme.sub }}>@{u.username || u.uid.slice(0, 8)}</div>
                            </div>
                            <span style={{ fontSize: 13, color: theme.acc, fontWeight: 600 }}>Добавить</span>
                          </button>
                        ))}
                        {users.filter((u) => u.uid !== user?.uid && !currentGroup.memberIds?.includes(u.uid) && !blockedUids.includes(u.uid)).length === 0 && (
                          <p style={{ padding: 16, color: theme.sub, fontSize: 14 }}>Нет контактов для добавления</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <button type="button" className="btn-tap" onClick={() => setGroupAddMemberOpen(true)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", background: theme.input, border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left", marginTop: 8 }}>
                      <span style={{ width: 48, height: 48, borderRadius: "50%", background: theme.acc, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>+</span>
                      <span style={{ fontWeight: 600, fontSize: 16, color: theme.acc }}>Добавить участника</span>
                    </button>
                  )}
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16 }}>Участники</div>
                  {currentGroup.memberIds?.map((uid) => {
                    const u = users.find((x) => x.uid === uid) || { uid, displayName: "Пользователь", photoURL: "", username: "" };
                    const isSelf = uid === user?.uid;
                    return (
                      <div key={uid} style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", borderBottom: "1px solid " + theme.sep }}>
                        <button type="button" className="btn-tap" onClick={() => { setViewUser(u); setChatInfoOpen(false); }} style={{ flex: 1, display: "flex", alignItems: "center", gap: 14, background: "none", border: "none", cursor: "pointer", textAlign: "left", minWidth: 0 }}>
                          <SafeAvatar src={u.photoURL} name={u.displayName} size={48} fontSize={18} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 17, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}{isSelf ? " (вы)" : ""}</div>
                            <div style={{ fontSize: 14, color: theme.sub }}>@{u.username || uid.slice(0, 8)}</div>
                          </div>
                          <span style={{ color: theme.dim }}>›</span>
                        </button>
                        {!isSelf && (
                          <button type="button" className="btn-tap" onClick={() => { if (confirm("Исключить " + (u.displayName || "участника") + " из группы?")) removeMemberFromGroup(uid); }} style={{ padding: "8px 12px", background: "rgba(255,59,48,.12)", color: "#ff3b30", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "pointer", flexShrink: 0 }}>Исключить</button>
                        )}
                      </div>
                    );
                  })}
                  <div style={{ padding: 16 }}>
                    <button type="button" className="btn-tap" onClick={() => { toggleMuteChat("group_" + currentGroup.id); setChatInfoOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: 14, background: theme.input, border: "none", borderRadius: theme.radius, color: theme.text, fontSize: 16, cursor: "pointer", marginBottom: 12 }}>
                      <span>Уведомления</span>
                      <span style={{ color: theme.sub }}>{mutedChats["group_" + currentGroup.id] ? "Выкл" : "Вкл"}</span>
                    </button>
                    <button type="button" className="btn-tap" onClick={leaveGroup} style={{ width: "100%", padding: 14, background: "rgba(255,59,48,.15)", color: "#ff3b30", border: "none", borderRadius: theme.radius, fontWeight: 600, fontSize: 16, cursor: "pointer" }}>Покинуть группу</button>
                  </div>
                </>
              )}
              {currentChannel && (
                <>
                  <div style={{ padding: 24, textAlign: "center", borderBottom: "1px solid " + theme.sep }}>
                    <div style={{ width: 80, height: 80, borderRadius: "50%", background: "linear-gradient(135deg,#0088cc,#00aaff)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px", color: "#fff" }}><Icon name="megaphone" size={36} /></div>
                    <h2 style={{ fontSize: 22, fontWeight: 700, color: theme.text, marginBottom: 4 }}>{currentChannel.name}</h2>
                    {currentChannel.description && <p style={{ fontSize: 15, color: theme.sub, maxWidth: 320, margin: "8px auto 0" }}>{currentChannel.description}</p>}
                    <p style={{ fontSize: 15, color: theme.sub, marginTop: 12 }}>{currentChannel.subscriberIds?.length ?? 0} подписчиков</p>
                  </div>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16 }}>Администраторы</div>
                  {currentChannel.adminIds?.map((uid) => {
                    const u = users.find((x) => x.uid === uid) || { uid, displayName: "Админ", photoURL: "", username: "" };
                    return (
                      <button key={"a-" + uid} type="button" className="btn-tap" onClick={() => { setViewUser(u); setChatInfoOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                        <SafeAvatar src={u.photoURL} name={u.displayName} size={48} fontSize={18} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 17, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</div>
                          <div style={{ fontSize: 14, color: theme.sub }}>@{u.username || uid.slice(0, 8)}</div>
                        </div>
                        <span style={{ color: theme.dim }}>›</span>
                      </button>
                    );
                  })}
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16 }}>Подписчики</div>
                  {(currentChannel.subscriberIds ?? []).filter((uid) => !currentChannel.adminIds?.includes(uid)).slice(0, 20).map((uid) => {
                    const u = users.find((x) => x.uid === uid) || { uid, displayName: "Пользователь", photoURL: "", username: "" };
                    return (
                      <button key={"s-" + uid} type="button" className="btn-tap" onClick={() => { setViewUser(u); setChatInfoOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                        <SafeAvatar src={u.photoURL} name={u.displayName} size={48} fontSize={18} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 17, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</div>
                          <div style={{ fontSize: 14, color: theme.sub }}>@{u.username || uid.slice(0, 8)}</div>
                        </div>
                        <span style={{ color: theme.dim }}>›</span>
                      </button>
                    );
                  })}
                  {currentChannel.subscriberIds && currentChannel.subscriberIds.length > 20 && <p style={{ padding: "8px 16px", fontSize: 14, color: theme.sub }}>и ещё {currentChannel.subscriberIds.length - 20} подписчиков</p>}
                  <div style={{ padding: 16 }}>
                    <button type="button" className="btn-tap" onClick={() => { toggleMuteChat("channel_" + currentChannel.id); setChatInfoOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: 14, background: theme.input, border: "none", borderRadius: theme.radius, color: theme.text, fontSize: 16, cursor: "pointer", marginBottom: 12 }}>
                      <span>Уведомления</span>
                      <span style={{ color: theme.sub }}>{mutedChats["channel_" + currentChannel.id] ? "Выкл" : "Вкл"}</span>
                    </button>
                    <button type="button" className="btn-tap" onClick={leaveChannel} style={{ width: "100%", padding: 14, background: "rgba(255,59,48,.15)", color: "#ff3b30", border: "none", borderRadius: theme.radius, fontWeight: 600, fontSize: 16, cursor: "pointer" }}>Покинуть канал</button>
                  </div>
                </>
              )}
            </main>
            </div>
          </div>
        )}

        {/* Drawer — меню слева; открывается по гамбургеру или свайпу слева направо; плавно уезжает влево при свайпе справа налево */}
        {(drawerOpen || drawerClosing) && !currentChatUser && !currentGroup && !currentChannel && (
          <>
            <div
              data-drawer-backdrop
              role="dialog"
              aria-modal="true"
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,.4)",
                zIndex: 10005,
                transition: isDrawerDragging ? "none" : "opacity 0.28s ease-out",
                opacity: drawerClosing ? 0 : drawerDragX !== null ? Math.max(0, 1 + (drawerDragX / 320)) : 1,
              }}
              onClick={(e) => closeIfSafe(closeDrawerAnimated, e)}
            />
            <div
              data-animate="drawer"
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                bottom: 0,
                width: "min(320px, 85vw)",
                maxWidth: 320,
                background: theme.drawerBg,
                zIndex: 10006,
                boxShadow: "4px 0 24px rgba(0,0,0,.25)",
                display: "flex",
                flexDirection: "column",
                transition: isDrawerDragging ? "none" : "transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)",
                transform: drawerClosing ? "translateX(-100%)" : drawerDragX !== null ? `translateX(${drawerDragX}px)` : undefined,
                ...(isGlass ? { backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRight: "1px solid " + theme.glassCardBorder } : {}),
              }}
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  overlaySwipeStartX.current = e.touches[0].clientX;
                  setDrawerDragX(0);
                  setIsDrawerDragging(true);
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length === 1) {
                  const dx = e.touches[0].clientX - overlaySwipeStartX.current;
                  setDrawerDragX(Math.min(0, dx));
                }
              }}
              onTouchEnd={(e) => {
                if (e.changedTouches.length !== 1) return;
                setIsDrawerDragging(false);
                const dx = e.changedTouches[0].clientX - overlaySwipeStartX.current;
                if (dx < -56) {
                  closeDrawerAnimated();
                } else {
                  setDrawerDragX(0);
                }
              }}
            >
              <div style={{ flex: 1, overflowY: "auto", paddingTop: "max(env(safe-area-inset-top), 16px)" }}>
                <div data-drawer-item style={{ padding: "20px 16px", borderBottom: "1px solid " + theme.sep, animationDelay: "0.05s" }} onClick={() => { setTab("profile"); setDrawerOpen(false); }}>
                  <SafeAvatar src={userDoc?.photoURL} name={userDoc?.displayName} size={56} fontSize={22} style={{ marginBottom: 8 }} />
                  <div style={{ fontWeight: 700, fontSize: 18, color: theme.text }}>{userDoc?.displayName || "Профиль"}{isDeveloper(user?.uid, (user)?.email) && <DevBadge uid={user?.uid ?? ""} isMain={isMainDeveloper(user)} />}</div>
                  <div style={{ fontSize: 14, color: theme.sub }}>@{userDoc?.username || ""}</div>
                </div>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.08s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setNewMessageOpen(true); setDrawerOpen(false); }}><Icon name="edit" size={22} style={{ flexShrink: 0 }} />Написать сообщение</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.11s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setTab("chats"); setDrawerOpen(false); }}><Icon name="person" size={22} style={{ flexShrink: 0 }} />Друзья</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.14s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setDrawerOpen(false); setCreateGroupOpen(true); }}><Icon name="users" size={22} style={{ flexShrink: 0 }} />Создать сообщество</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.17s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setDrawerOpen(false); setCreateChannelOpen(true); }}><Icon name="megaphone" size={22} style={{ flexShrink: 0 }} />Создать паблик</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.2s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setDrawerOpen(false); setComingSoon("calls"); }}><Icon name="phone" size={22} style={{ flexShrink: 0 }} />Звонки</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.23s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setDrawerOpen(false); setGlobalSearchOpen(true); setGlobalSearchQuery(""); }}><Icon name="person" size={22} style={{ flexShrink: 0 }} />Поиск людей</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.22s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setDrawerOpen(false); setNotificationsOpen(true); }}><Icon name="bell" size={22} style={{ flexShrink: 0 }} />Уведомления{notifications.filter((n) => !n.read).length > 0 && <span style={{ marginLeft: 6, minWidth: 20, height: 20, borderRadius: 10, background: "#ff3b30", color: "#fff", fontSize: 12, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{notifications.filter((n) => !n.read).length > 99 ? "99+" : notifications.filter((n) => !n.read).length}</span>}</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.23s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setDrawerOpen(false); setSavedOpen(true); }}><Icon name="bookmark" size={22} style={{ flexShrink: 0 }} />Закладки</button>
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.26s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setSettingsOpen(true); overlayOpenedAt.current = Date.now(); setDrawerOpen(false); }}><Icon name="settings" size={22} style={{ flexShrink: 0 }} />Настройки</button>
                {installPromptEvent && (
                  <button type="button" className="btn-tap" data-drawer-item style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: theme.acc, border: "none", color: "#fff", fontSize: 16, fontWeight: 600, cursor: "pointer", textAlign: "left", borderRadius: 12, marginTop: 8 }} onClick={async () => { try { await installPromptEvent.prompt(); const { outcome } = await installPromptEvent.userChoice; if (outcome) setInstallPromptEvent(null); } catch { setInstallPromptEvent(null); } setDrawerOpen(false); }}><Icon name="download" size={22} style={{ flexShrink: 0 }} />Установить приложение</button>
                )}
                <button type="button" className="btn-tap" data-drawer-item style={{ animationDelay: "0.29s", width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }} onClick={() => { setDrawerOpen(false); if (user && isDeveloper(user.uid, (user).email)) setDevPanelOpen(true); else setDevPanelNoAccessOpen(true); }}><Icon name="settings" size={22} style={{ flexShrink: 0 }} />Меню разработчика</button>
              </div>
              <div style={{ flexShrink: 0, paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}>
                <button 
                  type="button" 
                  className="btn-tap" 
                  data-drawer-item 
                  style={{ 
                    animationDelay: "0.32s", 
                    width: "calc(100% - 24px)", 
                    margin: "8px 12px", 
                    display: "flex", 
                    alignItems: "center", 
                    gap: 14, 
                    padding: "14px 16px", 
                    minHeight: 48,
                    background: "linear-gradient(135deg, " + theme.acc + "22, " + theme.acc + "11)", 
                    border: "1px solid " + theme.acc + "33", 
                    color: theme.acc, 
                    fontSize: 16, 
                    fontWeight: 700, 
                    cursor: "pointer", 
                    textAlign: "left", 
                    borderRadius: 16,
                    touchAction: "manipulation",
                    WebkitTapHighlightColor: "transparent",
                  }} 
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => { e.stopPropagation(); e.preventDefault(); openStore(); setDrawerOpen(false); }}
                  onClick={(e) => { e.stopPropagation(); openStore(); setDrawerOpen(false); }}
                >
                  <Icon name="cart" size={22} style={{ flexShrink: 0, color: theme.acc }} />Магазин VOID
                </button>
              </div>
            </div>
          </>
        )}

        {/* Оверлей «Нет доступа» — для обычных пользователей по кнопке Меню разработчика */}
        {devPanelNoAccessOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }} onClick={() => setDevPanelNoAccessOpen(false)}>
            <div style={{ width: "100%", maxWidth: 320, background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 20, padding: 24, textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
              <p style={{ fontSize: 18, fontWeight: 600, color: theme.text, marginBottom: 12 }}>Нет доступа</p>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 20 }}>У вас нет доступа к этой функции. Меню разработчика доступно только разработчикам приложения.</p>
              <button type="button" className="btn-tap" onClick={() => setDevPanelNoAccessOpen(false)} style={{ width: "100%", padding: 14, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontWeight: 600, fontSize: 16, cursor: "pointer" }}>Понятно</button>
            </div>
          </div>
        )}

        {/* Панель разработчика — наш дизайн (theme) */}
        {devPanelOpen && user && isDeveloper(user.uid, (user).email) && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto", boxShadow: "0 0 0 1px " + (theme.glassCardBorder || "rgba(0,0,0,.06)") }} data-backdrop data-animate="modal" onClick={(e) => { if (e.target === e.currentTarget) setDevPanelOpen(false); }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }} onClick={(e) => e.stopPropagation()}>
            <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, boxShadow: "0 1px 0 " + (theme.glassCardBorder || "transparent") }}>
              <button type="button" className="btn-tap" onClick={() => setDevPanelOpen(false)} style={{ width: 36, height: 36, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "1px solid " + theme.glassCardBorder, color: theme.text, cursor: "pointer", flexShrink: 0 }} aria-label="Закрыть">
                <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: theme.acc, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="settings" size={20} style={{ color: "#fff" }} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h1 style={{ fontSize: 15, fontWeight: 600, color: theme.text, margin: 0, letterSpacing: "-0.01em" }}>Меню разработчика</h1>
                <p style={{ fontSize: 11, color: theme.sub, margin: "1px 0 0", fontWeight: 500 }}>Панель управления и статистика</p>
              </div>
            </header>
            <nav style={{ display: "flex", flexDirection: "column", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, padding: "6px 12px" }}>
              {(["stats", "users", "messages", "reports", "sensitive"]).map((section) => (
                <button key={section} type="button" className="btn-tap" onClick={() => { setDevPanelSection(section); if (section === "stats" && devAutoRefresh) devRefreshData(); }} style={{ padding: "12px 14px", textAlign: "left", border: "none", borderRadius: 12, background: devPanelSection === section ? (theme.acc + "18") : "transparent", color: devPanelSection === section ? theme.acc : theme.text, fontSize: 15, fontWeight: devPanelSection === section ? 600 : 500, cursor: "pointer", borderLeft: "3px solid " + (devPanelSection === section ? theme.acc : "transparent"), display: "flex", alignItems: "center", gap: 10 }}>
                  <Icon name={section === "stats" ? "chart" : section === "users" ? "users" : section === "messages" ? "chat" : section === "reports" ? "bell" : "lock"} size={20} style={{ flexShrink: 0 }} />
                  {section === "stats" && "Наши данные"}
                  {section === "users" && "Пользователи"}
                  {section === "messages" && "Все сообщения"}
                  {section === "reports" && "Жалобы"}
                  {section === "sensitive" && "Данные пользователей"}
                </button>
              ))}
            </nav>
            <main style={{ flex: 1, overflowY: "auto", padding: 16, paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}>
              {devPanelSection === "stats" && (
              <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <span style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px" }}>Обзор</span>
                <button type="button" className="btn-tap" disabled={devLoading} onClick={() => devRefreshData()} style={{ padding: "4px 10px", fontSize: 12, borderRadius: 8, border: "none", background: theme.acc, color: "#fff", cursor: devLoading ? "wait" : "pointer" }}>{devLoading ? "…" : "Обновить"}</button>
              </div>
              {/* Ряд 1: карточки с цифрами */}
              {(() => {
                const today = new Date();
                const registeredToday = users.filter((u) => {
                  try {
                    const t = (u).createdAt?.toDate?.();
                    if (!t) return false;
                    return t.getDate() === today.getDate() && t.getMonth() === today.getMonth() && t.getFullYear() === today.getFullYear();
                  } catch { return false; }
                }).length;
                return (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10, marginBottom: 16 }}>
                {[
                  { title: "Пользователи", sub: "Всего зарегистрировано", value: users.length, icon: "users" },
                  { title: "Сообщения", sub: "Всего в приложении", value: devAllMessages.length, icon: "chat" },
                  { title: "Группы и каналы", sub: "Всего создано", value: devAllGroups.length + devAllChannels.length, icon: "megaphone" },
                  { title: "Зарегистрировано сегодня", sub: "Новых пользователей за сегодня", value: registeredToday, icon: "calendar" },
                ].map((card, i) => (
                  <div key={i} style={{ padding: 14, background: theme.glassCard, backdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
                    <div style={{ marginBottom: 6, color: theme.acc }}><Icon name={card.icon} size={22} /></div>
                    <div style={{ fontSize: 12, color: theme.text, fontWeight: 600, marginBottom: 2 }}>{card.title}</div>
                    <div style={{ fontSize: 11, color: theme.sub, marginBottom: 8 }}>{card.sub}</div>
                    <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: 20, background: theme.acc, color: "#fff", fontSize: 13, fontWeight: 700 }}>{card.value.toLocaleString()}</span>
                  </div>
                ))}
              </div>
                );
              })()}
              {/* Ряд 2: два доната + барчарт */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                {(() => {
                  const onlineCount = users.filter((u) => u.lastSeen && typeof (u.lastSeen).toDate === "function" && (Date.now() - (u.lastSeen).toDate().getTime() < 300000)).length;
                  const onlinePct = users.length ? Math.round((onlineCount / users.length) * 100) : 0;
                  const personalCount = devAllMessages.filter((m) => !(m.chatId || "").startsWith("group_") && !(m.chatId || "").startsWith("channel_")).length;
                  const personalPct = devAllMessages.length ? Math.round((personalCount / devAllMessages.length) * 100) : 0;
                  const mkDonut = (pct, label, sub, count, total) => {
                    const r = 40; const cx = 50; const cy = 50; const C = 2 * Math.PI * r;
                    const fill = Math.min(100, Math.max(0, pct)) / 100 * C;
                    return (
                      <div style={{ padding: 16, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.04)" }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: theme.text, marginBottom: 8 }}>{label}</div>
                        <div style={{ position: "relative", width: 100, height: 100, margin: "0 auto 10px" }}>
                          <svg width={100} height={100} viewBox="0 0 100 100">
                            <circle cx={cx} cy={cy} r={r} fill="none" stroke={theme.input || "rgba(0,0,0,.08)"} strokeWidth={12} />
                            <circle cx={cx} cy={cy} r={r} fill="none" stroke={theme.acc} strokeWidth={12} strokeDasharray={`${fill} ${C}`} strokeLinecap="round" transform="rotate(-90 50 50)" />
                          </svg>
                          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", textAlign: "center" }}>
                            <div style={{ fontSize: 20, fontWeight: 800, color: theme.text }}>{pct}%</div>
                            <div style={{ fontSize: 10, color: theme.sub }}>{count} / {total}</div>
                          </div>
                        </div>
                        <div style={{ fontSize: 11, color: theme.sub, textAlign: "center" }}>{sub}</div>
                      </div>
                    );
                  };
                  return (
                    <>
                      {mkDonut(onlinePct, "Онлайн сейчас", "В сети за последние 5 мин", onlineCount, users.length)}
                      {mkDonut(personalPct, "Личные чаты", "Сообщений в личных диалогах", personalCount, devAllMessages.length)}
                    </>
                  );
                })()}
              </div>
              {/* Барчарт: типы сообщений — с подписями и легендой */}
              <div style={{ padding: 16, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, marginBottom: 16, boxShadow: "0 2px 12px rgba(0,0,0,0.04)" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text, marginBottom: 4 }}>Сообщения по типам</div>
                <div style={{ fontSize: 11, color: theme.sub, marginBottom: 12 }}>Текст · Фото · Файл · Видео · Прочее</div>
                {(() => {
                  const types = { text: 0, image: 0, file: 0, video: 0, other: 0 };
                  devAllMessages.forEach((m) => { if (m.text) types.text++; else if (m.image) types.image++; else if (m.fileUrl) types.file++; else if (m.videoUrl) types.video++; else types.other++; });
                  const max = Math.max(1, ...Object.values(types));
                  const bars = [{ k: "Текст", v: types.text }, { k: "Фото", v: types.image }, { k: "Файл", v: types.file }, { k: "Видео", v: types.video }, { k: "Прочее", v: types.other }];
                  return (
                    <>
                      <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 100 }}>
                        {bars.map((b, i) => (
                          <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: theme.text, marginBottom: 4, minHeight: 18 }}>{b.v}</div>
                            <div style={{ width: "100%", height: 70, background: theme.input || "rgba(0,0,0,.06)", borderRadius: 8, overflow: "hidden", display: "flex", alignItems: "flex-end" }}>
                              <div style={{ width: "100%", height: (b.v / max) * 100 + "%", minHeight: b.v ? 6 : 0, background: theme.acc, borderRadius: 6, transition: "height 0.3s ease" }} />
                            </div>
                            <div style={{ fontSize: 11, color: theme.sub, marginTop: 6, fontWeight: 600 }}>{b.k}</div>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12, paddingTop: 10, borderTop: "1px solid " + theme.sep }}>
                        {bars.map((b, i) => (
                          <span key={i} style={{ fontSize: 10, color: theme.sub }}><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: theme.acc, marginRight: 4, verticalAlign: "middle" }} /> {b.k}: {b.v}</span>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
              {/* Прогресс-бары — наглядные с подписями */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                {(() => {
                  const onlineCount = users.filter((u) => u.lastSeen && typeof (u.lastSeen).toDate === "function" && (Date.now() - (u.lastSeen).toDate().getTime() < 300000)).length;
                  const onlinePct = users.length ? Math.round((onlineCount / users.length) * 100) : 0;
                  const bannedCount = users.filter((u) => (u).banned).length;
                  const bannedPct = users.length ? Math.round((bannedCount / users.length) * 100) : 0;
                  return (
                    <>
                      <div style={{ padding: 16, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.04)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: theme.text, display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "#34c759" }} /> Онлайн</span>
                          <span style={{ fontSize: 14, fontWeight: 800, color: theme.acc }}>{onlinePct}%</span>
                        </div>
                        <div style={{ height: 14, background: theme.input || "rgba(0,0,0,.08)", borderRadius: 7, overflow: "hidden" }}>
                          <div style={{ width: onlinePct + "%", height: "100%", background: theme.acc, borderRadius: 7, transition: "width 0.4s ease" }} />
                        </div>
                        <div style={{ fontSize: 11, color: theme.sub, marginTop: 4 }}>{onlineCount} из {users.length} пользователей</div>
                      </div>
                      <div style={{ padding: 16, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.04)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: theme.text, display: "flex", alignItems: "center", gap: 6 }}><Icon name="ban" size={16} style={{ color: "#ff3b30" }} /> Заблокировано</span>
                          <span style={{ fontSize: 14, fontWeight: 800, color: "#ff3b30" }}>{bannedPct}%</span>
                        </div>
                        <div style={{ height: 14, background: theme.input || "rgba(0,0,0,.08)", borderRadius: 7, overflow: "hidden" }}>
                          <div style={{ width: Math.min(100, bannedPct * 5) + "%", height: "100%", background: "#ff3b30", borderRadius: 7, transition: "width 0.4s ease" }} />
                        </div>
                        <div style={{ fontSize: 11, color: theme.sub, marginTop: 4 }}>{bannedCount} из {users.length} пользователей</div>
                      </div>
                    </>
                  );
                })()}
              </div>
              {/* Линейные графики с подписями осей и легендой */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                {(() => {
                  const labels1 = ["Польз.", "Группы+Каналы", "Посты", "Истории", "Сообщ."];
                  const pts1 = [users.length, devAllGroups.length + devAllChannels.length, posts.length + postsOlder.length, stories.length, devAllMessages.length];
                  const max1 = Math.max(1, ...pts1);
                  const labels2 = ["Сообщ. всего", "Ваши чаты", "Посты", "Истории", "Польз."];
                  const pts2 = [devAllMessages.length, allMessages.length, posts.length + postsOlder.length, stories.length, users.length];
                  const max2 = Math.max(1, ...pts2);
                  const w = 120; const h = 70;
                  const toPath = (arr, maxVal) => arr.map((v, i) => [(i / (arr.length - 1 || 1)) * w, h - (v / maxVal) * (h - 10)]).map((p, i) => (i ? "L" + p[0].toFixed(1) + " " + p[1].toFixed(1) : "M" + p[0].toFixed(1) + " " + p[1].toFixed(1))).join(" ");
                  return (
                    <>
                      <div style={{ padding: 16, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.04)" }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: theme.text, marginBottom: 4 }}>Сводка по разделам</div>
                        <div style={{ fontSize: 11, color: theme.sub, marginBottom: 10 }}>Пользователи → Группы/Каналы → Посты → Истории → Сообщения</div>
                        <svg width="100%" height={84} viewBox={`0 0 ${w} ${h + 14}`} preserveAspectRatio="none">
                          <defs><linearGradient id="areaGradStats1" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor={theme.acc} stopOpacity="0.35"/><stop offset="100%" stopColor={theme.acc} stopOpacity="0"/></linearGradient></defs>
                          <path d={toPath(pts1, max1) + " L " + w + " " + h + " L 0 " + h + " Z"} fill="url(#areaGradStats1)" />
                          <path d={toPath(pts1, max1)} fill="none" stroke={theme.acc} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                          {labels1.map((l, i) => (
                            <span key={i} style={{ fontSize: 10, color: theme.sub }}>{l}: <strong style={{ color: theme.text }}>{pts1[i]}</strong></span>
                          ))}
                        </div>
                      </div>
                      <div style={{ padding: 16, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.04)" }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: theme.text, marginBottom: 4 }}>Сообщения и контент</div>
                        <div style={{ fontSize: 11, color: theme.sub, marginBottom: 10 }}>Сравнение объёмов данных</div>
                        <svg width="100%" height={84} viewBox={`0 0 ${w} ${h + 14}`} preserveAspectRatio="none">
                          <defs><linearGradient id="areaGradStats2" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stopColor={theme.acc} stopOpacity="0.3"/><stop offset="100%" stopColor={theme.acc} stopOpacity="0"/></linearGradient></defs>
                          <path d={toPath(pts2, max2) + " L " + w + " " + h + " L 0 " + h + " Z"} fill="url(#areaGradStats2)" />
                          <path d={toPath(pts2, max2)} fill="none" stroke={theme.acc} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                          {labels2.map((l, i) => (
                            <span key={i} style={{ fontSize: 10, color: theme.sub }}>{l}: <strong style={{ color: theme.text }}>{pts2[i]}</strong></span>
                          ))}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
              {/* Мини-сводка: четыре показателя в одну строку */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 16 }}>
                {[
                  { label: "Постов", value: posts.length + postsOlder.length, icon: "post" },
                  { label: "Историй", value: stories.length, icon: "camera" },
                  { label: "Групп", value: devAllGroups.length, icon: "users" },
                  { label: "Каналов", value: devAllChannels.length, icon: "megaphone" },
                ].map((item, i) => (
                  <div key={i} style={{ padding: 12, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 12, textAlign: "center", boxShadow: "0 2px 8px rgba(0,0,0,0.03)" }}>
                    <div style={{ marginBottom: 4, display: "flex", justifyContent: "center", color: theme.acc }}><Icon name={item.icon} size={20} /></div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: theme.text }}>{item.value}</div>
                    <div style={{ fontSize: 11, color: theme.sub }}>{item.label}</div>
                  </div>
                ))}
              </div>
              {/* Три переключателя как на макете */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Панель разработчика</div>
                {[
                  { key: "showBanned", label: "Показывать забаненных в списке", sub: "В разделе «Пользователи»", value: devShowBanned, set: (v) => { setDevShowBanned(v); lsSet("devShowBanned", v ? "1" : "0"); } },
                  { key: "autoRefresh", label: "Автообновление данных", sub: "При открытии раздела «Наши данные»", value: devAutoRefresh, set: (v) => { setDevAutoRefresh(v); lsSet("devAutoRefresh", v ? "1" : "0"); } },
                  { key: "showAdminBadge", label: "Подсветка админов (синяя галочка)", sub: "Во всех списках панели", value: devShowAdminBadge, set: (v) => { setDevShowAdminBadge(v); lsSet("devShowAdminBadge", v ? "1" : "0"); } },
                ].map((item) => (
                  <div key={item.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: theme.text }}>{item.label}</div>
                      <div style={{ fontSize: 11, color: theme.sub }}>{item.sub}</div>
                    </div>
                    <button type="button" className="btn-tap" onClick={() => item.set(!item.value)} style={{ width: 44, height: 24, borderRadius: 12, background: item.value ? theme.acc : (theme.input || "rgba(0,0,0,.1)"), position: "relative", flexShrink: 0, border: "none", cursor: "pointer", padding: 0 }} aria-label={item.value ? "Выкл" : "Вкл"}>
                      <div style={{ position: "absolute", top: 2, left: item.value ? 22 : 2, width: 20, height: 20, borderRadius: "50%", background: isGlass && !dark ? glassLightPill : "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.2)", transition: "left 0.2s ease" }} />
                    </button>
                  </div>
                ))}
              </div>
              {/* Опасная зона: только главный разработчик */}
              {isMainDeveloper(user) && (
              <div style={{ marginTop: 24, padding: 16, background: "rgba(255,59,48,.08)", border: "1px solid rgba(255,59,48,.3)", borderRadius: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#ff3b30", marginBottom: 8 }}>Опасная зона</div>
                <p style={{ fontSize: 12, color: theme.sub, marginBottom: 12 }}>Удалит всех пользователей (кроме 3 с синей галочкой), все сообщения, посты, группы, каналы, истории. Необратимо.</p>
                <button
                  type="button"
                  className="btn-tap"
                  disabled={devNuking}
                  onClick={async () => {
                    if (!confirm("Точно удалить ВСЁ? Останутся только аккаунты разработчиков (с синей галочкой). Отменить нельзя.")) return;
                    if (!confirm("Последнее предупреждение. Нажмите ОК только если уверены.")) return;
                    setDevNuking(true);
                    try {
                      const keepUids = Array.from(new Set(DEVELOPER_UIDS));
                      const { error } = await supabase.rpc("admin_nuke", { keep_uids: keepUids });
                      if (error) throw new Error(error.message);
                      devRefreshData();
                    } catch (e) {
                      alert(e?.message || "Ошибка при удалении");
                    } finally {
                      setDevNuking(false);
                    }
                  }}
                  style={{ width: "100%", padding: 14, borderRadius: 12, background: "#ff3b30", color: "#fff", border: "none", fontWeight: 700, fontSize: 15, cursor: devNuking ? "wait" : "pointer", opacity: devNuking ? 0.7 : 1 }}
                >
                  {devNuking ? "Удаление…" : "Удалить всё"}
                </button>
              </div>
              )}
              </>
              )}

              {devPanelSection === "users" && (
              <>
              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Пользователи — бан / разбан · назначение разработчиков</div>
              <div style={{ marginBottom: 20 }}>
                {(devShowBanned ? users : users.filter((u) => !(u).banned)).map((u) => (
                  <div key={u.uid} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", borderBottom: "1px solid " + theme.sep, background: theme.glassCard, backdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8, flexWrap: "wrap" }}>
                    <button type="button" className="btn-tap" onClick={() => { setViewUser(u); setViewUserFromDevPanel(true); setDevPanelOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}>
                      <SafeAvatar src={u.photoURL} name={u.displayName} size={40} fontSize={16} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, color: theme.text }}>{u.displayName || "—"}{devShowAdminBadge && isDeveloper(u.uid, (u).email) && <DevBadge uid={u.uid} isMain={isMainDeveloper(u)} />} {(u).banned && <span style={{ color: "#ff3b30", fontSize: 12 }}>(заблокирован)</span>}</div>
                        <div style={{ fontSize: 12, color: theme.sub }}>@{u.username || "—"} · UID: {u.uid.slice(0, 12)}… · {u.lastSeen && typeof (u.lastSeen).toDate === "function" && (Date.now() - (u.lastSeen).toDate().getTime() < 300000) ? "онлайн" : "офлайн"}</div>
                        {u.bio && <div style={{ fontSize: 11, color: theme.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.bio.slice(0, 50)}{u.bio.length > 50 ? "…" : ""}</div>}
                      </div>
                    </button>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", flexShrink: 0, alignItems: "center" }}>
                    {isMainDeveloper(user) && u.uid !== user?.uid && !isMainDeveloper(u) && (developerUidsFromDb.includes(u.uid) ? (
                        <button type="button" className="btn-tap" onClick={async (e) => { e.stopPropagation(); if (!confirm("Убрать " + (u.displayName || u.uid) + " из разработчиков?")) return; try { await deleteDoc(doc(db, "app_developers", u.uid)); const next = developerUidsFromDb.filter((x) => x !== u.uid); setDeveloperUidsFromDb(next); setAdditionalDeveloperUids(next); } catch (err) { const msg = (err)?.message || ""; alert(/schema cache|app_developers|relation.*does not exist/i.test(msg) ? "Таблица разработчиков не создана. Откройте файл supabase/migrations/003_app_developers.sql, скопируйте весь его текст (не путь к файлу) и вставьте в Supabase Dashboard → SQL Editor, затем нажмите Run." : (msg || "Не удалось убрать")); } }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(128,128,128,.2)", color: theme.text, whiteSpace: "nowrap" }}>Убрать из разработчиков</button>
                      ) : (
                        <button type="button" className="btn-tap" onClick={async (e) => { e.stopPropagation(); if (!confirm("Выдать " + (u.displayName || u.uid) + " права разработчика? Пользователь получит уведомление.")) return; try { await addDoc(collection(db, "app_developers"), { uid: u.uid }); const next = [...developerUidsFromDb, u.uid]; setDeveloperUidsFromDb(next); setAdditionalDeveloperUids(next); addDoc(collection(db, "notifications"), { userId: u.uid, type: "developer_granted", title: "Вы теперь разработчик", body: "Вам выданы права разработчика. Доступны меню разработчика, значок и другие возможности.", read: false, createdAt: serverTimestamp() }).catch(() => {}); } catch (err) { const msg = (err)?.message || ""; alert(/schema cache|app_developers|relation.*does not exist/i.test(msg) ? "Таблица разработчиков не создана. Откройте файл supabase/migrations/003_app_developers.sql, скопируйте весь его текст (не путь к файлу) и вставьте в Supabase Dashboard → SQL Editor, затем нажмите Run." : (msg || "Не удалось добавить")); } }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(0,136,204,.2)", color: theme.acc, whiteSpace: "nowrap" }}>Сделать разработчиком</button>
                      ))}
                    {u.uid !== user.uid && (!isDeveloper(u.uid, (u).email) || isMainDeveloper(user)) && (
                      <button type="button" className="btn-tap" onClick={async (e) => { e.stopPropagation(); if (isDeveloper(u.uid, (u).email) && !isMainDeveloper(user)) return; if (!confirm((u).banned ? "Разбанить " + (u.displayName || u.uid) + "?" : "Забанить " + (u.displayName || u.uid) + "? Пользователь не сможет пользоваться приложением.")) return; const { error } = await supabase.rpc("admin_set_user_banned", { target_id: u.uid, banned: !(u).banned }); if (error) alert(error.message); else setUsers((prev) => prev.map((uu) => (uu.uid === u.uid ? { ...uu, banned: !(u).banned } : uu))); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: (u).banned ? "rgba(52,199,89,.2)" : "rgba(255,59,48,.2)", color: (u).banned ? "#34c759" : "#ff3b30", whiteSpace: "nowrap" }}>{(u).banned ? "Разбанить" : "Бан"}</button>
                    )}
                    </div>
                  </div>
                ))}
              </div>
              </>
              )}

              {devPanelSection === "messages" && (
              <>
              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Все сообщения — нажмите, чтобы открыть чат (только просмотр)</div>
              <div style={{ marginBottom: 20 }}>
                {devAllMessages.slice(0, 300).map((m) => {
                  const sender = users.find((u) => u.uid === m.senderId);
                  const senderName = sender?.displayName || m.senderId?.slice(0, 8) || "—";
                  const cid = m.chatId || "";
                  let recipientName = "—";
                  if (cid.startsWith("group_")) {
                    const g = devAllGroups.find((gr) => gr.id === cid.slice(6));
                    recipientName = "Группа: " + (g?.name || cid);
                  } else if (cid.startsWith("channel_")) {
                    const ch = devAllChannels.find((c) => c.id === cid.slice(8));
                    recipientName = "Канал: " + (ch?.name || cid);
                  } else {
                    const otherUid = m.participants?.find((id) => id !== user?.uid) || cid.split("_").find((id) => id && id !== user?.uid);
                    const other = otherUid ? users.find((u) => u.uid === otherUid) : null;
                    recipientName = other?.displayName || otherUid?.slice(0, 8) || cid || "—";
                  }
                  const preview = m.text ? m.text.slice(0, 50) : m.image ? "📷 Фото" : m.fileUrl ? "📎 " + (m.fileName || "Файл") : m.videoUrl ? "🎬 Видео" : "—";
                  let dateStr = "";
                  try { dateStr = m.createdAt && typeof (m.createdAt).toDate === "function" ? (m.createdAt).toDate().toLocaleString("ru") : ""; } catch {}
                  const openChat = () => {
                    if (cid.startsWith("group_")) {
                      const g = devAllGroups.find((gr) => gr.id === cid.slice(6));
                      if (g) { setCurrentGroup(g); setCurrentChatUser(null); setCurrentChannel(null); setDevReadOnlyChat(true); setDevPanelOpen(false); }
                    } else if (cid.startsWith("channel_")) {
                      const ch = devAllChannels.find((c) => c.id === cid.slice(8));
                      if (ch) { setCurrentChannel(ch); setCurrentChatUser(null); setCurrentGroup(null); setDevReadOnlyChat(true); setDevPanelOpen(false); }
                    } else {
                      const otherUid = m.participants?.find((id) => id !== user?.uid) || cid.split("_").find((id) => id && id !== user?.uid);
                      if (otherUid) {
                        const other = users.find((u) => u.uid === otherUid);
                        setCurrentChatUser(other || { uid: otherUid, displayName: "Пользователь", username: "", photoURL: "" });
                        setCurrentGroup(null); setCurrentChannel(null); setDevReadOnlyChat(true); setDevPanelOpen(false);
                      }
                    }
                  };
                  return (
                    <div key={m.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, flexWrap: "wrap", padding: "10px 16px", background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8 }}>
                      <button type="button" className="btn-tap" onClick={openChat} style={{ flex: 1, minWidth: 0, textAlign: "left", padding: 0, border: "none", background: "none", cursor: "pointer", color: "inherit" }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: theme.text }}>{senderName}{devShowAdminBadge && m.senderId && isDeveloper(m.senderId) && <DevBadge uid={m.senderId} />} → {recipientName}</div>
                        <div style={{ fontSize: 12, color: theme.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{preview}{typeof m.text === "string" && m.text.length > 50 ? "…" : ""}</div>
                        <div style={{ fontSize: 11, color: theme.sub }}>{dateStr}</div>
                      </button>
                      <button type="button" className="btn-tap" onClick={async (e) => { e.stopPropagation(); if (!confirm("Удалить это сообщение?")) return; const { error } = await supabase.rpc("admin_delete_message", { msg_id: m.id }); if (error) alert(error.message); else setDevAllMessages((prev) => prev.filter((x) => x.id !== m.id)); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(255,59,48,.2)", color: "#ff3b30", flexShrink: 0 }}>Удалить</button>
                    </div>
                  );
                })}
                {devAllMessages.length > 300 && <p style={{ fontSize: 13, color: theme.sub }}>Показаны последние 300 из {devAllMessages.length}</p>}
                {devAllMessages.length === 0 && !devLoading && <p style={{ fontSize: 13, color: theme.sub }}>Нет сообщений или нажмите «Обновить» в разделе «Наши данные»</p>}
              </div>
              </>
              )}

              {devPanelSection === "reports" && (
              <>
              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Жалобы пользователей (последние 150)</div>
              <div style={{ marginBottom: 20 }}>
                {devReports.length === 0 && <p style={{ fontSize: 13, color: theme.sub }}>Жалоб пока нет</p>}
                {devReports.map((r) => {
                  const reporter = users.find((u) => u.uid === r.reporterId);
                  const targetUser = r.type === "user" ? users.find((u) => u.uid === r.targetId) : null;
                  const targetPost = r.type === "post" ? [...posts, ...postsOlder].find((p) => p.id === r.targetId) : null;
                  let dateStr = "";
                  try { dateStr = r.createdAt && typeof (r.createdAt).toDate === "function" ? (r.createdAt).toDate().toLocaleString("ru") : ""; } catch {}
                  return (
                    <div key={r.id} style={{ padding: 14, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 12, marginBottom: 10, fontSize: 13 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                        <span style={{ fontWeight: 600, color: theme.text }}>{r.type === "post" ? "Пост" : "Пользователь"}</span>
                        <span style={{ color: theme.sub, fontSize: 12 }}>{dateStr}</span>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
                        <span style={{ color: theme.sub }}>Кто пожаловался:</span>
                        <button type="button" className="btn-tap" onClick={() => { if (reporter) { setViewUser(reporter); setDevPanelOpen(false); } }} style={{ background: "none", border: "none", padding: 0, color: theme.acc, cursor: "pointer", fontWeight: 600, textDecoration: "underline" }}>{reporter?.displayName || r.reporterId}</button>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
                        <span style={{ color: theme.sub }}>На кого/что:</span>
                        {r.type === "user" && targetUser && <button type="button" className="btn-tap" onClick={() => { setViewUser(targetUser); setDevPanelOpen(false); }} style={{ background: "none", border: "none", padding: 0, color: theme.acc, cursor: "pointer", fontWeight: 600, textDecoration: "underline" }}>{targetUser.displayName || r.targetId}</button>}
                        {r.type === "user" && !targetUser && <span style={{ color: theme.text }}>{r.targetId}</span>}
                        {r.type === "post" && <span style={{ color: theme.text }}>пост {targetPost ? (targetPost.userName + ": " + (targetPost.text?.slice(0, 40) || "(медиа)")) : r.targetId}</span>}
                      </div>
                      <div style={{ marginBottom: 4 }}><span style={{ color: theme.sub }}>Причина:</span> <span style={{ color: theme.text, fontWeight: 500 }}>{r.reason || "—"}</span></div>
                      {r.comment && <div style={{ marginTop: 6, padding: 8, background: theme.input, borderRadius: 8, color: theme.text }}>{r.comment}</div>}
                    </div>
                  );
                })}
              </div>
              </>
              )}

              {devPanelSection === "sensitive" && user && isDeveloper(user.uid, (user).email) && (
              <>
              <p style={{ fontSize: 12, color: theme.sub, marginBottom: 14 }}>Полные данные пользователей. Доступно только администраторам (синяя галочка).</p>
              <div style={{ marginBottom: 20 }}>
                {users.map((u) => {
                  const doc = u;
                  const emailDisplay = (doc.email && doc.email.trim()) ? doc.email : (u.uid === user.uid ? ((user).email || "—") : "— (войдите под этим пользователем, чтобы почта сохранилась)");
                  const fields = [
                    { label: "Почта (email)", value: emailDisplay },
                    { label: "Пароль", value: "— Просмотр пароля невозможен. Сбросить пароль: Supabase Dashboard → Authentication → Users → выберите пользователя → «Send password reset email» или через форму «Забыли пароль» в приложении." },
                    { label: "Имя", value: doc.displayName || "—" },
                    { label: "Никнейм (username)", value: doc.username ? "@" + doc.username : "—" },
                    { label: "UID", value: u.uid },
                    { label: "Ссылка на фото", value: doc.photoURL || "—" },
                    { label: "Био", value: doc.bio || "—" },
                    { label: "День рождения", value: doc.birthday || "—" },
                    { label: "Последняя активность", value: u.lastSeen && typeof (u.lastSeen).toDate === "function" ? (u.lastSeen).toDate().toLocaleString("ru") : "—" },
                    { label: "Заблокирован (бан)", value: doc.banned ? "да" : "нет" },
                    { label: "Чёрный список (blocked)", value: doc.blocked?.length ? doc.blocked.join(", ") : "—" },
                    { label: "Закреплённые чаты", value: doc.pinnedChats?.length ? doc.pinnedChats.join(", ") : "—" },
                    { label: "Настройки контактов", value: doc.contactOverrides && Object.keys(doc.contactOverrides).length ? Object.entries(doc.contactOverrides).map(([id, o]) => id + ": " + (o.name || "") + (o.note ? " (" + o.note + ")" : "")).join("; ") : "—" },
                  ];
                  return (
                    <div key={u.uid} style={{ padding: 16, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, marginBottom: 12, fontSize: 13 }}>
                      <button type="button" className="btn-tap" onClick={() => { setViewUser(doc); setViewUserFromDevPanel(true); setDevPanelOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid " + theme.sep, background: "none", border: "none", borderBottomLeftRadius: 0, borderBottomRightRadius: 0, cursor: "pointer", textAlign: "left" }}>
                        <img src={u.photoURL || ""} alt="" style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", background: theme.input }} />
                        <div>
                          <div style={{ fontWeight: 700, color: theme.text, fontSize: 15 }}>{doc.displayName || "Без имени"}{devShowAdminBadge && isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</div>
                          <div style={{ fontSize: 12, color: theme.sub }}>@{doc.username || "—"} · {u.uid}</div>
                        </div>
                      </button>
                      <div style={{ display: "grid", gap: 6 }}>
                        {fields.map((f, i) => (
                          <div key={i} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "flex-start" }}>
                            <span style={{ color: theme.sub, fontWeight: 600, minWidth: 140, fontSize: 12 }}>{f.label}:</span>
                            <span style={{ color: theme.text, wordBreak: "break-all", flex: 1 }}>{f.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              </>
              )}

              {devPanelSection === "stats" && (
              <>
              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Группы — удаление</div>
              <div style={{ marginBottom: 20 }}>
                {devLoading && devAllGroups.length === 0 ? <p style={{ fontSize: 13, color: theme.sub }}>Загрузка…</p> : devAllGroups.slice(0, 30).map((g) => (
                  <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: theme.text }}>{g.name || "—"}</div>
                      <div style={{ fontSize: 12, color: theme.sub }}>Участников: {g.memberIds?.length ?? 0} · создатель: {users.find((u) => u.uid === g.createdBy)?.displayName || g.createdBy?.slice(0, 8) || "—"}</div>
                    </div>
                    <button type="button" className="btn-tap" onClick={async () => { if (!confirm("Удалить группу «" + (g.name || g.id) + "»? Все сообщения останутся в БД.")) return; await deleteDoc(doc(db, "groups", g.id)).catch((e) => alert(e?.message)); setDevAllGroups((prev) => prev.filter((x) => x.id !== g.id)); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(255,59,48,.2)", color: "#ff3b30" }}>Удалить</button>
                  </div>
                ))}
                {!devLoading && devAllGroups.length > 30 && <p style={{ fontSize: 13, color: theme.sub }}>Показаны первые 30 из {devAllGroups.length}</p>}
              </div>

              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Каналы — удаление</div>
              <div style={{ marginBottom: 20 }}>
                {devAllChannels.slice(0, 30).map((c) => (
                  <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: theme.text }}>{c.name || "—"}</div>
                      <div style={{ fontSize: 12, color: theme.sub }}>Подписчиков: {c.subscriberIds?.length ?? 0} · админов: {c.adminIds?.length ?? 0} · создатель: {users.find((u) => u.uid === c.createdBy)?.displayName || c.createdBy?.slice(0, 8) || "—"}</div>
                      {c.description && <div style={{ fontSize: 11, color: theme.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.description.slice(0, 40)}…</div>}
                    </div>
                    <button type="button" className="btn-tap" onClick={async () => { if (!confirm("Удалить канал «" + (c.name || c.id) + "»?")) return; await deleteDoc(doc(db, "channels", c.id)).catch((e) => alert(e?.message)); setDevAllChannels((prev) => prev.filter((x) => x.id !== c.id)); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(255,59,48,.2)", color: "#ff3b30" }}>Удалить</button>
                  </div>
                ))}
                {devAllChannels.length > 30 && <p style={{ fontSize: 13, color: theme.sub }}>Показаны первые 30 из {devAllChannels.length}</p>}
              </div>

              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Истории (24 ч) — удаление</div>
              <div style={{ marginBottom: 20 }}>
                {stories.slice(0, 20).map((s) => (
                  <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: theme.text }}>{s.userName || s.userId || "—"}</div>
                      <div style={{ fontSize: 12, color: theme.sub }}>ID: {s.userId}</div>
                    </div>
                    <button type="button" className="btn-tap" onClick={async () => { if (!confirm("Удалить историю?")) return; await deleteDoc(doc(db, "stories", s.id)).catch((e) => alert(e?.message)); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(255,59,48,.2)", color: "#ff3b30" }}>Удалить</button>
                  </div>
                ))}
                {stories.length > 20 && <p style={{ fontSize: 13, color: theme.sub }}>Показаны первые 20 из {stories.length}</p>}
              </div>

              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Посты — удаление</div>
              <div style={{ marginBottom: 20 }}>
                {posts.slice(0, 50).map((p) => (
                  <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", borderBottom: "1px solid " + theme.sep, background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: theme.text }}>{p.userName || p.userId || "—"}</div>
                      <div style={{ fontSize: 12, color: theme.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.text || "(медиа)"}</div>
                    </div>
                    <button type="button" className="btn-tap" onClick={async () => { if (!confirm("Удалить этот пост?")) return; await deleteDoc(doc(db, "posts", p.id)).catch((e) => alert(e?.message)); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(255,59,48,.2)", color: "#ff3b30" }}>Удалить</button>
                  </div>
                ))}
                {posts.length + postsOlder.length > 50 && <p style={{ fontSize: 13, color: theme.sub }}>Показаны первые 50 + загруженные: всего {posts.length + postsOlder.length}</p>}
              </div>

              <div style={{ fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Сообщения (в ваших чатах) — удаление</div>
              <div style={{ marginBottom: 20 }}>
                {[...allMessages].sort((a, b) => { const ta = (a.createdAt)?.toDate?.()?.getTime() ?? a.clientCreatedAt ?? 0; const tb = (b.createdAt)?.toDate?.()?.getTime() ?? b.clientCreatedAt ?? 0; return tb - ta; }).slice(0, 25).map((m) => (
                  <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 10, marginBottom: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, color: theme.text }}>Чат: {(m.chatId || "").slice(0, 20)}…</div>
                      <div style={{ fontSize: 12, color: theme.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.text || (m.image ? "📷" : m.videoUrl ? "🎬" : m.fileUrl ? "📎" : "—")}</div>
                    </div>
                    <button type="button" className="btn-tap" onClick={async () => { if (!confirm("Удалить это сообщение?")) return; await deleteDoc(doc(db, "messages", m.id)).catch((e) => alert(e?.message)); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer", background: "rgba(255,59,48,.2)", color: "#ff3b30" }}>Удалить</button>
                  </div>
                ))}
                {allMessages.length > 25 && <p style={{ fontSize: 13, color: theme.sub }}>Показаны последние 25 из {allMessages.length}</p>}
              </div>
              </>
              )}
            </main>
            </div>
          </div>
        )}

        <main
          ref={(el) => { mainScrollRef.current = el; }}
          style={{ flex: 1, overflowY: "auto", overflowX: "hidden", paddingBottom: (currentChatUser || currentGroup || currentChannel) ? 0 : 80, paddingTop: (currentChatUser || currentGroup || currentChannel) ? 0 : undefined, display: (currentChatUser || currentGroup || currentChannel) ? "flex" : "block", flexDirection: (currentChatUser || currentGroup || currentChannel) ? "column" : undefined }}
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              swipeStartX.current = e.touches[0].clientX;
              swipeStartY.current = e.touches[0].clientY;
              pullStartY.current = e.touches[0].clientY;
            }
          }}
          onTouchMove={(e) => {
            if (!currentChatUser && !currentGroup && !currentChannel && e.touches.length === 1 && mainScrollRef.current) {
              const scrollTop = mainScrollRef.current.scrollTop;
              if (scrollTop <= 0) {
                const dy = e.touches[0].clientY - pullStartY.current;
                if (dy > 0) setPullRefreshY(Math.min(dy, 80));
              }
            }
          }}
          onTouchEnd={(e) => {
            if (!currentChatUser && !currentGroup && !currentChannel && pullRefreshY > 40 && !pullRefreshLoading) {
              setPullRefreshLoading(true);
              setPullRefreshY(0);
              setTimeout(() => setPullRefreshLoading(false), 700);
            }
            setPullRefreshY(0);
            if (e.changedTouches.length !== 1 || currentChatUser || currentGroup || currentChannel) return;
            const ex = e.changedTouches[0].clientX;
            const ey = e.changedTouches[0].clientY;
            const dx = ex - swipeStartX.current;
            const dy = ey - swipeStartY.current;
            const SWIPE = 56;
            if (Math.abs(dx) < SWIPE || Math.abs(dy) > Math.abs(dx) * 0.6) return;
            if (dx > SWIPE) {
              if (tab === "chats" && activeChatFolder !== "all") {
                const folderOrder = ["all", "personal", "groups", "channels"];
                const idx = folderOrder.indexOf(activeChatFolder);
                setActiveChatFolder(folderOrder[(idx - 1 + 4) % 4]);
              } else {
                overlayOpenedAt.current = Date.now();
                setDrawerOpen(true);
              }
              return;
            }
            if (tab === "chats") {
              const folderOrder = ["all", "personal", "groups", "channels"];
              const idx = folderOrder.indexOf(activeChatFolder);
              setActiveChatFolder(folderOrder[(idx + 1) % 4]);
            }
          }}
        >
          {/* Pull-to-refresh indicator */}
          {!currentChatUser && !currentGroup && !currentChannel && (pullRefreshY > 0 || pullRefreshLoading) && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "12px 20px", color: theme.sub, fontSize: 14, gap: 8 }}>
              {pullRefreshLoading ? <span style={{ animation: "spin 0.8s linear infinite", display: "inline-block" }}>⟳</span> : null}
              <span>{pullRefreshLoading ? "Обновление..." : "Потяните для обновления"}</span>
            </div>
          )}
          {/* Chat screen */}
          {(currentChatUser || currentGroup || currentChannel) && (
            <div key="chat-screen" data-animate="slideRight" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
              <div style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "6px 10px 10px", paddingBottom: 12, background: chatWallpaper !== "default" ? chatWallpaper : "transparent" }}>
                {(() => {
                  const pinnedList = messages.filter((m) => m.pinned);
                  return pinnedList.length > 0 ? (
                    <div style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
                      <button type="button" className="btn-tap" onClick={() => document.getElementById("msg-" + pinnedList[0].id)?.scrollIntoView({ behavior: "smooth" })} style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: isGlass ? theme.glassCard : (dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.06)"), backdropFilter: isGlass ? theme.glassCardBlur : "blur(24px)", WebkitBackdropFilter: isGlass ? theme.glassCardBlur : "blur(24px)", borderRadius: 18, cursor: "pointer", textAlign: "left", border: "1px solid " + (isGlass ? theme.glassCardBorder : (dark ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.04)")) }}>
                        <Icon name="pin" size={18} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, color: theme.sub }}>Закреплённое сообщение</div>
                          <div style={{ fontSize: 15, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pinnedList[0].text || (pinnedList[0].image ? "📷 Фото" : pinnedList[0].fileUrl ? "📎 Файл" : pinnedList[0].videoUrl ? "🎬 Видео" : "Сообщение")}</div>
                        </div>
                      </button>
                      {pinnedList.length > 1 ? (
                        <button type="button" className="btn-tap" onClick={() => setPinnedListOpen(true)} style={{ padding: "8px 12px", background: theme.acc, color: "#fff", border: "none", borderRadius: 14, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Все ({pinnedList.length})</button>
                      ) : (
                        <button type="button" className="btn-tap" onClick={() => setPinnedListOpen(true)} style={{ padding: "8px 12px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 14, fontSize: 13, color: theme.sub, cursor: "pointer" }}>Список</button>
                      )}
                    </div>
                  ) : null;
                })()}
                {personalize.typingIndicator !== false && typers.length > 0 && (
                  <div style={{ fontSize: 14, color: theme.sub, marginBottom: 8, marginLeft: 14 }}>печатает...</div>
                )}
                {(currentChatUser || currentGroup || currentChannel) && <div style={{ display: "flex", gap: 8, marginBottom: 8 }}><input value={chatSearchQuery} onChange={(e) => setChatSearchQuery(e.target.value)} placeholder="Поиск в чате..." style={{ flex: 1, padding: "10px 14px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 15, color: theme.text, outline: "none" }} />{chatSearchQuery && <button type="button" className="btn-tap" onClick={() => setChatSearchQuery("")} style={{ padding: "8px 12px", background: theme.acc, color: "#fff", border: "none", borderRadius: 10, cursor: "pointer", fontSize: 14 }}>✕</button>}</div>}
                {(() => { const displayedMessages = chatSearchQuery.trim() ? messages.filter((m) => (m.text || "").toLowerCase().includes(chatSearchQuery.trim().toLowerCase()) || (m.poll?.question || "").toLowerCase().includes(chatSearchQuery.trim().toLowerCase())) : messages; return displayedMessages.map((m, idx) => {
                  const senderUser = (currentGroup || currentChannel) && m.senderId ? users.find((u) => u.uid === m.senderId) : null;
                  const senderName = (senderUser ? ((userDoc?.contactOverrides)?.[senderUser.uid]?.name || senderUser.displayName) : null) || (m.senderId !== user?.uid ? "Участник" : null);
                  const senderStyle = senderUser?.nameStyle;
                  const prevTs = displayedMessages[idx - 1]?.createdAt;
                  const showDate = !prevTs || (m.createdAt && prevTs && (() => { try { const a = m.createdAt?.toDate?.(); const b = prevTs?.toDate?.(); if (!a || !b) return true; return a.getDate() !== b.getDate() || a.getMonth() !== b.getMonth() || a.getFullYear() !== b.getFullYear(); } catch { return true; } })());
                  const prevSame = idx > 0 && displayedMessages[idx - 1].senderId === m.senderId && !showDate;
                  const nextSame = idx < displayedMessages.length - 1 && displayedMessages[idx + 1].senderId === m.senderId;
                  const isMe = m.senderId === user?.uid;
                  const r = Math.min(24, Math.max(4, Number(personalize.bubbleRadius) || 18));
                  const t = 4;
                  const msgGap = Math.min(24, Math.max(2, Number(personalize.messageGap) || 10));
                  const showAvatar = personalize.showSenderAvatar !== false;
                  const useBubbleShadow = personalize.bubbleShadow !== false;
                  let br;
                  if (isMe) {
                    br = `${r}px ${!prevSame ? r : t}px ${!nextSame ? r : t}px ${r}px`;
                  } else {
                    br = `${!prevSame ? r : t}px ${r}px ${r}px ${!nextSame ? r : t}px`;
                  }
                  return (
                  <div key={m.id}>
                    {showDate && m.createdAt && (
                      <div style={{ display: "flex", justifyContent: "center", marginBottom: 20, marginTop: idx === 0 ? 0 : 16 }}>
                        <span style={{ padding: personalize.dateSeparatorStyle === "minimal" ? "2px 8px" : "5px 12px", borderRadius: personalize.dateSeparatorStyle === "line" ? 0 : 18, borderBottom: personalize.dateSeparatorStyle === "line" ? "1px solid " + theme.sep : "none", background: personalize.dateSeparatorStyle === "minimal" ? "transparent" : (isGlass ? theme.glassCard : (dark ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.07)")), color: theme.sub, fontSize: 12, backdropFilter: personalize.dateSeparatorStyle === "minimal" ? "none" : (isGlass ? theme.glassCardBlur : "blur(20px)"), WebkitBackdropFilter: personalize.dateSeparatorStyle === "minimal" ? "none" : (isGlass ? theme.glassCardBlur : "blur(20px)"), border: personalize.dateSeparatorStyle === "line" ? "none" : "1px solid " + (isGlass ? theme.glassCardBorder : (dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.05)")) }}>{dateSeparatorLabel(m.createdAt)}</span>
                      </div>
                    )}
                  <div id={"msg-" + m.id} style={{ display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start", marginBottom: prevSame ? 1 : msgGap }}>
                    {showAvatar && senderName && !prevSame && (
                      <button type="button" className="btn-tap" onClick={() => senderUser && setViewUser(senderUser)} style={{ 
                        fontSize: 14, 
                        marginBottom: 2, 
                        marginLeft: 14, 
                        marginRight: 14, 
                        border: "none", 
                        cursor: "pointer", 
                        padding: 0, 
                        textAlign: "left", 
                        ...getNameStyleStyles(senderStyle, theme.acc)
                      }}>
                        {senderName}{m.senderId && isDeveloper(m.senderId) && <DevBadge uid={m.senderId} />}
                        {senderUser?.isPremium && <span style={{ marginLeft: 4, fontSize: 10, WebkitTextFillColor: "initial", background: "none" }}>💎</span>}
                      </button>
                    )}
                    <div
                      style={{ maxWidth: "82%", background: isMe ? theme.bubbleMe : (isGlass ? theme.glassCard : (dark ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.92)")), color: isMe ? "#fff" : theme.text, padding: bubbleStyle === "minimal" ? "8px 12px" : "10px 14px 10px 14px", borderRadius: br, boxShadow: !useBubbleShadow || bubbleStyle === "minimal" ? "none" : (isMe ? "0 1px 3px rgba(0,136,204,.35), inset 0 1px 0 rgba(255,255,255,.15)" : (dark ? "0 1px 2px rgba(0,0,0,.2), inset 0 1px 0 rgba(255,255,255,.06)" : "0 1px 2px rgba(0,0,0,.06), inset 0 1px 0 rgba(255,255,255,.9)")), border: isMe ? "none" : "1px solid " + (isGlass ? theme.glassCardBorder : (dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.06)")), backdropFilter: bubbleStyle === "minimal" ? "none" : (isMe ? "none" : (isGlass ? theme.glassCardBlur : "blur(24px) saturate(150%)")), WebkitBackdropFilter: bubbleStyle === "minimal" ? "none" : (isMe ? "none" : (isGlass ? theme.glassCardBlur : "blur(24px) saturate(150%)")) }}
                      onContextMenu={(e) => { e.preventDefault(); overlayOpenedAt.current = Date.now(); setMessageMenu(m); setMessageMenuPos({ x: e.clientX, y: e.clientY }); }}
                      onTouchStart={(e) => { const t = setTimeout(() => { overlayOpenedAt.current = Date.now(); setMessageMenu(m); setMessageMenuPos({ x: e.touches[0].clientX, y: e.touches[0].clientY }); }, 500); (e.currentTarget)._longPressTimer = t; }}
                      onTouchEnd={(e) => { const t = (e.currentTarget)._longPressTimer; if (t) clearTimeout(t); (e.currentTarget)._longPressTimer = null; }}
                      onTouchCancel={(e) => { const t = (e.currentTarget)._longPressTimer; if (t) clearTimeout(t); (e.currentTarget)._longPressTimer = null; }}
                    >
                      {m.replyTo && (
                        <div style={{ borderLeft: "3px solid " + theme.dim, paddingLeft: 8, marginBottom: 6, fontSize: 13, opacity: 0.9 }}>
                          <div style={{ fontWeight: 600 }}>{m.replyTo.sender}</div>
                          <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.replyTo.text || "📷"}</div>
                        </div>
                      )}
                      {m.forwardedFrom && <div style={{ fontSize: 11, opacity: 0.8, marginBottom: 4 }}>Переслано от {m.forwardedFrom}</div>}
                      {m.image ? <img src={m.image} alt="" style={{ maxWidth: "100%", borderRadius: 10, display: "block", marginBottom: 6 }} /> : null}
                      {m.fileUrl && <a href={m.fileUrl} download={m.fileName} target="_blank" rel="noopener noreferrer" style={{ display: "block", marginBottom: 6, color: "inherit", textDecoration: personalize.linkUnderline !== false ? "underline" : "none" }}>📎 {m.fileName || "Файл"}</a>}
                      {m.videoUrl && <video src={m.videoUrl} controls style={{ maxWidth: "100%", maxHeight: m.isVideoCircle ? 240 : 200, width: m.isVideoCircle ? 240 : undefined, height: m.isVideoCircle ? 240 : undefined, borderRadius: m.isVideoCircle ? "50%" : 10, objectFit: m.isVideoCircle ? "cover" : undefined, marginBottom: 6 }} playsInline />}
                      {m.audioUrl && <audio src={m.audioUrl} controls style={{ maxWidth: "100%", marginBottom: 6, height: 36 }} />}
                      {m.poll && (
                        <div style={{ marginBottom: 6 }}>
                          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>{m.poll.question}</div>
                          {(m.poll.options || []).map((opt, i) => {
                            const votes = (m.poll.votes || {})[String(i)] || [];
                            const total = Object.values(m.poll.votes || {}).reduce((s, arr) => s + arr.length, 0);
                            const pct = total > 0 ? Math.round((votes.length / total) * 100) : 0;
                            const voted = votes.includes(user?.uid || "");
                            return (
                              <button key={i} type="button" className="btn-tap" onClick={() => votePoll(m, i)} style={{ width: "100%", display: "block", textAlign: "left", padding: "8px 12px", marginBottom: 4, background: voted ? (isMe ? "rgba(255,255,255,.2)" : theme.input) : "transparent", border: "1px solid " + theme.sep, borderRadius: 10, fontSize: 14, color: "inherit", cursor: "pointer" }}>
                                <span style={{ marginRight: 8 }}>{opt || "—"}</span>
                                <span style={{ opacity: 0.8, fontSize: 12 }}>{votes.length} · {pct}%</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {m.text ? <div style={{ wordBreak: "break-word", fontSize: fontSize === "small" ? 14 : fontSize === "large" ? 18 : 15, lineHeight: 1.35 }}>{m.text}{m.edited ? " (изм.)" : ""}</div> : null}
                      {Object.keys(m.reactions || {}).length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                          {Object.entries((() => { const r = m.reactions || {}; const counts = {}; Object.values(r).forEach((emoji) => { counts[emoji] = (counts[emoji] || 0) + 1; }); return counts; })()).map(([emoji, count]) => (
                            <span key={emoji} style={{ fontSize: 13, padding: "2px 6px", borderRadius: 10, background: dark ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.06)" }}>{emoji} {count > 1 ? count : ""}</span>
                          ))}
                        </div>
                      )}
                      <div style={{ fontSize: 12, opacity: isMe ? 0.85 : 0.7, marginTop: 4, display: "flex", justifyContent: personalize.timePosition === "left" ? "flex-start" : "flex-end", alignItems: "center", gap: 4 }}>{timeStr(m.createdAt, timeFormat24)}{showReadReceipts && m.senderId === user?.uid && (m.status === "read" ? " ✓✓" : " ✓")}</div>
                    </div>
                  </div>
                  </div>
                  );
                }); })()}
                <div ref={chatEndRef} />
              </div>
              {(currentChatUser || currentGroup || currentChannel) && (
              <div style={{ position: "sticky", bottom: 0, padding: "6px 10px", paddingBottom: "max(6px, env(safe-area-inset-bottom))", flexShrink: 0, background: "transparent" }}>
                <div style={{ width: "100%", maxWidth: 500, margin: "0 auto", position: "relative" }}>
              {currentChannel && mutedChats["channel_" + currentChannel.id] && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "14px 20px" }}>
                  <button type="button" className="btn-tap" onClick={() => toggleMuteChat("channel_" + currentChannel.id)} style={{ padding: "8px 20px", borderRadius: 18, background: theme.card, color: theme.text, border: "1px solid " + theme.sep, fontSize: 15, fontWeight: 600, cursor: "pointer", boxShadow: theme.shadowSm }}>Включить звук</button>
                </div>
              )}
              {!(currentChannel && mutedChats["channel_" + currentChannel.id]) && (currentChatUser || currentGroup || (currentChannel && currentChannel.adminIds?.includes(user?.uid || ""))) && (
              <>
                {devReadOnlyChat && (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 12px", marginBottom: 8, background: "rgba(0,136,204,.15)", borderRadius: 12, border: "1px solid rgba(0,136,204,.4)" }}>
                    <span style={{ fontSize: 13, color: theme.text }}>Просмотр чата (меню разработчика)</span>
                    <button type="button" className="btn-tap" onClick={() => { setDevReadOnlyChat(false); setCurrentChatUser(null); setCurrentGroup(null); setCurrentChannel(null); setDevPanelOpen(true); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", background: theme.acc, color: "#fff", cursor: "pointer" }}>Закрыть просмотр</button>
                  </div>
                )}
                {!devReadOnlyChat && (
                <>
                {(chatPhoto || chatFile) && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8, animation: "slideDown 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards" }}>
                    {chatPhoto && (
                      <div style={{ position: "relative", display: "inline-block" }}>
                        {chatPhotoPreviewUrl ? (
                          <img src={chatPhotoPreviewUrl} alt="" style={{ height: Math.min(100, Math.max(40, Number(personalize.photoPreviewSize) || 60)), borderRadius: theme.radius, display: "block", objectFit: "cover" }} />
                        ) : (
                          <div style={{ height: Math.min(100, Math.max(40, Number(personalize.photoPreviewSize) || 60)), width: 80, borderRadius: theme.radius, background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: theme.sub }}>…</div>
                        )}
                        <button type="button" onClick={() => { setChatPhoto(null); setChatPhotoPreviewUrl(""); }} style={{ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: "50%", background: "#ff3b30", color: "#fff", border: "none", fontSize: 14, cursor: "pointer" }}>×</button>
                      </div>
                    )}
                    {chatFile && (
                      <div style={{ position: "relative", flexShrink: 0 }}>
                        <div style={{ padding: "8px 12px", background: theme.input, borderRadius: theme.radius, fontSize: 13, color: theme.text, maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}><Icon name="paperclip" size={14} />{chatFile.name || "Файл"}</div>
                        <button type="button" onClick={() => setChatFile(null)} style={{ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: "50%", background: "#ff3b30", color: "#fff", border: "none", fontSize: 14, cursor: "pointer" }}>×</button>
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 36 }}>
                  <button type="button" className="btn-tap" onClick={() => { overlayOpenedAt.current = Date.now(); setAttachOpen(!attachOpen); }} style={{ flexShrink: 0, width: 34, height: 34, borderRadius: "50%", padding: 0, border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", background: isGlass ? theme.glassPillBg : (dark ? "rgba(255,255,255,.15)" : "rgba(255,255,255,.85)"), boxShadow: dark ? "0 1px 2px rgba(0,0,0,.2)" : "0 1px 2px rgba(0,0,0,.06)", color: dark ? "rgba(255,255,255,.9)" : "rgba(60,60,67,.8)" }} aria-label="Вложения">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>
                  </button>
                  <div style={{ flex: 1, minWidth: 0, borderRadius: Math.min(28, Math.max(8, Number(personalize.inputRadius) || 18)), padding: `2px 2px 2px ${Math.min(20, Math.max(8, Number(personalize.inputPadding) || 12))}px`, background: isGlass ? theme.glassInputBg : (dark ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.75)"), backdropFilter: isGlass ? theme.glassCardBlur : "blur(24px) saturate(140%)", WebkitBackdropFilter: isGlass ? theme.glassCardBlur : "blur(24px) saturate(140%)", border: "1px solid " + (isGlass ? theme.glassInputBorder : (dark ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.06)")) }}>
                    <textarea
                      ref={chatInputRef}
                      rows={1}
                      value={chatMsg}
                      onChange={(e) => { setChatMsg(e.target.value.slice(0, MAX_MESSAGE_LENGTH)); setTyping(); const el = e.target; el.style.height = "auto"; el.style.height = Math.min(120, Math.max(20, el.scrollHeight)) + "px"; }}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); doSend(); } }}
                      placeholder={editMessage ? "Редактирование..." : "Сообщение"}
                      maxLength={MAX_MESSAGE_LENGTH}
                      style={{ width: "100%", minHeight: 20, maxHeight: 120, padding: "6px 6px 6px 0", background: "transparent", border: "none", borderRadius: 0, fontSize: 15, color: dark ? "#fff" : "#1c1c1e", outline: "none", resize: "none", overflow: "hidden" }}
                    />
                    {characterCounter && <div style={{ fontSize: 11, color: theme.dim, textAlign: "right", paddingRight: 8 }}>{chatMsg.length}/{MAX_MESSAGE_LENGTH}</div>}
                  </div>
                  {(chatMsg.trim() || chatPhoto || chatFile || editMessage) ? (
                    <button type="button" className="btn-tap" onMouseDown={(e) => e.preventDefault()} onClick={doSend} disabled={sending} style={{ flexShrink: 0, width: 34, height: 34, borderRadius: "50%", background: theme.acc, color: "#fff", border: "none", cursor: sending ? "wait" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", opacity: sending ? 0.85 : 1, padding: 0, transition: "opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1)" }} aria-label="Отправить">
                      {sending ? <span style={{ fontSize: 13, color: "#fff", animation: "typing 0.8s ease-in-out infinite" }}>…</span> : <Icon name="send" size={16} style={{ color: "#fff" }} />}
                    </button>
                  ) : (
                    <div style={{ flexShrink: 0, width: 34, height: 34, borderRadius: "50%", background: dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.04)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <span style={{ fontSize: 14, opacity: 0.5 }}>➤</span>
                    </div>
                  )}
                </div>
                {attachOpen && (
                  <div style={{ position: "absolute", bottom: "100%", left: 0, right: 0, marginBottom: 8, padding: 14, background: isGlass ? theme.glassCard : (dark ? "rgba(44,44,46,.85)" : "rgba(255,255,255,.88)"), backdropFilter: isGlass ? theme.glassCardBlur : "blur(48px) saturate(180%)", WebkitBackdropFilter: isGlass ? theme.glassCardBlur : "blur(48px) saturate(180%)", borderRadius: 18, boxShadow: dark ? "0 0 0 1px rgba(255,255,255,.08), 0 8px 32px rgba(0,0,0,.25)" : "0 0 0 1px " + (isGlass ? theme.glassCardBorder : "rgba(0,0,0,.06)") + ", 0 8px 32px rgba(0,0,0,.08)", animation: "slideDown 0.2s ease" }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <label style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 16, background: theme.input, borderRadius: theme.radius, cursor: "pointer", border: "1px solid " + theme.sep }}>
                      <Icon name="camera" size={26} style={{ opacity: 0.9 }} />
                      <span style={{ fontSize: 13, color: theme.text, fontWeight: 500 }}>Фото</span>
                      <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setChatPhoto(f); blobToDataUrl(f).then(setChatPhotoPreviewUrl).catch(() => setChatPhotoPreviewUrl("")); } setAttachOpen(false); e.target.value = ""; }} />
                    </label>
                    <label style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 16, background: theme.input, borderRadius: theme.radius, cursor: "pointer", border: "1px solid " + theme.sep }}>
                      <Icon name="paperclip" size={26} style={{ opacity: 0.9 }} />
                      <span style={{ fontSize: 13, color: theme.text, fontWeight: 500 }}>Файл</span>
                      <input type="file" accept="*/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setChatFile(f); setAttachOpen(false); } e.target.value = ""; }} />
                    </label>
                    <button type="button" className="btn-tap" onClick={() => { startVoiceRecord(); setAttachOpen(false); }} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 16, background: theme.input, borderRadius: theme.radius, border: "1px solid " + theme.sep, cursor: "pointer" }}>
                      <span style={{ fontSize: 22 }}>🎤</span>
                      <span style={{ fontSize: 13, color: theme.text, fontWeight: 500 }}>Голосовое</span>
                    </button>
                    <button type="button" className="btn-tap" onClick={() => { setGifPickerOpen(true); setGifUrlInput(""); setAttachOpen(false); }} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 16, background: theme.input, borderRadius: theme.radius, border: "1px solid " + theme.sep, cursor: "pointer" }}>
                      <span style={{ fontSize: 22 }}>GIF</span>
                      <span style={{ fontSize: 13, color: theme.text, fontWeight: 500 }}>GIF</span>
                    </button>
                    <button type="button" className="btn-tap" onClick={() => { setPollFormOpen(true); setAttachOpen(false); }} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 16, background: theme.input, borderRadius: theme.radius, border: "1px solid " + theme.sep, cursor: "pointer" }}>
                      <span style={{ fontSize: 22 }}>📊</span>
                      <span style={{ fontSize: 13, color: theme.text, fontWeight: 500 }}>Опрос</span>
                    </button>
                    </div>
                  </div>
                )}
                {pollFormOpen && (
                  <div role="dialog" aria-modal="true" style={{ position: "absolute", bottom: "100%", left: 0, right: 0, marginBottom: 8, padding: 14, background: isGlass ? theme.glassCard : (dark ? "rgba(44,44,46,.95)" : "rgba(255,255,255,.95)"), borderRadius: 18, boxShadow: theme.shadow, border: "1px solid " + theme.sep }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: theme.text, marginBottom: 8 }}>Новый опрос</div>
                    <input value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} placeholder="Вопрос" style={{ width: "100%", padding: "10px 14px", marginBottom: 10, background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 15, color: theme.text, outline: "none", boxSizing: "border-box" }} />
                    {pollOptions.map((opt, i) => (
                      <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                        <input value={opt} onChange={(e) => setPollOptions((prev) => prev.map((o, j) => (j === i ? e.target.value : o)))} placeholder={"Вариант " + (i + 1)} style={{ flex: 1, padding: "10px 14px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 15, color: theme.text, outline: "none", boxSizing: "border-box" }} />
                        {pollOptions.length > 2 && <button type="button" className="btn-tap" onClick={() => setPollOptions((prev) => prev.filter((_, j) => j !== i))} style={{ padding: "8px 12px", background: "rgba(255,59,48,.2)", color: "#ff3b30", border: "none", borderRadius: 10, fontSize: 13, cursor: "pointer" }}>×</button>}
                      </div>
                    ))}
                    {pollOptions.length < 10 && <button type="button" className="btn-tap" onClick={() => setPollOptions((prev) => [...prev, ""])} style={{ marginBottom: 10, padding: "8px 14px", background: theme.input, border: "1px dashed " + theme.sep, borderRadius: 10, fontSize: 14, color: theme.sub, cursor: "pointer" }}>+ Вариант</button>}
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="button" className="btn-tap" onClick={doSendPoll} disabled={!pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2 || sending} style={{ flex: 1, padding: 10, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontSize: 15, fontWeight: 600, cursor: "pointer", opacity: pollQuestion.trim() && pollOptions.filter((o) => o.trim()).length >= 2 && !sending ? 1 : 0.6 }}>Отправить</button>
                      <button type="button" className="btn-tap" onClick={() => { setPollFormOpen(false); setPollQuestion(""); setPollOptions(["", ""]); }} style={{ padding: "10px 16px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, color: theme.text, fontSize: 15, cursor: "pointer" }}>Отмена</button>
                    </div>
                  </div>
                )}
                {gifPickerOpen && (
                  <div role="dialog" aria-modal="true" style={{ position: "absolute", bottom: "100%", left: 0, right: 0, marginBottom: 8, padding: 14, background: isGlass ? theme.glassCard : (dark ? "rgba(44,44,46,.95)" : "rgba(255,255,255,.95)"), borderRadius: 18, boxShadow: theme.shadow, border: "1px solid " + theme.sep }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: theme.text, marginBottom: 8 }}>Ссылка на GIF</div>
                    <input value={gifUrlInput} onChange={(e) => setGifUrlInput(e.target.value)} placeholder="https://..." style={{ width: "100%", padding: "10px 14px", marginBottom: 10, background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 15, color: theme.text, outline: "none", boxSizing: "border-box" }} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="button" className="btn-tap" onClick={() => { if (gifUrlInput.trim()) doSend("", undefined, gifUrlInput.trim()); setGifPickerOpen(false); setGifUrlInput(""); }} disabled={!gifUrlInput.trim() || sending} style={{ flex: 1, padding: 10, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontSize: 15, fontWeight: 600, cursor: gifUrlInput.trim() && !sending ? "pointer" : "not-allowed", opacity: gifUrlInput.trim() && !sending ? 1 : 0.6 }}>Отправить</button>
                      <button type="button" className="btn-tap" onClick={() => { setGifPickerOpen(false); setGifUrlInput(""); }} style={{ padding: "10px 16px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, color: theme.text, fontSize: 15, cursor: "pointer" }}>Отмена</button>
                    </div>
                  </div>
                )}
                {isRecordingVoice && (
                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", marginBottom: 8, background: theme.acc, color: "#fff", borderRadius: 14, marginLeft: 0, marginRight: 0 }}>
                    <span style={{ fontSize: 14 }}>Запись…</span>
                    <button type="button" className="btn-tap" onClick={async () => { const blob = await stopVoiceRecord(); if (blob) doSend(undefined, blob); }} style={{ padding: "6px 14px", background: "rgba(255,255,255,.9)", color: theme.acc, border: "none", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Отправить</button>
                    <button type="button" className="btn-tap" onClick={() => stopVoiceRecord()} style={{ padding: "6px 14px", background: "rgba(255,255,255,.2)", color: "#fff", border: "none", borderRadius: 10, fontSize: 14, cursor: "pointer" }}>Отмена</button>
                  </div>
                )}
                </>
                )}
              </>
              )}
              </div>
            </div>
          )}
            </div>
          )}

          {!currentChatUser && tab === "feed" && bdays.length > 0 && (
            <div style={{ margin: "12px 20px", padding: "14px 18px", background: "linear-gradient(135deg, #ff9500, #ff2d55)", borderRadius: 14 }}>
              <p style={{ color: "#fff", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 6 }}><Icon name="calendar" size={18} style={{ color: "#fff" }} />Сегодня ДР:</p>
              {bdays.map((u) => <p key={u.uid} style={{ color: "#fff", fontSize: 13, marginTop: 4 }}>• {u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</p>)}
            </div>
          )}

          {tab === "feed" && (
            <div key="tab-feed" data-animate="tab" style={{ paddingBottom: 24 }}>
              <div style={{ display: "flex", gap: 8, padding: "12px 20px 8px", marginBottom: 4 }}>
                {(["following", "news"]).map((mode) => {
                  const isActive = feedFeedMode === mode;
                  return (
                    <button key={mode} type="button" className="btn-tap" onClick={() => setFeedFeedMode(mode)} style={{ flex: 1, padding: "10px 16px", borderRadius: 20, border: "none", background: isActive ? theme.acc : (dark ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.06)"), color: isActive ? "#fff" : theme.sub, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{mode === "following" ? "Для вас" : "Новости"}</button>
                  );
                })}
              </div>
              {/* Stories */}
              <div style={{ padding: "12px 20px 8px", fontSize: 13, fontWeight: 600, color: theme.sub }}>Истории</div>
              <div style={{ display: "flex", gap: 12, padding: "0 20px 16px", overflowX: "auto" }}>
                <button type="button" className="btn-tap" onClick={() => setStoryFormOpen(true)} style={{ flexShrink: 0, width: 64, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer" }}>
                  <div style={{ width: 64, height: 64, borderRadius: "50%", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, border: "2px solid " + theme.sep }}>+</div>
                  <span style={{ fontSize: 12, color: theme.sub }}>Ваша история</span>
                </button>
                {storyList.map((s) => (
                  <button key={s.id} type="button" className="btn-tap" onClick={() => { setViewStory(s); setViewStorySlideIndex(0); }} style={{ flexShrink: 0, width: 64, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer" }}>
                    <div style={{ width: 64, height: 64, borderRadius: "50%", overflow: "hidden", padding: 2, background: "linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)", boxSizing: "border-box" }}>
                      <div style={{ width: "100%", height: "100%", borderRadius: "50%", overflow: "hidden", background: theme.bg }}>
                        <img src={s.userPhoto || s.image || ""} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 64 }}>{(s.userName || "").split(" ")[0] || "?"}</span>
                  </button>
                ))}
              </div>
              {/* New post — только для разработчиков вкладки Новости или для всех в Для вас */}
              {(isDeveloper(user?.uid, user?.email) || feedFeedMode === "following") && (
              <div style={{ margin: "0 20px 16px", padding: 18, background: theme.card, borderRadius: theme.radiusLg, border: "1px solid " + theme.sep, boxShadow: theme.shadowSm, ...blur }}>
                <textarea value={postText} onChange={(e) => setPostText(e.target.value)} placeholder={feedFeedMode === "news" ? "Новость от разработчика..." : "Что у вас нового?"} rows={2} style={{ width: "100%", padding: 14, background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radius, fontSize: 16, color: theme.text, resize: "none", marginBottom: 12, outline: "none" }} />
                {(postImagePreviews.length > 0 || postVideoPreview || postFiles.length > 0) && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                    {postImagePreviews.map((url, i) => (
                      <div key={i} style={{ position: "relative", display: "inline-block" }}>
                        <img src={url} alt="" style={{ maxHeight: 120, borderRadius: theme.radius }} />
                        <button type="button" onClick={() => { setPostImages((prev) => prev.filter((_, j) => j !== i)); setPostImagePreviews((prev) => prev.filter((_, j) => j !== i)); }} style={{ position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: "50%", background: "rgba(0,0,0,.6)", color: "#fff", border: "none", fontSize: 14, cursor: "pointer" }}>×</button>
                      </div>
                    ))}
                    {postVideoPreview && (
                      <div style={{ position: "relative", display: "inline-block" }}>
                        <video src={postVideoPreview} style={{ maxHeight: 120, borderRadius: theme.radius }} />
                        <button type="button" onClick={() => { setPostVideo(null); setPostVideoPreview(""); }} style={{ position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: "50%", background: "rgba(0,0,0,.6)", color: "#fff", border: "none", fontSize: 14, cursor: "pointer" }}>×</button>
                      </div>
                    )}
                    {postFiles.map((f,i) => (
                      <div key={i} style={{ position: "relative", display: "inline-block", padding: 8, background: theme.input, borderRadius: theme.radius }}>
                        <span style={{ color: theme.text }}>{f.name}</span>
                        <button type="button" onClick={() => setPostFiles(prev=>prev.filter((_,j)=>j!==i))} style={{ position: "absolute", top: 2, right: 2, width: 20, height: 20, borderRadius: "50%", background: "rgba(0,0,0,.6)", color: "#fff", border: "none", fontSize: 12, cursor: "pointer" }}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <label style={{ cursor: "pointer", padding: 8 }} title="Прикрепить">
                    <Icon name="paperclip" size={20} style={{ color: theme.sub }} />
                    <input type="file" accept="*/*" multiple style={{ display: "none" }} onChange={handlePostAttachmentChange} />
                  </label>
                  <button type="button" className="btn-tap" onClick={doPost} disabled={posting || (!postText.trim() && postImages.length === 0 && !postVideo && postFiles.length === 0)} aria-label="Отправить пост" style={{ marginLeft: "auto", padding: "10px 20px", background: theme.acc, color: "#fff", border: "none", borderRadius: theme.radius, fontWeight: 600, fontSize: 15, cursor: posting || (!postText.trim() && postImages.length === 0 && !postVideo && postFiles.length === 0) ? "not-allowed" : "pointer", opacity: posting || (!postText.trim() && postImages.length === 0 && !postVideo && postFiles.length === 0) ? 0.7 : 1 }}>{posting ? "…" : <Icon name="send" size={16} style={{ color: "#fff" }} />}</button>
                </div>
              </div>
              )}
              {/* Posts */}

              {(() => {
                const tagCounts = {};
                posts.forEach((p) => { (p.hashtags || []).forEach((h) => { tagCounts[h] = (tagCounts[h] || 0) + 1; }); });
                const cloudTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 40);
                const maxCount = Math.max(1, ...cloudTags.map(([, c]) => c));
                if (cloudTags.length === 0) return null;
                return (
                  <div style={{ padding: "8px 20px 14px", marginBottom: 4 }}>
                    <div style={{ fontSize: 12, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Облако тегов</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 10px", alignItems: "center", justifyContent: "center" }}>
                      {cloudTags.map(([tag, count]) => {
                        const scale = 0.7 + (count / maxCount) * 0.8;
                        const fontSize = Math.round(12 + scale * 12);
                        return (
                          <button key={tag} type="button" className="btn-tap" onClick={() => setFeedHashtagFilter(tag)} style={{ fontSize, color: feedHashtagFilter === tag ? theme.acc : theme.text, background: feedHashtagFilter === tag ? theme.acc + "20" : theme.input, border: "1px solid " + (feedHashtagFilter === tag ? theme.acc : theme.sep), borderRadius: 14, padding: "4px 10px", cursor: "pointer", fontWeight: feedHashtagFilter === tag ? 700 : 500 }}>#{tag}</button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
              {feedHashtagFilter && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 20px 12px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 14, color: theme.sub }}>Тег:</span>
                  <button type="button" className="btn-tap" onClick={() => setFeedHashtagFilter(null)} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "6px 12px", borderRadius: 16, background: theme.acc, color: "#fff", border: "none", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>#{feedHashtagFilter} ×</button>
                </div>
              )}
              {(() => {
                const postsMerged = sortByDate([...posts, ...postsOlder], "desc");
                let feedPosts;
                if (feedFeedMode === "news") {
                  // Новости — только от разработчиков
                  feedPosts = postsMerged.filter((p) => isDeveloper(p.userId));
                } else if (feedFeedMode === "following") {
                  // Умная лента «Для вас» — алгоритм ВК
                  const now = Date.now();
                  const dayAgo = now - 24 * 60 * 60 * 1000;
                  
                  // Собираем whitelist пользователей
                  const myUid = user?.uid;
                  const followingIds = userDoc?.followingIds || [];
                  
                  // Priority 2: Получаем ID пользователей из чатов за последние 30 дней
                  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
                  const chatPartnerIds = [...new Set(
                    allMessages
                      .filter(m => {
                        const msgTime = (m.createdAt?.toDate?.()?.getTime() ?? m.clientCreatedAt ?? 0);
                        return msgTime > thirtyDaysAgo && (m.senderId === myUid || m.chatId === myUid);
                      })
                      .map(m => m.senderId === myUid ? m.chatId : m.senderId)
                      .filter(id => id && id !== myUid)
                  )];
                  
                  // Priority 3: Trending посты за последние 24 часа
                  const trendingPosts = postsMerged.filter(p => {
                    const postTime = (p.createdAt?.toDate?.()?.getTime() ?? 0);
                    const likes = (p.likes ?? 0) + (Object.keys(p.reactions || {}).length || 0);
                    return postTime > dayAgo && likes >= 5;
                  });
                  
                  // Формируем whitelist
                  const whitelist = new Set([myUid, ...followingIds, ...chatPartnerIds]);
                  
                  // Priority 1: Посты от себя и подписок
                  const priority1 = postsMerged.filter(p => whitelist.has(p.userId));
                  
                  // Priority 3: Рекомендации (не из whitelist)
                  const recommendationIds = new Set([...whitelist]);
                  const priority3 = trendingPosts.filter(p => !recommendationIds.has(p.userId));
                  
                  // Объединяем: приоритет 1 + приоритет 3 (разбавляем рекомендации)
                  // Добавляем рекомендации после постов подписок (каждый 3-4 пост)
                  const finalPosts = [];
                  let recIndex = 0;
                  for (let i = 0; i < priority1.length; i++) {
                    finalPosts.push(priority1[i]);
                    // Каждые 3 поста добавляем рекомендацию
                    if ((i + 1) % 3 === 0 && recIndex < priority3.length) {
                      finalPosts.push(priority3[recIndex]);
                      recIndex++;
                    }
                  }
                  // Добавляем оставшиеся рекомендации
                  while (recIndex < priority3.length) {
                    finalPosts.push(priority3[recIndex]);
                    recIndex++;
                  }
                  
                  feedPosts = finalPosts;
                } else {
                  feedPosts = postsMerged;
                }
                if ((feedFeedMode === "following" || feedFeedMode === "news") && feedPosts.length > 1) {
                  const now = Date.now();
                  feedPosts = [...feedPosts].sort((a, b) => {
                    const getTs = (x) => (x.createdAt && typeof (x.createdAt).toDate === "function" ? (x.createdAt).toDate().getTime() : 0) || 0;
                    const likesA = (a.likes ?? 0) + (Object.keys(a.reactions || {}).length || 0);
                    const likesB = (b.likes ?? 0) + (Object.keys(b.reactions || {}).length || 0);
                    const commentsA = a.commentsCount ?? 0;
                    const commentsB = b.commentsCount ?? 0;
                    const scoreA = (getTs(a) / now) * 0.4 + Math.min(1, likesA / 20) * 0.35 + Math.min(1, commentsA / 10) * 0.25;
                    const scoreB = (getTs(b) / now) * 0.4 + Math.min(1, likesB / 20) * 0.35 + Math.min(1, commentsB / 10) * 0.25;
                    return scoreB - scoreA;
                  });
                }
                if (feedHashtagFilter) feedPosts = feedPosts.filter((p) => p.hashtags?.includes(feedHashtagFilter));
                if (feedSearchQuery.trim()) feedPosts = feedPosts.filter((p) => (p.text || "").toLowerCase().includes(feedSearchQuery.trim().toLowerCase()) || (p.hashtags || []).some((h) => h.toLowerCase().includes(feedSearchQuery.trim().toLowerCase())));
                if (feedPosts.length === 0) {
                  return (
                    <div key="feed-empty" style={{ margin: "20px 20px 24px", padding: "24px 20px", textAlign: "center", color: theme.sub, fontSize: 16 }}>
                      Здесь пока ничего нет
                    </div>
                  );
                }
                const postsMergedForLookup = sortByDate([...posts, ...postsOlder], "desc");
                const resolveOriginal = (post) => {
                  if (!post.repostOfId) return post;
                  const next = postsMergedForLookup.find((x) => x.id === post.repostOfId);
                  return next ? resolveOriginal(next) : null;
                };
                const result = feedPosts.map((p, postIdx) => {
                const isRepost = !!p.repostOfId;
                const original = isRepost ? postsMergedForLookup.find((x) => x.id === p.repostOfId) : null;
                const displayPost = isRepost && original ? resolveOriginal(original) : null;
                const showText = (isRepost && displayPost ? displayPost.text : p.text) ?? "";
                const showImage = (isRepost && displayPost ? displayPost.image : p.image) ?? "";
                const showImages = (isRepost && displayPost ? displayPost.images : p.images) ?? (showImage ? [showImage] : []);
                const showVideoUrl = (isRepost && displayPost ? displayPost.videoUrl : p.videoUrl) ?? "";
                const carouselIdx = postCarouselIndices[p.id] ?? 0;
                return (
                <div key={p.id} className="list-item-in" style={{ margin: "0 20px 16px", padding: 18, background: theme.card, borderRadius: theme.radiusLg, border: "1px solid " + theme.sep, boxShadow: theme.shadowSm, ...blur, animationDelay: `${Math.min(postIdx, 12) * 40}ms` }}>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <button type="button" className="btn-tap" onClick={() => setViewUser(users.find((u) => u.uid === p.userId))} style={{ display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", cursor: "pointer", flex: 1, textAlign: "left", minWidth: 0 }}>
                      <SafeAvatar src={p.userPhoto} name={p.userName} size={44} fontSize={18} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>{p.userName}{p.userId && isDeveloper(p.userId) && <DevBadge uid={p.userId} />}{isRepost && <span style={{ fontSize: 13, color: theme.sub, fontWeight: 400 }}> · Репост от {(displayPost || original) ? <button type="button" className="btn-tap" onClick={(e) => { e.stopPropagation(); const author = displayPost || original; if (author) setViewUser(users.find((u) => u.uid === author.userId)); }} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: theme.acc, fontWeight: 600 }}>{(displayPost || original)?.userName ?? "запись"}</button> : "запись"}</span>}</div>
                        <div style={{ fontSize: 13, color: theme.sub }}>{ago(p.createdAt)}</div>
                      </div>
                    </button>
                  </div>
                  {editPostId === p.id ? (
                    <div style={{ marginTop: 12 }}>
                      <textarea value={editPostText} onChange={(e) => setEditPostText(e.target.value)} rows={3} style={{ width: "100%", padding: 12, background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radius, fontSize: 15, color: theme.text, resize: "vertical", outline: "none", boxSizing: "border-box" }} />
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <button type="button" className="btn-tap" onClick={() => doUpdatePost(p.id)} disabled={!editPostText.trim()} aria-label="Сохранить" style={{ padding: "8px 16px", background: theme.acc, color: "#fff", border: "none", borderRadius: theme.radius, fontSize: 14, fontWeight: 600, cursor: editPostText.trim() ? "pointer" : "not-allowed", opacity: editPostText.trim() ? 1 : 0.6 }}><Icon name="bookmark" size={16} style={{ color: "#fff" }} /></button>
                        <button type="button" className="btn-tap" onClick={() => { setEditPostId(null); setEditPostText(""); }} style={{ padding: "8px 16px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radius, fontSize: 14, color: theme.text, cursor: "pointer" }}>Отмена</button>
                      </div>
                    </div>
                  ) : showText ? (
                    <p style={{ marginTop: 12, fontSize: 15, color: theme.text, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {showText.split(/(#[\wа-яёА-ЯЁ]+|@[\wа-яёА-ЯЁ]+)/gi).map((part, i) => {
                        if (/^#[\wа-яёА-ЯЁ]+$/i.test(part)) return <button key={i} type="button" className="btn-tap" onClick={() => setFeedHashtagFilter(part.slice(1).toLowerCase())} style={{ color: theme.acc, background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 600 }}>{part}</button>;
                        if (/^@[\wа-яёА-ЯЁ]+$/i.test(part)) { const u = users.find((x) => x.username?.toLowerCase() === part.slice(1).toLowerCase()); return u ? <button key={i} type="button" className="btn-tap" onClick={() => setViewUser(u)} style={{ color: theme.acc, background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 600 }}>{part}</button> : part; }
                        return part;
                      })}
                    </p>
                  ) : null}
                  {showVideoUrl && <video src={showVideoUrl} controls style={{ width: "100%", maxHeight: 360, borderRadius: theme.radius, marginTop: 10, background: "#000" }} />}
                  {!showVideoUrl && showImages.length > 1 && (
                    <div style={{ marginTop: 10, position: "relative" }}>
                      <img src={showImages[carouselIdx]} alt="" style={{ width: "100%", maxHeight: 320, objectFit: "cover", borderRadius: theme.radius }} />
                      <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 8 }}>
                        {showImages.map((_, i) => (
                          <button key={i} type="button" className="btn-tap" onClick={() => setPostCarouselIndices((prev) => ({ ...prev, [p.id]: i }))} style={{ width: 8, height: 8, borderRadius: "50%", border: "none", padding: 0, background: i === carouselIdx ? theme.acc : theme.sep, cursor: "pointer" }} aria-label={`Слайд ${i + 1}`} />
                        ))}
                      </div>
                      {showImages.length > 1 && (
                        <>
                          <button type="button" className="btn-tap" onClick={() => setPostCarouselIndices((prev) => ({ ...prev, [p.id]: (carouselIdx - 1 + showImages.length) % showImages.length }))} style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", width: 36, height: 36, borderRadius: "50%", background: "rgba(0,0,0,.4)", color: "#fff", border: "none", fontSize: 18, cursor: "pointer" }}>‹</button>
                          <button type="button" className="btn-tap" onClick={() => setPostCarouselIndices((prev) => ({ ...prev, [p.id]: (carouselIdx + 1) % showImages.length }))} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 36, height: 36, borderRadius: "50%", background: "rgba(0,0,0,.4)", color: "#fff", border: "none", fontSize: 18, cursor: "pointer" }}>›</button>
                        </>
                      )}
                    </div>
                  )}
                  {!showVideoUrl && showImages.length === 1 && <img src={showImages[0]} alt="" style={{ width: "100%", maxHeight: 320, objectFit: "cover", borderRadius: theme.radius, marginTop: 10 }} />}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 12, paddingTop: 12, borderTop: "1px solid " + theme.sep }}>
                      {/* Reactions & Like Button with Picker */}
                      <div style={{ position: "relative" }}>
                        <button 
                          type="button" 
                          className="btn-tap" 
                          onClick={() => setPostReaction(p, getCurrentPostReaction(p) ? null : "like")} 
                          onMouseEnter={() => setHoveredReactionPost(p.id)}
                          onMouseLeave={() => setHoveredReactionPost(null)}
                          onTouchStart={() => setHoveredReactionPost(p.id)}
                          onTouchEnd={() => setTimeout(() => setHoveredReactionPost(null), 2000)}
                          style={{ 
                            display: "flex", 
                            alignItems: "center", 
                            gap: 4, 
                            background: getCurrentPostReaction(p) ? "rgba(255, 59, 48, .1)" : "none", 
                            border: "none", 
                            cursor: "pointer", 
                            padding: "8px 12px", 
                            borderRadius: 20,
                            transition: "all 0.2s ease"
                          }}
                        >
                          <span style={{ fontSize: 20, transform: getCurrentPostReaction(p) ? "scale(1.1)" : "scale(1)", transition: "transform 0.2s" }}>
                            {getCurrentPostReaction(p) ? POST_REACTIONS.find(r => r.type === getCurrentPostReaction(p))?.emoji : "♡"}
                          </span>
                          <span style={{ fontSize: 13, color: getCurrentPostReaction(p) ? "#ff3b30" : theme.sub }}>
                            {getPostReactionCounts(p).like || getPostReactionCounts(p).love || 0}
                          </span>
                        </button>
                        
                        {/* Reaction Picker - shows on hover/long press */}
                        {hoveredReactionPost === p.id && (
                          <div 
                            style={{
                              position: "absolute",
                              bottom: "100%",
                              left: "50%",
                              transform: "translateX(-50%)",
                              marginBottom: 8,
                              display: "flex",
                              gap: 4,
                              padding: "8px 12px",
                              background: dark ? "rgba(40,40,40,.95)" : "rgba(255,255,255,.95)",
                              backdropFilter: "blur(10px)",
                              borderRadius: 50,
                              boxShadow: "0 4px 20px rgba(0,0,0,.15)",
                              animation: "reactionPop 0.2s ease-out",
                              zIndex: 100
                            }}
                          >
                            {POST_REACTIONS.map(({ type, emoji }) => (
                              <button
                                key={type}
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setPostReaction(p, type); setHoveredReactionPost(null); }}
                                onMouseEnter={(e) => e.target.style.transform = "scale(1.3)"}
                                onMouseLeave={(e) => e.target.style.transform = "scale(1)"}
                                style={{
                                  width: 36,
                                  height: 36,
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: 22,
                                  background: getCurrentPostReaction(p) === type ? (dark ? "rgba(255,255,255,.15)" : "rgba(0,0,0,.08)") : "none",
                                  border: "none",
                                  borderRadius: "50%",
                                  cursor: "pointer",
                                  transition: "transform 0.15s ease, background 0.15s",
                                }}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      
                      {/* Like/Reaction */}
                      <button type="button" className="btn-tap" onClick={() => setPostReaction(p, getCurrentPostReaction(p) ? null : "like")} onMouseEnter={() => setHoveredReactionPost(p.id)} onMouseLeave={() => setHoveredReactionPost(null)} onTouchStart={() => setHoveredReactionPost(p.id)} onTouchEnd={() => setTimeout(() => setHoveredReactionPost(null), 2000)} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", color: getCurrentPostReaction(p) ? "#ff3742" : theme.sub, fontSize: 13, padding: "6px 8px", borderRadius: 20, transition: "color 0.2s" }}>
                        <span style={{ fontSize: 18 }}>{getCurrentPostReaction(p) ? POST_REACTIONS.find(r => r.type === getCurrentPostReaction(p))?.emoji : "❤️"}</span>
                        <span>{(p.likesCount ?? 0) + (p.reactions?.length ?? 0)}</span>
                      </button>
                      
                      {/* Comment */}
                      <button type="button" className="btn-tap" onClick={() => setOpenPostId(openPostId === p.id ? null : p.id)} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", color: theme.sub, fontSize: 13, padding: "6px 8px", borderRadius: 20 }}>
                        <Icon name="chat" size={16} />
                        <span>{p.commentsCount ?? 0}</span>
                      </button>
                      
                      {/* Share */}
                      <button type="button" className="btn-tap" onClick={() => { setSharePost(p); setSharePostOpen(true); }} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", color: theme.sub, fontSize: 13, padding: "6px 8px", borderRadius: 20 }}>
                        <Icon name="send" size={16} />
                      </button>
                      
                      {/* Bookmark */}
                      <button type="button" className="btn-tap" onClick={() => toggleSave(p.id)} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", cursor: "pointer", color: savedPostIds.includes(p.id) ? theme.acc : theme.sub, fontSize: 13, padding: "6px 8px", borderRadius: 20 }}>
                        <Icon name="flag" size={16} />
                      </button>
                    </div>
                    {p.userId !== user?.uid && (
                      <button type="button" className="btn-tap" onClick={() => setReportOpen({ type: "post", targetId: p.id })} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: theme.sub, fontSize: 14 }}>Пожаловаться</button>
                    )}
                    {p.userId === user?.uid && !p.repostOfId && (
                      <>
                        <button type="button" className="btn-tap" onClick={() => { setEditPostId(p.id); setEditPostText(p.text || ""); }} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: theme.sub, fontSize: 14 }}>Изменить</button>
                        <button type="button" className="btn-tap" onClick={() => { if (confirm("Удалить пост?")) doDeletePost(p.id); }} style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: "#ff3b30", fontSize: 14 }}><Icon name="trash" size={16} style={{ color: "#ff3b30" }} />Удалить</button>
                      </>
                    )}
                    {openPostId === p.id && (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid " + theme.sep }}>
                      {comments.map((c) => (
                        <div key={c.id} style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                          <SafeAvatar src={c.userPhoto} name={c.userName} size={32} fontSize={14} />
                          <div>
                            <span style={{ fontWeight: 600, fontSize: 14, color: theme.text }}>{c.userName}{c.userId && isDeveloper(c.userId) && <DevBadge uid={c.userId} />}</span>
                            <span style={{ fontSize: 14, color: theme.text, marginLeft: 6 }}>
                              {(c.text || "").split(/(@[\wа-яёА-ЯЁ]+)/gi).map((part, i) => /^@[\wа-яёА-ЯЁ]+$/i.test(part) ? (() => { const u = users.find((x) => x.username?.toLowerCase() === part.slice(1).toLowerCase()); return u ? <button key={i} type="button" className="btn-tap" onClick={() => setViewUser(u)} style={{ color: theme.acc, background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 600 }}>{part}</button> : part; })() : part)}
                            </span>
                          </div>
                        </div>
                      ))}
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <input value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Добавьте комментарий..." style={{ flex: 1, padding: "10px 14px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radiusLg, fontSize: 14, color: theme.text, outline: "none" }} />
                        <button type="button" className="btn-tap" onClick={() => addComment(p.id)} disabled={!newComment.trim() || commentSubmitting} style={{ padding: "10px 18px", background: theme.acc, color: "#fff", border: "none", borderRadius: theme.radius, fontWeight: 600, fontSize: 14, cursor: !newComment.trim() || commentSubmitting ? "not-allowed" : "pointer", opacity: !newComment.trim() || commentSubmitting ? 0.6 : 1 }}>{commentSubmitting ? "…" : "Отправить"}</button>
                      </div>
                    </div>
                  )}
                </div>
              ); });
                return (
                  <>
                    {result}
                    {!feedHashtagFilter && !feedSearchQuery.trim() && (
                      <FeedLoadMore
                        theme={theme}
                        loading={loadingMorePosts}
                        show
                        onLoadMore={async () => {
                          setLoadingMorePosts(true);
                          try {
                            const snap = await getDocs(query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(50), offset(postsOffset)));
                            const next = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
                            setPostsOlder((prev) => [...prev, ...next]);
                            setPostsOffset((prev) => prev + 50);
                          } catch (e) {
                            alert(e?.message || "Не удалось загрузить");
                          } finally {
                            setLoadingMorePosts(false);
                          }
                        }}
                      />
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {tab === "chats" && !currentChatUser && !currentGroup && !currentChannel && (
            <div key="tab-chats" data-animate="tab" style={{ padding: "12px 20px 16px", position: "relative", background: theme.bg }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", minHeight: 36, background: theme.input, borderRadius: 18, margin: "4px 0 10px", border: "1px solid " + theme.sep }}>
                <span style={{ color: theme.dim, display: "flex", alignItems: "center" }} aria-hidden>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
                </span>
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск"
                  style={{
                    flex: 1,
                    border: "none",
                    background: "transparent",
                    fontSize: 14,
                    color: theme.text,
                    outline: "none",
                  }}
                />
              </div>
              <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4, marginBottom: 8, scrollbarWidth: "none", msOverflowStyle: "none", scrollBehavior: "smooth" }}>
                {(["all", "personal", "groups", "channels"]).map((f) => {
                  const label = f === "all" ? "Все" : f === "personal" ? "Личные" : f === "groups" ? "Группы" : "Каналы";
                  const count = folderCounts[f];
                  const isActive = activeChatFolder === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      className="btn-tap"
                      onClick={(e) => {
                        setActiveChatFolder(f);
                        const btn = e.currentTarget;
                        requestAnimationFrame(() => {
                          btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
                        });
                      }}
                      style={{
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "10px 16px",
                        borderRadius: 22,
                        border: "none",
                        background: (dark ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.72)"),
                        backdropFilter: "blur(20px) saturate(150%)",
                        WebkitBackdropFilter: "blur(20px) saturate(150%)",
                        color: isActive ? theme.acc : theme.sub,
                        fontSize: 14,
                        fontWeight: isActive ? 600 : 500,
                        cursor: "pointer",
                        boxShadow: dark ? "0 2px 8px rgba(0,0,0,.2)" : "0 2px 8px rgba(0,0,0,.06)",
                        transition: "color 0.28s cubic-bezier(0.22, 1, 0.36, 1), transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background 0.28s ease, box-shadow 0.25s ease",
                        transform: isActive ? "scale(1.02)" : "scale(1)",
                      }}
                    >
                      <span>{label}</span>
                      <span style={{ minWidth: 22, height: 22, borderRadius: 11, background: (dark ? "rgba(255,255,255,.15)" : "rgba(0,0,0,.06)"), color: isActive ? theme.acc : theme.sub, fontSize: 12, fontWeight: 600, display: "inline-flex", alignItems: "center", justifyContent: "center", transition: "color 0.25s ease" }}>{count}</span>
                    </button>
                  );
                })}
              </div>
              {showArchived && !searchQuery.trim() && (
                <button type="button" className="btn-tap" onClick={() => setShowArchived(false)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", color: theme.acc, fontSize: 16, marginBottom: 8 }}>← Чаты</button>
              )}
              {!showArchived && archivedChatIds.length > 0 && !searchQuery.trim() && (
                <button type="button" className="btn-tap" onClick={() => { window.history.pushState(null, "", window.location.href); setShowArchived(true); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 0", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                  <div style={{ width: 52, height: 52, borderRadius: "50%", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", color: theme.sub }}><Icon name="folder" size={24} /></div>
                  <div style={{ flex: 1 }}><span style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>Архив</span><span style={{ marginLeft: 8, color: theme.sub, fontSize: 14 }}>({archivedChatIds.length})</span></div>
                  <span style={{ color: theme.dim }}>›</span>
                </button>
              )}
              {searchQuery.trim() ? (
                searchResults.length === 0 ? <p style={{ textAlign: "center", color: theme.dim, padding: 24 }}>Никого не найдено</p> : searchResults.map((u) => (
                  <button key={u.uid} type="button" className="btn-tap" onClick={() => setViewUser(u)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                    <SafeAvatar src={u.photoURL} name={u.displayName} size={48} fontSize={18} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</div>
                      <div style={{ fontSize: 14, color: theme.sub }}>@{u.username}</div>
                    </div>
                  </button>
                ))
              ) : (
                <div key={activeChatFolder} style={{ animation: "folderSlide 0.3s cubic-bezier(0.22, 1, 0.36, 1) forwards" }}>
              {chatsByFolder.length === 0 ? (
                users.length === 0 ? (
                  [1, 2, 3, 4].map((i) => (
                    <div key={"sk-chat-" + i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: "1px solid " + theme.sep }}>
                      <div style={{ width: 52, height: 52, borderRadius: "50%", background: theme.input }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ height: 14, width: "50%", borderRadius: 6, background: theme.input }} />
                        <div style={{ height: 12, width: "70%", borderRadius: 4, background: theme.input, marginTop: 8 }} />
                      </div>
                    </div>
                  ))
                ) : (
                <div style={{ textAlign: "center", padding: 48, color: theme.dim }}>
                  <div style={{ marginBottom: 8, color: theme.dim }}><Icon name={showArchived ? "folder" : "chat"} size={48} /></div>
                  <p style={{ fontWeight: 600, color: theme.sub }}>{showArchived ? "Нет чатов в архиве" : activeChatFolder === "all" ? "Нет чатов" : "Нет чатов в этой папке"}</p>
                  <p style={{ fontSize: 14, color: theme.dim, marginTop: 8 }}>{showArchived ? "Разархивируйте чат из списка" : "Нажмите кнопку написать или создайте группу из меню"}</p>
                </div>
                )
              ) : (
                chatsByFolder.map((u, rowIndex) => {
                  const isUser = u.type === "user";
                  const isGroup = u.type === "group";
                  const isChannel = u.type === "channel";
                  const chatKey = isUser ? u.uid : isGroup ? "group_" + u.id : "channel_" + u.id;
                  const openChat = () => {
                    setMarkUnreadChats((prev) => { const next = { ...prev }; delete next[chatKey]; return next; });
                    if (isUser) {
                      const us = users.find((x) => x.uid === u.uid) || u;
                      setCurrentChatUser(us);
                      setCurrentGroup(null);
                      setCurrentChannel(null);
                    } else if (isGroup) {
                      const g = groups.find((x) => x.id === u.id);
                      if (g) { setCurrentGroup(g); setCurrentChatUser(null); setCurrentChannel(null); }
                    } else if (isChannel) {
                      const c = channels.find((x) => x.id === u.id);
                      if (c) { setCurrentChannel(c); setCurrentChatUser(null); setCurrentGroup(null); }
                    }
                  };
                  const openRowMenu = (e) => { e.preventDefault(); setChatRowMenu({ chatKey, x: e.clientX, y: e.clientY }); };
                  const rowPad = Math.min(24, Math.max(8, Number(personalize.listItemPadding) || (chatListDensity === "compact" ? 10 : chatListDensity === "large" ? 18 : 14)));
                  const isUnread = markUnreadChats[chatKey];
                  return (
                    <div key={chatKey} className="list-item-in" style={{ display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.sep, position: "relative", animationDelay: `${rowIndex * 32}ms` }}>
                      {isUnread && <span style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", width: 8, height: 8, borderRadius: "50%", background: theme.acc }} title="Непрочитанно" />}
                      <button
                        type="button"
                        className="btn-tap"
                        onClick={openChat}
                        onContextMenu={openRowMenu}
                        style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, padding: rowPad + "px 0", paddingLeft: isUnread ? 24 : 12, background: "none", border: "none", cursor: "pointer", textAlign: "left", minWidth: 0 }}
                      >
                        {isUser ? (
                          <>
                            <div style={{ position: "relative" }}>
                              <SafeAvatar src={u.photoURL} name={u.displayName} size={52} fontSize={20} />
                              {isOnline(u.lastSeen) && <div style={{ position: "absolute", bottom: 2, right: 2, width: 12, height: 12, borderRadius: "50%", background: "#34c759", border: "2px solid " + theme.bg }} />}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ fontWeight: 600, fontSize: 16, color: theme.text, display: "inline-flex", alignItems: "center", gap: 4 }}>{(userDoc?.contactOverrides)?.[u.uid]?.name || u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}{pinnedUids.includes(u.uid) && <Icon name="pin" size={14} style={{ color: theme.sub }} />}</span>
                                <span style={{ fontSize: 13, color: theme.dim }}>{u.lastT ? ago(u.lastT) : ""}</span>
                              </div>
                              <p style={{ fontSize: 14, color: theme.dim, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{u.lastMsg}</p>
                            </div>
                          </>
                        ) : (
                          <>
                            <div style={{ width: 52, height: 52, borderRadius: "50%", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", color: theme.sub }}><Icon name={isGroup ? "users" : "megaphone"} size={24} /></div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>{u.name}</span>
                                <span style={{ fontSize: 13, color: theme.dim }}>{u.lastT ? ago(u.lastT) : ""}</span>
                              </div>
                              <p style={{ fontSize: 14, color: theme.dim, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{u.lastMsg || (isGroup ? "Группа" : "Канал")}</p>
                            </div>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
                </div>
              )}
              {chatRowMenu && (
                <>
                  <div role="presentation" style={{ position: "fixed", inset: 0, zIndex: 9998 }} onClick={() => setChatRowMenu(null)} />
                  <div style={{ position: "fixed", left: Math.min(chatRowMenu.x, window.innerWidth - 180), top: chatRowMenu.y, zIndex: 9999, background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: theme.radius, boxShadow: theme.shadow, border: "1px solid " + theme.glassCardBorder, overflow: "hidden", minWidth: 160 }}>
                    {!chatRowMenu.chatKey.startsWith("group_") && !chatRowMenu.chatKey.startsWith("channel_") && (
                      <button type="button" className="btn-tap" onClick={() => { setPinnedUids((p) => { const next = p.includes(chatRowMenu.chatKey) ? p.filter((x) => x !== chatRowMenu.chatKey) : [...p, chatRowMenu.chatKey]; lsSet("pn", JSON.stringify(next)); if (user?.uid) updateDoc(doc(db, "users", user.uid), { pinnedChats: next }).catch(() => {}); return next; }); setChatRowMenu(null); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}>{pinnedUids.includes(chatRowMenu.chatKey) ? "Открепить" : "Закрепить"}</button>
                    )}
                    <button type="button" className="btn-tap" onClick={() => { setFavoriteChatIds((prev) => prev.includes(chatRowMenu.chatKey) ? prev.filter((k) => k !== chatRowMenu.chatKey) : [...prev, chatRowMenu.chatKey]); saveAppSettings(); setChatRowMenu(null); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}>{favoriteChatIds.includes(chatRowMenu.chatKey) ? "★ Убрать из избранного" : "☆ В избранное"}</button>
                    <button type="button" className="btn-tap" onClick={() => { setMarkUnreadChats((prev) => ({ ...prev, [chatRowMenu.chatKey]: !prev[chatRowMenu.chatKey] })); setChatRowMenu(null); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}>{markUnreadChats[chatRowMenu.chatKey] ? "Снять отметку непрочитанного" : "Отметить непрочитанным"}</button>
                    <button type="button" className="btn-tap" onClick={() => { setArchivedChatIds((prev) => prev.includes(chatRowMenu.chatKey) ? prev.filter((k) => k !== chatRowMenu.chatKey) : [...prev, chatRowMenu.chatKey]); setChatRowMenu(null); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}>{archivedChatIds.includes(chatRowMenu.chatKey) ? "Разархивировать" : "Архивировать"}</button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* FAB «Новое сообщение» — как в Telegram */}
          {tab === "chats" && !currentChatUser && !currentGroup && !currentChannel && (
            <button type="button" className="btn-tap" onClick={() => { overlayOpenedAt.current = Date.now(); setNewMessageOpen(true); }} style={{ position: "fixed", bottom: "max(88px, calc(80px + env(safe-area-inset-bottom)))", right: 20, width: 56, height: 56, borderRadius: "50%", background: theme.acc, color: "#fff", border: "none", cursor: "pointer", boxShadow: "0 4px 12px rgba(0,122,255,.4)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }} aria-label="Новое сообщение"><Icon name="edit" size={26} style={{ color: "#fff" }} /></button>
          )}

          {tab === "store" && (
            <div key="tab-store" data-animate="tab" style={{ width: "100%", minHeight: "100%", display: "flex", flexDirection: "column", background: theme.bg }}>
              <nav style={{ flexShrink: 0, overflowX: "auto", padding: "8px 12px", gap: 6, display: "flex", borderBottom: "1px solid " + theme.sep, WebkitOverflowScrolling: "touch" }}>
                {(["main", "premium", "frames", "backgrounds", "names", "themes"]).map((s) => (
                  <button key={s} type="button" className="btn-tap" onClick={() => setStoreSection(s)} style={{ flexShrink: 0, padding: "8px 14px", borderRadius: 12, fontSize: 13, fontWeight: 700, background: storeSection === s ? theme.acc : theme.input, color: storeSection === s ? "#fff" : theme.text, border: "none", cursor: "pointer" }}>
                    {s === "main" ? "Главная" : s === "premium" ? "Premium" : s === "frames" ? "Рамки" : s === "backgrounds" ? "Фоны" : s === "names" ? "Стили" : "Темы"}
                  </button>
                ))}
              </nav>
              <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: 16, paddingBottom: "calc(24px + env(safe-area-inset-bottom))", minHeight: 0 }}>
                {storeSection === "main" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <button type="button" className="btn-tap" onClick={() => setStoreSection("premium")} style={{ padding: 20, background: "linear-gradient(135deg, #6366f1, #a855f7, #ec4899)", borderRadius: 20, color: "#fff", textAlign: "left", border: "none", cursor: "pointer", boxShadow: "0 8px 24px rgba(99,102,241,0.35)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}><Icon name="crown" size={28} /><span style={{ fontSize: 20, fontWeight: 900 }}>VOID Premium</span></div>
                      <p style={{ fontSize: 13, opacity: 0.95, marginBottom: 12 }}>Скидки до 50%, эксклюзивные темы и стили</p>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", background: "rgba(255,255,255,0.25)", borderRadius: 10, fontSize: 12, fontWeight: 800 }}>{userDoc?.isPremium ? "Управлять" : "Подключить"} <Icon name="chevronRight" size={12} /></span>
                    </button>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                      {[{ id: "frames", name: "Рамки", icon: "person", color: "#3b82f6" }, { id: "backgrounds", name: "Фоны", icon: "camera", color: "#10b981" }, { id: "names", name: "Стили", icon: "edit", color: "#f59e0b" }, { id: "themes", name: "Темы", icon: "settings", color: "#ec4899" }].map((cat) => (
                        <button key={cat.id} type="button" className="btn-tap" onClick={() => setStoreSection(cat.id)} style={{ padding: "18px 14px", background: theme.card, border: "1px solid " + theme.sep, borderRadius: 16, textAlign: "left", cursor: "pointer", color: theme.text }}>
                          <div style={{ marginBottom: 8, color: cat.color }}><Icon name={cat.icon} size={26} /></div>
                          <div style={{ fontWeight: 800, fontSize: 15 }}>{cat.name}</div>
                        </button>
                      ))}
                    </div>
                    {!userDoc?.isPremium && (
                      <div style={{ padding: 14, background: theme.acc + "18", borderRadius: 14, border: "1px solid " + theme.acc + "30", display: "flex", alignItems: "center", gap: 12 }}>
                        <Icon name="star" size={22} style={{ color: theme.acc, flexShrink: 0 }} />
                        <span style={{ fontSize: 13, color: theme.text, fontWeight: 500 }}>Premium даёт скидки и эксклюзивные товары.</span>
                      </div>
                    )}
                  </div>
                )}
                {storeSection === "premium" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <div style={{ textAlign: "center", padding: "16px 0" }}>
                      <div style={{ width: 72, height: 72, margin: "0 auto 16px", background: "linear-gradient(135deg, #6366f1, #a855f7)", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="crown" size={40} style={{ color: "#fff" }} /></div>
                      <h2 style={{ fontSize: 22, fontWeight: 900, color: theme.text, marginBottom: 6 }}>VOID Premium</h2>
                      <p style={{ color: theme.sub, fontSize: 14, lineHeight: 1.5, maxWidth: 300, margin: "0 auto 20px" }}>Эксклюзивный статус, скидки и особые стили.</p>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {[{ t: "Бейдж в профиле", i: "unread", c: "#3b82f6" }, { t: "Скидки до 50%", i: "chart", c: "#10b981" }, { t: "Премиум-стили ников", i: "edit", c: "#f59e0b" }, { t: "Эксклюзивные темы", i: "settings", c: "#ec4899" }].map((b, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: theme.card, borderRadius: 14, border: "1px solid " + theme.sep }}>
                          <div style={{ width: 36, height: 36, borderRadius: 10, background: b.c + "20", display: "flex", alignItems: "center", justifyContent: "center", color: b.c }}><Icon name={b.i} size={18} /></div>
                          <span style={{ fontWeight: 700, fontSize: 14, color: theme.text }}>{b.t}</span>
                        </div>
                      ))}
                    </div>
                    <button type="button" className="btn-tap" onClick={togglePremium} style={{ width: "100%", padding: 16, background: "linear-gradient(135deg, #6366f1, #a855f7)", color: "#fff", border: "none", borderRadius: 14, fontWeight: 800, fontSize: 15, cursor: "pointer" }}>
                      {userDoc?.isPremium ? "Подписка активна" : `Подключить за ${STORE_ITEMS.premium.price}₽/мес`}
                    </button>
                  </div>
                )}
                {(storeSection === "frames" || storeSection === "backgrounds" || storeSection === "names" || storeSection === "themes") && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    {getStoreItemsBySection(storeSection).map((item) => {
                      const isOwned = userDoc?.ownedItems?.includes(item.id);
                      const isUsing = (storeSection === "frames" && userDoc?.avatarFrame === item.id) || (storeSection === "backgrounds" && userDoc?.profileBackground === item.url) || (storeSection === "names" && ((item.font && userDoc?.nameStyle?.font === item.font) || (item.gradient && userDoc?.nameStyle?.gradient) || (item.rainbow && userDoc?.nameStyle?.rainbow) || (item.glow && userDoc?.nameStyle?.glow) || (item.shadow && userDoc?.nameStyle?.shadow) || (item.color && userDoc?.nameStyle?.color === item.color))) || (storeSection === "themes" && userDoc?.appTheme === item.id);
                      const price = userDoc?.isPremium ? item.pricePremium : item.price;
                      const hasDiscount = !userDoc?.isPremium && item.pricePremium < item.price;
                      return (
                        <div key={item.id} style={{ background: theme.card, border: "2px solid " + (isUsing ? theme.acc : theme.sep), borderRadius: 16, overflow: "hidden", transition: "border-color 0.2s", boxShadow: isUsing ? "0 4px 16px " + theme.acc + "30" : "none" }}>
                          <button type="button" className="btn-tap" onClick={() => setStorePreview({ section: storeSection, item })} style={{ width: "100%", aspectRatio: "1", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", minHeight: 100, border: "none", cursor: "pointer", padding: 0 }}>
                            {storeSection === "frames" && <SafeAvatar src={userDoc?.photoURL} name={userDoc?.displayName} size={64} fontSize={24} frame={item.id} />}
                            {storeSection === "backgrounds" && <div style={{ width: "100%", height: "100%", background: item.url }} />}
                            {storeSection === "names" && <div style={{ padding: 8, textAlign: "center", ...getNameStyleStyles(item, theme.text), fontSize: 14 }}>{userDoc?.displayName || "Имя"}</div>}
                            {storeSection === "themes" && <div style={{ width: "100%", height: "100%", background: item.colors?.bg || "#000", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><div style={{ width: 40, height: 8, borderRadius: 4, background: item.colors?.acc || theme.acc }} /><div style={{ width: 28, height: 6, borderRadius: 3, background: item.colors?.sub || theme.sub, opacity: 0.8 }} /></div>}
                            {hasDiscount && <span style={{ position: "absolute", top: 6, left: 6, background: "#e53935", color: "#fff", fontSize: 10, fontWeight: 800, padding: "2px 6px", borderRadius: 6 }}>-{Math.round((1 - item.pricePremium / item.price) * 100)}%</span>}
                            {isUsing && <span style={{ position: "absolute", top: 6, right: 6, background: theme.acc, color: "#fff", width: 20, height: 20, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={10} /></span>}
                            <span style={{ position: "absolute", bottom: 6, left: "50%", transform: "translateX(-50%)", background: "rgba(0,0,0,0.6)", color: "#fff", fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 8 }}>Предпросмотр</span>
                          </button>
                          <div style={{ padding: "10px 12px" }}>
                            <div style={{ fontWeight: 800, fontSize: 13, color: theme.text, marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</div>
                            <div style={{ fontSize: 12, color: theme.sub, marginBottom: 10 }}>{isOwned ? <span style={{ color: theme.acc, fontWeight: 700 }}>У вас есть</span> : <><span style={{ color: theme.text, fontWeight: 700 }}>{price}₽</span>{userDoc?.isPremium && item.pricePremium < item.price && <span style={{ marginLeft: 4, textDecoration: "line-through", opacity: 0.6 }}>{item.price}₽</span>}</>}</div>
                            <button type="button" className="btn-tap" onClick={() => buyItem(item)} style={{ width: "100%", padding: 10, borderRadius: 10, fontSize: 13, fontWeight: 800, border: "none", cursor: "pointer", background: isUsing ? theme.sep : (isOwned ? theme.input : theme.acc), color: isUsing ? theme.sub : (isOwned ? theme.text : "#fff") }}>{isUsing ? "Активно" : isOwned ? "Выбрать" : "Купить"}</button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* Модалка предпросмотра: как будет выглядеть после покупки */}
                {storePreview && (
                  <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 10030, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={() => setStorePreview(null)}>
                    <div style={{ width: "100%", maxWidth: 360, background: theme.bg, borderRadius: 20, overflow: "hidden", boxShadow: "0 20px 50px rgba(0,0,0,0.3)", border: "1px solid " + theme.sep }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ padding: "16px 20px", borderBottom: "1px solid " + theme.sep, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <h3 style={{ fontSize: 16, fontWeight: 800, color: theme.text }}>Как будет выглядеть</h3>
                        <button type="button" className="btn-tap" onClick={() => setStorePreview(null)} style={{ background: "none", border: "none", color: theme.sub, cursor: "pointer", padding: 4, fontSize: 24, lineHeight: 1 }} aria-label="Закрыть">×</button>
                      </div>
                      <div style={{ padding: 24, minHeight: 200, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: storePreview.section === "themes" ? (storePreview.item.colors?.bg || theme.bg) : theme.input, borderRadius: "0 0 20px 20px" }}>
                        {storePreview.section === "frames" && (
                          <>
                            <p style={{ fontSize: 12, color: theme.sub, marginBottom: 12 }}>Аватар в профиле и в чатах</p>
                            <SafeAvatar src={userDoc?.photoURL} name={userDoc?.displayName} size={120} fontSize={40} frame={storePreview.item.id} />
                          </>
                        )}
                        {storePreview.section === "backgrounds" && (
                          <>
                            <p style={{ fontSize: 12, color: theme.sub, marginBottom: 12 }}>Фон вашего профиля</p>
                            <div style={{ width: "100%", maxWidth: 280, aspectRatio: "3/4", borderRadius: 16, background: storePreview.item.url, overflow: "hidden", boxShadow: "0 8px 24px rgba(0,0,0,0.2)" }}>
                              <div style={{ padding: 20, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.4) 100%)" }}>
                                <SafeAvatar src={userDoc?.photoURL} name={userDoc?.displayName} size={72} fontSize={28} />
                                <div style={{ marginTop: 8, color: "#fff", fontWeight: 700, fontSize: 16, textShadow: "0 1px 3px rgba(0,0,0,0.5)" }}>{userDoc?.displayName || "Имя"}</div>
                              </div>
                            </div>
                          </>
                        )}
                        {storePreview.section === "names" && (
                          <>
                            <p style={{ fontSize: 12, color: theme.sub, marginBottom: 12 }}>Имя в профиле и в чатах</p>
                            <div style={{ padding: "16px 24px", borderRadius: 12, background: theme.card, border: "1px solid " + theme.sep }}>
                              <span style={{ fontSize: 22, fontWeight: 700, ...getNameStyleStyles(storePreview.item, theme.text) }}>{userDoc?.displayName || "Ваше имя"}</span>
                            </div>
                          </>
                        )}
                        {storePreview.section === "themes" && (
                          <>
                            <p style={{ fontSize: 12, color: theme.sub, marginBottom: 12 }}>Общий вид приложения</p>
                            <div style={{ width: "100%", maxWidth: 260, padding: 16, borderRadius: 12, background: storePreview.item.colors?.card || theme.card, border: "1px solid " + (storePreview.item.colors?.sub || theme.sub) }}>
                              <div style={{ height: 8, borderRadius: 4, background: storePreview.item.colors?.acc || theme.acc, marginBottom: 12, width: "60%" }} />
                              <div style={{ height: 6, borderRadius: 3, background: storePreview.item.colors?.sub || theme.sub, opacity: 0.8, marginBottom: 8, width: "90%" }} />
                              <div style={{ height: 6, borderRadius: 3, background: storePreview.item.colors?.sub || theme.sub, opacity: 0.6, width: "70%" }} />
                            </div>
                          </>
                        )}
                      </div>
                      <div style={{ padding: 16, display: "flex", gap: 10 }}>
                        <button type="button" className="btn-tap" onClick={() => setStorePreview(null)} style={{ flex: 1, padding: 12, background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, color: theme.text, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Закрыть</button>
                        <button type="button" className="btn-tap" onClick={() => { buyItem(storePreview.item); setStorePreview(null); }} style={{ flex: 1, padding: 12, background: theme.acc, border: "none", borderRadius: 12, color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Купить</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          {tab === "profile" && userDoc && (
            <div key="tab-profile" data-animate="tab" style={{ width: "100%", minHeight: "100%", background: userDoc.profileBackground || "transparent" }}>
            <div style={{ padding: "0 0 24px", paddingBottom: 24 }}>
              <div style={{ padding: 24, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
                <div style={{ marginBottom: 16, position: "relative" }}>
                  <SafeAvatar src={userDoc.photoURL} name={userDoc.displayName} size={88} fontSize={32} frame={userDoc.avatarFrame} />
                  {userDoc.isPremium && <div style={{ position: "absolute", bottom: -4, right: -4, background: theme.acc, borderRadius: "50%", width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid " + theme.bg, fontSize: 12, zIndex: 1 }}>💎</div>}
                </div>
                <h2 style={{ 
                  fontSize: 22, 
                  margin: 0,
                  ...getNameStyleStyles(userDoc.nameStyle, theme.text)
                }}>
                  {userDoc.displayName}{userDoc.isPremium && <span style={{ marginLeft: 4, fontSize: 18, WebkitTextFillColor: "initial", background: "none" }}>💎</span>}{isDeveloper(user?.uid, (user)?.email) && <DevBadge uid={user?.uid ?? ""} isMain={isMainDeveloper(user)} />}
                </h2>
                <p style={{ color: theme.sub, fontSize: 15, marginTop: 4 }}>@{userDoc.username}</p>
                {userDoc.bio && <p style={{ color: theme.sub, fontSize: 14, marginTop: 8 }}>{userDoc.bio}</p>}
                <div style={{ display: "flex", justifyContent: "center", gap: 24, marginTop: 20 }}>
                  <div style={{ textAlign: "center", cursor: "pointer" }}><span style={{ display: "block", fontWeight: 700, fontSize: 18, color: theme.text }}>{[...posts, ...postsOlder].filter((p) => p.userId === user?.uid).length}</span><span style={{ fontSize: 13, color: theme.sub }}>публикаций</span></div>
                  <button type="button" className="btn-tap" style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "center" }} onClick={() => setFollowListOpen({ type: "followers", user: userDoc })}><span style={{ display: "block", fontWeight: 700, fontSize: 18, color: theme.text }}>{userDoc.followerIds?.length ?? 0}</span><span style={{ fontSize: 13, color: theme.sub }}>подписчиков</span></button>
                  <button type="button" className="btn-tap" style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "center" }} onClick={() => setFollowListOpen({ type: "following", user: userDoc })}><span style={{ display: "block", fontWeight: 700, fontSize: 18, color: theme.text }}>{userDoc.followingIds?.length ?? 0}</span><span style={{ fontSize: 13, color: theme.sub }}>подписок</span></button>
                </div>
                <button type="button" className="btn-tap" onClick={() => { overlayOpenedAt.current = Date.now(); setEditProfileOpen(true); }} style={{ marginTop: 16, padding: "10px 20px", background: theme.input, border: "none", borderRadius: 12, color: theme.text, fontSize: 15, cursor: "pointer" }}>Редактировать профиль</button>
                <button type="button" className="btn-tap" onClick={openStore} style={{ marginTop: 10, padding: "12px 20px", width: "100%", maxWidth: 280, background: "linear-gradient(135deg, #6366f1, #a855f7)", border: "none", borderRadius: 12, color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><Icon name="cart" size={20} /> Магазин VOID</button>
              </div>
              <div style={{ marginTop: 24, borderTop: "1px solid " + theme.sep, paddingTop: 16 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600, color: theme.text, marginBottom: 12, padding: "0 20px" }}>Публикации</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 2, padding: "0 20px 24px" }}>
                  {sortByDate([...posts, ...postsOlder].filter((p) => p.userId === user?.uid)).map((p) => (
                    <button key={p.id} type="button" className="btn-tap" style={{ aspectRatio: "1", padding: 0, border: "none", background: "none", cursor: "pointer", overflow: "hidden" }}>
                      {p.image ? <img src={p.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : <div style={{ width: "100%", height: "100%", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", color: theme.sub }}><Icon name="post" size={28} /></div>}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            </div>
          )}
        </main>

        {/* Bottom nav — скрыта при открытом меню/диалоге/ошибке, чтобы нельзя было переключать вкладки */}
        {!currentChatUser && !currentGroup && !currentChannel && !anyModalOrOverlayOpen && (
          <nav style={{ position: "fixed", bottom: "max(10px, env(safe-area-inset-bottom))", left: "50%", transform: "translateX(-50%)", maxWidth: "min(400px, calc(100% - 28px))", width: "100%", background: isGlass ? theme.glassPillBg : (dark ? "rgba(50,50,52,.72)" : "rgba(255,255,255,.78)"), backdropFilter: isGlass ? theme.glassPillBlur : "blur(40px) saturate(150%)", WebkitBackdropFilter: isGlass ? theme.glassPillBlur : "blur(40px) saturate(150%)", borderRadius: 18, border: isGlass ? "1px solid " + theme.glassPillBorder : "none", display: "flex", alignItems: "stretch", justifyContent: "space-around", padding: "3px 5px", minHeight: 36, zIndex: 10002, boxShadow: dark ? "0 2px 16px rgba(0,0,0,.2)" : "0 2px 16px rgba(0,0,0,.06)" }}>
            {(["feed", "chats", "profile"]).map((k) => {
              const isActive = tab === k;
              return (
                <button
                  key={k}
                  type="button"
                  className="btn-tap"
                  onClick={() => {
                    startTransition(() => {
                      if (settingsOpen) { setSettingsOpen(false); setSettingsSection(null); }
                      if (overlayMinimized === "settings") setOverlayMinimized(null);
                      if (k === "store") {
                        tabBeforeStoreRef.current = tab === "store" ? tabBeforeStoreRef.current : (tab);
                        storeOpenedAtRef.current = Date.now();
                        try { window.history.pushState({ tab: "store" }, "", window.location.href); } catch (_) {}
                      }
                      setTab(k);
                      if (k === "chats") { lsSet("lr", String(Date.now())); setUnreadCount(0); }
                    });
                  }}
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 1,
                    background: isActive ? (dark ? "rgba(255,255,255,.28)" : (isGlass ? "rgba(255,255,255,.55)" : "#fff")) : (dark ? "rgba(255,255,255,.06)" : (isGlass ? "rgba(255,255,255,.2)" : "rgba(255,255,255,.25)")),
                    border: "none",
                    borderRadius: 12,
                    padding: isActive ? "4px 6px" : "3px 5px",
                    cursor: "pointer",
                    position: "relative",
                    boxShadow: isActive ? (dark ? "0 2px 12px rgba(0,0,0,.28)" : "0 2px 12px rgba(0,0,0,.1)") : "none",
                    transform: isActive ? "translateY(-1px) scale(1.02)" : "translateY(0) scale(1)",
                    willChange: isActive ? "transform, background, box-shadow" : "auto",
                    transition: "background 240ms cubic-bezier(0.2,0.8,0.2,1), box-shadow 240ms cubic-bezier(0.2,0.8,0.2,1), padding 240ms cubic-bezier(0.2,0.8,0.2,1), transform 240ms cubic-bezier(0.2,0.8,0.2,1)",
                    margin: "0 1px",
                  }}
                >
                  <span style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, color: isActive ? theme.acc : (dark ? "rgba(255,255,255,.7)" : "#3a3a3c") }}>
                    {k === "feed" && <Icon name="home" size={18} style={{ color: "inherit" }} />}
                    {k === "chats" && (
                      <>
                        <Icon name="chat" size={18} style={{ color: "inherit" }} />
                        {unreadCount > 0 && (
                          <span style={{ position: "absolute", top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, background: "#ef4444", color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px", border: "2px solid " + (dark ? "rgba(60,60,60,.35)" : "rgba(255,255,255,.4)") }}>{unreadCount > 99 ? "99+" : unreadCount}</span>
                        )}
                      </>
                    )}
                    {k === "profile" && <Icon name="person" size={18} style={{ color: "inherit" }} />}
                    {k === "store" && <Icon name="cart" size={18} style={{ color: "inherit" }} />}
                  </span>
                  <span style={{ fontSize: 9, fontWeight: 500, color: isActive ? theme.acc : (dark ? "rgba(255,255,255,.75)" : "#3a3a3c") }}>{k === "feed" ? "Новости" : k === "chats" ? "Сообщения" : k === "profile" ? "Профиль" : "Магазин"}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Список подписчиков / подписок */}
        {followListOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10006, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto" }} data-backdrop onClick={(e) => { if (e.target === e.currentTarget) setFollowListOpen(null); }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 20, margin: 12, maxHeight: "calc(100dvh - 24px)" }} onClick={(e) => e.stopPropagation()}>
              <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg }}>
                <button type="button" className="btn-tap" onClick={() => setFollowListOpen(null)} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
                <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>{followListOpen.type === "followers" ? "Подписчики" : "Подписки"}</h1>
              </header>
              <main style={{ flex: 1, overflowY: "auto", padding: 16 }}>
                {((followListOpen.type === "followers" ? followListOpen.user.followerIds : followListOpen.user.followingIds) || []).length === 0 ? (
                  <p style={{ textAlign: "center", color: theme.sub, padding: 24 }}>{followListOpen.type === "followers" ? "Нет подписчиков" : "Нет подписок"}</p>
                ) : (
                  (followListOpen.type === "followers" ? followListOpen.user.followerIds : followListOpen.user.followingIds).map((uid) => {
                    const u = users.find((x) => x.uid === uid) || ({ uid, displayName: "Пользователь", username: "", photoURL: "" });
                    return (
                      <button key={uid} type="button" className="btn-tap" onClick={() => { setViewUser(u); setFollowListOpen(null); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                        <img src={u.photoURL || ""} alt="" style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover" }} />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</div>
                          {u.username && <div style={{ fontSize: 14, color: theme.sub }}>@{u.username}</div>}
                        </div>
                      </button>
                    );
                  })
                )}
              </main>
            </div>
          </div>
        )}

        {/* Экран уведомлений */}
        {notificationsOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10006, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto" }} data-backdrop data-closing={notifsClosing} onClick={(e) => { if (e.target === e.currentTarget) closeNotifs(); }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", background: theme.glassCard, margin: 12, borderRadius: 20, border: "1px solid " + theme.glassCardBorder }} data-animate="modal" onClick={(e) => e.stopPropagation()}>
              <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg }}>
                <button type="button" className="btn-tap" onClick={closeNotifs} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
                <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>Уведомления</h1>
              </header>
              <main style={{ flex: 1, overflowY: "auto", padding: 8 }}>
                {notifications.length === 0 ? (
                  <p style={{ textAlign: "center", color: theme.sub, padding: 32 }}>Нет уведомлений</p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className="btn-tap"
                      onClick={async () => {
                        if (!n.read) await updateDoc(doc(db, "notifications", n.id), { read: true }).catch(() => {});
                        closeNotifs();
                        if (n.chatId) {
                          if (n.chatId.startsWith("group_")) {
                            const g = groups.find((x) => x.id === n.chatId.slice(6));
                            if (g) { setCurrentGroup(g); setCurrentChatUser(null); setCurrentChannel(null); setTab("chats"); }
                          } else if (n.chatId.startsWith("channel_")) {
                            const c = channels.find((x) => x.id === n.chatId.slice(8));
                            if (c) { setCurrentChannel(c); setCurrentChatUser(null); setCurrentGroup(null); setTab("chats"); }
                          } else {
                            const otherId = n.chatId.split("_").find((id) => id !== user?.uid);
                            const u = otherId ? users.find((x) => x.uid === otherId) : null;
                            if (u) { setCurrentChatUser(u); setCurrentGroup(null); setCurrentChannel(null); setTab("chats"); }
                          }
                        }
                        if (n.fromUserId && !n.chatId) {
                          const u = users.find((x) => x.uid === n.fromUserId);
                          if (u) setViewUser(u);
                        }
                      }}
                      style={{ width: "100%", display: "flex", alignItems: "flex-start", gap: 12, padding: "14px 16px", background: n.read ? "none" : (dark ? "rgba(255,255,255,.06)" : "rgba(0,122,255,.08)"), border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 15, color: theme.text }}>{n.title}</div>
                        {n.body && <div style={{ fontSize: 14, color: theme.sub, marginTop: 2 }}>{n.body}</div>}
                        <div style={{ fontSize: 12, color: theme.dim, marginTop: 4 }}>{n.createdAt && typeof (n.createdAt).toDate === "function" ? ago(n.createdAt) : ""}</div>
                      </div>
                    </button>
                  ))
                )}
              </main>
            </div>
          </div>
        )}

        {/* Глобальный поиск людей */}
        {globalSearchOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10006, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto" }} data-backdrop data-closing={searchClosing} onClick={(e) => { if (e.target === e.currentTarget) closeSearch(); }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", background: theme.glassCard, margin: 12, borderRadius: 20, border: "1px solid " + theme.glassCardBorder }} data-animate="modal" onClick={(e) => e.stopPropagation()}>
              <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg }}>
                <button type="button" className="btn-tap" onClick={closeSearch} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer" }}>‹</button>
                <input value={globalSearchQuery} onChange={(e) => setGlobalSearchQuery(e.target.value)} placeholder="Поиск по имени или @username" style={{ flex: 1, padding: "10px 14px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 16, color: theme.text, outline: "none" }} />
              </header>
              <main style={{ flex: 1, overflowY: "auto", padding: 8 }}>
                {globalSearchQuery.trim().length < 2 ? (
                  <p style={{ textAlign: "center", color: theme.sub, padding: 24 }}>Введите минимум 2 символа</p>
                ) : (() => {
                  const q = globalSearchQuery.trim().toLowerCase();
                  const list = users.filter((u) => u.uid && u.uid !== user?.uid && !blockedUids.includes(u.uid) && (u.username?.toLowerCase().includes(q) || (u.displayName || "").toLowerCase().includes(q)));
                  return list.length === 0 ? <p style={{ textAlign: "center", color: theme.sub, padding: 24 }}>Никого не найдено</p> : list.map((u) => (
                    <div key={u.uid} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", borderBottom: "1px solid " + theme.sep }}>
                      <button type="button" className="btn-tap" onClick={() => { setViewUser(u); closeSearch(); }} style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, background: "none", border: "none", cursor: "pointer", textAlign: "left", minWidth: 0 }}>
                        <img src={u.photoURL || ""} alt="" style={{ width: 48, height: 48, borderRadius: "50%", objectFit: "cover" }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>{u.displayName || "Без имени"}{isDeveloper(u.uid, (u).email) && <DevBadge uid={u.uid} />}</div>
                          <div style={{ fontSize: 14, color: theme.sub }}>{u.username ? `@${u.username}` : "—"}</div>
                        </div>
                      </button>
                      <button type="button" className="btn-tap" onClick={() => { setCurrentChatUser(u); closeSearch(); setTab("chats"); }} style={{ padding: "10px 16px", background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>Написать</button>
                    </div>
                  ));
                })()}
              </main>
            </div>
          </div>
        )}

        {/* Создать группу */}
        {createGroupOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", alignItems: "stretch" }} data-backdrop data-animate="modal" onClick={(e) => { if (e.target === e.currentTarget) { setCreateGroupOpen(false); setGroupName(""); setGroupSelectedIds([]); } }} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) { setCreateGroupOpen(false); setGroupName(""); setGroupSelectedIds([]); } }}>
            <div style={{ maxWidth: 500, margin: "0 auto", width: "100%", flex: 1, display: "flex", flexDirection: "column" }} onClick={(e) => e.stopPropagation()}>
            <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder }}>
              <button type="button" className="btn-tap" onClick={() => { setCreateGroupOpen(false); setGroupName(""); setGroupSelectedIds([]); }} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
              <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>Новая группа</h1>
            </header>
            <main style={{ flex: 1, overflowY: "auto", padding: 16 }}>
              <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Название группы" style={{ width: "100%", padding: "12px 16px", background: theme.glassInputBg, border: "1px solid " + theme.glassInputBorder, borderRadius: 12, fontSize: 16, color: theme.text, marginBottom: 16 }} />
              <p style={{ fontSize: 13, color: theme.sub, marginBottom: 8 }}>Добавьте участников</p>
              {users.filter((u) => u.uid && u.uid !== user?.uid && !blockedUids.includes(u.uid)).map((u) => (
                <label key={u.uid} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid " + theme.sep, cursor: "pointer" }}>
                  <input type="checkbox" checked={groupSelectedIds.includes(u.uid)} onChange={(e) => setGroupSelectedIds((prev) => e.target.checked ? [...prev, u.uid] : prev.filter((id) => id !== u.uid))} />
                  <img src={u.photoURL || ""} alt="" style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover" }} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>{u.displayName || "Без имени"}{isDeveloper(u.uid, (u).email) && <DevBadge uid={u.uid} />}</div>
                    <div style={{ fontSize: 14, color: theme.sub }}>{u.username ? `@${u.username}` : "—"}</div>
                  </div>
                </label>
              ))}
              <button type="button" className="btn-tap" onClick={doCreateGroup} disabled={!groupName.trim() || groupSelectedIds.length === 0 || groupCreating} style={{ width: "100%", marginTop: 20, padding: 14, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontWeight: 600, fontSize: 16, cursor: "pointer", opacity: (!groupName.trim() || groupSelectedIds.length === 0 || groupCreating) ? 0.6 : 1 }}>{groupCreating ? "…" : "Создать группу"}</button>
            </main>
            </div>
          </div>
        )}

        {/* Создать канал */}
        {createChannelOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto" }} data-backdrop data-animate="modal" onClick={(e) => { if (e.target === e.currentTarget) { setCreateChannelOpen(false); setChannelName(""); setChannelDesc(""); } }} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) { setCreateChannelOpen(false); setChannelName(""); setChannelDesc(""); } }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }} onClick={(e) => e.stopPropagation()}>
            <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder }}>
              <button type="button" className="btn-tap" onClick={() => { setCreateChannelOpen(false); setChannelName(""); setChannelDesc(""); }} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
              <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>Новый канал</h1>
            </header>
            <main style={{ flex: 1, overflowY: "auto", padding: 16 }}>
              <input value={channelName} onChange={(e) => setChannelName(e.target.value)} placeholder="Название канала" style={{ width: "100%", padding: "12px 16px", background: theme.glassInputBg, border: "1px solid " + theme.glassInputBorder, borderRadius: 12, fontSize: 16, color: theme.text, marginBottom: 12 }} />
              <textarea value={channelDesc} onChange={(e) => setChannelDesc(e.target.value)} placeholder="Описание (необязательно)" rows={2} style={{ width: "100%", padding: "12px 16px", background: theme.glassInputBg, border: "1px solid " + theme.glassInputBorder, borderRadius: 12, fontSize: 16, color: theme.text, resize: "none", marginBottom: 20 }} />
              <button type="button" className="btn-tap" onClick={doCreateChannel} disabled={!channelName.trim() || channelCreating} style={{ width: "100%", padding: 14, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontWeight: 600, fontSize: 16, cursor: "pointer", opacity: (!channelName.trim() || channelCreating) ? 0.6 : 1 }}>{channelCreating ? "…" : "Создать канал"}</button>
            </main>
            </div>
          </div>
        )}

        {/* Оверлей «Скоро» только для Звонков */}
        {comingSoon && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }} onClick={(e) => closeIfSafe(() => setComingSoon(null), e)} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) setComingSoon(null); }}>
            <div style={{ width: "100%", maxWidth: 320, background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 20, padding: 24, textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
              <p style={{ fontSize: 18, fontWeight: 600, color: theme.text, marginBottom: 8 }}>
                {comingSoon === "group" && "Создать группу"}
                {comingSoon === "channel" && "Создать канал"}
                {comingSoon === "calls" && "Звонки"}
              </p>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 20 }}>
                {comingSoon === "calls" ? "В этой версии звонки недоступны." : "Скоро будет доступно в обновлении."}
              </p>
              <button type="button" className="btn-tap" onClick={() => setComingSoon(null)} style={{ width: "100%", padding: 14, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontWeight: 600, fontSize: 16, cursor: "pointer" }}>Закрыть</button>
            </div>
          </div>
        )}

        {/* Избранное — сохранённые посты */}
        {savedOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", alignItems: "stretch" }} data-backdrop data-animate="modal" onClick={(e) => { if (e.target === e.currentTarget) setSavedOpen(false); }} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) setSavedOpen(false); }}>
            <div style={{ maxWidth: 500, margin: "0 auto", width: "100%", flex: 1, display: "flex", flexDirection: "column" }} onClick={(e) => e.stopPropagation()}>
            <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder }}>
              <button type="button" className="btn-tap" onClick={() => setSavedOpen(false)} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
              <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>Избранное</h1>
            </header>
            <main style={{ flex: 1, overflowY: "auto", padding: 16 }}>
              {[...posts, ...postsOlder].filter((p) => savedPostIds.includes(p.id)).length === 0 ? (
                <p style={{ color: theme.sub, fontSize: 15, textAlign: "center", marginTop: 24 }}>Нет сохранённых постов</p>
              ) : (
                [...posts, ...postsOlder].filter((p) => savedPostIds.includes(p.id)).map((p) => (
                  <div key={p.id} style={{ marginBottom: 16, padding: 16, background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 16 }}>
                    <button type="button" className="btn-tap" onClick={() => setViewUser(users.find((u) => u.uid === p.userId))} style={{ display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", cursor: "pointer", width: "100%", textAlign: "left", marginBottom: 8 }}>
                      <img src={p.userPhoto || ""} alt="" style={{ width: 40, height: 40, borderRadius: "50%", objectFit: "cover" }} />
                      <span style={{ fontWeight: 700, fontSize: 15, color: theme.text }}>{p.userName}{p.userId && isDeveloper(p.userId) && <DevBadge uid={p.userId} />}</span>
                    </button>
                    {p.image && <img src={p.image} alt="" style={{ width: "100%", borderRadius: 12, marginBottom: 8 }} />}
                    <p style={{ color: theme.text, fontSize: 15, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{p.text}</p>
                    <button type="button" className="btn-tap" onClick={() => toggleSave(p.id)} style={{ marginTop: 8, padding: "6px 12px", background: theme.input, border: "none", borderRadius: 8, color: theme.sub, fontSize: 13, cursor: "pointer" }}>Убрать из избранного</button>
                  </div>
                ))
              )}
            </main>
            </div>
          </div>
        )}

        {/* Новое сообщение — как в Telegram: выбор контакта / группа / канал */}
        {newMessageOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", alignItems: "stretch" }} data-backdrop data-animate="sheet" onClick={(e) => { if (e.target === e.currentTarget) setNewMessageOpen(false); }} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) setNewMessageOpen(false); }}>
            <div style={{ maxWidth: 500, margin: "0 auto", width: "100%", flex: 1, display: "flex", flexDirection: "column" }} onClick={(e) => e.stopPropagation()}>
            <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder }}>
              <button type="button" className="btn-tap" onClick={() => setNewMessageOpen(false)} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
              <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>Новое сообщение</h1>
            </header>
            <div style={{ padding: "12px 16px", borderBottom: "1px solid " + theme.glassCardBorder }}>
              <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Поиск контактов" style={{ width: "100%", padding: "12px 16px", background: theme.glassInputBg, border: "1px solid " + theme.glassInputBorder, borderRadius: theme.radiusLg, fontSize: 16, color: theme.text, outline: "none" }} />
            </div>
            <div style={{ flex: 1, overflowY: "auto", paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
              <button type="button" className="btn-tap" onClick={() => { setNewMessageOpen(false); setCreateGroupOpen(true); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span style={{ width: 40, height: 40, borderRadius: "50%", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="users" size={20} /></span>Создать группу</button>
              <button type="button" className="btn-tap" onClick={() => { setNewMessageOpen(false); setCreateChannelOpen(true); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span style={{ width: 40, height: 40, borderRadius: "50%", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="megaphone" size={20} /></span>Создать канал</button>
              {(searchQuery.trim() ? searchResults : [...users.filter((u) => u.uid && u.uid !== user?.uid && !blockedUids.includes(u.uid))].sort((a, b) => contactsSort === "name" ? (a.displayName || "").localeCompare(b.displayName || "") : 0)).map((u) => (
                <button key={u.uid} type="button" className="btn-tap" onClick={() => { setCurrentChatUser(u); setNewMessageOpen(false); setSearchQuery(""); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                  <img src={u.photoURL || ""} alt="" style={{ width: 48, height: 48, borderRadius: "50%", objectFit: "cover" }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 16, color: theme.text }}>{u.displayName || "Без имени"}{isDeveloper(u.uid, (u).email) && <DevBadge uid={u.uid} />}</div>
                    <div style={{ fontSize: 14, color: theme.sub }}>{u.username ? `@${u.username}` : "—"}</div>
                  </div>
                </button>
              ))}
              {searchQuery.trim() && searchResults.length === 0 && <p style={{ padding: 24, textAlign: "center", color: theme.sub }}>Никого не найдено</p>}
            </div>
            </div>
          </div>
        )}

        {/* Settings — как в Telegram: разделы и подразделы */}
        {settingsOpen && (
          <div
            role="dialog"
            aria-modal="true"
            style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto", contain: "layout paint", transform: "translateZ(0)", overflow: "hidden", isolation: "isolate" }}
            data-backdrop data-animate="modal"
            onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; const dx = e.changedTouches[0].clientX - overlaySwipeStartX.current; if (dx > 56) { if (settingsSection) setSettingsSection(null); else setSettingsOpen(false); } }}
          >
            <header style={{ padding: "12px 16px", paddingTop: "max(12px, env(safe-area-inset-top))", display: "flex", alignItems: "center", borderBottom: "1px solid " + theme.glassCardBorder, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder }}>
              <button type="button" className="btn-tap" onClick={() => settingsSection ? setSettingsSection(null) : setSettingsOpen(false)} style={{ background: "none", border: "none", color: theme.acc, fontSize: 28, cursor: "pointer", marginRight: 12 }}>‹</button>
              <h1 style={{ flex: 1, fontSize: 17, fontWeight: 600, color: theme.text }}>{settingsSection === "notifications" ? "Уведомления и звуки" : settingsSection === "privacy" ? "Конфиденциальность" : settingsSection === "appearance" ? "Оформление" : settingsSection === "data" ? "Данные и память" : settingsSection === "language" ? "Язык" : settingsSection === "folders" ? "Папки" : settingsSection === "devices" ? "Устройства" : settingsSection === "passcode" ? "Пароль и Face ID" : settingsSection === "about" ? "О приложении" : settingsSection === "extras" ? "Дополнительно" : "Настройки"}</h1>
            </header>
            <main style={{ flex: 1, overflowY: "auto", padding: "8px 0", paddingBottom: "max(88px, calc(72px + env(safe-area-inset-bottom)))", background: isPixel ? theme.bg : undefined }}>
              {settingsContentReady && (
                <>
              {!settingsSection && (
                <>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px" }}>Настройки</div>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("notifications")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Уведомления и звуки</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("privacy")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Конфиденциальность</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("data")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Данные и память</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("appearance")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Оформление</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("language")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Язык</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("folders")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Папки с чатами</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("devices")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Устройства</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("passcode")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Пароль и Face ID</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("extras")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>Дополнительно</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => setSettingsSection("about")} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}><span>О приложении</span><span style={{ color: theme.dim }}>›</span></button>
                  <button type="button" className="btn-tap" onClick={() => { setSettingsOpen(false); setSettingsSection(null); setSavedOpen(true); }} style={{ width: "100%", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 10 }}><Icon name="bookmark" size={20} style={{ flexShrink: 0 }} />Закладки ({savedPostIds.length})</button>
                  <button type="button" className="btn-tap" onClick={async () => { if (confirmLogout && !confirm("Выйти из аккаунта?")) return; try { await signOut(auth); } catch (e) { alert(e?.message || "Не удалось выйти"); } } } style={{ width: "100%", padding: 14, marginTop: 8, background: "none", border: "none", color: "#ff3b30", fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Выйти</button>
                </>
              )}
              {settingsSection === "notifications" && (
                <>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px" }}>Звуки и уведомления</div>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", cursor: "pointer" }}><span style={{ color: theme.text }}>Звук уведомлений</span><input type="checkbox" checked={notifSound} onChange={(e) => { setNotifSound(e.target.checked); saveAppSettings(); }} /></label>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", cursor: "pointer" }}><span style={{ color: theme.text }}>Показывать текст в уведомлении</span><input type="checkbox" checked={notifPreview} onChange={(e) => { setNotifPreview(e.target.checked); saveAppSettings(); }} /></label>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", cursor: "pointer" }}><span style={{ color: theme.text }}>Вибрация при уведомлениях</span><input type="checkbox" checked={vibration} onChange={(e) => { setVibration(e.target.checked); saveAppSettings(); }} /></label>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", cursor: "pointer" }}><span style={{ color: theme.text }}>Звук отправки сообщения</span><input type="checkbox" checked={sendSound} onChange={(e) => { setSendSound(e.target.checked); saveAppSettings(); }} /></label>
                </>
              )}
              {settingsSection === "privacy" && (
                <>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px" }}>Кто видит</div>
                  <div style={{ padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ color: theme.text }}>Номер телефона</span><select value={whoSeesPhone} onChange={(e) => { setWhoSeesPhone(e.target.value); saveAppSettings(); }} style={{ background: theme.input, border: "none", borderRadius: 8, padding: "6px 12px", color: theme.text }}><option value="all">Все</option><option value="contacts">Контакты</option><option value="nobody">Никто</option></select></div>
                  <div style={{ padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ color: theme.text }}>Время последнего входа</span><select value={whoSeesLastSeen} onChange={(e) => { setWhoSeesLastSeen(e.target.value); saveAppSettings(); }} style={{ background: theme.input, border: "none", borderRadius: 8, padding: "6px 12px", color: theme.text }}><option value="all">Все</option><option value="contacts">Контакты</option><option value="nobody">Никто</option></select></div>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16 }}>Безопасность</div>
                  <button type="button" className="btn-tap" onClick={() => { setSettingsOpen(false); setSettingsSection(null); setTab("chats"); }} style={{ width: "100%", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}>Заблокированные пользователи ({blockedUids.length})</button>
                  <button type="button" className="btn-tap" onClick={() => { setSettingsOpen(false); setTab("chats"); setTimeout(() => alert("Двухэтапная аутентификация: защита аккаунта вторым паролем. Включите в разделе Безопасность при следующем обновлении приложения."), 300); }} style={{ width: "100%", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}>Двухэтапная аутентификация</button>
                </>
              )}
              {settingsSection === "appearance" && (
                <>
                  <div style={{ padding: isPixel ? "12px 16px 6px" : "8px 16px", fontSize: isPixel ? 10 : 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", lineHeight: 1.4 }}>Стиль интерфейса</div>
                  <div style={{ padding: isPixel ? "12px 16px 16px" : "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <span style={{ color: theme.text }}>Оформление</span>
                    <select value={uiThemeStyle} onChange={(e) => { setUiThemeStyle(e.target.value); saveAppSettings(); }} style={{ background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radius || 8, padding: isPixel ? "10px 12px" : "8px 12px", color: theme.text, fontSize: isPixel ? 9 : 14, minWidth: isPixel ? 120 : undefined }}>
                      <option value="normal">Обычная</option>
                      <option value="glass">Жидкое стекло</option>
                      <option value="pixel">Пиксельная</option>
                    </select>
                  </div>
                  <div style={{ padding: isPixel ? "12px 16px 6px" : "8px 16px", fontSize: isPixel ? 10 : 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16, lineHeight: 1.4 }}>Тема</div>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: isPixel ? "12px 16px" : "14px 16px", cursor: "pointer", minHeight: isPixel ? 36 : undefined }}><span style={{ color: theme.text }}>Тёмная тема</span><input type="checkbox" checked={dark} onChange={(e) => { setDark(e.target.checked); lsSet("dk", String(e.target.checked)); }} /></label>
                  <div style={{ padding: isPixel ? "12px 16px 6px" : "8px 16px", fontSize: isPixel ? 10 : 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16, lineHeight: 1.4 }}>Отображение</div>
                  <div style={{ padding: isPixel ? "12px 16px" : "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: isPixel ? 36 : undefined }}><span style={{ color: theme.text }}>Размер текста</span><select value={fontSize} onChange={(e) => { setFontSize(e.target.value); saveAppSettings(); }} style={{ background: theme.input, border: "none", borderRadius: 8, padding: isPixel ? "8px 12px" : "6px 12px", color: theme.text, fontSize: isPixel ? 9 : undefined }}><option value="small">Маленький</option><option value="medium">Средний</option><option value="large">Большой</option></select></div>
                  <div style={{ padding: isPixel ? "12px 16px" : "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: isPixel ? 36 : undefined }}><span style={{ color: theme.text }}>Формат времени</span><select value={timeFormat24 ? "24" : "12"} onChange={(e) => { setTimeFormat24(e.target.value === "24"); saveAppSettings(); }} style={{ background: theme.input, border: "none", borderRadius: 8, padding: isPixel ? "8px 12px" : "6px 12px", color: theme.text, fontSize: isPixel ? 9 : undefined }}><option value="24">24 часа</option><option value="12">12 часов</option></select></div>
                  <div style={{ padding: isPixel ? "12px 16px 16px" : "14px 16px" }}><span style={{ color: theme.text }}>Фон чата</span><div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>{["default", "#1a1a2e", "#16213e", "#0f3460", "#533483", "#2d132c"].map((c) => (
                    <button key={c} type="button" className="btn-tap" onClick={() => { setChatWallpaper(c); saveAppSettings(); }} style={{ width: 40, height: 40, borderRadius: 8, background: c === "default" ? theme.input : c, border: chatWallpaper === c ? "3px solid " + theme.acc : "2px solid " + theme.sep }} />
                  ))}</div></div>
                </>
              )}
              {settingsSection === "data" && (
                <>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px" }}>Хранилище</div>
                  <div style={{ padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ color: theme.text }}>Использование</span><span style={{ color: theme.sub }}>~0 МБ</span></div>
                  <button type="button" className="btn-tap" onClick={() => { lsRemove("cache"); alert("Кэш очищен."); }} style={{ width: "calc(100% - 32px)", margin: "0 16px 12px", padding: 14, background: theme.input, border: "none", borderRadius: 12, color: theme.text, fontSize: 16, cursor: "pointer" }}>Очистить кэш</button>
                  <div style={{ padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ color: theme.text }}>Автоочистка кэша</span><select value={autoClearCache} onChange={(e) => { setAutoClearCache(e.target.value); saveAppSettings(); }} style={{ background: theme.input, border: "none", borderRadius: 8, padding: "6px 12px", color: theme.text }}><option value="off">Выкл</option><option value="week">1 неделя</option><option value="month">1 месяц</option><option value="3months">3 месяца</option></select></div>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16 }}>Медиа</div>
                  <div style={{ padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ color: theme.text }}>Автозагрузка медиа</span><select value={autoLoadMedia} onChange={(e) => { setAutoLoadMedia(e.target.value); saveAppSettings(); }} style={{ background: theme.input, border: "none", borderRadius: 8, padding: "6px 12px", color: theme.text }}><option value="always">Всегда</option><option value="wifi">Только Wi‑Fi</option><option value="never">Никогда</option></select></div>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", cursor: "pointer" }}><span style={{ color: theme.text }}>Экономия трафика</span><input type="checkbox" checked={dataSaver} onChange={(e) => { setDataSaver(e.target.checked); saveAppSettings(); }} /></label>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16 }}>Экспорт и удаление</div>
                  <button type="button" className="btn-tap" onClick={async () => { if (!user || !userDoc) return; try { const data = { exportedAt: new Date().toISOString(), profile, posts: [...posts, ...postsOlder].filter((p) => p.userId === user.uid).map((p) => ({ id: p.id, text: p.text, createdAt: p.createdAt?.toDate?.()?.toISOString?.() })) }; const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "void-export-" + new Date().toISOString().slice(0, 10) + ".json"; a.click(); URL.revokeObjectURL(url); } catch (e) { alert(e?.message || "Ошибка экспорта"); } }} style={{ width: "calc(100% - 32px)", margin: "0 16px 8px", padding: 14, background: theme.input, border: "none", borderRadius: 12, color: theme.text, fontSize: 16, cursor: "pointer" }}>Экспорт данных</button>
                  <button type="button" className="btn-tap" onClick={async () => { if (!user || !confirm("Удалить аккаунт безвозвратно? Все ваши данные будут удалены.")) return; if (!confirm("Вы уверены? Это действие нельзя отменить.")) return; try { await deleteUser(auth.currentUser); } catch (e) { alert(e?.message || "Не удалось удалить аккаунт. Возможно, нужен повторный вход."); } }} style={{ width: "calc(100% - 32px)", margin: "0 16px 12px", padding: 14, background: "rgba(255,59,48,.15)", border: "none", borderRadius: 12, color: "#ff3b30", fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Удалить аккаунт</button>
                </>
              )}
              {settingsSection === "language" && (
                <>
                  <div style={{ padding: "14px 16px" }}><span style={{ color: theme.text }}>Язык интерфейса</span><select value={language} onChange={(e) => { setLanguage(e.target.value); saveAppSettings(); }} style={{ marginLeft: 12, background: theme.input, border: "none", borderRadius: 8, padding: "6px 12px", color: theme.text }}><option value="ru">Русский</option><option value="en">English</option></select></div>
                </>
              )}
              {settingsSection === "folders" && (
                <>
                  <p style={{ padding: "8px 16px", fontSize: 14, color: theme.sub }}>Папки: Все, Личные, Каналы. Настраиваются в списке чатов.</p>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", cursor: "pointer" }}><span style={{ color: theme.text }}>Показывать архив чатов</span><input type="checkbox" checked={showArchived} onChange={(e) => { setShowArchived(e.target.checked); saveAppSettings(); }} /></label>
                </>
              )}
              {settingsSection === "devices" && (
                <div style={{ padding: "8px 16px" }}>
                  <div style={{ padding: "14px 0", borderBottom: "1px solid " + theme.sep, display: "flex", alignItems: "center", gap: 12 }}>
                    <Icon name="phone" size={24} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, color: theme.text }}>Текущее устройство</div>
                      <div style={{ fontSize: 14, color: theme.sub }}>Сегодня в {new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</div>
                    </div>
                  </div>
                </div>
              )}
              {settingsSection === "passcode" && (
                <div style={{ padding: 16 }}>
                  {!passcodeHash ? (
                    <>
                      <p style={{ color: theme.sub, fontSize: 14, marginBottom: 12 }}>Введите 4–6 цифр для блокировки входа в приложение.</p>
                      <input type="password" inputMode="numeric" maxLength={6} value={passcodeSettingsInput} onChange={(e) => setPasscodeSettingsInput(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="PIN" style={{ width: "100%", padding: "12px 16px", background: theme.input, border: "none", borderRadius: 12, fontSize: 16, color: theme.text, marginBottom: 12 }} />
                      <button type="button" className="btn-tap" onClick={() => { if (passcodeSettingsInput.length >= 4) { const h = hashPin(passcodeSettingsInput); lsSet("passcodeHash", h); setPasscodeHash(h); setPasscodeLocked(true); setPasscodeSettingsInput(""); setSettingsSection(null); setSettingsOpen(false); } }} style={{ width: "100%", padding: 12, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontWeight: 600, cursor: "pointer" }}>Включить пароль</button>
                    </>
                  ) : (
                    <>
                      <p style={{ color: theme.sub, fontSize: 14, marginBottom: 12 }}>Введите текущий PIN для отключения.</p>
                      <input type="password" inputMode="numeric" maxLength={6} value={passcodeSettingsInput} onChange={(e) => setPasscodeSettingsInput(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Текущий PIN" style={{ width: "100%", padding: "12px 16px", background: theme.input, border: "none", borderRadius: 12, fontSize: 16, color: theme.text, marginBottom: 12 }} />
                      <button type="button" className="btn-tap" onClick={() => { if (hashPin(passcodeSettingsInput) === passcodeHash) { lsRemove("passcodeHash"); setPasscodeHash(null); setPasscodeLocked(false); setPasscodeSettingsInput(""); } else setPasscodeSettingsInput(""); }} style={{ width: "100%", padding: 12, background: "rgba(255,59,48,.2)", color: "#ff3b30", border: "none", borderRadius: 12, fontWeight: 600, cursor: "pointer" }}>Отключить пароль</button>
                    </>
                  )}
                </div>
              )}
              {settingsSection === "extras" && (
                <>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px" }}>Чаты и контакты</div>
                  <div style={{ padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ color: theme.text }}>Сортировка контактов</span><select value={contactsSort} onChange={(e) => { setContactsSort(e.target.value); saveAppSettings(); }} style={{ background: theme.input, border: "none", borderRadius: 8, padding: "6px 12px", color: theme.text }}><option value="recent">По недавним</option><option value="name">По имени</option></select></div>
                  <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", cursor: "pointer" }}><span style={{ color: theme.text }}>Подтверждение при выходе</span><input type="checkbox" checked={confirmLogout} onChange={(e) => { setConfirmLogout(e.target.checked); saveAppSettings(); }} /></label>
                  <div style={{ padding: "8px 16px", fontSize: 13, color: theme.sub, textTransform: "uppercase", letterSpacing: "0.5px", marginTop: 16 }}>Дополнительно</div>
                  <button type="button" className="btn-tap" onClick={() => { setSettingsSection("privacy"); }} style={{ width: "100%", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}>Секретные чаты (E2E)</button>
                  <button type="button" className="btn-tap" onClick={() => { setSettingsSection("data"); }} style={{ width: "100%", padding: "14px 16px", background: "none", border: "none", color: theme.text, fontSize: 16, cursor: "pointer", textAlign: "left" }}>Экспорт данных</button>
                </>
              )}
              {settingsSection === "about" && (
                <div style={{ padding: 16 }}>
                  <p style={{ fontWeight: 700, color: theme.text, marginBottom: 8 }}>VOID</p>
                  <p style={{ fontSize: 14, color: theme.sub }}>Версия 1.0.0</p>
                </div>
              )}
                </>
              )}
            </main>
          </div>
        )}

        {/* Story form overlay - simple centered modal */}
        {storyFormOpen && (
          <div role="dialog" aria-modal="true" style={{
              position: "fixed",
              inset: 0,
              background: "rgba(255,255,255,0.1)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              zIndex: 9999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}
            onClick={(e) => { if (e.target === e.currentTarget) setStoryFormOpen(false); }}>
            <div style={{
                width: 320,
                background: dark ? theme.surface : theme.card,
                borderRadius: 24,
                padding: 20,
                display: "flex",
                flexDirection: "column",
                gap: 16,
                backdropFilter: "blur(10px)",
                WebkitBackdropFilter: "blur(10px)",
                border: "1px solid " + theme.sep
              }}>
              <div style={{ fontSize: 18, fontWeight: 600, color: theme.text, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                Новая история
                <button type="button" onClick={() => setStoryFormOpen(false)} style={{ background: "none", border: "none", color: theme.text, fontSize: 20, cursor: "pointer" }}>×</button>
              </div>
              <div onClick={() => galleryInputRef.current?.click()} style={{ width: "100%", height: 140, background: theme.surface, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", color: theme.sub, cursor: "pointer" }}>
                {storyImagePreview ? <img src={storyImagePreview} alt="" style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: 14 }} /> : "Нажмите чтобы выбрать фото"}
              </div>
              <input
                type="text"
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                placeholder="Подпись (необязательно)"
                style={{
                  padding: "10px 14px",
                  borderRadius: 14,
                  border: "none",
                  background: dark ? theme.surface : theme.input,
                  color: theme.text,
                  width: "100%"
                }}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={() => setStoryFormOpen(false)} style={{ flex: 1, padding: "10px 0", borderRadius: 14, background: dark ? theme.surface : theme.surface, color: theme.text, border: "none", cursor: "pointer" }}>Отмена</button>
                <button type="button" onClick={doSaveStory} disabled={storySaving || (!storyImage && !storyText.trim())} style={{ flex: 1, padding: "10px 0", borderRadius: 14, background: theme.acc, color: "#fff", border: "none", cursor: storySaving ? "wait" : "pointer" }}>Опубликовать</button>
              </div>
            </div>
            <input ref={galleryInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={onStoryFileChange} />
          </div>
        )}

        {/* Story viewer overlay: слайды с листанием */}
        {viewStory && (() => {
          const slides = (viewStory.slides && Array.isArray(viewStory.slides) && viewStory.slides.length > 0) ? viewStory.slides : [{ image: viewStory.image, text: viewStory.text }];
          const totalSlides = slides.length;
          const currentSlide = slides[viewStorySlideIndex];
          const goPrev = () => { if (viewStorySlideIndex > 0) setViewStorySlideIndex((i) => i - 1); else setViewStory(null); };
          const goNext = () => { if (viewStorySlideIndex < totalSlides - 1) setViewStorySlideIndex((i) => i + 1); else setViewStory(null); };
          return (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "#000", zIndex: 10005, display: "flex", flexDirection: "column" }} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; const dx = e.changedTouches[0].clientX - overlaySwipeStartX.current; if (dx > 56) setViewStory(null); else if (dx < -56) goNext(); }}>
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 20, position: "relative" }} onClick={(e) => { const t = e.target; const rect = t.closest("div")?.getBoundingClientRect?.(); if (rect) { const x = (e.clientX - rect.left) / rect.width; if (x < 0.33) goPrev(); else if (x > 0.66) goNext(); } }}>
              {currentSlide?.image && <img src={currentSlide.image} alt="" style={{ maxWidth: "100%", maxHeight: "80dvh", objectFit: "contain", borderRadius: 12 }} />}
              {currentSlide?.video && <video src={currentSlide.video} controls autoPlay style={{ maxWidth: "100%", maxHeight: "80dvh", borderRadius: 12 }} />}
              {currentSlide?.text && <p style={{ position: "absolute", bottom: 80, left: 20, right: 20, color: "#fff", fontSize: 16, textAlign: "center", textShadow: "0 1px 2px rgba(0,0,0,.8)" }}>{currentSlide.text}</p>}
              <button type="button" onClick={() => setViewStory(null)} style={{ position: "absolute", top: 16, right: 16, width: 40, height: 40, borderRadius: "50%", background: "rgba(255,255,255,.2)", border: "none", color: "#fff", fontSize: 20, cursor: "pointer", zIndex: 2 }}>×</button>
              {totalSlides > 1 && (
                <div style={{ position: "absolute", top: 16, left: 16, right: 16, display: "flex", gap: 4, zIndex: 2 }}>
                  {slides.map((_, i) => (
                    <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= viewStorySlideIndex ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.3)" }} />
                  ))}
                </div>
              )}
            </div>
          </div>
          );
        })()}

        {/* View user overlay — полноэкранный профиль */}
        {viewUser && (
            <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: viewUser.profileBackground || theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", alignItems: "stretch" }} data-backdrop data-animate="modal" data-closing={viewUserClosing} onClick={(e) => { if (e.target === e.currentTarget) { closeViewUser(); setOverlayMinimized(null); setViewUserMoreOpen(false); if (viewUserFromDevPanel) { setViewUserFromDevPanel(false); setDevPanelOpen(true); } } }} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) { closeViewUser(); setOverlayMinimized(null); setViewUserMoreOpen(false); if (viewUserFromDevPanel) { setViewUserFromDevPanel(false); setDevPanelOpen(true); } } }}>
              <div style={{ maxWidth: 500, margin: "0 auto", width: "100%", flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }} onClick={(e) => e.stopPropagation()}>
              <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "max(12px, env(safe-area-inset-top)) 16px 12px 16px", background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, borderBottom: "1px solid " + theme.glassCardBorder }}>
                <button type="button" className="btn-tap" onClick={() => { closeViewUser(); setOverlayMinimized(null); setViewUserMoreOpen(false); if (viewUserFromDevPanel) { setViewUserFromDevPanel(false); setDevPanelOpen(true); } }} style={{ width: 40, height: 40, borderRadius: "50%", background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassCardBorder, color: theme.acc, fontSize: 20, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: dark ? "0 1px 3px rgba(0,0,0,.2)" : "0 1px 2px rgba(0,0,0,.04)" }} aria-label="Назад">‹</button>
                <button type="button" className="btn-tap" onClick={() => { setEditContactUser(viewUser); setEditContactName((userDoc?.contactOverrides)?.[viewUser.uid]?.name ?? ""); setEditContactNote((userDoc?.contactOverrides)?.[viewUser.uid]?.note ?? ""); }} style={{ padding: "8px 16px", borderRadius: 18, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassCardBorder, color: theme.acc, fontSize: 15, fontWeight: 600, cursor: "pointer", boxShadow: dark ? "0 1px 3px rgba(0,0,0,.2)" : "0 1px 2px rgba(0,0,0,.04)" }}>Изм.</button>
              </header>
              <main style={{ flex: 1, overflowY: "auto", padding: "0 20px 24px", display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ position: "relative", marginBottom: 16 }}>
                <div style={{ marginBottom: 16, position: "relative" }}>
                  <SafeAvatar src={viewUser.photoURL} name={viewUser.displayName} size={120} fontSize={48} frame={viewUser.avatarFrame} />
                  {viewUser.isPremium && <div style={{ position: "absolute", bottom: 4, right: 4, background: theme.acc, borderRadius: "50%", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", border: "3px solid " + theme.bg, fontSize: 16, zIndex: 1 }}>💎</div>}
                </div>
                    {viewUser.isPremium && <div style={{ position: "absolute", bottom: 4, right: 4, background: theme.acc, borderRadius: "50%", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", border: "3px solid " + theme.bg, fontSize: 16, zIndex: 1 }}>💎</div>}
                  </div>
                  <h1 style={{ 
                    fontSize: 22, 
                    margin: 0, 
                    textAlign: "center",
                    ...getNameStyleStyles(viewUser.nameStyle, theme.text)
                  }}>
                    {(userDoc?.contactOverrides)?.[viewUser.uid]?.name || viewUser.displayName || "Без имени"}{viewUser.isPremium && <span style={{ marginLeft: 4, fontSize: 18, WebkitTextFillColor: "initial", background: "none" }}>💎</span>}{isDeveloper(viewUser.uid) && <DevBadge uid={viewUser.uid} />}
                  </h1>
                  <p style={{ color: theme.sub, fontSize: 15, marginTop: 4, textAlign: "center" }}>{isOnline(viewUser.lastSeen) ? "в сети" : lastSeenText(viewUser.lastSeen)}</p>
                  <div style={{ display: "flex", gap: 20, marginTop: 12, marginBottom: 20, justifyContent: "center" }}>
                    <button type="button" className="btn-tap" onClick={() => setFollowListOpen({ type: "followers", user: viewUser })} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "center" }}><span style={{ display: "block", fontWeight: 700, fontSize: 16, color: theme.text }}>{viewUser.followerIds?.length ?? 0}</span><span style={{ fontSize: 12, color: theme.sub }}>подписчиков</span></button>
                    <button type="button" className="btn-tap" onClick={() => setFollowListOpen({ type: "following", user: viewUser })} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "center" }}><span style={{ display: "block", fontWeight: 700, fontSize: 16, color: theme.text }}>{viewUser.followingIds?.length ?? 0}</span><span style={{ fontSize: 12, color: theme.sub }}>подписок</span></button>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 12, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
                  {viewUser.uid !== user?.uid && (
                    <button type="button" className="btn-tap" disabled={!!followLoading} onClick={() => (userDoc?.followingIds?.includes(viewUser.uid) ? unfollowUser(viewUser.uid) : followUser(viewUser.uid))} style={{ flex: 1, minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", background: userDoc?.followingIds?.includes(viewUser.uid) ? theme.sep : theme.acc, border: "1px solid " + (userDoc?.followingIds?.includes(viewUser.uid) ? theme.glassCardBorder : "transparent"), borderRadius: 14, color: userDoc?.followingIds?.includes(viewUser.uid) ? theme.sub : "#fff", fontSize: 13, fontWeight: 600, cursor: followLoading ? "not-allowed" : "pointer", opacity: followLoading ? 0.7 : 1 }}>{followLoading === viewUser.uid ? "…" : (userDoc?.followingIds?.includes(viewUser.uid) ? "Отписаться" : "Подписаться")}</button>
                  )}
                  <button type="button" className="btn-tap" onClick={() => { setCurrentChatUser(viewUser); setViewUser(null); setOverlayMinimized(null); setViewUserMoreOpen(false); setTab("chats"); }} style={{ flex: 1, minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, color: theme.acc, fontSize: 13, fontWeight: 600, cursor: "pointer" }}><Icon name="chat" size={22} style={{ color: theme.acc }} />Чат</button>
                  <button type="button" className="btn-tap" onClick={() => setComingSoon("calls")} style={{ flex: 1, minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, color: theme.acc, fontSize: 13, fontWeight: 600, cursor: "pointer" }}><Icon name="phone" size={22} style={{ color: theme.acc }} />Звонок</button>
                  {viewUser.uid !== user?.uid ? (
                    <button type="button" className="btn-tap" onClick={() => toggleMuteChat(viewUser.uid)} style={{ flex: 1, minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, color: theme.acc, fontSize: 13, fontWeight: 600, cursor: "pointer" }}><Icon name={mutedChats[viewUser.uid] ? "bellOff" : "bell"} size={22} style={{ color: theme.acc }} />Звук{mutedChats[viewUser.uid] ? " (выкл)" : ""}</button>
                  ) : (
                    <div style={{ flex: 1, minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", background: theme.glassCard, border: "1px solid " + theme.glassCardBorder, borderRadius: 14, fontSize: 13, color: theme.sub }}><Icon name="bell" size={22} /></div>
                  )}
                  <button type="button" className="btn-tap" onClick={() => setViewUserMoreOpen((v) => !v)} style={{ flex: 1, minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 16px", background: viewUserMoreOpen ? theme.acc : theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + (viewUserMoreOpen ? "transparent" : theme.glassCardBorder), borderRadius: 14, color: viewUserMoreOpen ? "#fff" : theme.acc, fontSize: 13, fontWeight: 600, cursor: "pointer" }}><span style={{ fontSize: 20 }}>⋯</span>Ещё</button>
                </div>
                {viewUserMoreOpen && viewUser.uid !== user?.uid && (
                  <div style={{ width: "100%", maxWidth: 400, marginBottom: 20, padding: "12px 16px", background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: 14, border: "1px solid " + theme.glassCardBorder }}>
                    <div style={{ fontSize: 12, color: theme.sub, marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.5px" }}>Дополнительно</div>
                    <button type="button" className="btn-tap" onClick={() => { setPinnedUids((p) => { const next = p.includes(viewUser.uid) ? p.filter((x) => x !== viewUser.uid) : [...p, viewUser.uid]; lsSet("pn", JSON.stringify(next)); if (user?.uid) updateDoc(doc(db, "users", user.uid), { pinnedChats: next }).catch(() => {}); return next; }); setViewUserMoreOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}><span style={{ display: "flex", alignItems: "center", gap: 6 }}><Icon name="pin" size={18} style={{ flexShrink: 0 }} />{pinnedUids.includes(viewUser.uid) ? "Открепить чат" : "Закрепить чат"}</span></button>
                    <button type="button" className="btn-tap" onClick={() => { setFavoriteChatIds((prev) => (prev.includes(viewUser.uid) ? prev.filter((k) => k !== viewUser.uid) : [...prev, viewUser.uid])); saveAppSettings(); setViewUserMoreOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}>☆ {favoriteChatIds.includes(viewUser.uid) ? "Убрать из избранного" : "В избранное"}</button>
                    <button type="button" className="btn-tap" onClick={() => { setMarkUnreadChats((prev) => ({ ...prev, [viewUser.uid]: !prev[viewUser.uid] })); setViewUserMoreOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}><span style={{ display: "flex", alignItems: "center", gap: 6 }}><Icon name="unread" size={18} style={{ flexShrink: 0, color: "#ff3b30" }} />{markUnreadChats[viewUser.uid] ? "Снять отметку непрочитанного" : "Отметить непрочитанным"}</span></button>
                    <button type="button" className="btn-tap" onClick={() => { setArchivedChatIds((prev) => (prev.includes(viewUser.uid) ? prev.filter((k) => k !== viewUser.uid) : [...prev, viewUser.uid])); setViewUserMoreOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", background: "none", border: "none", color: theme.text, fontSize: 15, cursor: "pointer", textAlign: "left" }}><span style={{ display: "flex", alignItems: "center", gap: 6 }}><Icon name="folder" size={18} style={{ flexShrink: 0 }} />{archivedChatIds.includes(viewUser.uid) ? "Разархивировать" : "Архивировать"}</span></button>
                    <button type="button" className="btn-tap" onClick={() => { setReportOpen({ type: "user", targetId: viewUser.uid }); setReportReason(""); setReportComment(""); setViewUserMoreOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", background: "none", border: "none", color: "#ff3b30", fontSize: 15, cursor: "pointer", textAlign: "left" }}><span style={{ display: "flex", alignItems: "center", gap: 6 }}>Пожаловаться</span></button>
                  </div>
                )}
                <div style={{ width: "100%", maxWidth: 400 }}>
                  {viewUser.username && (
                    <div style={{ background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: 14, padding: "14px 16px", marginBottom: 10, border: "1px solid " + theme.glassCardBorder }}>
                      <div style={{ fontSize: 12, color: theme.sub, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.3px" }}>имя пользователя</div>
                      <a href={"https://t.me/" + viewUser.username} target="_blank" rel="noopener noreferrer" style={{ fontSize: 16, color: theme.acc, fontWeight: 500 }}>@{viewUser.username}</a>
                    </div>
                  )}
                  {viewUser.bio && (
                    <div style={{ background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: 14, padding: "14px 16px", marginBottom: 10, border: "1px solid " + theme.glassCardBorder }}>
                      <div style={{ fontSize: 12, color: theme.sub, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.3px" }}>О себе</div>
                      <div style={{ fontSize: 15, color: theme.text }}>{viewUser.bio}</div>
                    </div>
                  )}
                  {viewUser.birthday && (
                    <div style={{ background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: 14, padding: "14px 16px", marginBottom: 10, border: "1px solid " + theme.glassCardBorder }}>
                      <div style={{ fontSize: 12, color: theme.sub, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.3px" }}>День рождения</div>
                      <div style={{ fontSize: 15, color: theme.text }}>{viewUser.birthday}</div>
                    </div>
                  )}
                  {blockedUids.includes(viewUser.uid) ? (
                    <button type="button" className="btn-tap" onClick={() => unblockUser(viewUser.uid)} style={{ width: "100%", padding: 14, background: theme.input, color: theme.text, border: "1px solid " + theme.sep, borderRadius: 14, fontSize: 16, fontWeight: 500, cursor: "pointer", marginTop: 8 }}>Разблокировать</button>
                  ) : viewUser.uid !== user?.uid && (
                    <button type="button" className="btn-tap" onClick={() => blockUser(viewUser.uid)} style={{ width: "100%", padding: 14, background: "rgba(255,59,48,.1)", color: "#ff3b30", border: "none", borderRadius: 14, fontSize: 16, fontWeight: 500, cursor: "pointer", marginTop: 8 }}>Заблокировать</button>
                  )}
                </div>
              </main>
              </div>
            </div>
        )}

        {/* Редактировать контакт / профиль — стеклянный стиль */}
        {editContactUser && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", maxWidth: 500, margin: "0 auto" }} data-backdrop data-animate="modal" data-closing={editProfileClosing} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) doSaveEditAndClose(); }} onClick={(e) => { if (e.target === e.currentTarget) doSaveEditAndClose(); }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }} onClick={(e) => e.stopPropagation()}>
            <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "max(12px, env(safe-area-inset-top)) 16px 14px 16px", gap: 12 }}>
              <button type="button" className="btn-tap" onClick={() => { setEditContactUser(null); }} style={{ padding: "10px 18px", borderRadius: 22, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder, color: theme.text, fontSize: 15, fontWeight: 600, cursor: "pointer", boxShadow: theme.shadowSm }}>Отменить</button>
              <span style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 600, color: theme.text }}>Изменить</span>
              <button type="button" className="btn-tap" onClick={() => doSaveEditAndClose()} aria-label="Сохранить" style={{ padding: "10px 18px", borderRadius: 22, background: theme.glassPillBg, backdropFilter: theme.glassPillBlur, WebkitBackdropFilter: theme.glassPillBlur, border: "1px solid " + theme.glassPillBorder, color: theme.acc, fontSize: 15, fontWeight: 600, cursor: "pointer", boxShadow: theme.shadowSm }}><Icon name="bookmark" size={16} style={{ color: theme.acc }} /></button>
            </header>
            <main style={{ flex: 1, overflowY: "auto", padding: "20px 20px 24px" }}>
              <div style={{ width: "100%", maxWidth: 400, margin: "0 auto" }}>
                <div style={{ marginBottom: 16, padding: "14px 16px", borderRadius: 14, background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder }}>
                  <div style={{ fontSize: 12, color: theme.sub, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.4px" }}>Имя в профиле</div>
                  <div style={{ fontSize: 16, color: theme.text, fontWeight: 500 }}>{editContactUser.displayName || "Без имени"}{editContactUser.username ? ` · @${editContactUser.username}` : ""}</div>
                </div>
                {editContactUser.uid !== user?.uid && (
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: "block", fontSize: 12, color: theme.sub, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.4px" }}>Как отображать (переименовать)</label>
                    <input value={editContactName} onChange={(e) => setEditContactName(e.target.value)} placeholder={editContactUser.displayName || "Имя"} style={{ width: "100%", padding: "12px 16px", borderRadius: 14, background: theme.glassInputBg, border: "1px solid " + theme.glassInputBorder, color: theme.text, fontSize: 16, outline: "none", boxSizing: "border-box" }} />
                  </div>
                )}
                <div style={{ marginBottom: 24 }}>
                  <label style={{ display: "block", fontSize: 12, color: theme.sub, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.4px" }}>Заметка (видите только вы)</label>
                  <textarea value={editContactNote} onChange={(e) => setEditContactNote(e.target.value)} placeholder="Заметка о контакте" rows={3} style={{ width: "100%", padding: "12px 16px", borderRadius: 14, background: theme.glassInputBg, border: "1px solid " + theme.glassInputBorder, color: theme.text, fontSize: 16, outline: "none", resize: "vertical", minHeight: 80, boxSizing: "border-box" }} />
                </div>
                {editContactUser.uid === user?.uid ? (
                  <button type="button" className="btn-tap" onClick={async () => { if (!confirm("Удалить аккаунт? Это действие нельзя отменить. Вы выйдете из приложения.")) return; const current = auth.currentUser; if (!current) { alert("Сессия не найдена. Войдите снова."); return; } try { await deleteUser(current); } catch (e) { alert(e?.message || "Не удалось удалить аккаунт. Возможно, нужен повторный вход."); } }} style={{ width: "100%", padding: 14, borderRadius: 14, background: "rgba(255,59,48,.15)", color: "#ff3b30", border: "none", fontSize: 16, fontWeight: 600, cursor: "pointer" }}>Удалить аккаунт</button>
                ) : (
                  <button type="button" className="btn-tap" onClick={async () => { if (!user || !userDoc) return; if (!confirm("Удалить контакт и всю переписку? Это нельзя отменить.")) return; try { const cid = [user.uid, editContactUser.uid].sort().join("_"); const snap = await getDocs(query(collection(db, "messages"), where("chatId", "==", cid))); for (const d of snap.docs) await deleteDoc(doc(db, "messages", d.id)); const next = { ...(userDoc.contactOverrides || {}) }; delete next[editContactUser.uid]; await updateDoc(doc(db, "users", user.uid), { contactOverrides: next }); setUserDoc((p) => p ? { ...p, contactOverrides: next } : null); setEditContactUser(null); setViewUser(null); setViewUserMoreOpen(false); if (currentChatUser?.uid === editContactUser.uid) setCurrentChatUser(null); } catch (e) { alert(e?.message || "Не удалось удалить контакт"); } }} style={{ width: "100%", padding: 14, borderRadius: 14, background: "rgba(255,59,48,.12)", color: "#ff3b30", border: "none", fontSize: 16, fontWeight: 500, cursor: "pointer" }}>Удалить контакт</button>
                )}
                <div role="button" tabIndex={-1} onClick={() => doSaveEditAndClose()} onKeyDown={(e) => e.key === "Enter" && doSaveEditAndClose()} style={{ marginTop: 24, padding: "24px 16px", minHeight: 80, display: "flex", alignItems: "center", justifyContent: "center", color: theme.sub, fontSize: 14, cursor: "pointer", userSelect: "none" }}>Нажмите, чтобы сохранить и вернуться</div>
              </div>
            </main>
            </div>
          </div>
        )}

        {/* Edit profile overlay - from profile tab */}
        {editProfileOpen && userDoc && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={(e) => closeIfSafe(() => setEditProfileOpen(false), e)} data-backdrop onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) setEditProfileOpen(false); }}>
            <div style={{ width: "100%", maxWidth: 380, background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 20, padding: 24, maxHeight: "90dvh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()} data-animate="modal">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, color: theme.text }}>Редактировать профиль</h2>
                <button type="button" className="btn-tap" onClick={() => setEditProfileOpen(false)} style={{ background: "none", border: "none", fontSize: 22, color: theme.sub, cursor: "pointer" }}>×</button>
              </div>
              <div style={{ marginBottom: 16, display: "flex", justifyContent: "center" }}>
                <label style={{ cursor: "pointer", position: "relative", display: "block" }}>
                  <img src={editProfileAvatarPreview || ""} alt="" style={{ width: 88, height: 88, borderRadius: "50%", objectFit: "cover", border: "2px solid " + theme.sep }} />
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setEditProfileAvatarFile(f); blobToDataUrl(f).then(setEditProfileAvatarPreview).catch(() => setEditProfileAvatarPreview("")); } e.target.value = ""; }} />
                  <span style={{ position: "absolute", bottom: 0, right: 0, width: 28, height: 28, borderRadius: "50%", background: theme.acc, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>+</span>
                </label>
              </div>
              <label style={{ display: "block", fontSize: 12, color: theme.sub, marginBottom: 4 }}>Имя</label>
              <input value={editProfileName} onChange={(e) => setEditProfileName(e.target.value)} placeholder="Ваше имя" style={{ width: "100%", padding: "12px 16px", marginBottom: 16, background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 16, color: theme.text, outline: "none", boxSizing: "border-box" }} />
              <label style={{ display: "block", fontSize: 12, color: theme.sub, marginBottom: 4 }}>О себе</label>
              <textarea value={editProfileBio} onChange={(e) => setEditProfileBio(e.target.value)} placeholder="Кратко о себе" rows={3} style={{ width: "100%", padding: "12px 16px", marginBottom: 16, background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 16, color: theme.text, outline: "none", resize: "vertical", boxSizing: "border-box" }} />
              <label style={{ display: "block", fontSize: 12, color: theme.sub, marginBottom: 4 }}>День рождения</label>
              <input value={editProfileBirthday} onChange={(e) => setEditProfileBirthday(e.target.value)} placeholder="ДД.ММ.ГГГГ" style={{ width: "100%", padding: "12px 16px", marginBottom: 20, background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 16, color: theme.text, outline: "none", boxSizing: "border-box" }} />
              <button type="button" className="btn-tap" onClick={doSaveEditProfile} disabled={editProfileSaving || !editProfileName.trim()} style={{ width: "100%", padding: 14, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontSize: 16, fontWeight: 600, cursor: editProfileSaving || !editProfileName.trim() ? "not-allowed" : "pointer", opacity: editProfileSaving || !editProfileName.trim() ? 0.7 : 1 }}>{editProfileSaving ? "Сохранение…" : "Сохранить"}</button>
            </div>
          </div>
        )}

        {/* Message context menu */}
        {messageMenu && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "transparent", zIndex: 10005 }} data-backdrop data-closing={msgMenuClosing} onClick={(e) => closeIfSafe(closeMsgMenu, e)}>
            <div
              data-animate="modal"
              style={{
                position: "fixed",
                left: Math.min(Math.max(messageMenuPos.x - 80, 16), window.innerWidth - 180),
                top: Math.min(messageMenuPos.y - 8, window.innerHeight - 220),
                background: theme.glassCard,
                backdropFilter: theme.glassCardBlur,
                WebkitBackdropFilter: theme.glassCardBlur,
                border: "1px solid " + theme.glassCardBorder,
                borderRadius: 14,
                boxShadow: theme.shadow,
                padding: "8px 0",
                minWidth: 160,
                maxHeight: "min(65vh, 320px)",
                overflowY: "auto",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: "flex", gap: 4, padding: "8px 12px", borderBottom: "1px solid " + theme.sep }}>
                {REACTION_EMOJIS.map((emoji) => (
                  <button key={emoji} type="button" className="btn-tap" onClick={() => setMessageReaction(messageMenu, emoji)} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, background: (messageMenu.reactions || {})[user?.uid ?? ""] === emoji ? theme.acc : "none", border: "none", borderRadius: "50%", cursor: "pointer", opacity: (messageMenu.reactions || {})[user?.uid ?? ""] === emoji ? 1 : 0.9 }}>{emoji}</button>
                ))}
              </div>
              <button type="button" className="btn-tap" onClick={() => { navigator.clipboard?.writeText(messageMenu.text || ""); closeMsgMenu(); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", textAlign: "left", color: theme.text, fontSize: 15, cursor: "pointer" }}>Копировать</button>
              <button type="button" className="btn-tap" onClick={() => { setReplyTo(messageMenu); closeMsgMenu(); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", textAlign: "left", color: theme.text, fontSize: 15, cursor: "pointer" }}>Ответить</button>
              <button type="button" className="btn-tap" onClick={() => messageMenu.pinned ? doUnpinMessage(messageMenu) : doPinMessage(messageMenu)} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", textAlign: "left", color: theme.text, fontSize: 15, cursor: "pointer" }}>{messageMenu.pinned ? "Открепить" : "Закрепить"}</button>
              {messageMenu.senderId === user?.uid && <button type="button" className="btn-tap" onClick={() => { setChatMsg(messageMenu.text || ""); setEditMessage(messageMenu); closeMsgMenu(); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", textAlign: "left", color: theme.text, fontSize: 15, cursor: "pointer" }}>Изменить</button>}
              {messageMenu.senderId === user?.uid && <button type="button" className="btn-tap" onClick={async () => { if (confirmDeleteMessage && !confirm("Удалить сообщение?")) return; try { await updateDoc(doc(db, "messages", messageMenu.id), { deleted: true }); closeMsgMenu(); } catch (e) { alert(e?.message || "Не удалось удалить сообщение"); } }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", textAlign: "left", color: "#ff3b30", fontSize: 15, cursor: "pointer" }}>Удалить</button>}
              <button type="button" className="btn-tap" onClick={() => { setForwardMessage(messageMenu); setForwardToOpen(true); closeMsgMenu(); }} style={{ width: "100%", padding: "12px 16px", background: "none", border: "none", textAlign: "left", color: theme.text, fontSize: 15, cursor: "pointer" }}>Переслать</button>
            </div>
          </div>
        )}

        {/* Forward overlay */}
        {forwardToOpen && forwardMessage && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", alignItems: "center", padding: 20 }} onClick={(e) => closeIfSafe(() => { setForwardToOpen(false); setForwardMessage(null); }, e)} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) { setForwardToOpen(false); setForwardMessage(null); } }}>
            <div style={{ width: "100%", maxWidth: 400, maxHeight: "70vh", background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: theme.radiusLg, padding: 18, overflowY: "auto", boxShadow: theme.shadow, border: "1px solid " + theme.glassCardBorder }} onClick={(e) => e.stopPropagation()}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 12 }}>Переслать</h2>
              {filteredChats.filter((c) => c.type === "user").length === 0 ? <p style={{ color: theme.sub, padding: 20 }}>Нет контактов</p> : filteredChats.filter((c) => c.type === "user").map((u) => (
                <button key={u.uid} type="button" className="btn-tap" onClick={() => doForward(u)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                  <SafeAvatar src={u.photoURL} name={u.displayName} size={44} fontSize={16} />
                  <span style={{ fontWeight: 600, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</span>
                </button>
              ))}
              <button type="button" className="btn-tap" onClick={() => { setForwardToOpen(false); setForwardMessage(null); }} style={{ width: "100%", marginTop: 12, padding: 12, background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radius, color: theme.text, cursor: "pointer", fontSize: 15 }}>Отмена</button>
            </div>
          </div>
        )}

        {sharePostOpen && sharePost && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", alignItems: "center", padding: 20 }} onClick={(e) => closeIfSafe(() => { setSharePostOpen(false); setSharePost(null); }, e)}>
            <div style={{ width: "100%", maxWidth: 400, maxHeight: "70vh", background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: theme.radiusLg, padding: 18, overflowY: "auto", boxShadow: theme.shadow, border: "1px solid " + theme.glassCardBorder }} onClick={(e) => e.stopPropagation()}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 12 }}>Поделиться записью</h2>
              <button type="button" className="btn-tap" onClick={() => doRepost(sharePost)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", background: theme.acc, color: "#fff", border: "none", borderRadius: 12, cursor: "pointer", fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Репостнуть в ленту</button>
              {filteredChats.filter((c) => c.type === "user").length === 0 ? <p style={{ color: theme.sub, padding: 20 }}>Нет контактов</p> : filteredChats.filter((c) => c.type === "user").map((u) => (
                <button key={u.uid} type="button" className="btn-tap" onClick={() => doSharePostToChat(u)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                  <SafeAvatar src={u.photoURL} name={u.displayName} size={44} fontSize={16} />
                  <span style={{ fontWeight: 600, color: theme.text }}>{u.displayName}{isDeveloper(u.uid) && <DevBadge uid={u.uid} />}</span>
                </button>
              ))}
              <button type="button" className="btn-tap" onClick={() => { setSharePostOpen(false); setSharePost(null); }} style={{ width: "100%", marginTop: 12, padding: 12, background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radius, color: theme.text, cursor: "pointer", fontSize: 15 }}>Отмена</button>
            </div>
          </div>
        )}

        {reportOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10006, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={(e) => closeIfSafe(() => setReportOpen(null), e)}>
            <div style={{ width: "100%", maxWidth: 360, background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 20, padding: 24 }} onClick={(e) => e.stopPropagation()}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 16 }}>Отправить жалобу</h2>
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 12, color: theme.sub, display: "block", marginBottom: 4 }}>Причина</label>
                <select value={reportReason} onChange={(e) => setReportReason(e.target.value)} style={{ width: "100%", padding: "10px 14px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 15, color: theme.text, outline: "none" }}>
                  <option value="">Выберите...</option>
                  <option value="spam">Спам</option>
                  <option value="harassment">Оскорбления</option>
                  <option value="other">Другое</option>
                </select>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ fontSize: 12, color: theme.sub, display: "block", marginBottom: 4 }}>Комментарий (необязательно)</label>
                <textarea value={reportComment} onChange={(e) => setReportComment(e.target.value)} placeholder="Опишите ситуацию..." rows={3} style={{ width: "100%", padding: "10px 14px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, fontSize: 15, color: theme.text, outline: "none", resize: "vertical", boxSizing: "border-box" }} />
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" className="btn-tap" onClick={doSubmitReport} disabled={!reportReason.trim()} style={{ flex: 1, padding: 12, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontSize: 15, fontWeight: 600, cursor: reportReason.trim() ? "pointer" : "not-allowed", opacity: reportReason.trim() ? 1 : 0.6 }}>Отправить</button>
                <button type="button" className="btn-tap" onClick={() => setReportOpen(null)} style={{ padding: "12px 20px", background: theme.input, border: "1px solid " + theme.sep, borderRadius: 12, color: theme.text, fontSize: 15, cursor: "pointer" }}>Отмена</button>
              </div>
            </div>
          </div>
        )}

        {pinnedListOpen && (currentChatUser || currentGroup || currentChannel) && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", flexDirection: "column", padding: 20 }} onClick={(e) => closeIfSafe(() => setPinnedListOpen(false), e)}>
            <div style={{ width: "100%", maxWidth: 400, maxHeight: "80dvh", background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, borderRadius: theme.radiusLg, padding: 18, overflowY: "auto", boxShadow: theme.shadow, border: "1px solid " + theme.glassCardBorder }} onClick={(e) => e.stopPropagation()}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 12 }}>Закреплённые сообщения</h2>
              {messages.filter((m) => m.pinned).map((m) => (
                <button key={m.id} type="button" className="btn-tap" onClick={() => { document.getElementById("msg-" + m.id)?.scrollIntoView({ behavior: "smooth" }); setPinnedListOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "12px 0", background: "none", border: "none", borderBottom: "1px solid " + theme.sep, cursor: "pointer", textAlign: "left" }}>
                  <Icon name="pin" size={18} style={{ color: theme.sub }} />
                  <span style={{ flex: 1, fontSize: 15, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.text || (m.image ? "📷 Фото" : m.fileUrl ? "📎 Файл" : m.videoUrl ? "🎬 Видео" : "Сообщение")}</span>
                </button>
              ))}
              <button type="button" className="btn-tap" onClick={() => setPinnedListOpen(false)} style={{ width: "100%", marginTop: 12, padding: 12, background: theme.input, border: "1px solid " + theme.sep, borderRadius: theme.radius, color: theme.text, cursor: "pointer", fontSize: 15 }}>Закрыть</button>
            </div>
          </div>
        )}

        {/* Статистика использования (из 37 фишек) */}
        {usageStatsOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={(e) => closeIfSafe(() => setUsageStatsOpen(false), e)} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) setUsageStatsOpen(false); }}>
            <div style={{ background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 20, padding: 24, maxWidth: 360, width: "100%" }} onClick={(e) => e.stopPropagation()}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}><Icon name="chart" size={22} />Статистика</h2>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 8 }}>Чатов: {chats.length}</p>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 8 }}>Сообщений в текущем чате: {messages.length}</p>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 16 }}>Сохранённых постов: {savedPostIds.length}</p>
              <button type="button" className="btn-tap" onClick={() => setUsageStatsOpen(false)} style={{ width: "100%", padding: 12, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontWeight: 600, cursor: "pointer" }}>Закрыть</button>
            </div>
          </div>
        )}

        {/* Магазин VOID — новый дизайн, вкладки, скролл, все товары доступны; z-index выше drawer для мобильных */}
        {storeOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", zIndex: 10020, display: "flex", flexDirection: "column" }} data-animate="modal" data-closing={storeClosing}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", maxWidth: 520, width: "100%", margin: "0 auto", background: theme.bg, overflow: "hidden", boxShadow: "0 0 40px rgba(0,0,0,0.2)", touchAction: "pan-y" }} onClick={(e) => e.stopPropagation()}>
              <header style={{ padding: "max(10px, env(safe-area-inset-top)) 12px 10px 12px", display: "flex", alignItems: "center", gap: 10, background: theme.card, borderBottom: "1px solid " + theme.sep, flexShrink: 0 }}>
                <button type="button" className="btn-tap" onClick={() => storeSection !== "main" ? setStoreSection("main") : closeStore()} style={{ width: 40, height: 40, borderRadius: 12, background: theme.input, border: "1px solid " + theme.sep, color: theme.text, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }} aria-label="Назад"><Icon name="chevronLeft" size={22} /></button>
                <h1 style={{ flex: 1, fontSize: 18, fontWeight: 800, color: theme.text }}>VOID Store</h1>
                {userDoc?.isPremium && <span style={{ background: "linear-gradient(135deg, #FFD700, #FFA500)", padding: "4px 10px", borderRadius: 10, color: "#000", fontSize: 10, fontWeight: 800 }}>PREMIUM</span>}
              </header>
              {/* Горизонтальные вкладки — быстрый переход по разделам */}
              <nav style={{ flexShrink: 0, overflowX: "auto", padding: "8px 12px", gap: 6, display: "flex", borderBottom: "1px solid " + theme.sep, WebkitOverflowScrolling: "touch" }}>
                {(["main", "premium", "frames", "backgrounds", "names", "themes"]).map((s) => (
                  <button key={s} type="button" className="btn-tap" onClick={() => setStoreSection(s)} style={{ flexShrink: 0, padding: "8px 14px", borderRadius: 12, fontSize: 13, fontWeight: 700, background: storeSection === s ? theme.acc : theme.input, color: storeSection === s ? "#fff" : theme.text, border: "none", cursor: "pointer" }}>
                    {s === "main" ? "Главная" : s === "premium" ? "Premium" : s === "frames" ? "Рамки" : s === "backgrounds" ? "Фоны" : s === "names" ? "Стили" : "Темы"}
                  </button>
                ))}
              </nav>
              <main style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: 16, paddingBottom: "calc(24px + env(safe-area-inset-bottom))", minHeight: 0 }}>
                {storeSection === "main" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <button type="button" className="btn-tap" onClick={() => setStoreSection("premium")} style={{ padding: 20, background: "linear-gradient(135deg, #6366f1, #a855f7, #ec4899)", borderRadius: 20, color: "#fff", textAlign: "left", border: "none", cursor: "pointer", boxShadow: "0 8px 24px rgba(99,102,241,0.35)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                        <Icon name="crown" size={28} />
                        <span style={{ fontSize: 20, fontWeight: 900 }}>VOID Premium</span>
                      </div>
                      <p style={{ fontSize: 13, opacity: 0.95, marginBottom: 12 }}>Скидки до 50%, эксклюзивные темы и стили</p>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", background: "rgba(255,255,255,0.25)", borderRadius: 10, fontSize: 12, fontWeight: 800 }}>{userDoc?.isPremium ? "Управлять" : "Подключить"} <Icon name="chevronRight" size={12} /></span>
                    </button>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                      {[
                        { id: "frames", name: "Рамки", icon: "person", color: "#3b82f6" },
                        { id: "backgrounds", name: "Фоны", icon: "camera", color: "#10b981" },
                        { id: "names", name: "Стили", icon: "edit", color: "#f59e0b" },
                        { id: "themes", name: "Темы", icon: "settings", color: "#ec4899" },
                      ].map((cat) => (
                        <button key={cat.id} type="button" className="btn-tap" onClick={() => setStoreSection(cat.id)} style={{ padding: "18px 14px", background: theme.card, border: "1px solid " + theme.sep, borderRadius: 16, textAlign: "left", cursor: "pointer", color: theme.text }}>
                          <div style={{ marginBottom: 8, color: cat.color }}><Icon name={cat.icon} size={26} /></div>
                          <div style={{ fontWeight: 800, fontSize: 15 }}>{cat.name}</div>
                        </button>
                      ))}
                    </div>
                    {!userDoc?.isPremium && (
                      <div style={{ padding: 14, background: theme.acc + "18", borderRadius: 14, border: "1px solid " + theme.acc + "30", display: "flex", alignItems: "center", gap: 12 }}>
                        <Icon name="star" size={22} style={{ color: theme.acc, flexShrink: 0 }} />
                        <span style={{ fontSize: 13, color: theme.text, fontWeight: 500 }}>Premium даёт скидки и эксклюзивные товары.</span>
                      </div>
                    )}
                  </div>
                )}

                {storeSection === "premium" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <div style={{ textAlign: "center", padding: "16px 0" }}>
                      <div style={{ width: 72, height: 72, margin: "0 auto 16px", background: "linear-gradient(135deg, #6366f1, #a855f7)", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="crown" size={40} style={{ color: "#fff" }} /></div>
                      <h2 style={{ fontSize: 22, fontWeight: 900, color: theme.text, marginBottom: 6 }}>VOID Premium</h2>
                      <p style={{ color: theme.sub, fontSize: 14, lineHeight: 1.5, maxWidth: 300, margin: "0 auto 20px" }}>Эксклюзивный статус, скидки и особые стили.</p>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {[
                        { t: "Бейдж в профиле", i: "unread", c: "#3b82f6" },
                        { t: "Скидки до 50%", i: "chart", c: "#10b981" },
                        { t: "Премиум-стили ников", i: "edit", c: "#f59e0b" },
                        { t: "Эксклюзивные темы", i: "settings", c: "#ec4899" },
                      ].map((b, i) => (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: theme.card, borderRadius: 14, border: "1px solid " + theme.sep }}>
                          <div style={{ width: 36, height: 36, borderRadius: 10, background: b.c + "20", display: "flex", alignItems: "center", justifyContent: "center", color: b.c }}><Icon name={b.i} size={18} /></div>
                          <span style={{ fontWeight: 700, fontSize: 14, color: theme.text }}>{b.t}</span>
                        </div>
                      ))}
                    </div>
                    <button type="button" className="btn-tap" onClick={togglePremium} style={{ width: "100%", padding: 16, background: "linear-gradient(135deg, #6366f1, #a855f7)", color: "#fff", border: "none", borderRadius: 14, fontWeight: 800, fontSize: 15, cursor: "pointer" }}>
                      {userDoc?.isPremium ? "Подписка активна" : `Подключить за ${STORE_ITEMS.premium.price}₽/мес`}
                    </button>
                  </div>
                )}

                {(storeSection === "frames" || storeSection === "backgrounds" || storeSection === "names" || storeSection === "themes") && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    {getStoreItemsBySection(storeSection).map((item) => {
                      const isOwned = userDoc?.ownedItems?.includes(item.id);
                      const isUsing = (storeSection === "frames" && userDoc?.avatarFrame === item.id) || 
                                     (storeSection === "backgrounds" && userDoc?.profileBackground === item.url) || 
                                     (storeSection === "names" && (
                                       (item.font && userDoc?.nameStyle?.font === item.font) || 
                                       (item.gradient && userDoc?.nameStyle?.gradient) ||
                                       (item.rainbow && userDoc?.nameStyle?.rainbow) ||
                                       (item.glow && userDoc?.nameStyle?.glow) ||
                                       (item.shadow && userDoc?.nameStyle?.shadow) ||
                                       (item.color && userDoc?.nameStyle?.color === item.color)
                                     )) || 
                                     (storeSection === "themes" && userDoc?.appTheme === item.id);
                      const price = userDoc?.isPremium ? item.pricePremium : item.price;
                      const hasDiscount = !userDoc?.isPremium && item.pricePremium < item.price;
                      return (
                        <div key={item.id} style={{ background: theme.card, border: "2px solid " + (isUsing ? theme.acc : theme.sep), borderRadius: 16, overflow: "hidden", transition: "border-color 0.2s, box-shadow 0.2s", boxShadow: isUsing ? "0 4px 16px " + theme.acc + "30" : "none" }}>
                          <div style={{ aspectRatio: "1", background: theme.input, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", minHeight: 100 }}>
                            {storeSection === "frames" && <SafeAvatar src={userDoc?.photoURL} name={userDoc?.displayName} size={64} fontSize={24} frame={item.id} />}
                            {storeSection === "backgrounds" && <div style={{ width: "100%", height: "100%", background: item.url }} />}
                            {storeSection === "names" && <div style={{ padding: 8, textAlign: "center", ...getNameStyleStyles(item, theme.text), fontSize: 14 }}>{userDoc?.displayName || "Имя"}</div>}
                            {storeSection === "themes" && (
                              <div style={{ width: "100%", height: "100%", background: item.colors?.bg || "#000", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                                <div style={{ width: 40, height: 8, borderRadius: 4, background: item.colors?.acc || theme.acc }} />
                                <div style={{ width: 28, height: 6, borderRadius: 3, background: item.colors?.sub || theme.sub, opacity: 0.8 }} />
                              </div>
                            )}
                            {hasDiscount && <span style={{ position: "absolute", top: 6, left: 6, background: "#e53935", color: "#fff", fontSize: 10, fontWeight: 800, padding: "2px 6px", borderRadius: 6 }}>-{Math.round((1 - item.pricePremium / item.price) * 100)}%</span>}
                            {isUsing && <span style={{ position: "absolute", top: 6, right: 6, background: theme.acc, color: "#fff", width: 20, height: 20, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={10} /></span>}
                          </div>
                          <div style={{ padding: "10px 12px" }}>
                            <div style={{ fontWeight: 800, fontSize: 13, color: theme.text, marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</div>
                            <div style={{ fontSize: 12, color: theme.sub, marginBottom: 10 }}>
                              {isOwned ? <span style={{ color: theme.acc, fontWeight: 700 }}>У вас есть</span> : <><span style={{ color: theme.text, fontWeight: 700 }}>{price}₽</span>{userDoc?.isPremium && item.pricePremium < item.price && <span style={{ marginLeft: 4, textDecoration: "line-through", opacity: 0.6 }}>{item.price}₽</span>}</>}
                            </div>
                            <button type="button" className="btn-tap" onClick={() => buyItem(item)} style={{ width: "100%", padding: 10, borderRadius: 10, fontSize: 13, fontWeight: 800, border: "none", cursor: "pointer", background: isUsing ? theme.sep : (isOwned ? theme.input : theme.acc), color: isUsing ? theme.sub : (isOwned ? theme.text : "#fff") }}>
                              {isUsing ? "Активно" : isOwned ? "Выбрать" : "Купить"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </main>
            </div>
          </div>
        )}

        {/* Лицензии open source (из 37 фишек) */}
        {licensesOpen && (
          <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: theme.glassOverlay, backdropFilter: theme.glassOverlayBlur, WebkitBackdropFilter: theme.glassOverlayBlur, zIndex: 10005, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={(e) => closeIfSafe(() => setLicensesOpen(false), e)} onTouchStart={(e) => { if (e.touches.length === 1) overlaySwipeStartX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (e.changedTouches.length !== 1) return; if (e.changedTouches[0].clientX - overlaySwipeStartX.current > 56) setLicensesOpen(false); }}>
            <div style={{ background: theme.glassCard, backdropFilter: theme.glassCardBlur, WebkitBackdropFilter: theme.glassCardBlur, border: "1px solid " + theme.glassCardBorder, borderRadius: 20, padding: 24, maxWidth: 360, maxHeight: "80dvh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}><Icon name="document" size={22} />Лицензии</h2>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 8 }}>React — MIT</p>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 8 }}>Supabase — MIT</p>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 8 }}>Capacitor — MIT</p>
              <p style={{ fontSize: 14, color: theme.sub, marginBottom: 16 }}>Vite — MIT</p>
              <button type="button" className="btn-tap" onClick={() => setLicensesOpen(false)} style={{ width: "100%", padding: 12, background: theme.acc, color: "#fff", border: "none", borderRadius: 12, fontWeight: 600, cursor: "pointer" }}>Закрыть</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

