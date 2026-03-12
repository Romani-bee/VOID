import { create } from 'zustand';

export const useAppStore = create((set, get) => ({
  step: 'login',
  setStep: (step) => set({ step }),
  user: null,
  setUser: (user) => set({ user }),
  userDoc: null,
  setUserDoc: (userDoc) => set({ userDoc }),
  tab: 'chats',
  setTab: (tab) => set({ tab }),
  dark: false,
  setDark: (dark) => set({ dark }),
  accentColor: 'blue',
  setAccentColor: (accentColor) => set({ accentColor }),
  uiThemeStyle: 'glass',
  setUiThemeStyle: (uiThemeStyle) => set({ uiThemeStyle }),
  warmNightTheme: false,
  setWarmNightTheme: (warmNightTheme) => set({ warmNightTheme }),

  settingsOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  viewUser: null,
  setViewUser: (viewUser) => set({ viewUser }),
  editProfileOpen: false,
  setEditProfileOpen: (editProfileOpen) => set({ editProfileOpen }),
  newMessageOpen: false,
  setNewMessageOpen: (newMessageOpen) => set({ newMessageOpen }),
  storyFormOpen: false,
  setStoryFormOpen: (storyFormOpen) => set({ storyFormOpen }),
  viewStory: null,
  setViewStory: (viewStory) => set({ viewStory }),
  viewStorySlideIndex: 0,
  setViewStorySlideIndex: (viewStorySlideIndex) => set((state) => ({
    viewStorySlideIndex: typeof viewStorySlideIndex === 'function'
      ? viewStorySlideIndex(state.viewStorySlideIndex)
      : viewStorySlideIndex
  })),
  overlayMinimized: null,
  setOverlayMinimized: (overlayMinimized) => set({ overlayMinimized }),
  viewUserMoreOpen: false,
  setViewUserMoreOpen: (viewUserMoreOpen) => set((state) => ({
    viewUserMoreOpen: typeof viewUserMoreOpen === 'function'
      ? viewUserMoreOpen(state.viewUserMoreOpen)
      : viewUserMoreOpen
  })),
  viewUserFromDevPanel: false,
  setViewUserFromDevPanel: (viewUserFromDevPanel) => set({ viewUserFromDevPanel }),
  devPanelOpen: false,
  setDevPanelOpen: (devPanelOpen) => set({ devPanelOpen }),
  editContactUser: null,
  setEditContactUser: (editContactUser) => set({ editContactUser }),
  editContactName: '',
  setEditContactName: (editContactName) => set({ editContactName }),
  editContactNote: '',
  setEditContactNote: (editContactNote) => set({ editContactNote }),
  followListOpen: null,
  setFollowListOpen: (followListOpen) => set({ followListOpen }),
  followLoading: null,
  setFollowLoading: (followLoading) => set({ followLoading }),
  currentChatUser: null,
  setCurrentChatUser: (currentChatUser) => set({ currentChatUser }),
  comingSoon: null,
  setComingSoon: (comingSoon) => set({ comingSoon }),
  mutedChats: {},
  setMutedChats: (mutedChats) => set((state) => ({
    mutedChats: typeof mutedChats === 'function'
      ? mutedChats(state.mutedChats)
      : mutedChats
  })),
  pinnedUids: [],
  setPinnedUids: (pinnedUids) => set((state) => ({
    pinnedUids: typeof pinnedUids === 'function'
      ? pinnedUids(state.pinnedUids)
      : pinnedUids
  })),
  favoriteChatIds: [],
  setFavoriteChatIds: (favoriteChatIds) => set((state) => ({
    favoriteChatIds: typeof favoriteChatIds === 'function'
      ? favoriteChatIds(state.favoriteChatIds)
      : favoriteChatIds
  })),
  markUnreadChats: {},
  setMarkUnreadChats: (markUnreadChats) => set((state) => ({
    markUnreadChats: typeof markUnreadChats === 'function'
      ? markUnreadChats(state.markUnreadChats)
      : markUnreadChats
  })),
  archivedChatIds: [],
  setArchivedChatIds: (archivedChatIds) => set((state) => ({
    archivedChatIds: typeof archivedChatIds === 'function'
      ? archivedChatIds(state.archivedChatIds)
      : archivedChatIds
  })),
  reportOpen: null,
  setReportOpen: (reportOpen) => set({ reportOpen }),
  reportReason: '',
  setReportReason: (reportReason) => set({ reportReason }),
  reportComment: '',
  setReportComment: (reportComment) => set({ reportComment }),
  blockedUids: [],
  setBlockedUids: (blockedUids) => set((state) => ({
    blockedUids: typeof blockedUids === 'function'
      ? blockedUids(state.blockedUids)
      : blockedUids
  })),

  storyImage: null,
  setStoryImage: (storyImage) => set({ storyImage }),
  storyText: '',
  setStoryText: (storyText) => set({ storyText }),
  storySaving: false,
  setStorySaving: (storySaving) => set({ storySaving }),

  posts: [],
  setPosts: (posts) => set((state) => ({
    posts: typeof posts === 'function' ? posts(state.posts) : posts
  })),
  users: [],
  setUsers: (users) => set((state) => ({
    users: typeof users === 'function' ? users(state.users) : users
  })),
  chats: [],
  setChats: (chats) => set({ chats }),
  messages: [],
  setMessages: (messages) => set((state) => ({
    messages: typeof messages === 'function' ? messages(state.messages) : messages
  })),

  saveAppSettings: () => {
    const state = get();
    const settings = {
      dark: state.dark,
      accentColor: state.accentColor,
      uiThemeStyle: state.uiThemeStyle,
      warmNightTheme: state.warmNightTheme,
    };
    localStorage.setItem('appSettings', JSON.stringify(settings));
  }
}));
