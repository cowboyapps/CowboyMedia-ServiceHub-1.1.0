import {
  type User, type InsertUser,
  type Service, type InsertService,
  type ServiceAlert, type InsertServiceAlert, type ServiceAlertWithServices,
  type AlertUpdate, type InsertAlertUpdate,
  type NewsStory, type InsertNewsStory,
  type Promotion, type InsertPromotion,
  type Ticket, type InsertTicket,
  type TicketMessage, type InsertTicketMessage,
  type PrivateMessage, type InsertPrivateMessage,
  type TicketNotification, type InsertTicketNotification,
  type PushSubscription, type InsertPushSubscription,
  type QuickResponse, type InsertQuickResponse,
  type QuickResponseCategory, type InsertQuickResponseCategory,
  type ReportRequest, type InsertReportRequest,
  type ReportNotification, type InsertReportNotification,
  type ServiceUpdate, type InsertServiceUpdate,
  type EmailTemplate,
  type NotificationTemplate,
  type AdminRole, type InsertAdminRole,
  type TicketCategory, type InsertTicketCategory,
  type AdminChatThread, type InsertAdminChatThread,
  type AdminChatParticipant, type InsertAdminChatParticipant,
  type AdminChatMessage, type InsertAdminChatMessage,
  type BroadcastMessage, type InsertBroadcastMessage,
  type TicketTransfer, type InsertTicketTransfer,
  type AdminActivityLog, type InsertAdminActivityLog,
  type ErrorLog, type InsertErrorLog,
  type Download, type InsertDownload,
  type PasswordResetToken, type InsertPasswordResetToken,
  type WhmcsLinkVerification, type InsertWhmcsLinkVerification,
  type TotpBackupCode,
  type UrlMonitor, type InsertUrlMonitor,
  type MonitorIncident, type InsertMonitorIncident,
  type AlertDraft, type InsertAlertDraft,
  type MessageThread, type InsertMessageThread,
  type ThreadMessage, type InsertThreadMessage,
  type UserNotification, type InsertUserNotification,
  type CommunityMessage, type InsertCommunityMessage,
  type CommunityMessageEdit, type InsertCommunityMessageEdit,
  type CommunityReaction,
  type NewsReaction,
  type Poll, type PollOption,
  type ChangelogEntry, type InsertChangelogEntry,
  polls, pollOptions, pollVotes,
  type ChatWordFilter,
  type TelegramSettings,
  discordSettings,
  type DiscordSettings,
  whmcsSettings,
  type WhmcsSettings,
  type UpdateWhmcsSettingsData,
  whmcsProductMappings,
  type WhmcsProductMapping,
  storeProducts,
  type StoreProduct,
  type InsertStoreProduct,
  whmcsProductDns,
  type WhmcsProductDns,
  whmcsPendingOrders,
  type WhmcsPendingOrder,
  whmcsServiceBaselines,
  whmcsServiceAnnouncements,
  type WhmcsServiceAnnouncement,
  whmcsTicketNotifications,
  whmcsInvoiceNotifications,
  whmcsServiceNotifications,
  appSettings,
  type AppSettings,
  type BusinessHours,
  type UpdateBusinessHoursData,
  type SupportAwayMessage,
  type UpdateSupportAwayData,
  type Announcement,
  type InsertAnnouncement,
  type UpdateAnnouncement,
  type ServiceSubscriber,
  type InsertServiceSubscriber,
  type KbCategory, type InsertKbCategory, type UpdateKbCategory,
  type KbArticle, type InsertKbArticle, type UpdateKbArticle,
  type PublicStatusSubscriber,
  ticketReminderAttempts,
  users, services, serviceAlerts, alertServices, alertUpdates, newsStories, promotions, tickets, ticketMessages, privateMessages, ticketNotifications, pushSubscriptions, quickResponses, quickResponseCategories, quickResponseFavorites, reportRequests, reportNotifications, contentNotifications, serviceUpdates, hiddenServiceUpdates, emailTemplates, notificationTemplates, adminRoles, ticketCategories, adminChatThreads, adminChatParticipants, adminChatMessages, broadcastMessages, broadcastRecipients, ticketTransfers, adminActivityLogs, errorLogs, downloads, passwordResetTokens, totpBackupCodes, urlMonitors, monitorIncidents, alertDrafts, messageThreads, threadMessages, userNotifications, communityMessages, communityMessageEdits, communityReactions, newsReactions, chatWordFilters, telegramSettings, businessHours, supportAwayMessages, announcements, announcementDismissals, serviceSubscribers, kbCategories, kbArticles, publicStatusSubscribers, changelogEntries, whmcsLinkVerifications,
} from "@shared/schema";
import type { ServiceMarker, ServiceMarkerMap } from "@shared/whmcs-service-notify";
import {
  ROLLING_DRAFT_VERSION,
  planChangelogRollover,
  type RolloverActions,
} from "@shared/changelog-rollover";
import { db } from "./db";
import { eq, desc, asc, and, isNull, isNotNull, sql, inArray, gte, lt, ne } from "drizzle-orm";
import { invalidatePublicStatusCache } from "./public-status-cache";
import { DASHBOARD_RESOLUTION_LIMIT, type AlertResolution } from "@shared/dashboard-activity";

