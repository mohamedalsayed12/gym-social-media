import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import LikeButton from "../LikeButton.jsx";
import { api, mediaUrl } from "../api.js";
import { formatKg, initials, plural, previewSets, relativeTime, volumeKg, workoutTitle } from "../format.js";

const TABS = [
  { id: "following", label: "Following", empty: "No sessions here yet. Workouts from lifters you follow show up on this tab." },
  { id: "discover", label: "Discover", empty: "No sessions yet. Log yours to start the feed." },
  { id: "prs", label: "PRs only", empty: "No PRs yet. Beat a previous best and the session shows up here." },
];

export default function Feed() {
  const [tab, setTab] = useState("discover");
  const [workouts, setWorkouts] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState(null);
  const [attempt, setAttempt] = useState(0);

  function fetchPage(after) {
    const query = new URLSearchParams({ limit: "20" });
    if (tab === "following") query.set("scope", "following");
    if (tab === "prs") query.set("prs_only", "true");
    if (after) query.set("cursor", after);
    return api(`/feed/?${query}`).then((page) => ({ rows: page.items, next: page.next_cursor }));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setWorkouts([]);
    setCursor(null);
    setError("");
    fetchPage(null)
      .then(({ rows, next }) => {
        if (!active) return;
        setWorkouts(rows);
        setCursor(next);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, attempt]);

  function loadMore() {
    setLoading(true);
    setError("");
    fetchPage(cursor)
      .then(({ rows, next }) => {
        setWorkouts((current) => [...current, ...rows]);
        setCursor(next);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  function replaceWorkout(updated) {
    setWorkouts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
  }

  return (
    <main>
      <div className="tabs" role="group" aria-label="Filter sessions">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? "active" : ""}
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {workouts.map((workout) => (
        <article className="card" key={workout.id}>
          <Link className="person" to={`/workouts/${workout.id}`}>
            <span className="avatar">{initials(workout.owner.username)}</span>
            <span>
              <strong>{workout.owner.username}</strong>
              <span className="muted">{relativeTime(workout.performed_at)}</span>
            </span>
          </Link>
          <h2 className="session-title">{workoutTitle(workout)}</h2>
          {workout.photo_url ? <img className="post-photo" src={mediaUrl(workout.photo_url)} alt="" /> : null}
          <div className="stats-row">
            <span>{formatKg(volumeKg(workout))} kg</span>
            <span>{plural(workout.exercises.length, "exercise")}</span>
          </div>
          {previewSets(workout).map((set) => (
            <p className="set-line" key={set.key}>
              <span>
                {set.label}
                {set.isPr ? <span className="pr">PR</span> : null}
              </span>
              <span>{set.detail}</span>
            </p>
          ))}
          <LikeButton workoutId={workout.id} likes={workout.likes} likedByMe={workout.liked_by_me} onChange={replaceWorkout} />
        </article>
      ))}
      {loading && workouts.length === 0 ? (
        <div role="status" aria-label="Loading sessions">
          <div className="card skeleton" />
          <div className="card skeleton" />
        </div>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          Couldn’t load sessions. {error}
        </p>
      ) : null}
      {error && workouts.length === 0 ? (
        <button type="button" className="btn quiet" onClick={() => setAttempt((count) => count + 1)}>
          Try again
        </button>
      ) : null}
      {!loading && !error && workouts.length === 0 ? <p className="empty">{TABS.find((item) => item.id === tab).empty}</p> : null}
      {cursor ? (
        <button type="button" className="btn quiet" onClick={loadMore} disabled={loading}>
          {loading ? "Loading…" : "Load more"}
        </button>
      ) : null}
    </main>
  );
}
