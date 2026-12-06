const API_URL = "http://localhost:5000/api";

export const getActivities = async () => {
  const response = await fetch(`${API_URL}/activities`, {
    method: "GET",
    credentials: "include"
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch activities");
  }

  return result.data;
};
