
const API_URL = "http://localhost:5000/api";

// GET WORKSPACE CHAT MESSAGES
export const getMessages = async () => {
  const response = await fetch(`${API_URL}/messages`, {
    method: "GET",
    credentials: "include"
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch messages");
  }

  return result.data;
};

// SEND CHAT MESSAGE
export const sendMessage = async (content) => {
  const response = await fetch(`${API_URL}/messages`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ content })
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to send message");
  }

  return result.data;
};