export type DashboardMetrics = {
  generatedAt: string;
  tickets: {
    open: number;
    awaitingCustomer: number;
    awaitingAdmin: number;
    openedToday: number;
    resolvedToday: number;
    avgFirstResponseMinutes7d: number | null;
    series14d: { date: string; opened: number; resolved: number }[];
  };
  services: {
    total: number;
    operational: number;
    degraded: number;
    down: number;
    activeAlerts: number;
    recentAlerts: { id: string; title: string; severity: string; status: string; createdAt: string }[];
  };
  notifications: {
    pushSent24h: number;
    pushFailed24h: number;
    emailSent24h: number;
    pushSubscriptionsTotal: number;
    pushSubscriptionsThisWeek: number;
  };
  knowledgeBase: {
    total: number;
    published: number;
    topViewed: { id: string; title: string; slug: string; viewCount: number }[];
    topZeroResultSearches: { query: string; count: number }[];
  };
  community: {
    messages24h: number;
    activeUsers7d: number;
    bannedUsers: number;
  };
  users: {
    total: number;
    customers: number;
    admins: number;
    signupsToday: number;
    signupsThisWeek: number;
  };
};

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getAllUsers(): Promise<User[]>;
  getUsersByIds(ids: string[]): Promise<User[]>;
  updateUser(id: string, data: Partial<User>): Promise<User | undefined>;
  deleteUser(id: string): Promise<void>;

  getAllServices(): Promise<Service[]>;
  getService(id: string): Promise<Service | undefined>;
  createService(service: InsertService): Promise<Service>;
  updateService(id: string, data: Partial<Service>): Promise<Service | undefined>;
  deleteService(id: string): Promise<void>;

  getAllAlerts(): Promise<ServiceAlertWithServices[]>;
  getAlert(id: string): Promise<ServiceAlertWithServices | undefined>;
  createAlert(alert: InsertServiceAlert, serviceIds: string[]): Promise<ServiceAlertWithServices>;
  updateAlert(id: string, data: Partial<ServiceAlert>): Promise<ServiceAlertWithServices | undefined>;
  setAlertServices(alertId: string, serviceIds: string[]): Promise<void>;
  recomputeServiceStatus(serviceId: string): Promise<string>;
  deleteAlert(id: string): Promise<void>;

  getAlertUpdates(alertId: string): Promise<AlertUpdate[]>;
  getRecentAlertResolutions(serviceIds: string[]): Promise<AlertResolution[]>;
  createAlertUpdate(update: InsertAlertUpdate): Promise<AlertUpdate>;
  updateAlertUpdate(id: string, data: Partial<{ message: string; imageUrl: string | null }>): Promise<AlertUpdate | undefined>;
  getAlertNotificationRecipientIds(alertId: string): Promise<string[]>;
  getPublicStatusSubscribers(): Promise<PublicStatusSubscriber[]>;
  getPublicStatusSubscriberByEmail(email: string): Promise<PublicStatusSubscriber | undefined>;
  getPublicStatusSubscriberByToken(token: string): Promise<PublicStatusSubscriber | undefined>;
  createPublicStatusSubscriber(email: string, unsubscribeToken: string): Promise<PublicStatusSubscriber>;
  deletePublicStatusSubscriberByToken(token: string): Promise<boolean>;

  getAllNews(): Promise<NewsStory[]>;
  getNewsStory(id: string): Promise<NewsStory | undefined>;
  getNewsStoriesByIds(ids: string[]): Promise<NewsStory[]>;
  createNewsStory(story: InsertNewsStory): Promise<NewsStory>;
  getAllPromotions(): Promise<Promotion[]>;
  getPromotion(id: string): Promise<Promotion | undefined>;
  createPromotion(promo: InsertPromotion): Promise<Promotion>;
  updatePromotion(id: string, data: Partial<InsertPromotion>): Promise<Promotion | undefined>;
  deletePromotion(id: string): Promise<void>;
  updateNewsStory(id: string, data: Partial<InsertNewsStory>): Promise<NewsStory | undefined>;
  deleteNewsStory(id: string): Promise<void>;

  getAllTickets(): Promise<Ticket[]>;
  getTicketsByCustomer(customerId: string): Promise<Ticket[]>;
  getTicket(id: string): Promise<Ticket | undefined>;
  createTicket(ticket: InsertTicket): Promise<Ticket>;
  updateTicket(id: string, data: Partial<Ticket>): Promise<Ticket | undefined>;

  deleteTicket(id: string): Promise<void>;

  getTicketMessages(ticketId: string, includeInternal?: boolean): Promise<TicketMessage[]>;
  getTicketMessage(id: string): Promise<TicketMessage | undefined>;
  createTicketMessage(message: InsertTicketMessage): Promise<TicketMessage>;
  updateTicketMessage(id: string, data: Partial<Pick<TicketMessage, "message">>): Promise<TicketMessage | undefined>;
  editTicketMessageWithAudit(ticketId: string, messageId: string, actorId: string, text: string, original?: string): Promise<TicketMessage | undefined>;
  deleteTicketMessage(id: string): Promise<void>;
  deleteTicketMessageWithAudit(ticketId: string, messageId: string, actorId: string): Promise<TicketMessage | undefined>;
  markTicketMessagesRead(ticketId: string, readerId: string): Promise<void>;

  createPrivateMessage(message: InsertPrivateMessage): Promise<PrivateMessage>;
  getPrivateMessagesByUser(userId: string): Promise<PrivateMessage[]>;
  getPrivateMessagesBySender(senderId: string): Promise<PrivateMessage[]>;
  getUnreadPrivateMessageCount(userId: string): Promise<number>;
  markPrivateMessageRead(id: string): Promise<PrivateMessage | undefined>;
  deletePrivateMessage(id: string): Promise<void>;

  createTicketNotification(notification: InsertTicketNotification): Promise<TicketNotification>;
  getUnreadTicketNotificationCount(userId: string): Promise<number>;
  getTicketNotificationsByUser(userId: string): Promise<TicketNotification[]>;
  markTicketNotificationsRead(userId: string): Promise<void>;
  deleteTicketNotificationsByTicket(ticketId: string): Promise<void>;

  getPushSubscriptionsByUser(userId: string): Promise<PushSubscription[]>;
  getAllPushSubscriptions(): Promise<PushSubscription[]>;
  createPushSubscription(sub: InsertPushSubscription): Promise<PushSubscription>;
  deletePushSubscription(endpoint: string): Promise<void>;
  getPushSubscriptionByEndpoint(endpoint: string): Promise<PushSubscription | undefined>;

  getAllQuickResponses(): Promise<QuickResponse[]>;
  getQuickResponse(id: string): Promise<QuickResponse | undefined>;
  createQuickResponse(qr: InsertQuickResponse): Promise<QuickResponse>;
  updateQuickResponse(id: string, data: Partial<QuickResponse>): Promise<QuickResponse | undefined>;
  deleteQuickResponse(id: string): Promise<void>;
  bumpQuickResponseUsage(id: string): Promise<QuickResponse | undefined>;

  getAllQuickResponseCategories(): Promise<QuickResponseCategory[]>;
  getQuickResponseCategory(id: string): Promise<QuickResponseCategory | undefined>;
  createQuickResponseCategory(data: InsertQuickResponseCategory): Promise<QuickResponseCategory>;
  updateQuickResponseCategory(id: string, data: Partial<QuickResponseCategory>): Promise<QuickResponseCategory | undefined>;
  deleteQuickResponseCategory(id: string): Promise<void>;
  reorderQuickResponseCategories(orderedIds: string[]): Promise<void>;

  getQuickResponseFavoriteIds(adminId: string): Promise<string[]>;
  addQuickResponseFavorite(adminId: string, responseId: string): Promise<void>;
  removeQuickResponseFavorite(adminId: string, responseId: string): Promise<void>;

  getAllReportRequests(): Promise<ReportRequest[]>;
  getReportRequestsByCustomer(customerId: string): Promise<ReportRequest[]>;
  createReportRequest(rr: InsertReportRequest): Promise<ReportRequest>;
  updateReportRequest(id: string, data: Partial<ReportRequest>): Promise<ReportRequest | undefined>;
  deleteReportRequest(id: string): Promise<void>;

  createReportNotification(notification: InsertReportNotification): Promise<ReportNotification>;
  getUnreadReportNotificationCount(userId: string): Promise<number>;
  markReportNotificationsRead(userId: string): Promise<void>;

  createContentNotification(userId: string, category: string, message: string, referenceId?: string): Promise<void>;
  createContentNotificationBulk(userIds: string[], category: string, message: string, referenceId?: string): Promise<void>;
  getUnreadContentNotificationCounts(userId: string): Promise<Record<string, number>>;
  getUnreadContentNotificationReferenceIds(userId: string, category: string): Promise<string[]>;
  markContentNotificationsRead(userId: string, category: string, ids?: string[]): Promise<void>;
  getUnreadContentEvents(userId: string, category: string): Promise<{ id: string; referenceId: string | null }[]>;

  getAllServiceUpdates(): Promise<ServiceUpdate[]>;
  createServiceUpdate(update: InsertServiceUpdate): Promise<ServiceUpdate>;
  updateServiceUpdate(id: string, data: Partial<{ title: string; description: string; matureContent: boolean }>): Promise<ServiceUpdate | undefined>;
  deleteServiceUpdate(id: string): Promise<void>;
  hideServiceUpdate(userId: string, serviceUpdateId: string): Promise<void>;
  getHiddenServiceUpdateIds(userId: string): Promise<string[]>;

  getAllEmailTemplates(): Promise<EmailTemplate[]>;
  getEmailTemplateByKey(key: string): Promise<EmailTemplate | undefined>;
  updateEmailTemplate(id: string, data: Partial<EmailTemplate>): Promise<EmailTemplate | undefined>;
  upsertEmailTemplate(data: { templateKey: string; name: string; subject: string; body: string; availableVariables: string[]; description: string }): Promise<void>;
  getAllNotificationTemplates(): Promise<NotificationTemplate[]>;
  getNotificationTemplateByKey(key: string): Promise<NotificationTemplate | undefined>;
  updateNotificationTemplate(id: string, data: Partial<NotificationTemplate>): Promise<NotificationTemplate | undefined>;
  upsertNotificationTemplate(data: { templateKey: string; title: string; body: string }): Promise<void>;

  getAllAdminRoles(): Promise<AdminRole[]>;
  getAdminRole(id: string): Promise<AdminRole | undefined>;
  createAdminRole(role: InsertAdminRole): Promise<AdminRole>;
  updateAdminRole(id: string, data: Partial<AdminRole>): Promise<AdminRole | undefined>;
  deleteAdminRole(id: string): Promise<void>;

  getAllTicketCategories(): Promise<TicketCategory[]>;
  getTicketCategory(id: string): Promise<TicketCategory | undefined>;
  createTicketCategory(cat: InsertTicketCategory): Promise<TicketCategory>;
  updateTicketCategory(id: string, data: Partial<TicketCategory>): Promise<TicketCategory | undefined>;
  deleteTicketCategory(id: string): Promise<void>;

  createAdminChatThread(thread: InsertAdminChatThread): Promise<AdminChatThread>;
  getAdminChatThreadsForUser(userId: string): Promise<AdminChatThread[]>;
  getAdminChatThread(id: string): Promise<AdminChatThread | undefined>;
  deleteAdminChatThread(id: string): Promise<void>;
  getAdminChatMessages(threadId: string): Promise<AdminChatMessage[]>;
  createAdminChatMessage(msg: InsertAdminChatMessage): Promise<AdminChatMessage>;
  addAdminChatParticipant(participant: InsertAdminChatParticipant): Promise<AdminChatParticipant>;
  getAdminChatParticipants(threadId: string): Promise<AdminChatParticipant[]>;
  markAdminChatThreadRead(threadId: string, userId: string): Promise<void>;
  getAdminChatUnreadCounts(userId: string): Promise<number>;
  getAdminChatUnreadThreadIds(userId: string): Promise<string[]>;

  createBroadcastMessage(data: InsertBroadcastMessage, recipientIds: string[]): Promise<BroadcastMessage>;
  getUnreadBroadcasts(userId: string): Promise<BroadcastMessage[]>;
  markBroadcastRead(broadcastId: string, userId: string): Promise<void>;

  createTicketTransfer(data: InsertTicketTransfer): Promise<TicketTransfer>;
  getPendingTransfersForAdmin(adminId: string): Promise<TicketTransfer[]>;
  getPendingTransferByTicketId(ticketId: string): Promise<TicketTransfer | undefined>;
  updateTicketTransfer(id: string, data: Partial<TicketTransfer>): Promise<TicketTransfer | undefined>;

  getAllDownloads(): Promise<Download[]>;
  getDownload(id: string): Promise<Download | undefined>;
  createDownload(data: InsertDownload): Promise<Download>;
  updateDownload(id: string, data: Partial<Download>): Promise<Download | undefined>;
  deleteDownload(id: string): Promise<void>;

  createActivityLog(data: InsertAdminActivityLog): Promise<AdminActivityLog>;
  getActivityLogs(filters: { category?: string; action?: string; search?: string; page?: number; limit?: number }): Promise<{ logs: AdminActivityLog[]; total: number }>;
  getActivityLog(id: string): Promise<AdminActivityLog | undefined>;

  createErrorLog(data: InsertErrorLog): Promise<ErrorLog>;
  getErrorLogs(filters: { severity?: string; source?: string; resolved?: boolean; search?: string; page?: number; limit?: number }): Promise<{ logs: ErrorLog[]; total: number }>;
  getErrorLog(id: string): Promise<ErrorLog | undefined>;
  setErrorLogResolved(id: string, resolved: boolean, resolvedBy?: string | null): Promise<ErrorLog | undefined>;
  resolveAllErrorLogs(resolvedBy: string | null, filters?: { severity?: string; source?: string; search?: string }): Promise<number>;
  countUnresolvedErrorLogsSince(since: Date): Promise<number>;
  deleteOldErrorLogs(daysOld: number): Promise<number>;
  deleteAllErrorLogs(filters?: { severity?: string; source?: string; resolved?: boolean; search?: string }): Promise<number>;

  getUserByEmail(email: string): Promise<User | undefined>;
  createPasswordResetToken(data: InsertPasswordResetToken): Promise<PasswordResetToken>;
  getPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | undefined>;
  markPasswordResetTokenUsed(id: string): Promise<void>;
  createWhmcsLinkVerification(data: InsertWhmcsLinkVerification): Promise<WhmcsLinkVerification>;
  getActiveWhmcsLinkVerification(userId: string): Promise<WhmcsLinkVerification | undefined>;
  bumpWhmcsLinkVerificationAttempts(id: string): Promise<void>;
  consumeWhmcsLinkVerification(id: string): Promise<void>;
  invalidateActiveWhmcsLinkVerifications(userId: string): Promise<void>;
  listTotpBackupCodes(userId: string): Promise<TotpBackupCode[]>;
  replaceTotpBackupCodes(userId: string, codeHashes: string[]): Promise<void>;
  markTotpBackupCodeUsed(id: string): Promise<void>;
  deleteTotpBackupCodes(userId: string): Promise<void>;

  getAllUrlMonitors(): Promise<UrlMonitor[]>;
  getUrlMonitor(id: string): Promise<UrlMonitor | undefined>;
  createUrlMonitor(data: InsertUrlMonitor): Promise<UrlMonitor>;
  updateUrlMonitor(id: string, data: Partial<UrlMonitor>): Promise<UrlMonitor | undefined>;
  deleteUrlMonitor(id: string): Promise<void>;

  getMonitorIncidents(monitorId: string): Promise<MonitorIncident[]>;
  getOpenIncident(monitorId: string): Promise<MonitorIncident | undefined>;
  getOpenIncidents(monitorId: string): Promise<MonitorIncident[]>;
  createMonitorIncident(data: InsertMonitorIncident): Promise<MonitorIncident>;
  updateMonitorIncident(id: string, data: Partial<MonitorIncident>): Promise<MonitorIncident | undefined>;
  getMonitorsByService(serviceId: string): Promise<UrlMonitor[]>;

  getAlertDrafts(status?: string): Promise<AlertDraft[]>;
  getAlertDraft(id: string): Promise<AlertDraft | undefined>;
  getAlertDraftsForMonitor(monitorId: string): Promise<AlertDraft[]>;
  createAlertDraft(data: InsertAlertDraft): Promise<AlertDraft>;
  updateAlertDraft(id: string, data: Partial<AlertDraft>): Promise<AlertDraft | undefined>;
  expireStalePendingAlertDrafts(cutoff: Date, now: Date): Promise<number>;
  purgeOldAlertDrafts(cutoff: Date): Promise<number>;
  serviceHasActiveAlert(serviceId: string): Promise<boolean>;
  getActiveAlertIdForService(serviceId: string): Promise<string | null>;
  isAlertActive(alertId: string): Promise<boolean>;

  createServiceSubscriber(data: InsertServiceSubscriber): Promise<ServiceSubscriber>;
  getServiceSubscriberByToken(token: string): Promise<ServiceSubscriber | undefined>;
  findServiceSubscriber(email: string, serviceId: string): Promise<ServiceSubscriber | undefined>;
  confirmServiceSubscriber(id: string): Promise<ServiceSubscriber | undefined>;
  deleteServiceSubscriber(id: string): Promise<void>;
  updateServiceSubscriberEvents(id: string, events: string[]): Promise<void>;
  getConfirmedSubscribersForService(serviceId: string): Promise<ServiceSubscriber[]>;

  createMessageThread(data: InsertMessageThread): Promise<MessageThread>;
  getMessageThread(id: string): Promise<MessageThread | undefined>;
  getMessageThreadsForUser(userId: string, role: string): Promise<MessageThread[]>;
  updateMessageThread(id: string, data: Partial<MessageThread>): Promise<MessageThread | undefined>;
  deleteMessageThread(id: string): Promise<void>;

  getThreadMessages(threadId: string): Promise<ThreadMessage[]>;
  createThreadMessage(data: InsertThreadMessage): Promise<ThreadMessage>;
  markThreadMessagesRead(threadId: string, userId: string): Promise<void>;
  markAllThreadMessagesRead(userId: string): Promise<void>;
  markThreadMessagesDelivered(threadId: string, recipientUserId: string): Promise<void>;
  markUndeliveredThreadMessagesForUser(userId: string): Promise<MessageThread[]>;
  getUnreadThreadMessageCount(userId: string): Promise<number>;

  createUserNotification(data: InsertUserNotification): Promise<UserNotification>;
  getUserNotifications(userId: string, limit?: number, offset?: number): Promise<UserNotification[]>;
  getUnreadUserNotificationCount(userId: string): Promise<number>;
  getUserNotification(id: string, userId: string): Promise<UserNotification | undefined>;
  markUserNotificationRead(id: string, userId: string): Promise<void>;
  dismissUserNotification(id: string, userId: string): Promise<void>;
  markAllUserNotificationsRead(userId: string): Promise<void>;
  dismissAllUserNotifications(userId: string): Promise<void>;
  markUserNotificationsByTypeRead(userId: string, types: string[]): Promise<void>;
  markUserNotificationsByReferenceRead(userId: string, referenceType: string, referenceId: string): Promise<number>;
  deleteExpiredUserNotifications(daysOld: number): Promise<number>;

  getCommunityMessages(limit?: number, before?: string): Promise<CommunityMessage[]>;
  getCommunityMessage(id: string): Promise<CommunityMessage | undefined>;
  getCommunityMessagesByIds(ids: string[]): Promise<CommunityMessage[]>;
  createCommunityMessage(data: InsertCommunityMessage): Promise<CommunityMessage>;
  updateCommunityMessageContent(id: string, content: string, editedAt: Date): Promise<CommunityMessage | undefined>;
  recordCommunityMessageEdit(edit: InsertCommunityMessageEdit): Promise<CommunityMessageEdit>;
  getCommunityMessageEditHistory(messageId: string): Promise<CommunityMessageEdit[]>;
  getCommunityMessageEditCounts(messageIds: string[]): Promise<Map<string, number>>;
  deleteCommunityMessage(id: string): Promise<void>;
  getCommunityReactions(messageIds: string[]): Promise<CommunityReaction[]>;
  toggleCommunityReaction(messageId: string, userId: string, emoji: string): Promise<{ added: boolean }>;
  getNewsReactions(storyIds: string[]): Promise<NewsReaction[]>;
  getNewsReactionsForStory(storyId: string): Promise<NewsReaction[]>;
  toggleNewsReaction(storyId: string, userId: string, emoji: string): Promise<{ added: boolean }>;
  isChatUsernameTaken(chatUsername: string, excludeUserId?: string): Promise<boolean>;

  getAllWordFilters(): Promise<ChatWordFilter[]>;
  addWordFilter(word: string): Promise<ChatWordFilter>;
  deleteWordFilter(id: string): Promise<void>;
  getBannedUsers(): Promise<User[]>;

  getTelegramSettings(): Promise<TelegramSettings | undefined>;
  updateTelegramSettings(data: { chatId?: string | null; enabled?: boolean; sendAlerts?: boolean; sendServiceUpdates?: boolean; sendNews?: boolean }): Promise<TelegramSettings>;
  getWhmcsSettings(): Promise<WhmcsSettings | undefined>;
  updateWhmcsSettings(data: UpdateWhmcsSettingsData): Promise<WhmcsSettings>;
  getUserByWhmcsClientId(whmcsClientId: number): Promise<User | undefined>;
  getWhmcsLinkedUsers(): Promise<User[]>;
  getWhmcsLinkStats(): Promise<{ linked: number; dismissed: number; unlinked: number }>;
  getWhmcsUnlinkedCustomers(): Promise<User[]>;
  getWhmcsTicketNotifyState(userId: string): Promise<Record<string, string>>;
  recordWhmcsTicketNotified(userId: string, whmcsTicketId: number, lastNotifiedReply: string): Promise<void>;
  getWhmcsInvoiceNotifyState(userId: string): Promise<Record<string, string>>;
  recordWhmcsInvoiceNotified(userId: string, whmcsInvoiceId: number, lastNotifiedStage: string): Promise<void>;
  getWhmcsServiceNotifyState(userId: string): Promise<ServiceMarkerMap>;
  recordWhmcsServiceNotified(userId: string, whmcsServiceId: number, marker: ServiceMarker): Promise<void>;
  getWhmcsServiceBaselined(userId: string): Promise<boolean>;
  recordWhmcsServiceBaselined(userId: string): Promise<void>;
  createWhmcsServiceAnnouncement(userId: string, whmcsServiceId: number, serviceName: string): Promise<boolean>;
  getUndismissedWhmcsServiceAnnouncements(userId: string): Promise<WhmcsServiceAnnouncement[]>;
  dismissWhmcsServiceAnnouncement(userId: string, id: string): Promise<void>;
  getWhmcsServiceAlerts(userId: string, limit?: number): Promise<UserNotification[]>;
  getUserNotificationsForAdmin(userId: string, limit?: number, offset?: number, type?: string | null): Promise<UserNotification[]>;
  listWhmcsProductMappings(): Promise<WhmcsProductMapping[]>;
  setWhmcsProductMappingServices(whmcsProductId: number, serviceIds: string[], productName?: string | null): Promise<WhmcsProductMapping[]>;
  reorderWhmcsProductMappings(orderedProductIds: number[]): Promise<void>;
  deleteWhmcsProductMappings(whmcsProductId: number): Promise<void>;
  listWhmcsProductDns(): Promise<WhmcsProductDns[]>;
  getWhmcsProductDns(whmcsProductId: number): Promise<WhmcsProductDns | undefined>;
  setWhmcsProductDns(whmcsProductId: number, dns: string): Promise<WhmcsProductDns | undefined>;
  listStoreProducts(): Promise<StoreProduct[]>;
  getStoreProduct(id: string): Promise<StoreProduct | undefined>;
  getStoreProductByPid(whmcsProductId: number): Promise<StoreProduct | undefined>;
  createStoreProduct(data: InsertStoreProduct): Promise<StoreProduct>;
  updateStoreProduct(id: string, data: Partial<InsertStoreProduct>): Promise<StoreProduct | undefined>;
  deleteStoreProduct(id: string): Promise<StoreProduct | undefined>;
  reorderStoreProducts(orderedIds: string[]): Promise<void>;
  createWhmcsPendingOrder(userId: string, whmcsProductId: number, whmcsInvoiceId: number | null): Promise<WhmcsPendingOrder>;
  getUnfulfilledWhmcsPendingOrders(userId: string): Promise<WhmcsPendingOrder[]>;
  markWhmcsPendingOrderFulfilled(id: string): Promise<void>;
  getDiscordSettings(): Promise<DiscordSettings | undefined>;
  updateDiscordSettings(data: { webhookUrl?: string | null; enabled?: boolean; sendAlerts?: boolean; sendServiceUpdates?: boolean; sendNews?: boolean }): Promise<DiscordSettings>;
  getAppSettings(): Promise<AppSettings>;
  updateAppSettings(data: { autoDeployEnabled?: boolean; autoDeployPausedReason?: string | null; autoDeployPausedBy?: string | null; alertDraftsEnabled?: boolean }): Promise<AppSettings>;
  getBusinessHours(): Promise<BusinessHours>;
  updateBusinessHours(data: UpdateBusinessHoursData): Promise<BusinessHours>;
  getSupportAway(): Promise<SupportAwayMessage>;
  updateSupportAway(data: UpdateSupportAwayData & { updatedBy?: string | null }): Promise<SupportAwayMessage>;

  listAnnouncements(): Promise<Announcement[]>;
  getAnnouncement(id: string): Promise<Announcement | undefined>;
  getActiveAnnouncement(): Promise<Announcement | undefined>;
  createAnnouncement(data: InsertAnnouncement & { createdByUserId: string }): Promise<Announcement>;
  updateAnnouncement(id: string, data: UpdateAnnouncement): Promise<Announcement | undefined>;
  deleteAnnouncement(id: string): Promise<void>;
  hasUserSeenAnnouncement(announcementId: string, userId: string): Promise<boolean>;
  markAnnouncementSeen(announcementId: string, userId: string): Promise<void>;

  listKbCategories(): Promise<KbCategory[]>;
  getKbCategory(id: string): Promise<KbCategory | undefined>;
  createKbCategory(data: InsertKbCategory): Promise<KbCategory>;
  updateKbCategory(id: string, data: UpdateKbCategory): Promise<KbCategory | undefined>;
  deleteKbCategory(id: string): Promise<void>;

  listKbArticles(opts?: { publishedOnly?: boolean; categoryId?: string }): Promise<KbArticle[]>;
  getKbArticleById(id: string): Promise<KbArticle | undefined>;
  getKbArticleBySlug(slug: string): Promise<KbArticle | undefined>;
  getKbArticlesBySlugs(slugs: string[]): Promise<KbArticle[]>;
  getKbCategoriesByIds(ids: string[]): Promise<KbCategory[]>;
  getAlertUpdatesForAlertIds(alertIds: string[]): Promise<AlertUpdate[]>;
  getMonitorIncidentsForMonitorIds(monitorIds: string[]): Promise<MonitorIncident[]>;
  createKbArticle(data: InsertKbArticle & { authorId: string | null }): Promise<KbArticle>;
  updateKbArticle(id: string, data: UpdateKbArticle): Promise<KbArticle | undefined>;
  deleteKbArticle(id: string): Promise<void>;
  incrementKbArticleViewCount(id: string): Promise<void>;
  recordKbArticleHelpful(id: string, helpful: boolean): Promise<KbArticle | undefined>;
  searchKbArticles(query: string, opts?: { limit?: number; publishedOnly?: boolean }): Promise<KbArticle[]>;

  getDashboardMetrics(): Promise<DashboardMetrics>;

  createPoll(data: { parentType: string; parentId: string; question: string; multiSelect: boolean; closesAt: Date | null; createdBy: string; options: string[] }): Promise<Poll & { options: PollOption[] }>;
  getPollWithOptions(id: string): Promise<(Poll & { options: PollOption[]; counts: Record<string, number>; totalVotes: number }) | undefined>;
  getUserPollVotes(pollId: string, userId: string): Promise<string[]>;
  castPollVote(pollId: string, userId: string, optionIds: string[]): Promise<void>;
  deletePoll(id: string): Promise<void>;
  getPollsForParent(parentType: string, parentIds: string[]): Promise<(Poll & { options: PollOption[]; counts: Record<string, number>; totalVotes: number })[]>;

  // Admin-editable changelog. See shared/schema.ts for table comment.
  getChangelogEntry(version: string): Promise<ChangelogEntry | undefined>;
  getAllChangelogEntries(): Promise<ChangelogEntry[]>;
  getPublishedChangelogEntries(): Promise<ChangelogEntry[]>;
  createChangelogEntry(entry: InsertChangelogEntry): Promise<ChangelogEntry>;
  updateChangelogEntry(version: string, patch: Partial<InsertChangelogEntry>): Promise<ChangelogEntry | undefined>;
  publishChangelogEntry(version: string, publishedBy: string): Promise<ChangelogEntry | undefined>;
  deleteChangelogEntry(version: string): Promise<boolean>;
  // Rolling-draft model (see shared/changelog-rollover.ts).
  getOrCreateRollingDraft(): Promise<ChangelogEntry>;
  ensureChangelogRollover(appVersion: string): Promise<RolloverActions>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(user: InsertUser): Promise<User> {
    const [created] = await db.insert(users).values(user).returning();
    return created;
  }

  async getAllUsers(): Promise<User[]> {
    return db.select().from(users);
  }

  async getUsersByIds(ids: string[]): Promise<User[]> {
    if (ids.length === 0) return [];
    return db.select().from(users).where(inArray(users.id, ids));
  }

  async updateUser(id: string, data: Partial<User>): Promise<User | undefined> {
    const [updated] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return updated;
  }

  async deleteUser(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  async getAllServices(): Promise<Service[]> {
    return db.select().from(services);
  }

  async getService(id: string): Promise<Service | undefined> {
    const [service] = await db.select().from(services).where(eq(services.id, id));
    return service;
  }

  async createService(service: InsertService): Promise<Service> {
    const [created] = await db.insert(services).values(service).returning();
    invalidatePublicStatusCache();
    return created;
  }

  async updateService(id: string, data: Partial<Service>): Promise<Service | undefined> {
    const [updated] = await db.update(services).set(data).where(eq(services.id, id)).returning();
    invalidatePublicStatusCache();
    return updated;
  }

  async deleteService(id: string): Promise<void> {
    await db.delete(services).where(eq(services.id, id));
    invalidatePublicStatusCache();
  }

  async getAllAlerts(): Promise<ServiceAlertWithServices[]> {
    const alerts = await db.select().from(serviceAlerts).orderBy(desc(serviceAlerts.createdAt));
    const links = await db.select().from(alertServices);
    const byAlert = new Map<string, string[]>();
    for (const l of links) {
      const arr = byAlert.get(l.alertId) || [];
      arr.push(l.serviceId);
      byAlert.set(l.alertId, arr);
    }
    return alerts.map(a => ({ ...a, serviceIds: byAlert.get(a.id) || [] }));
  }

  async getAlert(id: string): Promise<ServiceAlertWithServices | undefined> {
    const [alert] = await db.select().from(serviceAlerts).where(eq(serviceAlerts.id, id));
    if (!alert) return undefined;
    const links = await db.select().from(alertServices).where(eq(alertServices.alertId, id));
    return { ...alert, serviceIds: links.map(l => l.serviceId) };
  }

  async createAlert(alert: InsertServiceAlert, serviceIds: string[]): Promise<ServiceAlertWithServices> {
    const [created] = await db.insert(serviceAlerts).values(alert).returning();
    const unique = Array.from(new Set(serviceIds));
    if (unique.length > 0) {
      await db.insert(alertServices).values(unique.map(serviceId => ({ alertId: created.id, serviceId })));
    }
    invalidatePublicStatusCache();
    return { ...created, serviceIds: unique };
  }

  async updateAlert(id: string, data: Partial<ServiceAlert>): Promise<ServiceAlertWithServices | undefined> {
    const [updated] = await db.update(serviceAlerts).set(data).where(eq(serviceAlerts.id, id)).returning();
    if (!updated) return undefined;
    const links = await db.select().from(alertServices).where(eq(alertServices.alertId, id));
    invalidatePublicStatusCache();
    return { ...updated, serviceIds: links.map(l => l.serviceId) };
  }

  async setAlertServices(alertId: string, serviceIds: string[]): Promise<void> {
    const unique = Array.from(new Set(serviceIds));
    await db.delete(alertServices).where(eq(alertServices.alertId, alertId));
    if (unique.length > 0) {
      await db.insert(alertServices).values(unique.map(serviceId => ({ alertId, serviceId })));
    }
    invalidatePublicStatusCache();
  }

  async recomputeServiceStatus(serviceId: string): Promise<string> {
    // Find the most severe impact among the still-active (non-resolved) alerts
    // that cover this service. Returns "operational" when none remain.
    // Alerts in "monitoring" status are excluded: a fix has shipped and the
    // service is considered healthy while the team watches for recurrence, so
    // a monitoring alert must not drag the service (or the dashboard hero)
    // back into a problem state.
    const IMPACT_RANK: Record<string, number> = { operational: 0, maintenance: 1, degraded: 2, outage: 3 };
    const rows = await db
      .select({ impact: serviceAlerts.impact })
      .from(alertServices)
      .innerJoin(serviceAlerts, eq(alertServices.alertId, serviceAlerts.id))
      .where(and(
        eq(alertServices.serviceId, serviceId),
        ne(serviceAlerts.status, "resolved"),
        ne(serviceAlerts.status, "monitoring"),
      ));
    let best = "operational";
    let bestRank = 0;
    for (const r of rows) {
      const impact = r.impact || "degraded";
      const rank = IMPACT_RANK[impact] ?? 2;
      if (rank > bestRank) { bestRank = rank; best = impact; }
    }
    await db.update(services).set({ status: best }).where(eq(services.id, serviceId));
    invalidatePublicStatusCache();
    return best;
  }

  async deleteAlert(id: string): Promise<void> {
    await db.delete(alertUpdates).where(eq(alertUpdates.alertId, id));
    await db.delete(alertServices).where(eq(alertServices.alertId, id));
    await db.delete(serviceAlerts).where(eq(serviceAlerts.id, id));
    invalidatePublicStatusCache();
  }

  async getAlertNotificationRecipientIds(alertId: string): Promise<string[]> {
    const rows = await db.selectDistinct({ userId: userNotifications.userId })
      .from(userNotifications)
      .where(and(eq(userNotifications.referenceType, "alert"), eq(userNotifications.referenceId, alertId)));
    return rows.map(r => r.userId);
  }

  async getPublicStatusSubscribers(): Promise<PublicStatusSubscriber[]> {
    return db.select().from(publicStatusSubscribers).orderBy(desc(publicStatusSubscribers.createdAt));
  }

  async getPublicStatusSubscriberByEmail(email: string): Promise<PublicStatusSubscriber | undefined> {
    const [row] = await db.select().from(publicStatusSubscribers).where(eq(publicStatusSubscribers.email, email));
    return row;
  }

  async getPublicStatusSubscriberByToken(token: string): Promise<PublicStatusSubscriber | undefined> {
    const [row] = await db.select().from(publicStatusSubscribers).where(eq(publicStatusSubscribers.unsubscribeToken, token));
    return row;
  }

  async createPublicStatusSubscriber(email: string, unsubscribeToken: string): Promise<PublicStatusSubscriber> {
    const [created] = await db.insert(publicStatusSubscribers).values({ email, unsubscribeToken }).returning();
    return created;
  }

  async deletePublicStatusSubscriberByToken(token: string): Promise<boolean> {
    const result = await db.delete(publicStatusSubscribers).where(eq(publicStatusSubscribers.unsubscribeToken, token)).returning();
    return result.length > 0;
  }

  async getAlertUpdates(alertId: string): Promise<AlertUpdate[]> {
    return db.select().from(alertUpdates).where(eq(alertUpdates.alertId, alertId)).orderBy(desc(alertUpdates.createdAt));
  }

  async getRecentAlertResolutions(serviceIds: string[]): Promise<AlertResolution[]> {
    // Only resolved-status updates can supply a resolution message. Select the
    // event before limiting so an old report resolved today sorts ahead of news.
    const resolution = db.selectDistinctOn([alertUpdates.alertId], {
      alertId: alertUpdates.alertId, updateId: alertUpdates.id,
      message: alertUpdates.message, createdAt: alertUpdates.createdAt,
    }).from(alertUpdates).where(eq(alertUpdates.status, "resolved"))
      .orderBy(alertUpdates.alertId, desc(alertUpdates.createdAt), desc(alertUpdates.id)).as("resolution");
    const resolvedAt = sql<Date | null>`coalesce(${resolution.createdAt}, ${serviceAlerts.resolvedAt})`
      .mapWith(serviceAlerts.resolvedAt);
    return db.select({
      alertId: serviceAlerts.id, updateId: resolution.updateId,
      message: resolution.message, resolvedAt,
    }).from(serviceAlerts).leftJoin(resolution, eq(resolution.alertId, serviceAlerts.id))
      .where(and(eq(serviceAlerts.status, "resolved"), serviceIds.length
        ? inArray(serviceAlerts.id, db.select({ id: alertServices.alertId }).from(alertServices)
          .where(inArray(alertServices.serviceId, serviceIds)))
        : undefined))
      .orderBy(sql`${resolvedAt} desc nulls last`, desc(serviceAlerts.id))
      .limit(DASHBOARD_RESOLUTION_LIMIT);
  }

  async createAlertUpdate(update: InsertAlertUpdate): Promise<AlertUpdate> {
    const [created] = await db.insert(alertUpdates).values(update).returning();
    invalidatePublicStatusCache();
    return created;
  }

  async updateAlertUpdate(id: string, data: Partial<{ message: string; imageUrl: string | null }>): Promise<AlertUpdate | undefined> {
    const [updated] = await db.update(alertUpdates).set(data).where(eq(alertUpdates.id, id)).returning();
    invalidatePublicStatusCache();
    return updated;
  }

  async getAllNews(): Promise<NewsStory[]> {
    return db.select().from(newsStories).orderBy(desc(newsStories.createdAt));
  }

  async getNewsStory(id: string): Promise<NewsStory | undefined> {
    const [story] = await db.select().from(newsStories).where(eq(newsStories.id, id));
    return story;
  }

  async getNewsStoriesByIds(ids: string[]): Promise<NewsStory[]> {
    return ids.length ? db.select().from(newsStories).where(inArray(newsStories.id, ids)) : [];
  }

  async getAllPromotions(): Promise<Promotion[]> {
    return db.select().from(promotions).orderBy(desc(promotions.startsAt));
  }

  async getPromotion(id: string): Promise<Promotion | undefined> {
    const [promo] = await db.select().from(promotions).where(eq(promotions.id, id));
    return promo;
  }

  async createPromotion(promo: InsertPromotion): Promise<Promotion> {
    const [created] = await db.insert(promotions).values(promo).returning();
    return created;
  }

  async updatePromotion(id: string, data: Partial<InsertPromotion>): Promise<Promotion | undefined> {
    const [updated] = await db.update(promotions).set(data).where(eq(promotions.id, id)).returning();
    return updated;
  }

  async deletePromotion(id: string): Promise<void> {
    await db.delete(promotions).where(eq(promotions.id, id));
  }

  async createNewsStory(story: InsertNewsStory): Promise<NewsStory> {
    const [created] = await db.insert(newsStories).values(story).returning();
    return created;
  }

  async updateNewsStory(id: string, data: Partial<InsertNewsStory>): Promise<NewsStory | undefined> {
    const [updated] = await db.update(newsStories).set(data).where(eq(newsStories.id, id)).returning();
    return updated;
  }

  async deleteNewsStory(id: string): Promise<void> {
    await db.delete(newsReactions).where(eq(newsReactions.storyId, id));
    await db.delete(newsStories).where(eq(newsStories.id, id));
  }

  async getAllTickets(): Promise<Ticket[]> {
    return db.select().from(tickets).orderBy(desc(tickets.createdAt));
  }

  async getTicketsByCustomer(customerId: string): Promise<Ticket[]> {
    return db.select().from(tickets).where(eq(tickets.customerId, customerId)).orderBy(desc(tickets.createdAt));
  }

  async getTicket(id: string): Promise<Ticket | undefined> {
    const [ticket] = await db.select().from(tickets).where(eq(tickets.id, id));
    return ticket;
  }

  async createTicket(ticket: InsertTicket): Promise<Ticket> {
    const [created] = await db.insert(tickets).values(ticket).returning();
    return created;
  }

  async updateTicket(id: string, data: Partial<Ticket>): Promise<Ticket | undefined> {
    const [updated] = await db.update(tickets).set(data).where(eq(tickets.id, id)).returning();
    return updated;
  }

  async deleteTicket(id: string): Promise<void> {
    await db.delete(ticketReminderAttempts).where(eq(ticketReminderAttempts.ticketId, id));
    await db.delete(ticketMessages).where(eq(ticketMessages.ticketId, id));
    await db.delete(ticketNotifications).where(eq(ticketNotifications.ticketId, id));
    await db.delete(tickets).where(eq(tickets.id, id));
  }

  async getTicketMessages(ticketId: string, includeInternal: boolean = false): Promise<TicketMessage[]> {
    const where = includeInternal
      ? eq(ticketMessages.ticketId, ticketId)
      : and(eq(ticketMessages.ticketId, ticketId), eq(ticketMessages.isInternal, false));
    return db.select().from(ticketMessages).where(where).orderBy(ticketMessages.createdAt);
  }

  async getTicketMessage(id: string): Promise<TicketMessage | undefined> {
    const [row] = await db.select().from(ticketMessages).where(eq(ticketMessages.id, id));
    return row;
  }

  async markTicketMessagesRead(ticketId: string, readerId: string): Promise<void> {
    await db.update(ticketMessages).set({ readAt: new Date() }).where(
      and(
        eq(ticketMessages.ticketId, ticketId),
        isNull(ticketMessages.readAt),
        eq(ticketMessages.isInternal, false),
        sql`${ticketMessages.senderId} != ${readerId}`
      )
    );
  }

  async createTicketMessage(message: InsertTicketMessage): Promise<TicketMessage> {
    const [created] = await db.insert(ticketMessages).values(message).returning();
    return created;
  }

  async updateTicketMessage(id: string, data: Partial<Pick<TicketMessage, "message">>): Promise<TicketMessage | undefined> {
    const [updated] = await db.update(ticketMessages).set(data).where(eq(ticketMessages.id, id)).returning();
    return updated;
  }

  async deleteTicketMessage(id: string): Promise<void> {
    await db.delete(ticketMessages).where(eq(ticketMessages.id, id));
  }

  async editTicketMessageWithAudit(ticketId: string, messageId: string, actorId: string, text: string, original?: string): Promise<TicketMessage | undefined> {
    return db.transaction(async (tx) => {
      const [updated] = await tx.update(ticketMessages).set({ message: text, editedAt: new Date() }).where(and(
        eq(ticketMessages.id, messageId), eq(ticketMessages.ticketId, ticketId), eq(ticketMessages.senderId, actorId),
        original === undefined ? undefined : eq(ticketMessages.message, original),
      )).returning();
      if (!updated) return undefined;
      await tx.insert(adminActivityLogs).values({
        category: "ticket",
        action: updated.isInternal ? "ticket_internal_note_edited" : "ticket_message_edited",
        actorId, targetId: ticketId, targetType: "ticket",
        summary: updated.isInternal ? "Internal note edited" : "Sent ticket reply edited",
        // Do not retain old/new message bodies after Delete for everyone.
        details: JSON.stringify({ messageId }),
      });
      return updated;
    });
  }

  async deleteTicketMessageWithAudit(ticketId: string, messageId: string, actorId: string): Promise<TicketMessage | undefined> {
    return db.transaction(async (tx) => {
      const [removed] = await tx.delete(ticketMessages).where(and(
        eq(ticketMessages.id, messageId), eq(ticketMessages.ticketId, ticketId),
      )).returning();
      if (!removed) return undefined;
      await tx.insert(adminActivityLogs).values({
        category: "ticket",
        action: removed.isInternal ? "ticket_internal_note_deleted" : "ticket_message_deleted",
        actorId, targetId: ticketId, targetType: "ticket",
        summary: removed.isInternal ? "Internal note deleted" : "Ticket message deleted for everyone",
        details: JSON.stringify({ messageId, deletedAt: new Date().toISOString() }),
      });
      return removed;
    });
  }

  async createPrivateMessage(message: InsertPrivateMessage): Promise<PrivateMessage> {
    const [created] = await db.insert(privateMessages).values(message).returning();
    return created;
  }

  async getPrivateMessagesByUser(userId: string): Promise<PrivateMessage[]> {
    return db.select().from(privateMessages).where(eq(privateMessages.recipientId, userId)).orderBy(desc(privateMessages.createdAt));
  }

  async getUnreadPrivateMessageCount(userId: string): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)::int` }).from(privateMessages).where(and(eq(privateMessages.recipientId, userId), isNull(privateMessages.readAt)));
    return result[0]?.count ?? 0;
  }

  async getPrivateMessagesBySender(senderId: string): Promise<PrivateMessage[]> {
    return db.select().from(privateMessages).where(eq(privateMessages.senderId, senderId)).orderBy(desc(privateMessages.createdAt));
  }

  async markPrivateMessageRead(id: string): Promise<PrivateMessage | undefined> {
    const [updated] = await db.update(privateMessages).set({ readAt: new Date() }).where(eq(privateMessages.id, id)).returning();
    return updated;
  }

  async deletePrivateMessage(id: string): Promise<void> {
    await db.delete(privateMessages).where(eq(privateMessages.id, id));
  }

  async createTicketNotification(notification: InsertTicketNotification): Promise<TicketNotification> {
    const [created] = await db.insert(ticketNotifications).values(notification).returning();
    return created;
  }

  async getUnreadTicketNotificationCount(userId: string): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)::int` }).from(ticketNotifications).where(and(eq(ticketNotifications.userId, userId), isNull(ticketNotifications.readAt)));
    return result[0]?.count ?? 0;
  }

  async getTicketNotificationsByUser(userId: string): Promise<TicketNotification[]> {
    return db.select().from(ticketNotifications).where(eq(ticketNotifications.userId, userId)).orderBy(desc(ticketNotifications.createdAt));
  }

  async markTicketNotificationsRead(userId: string): Promise<void> {
    await db.update(ticketNotifications).set({ readAt: new Date() }).where(and(eq(ticketNotifications.userId, userId), isNull(ticketNotifications.readAt)));
  }

  async deleteTicketNotificationsByTicket(ticketId: string): Promise<void> {
    await db.delete(ticketNotifications).where(eq(ticketNotifications.ticketId, ticketId));
  }

  async getPushSubscriptionsByUser(userId: string): Promise<PushSubscription[]> {
    return db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  }

  async getAllPushSubscriptions(): Promise<PushSubscription[]> {
    return db.select().from(pushSubscriptions);
  }

  async createPushSubscription(sub: InsertPushSubscription): Promise<PushSubscription> {
    const existing = await this.getPushSubscriptionByEndpoint(sub.endpoint);
    if (existing) {
      const [updated] = await db.update(pushSubscriptions).set(sub).where(eq(pushSubscriptions.endpoint, sub.endpoint)).returning();
      return updated;
    }
    const [created] = await db.insert(pushSubscriptions).values(sub).returning();
    return created;
  }

  async deletePushSubscription(endpoint: string): Promise<void> {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  }

  async getPushSubscriptionByEndpoint(endpoint: string): Promise<PushSubscription | undefined> {
    const [sub] = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
    return sub;
  }

  async getAllQuickResponses(): Promise<QuickResponse[]> {
    return db.select().from(quickResponses).orderBy(desc(quickResponses.createdAt));
  }

  async getQuickResponse(id: string): Promise<QuickResponse | undefined> {
    const [qr] = await db.select().from(quickResponses).where(eq(quickResponses.id, id));
    return qr;
  }

  async createQuickResponse(qr: InsertQuickResponse): Promise<QuickResponse> {
    const [created] = await db.insert(quickResponses).values(qr).returning();
    return created;
  }

  async updateQuickResponse(id: string, data: Partial<QuickResponse>): Promise<QuickResponse | undefined> {
    const [updated] = await db.update(quickResponses).set(data).where(eq(quickResponses.id, id)).returning();
    return updated;
  }

  async deleteQuickResponse(id: string): Promise<void> {
    await db.delete(quickResponseFavorites).where(eq(quickResponseFavorites.responseId, id));
    await db.delete(quickResponses).where(eq(quickResponses.id, id));
  }

  async bumpQuickResponseUsage(id: string): Promise<QuickResponse | undefined> {
    const [updated] = await db
      .update(quickResponses)
      .set({ usageCount: sql`${quickResponses.usageCount} + 1` })
      .where(eq(quickResponses.id, id))
      .returning();
    return updated;
  }

  async getAllQuickResponseCategories(): Promise<QuickResponseCategory[]> {
    return db
      .select()
      .from(quickResponseCategories)
      .orderBy(quickResponseCategories.sortOrder, quickResponseCategories.createdAt);
  }

  async getQuickResponseCategory(id: string): Promise<QuickResponseCategory | undefined> {
    const [cat] = await db.select().from(quickResponseCategories).where(eq(quickResponseCategories.id, id));
    return cat;
  }

  async createQuickResponseCategory(data: InsertQuickResponseCategory): Promise<QuickResponseCategory> {
    const [created] = await db.insert(quickResponseCategories).values(data).returning();
    return created;
  }

  async updateQuickResponseCategory(id: string, data: Partial<QuickResponseCategory>): Promise<QuickResponseCategory | undefined> {
    const [updated] = await db.update(quickResponseCategories).set(data).where(eq(quickResponseCategories.id, id)).returning();
    return updated;
  }

  async deleteQuickResponseCategory(id: string): Promise<void> {
    await db.update(quickResponses).set({ categoryId: null }).where(eq(quickResponses.categoryId, id));
    await db.delete(quickResponseCategories).where(eq(quickResponseCategories.id, id));
  }

  async reorderQuickResponseCategories(orderedIds: string[]): Promise<void> {
    for (let i = 0; i < orderedIds.length; i++) {
      await db
        .update(quickResponseCategories)
        .set({ sortOrder: i })
        .where(eq(quickResponseCategories.id, orderedIds[i]));
    }
  }

  async getQuickResponseFavoriteIds(adminId: string): Promise<string[]> {
    const rows = await db
      .select({ responseId: quickResponseFavorites.responseId })
      .from(quickResponseFavorites)
      .where(eq(quickResponseFavorites.adminId, adminId));
    return rows.map((r) => r.responseId);
  }

  async addQuickResponseFavorite(adminId: string, responseId: string): Promise<void> {
    const existing = await db
      .select()
      .from(quickResponseFavorites)
      .where(and(eq(quickResponseFavorites.adminId, adminId), eq(quickResponseFavorites.responseId, responseId)));
    if (existing.length > 0) return;
    await db.insert(quickResponseFavorites).values({ adminId, responseId });
  }

  async removeQuickResponseFavorite(adminId: string, responseId: string): Promise<void> {
    await db
      .delete(quickResponseFavorites)
      .where(and(eq(quickResponseFavorites.adminId, adminId), eq(quickResponseFavorites.responseId, responseId)));
  }

  async getAllReportRequests(): Promise<ReportRequest[]> {
    return db.select().from(reportRequests).orderBy(desc(reportRequests.createdAt));
  }

  async getReportRequestsByCustomer(customerId: string): Promise<ReportRequest[]> {
    return db.select().from(reportRequests).where(eq(reportRequests.customerId, customerId)).orderBy(desc(reportRequests.createdAt));
  }

  async createReportRequest(rr: InsertReportRequest): Promise<ReportRequest> {
    const [created] = await db.insert(reportRequests).values(rr).returning();
    return created;
  }

  async updateReportRequest(id: string, data: Partial<ReportRequest>): Promise<ReportRequest | undefined> {
    const [updated] = await db.update(reportRequests).set(data).where(eq(reportRequests.id, id)).returning();
    return updated;
  }

  async deleteReportRequest(id: string): Promise<void> {
    await db.delete(reportRequests).where(eq(reportRequests.id, id));
  }

  async createReportNotification(notification: InsertReportNotification): Promise<ReportNotification> {
    const [created] = await db.insert(reportNotifications).values(notification).returning();
    return created;
  }

  async getUnreadReportNotificationCount(userId: string): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(reportNotifications).where(and(eq(reportNotifications.userId, userId), isNull(reportNotifications.readAt)));
    return Number(result[0]?.count ?? 0);
  }

  async markReportNotificationsRead(userId: string): Promise<void> {
    await db.update(reportNotifications).set({ readAt: new Date() }).where(and(eq(reportNotifications.userId, userId), isNull(reportNotifications.readAt)));
  }

  async createContentNotification(userId: string, category: string, message: string, referenceId?: string): Promise<void> {
    await db.insert(contentNotifications).values({ userId, category, message, referenceId: referenceId || null });
  }

  async createContentNotificationBulk(userIds: string[], category: string, message: string, referenceId?: string): Promise<void> {
    if (userIds.length === 0) return;
    const values = userIds.map(userId => ({ userId, category, message, referenceId: referenceId || null }));
    await db.insert(contentNotifications).values(values);
  }

  async getUnreadContentNotificationCounts(userId: string): Promise<Record<string, number>> {
    const results = await db.select({
      category: contentNotifications.category,
      count: sql<number>`count(*)`,
    }).from(contentNotifications).where(and(eq(contentNotifications.userId, userId), isNull(contentNotifications.readAt))).groupBy(contentNotifications.category);
    const counts: Record<string, number> = {};
    for (const r of results) {
      counts[r.category] = Number(r.count);
    }
    return counts;
  }

  async getUnreadContentNotificationReferenceIds(userId: string, category: string): Promise<string[]> {
    if (category === "alerts") {
      return [...new Set((await this.getUnreadContentEvents(userId, category)).map(event => event.referenceId).filter((id): id is string => !!id))];
    }
    const results = await db.select({ referenceId: contentNotifications.referenceId })
      .from(contentNotifications)
      .where(and(
        eq(contentNotifications.userId, userId),
        eq(contentNotifications.category, category),
        isNull(contentNotifications.readAt),
      ));
    return results.map(r => r.referenceId).filter(Boolean) as string[];
  }

  async getUnreadContentEvents(userId: string, category: string) {
    const content = await db.select({ id: contentNotifications.id, referenceId: contentNotifications.referenceId }).from(contentNotifications)
      .where(and(eq(contentNotifications.userId, userId), eq(contentNotifications.category, category), isNull(contentNotifications.readAt)));
    if (category !== "alerts") return content;
    const bells = await db.select({ id: userNotifications.id, referenceId: userNotifications.referenceId }).from(userNotifications)
      .where(and(eq(userNotifications.userId, userId), eq(userNotifications.type, "alert"), isNull(userNotifications.readAt), isNull(userNotifications.dismissedAt)));
    // Snapshot IDs are opaque to clients. Prefixing bell IDs keeps both stores
    // exact without confusing them with content-notification IDs.
    return [...content, ...bells.map(event => ({ ...event, id: `bell:${event.id}` }))];
  }

  async markContentNotificationsRead(userId: string, category: string, ids?: string[]): Promise<void> {
    if (ids && !ids.length) return;
    if (category === "alerts" && ids) {
      const contentIds = ids.filter(id => !id.startsWith("bell:"));
      const bellIds = ids.filter(id => id.startsWith("bell:")).map(id => id.slice(5));
      await db.transaction(async tx => {
        const readAt = new Date();
        if (contentIds.length) await tx.update(contentNotifications).set({ readAt }).where(and(eq(contentNotifications.userId, userId), eq(contentNotifications.category, category), isNull(contentNotifications.readAt), inArray(contentNotifications.id, contentIds)));
        if (bellIds.length) await tx.update(userNotifications).set({ readAt }).where(and(eq(userNotifications.userId, userId), eq(userNotifications.type, "alert"), isNull(userNotifications.readAt), isNull(userNotifications.dismissedAt), inArray(userNotifications.id, bellIds)));
      });
      return;
    }
    await db.update(contentNotifications).set({ readAt: new Date() }).where(and(eq(contentNotifications.userId, userId), eq(contentNotifications.category, category), isNull(contentNotifications.readAt), ids ? inArray(contentNotifications.id, ids) : undefined));
  }

  async getAllServiceUpdates(): Promise<ServiceUpdate[]> {
    return db.select().from(serviceUpdates).orderBy(desc(serviceUpdates.createdAt));
  }

  async createServiceUpdate(update: InsertServiceUpdate): Promise<ServiceUpdate> {
    const [created] = await db.insert(serviceUpdates).values(update).returning();
    invalidatePublicStatusCache();
    return created;
  }

  async updateServiceUpdate(id: string, data: Partial<{ title: string; description: string; matureContent: boolean }>): Promise<ServiceUpdate | undefined> {
    const [updated] = await db.update(serviceUpdates).set(data).where(eq(serviceUpdates.id, id)).returning();
    invalidatePublicStatusCache();
    return updated;
  }

  async deleteServiceUpdate(id: string): Promise<void> {
    await db.delete(hiddenServiceUpdates).where(eq(hiddenServiceUpdates.serviceUpdateId, id));
    await db.delete(serviceUpdates).where(eq(serviceUpdates.id, id));
    invalidatePublicStatusCache();
  }

  async hideServiceUpdate(userId: string, serviceUpdateId: string): Promise<void> {
    await db.insert(hiddenServiceUpdates).values({ userId, serviceUpdateId }).onConflictDoNothing();
  }

  async getHiddenServiceUpdateIds(userId: string): Promise<string[]> {
    const rows = await db.select({ serviceUpdateId: hiddenServiceUpdates.serviceUpdateId })
      .from(hiddenServiceUpdates)
      .where(eq(hiddenServiceUpdates.userId, userId));
    return rows.map(r => r.serviceUpdateId);
  }

  async getAllEmailTemplates(): Promise<EmailTemplate[]> {
    return db.select().from(emailTemplates).orderBy(emailTemplates.name);
  }

  async getEmailTemplateByKey(key: string): Promise<EmailTemplate | undefined> {
    const [template] = await db.select().from(emailTemplates).where(eq(emailTemplates.templateKey, key));
    return template;
  }

  async updateEmailTemplate(id: string, data: Partial<EmailTemplate>): Promise<EmailTemplate | undefined> {
    const [updated] = await db.update(emailTemplates).set(data).where(eq(emailTemplates.id, id)).returning();
    return updated;
  }

  async upsertEmailTemplate(data: { templateKey: string; name: string; subject: string; body: string; availableVariables: string[]; description: string }): Promise<void> {
    const existing = await this.getEmailTemplateByKey(data.templateKey);
    if (!existing) {
      await db.insert(emailTemplates).values(data);
    } else if (existing.customized) {
      const existingVars = JSON.stringify(existing.availableVariables?.sort() || []);
      const newVars = JSON.stringify([...data.availableVariables].sort());
      if (existingVars !== newVars) {
        await db.update(emailTemplates).set({
          availableVariables: data.availableVariables,
          description: data.description,
        }).where(eq(emailTemplates.templateKey, data.templateKey));
      }
    } else {
      const existingVars = JSON.stringify(existing.availableVariables?.sort() || []);
      const newVars = JSON.stringify([...data.availableVariables].sort());
      if (existingVars !== newVars || existing.body !== data.body || existing.subject !== data.subject) {
        await db.update(emailTemplates).set({
          body: data.body,
          subject: data.subject,
          availableVariables: data.availableVariables,
          description: data.description,
        }).where(eq(emailTemplates.templateKey, data.templateKey));
      }
    }
  }

  async getAllNotificationTemplates(): Promise<NotificationTemplate[]> {
    return db.select().from(notificationTemplates).orderBy(notificationTemplates.templateKey);
  }

  async getNotificationTemplateByKey(key: string): Promise<NotificationTemplate | undefined> {
    const [template] = await db.select().from(notificationTemplates).where(eq(notificationTemplates.templateKey, key));
    return template;
  }

  async updateNotificationTemplate(id: string, data: Partial<NotificationTemplate>): Promise<NotificationTemplate | undefined> {
    const [updated] = await db.update(notificationTemplates).set(data).where(eq(notificationTemplates.id, id)).returning();
    return updated;
  }

  async upsertNotificationTemplate(data: { templateKey: string; title: string; body: string }): Promise<void> {
    const existing = await this.getNotificationTemplateByKey(data.templateKey);
    if (!existing) {
      await db.insert(notificationTemplates).values(data);
    } else if (!existing.customized) {
      // Keep non-customized rows in sync with code defaults; never clobber an
      // admin's customized wording.
      if (existing.title !== data.title || existing.body !== data.body) {
        await db.update(notificationTemplates).set({
          title: data.title,
          body: data.body,
        }).where(eq(notificationTemplates.templateKey, data.templateKey));
      }
    }
  }

  async getAllAdminRoles(): Promise<AdminRole[]> {
    return db.select().from(adminRoles).orderBy(adminRoles.name);
  }

  async getAdminRole(id: string): Promise<AdminRole | undefined> {
    const [role] = await db.select().from(adminRoles).where(eq(adminRoles.id, id));
    return role;
  }

  async createAdminRole(role: InsertAdminRole): Promise<AdminRole> {
    const [created] = await db.insert(adminRoles).values(role).returning();
    return created;
  }

  async updateAdminRole(id: string, data: Partial<AdminRole>): Promise<AdminRole | undefined> {
    const [updated] = await db.update(adminRoles).set(data).where(eq(adminRoles.id, id)).returning();
    return updated;
  }

  async deleteAdminRole(id: string): Promise<void> {
    await db.update(users).set({ adminRoleId: null }).where(eq(users.adminRoleId, id));
    await db.delete(adminRoles).where(eq(adminRoles.id, id));
  }

  async getAllTicketCategories(): Promise<TicketCategory[]> {
    return db.select().from(ticketCategories).orderBy(ticketCategories.name);
  }

  async getTicketCategory(id: string): Promise<TicketCategory | undefined> {
    const [cat] = await db.select().from(ticketCategories).where(eq(ticketCategories.id, id));
    return cat;
  }

  async createTicketCategory(cat: InsertTicketCategory): Promise<TicketCategory> {
    const [created] = await db.insert(ticketCategories).values(cat).returning();
    return created;
  }

  async updateTicketCategory(id: string, data: Partial<TicketCategory>): Promise<TicketCategory | undefined> {
    const [updated] = await db.update(ticketCategories).set(data).where(eq(ticketCategories.id, id)).returning();
    return updated;
  }

  async deleteTicketCategory(id: string): Promise<void> {
    await db.delete(ticketCategories).where(eq(ticketCategories.id, id));
  }

  async createAdminChatThread(thread: InsertAdminChatThread): Promise<AdminChatThread> {
    const [created] = await db.insert(adminChatThreads).values(thread).returning();
    return created;
  }

  async getAdminChatThreadsForUser(userId: string): Promise<AdminChatThread[]> {
    const participantRows = await db.select({ threadId: adminChatParticipants.threadId })
      .from(adminChatParticipants)
      .where(eq(adminChatParticipants.userId, userId));
    const threadIds = participantRows.map(r => r.threadId);
    if (threadIds.length === 0) return [];
    const threads = await db.select().from(adminChatThreads)
      .where(inArray(adminChatThreads.id, threadIds))
      .orderBy(desc(adminChatThreads.createdAt));
    return threads;
  }

  async getAdminChatThread(id: string): Promise<AdminChatThread | undefined> {
    const [thread] = await db.select().from(adminChatThreads).where(eq(adminChatThreads.id, id));
    return thread;
  }

  async deleteAdminChatThread(id: string): Promise<void> {
    await db.delete(adminChatMessages).where(eq(adminChatMessages.threadId, id));
    await db.delete(adminChatParticipants).where(eq(adminChatParticipants.threadId, id));
    await db.delete(adminChatThreads).where(eq(adminChatThreads.id, id));
  }

  async getAdminChatMessages(threadId: string): Promise<AdminChatMessage[]> {
    return db.select().from(adminChatMessages)
      .where(eq(adminChatMessages.threadId, threadId))
      .orderBy(adminChatMessages.createdAt);
  }

  async createAdminChatMessage(msg: InsertAdminChatMessage): Promise<AdminChatMessage> {
    const [created] = await db.insert(adminChatMessages).values(msg).returning();
    return created;
  }

  async addAdminChatParticipant(participant: InsertAdminChatParticipant): Promise<AdminChatParticipant> {
    const [created] = await db.insert(adminChatParticipants).values(participant).returning();
    return created;
  }

  async getAdminChatParticipants(threadId: string): Promise<AdminChatParticipant[]> {
    return db.select().from(adminChatParticipants)
      .where(eq(adminChatParticipants.threadId, threadId));
  }

  async markAdminChatThreadRead(threadId: string, userId: string): Promise<void> {
    await db.update(adminChatParticipants)
      .set({ lastReadAt: new Date() })
      .where(and(
        eq(adminChatParticipants.threadId, threadId),
        eq(adminChatParticipants.userId, userId)
      ));
  }

  async getAdminChatUnreadCounts(userId: string): Promise<number> {
    const participantRows = await db.select({
      threadId: adminChatParticipants.threadId,
      lastReadAt: adminChatParticipants.lastReadAt,
    }).from(adminChatParticipants)
      .where(eq(adminChatParticipants.userId, userId));
    if (participantRows.length === 0) return 0;
    let count = 0;
    for (const row of participantRows) {
      let query = db.select({ id: adminChatMessages.id }).from(adminChatMessages)
        .where(
          row.lastReadAt
            ? and(
                eq(adminChatMessages.threadId, row.threadId),
                sql`${adminChatMessages.createdAt} > ${row.lastReadAt}`,
                sql`${adminChatMessages.senderId} != ${userId}`
              )
            : and(
                eq(adminChatMessages.threadId, row.threadId),
                sql`${adminChatMessages.senderId} != ${userId}`
              )
        );
      const msgs = await query;
      if (msgs.length > 0) count++;
    }
    return count;
  }

  async getAdminChatUnreadThreadIds(userId: string): Promise<string[]> {
    const participantRows = await db.select({
      threadId: adminChatParticipants.threadId,
      lastReadAt: adminChatParticipants.lastReadAt,
    }).from(adminChatParticipants)
      .where(eq(adminChatParticipants.userId, userId));
    if (participantRows.length === 0) return [];
    const unreadIds: string[] = [];
    for (const row of participantRows) {
      const msgs = await db.select({ id: adminChatMessages.id }).from(adminChatMessages)
        .where(
          row.lastReadAt
            ? and(
                eq(adminChatMessages.threadId, row.threadId),
                sql`${adminChatMessages.createdAt} > ${row.lastReadAt}`,
                sql`${adminChatMessages.senderId} != ${userId}`
              )
            : and(
                eq(adminChatMessages.threadId, row.threadId),
                sql`${adminChatMessages.senderId} != ${userId}`
              )
        );
      if (msgs.length > 0) unreadIds.push(row.threadId);
    }
    return unreadIds;
  }

  async createBroadcastMessage(data: InsertBroadcastMessage, recipientIds: string[]): Promise<BroadcastMessage> {
    const [msg] = await db.insert(broadcastMessages).values(data).returning();
    for (const recipientId of recipientIds) {
      await db.insert(broadcastRecipients).values({ broadcastId: msg.id, recipientId });
    }
    return msg;
  }

  async getUnreadBroadcasts(userId: string): Promise<BroadcastMessage[]> {
    const rows = await db.select({
      broadcastId: broadcastRecipients.broadcastId,
    }).from(broadcastRecipients)
      .where(and(
        eq(broadcastRecipients.recipientId, userId),
        isNull(broadcastRecipients.readAt)
      ));
    if (rows.length === 0) return [];
    const ids = rows.map(r => r.broadcastId);
    const msgs = await db.select().from(broadcastMessages)
      .where(inArray(broadcastMessages.id, ids))
      .orderBy(broadcastMessages.createdAt);
    return msgs;
  }

  async markBroadcastRead(broadcastId: string, userId: string): Promise<void> {
    await db.update(broadcastRecipients)
      .set({ readAt: new Date() })
      .where(and(
        eq(broadcastRecipients.broadcastId, broadcastId),
        eq(broadcastRecipients.recipientId, userId)
      ));
  }

  async createTicketTransfer(data: InsertTicketTransfer): Promise<TicketTransfer> {
    const [transfer] = await db.insert(ticketTransfers).values(data).returning();
    return transfer;
  }

  async getPendingTransfersForAdmin(adminId: string): Promise<TicketTransfer[]> {
    return db.select().from(ticketTransfers)
      .where(and(eq(ticketTransfers.toAdminId, adminId), eq(ticketTransfers.status, "pending")))
      .orderBy(desc(ticketTransfers.createdAt));
  }

  async getPendingTransferByTicketId(ticketId: string): Promise<TicketTransfer | undefined> {
    const [transfer] = await db.select().from(ticketTransfers)
      .where(and(eq(ticketTransfers.ticketId, ticketId), eq(ticketTransfers.status, "pending")));
    return transfer;
  }

  async updateTicketTransfer(id: string, data: Partial<TicketTransfer>): Promise<TicketTransfer | undefined> {
    const [transfer] = await db.update(ticketTransfers).set(data).where(eq(ticketTransfers.id, id)).returning();
    return transfer;
  }

  async createActivityLog(data: InsertAdminActivityLog): Promise<AdminActivityLog> {
    const [log] = await db.insert(adminActivityLogs).values(data).returning();
    return log;
  }

  async getActivityLogs(filters: { category?: string; action?: string; search?: string; page?: number; limit?: number }): Promise<{ logs: AdminActivityLog[]; total: number }> {
    const page = filters.page || 1;
    const limit = filters.limit || 50;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (filters.category) conditions.push(eq(adminActivityLogs.category, filters.category));
    if (filters.action) conditions.push(eq(adminActivityLogs.action, filters.action));
    if (filters.search) conditions.push(sql`${adminActivityLogs.summary} ILIKE ${'%' + filters.search + '%'}`);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const logs = await db.select().from(adminActivityLogs).where(where).orderBy(desc(adminActivityLogs.createdAt)).limit(limit).offset(offset);
    const [countResult] = await db.select({ count: sql<number>`count(*)::int` }).from(adminActivityLogs).where(where);
    return { logs, total: countResult?.count || 0 };
  }

  async getActivityLog(id: string): Promise<AdminActivityLog | undefined> {
    const [log] = await db.select().from(adminActivityLogs).where(eq(adminActivityLogs.id, id));
    return log;
  }

  async createErrorLog(data: InsertErrorLog): Promise<ErrorLog> {
    const [log] = await db.insert(errorLogs).values(data).returning();
    return log;
  }

  async getErrorLogs(filters: { severity?: string; source?: string; resolved?: boolean; search?: string; page?: number; limit?: number }): Promise<{ logs: ErrorLog[]; total: number }> {
    const page = filters.page || 1;
    const limit = filters.limit || 50;
    const offset = (page - 1) * limit;
    const conditions = [];
    if (filters.severity) conditions.push(eq(errorLogs.severity, filters.severity));
    if (filters.source) conditions.push(eq(errorLogs.source, filters.source));
    if (filters.resolved === true) conditions.push(isNotNull(errorLogs.resolvedAt));
    if (filters.resolved === false) conditions.push(isNull(errorLogs.resolvedAt));
    if (filters.search) conditions.push(sql`(${errorLogs.summary} ILIKE ${'%' + filters.search + '%'} OR ${errorLogs.details} ILIKE ${'%' + filters.search + '%'})`);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const logs = await db.select().from(errorLogs).where(where).orderBy(desc(errorLogs.createdAt)).limit(limit).offset(offset);
    const [countResult] = await db.select({ count: sql<number>`count(*)::int` }).from(errorLogs).where(where);
    return { logs, total: countResult?.count || 0 };
  }

  async getErrorLog(id: string): Promise<ErrorLog | undefined> {
    const [log] = await db.select().from(errorLogs).where(eq(errorLogs.id, id));
    return log;
  }

  async setErrorLogResolved(id: string, resolved: boolean, resolvedBy?: string | null): Promise<ErrorLog | undefined> {
    const [log] = await db.update(errorLogs)
      .set({ resolvedAt: resolved ? new Date() : null, resolvedBy: resolved ? (resolvedBy ?? null) : null })
      .where(eq(errorLogs.id, id))
      .returning();
    return log;
  }

  async countUnresolvedErrorLogsSince(since: Date): Promise<number> {
    const [r] = await db.select({ count: sql<number>`count(*)::int` })
      .from(errorLogs)
      .where(and(isNull(errorLogs.resolvedAt), sql`${errorLogs.createdAt} >= ${since}`));
    return r?.count || 0;
  }

  async resolveAllErrorLogs(resolvedBy: string | null, filters?: { severity?: string; source?: string; search?: string }): Promise<number> {
    const conditions = [isNull(errorLogs.resolvedAt)];
    if (filters?.severity) conditions.push(eq(errorLogs.severity, filters.severity));
    if (filters?.source) conditions.push(eq(errorLogs.source, filters.source));
    if (filters?.search) conditions.push(sql`(${errorLogs.summary} ILIKE ${'%' + filters.search + '%'} OR ${errorLogs.details} ILIKE ${'%' + filters.search + '%'})`);
    const result = await db.update(errorLogs)
      .set({ resolvedAt: new Date(), resolvedBy: resolvedBy ?? null })
      .where(and(...conditions));
    return result.rowCount ?? 0;
  }

  async deleteOldErrorLogs(daysOld: number): Promise<number> {
    const cutoff = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
    const result = await db.delete(errorLogs).where(sql`${errorLogs.createdAt} < ${cutoff}`);
    return result.rowCount ?? 0;
  }

  async deleteAllErrorLogs(filters?: { severity?: string; source?: string; resolved?: boolean; search?: string }): Promise<number> {
    const conditions = [];
    if (filters?.severity) conditions.push(eq(errorLogs.severity, filters.severity));
    if (filters?.source) conditions.push(eq(errorLogs.source, filters.source));
    if (filters?.resolved === true) conditions.push(isNotNull(errorLogs.resolvedAt));
    if (filters?.resolved === false) conditions.push(isNull(errorLogs.resolvedAt));
    if (filters?.search) conditions.push(sql`(${errorLogs.summary} ILIKE ${'%' + filters.search + '%'} OR ${errorLogs.details} ILIKE ${'%' + filters.search + '%'})`);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const result = await db.delete(errorLogs).where(where);
    return result.rowCount ?? 0;
  }

  async getAllDownloads(): Promise<Download[]> {
    return db.select().from(downloads).orderBy(desc(downloads.createdAt));
  }

  async getDownload(id: string): Promise<Download | undefined> {
    const [dl] = await db.select().from(downloads).where(eq(downloads.id, id));
    return dl;
  }

  async createDownload(data: InsertDownload): Promise<Download> {
    const [dl] = await db.insert(downloads).values(data).returning();
    return dl;
  }

  async updateDownload(id: string, data: Partial<Download>): Promise<Download | undefined> {
    const [dl] = await db.update(downloads).set(data).where(eq(downloads.id, id)).returning();
    return dl;
  }

  async deleteDownload(id: string): Promise<void> {
    await db.delete(downloads).where(eq(downloads.id, id));
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async listWhmcsProductMappings(): Promise<WhmcsProductMapping[]> {
    return db
      .select()
      .from(whmcsProductMappings)
      .orderBy(asc(whmcsProductMappings.sortOrder), asc(whmcsProductMappings.createdAt));
  }

  // Replace the full set of services mapped to a WHMCS product in one shot:
  // delete the product's existing rows, then insert the (de-duped) new set.
  // Passing an empty array clears the mapping entirely. Mirrors setAlertServices.
  // The product's display position (sortOrder) is preserved across edits; a
  // brand-new product is appended to the end of the list.
  async setWhmcsProductMappingServices(whmcsProductId: number, serviceIds: string[], productName?: string | null): Promise<WhmcsProductMapping[]> {
    const unique = Array.from(new Set(serviceIds));
    const [existing] = await db
      .select({ sortOrder: whmcsProductMappings.sortOrder, whmcsProductName: whmcsProductMappings.whmcsProductName })
      .from(whmcsProductMappings)
      .where(eq(whmcsProductMappings.whmcsProductId, whmcsProductId))
      .limit(1);
    let sortOrder = existing?.sortOrder;
    if (sortOrder === undefined) {
      const [{ max } = { max: null }] = await db
        .select({ max: sql<number | null>`max(${whmcsProductMappings.sortOrder})` })
        .from(whmcsProductMappings);
      sortOrder = max === null || max === undefined ? 0 : max + 1;
    }
    // Capture the freshly-resolved name when the caller supplies one; otherwise
    // keep whatever we last stored so an edit (which may happen when the product
    // is no longer resolvable live) never wipes a previously-captured name.
    const trimmed = typeof productName === "string" ? productName.trim() : "";
    const nameToStore = trimmed.length > 0 ? trimmed : (existing?.whmcsProductName ?? null);
    await db.delete(whmcsProductMappings).where(eq(whmcsProductMappings.whmcsProductId, whmcsProductId));
    if (unique.length > 0) {
      await db.insert(whmcsProductMappings).values(unique.map(serviceId => ({ whmcsProductId, serviceId, sortOrder, whmcsProductName: nameToStore })));
    }
    return db.select().from(whmcsProductMappings).where(eq(whmcsProductMappings.whmcsProductId, whmcsProductId));
  }

  // Persist the admin's drag-to-reorder of the mapping list. Each product's rows
  // all receive the product's new index as their shared sortOrder. Runs in one
  // transaction so a mid-loop failure can't leave a half-applied (and therefore
  // colliding) ordering.
  async reorderWhmcsProductMappings(orderedProductIds: number[]): Promise<void> {
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedProductIds.length; i++) {
        await tx
          .update(whmcsProductMappings)
          .set({ sortOrder: i })
          .where(eq(whmcsProductMappings.whmcsProductId, orderedProductIds[i]));
      }
    });
  }

  async deleteWhmcsProductMappings(whmcsProductId: number): Promise<void> {
    await db.delete(whmcsProductMappings).where(eq(whmcsProductMappings.whmcsProductId, whmcsProductId));
  }

  async listWhmcsProductDns(): Promise<WhmcsProductDns[]> {
    return db.select().from(whmcsProductDns);
  }

  async getWhmcsProductDns(whmcsProductId: number): Promise<WhmcsProductDns | undefined> {
    const [row] = await db.select().from(whmcsProductDns).where(eq(whmcsProductDns.whmcsProductId, whmcsProductId));
    return row;
  }

  // Upsert a product's DNS. An empty/whitespace value clears it (delete row) and
  // returns undefined, so the customer view falls back to omitting the DNS line.
  async setWhmcsProductDns(whmcsProductId: number, dns: string): Promise<WhmcsProductDns | undefined> {
    const trimmed = dns.trim();
    if (!trimmed) {
      await db.delete(whmcsProductDns).where(eq(whmcsProductDns.whmcsProductId, whmcsProductId));
      return undefined;
    }
    const [row] = await db
      .insert(whmcsProductDns)
      .values({ whmcsProductId, dns: trimmed })
      .onConflictDoUpdate({
        target: whmcsProductDns.whmcsProductId,
        set: { dns: trimmed, updatedAt: new Date() },
      })
      .returning();
    return row;
  }

  // --- Admin-curated WHMCS storefront (Task #518) ---
  // Ordered by (sortOrder, pid) for a stable, predictable admin list. The customer
  // catalogue re-sorts (by category then sortOrder then name) after joining the
  // live WHMCS catalogue; ordering here just keeps the admin table tidy.
  async listStoreProducts(): Promise<StoreProduct[]> {
    return db
      .select()
      .from(storeProducts)
      .orderBy(storeProducts.sortOrder, storeProducts.whmcsProductId);
  }

  async getStoreProduct(id: string): Promise<StoreProduct | undefined> {
    const [row] = await db.select().from(storeProducts).where(eq(storeProducts.id, id));
    return row;
  }

  async getStoreProductByPid(whmcsProductId: number): Promise<StoreProduct | undefined> {
    const [row] = await db.select().from(storeProducts).where(eq(storeProducts.whmcsProductId, whmcsProductId));
    return row;
  }

  async createStoreProduct(data: InsertStoreProduct): Promise<StoreProduct> {
    const [row] = await db.insert(storeProducts).values(data).returning();
    return row;
  }

  async updateStoreProduct(id: string, data: Partial<InsertStoreProduct>): Promise<StoreProduct | undefined> {
    const [row] = await db.update(storeProducts).set(data).where(eq(storeProducts.id, id)).returning();
    return row;
  }

  async reorderStoreProducts(orderedIds: string[]): Promise<void> {
    for (let i = 0; i < orderedIds.length; i++) {
      await db
        .update(storeProducts)
        .set({ sortOrder: i })
        .where(eq(storeProducts.id, orderedIds[i]));
    }
  }

  async deleteStoreProduct(id: string): Promise<StoreProduct | undefined> {
    const [row] = await db.delete(storeProducts).where(eq(storeProducts.id, id)).returning();
    return row;
  }

  async createWhmcsPendingOrder(userId: string, whmcsProductId: number, whmcsInvoiceId: number | null): Promise<WhmcsPendingOrder> {
    const [row] = await db
      .insert(whmcsPendingOrders)
      .values({ userId, whmcsProductId, whmcsInvoiceId })
      .returning();
    return row;
  }

  // Oldest-first so two same-pid orders are consumed FIFO by the notifier.
  async getUnfulfilledWhmcsPendingOrders(userId: string): Promise<WhmcsPendingOrder[]> {
    return db
      .select()
      .from(whmcsPendingOrders)
      .where(and(eq(whmcsPendingOrders.userId, userId), isNull(whmcsPendingOrders.fulfilledAt)))
      .orderBy(whmcsPendingOrders.createdAt);
  }

  async markWhmcsPendingOrderFulfilled(id: string): Promise<void> {
    await db
      .update(whmcsPendingOrders)
      .set({ fulfilledAt: new Date() })
      .where(eq(whmcsPendingOrders.id, id));
  }

  async getUserByWhmcsClientId(whmcsClientId: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.whmcsClientId, whmcsClientId));
    return user;
  }

  async getWhmcsLinkedUsers(): Promise<User[]> {
    return db.select().from(users).where(isNotNull(users.whmcsClientId));
  }

  // Customer-only breakdown of billing-link adoption for the admin WHMCS page.
  // Staff accounts (admin/master_admin) are excluded — the prompt targets
  // customers. Buckets are mutually exclusive: linked wins over dismissed
  // (a customer who dismissed then later linked counts as linked).
  async getWhmcsLinkStats(): Promise<{ linked: number; dismissed: number; unlinked: number }> {
    const [row] = await db
      .select({
        linked: sql<number>`count(*) filter (where ${users.whmcsClientId} is not null)::int`,
        dismissed: sql<number>`count(*) filter (where ${users.whmcsClientId} is null and ${users.whmcsLinkPromptDismissedAt} is not null)::int`,
        unlinked: sql<number>`count(*) filter (where ${users.whmcsClientId} is null and ${users.whmcsLinkPromptDismissedAt} is null)::int`,
      })
      .from(users)
      .where(sql`${users.role} not in ('admin', 'master_admin')`);
    return row ?? { linked: 0, dismissed: 0, unlinked: 0 };
  }

  // All unlinked, non-staff customers (dismissed-prompt users included — the
  // reminder route filters those per the admin's includeDismissed choice).
  async getWhmcsUnlinkedCustomers(): Promise<User[]> {
    return db
      .select()
      .from(users)
      .where(and(isNull(users.whmcsClientId), sql`${users.role} not in ('admin', 'master_admin')`));
  }

  async getWhmcsTicketNotifyState(userId: string): Promise<Record<string, string>> {
    const rows = await db
      .select()
      .from(whmcsTicketNotifications)
      .where(eq(whmcsTicketNotifications.userId, userId));
    const map: Record<string, string> = {};
    for (const r of rows) map[String(r.whmcsTicketId)] = r.lastNotifiedReply;
    return map;
  }

  async recordWhmcsTicketNotified(userId: string, whmcsTicketId: number, lastNotifiedReply: string): Promise<void> {
    await db
      .insert(whmcsTicketNotifications)
      .values({ userId, whmcsTicketId, lastNotifiedReply })
      .onConflictDoUpdate({
        target: [whmcsTicketNotifications.userId, whmcsTicketNotifications.whmcsTicketId],
        set: { lastNotifiedReply, updatedAt: new Date() },
      });
  }

  async getWhmcsInvoiceNotifyState(userId: string): Promise<Record<string, string>> {
    const rows = await db
      .select()
      .from(whmcsInvoiceNotifications)
      .where(eq(whmcsInvoiceNotifications.userId, userId));
    const map: Record<string, string> = {};
    for (const r of rows) map[String(r.whmcsInvoiceId)] = r.lastNotifiedStage;
    return map;
  }

  async recordWhmcsInvoiceNotified(userId: string, whmcsInvoiceId: number, lastNotifiedStage: string): Promise<void> {
    await db
      .insert(whmcsInvoiceNotifications)
      .values({ userId, whmcsInvoiceId, lastNotifiedStage })
      .onConflictDoUpdate({
        target: [whmcsInvoiceNotifications.userId, whmcsInvoiceNotifications.whmcsInvoiceId],
        set: { lastNotifiedStage, updatedAt: new Date() },
      });
  }

  async getWhmcsServiceNotifyState(userId: string): Promise<ServiceMarkerMap> {
    const rows = await db
      .select()
      .from(whmcsServiceNotifications)
      .where(eq(whmcsServiceNotifications.userId, userId));
    const map: ServiceMarkerMap = {};
    for (const r of rows) {
      map[String(r.whmcsServiceId)] = {
        lastSeenStatus: r.lastSeenStatus,
        lastRenewalNotified: r.lastRenewalNotified ?? null,
      };
    }
    return map;
  }

  async recordWhmcsServiceNotified(userId: string, whmcsServiceId: number, marker: ServiceMarker): Promise<void> {
    await db
      .insert(whmcsServiceNotifications)
      .values({
        userId,
        whmcsServiceId,
        lastSeenStatus: marker.lastSeenStatus,
        lastRenewalNotified: marker.lastRenewalNotified,
      })
      .onConflictDoUpdate({
        target: [whmcsServiceNotifications.userId, whmcsServiceNotifications.whmcsServiceId],
        set: {
          lastSeenStatus: marker.lastSeenStatus,
          lastRenewalNotified: marker.lastRenewalNotified,
          updatedAt: new Date(),
        },
      });
  }

  async getWhmcsServiceBaselined(userId: string): Promise<boolean> {
    const [row] = await db
      .select({ userId: whmcsServiceBaselines.userId })
      .from(whmcsServiceBaselines)
      .where(eq(whmcsServiceBaselines.userId, userId))
      .limit(1);
    return !!row;
  }

  async recordWhmcsServiceBaselined(userId: string): Promise<void> {
    await db
      .insert(whmcsServiceBaselines)
      .values({ userId })
      .onConflictDoNothing({ target: whmcsServiceBaselines.userId });
  }

  // Idempotent: the unique (user, service) index means a retried pass never
  // duplicates the popup. Returns false on a DB error so the notifier can leave
  // the service unmarked and retry next pass (the bell + push are gated on this).
  async createWhmcsServiceAnnouncement(userId: string, whmcsServiceId: number, serviceName: string): Promise<boolean> {
    try {
      await db
        .insert(whmcsServiceAnnouncements)
        .values({ userId, whmcsServiceId, serviceName })
        .onConflictDoNothing({
          target: [whmcsServiceAnnouncements.userId, whmcsServiceAnnouncements.whmcsServiceId],
        });
      return true;
    } catch (e) {
      console.error("[storage] createWhmcsServiceAnnouncement failed:", (e as Error)?.message);
      return false;
    }
  }

  async getUndismissedWhmcsServiceAnnouncements(userId: string): Promise<WhmcsServiceAnnouncement[]> {
    return db
      .select()
      .from(whmcsServiceAnnouncements)
      .where(and(eq(whmcsServiceAnnouncements.userId, userId), isNull(whmcsServiceAnnouncements.dismissedAt)))
      .orderBy(whmcsServiceAnnouncements.createdAt);
  }

  async dismissWhmcsServiceAnnouncement(userId: string, id: string): Promise<void> {
    await db
      .update(whmcsServiceAnnouncements)
      .set({ dismissedAt: new Date() })
      .where(and(eq(whmcsServiceAnnouncements.id, id), eq(whmcsServiceAnnouncements.userId, userId)));
  }

  // Admin read-only audit: the new-service alerts (bell rows) a customer was
  // sent, across BOTH the store "ready" path and the direct-WHMCS "added" path.
  // Includes read/dismissed rows so support can answer "did this customer get
  // notified, and when?" — newest first.
  async getWhmcsServiceAlerts(userId: string, limit = 50): Promise<UserNotification[]> {
    return db
      .select()
      .from(userNotifications)
      .where(and(
        eq(userNotifications.userId, userId),
        inArray(userNotifications.type, ["whmcs_service_ready", "whmcs_service_added"]),
      ))
      .orderBy(desc(userNotifications.createdAt))
      .limit(limit);
  }

  // Admin read-only history of EVERY in-app (bell) notification a customer was
  // sent — unlike the customer's own feed (getUserNotifications) this deliberately
  // does NOT filter out dismissed rows, so support sees the full record. Optional
  // exact-type filter; newest-first; paginated via limit/offset.
  async getUserNotificationsForAdmin(userId: string, limit = 50, offset = 0, type: string | null = null): Promise<UserNotification[]> {
    const conditions = [eq(userNotifications.userId, userId)];
    if (type) conditions.push(eq(userNotifications.type, type));
    return db
      .select()
      .from(userNotifications)
      .where(and(...conditions))
      .orderBy(desc(userNotifications.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async createPasswordResetToken(data: InsertPasswordResetToken): Promise<PasswordResetToken> {
    const [token] = await db.insert(passwordResetTokens).values(data).returning();
    return token;
  }

  async getPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | undefined> {
    const [token] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.tokenHash, tokenHash));
    return token;
  }

  async markPasswordResetTokenUsed(id: string): Promise<void> {
    await db.update(passwordResetTokens).set({ usedAt: new Date() }).where(eq(passwordResetTokens.id, id));
  }

  async createWhmcsLinkVerification(data: InsertWhmcsLinkVerification): Promise<WhmcsLinkVerification> {
    const [row] = await db.insert(whmcsLinkVerifications).values(data).returning();
    return row;
  }

  async getActiveWhmcsLinkVerification(userId: string): Promise<WhmcsLinkVerification | undefined> {
    const [row] = await db
      .select()
      .from(whmcsLinkVerifications)
      .where(and(eq(whmcsLinkVerifications.userId, userId), isNull(whmcsLinkVerifications.consumedAt)))
      .orderBy(desc(whmcsLinkVerifications.createdAt))
      .limit(1);
    return row;
  }

  async bumpWhmcsLinkVerificationAttempts(id: string): Promise<void> {
    await db
      .update(whmcsLinkVerifications)
      .set({ attempts: sql`${whmcsLinkVerifications.attempts} + 1` })
      .where(eq(whmcsLinkVerifications.id, id));
  }

  async consumeWhmcsLinkVerification(id: string): Promise<void> {
    await db.update(whmcsLinkVerifications).set({ consumedAt: new Date() }).where(eq(whmcsLinkVerifications.id, id));
  }

  async invalidateActiveWhmcsLinkVerifications(userId: string): Promise<void> {
    await db
      .update(whmcsLinkVerifications)
      .set({ consumedAt: new Date() })
      .where(and(eq(whmcsLinkVerifications.userId, userId), isNull(whmcsLinkVerifications.consumedAt)));
  }

  async listTotpBackupCodes(userId: string): Promise<TotpBackupCode[]> {
    return db.select().from(totpBackupCodes).where(eq(totpBackupCodes.userId, userId));
  }

  async replaceTotpBackupCodes(userId: string, codeHashes: string[]): Promise<void> {
    await db.delete(totpBackupCodes).where(eq(totpBackupCodes.userId, userId));
    if (codeHashes.length === 0) return;
    await db.insert(totpBackupCodes).values(codeHashes.map((codeHash) => ({ userId, codeHash })));
  }

  async markTotpBackupCodeUsed(id: string): Promise<void> {
    await db.update(totpBackupCodes).set({ usedAt: new Date() }).where(eq(totpBackupCodes.id, id));
  }

  async deleteTotpBackupCodes(userId: string): Promise<void> {
    await db.delete(totpBackupCodes).where(eq(totpBackupCodes.userId, userId));
  }

  async getAllUrlMonitors(): Promise<UrlMonitor[]> {
    return db.select().from(urlMonitors).orderBy(desc(urlMonitors.createdAt));
  }

  async getUrlMonitor(id: string): Promise<UrlMonitor | undefined> {
    const [m] = await db.select().from(urlMonitors).where(eq(urlMonitors.id, id));
    return m;
  }

  async createUrlMonitor(data: InsertUrlMonitor): Promise<UrlMonitor> {
    const [m] = await db.insert(urlMonitors).values(data).returning();
    invalidatePublicStatusCache();
    return m;
  }

  async updateUrlMonitor(id: string, data: Partial<UrlMonitor>): Promise<UrlMonitor | undefined> {
    const [m] = await db.update(urlMonitors).set(data).where(eq(urlMonitors.id, id)).returning();
    invalidatePublicStatusCache();
    return m;
  }

  async deleteUrlMonitor(id: string): Promise<void> {
    await db.delete(monitorIncidents).where(eq(monitorIncidents.monitorId, id));
    await db.delete(urlMonitors).where(eq(urlMonitors.id, id));
    invalidatePublicStatusCache();
  }

  async getMonitorIncidents(monitorId: string): Promise<MonitorIncident[]> {
    return db.select().from(monitorIncidents).where(eq(monitorIncidents.monitorId, monitorId)).orderBy(desc(monitorIncidents.startedAt));
  }

  async getOpenIncident(monitorId: string): Promise<MonitorIncident | undefined> {
    const [inc] = await db.select().from(monitorIncidents).where(and(eq(monitorIncidents.monitorId, monitorId), isNull(monitorIncidents.resolvedAt)));
    return inc;
  }

  async getOpenIncidents(monitorId: string): Promise<MonitorIncident[]> {
    return db.select().from(monitorIncidents).where(and(eq(monitorIncidents.monitorId, monitorId), isNull(monitorIncidents.resolvedAt))).orderBy(desc(monitorIncidents.startedAt));
  }

  async createMonitorIncident(data: InsertMonitorIncident): Promise<MonitorIncident> {
    const [inc] = await db.insert(monitorIncidents).values(data).returning();
    invalidatePublicStatusCache();
    return inc;
  }

  async updateMonitorIncident(id: string, data: Partial<MonitorIncident>): Promise<MonitorIncident | undefined> {
    const [inc] = await db.update(monitorIncidents).set(data).where(eq(monitorIncidents.id, id)).returning();
    invalidatePublicStatusCache();
    return inc;
  }

  async getMonitorsByService(serviceId: string): Promise<UrlMonitor[]> {
    return db.select().from(urlMonitors).where(eq(urlMonitors.serviceId, serviceId));
  }

  async getAlertDrafts(status?: string): Promise<AlertDraft[]> {
    if (status) {
      return db.select().from(alertDrafts).where(eq(alertDrafts.status, status)).orderBy(desc(alertDrafts.createdAt));
    }
    return db.select().from(alertDrafts).orderBy(desc(alertDrafts.createdAt));
  }

  async getAlertDraft(id: string): Promise<AlertDraft | undefined> {
    const [d] = await db.select().from(alertDrafts).where(eq(alertDrafts.id, id));
    return d;
  }

  async getAlertDraftsForMonitor(monitorId: string): Promise<AlertDraft[]> {
    return db.select().from(alertDrafts).where(eq(alertDrafts.monitorId, monitorId)).orderBy(desc(alertDrafts.createdAt));
  }

  async createAlertDraft(data: InsertAlertDraft): Promise<AlertDraft> {
    const [d] = await db.insert(alertDrafts).values(data).returning();
    return d;
  }

  async updateAlertDraft(id: string, data: Partial<AlertDraft>): Promise<AlertDraft | undefined> {
    const [d] = await db.update(alertDrafts).set(data).where(eq(alertDrafts.id, id)).returning();
    return d;
  }

  async expireStalePendingAlertDrafts(cutoff: Date, now: Date): Promise<number> {
    const rows = await db
      .update(alertDrafts)
      .set({ status: "expired", actedAt: now })
      .where(and(eq(alertDrafts.status, "pending"), lt(alertDrafts.createdAt, cutoff)))
      .returning({ id: alertDrafts.id });
    return rows.length;
  }

  async purgeOldAlertDrafts(cutoff: Date): Promise<number> {
    const rows = await db
      .delete(alertDrafts)
      .where(and(ne(alertDrafts.status, "pending"), lt(alertDrafts.createdAt, cutoff)))
      .returning({ id: alertDrafts.id });
    return rows.length;
  }

  async serviceHasActiveAlert(serviceId: string): Promise<boolean> {
    return (await this.getActiveAlertIdForService(serviceId)) !== null;
  }

  async getActiveAlertIdForService(serviceId: string): Promise<string | null> {
    const [row] = await db
      .select({ alertId: alertServices.alertId })
      .from(alertServices)
      .innerJoin(serviceAlerts, eq(alertServices.alertId, serviceAlerts.id))
      .where(and(eq(alertServices.serviceId, serviceId), ne(serviceAlerts.status, "resolved")))
      .orderBy(desc(serviceAlerts.createdAt))
      .limit(1);
    return row?.alertId ?? null;
  }

  async isAlertActive(alertId: string): Promise<boolean> {
    const [row] = await db
      .select({ id: serviceAlerts.id })
      .from(serviceAlerts)
      .where(and(eq(serviceAlerts.id, alertId), ne(serviceAlerts.status, "resolved")))
      .limit(1);
    return !!row;
  }

  async createServiceSubscriber(data: InsertServiceSubscriber): Promise<ServiceSubscriber> {
    const [s] = await db.insert(serviceSubscribers).values(data).returning();
    return s;
  }

  async getServiceSubscriberByToken(token: string): Promise<ServiceSubscriber | undefined> {
    const [s] = await db.select().from(serviceSubscribers).where(eq(serviceSubscribers.unsubscribeToken, token));
    return s;
  }

  async findServiceSubscriber(email: string, serviceId: string): Promise<ServiceSubscriber | undefined> {
    const [s] = await db.select().from(serviceSubscribers).where(and(eq(serviceSubscribers.email, email), eq(serviceSubscribers.serviceId, serviceId)));
    return s;
  }

  async confirmServiceSubscriber(id: string): Promise<ServiceSubscriber | undefined> {
    const [s] = await db.update(serviceSubscribers).set({ confirmedAt: new Date() }).where(eq(serviceSubscribers.id, id)).returning();
    return s;
  }

  async deleteServiceSubscriber(id: string): Promise<void> {
    await db.delete(serviceSubscribers).where(eq(serviceSubscribers.id, id));
  }

  async updateServiceSubscriberEvents(id: string, events: string[]): Promise<void> {
    await db.update(serviceSubscribers).set({ events }).where(eq(serviceSubscribers.id, id));
  }

  async getConfirmedSubscribersForService(serviceId: string): Promise<ServiceSubscriber[]> {
    return db.select().from(serviceSubscribers).where(and(eq(serviceSubscribers.serviceId, serviceId), isNotNull(serviceSubscribers.confirmedAt)));
  }

  async createMessageThread(data: InsertMessageThread): Promise<MessageThread> {
    const [t] = await db.insert(messageThreads).values(data).returning();
    return t;
  }

  async getMessageThread(id: string): Promise<MessageThread | undefined> {
    const [t] = await db.select().from(messageThreads).where(eq(messageThreads.id, id));
    return t;
  }

  async getMessageThreadsForUser(userId: string, role: string): Promise<MessageThread[]> {
    if (role === "master_admin") {
      return db.select().from(messageThreads).orderBy(desc(messageThreads.lastMessageAt));
    }
    if (role === "admin") {
      return db.select().from(messageThreads).where(eq(messageThreads.adminId, userId)).orderBy(desc(messageThreads.lastMessageAt));
    }
    return db.select().from(messageThreads).where(eq(messageThreads.customerId, userId)).orderBy(desc(messageThreads.lastMessageAt));
  }

  async updateMessageThread(id: string, data: Partial<MessageThread>): Promise<MessageThread | undefined> {
    const [t] = await db.update(messageThreads).set(data).where(eq(messageThreads.id, id)).returning();
    return t;
  }

  async deleteMessageThread(id: string): Promise<void> {
    await db.delete(threadMessages).where(eq(threadMessages.threadId, id));
    await db.delete(messageThreads).where(eq(messageThreads.id, id));
  }

  async getThreadMessages(threadId: string): Promise<ThreadMessage[]> {
    return db.select().from(threadMessages).where(eq(threadMessages.threadId, threadId)).orderBy(threadMessages.createdAt);
  }

  async createThreadMessage(data: InsertThreadMessage): Promise<ThreadMessage> {
    const [m] = await db.insert(threadMessages).values(data).returning();
    return m;
  }

  async markThreadMessagesRead(threadId: string, userId: string): Promise<void> {
    await db.update(threadMessages).set({ readAt: new Date() }).where(
      and(
        eq(threadMessages.threadId, threadId),
        isNull(threadMessages.readAt),
        sql`${threadMessages.senderId} != ${userId}`
      )
    );
  }

  async markThreadMessagesDelivered(threadId: string, recipientUserId: string): Promise<void> {
    await db.update(threadMessages).set({ deliveredAt: new Date() }).where(
      and(
        eq(threadMessages.threadId, threadId),
        isNull(threadMessages.deliveredAt),
        sql`${threadMessages.senderId} != ${recipientUserId}`
      )
    );
  }

  async markUndeliveredThreadMessagesForUser(userId: string): Promise<MessageThread[]> {
    const pending = await db.select({ threadId: threadMessages.threadId })
      .from(threadMessages)
      .innerJoin(messageThreads, eq(threadMessages.threadId, messageThreads.id))
      .where(
        and(
          isNull(threadMessages.deliveredAt),
          sql`${threadMessages.senderId} != ${userId}`,
          sql`(${messageThreads.adminId} = ${userId} OR ${messageThreads.customerId} = ${userId})`
        )
      );
    const ids = Array.from(new Set(pending.map(p => p.threadId)));
    if (ids.length === 0) return [];
    await db.update(threadMessages).set({ deliveredAt: new Date() }).where(
      and(
        inArray(threadMessages.threadId, ids),
        isNull(threadMessages.deliveredAt),
        sql`${threadMessages.senderId} != ${userId}`
      )
    );
    return db.select().from(messageThreads).where(inArray(messageThreads.id, ids));
  }

  async markAllThreadMessagesRead(userId: string): Promise<void> {
    // Marks every unread message sent TO this user (in any thread they're a
    // participant of) as read — used by "Clear all" so the app badge can't be
    // held hostage by a stale unread message with no visible notification row.
    await db.update(threadMessages).set({ readAt: new Date() }).where(
      and(
        isNull(threadMessages.readAt),
        sql`${threadMessages.senderId} != ${userId}`,
        inArray(
          threadMessages.threadId,
          db.select({ id: messageThreads.id }).from(messageThreads).where(
            sql`(${messageThreads.customerId} = ${userId} OR ${messageThreads.adminId} = ${userId})`
          )
        )
      )
    );
  }

  async getUnreadThreadMessageCount(userId: string): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)::int` }).from(threadMessages)
      .innerJoin(messageThreads, eq(threadMessages.threadId, messageThreads.id))
      .where(
        and(
          isNull(threadMessages.readAt),
          sql`${threadMessages.senderId} != ${userId}`,
          sql`(${messageThreads.customerId} = ${userId} OR ${messageThreads.adminId} = ${userId})`
        )
      );
    return result[0]?.count ?? 0;
  }

  async createUserNotification(data: InsertUserNotification): Promise<UserNotification> {
    const [created] = await db.insert(userNotifications).values(data).returning();
    return created;
  }

  async getUserNotifications(userId: string, limit = 50, offset = 0): Promise<UserNotification[]> {
    return db.select().from(userNotifications)
      .where(and(eq(userNotifications.userId, userId), isNull(userNotifications.dismissedAt)))
      .orderBy(desc(userNotifications.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async getUnreadUserNotificationCount(userId: string): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)::int` }).from(userNotifications)
      .where(and(eq(userNotifications.userId, userId), isNull(userNotifications.readAt), isNull(userNotifications.dismissedAt)));
    return result[0]?.count ?? 0;
  }

  async getUserNotification(id: string, userId: string): Promise<UserNotification | undefined> {
    const [notif] = await db.select().from(userNotifications).where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId)));
    return notif;
  }

  async markUserNotificationRead(id: string, userId: string): Promise<void> {
    await db.update(userNotifications).set({ readAt: new Date() }).where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId)));
  }

  async dismissUserNotification(id: string, userId: string): Promise<void> {
    await db.update(userNotifications).set({ dismissedAt: new Date(), readAt: sql`COALESCE(${userNotifications.readAt}, NOW())` }).where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId)));
  }

  async markAllUserNotificationsRead(userId: string): Promise<void> {
    await db.update(userNotifications).set({ readAt: new Date() })
      .where(and(eq(userNotifications.userId, userId), isNull(userNotifications.readAt), isNull(userNotifications.dismissedAt)));
  }

  async dismissAllUserNotifications(userId: string): Promise<void> {
    await db.update(userNotifications).set({ dismissedAt: new Date(), readAt: sql`COALESCE(${userNotifications.readAt}, NOW())` })
      .where(and(eq(userNotifications.userId, userId), isNull(userNotifications.dismissedAt)));
  }

  async markUserNotificationsByReferenceRead(userId: string, referenceType: string, referenceId: string): Promise<number> {
    // Mark every unread+undismissed user_notifications row for this user
    // that points at the same (referenceType, referenceId) — used by the
    // PATCH /api/notifications/:id/read flow so a single "Mark as read"
    // tap on the OS toast clears all the rolled-up rows for that
    // resource (e.g. every reply on the same ticket).
    const result = await db.update(userNotifications).set({ readAt: new Date() })
      .where(and(
        eq(userNotifications.userId, userId),
        eq(userNotifications.referenceType, referenceType),
        eq(userNotifications.referenceId, referenceId),
        isNull(userNotifications.readAt),
        isNull(userNotifications.dismissedAt),
      ));
    return result.rowCount ?? 0;
  }

  async markUserNotificationsByTypeRead(userId: string, types: string[]): Promise<void> {
    if (types.length === 0) return;
    await db.update(userNotifications).set({ readAt: new Date() })
      .where(and(
        eq(userNotifications.userId, userId),
        isNull(userNotifications.readAt),
        isNull(userNotifications.dismissedAt),
        inArray(userNotifications.type, types)
      ));
  }

  async deleteExpiredUserNotifications(daysOld: number): Promise<number> {
    const cutoff = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
    const result = await db.delete(userNotifications).where(sql`${userNotifications.createdAt} < ${cutoff}`);
    return result.rowCount ?? 0;
  }

  async getCommunityMessages(limit: number = 50, before?: string): Promise<CommunityMessage[]> {
    if (before) {
      const [refMsg] = await db.select().from(communityMessages).where(eq(communityMessages.id, before));
      if (refMsg) {
        return db.select().from(communityMessages)
          .where(sql`${communityMessages.createdAt} < ${refMsg.createdAt}`)
          .orderBy(desc(communityMessages.createdAt))
          .limit(limit);
      }
    }
    return db.select().from(communityMessages)
      .orderBy(desc(communityMessages.createdAt))
      .limit(limit);
  }

  async getCommunityMessage(id: string): Promise<CommunityMessage | undefined> {
    const [msg] = await db.select().from(communityMessages).where(eq(communityMessages.id, id));
    return msg;
  }

  async createCommunityMessage(data: InsertCommunityMessage): Promise<CommunityMessage> {
    const [msg] = await db.insert(communityMessages).values(data).returning();
    return msg;
  }

  async getCommunityMessagesByIds(ids: string[]): Promise<CommunityMessage[]> {
    if (ids.length === 0) return [];
    return db.select().from(communityMessages).where(inArray(communityMessages.id, ids));
  }

  async updateCommunityMessageContent(id: string, content: string, editedAt: Date): Promise<CommunityMessage | undefined> {
    const [msg] = await db.update(communityMessages)
      .set({ content, editedAt })
      .where(eq(communityMessages.id, id))
      .returning();
    return msg;
  }

  async recordCommunityMessageEdit(edit: InsertCommunityMessageEdit): Promise<CommunityMessageEdit> {
    const [row] = await db.insert(communityMessageEdits).values(edit).returning();
    return row;
  }

  async getCommunityMessageEditHistory(messageId: string): Promise<CommunityMessageEdit[]> {
    return db.select().from(communityMessageEdits)
      .where(eq(communityMessageEdits.messageId, messageId))
      .orderBy(desc(communityMessageEdits.createdAt));
  }

  async getCommunityMessageEditCounts(messageIds: string[]): Promise<Map<string, number>> {
    if (messageIds.length === 0) return new Map();
    const rows = await db.select({
      messageId: communityMessageEdits.messageId,
      count: sql<number>`count(*)::int`,
    })
      .from(communityMessageEdits)
      .where(inArray(communityMessageEdits.messageId, messageIds))
      .groupBy(communityMessageEdits.messageId);
    return new Map(rows.map(r => [r.messageId, r.count]));
  }

  async deleteCommunityMessage(id: string): Promise<void> {
    await db.delete(communityReactions).where(eq(communityReactions.messageId, id));
    await db.delete(communityMessageEdits).where(eq(communityMessageEdits.messageId, id));
    await db.delete(communityMessages).where(eq(communityMessages.id, id));
  }

  async getCommunityReactions(messageIds: string[]): Promise<CommunityReaction[]> {
    if (messageIds.length === 0) return [];
    return db.select().from(communityReactions)
      .where(inArray(communityReactions.messageId, messageIds));
  }

  async toggleCommunityReaction(messageId: string, userId: string, emoji: string): Promise<{ added: boolean }> {
    const [existing] = await db.select().from(communityReactions)
      .where(and(
        eq(communityReactions.messageId, messageId),
        eq(communityReactions.userId, userId),
        eq(communityReactions.emoji, emoji)
      ));
    if (existing) {
      await db.delete(communityReactions).where(eq(communityReactions.id, existing.id));
      return { added: false };
    }
    await db.insert(communityReactions).values({ messageId, userId, emoji });
    return { added: true };
  }

  async getNewsReactions(storyIds: string[]): Promise<NewsReaction[]> {
    if (storyIds.length === 0) return [];
    return db.select().from(newsReactions)
      .where(inArray(newsReactions.storyId, storyIds));
  }

  async getNewsReactionsForStory(storyId: string): Promise<NewsReaction[]> {
    return db.select().from(newsReactions).where(eq(newsReactions.storyId, storyId));
  }

  async toggleNewsReaction(storyId: string, userId: string, emoji: string): Promise<{ added: boolean }> {
    // Atomic toggle: try to insert; if a row already exists for (story, user, emoji),
    // the unique index causes ON CONFLICT DO NOTHING to return zero rows, in which case
    // we delete the existing row. This avoids races between read-then-write tabs.
    const inserted = await db.insert(newsReactions)
      .values({ storyId, userId, emoji })
      .onConflictDoNothing({ target: [newsReactions.storyId, newsReactions.userId, newsReactions.emoji] })
      .returning({ id: newsReactions.id });
    if (inserted.length > 0) return { added: true };
    await db.delete(newsReactions).where(and(
      eq(newsReactions.storyId, storyId),
      eq(newsReactions.userId, userId),
      eq(newsReactions.emoji, emoji),
    ));
    return { added: false };
  }

  async isChatUsernameTaken(chatUsername: string, excludeUserId?: string): Promise<boolean> {
    const lower = chatUsername.toLowerCase();
    const rows = await db.select({ id: users.id }).from(users)
      .where(sql`LOWER(${users.chatUsername}) = ${lower}`);
    if (excludeUserId) {
      return rows.some(r => r.id !== excludeUserId);
    }
    return rows.length > 0;
  }

  async getAllWordFilters(): Promise<ChatWordFilter[]> {
    return db.select().from(chatWordFilters).orderBy(chatWordFilters.word);
  }

  async addWordFilter(word: string): Promise<ChatWordFilter> {
    const [created] = await db.insert(chatWordFilters).values({ word: word.toLowerCase() }).returning();
    return created;
  }

  async deleteWordFilter(id: string): Promise<void> {
    await db.delete(chatWordFilters).where(eq(chatWordFilters.id, id));
  }

  async getBannedUsers(): Promise<User[]> {
    return db.select().from(users).where(eq(users.chatBanned, true));
  }

  async getTelegramSettings(): Promise<TelegramSettings | undefined> {
    const [row] = await db.select().from(telegramSettings).where(eq(telegramSettings.id, "singleton"));
    return row;
  }

  async updateTelegramSettings(data: { chatId?: string | null; enabled?: boolean; sendAlerts?: boolean; sendServiceUpdates?: boolean; sendNews?: boolean }): Promise<TelegramSettings> {
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (data.chatId !== undefined) patch.chatId = data.chatId;
    if (data.enabled !== undefined) patch.enabled = data.enabled;
    if (data.sendAlerts !== undefined) patch.sendAlerts = data.sendAlerts;
    if (data.sendServiceUpdates !== undefined) patch.sendServiceUpdates = data.sendServiceUpdates;
    if (data.sendNews !== undefined) patch.sendNews = data.sendNews;
    const [updated] = await db.update(telegramSettings).set(patch).where(eq(telegramSettings.id, "singleton")).returning();
    if (updated) return updated;
    const [created] = await db.insert(telegramSettings).values({ id: "singleton", ...patch }).returning();
    return created;
  }

  async getWhmcsSettings(): Promise<WhmcsSettings | undefined> {
    const [row] = await db.select().from(whmcsSettings).where(eq(whmcsSettings.id, "singleton"));
    return row;
  }

  async updateWhmcsSettings(data: UpdateWhmcsSettingsData): Promise<WhmcsSettings> {
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (data.baseUrl !== undefined) patch.baseUrl = data.baseUrl;
    if (data.enabled !== undefined) patch.enabled = data.enabled;
    if (data.autoMatchByEmail !== undefined) patch.autoMatchByEmail = data.autoMatchByEmail;
    if (data.adminUsername !== undefined) {
      patch.adminUsername = typeof data.adminUsername === "string" ? (data.adminUsername.trim() || null) : null;
    }
    const [updated] = await db.update(whmcsSettings).set(patch).where(eq(whmcsSettings.id, "singleton")).returning();
    if (updated) return updated;
    const [created] = await db.insert(whmcsSettings).values({ id: "singleton", ...patch }).returning();
    return created;
  }

  async getDiscordSettings(): Promise<DiscordSettings | undefined> {
    const [row] = await db.select().from(discordSettings).where(eq(discordSettings.id, "singleton"));
    return row;
  }

  async getAppSettings(): Promise<AppSettings> {
    const [row] = await db.select().from(appSettings).where(eq(appSettings.id, "singleton"));
    if (row) return row;
    // Lazy-create the singleton on first read so the rest of the app can
    // assume it always exists (e.g. webhook listener pre-deploy gate).
    const [created] = await db.insert(appSettings).values({ id: "singleton" }).returning();
    return created;
  }

  async updateAppSettings(data: { autoDeployEnabled?: boolean; autoDeployPausedReason?: string | null; autoDeployPausedBy?: string | null; alertDraftsEnabled?: boolean }): Promise<AppSettings> {
    await this.getAppSettings(); // ensure row exists
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (data.autoDeployEnabled !== undefined) patch.autoDeployEnabled = data.autoDeployEnabled;
    if (data.alertDraftsEnabled !== undefined) patch.alertDraftsEnabled = data.alertDraftsEnabled;
    if (data.autoDeployPausedReason !== undefined) patch.autoDeployPausedReason = data.autoDeployPausedReason;
    if (data.autoDeployPausedBy !== undefined) patch.autoDeployPausedBy = data.autoDeployPausedBy;
    const [updated] = await db.update(appSettings).set(patch).where(eq(appSettings.id, "singleton")).returning();
    return updated;
  }

  async updateDiscordSettings(data: { webhookUrl?: string | null; enabled?: boolean; sendAlerts?: boolean; sendServiceUpdates?: boolean; sendNews?: boolean }): Promise<DiscordSettings> {
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (data.webhookUrl !== undefined) patch.webhookUrl = data.webhookUrl;
    if (data.enabled !== undefined) patch.enabled = data.enabled;
    if (data.sendAlerts !== undefined) patch.sendAlerts = data.sendAlerts;
    if (data.sendServiceUpdates !== undefined) patch.sendServiceUpdates = data.sendServiceUpdates;
    if (data.sendNews !== undefined) patch.sendNews = data.sendNews;
    const [updated] = await db.update(discordSettings).set(patch).where(eq(discordSettings.id, "singleton")).returning();
    if (updated) return updated;
    const [created] = await db.insert(discordSettings).values({ id: "singleton", ...patch }).returning();
    return created;
  }

  async getBusinessHours(): Promise<BusinessHours> {
    const [row] = await db.select().from(businessHours).where(eq(businessHours.id, "singleton"));
    if (row) return row;
    const [created] = await db.insert(businessHours).values({ id: "singleton" }).returning();
    return created;
  }

  async updateBusinessHours(data: UpdateBusinessHoursData): Promise<BusinessHours> {
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (data.enabled !== undefined) patch.enabled = data.enabled;
    if (data.daysOfWeek !== undefined) patch.daysOfWeek = data.daysOfWeek;
    if (data.startTime !== undefined) patch.startTime = data.startTime;
    if (data.endTime !== undefined) patch.endTime = data.endTime;
    if (data.timezone !== undefined) patch.timezone = data.timezone;
    if (data.afterHoursMessage !== undefined) patch.afterHoursMessage = data.afterHoursMessage;
    const [updated] = await db.update(businessHours).set(patch).where(eq(businessHours.id, "singleton")).returning();
    if (updated) return updated;
    const [created] = await db.insert(businessHours).values({ id: "singleton", ...patch }).returning();
    return created;
  }

  async getSupportAway(): Promise<SupportAwayMessage> {
    const [row] = await db.select().from(supportAwayMessages).where(eq(supportAwayMessages.id, "singleton"));
    if (row) return row;
    await db.insert(supportAwayMessages).values({ id: "singleton" }).onConflictDoNothing();
    const [created] = await db.select().from(supportAwayMessages).where(eq(supportAwayMessages.id, "singleton"));
    return created;
  }

  async updateSupportAway(
    data: UpdateSupportAwayData & { updatedBy?: string | null },
  ): Promise<SupportAwayMessage> {
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (data.enabled !== undefined) patch.enabled = data.enabled;
    if (data.startAt !== undefined) patch.startAt = data.startAt ? new Date(data.startAt) : null;
    if (data.endAt !== undefined) patch.endAt = data.endAt ? new Date(data.endAt) : null;
    if (data.message !== undefined) patch.message = data.message;
    if (data.updatedBy !== undefined) patch.updatedBy = data.updatedBy;
    const [updated] = await db.update(supportAwayMessages).set(patch).where(eq(supportAwayMessages.id, "singleton")).returning();
    if (updated) return updated;
    const [created] = await db.insert(supportAwayMessages).values({ id: "singleton", ...patch }).returning();
    return created;
  }

  async listAnnouncements(): Promise<Announcement[]> {
    return db.select().from(announcements).orderBy(desc(announcements.createdAt));
  }

  async getAnnouncement(id: string): Promise<Announcement | undefined> {
    const [row] = await db.select().from(announcements).where(eq(announcements.id, id));
    return row;
  }

  async getActiveAnnouncement(): Promise<Announcement | undefined> {
    const [row] = await db
      .select()
      .from(announcements)
      .where(eq(announcements.active, true))
      .orderBy(desc(announcements.createdAt))
      .limit(1);
    return row;
  }

  async createAnnouncement(data: InsertAnnouncement & { createdByUserId: string }): Promise<Announcement> {
    const [created] = await db.insert(announcements).values({
      title: data.title,
      bodyHtml: data.bodyHtml,
      linkPath: data.linkPath ?? null,
      linkLabel: data.linkLabel ?? null,
      frequency: data.frequency ?? "once",
      active: data.active ?? true,
      createdByUserId: data.createdByUserId,
    }).returning();
    return created;
  }

  async updateAnnouncement(id: string, data: UpdateAnnouncement): Promise<Announcement | undefined> {
    const patch: Partial<typeof announcements.$inferInsert> = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.bodyHtml !== undefined) patch.bodyHtml = data.bodyHtml;
    if (data.linkPath !== undefined) patch.linkPath = data.linkPath ?? null;
    if (data.linkLabel !== undefined) patch.linkLabel = data.linkLabel ?? null;
    if (data.frequency !== undefined) patch.frequency = data.frequency;
    if (data.active !== undefined) patch.active = data.active;
    if (Object.keys(patch).length === 0) return this.getAnnouncement(id);
    const [updated] = await db.update(announcements).set(patch).where(eq(announcements.id, id)).returning();
    return updated;
  }

  async deleteAnnouncement(id: string): Promise<void> {
    await db.delete(announcementDismissals).where(eq(announcementDismissals.announcementId, id));
    await db.delete(announcements).where(eq(announcements.id, id));
  }

  async hasUserSeenAnnouncement(announcementId: string, userId: string): Promise<boolean> {
    const [row] = await db
      .select()
      .from(announcementDismissals)
      .where(and(
        eq(announcementDismissals.announcementId, announcementId),
        eq(announcementDismissals.userId, userId),
      ))
      .limit(1);
    return !!row;
  }

  async markAnnouncementSeen(announcementId: string, userId: string): Promise<void> {
    await db.execute(sql`
      INSERT INTO announcement_dismissals (announcement_id, user_id)
      VALUES (${announcementId}, ${userId})
      ON CONFLICT (announcement_id, user_id) DO NOTHING
    `);
  }

  async listKbCategories(): Promise<KbCategory[]> {
    return db.select().from(kbCategories).orderBy(kbCategories.sortOrder, kbCategories.name);
  }

  async getKbCategory(id: string): Promise<KbCategory | undefined> {
    const [row] = await db.select().from(kbCategories).where(eq(kbCategories.id, id));
    return row;
  }

  async createKbCategory(data: InsertKbCategory): Promise<KbCategory> {
    const [created] = await db.insert(kbCategories).values({
      slug: data.slug,
      name: data.name,
      description: data.description ?? null,
      sortOrder: data.sortOrder ?? 0,
    }).returning();
    return created;
  }

  async updateKbCategory(id: string, data: UpdateKbCategory): Promise<KbCategory | undefined> {
    const patch: Partial<typeof kbCategories.$inferInsert> = {};
    if (data.slug !== undefined) patch.slug = data.slug;
    if (data.name !== undefined) patch.name = data.name;
    if (data.description !== undefined) patch.description = data.description ?? null;
    if (data.sortOrder !== undefined) patch.sortOrder = data.sortOrder;
    if (Object.keys(patch).length === 0) return this.getKbCategory(id);
    const [updated] = await db.update(kbCategories).set(patch).where(eq(kbCategories.id, id)).returning();
    return updated;
  }

  async deleteKbCategory(id: string): Promise<void> {
    await db.delete(kbArticles).where(eq(kbArticles.categoryId, id));
    await db.delete(kbCategories).where(eq(kbCategories.id, id));
  }

  async listKbArticles(opts: { publishedOnly?: boolean; categoryId?: string } = {}): Promise<KbArticle[]> {
    const conditions = [] as any[];
    if (opts.publishedOnly) conditions.push(eq(kbArticles.published, true));
    if (opts.categoryId) conditions.push(eq(kbArticles.categoryId, opts.categoryId));
    const where = conditions.length === 0 ? undefined : conditions.length === 1 ? conditions[0] : and(...conditions);
    const q = db.select().from(kbArticles);
    const rows = where ? await q.where(where).orderBy(kbArticles.sortOrder, desc(kbArticles.createdAt)) : await q.orderBy(kbArticles.sortOrder, desc(kbArticles.createdAt));
    return rows;
  }

  async getKbArticleById(id: string): Promise<KbArticle | undefined> {
    const [row] = await db.select().from(kbArticles).where(eq(kbArticles.id, id));
    return row;
  }

  async getKbArticleBySlug(slug: string): Promise<KbArticle | undefined> {
    const [row] = await db.select().from(kbArticles).where(eq(kbArticles.slug, slug));
    return row;
  }

  async getKbArticlesBySlugs(slugs: string[]): Promise<KbArticle[]> {
    if (slugs.length === 0) return [];
    return db.select().from(kbArticles).where(inArray(kbArticles.slug, slugs));
  }

  async getKbCategoriesByIds(ids: string[]): Promise<KbCategory[]> {
    if (ids.length === 0) return [];
    return db.select().from(kbCategories).where(inArray(kbCategories.id, ids));
  }

  async getAlertUpdatesForAlertIds(alertIds: string[]): Promise<AlertUpdate[]> {
    if (alertIds.length === 0) return [];
    return db.select().from(alertUpdates).where(inArray(alertUpdates.alertId, alertIds)).orderBy(desc(alertUpdates.createdAt));
  }

  async getMonitorIncidentsForMonitorIds(monitorIds: string[]): Promise<MonitorIncident[]> {
    if (monitorIds.length === 0) return [];
    return db.select().from(monitorIncidents).where(inArray(monitorIncidents.monitorId, monitorIds)).orderBy(desc(monitorIncidents.startedAt));
  }

  async createKbArticle(data: InsertKbArticle & { authorId: string | null }): Promise<KbArticle> {
    const [created] = await db.insert(kbArticles).values({
      categoryId: data.categoryId,
      slug: data.slug,
      title: data.title,
      summary: data.summary ?? null,
      bodyHtml: data.bodyHtml,
      tags: data.tags ?? [],
      published: data.published ?? true,
      sortOrder: data.sortOrder ?? 0,
      authorId: data.authorId,
    }).returning();
    return created;
  }

  async updateKbArticle(id: string, data: UpdateKbArticle): Promise<KbArticle | undefined> {
    const patch: Partial<typeof kbArticles.$inferInsert> = {};
    if (data.categoryId !== undefined) patch.categoryId = data.categoryId;
    if (data.slug !== undefined) patch.slug = data.slug;
    if (data.title !== undefined) patch.title = data.title;
    if (data.summary !== undefined) patch.summary = data.summary ?? null;
    if (data.bodyHtml !== undefined) patch.bodyHtml = data.bodyHtml;
    if (data.tags !== undefined) patch.tags = data.tags;
    if (data.published !== undefined) patch.published = data.published;
    if (data.sortOrder !== undefined) patch.sortOrder = data.sortOrder;
    if (Object.keys(patch).length === 0) return this.getKbArticleById(id);
    const [updated] = await db.update(kbArticles).set(patch).where(eq(kbArticles.id, id)).returning();
    return updated;
  }

  async deleteKbArticle(id: string): Promise<void> {
    await db.delete(kbArticles).where(eq(kbArticles.id, id));
  }

  async incrementKbArticleViewCount(id: string): Promise<void> {
    await db.execute(sql`UPDATE kb_articles SET view_count = view_count + 1 WHERE id = ${id}`);
  }

  async recordKbArticleHelpful(id: string, helpful: boolean): Promise<KbArticle | undefined> {
    if (helpful) {
      await db.execute(sql`UPDATE kb_articles SET helpful_count = helpful_count + 1 WHERE id = ${id}`);
    } else {
      await db.execute(sql`UPDATE kb_articles SET unhelpful_count = unhelpful_count + 1 WHERE id = ${id}`);
    }
    return this.getKbArticleById(id);
  }

  async searchKbArticles(query: string, opts: { limit?: number; publishedOnly?: boolean } = {}): Promise<KbArticle[]> {
    const limit = opts.limit ?? 20;
    const trimmed = query.trim();
    if (!trimmed) return [];
    const publishedFilter = opts.publishedOnly ? sql`AND published = TRUE` : sql``;
    const result = await db.execute<KbArticle>(sql`
      SELECT id, category_id AS "categoryId", slug, title, summary, body_html AS "bodyHtml",
             tags, published, view_count AS "viewCount", helpful_count AS "helpfulCount",
             unhelpful_count AS "unhelpfulCount", sort_order AS "sortOrder",
             author_id AS "authorId", created_at AS "createdAt", updated_at AS "updatedAt"
      FROM kb_articles
      WHERE search_vector @@ plainto_tsquery('english', ${trimmed})
      ${publishedFilter}
      ORDER BY ts_rank(search_vector, plainto_tsquery('english', ${trimmed})) DESC, created_at DESC
      LIMIT ${limit}
    `);
    return (result as any).rows ?? (result as any);
  }
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const start24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const openTicketRows = await db.select({ id: tickets.id, customerId: tickets.customerId }).from(tickets).where(ne(tickets.status, "closed"));
    const openTicketIds = openTicketRows.map(t => t.id);

    const [
      lastMsgRows,
      openedTodayRow,
      resolvedTodayRow,
      ticketsLast14dRows,
      msgs7dRows,
      servicesRows,
      activeAlertRow,
      recentAlertsRows,
      pushSent24hRow,
      pushFailed24hRow,
      emailSent24hRow,
      pushSubsTotalRow,
      pushSubsThisWeekRow,
      kbTotalRow,
      kbPublishedRow,
      kbTopRows,
      community24hRow,
      communityActive7dRow,
      bannedRow,
      userRows,
      signupsTodayRow,
      signupsWeekRow,
    ] = await Promise.all([
      openTicketIds.length === 0
        ? Promise.resolve({ rows: [] } as any)
        : db.execute<{ ticket_id: string; sender_id: string }>(sql`
            SELECT DISTINCT ON (ticket_id) ticket_id, sender_id
            FROM ticket_messages
            WHERE ticket_id IN (${sql.join(openTicketIds.map(id => sql`${id}`), sql`, `)})
            ORDER BY ticket_id, created_at DESC
          `),
      db.select({ c: sql<number>`count(*)::int` }).from(tickets).where(gte(tickets.createdAt, startOfToday)),
      db.select({ c: sql<number>`count(*)::int` }).from(tickets).where(and(eq(tickets.status, "closed"), isNotNull(tickets.closedAt), gte(tickets.closedAt, startOfToday))),
      db.execute<{ day: string; opened: number; resolved: number }>(sql`
        WITH days AS (
          SELECT generate_series((${now}::date - INTERVAL '13 days')::date, ${now}::date, '1 day'::interval)::date AS day
        )
        SELECT
          to_char(d.day, 'YYYY-MM-DD') AS day,
          COALESCE((SELECT COUNT(*)::int FROM tickets WHERE created_at::date = d.day), 0) AS opened,
          COALESCE((SELECT COUNT(*)::int FROM tickets WHERE closed_at IS NOT NULL AND closed_at::date = d.day), 0) AS resolved
        FROM days d
        ORDER BY d.day ASC
      `),
      db.execute<{ ticket_id: string; first_admin_minutes: number }>(sql`
        WITH ticket_creators AS (
          SELECT t.id, t.created_at, t.customer_id
          FROM tickets t
          WHERE t.created_at >= ${start7d}
        ),
        first_admin AS (
          SELECT tm.ticket_id,
                 EXTRACT(EPOCH FROM (MIN(tm.created_at) - tc.created_at)) / 60.0 AS first_admin_minutes
          FROM ticket_messages tm
          JOIN ticket_creators tc ON tc.id = tm.ticket_id
          WHERE tm.sender_id <> tc.customer_id
          GROUP BY tm.ticket_id, tc.created_at
        )
        SELECT ticket_id, first_admin_minutes::float8 AS first_admin_minutes FROM first_admin
        WHERE first_admin_minutes >= 0
      `),
      db.select().from(services),
      // Active = status != 'resolved'. Must stay aligned with the alerts page
      // (client/src/pages/alerts-page.tsx) so the dashboard count matches what
      // the user sees there. Filtering on resolved_at can drift when a row has
      // status='resolved' but resolved_at IS NULL (or vice versa).
      db.select({ c: sql<number>`count(*)::int` }).from(serviceAlerts).where(ne(serviceAlerts.status, "resolved")),
      db.select().from(serviceAlerts).orderBy(desc(serviceAlerts.createdAt)).limit(3),
      db.select({ c: sql<number>`count(*)::int` }).from(adminActivityLogs).where(and(eq(adminActivityLogs.category, "push"), eq(adminActivityLogs.action, "push_sent"), gte(adminActivityLogs.createdAt, start24h))),
      db.select({ c: sql<number>`count(*)::int` }).from(adminActivityLogs).where(and(eq(adminActivityLogs.category, "push"), eq(adminActivityLogs.action, "push_failed"), gte(adminActivityLogs.createdAt, start24h))),
      db.select({ c: sql<number>`count(*)::int` }).from(adminActivityLogs).where(and(eq(adminActivityLogs.category, "email"), gte(adminActivityLogs.createdAt, start24h))),
      db.select({ c: sql<number>`count(*)::int` }).from(pushSubscriptions),
      db.select({ c: sql<number>`count(*)::int` }).from(pushSubscriptions).where(gte(pushSubscriptions.createdAt, start7d)),
      db.select({ c: sql<number>`count(*)::int` }).from(kbArticles),
      db.select({ c: sql<number>`count(*)::int` }).from(kbArticles).where(eq(kbArticles.published, true)),
      db.select({ id: kbArticles.id, title: kbArticles.title, slug: kbArticles.slug, viewCount: kbArticles.viewCount }).from(kbArticles).where(eq(kbArticles.published, true)).orderBy(desc(kbArticles.viewCount)).limit(5),
      db.select({ c: sql<number>`count(*)::int` }).from(communityMessages).where(gte(communityMessages.createdAt, start24h)),
      db.select({ c: sql<number>`count(DISTINCT user_id)::int` }).from(communityMessages).where(gte(communityMessages.createdAt, start7d)),
      db.select({ c: sql<number>`count(*)::int` }).from(users).where(eq(users.chatBanned, true)),
      db.select({ role: users.role, c: sql<number>`count(*)::int` }).from(users).groupBy(users.role),
      db.select({ c: sql<number>`count(*)::int` }).from(users).where(gte(users.createdAt, startOfToday)),
      db.select({ c: sql<number>`count(*)::int` }).from(users).where(gte(users.createdAt, start7d)),
    ]);

    const lastMsgMap = new Map<string, string>();
    for (const r of (lastMsgRows as any).rows ?? (lastMsgRows as any)) {
      lastMsgMap.set(r.ticket_id, r.sender_id);
    }

    let awaitingCustomer = 0;
    let awaitingAdmin = 0;
    const openCount = openTicketRows.length;
    for (const t of openTicketRows) {
      const lastSender = lastMsgMap.get(t.id);
      if (!lastSender || lastSender === t.customerId) {
        awaitingAdmin++;
      } else {
        awaitingCustomer++;
      }
    }

    const series14dRaw = ((ticketsLast14dRows as any).rows ?? (ticketsLast14dRows as any)) as { day: string; opened: number; resolved: number }[];
    const series14d = series14dRaw.map(r => ({ date: r.day, opened: Number(r.opened) || 0, resolved: Number(r.resolved) || 0 }));

    const responseRows = ((msgs7dRows as any).rows ?? (msgs7dRows as any)) as { first_admin_minutes: number }[];
    const avgFirstResponseMinutes7d = responseRows.length > 0
      ? Math.round(responseRows.reduce((a, r) => a + Number(r.first_admin_minutes || 0), 0) / responseRows.length)
      : null;

    const operational = servicesRows.filter(s => s.status === "operational").length;
    const degraded = servicesRows.filter(s => s.status === "degraded").length;
    const down = servicesRows.filter(s => s.status === "down" || s.status === "outage").length;

    const userTotals = { total: 0, customers: 0, admins: 0 };
    for (const r of userRows) {
      const c = Number(r.c) || 0;
      userTotals.total += c;
      if (r.role === "customer") userTotals.customers += c;
      else userTotals.admins += c;
    }

    return {
      generatedAt: now.toISOString(),
      tickets: {
        open: openCount,
        awaitingCustomer,
        awaitingAdmin,
        openedToday: Number(openedTodayRow[0]?.c) || 0,
        resolvedToday: Number(resolvedTodayRow[0]?.c) || 0,
        avgFirstResponseMinutes7d,
        series14d,
      },
      services: {
        total: servicesRows.length,
        operational,
        degraded,
        down,
        activeAlerts: Number(activeAlertRow[0]?.c) || 0,
        recentAlerts: recentAlertsRows.map(a => ({ id: a.id, title: a.title, severity: a.severity, status: a.status, createdAt: a.createdAt.toISOString() })),
      },
      notifications: {
        pushSent24h: Number(pushSent24hRow[0]?.c) || 0,
        pushFailed24h: Number(pushFailed24hRow[0]?.c) || 0,
        emailSent24h: Number(emailSent24hRow[0]?.c) || 0,
        pushSubscriptionsTotal: Number(pushSubsTotalRow[0]?.c) || 0,
        pushSubscriptionsThisWeek: Number(pushSubsThisWeekRow[0]?.c) || 0,
      },
      knowledgeBase: {
        total: Number(kbTotalRow[0]?.c) || 0,
        published: Number(kbPublishedRow[0]?.c) || 0,
        topViewed: kbTopRows.map(a => ({ id: a.id, title: a.title, slug: a.slug, viewCount: a.viewCount })),
        topZeroResultSearches: [],
      },
      community: {
        messages24h: Number(community24hRow[0]?.c) || 0,
        activeUsers7d: Number(communityActive7dRow[0]?.c) || 0,
        bannedUsers: Number(bannedRow[0]?.c) || 0,
      },
      users: {
        total: userTotals.total,
        customers: userTotals.customers,
        admins: userTotals.admins,
        signupsToday: Number(signupsTodayRow[0]?.c) || 0,
        signupsThisWeek: Number(signupsWeekRow[0]?.c) || 0,
      },
    };
  }

  async createPoll(data: { parentType: string; parentId: string; question: string; multiSelect: boolean; closesAt: Date | null; createdBy: string; options: string[] }): Promise<Poll & { options: PollOption[] }> {
    const [poll] = await db.insert(polls).values({
      parentType: data.parentType,
      parentId: data.parentId,
      question: data.question,
      multiSelect: data.multiSelect,
      closesAt: data.closesAt,
      createdBy: data.createdBy,
    }).returning();
    const optionRows = data.options.map((text, i) => ({ pollId: poll.id, text, sortOrder: i }));
    const inserted = await db.insert(pollOptions).values(optionRows).returning();
    return { ...poll, options: inserted.sort((a, b) => a.sortOrder - b.sortOrder) };
  }

  async getPollWithOptions(id: string): Promise<(Poll & { options: PollOption[]; counts: Record<string, number>; totalVotes: number }) | undefined> {
    const [poll] = await db.select().from(polls).where(eq(polls.id, id));
    if (!poll) return undefined;
    const options = await db.select().from(pollOptions).where(eq(pollOptions.pollId, id)).orderBy(pollOptions.sortOrder);
    const countRows = await db.select({ optionId: pollVotes.optionId, c: sql<number>`count(*)::int` })
      .from(pollVotes)
      .where(eq(pollVotes.pollId, id))
      .groupBy(pollVotes.optionId);
    const counts: Record<string, number> = {};
    let totalVotes = 0;
    for (const o of options) counts[o.id] = 0;
    for (const r of countRows) {
      counts[r.optionId] = Number(r.c) || 0;
      totalVotes += Number(r.c) || 0;
    }
    return { ...poll, options, counts, totalVotes };
  }

  async getUserPollVotes(pollId: string, userId: string): Promise<string[]> {
    const rows = await db.select({ optionId: pollVotes.optionId })
      .from(pollVotes)
      .where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.userId, userId)));
    return rows.map(r => r.optionId);
  }

  async castPollVote(pollId: string, userId: string, optionIds: string[]): Promise<void> {
    const [poll] = await db.select().from(polls).where(eq(polls.id, pollId));
    const isSingleChoice = poll ? !poll.multiSelect : true;
    await db.transaction(async (tx) => {
      await tx.delete(pollVotes).where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.userId, userId)));
      if (optionIds.length === 0) return;
      const rows = optionIds.map(optionId => ({ pollId, optionId, userId, isSingleChoice }));
      await tx.insert(pollVotes).values(rows);
    });
  }

  async deletePoll(id: string): Promise<void> {
    await db.transaction(async (tx) => {
      await tx.delete(pollVotes).where(eq(pollVotes.pollId, id));
      await tx.delete(pollOptions).where(eq(pollOptions.pollId, id));
      await tx.delete(polls).where(eq(polls.id, id));
    });
  }

  async getPollsForParent(parentType: string, parentIds: string[]): Promise<(Poll & { options: PollOption[]; counts: Record<string, number>; totalVotes: number })[]> {
    if (parentIds.length === 0) return [];
    const rows = await db.select().from(polls).where(and(eq(polls.parentType, parentType), inArray(polls.parentId, parentIds)));
    const result = [];
    for (const p of rows) {
      const full = await this.getPollWithOptions(p.id);
      if (full) result.push(full);
    }
    return result;
  }

  // ---- changelog_entries ----
  // Sort key for "newest" is publishedAt for published rows, createdAt for
  // drafts (which have no publishedAt). Drizzle's coalesce keeps both buckets
  // sortable in a single query.
  async getChangelogEntry(version: string): Promise<ChangelogEntry | undefined> {
    const [row] = await db.select().from(changelogEntries).where(eq(changelogEntries.version, version));
    return row;
  }
  async getAllChangelogEntries(): Promise<ChangelogEntry[]> {
    // Admin contract: the open rolling draft ("collecting") pins to the top,
    // then any version-stamped "awaiting_publish" entries, then published
    // history — each newer-first. A three-bucket CASE plus a coalesced date
    // achieves all groupings in a single query.
    return db.select().from(changelogEntries)
      .orderBy(
        sql`CASE
              WHEN ${changelogEntries.status} = 'collecting' THEN 0
              WHEN ${changelogEntries.status} = 'awaiting_publish' THEN 1
              WHEN ${changelogEntries.status} = 'draft' THEN 1
              ELSE 2
            END`,
        desc(sql`COALESCE(${changelogEntries.publishedAt}, ${changelogEntries.createdAt})`),
      );
  }
  async getPublishedChangelogEntries(): Promise<ChangelogEntry[]> {
    return db.select().from(changelogEntries)
      .where(eq(changelogEntries.status, "published"))
      .orderBy(desc(changelogEntries.publishedAt));
  }
  async createChangelogEntry(entry: InsertChangelogEntry): Promise<ChangelogEntry> {
    const [created] = await db.insert(changelogEntries).values(entry).returning();
    return created;
  }
  async updateChangelogEntry(
    version: string,
    patch: Partial<Pick<InsertChangelogEntry, "title" | "bodyHtml" | "status">>,
  ): Promise<ChangelogEntry | undefined> {
    // Allow-list approach: only title/bodyHtml/status are mutable through
    // this path. The primary key and publish metadata are owned by their
    // dedicated endpoints (publish / delete).
    const safe: Partial<Pick<InsertChangelogEntry, "title" | "bodyHtml" | "status">> = {};
    if (patch.title !== undefined) safe.title = patch.title;
    if (patch.bodyHtml !== undefined) safe.bodyHtml = patch.bodyHtml;
    if (patch.status !== undefined) safe.status = patch.status;
    const [updated] = await db.update(changelogEntries)
      .set({ ...safe, updatedAt: new Date() })
      .where(eq(changelogEntries.version, version))
      .returning();
    return updated;
  }
  async publishChangelogEntry(version: string, publishedBy: string): Promise<ChangelogEntry | undefined> {
    const existing = await this.getChangelogEntry(version);
    if (!existing) return undefined;
    if (existing.status === "published") return existing; // idempotent — don't bump publishedAt
    // Publishing is the gate that fires the customer "Welcome to version X"
    // popup, and it can only happen as part of a version change. The ONLY
    // publishable state is a version-stamped "awaiting_publish" entry (produced
    // by the boot-time rollover after a version bump). The open rolling draft
    // ("collecting") and any legacy "draft" rows are rejected — legacy drafts
    // are reconciled to "awaiting_publish" by the boot rollover before they can
    // ever be published, so there is no runtime path that publishes a draft.
    if (existing.status !== "awaiting_publish") return undefined;
    const [updated] = await db.update(changelogEntries)
      .set({ status: "published", publishedAt: new Date(), publishedBy, updatedAt: new Date() })
      .where(eq(changelogEntries.version, version))
      .returning();
    return updated;
  }
  async deleteChangelogEntry(version: string): Promise<boolean> {
    const existing = await this.getChangelogEntry(version);
    if (!existing) return false;
    if (existing.status === "published") return false; // refuse — published history is permanent
    if (existing.status === "collecting") return false; // refuse — the rolling draft is recreated on boot anyway
    // Drafts and awaiting-publish entries are deletable (e.g. an empty entry
    // promoted by a version bump that had no notes worth announcing).
    await db.delete(changelogEntries).where(eq(changelogEntries.version, version));
    return true;
  }

  // ---- rolling-draft model (see shared/changelog-rollover.ts) ----
  async getOrCreateRollingDraft(): Promise<ChangelogEntry> {
    const existing = await this.getChangelogEntry(ROLLING_DRAFT_VERSION);
    if (existing) return existing;
    return this.createChangelogEntry({
      version: ROLLING_DRAFT_VERSION,
      title: "",
      bodyHtml: "",
      status: "collecting",
      publishedAt: null,
      publishedBy: null,
    });
  }

  // Boot-time reconciler. Idempotent. Guarantees exactly one open rolling
  // draft and, when the version number has been bumped, stamps the collected
  // notes with the new APP_VERSION (status "awaiting_publish") before opening
  // a fresh rolling draft. Returns the actions it took (for logging).
  async ensureChangelogRollover(appVersion: string): Promise<RolloverActions> {
    const rolling = await this.getChangelogEntry(ROLLING_DRAFT_VERSION);
    const appEntry = appVersion === ROLLING_DRAFT_VERSION
      ? undefined
      : await this.getChangelogEntry(appVersion);
    const actions = planChangelogRollover({
      rollingExists: !!rolling,
      appVersionHasEntry: !!appEntry,
      appVersionIsLegacyDraft: appEntry?.status === "draft",
    });

    if (actions.adoptLegacyDraft) {
      await db.update(changelogEntries)
        .set({ status: "awaiting_publish", updatedAt: new Date() })
        .where(eq(changelogEntries.version, appVersion));
    }
    if (actions.promoteRollingDraft) {
      // Rename the sentinel rolling draft to the live version and freeze it
      // for publishing. The version column is the PK but is referenced by no
      // foreign keys, so the rename is safe; promote only runs when the
      // target version has no row, so there is no PK collision.
      await db.update(changelogEntries)
        .set({ version: appVersion, status: "awaiting_publish", updatedAt: new Date() })
        .where(eq(changelogEntries.version, ROLLING_DRAFT_VERSION));
    }
    if (actions.createRollingDraft || actions.promoteRollingDraft) {
      await this.getOrCreateRollingDraft();
    }
    return actions;
  }
}

export const storage = new DatabaseStorage();
