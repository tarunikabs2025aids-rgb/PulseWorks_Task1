
import { useEffect, useState } from "react";
import { getActivities } from "../services/activity";
import socket from "../services/socket";

const ActivityPage = () => {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadActivities = async () => {
      try {
        const data = await getActivities();
        setActivities(data);
      } catch (err) {
        setError(err.message || "Failed to load activities");
      } finally {
        setLoading(false);
      }
    };

    loadActivities();

    const handleNewActivity = (activity) => {
      setActivities((current) => {
        if (current.some((item) => item._id === activity._id)) {
          return current;
        }

        return [activity, ...current];
      });
    };

    socket.on("activity:new", handleNewActivity);

    return () => {
      socket.off("activity:new", handleNewActivity);
    };
  }, []);

  return (
    <div className="activity-page">
      <h2>Workspace Activity Feed</h2>
      <p>Recent activities in your workspace</p>

      {loading && <p>Loading activities...</p>}
      {error && <p>{error}</p>}

      {!loading && !error && activities.length === 0 && (
        <p>No workspace activity yet.</p>
      )}

      <div className="activity-list">
        {activities.map((activity) => (
          <div className="activity-item" key={activity._id}>
            <strong>
              {activity.user?.name || "Workspace member"}
            </strong>

            <p>{activity.description}</p>

            <small>
              {activity.createdAt
                ? new Date(activity.createdAt).toLocaleString()
                : ""}
            </small>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ActivityPage;
