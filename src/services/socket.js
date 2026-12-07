import { io } from 'socket.io-client'
import { getAuthToken } from './auth'

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'

const socket = io(SOCKET_URL, {
  autoConnect: false,
  withCredentials: true,
  transports: ['websocket', 'polling'],
  auth: (cb) => {
    cb({ token: getAuthToken() })
  },
})

export default socket
