import { io } from 'socket.io-client'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

export const createChatSocket = ({ userId, displayName, email, siteOrigin }) => {
  return io(`${BASE_URL}/chat`, {
    autoConnect: false,
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: {
      userId,
      displayName,
      email,
      siteOrigin,
    },
  })
}
