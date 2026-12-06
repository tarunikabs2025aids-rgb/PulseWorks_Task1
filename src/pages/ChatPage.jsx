
import { useEffect, useState } from "react";
import { getMessages, sendMessage } from "../services/message";
import socket from "../services/socket";

const ChatPage = () => {
  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadMessages = async () => {
      try {
        const data = await getMessages();
        setMessages(data);
      } catch (err) {
        setError(err.message || "Failed to load messages");
      } finally {
        setLoading(false);
      }
    };

    loadMessages();

    const handleNewMessage = (message) => {
      setMessages((current) => {
        if (current.some((item) => item._id === message._id)) {
          return current;
        }

        return [...current, message];
      });
    };

    socket.on("chat:message", handleNewMessage);

    return () => {
      socket.off("chat:message", handleNewMessage);
    };
  }, []);

  const handleSendMessage = async (event) => {
    event.preventDefault();

    if (!content.trim() || sending) return;

    try {
      setSending(true);
      setError("");

      const newMessage = await sendMessage(content);

      setMessages((current) => {
        if (current.some((item) => item._id === newMessage._id)) {
          return current;
        }

        return [...current, newMessage];
      });

      setContent("");
    } catch (err) {
      setError(err.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="chat-page">
      <h2>Workspace Chat</h2>
      <p>Chat with your workspace members</p>

      <div className="chat-messages">
        {loading && <p>Loading messages...</p>}

        {!loading && messages.length === 0 && (
          <p>No messages yet. Start a conversation!</p>
        )}

        {messages.map((message) => (
          <div className="chat-message" key={message._id}>
            <strong>
              {message.sender?.name || "Workspace member"}
            </strong>

            <p>{message.content}</p>

            <small>
              {message.createdAt
                ? new Date(message.createdAt).toLocaleString()
                : ""}
            </small>
          </div>
        ))}
      </div>

      {error && <p role="alert">{error}</p>}

      <form onSubmit={handleSendMessage} className="chat-form">
        <input
          type="text"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Type your message..."
          maxLength={2000}
          disabled={sending}
        />

        <button type="submit" disabled={sending || !content.trim()}>
          {sending ? "Sending..." : "Send"}
        </button>
      </form>
    </div>
  );
};

export default ChatPage;
