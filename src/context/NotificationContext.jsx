import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { activityLogAPI } from '../api/api'

const STORAGE_KEY = 'admin-notifications'
const MAX_ITEMS = 40

const TYPE_META = {
  product: { icon: '📦', color: '#22c55e', href: '/admin/products/all' },
  job: { icon: '💼', color: '#f59e0b', href: '/admin/jobs' },
  member: { icon: '👤', color: '#3b82f6', href: '/admin/members' },
  user: { icon: '🛡️', color: '#a855f7', href: '/admin/users' },
  promotion: { icon: '🏷️', color: '#ec4899', href: '/admin/promotions' },
  partner: { icon: '🤝', color: '#06b6d4', href: '/admin/partners' },
  driver: { icon: '🚚', color: '#f59e0b', href: '/admin/drivers' },
  transfer: { icon: '🔄', color: '#38bdf8', href: '/admin/stock' },
  application: { icon: '📋', color: '#a855f7', href: '/admin/applications' },
}

const NotificationContext = createContext(null)

const loadSaved = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export const NotificationProvider = ({ children }) => {
  const [notifications, setNotifications] = useState(loadSaved)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications.slice(0, MAX_ITEMS)))
  }, [notifications])

  // Sync from backend activity logs
  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) return

    activityLogAPI
      .getRecent(30)
      .then((res) => {
        if (Array.isArray(res?.data) && res.data.length > 0) {
          const mapped = res.data.map((l) => {
            const entityKey = (l.entityType || 'product').toLowerCase()
            const meta = TYPE_META[entityKey] || { icon: '🔔', color: '#a855f7', href: '/admin/notifications' }
            return {
              id: l.id,
              type: entityKey,
              action: (l.actionType || 'create').toLowerCase(),
              title: l.entityName || l.description || 'Activity',
              detail: l.description || `${l.username} performed ${l.actionType}`,
              href: meta.href,
              icon: l.icon || meta.icon,
              color: meta.color,
              read: false,
              createdAt: l.createdAt ? new Date(l.createdAt).getTime() : Date.now(),
            }
          })
          setNotifications(mapped)
        }
      })
      .catch(() => {})
  }, [])

  const addNotification = useCallback((payload, secondary) => {
    let resolved = {}
    if (typeof payload === 'string' && typeof secondary === 'string') {
      const isFirstType = ['success', 'error', 'warning', 'info', 'product', 'customer', 'supplier', 'order', 'office', 'settings'].includes(payload.toLowerCase())
      if (isFirstType) {
        resolved = { type: payload.toLowerCase(), title: secondary, detail: secondary }
      } else {
        resolved = { type: secondary.toLowerCase(), title: payload, detail: payload }
      }
    } else if (typeof payload === 'string' && secondary && typeof secondary === 'object') {
      resolved = {
        type: payload.toLowerCase(),
        title: secondary.title || secondary.en || secondary.message || String(secondary),
        detail: secondary.detail || secondary.kh || '',
      }
    } else if (typeof payload === 'string') {
      resolved = { type: 'product', title: payload, detail: payload }
    } else if (payload && typeof payload === 'object') {
      resolved = { ...payload }
    } else {
      resolved = { type: 'product', title: 'Notification', detail: '' }
    }

    const typeKey = resolved.type || 'product'
    const meta = TYPE_META[typeKey] || TYPE_META.product
    const item = {
      id: Date.now() + Math.random(),
      type: typeKey,
      action: resolved.action || 'add',
      title: resolved.title || 'Notification',
      detail: resolved.detail || '',
      href: resolved.href || meta.href,
      icon: resolved.icon || meta.icon,
      color: resolved.color || meta.color,
      read: false,
      createdAt: Date.now(),
    }
    setNotifications((prev) => [item, ...prev].slice(0, MAX_ITEMS))

    // Persist to backend database
    try {
      const savedUser = localStorage.getItem('user')
      const parsedUser = savedUser ? JSON.parse(savedUser) : null
      activityLogAPI
        .create({
          username: parsedUser?.username || parsedUser?.fullName || 'admin',
          userRole: (parsedUser?.role || 'ADMIN').toUpperCase(),
          userFullName: parsedUser?.fullName,
          actionType: (resolved.action || 'CREATE').toUpperCase(),
          entityType: (typeKey || 'PRODUCT').toUpperCase(),
          entityName: resolved.title || 'Notification',
          description: resolved.detail || resolved.title || 'Notification',
          icon: resolved.icon || meta.icon,
          status: 'SUCCESS',
        })
        .catch(() => {})
    } catch {
      // ignore
    }

    return item
  }, [])

  const markAsRead = useCallback((id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }, [])

  const removeNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }, [])

  const clearAll = useCallback(() => {
    setNotifications([])
  }, [])

  const showNotification = useCallback((payload) => {
    if (!payload) return
    if (typeof payload === 'string') {
      addNotification({ title: payload, detail: payload, type: 'office' })
    } else {
      addNotification({
        type: payload.type || 'office',
        title: payload.title || payload.message || 'Notification',
        detail: payload.message || payload.detail || '',
        action: payload.action || 'info',
      })
    }
  }, [addNotification])

  const unreadCount = notifications.filter((n) => !n.read).length

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        addNotification,
        showNotification,
        markAsRead,
        markAllRead,
        removeNotification,
        clearAll,
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}


export const useNotifications = () => {
  const context = useContext(NotificationContext)
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider')
  }
  return context
}

export default NotificationContext

