import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Copy,
  Globe,
  Hash,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react'
import {
  getChatIdentity,
  regenerateChatIdentity,
  updateChatProfileStorage,
} from '../utils/chatIdentity'
import { createChatSocket } from '../services/chatSocket'
import { getChatMessages, getChatUsers } from '../services/chat'

const getInitials = (label) => {
  const parts = (label || 'U').trim().split(/[\s_-]+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

const formatTime = (value) => {
  if (!value) return ''
  try {
    return new Date(value).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

const sortPeers = (list) =>
  list.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1
    return (a.displayName || a.userId).localeCompare(
      b.displayName || b.userId
    )
  })

export default function ChatPage({
  standalone = false,
  currentUser = null,
  settings,
  onOpenAuth,
  onShowToast,
}) {
  const [identity, setIdentity] = useState(() => {
    const base = getChatIdentity()
    if (currentUser?.email || currentUser?.name) {
      return updateChatProfileStorage({
        displayName: currentUser.name || base.displayName,
        email: currentUser.email || base.email,
      })
    }
    return base
  })
  const [nameDraft, setNameDraft] = useState(() => identity.displayName)
  const [emailDraft, setEmailDraft] = useState(() => identity.email)
  const [socketId, setSocketId] = useState('')
  const [connected, setConnected] = useState(false)
  const [socketError, setSocketError] = useState('')

  const [peers, setPeers] = useState([])
  const [selectedPeerId, setSelectedPeerId] = useState('')
  const [manualPeerId, setManualPeerId] = useState('')
  const [messages, setMessages] = useState([])
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [draftMessage, setDraftMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [unreadByPeer, setUnreadByPeer] = useState({})
  const [typingPeers, setTypingPeers] = useState({})
  const [copiedField, setCopiedField] = useState('')

  const socketRef = useRef(null)
  const selectedPeerRef = useRef('')
  const messagesEndRef = useRef(null)
  const typingTimeoutRef = useRef(null)

  useEffect(() => {
    selectedPeerRef.current = selectedPeerId
  }, [selectedPeerId])

  // Sync logged-in user's name and email into this tab's chat identity
  useEffect(() => {
    if (!currentUser?.email && !currentUser?.name) return
    const updated = updateChatProfileStorage({
      displayName: currentUser.name,
      email: currentUser.email,
    })
    setIdentity(updated)
    setNameDraft(updated.displayName)
    setEmailDraft(updated.email)
    socketRef.current?.emit('chat:updateProfile', {
      displayName: updated.displayName,
      email: updated.email,
    })
  }, [currentUser?.email, currentUser?.name])

  const applyOnlinePeersSnapshot = useCallback((onlineList, currentUserId) => {
    setPeers((prev) => {
      const merged = new Map()

      for (const item of prev) {
        if (item.userId && item.userId !== currentUserId) {
          merged.set(item.userId, { ...item, online: false, socketId: '' })
        }
      }

      for (const item of onlineList) {
        if (!item?.userId || item.userId === currentUserId) continue
        const existing = merged.get(item.userId)
        merged.set(item.userId, {
          ...existing,
          ...item,
          online: true,
        })
      }

      return sortPeers(Array.from(merged.values()))
    })
  }, [])

  const mergeHistoricalPeers = useCallback((historyList, currentUserId) => {
    setPeers((prev) => {
      const merged = new Map(
        prev
          .filter((item) => item?.userId && item.userId !== currentUserId)
          .map((item) => [item.userId, item])
      )

      for (const item of historyList) {
        if (!item?.userId || item.userId === currentUserId) continue
        const existing = merged.get(item.userId)
        if (existing?.online) {
          merged.set(item.userId, {
            ...item,
            ...existing,
            online: true,
          })
        } else {
          merged.set(item.userId, {
            ...existing,
            ...item,
          })
        }
      }

      return sortPeers(Array.from(merged.values()))
    })
  }, [])

  // Connect to /chat namespace with this tab's unique userId + email
  useEffect(() => {
    setSocketError('')
    setConnected(false)
    setSocketId('')

    const chatSocket = createChatSocket(identity)
    socketRef.current = chatSocket

    const handleConnect = () => {
      setConnected(true)
      setSocketId(chatSocket.id || '')
      setSocketError('')
    }

    const handleRegistered = (payload) => {
      if (payload?.socketId) {
        setSocketId(payload.socketId)
      }
      setConnected(true)
    }

    const handleDisconnect = () => {
      setConnected(false)
      setSocketId('')
    }

    const handleConnectError = (err) => {
      setConnected(false)
      setSocketError(err?.message || 'Unable to connect to chat server')
    }

    const handleUsers = (onlineList) => {
      if (Array.isArray(onlineList)) {
        applyOnlinePeersSnapshot(onlineList, identity.userId)
      }
    }

    const handleIncomingMessage = (msg) => {
      if (!msg) return
      const peerId =
        msg.senderId === identity.userId ? msg.recipientId : msg.senderId

      if (peerId && peerId !== identity.userId) {
        setPeers((prev) => {
          if (prev.some((p) => p.userId === peerId)) return prev
          return [
            {
              userId: peerId,
              displayName:
                msg.senderId === peerId
                  ? msg.senderName || `User-${peerId.slice(-4).toUpperCase()}`
                  : `User-${peerId.slice(-4).toUpperCase()}`,
              email: msg.senderId === peerId ? msg.senderEmail || '' : '',
              socketId: msg.senderId === peerId ? msg.senderSocketId || '' : '',
              siteOrigin: '',
              online: true,
              lastMessage: msg.text,
              lastMessageAt: msg.createdAt,
            },
            ...prev,
          ]
        })
      }

      if (selectedPeerRef.current === peerId) {
        setMessages((prev) => {
          if (prev.some((item) => item._id === msg._id)) return prev
          return [...prev, msg]
        })
      } else if (msg.senderId !== identity.userId) {
        setUnreadByPeer((prev) => ({
          ...prev,
          [peerId]: (prev[peerId] || 0) + 1,
        }))
        onShowToast?.(
          `New message from ${msg.senderName || msg.senderId}: ${msg.text.slice(0, 40)}`
        )
      }
    }

    const handleTyping = ({ fromUserId, isTyping }) => {
      if (!fromUserId) return
      setTypingPeers((prev) => ({
        ...prev,
        [fromUserId]: Boolean(isTyping),
      }))
    }

    chatSocket.on('connect', handleConnect)
    chatSocket.on('chat:registered', handleRegistered)
    chatSocket.on('disconnect', handleDisconnect)
    chatSocket.on('connect_error', handleConnectError)
    chatSocket.on('chat:users', handleUsers)
    chatSocket.on('chat:message', handleIncomingMessage)
    chatSocket.on('chat:typing', handleTyping)

    chatSocket.connect()

    // Fetch existing conversation partners from MongoDB
    getChatUsers(identity.userId)
      .then((list) => {
        if (Array.isArray(list)) {
          mergeHistoricalPeers(list, identity.userId)
        }
      })
      .catch(() => {
        // Live socket list will still populate online peers
      })

    return () => {
      chatSocket.off('connect', handleConnect)
      chatSocket.off('chat:registered', handleRegistered)
      chatSocket.off('disconnect', handleDisconnect)
      chatSocket.off('connect_error', handleConnectError)
      chatSocket.off('chat:users', handleUsers)
      chatSocket.off('chat:message', handleIncomingMessage)
      chatSocket.off('chat:typing', handleTyping)
      chatSocket.disconnect()
      socketRef.current = null
    }
  }, [identity.userId, applyOnlinePeersSnapshot, mergeHistoricalPeers, onShowToast])

  // Load 1-to-1 message history from MongoDB when peer changes
  useEffect(() => {
    if (!selectedPeerId) {
      setMessages([])
      return
    }

    setUnreadByPeer((prev) => {
      if (!prev[selectedPeerId]) return prev
      const next = { ...prev }
      delete next[selectedPeerId]
      return next
    })

    let cancelled = false
    setLoadingMessages(true)

    getChatMessages(identity.userId, selectedPeerId)
      .then((history) => {
        if (!cancelled) {
          setMessages(Array.isArray(history) ? history : [])
        }
      })
      .catch((error) => {
        if (!cancelled) {
          onShowToast?.(error.message || 'Failed to load chat history')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingMessages(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [identity.userId, selectedPeerId, onShowToast])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typingPeers, selectedPeerId])

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    }
  }, [])

  const selectedPeer = useMemo(
    () =>
      peers.find((peer) => peer.userId === selectedPeerId) ||
      (selectedPeerId
        ? {
            userId: selectedPeerId,
            displayName: `User-${selectedPeerId.slice(-4).toUpperCase()}`,
            email: '',
            socketId: '',
            siteOrigin: '',
            online: false,
          }
        : null),
    [peers, selectedPeerId]
  )

  const handleCopy = async (label, value) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(label)
      setTimeout(() => setCopiedField(''), 1600)
      onShowToast?.(`${label} copied`)
    } catch {
      onShowToast?.(`Copy failed — ${label}: ${value}`)
    }
  }

  const handleSaveProfile = (event) => {
    event.preventDefault()
    const trimmedName = nameDraft.trim()
    const trimmedEmail = emailDraft.trim()
    if (!trimmedName && !trimmedEmail) return

    const updated = updateChatProfileStorage({
      displayName: trimmedName || identity.displayName,
      email: trimmedEmail || identity.email,
    })
    setIdentity(updated)
    setNameDraft(updated.displayName)
    setEmailDraft(updated.email)
    socketRef.current?.emit('chat:updateProfile', {
      displayName: updated.displayName,
      email: updated.email,
    })
    onShowToast?.('Tab profile updated')
  }

  const handleRegenerateId = () => {
    const fresh = regenerateChatIdentity(
      currentUser?.name,
      currentUser?.email
    )
    setIdentity(fresh)
    setNameDraft(fresh.displayName)
    setEmailDraft(fresh.email)
    setSelectedPeerId('')
    setMessages([])
    setUnreadByPeer({})
    onShowToast?.(`New User ID generated: ${fresh.userId}`)
  }

  const handleConnectPeerById = (event) => {
    event.preventDefault()
    const target = manualPeerId.trim()
    if (!target) return

    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(target)) {
      onShowToast?.('User ID must be 3-64 letters, numbers, _ or -')
      return
    }

    if (target === identity.userId) {
      onShowToast?.('Enter another tab/user ID, not your own')
      return
    }

    setPeers((prev) => {
      if (prev.some((p) => p.userId === target)) return prev
      return [
        {
          userId: target,
          displayName: `User-${target.slice(-4).toUpperCase()}`,
          email: '',
          socketId: '',
          siteOrigin: '',
          online: false,
        },
        ...prev,
      ]
    })

    setSelectedPeerId(target)
    setManualPeerId('')
  }

  const emitTyping = (isTyping) => {
    if (!socketRef.current || !selectedPeerId) return
    socketRef.current.emit('chat:typing', {
      toUserId: selectedPeerId,
      isTyping,
    })
  }

  const handleDraftChange = (value) => {
    setDraftMessage(value)
    if (!selectedPeerId) return

    emitTyping(value.trim().length > 0)
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      emitTyping(false)
    }, 1200)
  }

  const handleSendMessage = (event) => {
    event.preventDefault()
    const text = draftMessage.trim()
    if (!text || !selectedPeerId || !socketRef.current) return

    setSending(true)
    emitTyping(false)

    socketRef.current.emit(
      'chat:send',
      {
        toUserId: selectedPeerId,
        text,
      },
      (ack) => {
        setSending(false)
        if (!ack?.success) {
          onShowToast?.(ack?.message || 'Message failed to send')
          return
        }

        setDraftMessage('')
        if (ack.data) {
          setMessages((prev) => {
            if (prev.some((item) => item._id === ack.data._id)) return prev
            return [...prev, ack.data]
          })
        }
      }
    )
  }

  const chatShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/#chat`
      : 'http://localhost:5173/#chat'

  const content = (
    <div className="chat-page">
      <div className="chat-identity-bar">
        <div className="chat-identity-card">
          <div className="chat-identity-badges">
            <span className={`chat-status-pill ${connected ? 'online' : 'offline'}`}>
              {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
              {connected ? 'Socket Connected' : 'Disconnected'}
            </span>
            <span className="chat-origin-pill">
              <Mail size={13} />
              {identity.email}
            </span>
            <span className="chat-origin-pill">
              <Globe size={13} />
              {identity.siteOrigin || 'Current Tab'}
            </span>
            <button
              type="button"
              className="button-secondary"
              onClick={() => handleCopy('Chat URL', chatShareUrl)}
              title="Copy URL and paste in a new browser tab"
            >
              {copiedField === 'Chat URL' ? <Check size={13} /> : <Copy size={13} />}
              Copy URL for Next Tab
            </button>
          </div>

          <div className="chat-id-grid">
            <div className="chat-id-box">
              <span className="chat-id-label">MY USER ID (AUTO-GENERATED PER TAB)</span>
              <div className="chat-id-value-row">
                <code>{identity.userId}</code>
                <button
                  type="button"
                  className="chat-mini-btn"
                  onClick={() => handleCopy('User ID', identity.userId)}
                  title="Copy User ID"
                >
                  {copiedField === 'User ID' ? <Check size={13} /> : <Copy size={13} />}
                </button>
                <button
                  type="button"
                  className="chat-mini-btn"
                  onClick={handleRegenerateId}
                  title="Generate new User ID"
                >
                  <RefreshCw size={13} />
                </button>
              </div>
            </div>

            <div className="chat-id-box">
              <span className="chat-id-label">MY SOCKET ID (LIVE)</span>
              <div className="chat-id-value-row">
                <code>{socketId || 'Connecting...'}</code>
                {socketId && (
                  <button
                    type="button"
                    className="chat-mini-btn"
                    onClick={() => handleCopy('Socket ID', socketId)}
                    title="Copy Socket ID"
                  >
                    {copiedField === 'Socket ID' ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <form className="chat-name-form" onSubmit={handleSaveProfile}>
          <label htmlFor="chat-display-name">Tab Profile (Name &amp; Mail ID)</label>
          <div className="chat-name-input-row">
            <input
              id="chat-display-name"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Name (e.g. Tab 1)"
              maxLength={60}
            />
            <input
              type="email"
              value={emailDraft}
              onChange={(e) => setEmailDraft(e.target.value)}
              placeholder="Mail ID (e.g. user1@mail.com)"
              maxLength={120}
              aria-label="Tab Mail ID"
            />
            <button type="submit" className="button-secondary">
              Save
            </button>
          </div>
        </form>
      </div>

      {socketError && (
        <div className="chat-error-banner" role="alert">
          Socket error: {socketError}. Make sure the updated backend server is running on port 5001 (`cd C:\PulseWorks_Task1\backend && npm start`).
        </div>
      )}

      <div className="chat-workspace">
        <aside className="chat-peers-panel">
          <div className="chat-panel-header">
            <div>
              <h2>
                <Users size={16} /> Active Tabs &amp; Users
              </h2>
              <p>Select a different User ID to chat 1-to-1</p>
            </div>
            <span className="chat-count-badge">
              {peers.filter((p) => p.online).length} online
            </span>
          </div>

          <form className="chat-peer-lookup" onSubmit={handleConnectPeerById}>
            <div className="chat-peer-lookup-input">
              <Hash size={14} />
              <input
                value={manualPeerId}
                onChange={(e) => setManualPeerId(e.target.value)}
                placeholder="Enter peer User ID..."
                aria-label="Connect by peer User ID"
              />
            </div>
            <button type="submit" className="button-secondary" title="Open 1-to-1 chat">
              <UserPlus size={14} />
            </button>
          </form>

          <div className="chat-peers-list">
            {peers.length === 0 ? (
              <div className="chat-empty-peers">
                <MessageSquare size={26} />
                <strong>No other tabs online yet</strong>
                <p>
                  Copy <code>{chatShareUrl}</code> and paste it into another browser
                  tab. That tab will auto-generate a different User ID, Mail ID, and
                  Socket ID and appear here.
                </p>
              </div>
            ) : (
              peers.map((peer) => {
                const isSelected = peer.userId === selectedPeerId
                const unread = unreadByPeer[peer.userId] || 0
                return (
                  <button
                    key={peer.userId}
                    type="button"
                    className={`chat-peer-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedPeerId(peer.userId)}
                  >
                    <div className="chat-peer-avatar-wrap">
                      <span className="avatar avatar-violet">
                        {getInitials(peer.displayName || peer.userId)}
                      </span>
                      <span
                        className={`chat-presence-dot ${peer.online ? 'online' : 'offline'}`}
                      />
                    </div>
                    <div className="chat-peer-meta">
                      <div className="chat-peer-top">
                        <strong>{peer.displayName || peer.userId}</strong>
                        {unread > 0 && <span className="chat-unread-pill">{unread}</span>}
                      </div>
                      {peer.email && (
                        <small className="chat-peer-ids">{peer.email}</small>
                      )}
                      <small className="chat-peer-ids">
                        ID: {peer.userId}
                      </small>
                      <small className="chat-peer-socket">
                        {peer.online && peer.socketId
                          ? `Socket: ${peer.socketId}`
                          : 'Offline (history saved)'}
                      </small>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        <section className="chat-thread-panel">
          {!selectedPeer ? (
            <div className="chat-thread-empty">
              <div className="empty-icon">
                <MessageSquare size={22} />
              </div>
              <h3>Select a User ID for 1-to-1 Chat</h3>
              <p>
                Every browser tab gets its own User ID, Mail ID, and Socket ID. Copy
                this URL into a second tab, then pick that tab&apos;s user on the left
                to send private real-time messages.
              </p>
            </div>
          ) : (
            <>
              <div className="chat-thread-header">
                <div className="chat-thread-peer">
                  <span className="avatar avatar-violet">
                    {getInitials(selectedPeer.displayName || selectedPeer.userId)}
                  </span>
                  <div>
                    <div className="chat-thread-name-row">
                      <strong>{selectedPeer.displayName || selectedPeer.userId}</strong>
                      <span
                        className={`chat-status-pill small ${
                          selectedPeer.online ? 'online' : 'offline'
                        }`}
                      >
                        {selectedPeer.online ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="chat-thread-sub">
                      {selectedPeer.email && (
                        <span>Mail: <code>{selectedPeer.email}</code></span>
                      )}
                      <span>User ID: <code>{selectedPeer.userId}</code></span>
                      {selectedPeer.socketId && (
                        <span>Socket ID: <code>{selectedPeer.socketId}</code></span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="chat-messages-scroll">
                {loadingMessages ? (
                  <div className="chat-messages-placeholder">
                    Loading conversation history...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="chat-messages-placeholder">
                    No messages yet with <strong>{selectedPeer.userId}</strong>. Say hello!
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === identity.userId
                    return (
                      <div
                        key={msg._id}
                        className={`chat-bubble-row ${isMine ? 'mine' : 'theirs'}`}
                      >
                        <div className={`chat-bubble ${isMine ? 'mine' : 'theirs'}`}>
                          <div className="chat-bubble-sender">
                            <span>
                              {isMine
                                ? 'You'
                                : msg.senderEmail || msg.senderName || msg.senderId}
                            </span>
                            <small>{formatTime(msg.createdAt)}</small>
                          </div>
                          <p>{msg.text}</p>
                          {msg.senderSocketId && (
                            <span className="chat-bubble-socket">
                              via socket {msg.senderSocketId}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}

                {typingPeers[selectedPeer.userId] && (
                  <div className="chat-typing-indicator">
                    {selectedPeer.displayName || selectedPeer.userId} is typing...
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              <form className="chat-composer" onSubmit={handleSendMessage}>
                <input
                  value={draftMessage}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  placeholder={`Message ${selectedPeer.displayName || selectedPeer.userId}...`}
                  maxLength={2000}
                  disabled={sending}
                />
                <button
                  type="submit"
                  className="button-primary"
                  disabled={!connected || sending || !draftMessage.trim()}
                >
                  <Send size={15} />
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  )

  if (standalone) {
    return (
      <div
        className={`chat-standalone-shell ${
          settings?.theme === 'dark' ? 'theme-dark' : ''
        }`}
      >
        <header className="chat-standalone-header">
          <div className="chat-standalone-brand">
            <div className="workspace-mark">
              <Zap size={17} fill="currentColor" />
            </div>
            <div>
              <strong>PulseWorks 1-to-1 Chat</strong>
              <span>Tab-isolated Socket.IO messaging</span>
            </div>
          </div>

          {onOpenAuth && (
            <button type="button" className="button-secondary" onClick={onOpenAuth}>
              <ArrowLeft size={14} />
              Sign In to Workspace
            </button>
          )}
        </header>

        <div className="chat-standalone-body">{content}</div>
      </div>
    )
  }

  return content
}
