function safeNotification(notification) {
  return { id: notification._id, category: notification.category, message: notification.message, createdAt: notification.createdAt, readAt: notification.readAt || null };
}
module.exports = { safeNotification };
